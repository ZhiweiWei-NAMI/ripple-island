import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CampaignGame } from '../src/game/campaign.ts';
import { len, readyPhysics } from '../src/game/physics.ts';
import { WORLD, type V2 } from '../src/game/contract.ts';
import { ARCHIPELAGO, groundHeight, PURPLE_SHORTCUT as bridge, routeDistance, signedLand, walkable } from '../src/islands/world.ts';
import { foldTouch, foldWallRoot } from '../src/islands/world-data/purple-fold-wall.ts';
import { input, line, route } from './route-tools.ts';

// Open and intact are untouched native 009 exports. The shoulder diary
// was earned by physically walking the published bridge before this change.
const before=diary('earned-purple-010-closed-native.json','08e2ea0cc614cf660c3b39e41331646e4c5267a10b3f4ccce0c6ad0403809398');
const open=diary('earned-purple-010-open-native.json','6c0a4d4f4c8f8d244d35f67969377c562e5ec854446c876d9422306876377d2a');
const shoulder=diary('earned-purple-010-old-shoulder.json','6a686fc975ef1d3da2fed06513b555c62cf66f4cff3db4e18441447fefa27e0a');
function diary(file:string,sha:string):Parameters<CampaignGame['load']>[0] {
 const raw=readFileSync(new URL('./fixtures/'+file,import.meta.url));
 assert.equal(createHash('sha256').update(raw).digest('hex'),sha);
 return JSON.parse(raw.toString());
}
await readyPhysics();
const id='purple-bell', realm=ARCHIPELAGO[id], latch='purple-wall-open', radius=WORLD.metrics.heroRadius;
const [apron,seam,knee,intersection,far]=bridge.points;
const old={...bridge,points:[{x:39.20,z:-80.10},knee,intersection,far]};
const interp=(a:V2,b:V2,t:number)=>({x:(1-t)*a.x+t*b.x,z:(1-t)*a.z+t*b.z});
const mid=interp(knee,intersection,.42),midFar=interp(intersection,far,.49);
const exitFromWall={x:38.83,z:-80.72},cofferApproach={x:44.723,z:-77.95};
const update=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};
const stable=(g:CampaignGame,hp:number,epoch:number)=>{
 const {state:s,journey:j}=g,h=s.hero;
 assert.equal(s.epoch,epoch,'no fall/reset teleport');
 assert.equal(j.region,'land');assert.equal(j.travel,'foot');assert.equal(j.island,id);
 assert.equal(h.hp,hp);assert(h.grounded);
 assert(walkable(id,h,.32,j.flags),'grounded capsule remains on supported footprint');
};
function begin(d:Parameters<CampaignGame['load']>[0]){
 const g=new CampaignGame('low');assert(g.load(d));g.start();update(g,1);return g;
}
const summary=(g:CampaignGame,goal?:V2)=>{const s=g.state,h=s.hero;return{
 tick:s.tick,x:h.x,y:h.y,z:h.z,grounded:h.grounded,stamina:h.stamina,hp:h.hp,phase:h.phase,room:g.journey.room,ctx:s.context?.id,
 dry:signedLand(realm,h),bridgeGap:routeDistance(h,bridge),remaining:goal&&len(h,goal),
};};
/** One held movement wish, not A*, injection or unsticking; only change the
 * heading needed to aim at the desired visible point as the avatar moves. */
