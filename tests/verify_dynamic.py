"""Recompute the recorded dynamic closure drill from model inputs and instructor CSV."""
import copy
import csv
import json
import math
from pathlib import Path
import sys

from verify_repair import verify as verify_placement


def verify(a, row):
    assert a['dynamic'] and a['maxTilt']==float(row['scope_tilt_deg'])==20
    assert a['contactTicks']>0 and 0<a['peakOverlap']<=.58
    assert float(row['surface_contact_s'])==a['contactTicks']/50
    assert len(a['tears'])==a['tornPairs']==int(row['torn_pairs'])==1
    tear, = a['tears']
    repair, = a['repairs']
    assert repair['damage']==1 and tear['pair']==repair['index']
    assert tear['sites']==[p[:2] for p in repair['bites']]
    events = [e['name'] for e in a['events']]
    sequence = ['Tension damage','Tissue tore','Damaged pair removed','Depth clearance',
                'Surface contact','Loop secured','Knot slipped','Loop secured']
    assert [name for name in events if name in sequence]==sequence
    assert all(p['s']<=q['s'] for p,q in zip(a['events'],a['events'][1:]))
    attempts = a['knotAttempts']
    assert len(attempts)==2 and a['knotSlips']==int(row['slipped_knots'])==1
    for index, attempt in enumerate(attempts):
        takeup, balance = attempt['takeup'], attempt['balance']
        assert takeup==[25,58][index] and balance==50
        turns = attempt['turns']
        assert len(turns)==2 and all(1.89*math.pi<=angle<=2.3*math.pi for angle in turns)
        # Derive the crossing heights from the two offset ellipses at sin(theta)=1/2.
        height = 1.36*(1-.004*takeup)*math.sqrt(.75)
        seated = min(1,.8/height)
        wrap = seated*sum(min(math.pi,angle/2) for angle in turns)*(1-abs(balance-50)/50)
        capacity = takeup/100*math.exp(.18*wrap)
        assert math.isclose(attempt['wrap'],wrap) and math.isclose(attempt['capacity'],capacity)
        assert attempt['held']==(capacity>=1.45)==bool(index)
    assert math.isclose(capacity,a['capacity']) and math.isclose(capacity,float(row['seating_index']))
    return verify_placement(a,row,slips=1)


if __name__=='__main__':
    root = Path(sys.argv[1])
    a = json.loads((root/'dynamic.json').read_text())['anatomy']
    with (root/'dynamic.csv').open() as stream:
        row, = csv.DictReader(stream)
    print('PASS tear, contact, seating attempts, placement and score',verify(a,row))
    for key, value in [('contactTicks',0), ('tears',[]), ('events',a['events'][::-1]),
                       ('knotSlips',0), ('capacity',99), ('freeScore',dict(total=100))]:
        try:
            verify({**a,key:value},row)
        except AssertionError:
            continue
        raise AssertionError('Accepted invalid '+key)
    for field, value in [('turns',[0,0]), ('held',True), ('wrap',7), ('balance',90)]:
        altered=copy.deepcopy(a)
        altered['knotAttempts'][0][field]=value
        try:
            verify(altered,row)
        except AssertionError:
            continue
        raise AssertionError('Accepted invalid '+field)
    print('PASS rejected 10 altered records')
