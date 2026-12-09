"""Same-plate rigid registration of the independently authored rig.

Source GIF inputs are local-only. Exported public JSON has measured landmark
estimates and residuals, never reference pixels. The optional panel output is
strictly private. All 60 GIF samples keep native image scale, one scalar per
clip for independent geometry, and only a declared route translation in arena.
"""
from pathlib import Path
import argparse, hashlib, json, math, statistics
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw, ImageFont
from arena_pose import GROUND

P=argparse.ArgumentParser()
P.add_argument('--root',type=Path,default=Path.cwd())
P.add_argument('--dock-reference',type=Path,required=True)
P.add_argument('--arena-reference',type=Path,required=True)
P.add_argument('--baseline-frames',type=Path)
P.add_argument('--out',type=Path)
P.add_argument('--manual-only',action='store_true')
P.add_argument('--lock',type=Path,help='Read existing one-transform-per-clip file; no refitting')
A=P.parse_args()
ROOT=A.root.resolve();PNG=ROOT/'build'/'hero-frames';OUT=A.out
if OUT:OUT.mkdir(parents=True,exist_ok=True)
F=ImageFont.load_default(size=13);BIG=ImageFont.load_default(size=18);MIN=ImageFont.load_default(size=11)

# Near/opaque hood centres to disambiguate the F09/10 double silhouette.
# Approximate coarse pixel labels, not subpixel inferred camera parameters.
ARENA_SEED=[
 (148,175),(148,175),(148,175),(146,176),(148,175),(150,174),(145,175),(147,175),(150,178),
 (410,243),(443,241),(512,231),(534,233),(552,222),(555,210),(541,204),(528,206),(507,205),
 (464,206),(441,205),(421,206),(405,205),(375,207),(350,207),(342,207),(330,209),(337,212),(352,209),(351,213),(352,208)
]
# Coarse visible native image landmarks, triplets for near and far that are
# not blocked. Null means not verifiable, and never converted into a pass.
DOCK_FEET=[[(368,293),(381,286)] for _ in range(30)]
for i in [12,13,14,15,16,17]:
 DOCK_FEET[i]=[(370,293),(380,285)]
DOCK_HANDS={0:(392,264),4:(391,264),7:(392,267),9:(392,265),12:(392,263),13:(393,265),
            14:(394,266),15:(395,268),16:(395,269),18:(394,265),23:(392,266),28:(393,266),29:(393,266)}
# Visible, interpreted left/right limb contacts in image, not bone ground truth.
ARENA_FEET=[
 [(136,234),(168,226)],[(136,234),(168,226)],[(136,234),(168,226)],[(134,235),(167,225)],
 [(133,235),(166,226)],[(133,234),(165,224)],[(134,233),(164,224)],[(136,234),(167,227)],
 [(136,234),(162,228)],[None,(396,274)],[None,(429,275)],[None,(476,278)],
 [None,(506,279)],[None,(546,279)],[None,(543,280)],[(535,280),None],
 [(511,267),(537,275)],[(505,267),(537,275)],[None,(482,268)],
 [(465,264),(494,257)],[(442,261),None],[(427,256),None],[(395,253),(437,257)],
 [(362,254),None],[(349,259),(383,264)],[(326,260),(352,265)],
 [None,None],[(333,260),(366,268)],[(332,270),None],[(324,271),(378,259)]
]
ARENA_SWORD={
 0:((132,210),(163,231)),1:((132,210),(163,231)),2:((131,210),(162,231)),3:((128,211),(160,231)),
 4:((129,212),(162,232)),5:((129,211),(161,231)),6:((130,211),(161,230)),7:((130,211),(162,230)),
 8:((133,209),(163,231)),9:((400,264),(440,272)),10:((435,262),(472,275)),
 11:((482,260),(526,283)),12:((511,263),(553,288)),13:((539,259),(573,280)),
 14:((553,250),(583,265)),15:((553,251),(586,261)),16:((549,252),(573,256)),
 17:((540,250),(554,250))
}

def all_frames(path):
 im=Image.open(path);assert (im.n_frames,im.size)==(30,(640,360)),(path,im.n_frames,im.size)
 a=[]
 for t in range(30):
  im.seek(t);assert im.info.get('duration')==100
  a.append(im.convert('RGB'))
 return a

