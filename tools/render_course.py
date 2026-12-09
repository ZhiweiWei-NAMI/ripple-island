"""Render a diagram from exact plan points; illustration not simulated gameplay."""
import json,math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
r=Path(__file__).resolve().parents[1]
m=json.loads((r/'src/sea/morning-moon.qa.json').read_text())
W,H=1190,858
out=Image.new('RGB',(W,H),'#143239');d=ImageDraw.Draw(out)
CJK='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
CJB='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
MON='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
def ty(x,y,s,n=15,c='#f1e8d1',style=CJK):d.text((x,y),s,fill=c,font=ImageFont.truetype(style,n,index=2 if style in [CJK,CJB] else 0))
c='#b1dbcb';g='#f2ca83'
ty(41,22,'RIPPLE ISLAND   /   TWO PORTS   /   REAL WATER',15,c,MON)
ty(38,46,'晨苔 ⇄ 月贝　航道与泊位接缝',36,'#f4e9d0',CJB)
ty(41,112,'连续海面小样 · 不代表整张海图与两岛玩法已接入',17,c)
d.rounded_rectangle((40,162,676,789),11,fill='#214955',outline='#4f7b7f',width=1)
left,top,sx,sy=420,1170,.325,.204
def xp(x,y):return (56+(x-left)*sx,177+(y-top)*sy)
for x in range(600,2300,200):
 X=xp(x,1300)[0];d.line((X,164,X,786),fill='#315e65');ty(X+5,172,str(x),10,'#95b7b5',MON)
for y in range(1400,4200,200):
 Y=xp(800,y)[1];d.line((40,Y,676,Y),fill='#315e65');ty(46,Y+3,str(y),10,'#95b7b5',MON)
for k in ['morning-moss','moon-shell']:
 q=m['islands'][k];p=[xp(*z) for z in q['landHull']]
 d.polygon(p,fill=q['color']);d.line(p+[p[0]],fill='#dec480',width=2)
 cx,cy=xp(*q['center']);ty(cx-22,cy-16,q['name'],23,'#254b4f',CJB)
pts=m['channel']['points'];d.line([xp(*z) for z in pts],fill='#ceedd9',width=2,joint='curve')
for q in pts[1:-1]:
 x,y=xp(*q);d.ellipse((x-3,y-3,x+3,y+3),fill='#b6dbc7')
for id,p in m['ports'].items():
 a,b=xp(*p['shorePivot']),xp(*p['seaPivot'])
 d.line((a,b),fill=g,width=5)
 for k in [a,b]:d.ellipse((k[0]-4,k[1]-4,k[0]+4,k[1]+4),fill='#efbe75',outline='#fcf2d0')
 ty(b[0]+12,b[1]+5,'入／出同一锚',14,g)
for a in m['reefs'][:1]:
 x,y=xp(*a['xy']);rw=a['radiusGround']*sx;rh=a['radiusGround']*.78*sy
 d.ellipse((x-rw,y-rh,x+rw,y+rh),fill='#b18489',outline='#e4b1a2')
 ty(x+rw+9,y-8,'礁石 · 硬碰撞',13,'#f5c5ac')
x,y=xp(*m['midWater']['center']);rx=m['midWater']['radius']*sx;ry=m['midWater']['radius']*.78*sy
d.ellipse((x-rx,y-ry,x+rx,y+ry),outline=g,width=2);d.ellipse((x-4,y-4,x+4,y+4),fill=g)
ty(x+rx+12,y-12,'共同水面中点',16,g,CJB)
def box(n,y,h,lines):
 d.rounded_rectangle((702,y,1150,y+h),12,fill='#23464b',outline='#567575')
 ty(720,y+11,n,20,g,CJB)
 for i,line in enumerate(lines):ty(720,y+44+i*25,line,15,c)
box('01　同一张水面',162,126,['6400 × 4800 世界坐标。方向舵控制。','实体岸线、礁石碰撞；没有点岛选关。','虚线是建议航道，不是透明墙。'])
box('02　中点要求仅验证本样本',307,126,['弧长约 4163 u；标记半径 76 u。','两程的真实船位都穿过中点。','不把 QA 验收条件写成剧情门槛。'])
box('03　同一港口可上船、也可下船',451,150,['晨苔本地 (205, 929)，月贝本地 (183, 1002)。','世界岸锚 ↔ 实际栈桥 ↔ 世界海锚。','0.5× 拉远和叠化，本体走过栈桥不跳坐标。','暂用两岸测试平台，不代替岛内地图。'])
box('04　路权关联未定',620,144,['航行、靠泊、五印奖励、中心、滑翔','分别判断；本小样不自动发能力。','图是蓝图，实走证据与锁 SHA 另附。'])
ty(40,812,'幅面裁切使航线易读。游戏仍保留完整 6400 × 4800 的物理海域。',13,c)
out.save(r/'qa/sea/morning-moon-course.png',optimize=True)
