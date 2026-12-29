"""Read summaries from live journals. Qualification uses the separate verifiers."""
import csv
import json
import math
import os
from pathlib import Path
import re
import sqlite3
import sys
from contextlib import closing

FIELDS = ('session', 'mode', 'status', 'seconds', 'worker_p95_ms', 'placed', 'peak_n')


def summary(path):
    uid = path.parent.name
    with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro', uri=True, timeout=.1)) as db:
        db.execute('PRAGMA trusted_schema=OFF')
        db.execute('BEGIN')
        version, = db.execute('PRAGMA user_version').fetchone()
        (session, status), = db.execute('SELECT session,status FROM attempts')
        if session != uid or version not in (4, 5) or status not in ('finished', 'incomplete', 'cancelled'):
            raise ValueError('Unsupported journal')
        times = []
        for i, (seq, ns, ms) in enumerate(db.execute('SELECT id,ns,latency_ms FROM windows ORDER BY id'), 1):
            if seq < i or ns != i*20_000_000 or not math.isfinite(ms) or ms < 0:
                raise ValueError('Invalid window')
            times.append(ms)
        n = len(times)
        if not n and status == 'finished':
            raise ValueError('Empty trial')
        table = 'fem' if version == 5 else 'transfer'
        total, = db.execute(f"SELECT count(*) FROM {table}").fetchone()
        count, = db.execute(f'SELECT count(*) FROM windows JOIN {table} USING(id)').fetchone()
        if count != n or total != n:
            raise ValueError('Missing measurements')
        placed = peak = None
        if n and version == 5:
            peak, = db.execute('SELECT max(max(a_n,b_n)) FROM fem').fetchone()
            if not math.isfinite(peak):
                raise ValueError('Invalid force')
        elif n:
            snapshot, = db.execute('SELECT snapshot FROM transfer WHERE id=?', (seq,)).fetchone()
            placed = json.loads(snapshot)['states'].count('placed')
        p95 = sorted(times)[math.ceil(.95*n)-1] if n else None
        return dict(zip(FIELDS, (uid, table, status, n/50, p95, placed, peak)))


def history(folder):
    paths = [p for p in folder.glob('*/live.sqlite') if re.fullmatch('[0-9a-f]{32}', p.parent.name)]
    for path in sorted(paths, key=lambda p: p.stat().st_mtime_ns, reverse=True):
        try:
            yield summary(path)
        except (OSError, sqlite3.Error, ValueError, KeyError, TypeError, AttributeError):
            yield dict(session=path.parent.name, status='unavailable', mode='unknown')


if __name__ == '__main__':
    base = Path(os.environ['LOCALAPPDATA'])/'Omega/VirtualOT' if os.name == 'nt' else Path(__file__).resolve().parents[2]/'out'
    rows = list(history(base/'live'))
    if '--csv' in sys.argv:
        base.mkdir(parents=True, exist_ok=True)
        with (base/'sessions.csv').open('w', newline='', encoding='utf8') as file:
            writer = csv.DictWriter(file, FIELDS)
            writer.writeheader()
            writer.writerows(rows)
    print(json.dumps(rows[:30], allow_nan=False))