def hood(im,seed,clip):
 # Seek a dark blue paper hood near a manual centre. Reject bright cyan trails
 # and water, dark wood or floor and gaps. Bounding is color-defined visible
 # area, not automatic shape completion or guesstimation of hidden face.
 cx,cy=seed;x0=max(0,cx-(30 if clip=='turn' else 19));x1=min(640,cx+(25 if clip=='turn' else 22))
 y0=max(0,cy-(25 if clip=='turn' else 17));y1=min(360,cy+(22 if clip=='turn' else 15))
 mat=np.asarray(im.crop((x0,y0,x1,y1)),dtype=np.int16)
 r,g,b=mat.transpose(2,0,1)
 tested=(g-r>=10)&(b-r>=10)&(g>=34)&(g<=(195 if clip=='turn' else 150))&(r<=(156 if clip=='turn' else 100))&(b>=g-22)&(r<g*.79)
 types,n=ndimage.label(tested,structure=np.ones((3,3)))
 best=None
 for k in range(1,n+1):
  ys,xs=np.where(types==k)
  npx=len(xs)
  if npx<14:continue
  dx=np.abs(xs-(cx-x0));dy=np.abs(ys-(cy-y0))
  ds=(dx**2+dy**2).min()**.5
  if ds>15:continue
  area=npx/(1+ds*.22)
  if best is None or area>best[0]:best=(area,ys,xs)
 if best is None:return None
 _,ys,xs=best
 # Tiny peripheral dots from quantization are not subpixel camera observations.
 return [int(x0+xs.min()),int(y0+ys.min()),int(x0+xs.max()+1),int(y0+ys.max()+1)]

def reference_rows(clip,fs):
 rows=[]
 for i,im in enumerate(fs):
  seed=(370,218) if clip=='turn' else ARENA_SEED[i]
  b=hood(im,seed,clip)
  flags=[]
  if clip=='arena':
   if i in (9,10,11,12,13,14,15,18,19,20,21,22,23,24,25):
    flags.append('ghost/overlap: covered second limb/contact inconclusive')
   if i>=26:
    flags.append('attack arc / white flash: wrist and blade not target truth')
   feet=ARENA_FEET[i]; sword=ARENA_SWORD.get(i)
   contact=list(GROUND[i])
   if b is None or i>=26:flags.append('hood near flash or hard edge: noisy color boundary')
  else:
   feet=DOCK_FEET[i]
   sword=None
   contact=[369,289]
   flags.append('near arm / shoulders under cloak not target truth')
  if any(p is None for p in feet):flags.append('visible feet incomplete')
  if b is None:flags.append('no confident hood color component')
  rows.append({'frame':i,'sourceHoodVisibleBBoxPx':b,'sourceHoodPickSeedPx':seed,'visibleSolesPx':feet,
               'visibleSwordGripTipPx':sword,'sourceDockWristPx':DOCK_HANDS.get(i) if clip=='turn' else None,
               'declaredRouteGroundProxyPx':contact,'unjudged':flags})
 return rows

def center(b):return [(b[0]+b[2])/2,(b[1]+b[3])/2]
def dist(a,b):return math.dist(a,b)
def colour_body(im,k):
    # Baseline has no model feature geometry record. Choose a dark teal upper
    # silhouette component from the candidate raster, not from GIF.
    a=np.asarray(im.convert('RGBA'),dtype=np.int16)
    rgba=a.transpose(2,0,1);r,g,b,alpha=rgba
    y,x=np.where(alpha>25)
    if not len(y):return None
    rough=(alpha>25)&(g-r>12)&(b-r>12)
    rough[np.arange(a.shape[0])>y.min()+26,:]=False
    t,n=ndimage.label(rough,structure=np.ones((3,3)))
    if n==0:return None
    ch=1+np.argmax(np.bincount(t.ravel())[1:])
    ys,xs=np.where(t==ch)
    return list(map(int,[xs.min(),ys.min(),xs.max()+1,ys.max()+1]))
