import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/"build/scripts"))
from diagnose import check_inventory, check_log, compare, digest, verify_runtime
from mechanics import check_amd64, safe_path
from reference import oracle


class MechanicsTests(unittest.TestCase):
    def test_archive_names(self):
        for name in ("../a", "/a", "C:/a", "x:y", "a./f", "LPT1.txt", "x\\z", "x//z"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                safe_path(name)
        self.assertEqual(safe_path("bin/Sofa.Core.dll"), Path("bin/Sofa.Core.dll"))

    def test_architecture(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)/"example.dll"
            header = b"MZ" + bytes(58) + (64).to_bytes(4, "little") + b"PE\x00\x00"
            target.write_bytes(header+b"\x4c\x01")
            with self.assertRaises(ValueError):
                check_amd64(target)
            target.write_bytes(header+b"\x64\x86")
            check_amd64(target)

    def test_changed_and_unlisted_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            exe = root/"python/python.exe"
            exe.parent.mkdir()
            exe.write_bytes(b"example")
            manifest = root/"runtime.json"
            manifest.write_text(json.dumps({"python/python.exe": digest(exe)}))
            config = {"inventory_sha256": digest(manifest)}
            def verify():
                return verify_runtime(exe, root/"sofa", config)
            self.assertEqual(verify(), 1)
            exe.write_bytes(b"changed")
            with self.assertRaises(ValueError):
                verify()
            exe.write_bytes(b"example")
            extra = root/"side.dll"
            extra.touch()
            with self.assertRaises(ValueError):
                verify()
            extra.unlink()
            exe.unlink()
            with self.assertRaises(ValueError):
                verify()
            manifest.write_text("{}")
            with self.assertRaises(ValueError):
                verify()

    def test_loaded_binaries(self):
        info = dict(python="python.exe", architecture="AMD64", version="3.12.10 test",
                    numpy="1.26.4", loaded_modules=["sofa/bin/Sofa.Core.dll"])
        def check():
            return check_inventory(info, Path("python.exe"), Path("sofa"), {"sofa_binaries":["bin/Sofa.Core.dll"]})
        self.assertEqual(check(), 1)
        info["loaded_modules"].append("sofa/bin/new.dll")
        with self.assertRaises(ValueError):
            check()
        info["loaded_modules"].clear()
        with self.assertRaises(ValueError):
            check()

    def test_model(self):
        rows = oracle()
        self.assertEqual(rows, json.loads((ROOT/"tests/fixtures/reference.json").read_text()))
        self.assertEqual(sum(r["penetration"] for r in rows["S02"]), 34)
        self.assertEqual(sum(r["targets"] for r in rows["S03"]), 9)
        self.assertEqual(rows["S03"][99]["xyz_m"][0][0], -.025)
        reference = oracle()
        rows["S02"][90]["xyz_m"][1][1] += .001
        with self.assertRaises(ValueError):
            compare(rows, reference, 1e-12)

    def test_worker_logs(self):
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp)/"engine.log"
            for text in ("[ERROR] missing config", "[Fatal] solver failure"):
                log.write_text(text)
                with self.assertRaises(ValueError):
                    check_log(log)
