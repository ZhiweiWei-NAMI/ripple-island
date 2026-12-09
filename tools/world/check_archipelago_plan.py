"""Pure structural and geometric audit. Does not test input, runtime paths or play."""
import argparse, collections, hashlib, itertools, json, math
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('--root',type=Path,default=Path('.'))
p.add_argument('--base',type=Path,default=Path('../ripple-m2-world-work/src/world/morning-moss.m2.json'))
p.add_argument('--write',action='store_true')
p.add_argument('--report-all',action='store_true',help='Show all geometric conflicts while tuning.')
a=p.parse_args()
BASE=a.root/'src/world/plans'; read=lambda k:json.loads((BASE/k).read_text())
index=read('archipelago.design-index.json'); E=[]
Y=index['defaults']['yScale'];R=index['defaults']['playerRadius'];S=index['defaults']['walkSpeed']
def expect(c,msg):
 if not c:E.append(msg)
def g(p):return (p[0],p[1]/Y)
def d(p,q):return math.dist(p,q)
def unit(p,q):
 m=d(p,q);return ((q[0]-p[0])/m,(q[1]-p[1])/m)
def perp(a,b):return a[0]*b[1]-a[1]*b[0]
def orient(a,b,c):return perp((b[0]-a[0],b[1]-a[1]),(c[0]-a[0],c[1]-a[1]))
def where(q,a,b):
 dx,dy=b[0]-a[0],b[1]-a[1];s=dx**2+dy**2
 return max(0,min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dy)/s)) if s else 0
def along(a,b,t):return (a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
def dpt(q,a,b):return d(q,along(a,b,where(q,a,b)))
def cross(a,b,c,e):
 signs=(orient(a,b,c),orient(a,b,e),orient(c,e,a),orient(c,e,b))
 if signs[0]*signs[1]<0 and signs[2]*signs[3]<0:return True
 return any(dpt(q,l,r)<1e-7 for q,l,r in [(a,c,e),(b,c,e),(c,a,b),(e,a,b)])
def segs(pts):return zip(pts,pts[1:])
def dseg(a,b,c,h):
 return 0 if cross(a,b,c,h) else min(dpt(a,c,h),dpt(b,c,h),dpt(c,a,b),dpt(h,a,b))
def dlines(x,y):
 return min(dseg(a,b,c,e) for a,b in segs(x) for c,e in segs(y))
def line_len(x):return sum(d(a,b) for a,b in segs(x))
def points(path,step=4.0):
 for a,b in segs(path):
  n=max(1,math.ceil(d(a,b)/step))
  for j in range(n):yield along(a,b,j/n)
 yield path[-1]
def rect(poly):
 x0,y0,x1,y1=poly;return [g(x) for x in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]]
def contain(pt,poly):
 x,y=pt; b=False
 for a,c in segs(poly+[poly[0]]):
  if dpt(pt,a,c)<1e-7:return True
  if (a[1]>y)!=(c[1]>y) and x<a[0]+(y-a[1])*(c[0]-a[0])/(c[1]-a[1]):b=not b
 return b
def signed_poly(pt,poly):
 m=min(dpt(pt,a,b) for a,b in segs(poly+[poly[0]]))
 return m if contain(pt,poly) else -m
def line_polyd(path,poly):
 if any(contain(q,poly) for q in path):return 0
 return dlines(path,poly+[poly[0]])
def shape_clear(pt,r):
 shape=r['walkPad']
 return shape['radius']-d(pt,g(r['anchor'])) if shape['shape']=='disk' else signed_poly(pt,rect(shape['bounds']))
def line_shape_gap(path,r):
 z=r['walkPad']
 return (min(dpt(g(r['anchor']),a,b) for a,b in segs(path))-z['radius']) if z['shape']=='disk' else line_polyd(path,rect(z['bounds']))
