"""Cross-check the two scripted browser fixtures without using dashboard code."""
import csv
import json
import sys
from pathlib import Path

root = Path(sys.argv[1] if len(sys.argv) > 1 else "out/results55")
with (root / "assessed.csv").open(newline="", encoding="utf-8-sig") as stream:
    rows = list(csv.DictReader(stream))
assert len(rows) == 2
for organ, links, leak, angle in [("renal", [3, 6], 3, 20), ("liver", [2, 5, 8], 6, 15)]:
    run = json.loads((root / f"{organ}-assessed.json").read_text())
    a = run["anatomy"]
    p = a["procedure"]
    assert run["assessed"] and run["continuous"] and run["ended"] and a["completed"]
    assert run["mode"] == run["caseOrgan"] == p["organ"] == organ
    assert run["hz"] == 50 and a["landmarks"] == dict(found=3, attempts=3, hints=0)
    assert a["layers"] == a["surfaceLayers"] == a["cuts"] == len(p["divisions"]) == 9
    assert a["flowChecks"] == len(links) and len(a["clips"]) == 2*len(links)

    def times(name):
        return [e["s"] for e in a["events"] if e["name"] == name]

    checks = times("Flow check passed")
    assert len(checks) == len(links)
    assert times("Compression sealed") == [c["tick"]/50 for c in a["clips"]]
    previous = 0
    for i, cut in enumerate(p["divisions"], 1):
        count = sum(link <= i for link in links)
        assert cut["link"] == i and cut["tick"] > previous
        assert times(f"cut {i}") == [cut["tick"]/50]
        assert cut["checks"] == count and cut["clips"] == count*2
        if i in links:
            pair = [c for c in a["clips"] if c["link"] == i]
            assert sorted(c["side"] for c in pair) == [-1, 1]
            for c in pair:
                assert c["angle"] == (angle if i % 2 else -angle)
                assert c["tick"] >= previous+25
                previous = c["tick"]
            assert (previous+15)/50 <= checks[count-1] <= cut["tick"]/50
        previous = cut["tick"]
    assert times("Scenario leak") == [p["leakAt"]] == times(f"cut {leak}")
    assert times("Clear field verified") == [p["clearAt"]]
    assert p["leakAt"] < times("Field cleared")[0] < p["clearAt"] <= times(f"cut {leak+1}")[0]
    assert a["induced"] == a["bleeds"] == a["controls"] == a["verified"] == 1
    assert not a["pool"] and not a["activeBleed"] and not a["spill"]
    repair = a["repair"]
    assert repair["loops"] == 2 and repair["retries"] == 0
    assert [path["depth"] for path in repair["paths"]] == [2, 4, 6, 3]
    gaps = [h["mean"] for h in repair["history"]]
    assert len(gaps) == 7 and all(x > y > 0 for x, y in zip(gaps, gaps[1:]))
    assert not any(a[key] for key in ("depthErrors", "interruptions", "earlyCuts", "offTarget",
                                      "slips", "clipErrors", "angleErrors", "releases"))
    assert a["unsecuredCuts"] == int(organ == "renal")
    expected = [20, 20, 20-5*a["unsecuredCuts"], 20, 20]
    assert [s["points"] for s in run["assessment"]["stages"]] == expected
    row, = [r for r in rows if r["assessed_organ"] == organ]
    assert row["status"] == "complete" and None not in row
    assert int(row["assessment_points"]) == run["assessment"]["score"] == sum(expected)
    assert row["clearance_seconds"] == f'{p["clearAt"]-p["leakAt"]:.2f}'
    print(f'PASS {organ} | {len(links)} flow checks | {row["clearance_seconds"]} s recovery | '
          f'{gaps[0]:.3f} to {gaps[-1]:.3f} mean gap | {sum(expected)}/100')
