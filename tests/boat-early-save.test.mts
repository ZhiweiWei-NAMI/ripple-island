import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {Controls} from '../src/game/input.ts';
import {readyPhysics,len} from '../src/game/physics.ts';
import {validDiary} from '../src/game/simulation.ts';
import {ARCHIPELAGO,GLIDE_RINGS,sailable,islandAt,walkable,siteOf} from '../src/islands/world.ts';
import type {Diary} from '../src/game/simulation.ts';
import {parseDiary} from '../src/game/save.ts';
import {objective,WalkNotes} from '../src/presentation/quest.ts';
import {provenSailLanding,taskProof} from '../src/presentation/task-completion.ts';
import type {IslandId} from '../src/islands/contract.ts';
import {BERTH_RADIUS} from '../src/game/harbor.ts';
import {goSite,input,route} from './route-tools.ts';

await readyPhysics();
const source=(file:string)=>JSON.parse(readFileSync(new URL('./fixtures/'+file+'.json',import.meta.url),'utf8'));
const first=source('official-native-before-moon-first') as Diary;
const revisited=source('official-native-before-moon-revisit') as Diary;
const earnedFive=source('wind-vane-earned')['5'] as Diary;
const xy=({x,z}:{x:number;z:number})=>({x,z});
const landfall=(g:CampaignGame)=>g.state.events.filter(e=>e.kind==='landfall');
const copy=(g:CampaignGame):Diary=>{
 const d=parseDiary(JSON.stringify(g.diary()));
 assert.ok(d);return d;
};
const ledger=(d:Diary)=>({
 keys:d.journey!.keys,clears:d.journey!.clears,skills:d.journey!.skills,
 flags:d.journey!.flags,gathered:d.journey!.gathered,crystals:d.journey!.crystals,materials:d.journey!.materials,
 tradeStep:d.journey!.tradeStep,bellParcelGuide:d.journey!.bellParcelGuide,puzzles:d.journey!.puzzles,
 attempts:d.journey!.attempts,ending:d.journey!.ending,postcard:d.journey!.postcard,
 equipment:d.journey!.equipment,owned:d.journey!.owned,tea:d.tea,
 hp:d.hero.hp,stamina:d.hero.stamina,
});
function win<T>(target:EventTarget,exec:()=>T):T{
 const names=['window','HTMLInputElement','HTMLTextAreaElement','HTMLButtonElement'] as const;
 const prev=names.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
 for(const k of names)Object.defineProperty(globalThis,k,{configurable:true,value:k==='window'?target:class{}});
 try{return exec();}finally{names.forEach((k,i)=>{const p=prev[i];if(p)Object.defineProperty(globalThis,k,p);else Reflect.deleteProperty(globalThis,k);});}
}
function play(d?:Diary){
 const g=new CampaignGame('low'),s=g.state,windowMock=new EventTarget();
 if(d)assert.ok(g.load(d));
 g.start();const j=g.journey;
 let paused:Diary|undefined;
 const c=win(windowMock,()=>new Controls(()=>s.playing&&!s.paused,()=>{},()=>{
  // Same real pause/save sequence as main.tsx: close inputs, serialize the diary.
  g.pause(true);c.clear();paused=copy(g);
 }));
 const key=(type:string,code:string)=>{
  const e=new Event(type,{cancelable:true});Object.assign(e,{code,repeat:false});
  win(windowMock,()=>windowMock.dispatchEvent(e));
  return e;
 };
 const step=(n=1)=>{for(let k=0;k<n;k++)g.step(c.frame());};
 const interact=(touch=false)=>{
  if(touch){c.press('interact','touch');c.release('interact');step();}
  else{assert.ok(key('keydown','KeyE').defaultPrevented);step();key('keyup','KeyE');}
 };
 const pause=()=>{
  paused=undefined;
  assert.ok(key('keydown','Escape').defaultPrevented);key('keyup','Escape');
  assert.ok(paused&&s.paused);
  return paused as Diary;
 };
 const close=()=>{win(windowMock,()=>c.dispose());g.dispose();};
 return {g,s,j,c,step,interact,pause,close};
}
type Playing=ReturnType<typeof play>;
function board(q:Playing){
 goSite(q.g,'dock');q.interact();
 assert.equal(q.j.transition?.kind,'board');q.step(20);
 assert.equal(q.j.region,'sea');assert.equal(q.j.travel,'boat');
}
function approach(q:Playing,id:IslandId){
 route(q.g,ARCHIPELAGO[id].dock.water,.28);
 assert.equal(q.s.context?.id,'dock-in:'+id);
}
function afloat(d:Diary,depart:IslandId,visited:IslandId[],from:{x:number;z:number},yaw:number){
 assert.ok(validDiary(d));
 assert.equal(d.journey!.region,'sea');
 assert.equal(d.journey!.travel,'boat');
 assert.equal(d.journey!.island,depart);
 assert.deepEqual(d.journey!.visited,visited);
 assert.deepEqual(xy(d.hero),from);
 assert.deepEqual(d.journey!.boat,{...from,yaw,speed:0});
 assert.ok(sailable(d.hero,.42));
 assert.equal(d.journey!.transition,undefined);
 assert.equal(d.journey!.mooring,undefined);
}
function landFromCold(d:Diary,depart:IslandId,to:IslandId,firstVisit:boolean,touch=false){
 const q=play(d);
 try{
  assert.equal(q.j.region,'sea');
  assert.equal(q.j.island,depart);
  assert.deepEqual(ledger(copy(q.g)),ledger(d));
  assert.equal(landfall(q.g).length,0);
  assert.equal(q.s.hero.locomotion,'helm');assert.equal(q.j.boat.speed,0);
  if(q.s.context?.id!=='dock-in:'+to)approach(q,to);
  const notes=new WalkNotes(),beforeGoal=objective(q.s,'keys',notes)!;
  const before=taskProof(q.s,beforeGoal,'main',0)!;
  q.interact(touch);assert.equal(q.j.transition?.progress,0);
  q.step(19);assert.equal(q.j.region,'sea');assert.equal(landfall(q.g).length,0);
  const pending=taskProof(q.s,objective(q.s,'keys',notes)!,'main',0)!;
  assert.equal(pending.goal.id,beforeGoal.id);
  assert.equal(provenSailLanding(before,pending),null);
  q.step();assert.equal(q.j.region,'land');
  assert.equal(q.j.island,to);
  assert.equal(landfall(q.g).length,1);
  const event=landfall(q.g)[0];
  assert.deepEqual(event.landfall,{from:depart,to,via:'boat',firstVisit});
  assert.deepEqual(xy(q.s.hero),xy(ARCHIPELAGO[to].dock.land));
  const after=taskProof(q.s,objective(q.s,'keys',notes)!,'main',0)!;
  const stamp=provenSailLanding(pending,after);
  assert.equal(stamp?.from,firstVisit&&beforeGoal.id==='sail:'+to?beforeGoal.id:undefined);
  const post=q.pause();
  assert.ok(validDiary(post));
  assert.equal(post.journey!.region,'land');
  assert.equal(post.journey!.island,to);
  assert.equal(post.journey!.visited.filter(x=>x===to).length,1);
  const cold=play(post);
  try{
   assert.deepEqual(ledger(copy(cold.g)),ledger(post)); // read, before ordinary stamina regeneration
   cold.step(20);assert.equal(cold.j.island,to);assert.equal(cold.j.region,'land');
   assert.equal(landfall(cold.g).length,0);
   const coldProof=taskProof(cold.s,objective(cold.s,'keys',notes)!,'main',0)!;
   assert.equal(provenSailLanding(pending,coldProof),null);
  }finally{cold.close();}
  return {tick:event.tick,epoch:event.epoch,receipt:event.landfall,land:xy(post.hero),stamp:stamp?.from??null};
 }finally{q.close();}
}

