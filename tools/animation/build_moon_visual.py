"""Build the Moon Shell independent animation lab and optional world --actors module."""
import argparse
import ast
import base64
import hashlib
import json
import re
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--layout',type=Path,required=True,help='World JSON or assembled Moon Shell HTML')
p.add_argument('--world-builder',type=Path,help='If supplied with a design JSON, read its tide/branch literals without executing it')
p.add_argument('--m2-kernel',type=Path,required=True)
p.add_argument('--moon-kernel',type=Path,required=True)
p.add_argument('--moon-mechanics',type=Path,help='Use the existing World fixed-step simulation to obtain natural tides')
p.add_argument('--atlas-root',type=Path,required=True)
p.add_argument('--npc-root',type=Path,required=True)
a=p.parse_args()
root=a.root.resolve()
sha=lambda b:hashlib.sha256(b).hexdigest()
raw=a.layout.read_bytes()
def safejson(x):
    return json.dumps(x,separators=(',',':'),ensure_ascii=False,allow_nan=False).replace('<','\\u003c')
meta={'layoutInputSha256':sha(raw),'layoutInputType':'compiled-world-html' if a.layout.suffix=='.html' else 'world-json'}
if a.layout.suffix=='.html':
    mt=re.search(r'globalThis\.RIPPLE_MOON_LAYOUT=(\{.*\});$',raw.decode(),re.M)
    assert mt,'Cannot locate declared layout'
    lay=json.loads(mt[1])
else:
    lay=json.loads(raw)
if 'tide' not in lay and a.world_builder:
    # Read only literal geometry declarations, no executing or modifying World's tooling.
    builder=a.world_builder.read_bytes()
    meta['worldBuilderSha256']=sha(builder)
    trees=ast.parse(builder.decode())
    for n in trees.body:
        if isinstance(n,ast.Assign) and len(n.targets)==1:
            line=ast.unparse(n.targets[0])
            if line=="m['tide']":lay['tide']=ast.literal_eval(n.value)
            if line=="m['migration']":lay['migration']=ast.literal_eval(n.value)
            if line=="m['regions']['tide-hide']":lay['regions']['tide-hide']=ast.literal_eval(n.value)
        if isinstance(n,ast.Expr) and isinstance(n.value,ast.Call):
            f=ast.unparse(n.value.func)
            if f=="m['corridors'].append":
                v=ast.literal_eval(n.value.args[0])
                if v['type']=='tide-spur':lay['corridors'].append(v)
            if f=="m['pins'].update":
                try:
                    v=ast.literal_eval(n.value.args[0]); lay['pins'].update(v)
                except (ValueError,SyntaxError):pass
    meta['layoutInputType']='design-json-plus-World-builder-tide-literals'
assert lay['id']=='moon-shell' and lay['world']['width']==1780 and lay['world']['height']==1300
assert lay['tide']['highSec']>0 and lay['tide']['lowSec']>0 and len(lay['tide']['area']['polygon'])>=3
meta['worldGeometryEmbeddedSha256']=sha(safejson(lay).encode())
assets={}; rows=[]
for id in ('clam','shear','crabking','dozy-frog'):
    d=(a.npc_root if id=='dozy-frog' else a.atlas_root)
    js=(d/(id+'.json')).read_bytes()
    rec=json.loads(js)
    info=rec['atlas'] if id=='dozy-frog' else {'file':rec['image'],'sha256':rec['imageSha256'],'bytes':rec['bytes']}
    b=(d/info['file']).read_bytes()
    assert sha(b)==info['sha256'] and len(b)==info['bytes'],id
    rec['dataURI']='data:image/webp;base64,'+base64.b64encode(b).decode('ascii')
    assets[id]=rec
    rows.append({'id':id,'atlasSha256':sha(b),'indexSha256':sha(js),'compressedBytes':len(b),'gifExactMatch':'N/A'})
meta['actors']=rows
meta['m2KernelSha256']=sha(a.m2_kernel.read_bytes())
meta['moonKernelSha256']=sha(a.moon_kernel.read_bytes())
if a.moon_mechanics:meta['moonMechanicsSha256']=sha(a.moon_mechanics.read_bytes())
src=root/'src/animation'
pieces=[(src/f).read_text() for f in ('moon-actors.js','moon-tide.js','moon-runtime-bridge.js')]
frog='globalThis.RIPPLE_MOON_FROG_BUNDLE='+safejson({'dozy-frog':assets['dozy-frog']})+';\n'
dist=root/'dist'
dist.mkdir(parents=True,exist_ok=True)
(dist/'moon-shell-visual-bridge.js').write_text(frog+'\n'.join(pieces))
html=(root/'tools/animation/moon-lab.template.html').read_text()
for mark,out in [('__WORLD_KERNEL__',a.m2_kernel.read_text()+a.moon_kernel.read_text()+(a.moon_mechanics.read_text() if a.moon_mechanics else '')),('__VISUAL__','\n'.join(pieces)),('__DATA__',safejson({'layout':lay,'atlas':assets,'meta':meta}))]:
    assert html.count(mark)==1 and '</script' not in out.lower(),mark
    html=html.replace(mark,out)
qa=root/'qa/animation/moon'
qa.mkdir(parents=True,exist_ok=True)
(qa/'moon-shell-animation-lab.html').write_text(html)
(qa/'asset-snapshot.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n')
print('Lab',len(html.encode()),'bytes',meta['layoutInputType'],'high / low seconds',lay['tide']['highSec'],lay['tide']['lowSec'])
