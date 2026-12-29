"""Recompute v4.3 free-placement subscores from the recorded exercise."""
import csv
import json
import math
import sys
from pathlib import Path


def verify(a, row, clean=False):
    assert a['freePlacement'] and a['completed'] and a['loops']==2 and a['passes']==8
    bites=a['bites']
    assert len(bites)==8 and len(a['siteDamage'])==4
    assert all(0<=d<=1 for d in a['siteDamage'])
    assert math.isclose(sum(a['siteDamage']),a['tissueDamage'])
    assert (a['tissueDamage']==0 if clean else a['tissueDamage']>0)
    assert all(abs(x)<=26 and 4.5<=y*(-1)**i<=9 and 1<=depth<=8 and peak>0
               for i,(x,y,depth,peak) in enumerate(bites))
    assert all(math.dist(bites[i][:2],bites[j][:2])>=2 for i in range(8) for j in range(i+2,8,2))
    names=[e['name'] for e in a['events']]
    assert names.count('Free entry')==names.count('Free stitch')==4
    assert names.count('Strand crossed')==names.count('Strand freed')==a['entanglements']==int(not clean)
    assert names.count('Invalid site')==a['needleRetries']==int(not clean)
    if clean:
        assert 'Tension damage' not in names and a['freeScore']['total']==100
    else:
        assert names.index('Strand crossed')<names.index('Strand freed')<names.index('Tension damage')
    assert len(a['depths'])==8 and a['depths']==[b[2] for b in bites]
    assert math.isclose(a['penetrationPeak'],max(b[3] for b in bites))
    sites=sorted((p[0]+q[0])/2 for p,q in zip(bites[::2],bites[1::2]))
    spread=sum(abs(x-y) for x,y in zip(sites,[-18,-6,6,18]))
    alignment=sum(abs(p[0]-q[0])+abs(p[1]+q[1]) for p,q in zip(bites[::2],bites[1::2]))
    points=lambda x:max(0,math.floor(x+.5))
    scores=dict(placement=points(35-.8*spread-alignment),
                needle=points(25-sum(abs(b[2]-4) for b in bites)-3*a['needleRetries']),
                handling=points(20-5*a['entanglements']), tissue=points(20-20*a['tissueDamage']))
    for part,value in scores.items():
        assert int(row[part+'_points'])==value
    scores['total']=sum(scores.values())
    assert scores==a['freeScore'] and scores['total']==int(row['closure_score'])
    for key,field in [('tissueDamage','tissue_damage'),('entanglements','crossings'),
                      ('penetrationPeak','penetration_peak'),('needleRetries','needle_retries')]:
        assert a[key]==float(row[field])


if __name__=='__main__':
    root=Path(sys.argv[1])
    stats=json.loads((root/'free.json').read_text())['anatomy']
    with (root/'free.csv').open() as stream:
        record,=csv.DictReader(stream)
    verify(stats,record)
    print('PASS independently computed score',stats['freeScore'])
    for altered in [{'bites':stats['bites'][:-1]}, {'siteDamage':[0]*4},
                    {'events':stats['events'][::-1]}, {'freeScore':{'total':100}}]:
        try:
            verify({**stats,**altered},record)
        except AssertionError:
            continue
        raise AssertionError('Accepted invalid recording')
    print('PASS rejected incomplete placement, missing damage, reversed events and altered score')
    clean=json.loads((root/'clean.json').read_text())['anatomy']
    with (root/'clean.csv').open() as stream:
        record,=csv.DictReader(stream)
    verify(clean,record,True)
    print('PASS independently verified clean exercise',clean['freeScore'])
