"""Check the recorded four-pass running suture independently of the JS model."""
import copy
import csv
import json
import math
from pathlib import Path
import sys


def load(link):
    distance = math.dist(link['start'], link['end'])
    assert 0 <= link['takeup'] <= 100
    rest = 17.5 - .08 * link['takeup']
    tension = .24 * max(0, distance-rest)
    assert math.isclose(distance,link['span']) and math.isclose(rest,link['rest'])
    assert math.isclose(tension,link['load'])
    return tension


def verify(data, row):
    a = data['anatomy']
    assert data['ended'] and a['running'] and a['completed'] and a['parked']
    assert a['passes']==8 and a['loops']==2 and a['arcs']==len(a['paths'])==4
    assert a['depths']==[2,2,4,4,6,6,3,3]
    assert data['hz']==50 and data['steps']/50==data['seconds']
    assert a['leftPeakIndex']>0 and a['rightPeakIndex']>0
    events=a['events']
    assert all(0<=p['s']<=q['s']<=data['seconds'] for p,q in zip(events,events[1:]))
    names=[e['name'] for e in events]
    expected=[]
    log=a['exchangesLog']
    assert len(log)==9
    cursor=0
    for i,(path,depth) in enumerate(zip(a['paths'],[2,4,6,3])):
        x=12*i-18
        angle=0
        for u,v,z in path:
            theta=math.atan2(u-x,v)
            assert math.isclose(math.hypot(u-x,v),6,abs_tol=.001)
            assert angle-.001<=theta<=angle+.55
            assert math.isclose(z,-depth*math.sin(theta),abs_tol=.001)
            angle=theta
        assert angle>math.pi-.2 and min(p[2] for p in path)<-depth+.01
        expected.append('Arc placed '+str(i+1))
        for step in (['catch'] if i==0 else [])+['catch','park' if i==3 else 'carry']:
            record=log[cursor]
            assert record['step']==step and record['pair']==i+1
            target={'catch':[x,-6], 'carry':[x+12,6], 'park':[24,-12]}[step]
            left,right=record['left'],record['right']
            valid=math.dist(left,target)<=1.5 and (step=='park' or
                   max(math.dist(right,target), math.dist(left,right))<=1.5)
            assert valid==record['ok']==(cursor!=0)
            assert record['s']==events[len(expected)]['s']
            expected.append({'catch':'Needle caught','carry':'Needle returned',
                             'park':'Needle parked'}[step] if valid else 'Transfer missed')
            cursor+=1
    assert names==expected+['Loop secured']*2
    assert len(a['connectors'])==3
    peak=load(a['peakLinkSample'])
    assert math.isclose(peak,a['peakLinkLoad']) and a['peakLinkLoad']==float(row['connector_peak'])
    assert all(0<load(link)<=peak for link in a['connectors'])
    for k,col,n in [('needleCatches','needle_catches',4),('needleReturns','needle_returns',3),
                    ('exchangeErrors','transfer_misses',1),('parked','needle_parked',1)]:
        assert a[k]==int(row[col])==n


if __name__=='__main__':
    folder=Path(sys.argv[1])
    data=json.loads((folder/'running.json').read_text())
    with (folder/'running.csv').open() as stream:
        row,=csv.DictReader(stream)
    verify(data,row)
    print('PASS curved paths, transfer geometry, timing, parking, connector loads and instructor CSV')
    for path,value in [(('exchangesLog',2,'left'),[0,0]),(('exchangesLog',1,'s'),-1),
                       (('exchangesLog',0,'ok'),True),(('paths',2,6,2),0),
                       (('connectors',0,'span'),0),(('peakLinkSample','load'),10),
                       (('parked',),False),(('events',-3,'name'),'Loop secured')]:
        bad=copy.deepcopy(data)
        node=bad['anatomy']
        for key in path[:-1]:
            node=node[key]
        node[path[-1]]=value
        try:
            verify(bad,row)
        except AssertionError:
            continue
        raise AssertionError(f'Alteration accepted at {path}')
    print('PASS rejected eight altered records')
