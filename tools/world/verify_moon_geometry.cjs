const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');
const map=JSON.parse(fs.readFileSync('src/world/moon-shell.working.json')),orig=JSON.parse(fs.readFileSync('src/world/moon-shell.layout.json'));
assert.deepEqual(map.corridors.filter(x=>x.type!=='tide-spur'),orig.corridors);
const ctx=vm.createContext({});for(const f of [process.argv[2],'src/world/moon-kernel.js','src/game/moon-mechanics.js'])vm.runInContext(fs.readFileSync(f,'utf8'),ctx);
const k=ctx.createMoonShellKernel(map),Y=k.Y,High={branchOpen:false},Low={branchOpen:true},R=map.world.playerRadius;
const pt=p=>({x:p[0],y:p[1]});
let num=0,dry=0;const tide=map.corridors.find(e=>e.type==='tide-spur'),goal=pt(tide.points.at(-1));
const same=(a,b)=>{assert.equal(a.x,b.x);assert.equal(a.y,b.y)};
for(let x=0;x<map.world.width;x+=6)for(let y=0;y<map.world.height;y+=6){
 const h=k.high.walkable(x,y),l=k.low.walkable(x,y),expected=Math.max(k.low.clearance(x,y),k.high.clearance(x,y))>=R;
 assert(!(h&&!l));if(h)dry++;
 if(h!==l){
  assert(expected);
  const q=map.regions['tide-hide'],inPad=k.low.padContains('tide-hide',x,y,R);
  const lowEdgePx=k.near(x,y,k.low.edges.find(e=>e.type==='tide-spur')).dist;
  assert(inPad||lowEdgePx<=tide.width/2-R+.001,{x,y});
  num++;
 }
}
assert(num>300);assert(k.legal(goal.x,goal.y,Low));assert(!k.legal(goal.x,goal.y,High));
const traces={};
for(const base of [High,Low]){
 for(const [name,loop] of Object.entries(map.acceptance).filter(([k])=>k.match(/Loop|loop/))){
  if(!Array.isArray(loop))continue;
  const p=pt(map.regions[loop[0]].anchor),st={...p};let moves=0;
  for(let i=1;i<loop.length;i++){
   const a=loop[i-1],b=loop[i],r=map.corridors.find(e=>e.a===a&&e.b===b||e.a===b&&e.b===a);
   const ps=r.a===a?r.points:r.points.slice().reverse();
   for(const n of ps.slice(1)){
    k.movePlayer(p,n[0],n[1],base);assert(k.d(p,pt(n))<.0001,{base,name,p,n});moves++;
   }
  }
  assert(k.d(st,p)<.0001);traces[(base===High?'high':'low')+':'+name]=moves;
 }
}
const e=map.encounter,M=e.onlyGate.center;
const start=pt([M[0]-22,M[1]]),p={...start};
k.movePlayer(p,M[0]+24,M[1],High);assert(k.inArena(p.x,p.y));
k.movePlayer(p,M[0]-24,M[1],High);assert(!k.inArena(p.x,p.y));
const [minY,maxY]=e.onlyGate.segment.map(p=>p[1]),lo=minY+R*Y;
assert(k.insideMouth(lo,R));assert(!k.insideMouth(lo-.10,R));
const c={x:M[0]+5,y:(minY+maxY)*.5};k.boundBoss(c,e.bodyRadius);
assert(k.bodyInArena(c.x,c.y)&&c.x>=e.retreatBuffer.untilX+e.bodyRadius);
const blocked={x:M[0]-8,y:minY-14};k.movePlayer(blocked,M[0]+23,minY-14,High);assert(!k.inArena(blocked.x,blocked.y));
const q={...goal},d=pt(tide.points[0]), g=pt(tide.points[3]);
k.movePlayer(q,1091,1209,{branchOpen:true,egress:true});assert(k.d(q,goal)<4.3);
for(const xy of tide.points.slice().reverse())k.movePlayer(q,xy[0],xy[1],{branchOpen:true,egress:true});
assert(k.legalHigh(q.x,q.y));assert(k.d(q,d)<.001);
fs.writeFileSync('qa/world/moon-geometry.json',JSON.stringify({pass:true,scope:'locked geometry and deliberate probes; not offline play',drySamplePointsAt6u:dry,onlyExtraLowSamplePointsAt6u:num,loops:traces,bossRetreatBodyMin:c.x,bossGateClearance:e.onlyGate.nominalWidth-2*R,layoutSha256:crypto.createHash('sha256').update(fs.readFileSync('src/world/moon-shell.working.json')).digest('hex')},null,2)+'\n');
console.log('geometry OK',num,'low-only samples',traces,'boss body x',c.x);
