"""Pack the original Blender RGBA bakes; generate a standalone Canvas inspection page."""
import argparse
import base64
import copy
import hashlib
import json
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--frames-dir',type=Path)
a=p.parse_args()
r=a.root.resolve()
rawdir=(a.frames_dir or r/'build/ake-frames').resolve()
out=r/'assets/runtime/harbor'
qa=r/'qa/rig/harbor'
out.mkdir(parents=True,exist_ok=True)
qa.mkdir(parents=True,exist_ok=True)
raw=json.loads((rawdir/'raw-anchors.json').read_text())
ims={v['file']:Image.open(rawdir/v['file']).convert('RGBA') for k in ('stitch','directions','idle') for v in raw[k]}
assert len(ims)==58 and all(im.size==(raw['size'],raw['size']) for im in ims.values())
bbs=[im.getchannel('A').getbbox() for im in ims.values()]
assert min(min(b[0],b[1],raw['size']-b[2],raw['size']-b[3]) for b in bbs)>=2, 'raw Blender plate has a clipped silhouette'
crop=(min(b[0] for b in bbs)-3,min(b[1] for b in bbs)-3,max(b[2] for b in bbs)+3,max(b[3] for b in bbs)+3)
f=min(1,149/(crop[2]-crop[0]),121/(crop[3]-crop[1]))
w,h=round((crop[2]-crop[0])*f),round((crop[3]-crop[1])*f)
sx,sy=w/(crop[2]-crop[0]),h/(crop[3]-crop[1])
g=3;tw,th=w+2*g,h+2*g
def point(v):return [round(g+(v[0]-crop[0])*sx,4),round(g+(v[1]-crop[1])*sy,4)]
alias={'root.GROUND':'ground','mount.claw.L':'clawL','mount.claw.R':'clawR','eye.L':'eyeL','eye.R':'eyeR'}
meta={'schema':'ripple.actor-atlas.v1','rig':'ake-hermit-mender','frameMs':100,
      'source':{'fps':10,'cameraElevationDeg':raw['elevationDeg'],'orthoScale':raw['orthoScale'],
          'renderSizePx':raw['size'],'samples':raw['samples'],'cameraAxis':'-Y orthographic',
          'geometry':'independently authored original Blender armature/mesh'},
      'coordinateSystem':{'world':'Blender +Z up; -Y front / South',
          'angles':'yaw about +Z; 0 toward camera, 90 screen-right',
          'pivots':'top-left local to rect; subtract ground at draw', 'yaw':'authored dial not instrumented source 3D'},
      'cellPx':[tw,th],'gutterPx':g,'atlases':{},'stitch':[],'directions':[],'idle':[]}
thumb={}
for arr,key,cols in [('stitch','stitch',6),('directions','facing',4),('idle','idle',5)]:
    rows=raw[arr]
    atlas=Image.new('RGBA',(tw*cols,th*math.ceil(len(rows)/cols)))
    for i,row in enumerate(rows):
        x,y=(i%cols)*tw,(i//cols)*th
        im=ims[row['file']].crop(crop).resize((w,h),Image.Resampling.LANCZOS)
        atlas.alpha_composite(im,(x+g,y+g))
        thumb[row['file']]=im
        pts={alias.get(k,k):point(v) for k,v in row['anchors'].items()}
        f={k:row[k] for k in ('frame','sourceBlenderFrame','yawDeg','outerLift','nearLift','headPeek','blink','pincerOpenDeg','worldSoles')}
        f.update(atlas=key,rect=[x,y,tw,th],pivot=pts['ground'],anchors=pts,
                 tracking={k:point(v) for k,v in row['tracking'].items()})
        if 'direction' in row:f['direction']=row['direction']
        if 'sourceTimeMs' in row:f['tMs']=row['sourceTimeMs']
        meta[arr].append(f)
    fn='ake-'+key+'.webp'
    atlas.save(out/fn,'WEBP',quality=88,alpha_quality=100,method=5,exact=True)
    rawbytes=(out/fn).read_bytes()
    meta['atlases'][key]={'file':fn,'width':atlas.width,'height':atlas.height,
                         'bytes':len(rawbytes),'sha256':hashlib.sha256(rawbytes).hexdigest()}
(out/'ake-atlas.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n')
inline=copy.deepcopy(meta)
for name,d in inline['atlases'].items():
    d['uri']='data:image/webp;base64,'+base64.b64encode((out/d['file']).read_bytes()).decode()
tmpl=(r/'tools/rig/harbor/ake-preview.template.html').read_text()
assert tmpl.count('__AKE_ATLAS__')==1
(qa/'ake-offline-demo.html').write_text(tmpl.replace('__AKE_ATLAS__',json.dumps(inline,separators=(',',':'),ensure_ascii=False)))
# Contact sheet uses only bakes of the original mesh. Never copy source screenshot pixels.
W=1020;H=1192
board=Image.new('RGBA',(W,H),'#163135')
d=ImageDraw.Draw(board)
F=lambda z:ImageFont.load_default(size=z)
d.text((26,12),'RIPPLE ISLAND  /  AKE, THE UMBRELLA MENDER',fill='#f9dfb4',font=F(22))
d.text((27,44),'30 source-indexed pose samples · 8 true facings · 20 life-idle samples',fill='#c5dbcd',font=F(13))
def add(row,x,y,label,subtitle,highlight=False):
    d.rounded_rectangle((x,y,x+153,y+145),8,fill=('#edd4a7' if highlight else '#e0c8a2'),
                        outline='#ffd989' if highlight else None,width=2)
    im=thumb[row['file']]
    board.alpha_composite(im,(x+(153-im.width)//2,y+1))
    d.text((x+7,y+119),label,fill='#304442',font=F(12))
    d.text((x+7,y+132),subtitle,fill='#635d48',font=F(10))
for i,v in enumerate(raw['stitch']):
    add(v,26+i%6*162,70+i//6*151,f'F{i:02d} / {i/10:.1f}s','hand-authored bone pose',i in (0,11,14,19,24,29))
top=70+5*151
d.text((27,top+2),'EIGHT SEPARATELY BAKED DIRECTIONS  /  NO SPRITE MIRRORING',fill='#b8cfbf',font=F(16))
for i,v in enumerate(raw['directions']):
    add(v,26+i%6*162,top+29+i//6*151,v['direction']+f" / {v['yawDeg']} deg",'independent camera projection',i in (0,4))
board.convert('RGB').save(qa/'ake-original-contact.webp','WEBP',quality=94,method=6)
print(len(ims),'rendered specimens;',tw,th,'sprite cell;',sum(v['bytes'] for v in meta['atlases'].values()),'WebP bytes')
