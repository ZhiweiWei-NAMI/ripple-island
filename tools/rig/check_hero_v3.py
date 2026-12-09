"""Fail-closed report of score changes on fitted and predeclared held-out cues.
No source pixels are required here. This assessor consumes frozen numerical
annotations, two independent renders and their registration ledgers.
"""
import argparse,json,math,statistics
from pathlib import Path
import numpy as np
from PIL import Image
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--v2-root',type=Path,required=True)
p.add_argument('--v2-world',type=Path,required=True)
p.add_argument('--v3-world',type=Path,required=True)
a=p.parse_args()
root=a.root;qa=root/'qa/rig';raw3=root/'build/hero-frames'
v2=a.v2_root;raw2=v2/'build/hero-frames'
prog=json.loads((root/'tools/rig/hero-fit-v3-protocol.json').read_text())
p2=json.loads((v2/'qa/rig/fit-registration-audit.json').read_text())['clips']
p3=json.loads((root/'qa/rig/fit-registration-audit.json').read_text())['clips']
f2=json.loads((raw2/'raw-anchors.json').read_text());f3=json.loads((raw3/'raw-anchors.json').read_text())
assert (v2/'tools/rig/plate-fit-lock.json').read_bytes()==(root/'tools/rig/plate-fit-lock.json').read_bytes()
for k in ('turn','arena'):
 assert p2[k]['calibration']==p3[k]['calibration']
 assert len(p2[k]['frames'])==len(p3[k]['frames'])==30
 assert [r['candidate']['ground'] for r in p2[k]['frames']]==[r['candidate']['ground'] for r in p3[k]['frames']]
assert f2['elevationDeg']==f3['elevationDeg'] and f2['size']==f3['size']

def hit(kind,ys,data,cal,raw,imgpath):
 g=data['candidate']['ground'];pivot=raw['anchors']['root.GROUND'];s=cal['scaleGifPxPerRenderPx']
 rgb=np.asarray(Image.open(imgpath/raw['file']).convert('RGBA'),dtype=np.int16)
 y=int(round(pivot[1]+(ys-g[1])/s))
 if not 0<=y<rgb.shape[0]:return None
 R,G,B,A=rgb[y].transpose((1,0));alph=A>96
 if kind=='cape-left-extreme':
  mat=(R-G>12)&(G-B>8)&(R-B>37)
 elif kind.startswith('hood-teal'):
  mat=(G-R>12)&(B-R>10)&(G>=28)&(G-B<28)
 else:raise Exception(kind)
 idx=np.nonzero(mat&alph)[0]
 if not len(idx):return None
 sx=(max(idx) if 'right' in kind else min(idx))
 return round(g[0]+(sx-pivot[0])*s,3)

def dotposes(kind,cand):
 if kind=='visible-rear-tip':return max(cand['soles'],key=lambda x:x[0])
 jj=[cand['joints'][f'shin.{k}'] for k in ('L','R')]
 if kind=='visible-left-knee':return min(jj,key=lambda x:x[0])
 if kind=='visible-right-knee':return max(jj,key=lambda x:x[0])
 raise Exception(kind)

def scor(held,clip):
 f=held['frame'];nm=held['landmark'];vs=[];err=[]
 se='sourceXY' if 'sourceXY' in held else 'sourcePx'
 source=held[se]
 for rr,pos,loc in ((f2,p2,raw2),(f3,p3,raw3)):
  rec=pos[clip]['frames'][f]
  if 'scanY' in held:x=hit(nm,held['scanY'],rec,pos[clip]['calibration'],rr[clip][f],loc)
  else:x=dotposes(nm,rec['candidate'])
  vs.append(x)
  err.append(round((math.dist(x,source) if isinstance(x,list) else abs(x-source)),3) if x is not None else None)
 return {**held,'v2':vs[0],'v3':vs[1],'v2AbsErrorPx':err[0],'v3AbsErrorPx':err[1],
         'v3MinusV2AbsErrorPx':round(err[1]-err[0],3) if None not in err else None}
