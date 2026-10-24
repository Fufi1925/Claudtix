# Local implementation verification

Read the root RAILWAY_OPTIMIZATION_RESULTS.md for evidence, implemented changes,
deployment instructions and limitations. No tool pushes or deploys.

- `verify.py`: disposable source copy, synthetic environment, external Python/Node
  network guards. Runs 17 Python programs and all dashboard Node tests. `--only`
  selects Python tests; `--all` enumerates every bot test script. `--node-only
  --build --keep` builds an isolated dashboard. The full suite also needs the
  declared Louckup dependencies; an isolated `/tmp/cloudtix-...` install can be
  supplied through `CLOUDTIX_TEST_DEPENDENCIES`. Real `.env` files stay excluded;
  only the tracked `.env.example` is copied. External YouTube checks stay off.
- `dashboard_start.py --project <retained-copy>`: start that built copy on loopback,
  check health/auth rejection and immutable GIF hashes/headers, then stop Node.
- `measure.py --source <checkout> --output <json>`: same microbenchmarks for the
  original commit and optimized code. Run sequentially; no production .env or DB.
  FFmpeg, libopus and project Python dependencies must already be installed.
- `nginx_check.py`: actual config/filter via a disposable `nginx:alpine` container
  with `--network none`, synthetic Unix HTTP backend, and cleanup. Uses only the
  managed local Docker socket and existing image.
- `postgres_check.py --socket /tmp/cloudtix-cost-postgres...`: real SQL/concurrency
  checks against a NEW disposable PostgreSQL Unix socket. Refuses existing app
  schema; never points to Aiven and never drops existing tables. The caller must
  create/stop the isolated container. No host TCP port or production volume.
- `compare.py`: combines measured calibration with ONLY implemented model flags;
  original workload/CPU/RAM costs remain fixed. No hypothetical log batching,
  audio reduction, general settings TTL, skipped safety checks or private-cache
  hit savings. Includes source fingerprints and 10/100/1000-event matrices.
- `test_projection.py`: checks accounting, workload and safety assumptions.
- `report.py`: render the results Markdown from saved JSON.

Example local PostgreSQL fixture (only in the managed test environment; the
existing registry/proxy setup is retained, no new external image pull is needed):

~~~bash
mkdir -p /tmp/cloudtix-cost-postgres
chmod 777 /tmp/cloudtix-cost-postgres
env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY -u DOCKER_CERT_PATH docker --host=unix:///var/run/docker.sock run --rm -d --name cloudtix-cost-pg-fixture --network none --memory 256m --cpus 1 --tmpfs /var/lib/postgresql/data:rw,size=128m --mount type=bind,src=/tmp/cloudtix-cost-postgres,dst=/var/run/postgresql -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine
env -i PATH=/usr/bin:/bin LANG=C.UTF-8 PYTHON_DOTENV_DISABLED=1 /workspace/Claudtix/.venv/bin/python tools/optimization/postgres_check.py --socket /tmp/cloudtix-cost-postgres
env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY -u DOCKER_CERT_PATH docker --host=unix:///var/run/docker.sock stop cloudtix-cost-pg-fixture
~~~

The fixture is intentionally network-isolated and uses disposable data. Never
reuse these test authentication settings for a network-exposed database. Wait
for its Unix socket to become ready before running the check. A repeat SQL check
needs a fresh container because it refuses pre-existing app tables.
