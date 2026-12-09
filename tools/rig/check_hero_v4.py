"""Confirm V4 fixed calibration and test targeted / held-out cues on separate paths."""
from pathlib import Path
import argparse, json, math, statistics, hashlib
import numpy as np
from PIL import Image

P=argparse.ArgumentParser(description=__doc__)
P.add_argument('--root',type=Path,default=Path.cwd())
P.add_argument('--v3-root',type=Path,required=True)
P.add_argument('--dock-reference',type=Path,required=True)
A=P.parse_args()
r=A.root;v3=A.v3_root
qa=r/'qa/rig'
def read(p):return json.loads(p.read_text())
fit=read(qa/'fit-registration-audit.json')['clips']
prev=read(v3/'qa/rig/fit-registration-audit.json')['clips']
raw=read(r/'build/hero-frames/raw-anchors.json')
before=read(v3/'build/hero-frames/raw-anchors.json')
lock=(r/'tools/rig/plate-fit-lock.json').read_bytes()
proto=read(r/'tools/rig/hero-fit-v4-protocol.json')
assert lock==(v3/'tools/rig/plate-fit-lock.json').read_bytes()
assert hashlib.sha256(lock).hexdigest()==proto['priorScaleLock']
for k in ('turn','arena'):
 assert fit[k]['calibration']==prev[k]['calibration']
 assert [f['candidate']['ground'] for f in fit[k]['frames']]==[f['candidate']['ground'] for f in prev[k]['frames']]
assert raw['elevationDeg']==before['elevationDeg'] and raw['size']==before['size'] and raw['orthoScale']==before['orthoScale']
h=[]
for q,v in zip(raw['arena'],before['arena']):
 a=q['worldSoles'];b=v['worldSoles']
 for k in a:
  h.append((q['frame'],k,abs(a[k][2]-b[k][2])))
heightmax=max(h,key=lambda q:q[-1])
assert heightmax[-1]<=.001,heightmax
strideprev=prev['arena']['frames'][22]['candidate'];stridenew=fit['arena']['frames'][22]['candidate']
strideError=max(abs(u-v) for a,b in zip(strideprev['soles'],stridenew['soles']) for u,v in zip(a,b))
assert strideError<=.02,strideError
kneeskeep=max(math.dist(strideprev['joints']['shin.'+side],stridenew['joints']['shin.'+side]) for side in ('L','R'))
assert kneeskeep<=.02,kneeskeep

def pix_limb(data,rawdir,rows,i,y,kind,scene):
 D=data['frames'][i]
 row=rows[scene][i]; g=D['candidate']['ground']; p=row['anchors']['root.GROUND']; m=data['calibration']['scaleGifPxPerRenderPx']
 img=np.asarray(Image.open(rawdir/row['file']).convert('RGBA'),dtype=np.int16)
 yy=int(round(p[1]+(y-g[1])/m))
 if yy<0 or yy>=img.shape[0]:return None
 R,G,B,ap=img[yy].transpose()
 sel=((R-G>12)&(G-B>8)&(R-B>37)) if kind=='cape' else (G-R>12)&(B-R>10)&(G>=28)&(G-B<28)
 idx=np.where(sel&(ap>96))[0]
 if len(idx)==0:return None
 return round(float(g[0]+((min(idx) if kind=='cape' else max(idx))-p[0])*m),3)

def mark_source(im,y,kind,window):
 lo,hi=window;i=np.asarray(im.crop((lo,y-1,hi,y+2)),dtype=np.int16)
 pts=[]
 for ln in i:
  r,g,b=ln.transpose()
  if kind=='hood':a=np.where((g-r>12)&(b-r>10)&(g<195)&(r<.79*g)&(g-b<28))[0]
  else:a=np.where((r-g>16)&(g-b>32)&(r-b>80)&(g<181)&(r>88))[0]
  if len(a)<3:continue
  last=max(a) if kind=='hood' else min(a)
  if last==0 or last==hi-lo-1:continue
  pts.append(lo+last)
 return round(float(statistics.median(pts)),2) if len(pts)>=2 else None

def d(A,B):return math.dist(A,B) if isinstance(A,list) else abs(A-B)
def res(source,b,a):
 e1=d(source,b) if b is not None and source is not None else None
 e2=d(source,a) if a is not None and source is not None else None
 return {'sourcePx':source,'v3Px':b,'v4Px':a,'v3ErrorPx':round(e1,3) if e1 is not None else None,'v4ErrorPx':round(e2,3) if e2 is not None else None,
         'deltaErrorPx':round(e2-e1,3) if e1 is not None and e2 is not None else None}

