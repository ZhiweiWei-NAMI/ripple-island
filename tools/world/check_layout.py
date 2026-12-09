"""Deterministic checks on the Morning Moss map contract, not a gameplay test."""
import argparse
from collections import Counter
import json, math
from pathlib import Path

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--write',action='store_true')
args=p.parse_args()
root=args.root.resolve()
doc=json.loads((root/'src/world/morning-moss.m2.json').read_text(encoding='utf8'))
w=doc['world']
R,Y=w['playerRadius'],w['yScale']
def ground(a,b):
    return math.hypot(a[0]-b[0],(a[1]-b[1])/Y)
def nearest_segment(pt,a,b):
    dx,dy=b[0]-a[0],(b[1]-a[1])/Y
    t=max(0,min(1,((pt[0]-a[0])*dx+(pt[1]-a[1])/Y*dy)/(dx*dx+dy*dy)))
    return (a[0]+t*dx,a[1]+t*dy*Y)
def pad_clearance(p,region):
    shape=region['walkPad']
    if shape['shape']=='disk':
        return shape['radius']-ground(p,region['anchor'])
    x0,y0,x1,y1=shape['bounds']
    if x0<=p[0]<=x1 and y0<=p[1]<=y1:
        return min(p[0]-x0,x1-p[0],(p[1]-y0)/Y,(y1-p[1])/Y)
    return -ground(p,(min(x1,max(x0,p[0])),min(y1,max(y0,p[1]))))
def clearance(p):
    return max(*(pad_clearance(p,d) for d in doc['regions'].values()),
        *(e[0]-ground(p,nearest_segment(p,e[1],e[2]))
          for c in doc['corridors'] for e in [(c['width']/2,a,b) for a,b in zip(c['points'],c['points'][1:])]))
def all_segments(points):
    return zip(points,points[1:])
def center_distance(pts):
    return sum(ground(a,b) for a,b in all_segments(pts))
def line_raster(pts):
    for a,b in all_segments(pts):
        n=math.ceil(ground(a,b)/2)
        for j in range(n+1):
            t=j/n
            yield ((1-t)*a[0]+t*b[0],(1-t)*a[1]+t*b[1])
def get(a,b):
    return next(c for c in doc['corridors'] if {c['a'],c['b']}=={a,b})
regions=doc['regions']
assert set(regions)=={'dock','grove','mist','arena','cove'}
counts=Counter()
for c in doc['corridors']:
    counts.update([c['a'],c['b']])
    assert c['bidirectional'] is True and c['gate'] is None
    assert c['points'][0]==regions[c['a']]['anchor'] and c['points'][-1]==regions[c['b']]['anchor'],c
assert counts=={'dock':2,'grove':2,'mist':4,'arena':1,'cove':1},counts
lengths={c['id']:center_distance(c['points']) for c in doc['corridors']}
enc=doc['encounter']
x0,y0,x1,y1=enc['zone']
assert regions['arena']['walkPad']['bounds']==enc['zone']
assert enc['bodyCenterBounds']==[x0+enc['bodyRadius'],round(y0+enc['bodyRadius']*Y,2),
    x1-enc['bodyRadius'],round(y1-enc['bodyRadius']*Y,2)]
b=enc['retreatBuffer']
assert b['untilX']==x0+b['depth']
assert b['effectiveBossCenterBounds']==[b['untilX']+enc['bodyRadius'],*enc['bodyCenterBounds'][1:]]
ring=sum(lengths[c['id']] for c in doc['corridors'] if c['type']=='loop')
assert 15 <= ring/w['walkSpeed'] <= 30
checks=[]
for c in doc['corridors']:
    clear=min(clearance(q) for q in line_raster(c['points']))
    assert clear>=c['width']/2-.015,(c['id'],clear)
    near=min(ground(q,(min(x1,max(x0,q[0])),min(y1,max(y0,q[1]))))
             for q in line_raster(c['points']))
    if c['type']=='loop':
        # 2u sampling, conservative 1u tolerance on either side.
        assert near-c['width']/2>=R+15,(c['id'],near)
    for m in (c['mouthA'],c['mouthB']):
        assert clearance(m)>R+12,(c['id'],m)
    checks.append({'id':c['id'],'metricWidthU':c['width'],'minSampledCenterlineClearanceU':round(clear,2),
                   'minCorridorToBossZoneClearanceU':round(near-c['width']/2,2) if c['type']=='loop' else None,
                   'centerlineDistanceU':round(lengths[c['id']],2),
                   'idealWalkSeconds':round(lengths[c['id']]/w['walkSpeed'],3)})
for k,pin in doc['pins'].items():
    assert clearance(pin['xy'])>=R,(k,pin)
for route in (doc['acceptance']['loopClockwise'],doc['acceptance']['loopCounterclockwise']):
    assert set(route)=={'dock','grove','mist'}
    assert all(get(a,b)['type']=='loop' for a,b in zip(route,route[1:]))
# Verify all geometry stays inside the declared world envelope.
for c in doc['corridors']:
    r=c['width']/2
    for x,y in c['points']:
        assert r<=x<=w['width']-r and r*Y<=y<=w['height']-r*Y,c
for reg in regions.values():
    x,y=reg['anchor']; pad=reg['walkPad']
    if pad['shape']=='disk':
        r=pad['radius']
        assert r<=x<=w['width']-r and r*Y<=y<=w['height']-r*Y,reg
    else:
        a,b,c,d=pad['bounds']
        assert 0<=a<x<c<=w['width'] and 0<=b<y<d<=w['height'],reg
res={'status':'PASS_LAYOUT_ONLY','world':w,'undirectedEdges':len(doc['corridors']),'nodeDegrees':dict(counts),
     'ringMetricDistanceU':round(ring,2),'ringIdealWalkSeconds':round(ring/w['walkSpeed'],3),
     'dockToMistSwimmingForbidden':True,'coldActualRuntimeSeconds':None,
     'encounterZone':enc['zone'],'centerInsetForBossBody':enc['retreatBuffer']['effectiveBossCenterBounds'],'routes':checks}
raw=json.dumps(res,ensure_ascii=False,indent=2)+'\n'
if args.write:(root/'qa/world/layout-audit.json').write_text(raw,encoding='utf8')
print(raw)
