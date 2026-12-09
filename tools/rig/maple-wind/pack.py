"""Pack literal Blender frames into Sprite/WebP pages, keeping the ground anchor and chronology."""
from pathlib import Path
from math import ceil
from PIL import Image, ImageDraw
import argparse, hashlib, json, html,base64

C=('red-fox','gold-fox','leaf-tanuki','lantern-spirit','paper-kite','wind-guard','sea-lantern')
N={'red-fox':'赤枫 · 红狐','gold-fox':'赤枫 · 金狐','leaf-tanuki':'旋叶狸','lantern-spirit':'灯笼灵',
   'paper-kite':'顺风纸鸢','wind-guard':'巡风卫','sea-lantern':'巡海灯灵'}
A=argparse.ArgumentParser()
A.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[3]);A.add_argument('--characters',nargs='+',choices=C,default=C)
a=A.parse_args();root=a.root
asset=root/'assets/runtime/maple-wind';qa=root/'qa/rig/maple-wind'
asset.mkdir(parents=True,exist_ok=True);qa.mkdir(parents=True,exist_ok=True)
embedded={}
def H(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def pack(c):
    base=root/'build/maple-wind'/c
    raw=json.loads((base/'raw-anchors.json').read_text())
    raw.setdefault('samples',40 if c in ('red-fox','gold-fox') else 28)
    groups=raw.pop('shots')
    flat=sum(groups.values(),[])
    names=[r['name'] for r in flat]
    assert len(set(names))==len(names)
    fs={r['name']:Image.open(base/r['name']).convert('RGBA') for r in flat}
    size=raw['renderSizePx']
    box=[x.getchannel('A').point(lambda a:255 if a>5 else 0).getbbox() for x in fs.values()]
    assert all(y and min(y[0],y[1], size-y[2],size-y[3])>=2 for y in box), (c,'clipped or empty', [(x,y) for x,y in zip(names,box) if not y or min(y[0],y[1], size-y[2],size-y[3])<2])
    g=3
    x0=max(0,min(x[0] for x in box)-g);y0=max(0,min(x[1] for x in box)-g)
    x1=min(size,max(x[2] for x in box)+g);y1=min(size,max(x[3] for x in box)+g)
    y1=max(y1,ceil(flat[0]['anchors']['anchor.ground'][1])+g);x1=max(x1,ceil(flat[0]['anchors']['anchor.ground'][0])+g)
    w,h=x1-x0,y1-y0
    cols,rows=min(10,1024//w),min(10,1024//h)
    per=cols*rows
    atlas=[]
    for i in range(0,len(flat),per):
        chunk=flat[i:i+per]
        pageid=f'page{i//per}'
        img=Image.new('RGBA',(min(len(chunk),cols)*w,ceil(len(chunk)/cols)*h))
        for z,r in enumerate(chunk):
            u,v=w*(z%cols),h*(z//cols)
            img.alpha_composite(fs[r['name']].crop((x0,y0,x1,y1)),(u,v))
            r['anchors']={k:[round(p[0]-x0,4),round(p[1]-y0,4)] for k,p in r['anchors'].items()}
            r['pivot']=r['anchors']['anchor.ground']
            r['rect']=[u,v,w,h];r['atlas']=pageid
            del r['name']
            assert 0<=r['pivot'][0]<=w and 0<=r['pivot'][1]<=h
        wb=asset/f'{c}-{pageid}.webp';img.save(wb,format='WEBP',quality=82,method=4,exact=True)
        rec={'key':pageid,'file':wb.name,'width':img.width,'height':img.height,'bytes':wb.stat().st_size,'sha256':H(wb)}
        atlas.append(rec)
    raw.update({'labelZh':N[c],'cellPx':[w,h], 'gutterPx':g,'atlases':atlas,
                'directions':groups.pop('facing'),'groups':groups})
    raw['runtime']={'walkableGroundOnly':True,'literalPixelsFromReference':False,'mirrorDirections':False,
                    'castsGroundShadow':True,'nativeDefaultYawSortedByFacing':True,
                    'hasAllDirectionsForEveryClip': len(groups)==len(raw['clips'])*8}
    if c=='paper-kite':
        raw['runtime']['shadow']='Opaque ground ellipse with fixed position; hover is render-only.'
    if c=='sea-lantern':raw['runtime']['shadow']='Wide stone foot shadow; anchor remains floor-relative.'
    jf=asset/f'{c}.json'; jf.write_text(json.dumps(raw,ensure_ascii=False,separators=(',',':'))+'\n')
    print(c,len(flat),'frames',raw['boneCount'],'bones',[(at['width'],at['height'],at['bytes']) for at in atlas])
    # Human contact sheet shows all eight true views plus representative motion states.
    crit=[(a['direction'],a) for a in raw['directions']]
    for k,arr in groups.items():
        if k.split('-')[-1] not in ('SE','SW','S'):continue
        if any(x[0].startswith(k.split('-')[0]+':') for x in crit):continue
        picks=(0,len(arr)//4,3*len(arr)//4) if k.startswith('walk-') else (0,len(arr)//2,len(arr)-1)
        crit.extend([(k+':'+str(i),arr[i]) for i in picks])
    cells=170;rr=ceil(len(crit)/8)
    view=Image.new('RGB',(cells*8,(cells+22)*rr),'#ead7b6');draw=ImageDraw.Draw(view)
    fixed={z['key']:Image.open(asset/z['file']).convert('RGBA') for z in atlas}
    for i,(caption,r) in enumerate(crit):
        x,y,cw,ch=r['rect'];p=r['pivot']
        show=fixed[r['atlas']].crop((x,y,x+cw,y+ch));show.thumbnail((cells-8,cells-22))
        px=i%8*cells;py=i//8*(cells+22);gy=py+138
        sx=show.width/cw;sy=show.height/ch
        if c=='paper-kite':
            draw.ellipse((px+60,gy-3,px+110,gy+3),fill='#5a494c')
        view.paste(show,(round(px+cells*.5-p[0]*sx),round(gy-p[1]*sy)),show)
        draw.line([(px+35,py+150),(px+135,py+150)],fill='#c8b696',width=1)
        draw.text((px+13,py+158),caption,fill='#6c5141')
    view.save(qa/f'{c}-contact.webp',format='WEBP',quality=89,method=4)
    return raw

for c in a.characters:pack(c)
# Include only finished and verified assets in the demo; can run incrementally after subset build.
for c in C:
    p=asset/f'{c}.json'
    if not p.exists():continue
    f=json.loads(p.read_text())
    f['embedded']={img['key']:'data:image/webp;base64,'+base64.b64encode((asset/img['file']).read_bytes()).decode() for img in f['atlases']}
    embedded[c]=f
tpl=(Path(__file__).resolve().parent/'preview.html').read_text()
(qa/'maple-wind-preview.html').write_text(tpl.replace('/*{ATLAS_DATA}*/{}',json.dumps(embedded,ensure_ascii=False,separators=(',',':'))))
