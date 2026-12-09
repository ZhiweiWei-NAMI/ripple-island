"""Reproducible offline 紫钟 local slice; no private GIF / no HTTP assets."""
import argparse, base64, hashlib, json, re
from pathlib import Path
R=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser()
for k in ('base','shared-front','front','scene','actors','atlas-dir','npc-dir'):
    p.add_argument('--'+k,type=Path,required=True)
p.add_argument('--output',type=Path,default=R/'dist/ripple-purple-bell-local.html')
p.add_argument('--report',type=Path,default=R/'qa/world/purple-build.json')
a=p.parse_args()
sha=lambda b:hashlib.sha256(b).hexdigest()
read=lambda f:json.loads(f.read_text())
def J(v):return json.dumps(v,ensure_ascii=False,allow_nan=False,separators=(',',':')).replace('<','\\u003c')
def js(s):
    assert '</script' not in s.lower(),'source cannot close the script block'
    return s
SRC={
 'interior':'97cc9992d04107cb724c59687a8110151230247fbf9dd5d93394128b9f3dece2',
 'outside':'49517e62236412ab0206ec3044d6ac680bd43e01e08f0508ede3e10f2216b53f',
}
RAW=a.base.read_bytes(); B=RAW.decode()
BASE='6dd22d9a4b3f2376e96717f63ad69cde2d93427465c9fe34ce9fc0e990f9b325'
assert sha(RAW)==BASE,'HUD reference must be the audited 6dd base'
style=B.split('<style>',1)[1].split('</style>',1)[0]
hud=B[B.index('<div id="hud" hidden>'):B.index('<div id="toast" hidden>')]
assert hud.count('class="act"')==4 and all(hud.count(f'id="{n}"')==1 for n in ('atk','roll','guard','use','knob','mini'))
hud=hud.replace('苔跳王 · 大团子','紫钟守卫·大音钟').replace('查看航海图','查看岛内路线（只读）')
hud=hud.replace('<div id="roomTag"></div>','<div id="roomTag"></div><div id="bellTag" role="status">外岛 · 海风</div>')
icons=B[B.index('const iconPaths={heart:'):B.index('const WORLD=globalThis.MORNING_MOSS_LAYOUT')]
courier=json.loads(re.search(r'const M1_ATLAS=(\{.*\});',B)[1])
courier['sprites']={k:v for k,v in courier['sprites'].items() if k.startswith('hero')}
assert courier['image'].startswith('data:image/webp;base64,')
layouts={}
for k,h in SRC.items():
    f=R/'src/world'/f'purple-bell-{k}.design.json'
    assert sha(f.read_bytes())==h,'geometry lock broken: '+k
    layouts[k]=read(f)
actors={};sizes={}
for k in ('greatbell','bellbeast','bat','tone-deaf-bell'):
    d=a.npc_dir if k=='tone-deaf-bell' else a.atlas_dir
    obj=read(d/(k+'.json'))
    manifest=obj['atlas'] if k=='tone-deaf-bell' else {'file':obj['image'],'sha256':obj['imageSha256']}
    img=(d/manifest['file']).read_bytes()
    assert sha(img)==manifest['sha256'],'atlas hash mismatch: '+k
    actors[k]={'manifest':obj,'image':'data:image/webp;base64,'+base64.b64encode(img).decode('ascii')}
    sizes[k]={'bytes':len(img),'sha256':sha(img)}
hdr=''.join('globalThis.RIPPLE_PURPLE_'+k+'='+J(v)+';\n' for k,v in {
  'LAYOUTS':layouts,'RULES':read(R/'src/world/purple-rules.json'),'ATLASES':actors,'COURIER':courier}.items())
shared=a.shared_front.read_text()
assert shared.strip() in B,'shared front differs from locked HUD base'
script=[hdr,'(()=>{const $=id=>document.getElementById(id);'+icons+'})();',shared]
mods={}
for f,api in [(a.front,'createPurpleBellFront'),(a.scene,'createPurpleBellArt'),(a.actors,'createPurpleBellActors')]:
    s=f.read_text();assert api in s
    script.append(s);mods[f.name]=sha(s.encode())
for name in ('src/world/purple-geometry.js','src/game/purple-mechanics.js','src/game/purple-runtime.js'):
    s=(R/name).read_text()
    if name.endswith('purple-runtime.js'):
        s=s.replace('/* PURPLE_CONTROLS_SLOT */',(R/'src/game/purple-controls.inc.js').read_text())
    script.append(s);mods[Path(name).name]=sha(s.encode())
html=(R/'src/game/purple-shell.html').read_text().replace('/* LOCKED_HUD_CSS_SLOT */',style).replace('<!-- LOCKED_HUD_MARKUP_SLOT -->',hud).replace('/* PURPLE_RUNTIME_SLOT */','\n'.join(map(js,script)))
assert html.count('/* PURPLE_QA_HOOK */')==1 and 'src="http' not in html and 'http-equiv=' not in html
assert not re.search(r'<script\s+src=|<img\s+src=|\.gif["\']|\.mp4["\']',html,re.I)
raw=html.encode()
a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_bytes(raw)
a.report.parent.mkdir(parents=True,exist_ok=True);a.report.write_text(json.dumps({
 'format':'standalone local offline file; purple outer and dungeon only',
 'releaseStatus':'CANDIDATE; input QA separately',
 'baseSha256':BASE,'geometrySha256':SRC,'moduleSha256':mods,
 'builtSha256':sha(raw),'bytes':len(raw),'sourceActorWebP':sizes,
 'buttons':['guard','use','roll','atk'],'networkExternalAssets':False,'privateReferenceBundled':False,
},ensure_ascii=False,indent=2)+'\n')
print(a.output,len(raw),sha(raw))
