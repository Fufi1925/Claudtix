# syntax=docker/dockerfile:1
# The status bot runs as its own Railway service.
#
# Not a second process in the main container: when Railway restarts that
# container, the deploy fails, or restartPolicyMaxRetries is used up,
# every process in it dies together -- including the watcher, exactly
# when it is supposed to report. Two containers die separately, which is
# the entire reason this is a separate service.

FROM python:3.11.17-slim-bookworm

WORKDIR /app

COPY statusbot/requirements.txt ./requirements.txt
COPY requirements-release.lock ./constraints.txt
RUN --mount=type=secret,id=proxy_ca \
    if [ -f /run/secrets/proxy_ca ]; then export PIP_CERT=/run/secrets/proxy_ca; fi; \
    pip install --no-cache-dir -c constraints.txt -r requirements.txt && pip check

RUN groupadd --gid 10001 cloudtix && useradd --uid 10001 --gid 10001 --create-home cloudtix && \
    mkdir -p /data && chown 10001:10001 /app /data
COPY --chown=10001:10001 statusbot/ ./statusbot/
COPY --chown=10001:10001 bot/assets/emojis/cloudtix/ ./statusbot/assets/emojis/cloudtix/
# Public URL normalization also migrates existing settings to the new domain.
COPY --chown=10001:10001 bot/utils/links.py ./statusbot/public_links.py
COPY --chown=10001:10001 bot/utils/gateway_presence.py ./statusbot/gateway_presence.py

# The message builder is shared with the main bot rather than copied.
# Two versions of "how do we turn dashboard JSON into a Discord message"
# would drift apart, and the day they do, a changelog looks different
# depending on which bot sent it. It only imports discord, so it carries
# nothing else along.
COPY --chown=10001:10001 bot/utils/message_builder.py ./statusbot/message_builder.py
COPY --chown=10001:10001 bot/utils/message_colors.py ./statusbot/message_colors.py

ENV PYTHONUNBUFFERED=1

# Where the uptime record goes. Attach a Railway volume mounted here,
# or the history restarts on every deploy -- Railway's filesystem is
# wiped each time. Without one the panel simply omits the uptime line
# rather than printing a figure built from the last twenty minutes.
#
# No VOLUME instruction: Railway rejects the build outright with
# "docker VOLUME at Line N is not supported, use Railway Volumes".
ENV STATUS_DATA_DIR=/data

USER 10001:10001
CMD ["python", "statusbot/status_bot.py"]
