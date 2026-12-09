"""Render an editorial map from the exact machine-readable collision layout."""
import json,math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[2]
m=json.loads((ROOT/'src/world/morning-moss.m2.json').read_text(encoding='utf8'))
qa=json.loads((ROOT/'qa/world/layout-audit.json').read_text(encoding='utf8'))
W,H=1500,978
BG='#0e272a'; SEA='#19393b'; INK='#e8dfc6'; DIM='#abc4b7'; GOLD='#e6bc76'; MINT='#a9dac6'; DANGER='#dc907e'
OX,OY,MW,MH=62,175,928,696
sc=MW/1600;sy=m['world']['yScale']
im=Image.new('RGB',(W,H),BG)
d=ImageDraw.Draw(im)
cjk='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
cjkBold='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
mono='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
monoBold='/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'
def font(n,size):return ImageFont.truetype(n,size,index=2 if n in (cjk,cjkBold) else 0)
def txt(x,y,s,size=16,fill=INK,f=cjk):d.text((x,y),s,font=font(f,size),fill=fill)
def P(p):return OX+p[0]*sc,OY+p[1]*sc
def line(a,b,fill,w=1):d.line((*P(a),*P(b)),fill=fill,width=w)
def world_text(p,s,n=14,fill=INK,f=cjk):txt(*P(p),s,n,fill,f)
def capsule_mask(e):
    # Round caps drawn in unprojected metric then scaled Y back to .78.
    mw, mh=1600,math.ceil(1200/sy)
    a=Image.new('L',(mw,mh),0)
    q=ImageDraw.Draw(a)
    pts=[(x,y/sy) for x,y in e['points']]
    r=e['width']/2
    q.line(pts,fill=255,width=e['width'],joint='curve')
    for x,y in pts:
        q.ellipse((x-r,y-r,x+r,y+r),fill=255)
    return a.resize((MW,MH),Image.Resampling.LANCZOS)
def color_mask(mask,col):
    im.paste(col,(OX,OY,OX+MW,OY+MH),mask)
def arrow(a,b,col,step=9):
    ax,ay=P(a);bx,by=P(b);dx,dy=bx-ax,by-ay;n=math.hypot(dx,dy)
    nx,ny=dx/n,dy/n
    d.polygon(((bx,by),(bx-nx*step-ny*3.8,by-ny*step+nx*3.8),(bx-nx*step+ny*3.8,by-ny*step-nx*3.8)),fill=col)
def dash(a,b,col,tick=10,space=6,w=2):
    a,b=P(a),P(b);dx,dy=b[0]-a[0],b[1]-a[1];n=math.hypot(dx,dy)
    for q in range(0,int(n),tick+space):
        j=min(n,q+tick)
        d.line((a[0]+dx*q/n,a[1]+dy*q/n,a[0]+dx*j/n,a[1]+dy*j/n),fill=col,width=w)
def pin(p,color=GOLD,r=6):
    x,y=P(p);d.ellipse((x-r,y-r,x+r,y+r),fill=BG,outline=color,width=2)
    d.ellipse((x-2,y-2,x+2,y+2),fill=color)
def callout(tag,x,y,p,n=18,colour=INK):
    ww=d.textbbox((0,0),tag,font=font(cjkBold,n))[2]+24
    h=n+19
    tx,ty=P(p)
    cx,cy=min(x+ww,max(x,tx)),min(y+h,max(y,ty))
    d.line((tx,ty,cx,cy),fill=colour,width=1)
    d.rounded_rectangle((x,y,x+ww,y+h),8,fill='#183435',outline='#527274')
    txt(x+12,y+5,tag,n,colour,cjkBold)
def box(x,y,w,h,title,desc,accent=GOLD):
    d.rounded_rectangle((x,y,x+w,y+h),12,fill='#173537',outline='#355659')
    d.line((x+16,y+16,x+16,y+h-16),fill=accent,width=3)
    txt(x+28,y+10,title,20,accent,cjkBold)
    for i,s in enumerate(desc):
        txt(x+28,y+45+i*25,s,15,DIM)
txt(64,29,'RIPPLE ISLAND   /   MORNING MOSS   /   TOPOLOGY 02',17,MINT,monoBold)
txt(61,56,'晨苔岛 · 连续箱庭地图',49,INK,cjkBold)
txt(64,130,'地形尺寸与碰撞契约   /   冻结地图稿   /   非关卡选择、非现有美术',17,DIM)
d.rounded_rectangle((OX-1,OY-1,OX+MW+2,OY+MH+2),10,fill=SEA,outline='#507476')
for x in range(0,1601,200):
    line((x,0),(x,1200),'#284a4b',1)
    if x<1600:world_text((x+9,13),str(x),12,'#799492',mono)
for y in range(200,1200,200):
    line((0,y),(1600,y),'#284a4b',1)
    world_text((8,y+7),str(y),12,'#799492',mono)
# Walkable land is the true union used by the contract, not an invented footprint.
for e in m['corridors']:
    col={'loop':'#486f63','arena-spur':'#68624e','secret-spur':'#3d6867'}[e['type']]
    color_mask(capsule_mask(e),col)
