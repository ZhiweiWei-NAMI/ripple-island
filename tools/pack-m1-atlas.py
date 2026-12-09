from PIL import Image
from pathlib import Path
import json,hashlib,base64
root=Path(__file__).resolve().parents[1]
out=root/'assets/runtime/m1'
base=Image.open(root/'assets/source/m1/hero-and-boss.png').convert('RGBA')
walk=Image.open(root/'assets/source/m1/hero-walk-poses.png').convert('RGBA')
atlas=Image.new('RGBA',(512,480)); manifest={}
def take(src,left,right,name,dest,anchor,model):
 part=src.crop((left,0,right,src.height)); a=part.getchannel('A')
 part.putalpha(a.point(lambda v:v if v>=8 else 0))
 b=part.getchannel('A').point(lambda x:255 if x>=12 else 0).getbbox()
 b=(max(0,b[0]-3),max(0,b[1]-3),min(part.width,b[2]+3),min(part.height,b[3]+3))
 part=part.crop(b); scale=model(part)
 part=part.resize(tuple(round(v*scale) for v in part.size),Image.Resampling.LANCZOS)
 atlas.alpha_composite(part,dest)
 px=round((anchor-left-b[0])*part.width/(b[2]-b[0]))
 manifest[name]=[dest[0],dest[1],part.width,part.height,px,part.height-2]
 assert 0<px<part.width and all(v>0 for v in part.size)
 print(name,b,part.size,manifest[name])
take(base,0,959,'hero',(8,150),405,lambda im:160/max(im.size))
take(base,960,1919,'boss',(180,12),1438,lambda im:320/max(im.size))
middle=walk.width//2
take(walk,0,middle,'heroWalkA',(8,316),526,lambda im:.239)
take(walk,middle,walk.width,'heroWalkB',(178,316),1370,lambda im:.239)
atlas.save(out/'actors.webp',format='WEBP',quality=79,method=6,exact=False)
d=(out/'actors.webp').read_bytes()
assert Image.open(out/'actors.webp').convert('RGBA').getchannel('A').getextrema()==(0,255)
r={'image':'data:image/webp;base64,'+base64.b64encode(d).decode(),'sprites':manifest,'sha256':hashlib.sha256(d).hexdigest(),'bytes':len(d),'width':512,'height':480}
(out/'actors.json').write_text(json.dumps({'sha256':r['sha256'],'sprites':r['sprites']},ensure_ascii=False,indent=2)+'\n')
print('file bytes',len(d))
