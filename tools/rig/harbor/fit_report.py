"""Export the public numeric audit. Inputs and outputs contain no reference pixels."""
import argparse,json,math
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--frames-dir',type=Path)
a=p.parse_args()
r=a.root.resolve()
raw=json.loads(((a.frames_dir or r/'build/ake-frames')/'raw-anchors.json').read_text())
guide=json.loads(Path(__file__).with_name('ake-source-landmarks.json').read_text())
scale=raw['referenceToRenderScale']
out=r/'qa/rig/harbor'
out.mkdir(parents=True,exist_ok=True)
rows=[]
for v,gv in zip(raw['stitch'],guide['points']):
    assert v['frame']==gv['f'] and v['sourceTimeMs']==gv['f']*100
    err={k:round(math.dist(v['landmarks'][k],v['targetRender'][k])/scale,4) for k in ('outerTip','nearPalm')}
    rows.append({'frame':v['frame'],'tMs':v['sourceTimeMs'],'targetSourcePx':v['targetSource'],
                 'mappedWristAndPalmGuidePx':v['targetRender'],'projectedSurfaceLandmarkPx':v['landmarks'],
                 'errorAgainstManualGuideSourcePx':err,
                 'guideVisibilityNote':gv['note']})
f={'frameCount':len(rows),'samplesPerSecond':10,'sourceDatumPx':guide['datumSourcePx'],
   'referenceToRenderScale':scale, 'scope':'Reprojection residual on two authored approximate guide marks only; no pixel-perfect or full anatomical match asserted.',
   'visibleAnchorGuideUncertaintyPx':[2,4],
   'maximumErrorSourcePx':{k:max(v['errorAgainstManualGuideSourcePx'][k] for v in rows) for k in ('outerTip','nearPalm')},
   'rows':rows}
(out/'fitted-landmarks.json').write_text(json.dumps(f,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in f.items() if k!='rows'}))
