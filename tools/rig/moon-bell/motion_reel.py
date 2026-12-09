"""Animated contact board, from the same WebP tiles used by the offline Canvas preview."""
import json
from pathlib import Path
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[3]
qroot=root/'qa/rig/moon-bell'; runtime=root/'assets/runtime/moon-bell'
artists=[]
for k in ('clam','shear','crabking','bellbeast','bat','greatbell'):
    q=json.loads((runtime/(k+'.json')).read_text())
    im=Image.open(runtime/q['image']).convert('RGBA')
    sq=q['sequences'];idx=q['sprites']
    artists.append((k,im,sq,idx))
directions=['S','SE','E','NE','N','NW','W','SW']
sections=(('Directions',16),('Telegraph',10),('Attack',10),('Stagger / weak window',12),('Recover',9))
reel=[]
for label,frames in sections:
    for f in range(frames):
        board=Image.new('RGB',(669,386),'#f0e3c8');d=ImageDraw.Draw(board);d.text((20,9),f'{label}   {f*100:04d} ms',fill='#4a3959')
        for k,(id,im,sq,idx) in enumerate(artists):
            x,y=(k%3)*223,(k//3)*178+25;cx=x+111;cy=y+127
            d.rounded_rectangle((x+8,y+5,x+215,y+168),radius=12,outline='#b49c82',fill='#e7d5b0')
            d.ellipse((cx-53,cy-9,cx+53,cy+9),fill='#766079' if id=='bat' else '#b09b7f')
            d.text((x+16,y+146),id,fill='#4a3959')
            if label=='Directions':
                action='idle'; di=directions[f//2]; steps=sq[action][di]; frame=steps[0]
            else:
                di='S'; action={'Telegraph':'telegraph','Attack':'attack','Stagger / weak window':'weak' if 'weak' in sq else 'hit','Recover':'recover'}[label]
                steps=sq[action][di];frame=steps[min(f,len(steps)-1)]
            q=idx[frame];aa,bb,w,h=q['rect']
            p=im.crop((aa,bb,aa+w,bb+h))
            s=min(1.16,114/h,162/w);p=p.resize((round(w*s),round(h*s)),Image.Resampling.LANCZOS)
            ox,oy=q['footPivot'];board.paste(p,(round(cx-ox*s),round(cy-oy*s)),p)
            d.text((x+177,y+146),di,fill='#4a3959')
        reel.append(board.quantize(192,method=Image.Quantize.MEDIANCUT))
reel[0].save(qroot/'motion-reel.gif',save_all=True,append_images=reel[1:],duration=100,loop=0,optimize=True,disposal=1)
print('REEL_READY',len(reel))
