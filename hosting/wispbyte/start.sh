#!/usr/bin/env bash
# Python-only entry point. Never runs the Railway/Next/nginx supervisor.
set -euo pipefail
cd "$(dirname "$0")/../.."
export MALLOC_ARENA_MAX="${MALLOC_ARENA_MAX:-2}"
export MALLOC_TRIM_THRESHOLD_="${MALLOC_TRIM_THRESHOLD_:-131072}"
export PYTHONUNBUFFERED=1
exec "${PYTHON:-python3}" hosting/wispbyte/bootstrap.py "$@"