function steer(g:CampaignGame,towards:V2,eps=.055){
 const {state:s}=g,h=s.hero,before=summary(g,towards),epoch=s.epoch,hp=h.hp;
 let blocked=0,best=Infinity;
 for(let i=0;i<500;i++){
  const dx=towards.x-h.x,dz=towards.z-h.z,d=Math.hypot(dx,dz);
  if(d<=eps)break;
  if(d<best-.012){best=d;blocked=0;}else if(++blocked>=82)break;
  const m=Math.min(1,Math.max(.18,d/.49));
  g.step(input({x:m*dx/d,z:m*dz/d}));
  stable(g,hp,epoch);
 }
 return{before,after:summary(g,towards)};
}
function leg(g:CampaignGame,p:V2,eps=.055){
 const r=steer(g,p,eps);
 assert(r.after.remaining!<=eps,JSON.stringify(r));
 return r.after;
}
function lightWithRealHeavy(g:CampaignGame){
 const s=g.state,j=g.journey,h=s.hero,site=realm.sites.find(q=>q.id==='puzzle-1')!,wall=foldWallRoot(site);
 const flags=[...j.flags],crystals=j.crystals;
 const dx=wall.x-h.x,dz=wall.z-h.z,d=Math.hypot(dx,dz);
 for(let i=0;i<38;i++)g.step(input({x:.13*dx/d,z:.13*dz/d,heldAttack:true,edges:new Set(i===0?['attack']:[])}));
 const mark=s.chargeAim;assert(mark);
 assert(!j.flags.includes(latch),'holding is not release');
 g.step(input());update(g,32);
 const start=s.events.find(e=>e.kind==='heavy-start')!,impact=s.events.find(e=>e.kind==='heavy-impact')!,
 ok=s.events.filter(e=>e.kind==='break'&&e.targetId==='purple-fold-wall');
 assert.equal(ok.length,1);assert.equal(ok[0].tick,impact.tick);assert.equal(impact.tick-start.tick,13);
 assert(len(impact,mark)<1e-7);assert(foldTouch(site,impact,impact.radius!)!==null);
 assert.deepEqual(j.flags,[...flags,latch]);assert.equal(j.crystals,crystals);
 return {start:start.tick,impact:impact.tick,heavyToActualWall:foldTouch(site,impact,99)!.distance,radius:impact.radius};
}
const midpointFloor=(g:CampaignGame)=>{
 const h=g.state.hero;assert(signedLand(realm,h)>.25);
 assert(!walkable(id,h,.28,[]),'not a surrounding walkway falsely used as a crossing');
 assert(walkable(id,h,.32,g.journey.flags));
};
const record:any={};
test('actual intact-to-open heavy, marked deck across both water gaps, reverse into the real secret room, no loot',()=>{
 const g=begin(before);
 try{
  const start=summary(g);assert(!g.journey.flags.includes(latch));
  leg(g,exitFromWall);leg(g,apron);leg(g,seam);
  const blocked=steer(g,knee).after;
  assert(blocked.remaining!>1.7);assert(!g.journey.flags.includes(latch));
  assert(!g.state.events.some(e=>e.kind==='break'&&e.targetId==='purple-fold-wall'));
  leg(g,seam);leg(g,apron);leg(g,exitFromWall);
  leg(g,{x:before.hero.x,z:before.hero.z});
  const release=lightWithRealHeavy(g),wallet=g.journey.crystals,hp=g.state.hero.hp;
  const fromEcho=[leg(g,exitFromWall),leg(g,apron),leg(g,seam),leg(g,knee),leg(g,mid)];
  midpointFloor(g);
  fromEcho.push(leg(g,intersection),leg(g,midFar));midpointFloor(g);
  fromEcho.push(leg(g,far));assert.equal(g.journey.room,'共振柱连廊');
  const fromResonance=[leg(g,midFar)];midpointFloor(g);
  fromResonance.push(leg(g,intersection),leg(g,mid));midpointFloor(g);
  fromResonance.push(leg(g,knee),leg(g,seam),leg(g,apron),leg(g,exitFromWall));
  const secret=[leg(g,{x:39.86,z:-80.77}),leg(g,{x:41.8,z:-79.84}),leg(g,{x:43.35,z:-78.99}),leg(g,cofferApproach)];
  assert.equal(g.journey.room,'暖白折纸假墙后密室');
  assert.equal(g.state.context?.id,'chest');assert.equal(g.journey.crystals,wallet);assert.equal(g.state.hero.hp,hp);
  assert(!g.journey.flags.includes('puzzle:purple-bell'));assert(!g.journey.flags.includes('chest:purple-bell'));
  record.real={start,blocked,release,fromEcho,fromResonance,secret,flags:[...g.journey.flags],wallet};
 }finally{g.dispose();}
});
test('eight real dodge starts, including repeated pushes without recentering, never leave the deck',()=>{
 const g=begin(open);
 try {
  leg(g,apron);leg(g,seam);leg(g,knee);leg(g,mid);
  const epoch=g.state.epoch,hp=g.state.hero.hp,h=g.state.hero;
  const d=len(knee,intersection),f={x:(intersection.x-knee.x)/d,z:(intersection.z-knee.z)/d},n={x:f.z,z:-f.x};
  const directions=[n,n,{x:-n.x,z:-n.z},{x:-n.x,z:-n.z},f,{x:-f.x,z:-f.z},n,{x:-n.x,z:-n.z}];
  const results=[];
  for(let k=0;k<directions.length;k++){
   if([0,2,4,5,6].includes(k))leg(g,mid,.032);
   midpointFloor(g);
   while(h.stamina<58)update(g,32);
   const d=directions[k],before=summary(g),nextTick=g.state.tick+1;
   g.step(input({x:d.x,z:d.z,heldDodge:true,edges:new Set(['dodge'])}));
   const dodge=g.state.events.findLast(e=>e.kind==='dodge'&&e.source==='hero');
   assert(dodge&&dodge.tick>=nextTick-1);assert.equal(h.phase,'dodge');assert(Math.hypot(dodge.nx-d.x,dodge.nz-d.z)<1e-6);
   let maxOff=0,lowest=Infinity,steps=0;
   for(;steps<40;steps++){
    stable(g,hp,epoch);
    maxOff=Math.max(maxOff,routeDistance(h,bridge));
    lowest=Math.min(lowest,h.y-groundHeight(id,h));
    if(h.phase!=='dodge')break;
    g.step(input());
   }
   assert(steps>=15&&steps<32);
   assert(lowest>-.016);
   const end=summary(g);
   if(k!==4&&k!==5){assert(maxOff>.42,JSON.stringify([k,maxOff,end]));assert(maxOff<.57);midpointFloor(g);}
   else assert(len(h,before)>.88,JSON.stringify([k,before,end]));
   results.push({dodge:dodge.tick,direction:d,before,end,maxOff,lowest,steps,actualDistance:len(h,before)});
  }
  assert.equal(g.journey.crystals,62);record.rolls=results;
 }finally{g.dispose();}
});
test('all three true bells reachable after crossing, original corridor on both sides not blocked by the deck',()=>{
 const g=begin(open);
 try {
  leg(g,apron);leg(g,seam);leg(g,knee);leg(g,intersection);leg(g,far);
  // Exercise the old loop from the far abutment and both branches of the
  // intersecting existing vestibule-to-forge path, with the new bridge active.
  const oldPath=realm.routes.find(c=>c.id==='vestibule--resonance')!;
  const cross=realm.routes.find(c=>c.id==='vestibule--middle-forge')!;
  const oldRoute=[];
  for(const p of [...oldPath.points].reverse().slice(1))oldRoute.push(leg(g,p,.075));
  for(const p of cross.points.slice(1).filter(p=>walkable(id,p,.34,[]))){
   // The old forge arch's two feet do not belong to this bridge; follow the
   // normal route around those solid props, not into their direct centerline.
   route(g,p,.08);oldRoute.push(summary(g,p));
  }
  const spur=realm.routes.find(c=>c.id==='middle-forge--echo-wing')!;
  for(const p of spur.points.slice(1,-1))oldRoute.push(leg(g,p,.08));
  const bells=[];
  for(const site of realm.sites.filter(p=>p.kind==='puzzle')){
   // The actual bell sites have a safe E stance; use public walk and interact.
   route(g,site,.075);update(g,7);
   assert.equal(g.state.context?.id,site.id);g.step(input({edges:new Set(['interact'])}));update(g,40);
   const e=g.state.events.findLast(e=>e.kind==='chime-strike'&&e.targetId===site.id);
   assert(e);assert.equal(g.journey.puzzles[id],site.order);
   bells.push({...summary(g,site),order:site.order,tone:e.variant,receipt:e.tick});
  }
  assert(g.journey.flags.includes(latch));assert(g.journey.flags.includes('puzzle:purple-bell'));assert(!g.journey.flags.includes('chest:purple-bell'));
  assert.equal(g.journey.crystals,62);record.clear={oldRoute,bells};
 }finally{g.dispose();}
});
test('older physically earned bridge-edge diary and a freshly walked middle roundtrip remain legal after cold load',()=>{
 const a=begin(shoulder),b=new CampaignGame('low');
 try{
  assert(len(a.state.hero,shoulder.hero)<.01);assert(a.journey.flags.includes(latch));midpointFloor(a);
  const oldResult=summary(a);
  leg(a,knee);leg(a,mid);midpointFloor(a);update(a,5);
  const d=a.diary();assert(b.load(d));b.start();update(b,1);midpointFloor(b);
  assert(len(b.state.hero,d.hero)<.01);assert.equal(b.journey.crystals,62);
  assert(!b.state.events.some(e=>e.kind==='break'));
  record.cold={oldResult,fresh:summary(a),cold:summary(b)};
 }finally{a.dispose();b.dispose();}
});
test('same original suspended panels and floor footprint, unobstructed new marked centerline',()=>{
 const safe=(p:V2)=>walkable(id,p,.32,[latch]);
 assert(bridge.points.slice(1).every((p,i)=>line(p,bridge.points[i],safe)));
 const clearance=(p:V2)=>Math.min(...realm.colliders.map(c=>len(p,c)-c.r-radius));
 const minCenter=Math.min(...bridge.points.slice(1).flatMap((p,i)=>Array.from({length:121},(_,k)=>clearance(interp(bridge.points[i],p,k/120)))));
 assert(minCenter>.10,minCenter.toString());
 let oldLegal=0,wetPlankDiff=0;
 for(const r of [.28,radius])for(let i=0;i<=170;i++)for(let j=0;j<=200;j++){
  const p={x:37+i*.018,z:-81.16+j*.017};if(clearance(p)<r-radius-1e-10)continue;
  if(Math.min(signedLand(realm,p),routeDistance(p,old)-old.r)>-r+.004)continue;
  oldLegal++;assert(walkable(id,p,r,[latch]),'lost an old lawful position '+JSON.stringify([p,r]));
 }
 const panels=(p:V2,q:V2)=>{const n=Math.ceil(len(p,q)/.32);return Array.from({length:n},(_,i)=>interp(p,q,(i+.5)/n));};
 // The removed panels were indices 0..4. Every existing over-water plank keeps its original center.
 const prior=panels(old.points[0],knee).slice(5),retained=panels(seam,knee);
 assert.equal(retained.length,prior.length);
 for(let k=0;k<prior.length;k++)wetPlankDiff=Math.max(wetPlankDiff,len(prior[k],retained[k]));
 assert(wetPlankDiff<1e-12);
 assert(walkable(id,intersection,.32,[]),'original bypass remains independent');
 record.shape={minCenter,oldLegal,wetPlankDiff,unchangedPanels:prior.length,firstContactCollidersRetained:realm.colliders.length};
});
process.on('exit',()=>{if(process.env.RIPPLE_BRIDGE_RESULT)writeFileSync(process.env.RIPPLE_BRIDGE_RESULT,JSON.stringify(record,null,2)+'\n');});
