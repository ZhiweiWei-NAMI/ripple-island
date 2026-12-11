import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {Vector3,Quaternion} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {NightWatchCrab} from '../src/actors/NightWatchCrab.ts';
import {CourierPose} from '../src/actors/pose.ts';
import {makeCourier} from '../src/actors/courier.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {WORLD} from '../src/game/contract.ts';
import {validDiary} from '../src/game/simulation.ts';
import {dist,groundHeight,siteOf,walkable} from '../src/islands/world.ts';
import {WIND_REST,overWindSeat,windBenchBlocks} from '../src/islands/world-data/wind-rest.ts';
import {input,goSite,route,button} from './route-tools.ts';

await readyPhysics();
const id='wind-lantern',site=siteOf(id,'rest')!;
const offset=(x:number,z:number)=>({x:site.x+x,z:site.z+z});
const book=(n:string)=>JSON.parse(readFileSync(new URL('./fixtures/'+n+'.json',import.meta.url),'utf8'));
const seed=book('earned-wind-sand-at-old-corridor');
const run=(g:CampaignGame,n:number,fr=input())=>{for(let i=0;i<n;i++)g.step(fr);};
function open(d=seed) {const g=new CampaignGame('low');assert(g.load(d));g.start();return g;}
const vitals=(g:CampaignGame)=>[g.state.hero.hp,g.state.hero.stamina,g.tea];
const movement=(g:CampaignGame)=>{const {x,z,yaw,grounded,phase,phaseT,speed}=g.state.hero;return {x,z,yaw,grounded,phase,phaseT,speed};};
const emitDir=process.env.RIPPLE_NIGHT_REST_RECEIPT;
function save(name:string,content:unknown){
 if(!emitDir)return;mkdirSync(emitDir,{recursive:true});writeFileSync(emitDir+'/'+name+'.json',JSON.stringify(content,null,2)+'\n');
}
const noSideEffects=(g:CampaignGame)=>({
 flags:[...g.journey.flags],crystals:g.journey.crystals,kept:[...g.journey.keys],trade:g.journey.tradeStep,
 materials:g.journey.materials,marker:g.journey.keeperTalk?.spokenTo,
});
function runDamage(g:CampaignGame){
 button(g,'tea');assert.deepEqual(vitals(g),[100,100,2]);
 goSite(g,'skirmish');button(g,'interact');assert.equal(g.journey.encounter,'field');
 route(g,{x:2.77,z:-.45},.15);
 for(let k=0;k<235&&g.state.hero.hp>77;k++)g.step(input());
 const hurts=g.state.events.filter(e=>e.kind==='hurt'&&e.target==='hero').map(e=>[e.tick,e.health?.before,e.health?.after]);
 assert(hurts.length&&g.state.hero.hp<90&&g.state.hero.hp>0);
 route(g,WORLD.arena.exit,.38);button(g,'interact');
 assert.equal(g.journey.region,'land');assert.equal(g.state.boss,null);
 return hurts;
}

