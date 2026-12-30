"""Unit tests for Omega Virtual OT 6.0 SQLite desktop server and Operative Note export."""
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "build/scripts"))
import theatre_server


class TheatreServerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "theatre_test.db"
        self.server = theatre_server.create_server("127.0.0.1", 0, self.db_path)
        self.port = self.server.server_address[1]
        self.base = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def _get(self, path):
        with urllib.request.urlopen(self.base + path, timeout=5) as resp:
            return resp.status, resp.read().decode("utf-8"), resp.headers.get("Content-Type", "")

    def _post(self, path, payload):
        req = urllib.request.Request(
            self.base + path,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def _delete(self, path):
        req = urllib.request.Request(self.base + path, method="DELETE")
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_root_html_and_status(self):
        status, body, ctype = self._get("/")
        self.assertEqual(status, 200)
        self.assertIn("text/html", ctype)
        self.assertIn("Omega Virtual OT 7.0", body)
        self.assertIn("LaparoscopicScene", body)
        self.assertIn("OmegaAppendectomy", body)
        self.assertIn("OmegaVascular", body)
        self.assertIn("OmegaHernia", body)
        self.assertIn("OmegaThoracostomy", body)
        self.assertIn("OmegaGastrectomy", body)
        self.assertIn("OmegaCricothyroidotomy", body)
        self.assertIn("OmegaColectomy", body)
        self.assertIn("OmegaCraniotomy", body)
        self.assertIn("OmegaCesarean", body)
        self.assertIn("OmegaOrthopedics", body)
        self.assertIn("OmegaExam", body)
        self.assertIn("OmegaReplay", body)
        self.assertIn("OmegaCurriculum", body)

        s2, body2, _ = self._get("/api/status")
        self.assertEqual(s2, 200)
        data = json.loads(body2)
        self.assertEqual(data["version"], "7.0.0")
        self.assertEqual(
            data["procedures"],
            [
                "cholecystectomy",
                "appendectomy",
                "vascular",
                "hernia",
                "thoracostomy",
                "gastrectomy",
                "cricothyroidotomy",
                "colectomy",
                "craniotomy",
                "cesarean",
                "orthopedics",
            ],
        )
        self.assertTrue(Path(data["dbPath"]).exists())

        # When local Pulse binaries are not staged, /api/live/pulse/step returns 503 without mocking
        if not data["livePulse"]:
            with self.assertRaises(urllib.request.HTTPError) as ctx:
                self._post("/api/live/pulse/step", {"level": 1})
            self.assertEqual(ctx.exception.code, 503)

    def test_custom_scenarios_and_gastrectomy_note(self):
        # Initially empty custom scenarios table
        s0, body0, _ = self._get("/api/scenarios")
        self.assertEqual(s0, 200)
        self.assertEqual(json.loads(body0), [])

        # Persist a custom instructor OSCE scenario (including orthopedics!)
        s_post, created = self._post(
            "/api/scenarios",
            {
                "title": "PGY-4 Ortho Femur IM Nail OSCE",
                "procedureType": "orthopedics",
                "caseId": "midshaft_transverse_femur",
                "timeLimitS": 210,
                "passingScore": 88,
                "crisisAtS": 0,
                "guidesAllowed": False,
                "autoRetractAllowed": False,
                "author": "Dr. A. Sharma",
            },
        )
        self.assertEqual(s_post, 201)
        self.assertTrue(created["id"].startswith("scn_"))
        self.assertEqual(created["procedureType"], "orthopedics")
        self.assertEqual(created["guidesAllowed"], False)

        # Verify GET /api/scenarios returns persisted scenario
        s_list, body_list, _ = self._get("/api/scenarios")
        self.assertEqual(s_list, 200)
        scenarios = json.loads(body_list)
        self.assertEqual(len(scenarios), 1)
        self.assertEqual(scenarios[0]["title"], "PGY-4 Ortho Femur IM Nail OSCE")
        self.assertEqual(scenarios[0]["timeLimitS"], 210)

        # Verify DELETE /api/scenarios/<id> deletes custom scenario & 404s on repeat
        s_del, del_res = self._delete(f"/api/scenarios/{created['id']}")
        self.assertEqual(s_del, 200)
        self.assertTrue(del_res["ok"])
        _, after_del_body, _ = self._get("/api/scenarios")
        self.assertEqual(json.loads(after_del_body), [])
        with self.assertRaises(urllib.request.HTTPError) as ctx_404:
            self._delete(f"/api/scenarios/{created['id']}")
        self.assertEqual(ctx_404.exception.code, 404)

        # Verify orthopedics case + OSCE exam verdict renders cleanly in HTML operative note
        s_save, saved = self._post(
            "/api/cases",
            {
                "surgeonId": "surg_1",
                "record": {
                    "version": "7.0.0",
                    "procedureType": "orthopedics",
                    "caseId": "midshaft_transverse_femur",
                    "caseLabel": "AO/OTA 32-A3 Midshaft Transverse Femoral Fracture",
                    "completed": True,
                    "durationS": 56.8,
                    "engineSource": "SYNTHETIC",
                    "metrics": {"reductionSafeConfirmed": True, "femoralVascularInjury": False, "sciaticCortexInjury": False, "eblMl": 95.0},
                },
                "assessment": {"verified": True, "compositeScore": 98, "tier": "Attending Ready"},
                "note": {
                    "surgeon": {"name": "Dr. A. Sharma", "role": "PGY-3 Resident", "institution": "Sim Lab"},
                    "patient": {"id": "SIM-OR-1102", "ageSex": "31M", "asa": "ASA IIE"},
                    "procedure": {"type": "orthopedics", "title": "Intramedullary Femoral Shaft Nailing (ORIF)", "caseLabel": "AO/OTA 32-A3 Midshaft Femur"},
                    "osceExam": {
                        "verdict": "OSCE PASS",
                        "title": "PGY-4 Ortho Femur IM Nail OSCE",
                        "durationS": 56.8,
                        "timeLimitS": 210,
                        "passingScore": 88,
                        "reasons": ["All OSCE technical, safety & timing criteria met"],
                    },
                    "safetyChecklist": {
                        "whoTimeOutCompleted": True,
                        "criticalViewOfSafety": {"confirmed": True, "verifiedBeforeClipping": True, "label": "Anatomic Fracture Reduction & Central Ball-Tip Guidewire C-Arm View"},
                    },
                    "operativeFindings": {
                        "reductionAndGuidewire": "Reduction 3/3 (0 mm / 0°) · Guidewire 3/3",
                        "canalReamingAndInterlocks": "Reamed 3/3 (12 mm) · Interlocking Bolts 4/4",
                        "cArmFluoroscopyAlara": "3 shots (4.4 mGy) · Final AP/Lat Confirmed ✓",
                        "femoralVascularInjury": False,
                        "sciaticCortexInjury": False,
                        "complications": ["None recorded"],
                    },
                    "assessment": {"domains": []},
                    "disclaimer": "Synthetic training record only.",
                },
            },
        )
        self.assertEqual(s_save, 201)
        s_note, note_html, _ = self._get(f"/api/cases/{saved['id']}/operative-note")
        self.assertEqual(s_note, 200)
        self.assertIn("Omega Virtual OT 7.0", note_html)
        self.assertIn("OSCE PASS", note_html)
        self.assertIn("Reduction 3/3", note_html)
        self.assertIn("Interlocking Bolts 4/4", note_html)
        self.assertIn("4.4 mGy", note_html)

    def test_surgeon_case_faculty_and_exports(self):
        # Add surgeon profile
        status, surgeon = self._post(
            "/api/surgeons",
            {"name": "Dr. Priya Nair", "role": "Chief Resident (PGY-5)", "institution": "AIIMS Sim Lab"},
        )
        self.assertEqual(status, 201)
        self.assertEqual(surgeon["name"], "Dr. Priya Nair")

        # Save completed case including 5 Hz replayFrames
        case_payload = {
            "surgeonId": surgeon["id"],
            "record": {
                "version": "6.5.0",
                "procedureType": "cholecystectomy",
                "caseId": "standard_cholelithiasis",
                "caseLabel": "Symptomatic Cholelithiasis",
                "completed": True,
                "durationS": 112.4,
                "engineSource": "SYNTHETIC",
                "metrics": {"cvsConfirmed": True, "cbdInjury": False, "eblMl": 14.5},
                "replayFrames": [
                    [0.0, -14.0, 8.0, 18.0, -4.0, "dissector", "exposure", 74, 120, 0.0],
                    [12.4, -18.0, 12.0, 2.0, 4.0, "clipper", "clip_divide", 78, 118, 14.5],
                ],
                "events": [
                    {"s": 0.0, "type": "who_timeout_complete", "detail": "WHO Time-Out completed"},
                    {"s": 12.4, "type": "operation_complete", "detail": "Operation completed"},
                ],
            },
            "assessment": {"verified": True, "compositeScore": 94, "tier": "Attending Ready"},
            "note": {
                "surgeon": {"name": surgeon["name"], "role": surgeon["role"], "institution": surgeon["institution"]},
                "patient": {"id": "SIM-CH-1042", "ageSex": "52F", "asa": "ASA II"},
                "procedure": {"type": "cholecystectomy", "title": "Laparoscopic Cholecystectomy", "caseLabel": "Symptomatic Cholelithiasis"},
                "safetyChecklist": {
                    "whoTimeOutCompleted": True,
                    "criticalViewOfSafety": {"confirmed": True, "verifiedBeforeClipping": True},
                },
                "operativeFindings": {
                    "arteryClipsApplied": 3,
                    "ductClipsApplied": 3,
                    "arteryDivided": True,
                    "ductDivided": True,
                    "gallbladderBedCleared": "5/5",
                    "complications": ["None recorded"],
                },
                "assessment": {
                    "domains": [
                        {"name": "Critical View of Safety & Anatomy", "score": 5.0, "detail": "CVS verified"}
                    ]
                },
                "disclaimer": "Synthetic training record only.",
            },
        }
        s_save, saved = self._post("/api/cases", case_payload)
        self.assertEqual(s_save, 201)
        cid = saved["id"]

        # Submit faculty sign-off (including XSS characters to verify safe HTML escaping)
        s_rev, rev = self._post(
            f"/api/cases/{cid}/review",
            {"reviewer": "Dr. R. Menon <FACS>", "verdict": "Approved", "notes": "Clean CVS & <script>alert(1)</script>"},
        )
        self.assertEqual(s_rev, 200)
        self.assertTrue(rev["ok"])

        # Verify cases list contains persisted faculty verdict
        _, list_body, _ = self._get("/api/cases")
        cases = json.loads(list_body)
        self.assertEqual(len(cases), 1)
        self.assertEqual(cases[0]["compositeScore"], 94)
        self.assertEqual(cases[0]["facultyVerdict"], "Approved")

        # Verify GET /api/cases/<id> returns full persisted record & replayFrames for Operative Replay
        s_detail, detail_body, _ = self._get(f"/api/cases/{cid}")
        self.assertEqual(s_detail, 200)
        detail = json.loads(detail_body)
        self.assertEqual(detail["id"], cid)
        self.assertEqual(len(detail["record"]["replayFrames"]), 2)
        self.assertEqual(detail["record"]["replayFrames"][1][5], "clipper")

        # Verify print-ready operative note HTML escapes untrusted characters
        s_note, note_html, _ = self._get(f"/api/cases/{cid}/operative-note")
        self.assertEqual(s_note, 200)
        self.assertIn("Dr. Priya Nair", note_html)
        self.assertIn("94/100", note_html)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", note_html)
        self.assertNotIn("<script>alert(1)</script>", note_html)

        # Verify CSV export
        s_csv, csv_body, ctype = self._get("/api/export/csv")
        self.assertEqual(s_csv, 200)
        self.assertIn("text/csv", ctype)
        self.assertIn("Dr. Priya Nair", csv_body)
        self.assertIn("Attending Ready", csv_body)


if __name__ == "__main__":
    unittest.main()
