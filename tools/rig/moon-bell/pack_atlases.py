#!/usr/bin/env python3
"""Pack tagged Blender-rendered frames for offline Canvas without using reference GIF content."""
import argparse, base64, hashlib, io, json, math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
pa=argparse.ArgumentParser()
pa.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[3])
pa.add_argument('--animal',nargs='*',default=['clam','crabking','shear','bellbeast','bat','greatbell'])
pa.add_argument('--allow-quick',action='store_true')
a=pa.parse_args()
ROOT=a.root.resolve()
QA=ROOT/'qa/rig/moon-bell'
AS=ROOT/'assets/runtime/moon-bell'
QA.mkdir(parents=True,exist_ok=True);AS.mkdir(parents=True,exist_ok=True)
assets=[]
font=ImageFont.load_default()

def lab(text,x,y,d):d.text((x,y),text,font=font,fill='#352e43',stroke_width=0)
def crop_asset(im):
    al=im.getchannel('A')
    b=al.point(lambda k: k if k>=4 else 0).getbbox()
    assert b and b[0]>0 and b[1]>0 and b[2]<im.width and b[3]<im.height, (im.size,b)
    return (max(0,b[0]-2),max(0,b[1]-2),min(im.width,b[2]+2),min(im.height,b[3]+2))

for animal in a.animal:
    raw=ROOT/'build/moon-bell-frames'/animal
    d=json.loads((raw/'frames.json').read_text())
    assert d['render']!='quick' or a.allow_quick, 'quick render is not a runtime tile'
    positions={};used=[];x=y=2;row_h=0;W=1536 if d["canvas"][0]>=180 else 1024;maxX=2
    seen=set();c={};sprites={}
    rootScreen=set()
    for f in d['frames']:
        im=Image.open(raw/f['file']).convert('RGBA')
        b=crop_asset(im);p=im.crop(b)
        w,h=p.size
        if x+w+2>W:
            x=2;y+=row_h+4;row_h=0
        px,py=f['anchors']['root.GROUND'];rootScreen.add((px,py))
        anchors={k:[round(ax-b[0],3),round(ay-b[1],3)] for k,(ax,ay) in f['anchors'].items()}
        f2=dict(action=f['action'],animationTimeMs=f['timeMs'],direction=f['direction'],yawDeg=f['yawDeg'],
           frame=f['frame'],sourceBlenderFrame=f['sourceBlenderFrame'],
           rect=[x,y,w,h],footPivot=anchors['root.GROUND'],anchors=anchors)
        used.append((p,x,y))
        key=f["action"]+'_'+f["direction"]+'_'+str(f["frame"])
        c.setdefault(f['action'],{}).setdefault(f['direction'],[]).append(key)
        sprites[key]=f2
        maxX=max(maxX,x+w+2)
        x+=w+4
        row_h=max(h,row_h)
    assert len(rootScreen)==1,rootScreen
    H=y+row_h+2;W=min(W,maxX)
    page=Image.new('RGBA',(W,H))
    for im,x,y in used:page.paste(im,(x,y))
    p=AS/(animal+'.webp')
    page.save(p,format='WEBP',quality=82,method=5,exact=False)
    assert Image.open(p).getchannel('A').getextrema()==(0,255),animal
    rawtiles=p.read_bytes()
    atlas=dict(schema='ripple.rig.atlas.v1',id=animal,name=d['name'],image=p.name,imageSha256=hashlib.sha256(rawtiles).hexdigest(),
        width=W,height=H,bytes=len(rawtiles),shadowMode='screen-space-grounded-oval' if animal=='bat' else 'ground-contact-oval',
        fps=d['frameRate'],bones=d['boneCount'],camera=d['camera'],originalCanvas=d['canvas'],clips=d['actionMeta'],
        supportedDirections=dict(d['directions']),referenceVerification='not applicable: this actor does not appear in supplied reference GIFs',
        coverage=d['render'],tags=d['tags'],sprites=sprites,sequences=c)
    assert set(c['idle'])==set(dict(d['directions'])) or a.allow_quick,animal
    out=AS/(animal+'.json');out.write_text(json.dumps(atlas,ensure_ascii=False,separators=(',',':'))+'\n')
    print(f"{animal}: {len(sprites)} frames | {p.stat().st_size} bytes | {atlas['bones']} bones")
    assets.append((atlas,rawtiles,page))

# Bake the standalone browsable demo beside the original-source visual evidence.
array=[{'atlas':m,'image':'data:image/webp;base64,'+base64.b64encode(b).decode('ascii')} for m,b,_ in assets]
template=(Path(__file__).parent/'preview.template.html').read_text()
( QA/'preview.html').write_text(template.replace('/* GAME_DATA */null',json.dumps(array,ensure_ascii=False,separators=(',',':'))),encoding='utf-8')
for atlas,raw,page in assets:
    seq=atlas['sequences']
    dirs=list(atlas['supportedDirections'])
    acts=['idle','move','telegraph','attack','hit','recover']+(['weak','defeat'] if 'weak' in seq else [])
    p=Image.new('RGB',(8*119,2*135),'#ead9b7')
    d=ImageDraw.Draw(p)
    for row,keys in enumerate((dirs,acts)):
        for k,key in enumerate(keys):
            candidates=seq.get('idle',{}).get(key,[]) if row==0 else seq.get(key,{}).get('S',[])
            if not candidates:continue
            i=0 if row==0 else len(candidates)//2
            b=atlas['sprites'][candidates[i]]
            x,y,w,h=b['rect']
            q=page.crop((x,y,x+w,y+h)).convert('RGBA')
            rel=.63
            q=q.resize((int(w*rel),int(h*rel)),Image.Resampling.LANCZOS)
            ax,ay=b['footPivot']
            cx=k*119+58;cy=row*135+101
            d.ellipse((cx-33,cy-6,cx+33,cy+6),fill='#baab91')
            p.paste(q,(round(cx-ax*rel),round(cy-ay*rel)),q)
            lab(key,k*119+6,row*135+115,d)
    p.save(QA/(atlas['id']+'-contact.jpg'),quality=94,subsampling=0)
# Two rows of original-design primary poses, intended as a quick survey.
if len(assets)>1:
    p=Image.new('RGB',(6*179,201),'#ead9b7')
    d=ImageDraw.Draw(p)
    for k,(atlas,raw,page) in enumerate(assets):
        b=atlas['sprites'][atlas['sequences']['idle']['S'][0]];x,y,w,h=b['rect']
        q=page.crop((x,y,x+w,y+h)).convert('RGBA');a,b=b['footPivot']
        rel=1;cx=k*179+89;cy=156
        d.ellipse((cx-38,cy-8,cx+38,cy+8),fill='#b4a587')
        p.paste(q,(round(cx-a*rel),round(cy-b*rel)),q)
        lab(atlas['id'],k*179+16,177,d)
    p.save(QA/'all-contact.jpg',quality=94,subsampling=0)
