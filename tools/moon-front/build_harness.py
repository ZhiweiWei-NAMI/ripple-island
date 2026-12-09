"""Independent visual/real-input harness from the locked 6dd Morning Moss single file.
Does not build or patch the Moon gameplay deliverable. Never ship the fixture.
"""
import argparse, hashlib, json
from pathlib import Path
r=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser()
p.add_argument('--base',type=Path,required=True)
p.add_argument('--map',type=Path,required=True)
p.add_argument('--scene',type=Path)
p.add_argument('--out',type=Path,default=r/'build/moon-front-harness.html')
a=p.parse_args()
raw=a.base.read_bytes();assert hashlib.sha256(raw).hexdigest()=='6dd22d9a4b3f2376e96717f63ad69cde2d93427465c9fe34ce9fc0e990f9b325'
m=json.loads(a.map.read_text())
if 'tide' not in m:
    # Synthetic *harness* lane only if the runtime packer has not yet authored the exact seam;
    # the dry geometry, headings and all five junctions always remain the published plan.
    m['tide']={'area':{'polygon':[[901,1020],[975,1014],[1010,1053],[1135,1148],[1148,1190],[1122,1231],[1016,1232],[986,1148]],'entrance':[950,1019]}}
    m['regions']['tide-hide']={'name':'测试浅滩','anchor':[1074,1169],'walkPad':{'shape':'disk','radius':78}}
    m['corridors'].append({'id':'fixture-only-tide-lane','a':'tide-maze','b':'tide-hide','name':'潮线下石脊','width':76,'gate':'fixture-tide','type':'tide-spur',
                          'points':[[900,895],[943,1007],[992,1073],[1044,1143],[1074,1169]],'mouthA':[950,1019],'mouthB':[1024,1117]})
    m['moonFrontFixtureSyntheticTideLane']=True
if 'start' not in m['pins']:m['pins']['start']={'xy':m['regions']['market']['anchor'],'region':'market'}
body=raw.decode()
assert 'global.createM2Front=createM2Front' in body
assert body.count("'use strict';\n(()=>{")==1
part=(r/'src/ui/moon-shell-front.js').read_text()
if a.scene:part+='\n'+a.scene.read_text()
assert '</script' not in part.lower()
body=body.replace("'use strict';\n(()=>{",part+"\n'use strict';\n(()=>{",1)
inject=(r/'tools/moon-front/harness.inc.js').read_text().replace('/* MOON_FIXTURE_LAYOUT */null',json.dumps(m,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c'))
marker="resize();restoreRoom(save.room,save.x,save.y);titleMenu();rAF=requestAnimationFrame(loop);"
assert body.count(marker)==1
body=body.replace(marker,inject+'\n'+marker,1)
body=body.replace("const key=WORLD.migration.newKey,oldKey=WORLD.migration.oldKey,", "const key='ripple.moon-shell.front.fixture.v1',oldKey=key+'.none',",1)
a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(body)
print(f'{a.out.name}: {len(body.encode())} bytes, syntheticFixture={m.get("moonFrontFixtureSyntheticTideLane",False)}')