def pattern(knee,ref,c):
 if knee.startswith('knee'):
  J=[ref['joints'][x] for x in ('shin.L','shin.R')]
  return (min if knee.endswith('left') else max)(J,key=lambda x:x[0])
 s=ref['joints']['forearm.R'];t=ref['joints']['hand.R']
 v=[t[i]-s[i] for i in (0,1)]
 u=max(0,min(1,sum((c[i]-s[i])*v[i] for i in (0,1))/max(.001,v[0]**2+v[1]**2)))
 return [round(s[i]+u*v[i],3) for i in (0,1)]

rd0=v3/'build/hero-frames';rd1=r/'build/hero-frames'
def targ_dock(i,y,kind,h,c):
 return {'frame':i,'kind':kind,'confidence':c, 'scanY':y,
         **res(h,pix_limb(prev['turn'],rd0,before,i,y,kind,'turn'),
                 pix_limb(fit['turn'],rd1,raw,i,y,kind,'turn'))}
def targ_arena(i,kind,h,c):
 return {'frame':i,'kind':kind,'confidence':c,
         **res(h,pattern(kind,prev['arena']['frames'][i]['candidate'],h),
                 pattern(kind,fit['arena']['frames'][i]['candidate'],h))}
target=[
 targ_dock(12,258,'cape',327,'B'),targ_dock(16,223,'hood',375,'B'),
 targ_arena(27,'knee-left',[328,244],'C'),targ_arena(29,'knee-right',[374,250],'B')
]
hoodsrc=Image.open(A.dock_reference)
blind=[]
for p in proto['independentChecks']['dockBlindNumeric']:
 i,y,kind,c=[p[x] for x in ('frame','scanY','kind','confidence')]
 hoodsrc.seek(i)
 mark=mark_source(hoodsrc.convert('RGB'),y,kind,p['window'])
 z=targ_dock(i,y,kind,mark,c)
 z['mode']='pre-declared fixed source color sampling'
 if mark is None:z['confidence']='D';z['reason']='color boundary ambiguous or touches predetermined window; no score'
 blind.append(z)
for p in proto['independentChecks']['arenaBlindNumeric']:
 i,kind,c,h=[p[x] for x in ('frame','kind','confidence','sourceXY')]
 if p.get('sameAsV3Fit'):continue
 blind.append(targ_arena(i,kind,h,c))
metrics=[x for x in blind if x['confidence'] in ('A','B') and x['deltaErrorPx'] is not None]
def med(k):return round(statistics.median(d[k] for d in metrics),3) if metrics else None

def around(stage, label):
 v=[]
 for i in range(24,30):
  f=stage['arena']['frames'][i]
  o=f['candidate']['ground']; q=f['candidate']['joints'][label]
  v.append([e-g for e,g in zip(q,o)])
 return [round(math.dist(u,w),3) for u,w in zip(v,v[1:])]
motion={}
for b in ['shin.L','shin.R','upper_arm.L','upper_arm.R']:
 x,y=around(prev,b),around(fit,b)
 motion[b]={'transitionsF24ToF29BeforePx':x,'transitionsF24ToF29AfterPx':y,'beforePeakPx':max(x),'afterPeakPx':max(y)}
report={'version':'hero-fit-v4','status':'HOLD', 'sameScaleAndRoute':True, 'shoePreserveAll30':True, 'maxSoleHeightDeltaWorld':heightmax[-1],
        'f22UnchangedShoePx':strideError,'f22UnchangedShinPx':kneeskeep,
        'fitCuesNotValidation':target,'heldOutCues':blind,
        'heldOutAorBStats':{'count':len(metrics),'v3MedianErrPx':med('v3ErrorPx'),'v4MedianErrPx':med('v4ErrorPx'),'improved':sum(r['deltaErrorPx']<0 for r in metrics),'worsened':sum(r['deltaErrorPx']>0 for r in metrics)},
        'relativeMotionContinuity':motion,
        'scopeNotes':['C is low-confidence contact/silhouette; do not pool C or D as acceptance points.',
                      'C/D is not precise sword trace; the original weapon/flash is not used in pose solve.',
                      'Sources remain private. All rescaling/camera/crop locks match V3. No original color plate baked into actor atlas.']}
(qa/'hero-fit-v4-assessment.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:report[k] for k in ('status','maxSoleHeightDeltaWorld','f22UnchangedShoePx','f22UnchangedShinPx','fitCuesNotValidation','heldOutAorBStats','relativeMotionContinuity')},indent=2))
