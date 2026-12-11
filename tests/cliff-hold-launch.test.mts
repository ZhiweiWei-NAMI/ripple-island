import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics,len} from '../src/game/physics.ts';
import {ARCHIPELAGO,signedLand} from '../src/islands/world.ts';
import {cliffCourse,cliffHeldUnfold,newCliffView,updateCliffView} from '../src/scene/cliffCourse.ts';
import {input,route} from './route-tools.ts';
await readyPhysics();
const earned=JSON.parse(readFileSync(new URL('./fixtures/wind-vane-earned.json',import.meta.url),'utf8'));
const site=cliffCourse.pad,island=ARCHIPELAGO['wind-lantern'];
function arrive(n:4|5){
 const g=new CampaignGame('low');assert(g.load(earned[n]));g.start();g.step(input());
 route(g,{x:site.x,z:site.z+.24},.13);return g;
}
function hold(g:CampaignGame,n:number){for(let i=0;i<n;i++)g.step(input({heldDodge:true,edges:i?new Set():new Set(['dodge'])}));}
test('earned key hold: frame 12 becomes airborne once; actual heading clears the edge, synchronized fold and gentle view',t=>{
 const g=arrive(5),j=g.journey,s=g.state,h=s.hero,cam=newCliffView();
 const view=()=>updateCliffView(cam,j,h,s.epoch,1/60);
 try{
  view();hold(g,11);assert.equal(j.travel,'foot');assert.equal(h.grounded,true);assert.equal(cliffHeldUnfold(s),null);assert(!s.events.some(e=>e.kind==='glide-start'));
  const start={x:h.x,z:h.z,y:h.y},hp=h.hp;g.step(input({heldDodge:true}));
  assert.equal(j.travel,'glide');assert.equal(h.grounded,false);assert.equal(len(start,h),0);
  const first=cliffHeldUnfold(s)!;assert.equal(first.fold,1);assert(Math.abs(h.y+first.offsetY-start.y)<.08);
  const event=s.events.filter(e=>e.kind==='glide-start');assert.equal(event.length,1);assert.equal(event[0].sourceId,'wind-cliff-held-launch');assert.equal(event[0].tick,s.tick);
  assert.ok((cliffCourse.ring.x-h.x)*event[0].nx+(cliffCourse.ring.z-h.z)*event[0].nz>cliffCourse.length-.30);
  let crossed=-1,lastFold=1,r=view().rise,maxCameraDelta=0;const stage=[];
  for(let i=1;i<=50;i++){
   g.step(input({heldDodge:true}));assert.equal(h.hp,hp);assert.equal(h.grounded,false);
   const u=cliffHeldUnfold(s),fold=u?.fold??0;
   assert.equal(i<12,fold>0);assert(fold<=lastFold);lastFold=fold;
   const rise=view().rise;if(i<=24)assert(rise>=r);maxCameraDelta=Math.max(maxCameraDelta,Math.abs(rise-r));r=rise;
   if(crossed<0&&signedLand(island,h)>0)crossed=i;
   if([1,6,12,24].includes(i))stage.push([i,fold,h.y+(u?.offsetY??0),rise,signedLand(island,h)]);
  }
  assert.ok(crossed>0&&crossed<45);assert(maxCameraDelta<.065);
  assert.equal(s.events.filter(e=>e.kind==='glide-start').length,1);
  t.diagnostic(JSON.stringify({stamp:event[0].tick,crossed,maxCameraDelta,stage}));
 }finally{g.dispose();}
});
test('true four-seal keypad: held attempt rolls in place once and exits safely; short or directed rolls are not altered',t=>{
 const g=arrive(4),j=g.journey,s=g.state,h=s.hero,at={...h};
 try{
  hold(g,11);assert.equal(s.events.some(e=>e.kind==='dodge'),false);g.step(input({heldDodge:true}));
  assert.equal(h.phase,'dodge');assert.equal(h.grounded,true);assert.equal(j.travel,'foot');
  let max=0;
  for(let i=0;i<70;i++){g.step(input({heldDodge:i<40}));assert.equal(h.hp,at.hp);assert(signedLand(island,h)<-.26);max=Math.max(max,len(at,h));}
  assert.equal(j.region,'land');assert(max<.025);assert.equal(j.travel,'foot');assert.equal(h.phase,'idle');
  assert.equal(s.events.filter(e=>e.kind==='dodge').length,1);assert(!s.events.some(e=>e.kind==='glide-start'||e.kind==='hurt'));assert.equal(cliffHeldUnfold(s),null);
  route(g,{x:63.65,z:-16.85},.19);assert.ok(len(at,h)>1);assert.equal(h.hp,at.hp);assert.equal(j.keys.length,4);
  t.diagnostic(JSON.stringify({max,leave:{x:h.x,z:h.z}}));
 }finally{g.dispose();}
 const tap=arrive(4),directed=arrive(4);
 try{
  const ta={...tap.state.hero},da={...directed.state.hero};
  hold(tap,1);tap.step(input());
  directed.step(input({x:1,heldDodge:true,edges:new Set(['dodge'])}));
  assert.equal(tap.state.hero.phase,'dodge');assert.equal(directed.state.hero.phase,'dodge');
  for(let i=0;i<5;i++){tap.step(input());directed.step(input());}
  assert(len(ta,tap.state.hero)>.5);assert(len(da,directed.state.hero)>.5);
 }finally{tap.dispose();directed.dispose();}
});
