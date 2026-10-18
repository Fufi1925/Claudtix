#!/usr/bin/env bash
# Isolated TLS PostgreSQL; never reads production AIVEN_* credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
test_python="${CLOUDTIX_TEST_PYTHON:-python}"
test_work="$(mktemp -d /tmp/cloudtix-aiven-tests.XXXXXX)"
test_container="cloudtix-db-tests-$$"
test_created=false
cleanup() {
  if [ "$test_created" = true ]; then
    docker rm -fv "$test_container" >/dev/null 2>&1 || true
  fi
  rm -rf "$test_work"
}
trap cleanup EXIT INT TERM
openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout "$test_work/server.key" -out "$test_work/server.crt" \
  -days 2 -subj '/CN=localhost' \
  -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' > "$test_work/cert.log" 2>&1
chmod 600 "$test_work/server.key"
docker image inspect postgres:16-alpine >/dev/null 2>&1 || docker pull postgres:16-alpine
docker create --name "$test_container" -e POSTGRES_PASSWORD=cloudtix-local-test \
  -p 127.0.0.1::5432 --entrypoint sh postgres:16-alpine -c \
  'chown postgres:postgres /tmp/server.key /tmp/server.crt && exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.key' >/dev/null
test_created=true
docker cp "$test_work/server.key" "$test_container:/tmp/server.key"
docker cp "$test_work/server.crt" "$test_container:/tmp/server.crt"
docker start "$test_container" >/dev/null
for attempt in $(seq 1 30); do
  if docker exec "$test_container" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then
    break
  fi
  if [ "$attempt" = 30 ]; then
    echo 'Test-PostgreSQL konnte nicht gestartet werden.' >&2
    exit 1
  fi
  sleep 1
done
test_address="$(docker port "$test_container" 5432/tcp)"
test_port="${test_address##*:}"
export CLOUDTIX_TEST_POSTGRES_URL="postgresql://postgres:cloudtix-local-test@localhost:$test_port/postgres?sslmode=require"
export CLOUDTIX_TEST_CA="$test_work/server.crt"
"$test_python" -m pytest integration_tests/test_aiven_storage.py -q --tb=short
if [ "$#" -gt 0 ]; then
  if [ "$#" -ne 1 ]; then
    echo 'Optional genau einen Pfad zur privaten Umzugs-ZIP angeben.' >&2
    exit 2
  fi
  "$test_python" tools/aiven_archive_audit.py --archive "$1"
  "$test_python" tools/aiven_archive_audit.py --archive "$1" --volume-recovery
fi
