"""Omega Virtual OT 6.5 — Local Desktop Operating Theatre Server & SQLite Case Store.

Binds strictly to loopback (127.0.0.1). Provides persistent surgeon profiles,
OSATS/GOALS case history, faculty sign-off, instructor custom OSCE scenarios,
cohort CSV export, and print-ready HTML/PDF operative notes using Python 3.12
standard library only.
"""
from __future__ import annotations

import argparse
from contextlib import closing
import csv
from datetime import datetime, timezone
import hmac
import html
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import sqlite3
import sys
import threading
import time
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_theatre

ROOT = Path(__file__).resolve().parents[2]
WIN = os.name == "nt"


def default_db_path() -> Path:
    if WIN and os.environ.get("LOCALAPPDATA"):
        return Path(os.environ["LOCALAPPDATA"]) / "Omega/VirtualOT/theatre.db"
    return ROOT / "out/theatre.db"


def detect_live_engines() -> dict:
    sofa = ROOT / "workers/mechanics/sofa"
    pulse = ROOT / "workers/physiology" / ("PulseWorker.exe" if WIN else "PulseWorker")
    return {
        "liveSofa": sofa.exists(),
        "livePulse": pulse.exists(),
    }


class TheatreStore:
    """Thread-safe SQLite store for surgeon profiles, cases, custom OSCE scenarios, and faculty reviews."""

    def __init__(self, db_path: Path):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA journal_mode=WAL")
        return conn

    def _init_schema(self) -> None:
        with closing(self._connect()) as db:
            db.executescript(
                """
                CREATE TABLE IF NOT EXISTS surgeons (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    role TEXT NOT NULL,
                    specialty TEXT NOT NULL DEFAULT 'General Surgery',
                    institution TEXT NOT NULL DEFAULT 'Surgical Simulation Center',
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS cases (
                    id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    surgeon_id TEXT NOT NULL REFERENCES surgeons(id),
                    surgeon_name TEXT NOT NULL,
                    surgeon_role TEXT NOT NULL,
                    case_id TEXT NOT NULL,
                    case_label TEXT NOT NULL,
                    completed INTEGER NOT NULL,
                    verified INTEGER NOT NULL,
                    composite_score INTEGER,
                    tier TEXT NOT NULL,
                    cvs_confirmed INTEGER NOT NULL,
                    cbd_injury INTEGER NOT NULL,
                    ebl_ml REAL NOT NULL,
                    duration_s REAL NOT NULL,
                    engine_source TEXT NOT NULL,
                    faculty_reviewer TEXT,
                    faculty_verdict TEXT,
                    faculty_notes TEXT,
                    faculty_signed_at TEXT,
                    record_json TEXT NOT NULL,
                    note_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS custom_scenarios (
                    id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    title TEXT NOT NULL,
                    procedure_type TEXT NOT NULL,
                    case_id TEXT NOT NULL,
                    time_limit_s INTEGER NOT NULL,
                    passing_score INTEGER NOT NULL,
                    crisis_at_s INTEGER NOT NULL,
                    guides_allowed INTEGER NOT NULL,
                    auto_retract_allowed INTEGER NOT NULL,
                    author TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS lab_scores (
                    id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    surgeon_id TEXT NOT NULL,
                    surgeon_name TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    score INTEGER NOT NULL,
                    grade TEXT NOT NULL,
                    metrics_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS medical_records (
                    id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    modality TEXT NOT NULL,
                    title TEXT NOT NULL,
                    patient_label TEXT NOT NULL,
                    summary_json TEXT NOT NULL
                );
                """
            )
            count = db.execute("SELECT COUNT(*) FROM surgeons").fetchone()[0]
            if count == 0:
                now = datetime.now(timezone.utc).isoformat()
                db.executemany(
                    "INSERT INTO surgeons(id, name, role, specialty, institution, created_at) VALUES (?,?,?,?,?,?)",
                    [
                        ("surg_1", "Dr. A. Sharma", "PGY-3 Resident", "General Surgery", "Surgical Simulation Center", now),
                        ("surg_2", "Dr. E. Chen", "MIS Fellow", "Minimally Invasive Surgery", "Surgical Simulation Center", now),
                    ],
                )
            db.commit()

    def add_medical_record(self, payload: dict) -> dict:
        rid = "med_" + uuid.uuid4().hex[:8]
        now = datetime.now(timezone.utc).isoformat()
        modality = str(payload.get("modality") or "MULTI-MODAL").strip()[:60]
        title = str(payload.get("title") or "Imported Patient Record").strip()[:160]
        patient_label = str(payload.get("patientLabel") or "Local Patient").strip()[:120]
        summary = payload.get("summary") if isinstance(payload.get("summary"), dict) else {}
        with closing(self._connect()) as db:
            db.execute(
                "INSERT INTO medical_records(id, created_at, modality, title, patient_label, summary_json) VALUES (?,?,?,?,?,?)",
                (rid, now, modality, title, patient_label, json.dumps(summary, allow_nan=False)),
            )
            db.commit()
        return {
            "id": rid,
            "createdAt": now,
            "modality": modality,
            "title": title,
            "patientLabel": patient_label,
            "summary": summary,
        }

    def list_medical_records(self, limit: int = 100) -> list[dict]:
        with closing(self._connect()) as db:
            rows = db.execute(
                "SELECT id, created_at, modality, title, patient_label, summary_json FROM medical_records ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "createdAt": r["created_at"],
                    "modality": r["modality"],
                    "title": r["title"],
                    "patientLabel": r["patient_label"],
                    "summary": json.loads(r["summary_json"]),
                }
                for r in rows
            ]

    def get_medical_record(self, record_id: str) -> dict | None:
        with closing(self._connect()) as db:
            r = db.execute(
                "SELECT id, created_at, modality, title, patient_label, summary_json FROM medical_records WHERE id=?",
                (record_id,),
            ).fetchone()
            if not r:
                return None
            return {
                "id": r["id"],
                "createdAt": r["created_at"],
                "modality": r["modality"],
                "title": r["title"],
                "patientLabel": r["patient_label"],
                "summary": json.loads(r["summary_json"]),
            }

    def delete_medical_record(self, record_id: str) -> bool:
        with closing(self._connect()) as db:
            cur = db.execute("DELETE FROM medical_records WHERE id=?", (record_id,))
            db.commit()
            return cur.rowcount > 0

    def add_lab_score(self, payload: dict) -> dict:
        lid = "lab_" + uuid.uuid4().hex[:8]
        now = datetime.now(timezone.utc).isoformat()
        sid = str(payload.get("surgeonId") or "surg_1")[:64]
        sname = str(payload.get("surgeonName") or "Surgeon")[:120]
        mode = str(payload.get("mode") or "incision")[:40]
        score = max(0, min(100, int(payload.get("score") or 0)))
        grade = str(payload.get("grade") or "Recorded")[:60]
        metrics = payload.get("metrics") if isinstance(payload.get("metrics"), dict) else {}
        with closing(self._connect()) as db:
            db.execute(
                "INSERT INTO lab_scores(id, created_at, surgeon_id, surgeon_name, mode, score, grade, metrics_json) VALUES (?,?,?,?,?,?,?,?)",
                (lid, now, sid, sname, mode, score, grade, json.dumps(metrics)),
            )
            db.commit()
        return {
            "id": lid,
            "createdAt": now,
            "surgeonId": sid,
            "surgeonName": sname,
            "mode": mode,
            "score": score,
            "grade": grade,
            "metrics": metrics,
        }

    def list_lab_scores(self) -> list[dict]:
        with closing(self._connect()) as db:
            rows = db.execute(
                "SELECT id, created_at, surgeon_id, surgeon_name, mode, score, grade, metrics_json FROM lab_scores ORDER BY created_at DESC LIMIT 200"
            ).fetchall()
            out = []
            for r in rows:
                out.append(
                    {
                        "id": r["id"],
                        "createdAt": r["created_at"],
                        "surgeonId": r["surgeon_id"],
                        "surgeonName": r["surgeon_name"],
                        "mode": r["mode"],
                        "score": r["score"],
                        "grade": r["grade"],
                        "metrics": json.loads(r["metrics_json"]),
                    }
                )
            return out

    def export_research_dataset(self) -> dict:
        import hashlib
        anon = lambda sid: "subj_" + hashlib.sha256(str(sid).encode("utf-8")).hexdigest()[:12]
        with closing(self._connect()) as db:
            case_rows = db.execute(
                "SELECT id, created_at, surgeon_id, surgeon_role, case_id, case_label, completed, verified, composite_score, tier, cvs_confirmed, cbd_injury, ebl_ml, duration_s, record_json FROM cases ORDER BY created_at ASC"
            ).fetchall()
        cases_out = []
        for r in case_rows:
            rec = json.loads(r["record_json"])
            cases_out.append(
                {
                    "caseRecordId": r["id"],
                    "timestampUtc": r["created_at"],
                    "subjectHash": anon(r["surgeon_id"]),
                    "trainingLevel": r["surgeon_role"],
                    "procedureType": rec.get("procedureType", "cholecystectomy"),
                    "caseId": r["case_id"],
                    "completed": bool(r["completed"]),
                    "timelineVerified": bool(r["verified"]),
                    "osatsScore": r["composite_score"],
                    "tier": r["tier"],
                    "safetyViewConfirmed": bool(r["cvs_confirmed"]),
                    "criticalInjury": bool(r["cbd_injury"]),
                    "eblMl": r["ebl_ml"],
                    "durationS": r["duration_s"],
                    "replayFrameCount": len(rec.get("replayFrames") or []),
                }
            )
        labs_out = [
            {
                "labId": l["id"],
                "timestampUtc": l["createdAt"],
                "subjectHash": anon(l["surgeonId"]),
                "mode": l["mode"],
                "score": l["score"],
                "grade": l["grade"],
                "metrics": l["metrics"],
            }
            for l in self.list_lab_scores()
        ]
        return {
            "schema": "omega-virtual-ot-research-v9.0",
            "generatedUtc": datetime.now(timezone.utc).isoformat(),
            "disclaimer": "De-identified synthetic surgical simulation telemetry for educational research & construct validity studies only.",
            "caseCount": len(cases_out),
            "labSkillCount": len(labs_out),
            "cases": cases_out,
            "labSkills": labs_out,
        }

    def list_surgeons(self) -> list[dict]:
        with closing(self._connect()) as db:
            rows = db.execute(
                "SELECT id, name, role, specialty, institution, created_at FROM surgeons ORDER BY created_at ASC"
            ).fetchall()
            return [dict(r) for r in rows]

    def add_surgeon(self, name: str, role: str, specialty: str = "General Surgery", institution: str = "Surgical Simulation Center") -> dict:
        clean_name = (name or "").strip()[:120]
        if not clean_name:
            raise ValueError("Surgeon name is required")
        clean_role = (role or "Surgical Resident").strip()[:80]
        clean_spec = (specialty or "General Surgery").strip()[:80]
        clean_inst = (institution or "Surgical Simulation Center").strip()[:120]
        sid = "surg_" + uuid.uuid4().hex[:8]
        now = datetime.now(timezone.utc).isoformat()
        with closing(self._connect()) as db:
            db.execute(
                "INSERT INTO surgeons(id, name, role, specialty, institution, created_at) VALUES (?,?,?,?,?,?)",
                (sid, clean_name, clean_role, clean_spec, clean_inst, now),
            )
            db.commit()
        return {
            "id": sid,
            "name": clean_name,
            "role": clean_role,
            "specialty": clean_spec,
            "institution": clean_inst,
            "created_at": now,
        }

    def save_case(self, payload: dict) -> dict:
        record = payload.get("record") or {}
        assessment = payload.get("assessment") or {}
        note = payload.get("note") or {}
        metrics = record.get("metrics") or {}
        surgeon_id = str(payload.get("surgeonId") or "surg_1")
        now = datetime.now(timezone.utc).isoformat()
        cid = "case_" + uuid.uuid4().hex[:10]

        with closing(self._connect()) as db:
            row = db.execute("SELECT name, role FROM surgeons WHERE id=?", (surgeon_id,)).fetchone()
            if row is None:
                surgeon_id = "surg_1"
                row = db.execute("SELECT name, role FROM surgeons WHERE id=?", (surgeon_id,)).fetchone()
            surgeon_name = row["name"] if row else str(payload.get("surgeonName") or "Unspecified")
            surgeon_role = row["role"] if row else str(payload.get("surgeonRole") or "Resident")

            db.execute(
                """
                INSERT INTO cases(
                    id, created_at, surgeon_id, surgeon_name, surgeon_role,
                    case_id, case_label, completed, verified, composite_score, tier,
                    cvs_confirmed, cbd_injury, ebl_ml, duration_s, engine_source,
                    record_json, note_json
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """,
                (
                    cid,
                    now,
                    surgeon_id,
                    surgeon_name,
                    surgeon_role,
                    str(record.get("caseId") or "standard_cholelithiasis"),
                    str(record.get("caseLabel") or "Laparoscopic Cholecystectomy"),
                    1 if record.get("completed") else 0,
                    1 if assessment.get("verified") else 0,
                    assessment.get("compositeScore"),
                    str(assessment.get("tier") or "Incomplete"),
                    1 if (metrics.get("cvsConfirmed") or metrics.get("baseViewConfirmed") or metrics.get("edgesConfirmed") or metrics.get("mpoConfirmed") or metrics.get("pleuralEntryConfirmed") or metrics.get("bougieConfirmed") or metrics.get("trachealConfirmed") or metrics.get("retroperitonealConfirmed") or metrics.get("cranialSafetyConfirmed") or metrics.get("hysterotomySafeConfirmed") or metrics.get("reductionSafeConfirmed") or metrics.get("limaSafeConfirmed")) else 0,
                    1 if (metrics.get("cbdInjury") or metrics.get("ureterInjury") or metrics.get("nerveVeinInjury") or metrics.get("sutureBlowout") or metrics.get("doomViolation") or metrics.get("painViolation") or metrics.get("vanInjury") or metrics.get("organInjury") or metrics.get("spleenInjury") or metrics.get("strictureInjury") or metrics.get("carotidInjury") or metrics.get("posteriorWallInjury") or metrics.get("smvInjury") or metrics.get("duodenumUreterInjury") or metrics.get("sinusInjury") or metrics.get("corticalPlunge") or metrics.get("bladderInjury") or metrics.get("uterineArteryInjury") or metrics.get("femoralVascularInjury") or metrics.get("sciaticCortexInjury") or metrics.get("lvWallInjury") or metrics.get("phrenicInjury")) else 0,
                    float(metrics.get("eblMl") or 0.0),
                    float(record.get("durationS") or 0.0),
                    str(record.get("engineSource") or "SYNTHETIC"),
                    json.dumps(record, allow_nan=False),
                    json.dumps(note, allow_nan=False),
                ),
            )
            db.commit()
        return {"id": cid, "createdAt": now}

    def list_scenarios(self, limit: int = 100) -> list[dict]:
        with closing(self._connect()) as db:
            rows = db.execute(
                """
                SELECT id, created_at, title, procedure_type, case_id, time_limit_s,
                       passing_score, crisis_at_s, guides_allowed, auto_retract_allowed, author
                FROM custom_scenarios ORDER BY created_at DESC LIMIT ?
                """,
                (limit,),
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "createdAt": r["created_at"],
                    "title": r["title"],
                    "procedureType": r["procedure_type"],
                    "caseId": r["case_id"],
                    "timeLimitS": r["time_limit_s"],
                    "passingScore": r["passing_score"],
                    "crisisAtS": r["crisis_at_s"],
                    "guidesAllowed": bool(r["guides_allowed"]),
                    "autoRetractAllowed": bool(r["auto_retract_allowed"]),
                    "author": r["author"],
                }
                for r in rows
            ]

    def add_scenario(self, payload: dict) -> dict:
        valid_procs = (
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
        )
        proc = str(payload.get("procedureType") or "cholecystectomy")
        if proc not in valid_procs:
            proc = "cholecystectomy"
        title = str(payload.get("title") or "Custom Surgical OSCE Station").strip()[:120]
        if not title:
            title = "Custom Surgical OSCE Station"
        case_id = str(payload.get("caseId") or "").strip()[:80]
        time_limit_s = max(30, min(900, int(payload.get("timeLimitS") or 240)))
        passing_score = max(60, min(100, int(payload.get("passingScore") or 85)))
        crisis_at_s = max(0, min(600, int(payload.get("crisisAtS") or 0)))
        guides_allowed = 1 if payload.get("guidesAllowed") else 0
        auto_retract_allowed = 1 if payload.get("autoRetractAllowed") else 0
        author = str(payload.get("author") or "Attending Instructor").strip()[:80]
        sid = "scn_" + uuid.uuid4().hex[:8]
        now = datetime.now(timezone.utc).isoformat()
        with closing(self._connect()) as db:
            db.execute(
                """
                INSERT INTO custom_scenarios(
                    id, created_at, title, procedure_type, case_id, time_limit_s,
                    passing_score, crisis_at_s, guides_allowed, auto_retract_allowed, author
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?)
                """,
                (
                    sid,
                    now,
                    title,
                    proc,
                    case_id,
                    time_limit_s,
                    passing_score,
                    crisis_at_s,
                    guides_allowed,
                    auto_retract_allowed,
                    author,
                ),
            )
            db.commit()
        return {
            "id": sid,
            "createdAt": now,
            "title": title,
            "procedureType": proc,
            "caseId": case_id,
            "timeLimitS": time_limit_s,
            "passingScore": passing_score,
            "crisisAtS": crisis_at_s,
            "guidesAllowed": bool(guides_allowed),
            "autoRetractAllowed": bool(auto_retract_allowed),
            "author": author,
        }

    def delete_scenario(self, scenario_id: str) -> bool:
        with closing(self._connect()) as db:
            cur = db.execute("DELETE FROM custom_scenarios WHERE id=?", (scenario_id,))
            db.commit()
            return cur.rowcount > 0

    def list_cases(self, limit: int = 100) -> list[dict]:
        with closing(self._connect()) as db:
            rows = db.execute(
                """
                SELECT id, created_at, surgeon_id, surgeon_name, surgeon_role,
                       case_id, case_label, completed, verified, composite_score, tier,
                       cvs_confirmed, cbd_injury, ebl_ml, duration_s, engine_source,
                       faculty_reviewer, faculty_verdict, faculty_notes, faculty_signed_at
                FROM cases ORDER BY created_at DESC LIMIT ?
                """,
                (limit,),
            ).fetchall()
            out = []
            for r in rows:
                out.append(
                    {
                        "id": r["id"],
                        "createdAt": r["created_at"],
                        "surgeonId": r["surgeon_id"],
                        "surgeonName": r["surgeon_name"],
                        "surgeonRole": r["surgeon_role"],
                        "caseId": r["case_id"],
                        "caseLabel": r["case_label"],
                        "completed": bool(r["completed"]),
                        "verified": bool(r["verified"]),
                        "compositeScore": r["composite_score"],
                        "tier": r["tier"],
                        "cvsConfirmed": bool(r["cvs_confirmed"]),
                        "cbdInjury": bool(r["cbd_injury"]),
                        "eblMl": r["ebl_ml"],
                        "durationS": r["duration_s"],
                        "engineSource": r["engine_source"],
                        "facultyReviewer": r["faculty_reviewer"],
                        "facultyVerdict": r["faculty_verdict"],
                        "facultyNotes": r["faculty_notes"],
                        "facultySignedAt": r["faculty_signed_at"],
                    }
                )
            return out

    def get_case(self, case_id: str) -> dict | None:
        with closing(self._connect()) as db:
            r = db.execute("SELECT * FROM cases WHERE id=?", (case_id,)).fetchone()
            if not r:
                return None
            return dict(r)

    def review_case(self, case_id: str, reviewer: str, verdict: str, notes: str) -> bool:
        clean_verdict = verdict if verdict in ("Approved", "Supervised", "Remediation") else "Supervised"
        now = datetime.now(timezone.utc).isoformat()
        with closing(self._connect()) as db:
            cur = db.execute(
                """
                UPDATE cases
                SET faculty_reviewer=?, faculty_verdict=?, faculty_notes=?, faculty_signed_at=?
                WHERE id=?
                """,
                ((reviewer or "Attending Faculty").strip()[:120], clean_verdict, (notes or "").strip()[:2000], now, case_id),
            )
            db.commit()
            return cur.rowcount > 0

    def export_csv(self) -> str:
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "case_uid",
                "created_at",
                "surgeon",
                "role",
                "case_id",
                "case_label",
                "completed",
                "verified",
                "osats_score",
                "tier",
                "cvs_confirmed",
                "cbd_injury",
                "ebl_ml",
                "duration_s",
                "engine_source",
                "faculty_verdict",
                "faculty_reviewer",
                "faculty_notes",
            ]
        )
        for c in self.list_cases(limit=1000):
            writer.writerow(
                [
                    c["id"],
                    c["createdAt"],
                    c["surgeonName"],
                    c["surgeonRole"],
                    c["caseId"],
                    c["caseLabel"],
                    c["completed"],
                    c["verified"],
                    "" if c["compositeScore"] is None else c["compositeScore"],
                    c["tier"],
                    c["cvsConfirmed"],
                    c["cbdInjury"],
                    c["eblMl"],
                    c["durationS"],
                    c["engineSource"],
                    c["facultyVerdict"] or "",
                    c["facultyReviewer"] or "",
                    c["facultyNotes"] or "",
                ]
            )
        return buf.getvalue()