boss=m['encounter']
for k,r in m['regions'].items():
    p=r['walkPad']
    x,y=r['anchor']
    if p['shape']=='disk':
        rad=p['radius']
        a,b=P((x-rad,y-rad*sy));c,e=P((x+rad,y+rad*sy))
        col={'dock':'#6a7256','grove':'#4f755c','mist':'#596478','cove':'#3e6664'}[k]
        d.ellipse((a,b,c,e),fill=col,outline='#8caa96',width=2)
    else:
        x0,y0,x1,y1=p['bounds'];a,b=P((x0,y0));c,e=P((x1,y1))
        d.rectangle((a,b,c,e),fill='#503e3d',outline=DANGER,width=2)
        for j in range(0,400,13):
            px,py=a+j,b
            if px>c:py+=px-c;px=c
            qx,qy=px-(py-b),b
            if a<=qx<=c:
                sx=qx+min(c-qx,e-b);ey=b+(sx-qx)
                d.line((qx,b,sx,ey),fill='#684e49',width=1)
        for j in range(1,int(e-b),13):
            t=min(c-a,e-b-j)
            if t>0:d.line((a,b+j,a+t,b+j+t),fill='#684e49',width=1)
bx0,by0,bx1,by1=boss['retreatBuffer']['effectiveBossCenterBounds']
ax,ay,bx,by=boss['zone'];line((boss['retreatBuffer']['untilX'],ay),(boss['retreatBuffer']['untilX'],by),'#d89070',1)
for a,b in [((bx0,by0),(bx1,by0)),((bx1,by0),(bx1,by1)),((bx1,by1),(bx0,by1)),((bx0,by1),(bx0,by0))]:dash(a,b,'#d39a887d'[:7],5,5,1)
for e in m['corridors']:
    c={'loop':MINT,'arena-spur':GOLD,'secret-spur':'#95bfb8'}[e['type']]
    pts=e['points']
    for a,b in zip(pts,pts[1:]):dash(a,b,c,8,5,2)
    a,b=pts[(len(pts)-1)//2],pts[(len(pts)-1)//2+1]
    def L(x):return (a[0]+(b[0]-a[0])*x,a[1]+(b[1]-a[1])*x)
    arrow(L(.32),L(.58),c);arrow(L(.82),L(.70),c)
    for q in (e['mouthA'],e['mouthB']):pin(q,c,4)
gate=boss['onlyGate']['segment']
line(gate[0],gate[1],GOLD,4)
for p in gate:pin(p,GOLD,4)
for name in ['boss-spawn','seal','clover-chest','dock-spawn','waterfall-front']:
    pin(m['pins'][name]['xy'],DANGER if name=='boss-spawn' else GOLD,4)
for obj in boss['terrain']['columns']:
    x,y=P(obj['xy']);r=obj['radius']*sc
    d.ellipse((x-r,y-r*sy,x+r,y+r*sy),fill='#d2c0a4',outline='#a2857d')
for obj in boss['terrain']['pools']:
    x,y=P(obj['xy']);a,b=obj['rx']*sc,obj['ry']*sc
    d.ellipse((x-a,y-b,x+a,y+b),fill='#637d80',outline='#cca895')
for k,r in m['regions'].items():pin(r['anchor'],DANGER if k=='arena' else GOLD,7)
callout('01  码头营地',110,714,m['regions']['dock']['anchor'])
callout('02  苔林广场',607,677,m['regions']['grove']['anchor'])
callout('03  纸雾小径',514,379,m['regions']['mist']['anchor'])
callout('04  苔冠斗场',797,280,m['regions']['arena']['anchor'],colour='#efb7a6')
callout('支路  瀑布密室',390,223,m['regions']['cove']['anchor'],colour=MINT)
callout('斗场出入口',668,426,boss['onlyGate']['center'],n=15,colour=GOLD)
callout('水帘入口',331,349,m['pins']['waterfall-front']['xy'],n=15,colour=MINT)
callout('出生 / 回访',91,759,m['pins']['dock-spawn']['xy'],n=14,colour=GOLD)
callout('首领驻点',862,499,m['pins']['boss-spawn']['xy'],n=14,colour=DANGER)
world_text((400,1081),'码头 ↔ 苔林 · 837.8 u',15,MINT)
world_text((1060,693),'苔林 ↔ 纸雾 · 967.8 u',14,MINT)
world_text((53,495),'纸雾 ↔ 码头',15,MINT)
world_text((52,526),'1,110.7 u',14,MINT,mono)
X=1033
box(X,176,405,150,'A  探索环 · 3 条地面路',[
    '码头 ⇄ 苔林 ⇄ 纸雾 ⇄ 码头',
    '方向均可逆；0 次攻击就能通行。',
    '三段宽 144–148 u，不穿首领区。'],MINT)
box(X,344,405,149,'B  独立斗场 · 原路能退出',[
    '只在标亮的门洞跨 x = 1170。',
    '门内 52 u 不驻首领，残留不出战区。',
    '回到探索时清理本次遭遇；不重复领奖。'],DANGER)
box(X,509,405,122,'C  水帘短支 · 不拦主线',[
    '从纸雾北侧沿岸可走进密室。',
    '拿或不拿四叶草，都可走完整探索环。'],'#9dc4bd')
box(X,647,405,150,'D  此图能验证什么',[
    '世界范围 1,600 × 1,200。',
    '环中轴约 2,916 u；151 u/s → 19.3 s。',
    '此为几何估算，等待真实操作计时。'],GOLD)
txt(X,824,'图中虚线为路径中轴；绿色阴影是走面。',14,DIM)
txt(X,849,'棕红阴影是伤害/特效上限；细线是体积内缩。',14,DIM)
d.line((63,902,1438,902),fill='#486768',width=1)
txt(64,921,'MAP CONTRACT / BOX GARDEN M2',15,MINT,monoBold)
txt(626,921,'共享世界轴：x 向东；y 向南；地面距离用 dy ÷ 0.78',16,DIM)
im.save(ROOT/'qa/world/morning-moss-blueprint.png',optimize=True)
