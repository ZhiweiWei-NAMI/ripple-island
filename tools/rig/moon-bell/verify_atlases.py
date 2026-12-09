"""Verify shipped WebP data and motion by reconstructing uncropped, ground-aligned frames."""
import hashlib, json, math
from pathlib import Path
from itertools import combinations
from PIL import Image, ImageChops
ROOT=Path(__file__).resolve().parents[3]
result={}
AS=ROOT/'assets/runtime/moon-bell'
for f in sorted(AS.glob('*.json')):
    a=json.loads(f.read_text())
    png=AS/a['image']
    raw=png.read_bytes()
    assert hashlib.sha256(raw).hexdigest()==a['imageSha256'] and len(raw)==a['bytes']
    im=Image.open(png).convert('RGBA')
    assert im.size==(a['width'],a['height'])
    if a['coverage']=='normal':assert max(im.size)<=2048,(a['id'],im.size)
    c=a['sprites']; rs=[b['rect'] for b in c.values()]
    for r,q in combinations(rs,2):
        assert not (min(r[0]+r[2],q[0]+q[2])>max(r[0],q[0]) and min(r[1]+r[3],q[1]+q[3])>max(r[1],q[1]))
    n=a['id']; cov=a['sequences']
    ss={}; stats={}
    for k,f in c.items():
        x,y,w,h=f['rect'];assert 0<=x<x+w<=im.width and 0<=y<y+h<=im.height
        assert f['anchors']['root.GROUND']==f['footPivot']
        cut=im.crop((x,y,x+w,y+h)).convert('RGBA');assert cut.getchannel('A').getextrema()==(0,255)
        o=Image.new('RGBA',(320,320));px,py=f['footPivot']
        o.paste(cut,(round(160-px),round(230-py)))
        ss[k]=o
    aa=[ss[h[0]].tobytes() for h in cov['idle'].values()]
    assert len(aa)==8 and len(set(aa))==8
    for ac,b in cov.items():
        poses=b['S'];assert len(poses)>5
        times=[c[p]['animationTimeMs'] for p in poses];assert times==list(range(0,times[-1]+1,100))
        pix=[ss[p].getchannel('A') for p in poses]
        indices=[0,len(pix)//2,-1]
        maxdelta=0
        for i,j in combinations(indices,2):
            dif=ImageChops.difference(pix[i],pix[j]).histogram()
            maxdelta=max(maxdelta,sum(dif[12:]))
        assert maxdelta>35,(n,ac,maxdelta)
        stats[ac]={'continuous_front_samples':len(poses),'peak_silhouette_delta_pixels':maxdelta}
    result[n]={'tiles':len(ss),'runtime_bytes':len(raw),'atlasPixels':list(im.size),'distinct_idle_yaws':8,'clips':stats}
qa=ROOT/'qa/rig/moon-bell'
(qa/'verify-atlases.json').write_text(json.dumps(result,indent=2)+'\n')
print('ATLAS_PASS',len(result),sum(x['tiles'] for x in result.values()))
