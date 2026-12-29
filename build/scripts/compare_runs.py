"""Report engineering differences. This tool does not apply clinical acceptance criteria."""
import argparse
import csv
import json
from pathlib import Path
from diagnose import CHANNELS, check_pulse, compare, check_mechanics, digest, require


def load_run(folder):
    report = json.loads((folder/"report.json").read_text())
    for probe in ("mechanics", "physiology"):
        require(report["probes"][probe]["status"] == "PASS", "Incomplete run")
    for name in ("sofa1/mechanics.json", "sofa2/mechanics.json", "pulse1.csv", "pulse2.csv"):
        require(digest(folder/name) == report["files"][name], f"Trace changed: {name}")
    require(report["files"]["pulse1.csv"] == report["files"]["pulse2.csv"], "Pulse repeat differs")
    require(report["files"]["sofa1/mechanics.json"] == report["files"]["sofa2/mechanics.json"],
            "Mechanics repeat differs")
    traces = json.loads((folder/"sofa1/mechanics.json").read_text())
    check_mechanics(traces)
    with (folder/"pulse1.csv").open(newline="") as stream:
        reader = csv.DictReader(stream)
        require(reader.fieldnames == ["step", "engine_s", "elapsed_s", "dt_s", *CHANNELS, "quality"],
                "Unexpected units or CSV header")
        samples = list(reader)
    check_pulse(samples)
    return report, traces, samples


def differences(a, b):
    left, m, x = load_run(a)
    right, n, y = load_run(b)
    require(left["baseline"] == right["baseline"], "Baselines differ")
    require(left["dependency_lock"] == right["dependency_lock"], "Lock mismatch")
    for l, r in zip(x, y, strict=True):
        require(all(float(l[k]) == float(r[k]) for k in ("step", "dt_s", "elapsed_s", "engine_s")),
                "Samples are not aligned")
    return {
        "runs": [r["run"] for r in (left, right)], "hosts": [r["host"] for r in (left, right)],
        "baseline_sha256": left["baseline"], "aligned_steps": len(x),
        "mechanics_max_error_m": compare(m, n, 1e-12),
        "pulse_max_absolute_difference": {
            k: max(abs(float(l[k])-float(r[k])) for l, r in zip(x, y, strict=True)) for k in CHANNELS},
        "scope": "Descriptive comparison only. No scientific or Windows acceptance."
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("first", type=Path)
    p.add_argument("second", type=Path)
    args = p.parse_args()
    print(json.dumps(differences(args.first, args.second), indent=2))
