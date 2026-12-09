"""Fail-closed: validate fingerprints, gutters, per-frame indices, anchors, independent views, inlined preview bytes."""
import argparse
import base64
import hashlib
import json
import math
import re
from pathlib import Path

from PIL import Image, ImageOps

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root',type=Path,default=Path.cwd())
a=p.parse_args()
r=a.root.resolve(); d=r/'assets'/'runtime'/'hero'
m=json.loads((d/'hero-atlas.json').read_text(encoding='utf8'))
preview=(r/'qa'/'rig'/'hero-rig-demo.html').read_text(encoding='utf8')
blob=preview.split('<script id="heroData" type="application/json">',1)[1].split('</script>',1)[0]
embed=json.loads(blob)
assert m['schema']=='ripple.hero-atlas.v1'
assert m['cycleMs']==3000 and m['frameMs']==100
assert len(m['turn'])==30 and len(m['directions'])==8 and len(m['arena'])==30
assert m['cellPx'][0]<=128 and m['cellPx'][1]<=144
assert [row['frame'] for row in m['turn']]==list(range(30))
assert [row['sourceBlenderFrame'] for row in m['turn']]==list(range(1,31))
assert [row['tMs'] for row in m['turn']]==list(range(0,3000,100))
assert [row['tMs'] for row in m['arena']]==list(range(0,3000,100))
assert [row['sourceBlenderFrame'] for row in m['arena']]==list(range(60,90))
assert [row['headYawDeg'] for row in m['directions']]==list(range(0,360,45))
assert [row['direction'] for row in m['directions']]==['S','SE','E','NE','N','NW','W','SW']
for k,a in m['atlases'].items():
    raw=(d/a['file']).read_bytes()
    assert re.fullmatch(r'[a-z-]+\.webp',a['file'])
    assert a['bytes']==len(raw)
    assert hashlib.sha256(raw).hexdigest()==a['sha256']
    assert base64.b64decode(embed['atlases'][k].pop('uri').split(',',1)[1])==raw
assert embed==m
assert sum(v['bytes'] for v in m['atlases'].values())<480*1024
imgs={k:Image.open(d/v['file']).convert('RGBA') for k,v in m['atlases'].items()}
for k,im in imgs.items():
    assert im.size==(m['atlases'][k]['width'],m['atlases'][k]['height'])
    assert 0 in im.getchannel('A').getextrema() and 255 in im.getchannel('A').getextrema()
tiles={}
uniqueRects=set()
for group in ('turn','directions','arena'):
    for frame in m[group]:
        x,y,w,h=frame['rect']
        assert x>=0 and y>=0 and w>0 and h>0
        atlas=imgs[frame['atlas']]
        assert x+w<=atlas.width and y+h<=atlas.height
        key=(frame['atlas'],x,y,w,h)
        assert key not in uniqueRects
        uniqueRects.add(key)
        im=atlas.crop((x,y,x+w,y+h))
        b=im.getchannel('A').getbbox()
        assert b and b[0]>=2 and b[1]>=2 and b[2]<=w-2 and b[3]<=h-2,(key,b)
        assert frame['pivot']==frame['anchors']['ground']
        for anchor in frame['anchors'].values():
            assert 0<=anchor[0]<w and 0<=anchor[1]<h,(key,anchor)
        tiles[group,frame['frame']]=im
assert len({tuple(frame['pivot']) for frame in m['turn']+m['directions']})==1
f=m['turn']
foot=max(math.dist(row['anchors']['soleR'],f[0]['anchors']['soleR']) for row in f)
assert foot<=.0002
a=[(f[i]['headYawDeg'],f[i]['torsoYawDeg']) for i in (7,14,23)]
assert a[0][0]-a[1][0]>23 and a[2][0]-a[1][0]>23
dirs=[tiles['directions',i] for i in range(8)]
assert len({img.tobytes() for img in dirs})==8
def pixels(im):
    return im.get_flattened_data() if hasattr(im,'get_flattened_data') else im.getdata()
def differing_pixels(l,r):
    return sum(1 for u,v in zip(pixels(l),pixels(r))
               if max(u[3],v[3])>=20 and (abs(u[3]-v[3])>20 or any(abs(u[k]-v[k])>25 for k in range(3))))
mirrors=[differing_pixels(dirs[i],ImageOps.mirror(dirs[j])) for i,j in ((1,7),(2,6),(3,5))]
assert min(mirrors)>80,mirrors
start,end=tiles['turn',0],tiles['turn',29]
loopDelta=differing_pixels(start,end)
opaque=sum(1 for v in pixels(start) if v[3]>20)
assert loopDelta <= opaque*.045, (loopDelta,opaque)
assert f[0]['anchors']==f[-1]['anchors'], (f[0]['anchors'],f[-1]['anchors'])
arena=m['arena']
assert len({tuple(frame['pivot']) for frame in arena})==1
assert arena[9]['motion']['referenceFootPx'][0]-arena[8]['motion']['referenceFootPx'][0]>180
assert arena[22]['motion']['referenceFootPx'][0]<arena[15]['motion']['referenceFootPx'][0]-80
assert arena[26]['motion']['phase']=='sweep'
assert min(differing_pixels(tiles['arena',i],tiles['arena',j]) for i,j in ((0,11),(11,16),(16,22),(22,28)))>320
print(json.dumps({'status':'PASS','dockTimeSamples':len(m['turn']),'arenaTimeSamples':len(m['arena']),'realFacings':len(m['directions']),'cellPx':m['cellPx'],
                  'sha256':{k:v['sha256'] for k,v in m['atlases'].items()},
                  'atlasBytes':sum(v['bytes'] for v in m['atlases'].values()),'protectedPxGutter':2,
                  'keyHeadTorsoAnglesDeg':a,'plantedSoleMaxDriftPx':foot,'startEndPerceptuallyDifferentPixels':loopDelta,'dockOpaquePixelsAtStart':opaque,
                  'nonMirroredDifferentPixels':mirrors,'singleFileExactWebPBytes':True},indent=2))