hold={k:[scor(x,k) for x in rows] for k,rows in prog['holdout'].items()}
w2=json.loads(a.v2_world.read_text());w3=json.loads(a.v3_world.read_text())
deg=math.radians(f3['elevationDeg'])
sc=p3['arena']['calibration']['scaleGifPxPerRenderPx']*f3['size']/f3['orthoScale']
zstage=[]
for i in range(14,18):
 b=w2[i];n=w3[i];bo=b['visibleHighestProjectionHoodVertexWorld'];ne=n['visibleHighestProjectionHoodVertexWorld']
 hip=n['bones']['hips.YAW'][2]-b['bones']['hips.YAW'][2]
 full=ne[2]-bo[2];dy=ne[1]-bo[1]
 zstage.append({'frame':i,'sameGroundWorldOrigin':b['bones']['root.GROUND']==n['bones']['root.GROUND'],
                'v2TopSignedPlatePx':p2['arena']['frames'][i]['poseResidual']['hoodTopSignedPx'],
                'v3TopSignedPlatePx':p3['arena']['frames'][i]['poseResidual']['hoodTopSignedPx'],
                'totalPredictedProjectionChangePx':round(-sc*(math.cos(deg)*full+math.sin(deg)*dy),3),
                'dueToPelvisHeightPx':round(-sc*math.cos(deg)*hip,3),
                'dueToUpperBodyAndHoodHeightPx':round(-sc*math.cos(deg)*(full-hip),3),
                'dueToDepthProjectionPx':round(-sc*math.sin(deg)*dy,3),
                'headPivotShiftZWorld':round(n['bones']['head.LOOK'][2]-b['bones']['head.LOOK'][2],5),
                'pelvisShiftZWorld':round(hip,5)})
targets=prog['fitAnchorsV3']['arenaF22']
x22=[targets['nearSoleTargetPx'],targets['rearSoleTargetPx']]
def stride(m):
 pts=m['arena']['frames'][22]['candidate']['soles']
 return {
 'soleCentersPx':pts,'xStridePx':round(pts[1][0]-pts[0][0],3),
 'newSourceAnchorMeanErrPx':round(statistics.mean(math.dist(u,v) for u,v in zip(pts,x22)),3),
 'newSourceAnchorErrsPx':[round(math.dist(u,v),3) for u,v in zip(pts,x22)]
 }
target=prog['fitAnchorsV3']['arenaF28']['exposedRightForearmTargetPx']
def react(m):
 j=m['arena']['frames'][28]['candidate']['joints']; A=j['forearm.R']; B=j['hand.R']
 v=[B[i]-A[i] for i in (0,1)]
 t=max(0,min(1,sum((target[i]-A[i])*v[i] for i in (0,1))/max(.001,sum(x*x for x in v))))
 near=[round(A[i]+t*v[i],3) for i in (0,1)]
 return {'elbowPx':A,'wristPx':B,'nearestForearmPointPx':near,'nearProjectedForearmDistPx':round(math.dist(near,target),3)}
def heldstats(ar):
 return {p:{'available':len(values:=[r[f'{p}AbsErrorPx'] for r in ar if r[f'{p}AbsErrorPx'] is not None]),
                 'medianAbsoluteErrorPx':round(statistics.median(values),3) if values else None}
         for p in ('v2','v3')}
report={'result':'FULL VISUAL HOLD / NOT PASSED', 'scaleLockAndRoutePreserved':True,
        'scope':'fitted/cue points and held-out annotation checks separated',
        'heldoutFromProtocol':prog['interpretation'],
        'heldOutByClip':hold,'heldOutStats':{k:heldstats(x) for k,x in hold.items()},
        'fitCuesNotValidation':{'uncoilArenaF14to17':zstage,
           'arenaF22VisibleStride':{'sourceXStrideEstimatePx':58,'v2':stride(p2),'v3':stride(p3)},
           'arenaF28ForearmVisible': {'referenceBlade':None,'v2':react(p2),'v3':react(p3)}},
        'samples':{'dock':30,'arena':30}}
(qa/'hero-fit-v3-assessment.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
print(json.dumps({k:report[k] for k in ('heldOutStats','fitCuesNotValidation')},indent=2))
