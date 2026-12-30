"""Check emergency browser evidence independently of the JS grading code."""
import csv
import json
import sys
from pathlib import Path

root = Path(sys.argv[1] if len(sys.argv) > 1 else "out/results55")
with (root / "emergency.csv").open(encoding="utf-8-sig", newline="") as stream:
    rows = list(csv.DictReader(stream))
assert len(rows) == 2
for mode in ("renal", "liver"):
    run = json.loads((root / f"{mode}-response.json").read_text())
    a = run["anatomy"]
    e = a["emergency"]
    assert run["mode"] == mode and run["emergency"] and run["ended"]
    assert run["hz"] == 50 and a["monitorSource"] == "demo" and not a.get("live")
    assert not a["completed"] and not a["cuts"] and not a["pool"] and not a["activeBleed"]
    assert e["stable"] == 100 and e["burden"] == e["oxygen"] == 0
    assert e["start"] <= e["team"] <= e["clear"] <= e["end"] - 99
    assert e["end"] == run["steps"]
    decisions = e["decisions"]
    assert [d["tick"] for d in decisions] == sorted(d["tick"] for d in decisions)

    def moments(choice):
        return [d["tick"] for d in decisions if d["choice"] == choice]

    for name in ("team", "clear", "stable"):
        assert moments(name) == [e["end" if name == "stable" else name]]
    assert moments("control") == e["controlled"]
    assert len(moments("continue")) == e["errors"]
    assert [event["s"] for event in a["events"] if event["name"] == "pressure complete"] == [
        tick/50 for tick in e["controlled"]]
    assert len(e["controlled"]) == a["controls"] == a["bleeds"] == 1 + int(bool(e["escalation"]))
    if mode == "renal":
        assert e["escalation"] == "instructor" and e["errors"] == 1 and e["minSat"] < 92
    if e["escalation"]:
        assert moments("secondary leak") == [e["returned"]]
        assert e["controlled"][0]+100 <= e["returned"] < e["controlled"][1]
    assert a["lastVitals"][5] > 97 and a["lastVitals"][3] > 110
    support = (e["team"] - e["start"])/50
    first = (e["controlled"][0] - e["start"])/50
    delayed = e["returned"] is not None and e["controlled"][1]-e["returned"] > 400
    points = max(0, 100-10*e["errors"]-10*(support > 5)-15*(first > 8)-10*delayed)
    row, = [r for r in rows if r["scenario"] == mode]
    assert None not in row and row["status"] == "complete" and row["emergency_status"] == "stable"
    assert row["escalation"] == (e["escalation"] or "")
    assert float(row["support_s"]) == support and float(row["first_control_s"]) == first
    assert float(row["stable_s"]) == (e["end"] - e["start"])/50
    assert points == e["score"] == int(row["emergency_score"])
    print(f"PASS {mode} | support {support:.2f} s | first control {first:.2f} s | "
          f"{a['controls']} controlled | {points}/100")
