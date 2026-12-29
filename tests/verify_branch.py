"""Check the paired browser exports independently of the renderer."""
import csv
import json
from pathlib import Path
import sys


def verify(run, row):
    stats = run['anatomy']
    for key,field in [('leftMoves','left_moves'),('dualMoves','dual_moves'),
                      ('tearVolume','tear_mm3'),('tearSteps','tear_steps')]:
        assert stats[key]==float(row[field])==0
    assert not stats['manual'] and int(row['manual'])==0
    assert int(row['exchanges'])==stats['exchanges']==3
    assert int(row['wrong_tool'])==stats['wrongTool']==0
    assert int(row['tip_contacts'])==stats['collisions']==0
    assert float(row['peak_conductance_change'])==stats['peakFlowChange']==0
    assert float(row['peak_strain'])==stats['peakStrain']
    assert int(row['blade_stops'])==stats['bladeStops']
    assert stats['completed'] and stats['organ'] == row['material']
    events = stats['events']
    def times(name):
        return [e['s'] for e in events if e['name'] == name]
    stop, = times('Coagulation interrupted')
    first, second = times('Coagulation complete')
    source='pulse' if stats.get('live') else 'demo'
    recovered, = times('Field verified' if source=='pulse' else 'Monitor recovered')
    cleared, = times('Fluid cleared')
    assert second < cleared <= recovered
    moved, = times('Piece moved')
    assert stop < first < second < recovered <= moved
    trace = stats['padTrace']
    for previous, current in zip(trace, trace[1:]):
        assert current[0] > previous[0] and current[2] >= previous[2]
    assert all(0 <= sample[6] < 30 for sample in trace)
    samples = {sample[0]: sample for sample in trace}
    assert [samples[t][3] for t in (stop, first, second, recovered)] == [2, 1, 0, 0]
    assert samples[second][1] == 0 and samples[recovered][1] == 0
    for sample in trace:
        assert abs(sample[7]+sample[8]-sample[2])<1e-7
        assert abs(sample[13]+sample[14]-sample[12])<1e-7
        assert 0 <= sample[11] <= 1
    wiped, = times('Lens cleaned')
    assert second <= wiped and samples[wiped][17:] == [0, 0, 1]
    assert float(row['peak_lens']) == stats['peakLens'] >= max(r[17] for r in trace) > 0
    assert int(row['lens_wipes']) == stats['lensWipes'] == 1
    assert all(len(r)==20 and 0<=r[17]<=1 and r[19]==int(r[0]>=wiped) for r in trace)
    rinse, = times('Irrigation pulse')
    assert second <= rinse < cleared
    assert samples[rinse][13] == .75 and samples[cleared][13] == 0
    assert abs(float(row['irrigant_removed'])-stats['irrigant'])<1e-7
    assert stats['hazeTicks']>0 and stats['peakSmoke']>=max(p[11] for p in trace)
    assert samples[second][7]>0 and samples[cleared][7]==0
    assert abs(float(row['drained_index'])-stats['padLoss'])<1e-7
    assert float(row['thermal_damage'])==stats['thermalDamage']>0
    assert source=='pulse' or samples[stop][4] > samples[recovered][4] and samples[stop][5] < samples[recovered][5]
    assert samples[second][2] == samples[recovered][2] == float(row['loss_index'])
    for key, field in [('peakHR',source+'_peak_hr'), ('minBP',source+'_min_sys'),
                       ('recoveries','recoveries'), ('interruptions','coagulation_stops')]:
        assert stats[key] == float(row[field])


