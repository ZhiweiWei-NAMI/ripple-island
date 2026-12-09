from PIL import Image, ImageDraw,ImageFont
import sys, math, json, pathlib, zipfile, hashlib
import numpy as np
HERE=pathlib.Path(__file__).resolve().parent
OUT=HERE/'ripple-islands-visual-assets-v1'
KINDS=[
('characters',3,3,[('hero_idle','主角 · 待机'),('hero_run','主角 · 奔跑'),('hero_attack','主角 · 出招'),('moss_idle','苔跳怪 · 待机'),('moss_windup','苔跳怪 · 蓄力'),('moss_leap','苔跳怪 · 扑跃'),('bell_idle','钟壳兽 · 待机'),('bell_windup','钟壳兽 · 蓄力'),('bell_recovery','钟壳兽 · 收招')]),
('props',3,3,[('boat_red_sail','红帆小船'),('dock','木码头'),('dungeon_arch','紫石地牢入口'),('campfire','营火'),('stall','休息摊位'),('lantern','灯柱'),('berry_bush','浆果灌木'),('ore_rock','矿石'),('four_leaf_clover','四叶草')]),
('effects',3,2,[('slash','斩击'),('hit_spark','命中火花'),('dash','闪避拖影'),('shockwave','踩地冲击波'),('warning_ring','攻击预警圈'),('shield_flash','护盾闪光')])
]
def alpha_cuts(arr,n):
 L=len(arr); cuts=[0]
 for j in range(1,n):
  center=j*L/n; half=.10*L/n
  ix=min(range(round(center-half),round(center+half)),key=lambda k:(arr[k],abs(k-center)))
  cuts.append(ix)
 return cuts+[L]
def fit(im,scale):
 return im.resize((max(1,round(im.width*scale)),max(1,round(im.height*scale))),Image.Resampling.LANCZOS)