def clip_scale(rows,raw,clip):
 # Robust one-constant solve from a declared subset. Remaining frames
 # only evaluate that transform. One translation per clip is registered by
 # paired static boot, not by an independent per-frame crop.
 anchors=[0,4,7,21,23] if clip=='turn' else [0,2,5,7,16,17]
 ratios=[];dx=[];dy=[]
 for i in anchors:
  u=rows[i];v=raw[i];b=u['sourceHoodVisibleBBoxPx']
  if not b:continue
  target=max((p for p in u['visibleSolesPx'] if p),key=lambda p:p[1])
  candidate=max((v['anchors'][x] for x in ('anchor.sole.L','anchor.sole.R')),key=lambda p:p[1])
  hb=v['features']['Hood • open sculpted wrap']['bbox']
  native=target[1]-b[1]; rendered=candidate[1]-hb[1]
  if native>=18 and rendered>=30:ratios.append(native/rendered)
 assert len(ratios)>=4,(clip,ratios)
 s=statistics.median(ratios)
 for i in anchors:
  u=rows[i];v=raw[i]
  foot=max((p for p in u['visibleSolesPx'] if p),key=lambda p:p[1])
  foot_model=max((v['anchors'][x] for x in ('anchor.sole.L','anchor.sole.R')),key=lambda p:p[1])
  route=u['declaredRouteGroundProxyPx'];anchor=v['anchors']['root.GROUND']
  dx.append(foot[0]-route[0]-s*(foot_model[0]-anchor[0]))
  dy.append(foot[1]-route[1]-s*(foot_model[1]-anchor[1]))
 return {'scaleGifPxPerRenderPx':round(s,8),'renderPxToGifOffset':[round(statistics.median(dx),4),round(statistics.median(dy),4)],
         'calibrationFrames':anchors,'nativeSizePx':[640,360],
         'scaleSamples':[round(k,5) for k in ratios],
         'semanticAccuracy':'manual nearest sole + visible color hood top; unknown original intrinsics/focal length', 'notPerFrameZoom':True}

def place(p,anchor,centre,s):
 return [round(centre[i]+(p[i]-anchor[i])*s,3) for i in (0,1)]
def box_place(box,anchor,centre,s):
 return place(box[:2],anchor,centre,s)+place(box[2:],anchor,centre,s)
def fpre(clip,raw,r,cal):
 s=cal['scaleGifPxPerRenderPx']; o=cal['renderPxToGifOffset']; route=r['declaredRouteGroundProxyPx']
 c=[o[0]+route[0],o[1]+route[1]]
 g=raw['anchors']['root.GROUND'];fa=raw['features']
 h=box_place(fa['Hood • open sculpted wrap']['bbox'],g,c,s)
 cape=box_place(fa['Cape • six-lift hand-cut paper broadcloth']['bbox'],g,c,s)
 hand=place(fa['Joint markers']['hand.L'],g,c,s)
 soles=sorted([place(raw['anchors'][k],g,c,s) for k in ('anchor.sole.L','anchor.sole.R')],key=lambda p:p[0])
 js={k:place(v,g,c,s) for k,v in fa['Joint markers'].items()}
 return dict(ground=c,hood=h,cape=cape,dockFarWrist=hand,soles=soles,joints=js,
             bladeBBox=box_place(fa['Blade • moon-card practice sword']['bbox'],g,c,s) if 'Blade • moon-card practice sword' in fa else None)

frames={k:all_frames(p) for k,p in [('turn',A.dock_reference),('arena',A.arena_reference)]}
refs={k:reference_rows(k,f) for k,f in frames.items()}
if A.manual_only:
 (OUT/'source-landmarks.json').write_text(json.dumps(refs,indent=2)+'\n')
 for clip,fs in frames.items():
  pack=Image.new('RGB',(5*154,6*135),'#263f3e'); d=ImageDraw.Draw(pack)
  for i,(im,r) in enumerate(zip(fs,refs[clip])):
   x,y=r['sourceHoodPickSeedPx']; box=(x-37,y-27,x+40,y+38)
   c=im.crop(box).resize((154,130)); xx=i%5*154;yy=i//5*135
   pack.paste(c,(xx,yy))
   if (h:=r['sourceHoodVisibleBBoxPx']):
    d.rectangle(tuple((v-box[j%2])*2+(xx if j%2==0 else yy) for j,v in enumerate(h)),outline='#ffffac',width=1)
   d.text((xx+1,yy+1),f'F{i}',font=MIN,fill='#ffffac',stroke_width=1,stroke_fill='#152d31')
  pack.save(OUT/(clip+'-source-hood-picks.webp'),quality=90)
 raise SystemExit(0)