test('a genuine first Moon ferry crossing is not spent by Escape saving before the first physical landfall',t=>{
 const q=play(first);
 try{
  q.step(32);assert.equal(q.s.context?.id,'dock-in:moon-shell');
  const from=xy(q.s.hero),yaw=q.j.boat.yaw,depart=q.j.island,before=[...q.j.visited];
  assert.equal(depart,'morning-moss');assert.equal(before.includes('moon-shell'),false);
  q.interact();q.step();
  assert.equal(q.j.transition?.progress,.05);
  assert.equal(q.j.region,'sea');assert.equal(q.j.island,depart);
  assert.deepEqual(q.j.visited,before);
  const progress=q.j.transition!.progress,saved=q.pause();
  assert.equal(landfall(q.g).length,0);
  t.diagnostic(JSON.stringify({input:'KeyE, one fixed step, Escape',tick:q.s.tick,actual:{from,hero:xy(q.s.hero),progress,visited:before,events:landfall(q.g).length},
   saved:{region:saved.journey?.region,island:saved.journey?.island,visited:saved.journey?.visited,hero:xy(saved.hero)}}));
  afloat(saved,depart,before,from,yaw);
  q.step(8);assert.equal(q.j.transition?.progress,.05);
  q.g.start();q.step(18);assert.equal(q.j.transition?.progress,.95);
  q.step();assert.equal(landfall(q.g).length,1);assert.equal(landfall(q.g)[0].landfall?.firstVisit,true);
  t.diagnostic(JSON.stringify({sameSession:{tick:q.s.tick,event:landfall(q.g)[0].landfall},cold:landFromCold(saved,depart,'moon-shell',true,true)}));
 }finally{q.close();}
});

