"""Recompute geometry and height gates for the recorded spatial exercise."""
import copy
import csv
import json
import math
import sys
from pathlib import Path

from verify_precision import offset
from verify_repair import gap


def verify(data,row):
    a=data['anatomy']
    assert data['ended'] and a['spatial'] and a['completed'] and a['parked']
    assert a['loops']==2 and a['arcs']==4 and a['passes']==8
    assert [d['z'] for d in a['drivePoses']]==[8]*4
    heights=[8,8]
    last=0
    for move in a['heightMoves']:
        h,z=move['hand'],move['z']
        assert last<=move['s']<=data['seconds'] and h in (0,1)
        assert 2<=z<=14 and abs(z-heights[h])==1
        heights[h]=z
        last=move['s']
    assert heights==a['jawHeights']==[3,8]
    assert len(a['heightMoves'])==int(row['height_changes'])==27
    errors=sum(e['name']=='Drive height missed' for e in a['events'])
    actions=a['needleActions']
    assert [e['kind'] for e in actions]==['drop','withdraw','pickup','pickup','pickup','drop','withdraw','pickup']
    for hand,group in [(1,actions[:5]),(0,actions[5:])]:
        drop,withdraw,*pickups=group
        assert all(e['hand']==hand for e in group)
        assert drop['releaseZ']==8 and drop['landingZ']==3
        assert math.dist([*drop['jaw'],8],[*withdraw['jaw'],withdraw['z']])>=2
        for i,p in enumerate(pickups):
            valid=p['z']==3 and math.dist(drop['jaw'],p['jaw'])<=1
            assert valid==p['ok']==(i==len(pickups)-1)
            errors+=p['z']!=3
    assert a['needleDrops']==a['needleRecoveries']==2 and a['pickupMisses']==2
    steps=['catch','catch','catch','carry','catch','carry','catch','carry','catch','park']
    assert [e['step'] for e in a['exchangesLog']]==steps
    for i,e in enumerate(a['exchangesLog']):
        phase=e['step']
        left,right=complex(*e['left']),complex(*e['right'])
        owner,other=(right,left) if phase=='catch' else (left,right)
        tip=owner-offset(e['angle'],e['grip'])
        x=-18+12*(e['pair']-1)
        goal={'catch':x-6j,'carry':x+12+6j,'park':24-12j}[phase]
        receiver=tip+offset(e['angle'],85 if e['grip']<=50 else 15)
        level=e['heights']==([3,8] if phase=='park' else [8,8])
        errors+=not level
        valid=level and abs(tip-goal)<=1.5 and (phase=='park' or abs(other-receiver)<=1 and abs(left-right)>=1.4)
        assert valid==e['ok']==(i>=2)
    assert errors==a['heightErrors']==int(row['height_errors'])==4
    contacts=a['needleContacts']
    assert len(contacts)==int(row['needle_contacts'])
    assert contacts or (a.get('mechanical') and a['contactStops'])
    assert [e['s'] for e in a['events'] if e['name']=='Needle contact']==[c['s'] for c in contacts]
    for c in contacts:
        def point(j):
            f=j*2.5
            xy=offset(c['angle'],f)-offset(c['angle'],c['grip'])
            return [xy.real,xy.imag,-(6+c['depth'])*max(0,1-f/c['grip'])]
        i=c['index']
        assert 0<=i<40
        distance=gap(c['start'],c['end'],point(i),point(i+1))
        assert distance<=.75 and math.isclose(distance,c['gap'],abs_tol=1e-7)


if __name__=='__main__':
    folder=Path(sys.argv[1])
    data=json.loads((folder/'spatial.json').read_text())
    with (folder/'spatial.csv').open() as stream:
        row,=csv.DictReader(stream)
    verify(data,row)
    print('PASS spatial contacts, jaw travel, handoffs, drop heights, recovery and CSV')
    for field,i,key,value in [('needleContacts',0,'gap',1),('heightMoves',0,'z',14),
            ('needleActions',3,'ok',True),('needleActions',4,'z',8),('drivePoses',0,'z',4),
            ('exchangesLog',1,'heights',[8,8]),('exchangesLog',-1,'heights',[8,8])]:
        bad=copy.deepcopy(data)
        bad['anatomy'][field][i][key]=value
        try:
            verify(bad,row)
        except AssertionError:
            continue
        raise AssertionError(f'Accepted altered {field} {key}')
    print('PASS rejected seven altered spatial records')
