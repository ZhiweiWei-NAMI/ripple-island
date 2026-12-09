"""Validate Blender renders and create self-contained mobile Canvas QA."""
import argparse,base64,hashlib,json,math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[3]
P=argparse.ArgumentParser();P.add_argument('--root',type=Path,default=ROOT)
P.add_argument('--id',action='append')
A=P.parse_args()
ids=A.id or ['dozy-frog','shell-apprentice','tone-deaf-bell','sugar-fox','night-watch-crab']
labels={'dozy-frog':'发呆青蛙','shell-apprentice':'寄居蟹学徒','tone-deaf-bell':'音痴钟壳兽',
        'sugar-fox':'偷糖小狐狸','night-watch-crab':'摸鱼守夜蟹'}
brief={'dozy-frog':'泳镜、呼吸、眨眼、打哈欠，抱着泳圈点头小睡。',
       'shell-apprentice':'倒挂挥动 → 摆动翻身 → 正位伸钳 → 青蛙泳圈出现。',
       'tone-deaf-bell':'音叉先提再晃，三枚侧铃按不同相位摆动；嘴和身体也在动。',
       'sugar-fox':'抱糖罐小步溜走、偏重心滑步、双手向反侧稳住糖罐。',
       'night-watch-crab':'打哈欠、压低眼罩打盹，披肩随身体倾斜，灯笼仍由钳子握住。'}
r=A.root.resolve();qa=r/'qa/rig/npc';assets=r/'assets/runtime/npc';qa.mkdir(exist_ok=True,parents=True);assets.mkdir(exist_ok=True,parents=True)
gutter=3
results=[];offline={};records={}
def digest(b):return hashlib.sha256(b).hexdigest()
def cut(a):return a.point(lambda x:255 if x>=12 else 0).getbbox()
for id in ids:
 pre=r/'build/npc'/id
 cfg=json.loads((pre/'render.json').read_text())
 assert cfg['posedFrames']==40,cfg
 rdata=[(json.loads((pre/f).with_suffix('.json').read_text()),Image.open(pre/f).convert('RGBA')) for f in cfg['frameFiles']]
 assert len(rdata)==40
 boxes=[cut(im.getchannel('A')) for _,im in rdata]
 assert all(b and min(*b[:2],cfg['renderWidth']-b[2],cfg['renderHeight']-b[3])>=1 for b in boxes),(id,boxes)
 ox=max(0,min(b[0] for b in boxes)-3);oy=max(0,min(b[1] for b in boxes)-3)
 b2=(ox,oy,min(cfg['renderWidth'],max(b[2] for b in boxes)+3),min(cfg['renderHeight'],max(b[3] for b in boxes)+3))
 w=b2[2]-b2[0];h=b2[3]-b2[1]
 cw=w+2*gutter;ch=h+2*gutter
 atlas=Image.new('RGBA',(cw*8,ch*5));categories={k:[] for k in ('facing','idle','story')}
 group_pixels={k:set() for k in categories};group_art={k:set() for k in categories}
 pivot_reference=None
 for n,(item,img) in enumerate(rdata):
  x=n%8*cw+gutter;y=n//8*ch+gutter
  cropped=img.crop(b2)
  atlas.alpha_composite(cropped,(x,y))
  item.pop('file')
  item['anchors']={k:{**v,'px':[round(v['px'][0]-ox,4),round(v['px'][1]-oy,4)]} for k,v in item['anchors'].items()}
  item['pivotPx']=item['anchors']['root.GROUND']['px']
  item['rect']=[x,y,w,h]
  if pivot_reference is None:pivot_reference=item['pivotPx']
  assert item['pivotPx']==pivot_reference,(id,item['pivotPx'],pivot_reference)
  categories[item['clip']].append(item)
  group_pixels[item['clip']].add(digest(cropped.tobytes()))
  group_art[item['clip']].add(item['evaluatedMeshSHA256'])
 for k,count in (('facing',8),('idle',12),('story',20)):
  assert len(categories[k])==count
  minimum={'facing':8,'idle':8,'story':18}[k]
  assert len(group_pixels[k])>=minimum,(id,k,len(group_pixels[k]))
  assert len(group_art[k])>=minimum,(id,k,len(group_art[k]))
 # Atlas faces remain 8 separately rendered, regardless of symmetry.
 out=assets/(id+'.webp')
 atlas.save(out,'WEBP',lossless=False,quality=80,method=6,alpha_quality=100,exact=False)
 decoded=Image.open(out).convert('RGBA')
 assert decoded.size==atlas.size and decoded.getchannel('A').getextrema()==(0,255)
 pix=out.read_bytes()
 record={'schema':'ripple.npc-atlas.v1','rig':id,'nameZh':labels[id],
         'camera':{'projection':'orthographic','elevationDeg':cfg['cameraElevationDeg'],'worldUp':'+Z','front':'-Y',
                   'orthoScale':cfg['orthoScale'],'pixelsPerWorldUnit':cfg['renderWidth']/cfg['orthoScale']},
         'source':{k:cfg[k] for k in ('reference','boneCount','deformBoneCount','meshCount','storyMarkers')},
         'placement':{'origin':'fixed authored world-ground point','axes':'x right, y down, pixels relative to frame rect','cellPx':[w,h],
                      'rawCropPx':b2,'gutterPx':gutter,'anchorRule':'render at actorX - pivotPx[0] and actorY - pivotPx[1]',
                      'yawRule':'directions index 0 faces fixed camera (world -Y), +45 increments to screen-right'},
         'atlas':{'file':out.name,'width':atlas.width,'height':atlas.height,'bytes':len(pix),'sha256':digest(pix)},
         'frameMs':cfg['frameMs'],'clips':categories}
 (assets/(id+'.json')).write_text(json.dumps(record,indent=2,ensure_ascii=False)+'\n')
 offline[id]={'name':labels[id],'brief':brief[id],'frameMs':cfg['frameMs'],'webp':'data:image/webp;base64,'+base64.b64encode(pix).decode('ascii'),
              'clips':{k:[{n:i[n] for n in ('frame','yawDeg','durationMs','rect','pivotPx','anchors')} for i in v]
                       for k,v in categories.items()}}
 records[id]=(atlas,categories)
 results.append({'id':id,'editableBlendBytes':(r/'assets/source/npc'/f'{id}.blend').stat().st_size,
                 'boneCount':cfg['boneCount'],'deformBoneCount':cfg['deformBoneCount'],'meshCount':cfg['meshCount'],
                 'samples':{k:len(v) for k,v in categories.items()},'uniqueRenderedSamples':{k:len(v) for k,v in group_pixels.items()},
                 'uniqueGeometrySamples':{k:len(v) for k,v in group_art.items()},
                 'groundPivotPx':pivot_reference,'webpBytes':len(pix),'atlasSHA256':digest(pix)})
 print(id,results[-1])
