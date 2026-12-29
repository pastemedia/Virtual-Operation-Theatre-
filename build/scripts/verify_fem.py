"""Validate the scripted FEM session against an independent volume calculation."""
import argparse
import base64
import csv
import json
import math
from pathlib import Path
import sqlite3
import sys
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent))
from diagnose import CHANNELS, digest, require, check_pulse


def geometry():
    z,y,x=np.indices((4,11,17))
    rest=np.stack((x-8,z-3,y-5),axis=-1).reshape(-1,3)*8.
    base=np.arange(748).reshape(4,11,17)[:-1,:-1,:-1].flatten()
    corners=np.array([[0,1,188,205],[0,1,18,205],[0,17,18,205],
                      [0,17,204,205],[0,187,204,205],[0,187,188,205]])
    return rest,(base[:,None,None]+corners).reshape(-1,4)


def volumes(p,cells):
    a,b,c,d=p[cells].transpose(1,0,2)
    return np.einsum('ij,ij->i',b-a,np.cross(c-a,d-a))


def verify(path,reference,baseline):
    db=sqlite3.connect(path.resolve().as_uri()+"?mode=ro",uri=True)
    try:
        require(db.execute("PRAGMA integrity_check").fetchall()==[("ok",)] and
                db.execute("PRAGMA user_version").fetchone()==(5,), "Not a valid FEM journal")
        [(sid,status,state)]=db.execute("SELECT * FROM attempts")
        require(status=="finished" and sid==path.parent.name and state==digest(baseline),"Session mismatch")
        require(list(db.execute("SELECT * FROM controls ORDER BY id"))==[
            (36,700000000,"pause"),(37,700000000,"resume")],"Pause mismatch")
        for table in ("windows","fem"):
            require(db.execute("SELECT count(*) FROM "+table).fetchone()==(100,), "Incomplete journal")
        frames=list(db.execute("""SELECT id,ns,axes,positions,observations,sofa_ns,pulse_ns,latency_ms,
             a_n,b_n,min_j,mesh_um FROM windows JOIN fem USING(id) ORDER BY id"""))
    finally:
        db.close()
    with reference.open(newline="") as src:
        reader=csv.DictReader(src)
        require(reader.fieldnames==["step","engine_s","elapsed_s","dt_s",*CHANNELS,"quality"],"Units changed")
        rows=list(reader)
    check_pulse(rows)
    require(len(frames)==100 and float(rows[0]["dt_s"])==.02,"Incomplete timeline")
    rest,cells=geometry()
    initial=volumes(rest,cells)
    require(len(cells)==2880 and (np.abs(initial)==512).all(),"Reference mesh")
    output=[]
    peak=[0.,0.]
    low=1.
    largest=0.
    timings=[]
    pulse_delta=0.
    for k,(frame,row) in enumerate(zip(frames,rows),1):
        i,t,axes,pos,obs,m,p,ms,a,b,j,raw=frame
        require(i==(k if k<=35 else k+2) and t==m==p==k*20000000,"Clock mismatch")
        tips=json.loads(pos)
        require(axes==pos and len(tips)==6 and math.isfinite(ms) and ms>=0,"Bad input or timing")
        for hand,f in enumerate((a,b)):
            u=k-10*hand
            approach=min(1,max(0,u/15))
            slide=min(1,max(0,(u-30)/10))
            expected=[(2*hand-1)*(36-12*approach-6*slide),min(12,max(-6,12-.6*u,-6+.6*(u-40))),-21+7*approach]
            require(math.dist(tips[3*hand:3*hand+3],expected)<1e-4,"Unexpected tip position")
            require(0<=f<10 and (f==0 if u<=19 or u>=60 else True),"Unexpected contact")
            require(not 30<=u<=40 or f>.02,"Missing held contact")
            peak[hand]=max(peak[hand],f)
        require(len(raw)==4488 and not any(raw[:1122]),"Bad mesh or moved support")
        delta=np.frombuffer(raw,dtype='<i2').reshape(-1,3)*.001
        ratio=volumes(rest+delta,cells)/initial
        require(.05<ratio.min() and ratio.max()<4 and abs(ratio.min()-j)<.002,"Volume mismatch")
        require(np.abs(delta).max()<20,"Excess motion")
        low=min(low,j)
        depth=float(-delta[561:,1].min())
        interior=float(np.abs(delta[187:561,1]).max())
        largest=max(largest,depth)
        if k==100:
            require(np.abs(delta).max()<.05,"Pad failed to recover")
        values=json.loads(obs)
        require(set(values)==set(CHANNELS),"Channel mismatch")
        for c in CHANNELS:
            diff=abs(values[c]-float(row[c]))
            require(diff<1e-10,"Pulse regression")
            pulse_delta=max(pulse_delta,diff)
        timings.append(ms)
        output.append([tips,[a,b],[values[c] for c in CHANNELS],depth,interior,base64.b64encode(raw).decode()])
    require(largest>1,"No deformation")
    return dict(session=sid,frames=100,tetrahedra=len(cells),peak_n=peak,max_indent_mm=largest,
                minimum_volume_ratio=low,final_residual_mm=float(np.abs(delta).max()),
                pulse_max_delta=pulse_delta,worker_p95_ms=sorted(timings)[94],
                journal_sha256=digest(path),reference_sha256=digest(reference),baseline_sha256=state),output


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    for arg in ("journal","reference","baseline"):
        parser.add_argument(arg,type=Path)
    parser.add_argument("--frames",type=Path)
    args=parser.parse_args()
    report,data=verify(args.journal,args.reference,args.baseline)
    if args.frames:
        args.frames.write_text(json.dumps(data,separators=(",",":"),allow_nan=False))
    print(json.dumps(report,indent=2))
