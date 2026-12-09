"""Verify actual WebP integrity, pivot extraction, nonclipped silhouette and action range."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from PIL import Image

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root',type=Path,default=Path.cwd())
a=p.parse_args()
out=a.root.resolve()/'assets/runtime/harbor'
qa=a.root.resolve()/'qa/rig/harbor'
m=json.loads((out/'ake-atlas.json').read_text())
assert [len(m[k]) for k in ('stitch','directions','idle')]==[30,8,20]
assert [v['tMs'] for v in m['stitch']]==list(range(0,3000,100))
assert [v['sourceBlenderFrame'] for v in m['stitch']]==list(range(1,31))
pics={}
for k,d in m['atlases'].items():
    f=out/d['file']
    assert hashlib.sha256(f.read_bytes()).hexdigest()==d['sha256']
    im=Image.open(f).convert('RGBA')
    assert im.size==(d['width'],d['height']) and im.width<=1024 and im.height<=1024
    assert im.getchannel('A').getextrema()==(0,255)
    pics[k]=im
passes={}
for group in ('stitch','directions','idle'):
    seen=set()
    for info in m[group]:
        im=pics[info['atlas']];x,y,w,h=info['rect']
        assert x>=0 and y>=0 and x+w<=im.width and y+h<=im.height
        assert info['pivot']==info['anchors']['ground']
        px,py=info['pivot']
        assert 0<px<w and 0<py<h
        shot=im.crop((x,y,x+w,y+h))
        alpha=shot.getchannel('A');bb=alpha.getbbox()
        assert bb[0]>0 and bb[1]>0 and bb[2]<w and bb[3]<h
        seen.add(hashlib.sha256(shot.tobytes()).hexdigest())
    passes[group]=len(seen)
assert passes=={'stitch':30,'directions':8,'idle':20},passes
s=m['stitch']; left=s[0]['anchors']['clawL']
assert all(v['pivot']==s[0]['pivot'] for v in s)
v1=s[0]['tracking']['claw.L.tip'][1]-s[14]['tracking']['claw.L.tip'][1]
v2=s[0]['tracking']['claw.R.tip'][1]-s[14]['tracking']['claw.R.tip'][1]
assert v1>18 and v2>5,(v1,v2)
assert abs(s[29]['tracking']['claw.L.tip'][1]-s[0]['tracking']['claw.L.tip'][1])<.2
# Compare bakes within atlas scale, not synthetic claims of pixel exactness with source.
j={'images':m['atlases'],'uniqueVisualBakes':passes,
   'constantGroundPivot':s[0]['pivot'],'outerPincerLiftPxF00toF14':round(v1,3),'nearPincerLiftPxF00toF14':round(v2,3),
   'noAlphaClipping':True,'firstSourceFrame':0,'lastSourceFrame':29,'sourceFrameStepMs':100}
(qa/'atlas-check.json').write_text(json.dumps(j,indent=2)+'\n')
print(json.dumps(j))
