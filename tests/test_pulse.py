import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"build/scripts"))
import diagnose as d
from kit import assemble
from physiology import stage_pulse


class PulseTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.fixture = self.base/"baseline.json"
        self.state = {"Version": "4.4.1-", "CurrentPatient": {"Name": "StandardMale"},
                      "SimulationTime": {"ScalarTime": {"Unit": "s"}}}
        self.fixture.write_text(json.dumps(self.state))
        self.worker = self.base/"input.exe"
        self.worker.write_bytes(b"MZ"+bytes(58)+(64).to_bytes(4,"little")+b"PE\x00\x00\x64\x86")
        self.data = self.base/"input"
        for name in ("config", "ecg", "substances", "environments", "nutrition"):
            (self.data/name).mkdir(parents=True)
            (self.data/name/"test.json").write_text("{}")
        (self.data/"PulseConfiguration.json").write_text("{}")
        self.root = self.base/"private worker"

    def test_baseline(self):
        self.assertEqual(d.check_baseline(self.fixture), "4.4.1-")
        for key, value in (("Version","4.4.10"), ("CurrentPatient",{"Name":"unknown"}),
                           ("SimulationTime",{"ScalarTime":{"Value":4,"Unit":"s"}})):
            self.fixture.write_text(json.dumps(self.state | {key:value}))
            with self.assertRaises(ValueError):
                d.check_baseline(self.fixture)

    def test_manifest_and_tampering(self):
        stage_pulse(self.worker, self.data, self.fixture, self.root)
        data = self.root/"data"
        baseline = data/"states/StandardMale.json"
        def verify():
            return d.verify_pulse(self.root/"PulseWorker.exe",data,baseline)
        self.assertEqual(verify()["files"], 8)
        for f in [baseline, data/"ecg/test.json", self.root/"PulseWorker.exe"]:
            saved = f.read_bytes()
            f.write_bytes(saved+b" ")
            with self.assertRaises(ValueError):
                verify()
            f.write_bytes(saved)
        (self.root/"unknown.dll").touch()
        with self.assertRaises(ValueError):
            verify()

    def test_modules(self):
        f = self.base/"probe.modules"
        system = self.base/"Windows"
        f.write_text(f"{self.worker}\n{system/'system32/kernel32.dll'}\n")
        self.assertEqual(d.check_modules(f,self.worker,system),2)
        f.write_text(f"{self.worker}\n{self.base/'other.dll'}\n")
        with self.assertRaises(ValueError):
            d.check_modules(f,self.worker,system)

    def test_kit_incomplete(self):
        with self.assertRaises(ValueError):
            assemble(self.base,self.root,pulse_worker=self.worker)
        self.assertFalse(self.root.exists())

    def test_missing_resources(self):
        (self.data/"ecg/test.json").unlink()
        with self.assertRaises(ValueError):
            stage_pulse(self.worker,self.data,self.fixture,self.root)
        self.assertFalse(self.root.exists())
