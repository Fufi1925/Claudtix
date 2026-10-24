# Local release preparation

No script here pushes, deploys, changes Railway settings or logs in to Discord.
Read `RAILWAY_DEPLOYMENT_REPORT.md` for failed infrastructure/staging gates.

From the repository, with the project's Python environment and declared bot,
test and Louckup dependencies already installed:

```bash
python tools/optimization/verify.py --all --build --keep --output analysis/railway_deployment/final-tests.json
python tools/optimization/test_projection.py
python tools/cost_analysis/test_analysis.py
python tools/release_check/secret_scan.py
```

The main runner makes a disposable tracked-source copy, strips production
variables, blocks external Python/Node networking and uses temporary data.
Only the harmless tracked `.env.example` is copied. Optional Louckup dependencies
may be supplied with `CLOUDTIX_TEST_DEPENDENCIES=/tmp/cloudtix-release-deps`.
The retained copy and network guard paths are printed in the runner output.
Do not run application imports with a production `.env` in the current directory.

Additional checks, in that isolated copy with an allowlisted environment:

- `python .github/scripts/boot_test.py` (mock bot, no Discord login).
- `python -m pytest integration_tests/test_service_recovery.py desktop/test_host.py`.
- `python tests/test_louckup_flow.py`, from `louckup/`, with its declared deps.
- `bash tools/run_aiven_storage_tests.sh`: requires the **managed local Docker
  socket**, existing postgres image and local loopback; creates its own TLS
  fixture, deletes it on exit. Never substitute a real database URL.
- `tools/optimization/postgres_check.py --socket /tmp/cloudtix-cost-postgres-...`
  requires a fresh network-none PostgreSQL container; see
  `tools/optimization/README.md`. Use `--output analysis/railway_deployment/postgres.json`.
- `python tools/optimization/dashboard_start.py --project <built-copy>`; currently
  writes its default JSON under `analysis/railway_optimization/`. Preserve that
  historical file, copy the new result to `analysis/railway_deployment/` and restore
  only the historical file's original bytes. Same restriction for `nginx_check.py`.
- `python tools/optimization/measure.py --source <checkout> --output analysis/railway_deployment/calibration.json`.
- `python tools/release_check/project_traffic.py`: uses saved baseline and renewed
  after/nginx calibration, writes only the release projection. Original reports
  and projections stay intact. SQL/TLS overhead remains a proxy, not wire data.
- `python tools/cost_analysis/run.py --output analysis/railway_deployment/traffic-rerun`:
  full virtual laboratory with its original hypothetical optimization flags;
  **not** the implemented-only release forecast. Use `projection.json` for that.
- `node desktop/test_ui.cjs` with Playwright/Chromium installed; local fake server,
  synthetic ENV, no real bot. Go desktop tests require embedded payload files.
  The release run used a tiny synthetic ZIP, fields from `.env.example`, and a
  fixture version in the isolated copy. It did not build/distribute a new EXE.

Run compileall, E9 and the maintained F/E9 selection from
`.github/workflows/tests.yml`. Native Windows/WSL tests need the existing manual
Windows workflow; a Linux crosscompile does not execute those tests. Full live
Discord/OAuth/Voice staging needs separate test credentials; never reuse production
tokens or create an extra production bot instance for it.

`secret_scan.py` only emits locations/rules, never values. Stage intended new files
before its final run so they are included. Review candidates manually: being in a
test file does not automatically make a credential safe. The scan is heuristic
and does not certify all formats or rewrite old Git history.

## Verified production runtimes and isolated stack

The current Dockerfiles pin Python 3.11.17 and Node 24.22.1; Python requirements
are constrained by `requirements-release.lock`. Both images were built and tested,
not merely type-checked on the workspace's different interpreter.

For a clean committed checkout, `python tools/release_check/prepare_context.py`
exports only tracked files to a new temporary directory and adds the current
complete tester history there. It does not modify the checkout or copy `.git`
credentials/untracked state. Build that directory with the managed local Docker
socket; keep registry/proxy configuration unchanged. A writable `BUILDX_CONFIG`
may be needed in this managed workspace. Outside the proxy environment the
optional CA secret can be omitted; never disable TLS verification.

```bash
docker --host=unix:///var/run/docker.sock build --secret id=proxy_ca,src=/etc/ssl/certs/ca-certificates.crt -t cloudtix-main:release-locked -f Dockerfile <exported-context>
docker --host=unix:///var/run/docker.sock build --secret id=proxy_ca,src=/etc/ssl/certs/ca-certificates.crt -t cloudtix-status:release-locked -f statusbot/Dockerfile <exported-context>
python tools/release_check/staging_smoke.py
```

`staging_smoke.py` expects the tracked fixture source at
`/workspace/scratch/cloudtix-docker-release` for its storage suite. The main and
status images remain separate. The script creates a fresh TLS PostgreSQL fixture,
uses a network-none loopback namespace, runs 122 storage tests with the production
interpreter, then runs the real start/supervisor paths with fixture-only Discord
login/branding. It tests API authorization, settings, cross-guild isolation,
restart/backups/persistence, independent dashboard/nginx and orderly shutdown.
No external ports, production secrets or volumes are used; containers/certificates
are removed even on failure. `--skip-storage-suite` repeats only the stack fixture
and explicitly records that no new full storage suite was executed.

`runtime_suite.py` is run **inside** the main production image, with a read-only
tracked source mount at `/source` and result directory at `/results`. It copies
only safe source to temporary storage, sanitizes its child environment and runs
all 197 bot programs plus boot/Louckup/recovery/package/model checks. Optional exact
builder dependencies mount at `/node-dependencies` for JS-assisted fixtures.
A full current Node suite runs with `node --test --test-concurrency=2 tests/*.test.cjs`
inside the `dashboard-builder` target. Docker network-none still permits loopback
mocks. A skipped optional YouTube/live test is not a confirmed live interaction.

The production nginx variant is checked without changing historical evidence:

```bash
python tools/optimization/nginx_check.py --image cloudtix-main:release-locked --output analysis/railway_release/nginx.json
python tools/release_check/project_traffic.py --baseline-calibration analysis/railway_release/calibration-before.json --after-calibration analysis/railway_release/calibration-after.json --nginx-calibration analysis/railway_release/nginx.json --output analysis/railway_release/projection.json
python tools/release_check/secret_scan.py --output analysis/railway_release/secret-scan.json
```

Calibrate both revisions in separate Python processes using the **same** production
image and the existing `measure.py`; compare only like workloads. Node/Python/Opus
versions, local image IDs and source hashes are recorded under
`analysis/railway_release/`. Real Railway savings require a later comparable live
window. All commands above are local; none pushes or deploys.
