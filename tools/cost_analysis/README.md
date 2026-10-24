# Offline Railway cost laboratory

This tool only inventories tracked source, runs synthetic loopback experiments,
and models traffic. It never starts the bot, logs in to Discord, connects to
Aiven, loads .env, deploys, or pushes. See the root RAILWAY_COST_ANALYSIS.md for
measurement boundaries and German findings.

Run from this checkout with an existing project Python environment:

~~~bash
/workspace/Claudtix/.venv/bin/python tools/cost_analysis/run.py
/workspace/Claudtix/.venv/bin/python tools/cost_analysis/test_analysis.py
/workspace/Claudtix/.venv/bin/python tools/cost_analysis/report.py
~~~

Dependencies: Linux /proc and resource limits; Python with discord.py,
psycopg/psycopg_pool; local FFmpeg and libopus. No dependency is downloaded.
Loopback socket access must be permitted by the execution environment. A Python
audit hook additionally denies external DNS and non-loopback network targets.
FFmpeg is restricted to file/pipe inputs. Children get an allowlisted environment.

The source inventory uses git ls-files and does not inspect untracked credentials
or production databases. Storage calls are tested with recording mocks rather
than a PostgreSQL server. HTTP and WebSocket bytes are actual local measurements;
SQL/parameter lengths are application bytes, not PostgreSQL wire measurements.
The virtual clock aggregates periodic ticks; it does not accelerate a complete
production bot or full Next.js runtime. RSS/CPU refer to the harness only.

Defaults: user-supplied 34-day observation, 130 guilds, 40 dashboard users;
assumed 2 active dashboard hours per user/day, one 8-hour voice stream/day.
Override with run.py --help. Individual counterfactuals and the combined model
are not production changes or guarantees of safe deployment. Existing storage
pooling and changed-page synchronization are retained in the baseline.

Output: analysis/railway_cost/{inventory,calibration,simulation}.json and
scenarios.csv. Report generation reads the default output directory. Tests check
the analysis tool and fixture conservation, not all CloudTIX functionality.
Output byte totals are deterministic for fixed fixtures/dependency versions;
CPU time, wall time and RSS are machine-dependent single-run samples.