def pack(paths):
 OUT.mkdir(exist_ok=True)
 manifest={'title':'涟漪群岛','version':'visual-assets-v1','license_note':'Original AI-generated game art; no third-party asset pack included.','palette':{'sea':'#316F73','fern':'#87965B','sand':'#E7BD78','stone':'#756B89','sail':'#B95042','paper':'#F3E3BC'},'sprite_format':'RGBA PNG, transparent background; anchor [x,y] in pixels','sprites':[]}
 for (kind,cols,rows,names),path in zip(KINDS,paths):
  src=Image.open(path).convert('RGBA'); alpha=np.array(src.getchannel('A')); 
  print(kind,src.size,'clear',round((alpha==0).mean(),3),'alpha extrema',int(alpha.min()),int(alpha.max()))
  if (alpha==0).mean()<.15: raise ValueError(kind+' background not transparent')
  src.putalpha(src.getchannel('A').point(lambda a: 0 if a < 8 else a))
  mask=alpha>=36
  xs=alpha_cuts(mask.sum(axis=0),cols); ys=alpha_cuts(mask.sum(axis=1),rows); raw=[]
  (OUT/kind).mkdir(exist_ok=True)
  for i,(name,label) in enumerate(names):
   row,col=divmod(i,cols)
   yy=([0,384,738,1024],[0,369,755,1024],[0,380,760,1024])[col] if kind=='props' and src.size==(1536,1024) else ys
   region=src.crop((xs[col],yy[row],xs[col+1],yy[row+1]))
   opaque=region.getchannel('A').point(lambda a:255 if a>=18 else 0); b=opaque.getbbox()
   if not b:raise ValueError(name+' has no visible pixels')
   touch=min(b[0],b[1],region.width-b[2],region.height-b[3])
   if touch<4: print('CHECK EDGE',kind,name,region.size,b)
   b=(max(0,b[0]-3),max(0,b[1]-3),min(region.width,b[2]+3),min(region.height,b[3]+3))
   raw.append((region.crop(b),name,label,touch))
  for i,(im,name,label,gap) in enumerate(raw):
   if kind=='characters':
    limit=raw[i//3*3:i//3*3+3]; k=min(1,208/max(max(u[0].size) for u in limit))
    art=fit(im,k); size=256; anchor=(128,224); pos=(anchor[0]-art.width//2,anchor[1]-art.height)
   elif kind=='props':
    art=fit(im,min(1,216/max(im.size))); size=256; anchor=(128,228); pos=(anchor[0]-art.width//2,anchor[1]-art.height)
   else:
    art=fit(im,min(1,220/max(im.size))); size=256; anchor=(128,128); pos=(anchor[0]-art.width//2,anchor[1]-art.height//2)
   dest=Image.new('RGBA',(size,size)); dest.alpha_composite(art,pos)
   f=OUT/kind/(name+'.png');dest.save(f,optimize=True)
   manifest['sprites'].append({'file':str(f.relative_to(OUT)),'label_zh':label,'category':kind,'canvas_px':[size,size],'anchor_px':list(anchor),'frame_alpha_bbox':dest.getchannel('A').getbbox(),'sha256':hashlib.sha256(f.read_bytes()).hexdigest()})
 (OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
 (OUT/'README.md').write_text('''# 涟漪群岛｜视觉素材 V1

首批素材，依照纸雕海岛美术方向原创生成。游戏与战斗数值本轮未修改。

- `characters/`：主角、苔跳怪、钟壳兽的关键姿态。是关键帧草案，不是连续帧动画。
- `props/`：可分别使用的场景物件。船、码头和洞门的碰撞范围应由游戏单独定义。
- `effects/`：攻击反馈、闪避、预警和护盾等效果。预警视觉需按游戏的命中范围缩放；效果图不决定伤害或实际碰撞。
- `manifest.json`：文件名、摆放锚点和 SHA-256。锚点是建议摆放点，最终入游戏时按地面坐标微调。

PNG 尺寸均为 256×256、RGBA 透明背景。角色组内统一绘制缩放。用于固定斜俯视 2.5D 验证房间。没有包含第三方资产包、完整地图地砖或换向动作。
''',encoding='utf-8')
 return manifest

def preview(m):
 W,H=1500,1240; board=Image.new('RGB',(W,H),'#173e44')
 d=ImageDraw.Draw(board)
 reg='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'; bold='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
 def tx(xy,s,size,color='#f7ebd2',thick=False): d.text(xy,s,font=ImageFont.truetype(bold if thick else reg,size,index=2),fill=color)
 d.rectangle((0,0,W,8),fill='#d9b26d')
 tx((45,43),'涟漪群岛  /  可拆分游戏素材',44,thick=True)
 tx((48,109),'纸雕等距  ·  角色关键姿态  /  场景物件  /  战斗效果',20,'#a7cec2')
 colw=455
 for ci,(kind,cols,rows,names) in enumerate(KINDS):
  left=45+ci*483; yy=179
  title={'characters':'01  角色与怪物','props':'02  场景与交互','effects':'03  战斗与预警'}[kind]
  tx((left,yy),title,27,'#f3d397',True)
  subset=[r for r in m['sprites'] if r['category']==kind]
  for j,entry in enumerate(subset):
   row,col=divmod(j,3); x=left+col*150; y=232+row*274
   d.rounded_rectangle((x,y,x+138,y+245),radius=12,fill='#25535a',outline='#477270',width=1)
   obj=Image.open(OUT/entry['file']).convert('RGBA').resize((137,137),Image.Resampling.LANCZOS)
   board.paste(obj,(x+1,y+40),obj)
   tx((x+10,y+191),entry['label_zh'],15,thick=True)
  if kind=='effects':
   bx=left; by=795
   d.rounded_rectangle((bx,by,bx+438,by+224),radius=14,fill='#21474c',outline='#477270',width=1)
   tx((bx+19,by+17),'色板',24,'#f3d397',True)
   for iii,h in enumerate(m['palette'].values()):
    xx=bx+19+iii*67;d.rounded_rectangle((xx,by+70,xx+51,by+124),radius=7,fill=h)
    tx((xx,by+135),h,12,'#a7cec2')
   tx((bx+19,by+171),'所有单件均为 RGBA 透明 PNG',16,'#d2e4ce')
 tx((45,1137),'素材包 V1   /   3 个角色 × 3 个姿态   +   9 件场景道具   +   6 个特效',20,'#a7cec2')
 board.save(HERE/'ripple-islands-assets-preview.png',optimize=True)
if __name__=='__main__':
 m=pack(sys.argv[1:]);preview(m)
 zpath=HERE/'ripple-islands-visual-assets-v1.zip'
 with zipfile.ZipFile(zpath,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
  for f in sorted(OUT.rglob('*')):
   if f.is_file(): z.write(f,pathlib.Path(OUT.name)/f.relative_to(OUT))
 assert len(m['sprites'])==24
 with zipfile.ZipFile(zpath) as z:
  assert z.testzip() is None and len(z.namelist())==26
 for r in m['sprites']:
  i=Image.open(OUT/r['file'])
  assert i.mode=='RGBA' and i.size==(256,256) and i.getchannel('A').getextrema()[0]==0 and i.getchannel('A').getextrema()[1]>=180,r
 print('verified',len(m['sprites']),'RGBA images, 26 valid ZIP members')
