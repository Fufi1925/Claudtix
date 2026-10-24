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