def pad_gap(a,b):
 A,B=a['walkPad'],b['walkPad']
 if A['shape']==B['shape']=='disk':return d(g(a['anchor']),g(b['anchor']))-A['radius']-B['radius']
 if A['shape']==B['shape']=='rect':return line_polyd(rect(A['bounds']),rect(B['bounds']))
 ra,rb=(A,B) if A['shape']=='disk' else (B,A)
 q=a if ra is A else b
 return -signed_poly(g(q['anchor']),rect(rb['bounds']))-ra['radius']
def f(v):return round(v,3)
def bound(q,w,r=0):return r-1e-6<=q[0]<=w['width']-r+1e-6 and r-1e-6<=q[1]<=w['height']/Y-r+1e-6
def is_simple_poly(poly):
 n=len(poly);es=list(segs(poly+[poly[0]]))
 return not any(cross(*j,*k) for i,j in enumerate(es) for p,k in enumerate(es) if i<p and (p-i not in (1,n-1)))
def range_s(t):return [f(t*1.12),f(t*1.35)]
def comp_walk(edges,start):
 reach={start}; stack=[start]
 while stack:
  p=stack.pop()
  for e in edges:
   q=e['b'] if e['a']==p else e['a'] if e['b']==p else None
   if q is not None and q not in reach:stack.append(q);reach.add(q)
 return reach
def checked_outside_shared(a,b,width,ha,hb,reg):
 # Check the two centerline segments only outside the shared pad's staging envelope.
 # The allowed overlap includes the turn radius / corridor mouth, but not later shortcuts.
 z=g(reg['anchor']); margin=reg['walkPad'].get('radius',140)+max(ha,hb)+15
 trimA=[(p,q) for p,q in segs(a) if min(d(p,z),d(q,z),dpt(z,p,q))>margin]
 trimB=[(p,q) for p,q in segs(b) if min(d(p,z),d(q,z),dpt(z,p,q))>margin]
 if not trimA or not trimB:return None
 return min(dseg(*s,*t) for s in trimA for t in trimB)-width
