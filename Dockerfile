# syntax=docker/dockerfile:1
# CloudTIX - Single container deployment
# Bot + Dashboard together in one container

# Export every available commit during each build, without shipping .git.
FROM python:3.11.17-slim-bookworm AS history-builder
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
WORKDIR /source
COPY . ./
RUN python tools/freeze_history.py && python tools/build_self_test_sources.py

# Stage 1: Build Dashboard
FROM node:24.22.1-bookworm-slim AS dashboard-builder

WORKDIR /app/dashboard

# Accept build args for NEXT_PUBLIC_* variables
# NOTE: never add the API key here. NEXT_PUBLIC_* values are baked into the
# JavaScript bundle and would be readable by every visitor. Browser requests
# are proxied through /api/bot, which attaches the key server-side.
ARG NEXT_PUBLIC_BRAND_NAME="CloudTIX"
ARG NEXT_PUBLIC_BRAND_NAME_WORD="CloudTIX"
ARG NEXT_PUBLIC_ADMIN_IDS=""

# Set them as env vars during build
ENV NEXT_PUBLIC_BRAND_NAME=${NEXT_PUBLIC_BRAND_NAME}
ENV NEXT_PUBLIC_BRAND_NAME_WORD=${NEXT_PUBLIC_BRAND_NAME_WORD}
ENV NEXT_PUBLIC_ADMIN_IDS=${NEXT_PUBLIC_ADMIN_IDS}
ENV NEXT_TELEMETRY_DISABLED=1

COPY dashboard/package.json dashboard/package-lock.json* ./
RUN --mount=type=secret,id=proxy_ca \
    if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; \
    npm ci --no-audit --no-fund

COPY dashboard/ ./
RUN npm run build

# Assemble application files before adding them to the dependency-heavy image.
# In particular, VFS builders must not snapshot the whole Python runtime for
# every small COPY. The runtime receives exactly the same /app layout once.
FROM scratch AS app-files
COPY bot/ /app/bot/
COPY --from=history-builder /source/bot/deploy_history.json /app/bot/deploy_history.json
COPY --from=history-builder /source/self-test-sources.zip /app/self-test-sources.zip
COPY louckup/ /app/louckup/
COPY --from=dashboard-builder /app/dashboard/node_modules/typescript/lib/typescript.js /app/self-test-tooling/typescript.js
COPY --from=dashboard-builder /app/dashboard/.next/standalone /app/dashboard/standalone
COPY --from=dashboard-builder /app/dashboard/.next/static /app/dashboard/standalone/.next/static
COPY --from=dashboard-builder /app/dashboard/public /app/dashboard/standalone/public
COPY --chmod=755 start.sh /app/start.sh
COPY tools/aiven_readiness.py tools/aiven_deploy_backup.py tools/aiven_legacy_capture.py tools/service_supervisor.py tools/frontend.nginx.conf /app/tools/

# Stage 2: Production. Keep Python 3.11; use supported Node 24 LTS consistently.
FROM python:3.11.17-slim-bookworm AS runtime
WORKDIR /app
COPY --from=dashboard-builder /usr/local/bin/node /usr/local/bin/node
COPY bot/requirements.txt bot/requirements-test.txt /tmp/cloudtix-requirements/
COPY louckup/requirements.txt /tmp/cloudtix-requirements/louckup.txt
COPY requirements-release.lock /tmp/cloudtix-requirements/constraints.txt
RUN --mount=type=secret,id=proxy_ca \
    if [ -f /run/secrets/proxy_ca ]; then export PIP_CERT=/run/secrets/proxy_ca; fi; \
    apt-get update && \
    apt-get install -y --no-install-recommends curl ca-certificates ffmpeg libopus0 tzdata nginx-light libstdc++6 libatomic1 && \
    pip install --no-cache-dir -c /tmp/cloudtix-requirements/constraints.txt -r /tmp/cloudtix-requirements/requirements.txt -r /tmp/cloudtix-requirements/requirements-test.txt -r /tmp/cloudtix-requirements/louckup.txt && \
    pip check && \
    rm -rf /var/lib/apt/lists/* /tmp/cloudtix-requirements
RUN groupadd --gid 10001 cloudtix && useradd --uid 10001 --gid 10001 --create-home cloudtix && \
    mkdir -p /data && chown 10001:10001 /app /data
COPY --from=app-files --chown=10001:10001 /app/ /app/

# Environment
ENV PYTHONUNBUFFERED=1
ENV PORT=8080
ENV DASHBOARD_PORT=3000
ENV HOSTNAME=0.0.0.0

# Where the databases live.
#
# Everything the bot writes -- 61 SQLite files, the JSON config and the
# two strays (rr.db, j2c_data.db) that sit outside db/ -- is put under
# this one directory at startup, so a single mounted volume covers all
# of it. Without a volume mounted here the directory is just part of the
# container and the data is gone on the next deploy, which is the
# behaviour this replaces.
#
# On the host: add a volume in the dashboard with the mount path /data.
#
# No VOLUME instruction here on purpose -- the host rejects the whole
# build with "docker VOLUME at Line N is not supported, use platform
# Volumes". It manages mounts itself, so the declaration is both
# unnecessary and fatal.
ENV DATA_DIR=/data

EXPOSE 8080

USER 10001:10001
CMD ["./start.sh"]