test('actual tea, voluntary harm and K precede one seated refill/save, real bones nod and feet leave the solid board',()=>{
 const g=open(),r=makeCourier(),pose=new CourierPose(r),crab=new NightWatchCrab(),calmCrab=new NightWatchCrab();
 const s=g.state,h=s.hero,proof:Record<string,unknown>={};
 const frames:unknown[]=[],pos=new Vector3(),q=new Quaternion(),head='wind-rest.night-watch-skin.head.PEEK';
 const mask=r.skin.geometry.userData.courierSourceParts;
 const show=()=>{pose.update(s);crab.update(s);calmCrab.update(s,true);};
 const min=(key:string,onlyOnBoard=false)=>{
  const bounds=mask[key];let y=Infinity,at=[];
  for(let i=bounds[0];i<bounds[1];i++){
   r.skin.getVertexPosition(i,pos).applyMatrix4(r.skin.matrixWorld);
   if((!onlyOnBoard||overWindSeat(site,pos.x,pos.z))&&pos.y<y){y=pos.y;at=pos.toArray();}
  }
  return {y,at};
 };
 const heights=()=>({
  shorts:min('01 • Under tunic & shorts',true),
  soleL:min('Boot • grounded layered sole L'),soleR:min('Boot • grounded layered sole R'),
 });
 const headAt=(c:NightWatchCrab)=>c.group.getObjectByName(head)!;
 const snapshot=()=>({t:s.tick,hero:movement(g),stats:vitals(g),receipt:s.windRest&&{...s.windRest},
  nod:crab.group.userData.restNod, head:headAt(crab).getWorldQuaternion(q).toArray(),
  gaze:headAt(crab).getWorldPosition(pos).toArray(), bearing:heights(), revision:g.saveRevision});
 try{
  proof.hurts=runDamage(g);route(g,offset(-2.34,.50),.042);run(g,6);
  const approach=g.diary();assert(validDiary(approach));assert(h.hp<90&&g.tea===2);
  save('earned-damaged-rest-approach',approach);
  proof.beforeK={t:s.tick,hero:movement(g),vitals:vitals(g)};show();
  g.step(input({x:1,edges:new Set(['dodge'])}));assert.equal(h.phase,'dodge');show();
  while(h.phase==='dodge'){g.step(input());show();}
  assert.equal(s.context?.id,'rest');assert(h.stamina<100);
  assert.equal(crab.group.userData.restNod.amount,0);
  proof.beforeE=snapshot();const pre=vitals(g),inventory=noSideEffects(g);
  button(g,'interact');show();const e=s.tick;
  assert.equal(h.phase,'rest');assert.equal(s.windRest?.seatedTick,undefined);assert.deepEqual(vitals(g),pre);
  frames.push(snapshot());
  for(let age=1;age<WIND_REST.seatAge;age++){
   g.step(input());show();
   assert.equal(s.windRest?.seatedTick,undefined);
   assert(h.hp===pre[0]&&g.tea===pre[2]&&h.stamina<100);
  }
  const rev=g.saveRevision;frames.push(snapshot());
  g.step(input());show();
  assert.equal(s.tick-e,WIND_REST.seatAge);assert.equal(s.windRest?.seatedTick,s.tick);
  assert.deepEqual(vitals(g),[100,100,g.journey.teaMax]);assert(g.saveRevision>rev);
  assert.equal(h.grounded,true);assert(dist(h,site)<.008);assert.deepEqual(noSideEffects(g),inventory);
  const event=snapshot();frames.push(event);
  const seatTop=groundHeight(id,site)+WIND_REST.top,P=heights();
  assert(Math.abs(P.shorts.y-seatTop)<.0015,JSON.stringify(P));
  assert(P.soleL.y>-.006&&P.soleL.y<.016&&P.soleR.y>-.006&&P.soleR.y<.016,JSON.stringify(P));
  const still=headAt(crab).getWorldQuaternion(new Quaternion()),stillCalm=headAt(calmCrab).getWorldQuaternion(new Quaternion());
  const eye=crab.group.getObjectByName('wind-rest.night-watch-skin.eye.L')!,eyePos=eye.getWorldPosition(new Vector3());
  const saved=g.diary(),round=open(saved);
  try {
   assert(validDiary(saved));assert.equal(saved.lookout,true);assert(!('windRest'in saved)&&!('windRest'in saved.journey!));
   assert.deepEqual(vitals(round),[100,100,g.journey.teaMax]);assert.deepEqual(round.diary(),saved);
   assert.equal(round.state.hero.phase,'idle');assert.equal(round.state.windRest,undefined);
   const reloadCrab=new NightWatchCrab();reloadCrab.update(round.state);assert.equal(reloadCrab.group.userData.restNod.amount,0);reloadCrab.dispose();
  } finally { round.dispose(); }
  save('earned-rest-autosave-state',saved);
  // A second E during the same sit may not re-credit or restart its acknowledgement.
  button(g,'interact');show();assert.equal(s.windRest?.seatedTick,event.t);
  for(let i=0;i<9;i++){g.step(input());show();}
  const yaw=headAt(crab).getWorldQuaternion(new Quaternion()).angleTo(still);
  const calmYaw=headAt(calmCrab).getWorldQuaternion(new Quaternion()).angleTo(stillCalm);
  const eyeDip=eyePos.y-eye.getWorldPosition(new Vector3()).y;
  assert(yaw>.48&&calmYaw>.40&&eyeDip>.075,JSON.stringify({yaw,calmYaw,eyeDip}));
  frames.push(snapshot());
  proof.nod={angle:yaw,calmAngle:calmYaw,eyeDip,t:s.tick};
  // Request the way out now. The shoes wait for a complete rise, then the
  // same held input works without a dead step, snap or new interact.
  const where={x:h.x,z:h.z};
  for(let i=0;i<WIND_REST.standTicks;i++){
   g.step(input({z:1}));show();assert.equal(h.phase,'rest');assert(dist(h,where)<.006);
  }
  frames.push(snapshot());g.step(input({z:1}));show();
  assert.equal(h.phase,'walk');assert(h.z>where.z);assert(h.grounded);assert(walkable(id,h,.32,g.journey.flags));
  for(let i=0;i<16;i++){g.step(input({z:1}));show();}
  assert(h.z-where.z>.62);assert.equal(crab.group.userData.restNod.amount,0);
  frames.push(snapshot());save('source-animation-and-physics-receipt',{...proof,frames,seatTop});
 }finally{g.dispose();r.dispose();crab.dispose();calmCrab.dispose();}
});