test('all 20 pre-completion snapshots stay at the real skiff, across each open destination; land snapshots behave normally afterwards',t=>{
 const q=play();
 const results=[];
 try{
  for(const to of ['moon-shell','purple-bell','red-maple','wind-lantern','morning-moss'] as const){
   board(q);approach(q,to);q.step(36);
   assert.equal(q.j.mooring?.island,to);assert.equal(q.j.boat.speed,0);
   const from=xy(q.s.hero),yaw=q.j.boat.yaw,depart=q.j.island,before=[...q.j.visited];
   const moored=copy(q.g);afloat(moored,depart,before,from,yaw);
   const already=before.includes(to);
   q.interact(true);
   for(let tick=0;tick<20;tick++){
    const d=copy(q.g);
    assert.equal(q.j.transition?.progress,tick/20);
    assert.equal(q.j.region,'sea');
    assert.deepEqual(q.j.visited,before);
    afloat(d,depart,before,from,yaw);
    if(tick===0||tick===19){
     const resumed=play(d);
     try{
      assert.deepEqual(xy(resumed.s.hero),from);
      assert.equal(resumed.s.context?.id,'dock-in:'+to);
      assert.equal(landfall(resumed.g).length,0);
     }finally{resumed.close();}
    }
    if(already&&tick===19)assert.deepEqual(landFromCold(d,depart,to,false).receipt,
                                         {from:depart,to,via:'boat',firstVisit:false});
    q.step();
   }
   const completed=copy(q.g);
   assert.equal(completed.journey!.region,'land');assert.equal(completed.journey!.island,to);
   assert.deepEqual(landfall(q.g).at(-1)?.landfall,{from:depart,to,via:'boat',firstVisit:!already});
   results.push({target:to,depart,from,moored:true,stopped:20,completion:q.s.tick,jobFirst:!already});
  }
  t.diagnostic(JSON.stringify(results));
 }finally{q.close();}
});

test('interrupted boarding, genuine re-landings and an existing landed v2 diary retain their own meanings',t=>{
 const q=play(revisited);
 try{
  q.step(32);assert.equal(q.s.context?.id,'dock-in:moon-shell');
  q.interact(true);q.step(19);const from=q.j.island,before=[...q.j.visited];
  assert(before.includes('moon-shell'));const d=q.pause();
  t.diagnostic(JSON.stringify({revisit:landFromCold(d,from,'moon-shell',false)}));
  q.g.start();q.step();assert.equal(q.j.island,'moon-shell');
  goSite(q.g,'dock');q.interact();q.step(3);
  assert.equal(q.j.transition?.kind,'board');
  const boarding=q.pause();
  assert.ok(validDiary(boarding));
  assert.equal(boarding.journey!.region,'land');
  assert.equal(boarding.journey!.island,'moon-shell');
  assert.deepEqual(boarding.journey!.visited,before);
  assert.deepEqual(xy(boarding.hero),xy(ARCHIPELAGO['moon-shell'].dock.land));
  const legacy=play(source('five-seals-before-light'));
  try{
   assert.equal(legacy.j.island,'lighthouse-center');assert.equal(legacy.j.region,'land');
   assert.equal(landfall(legacy.g).length,0);
  }finally{legacy.close();}
 }finally{q.close();}
});