raw=a.base.read_bytes();frozen=json.loads(raw)
expect(hashlib.sha256(raw).hexdigest()==index['sources']['mossBaseSha256'],'M2 base bytes changed')
rooms={}
maps={}
report={'status':'CHECKING','scope':'structure/geometry only; runtime/true device not verified','mapAudit':{},'oceanAudit':{},'roomCounts':{}}
for entry in index['files']:
 W=read(entry['path']);id=W['id'];maps[id]=W
 m=W['world'];rs=W['regions'];es=W['corridors'];accept=W['acceptance'];pins=W['pins']
 paths={e['id']:[g(p) for p in e['points']] for e in es};ad={}
 for k in ['yScale','playerRadius','walkSpeed','fixedHz']:
  expect(m[k]==index['defaults'][k],id+' differs from frozen M2 '+k)
 formal=sum(z['countsToward24'] for z in rs.values());rooms[W['island']]=rooms.get(W['island'],0)+formal
 expect(formal==entry['roomCount'],id+' room count differs from index')
 for r in rs.values():
  z=r['walkPad']
  if z['shape']=='disk':expect(bound(g(r['anchor']),m,z['radius']),id+' disk out of world '+r['name'])
  else:expect(all(bound(q,m) for q in rect(z['bounds'])),id+' box outside '+r['name'])
 for (i,u),(j,v) in itertools.combinations(rs.items(),2):
  expect(pad_gap(u,v)>=R+2,f'{id} pad overlap/near {i} / {j}: {pad_gap(u,v):.1f}')
 degree=collections.Counter()
 for e in es:
  u,v=e['a'],e['b'];degree.update([u,v]);P=paths[e['id']];h=e['width']/2
  expect(e['bidirectional'] and e['points'][0]==rs[u]['anchor'] and e['points'][-1]==rs[v]['anchor'],id+' unconnected '+e['id'])
  if e['type'] in ('loop','arena-spur'):
   expect(e['gate'] is None,id+' required/main/boss-retreat edge locked '+e['id'])
  expect(e['width']>=2*R+24,id+' corridor too narrow '+e['id'])
  expect(all(bound(q,m,h) for q in P),id+' buffered route escapes bounds '+e['id'])
  for k,r in rs.items():
   if k in (u,v):continue
   dd=line_shape_gap(P,r)-h
   expect(dd>=R+3,f'{id} corridor {e["id"]} accidentally approaches {k}: {dd:.1f}')
  for k,a2 in [('mouthA',u),('mouthB',v)]:
   Q=g(e[k]);outer=shape_clear(Q,rs[a2]);dx=min(dpt(Q,a,b) for a,b in segs(P))
   expect(abs(outer)<.015 and dx<.02,f'{id} mismatched mouth {e["id"]}:{k}, {outer:.3f},{dx:.3f}')
  L=line_len(P)
  ad[e['id']]={'lengthU':f(L),'idealWalkSec':f(L/S),'steeringEstimateSec':range_s(L/S),'nominalWidthU':e['width'],'footCenterWidthU':e['width']-2*R,'gate':e['gate'],'type':e['type']}
 closest_unexpected=None
 for u,v in itertools.combinations(es,2):
  P,Q=paths[u['id']],paths[v['id']];common={u['a'],u['b']} & {v['a'],v['b']}
  hu,hv=u['width']/2,v['width']/2
  if not common:
   sep=dlines(P,Q)-hu-hv
  elif len(common)==1:
   sep=checked_outside_shared(P,Q,hu+hv,hu,hv,rs[next(iter(common))])
  else:
   sep=None;expect(False,id+' parallel topology duplicate edge '+u['id'])
  if sep is not None:
   expect(sep>=R+3,f'{id} independent corridors too close {u["id"]} vs {v["id"]}: {sep:.1f}')
   closest_unexpected=sep if closest_unexpected is None else min(closest_unexpected,sep)
 def clearance(q):
  return max([shape_clear(q,r) for r in rs.values()]+[e['width']/2-min(dpt(q,a,b) for a,b in segs(paths[e['id']])) for e in es])
 for k,z in pins.items():
  q=g(z['xy']);expect(z['region'] in rs and bound(q,m),id+' outside/unresolved pin '+k)
  expect(clearance(q)>=R-.003,id+' bad pin clearance '+k)
  if z['kind'] not in ('vestibule-recovery','boss-entry'):
   expect(shape_clear(q,rs[z['region']])>=R-1,id+' pin outside own pad '+k+': '+str(round(shape_clear(q,rs[z['region']]),3)))
 ordinary=[e for e in es if e['type']=='loop']; req=set(accept['requiredNonCombatRegions'])
 expect(comp_walk(ordinary,accept['loopClockwise'][0])==req,id+' noncombat connectivity missing/extra')
 expect(accept['loopCounterclockwise']==accept['loopClockwise'][::-1],id+' no reverse loop')
 cycles={}
 for k in ['loopClockwise','loopCounterclockwise','alternateLoop']:
  z=accept[k]
  expect(z[0]==z[-1] and len(set(z))>=3 and len(set(z))==len(z)-1,id+' degenerate loop '+k)
  units=steps=0
  for aa,bb in segs(z):
   found=next((e for e in ordinary if {e['a'],e['b']}=={aa,bb}),None)
   if found is None:expect(False,id+' loop uses non-normal edge '+aa+' '+bb)
   else:units+=line_len(paths[found['id']]);steps+=1
  expect((12 if k=='alternateLoop' else 15)<=units/S<=35,id+' unusual loop footprint '+k)
  cycles[k]={'list':z,'lengthU':f(units),'idealSec':f(units/S),'steeringEstimateSec':range_s(units/S),'edges':steps}
 expect(set(accept['loopClockwise'])|set(accept['alternateLoop'])==req,id+' alternate+main do not cover all landmarks')
 expect(set(accept['loopClockwise'])!=set(accept['alternateLoop']),id+' alt merely reversed')
 optional={}
 for k,r in rs.items():
  if r['classification']=='optional-secret':
   expect(degree[k]==1,id+' secret is transit '+k)
   e=next(e for e in es if k in (e['a'],e['b']))
   optional[k]=ad[e['id']];expect(e['type']=='secret-spur',id+' optional secret flag')
 field=W.get('fieldEncounter');fieldAudit=None
 if field:
  fr=field['region'];J=rs[fr];assert J['walkPad']['shape']=='disk'
  expect(degree[fr]==1 and fr not in req and field['clearRequiredForTransit'] is False,id+' field ambush is not optional')
  expect(field['footprint']['radiusGround']==J['walkPad']['radius'] and field['footprint']['center']==J['anchor'],id+' field combat domain misaligned')
  expect(all(k in pins and pins[k]['region']==fr for k in field['spawnIds']),id+' illegal field spawn')
  fp=min(line_shape_gap(paths[e['id']],J)-e['width']/2 for e in ordinary)
  expect(fp>R+15,id+' a noncombat corridor clips field combat')
  fieldAudit={'zone':field['footprint'],'spawnPins':field['spawnIds'],'gapToAnyNonCombatCorridorU':f(fp),'nonTransit':True}
 enc=W.get('encounter'); encAudit=None
 if enc:
  z=enc['region'];gate=enc['onlyGate']; X0,Y0,X1,Y1=enc['zone']; rr=enc['bodyRadius']
  ce=next(e for e in es if e['type']=='arena-spur'); P=paths[ce['id']];Q=g(gate['center']);Z=rect(enc['zone'])
  expect(degree[z]==1 and ce['b']==z and enc['zone']==rs[z]['walkPad']['bounds'],id+' arena is transit')
  expect(ce['mouthB']==gate['center'] and gate['center'][0]==X0,id+' floating arena gate')
  expect(gate['nominalWidth']==ce['width'] and abs(d(*[g(v) for v in gate['segment']])-ce['width'])<.01,id+' arena corridor mouth width wrong')
  intervals=list(1 if contain(q,Z) else 0 for q in P)
  expect(sum(v-w for v,w in zip(intervals[1:],intervals[:-1]) if v>w)==1 and intervals==sorted(intervals),
         id+' arena spur exits/re-enters at another boundary '+str(intervals))
  idx=P.index(Q) if Q in P else -1
  expect(idx>0 and idx<len(P)-1 and abs(P[idx-1][1]-Q[1])<1e-6 and abs(P[idx+1][1]-Q[1])<1e-6,
         id+' gate centerline not perpendicular to its wall')
  walls=[[g(q) for q in seg] for seg in enc['wallSegments']]
  expect(len(walls)==5,id+' arena needs five solid segments plus one door')
  boundary_loop=2*((X1-X0)+(Y1-Y0)/Y)
  expect(abs(sum(line_len(p) for p in walls)+gate['nominalWidth']-boundary_loop)<.02,id+' arena wall+door leaves leakage')
  expect(min(dpt(Q,*p) for p in walls)>=gate['nominalWidth']/2-.01,id+' solid wall blocks gate')
  want=[X0+rr,f(Y0+rr*Y),X1-rr,f(Y1-rr*Y)]
  expect(enc['bodyCenterBounds']==want,id+' boss body inset')
  for k,o in pins.items():
   if o['kind'] in ('boss','earned-reward'):
    expect(signed_poly(g(o['xy']),rect(want))>=0,id+' boss/reward outside body safe inset '+k)
  safe=g(pins[enc['safePin']]['xy']); sr=rect(enc['safeTerrain']['retreatRect'])
  expect(min(clearance(t) for t in sr+[safe])>=R+1,id+' safe retreat lacks foot clearance '+str(round(min(clearance(t) for t in sr+[safe]),2)))
  expect(-signed_poly(safe,Z)>rr+R+18,id+' exit retreat too close to enemy domain')
  expect(contain(safe,sr),id+' safe spawn pin outside defined retreat rectangle')
  sep=min(line_polyd(paths[e['id']],Z)-e['width']/2 for e in ordinary)
  expect(sep>=R+25,id+' loop touches clipped arena clearance '+str(sep))
  encAudit={'gateNominalU':gate['nominalWidth'],'footUsableU':gate['nominalWidth']-2*R,
   'gateCenter':gate['center'],'approachGapToNoncombatCorridorU':f(sep),
   'retreatMinWorldPadClearanceU':f(min(clearance(t) for t in sr+[safe])),'retreatToZoneU':f(-signed_poly(safe,Z)),
   'domain':enc['zone'],'bodyInset':want,'testDamageRequiresRuntime':True}
 elif W['island']=='lighthouse':
  expect(W.get('encounter') is None and all(z['classification']!='encounter' for z in rs.values()),'lighthouse cannot contain a boss')
 report['mapAudit'][id]={'fullWorld':m,'formalRooms':formal,'ordinaryCycleRank':len(ordinary)-len(req)+1,'loops':cycles,
 'corridors':ad,'minCheckedGapRemainingU':f(closest_unexpected) if closest_unexpected is not None else None,
 'encounter':encAudit,'sideSecret':optional,'optionalFieldCombat':fieldAudit}
