"""Pack portable alpha WebP atlas, stable pivots, metadata and QA contact sheet."""
from pathlib import Path
import argparse, hashlib, json, math
from PIL import Image, ImageDraw, ImageFont
p=argparse.ArgumentParser()
p.add_argument('--root',type=Path,default=Path('.'))
p.add_argument('--creature',choices=['moss-king','moss-hopper','moss-roller'],required=True)
a=p.parse_args()
out=a.root/'assets/runtime/morning-moss'
qa=a.root/'qa/rig/moss'
src=a.root/'build/moss-frames'/a.creature
out.mkdir(parents=True,exist_ok=True);qa.mkdir(parents=True,exist_ok=True)
u=json.loads((src/'raw-anchors.json').read_text())
DIRECTIONS=['S','SE','E','NE','N','NW','W','SW']
md={
 'schema':'ripple.actor-atlas.v1','actor':u['actor'],'captionZh':u['caption'],'frameMs':100,
 'source':{k:u[k] for k in ('fps','cameraElevationDeg','orthoScale','weightedMeshCount','boneCount')},
 'coordinateSystem':{
  'world':'+Z up, -Y front; +Z yaw 90° points to screen-right',
  'pivots':'image pixels relative to top-left of rect; subtract pivot once when drawing',
  'root':'projected Blender scene origin at stable ground; not alpha bbox bottom',
  'rootMotion':'screen DX/DY in 640×360 source coordinate pixels relative to F00; y down. These are hand-authored stage cues, not gameplay motion. z in Blender units ALREADY included in each rendered pose; DO NOT apply z again.',
  'light':'impact and hitFlash flags are timeline cues; the PNG and sprite sheets contain neither particles nor flashes.'
  },
 'atlases':{},'clips':{},'directions':[]
}
def brect(alpha,m=12):
    return alpha.point(lambda x:255 if x>=m else 0).getbbox()
qa_rows=[]
for clip,frames in u['clips'].items():
    if not frames:raise SystemExit('empty render clip, preview only? '+clip)
    quant=1.0 if a.creature=='moss-king' else .86
    data=[]
    for v in frames:
        path=src/v['file'];im=Image.open(path).convert('RGBA')
        bb=brect(im.getchannel('A'),10)
        assert bb and (min(bb[0],bb[1],im.width-bb[2],im.height-bb[3]))>=2,(path,bb)
        # Crop pose while retaining the original ground pivot and off-image anchors.
        x,y,w,h=bb[0]-1,bb[1]-1,bb[2]-bb[0]+2,bb[3]-bb[1]+2
        tile=im.crop((x,y,x+w,y+h))
        qw,qh=round(w*quant),round(h*quant)
        if (qw,qh)!=(w,h):tile=tile.resize((qw,qh),Image.Resampling.LANCZOS)
        anchors={k:[round((pt[0]-x)*qw/w,3),round((pt[1]-y)*qh/h,3)] for k,pt in v['anchors'].items()}
        data.append((tile,anchors,v))
    cols=6 if len(data)>24 else 5 if len(data)>8 else 4
    rows=math.ceil(len(data)/cols)
    w=max(im.width for im,_,_ in data)+6
    h=max(im.height for im,_,_ in data)+6
    sheet=Image.new('RGBA',(w*cols,h*rows))
    ds=[];s0=frames[0]['pose']
    for i,(im,anchors,v) in enumerate(data):
        x=(i%cols)*w+3;y=(i//cols)*h+3
        sheet.alpha_composite(im,(x,y))
        d=v['pose']
        r={'atlas':clip,'index':v['index'],'tMs':v['tMs'],'pose':d['phase'],'rect':[x,y,im.width,im.height],
           'pivot':anchors['ground'],'anchors':anchors,'yawDeg':d.get('yaw',0),'bowDeg':d.get('bow',0),
           'rootMotion':[d['sx']-s0['sx'],d['sy']-s0['sy'],d.get('lift',0)],
           'occludedInSource':d.get('occluded',False),'hitFlashCue':d.get('hitFlash',False)}
        if v.get('view'):r['view']=v['view']
        ds.append(r)
    filename=out/(a.creature+'-'+clip+'.webp')
    sheet.save(filename,'WEBP',quality=87,method=6)
    with Image.open(filename) as re:
        assert re.mode=='RGBA' and re.size==sheet.size
        for fr in ds:
            x,y,w,h=fr['rect'];al=re.crop((x,y,x+w,y+h)).getchannel('A')
            assert al.getextrema()==(0,255),fr
        assert re.getpixel((0,0))[3]==0
    blob=filename.read_bytes()
    md['atlases'][clip]={'file':filename.name,'width':sheet.width,'height':sheet.height,'bytes':len(blob),'sha256':hashlib.sha256(blob).hexdigest()}
    if clip=='directions':
        assert [v['view'] for v in ds]==DIRECTIONS
        md['directions']=ds
    else:
        expected=30 if clip=='combat-reference' else 10
        seq=[im.tobytes() for im,_,_ in data]
        # A returning loop can end in its start pose, but only at its explicit endpoint.
        if clip!='combat-reference' and seq[-1]==seq[0]:seq=seq[:-1]
        assert len(ds)==expected and len(set(seq))==len(seq), (clip,len(ds),len(set(seq)))
        md['clips'][clip]={'durationMs':expected*100,'frames':ds}
    qa_rows.append((clip,data))
outjson=out/(a.creature+'-atlas.json')
outjson.write_text(json.dumps(md,ensure_ascii=False,indent=2)+'\n')
# Authored renders only; color-coded ground pivots are intentionally diagnostic.
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',13)
title=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',19)
for clip,rows in qa_rows:
    cw,ch=190,192
    ncol=6 if len(rows)>24 else 5 if len(rows)>8 else 4
    proof=Image.new('RGB',(ncol*cw,math.ceil(len(rows)/ncol)*ch+52),'#133038')
    D=ImageDraw.Draw(proof);D.text((17,13),f"{a.creature.upper()} / {clip.upper()} / 10 Hz",font=title,fill='#f0e6c5')
    D.text((17,35),'Original Blender renders • shared fixed camera • cross = projected world floor origin',font=font,fill='#abd6d2')
    for i,(im,anc,v) in enumerate(rows):
        x=(i%ncol)*cw;y=52+(i//ncol)*ch
        D.rounded_rectangle((x+4,y+3,x+cw-4,y+ch-5),8,fill='#eee1bf')
        sx=x+cw//2;sy=y+138
        D.ellipse((sx-47,sy-7,sx+47,sy+10),fill='#dcceab')
        D.line((sx-8,sy,sx+8,sy),fill='#6b7c6d',width=2);D.line((sx,sy-5,sx,sy+6),fill='#6b7c6d',width=2)
        k=.88;re=im.resize((round(im.width*k),round(im.height*k)),Image.Resampling.LANCZOS)
        px,py=anc['ground'];proof.paste(re,(round(sx-px*k),round(sy-py*k)),re)
        D.text((x+10,y+157),f"F{v['index']:02}  {v['tMs']/1000:.1f}s | {v.get('view') or v['pose']['phase']}",font=font,fill='#143238')
        D.text((x+10,y+175),f"yaw {v['pose'].get('yaw',0):.0f}°  /  h {v['pose'].get('lift',0):.2f}",font=font,fill='#41666c')
    proof.save(qa/(a.creature+'-'+clip+'.jpg'),quality=92,optimize=True)
print(a.creature, [(k,v['bytes']) for k,v in md['atlases'].items()],outjson)
