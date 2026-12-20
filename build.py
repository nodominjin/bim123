"""Generate a double-clickable offline build using only the Python standard library."""
from pathlib import Path
from html import escape
import re,base64,sys
ROOT=Path(__file__).resolve().parent
target=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'dist'/'index.html'
target.parent.mkdir(exist_ok=True,parents=True)
def read(name):
    return (ROOT/name).read_text(encoding='utf-8')
def inline(m):
    js=read(m.group(1))
    assert '</script' not in js.lower()
    return '<script>\n'+js+'\n</script>'
def payload(name,filename):
    encoded=base64.b64encode((ROOT/filename).read_bytes()).decode()
    return '<script id="'+name+'" type="application/octet-stream">'+encoded+'</script>\n'
page=read('index.html').replace('<link rel="stylesheet" href="styles.css">','<style>\n'+read('styles.css')+'</style>')
page=re.sub(r'<script src="([^"]+)"></script>', inline, page)
page=page.replace('<!-- offline engine -->',payload('engine','vendor/ifc-runtime.zip')+payload('workerCode','geometry.js'))
licences=['Three.js and OrbitControls (https://github.com/mrdoob/three.js/tree/r160). OrbitControls adapted to a global THREE binding.','JSZip https://github.com/Stuk/jszip (MIT option).','web-ifc 0.0.82, unmodified binary and JS. MPL 2.0 source: https://github.com/ThatOpen/engine_web-ifc (official build https://thatopen.github.io/engine_web-ifc/build.zip).']
for file in ['three.LICENSE.txt','jszip.LICENSE.txt','LICENSE.md','LICENSE.manifold.txt']:
    licences.append(read('vendor/'+file))
page=page.replace('</body>','<pre hidden id="licenses">'+escape('\n\n'.join(licences))+'</pre></body>')
target.write_text(page,encoding='utf-8',newline='\n')
print(target.resolve(),target.stat().st_size)