def render_operative_note_html(row: dict) -> str:
    note = json.loads(row["note_json"])
    esc = html.escape
    assessment = note.get("assessment") or {}
    domains = assessment.get("domains") or []
    findings = note.get("operativeFindings") or {}
    safety = note.get("safetyChecklist") or {}
    cvs = safety.get("criticalViewOfSafety") or {}
    patient = note.get("patient") or {}
    surgeon = note.get("surgeon") or {}
    proc = note.get("procedure") or {}

    domain_rows = "".join(
        f"<tr><td>{esc(str(d.get('name', '')))}</td>"
        f"<td><b>{d.get('score', 0):.1f} / 5.0</b></td>"
        f"<td>{esc(str(d.get('detail', '')))}</td></tr>"
        for d in domains
    )
    faculty_html = (
        f"<p><b>Attending Verdict:</b> {esc(row['faculty_verdict'])} &nbsp;·&nbsp; "
        f"<b>Reviewer:</b> {esc(row['faculty_reviewer'] or '')} &nbsp;·&nbsp; "
        f"<b>Signed:</b> {esc(row['faculty_signed_at'] or '')}</p>"
        f"<p><b>Comments:</b> {esc(row['faculty_notes'] or 'None')}</p>"
        if row.get("faculty_verdict")
        else "<p><i>Pending faculty review sign-off.</i></p>"
    )

    osce = note.get("osceExam") or {}
    osce_html = (
        f"<h2>Timed OSCE Examination Result</h2>"
        f"<p><b>Verdict:</b> {esc(str(osce.get('verdict', '')))} — {esc(str(osce.get('title', '')))} "
        f"({osce.get('durationS', 0)}s / {osce.get('timeLimitS', 0)}s limit · Pass ≥ {osce.get('passingScore', 85)})<br>"
        f"<b>Summary:</b> {esc(' · '.join(osce.get('reasons') or []))}</p>"
        if osce
        else ""
    )

    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Operative Note · {esc(row['id'])}</title>