# A lightweight original contact sheet. No GIF source pixels.
W,H=146,157
cn=8;sheet=Image.new('RGB',(W*cn,H*len(ids)*2+30),'#f0dfba');d=ImageDraw.Draw(sheet);font=ImageFont.load_default()
d.text((8,8),'RIPPLE ISLAND • NPC RIG QA / TOP: GENUINE INDIVIDUAL DIRECTIONS / BOTTOM: STORY ACTION TIMELINE', fill='#3d3a2c',font=font)
for row,id in enumerate(ids):
 atlas,cl=records[id]
 for j,g in enumerate((cl['facing'],[cl['story'][i] for i in (0,3,5,8,10,13,16,19)])):
  for i,f in enumerate(g):
   x,y,w,h=f['rect'];im=atlas.crop((x,y,x+w,y+h))
   px,py=f['pivotPx'];pos=(W*i+W//2-round(px),30+H*(row*2+j)+125-round(py))
   xx,yy=W*i,30+H*(row*2+j)
   if (row+j)%2==0:d.rectangle((xx,yy,xx+W-1,yy+H-1),fill='#e9d3af')
   sheet.paste(im,pos,im)
   d.line((xx+W//2-3,yy+125,xx+W//2+3,yy+125),fill='#836e55')
   d.text((xx+4,yy+140),id+' '+('DIR%02d' if not j else 'ST%02d')%f['frame'],fill='#332e25',font=font)
sheet.save(qa/'npc-rig-contact.webp','WEBP',quality=87,method=6)
s=(Path(__file__).parent/'npc_demo.html.in').read_text()
assert s.count('/* NPC_EMBED */null')==1
s=s.replace('/* NPC_EMBED */null',json.dumps(offline,ensure_ascii=False,separators=(',',':')))
(qa/'npc-rig-demo.html').write_text(s,encoding='utf-8')
(qa/'npc-asset-check.json').write_text(json.dumps({'checks':'Blender applied mesh digests, decoded alpha, no clipping, stable pivot, unique renders, group counts.',
'claim':'Original concept-driven NPC animations. No confirmed matching GIF and no reproduction claim.',
'characters':results},indent=2)+'\n')
