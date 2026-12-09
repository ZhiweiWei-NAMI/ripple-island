'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const R=path.resolve(__dirname,'../..');const load=(f)=>require(path.join(R,'src/world',f));
const L={outside:load('purple-bell-outside.design.json'),interior:load('purple-bell-interior.design.json')};
const Q=load('purple-rules.json'),{createPurpleGeometry}=require(path.join(R,'src/world/purple-geometry.js')),G=createPurpleGeometry(L,Q.portal),{Y}=G;
const report={stage:'pure geometry (not DOM/mobile, not gameplay)',layouts:{},loops:[],portals:[],arena:[],wall:[]};
const P=([x,y])=>({x,y});
const hash=(s)=>crypto.createHash('sha256').update(fs.readFileSync(s)).digest('hex');
const pin=(key,id)=>P(L[key].pins[id].xy);
function knots(S,route){
 const pts=[];for(let i=1;i<route.length;i++){
  const a=route[i-1],b=route[i],edge=L[S].corridors.find(e=>(e.a===a&&e.b===b)||(e.b===a&&e.a===b));
  assert(edge&&edge.bidirectional&&!edge.gate&&edge.type==='loop','walk routes cannot rely on a gate or combat');
  pts.push(...((edge.a===a?edge.points:edge.points.slice().reverse()).slice(i===1?0:1)));
 }
 return pts;
}
for(const S of Object.keys(L)){
 const src='purple-bell-'+(S==='outside'?'outside':'interior')+'.design.json';
 report.layouts[S]=hash(path.join(R,'src/world',src));
 const K=G.forSurface(S,false);
 assert.equal(K.R,10);assert.equal(K.Y,.78);
 for(const label of ['loopClockwise','loopCounterclockwise','alternateLoop']){
  const route=L[S].acceptance[label],points=knots(S,route),p=P(points[0]),tally={label,surface:S,route,centres:points.length,substeps:0,walkLength:0,footClearU:Infinity};
  for(const [x,y] of points.slice(1)){
   tally.walkLength+=K.d(p,{x,y});
   const move=G.walk(S,p,x-p.x,y-p.y,{portal:true});
   assert.equal(move.surface,S);assert.equal(move.transfer,null);assert.ok(K.d(p,{x,y})<1e-6,JSON.stringify({S,label,p,x,y,dist:K.d(p,{x,y})}));
   for(const c of move.chunks){
    const q=P(c.b);
    assert(!K.inArena(q.x,q.y));assert(!K.padContains('optional-hunt',q.x,q.y));
    tally.footClearU=Math.min(tally.footClearU,K.clearance(q.x,q.y));tally.substeps++;
   }
  }
  report.loops.push(tally);
 }
 assert(!K.walkable(-20,20));assert(!K.walkable(NaN,34));assert(!K.walkable(5,5));assert(!K.walkable(280,20));
 for(const [id,p] of Object.entries(L[S].pins)){
  if(p.kind==='finite-reward'&&id==='optional-box')continue;
  assert(K.walkable(...p.xy),id+' not foot-walkable');
 }
}
function transfer(S,off,dx){
 const [x,y]=G.doors[S].anchor,n=G.doors[S].normal[1],p={x:x+off,y:y-n*Y*22};
 const old={...p};const a=G.walk(S,p,dx,n*Y*44);
 if(Math.abs(off)<=11&&Math.abs(dx)<=3){
  const {transfer:T}=a;assert.notEqual(a.surface,S);assert(T);assert.equal(T.forwards,n<0?'north':'south');
  const [tx,ty]=G.doors[T.to].anchor;
  assert.ok(Math.abs(T.crossTo[0]-tx-(T.crossFrom[0]-x))<1e-8);
  assert.ok(Math.abs(T.newEnd[1]-ty-(T.sourceEnd[1]-y))<1e-8);
  assert.ok(Math.abs(p.y-ty-n*Y*22)<1e-7);
  assert.ok(Math.abs(p.x-tx-off-dx)<1e-7);
  report.portals.push({surface:S,source:old,destination:p,transfer:T});
 }else if(off<50){assert.equal(a.transfer,null);assert.equal(a.surface,S);assert(Math.sign(p.y-y)===-n,'body crosses jamb');}
 else{assert.equal(a.transfer,null);assert.equal(a.surface,S);}
}
for(const S of Object.keys(L)){
 for(const o of [-11,0,11])transfer(S,o,o===0?3:0);
 for(const o of [14,31,80])transfer(S,o,0);
 const [x,y]=G.doors[S].anchor,n=G.doors[S].normal[1],p={x,y:y+n*Y*22};
 const anti=G.walk(S,p,0,-n*Y*44);assert.equal(anti.transfer,null);assert.equal(anti.surface,S);
 const still=G.walk(S,p,0,0);assert.equal(still.transfer,null);
 const same=G.walk(S,p,15,0);assert.equal(same.transfer,null);
}
const K=G.closed,A=L.interior.encounter,base=pin('interior','arena-mouth');
for(const offset of [0,-22,22,-36,36,-70,70]){
 const inside=Math.abs(offset)<=22,p={x:base.x-42,y:base.y+offset},before={...p};
 K.move(p,98,0);
 assert.equal(K.inArena(p.x,p.y),inside,'foot-width only in west aperture ' + offset);
 if(inside){assert.ok(p.x>base.x+40);K.move(p,-98,0);assert(!K.inArena(p.x,p.y));assert.ok(Math.abs(p.x-before.x)<1e-7);}
 report.arena.push({offset,entered:inside,end:p});
}
const neighbours=[[1465,280,0,-140],[1633,460,150,0],[1510,623,0,130],[1300,315,-170,0],[1310,605,-160,0]];
for(const [x,y,dx,dy] of neighbours){
 const p={x,y};assert(K.inArena(x,y,K.R));K.move(p,dx,dy);assert(K.inArena(p.x,p.y,K.R),'non-door wall not traversable');
}
for(const [x,y] of [[-200,-200],[5000,5000],[780,663],[1309,302]]){
 const p=K.boundBoss({x,y},A.bodyRadius);assert(K.inArena(p.x,p.y,A.bodyRadius));
}
// Removing the optional wall must affect the spur, not any dry loop waypoint.
const box=pin('interior','optional-box'),at=pin('interior','secret-wall');
assert(K.walkable(at.x,at.y));assert(!K.walkable(box.x,box.y));assert(G.open.walkable(box.x,box.y));
const secret=L.interior.corridors.find(e=>e.id==='echo-wing--secret');
const attempt=P(secret.points[0]);for(const [x,y] of secret.points.slice(1))K.move(attempt,x-attempt.x,y-attempt.y);
assert(!K.padContains('secret',attempt.x,attempt.y)&&K.walkable(attempt.x,attempt.y)&&K.d(attempt,box)>60);
const p=P(secret.points[0]);for(const [x,y] of secret.points.slice(1))G.open.move(p,x-p.x,y-p.y);
assert(G.open.padContains('secret',p.x,p.y)&&!K.walkable(p.x,p.y));
for(const e of K.edges.filter(e=>e.type==='loop'))for(const point of e.points)assert(K.walkable(...point)&&G.open.walkable(...point));
report.wall.push({sameMainCentres:true,coldBoxReachable:K.walkable(box.x,box.y),warmBoxReachable:G.open.walkable(box.x,box.y),coldAttemptEnd:attempt,openRouteEnd:p});
report.verdict='PASS';
const out=process.argv[2]||path.join(R,'qa/world/purple-geometry.json');
fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:1,report:out,loops:report.loops.map(r=>[r.surface,r.label,+r.walkLength.toFixed(2),r.footClearU]),portals:report.portals.length,gateOffsets:report.arena.length}));
