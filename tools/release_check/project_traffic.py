"""Re-run implemented-only projections without overwriting historical evidence."""
from copy import deepcopy
from dataclasses import replace
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/optimization"))
from compare import IMPLEMENTED
from model import Config, simulate


def main():
    output = ROOT / "analysis/railway_deployment"
    old = json.loads((ROOT / "analysis/railway_optimization/comparison.json").read_text())
    before = json.loads((ROOT / "analysis/railway_optimization/before.json").read_text())
    after = deepcopy(json.loads((output / "calibration.json").read_text()))
    edge = json.loads((output / "nginx.json").read_text())
    assert edge["uncompressed_body_bytes"] == after["http"]["units"]["overview"]["body_bytes"]
    after["http"]["units"]["overview"]["gzip_body_bytes"] = edge["gzip"]["body_bytes"] / edge["gzip"]["requests"]
    config = Config(**old["before"]["config"])
    result = {
        "meaning": "Accelerated 24h/30d model, NOT production measurement. Historical baseline calibration preserved; after calibration measured again locally.",
        "implemented_flags": sorted(IMPLEMENTED),
        "before": simulate(before, config),
        "after": simulate(after, config, IMPLEMENTED),
        "matrix": [],
        "exclusions": old["conservative_exclusions"],
    }
    for events in (10, 100, 1000):
        for users in (1, 5, 20, 40):
            workload = replace(config, events=events, users=users)
            result["matrix"].append({"events": events, "users": users,
                "before": simulate(before, workload), "after": simulate(after, workload, IMPLEMENTED)})
    # Neither the model nor this release check credits slower safety heartbeats.
    for workers in (0, 1, 5):
        workload = replace(config, custom_workers=workers)
        a, b = simulate(before, workload), simulate(after, workload, IMPLEMENTED)
        assert a["category"]["sqlite_lease_and_other_writes"] == b["category"]["sqlite_lease_and_other_writes"]
    assert result["before"]["projected"] == old["before"]["projected"]
    (output / "projection.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({mode: result[mode]["projected"] for mode in ("before", "after")}))


if __name__ == "__main__":
    main()
