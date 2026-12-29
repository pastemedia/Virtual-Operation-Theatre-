"""Validate the supplied mechanical-needle recording and its instructor export."""
import copy
import csv
import json
import math
from pathlib import Path
import sys

from verify_precision import offset
from verify_repair import gap
from verify_spatial import verify as verify_spatial


def verify_stop(stop):
    t=stop['fraction']
    assert 0<=t<1
    a,b=stop['start'],stop['end']
    actual=[x+t*(y-x) for x,y in zip(stop['from'],stop['requested'])]
    assert math.dist(actual,stop['actual'])<1e-7
    sign=-1 if stop['hand']==stop['owner'] else 1
    for k in range(2):
        assert math.isclose(b[k]-a[k],sign*(stop['requested'][k]-stop['from'][k]),abs_tol=1e-7)
    def point(i):
        f=i*2.5
        xy=offset(stop['angle'],f)-offset(stop['angle'],stop['grip'])
        return [xy.real,xy.imag,stop['z']-(6+stop['depth'])*max(0,1-f/stop['grip'])]
    points=[point(i) for i in range(41)]
    def clearance(f):
        end=[x+f*(y-x) for x,y in zip(a,b)]
        return min(gap(a,end,p,q) for p,q in zip(points,points[1:]))
    assert clearance(t)>=.75-1e-7
    assert clearance(t+2**-18)<=.75+1e-7


def verify_fall(fall,drop):
    assert drop['hand']==fall['hand'] and drop['jaw']==fall['origin'] and drop['s']==fall['s']
    assert fall['initial']==[0,0]  # This fixture deliberately holds both jaws still before release.
    height=drop['releaseZ']
    speed=0
    impacts=0
    frames=[]
    # Closed form within each free flight, sampled at integer milliseconds.
    start=0
    for ms in range(1,501):
        n=ms-start
        z=height+.001*(n*speed-9.81*n*(n+1)/2)
        if z<=3:
            impacts+=1
            speed=.24*(9.81*n-speed)
            height=z=3
            start=ms
            if speed<12:
                frames.append([*fall['origin'],3])
                break
        if ms%20==0:
            frames.append([*fall['origin'],z])
    assert impacts==fall['impacts'] and len(frames)==len(fall['frames'])
    assert all(math.dist(p,q)<1e-7 for p,q in zip(frames,fall['frames']))
    assert fall['z']==3 and fall['vz']==0


def verify(data,row):
    verify_spatial(data,row)
    a=data['anatomy']
    assert a['mechanical'] and a['material']=='pad'
    assert len(a['wristPoses'])==int(row['wrist_changes'])==6
    for hand,sign in [(0,-1),(1,1)]:
        poses=[p['angles'] for p in a['wristPoses'] if p['hand']==hand]
        assert poses==[[5*sign,0,0],[5*sign,5*sign,0],[5*sign]*3]
    assert len(a['contactStops'])==int(row['contact_stops'])>0
    for stop in a['contactStops']:
        verify_stop(stop)
    drops=[e for e in a['needleActions'] if e['kind']=='drop']
    assert len(a['needleFalls'])==int(row['needle_falls'])==len(drops)==2
    for fall,drop in zip(a['needleFalls'],drops):
        verify_fall(fall,drop)
    assert len(a['presses'])==4
    for p in a['presses']:
        rate=.12*math.cos(math.radians(5))
        assert p['pitch']==5 and p['threshold']==.8 and p['edge']==1
        assert p['ticks']==math.ceil(.8/rate)
        assert math.isclose(p['peak'],rate*p['ticks']) and p['pierced'] and p['ok']
        assert p['force']==.2
    assert a['peakResistance']==max(p['peak'] for p in a['presses'])==float(row['peak_resistance'])
    names=[e['name'] for e in a['events']]
    assert names.count('Pad punctured')==4 and names.count('Needle settled')==2
    assert names.count('Contact stop')==len(a['contactStops'])


if __name__=='__main__':
    root=Path(sys.argv[1])
    data=json.loads((root/'mechanical.json').read_text())
    with (root/'mechanical.csv').open() as stream:
        row,=csv.DictReader(stream)
    verify(data,row)
    print('PASS pose sequence, swept stops, drop trajectories, puncture timing and instructor results')
    for field,key,value in [('contactStops','fraction',.1),('needleFalls','frames',[]),
            ('needleFalls','impacts',0),('presses','ticks',2),('presses','peak',5),
            ('wristPoses','angles',[0,0,0]),('presses','pierced',False)]:
        bad=copy.deepcopy(data)
        bad['anatomy'][field][0][key]=value
        try:
            verify(bad,row)
        except AssertionError:
            continue
        raise AssertionError(f'Accepted altered {field} {key}')
    print('PASS rejected seven altered mechanical records')
