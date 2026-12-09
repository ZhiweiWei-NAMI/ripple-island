"""Make original-only 30-frame comparison clip; no external source pixels."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import argparse,json
p=argparse.ArgumentParser();p.add_argument('--root',type=Path,default=Path('.'));a=p.parse_args()
m=a.root/'assets/runtime/morning-moss';q=a.root/'qa/rig/moss'
d=json.loads((m/'moss-king-atlas.json').read_text())
sf=Image.open(m/d['atlases']['combat-reference']['file']).convert('RGBA')
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',14)
frames=[]
for fr in d['clips']['combat-reference']['frames']:
    x,y,w,h=fr['rect'];u,v=fr['pivot'];dx,dy,_=fr['rootMotion']
    im=Image.new('RGB',(520,300),'#1e4148');draw=ImageDraw.Draw(im)
    draw.rounded_rectangle((22,66,498,266),radius=44,fill='#dfcba5')
    draw.text((23,18),'MOSS KING / DARK LEAF  •  BLENDER MOTION STUDY',font=font,fill='#e1ebd8')
    rx=300+dx*1.05;ry=223+dy*.65
    draw.ellipse((rx-43,ry-10,rx+43,ry+9),fill='#b6aa83')
    draw.line((rx-7,ry,rx+7,ry), fill='#627b69',width=2)
    draw.line((rx,ry-4,rx,ry+5), fill='#627b69',width=2)
    cut=sf.crop((x,y,x+w,y+h))
    k=1.08;cut=cut.resize((round(w*k),round(h*k)),Image.Resampling.LANCZOS)
    im.paste(cut,(round(rx-u*k),round(ry-v*k)),cut)
    draw.text((23,275),f'F{fr["index"]:02} / 29, {fr["tMs"]} ms   |   {fr["pose"].upper()}',font=font,fill='#f4e4bf')
    frames.append(im)
out=q/'moss-king-30-motion.gif'
frames[0].save(out,save_all=True,append_images=frames[1:],duration=100,loop=0,disposal=2,optimize=True)
g=Image.open(out);assert g.n_frames==30
for i in range(30):
    g.seek(i);assert g.info['duration']==100
print(out, out.stat().st_size, '30x100ms')