raw=json.loads((PNG/'raw-anchors.json').read_text())
base=Path(A.baseline_frames).resolve() if A.baseline_frames else None
old=json.loads((base/'raw-anchors.json').read_text()) if base else None
report={'schema':'ripple.hero-private-source-fit.v2','scope':'source-local landmark measurement, visual threshold fails all mismatches',
        'state':'VISUAL FAIL / WIP','notes':['Orthographic camera kept fixed at authored 32.97 degree elevation.',
        'Native source 640x360, no optical flow, per-frame similarity or ref pixels used in output asset.',
        'Hood source box is a thresholded visible color component, not closed contour truth; expect ~2px dock / 4px arena noise.',
        'Near/far anatomy estimates cannot establish exact original 3-D positions.',
        'Left/right source landmarks sorted along screen, match only when both seen. Masked positions are null.'],
        'clips':{}}
fit={}
locked=json.loads(A.lock.read_text()) if A.lock else None
for clip in ('turn','arena'):
 rc=refs[clip];rg=raw[clip];cal=locked[clip] if locked else clip_scale(rc,rg,clip)
 complete=[]
 for i,(src,row) in enumerate(zip(rc,rg)):
  est=fpre(clip,row,src,cal)
  h=src['sourceHoodVisibleBBoxPx'];hz=est['hood']
  sh=sorted([p for p in src['visibleSolesPx'] if p], key=lambda p:p[0])
  src['candidate']=est
  src['poseResidual']={
    'hoodCenterDistancePx':round(dist(center(h),center(hz)),3) if h else None,
    'hoodTopSignedPx':round(hz[1]-h[1],3) if h else None,
    'bothVisibleSolesMeanDistancePx':round(statistics.mean(dist(u,v) for u,v in zip(sh,est['soles'])),3) if len(sh)==2 else None,
    'farWristDistancePx':round(dist(src['sourceDockWristPx'],est['dockFarWrist']),3) if src['sourceDockWristPx'] else None,
    'candidateHeadYawDeg':row['headYawDeg']
  }
  src['shapeResidual']={
    'hoodVisibleWidthDeltaPx':round((hz[2]-hz[0])-(h[2]-h[0]),3) if h else None,
    'hoodVisibleHeightDeltaPx':round((hz[3]-hz[1])-(h[3]-h[1]),3) if h else None,
    'interpretation':'projected whole skinned hood bounding vs measured teal visible portion only, not strict closed shape diff'
  }
  if clip=='arena':src['authoredIKResidualWU']=row['motion']['ikResidualWU']
  if old:
   br=old[clip][i]; b=colour_body(Image.open(base/br['file']),clip)
   if b:
    so=cal['scaleGifPxPerRenderPx'] * raw['size']/old['size'] * old['orthoScale']/raw['orthoScale']
    bp=box_place(b,br['anchors']['root.GROUND'],est['ground'],so)
    src['baselineSameStage']={'hoodRasterVisibleBBoxPx':bp,'headYawDeg':br['headYawDeg'],
                             'hoodTopSignedPx':round(bp[1]-h[1],3) if h else None,
                             'measureWarning':'baseline is rendered teal pixels; current is mesh projection, apples-to-oranges for width'}
  complete.append(src)
 fit[clip]=cal
 report['clips'][clip]={'calibration':cal,'frames':complete}
 
 if OUT:
  ncol,nrow=5,2
  bsize=136 if clip=='turn' else 112
  enlarge=1.48  # Both source and candidate, all in native plate-pixel units.
  cardw=round(bsize*enlarge)*2+16; cardh=round(bsize*enlarge)+58
  for st in (0,10,20):
   panel=Image.new('RGB',(ncol*cardw+24,77+nrow*cardh),'#163235')
   dd=ImageDraw.Draw(panel)
   dd.text((13,12),f'{clip.upper()}  F{st:02d}–F{st+9:02d} / PRIVATE / FIXED PLATE REGISTRATION',font=BIG,fill='#ffdf9e')
   dd.text((13,37),f'Left: exact source crop. Right: original rig. Native pixels enlarged {enlarge:.2f}x both panels. One clip scale {cal["scaleGifPxPerRenderPx"]:.5f}; no per-frame scaling.',
           font=F,fill='#bbd2c0')
   dd.text((13,55),'YELLOW hood sample • pale dots visible source sole estimates • green proposed soles • view pair is not a pass.',
           font=MIN,fill='#bbd2c0')
   for i in range(st,st+10):
    rr=complete[i]; vv=rg[i];ee=rr['candidate'];s=cal['scaleGifPxPerRenderPx']
    cx,cy=rr['declaredRouteGroundProxyPx']
    if clip=='turn':box=(cx-65,cy-107,cx-65+bsize,cy-107+bsize)
    else:box=(cx-56,cy-83,cx-56+bsize,cy-83+bsize)
    g=vv['anchors']['root.GROUND']; px=ee['ground'][0]-s*g[0];py=ee['ground'][1]-s*g[1]
    sprite=Image.open(PNG/vv['file']).convert('RGBA'); bs=round(bsize*enlarge)
    lft=frames[clip][i].crop(box).resize((bs,bs),Image.Resampling.NEAREST)
    rgt=Image.new('RGB',(bs,bs),'#d4b58a')
    rs=s*enlarge
    gr=sprite.resize((round(sprite.width*rs),round(sprite.height*rs)),Image.Resampling.LANCZOS)
    rgt.paste(gr,(round((px-box[0])*enlarge),round((py-box[1])*enlarge)),gr)
    def coord(v):return [(v[i]-box[i])*enlarge for i in (0,1)]
    def rect(bb):return coord(bb[:2])+coord(bb[2:])
    ld=ImageDraw.Draw(lft);rd=ImageDraw.Draw(rgt)
    if h:=rr['sourceHoodVisibleBBoxPx']:ld.rectangle(rect(h),outline='#ffeb94')
    rd.rectangle(rect(ee['hood']),outline='#316258')
    for pts,d,color in ((rr['visibleSolesPx'],ld,'#fff9ce'),(ee['soles'],rd,'#285b4c')):
     for v in pts:
      if v:
       x,y=coord(v);d.ellipse((x-2,y-2,x+2,y+2),fill=color)
    xl=12+((i-st)%5)*cardw; yl=79+((i-st)//5)*cardh
    panel.paste(lft,(xl,yl+23));panel.paste(rgt,(xl+bs+5,yl+23))
    desc=f'F{i:02d}  {i/10:.1f} s'
    heading=rr['poseResidual'];h=heading['hoodCenterDistancePx'];foot=heading['bothVisibleSolesMeanDistancePx']; yaw=heading['candidateHeadYawDeg']
    dd.text((xl,yl+2),desc+'   |   VISUAL GAPS REMAIN',font=F,fill='#ffd293')
    dd.text((xl,yl+bs+27),f'hood center {h} px; sole mean {foot} px; yaw {yaw:.0f}°',font=MIN,fill='#cde0ce')
    if clip=='arena' and (i in (9,10,11,12,13,14,15,18,19,20,21,22,23,24,25) or i>=26):
     dd.text((xl,yl+bs+41),'Do not infer masked wrist/toe from this pair.',font=MIN,fill='#f2c7a9')
   panel.save(OUT/f'{clip}-calibrated-F{st:02d}-{st+9:02d}.webp',quality=93,method=4)
Q=ROOT/'qa/rig';Q.mkdir(parents=True,exist_ok=True)
(Q/'fit-registration-audit.json').write_text(json.dumps(report,indent=2)+'\n')
(Q/'plate-calibration.json').write_text(json.dumps(fit,indent=2)+'\n')
for clip,cu in report['clips'].items():
 w=cu['frames'];pf=[r['poseResidual']['hoodCenterDistancePx'] for r in w if r['poseResidual']['hoodCenterDistancePx'] is not None]
 lf=[r['poseResidual']['bothVisibleSolesMeanDistancePx'] for r in w if r['poseResidual']['bothVisibleSolesMeanDistancePx'] is not None]
 print(f'{clip} scale {cu["calibration"]["scaleGifPxPerRenderPx"]:.5f}; hood residual median {statistics.median(pf):.2f} px ({len(pf)}); both visible sole median {statistics.median(lf):.2f} px ({len(lf)})')
