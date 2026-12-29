"""Independent check for the recorded replacement and depth rerouting drill."""
import csv
import json
import math
import sys
from pathlib import Path


def gap(a, b, c, d):
    # Minimize point-to-segment distance by interval search along the other strand.
    v = [d[i]-c[i] for i in range(3)]
    def sample(t):
        w = [a[i]+t*(b[i]-a[i])-c[i] for i in range(3)]
        u = sum(x*y for x,y in zip(w,v))/sum(y*y for y in v)
        return math.dist(w, [min(1,max(0,u))*y for y in v])
    lo, hi = 0, 1
    for _ in range(90):
        left, right = (2*lo+hi)/3, (lo+2*hi)/3
        if sample(left) < sample(right):
            hi = right
        else:
            lo = left
    return sample((lo+hi)/2)


def verify(a, row, *, slips=0):
    assert a['completed'] and a['loops']==2 and a['passes']==8
    repair, = a['repairs']
    clear, = a['clearances']
    assert int(row['removed_pairs'])==int(row['clear_crossings'])==1
    assert 0<=repair['takeup']<=35 and repair['index']==0
    assert 0<repair['damage']<=1 and not any(a['siteDamage'])
    assert a['tissueDamage']==repair['damage']==float(row['tissue_damage'])
    bites = a['bites']
    assert len(bites)==8 and all(math.dist(p[:2],q[:2])>=2 for p in bites for q in repair['bites'])
    assert [p[2] for p in bites]==a['depths']==[4,4,4,8,4,4,4,4]
    assert clear['pair']==1 and clear['other']==0
    distance = gap(*bites[:4])
    assert distance>.58 and math.isclose(distance,clear['distance'])
    assert gap(*bites[:3], [*bites[3][:2],4])<.58
    names = [e['name'] for e in a['events']]
    order = ['Tension damage','Damaged pair removed','Strand crossed','Strand freed','Depth clearance','Loop secured']
    assert [names.index(k) for k in order]==sorted(names.index(k) for k in order)
    assert names.count('Free stitch')==5 and names.count('Loop secured')==2
    assert a['entanglements']==1 and a['needleRetries']==0
    tissue = math.floor(20*(1-repair['damage'])+.5)
    pairs = list(zip(bites[::2],bites[1::2]))
    sites = sorted((p[0]+q[0])/2 for p,q in pairs)
    spread = sum(abs(x-y) for x,y in zip(sites,[-18,-6,6,18]))
    alignment = sum(abs(p[0]-q[0])+abs(p[1]+q[1]) for p,q in pairs)
    placement = max(0,math.floor(35.5-.8*spread-alignment))
    score = dict(placement=placement,needle=21,handling=max(0,15-3*slips),tissue=tissue)
    for k,v in score.items():
        assert int(row[k+'_points'])==v
    score['total'] = sum(score.values())
    assert score==a['freeScore'] and int(row['closure_score'])==score['total']
    return distance,score


if __name__=='__main__':
    root = Path(sys.argv[1])
    a = json.loads((root/'repair.json').read_text())['anatomy']
    with (root/'repair.csv').open() as stream:
        row, = csv.DictReader(stream)
    print('PASS independent minimum distance and assessment', verify(a,row))
    for field,change in [('repairs',dict(takeup=80)),('repairs',dict(damage=0)),('clearances',dict(distance=7))]:
        try:
            verify({**a,field:[{**a[field][0],**change}]},row)
        except AssertionError:
            continue
        raise AssertionError('Accepted altered '+field)
    print('PASS rejected excessive take-up, erased damage and altered distance')
