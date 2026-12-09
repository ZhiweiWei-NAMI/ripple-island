"""Build the M2 isolated actor and scene-cue stage. No input screenshots are embedded."""
import argparse,base64,hashlib,json
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--project',type=Path,required=True)
p.add_argument('--world',type=Path,required=True)
p.add_argument('--replay',type=Path)
a=p.parse_args()
r=a.root.resolve();q=a.project.resolve()
assets=q/'assets/runtime'
m={
 'hero':'hero/hero-atlas.json',
 'ake':'harbor/ake-atlas.json',
 'moss-hopper':'morning-moss/moss-hopper-atlas.json',
 'moss-roller':'morning-moss/moss-roller-atlas.json',
 'moss-king':'morning-moss/moss-king-atlas.json'}
worldb=a.world.read_bytes()
world=json.loads(worldb)
data={'world':world,'pinsSourceSha256':hashlib.sha256(worldb).hexdigest(),'assets':{}}
rows=[]
for key,rel in m.items():
 f=assets/rel;raw=f.read_bytes();idx=json.loads(raw);imgs={}
 for k,ati in idx['atlases'].items():
  b=(f.parent/ati['file']).read_bytes()
  assert hashlib.sha256(b).hexdigest()==ati['sha256'],(key,k)
  assert len(b)==ati['bytes'],(key,k)
  imgs[k]='data:image/webp;base64,'+base64.b64encode(b).decode('ascii')
 rows.append({'actor':key,'index':rel,'sha256':hashlib.sha256(raw).hexdigest(),'atlases':len(imgs),'bytes':sum(v['bytes'] for v in idx['atlases'].values())})
 data['assets'][key]={'raw':idx,'inline':imgs}
if a.replay:
 steps=json.loads(a.replay.read_text())
 raw=steps['data']['steps']
 base=raw[0]['wt']
 data['replay']={'hash':steps['summary']['hash'],'source':'M1 Chromium offline input replay / world-time samples',
                 'frameCount':len(raw),'samples':[]}
 for s in raw:
  h=s['p'];mobs=s['m']; b=mobs[0] if mobs else None
  if not b:continue
  get=lambda obj,k:round(obj.get(k,0),6)
  fields=('x','y','z','atk','dodge','moving','vx','vy','swing')
  mf=('x','y','z','phase','chain','stun','flash','h')
  data['replay']['samples'].append({'simTick':round((s['wt']-base)*60),
    'hero':{k:get(h,k) for k in fields},'boss':{k:b[k] if k=='phase' else get(b,k) for k in mf},
    'hp':s['hp'],'hitStop':get(s,'stop')})
src=r/'src/animation'
tmpl=(r/'tools/animation/preview.template.html').read_text()
for k,content in (
 ('__ADAPTER__',(src/'actor-adapter.js').read_text()),
 ('__CUES__',(src/'scene-cues.js').read_text()),
 ('__PACK__',json.dumps(data,ensure_ascii=False,separators=(',',':'))),
 ):
 assert tmpl.count(k)==1
 tmpl=tmpl.replace(k,content)
out=r/'qa/animation';out.mkdir(parents=True,exist_ok=True)
(out/'m2-animation-lab.html').write_text(tmpl)
(out/'asset-snapshot.json').write_text(json.dumps({'worldLayoutSha256':data['pinsSourceSha256'],'actors':rows},indent=2)+'\n')
print('M2 review HTML',len(tmpl.encode()),'bytes; 5 original actor atlas sets.')
