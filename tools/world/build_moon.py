"""Assemble Moon Shell as a local offline HTML, pinned to the exact M2 geometry ABI."""
import argparse,base64,hashlib,json,re
from pathlib import Path
R=Path(__file__).resolve().parents[2];P=argparse.ArgumentParser()
P.add_argument('--base',type=Path,required=True);P.add_argument('--kernel',type=Path,required=True)
for item in ('scene','front','shared-front','actors','tide-art','atlas-dir'):P.add_argument('--'+item,type=Path)
P.add_argument('--output',type=Path,default=R/'dist/ripple-moon-shell-local.html')
a=P.parse_args()
H='6dd22d9a4b3f2376e96717f63ad69cde2d93427465c9fe34ce9fc0e990f9b325'
raw=a.base.read_bytes();assert hashlib.sha256(raw).hexdigest()==H,'base byte mismatch, expected locked integrated M2 6dd'
upstream=raw.decode('utf8')
style=upstream.split('<style>',1)[1].split('</style>',1)[0]
hud=upstream[upstream.index('<div id="hud" hidden>'):upstream.index('<div id="toast" hidden>')]
assert all(hud.count('id="'+x+'"')==1 for x in ('atk','roll','use','guard','knob')) and hud.count('class="act"')==4
hud=hud.replace('苔跳王 · 大团子','潮壳王 · 拍浪蟹').replace('查看航海图','查看月贝路线（只读）')
hud=hud.replace('<div id="roomTag"></div>','<div id="roomTag"></div><div id="tideTag" role="status">涨潮</div>')
icon=upstream[upstream.index('const iconPaths={heart:'):upstream.index('const WORLD=globalThis.MORNING_MOSS_LAYOUT')]
k=a.kernel.read_text()
assert k.strip() in raw.decode('utf8'),'geometry kernel locked inheritance not proven'
m=json.loads((R/'src/world/moon-shell.layout.json').read_text())
assert m['world']['width']==1780 and m['world']['height']==1300 and m['acceptance']['loopClockwise']==['market','tide-maze','echo-cave','market']
# Append the only timed collision change. Existing pads, corridors, pins and gates remain unchanged.
m['tide']={
  'highSec':37,'lowSec':32,'branchRegion':'tide-hide','gateId':'low-tide-optional','signPin':'tide-clock',
  'area':{'polygon':[[887,1005],[943,997],[1096,1112],[1166,1171],[1137,1235],[1020,1236],[986,1165],[922,1079]]},
  'policy':'No change to dry networks. If phase reverses inside the tide branch, permits retreat without teleport. Save retains tide and restoration safety.',
}
m['regions']['tide-hide']={'name':'潮线下的隐滩','anchor':[1074,1169],'walkPad':{'shape':'disk','radius':78},'countsToward24':False,'classification':'optional-tide'}
m['corridors'].append({'id':'tide-maze--tide-hide','a':'tide-maze','b':'tide-hide','name':'潮线下的石脊','width':76,'bidirectional':True,
 'gate':'low-tide-optional','type':'tide-spur','points':[[900,895],[941,1007],[992,1073],[1044,1143],[1074,1169]],
 'mouthA':[957.749,1028.676],'mouthB':[1024.583,1116.861]})
# Exact leave/entry points for the two activated pads.
import math
e=m['corridors'][-1];ys=m['world']['yScale']
def gap(q,d):
 x,y=d['anchor'];return math.hypot(q[0]-x,(q[1]-y)/ys)-d['walkPad']['radius']
def contact(ps,r):
 for A,B in zip(ps,ps[1:]):
  if gap(B,r)>0:
   lo,hi=0,1
   for iteration in range(45):
    mid=(lo+hi)*.5;C=[A[i]+(B[i]-A[i])*mid for i in (0,1)]
    if gap(C,r)>0:hi=mid
    else:lo=mid
   return [round(A[i]+(B[i]-A[i])*(lo+hi)*.5,3) for i in (0,1)]