report['roomCounts']={'morning-moss':index['retainedBase']['roomCount'],**rooms}
expect(sum(report['roomCounts'].values())==index['totalFormalRooms']==24,'not 24 formal rooms')
# Paired Purple threshold handoff points both exist, but geometry of two scales is not collapsed into one pad.
out=maps['purple-bell-outside'];ind=maps['purple-bell-interior']
for x,field,z in [(out,'porchToInterior',ind),(ind,'porchToExterior',out)]:
 s=x[field];expect(s['toSurface']==z['id'] and s['pin'] in x['pins'] and s['toPin'] in z['pins'] and s['bidirectional'],x['id']+' disconnected seam')
# Sea geometrical continuity and berth endpoints/clearance.
M=read(index['ocean']);m=M['world'];B=m['boatRadius'];Docks=M['islands'];C=M['channels']
expect(m['yScale']==Y,'sea yScale mismatch')
polys={k:[g(p) for p in v['landHull']] for k,v in Docks.items()}
reef=[(g(v['xy']),v['radiusGround']) for v in M['reefCandidates'] if v['blocking']]
def free_clear(q):
 return min([q[0],q[1],m['width']-q[0],m['height']/Y-q[1]]+
            [-signed_poly(q,P) for P in polys.values()]+[d(q,p)-r for p,r in reef])
