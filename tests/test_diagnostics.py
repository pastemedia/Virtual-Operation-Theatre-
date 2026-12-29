import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile

SCRIPTS = Path(__file__).resolve().parents[1] / "build/scripts"
sys.path.insert(0, str(SCRIPTS))
import diagnose as d
from cache import verify


class ProbeTests(unittest.TestCase):
    def test_reject_missing_engines_and_stale_output(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder)/"evidence"
            cmd = [sys.executable, SCRIPTS/"diagnose.py", "--output", out]
            self.assertEqual(subprocess.run(cmd, capture_output=True).returncode, 1)
            report = json.loads((out/"report.json").read_text())
            self.assertEqual(report["gates"]["W01"], "BLOCKED")
            self.assertTrue(all(p["status"] == "FAIL" for p in report["probes"].values()))
            self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
            self.assertEqual(report, json.loads((out/"report.json").read_text()))

    def test_wrong_abi_and_hash(self):
        with tempfile.TemporaryDirectory() as folder:
            archive = Path(folder)/"test.zip"
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr("package/Sofa/Core.cp310-win_amd64.pyd", b"dummy")
            with self.assertRaises(ValueError):
                verify(archive, dict(sha256=d.digest(archive), abi="cp312-win_amd64"))
            with self.assertRaises(ValueError):
                verify(archive, dict(sha256="0"*64))

    def test_pulse_quality_and_time(self):
        rows = [dict(step=i, dt_s=.02, engine_s=60+i*.02, elapsed_s=i*.02,
                     quality="OK", **dict.fromkeys(d.CHANNELS, .5)) for i in range(1, 101)]
        d.check_pulse(rows)
        for key, value in [("step", 10), ("dt_s", .021), ("heart_per_min", "nan"),
                           ("oxygen_fraction", 2), ("quality", "MISSING"), ("elapsed_s", 0)]:
            bad = copy.deepcopy(rows)
            bad[1][key] = value
            with self.assertRaises(ValueError):
                d.check_pulse(bad)
        with self.assertRaises(ValueError):
            d.check_pulse(rows[:-1])

    def test_reference_and_geometry(self):
        traces = {scene: [dict(step=i, ns=i*1000000, penetration=(i == 100),
            targets=(i == 100), xyz_m=[[0, .02-9.81e-6*i*(i+1)/2 if scene=="S01" else .1, 0]
                                      for _ in range(2)]) for i in range(1, 201)]
                  for scene in ("S01", "S02", "S03")}
        d.check_mechanics(traces)
        candidate = copy.deepcopy(traces)
        candidate["S02"][0]["xyz_m"][0][0] += .001
        self.assertAlmostEqual(d.compare(candidate, traces, .002), .001)
        with self.assertRaises(ValueError):
            d.compare(candidate, traces, .0005)
        with self.assertRaises(ValueError):
            d.compare(candidate, traces, float("nan"))
        candidate["S01"][0]["xyz_m"][1][2] = float("inf")
        with self.assertRaises(ValueError):
            d.check_mechanics(candidate)
