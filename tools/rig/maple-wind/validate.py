"""Verify atlas containment, order, digests and actual per-frame bound raster deltas."""
from pathlib import Path
from PIL import Image
import argparse,hashlib,json

P=argparse.ArgumentParser();P.add_argument('names',nargs='*');a=P.parse_args()
root=Path(__file__).resolve().parents[3]
out=root/'assets/runtime/maple-wind'; qa=root/'qa/rig/maple-wind'
report={}
for path in sorted(out.glob('*.json')):
 c=path.stem
 if a.names and c not in a.names:continue
 j=json.loads(path.read_text())
 ats={}
 for page in j['atlases']:
    p=out/page['file'];b=p.read_bytes()
    assert hashlib.sha256(b).hexdigest()==page['sha256']
    im=Image.open(p);assert im.mode=='RGBA' and im.size==(page['width'],page['height'])
    ats[page['key']]=im
 def slot(r):
    page=ats[r['atlas']];x,y,w,h=r['rect']
    assert min(x,y)>=0 and w+x<=page.width and h+y<=page.height
    assert r['world']['anchor.ground']==[0,0,0]
    local=r['pivot'];assert 0<=local[0]<w and 0<=local[1]<h
    sub=page.crop((x,y,x+w,y+h))
    assert sub.getchannel('A').getbbox()
    return hashlib.sha256(sub.tobytes()).hexdigest()
 assert [r['yawDeg'] for r in j['directions']]==list(range(0,360,45))
 assert len(set(slot(r) for r in j['directions']))==8
 models=[];dups={}
 allr=[]
 for clip,arr in j['groups'].items():
    assert [r['tMs'] for r in arr]==[100*i for i in range(len(arr))]
    assert len(arr)==j['clips'][clip.split('-')[0]]['frames']
    fq=[slot(r) for r in arr]
    assert len(set(fq))>=min(len(arr),3)
    assert len({tuple(r['pivot']) for r in arr})==1
    dups[clip]=len(set(fq)); allr.extend(arr)
    mask=[(name,k) for r in arr for name,k in r['world'].items() if name.startswith('anchor.sole.')]
    if mask: assert min(k[2] for _,k in mask)>=-.012, (c,clip,'sole sink')
 assert j['boneCount']>6
 shadow=j['runtime'].get('shadow','uses normal grounded shadow')
 assert j['runtime']['walkableGroundOnly']
 assert not j['runtime']['mirrorDirections']
 blend=root/'assets/source/maple-wind'/f'{c}.blend';assert blend.stat().st_size>100000
 report[c]={'bones':j['boneCount'],'meshes':j['meshCount'],'uniqueDirectionFrames':8,'clipUniqueRasterFrames':dups,
            'blendSHA256':hashlib.sha256(blend.read_bytes()).hexdigest(),'shadow':shadow,
            'runtimeBytes':sum(z['bytes'] for z in j['atlases']),
            'frameCount':len(allr)+8}
assert report
print(json.dumps(report,indent=2,ensure_ascii=False))
if not a.names:
 (qa/'audit.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