def corridor_free(path):
 return min([min(min(q[0],q[1],m['width']-q[0],m['height']/Y-q[1]) for q in path)]+
            [line_polyd(path,P) for P in polys.values()]+
            [min(dpt(p,x,y) for x,y in segs(path))-r for p,r in reef])
def heading(v):
 dx,dy=g(v);return f(math.degrees(math.atan2(dy,dx)))
for k,z in Docks.items():
 h=z['dock']; sl=maps.get(h['surface'],frozen if h['surface']==frozen['id'] else {})
 expect(h['landPin'] in sl.get('pins',{}),k+' no matching local dock pin')
 expect(is_simple_poly(polys[k]) and all(bound(q,m) for q in polys[k]),k+' invalid sea land shape')
 expect(abs(signed_poly(g(h['shorePivot']),polys[k]))<.01,k+' pier shore pin floats')
 expect(free_clear(g(h['seaPivot']))>=B+16,k+' sea spawn not floating')
 delta=tuple(b-a for a,b in zip(h['shorePivot'],h['seaPivot']))
 expect(tuple(h['facingXY'])==delta and d(g(h['seaPivot']),g(h['shorePivot']))<=150,k+' dock heading/transition too long')
 q=g(h['seaPivot']);sv=sl.get('pins',{}).get(h['landPin'],{}).get('xy')
 report['oceanAudit'][k]={'landPin':sv,'shorePivot':h['shorePivot'],'seaPivot':h['seaPivot'],'berthFacingDegEastClockwise':heading(h['facingXY']),
  'berthShoreClearanceU':f(free_clear(q))}
