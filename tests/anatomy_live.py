"""Run with a staged Linux engine environment and rebuilt worker."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'build/scripts'))
from anatomy import Trial

for mode in ['liver','renal']:
    trial=Trial(mode)
    try:
        rows=[]
        for tick in range(1,41):
            level=0 if tick<=4 or tick>28 else 2 if tick<=16 else 1
            rows.append(trial.step(tick,[-12,-3,9,8,-2,-8],level))
        lost=[row['pulse'][-1] for row in rows]
        assert lost[0]==0<lost[15]<lost[27] and lost[-1]==lost[-5],lost
        assert min(rows[-1]['um'])<0 and max(rows[-1]['force'])>0
        print(mode,'PASS 40 windows. Pulse cumulative mL at 4/16/28/40',*[lost[i-1] for i in [4,16,28,40]],
              'SOFA min um',min(rows[-1]['um']))
    finally:
        trial.close()
