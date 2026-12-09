"""Pack native rig bakes and create a single-file offline Canvas preview.

Run after build_hero.py: python3 tools/rig/pack_hero.py --root .
Needs Pillow 10.1+ with WebP; no network, fonts or source GIF.
"""
import argparse
import base64
import copy
import hashlib
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

P=argparse.ArgumentParser(description=__doc__)
P.add_argument('--root',type=Path,default=Path.cwd())
P.add_argument('--frames-dir',type=Path)
a=P.parse_args()
r=a.root.resolve()
p=(a.frames_dir or r/'build'/'hero-frames').resolve()
out=r/'assets'/'runtime'/'hero'
qa=r/'qa'/'rig'
out.mkdir(parents=True,exist_ok=True)
qa.mkdir(parents=True,exist_ok=True)
raw=json.loads((p/'raw-anchors.json').read_text(encoding='utf-8'))
aliases={'root.GROUND':'ground','anchor.sole.L':'soleL','anchor.sole.R':'soleR','mount.hat':'hat',
         'mount.umbrella':'umbrella','mount.hand.L':'handL','mount.hand.R':'handR'}
ims={}
for row in raw['turn']+raw['directions']+raw['arena']:
    ims[row['file']]=Image.open(p/row['file']).convert('RGBA')
def packing(rows):
    bboxes=[ims[row['file']].getchannel('A').getbbox() for row in rows]
    crop=(min(v[0] for v in bboxes)-4,min(v[1] for v in bboxes)-4,
          max(v[2] for v in bboxes)+4,max(v[3] for v in bboxes)+4)
    resize_factor=min(1.0,124/(crop[3]-crop[1]))
    cw,ch=round((crop[2]-crop[0])*resize_factor),round((crop[3]-crop[1])*resize_factor)
    return crop,cw,ch
G=3
shared=packing(raw['turn']+raw['directions'])
TW,TH=shared[1]+G*2,shared[2]+G*2
metadata=dict(schema='ripple.hero-atlas.v1',rig='tide-courier',
              frameMs=100,cycleMs=3000,source={'start':1,'fps':10,'cameraElevationDeg':raw['elevationDeg'],
                 'orthoScale':raw['orthoScale'],'renderSizePx':raw['size'],'samples':raw['samples']},
              coordinateSystem={'world':'Blender +Z up, -Y is South / model front',
                 'angles':'degrees around +Z, 0 faces camera and 90 points screen-right',
                 'pivots':'image pixels local to rect, origin top-left',
                 'root':'fixed scene ground origin; subtract pivot at draw time, do not use alpha bbox bottom',
                 'yaw':'authored look angles, not estimated ground truth from the reference GIF'},
              motionSpace={'type':'manual estimate, source plate 640x360','yDown':True,'scaleToViewport':True,
                 'spriteBakesIncludeLocalDeformationAndLift':True,
                 'spriteBakesIncludeScreenTranslation':False,'playback':'at end, hard cut to start'},
              cellPx=[TW,TH],gutterPx=G,atlases={},turn=[],directions=[],arena=[])
