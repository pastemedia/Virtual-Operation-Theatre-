"""Independently check the recorded guided kidney demonstration."""
import json
import math
from pathlib import Path
import sys


def verify(case):
    partial, release, closure = runs = case['attempts']
    assert case['version'] == '5.0' and case['next'] is None
    assert case['organ'] == 'renal'
    assert [r['mode'] for r in runs] == ['renal', 'renal', 'closure']
    for run in runs:
        assert run['caseId'] == case['caseId'] and run['slot'] == case['slot']
        assert run['caseOrgan'] == case['organ'] and run['ended']
        assert run['seconds'] == run['steps'] / run['hz']
        assert run['samples'][-1][0] == run['seconds']
    assert math.isclose(case['seconds'], sum(r['seconds'] for r in runs))
    assert math.isclose(case['travel'], sum(sum(r['mm']) for r in runs))
    assert not partial['anatomy']['completed']
    a, b = release['anatomy'], closure['anatomy']
    assert a['completed'] and b['completed']
    events = [e['name'] for e in a['events']]
    assert events[:3] == ['Identified ureter', 'Identified renal vein', 'Identified renal artery']
    assert [e for e in events if e.startswith('cut ')] == [f'cut {i}' for i in range(1, 10)]
    assert events[-2:] == ['release', 'complete']
    assert [e['name'] for e in b['events']] == [
        *(f'Arc placed {i}' for i in range(1, 5)), 'Loop secured', 'Loop secured']
    for path, depth in zip(b['paths'], [2, 4, 6, 3], strict=True):
        assert math.isclose(-min(p[2] for p in path), depth, abs_tol=.01)
    assert a['landmarks']['hints'] == 1 and a['offTarget'] == a['bleeds'] == 0
    assert b['arcFailures'] == b['misses'] == 0
    assert [passed for _, passed in case['goals']] == [False, True, True]


if __name__ == '__main__':
    verify(json.loads((Path(sys.argv[1]) / 'case.json').read_text()))
    print('PASS kidney case identity, time, travel, landmarks, cuts, needle depths, loops and goals')
