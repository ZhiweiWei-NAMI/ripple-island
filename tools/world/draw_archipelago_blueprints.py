"""Data-derived static map sheets. Not environments, official art or playtests."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import copy, colorsys, math, json,argparse
p=argparse.ArgumentParser()
p.add_argument('--root',type=Path,default=Path('.'));a=p.parse_args()
q=a.root/'qa/world/design';q.mkdir(parents=True,exist_ok=True)
d=a.root/'src/world/plans'
load=lambda f:json.loads(f.read_text())
plan=load(d/'archipelago.design-index.json')
audit=load(q/'layout-audit.json')
assert audit['status']=='PASS_DESIGN_GEOMETRY_ONLY','audit before rendering'
S=2
CJK='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
BOLD='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
T={}
def ft(n,b=False):
 key=(n,b)
 if key not in T:T[key]=ImageFont.truetype(BOLD if b else CJK,round(n*S),index=2)
 return T[key]
def X(*xy):return tuple(round(i*S) for i in xy)
def rp(xy):return [X(*t) for t in xy]
BG='#0c2933';PAPER='#f7edcf';SUB='#a9c9c6';INK='#163741'
MAIN='#94d1bf';ALT='#729ab8';FLD='#c7ab65';SEC='#b8a0c4';BOSS='#df8b72';SAFE='#c7e1a8'
def label(D,xy,t,size=18,color=PAPER,anchor='lt',bold=False,stroke=0):
 D.text(X(*xy),t,font=ft(size,bold),fill=color,anchor=anchor,stroke_width=round(stroke*S),stroke_fill=BG if color!=INK else PAPER)
def rect(D,bxy,c,r=0,ol=None,w=1):
 if r:D.rounded_rectangle(X(*bxy),radius=r*S,fill=c,outline=ol,width=w*S)
 else:D.rectangle(X(*bxy),fill=c,outline=ol,width=w*S)
def ell(D,xy,rr,color,ol=None,w=1,ys=1):
 x,y=xy;D.ellipse(X(x-rr,y-rr*ys,x+rr,y+rr*ys),fill=color,outline=ol,width=w*S)
def line(D,ps,w,c):
 D.line(rp(ps),fill=c,width=max(1,round(w*S)),joint='curve')
def dashed(D,ps,w,c,period=12,span=7):
 # Parameterized along the polyline, without resetting phases at vertices.
 L=0
 for a,b in zip(ps,ps[1:]):
  x=b[0]-a[0];y=b[1]-a[1];m=math.hypot(x,y)
  if m==0:continue
  t=0
  while t<m:
   k=(L+t)%period
   br=min(m,t+(span-k if k<span else period-k))
   if k<span:line(D,[(a[0]+x*t/m,a[1]+y*t/m),(a[0]+x*br/m,a[1]+y*br/m)],w,c)
   t=max(t+1e-5,br)
  L+=m
def arrow(D,a,b,color,width=12,length=12):
 x,y=b;v=(b[0]-a[0],b[1]-a[1]);n=math.hypot(*v)
 if n<1:return
 u=(v[0]/n,v[1]/n);r=(-u[1],u[0]);b1=(x-u[0]*length+r[0]*width/2,y-u[1]*length+r[1]*width/2);b2=(x-u[0]*length-r[0]*width/2,y-u[1]*length-r[1]*width/2)
 D.polygon(rp([b,b1,b2]),fill=color)
def diamond(D,p,r,color):
 x,y=p;D.polygon(rp([(x-r,y),(x,y-r),(x+r,y),(x,y+r)]),fill=color)
def grid(D,x0,y0,w,h):
 rect(D,(x0,y0,x0+w,y0+h),'#11333e',11,ol='#2f5760')
 for i in range(1,12):
  line(D,[(x0+i*w/12,y0+1),(x0+i*w/12,y0+h-1)],1,'#1c414a')
 for i in range(1,9):
  line(D,[(x0+1,y0+i*h/9),(x0+w-1,y0+i*h/9)],1,'#1c414a')
def pseg(pts):return list(zip(pts,pts[1:]))
def route_set(p):return {frozenset(z) for z in pseg(p)}
names={
'moon-shell':('月贝岛','沙洲与干岩高径'), 'purple-bell-outside':('紫钟岛 · 外岛','石阶到地牢实地门槛'),
'purple-bell-interior':('紫钟岛 · 地牢','钟廊双环与独立钟殿'),'red-maple':('赤枫岛','落叶谷道与红叶亭上道'),
'wind-lantern':('风灯岛','风车村、工坊与峭壁跑道'),'lighthouse':('中心灯塔','观风回路；无首领区')}
labels_short={
'shell-terrace':'贝背拱廊','low-sign':'石阶脚路台','terrace':'古钟西看台','resonance':'共振柱连廊',
'workshop':'寄居蟹工坊','runway':'峭壁跑道','rail':'观风木台','ramp':'灯塔背坡',
'postcard-nook':'漂流瓶与明信片','optional-hunt':'可选练习地','secret':'可选密室'}
def draw_surface(W):
 ow,oh=850,695
 im=Image.new('RGB',X(ow,oh),BG);D=ImageDraw.Draw(im)
 aid=W['id'];M=W['world'];rs=W['regions'];E=W['corridors'];A=audit['mapAudit'][aid]
 n,t=names[aid]
 label(D,(23,17),n,32,bold=True)
 label(D,(25,60),t,16,color=SUB)
 a0,b0=(26,94);gw,gh=(798,508)
 grid(D,a0,b0,gw,gh)
 sc=min((gw-28)/M['width'],(gh-22)/M['height'])
 ox=a0+(gw-M['width']*sc)/2;oy=b0+(gh-M['height']*sc)/2
 def v(p):return (ox+p[0]*sc,oy+p[1]*sc)
 C1=route_set(A['loops']['loopClockwise']['list'])
 C2=route_set(A['loops']['alternateLoop']['list'])
 # Layer 1: corridor transfer sweep; layer 2: known pads.
 def draw_corr(e,w,c):
  P=[v(z) for z in e['points']]
  for (x,y),(u,t) in pseg(P):
   dx,dy=u-x,(t-y)/M['yScale']; mag=math.hypot(dx,dy); nx=-dy/mag*w/2; ny=dx/mag*w/2*M['yScale']
   D.polygon(rp([(x+nx,y+ny),(u+nx,t+ny),(u-nx,t-ny),(x-nx,y-ny)]),fill=c)
  for p in P:ell(D,p,w/2,c,ys=M['yScale'])
 def rcolo(e):
  if e['type']=='arena-spur':return '#55434b',BOSS
  if e['type']=='secret-spur':return '#3d3e54',SEC
  if e['type']=='field-combat-spur':return '#4c4b46',FLD
  if frozenset((e['a'],e['b'])) not in C1:return '#355568',ALT
  return '#31585b',MAIN
 for e in E:draw_corr(e,e['width']*sc,rcolo(e)[0])
 for k,r in rs.items():
  p=v(r['anchor']);z=r['walkPad'];cond=r['classification']
  if z['shape']=='disk':
   color={'landmark':'#31585b','optional-secret':'#4a415a','walk-braid':'#37556a','optional-field-combat':'#59503c'}[cond]
   edge={'landmark':MAIN,'optional-secret':SEC,'walk-braid':ALT,'optional-field-combat':FLD}[cond]
   ell(D,p,z['radius']*sc,color,edge,w=1,ys=M['yScale'])
  else:
   a,b,x,y=z['bounds'];rect(D,(*v((a,b)),*v((x,y))),'#65454a',4,BOSS,2)
 enc=W.get('encounter')
 for e in E:
  color=rcolo(e)[1];P=[v(z) for z in e['points']]
  if e['type'] in ('secret-spur','field-combat-spur'):
   dashed(D,P,2,color,11,6)
  else:line(D,P,2,color)
  # Arrows demonstrate bidirectional walk; do not suggest progression.
  if e['type']=='loop' and len(P)>2:
   u,z=max(pseg(P),key=lambda t:math.dist(*t));m=(.43*u[0]+.57*z[0],.43*u[1]+.57*z[1]);n=(.57*u[0]+.43*z[0],.57*u[1]+.43*z[1]);
   arrow(D,m,n,color,7,8);arrow(D,n,m,color,7,8)
 if enc:
  inset=enc['bodyCenterBounds'];rect(D,(*v(inset[:2]),*v(inset[2:])),None,2,'#af7469',1)
  retreat=enc['safeTerrain']['retreatRect'];rect(D,(*v(retreat[:2]),*v(retreat[2:])), '#7f9668',3,SAFE,2)
  U,Z=map(v,enc['onlyGate']['segment']);line(D,[U,Z],5,SAFE)
  door=enc['onlyGate']['center']
  label(D,(v(door)[0]+8,v(door)[1]+13),'门槛',13,SAFE,stroke=1)
 for k,r in rs.items():
  p=v(r['anchor'])
  col=SEC if r['classification']=='optional-secret' else (FLD if r['classification']=='optional-field-combat' else (BOSS if r['classification']=='encounter' else MAIN))
  ell(D,p,5,col,BG,1)
  name=labels_short.get(k,r['name'])
  if aid=='lighthouse' and k=='postcard-nook':name='漂流瓶与明信片'
  if 'optional-hunt'==k:sz=14
  else:sz=16 if len(name)>7 else 18
  pp=(p[0],p[1]-16-(4 if k=='entrance' else 0))
  label(D,pp,name,sz,PAPER,'mb',bold=r['countsToward24'],stroke=1)
 for k,g in W['pins'].items():
  p=v(g['xy']);kind=g['kind']
  if kind=='dock':
   diamond(D,p,6,'#a6d6ee');label(D,(p[0]-10,p[1]+10),'码头岸锚',12,'#a6d6ee','rt',stroke=1)
  if kind=='walk-portal':
   diamond(D,p,6,'#f5d38e');label(D,(p[0]+10,p[1]+10),'连续走进门槛',12,'#f5d38e',stroke=1)
  if kind=='glide-launch':
   diamond(D,p,6,'#e4dea7');label(D,(p[0]+9,p[1]-15),'起飞锚',12,'#e4dea7',stroke=1)
  if kind=='npc':
   ell(D,p,3,'#ead69a')
 label(D,(34,101),f'{M["width"]} × {M["height"]} u',13,SUB)
 bar0=(area:=34,585);barx=bar0[0]+200*sc
 line(D,[bar0,(barx,585)],1,SUB);line(D,[(bar0[0],580),(bar0[0],590)],1,SUB);line(D,[(barx,580),(barx,590)],1,SUB)
 label(D,(barx+6,578),'200 u',12,SUB)
 label(D,(797,103),'北 ↑',13,SUB,'rt')
 i0=A['loops']['loopClockwise']['idealSec'];i1=A['loops']['alternateLoop']['idealSec']
 de=A['loops']['loopClockwise']['steeringEstimateSec']
 label(D,(26,618),f'主环 {i0:.1f}s · 副环 {i1:.1f}s ｜ 主环含转向估 {de[0]:.1f}–{de[1]:.1f}s（非实测）',17,PAPER,bold=True)
 for k,(color,st) in enumerate([(MAIN,'主步行线'),(ALT,'副线'),(BOSS,'首领侧袋'),(SEC,'可选密室'),(FLD,'可选交手'),(SAFE,'只这一道门／安全点')]):
  xx=27+[0,113,199,308,424,540][k]
  line(D,[(xx,663),(xx+18,663)],3,color)
  label(D,(xx+24,654),st,13,SUB)
 return im.resize((ow,oh),Image.Resampling.LANCZOS)
views=[]
for z in plan['files']:
 W=load(d/z['path']);im=draw_surface(W);views.append(im)
 im.save(q/(W['id']+'.blueprint.png'),optimize=True)
overview=Image.new('RGB',(1770,2185),BG);Do=ImageDraw.Draw(overview)
# Font object uses scale 2; double-image first, then compose using scaled coordinates.
title=Image.new('RGB',X(1770,95),BG);Dh=ImageDraw.Draw(title)
label(Dh,(28,14),'涟漪群岛 · 四外岛与中心地面设计候选',40,bold=True)
label(Dh,(29,68),'晨苔 M2 计 4 间且不在本板重画；这里 20 个正式地标，紫钟室内外分层，首领袋不串入主路。',19,SUB)
overview.paste(title.resize((1770,95),Image.Resampling.LANCZOS),(0,0))
for i,im in enumerate(views):
 overview.paste(im,(20+(i%2)*875,89+(i//2)*695))
overview.save(q/'land-overview.blueprint.png',optimize=True)
# Continuous sea overview. Land hulls and nav line use the same declared scale and origin.
M=load(d/plan['ocean']);oa=audit['oceanAudit']
ow,oh=1470,1200;sea=Image.new('RGB',X(ow,oh),BG);D=ImageDraw.Draw(sea)
label(D,(28,15),'连续海面 · 海图定位与航线骨架',36,bold=True)
label(D,(31,63),'先看岸锚与转向，亮线为可航几何，不代表剧情授权已开放。',18,SUB)
x0,y0=27,102;gw,gh=1417,975;grid(D,x0,y0,gw,gh)
sc=min((gw-42)/M['world']['width'],(gh-18)/M['world']['height'])
ox=x0+(gw-M['world']['width']*sc)/2;oy=y0+(gh-M['world']['height']*sc)/2
v=lambda p:(ox+p[0]*sc,oy+p[1]*sc)
for c in M['channels']:
 P=[v(q) for q in c['points']]
 is_ring=c['role']=='outer-ring'
 color=MAIN if is_ring else ALT
 if is_ring:line(D,P,6,'#284f55');dashed(D,P,2.6,color,16,10)
 else:dashed(D,P,2.2,color,11,6)
 A,B=max(pseg(P),key=lambda p:math.dist(*p));Q=((A[0]+B[0])/2,(A[1]+B[1])/2)
 TA=(.67*A[0]+.33*B[0],.67*A[1]+.33*B[1])
 arrow(D,A,TA,color,11,10);arrow(D,B,Q,color,10,10)
for k,z in M['islands'].items():
 P=[v(q) for q in z['landHull']]
 Do=D;Do.polygon(rp(P),fill=z['color'],outline='#122a30',width=3*S)
 line(D,P+[P[0]],1,'#e6d7a3')
 x,y=v(z['center']);label(D,(x,y-7),z['name'],25,INK,'mm',bold=True)
 a,b=map(v,[z['dock']['shorePivot'],z['dock']['seaPivot']]);line(D,[a,b],3,'#f9d982');ell(D,b,4,'#f0d59c')
 arrow(D,a,b,'#f9d982',9,9)
for g in M['reefCandidates']:
 p=v(g['xy']);ell(D,p,g['radiusGround']*sc,'#4e6966','#8ab5ae',1,ys=.78)
 if g['id']=='moon-offshore-stack':label(D,(p[0]+10,p[1]+6),'月贝孤礁',13,SUB,stroke=1)
e=M['glide']['candidates'][0];P=[v(e['from']['seaPlanXY']),*[v(a) for a in e['rings']],v(e['to']['seaPlanXY'])]
dashed(D,P,2,'#f8d89c',10,5)
for p in P[1:-1]:ell(D,p,9,None,'#f8d89c',2,ys=.75);ell(D,p,2,'#f8d89c')
diamond(D,P[0],6,'#f8d89c');diamond(D,P[-1],6,'#f8d89c')
label(D,(P[0][0]-18,P[0][1]-18),'风灯崖锚',14,'#f8d89c','rt',stroke=1)
label(D,(P[-1][0]+13,P[-1][1]-18),'观风台锚',14,'#f8d89c',stroke=1)
label(D,(x0+15,y0+15),'N ↑  |  局部世界外框 6,400 × 4,800 u',16,SUB)
legend=[(MAIN,'外岛闭合环线（开放顺序未定）'),(ALT,'中心泊位候选线（非五印奖励）'),('#f8d89c','滑翔候选＋气流环'),('#f0d59c','码头海陆锚与泊位方向')]
for i,(color,s) in enumerate(legend):
 xx=31+[0,394,779,1065][i];line(D,[(xx,1110),(xx+22,1110)],3,color);label(D,(xx+29,1101),s,15,PAPER)
sky=oa['outerRing'];gl=oa['glide']
label(D,(30,1144),f'绕外环：中心线 {sky["length"]/1000:.2f} 千地面单位，200 u/s 假设下 {sky["idealSecAt200"]:.1f}s；风灯→观风台候选线 {gl["idealForwardSecAt230"]:.1f}s（230 u/s 假设）。',17,SUB)
sea.resize((ow,oh),Image.Resampling.LANCZOS).save(q/'connected-sea.blueprint.png',optimize=True)
print('Rendered 6 surface plates, one overview and one ocean plate from audited JSON.')
