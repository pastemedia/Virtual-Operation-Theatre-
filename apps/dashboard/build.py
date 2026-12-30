"""Bundle trusted, self-contained Omega evidence pages and thumbnail screenshots."""
import base64
import hashlib
from pathlib import Path
import sys

root = Path(__file__).parent
source, target = map(Path, sys.argv[1:])
page = (root/'index.html').read_text(encoding='utf8')
for name in ('transfer.html', 'fem.html', 'practice.png', 'angle.png', 'browser.png', 'lab.png'):
    asset = source/name
    if not asset.exists():
        page = page.replace('@'+name, '')
        continue
    raw = asset.read_bytes()
    if name.endswith('.html'):
        assert b'</html>' in raw and b'Content-Security-Policy' in raw
    page = page.replace('@'+name, base64.b64encode(raw).decode())
# Reuse the reviewed offline three@0.160.0 distribution (from fem.html or vendored third_party/three).
vendored = root.parents[1]/'third_party/three/three.min.js'
if (source/'fem.html').exists():
    three = b'console.warn('+(source/'fem.html').read_bytes().split(b'*/\nconsole.warn(',1)[1].split(b'</script>',1)[0]
elif vendored.exists():
    three = vendored.read_bytes()
else:
    raise FileNotFoundError('Missing three@0.160.0 in source/fem.html or third_party/three/three.min.js')
if hashlib.sha256(three).hexdigest()!='170c6789f43217c96b3170f4b42fafe135de7f7cd48497a4218f9757ee1d49fa':
    raise ValueError('Expected three@0.160.0')
procedures=(root/'procedure.js').read_text(encoding='utf8')+'\n'
for module in ('anatomy','skills'):
    lab = root.parent/module
    scene = (lab/'view.html').read_text(encoding='utf8').replace('/*THREE*/',three.decode())
    for tag, name in [('MODEL','model.js'),('VIEW','view.js')]:
        script=(lab/name).read_text(encoding='utf8')
        if tag=='MODEL':
            script=(root/'surface.js').read_text(encoding='utf8')+'\n'+script
            if module=='anatomy':
                script=procedures+script
                # Use the same solid validation and voxelization as the cutting scene.
                grid=(root.parent/'skills/model.js').read_text(encoding='utf8')
                script+='\nconst {prepareVolume,OrganNeedle}=(()=>{\n'+grid+'\nreturn {OrganNeedle:Closure,prepareVolume:(surface,fine=false)=>new Solid(voxelize(surface,fine)).cells};\n})();'
        if tag=='VIEW':
            script=(root/'scope.js').read_text(encoding='utf8')+'\n'+script
            if module=='anatomy':
                script=(lab/'section.js').read_text(encoding='utf8')+'\n'+(lab/'theatre.js').read_text(encoding='utf8')+'\n'+script
        scene = scene.replace('/*'+tag+'*/',script)
    page = page.replace('@'+module,base64.b64encode(scene.encode()).decode())
target.write_text(page.replace('/*CLIENT*/', procedures+(root/'progress.js').read_text(encoding='utf8')+'\n'+(root/'client.js').read_text(encoding='utf8')), encoding='utf8')