for (k,P),(l,Q) in itertools.combinations(polys.items(),2):
 expect(line_polyd(P+[P[0]],Q)>2*B+150,k+' island hull touches '+l)
lanes=[]
for c in C:
 q=[g(v) for v in c['points']]
 expect(c['bidirectional'] and c['points'][0]==Docks[c['a']]['dock']['seaPivot'] and c['points'][-1]==Docks[c['b']]['dock']['seaPivot'],c['id']+' route cannot reach berth')
 expect(c['availability']['hardGatePredicate'] is None,c['id']+' unlocked default policy inserted')
 depth=corridor_free(q);L=line_len(q)
 # Exact minimum along the polyline; a read-only advisory width is not an automatically created collision wall.
 expect(depth>=B+12,f'{c["id"]} projected route intersects shoal/hull: clearance {depth:.1f} u')
 lanes.append({'id':c['id'],'clearanceU':f(depth),'boatMarginU':f(depth-B),'lengthU':f(L),'idealBoatSecAt200':f(L/m['boatSpeedAssumption']),'steeringEstimateSec':range_s(L/m['boatSpeedAssumption']),
 'geometrySafeWidthAt12uBankMargin':f(2*(depth-12)),
 'widthMetadataIsAdvisory':True,'structuralOnly':True,'gatingPolicyUnresolved':True})
outer=[c for c in C if c['role']=='outer-ring']
loop=M['outerClockwise'];outerLen=0
for k,l in segs(loop):
 c=next((c for c in outer if {c['a'],c['b']}=={k,l}),None);expect(c is not None,'outer ring broken '+k+' '+l)
 if c:outerLen+=line_len([g(v) for v in c['points']])
expect(set(loop)==set(Docks)-{'lighthouse'} and loop[0]==loop[-1], 'outer sea ring includes wrong islands or not closed')
report['oceanAudit']['channels']=lanes
report['oceanAudit']['outerRing']={'length':f(outerLen),'idealSecAt200':f(outerLen/200),'steeringEstimateSec':range_s(outerLen/200)}
# Glide bounds, actual exact flight range, intersect non-origin/destination blocker footprints.
for e in M['glide']['candidates']:
 chain=[g(e['from']['seaPlanXY']),*[g(q) for q in e['rings']],g(e['to']['seaPlanXY'])]
 for zz in ['from','to','backFrom','backTo']:
  h=e[zz];expect(h['pin'] in maps[h['surface']]['pins'] and bound(g(h['seaPlanXY']),m),e['id']+' invalid glide seam '+zz)
 for q in chain[1:-1]:expect(free_clear(q)>=e['ringRadius'],e['id']+' ring hugs hull')
 # Rectified controls take off and land over their own island only, not a third one.
 others=min(line_polyd(chain,P) for k,P in polys.items() if k not in (e['a'],e['b']))
 expect(others>=B+40,e['id']+' flythrough third island')
 back=[g(e['backFrom']['seaPlanXY']),*[g(q) for q in e['rings'][::-1]],g(e['backTo']['seaPlanXY'])]
 report['oceanAudit']['glide']={'id':e['id'],'lengthForwardU':f(line_len(chain)),'lengthBackU':f(line_len(back)),
  'idealForwardSecAt230':f(line_len(chain)/230),'hypotheticalOnly':True,'threeRingCenters':e['rings']}
report['errors']=E
report['status']='PASS_DESIGN_GEOMETRY_ONLY' if not E else 'FAIL_DESIGN_GEOMETRY'
if a.write:
 q=a.root/'qa/world/design/layout-audit.json';q.parent.mkdir(parents=True,exist_ok=True)
 q.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
for id,v in report['mapAudit'].items():print(id,'cycle rank',v['ordinaryCycleRank'],'walk=',[(k,z['idealSec']) for k,z in v['loops'].items()])
print('sea:',len(lanes), 'routes; ring',report['oceanAudit']['outerRing'])
print('rooms:',report['roomCounts'])
if E:
 for e in E:print('FAIL:',e)
 raise SystemExit(1)
print(report['status'])
