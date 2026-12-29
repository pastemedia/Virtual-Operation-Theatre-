"""Interleave the order of two real-engine dispatch strategies across trials."""
import sys
from pathlib import Path
from statistics import median
from time import perf_counter

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'build/scripts'))
from anatomy import Trial


class DeferredPulse:
    """Baseline that waits for FEM collection before sending the same Pulse input."""
    def __init__(self, worker):
        self.worker=worker

    def submit(self, request, axes):
        self.request=request
        self.axes=axes

    def collect(self):
        return self.worker.advance(self.request,self.axes)


def measure(mode, overlap):
    trial=Trial(mode)
    if not overlap:
        trial.phys=DeferredPulse(trial.phys)
    samples=[]
    trace=[]
    try:
        for tick in range(1,101):
            level=2 if 25<=tick<50 else int(50<=tick<75)
            start=perf_counter()
            trace.append(trial.step(tick,[-12,-3,9,8,-2,-8],level))
            samples.append((perf_counter()-start)*1000)
    finally:
        trial.close()
    return samples,trace


for organ in ('renal','liver'):
    expected=None
    results={False:[],True:[]}
    for overlap in (False,True,True,False):
        times,frames=measure(organ,overlap)
        if expected is None:
            expected=frames
        assert frames==expected
        results[overlap].extend(times)
        print(organ,'overlap' if overlap else 'ordered','median ms',round(median(times),3),
              'p95 ms',round(sorted(times)[94],3))
    for overlap,times in results.items():
        print(organ,'overlap' if overlap else 'ordered','200 windows median ms',round(median(times),3),
              'p95 ms',round(sorted(times)[189],3))
    print('PASS',organ,'four matching 100-frame traces including mesh, force, Jacobian and Pulse')