test('the five-seal lighthouse berth uses the same pause recovery; the existing airborne safe snapshot is unchanged',t=>{
 const a=play(earnedFive);
 try{
  assert.equal(a.j.keys.length,5);assert.equal(a.j.visited.includes('lighthouse-center'),false);
  board(a);approach(a,'lighthouse-center');
  const p=xy(a.s.hero),head=a.j.boat.yaw,depart=a.j.island,before=[...a.j.visited];
  a.interact(true);a.step(11);const saved=a.pause();
  afloat(saved,depart,before,p,head);
  t.diagnostic(JSON.stringify({fiveSeal:landFromCold(saved,depart,'lighthouse-center',true)}));
 }finally{a.close();}
 const x=play(earnedFive);
 try{
  goSite(x.g,'updraft');
  x.c.press('dodge','touch');x.step(12);x.c.release('dodge');
  assert.equal(x.j.gliding,true);
  const target=siteOf('lighthouse-center','updraft')!;
  let k=0,above=false;
  for(let n=0;n<550&&x.j.gliding;n++){
   const p=GLIDE_RINGS[k]??target,d=len(x.s.hero,p);
   if(d<(k<3?.45:1.15)){
    if(k<3){k++;continue;}
    assert.equal(islandAt(x.s.hero),'lighthouse-center');
    assert(walkable('lighthouse-center',x.s.hero,.32,x.j.flags));
    above=true;break;
   }
   x.g.step(input({x:(p.x-x.s.hero.x)/d,z:(p.z-x.s.hero.z)/d}));
  }
  assert(above);assert.equal(x.j.visited.includes('lighthouse-center'),false);
  const snapshot=x.pause();
  assert.ok(validDiary(snapshot));
  assert.equal(snapshot.journey!.region,'land');
  assert.equal(snapshot.journey!.island,'lighthouse-center');
  assert.equal(snapshot.journey!.visited.includes('lighthouse-center'),true);
  assert.equal(landfall(x.g).length,0);
  t.diagnostic(JSON.stringify({airUnchanged:true,threeRings:x.s.events.filter(e=>e.kind==='updraft').length,visited:snapshot.journey!.visited}));
 }finally{x.close();}
});

test('a real outer mooring stores the exact hull; restored unmoored hull can reacquire the berth without a snap or false visit',t=>{
 const q=play(first);
 try{
  const id='moon-shell',port=ARCHIPELAGO[id].dock,dock=port.water;
  const theta=Math.atan2(dock.z-port.land.z,dock.x-port.land.x)-Math.PI/2;
  q.step();
  // Drive across the live berth, then let go at its outer edge. The
  // real line may hold slightly beyond the normal unmoored prompt radius.
  let release=false;
  for(let n=0;n<80;n++){
   q.g.step(input({x:Math.cos(theta),z:Math.sin(theta),run:true}));
   const d=len(q.s.hero,dock);
   if(d>=1.73&&d<BERTH_RADIUS&&q.s.hero.speed>=2.2){release=true;break;}
  }
  assert(release);q.step(35);
  const from=xy(q.s.hero),yaw=q.j.boat.yaw,dist=len(from,dock),visited=[...q.j.visited],depart=q.j.island;
  assert(dist>BERTH_RADIUS&&dist<BERTH_RADIUS+1);
  assert.equal(q.j.mooring?.island,id);
  assert.equal(q.s.context?.id,'dock-in:'+id);
  q.interact();q.step();
  assert.equal(q.j.transition?.progress,.05);
  const saved=q.pause();afloat(saved,depart,visited,from,yaw);
  const cold=play(saved);
  try{
   assert.deepEqual(xy(cold.s.hero),from);assert.deepEqual(cold.j.visited,visited);
   assert.equal(cold.j.mooring,undefined);assert.notEqual(cold.s.context?.id,'dock-in:'+id);
   assert.equal(landfall(cold.g).length,0);
   let travelled=0,steps=0;
   while(cold.s.context?.id!=='dock-in:'+id&&steps++<180){
    const here=xy(cold.s.hero),r=len(here,dock),push=Math.min(1,Math.max(.15,r/2.4));
    cold.g.step(input({x:(dock.x-here.x)/r*push,z:(dock.z-here.z)/r*push}));
    travelled+=len(here,cold.s.hero);
    assert.ok(sailable(cold.s.hero,.42));
   }
   assert.equal(cold.s.context?.id,'dock-in:'+id);
   assert.ok(travelled>0&&travelled<3);assert.deepEqual(cold.j.visited,visited);
   cold.interact();cold.step(20);
   assert.deepEqual(landfall(cold.g).map(e=>e.landfall),[{from:depart,to:id,via:'boat',firstVisit:true}]);
   t.diagnostic(JSON.stringify({outerMooring:dist,normalLimit:BERTH_RADIUS,sameHull:from,realSteeringMeters:travelled,realSteeringSteps:steps,final:landfall(cold.g)[0].landfall}));
  }finally{cold.close();}
 }finally{q.close();}
});
