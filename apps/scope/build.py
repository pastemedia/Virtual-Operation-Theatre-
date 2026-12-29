"""Pack a local MIT Three.js r160 distribution and the practice scene offline."""
from pathlib import Path
import hashlib,sys
root=Path(__file__).parent
pkg=Path(sys.argv[1])
three=(pkg/'build/three.min.js').read_bytes()
if hashlib.sha256(three).hexdigest()!='170c6789f43217c96b3170f4b42fafe135de7f7cd48497a4218f9757ee1d49fa':
    raise ValueError('Expected three@0.160.0')
page=(root/'index.html').read_text(encoding='utf8')
for name,source in [('THREE','/*\n'+(pkg/'LICENSE').read_text()+'\n*/\n'+three.decode()),('MODEL',(root/'model.js').read_text()),('SCENE',(root/'scene.js').read_text(encoding='utf8'))]:
    page=page.replace('/*'+name+'*/',source)
if len(sys.argv)==4:
    import json
    data=json.loads(Path(sys.argv[3]).read_text())
    if len(data)!=100:
        raise ValueError("Expected 100 verified frames")
    script=(root/"review.js").read_text(encoding="utf8")
    embedded=json.dumps(data,allow_nan=False,separators=(",",":")).replace("<",r"\u003c")
    page=page.replace("</html>","<script>const record="+embedded+";\n"+script+"</script></html>")
    page=page.replace("0.8</div>","0.9</div>").replace("Depth lab</title>","FEM review</title>")
Path(sys.argv[2]).write_text(page,encoding='utf8')