def verify_clips(stats):
    events=[e['name'] for e in stats['events']]
    assert stats['manual'] and stats['exchanges']==2 and stats['wrongTool']==1
    assert events.count('Tool withdrawn')==2
    assert stats['peakFlowChange']>0 and stats['collisions']==len(stats['contacts3D'])==1
    contact,=stats['contacts3D']
    assert contact['kind']=='blade' and contact['part']=='edge / jaw'
    assert contact['s']==stats['events'][events.index('Blade stopped')]['s']
    assert events[:2]==['Tool withdrawn','Inserted Clip prep']
    assert events[10:12]==['Tool withdrawn','Inserted Blade']
    assert events[2:10]==['Site exposed','Clip placed']*4
    assert events.count('Blade stopped')==stats['bladeStops']==1 and stats['peakStrain']>0
    assert len(stats['clipSites'])==4
    for branch,x,y in stats['clipSites']:
        assert min(abs(x+5.75),abs(x-2.6))<.2 and branch in (1,2)
        assert abs(y-(x+10)*(6 if branch==1 else -6)/17)<1e-6
    assert events.index('Blade stopped')<events.index('Protected division')<events.index('Piece moved')
    assert stats['completed'] and stats['protectedBranches']==2 and stats['layerMM']==.25
    assert stats['vascularClips']==stats['exposedSites']==4 and not stats['prepMisses']
    assert stats['padTrace'][-1][18]==4 and not stats['padLoss']
    assert all(r[1:4]==[0,0,0] and not r[17] for r in stats['padTrace'])
    # The guarded sweep at x=16 must never reach the list of removed samples.
    assert stats['strokes'] and all(abs(x)<.1 for _,x,y in stats['strokes'])
    assert {(branch,x<0) for branch,x,y in stats['clipSites']} == {
        (1,True),(1,False),(2,True),(2,False)}


def verify_tear(a):
    assert a['leftMoves']==4 and a['dualMoves']==2
    assert a['tearVolume']==12 and a['tearSteps']==1 and a['removed']==60
    assert a['vesselHits']==1 and not a['completed']
    names=[e['name'] for e in a['events']]
    assert names.index('Left grasp')<names.index('Blade · 4 mm')<names.index('Tissue tear')
    tear,=[e['s'] for e in a['events'] if e['name']=='Tissue tear']
    injury,=[e['s'] for e in a['events'] if e['name']=='Vessel injury · 5 mm']
    assert injury==tear and a['padTrace'][0][0]==tear and a['padTrace'][0][3]==1
    assert all(abs(r[7]+r[8]-r[2])<1e-7 for r in a['padTrace'])


if __name__ == '__main__':
    root = Path(sys.argv[1])
    tear=json.loads((root/'bimanual.json').read_text())['anatomy']
    verify_tear(tear)
    for field in ['dualMoves','tearVolume','vesselHits']:
        try:
            verify_tear({**tear,field:0})
        except AssertionError:
            continue
        raise AssertionError('Accepted invalid '+field)
    print('PASS bimanual cut, tear and injury trace including negative controls')
    for organ in ['kidney', 'liver']:
        stats=json.loads((root/(organ+'-clips.json')).read_text())['anatomy']
        verify_clips(stats)
        duplicate = [stats['clipSites'][0]] * 4
        for invalid in [{'clipSites':duplicate}, {'strokes':[[0,16,0]]+stats['strokes']},
                        {'contacts3D':[{**stats['contacts3D'][0],'s':-1}]}, {'exchanges':1}]:
            try:
                verify_clips({**stats, **invalid})
            except AssertionError:
                continue
            raise AssertionError('Accepted corrupted clip, stroke, exchange or contact data')
        print('PASS',organ,'clip sequence and protected division')
    for organ in ['kidney', 'liver', 'live-kidney', 'live-liver']:
        session = json.loads((root / (organ+'.json')).read_text())
        with (root / (organ+'.csv')).open() as stream:
            record, = csv.DictReader(stream)
        verify(session, record)
        if organ.startswith('live-'):
            frames=[json.loads(line) for line in (root/(organ+'-frames.jsonl')).read_text().splitlines()]
            assert all(f['tick']==i+1 for i,f in enumerate(frames))
            for sample in session['anatomy']['padTrace']:
                pulse=frames[round(sample[0]*50)-1]['pulse']
                assert [pulse[0],pulse[2]]==sample[4:6]
            print('PASS verified',len(frames),'worker frames')
        print('PASS', organ, 'event order, channel counts, monitor recovery and instructor export')
        session['anatomy']['padTrace'][-1][3] = 1
        try:
            verify(session, record)
        except AssertionError:
            print('PASS rejected reopened channel at recovery')
        else:
            raise AssertionError('Invalid recovery accepted')
