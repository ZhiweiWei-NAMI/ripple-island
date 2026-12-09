"""Produce owner-only comparison from the supplied reference GIF. Never commit its output."""
import argparse, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--source',type=Path,required=True)
p.add_argument('--renders',type=Path,required=True)
p.add_argument('--out',type=Path,required=True)
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
g=Image.open(a.source)
assert g.size==(640,360) and g.n_frames==30
rc=json.loads((a.renders/'raw-anchors.json').read_text())['stitch']
assert len(rc)==30
D=lambda size:ImageFont.load_default(size=size)
P=(449,148,566,271)
def photoframe(i):
    f=Image.open(a.renders/rc[i]['file']).convert('RGBA')
    g.seek(i)
    assert g.info['duration']==100
    tile=Image.new('RGBA',(284,163),'#eed7b0')
    v=g.convert('RGB').crop(P).resize((126,132),Image.Resampling.LANCZOS)
    tile.paste(v,(5,0))
    out=f.crop((2,19,190,181))
    out.thumbnail((142,130),Image.Resampling.LANCZOS)
    tile.alpha_composite(out,(137+(146-out.width)//2,(129-out.height)//2))
    ink=ImageDraw.Draw(tile)
    ink.line((136,0,136,130),width=2,fill='#465958')
    ink.text((6,131),'REFERENCE CROP',font=D(11),fill='#243c3c')
    ink.text((146,131),'AUTHORED RIG',font=D(11),fill='#243c3c')
    ink.text((6,148),f'F{i:02d} / {i*100} ms',font=D(10),fill='#4b4d3e')
    ink.text((146,148),f'Blender frame {i+1}',font=D(10),fill='#4b4d3e')
    return tile
preview=[]
for i in range(30):preview.append(photoframe(i))
for x,ys in enumerate([0,15]):
    d=Image.new('RGBA',(876,864),'#213737');I=ImageDraw.Draw(d)
    I.text((12,9),'OWNER REFERENCE ONLY  /  100 ms STEP  /  LEFT: GIF CROP   RIGHT: ORIGINAL BAKES',font=D(15),fill='#f6debb')
    for j in range(15):
        f=preview[ys+j];d.alpha_composite(f,(10+j%3*288,37+j//3*164))
    d.convert('RGB').save(a.out/f'ake-source-compare-{x+1}.jpg',quality=94)
preview[0].convert('RGB').save(a.out/'ake-source-vs-rig.gif',save_all=True,append_images=[f.convert('RGB') for f in preview[1:]],loop=0,duration=100,disposal=2,optimize=True)
