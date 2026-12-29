"""Check connected recovery evidence independently of the running browser."""
import csv
import json
from pathlib import Path
import sys


def verify(rows, session, summary):
    a = session['anatomy']
    assert a['completed'] and a['monitorSource'] == 'Pulse'
    assert len(rows) == a['live']['tick'] == round(session['seconds'] * 50)
    assert all(r['tick'] == i and len(r['um']) == 187 for i, r in enumerate(rows, 1))
    assert rows[-1]['pulse'] == a['live']['pulse']
    events = a['events']
    def ticks(name):
        return [round(e['s'] * 50) for e in events if e['name'] == name]
    starts = ticks('Scenario leak') + ticks('Flow returned')
    ends = ticks('simulated cautery')
    assert len(starts) == len(ends) == 2
    assert starts[0] < ends[0] < starts[1] < ends[1]
    for row in rows:
        expected = any(lo <= row['tick'] < hi for lo, hi in zip(starts, ends))
        assert bool(row['level']) == expected
    delay, = ticks('Return pressure started')
    assert delay - starts[1] == a['responseTicks'] == round(float(summary['return_response_s']) * 50)
    assert a['separated'] == int(summary['separated_bonds']) == 162
    assert a['depthStops'] == int(summary['depth_stops']) == 1
    assert a['peakGap'] == float(summary['peak_gap_mm'])
    assert summary['runtime'] == 'live'
    assert a['flowTrace']
    for t, sys_bp, dia, _, _, strips, bonds in a['flowTrace']:
        assert rows[round(t*50)-1]['pulse'][2:4] == [sys_bp, dia]
        assert strips == bonds // 3
    print('PASS worker levels match both event intervals', list(zip(starts, ends)), 'and instructor CSV')


if __name__ == '__main__':
    directory = Path(sys.argv[1])
    frames = [json.loads(line) for line in (directory/'frames.jsonl').read_text().splitlines()]
    run = json.loads((directory/'renal-recheck.json').read_text())
    with (directory/'renal-recheck.csv').open() as stream:
        record, = csv.DictReader(stream)
    verify(frames, run, record)
    frames[round(next(e['s'] for e in run['anatomy']['events'] if e['name']=='Flow returned')*50)-1]['level'] = 0
    try:
        verify(frames, run, record)
    except AssertionError:
        print('PASS rejected one missing recurrence frame')
    else:
        raise AssertionError('Missed a dropped recurrence')
