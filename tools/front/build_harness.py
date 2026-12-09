"""Inject an isolated test adapter into reviewed M1 HTML to use the exact shipped controls.
Never used to produce a playable release. Geometry is a test fixture, not scene art.
"""
import argparse,re
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('--m1',type=Path,required=True)
p.add_argument('--world',type=Path,required=True)
p.add_argument('--out',type=Path)
a=p.parse_args()
root=Path(__file__).resolve().parents[2]
out=a.out or root/'build/m2-front-harness.html'
out.parent.mkdir(parents=True,exist_ok=True)
text=a.m1.read_text(encoding='utf-8')
script='<script>\n'+(root/'src/ui/m2-front.js').read_text(encoding='utf-8')+'\n</script>'
text=text.replace('<script>\n\'use strict\';',script+"<script>\n'use strict';",1)
assert 'global.createM2Front=createM2Front' in text
token="resize();restoreRoom(save.room,save.x,save.y);titleMenu();rAF=requestAnimationFrame(loop);"
assert text.count(token)==1
inject=(root/'tools/front/harness.js').read_text(encoding='utf-8').replace('/* WORLD_FIXTURE */null',a.world.read_text(encoding='utf-8'))
text=text.replace(token,inject+'\n'+token,1)
text=text.replace("const key='ripple.archipelago.m1.v1'","const key='ripple.archipelago.m2.front.qa-only.v1'")
out.write_text(text,encoding='utf-8')
print(out)
