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
        self.assertIn("Omega Virtual OT 9.5", body)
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
        self.assertIn("OmegaCabg", body)
        self.assertIn("OmegaCoach", body)
        self.assertIn("OmegaBody3D", body)
        self.assertIn("OmegaMechanics80", body)
        self.assertIn("OmegaPBR", body)
        self.assertIn("OmegaDeformable", body)
        self.assertIn("OmegaDicomVolume", body)
        self.assertIn("OmegaMedicalImport", body)
        self.assertIn("OmegaVolume3D", body)
        self.assertIn("OmegaXRHaptics", body)
        self.assertIn("OmegaProcedureSpecs", body)
        self.assertIn("OmegaRegistry", body)
        self.assertIn("OmegaExam", body)
        self.assertIn("OmegaReplay", body)
        self.assertIn("OmegaCurriculum", body)

        with urllib.request.urlopen(self.base + "/api/status", timeout=5) as resp:
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(resp.headers.get("X-Frame-Options"), "SAMEORIGIN")
            self.assertEqual(resp.headers.get("Referrer-Policy"), "no-referrer")
            data = json.loads(resp.read().decode("utf-8"))
        self.assertEqual(data["version"], "9.5.0")
        self.assertTrue(data["teamSync"])
        self.assertTrue(data["labScores"])
        self.assertTrue(data["researchExport"])
        self.assertTrue(data["medicalDataImport"])
        self.assertTrue(data["volumeMesh3d"])
        self.assertTrue(data["voiceAssistant"])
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
                "cabg",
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

        # Persist a custom instructor OSCE scenario (including cabg!)
        s_post, created = self._post(
            "/api/scenarios",
            {
                "title": "PGY-5 Off-Pump LIMA-to-LAD CABG OSCE",
                "procedureType": "cabg",
                "caseId": "proximal_lad_stenosis",
                "timeLimitS": 240,
                "passingScore": 88,
                "crisisAtS": 0,
                "guidesAllowed": False,
                "autoRetractAllowed": False,
                "author": "Dr. A. Sharma",
            },
        )
        self.assertEqual(s_post, 201)
        self.assertTrue(created["id"].startswith("scn_"))
        self.assertEqual(created["procedureType"], "cabg")
        self.assertEqual(created["guidesAllowed"], False)

        # Verify GET /api/scenarios returns persisted scenario
        s_list, body_list, _ = self._get("/api/scenarios")
        self.assertEqual(s_list, 200)
        scenarios = json.loads(body_list)
        self.assertEqual(len(scenarios), 1)
        self.assertEqual(scenarios[0]["title"], "PGY-5 Off-Pump LIMA-to-LAD CABG OSCE")
        self.assertEqual(scenarios[0]["timeLimitS"], 240)

        # Verify DELETE /api/scenarios/<id> deletes custom scenario & 404s on repeat
        s_del, del_res = self._delete(f"/api/scenarios/{created['id']}")
        self.assertEqual(s_del, 200)
        self.assertTrue(del_res["ok"])
        _, after_del_body, _ = self._get("/api/scenarios")
        self.assertEqual(json.loads(after_del_body), [])
        with self.assertRaises(urllib.request.HTTPError) as ctx_404:
            self._delete(f"/api/scenarios/{created['id']}")
        self.assertEqual(ctx_404.exception.code, 404)

        # Verify CABG case + OSCE exam verdict renders cleanly in HTML operative note & /api/transcript
        s_save, saved = self._post(
            "/api/cases",
            {
                "surgeonId": "surg_1",
                "record": {
                    "version": "7.2.0",
                    "procedureType": "cabg",
                    "caseId": "proximal_lad_stenosis",
                    "caseLabel": "Proximal 95% LAD Critical Stenosis (OPCAB)",
                    "completed": True,
                    "durationS": 68.4,
                    "engineSource": "SYNTHETIC",
                    "metrics": {"limaSafeConfirmed": True, "lvWallInjury": False, "phrenicInjury": False, "eblMl": 110.0},
                },
                "assessment": {"verified": True, "compositeScore": 98, "tier": "Attending Ready"},
                "note": {
                    "surgeon": {"name": "Dr. A. Sharma", "role": "PGY-3 Resident", "institution": "Sim Lab"},
                    "patient": {"id": "SIM-CT-1201", "ageSex": "62M", "asa": "ASA III"},
                    "procedure": {"type": "cabg", "title": "Off-Pump CABG (LIMA-to-LAD)", "caseLabel": "Proximal 95% LAD Critical Stenosis"},
                    "osceExam": {
                        "verdict": "OSCE PASS",
                        "title": "PGY-5 Off-Pump LIMA-to-LAD CABG OSCE",
                        "durationS": 68.4,
                        "timeLimitS": 240,
                        "passingScore": 88,
                        "reasons": ["All OSCE technical, safety & timing criteria met"],
                    },
                    "safetyChecklist": {
                        "whoTimeOutCompleted": True,
                        "criticalViewOfSafety": {"confirmed": True, "verifiedBeforeClipping": True, "label": "Brisk LIMA Free-Flow & Clean Mid-LAD Arteriotomy Safety View"},
                    },
                    "operativeFindings": {
                        "ladExposureAndArteriotomy": "Epicardial 3/3 · Arteriotomy 3/3 · IC Shunt 3/3",
                        "limaToLadAnastomosis": "6/6 Bites (8-0 Prolene Parachute)",
                        "ttfmGraftFlowmetry": "54 mL/min · PI 1.4 · Final ST +0.1 mm ✓",
                        "lvWallInjury": False,
                        "phrenicInjury": False,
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
        self.assertIn("Omega Virtual OT 9.0", note_html)
        self.assertIn("OSCE PASS", note_html)
        self.assertIn("6/6 Bites (8-0 Prolene Parachute)", note_html)
        self.assertIn("54 mL/min", note_html)

        # Verify Printable 12-Specialty Competency Transcript endpoint (cohort & single-surgeon filter)
        s_tr, tr_html, tr_ctype = self._get("/api/transcript?surgeon_id=surg_1")
        self.assertEqual(s_tr, 200)
        self.assertIn("text/html", tr_ctype)
        self.assertIn("12-Specialty Competency Transcript", tr_html)
        self.assertIn("Dr. A. Sharma", tr_html)
        self.assertIn("Off-Pump CABG (LIMA-to-LAD)", tr_html)
        self.assertIn("1 / 12", tr_html)
        self.assertIn("Autonomous", tr_html)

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

    def test_attending_pin_auth_and_live_team_sync(self):
        # Valid Attending PIN succeeds
        s_ok, ok_data = self._post("/api/auth/verify", {"pin": "2026"})
        self.assertEqual(s_ok, 200)
        self.assertTrue(ok_data["ok"])
        self.assertEqual(ok_data["role"], "attending")

        # Invalid Attending PIN returns 403
        with self.assertRaises(urllib.request.HTTPError) as ctx:
            self._post("/api/auth/verify", {"pin": "0000"})
        self.assertEqual(ctx.exception.code, 403)

        # Broadcast live OR team action (Anesthesiologist -> Surgeon)
        s_act, act_data = self._post(
            "/api/team/action",
            {"role": "anesthesiologist", "sender": "Dr. Lee", "action": "drug", "payload": {"drugId": "prbc"}},
        )
        self.assertEqual(s_act, 201)
        self.assertTrue(act_data["ok"])
        seq = act_data["event"]["seq"]
        self.assertGreaterEqual(seq, 1)

        # Poll team events since 0
        s_ev, ev_body, _ = self._get("/api/team/events?since=0")
        self.assertEqual(s_ev, 200)
        ev_data = json.loads(ev_body)
        self.assertEqual(ev_data["latestSeq"], seq)
        self.assertEqual(ev_data["events"][-1]["payload"]["drugId"], "prbc")

    def test_lab_scores_and_research_dataset_export(self):
        # Persist a Freehand Incision & Suturing Lab score
        s_post, created = self._post(
            "/api/lab-scores",
            {
                "surgeonId": "surg_1",
                "surgeonName": "Dr. A. Sharma",
                "mode": "incision",
                "score": 93,
                "grade": "Attending Precision",
                "metrics": {"rmseMm": 0.42, "coveragePct": 98, "depthConsistencyPct": 96},
            },
        )
        self.assertEqual(s_post, 201)
        self.assertTrue(created["id"].startswith("lab_"))
        self.assertEqual(created["score"], 93)

        # Verify GET /api/lab-scores lists persisted score
        s_list, body_list, _ = self._get("/api/lab-scores")
        self.assertEqual(s_list, 200)
        scores = json.loads(body_list)
        self.assertEqual(len(scores), 1)
        self.assertEqual(scores[0]["grade"], "Attending Precision")

        # Verify anonymized research dataset JSON export strips PII names
        s_res, res_body, ctype = self._get("/api/export/research-json")
        self.assertEqual(s_res, 200)
        self.assertIn("application/json", ctype)
        ds = json.loads(res_body)
        self.assertEqual(ds["schema"], "omega-virtual-ot-research-v9.0")
        self.assertEqual(ds["labSkillCount"], 1)
        self.assertTrue(ds["labSkills"][0]["subjectHash"].startswith("subj_"))
        self.assertNotIn("Dr. A. Sharma", res_body)

    def test_medical_records_local_persistence(self):
        s_post, created = self._post(
            "/api/medical-records",
            {
                "modality": "MR+ECG+FHIR",
                "title": "Brain T2-FLAIR MRI + 12-Lead ECG + Lab Panel",
                "patientLabel": "Rajesh Verma (PT-9901)",
                "summary": {"labCount": 4, "abnormalCount": 2, "ecg": {"hrBpm": 76}},
            },
        )
        self.assertEqual(s_post, 201)
        self.assertTrue(created["id"].startswith("med_"))

        s_list, body_list, _ = self._get("/api/medical-records")
        self.assertEqual(s_list, 200)
        recs = json.loads(body_list)
        self.assertEqual(len(recs), 1)
        self.assertEqual(recs[0]["modality"], "MR+ECG+FHIR")
        self.assertEqual(recs[0]["summary"]["ecg"]["hrBpm"], 76)

        # Verify GET /api/medical-records/<id> reloads the exact saved record
        s_one, body_one, _ = self._get(f"/api/medical-records/{created['id']}")
        self.assertEqual(s_one, 200)
        one = json.loads(body_one)
        self.assertEqual(one["id"], created["id"])
        self.assertEqual(one["patientLabel"], "Rajesh Verma (PT-9901)")

        # Verify missing record returns 404
        with self.assertRaises(urllib.request.HTTPError) as ctx_nf:
            self._get("/api/medical-records/med_missing_999")
        self.assertEqual(ctx_nf.exception.code, 404)

        s_del, del_res = self._delete(f"/api/medical-records/{created['id']}")
        self.assertEqual(s_del, 200)
        self.assertTrue(del_res["ok"])
        _, after_body, _ = self._get("/api/medical-records")
        self.assertEqual(json.loads(after_body), [])

    def test_auth_pin_rate_limit_and_volume3d_bundle(self):
        # Verify OmegaVolume3D and ORVoiceAssistant are bundled into the served HTML
        s_html, html_body, _ = self._get("/")
        self.assertEqual(s_html, 200)
        self.assertIn("OmegaVolume3D", html_body)
        self.assertIn("ORVoiceAssistant", html_body)
        self.assertIn("volumeMeshBtn", html_body)
        self.assertIn("voiceCmdBtn", html_body)

        # Trigger 8 invalid PIN attempts (403), then verify 9th is rate-limited with 429
        for _ in range(8):
            with self.assertRaises(urllib.request.HTTPError) as ctx:
                self._post("/api/auth/verify", {"pin": "9999"})
            self.assertEqual(ctx.exception.code, 403)
        with self.assertRaises(urllib.request.HTTPError) as ctx_rl:
            self._post("/api/auth/verify", {"pin": "9999"})
        self.assertEqual(ctx_rl.exception.code, 429)


if __name__ == "__main__":
    unittest.main()
