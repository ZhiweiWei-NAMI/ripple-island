"""Optional internal side-by-side. User reference is never copied to repository output."""
import argparse, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
p=argparse.ArgumentParser()
p.add_argument('reference',type=Path)
p.add_argument('--root',type=Path,default=Path('.'))
a=p.parse_args()
pub=a.root/'assets/runtime/morning-moss'
priv=a.root/'private-art';priv.mkdir(exist_ok=True,parents=True)
proof=json.loads((pub/'moss-king-atlas.json').read_text())
view=Image.open(pub/'moss-king-combat-reference.webp').convert('RGBA')
gif=Image.open(a.reference)
n=gif.n_frames
assert n==30
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',14)
# F00 visible crown-to-sole extent in original: roughly 117 source px.
# Use one fixed scale for all 30 comparisons; do not resize each pose individually.
ref_height_px=117
scale=.5*ref_height_px/proof['clips']['combat-reference']['frames'][0]['rect'][3]
bake=[]
for width in range(n):
    gif.seek(width)
    assert gif.info['duration']==100
    orig=gif.convert('RGB').resize((320,180),Image.Resampling.LANCZOS)
    v=proof['clips']['combat-reference']['frames'][width]
    x,y,w,h=v['rect'];pivot=v['pivot'];dx,dy,z=v['rootMotion']
    actor=view.crop((x,y,x+w,y+h));rate=scale
    actor=actor.resize((round(w*rate),round(h*rate)),Image.Resampling.LANCZOS)
    canvas=Image.new('RGB',(320,180),'#d9cbaa')
    d=ImageDraw.Draw(canvas)
    d.rectangle((0,0,320,65),fill='#2c5b59')
    gx=(374+dx)*.5;gy=(205+dy)*.50
    d.ellipse((gx-35,gy-5,gx+35,gy+8),fill='#ad9a77')
    canvas.paste(actor,(round(gx-pivot[0]*rate),round(gy-pivot[1]*rate)),actor)
    row=Image.new('RGB',(640,206),'#152e34')
    row.paste(orig,(0,22));row.paste(canvas,(320,22))
    text=ImageDraw.Draw(row);text.text((9,2),f'F{width:02} | {width*100:4} ms | source',fill='#fbebc4',font=font)
    text.text((329,2),f'rebuild | {v["pose"]} | h {z:.2f}'+(' | obscured' if v['occludedInSource'] else ''),fill='#fbebc4',font=font)
    bake.append(row)
for page in range(3):
    stack=Image.new('RGB',(1280,1030),'#152e34')
    for k in range(10):
        stack.paste(bake[page*10+k],((k%2)*640,(k//2)*206))
    stack.save(priv/f'moss-king-private-compare-{page+1}.jpg',quality=92,optimize=True)
print('private source and authored comparison:',n,'frames, 100ms each; global scale',scale)
