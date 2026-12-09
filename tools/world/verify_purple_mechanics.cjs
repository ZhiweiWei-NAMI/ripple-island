'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const R=path.resolve(__dirname,'../..'),from=(s)=>require(path.join(R,s));require(path.join(R,'src/world/purple-geometry.js'));
const create=from('src/game/purple-mechanics.js'),Q=from('src/world/purple-rules.json'),Y=.78,L={outside:from('src/world/purple-bell-outside.design.json'),interior:from('src/world/purple-bell-interior.design.json')};
let saves=[],events=[],audio=[];
const fresh=s=>{saves=[];events=[];audio=[];return create(L,Q,{saved:s,persist:q=>saves.push(q),event:e=>events.push(e),audio:n=>audio.push(n)});};
const saved=(surface,x,y,flags={})=>({schema:Q.save.schema,surface,x,y,flags,dirX:0,dirY:-1});
const report={stage:'pure 60Hz simulation; generated control quantities, no real DOM',walks:[],tests:{}};
const d=(a,[x,y])=>Math.hypot(a.x-x,(a.y-y)/Y),run=(g,n,i={})=>{for(let j=0;j<n;j++)g.step(i);};
function drive(g,goal,{radius=2,max=500,sc,guard}={}){
 let n=0;
 while(d(g.stage(),goal)>radius&&n<max){
  const s=g.stage();if(sc&&sc(s))break;
  const dx=goal[0]-s.x,dy=(goal[1]-s.y)/Y,l=Math.hypot(dx,dy),m=Math.min(1,l/6);
  g.step({x:dx/l*m,y:dy/l*m,guard:!!guard});n++;
 }
 const s=g.stage();assert(n<max||sc?.(s),JSON.stringify({goal,surface:s.surface,pos:[s.x,s.y],dist:d(s,goal),phase:s.encounter.phase}));
 return n;
}
function follow(g,pts,c){
 let t=0;for(const p of pts)t+=drive(g,p,c);
 return t;
}
function points(S,a){
 const p=[];
 for(let i=1;i<a.length;i++){
  const s=a[i-1],t=a[i],e=L[S].corridors.find(e=>e.a===s&&e.b===t||e.a===t&&e.b===s);
  p.push(...(e.a===s?e.points:e.points.slice().reverse()).slice(i>1?1:0));
 }
 return p;
}
for(const S of Object.keys(L))for(const key of ['loopClockwise','loopCounterclockwise','alternateLoop']){
 const route=L[S].acceptance[key],pts=points(S,route),g=fresh(saved(S,...pts[0]));
 const n=follow(g,pts),s=g.stage();
 assert.equal(s.surface,S);assert.equal(s.stats.attacks,0);assert.equal(s.stats.damage,0);assert.equal(s.stats.transfers,0);
 assert.equal(s.bossActive,false);assert.equal(s.field.active,false);
 for(const r of route)assert(s.seenAll.includes(S+':'+r),r);
 report.walks.push({surface:S,loop:key,ticks:n,seconds:n/60,zeroAttacks:true,zeroDamage:true,visited:s.seenAll});
}
// Portal starts and returns by ordinary movement only; two offset tests with
// an immediate turn during the rendering transition, not waiting to unlock.
{
 const g=fresh(),e=L.outside.corridors.find(a=>a.a==='stairs'&&a.b==='entrance');
 follow(g,e.points);drive(g,[1068,333]);run(g,10);const old=g.stage();
 g.step({act:true});assert.equal(g.stage().surface,'outside');assert.equal(g.stage().stats.transfers,0);
 run(g,20,{y:-1});
 let s=g.stage();assert.equal(s.surface,'interior');assert(s.dirY<-.99);assert(s.portal.active||events.some(e=>e.type==='portal-crossed'));
 drive(g,[262,893]);run(g,25,{y:1});s=g.stage();assert.equal(s.surface,'outside');assert(s.dirY>.99);
 const ev=events.filter(e=>e.type==='portal-crossed');assert.equal(ev.length,2);assert(Math.abs(ev[0].toFoot[0]-259-ev[0].fromFoot[0]+1065)<1e-7);
 assert.equal(ev[0].facing[1],-1);assert.equal(ev[1].facing[1],1);assert(saves.some(p=>p.surface==='interior')&&saves.some(p=>p.surface==='outside'));assert.equal(s.stats.attacks,0);
 const b=fresh(saved('outside',1065,320));let cut=null;for(let i=0;i<12&&!cut;i++){b.step({y:-1});if(b.stage().surface==='interior')cut=b.stage();}
 assert(cut?.portal.active);run(b,13,{y:1});
 assert.equal(b.stage().surface,'outside');assert.equal(b.stage().stats.transfers,2);
 report.tests.portal={noClickCrossing:true,source:[old.x,old.y],events:ev,immediateReturnUnderTransition:true};
}
{
 const g=fresh(saved('interior',407,365));
 const use=(id)=>{drive(g,L.interior.pins[id].xy);run(g,10);g.step({act:true});};
 use('secret-wall');assert(!g.stage().wall.open);assert(events.some(e=>e.type==='paper-wall-cold'));
 use('mid-chime');use('small-chime');assert.equal(g.stage().bells.step,0);
 for(const k of Q.bells.order)use(k);
 const s=g.stage();assert(s.bells.solved);assert(!s.wall.open);assert(s.bells.pulse>.95);
 assert.deepEqual(audio.filter(Number.isFinite),[330,495,220,495,330]);
 use('secret-wall');assert(g.stage().wall.open);
 follow(g,L.interior.corridors.find(e=>e.b==='secret').points.slice(1));
 use('optional-box');use('optional-box');assert.equal(events.filter(e=>e.type==='finite-paid'&&e.id==='optional-box').length,1);
 const state=g.serialize();assert(state.flags.wallOpen&&state.flags.boxOpened);
 const a=fresh(state);assert(a.stage().wall.open);assert(a.stage().spentNodes.includes('optional-box'));
 assert(!events.some(e=>e.type==='paper-wall-changed'||e.type==='finite-paid'));
 report.tests.bells={incorrectReset:true,threeFrequenciesHz:[220,330,495],doorOnlyOnNearAction:true,lootNotDuplicated:true,saveReload:true};
}
for(const stage of ['chase','telegraph','attack','recover']){
 const g=fresh(saved('interior',1244,465));follow(g,[[stage==='chase'?1277:1312,465]]);
 run(g,1);assert(g.stage().bossActive);
 let i=0;while(g.stage().encounter.phase!==stage&&i<400){run(g,1);i++;}
 const before=g.stage();assert.equal(before.encounter.phase,stage);
 const s=g.serialize();assert.deepEqual([s.x,s.y],L.interior.pins['arena-safe'].xy);
 const oldE=before.encounter.epoch;
 // The boss position and targeted rings must stay contained in original hall.
 for(const a of before.actors.filter(a=>a.id==='greatbell')){assert(g.K.open.inArena(a.x,a.y,38));assert(a.x>=1270+Q.boss.retreatDepth+38-1e-5);}
 let max=70;while(g.stage().bossActive&&max--)g.step({x:-1});
 const out=g.stage();assert(!out.bossActive,'did not leave '+stage);assert(out.x<1270);
 assert.equal(out.effects.filter(e=>e.scope==='boss').length,0);
 assert(!out.actors.some(a=>a.id==='greatbell'));
 const end=events.find(e=>e.type==='encounter-end'&&e.epoch===oldE);assert(end);
 run(g,100);assert.equal(g.stage().hp,out.hp,'stale FX dealt damage');assert(!g.stage().bossActive);
 assert.equal(end.fromPhase,stage);
 const branch={phaseBeforeRetreat:stage,phaseOnActualExit:end.fromPhase,effectCountBefore:before.effects.filter(e=>e.scope==='boss').length,clearedEffects:end.clearedEffects,hpHeldAfterExit:true,gateX:end.x};
 drive(g,[1311,465]);assert(g.stage().bossActive&&g.stage().encounter.epoch>oldE);assert.equal(g.stage().bossHp,Q.boss.maxHp);
 (report.tests.retreat||=[]).push(branch);
}
// Gameplay win: attack input resolves front hits as chip damage, then leave and
// re-enter. In the final fight the runner uses the visible behind-shell region,
// not a health or victory write, to land the opening.
{
 const g=fresh(saved('interior',1241,465));drive(g,[1310,465]);assert(g.stage().bossActive);
 let loop=0;let chip=null;while(!chip&&loop++<150){
  const s=g.stage(),b=s.actors.find(a=>a.id==='greatbell');
  if(!b)break;
  if(d(s,[b.x,b.y])>64){const dx=b.x-s.x,dy=(b.y-s.y)/Y,l=Math.hypot(dx,dy);g.step({x:dx/l,y:dy/l,guard:true});}
  else g.step({x:1,y:0,attack:true,guard:true});
  chip=events.find(e=>e.type==='boss-hit'&&!e.weak);
 }
 assert(chip&&chip.damage===Q.boss.brassChip);
 assert(g.stage().bossActive);
 let iter=0,hitWeak=0,eng=0,attTimes=[];
 const playerRoute=(s,b)=>{
  const away={x:(s.x-b.x),y:(s.y-b.y)/Y},rad=Math.hypot(away.x,away.y),face={x:b.dirX,y:b.dirY};
  const weak={x:b.weakX,y:b.weakY};
  const px=b.x-face.x*69,py=b.y-face.y*69*Y;
  const dp=(away.x*face.x+away.y*face.y)/(rad||1);
  if(b.weakOpen&&dp<-.40&&d(s,[weak.x,weak.y])<50&&rad>46){
   const dx=weak.x-s.x,dy=(weak.y-s.y)/Y,l=Math.hypot(dx,dy);
   return {x:dx/l*.16,y:dy/l*.16,attack:true,guard:true};
  }
  if(b.phase==='attack'||b.phase==='telegraph'){
   // From just outside pulse radius or through the ring using guard.
   if(dp<-.72&&rad>56&&rad<79)return {guard:true};
  }
  let q=[px,py];
  if(dp>-.80){
   const aa=Math.atan2(away.y,away.x),ww=Math.atan2(-face.y,-face.x),turn=((ww-aa+3*Math.PI)%(2*Math.PI)-Math.PI)>0?1:-1;
   q=[b.x+79*Math.cos(aa+turn*.40),b.y+79*Y*Math.sin(aa+turn*.40)];
  }
  q=[Math.max(1302,Math.min(1640,q[0])),Math.max(295,Math.min(638,q[1]))];
  const dx=q[0]-s.x,dy=(q[1]-s.y)/Y,l=Math.hypot(dx,dy);
  return {x:(dx/(l||1))*Math.min(1,l/8),y:(dy/(l||1))*Math.min(1,l/8),guard:b.phase!=='recover'&&s.stamina>29,tea:s.hp<44};
 };
 while(iter++<6500&&!g.stage().bossCleared){
  const s=g.stage(),b=s.actors.find(a=>a.id==='greatbell');
  if(!b){drive(g,[1315,465]);eng++;continue;}
  g.step(playerRoute(s,b));
  if(g.stage().stats.weakHits>hitWeak){hitWeak++;attTimes.push(g.stage().simTick);}
 }
 const s=g.stage();assert(s.bossCleared,JSON.stringify({bossHp:s.bossHp,hitWeak,attTimes,iter,eng,stats:s.stats,pos:[s.x,s.y],actor:s.actors.find(a=>a.id==='greatbell')}));
 assert.equal(s.stats.awards,1);assert.equal(events.filter(e=>e.type==='seal-awarded').length,1);
 assert(!s.bossActive&&s.sealEarned&&s.skillUnlocked);assert(s.stats.weakHits>0&&s.bossHp===0);
 const p=g.serialize(),h=fresh(p);assert(h.stage().sealEarned);assert(!h.stage().bossActive);
 follow(h,[[1314,465],[1225,465],[1324,465],[1428,446]]);
 h.step({act:true});run(h,100,{attack:true});
 assert(!h.stage().bossActive);assert.equal(h.stage().stats.awards,0);assert(!events.some(e=>e.type==='seal-awarded'));
 report.tests.victory={initialBrassChip:chip.damage,weakOpeningDamage:Q.boss.weakHit,hitWeak,actualTicks:s.simTick,reloadNoPay:true,reentryNoRespawn:true};
}
{
 const g=fresh(saved('interior',961,565));
 const e=L.interior.corridors.find(e=>e.b==='optional-hunt').points;
 follow(g,e);assert(g.stage().field.active);assert(g.stage().actors.some(a=>a.id==='bat'&&a.z===4));
 for(let j=0;j<30;j++)g.step({x:1,y:-1});
 const fs=g.stage();for(const a of fs.actors.filter(a=>['bat','bellbeast'].includes(a.id)))assert(d(a,L.interior.fieldEncounter.footprint.center)<77);
 follow(g,e.slice().reverse());assert(!g.stage().field.active);assert.equal(g.stage().effects.filter(f=>f.scope==='field').length,0);
 report.tests.field={optionalByActualFoot:true,groundConstrainedActors:true,visualZOnlyBat:true,clearedAtExit:true};
}
report.verdict='PASS';
const out=process.argv[2]||path.join(R,'qa/world/purple-mechanics.json');
fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({report:out,tests:Object.keys(report.tests),moves:report.walks.map(r=>[r.surface,r.loop,r.seconds])}));