e['mouthA']=contact(e['points'],m['regions']['tide-maze'])
e['mouthB']=contact(e['points'][::-1],m['regions']['tide-hide'])
m['pins'].update({'start':{'name':'本地切片起点','region':'market','xy':[275,980],'kind':'start'},'tide-clock':{'name':'看潮牌／候潮','region':'market','xy':[284,981],'kind':'tide-control'},
 'encounter-safe':{'name':'回音贝洞安全点','region':'echo-cave','xy':[806,340],'kind':'field-recovery'},
 'low-cache':{'name':'收潮汐暗袋','region':'tide-hide','xy':[1084,1177],'kind':'tide-reward'},
 'shell-node-west':{'name':'集市月贝母','region':'market','xy':[235,942],'kind':'finite-resource'},
 'shell-node-upper':{'name':'贝背月贝母','region':'shell-terrace','xy':[446,511],'kind':'finite-resource'},
 'shell-node-cave':{'name':'洞口月贝母','region':'echo-cave','xy':[777,366],'kind':'finite-resource'}})
m['encounter']['retreatBuffer']={'depth':56,'untilX':m['encounter']['zone'][0]+56,'blocksBossBodiesOnly':True}
m['migration']={'newKey':'ripple.m2.moon-shell.v1','oldKey':None,'legacyRoomAnchors':{'duel':'arena-safe','market':'start','secret':'secret-box','tide-hide':'low-cache'},
                'schema':'ripple.moon-shell.save.v1','crossIslandImport':False}
m['status']='moon-local-test-slice'
inline={}
if a.atlas_dir:
 for actor in ('crabking','clam','shear'):
  d=json.loads((a.atlas_dir/(actor+'.json')).read_text());q=(a.atlas_dir/d['image']).read_bytes()
  assert hashlib.sha256(q).hexdigest()==d['imageSha256']
  d['dataURI']='data:image/webp;base64,'+base64.b64encode(q).decode()
  inline[actor]=d
def unit(s):
 assert '</script' not in s.lower(),'pack source contains HTML closing token'
 return s
def JSON(x):return json.dumps(x,ensure_ascii=False,allow_nan=False,separators=(',',':')).replace('<','\\u003c')
hero=json.loads(re.search(r'const M1_ATLAS=(\{.*\});',upstream)[1])
hero['sprites']={k:v for k,v in hero['sprites'].items() if k.startswith('hero')}
s='globalThis.RIPPLE_MOON_COURIER='+JSON(hero)+';\n'
s+='globalThis.RIPPLE_MOON_LAYOUT='+JSON(m)+';\n'
s+='globalThis.RIPPLE_MOON_ATLASES='+JSON(inline)+';\n'
s+=unit(k)+'\n'+unit('(()=>{const $=id=>document.getElementById(id);'+icon+'})();')+'\n'
if a.front:
 assert a.shared_front,'Moon front needs shared 6dd camera'
 front=a.shared_front.read_text();assert front.strip() in raw.decode('utf8'),'shared front not in audited M2 base'
 s+=unit(front)+'\n'
for key,name in (('scene','createMoonShellArt'),('front','createMoonShellFront'),('tide_art','MoonTide'),('actors','createMoonShellActors')):
 q=getattr(a,key)
 if q:
  chunk=q.read_text()
  assert name in chunk,name
  s+=unit(chunk)+'\n'
for name in ['src/world/moon-kernel.js','src/game/moon-mechanics.js','src/game/moon-runtime.js']:
 s+=unit((R/name).read_text())+'\n'
html=(R/'src/game/moon-shell.html').read_text().replace('/* LOCKED_HUD_CSS_SLOT */',style).replace('<!-- LOCKED_HUD_MARKUP_SLOT -->',hud).replace('/* MOON_RUNTIME_SLOT */',s)
assert html.count('/* MOON_QA_HOOK */')==1
a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(html)
print(a.output.name,len(html.encode()),hashlib.sha256(html.encode()).hexdigest(),'actors',list(inline))
# Preview consumers may plan the optional tide seam without scanning a giant HTML. It is an authored test extension.
(R/'src/world/moon-shell.working.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
