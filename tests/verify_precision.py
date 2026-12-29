"""Independent reconstruction of the v4.7 precision exercise fixture."""
import cmath
import copy
import csv
import json
import math
from pathlib import Path
import sys

from verify_running import load


def offset(angle, percent):
    # Chord length and bearing from the tip to a point along the needle.
    half = math.radians(.45 * percent)
    return cmath.rect(8*math.sin(half), math.radians(angle)+half)


def verify(data, row):
    a = data['anatomy']
    assert a['precision'] and a['completed'] and a['parked'] and a['loops']==2
    assert data['ended'] and data['steps']/50 == data['seconds']
    assert [p['angle'] for p in a['drivePoses']]==[10,5,0,355]
    assert [p['grip'] for p in a['drivePoses']]==[35,15,15,15]
    assert a['arcs']==len(a['paths'])==4 and a['passes']==8
    events = a['events']
    assert all(0<=p['s']<=q['s']<=data['seconds'] for p,q in zip(events,events[1:]))
    sequence = ['Needle dropped','Pickup missed','Needle recovered','Arc placed 1',
                'Transfer missed','Needle caught','Needle dropped','Needle recovered','Needle returned']
    for i in range(2,5):
        sequence.extend([f'Arc placed {i}','Needle caught','Needle returned' if i<4 else 'Needle parked'])
    assert [e['name'] for e in events]==sequence+['Loop secured']*2
    actions=a['needleActions']
    assert [r['kind'] for r in actions]==['drop','withdraw','pickup','pickup','drop','withdraw','pickup']
    assert all(p['s']<=q['s'] for p,q in zip(actions,actions[1:]))
    for hand, group in [(1,actions[:4]),(0,actions[4:])]:
        dropped,withdraw,*pickups=group
        assert dropped['phase']==('drive' if hand else 'carry')
        assert all(r['hand']==hand for r in group)
        assert dropped['angle']==10 and dropped['grip']==(35 if hand else 85)
        assert math.dist(dropped['jaw'],withdraw['jaw'])>=2
        for i,p in enumerate(pickups):
            assert (math.dist(p['jaw'],dropped['jaw'])<=1)==p['ok']==(i==len(pickups)-1)
    assert [r['s'] for r in actions if r['kind']!='withdraw']==[events[i]['s'] for i in (0,1,2,6,7)]
    exchanges=a['exchangesLog']
    assert len(exchanges)==9
    assert [r['s'] for r in exchanges]==[e['s'] for e in events if e['name'] in
        ['Transfer missed','Needle caught','Needle returned','Needle parked']]
    for i,(path,depth) in enumerate(zip(a['paths'],[2,4,6,3])):
        angle=0
        for x,y,z in path:
            dx=x+18-12*i
            # Roundoff near the lower endpoint can flip atan2 to -pi.
            assert dx>=-.001
            theta=math.atan2(max(0,dx),y)
            assert angle-.001<=theta<=angle+.55
            assert abs(math.hypot(dx,y)-6)<.001 and abs(z+depth*math.sin(theta))<.001
            angle=theta
        assert angle>math.pi-.2
    for i,e in enumerate(exchanges):
        pair=max(0,(i-1)//2)
        step='catch' if i==0 or i%2 else 'park' if i==8 else 'carry'
        assert e['step']==step and e['pair']==pair+1
        pose=a['drivePoses'][pair]
        assert e['angle']==pose['angle'] and e['grip']==(pose['grip'] if step=='catch' else 85)
        left,right=complex(*e['left']),complex(*e['right'])
        owner,other=(right,left) if step=='catch' else (left,right)
        tip=owner-offset(e['angle'],e['grip'])
        target={'catch':complex(-18+12*pair,-6),'carry':complex(-6+12*pair,6),'park':24-12j}[step]
        receive=tip+offset(e['angle'],85 if e['grip']<=50 else 15)
        valid=abs(tip-target)<=1.5 and (step=='park' or abs(other-receive)<=1 and abs(left-right)>=1.4)
        assert valid==e['ok']==(i!=0)
    for key,col,n in [('needleDrops','needle_drops',2),('needleRecoveries','needle_recoveries',2),
                      ('pickupMisses','pickup_misses',1),('needleCatches','needle_catches',4),
                      ('needleReturns','needle_returns',3),('exchangeErrors','transfer_misses',1)]:
        assert a[key]==int(row[col])==n
    assert int(row['goals_of_3'])==1
    assert math.isclose(load(a['peakLinkSample']),float(row['connector_peak']))


if __name__=='__main__':
    folder=Path(sys.argv[1])
    data=json.loads((folder/'precision.json').read_text())
    with (folder/'precision.csv').open() as stream:
        row,=csv.DictReader(stream)
    verify(data,row)
    print('PASS four drive poses, handoff geometry, withdrawal and recovery on both hands, CSV')
    for field,index,key,value in [('needleActions',1,'jaw',data['anatomy']['needleActions'][0]['jaw']),
            ('needleActions',2,'ok',True),('needleActions',6,'hand',1),('drivePoses',1,'angle',45),
            ('exchangesLog',1,'left',[0,0]),('exchangesLog',3,'grip',85),('events',0,'s',-1)]:
        bad=copy.deepcopy(data)
        bad['anatomy'][field][index][key]=value
        try:
            verify(bad,row)
        except AssertionError:
            continue
        raise AssertionError(f'Accepted altered {field} {key}')
    print('PASS rejected seven altered precision records')
