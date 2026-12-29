"""Compare the browser report with the paired worker observations."""
import csv
import json
import math
from pathlib import Path
import sys


def verify(folder, output=None):
    run=json.loads((folder/'live-run.json').read_text())
    rows=json.loads((folder/'live-observations.json').read_text())
    a=run['anatomy']
    cv=a['circulation']
    assert cv['source']==a['monitorSource']=='Pulse'
    assert run['ended'] and not a['completed'] and run['continuous']
    assert len(rows)>=run['steps']>0 and a['live']['tick']==run['steps']
    prior=None
    unconfirmed=0
    for i,r in enumerate(rows,1):
        assert r['tick']==i
        p=r['pulse']
        assert len(p)==6 and all(math.isfinite(x) for x in p)
        assert not prior or p[5]>=prior['pulse'][5]
        level=r['requested']
        if level==1:
            contact=(prior and prior['force'][1]>.001 and prior['tips'][4]<0 and r['tips'][4]<0 and
                     math.dist(prior['tips'][3::2],r['tips'][3::2])<=3)
            if not contact:
                level=2
                unconfirmed+=1
        assert r['applied']==level
        prior=r
    assert cv['unconfirmed']==unconfirmed and unconfirmed>=1
    assert {s[1] for s in cv['trace']}=={0,1,2}
    for sample in cv['trace']:
        t=sample[0]
        frame=rows[round(t*50)-1]
        hr,rr,sys_bp,dia,sat,loss=frame['pulse']
        assert sample[1:]==[frame['applied'],frame['force'][1],loss,hr,sys_bp,dia,rr,sat*100]
    last=rows[run['steps']-1]['pulse']
    assert cv['prior']==last[-1]>0 and cv['phase']=='Source closed'
    assert last==a['live']['pulse']
    assert all(row['pulse'][-1]==last[-1] for row in rows[-5:])
    assert cv['peakHR']==max(row['pulse'][0] for row in rows[:run['steps']])
    assert cv['minSYS']==min(row['pulse'][2] for row in rows[:run['steps']])
    if output:
        with output.open('w',newline='',encoding='utf-8') as stream:
            writer=csv.writer(stream)
            writer.writerow(['tick','simulated_s','requested_level','applied_level','left_N','right_N',
                             'HR_bpm','RR_per_min','systolic_mmHg','diastolic_mmHg','SpO2_pct','Pulse_loss_mL'])
            for row in rows:
                hr,rr,systolic,diastolic,sat,loss=row['pulse']
                writer.writerow([row['tick'],row['tick']/50,row['requested'],row['applied'],
                                 *row['force'],hr,rr,systolic,diastolic,sat*100,loss])
    print(f"PASS {run['steps']} real windows, {len(cv['trace'])} monitor samples, "
          f"{unconfirmed} unconfirmed pressure windows, {last[-1]:.4f} mL Pulse loss")


if __name__=='__main__':
    verify(Path(sys.argv[1]),Path(sys.argv[2]) if len(sys.argv)>2 else None)
