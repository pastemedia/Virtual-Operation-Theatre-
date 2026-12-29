"""Export verified numerical frames into a standalone, read-only HTML replay."""
import argparse
import json
from pathlib import Path
import sqlite3
from verify_live import verify
from diagnose import CHANNELS, require


def export(journal, reference, baseline, output):
    report = verify(journal, reference, baseline)
    require(report.get("placed") == 2, "Transfer journal required")
    db = sqlite3.connect(journal.resolve().as_uri()+"?mode=ro", uri=True)
    try:
        rows = db.execute("""SELECT ns,positions,offsets_m,observations,completed,dwell,snapshot
            FROM windows JOIN deformation USING(id) JOIN alignment USING(id) JOIN transfer USING(id) ORDER BY windows.id""")
        frames = []
        for ns, tips, edge, observations, done, dwell, snapshot in rows:
            obs = json.loads(observations)
            frames.append([ns//1000000, json.loads(tips), json.loads(edge),
                           [float(obs[k]) for k in CHANNELS], done, dwell, json.loads(snapshot)])
    finally:
        db.close()
    template = Path(__file__).with_name("pad_replay.html").read_text(encoding="utf-8")
    data = json.dumps(frames,allow_nan=False,separators=(",",":")).replace("<",r"\u003c")
    output.write_text(template.replace("/*FRAMES*/",data), encoding="utf-8")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    for name in ("journal","reference","baseline","output"):
        p.add_argument(name,type=Path)
    export(**vars(p.parse_args()))
