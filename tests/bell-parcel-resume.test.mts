import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {bellParcelSide,declineAutomaticBellGuide,leaveBellParcelRoute,bellPerformance,BellBreathGate} from '../src/game/bell-parcel.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {keeperSpeech} from '../src/game/npc-dialogue.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {parseDiary} from '../src/game/save.ts';
import type {Diary} from '../src/game/simulation.ts';
import {ARCHIPELAGO,siteOf} from '../src/islands/world.ts';
import {readPack} from '../src/presentation/pack-ledger.ts';
import {objective,WalkNotes} from '../src/presentation/quest.ts';
import {button,goSite,input,route} from './route-tools.ts';
const read=(name:string)=>readFileSync(new URL('./fixtures/'+name+'.json',import.meta.url),'utf8');
// 'carrying' is the same parsed pre-E route fixture used by independent A6 R2.
// The other fixture is the unmodified archived post-E export from both exact R2 browser runs.
const books=JSON.parse(read('earned-bell-parcel'));
const archived=read('earned-bell-parcel-r2-cold');
const map='red-maple';
await readyPhysics();
function load(source:Diary){
 const g=new CampaignGame('low'),d=parseDiary(JSON.stringify(source));assert.ok(d&&g.load(d));
 g.start();return g;
}
const copy=(g:CampaignGame)=>parseDiary(JSON.stringify(g.diary()))!;
const wait=(g:CampaignGame,n=8)=>{while(n--)g.step(input());};
const choice=(g:CampaignGame,lights=true)=>bellParcelSide(g.journey,'main',lights);
const goal=(g:CampaignGame)=>objective(g.state,'keys',new WalkNotes(),choice(g))!;
const bag=(g:CampaignGame)=>readPack(g.journey,g.tea).filter(x=>x.group==='换物').map(x=>x.name);
function third(){
 const g=load(books.carrying.diary);
 assert.deepEqual(bag(g),['走音的小海螺']);assert.equal(g.journey.bellParcelGuide,undefined);assert.equal(g.state.context?.id,'trade');wait(g);
 button(g,'interact');assert.equal(g.journey.tradeStep,3);assert.deepEqual(bag(g),['紫钟蜂糖罐']);assert.equal(choice(g),'trade');
 assert.equal(g.journey.bellParcelGuide?.side,'auto');assert.equal(goal(g).id,'trade:3:leave:purple-bell');
 return g;
}
function silent(g:CampaignGame){
 const s=g.state,gate=new BellBreathGate();assert.equal(keeperSpeech(s),null);assert.equal(bellPerformance(s),null);
 wait(g,70);assert.equal(gate.take(s,keeperSpeech(s)?.id,true),null);
}
test('R3 re-export of the real A6 route preserves automatic Maple on cold land, sea and landfall without replaying the gift',()=>{
 let g=third();
 try{
  const book=copy(g);g.dispose();g=load(book);silent(g);
  assert.equal(goal(g).title,'带糖罐去赤枫岛');assert.equal(goal(g).target,siteOf('purple-bell','dock'));
  goSite(g,'dock');button(g,'interact');wait(g,38);
  const sea=copy(g);g.dispose();g=load(sea);assert.equal(goal(g).id,'trade:3:sail:red-maple');assert.equal(goal(g).target,ARCHIPELAGO[map].dock.water);
  route(g,ARCHIPELAGO[map].dock.water,.24);button(g,'interact');wait(g,38);
  const landed=copy(g);g.dispose();g=load(landed);assert.equal(goal(g).id,'trade:3:give:red-maple');assert.deepEqual(bag(g),['紫钟蜂糖罐']);
  goSite(g,'trade');button(g,'interact');assert.equal(g.journey.tradeStep,4);assert.deepEqual(bag(g),['踩扁的砖红纸风车']);assert.equal(g.journey.bellParcelGuide,undefined);
  const exchanged=copy(g);g.dispose();g=load(exchanged);assert.equal(choice(g),'main');assert.ok(!goal(g).id.startsWith('trade:'));
 }finally{g.dispose();}
});
test('each deliberate choice, including guide off, survives a portable reload and does not re-arm auto',()=>{
 for(const want of ['main','field','secret','trade','off'] as const){
  const opening=third();
  if(want==='off'){assert.equal(choice(opening,false),'main');assert.ok(declineAutomaticBellGuide(opening.journey,'main',false));assert.equal(declineAutomaticBellGuide(opening.journey,'main',true),false);}
  else assert.ok(leaveBellParcelRoute(opening.journey,want));
  const d=copy(opening);opening.dispose();const resumed=load(d);
  try{
   assert.equal(choice(resumed),want==='off'?'main':want);assert.notEqual(resumed.journey.bellParcelGuide?.side,'auto');silent(resumed);
   if(want==='field'||want==='secret'){
    goSite(resumed,'dock');button(resumed,'interact');wait(resumed,38);route(resumed,ARCHIPELAGO[map].dock.water,.24);button(resumed,'interact');wait(resumed,38);
    assert.equal(resumed.journey.island,map);assert.equal(choice(resumed),'main','local side choices never spill onto a new island');
   }
  }finally{resumed.dispose();}
 }
});
test('ambiguous old or inconsistent archives, empty hands, exchanged jar and finished chain never steal the main goal',()=>{
 const old=parseDiary(archived)!;
 assert.ok(old);assert.equal(old.journey!.tradeStep,3);assert.ok(old.journey!.flags.includes('trade:2'));assert.equal(old.journey!.bellParcelGuide,undefined);
 const g=load(old);try{assert.deepEqual(bag(g),['紫钟蜂糖罐']);assert.equal(choice(g),'main');silent(g);}finally{g.dispose();}
 const opening=third();
 const withGuide=copy(opening);opening.dispose();
 const withoutReceipt=structuredClone(withGuide);withoutReceipt.journey!.flags=withoutReceipt.journey!.flags.filter(f=>f!=='trade:2');
 const noJar=structuredClone(withGuide);noJar.journey!.tradeStep=2;
 const replaced=structuredClone(withGuide);replaced.journey!.tradeStep=4;replaced.journey!.flags.push('trade:3');
 const complete=structuredClone(withGuide);complete.journey!.tradeStep=6;complete.journey!.flags.push('trade:3','trade:4','trade:5');
 for(const d of [books.empty.diary,withoutReceipt,noJar,replaced,complete]){
  const h=load(d);try{assert.equal(choice(h),'main');assert.equal(bellPerformance(h.state),null);assert.ok(!leaveBellParcelRoute(h.journey,'trade'));}finally{h.dispose();}
 }
 const invalid=structuredClone(withGuide);Object.assign(invalid.journey!,{bellParcelGuide:{side:'other',island:'purple-bell'}});assert.equal(parseDiary(JSON.stringify(invalid)),null);
});
