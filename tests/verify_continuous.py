"""Verify exported scripted runs independently of the browser code."""
import json
import math
from pathlib import Path
import sys


def verify(path, mode):
    run = json.loads(path.read_text())
    assert run['mode'] == mode and run['continuous'] and run['ended']
    a = run['anatomy']
    d = a['repair']
    assert a['completed'] and a['landmarks']['found'] == 3 and a['cuts'] == 9
    t = d['tissue']
    assert t['layers'] == ([1, 3.5, 9] if mode == 'renal' else [.75, 3, 9])
    assert t['recovered'] == len(t['hits']) == int(mode == 'renal')
    assert not a['activeBleed'] and not a['pool']
    assert math.isclose(a['lossIndex'], a['evacuated']+a['spill'], abs_tol=1e-8)
    if mode == 'renal':
        hit = t['hits'][0]
        x, y, z = hit['point']
        assert math.hypot(x+12,z+3.5) <= .65 and math.isclose(-z,hit['depth'])
        assert hit['site'] == 0 and hit['setting'] == 3.5
        assert hit['cleared'] > hit['s'] and hit['loss'] > 0
        assert math.isclose(hit['loss'],a['lossIndex']) and a['controls'] == 1
    assert d['retries'] == 1+len(t['hits']) and d['loops'] == 2 and len(d['paths']) == 4
    events = [e['name'] for e in a['events'] if not e['name'].startswith(('Circulation · ','Alert ','Cleared '))]
    cv = a['circulation']
    assert cv['source'] == 'demo' and cv['episodes'] == int(mode == 'renal')
    assert math.isclose(cv['prior'],a['lossIndex'])
    trace = cv['trace']
    assert all(p[2] is None for p in trace)
    assert all(p[0] < q[0] and p[3] <= q[3] for p,q in zip(trace,trace[1:]))
    if mode == 'renal':
        phases = [e['name'] for e in a['events'] if e['name'].startswith('Circulation · ')]
        assert phases[:3] == ['Circulation · Active loss','Circulation · Pressure','Circulation · Recovering']
        assert any(alarm['kind']=='Low systolic' and alarm['end'] is not None for alarm in a['alarms'])
        for alarm in a['alarms']:
            assert alarm['end'] is not None and alarm['end'] >= alarm['start']
        assert {p[1] for p in trace} == {0,1,2}
        assert cv['minSYS'] < 90 and cv['peakHR'] > 100
        assert trace[-1][5] > cv['minSYS']+10 and trace[-1][4] < cv['peakHR']-10
    expected = ['cut '+str(i) for i in range(1, 10)] + ['release', 'Direct closure',
                'Repair retry']
    if mode == 'renal':
        expected += ['Needle vessel contact', 'Repair retry', 'pressure complete',
                     'Field cleared', 'Needle injury cleared']
    expected += ['Organ stitch 1', 'Organ stitch 2']
    if mode == 'renal':
        expected.append('Resume direct closure')
    expected += ['Organ stitch 3', 'Organ stitch 4', 'Organ loop 1', 'Organ loop 2', 'complete']
    assert events[events.index('cut 1'):] == expected
    times = [s[0] for s in run['samples']]
    assert times == sorted(times) and times[-1] == run['seconds']
    assert len(d['history']) == 7 and len(d['widths']) == 9
    for i, (stitch, depth) in enumerate(zip(d['paths'], [2, 4, 6, 3])):
        centre = i*12-18
        assert stitch['x'] == centre and stitch['depth'] == depth
        assert all(0 < row < 1 for row in stitch['rows'])
        points = stitch['points']
        assert math.isclose(min(p[2] for p in points), -depth, abs_tol=.01)
        loads = []
        for x,y,z in points:
            i_layer = next(j for j,h in enumerate(t['layers']) if -z <= h)
            k = ([1.3,.65,1.05] if mode == 'renal' else [1.1,.52,.88])[i_layer]
            loads.append(k*(.25-.75*z/9))
            mid = 3.5 * math.sin(x/7) if mode == 'renal' else 0
            assert math.isclose(math.hypot(x-centre, y-mid), 6, abs_tol=.01)
        assert math.isclose(max(loads),stitch['peakLoad'],abs_tol=.001)
    assert t['peak'] >= max(p['peakLoad'] for p in d['paths'])
    for i, state in enumerate(d['history']):
        gaps = []
        for k, half in enumerate(d['widths']):
            x = 5*k-20
            load = sum(math.exp(-(x-s['x'])**2/62) for s in d['paths'][:i])
            gaps.append(2*half*math.exp(-load*(1.65+.5*max(i-4,0))))
        assert math.isclose(state['mean'], sum(gaps)/9)
        if i:
            assert state['mean'] < d['history'][i-1]['mean']
    assert all(math.isclose(x,y) for x,y in zip(gaps,d['gaps'],strict=True))
    print(f"PASS {mode} event order, depths, projected paths, load, blood balance, vessel events, seven gap states and timeline")


if __name__ == '__main__':
    for organ in ['renal','liver']:
        verify(Path(sys.argv[1]) / f'{organ}-repair.json', organ)
