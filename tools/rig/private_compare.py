"""Build private source-vs-original-bake boards. Never add output to a public commit.

  python3 tools/rig/private_compare.py --dock-reference /path/dock.gif \
      --arena-reference /path/arena.gif --out /a/private/folder
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--dock-reference',type=Path,required=True)
p.add_argument('--arena-reference',type=Path,required=True)
p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--out',type=Path,required=True)
a=p.parse_args()
frames=a.root/'build'/'hero-frames'
raw=json.loads((frames/'raw-anchors.json').read_text(encoding='utf8'))
target=a.out.resolve()
target.mkdir(parents=True,exist_ok=True)
big=ImageFont.load_default(size=18)
plain=ImageFont.load_default(size=13)
tiny=ImageFont.load_default(size=11)
BG='#132e32'
SOURCE_WARM='#dfb584'
for key,src in [('turn',a.dock_reference),('arena',a.arena_reference)]:
    gif=Image.open(src)
    assert (gif.n_frames,gif.size)==(30,(640,360)),(gif.n_frames,gif.size)
    for start in (0,10,20):
        W,H=1300,705
        board=Image.new('RGBA',(W,H),BG)
        d=ImageDraw.Draw(board)
        title='DOCK TURN' if key=='turn' else 'ARENA ACTOR'
        d.text((18,10),f'{title}  /  PRIVATE REFERENCE CHECK  /  F{start:02d}–F{start+9:02d}',fill='#ffe1a7',font=big)
        d.text((18,34),'Left: exact GIF time sample, crop only. Right: independent Blender output. 100 ms/sample; magnified for pose checks, not full-frame registration.',fill='#afd0c7',font=plain)
        d.text((18,54),'Technical sample count passes. Visual gate fails. Cropped/masked anatomy is marked uncertain in the audit table.',fill='#facb8b',font=tiny)
        for i in range(start,start+10):
            gif.seek(i)
            assert gif.info.get('duration')==100,(key,i,gif.info.get('duration'))
            row=raw[key][i]
            x=18+(i%10)%5*254;y=77+(i%10)//5*308
            d.rounded_rectangle((x,y,x+246,y+300),8,fill='#233f40')
            d.text((x+9,y+8),f'F{i:02d}  {i/10:.1f} s   |   MISMATCH',font=plain,fill='#ffcc87')
            before=gif.convert('RGB')
            # Do not alter pose, clean, fill, or synthesize any source pixel.
            if key=='turn':
                box=(322,172,418,309)
                caption=f'authored yaw {row["headYawDeg"]:.0f} deg'
            else:
                rx,ry=row['motion']['referenceFootPx']
                box=(rx-62,ry-88,rx+62,ry+38)
                caption=row['motion']['phase']
            crop=before.crop(box)
            r=Image.open(frames/row['file']).convert('RGBA')
            alphaBox=r.getchannel('A').getbbox()
            r=r.crop(alphaBox)
            r.thumbnail((104,185),Image.Resampling.LANCZOS)
            crop.thumbnail((109,193),Image.Resampling.NEAREST)
            crop=crop.resize((108,round(crop.height*108/crop.width)),Image.Resampling.NEAREST)
            beforeX,afterX=x+7,x+126
            d.rectangle((beforeX,y+37,beforeX+112,y+239),fill='#203b3d')
            d.rectangle((afterX,y+37,afterX+112,y+239),fill=SOURCE_WARM)
            board.alpha_composite(crop.convert('RGBA'),(beforeX+(112-crop.width)//2,y+138-crop.height//2))
            board.alpha_composite(r,(afterX+(112-r.width)//2,y+138-r.height//2))
            d.text((beforeX+12,y+246),'SOURCE GIF',font=tiny,fill='#b0c7bc')
            d.text((afterX+15,y+246),'ORIGINAL RIG',font=tiny,fill='#b0c7bc')
            d.text((x+9,y+272),caption,font=plain,fill='#ffe1a7')
            if key=='arena' and (i in (9,10,13,14,15,26,27,28,29)):
                d.text((x+9,y+287),'ambiguous source pose',font=tiny,fill='#b0c7bc')
        board.convert('RGB').save(target/f'{key}-compare-F{start:02d}-{start+9:02d}.webp',quality=94,method=5)