<style>
  body {{ font: 13px/1.55 Georgia, 'Times New Roman', serif; color: #11202c; max-width: 820px; margin: 24px auto; padding: 0 22px 40px; }}
  h1 {{ font: 700 22px system-ui, sans-serif; margin: 0; color: #092536; }}
  h2 {{ font: 700 13px system-ui, sans-serif; letter-spacing: 1px; text-transform: uppercase; color: #135969; border-bottom: 1px solid #c5d6e0; padding-bottom: 4px; margin-top: 20px; }}
  .meta {{ display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; background: #f3f7fa; border: 1px solid #d4e0e8; padding: 12px 14px; border-radius: 6px; margin-top: 12px; font-family: system-ui, sans-serif; font-size: 12.5px; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 8px; font-family: system-ui, sans-serif; font-size: 12.5px; }}
  th, td {{ border: 1px solid #cfdbe4; padding: 7px 9px; text-align: left; }}
  th {{ background: #ebf2f7; }}
  .badge {{ display: inline-block; padding: 3px 9px; border-radius: 99px; font: 700 12px system-ui, sans-serif; background: #d9f5ee; color: #07473c; }}
  .print-btn {{ float: right; padding: 8px 14px; font: 600 13px system-ui, sans-serif; background: #0e4c60; color: #fff; border: 0; border-radius: 6px; cursor: pointer; }}
  .disclaimer {{ margin-top: 26px; font: 11px system-ui, sans-serif; color: #546e80; border-top: 1px dashed #b9cad6; padding-top: 10px; }}
  @media print {{ .print-btn {{ display: none; }} body {{ margin: 0; }} }}
</style></head>
<body>
  <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
  <h1>Omega Virtual OT 9.0 — Simulated Operative Note</h1>
  <div style="font:600 12px system-ui,sans-serif;color:#4a677a;margin-top:2px">Record ID: {esc(row['id'])} · Generated {esc(row['created_at'])}</div>

  <div class="meta">
    <div><b>Surgeon:</b> {esc(str(surgeon.get('name', row['surgeon_name'])))} ({esc(str(surgeon.get('role', row['surgeon_role'])))})</div>
    <div><b>Institution:</b> {esc(str(surgeon.get('institution', 'Surgical Simulation Center')))}</div>
    <div><b>Patient (Synthetic):</b> {esc(str(patient.get('id', 'SIM')))} ({esc(str(patient.get('ageSex', '')))}, {esc(str(patient.get('asa', '')))})</div>
    <div><b>Procedure:</b> {esc(str(proc.get('title', 'Laparoscopic Cholecystectomy')))} — {esc(str(proc.get('caseLabel', row['case_label'])))}</div>
    <div><b>Operative Time:</b> {row['duration_s']:.1f} s ({esc(row['engine_source'])})</div>
    <div><b>OSATS Composite:</b> <span class="badge">{'Incomplete' if row['composite_score'] is None else f"{row['composite_score']}/100"} · {esc(row['tier'])}</span></div>
  </div>

  {osce_html}

  <h2>Safety Checklist &amp; Anatomical Safety View</h2>
  <p><b>WHO Surgical Safety Time-Out:</b> {'Completed prior to incision' if safety.get('whoTimeOutCompleted') else 'Incomplete'}<br>
  <b>{esc(str(cvs.get('label', 'Strasberg Critical View of Safety')))}:</b> {'Confirmed (verified prior to ligation/clipping/suturing/tacking/insertion/stapling/delivery/locking)' if cvs.get('confirmed') and cvs.get('verifiedBeforeClipping') else 'NOT verified prior to ligation/clipping/suturing/tacking/insertion/stapling/delivery/locking'}</p>

  <h2>Operative Findings &amp; Hemostasis</h2>
  <p>{(
      f"<b>Appendiceal Artery:</b> {'Secured' if findings.get('arteryControlled') else 'Uncontrolled'} · Mesoappendix {'Divided' if findings.get('mesoappendixDivided') else 'Intact'}<br>"
      f"<b>Cecal-Appendiceal Base Ligatures:</b> {esc(str(findings.get('baseLigaturesApplied', 0)))}/3 · Appendix {'Divided cleanly' if findings.get('appendixDivided') else 'Not divided'}<br>"
      f"<b>Specimen Retrieval:</b> {'Retrieved in Endobag' if findings.get('specimenBagged') else 'Pending'} · <b>Residual RLQ Fluid:</b> {esc(str(findings.get('residualPurulentMl', 0)))} mL<br>"
  ) if proc.get('type') == 'appendectomy' else (
      f"<b>Vascular Control:</b> Proximal {'Clamped' if findings.get('proximalClamped') else 'Open'} · Distal {'Clamped' if findings.get('distalClamped') else 'Open'}<br>"
      f"<b>Arterial Repair:</b> {esc(str(findings.get('suturesPlaced', 0)))}/6 continuous 5-0 Prolene sutures · <b>Clamp Ischemia Time:</b> {esc(str(findings.get('clampTimeS', 0)))} s<br>"
      f"<b>De-Air Sequence:</b> {'Distal clamp released first ✓' if findings.get('distalUnclampedFirst') else 'Non-standard'} · <b>Distal Doppler:</b> {'Triphasic confirmed ✓' if findings.get('dopplerVerified') else 'Not confirmed'}<br>"
  ) if proc.get('type') == 'vascular' else (
      f"<b>Peritoneal Flap &amp; Sac Reduction:</b> Flap {esc(str(findings.get('peritonealFlapCleared', '0/3')))} · Sac/Cord {esc(str(findings.get('sacReducedAndParietalized', '0/3')))}<br>"
      f"<b>15×10 cm Polypropylene Mesh:</b> {'Deployed ✓' if findings.get('meshDeployed') else 'Not deployed'} · <b>Safe Tacks:</b> {esc(str(findings.get('safeTacksPlaced', '0/4')))}<br>"
      f"<b>Peritoneal Closure:</b> {esc(str(findings.get('peritonealClosureStitches', '0/3')))} stitches · <b>No-Tack Zones:</b> Doom {'VIOLATED' if findings.get('triangleOfDoomViolation') else 'Spared ✓'} · Pain {'VIOLATED' if findings.get('triangleOfPainViolation') else 'Spared ✓'}<br>"
  ) if proc.get('type') == 'hernia' else (
      f"<b>5th ICS Entry &amp; Blunt Kelly Dissection:</b> {esc(str(findings.get('skinIncisionAndKellyLayers', '')))}<br>"
      f"<b>Chest Tube Placement &amp; Fixation:</b> {esc(str(findings.get('chestTubeAdvancement', '')))} · <b>0-Silk Stay Sutures:</b> {esc(str(findings.get('silkStaySutures', '0/2')))}<br>"
      f"<b>Lung Re-Expansion &amp; Tidaling:</b> {esc(str(findings.get('lungExpansionPct', 0)))}% expanded · <b>Water-Seal:</b> {'Confirmed ✓' if findings.get('waterSealVerified') else 'Pending'} · <b>VAN / Diaphragm:</b> {'INJURY!' if (findings.get('vanInjury') or findings.get('organInjury')) else 'Protected ✓'}<br>"
  ) if proc.get('type') == 'thoracostomy' else (
      f"<b>Greater Curvature Mobilization:</b> {esc(str(findings.get('greaterCurvatureMobilized', '0/4')))} · <b>36 Fr Bougie:</b> {'Calibrated ✓' if findings.get('bougieCalibrated') else 'Pending'}<br>"
      f"<b>Linear EndoGIA Stapler:</b> {esc(str(findings.get('stapleLoadsFired', '0/5')))} · <b>Methylene-Blue Leak Test:</b> {esc(str(findings.get('methyleneBlueLeakTest', '0/2')))}<br>"
      f"<b>Remnant Specimen:</b> {'Extracted ✓' if findings.get('specimenExtracted') else 'Pending'} · <b>Spleen / Incisura:</b> {'INJURY / STRICTURE!' if (findings.get('spleenInjury') or findings.get('strictureInjury')) else 'Intact &amp; Patent ✓'}<br>"
  ) if proc.get('type') == 'gastrectomy' else (
      f"<b>Midline Skin &amp; Cricothyroid Membrane:</b> {esc(str(findings.get('midlineIncisionAndMembrane', '')))} · <b>Bougie Ring Clicks:</b> {'Confirmed ✓' if findings.get('bougieConfirmed') else 'Pending'}<br>"
      f"<b>Airway Tube &amp; Fixation:</b> {esc(str(findings.get('ettPlacement', '')))} · <b>Flange Sutures:</b> {esc(str(findings.get('flangeFixationSutures', '0/2')))}<br>"
      f"<b>BVM &amp; EtCO₂ Capnography:</b> {'Square-Wave EtCO2 Confirmed ✓' if findings.get('ventilationEtCO2Confirmed') else 'Pending'} · <b>Final SpO₂:</b> {esc(str(findings.get('finalSpo2Pct', 0)))}% · <b>Carotid / Trachea:</b> {'INJURY!' if (findings.get('carotidInjury') or findings.get('posteriorWallInjury')) else 'Intact ✓'}<br>"
  ) if proc.get('type') == 'cricothyroidotomy' else (
      f"<b>Medial Toldt &amp; Flexure Mobilization:</b> {esc(str(findings.get('medialAndLateralMobilization', '')))} · <b>Ileocolic Pedicle:</b> {esc(str(findings.get('ileocolicPedicleControl', '')))}<br>"
      f"<b>Resection &amp; Anastomosis:</b> {esc(str(findings.get('stapledResectionAnastomosis', '')))} · <b>ICG NIR Perfusion:</b> {'Brisk Green Confirmed ✓' if findings.get('icgPerfusionVerified') else 'Pending'}<br>"
      f"<b>En-Bloc Specimen:</b> {'Extracted ✓' if findings.get('specimenExtracted') else 'Pending'} · <b>SMV / Duodenum / Ureter:</b> {'INJURY!' if (findings.get('smvInjury') or findings.get('duodenumUreterInjury')) else 'Protected ✓'}<br>"
  ) if proc.get('type') == 'colectomy' else (
      f"<b>Pterion Exposure &amp; Burr Hole Craniotomy:</b> {esc(str(findings.get('pterionExposureAndBurrHole', '')))} · <b>EDH Evacuation:</b> {esc(str(findings.get('epiduralClotEvacuation', '')))}<br>"
      f"<b>MMA Bipolar Control &amp; Dural Tack-Ups:</b> {esc(str(findings.get('mmaBipolarHemostasis', '')))} · <b>Tack-Ups:</b> {esc(str(findings.get('duralTackUpSutures', '0/3')))}<br>"
      f"<b>Neuro-Physiology:</b> {esc(str(findings.get('finalIcpAndCppMmHg', '')))} · <b>Sinus / Cortex:</b> {'INJURY!' if (findings.get('sinusInjury') or findings.get('corticalPlunge')) else 'Protected ✓'}<br>"
  ) if proc.get('type') == 'craniotomy' else (
      f"<b>Bladder Flap &amp; Kerr Hysterotomy:</b> {esc(str(findings.get('bladderFlapAndKerrHysterotomy', '')))} · <b>Neonate Delivery:</b> {esc(str(findings.get('neonatalDeliveryAndApgar', '')))}<br>"
      f"<b>Placenta &amp; 0-Vicryl Closure:</b> {esc(str(findings.get('placentaAndHysterotomyClosure', '')))} · <b>Uterine Tone:</b> {esc(str(findings.get('uterineToneAndUterotonics', '')))}<br>"
      f"<b>Bladder Dome / Uterine Arteries:</b> {'INJURY!' if (findings.get('bladderInjury') or findings.get('uterineArteryInjury')) else 'Protected ✓'}<br>"
  ) if proc.get('type') == 'cesarean' else (
      f"<b>Reduction &amp; Guidewire:</b> {esc(str(findings.get('reductionAndGuidewire', '')))} · <b>Reaming &amp; Bolts:</b> {esc(str(findings.get('canalReamingAndInterlocks', '')))}<br>"
      f"<b>C-Arm Fluoroscopy (ALARA):</b> {esc(str(findings.get('cArmFluoroscopyAlara', '')))}<br>"
      f"<b>Femoral NV / Sciatic Safety:</b> {'INJURY!' if (findings.get('femoralVascularInjury') or findings.get('sciaticCortexInjury')) else 'Protected ✓'}<br>"
  ) if proc.get('type') == 'orthopedics' else (
      f"<b>LAD Exposure &amp; Intracoronary Shunt:</b> {esc(str(findings.get('ladExposureAndArteriotomy', '')))}<br>"
      f"<b>LIMA-to-LAD Anastomosis:</b> {esc(str(findings.get('limaToLadAnastomosis', '')))} · <b>TTFM Graft Flowmetry:</b> {esc(str(findings.get('ttfmGraftFlowmetry', '')))}<br>"
      f"<b>LV Free Wall / Phrenic Pedicle:</b> {'INJURY!' if (findings.get('lvWallInjury') or findings.get('phrenicInjury')) else 'Protected ✓'}<br>"
  ) if proc.get('type') == 'cabg' else (
      f"<b>Cystic Artery:</b> {esc(str(findings.get('arteryClipsApplied', 0)))}/3 titanium clips · {'Divided cleanly' if findings.get('arteryDivided') else 'Not divided'}<br>"
      f"<b>Cystic Duct:</b> {esc(str(findings.get('ductClipsApplied', 0)))}/3 titanium clips · {'Divided cleanly' if findings.get('ductDivided') else 'Not divided'}<br>"
      f"<b>Gallbladder Bed Dissection:</b> {esc(str(findings.get('gallbladderBedCleared', '0/5')))} attachments cleared<br>"
  )}<b>Estimated Blood Loss (EBL):</b> {row['ebl_ml']:.1f} mL<br>
  <b>Intra-Operative Complications:</b> {esc(', '.join(findings.get('complications') or ['None recorded']))}</p>

  <h2>OSATS / GOALS Competency Evaluation</h2>
  <table>
    <thead><tr><th>Competency Domain</th><th>Score</th><th>Observed Evidence</th></tr></thead>
    <tbody>{domain_rows}</tbody>
  </table>

  <h2>Faculty Sign-Off</h2>
  {faculty_html}

  <div class="disclaimer">{esc(str(note.get('disclaimer', 'Synthetic training record only. No clinical credentialing use.')))}</div>
</body></html>"""


TRANSCRIPT_SPECIALTIES = [
    ("cholecystectomy", "Laparoscopic Cholecystectomy", ("standard_cholelithiasis", "acute_cholecystitis", "short_cystic_duct"), ("chole", "gallbladder")),
    ("appendectomy", "Laparoscopic Appendectomy", ("uncomplicated_appendicitis", "retrocecal_appendicitis", "perforated_appendicitis"), ("append",)),
    ("vascular", "Vascular Trauma & Arterial Repair", ("femoral_laceration", "brachial_transection", "carotid_penetrating"), ("vascular", "arterial", "carotid", "brachial")),
    ("hernia", "Inguinal Hernia Repair (TAPP)", ("indirect_inguinal", "direct_inguinal", "incarcerated_inguinal"), ("hernia", "tapp", "inguinal")),
    ("thoracostomy", "Emergency Tube Thoracostomy", ("tension_pneumothorax", "traumatic_hemothorax", "empyema_loculated"), ("thorac", "pneumothorax", "hemothorax")),
    ("gastrectomy", "Laparoscopic Sleeve Gastrectomy", ("standard_obesity", "short_gastric_adhesions", "hiatal_crura_obesity"), ("gastrect", "sleeve", "bariatric")),
    ("cricothyroidotomy", "Emergency Cricothyroidotomy (CICO)", ("facial_trauma_cico", "edematous_anaphylaxis_cico", "hematoma_neck_cico"), ("cric", "airway", "cico")),
    ("colectomy", "Right Hemicolectomy (CME + ICG)", ("cecal_adenocarcinoma", "hepatic_flexure_tumor", "obstructing_ascending_mass"), ("colect", "colon", "hemicolect")),
    ("craniotomy", "Burr Hole Craniotomy (EDH)", ("temporal_edh_lucid", "herniating_edh_blown_pupil", "fracture_sinus_adjacent_edh"), ("cranio", "burr", "epidural", "edh")),
    ("cesarean", "Emergency C-Section & PPH Control", ("fetal_distress_stat", "placenta_previa_pph", "arrest_of_descent_repeat"), ("cesarean", "c-section", "hysterotomy", "placenta")),
    ("orthopedics", "Femoral Shaft IM Nailing (ORIF)", ("midshaft_transverse_femur", "comminuted_spiral_femur", "subtrochanteric_proximal_femur"), ("femur", "fracture", "nail", "ortho")),
    ("cabg", "Off-Pump CABG (LIMA-to-LAD)", ("proximal_lad_stenosis", "left_main_triple_vessel", "calcified_intramyocardial_lad"), ("cabg", "lima", "lad", "coronary")),
]


def _infer_transcript_specialty(case_row: dict) -> str:
    cid = str(case_row.get("caseId") or "").lower()
    lbl = str(case_row.get("caseLabel") or "").lower()
    for sp_id, _, prefixes, _ in TRANSCRIPT_SPECIALTIES:
        if any(cid.startswith(p) for p in prefixes):
            return sp_id
    for sp_id in ("orthopedics", "cabg", "cesarean", "craniotomy", "colectomy", "cricothyroidotomy", "gastrectomy", "thoracostomy", "hernia", "vascular", "appendectomy", "cholecystectomy"):
        entry = next(x for x in TRANSCRIPT_SPECIALTIES if x[0] == sp_id)
        if any(k in lbl for k in entry[3]):
            return sp_id
    return "cholecystectomy"


def render_curriculum_transcript_html(store: TheatreStore, surgeon_id: str | None = None) -> str:
    esc = html.escape
    surgeons = store.list_surgeons()
    all_cases = store.list_cases(limit=1000)
    target_surgeon = None
    if surgeon_id and surgeon_id != "ALL":
        target_surgeon = next((s for s in surgeons if s["id"] == surgeon_id), None)
        cases = [c for c in all_cases if c["surgeonId"] == surgeon_id]
    else:
        cases = all_cases

    generated = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    trainee_header = (
        f"{target_surgeon['name']} ({target_surgeon['role']}) · {target_surgeon['institution']}"
        if target_surgeon
        else f"Full Program Cohort ({len(surgeons)} Surgeons)"
    )

    rows_html = []
    autonomous_count = 0
    for sp_id, sp_label, _, _ in TRANSCRIPT_SPECIALTIES:
        sp_cases = [c for c in cases if _infer_transcript_specialty(c) == sp_id]
        completed = [c for c in sp_cases if c["completed"] and c["compositeScore"] is not None]
        scores = [int(c["compositeScore"]) for c in completed]
        best = max(scores) if scores else None
        mean = round(sum(scores) / len(scores), 1) if scores else None
        safety_pct = round(sum(1 for c in completed if c["cvsConfirmed"]) / len(completed) * 100) if completed else None
        mean_ebl = round(sum(float(c["eblMl"] or 0) for c in completed) / len(completed)) if completed else None
        attending_passes = sum(1 for c in completed if c["compositeScore"] >= 90 and not c["cbdInjury"])
        if attending_passes >= 1:
            level = "Autonomous"
            autonomous_count += 1
        elif best is not None and best >= 80:
            level = "Indirect Supervision"
        elif completed:
            level = "Direct Supervision"
        else:
            level = "Not Started"
        badge_cls = "ok" if level == "Autonomous" else "warn" if level != "Not Started" else "muted"
        rows_html.append(
            f"<tr><td><b>{esc(sp_label)}</b></td>"
            f"<td><span class='badge {badge_cls}'>{esc(level)}</span></td>"
            f"<td>{len(completed)}</td>"
            f"<td>{'—' if best is None else f'{best}/100'}</td>"
            f"<td>{'—' if mean is None else f'{mean:.1f}'}</td>"
            f"<td>{'—' if safety_pct is None else f'{safety_pct}%'}</td>"
            f"<td>{'—' if mean_ebl is None else f'{mean_ebl} mL'}</td></tr>"
        )

    total_sp = len(TRANSCRIPT_SPECIALTIES)
    completion_pct = round((autonomous_count / total_sp) * 100) if total_sp else 0
    completed_all = [c for c in cases if c["completed"] and c["compositeScore"] is not None]
    cohort_mean = f"{sum(c['compositeScore'] for c in completed_all) / len(completed_all):.1f}/100" if completed_all else "—"

    recent_rows = "".join(
        f"<tr><td>{esc(str(c['createdAt'])[:16].replace('T', ' '))}</td>"
        f"<td>{esc(c['surgeonName'])}</td>"
        f"<td>{esc(c['caseLabel'])}</td>"
        f"<td><b>{c['compositeScore'] if c['compositeScore'] is not None else 'Inc.'}</b></td>"
        f"<td>{esc(c['tier'])}</td>"
        f"<td>{esc(c['facultyVerdict'] or 'Pending')}</td></tr>"
        for c in cases[:18]
    ) or "<tr><td colspan='6' style='text-align:center;color:#5f7889'>No surgical cases logged yet.</td></tr>"

    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Omega Virtual OT 9.0 — 12-Specialty Competency Transcript</title>
<style>
  body {{ font: 13px/1.5 system-ui, -apple-system, sans-serif; color: #10212e; max-width: 920px; margin: 24px auto; padding: 0 22px 40px; }}
  h1 {{ font-size: 22px; margin: 0; color: #092536; }}
  h2 {{ font-size: 13px; letter-spacing: 0.9px; text-transform: uppercase; color: #135969; border-bottom: 1px solid #c5d6e0; padding-bottom: 4px; margin-top: 22px; }}
  .summary {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 14px; }}
  .kpi {{ background: #f3f7fa; border: 1px solid #d4e0e8; border-radius: 8px; padding: 10px 12px; }}
  .kpi .lbl {{ font-size: 10.5px; text-transform: uppercase; color: #546e80; }}
  .kpi .val {{ font-size: 20px; font-weight: 800; color: #092536; margin-top: 2px; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12.5px; }}
  th, td {{ border: 1px solid #cfdbe4; padding: 7px 9px; text-align: left; }}
  th {{ background: #ebf2f7; }}
  .badge {{ display: inline-block; padding: 2px 8px; border-radius: 99px; font-weight: 700; font-size: 11px; }}
  .badge.ok {{ background: #d5f6eb; color: #064d3e; }}
  .badge.warn {{ background: #fff0d4; color: #7a4500; }}
  .badge.muted {{ background: #e8eef3; color: #516676; }}
  .print-btn {{ float: right; padding: 8px 14px; font-weight: 600; background: #0e4c60; color: #fff; border: 0; border-radius: 6px; cursor: pointer; }}
  .disclaimer {{ margin-top: 24px; font-size: 11px; color: #546e80; border-top: 1px dashed #b9cad6; padding-top: 10px; }}
  @media print {{ .print-btn {{ display: none; }} body {{ margin: 0; }} }}
</style></head>
<body>
  <button class="print-btn" onclick="window.print()">Print / Save PDF Transcript</button>
  <h1>Omega Virtual OT 9.0 — 12-Specialty Competency Transcript</h1>
  <div style="font-size:12.5px;color:#4a677a;margin-top:3px"><b>Trainee / Scope:</b> {esc(trainee_header)} &nbsp;·&nbsp; <b>Generated:</b> {esc(generated)}</div>

  <div class="summary">
    <div class="kpi"><div class="lbl">Curriculum Readiness</div><div class="val">{completion_pct}%</div></div>
    <div class="kpi"><div class="lbl">Autonomous Specialties</div><div class="val">{autonomous_count} / {total_sp}</div></div>
    <div class="kpi"><div class="lbl">Completed Cases</div><div class="val">{len(completed_all)}</div></div>
    <div class="kpi"><div class="lbl">Mean OSATS Score</div><div class="val">{cohort_mean}</div></div>
  </div>

  <h2>12-Specialty ACGME / OSATS Entrustment Matrix</h2>
  <table>
    <thead><tr><th>Surgical Specialty</th><th>Entrustment Level</th><th>Completed</th><th>Best OSATS</th><th>Mean OSATS</th><th>Safety View</th><th>Mean EBL</th></tr></thead>
    <tbody>{''.join(rows_html)}</tbody>
  </table>

  <h2>Recent Operative Log &amp; Faculty Sign-Offs</h2>
  <table>
    <thead><tr><th>Timestamp (UTC)</th><th>Surgeon</th><th>Case Scenario</th><th>Score</th><th>Tier</th><th>Faculty</th></tr></thead>
    <tbody>{recent_rows}</tbody>
  </table>

  <div class="disclaimer">Synthetic multi-specialty surgical simulation competency transcript generated by Omega Virtual OT 9.0. For educational tracking and simulation debriefing only — not validated for clinical credentialing or patient care.</div>
</body></html>"""


class LivePulseBridge:
    """Optional bridge to a local Pulse 4.4.1 worker when present in workers/physiology."""

    def __init__(self):
        import subprocess
        import threading
        self._subprocess = subprocess
        self._lock = threading.Lock()
        self.worker = ROOT / "workers/physiology" / ("PulseWorker.exe" if WIN else "PulseWorker")
        self.data = ROOT / "workers/physiology/data"
        self.baseline = self.data / "states/StandardMale.json"
        self.available = self.worker.exists() and self.data.exists() and self.baseline.exists()
        self.proc = None
        self.seq = 2

    def step(self, level: int = 0) -> dict:
        if not self.available:
            raise RuntimeError("Local Pulse 4.4.1 runtime is not staged under workers/physiology")
        clean_level = max(0, min(2, int(level)))
        with self._lock:
            if self.proc is None or self.proc.poll() is not None:
                log_path = ROOT / "out/pulse_theatre.log"
                log_path.parent.mkdir(parents=True, exist_ok=True)
                self.proc = self._subprocess.Popen(
                    [str(self.worker), "--liver", str(self.baseline), str(log_path)],
                    cwd=str(self.data),
                    stdin=self._subprocess.PIPE,
                    stdout=self._subprocess.PIPE,
                    stderr=self._subprocess.DEVNULL,
                )
                ready = self.proc.stdout.readline().decode("ascii", errors="replace").strip()
                if not ready.startswith("READY 2 PULSE"):
                    self.close()
                    raise RuntimeError(f"Unexpected Pulse handshake: {ready}")
                self.seq = 2
            self.proc.stdin.write(f"ADVANCE {self.seq} 1 {clean_level}\n".encode("ascii"))
            self.proc.stdin.flush()
            self.seq += 2
            line = self.proc.stdout.readline().decode("ascii", errors="replace").strip().split()
            if len(line) != 9 or line[0] != "PULSE":
                self.close()
                raise RuntimeError("Invalid Pulse response frame")
            hr, rr, sys_bp, dia_bp, spo2, loss_ml = map(float, line[3:9])
            return {"source": "PULSE", "hr": hr, "rr": rr, "sys": sys_bp, "dia": dia_bp, "spo2": spo2, "eblMl": loss_ml}

    def close(self) -> None:
        if self.proc is not None:
            try:
                if self.proc.poll() is None:
                    self.proc.stdin.write(b"STOP\n")
                    self.proc.stdin.flush()
                    self.proc.wait(timeout=2)
            except Exception:
                self.proc.kill()
            self.proc = None


def create_server(
    host: str = "127.0.0.1",
    port: int = 0,
    db_path: Path | None = None,
    attending_pin: str = "2026",
    require_attending_pin: bool = False,
) -> ThreadingHTTPServer:
    store = TheatreStore(db_path or default_db_path())
    pulse_bridge = LivePulseBridge()
    bundle_path = ROOT / "out/theatre/omega-theatre.html"
    build_theatre.build_bundle(bundle_path)
    page_bytes = bundle_path.read_bytes()
    team_lock = threading.Lock()
    team_events: list[dict] = []
    team_seq = {"n": 0}
    auth_lock = threading.Lock()
    auth_failures: dict[str, list[float]] = {}
    AUTH_MAX_FAILURES = 8
    AUTH_WINDOW_S = 60.0

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            pass

        def _send_security_headers(self):
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "SAMEORIGIN")
            self.send_header("Referrer-Policy", "no-referrer")

        def _send_json(self, data, status: int = 200):
            body = json.dumps(data, allow_nan=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self._send_security_headers()
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> dict:
            length = int(self.headers.get("Content-Length") or "0")
            if length <= 0 or length > 2_000_000:
                raise ValueError("Invalid JSON body size")
            return json.loads(self.rfile.read(length).decode("utf-8"))

        def _check_attending_pin(self, body: dict | None = None) -> bool:
            hdr_pin = self.headers.get("X-Attending-Pin")
            body_pin = (body or {}).get("attendingPin") if isinstance(body, dict) else None
            supplied = hdr_pin if hdr_pin is not None else body_pin
            if supplied is None:
                return not require_attending_pin
            return hmac.compare_digest(str(supplied), str(attending_pin))

        def do_GET(self):
            from urllib.parse import parse_qs
            if "?" in self.path:
                path, query_str = self.path.split("?", 1)
                query = parse_qs(query_str)
            else:
                path, query = self.path, {}
            if path == "/favicon.ico":
                self.send_response(204)
                self.end_headers()
                return
            if path in ("/", "/index.html"):
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self._send_security_headers()
                self.send_header("Content-Length", str(len(page_bytes)))
                self.end_headers()
                self.wfile.write(page_bytes)
                return
            if path == "/api/status":
                engines = detect_live_engines()
                self._send_json(
                    {
                        "version": "9.5.0",
                        "dbPath": str(store.db_path),
                        "attendingPinRequired": require_attending_pin,
                        "teamSync": True,
                        "labScores": True,
                        "researchExport": True,
                        "medicalDataImport": True,
                        "volumeMesh3d": True,
                        "voiceAssistant": True,
                        "procedures": [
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
                        **engines,
                    }
                )
                return
            if path == "/api/team/events":
                try:
                    since = int((query.get("since") or ["0"])[0])
                except ValueError:
                    since = 0
                with team_lock:
                    fresh = [e for e in team_events if e["seq"] > since]
                    latest = team_seq["n"]
                self._send_json({"events": fresh, "latestSeq": latest})
                return
            if path == "/api/transcript":
                surgeon_id = (query.get("surgeon_id") or [None])[0]
                transcript_html = render_curriculum_transcript_html(store, surgeon_id=surgeon_id).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self._send_security_headers()
                self.send_header("Content-Length", str(len(transcript_html)))
                self.end_headers()
                self.wfile.write(transcript_html)
                return
            if path == "/api/surgeons":
                self._send_json(store.list_surgeons())
                return
            if path == "/api/cases":
                self._send_json(store.list_cases())
                return
            if path == "/api/scenarios":
                self._send_json(store.list_scenarios())
                return
            if path == "/api/lab-scores":
                self._send_json(store.list_lab_scores())
                return
            if path == "/api/medical-records":
                self._send_json(store.list_medical_records())
                return
            if path.startswith("/api/medical-records/") and path.count("/") == 3:
                rid = path.split("/")[3]
                rec = store.get_medical_record(rid)
                if not rec:
                    self._send_json({"error": "Medical record not found"}, 404)
                    return
                self._send_json(rec)
                return
            if path == "/api/export/csv":
                csv_bytes = store.export_csv().encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/csv; charset=utf-8")
                self.send_header("Content-Disposition", 'attachment; filename="omega-cohort-cases.csv"')
                self.send_header("Content-Length", str(len(csv_bytes)))
                self.end_headers()
                self.wfile.write(csv_bytes)
                return
            if path == "/api/export/research-json":
                ds_bytes = json.dumps(store.export_research_dataset(), indent=2, allow_nan=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Disposition", 'attachment; filename="omega-research-dataset-v9.json"')
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(ds_bytes)))
                self.end_headers()
                self.wfile.write(ds_bytes)
                return
            if path.startswith("/api/cases/") and path.endswith("/operative-note"):
                cid = path.split("/")[3]
                row = store.get_case(cid)
                if not row:
                    self._send_json({"error": "Case not found"}, 404)
                    return
                note_html = render_operative_note_html(row).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(note_html)))
                self.end_headers()
                self.wfile.write(note_html)
                return
            if path.startswith("/api/cases/") and path.count("/") == 3:
                cid = path.split("/")[3]
                row = store.get_case(cid)
                if not row:
                    self._send_json({"error": "Case not found"}, 404)
                    return
                self._send_json(
                    {
                        "id": row["id"],
                        "createdAt": row["created_at"],
                        "surgeonId": row["surgeon_id"],
                        "surgeonName": row["surgeon_name"],
                        "surgeonRole": row["surgeon_role"],
                        "caseId": row["case_id"],
                        "caseLabel": row["case_label"],
                        "completed": bool(row["completed"]),
                        "verified": bool(row["verified"]),
                        "compositeScore": row["composite_score"],
                        "tier": row["tier"],
                        "cvsConfirmed": bool(row["cvs_confirmed"]),
                        "eblMl": row["ebl_ml"],
                        "durationS": row["duration_s"],
                        "record": json.loads(row["record_json"]),
                        "note": json.loads(row["note_json"]),
                    }
                )
                return
            self._send_json({"error": "Not found"}, 404)

        def do_POST(self):
            path = self.path.split("?", 1)[0]
            try:
                body = self._read_json()
                if path == "/api/auth/verify":
                    client_ip = (self.client_address[0] if self.client_address else "local")
                    now_ts = time.monotonic()
                    with auth_lock:
                        recent = [t for t in auth_failures.get(client_ip, []) if now_ts - t < AUTH_WINDOW_S]
                        auth_failures[client_ip] = recent
                        if len(recent) >= AUTH_MAX_FAILURES:
                            self._send_json(
                                {"ok": False, "error": "Too many failed PIN attempts. Retry in 60 seconds."},
                                429,
                            )
                            return
                    pin = str(body.get("pin") or "")
                    if hmac.compare_digest(pin, str(attending_pin)):
                        with auth_lock:
                            auth_failures.pop(client_ip, None)
                        self._send_json({"ok": True, "role": "attending"})
                    else:
                        with auth_lock:
                            auth_failures.setdefault(client_ip, []).append(now_ts)
                        self._send_json({"ok": False, "error": "Invalid Attending Instructor PIN"}, 403)
                    return
                if path == "/api/team/action":
                    with team_lock:
                        team_seq["n"] += 1
                        evt = {
                            "seq": team_seq["n"],
                            "ts": datetime.now(timezone.utc).isoformat(),
                            "role": str(body.get("role") or "surgeon"),
                            "sender": str(body.get("sender") or "OR Team"),
                            "action": str(body.get("action") or "note"),
                            "payload": body.get("payload") if isinstance(body.get("payload"), dict) else {},
                        }
                        team_events.append(evt)
                        if len(team_events) > 80:
                            del team_events[:-80]
                    self._send_json({"ok": True, "event": evt}, 201)
                    return
                if path == "/api/live/pulse/step":
                    if not pulse_bridge.available:
                        self._send_json({"livePulse": False, "error": "Local Pulse 4.4.1 runtime not staged"}, 503)
                        return
                    self._send_json(pulse_bridge.step(body.get("level", 0)))
                    return
                if path == "/api/surgeons":
                    created = store.add_surgeon(
                        body.get("name", ""),
                        body.get("role", "Surgical Resident"),
                        body.get("specialty", "General Surgery"),
                        body.get("institution", "Surgical Simulation Center"),
                    )
                    self._send_json(created, 201)
                    return
                if path == "/api/cases":
                    saved = store.save_case(body)
                    self._send_json(saved, 201)
                    return
                if path == "/api/scenarios":
                    created = store.add_scenario(body)
                    self._send_json(created, 201)
                    return
                if path == "/api/lab-scores":
                    saved = store.add_lab_score(body)
                    self._send_json(saved, 201)
                    return
                if path == "/api/medical-records":
                    saved = store.add_medical_record(body)
                    self._send_json(saved, 201)
                    return
                if path.startswith("/api/cases/") and path.endswith("/review"):
                    if not self._check_attending_pin(body):
                        self._send_json({"error": "Valid Attending Instructor PIN required for Faculty Sign-Off"}, 403)
                        return
                    cid = path.split("/")[3]
                    ok = store.review_case(
                        cid,
                        body.get("reviewer", ""),
                        body.get("verdict", "Supervised"),
                        body.get("notes", ""),
                    )
                    if not ok:
                        self._send_json({"error": "Case not found"}, 404)
                        return
                    self._send_json({"ok": True, "id": cid})
                    return
                self._send_json({"error": "Not found"}, 404)
            except Exception as exc:
                self._send_json({"error": str(exc)}, 400)

        def do_DELETE(self):
            path = self.path.split("?", 1)[0]
            if path.startswith("/api/scenarios/") and path.count("/") == 3:
                if not self._check_attending_pin(None):
                    self._send_json({"error": "Valid Attending Instructor PIN required to delete scenarios"}, 403)
                    return
                sid = path.split("/")[3]
                if not store.delete_scenario(sid):
                    self._send_json({"error": "Scenario not found"}, 404)
                    return
                self._send_json({"ok": True, "deleted": sid})
                return
            if path.startswith("/api/medical-records/") and path.count("/") == 3:
                rid = path.split("/")[3]
                if not store.delete_medical_record(rid):
                    self._send_json({"error": "Medical record not found"}, 404)
                    return
                self._send_json({"ok": True, "deleted": rid})
                return
            self._send_json({"error": "Not found"}, 404)

    return ThreadingHTTPServer((host, port), Handler)


def main() -> int:
    parser = argparse.ArgumentParser(description="Omega Virtual OT 9.0 Desktop Operating Theatre Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8760)
    parser.add_argument("--db", type=Path, default=None)
    parser.add_argument("--attending-pin", default="2026", help="PIN protecting Attending Sign-Off & scenario deletion")
    parser.add_argument("--require-attending-pin", action="store_true", help="Strictly require X-Attending-Pin header")
    args = parser.parse_args()

    server = create_server(
        args.host,
        args.port,
        args.db,
        attending_pin=args.attending_pin,
        require_attending_pin=args.require_attending_pin,
    )
    addr, bound_port = server.server_address
    print(f"Omega Virtual OT 9.0 Operating Theatre listening on http://{addr}:{bound_port}/", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
