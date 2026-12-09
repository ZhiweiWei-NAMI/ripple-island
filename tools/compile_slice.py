"""Derive the two-port navigation QA fixture from the source design and land anchors."""
import argparse, hashlib, json, math
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--ocean',type=Path,required=True)
p.add_argument('--morning',type=Path,required=True)
p.add_argument('--moon',type=Path,required=True)
p.add_argument('--out',type=Path,default=Path('src/sea/morning-moon.qa.json'))
a=p.parse_args()
H=lambda x:hashlib.sha256(x.read_bytes()).hexdigest()
read=lambda x:json.loads(x.read_text(encoding='utf8'))
d=read(a.ocean); Y=d['world']['yScale']
sources={k:H(getattr(a,k)) for k in ('ocean','morning','moon')}
assert d['schema']=='ripple.ocean-plan.v1' and [d['world']['width'],d['world']['height']]==[6400,4800]
ports={}
for port,local_file in [('morning-moss',a.morning),('moon-shell',a.moon)]:
    ref=d['islands'][port]['dock']
    pin=read(local_file)['pins'][ref['landPin']]
    ports[port]={'name':d['islands'][port]['name'],'landSurface':ref['surface'],'landPinId':ref['landPin'],
                 'landPinXY':pin['xy'],'shorePivot':ref['shorePivot'],'seaPivot':ref['seaPivot'],
                 'outwardXY':ref['facingXY'],'localScaleAssumption':.56,'role':'QA-only test platform; full terrain scene not connected'}
e=next(v for v in d['channels'] if v['id']=='morning-moss--moon-shell')
e={k:e[k] for k in ('id','a','b','width','points','bidirectional')}
lengths=[math.hypot(b[0]-a[0],(b[1]-a[1])/Y) for a,b in zip(e['points'],e['points'][1:])]
D=sum(lengths);remain=D/2
for i,k in enumerate(lengths):
    if remain<=k:
        u=remain/k;m=[e['points'][i][j]+u*(e['points'][i+1][j]-e['points'][i][j]) for j in (0,1)]
        break
    remain-=k
new={'schema':'ripple.sea-berth-slice.v1','status':'QA only; no progression promise','sources':sources,
     'world':d['world'],'islands':d['islands'],'reefs':d['reefCandidates'],'ports':ports,'channel':e,
     'midWater':{'center':m,'radius':76,'distanceFromEndpoint':D/2,'canonicalPathLength':D,
                 'qaRequirement':'must observe actual boat center here before destination berth; not a story lock'},
     'seam':{'crossfadeSeconds':.34,'relativeScale':.5,'dockRadiusGround':36,'minInwardDot':.08,
             'landInputRadiusGround':17,'physicalGangwaySpeedUPerSec':106},
     'rules':{'scenario':'QA fixture','proofChannel':e['id'],'boatEnabled':True,'permittedBerths':list(ports),
              'centralBerthUnlocked':None,'glideAbilityUnlocked':None,
              'requiredFiveSealIds':d['outerClockwise'][:-1]},
     'unresolved':d['waterPolicy']['gateSeparation']}
a.out.parent.mkdir(parents=True,exist_ok=True)
a.out.write_text(json.dumps(new,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps({'ports':ports,'midWater':new['midWater'],'routeSecondsAt200':D/200},ensure_ascii=False,indent=2))
