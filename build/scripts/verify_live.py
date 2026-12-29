"""Independently verify a completed Godot --live-check journal."""
import argparse
import csv
import json
import math
from pathlib import Path
import sqlite3
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from diagnose import CHANNELS, check_pulse, digest, require


def verify_pad(frames, edges, linked=False):
    """Replay both spring banks in scalar arithmetic, independent of SOFA."""
    require(len(edges) == 100, "Missing deformation frames")
    x = [0.] * 34
    v = [0.] * 34
    tips = [-.05, 0., .05, 0.]
    widths = []
    error = 0.
    for frame, (index, data) in zip(frames, edges, strict=True):
        measured = json.loads(data)
        require(index == frame[0] and isinstance(measured, list) and len(measured)==34,
                "Wrong deformation frame")
        start = x.copy()
        for i, value in enumerate(measured):
            side, row = divmod(i,17)
            sign = 2*side-1
            tx, ty = tips[side*2:side*2+2]
            d2, h = min(((tx-sign*w)**2 + (ty-y)**2, y)
                        for w,y in ((.034,.016),(.018,0.),(.034,-.016)))
            shape = max(0.,1.-((8-row)-h*250)**2/16)**2
            force = sign*.032*max(0.,1.-d2/.012**2)*shape - .30*v[i]
            if linked:
                left = start[i-1] if row else start[i]
                right = start[i+1] if row < 16 else start[i]
                force += .8*(left+right-2*start[i])
            for _ in range(20):
                v[i] += .1*(force-4*x[i])
                x[i] += .001*v[i]
            require(type(value) in (float,int) and abs(x[i]-value) < 1e-9, "Pad dynamics mismatch")
            error = max(error,abs(x[i]-value))
        tips = json.loads(frame[3])
        widths.append(1000*max(b-a for a,b in zip(measured[:17],measured[17:])))
    require(all(12 < widths[i] < 18 for i in (19,39,59)) and widths[-1] < .1,
            "Missing traction or release")
    return dict(peak_added_mm=max(widths), residual_mm=widths[-1], max_error_m=error)


def verify(path, reference, baseline):
    db = sqlite3.connect(path.resolve().as_uri()+"?mode=ro", uri=True)
    try:
        require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "Damaged journal")
        [(session, status, state)] = db.execute("SELECT * FROM attempts")
        require(session == path.parent.name and status == "finished" and state == digest(baseline),
                "Session, baseline or completion mismatch")
        require(list(db.execute("SELECT * FROM controls ORDER BY id")) ==
                [(26,500000000,"pause"), (27,500000000,"resume")], "Pause or resume mismatch")
        version = db.execute("PRAGMA user_version").fetchone()[0]
        require(version in (0,3,4), "Unknown journal version")
        elastic = db.execute("PRAGMA table_info(deformation)").fetchone() is not None
        require(elastic == (version >= 3), "Deformation schema mismatch")
        if version == 4:
            transfers = list(db.execute("SELECT * FROM transfer ORDER BY id"))
            require(len(transfers)==100, "Incomplete transfer")
        if elastic:
            edges = list(db.execute("SELECT * FROM deformation ORDER BY id"))
        phantom = db.execute("PRAGMA table_info(alignment)").fetchone() is not None
        if phantom:
            progress = list(db.execute("SELECT * FROM alignment ORDER BY id"))
            require(len(progress) == 100, "Incomplete phantom")
        frames = list(db.execute("SELECT * FROM windows ORDER BY id"))
    finally:
        db.close()
    with reference.open(newline="") as source:
        rows = list(csv.DictReader(source))
    check_pulse(rows)
    require(len(frames) == 100 and float(rows[0]["dt_s"]) == .02, "Incomplete timeline")
    delta = {c: 0. for c in CHANNELS}
    errors, timings = [], []
    expected = [-.05, 0., .05, 0.]
    for k, (frame, row) in enumerate(zip(frames, rows), 1):
        index, ns, axes, points, values, m, p, latency = frame
        require(index == (k if k <= 25 else k+2) and ns == m == p == k*20000000, "Frame drift")
        sign = 1 if k <= 50 else -1
        command = [sign,0,-sign,0]
        if phantom:
            # Independent oracle for the scripted path. The third last
            # moving sample enters each 5 mm disc at a 4.53 mm offset.
            phase = (k-1)//20
            dx,dy = [(1,1),(1,-1),(-1,-1),(-1,1),(0,0)][phase]
            command = [dx,dy,-dx,dy] if (k-1)%20 < 10 else [0]*4
            done = sum(k >= end for end in (17,37,57))
            dwell = sum(k-start+1 for start in (8,28,48) if start <= k < start+9)
            require(progress[k-1] == (index,done,dwell), "Alignment mismatch")
        require(json.loads(axes) == command, "Control mismatch")
        expected = [x+v*.0016 for x,v in zip(expected,command)]
        for a, b in zip(json.loads(points), expected, strict=True):
            require(abs(a-b) < 1e-9, "SOFA trajectory mismatch")
            errors.append(abs(a-b))
        if version == 4:
            ident, grip, raw = transfers[k-1]
            snapshot = json.loads(raw)
            held = 11 <= k <= 57
            mode = ("held" if held else "placed" if k >= 58 else "contact" if k >= 8 else "free")
            y = -.016 if k >= 58 else .016
            target = expected if held else [-.034,y,.034,y]
            require(ident==index and json.loads(grip)==[int(held)]*2 and
                    snapshot["states"]==[mode]*2 and snapshot["blocked"] is False and
                    math.dist(snapshot["beads"],target)<1e-9, "Transfer mismatch")
        obs = json.loads(values)
        require(set(obs) == set(CHANNELS) and 0 <= obs["oxygen_fraction"] <= 1, "Channel mismatch")
        for c in CHANNELS:
            diff = abs(obs[c]-float(row[c]))
            require(math.isfinite(diff) and diff <= 1e-10, "Pulse regression "+c)
            delta[c] = max(delta[c], diff)
        require(math.isfinite(latency) and latency >= 0, "Invalid latency")
        timings.append(latency)
    return dict(placed=2 if version==4 else None, pad=verify_pad(frames, edges, version==4) if elastic else None, session=session, baseline_sha256=state, reference_sha256=digest(reference),
                journal_sha256=digest(path), frames=len(frames), virtual_ns=ns,
                pause_resume_ns=500000000, max_error_m=max(errors), pulse_max_abs_delta=delta,
                worker_pair_p95_ms=sorted(timings)[94],
                worker_pair_p50_ms=sorted(timings)[49], worker_pair_p99_ms=sorted(timings)[98],
                completed_pairs=progress[-1][1] if phantom else None)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for key in ("journal", "reference", "baseline"):
        parser.add_argument(key, type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.journal, args.reference, args.baseline), indent=2))
