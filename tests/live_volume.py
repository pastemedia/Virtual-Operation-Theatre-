"""Drive the volume exercise through the real local engine host."""
import json, os, signal, subprocess, sys
from pathlib import Path

organ=sys.argv[1] if len(sys.argv)>1 else 'renal'
name='live-'+('kidney' if organ=='renal' else 'liver')
out=Path('out/results53')
records=Path('out/anatomy')
before=set(records.glob('*/frames.jsonl'))
host=subprocess.Popen([sys.executable,'-u','build/scripts/anatomy.py'],stdout=subprocess.PIPE,text=True)
try:
    url=host.stdout.readline().strip()
    assert url.startswith('http://127.0.0.1:')
    subprocess.run([sys.executable,'-u','tests/branch_browser.py',organ],env=dict(os.environ,OMEGA_TEST_URL=url),check=True,timeout=450)
finally:
    host.send_signal(signal.SIGINT)
    host.wait(timeout=20)
source,=set(records.glob('*/frames.jsonl'))-before
frames=[json.loads(line) for line in source.read_text().splitlines()]
a=json.loads((out/(name+'.json')).read_text())['anatomy']
assert all(r['tick']==i+1 and len(r['um'])==187 for i,r in enumerate(frames))
assert {r['level'] for r in frames}=={0,1,2}
assert frames[a['live']['tick']-1]['pulse']==a['live']['pulse']
assert a['live']['lossML']>0
for row in a['padTrace']:
    pulse=frames[round(row[0]*50)-1]['pulse']
    assert [pulse[0],pulse[2]]==row[4:6],row
(out/(name+'-frames.jsonl')).write_bytes(source.read_bytes())
print('PASS',name,len(frames),'worker frames and',len(a['padTrace']),'matched Pulse samples')
