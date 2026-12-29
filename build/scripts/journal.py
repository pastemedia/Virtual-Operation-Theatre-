"""Archive verified engineering probes as independent time series for replay."""
import csv
import json
import sqlite3
from pathlib import Path
from contextlib import closing
from diagnose import check_mechanics, check_pulse, digest, require


def records(folder):
    traces = json.loads((folder/"sofa1/mechanics.json").read_text())
    check_mechanics(traces)
    with (folder/"pulse1.csv").open(newline="") as stream:
        pulse = list(csv.DictReader(stream))
    check_pulse(pulse)
    for scene, rows in traces.items():
        for row in rows:
            yield scene, row["step"], row["ns"], json.dumps(row, sort_keys=True)
    for row in pulse:
        yield "Pulse", int(row["step"]), round(float(row["elapsed_s"])*1e9), json.dumps(row, sort_keys=True)


def archive(folder, database):
    report = json.loads((folder/"report.json").read_text())
    for name in ("mechanics", "physiology"):
        require(report["probes"][name]["status"] == "PASS", "Incomplete diagnostic run")
    for name in ("sofa1/mechanics.json", "pulse1.csv"):
        require(report["files"][name] == digest(folder/name), "Trace hash mismatch")
    data = list(records(folder))
    run = report["run"]
    with closing(sqlite3.connect(database)) as db:
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript("""
          CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, report TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS samples(
            run TEXT REFERENCES runs(id), series TEXT, step INTEGER CHECK(step>0),
            ns INTEGER CHECK(ns>0), payload TEXT NOT NULL,
            PRIMARY KEY(run,series,step), UNIQUE(run,series,ns));
        """)
        with db:
            db.execute("INSERT INTO runs VALUES (?,?)", (run, json.dumps(report)))
            db.executemany("INSERT INTO samples VALUES (?,?,?,?,?)", ((run, *row) for row in data))
            replay = db.execute("SELECT series,step,ns,payload FROM samples WHERE run=? ORDER BY series,step", (run,))
            require(list(replay) == sorted(data), "Replay mismatch")
        require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "Database integrity")
    return len(data)


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("database", type=Path)
    args = p.parse_args()
    print("Recorded and replayed", archive(args.folder, args.database), "samples")