test('reach and real bench forbid rear refill and false nod; backward input can stand and then escape sideways',()=>{
 const g=open(),crab=new NightWatchCrab(),s=g.state,h=s.hero;
 try{
  assert(walkable(id,site,.34));assert(windBenchBlocks(site,offset(0,WIND_REST.benchZ),.32));
  route(g,offset(.847,-.345),.013);run(g,2);
  assert.equal(s.context?.id,'rest');assert.match(s.context!.detail,/正面/);
  const old=vitals(g);button(g,'interact');run(g,5);crab.update(s);
  assert.deepEqual(vitals(g),old);assert.notEqual(h.phase,'rest');assert.equal(s.windRest,undefined);
  assert.match(g.message,/正面/);assert.equal(crab.group.userData.restNod.amount,0);
  save('earned-rear-negative',g.diary());
  route(g,offset(.79,.22),.03);route(g,offset(.22,.19),.03);run(g,6);
  assert.equal(s.context?.id,'rest');button(g,'interact');run(g,WIND_REST.seatAge);
  assert.equal(s.windRest?.seatedTick,s.tick);
  const where={x:h.x,z:h.z};run(g,46,input({z:-1}));
  assert.notEqual(h.phase,'rest');assert(h.grounded);
  assert(Math.abs(h.z-where.z)<.051,'stays outside the rear board');
  assert(walkable(id,h,.32));run(g,16,input({x:-1,z:.25}));assert(h.x<where.x-.40,'sideways input immediately leaves the board');
 }finally{g.dispose();crab.dispose();}
});

test('real old saves on the former bench and on the new planks both resume without replaying the nod',()=>{
 for(const [source,blocked] of [['wind-rest-real-legacy-seat',false],['wind-rest-real-before-new-planks',true]] as const){
  const d=book(source),g=open(d),crab=new NightWatchCrab();
  try{
   assert.equal(windBenchBlocks(site,d.hero,.28),blocked);
   assert(dist(g.state.hero,d.hero)<(blocked?.56:.0001));
   assert(walkable(id,g.state.hero,.32));assert.deepEqual(vitals(g),[d.hero.hp,d.hero.stamina,d.tea]);
   assert.deepEqual(g.diary().journey,d.journey);
   assert.equal(g.state.windRest,undefined);crab.update(g.state,true);
   assert.equal(crab.group.userData.restNod.amount,0);
  }finally{g.dispose();crab.dispose();}
 }
});