cal=(r/'tools'/'rig'/'plate-fit-lock.json')
if cal.exists(): metadata['plateRegistration']=json.loads(cal.read_text())
thumb={}
for raw_name,name,cols in [('turn','turn',6),('directions','facing',4),('arena','arena',6)]:
    rows=raw[raw_name]
    crop,cw,ch=packing(rows) if name=='arena' else shared
    fx,fy=cw/(crop[2]-crop[0]),ch/(crop[3]-crop[1])
    w,h=cw+G*2,ch+G*2
    atlas=Image.new('RGBA',(w*cols,h*math.ceil(len(rows)/cols)))
    for i,row in enumerate(rows):
        x,y=(i%cols)*w,(i//cols)*h
        img=ims[row['file']].crop(crop).resize((cw,ch),Image.Resampling.LANCZOS)
        atlas.alpha_composite(img,(x+G,y+G))
        thumb[row['file']]=img
        anchors={aliases[k]:[round(G+(v[0]-crop[0])*fx,4),round(G+(v[1]-crop[1])*fy,4)]
                 for k,v in row['anchors'].items()}
        info={k:row[k] for k in ('frame','sourceBlenderFrame','hipsYawDeg','torsoYawDeg','headYawDeg','wind','worldSoles')}
        if name!='facing':
            info['tMs']=i*100
        else:
            info['direction']=row['direction']
        if 'farWristFitWU' in row: info['farWristFitWU']=row['farWristFitWU']
        if name=='arena':
            info['motion']=row['motion']
        metadata[raw_name].append(dict(info,atlas=name,rect=[x,y,w,h],pivot=anchors['ground'],anchors=anchors))
    fname=f'hero-{name}.webp'
    atlas.save(out/fname,format='WEBP',quality=87,alpha_quality=100,method=6,exact=True)
    blob=(out/fname).read_bytes()
    meta={'file':fname,'width':atlas.width,'height':atlas.height,'bytes':len(blob),
          'sha256':hashlib.sha256(blob).hexdigest(),'cellPx':[w,h],'tilePixelsPerRenderPixel':[fx,fy]}
    metadata['atlases'][name]=meta
(out/'hero-atlas.json').write_text(json.dumps(metadata,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

embed=copy.deepcopy(metadata)
for item in embed['atlases'].values():
    item['uri']='data:image/webp;base64,'+base64.b64encode((out/item['file']).read_bytes()).decode()
template=(r/'tools'/'rig'/'preview.template.html').read_text(encoding='utf-8')
assert template.count('__HERO_DATA__')==1
(qa/'hero-rig-demo.html').write_text(template.replace('__HERO_DATA__',json.dumps(embed,separators=(',',':'),ensure_ascii=False)),encoding='utf-8')

# Contact sheets contain ONLY original mesh renders; reference plates go in a private path.
regular=ImageFont.load_default(size=12)
headline=ImageFont.load_default(size=21)
small=ImageFont.load_default(size=10)
W=6*148+32
def new_board(description,h):
    b=Image.new('RGBA',(W,h),'#132d31');d=ImageDraw.Draw(b)
    d.text((16,13),'RIPPLE ISLAND  /  TIDE COURIER',font=headline,fill='#f5d59b')
    d.text((17,40),description,font=regular,fill='#a5c7be')
    return b,d
b,d=new_board('DOCK TURN   |   LOCKED CAMERA   |   30 x 100 ms   |   8 SEPARATELY RENDERED FACINGS',61+5*160+34+2*160+20)
def card(board,d,item,col,row,top,tag,caption,key=False):
    x,y=16+col*148,top+row*160
    d.rounded_rectangle((x,y,x+142,y+153),8,fill='#e6d2ac' if not key else '#f0dcb7',outline='#d1ac66' if key else None,width=2)
    im=thumb[item['file']]
    board.alpha_composite(im,(x+(142-im.width)//2,y+4))
    d.text((x+8,y+128),tag,font=regular,fill='#284242')
    d.text((x+8,y+141),caption,font=small,fill='#544d41')
for i,item in enumerate(raw['turn']):
    card(b,d,item,i%6,i//6,61,f'F{i:02d}   {i/10:.1f} s',f'Head {item["headYawDeg"]:.0f} deg',i in (7,14,23))
d.text((16,61+5*160+6),'EIGHT AUTHOR-BAKED VIEWS  /  EACH SHOWS DISTINCT GEOMETRY AND OCCLUSION',font=regular,fill='#a5c7be')
for i,item in enumerate(raw['directions']):
    card(b,d,item,i%6,i//6,61+5*160+25,f'{item["direction"]}  /  {item["headYawDeg"]:.0f} deg','not a mirror',i==4)
b.convert('RGB').save(qa/'hero-rig-contact.webp',quality=94,method=6)
b,d=new_board('ARENA MOTION STUDY   |   30 x 100 ms   |   ACTOR ONLY, NO TRAIL, BOSS OR SOURCE PIXELS',61+5*160+20)
for i,item in enumerate(raw['arena']):
    card(b,d,item,i%6,i//6,61,f'F{i:02d}   {i/10:.1f} s',item['motion']['phase'],i in (8,9,14,16,19,26,28))
b.convert('RGB').save(qa/'hero-arena-contact.webp',quality=94,method=6)
print(f'{len(raw["turn"])} dock and {len(raw["arena"])} arena time samples, {len(raw["directions"])} facings; '
      f'{TW}x{TH} dock/facing cells; {sum(v["bytes"] for v in metadata["atlases"].values()):,} WebP bytes.')
