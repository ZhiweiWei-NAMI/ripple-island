'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const make=require('../../src/world/m2-kernel.js'),layout=require('../../src/world/morning-moss.m2.json');
const m=make(layout),Y=m.Y,R=layout.world.playerRadius;
const xy=(x,y)=>({x,y});
const out={pass:[]};
function report(s){out.pass.push(s)}
for(const edge of layout.corridors){
 for(const route of [edge.points,edge.points.slice().reverse()]){
   const p=xy(...route[0]);
   for(const q of route.slice(1)){
     const r=m.movePlayer(p,...q);
     assert(Math.hypot(p.x-q[0],(p.y-q[1])/Y)<.01,`${edge.id} ${JSON.stringify(p)} target ${q}`);
     assert(m.walkable(p.x,p.y,R));
   }
 }
}
report('All ten lane directions clear, including outbound/inbound cove and arena spurs.');
let p=xy(600,400);m.movePlayer(p,600,980);
assert(p.y<650,p);
assert(!m.walkable(614,661,R));
report('Player cannot cross the lagoon between naturally connected trails.');
const [[x,ylo],[,yhi]]=layout.encounter.onlyGate.segment;
assert(m.insideMouth((ylo+yhi)/2,R));
assert(!m.insideMouth(ylo+1,R)&&!m.insideMouth(yhi-1,R));
const fixed=m.pin('arena-return-safe');
m.movePlayer(fixed,layout.encounter.onlyGate.center[0]+2,layout.encounter.onlyGate.center[1]);
assert(m.inArena(fixed.x,fixed.y));
m.movePlayer(fixed,x-52,(ylo+yhi)/2);
assert(!m.inArena(fixed.x,fixed.y));
report('Same narrow physical arena mouth reversible; near-wall edge cannot be crossed.');
const b=m.boundBoss(xy(-100,-100));
assert(m.bodyInArena(b.x,b.y));assert(b.x===layout.encounter.retreatBuffer.effectiveBossCenterBounds[0]);
assert(b.x-layout.encounter.bodyRadius===layout.encounter.retreatBuffer.untilX);
const d=m.boundBoss(xy(100000,100000));assert(m.bodyInArena(d.x,d.y));
report('Boss footprint stays wholly within zone after extreme target clamp.');
assert.deepEqual(m.savedPosition('arena',548,294,false,true),m.pin('arena-return-safe'));
assert.deepEqual(m.savedPosition('arena',1350,397,false),m.pin('arena-return-safe'));
assert.deepEqual(m.savedPosition('arena',548,294,true,true),m.pin('seal'));
report('Legacy/M2 unfinished arena restores outside, cleared arena does not respawn.');
console.log(JSON.stringify(out,null,2));
