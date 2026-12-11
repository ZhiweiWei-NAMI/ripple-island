import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Group,Object3D,Scene} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {OUTER,TRADES,type OuterId} from '../src/game/campaign-types.ts';
import {keeperSpeech,KEEPER_RECOVERY_TICKS} from '../src/game/npc-dialogue.ts';
import {ARCHIPELAGO} from '../src/islands/world.ts';
import {button,goSite,input,route} from './route-tools.ts';
import {fitKeeperStamp,keeperStampTrack,STAMP_SIZE,STAMP_TICKS} from '../src/presentation/keeper-emote.ts';
import type {ScreenSpeaker} from '../src/presentation/npc-sight.ts';
await readyPhysics();
const wait=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};
function reach(g:CampaignGame,id:OuterId){
 if(g.journey.island!==id){
  goSite(g,'dock');button(g,'interact');wait(g,34);assert.equal(g.journey.region,'sea');
  route(g,ARCHIPELAGO[id].dock.water,.27);button(g,'interact');wait(g,34);
 }
 goSite(g,'trade');assert.equal(g.state.context?.id,'trade');assert.equal(keeperSpeech(g.state),null);
}
function talk(g:CampaignGame){
 button(g,'interact');const l=keeperSpeech(g.state);assert.ok(l);return l;
}
function readOut(g:CampaignGame){
 const l=keeperSpeech(g.state);assert.ok(l);
 for(let i=0;i<=8&&keeperSpeech(g.state);i++){
  const p=keeperSpeech(g.state)!;assert.equal(p,l);assert.equal(p.emotion,l.emotion);
  button(g,'interact');
 }
 assert.equal(keeperSpeech(g.state),null);wait(g,KEEPER_RECOVERY_TICKS+1);
}
function rig(name:string){
 const scene=new Scene(),body=new Group(),head=new Object3D();body.userData.asset=name;
 head.name='moss.trader.'+name+'.gaze';body.add(head);scene.add(body);return {scene,body,head};
}
test('four stamps are chosen by the accepted story branch, not the rendered words: five real itineraries, unknown and actual revisits',()=>{
 const g=new CampaignGame('low');g.start();
 try{
  // Introductions and missing-item revisits with no trade, even after reloading.
  for(const id of OUTER.slice(1)){
   reach(g,id);assert.ok(g.journey.keeperTalk?.fromStart&&!g.journey.keeperTalk.spokenTo.includes(id));
   const a=talk(g);assert.equal(a.emotion,'hello');assert.equal(g.journey.tradeStep,0);readOut(g);
   assert.ok(g.load(g.diary()));wait(g,3);const b=talk(g);
   assert.equal(b.emotion,'request');assert.equal(g.journey.tradeStep,0);readOut(g);
  }
  // 6 actual rewards. A first conversation at the stall and a payout may coincide.
  for(const [i,id] of [...OUTER,OUTER[0]].entries()){
   reach(g,id);const a=talk(g);assert.equal(a.emotion,i===0?'hello':'thanks');assert.equal(g.message,'换到了「'+TRADES[i]+'」。');
   const owned=structuredClone(g.journey.owned);assert.equal(g.journey.tradeStep,i+1);readOut(g);
   const b=talk(g);assert.notEqual(b.id,a.id);assert.equal(b.emotion,'chat');
   assert.equal(g.journey.tradeStep,i+1);assert.deepEqual(g.journey.owned,owned);readOut(g);
  }
  assert.deepEqual(g.journey.owned.charm.filter(x=>x===5),[5]);assert.ok(!JSON.stringify(g.diary()).includes('"emotion"'));
  // The real v2 replay contains no conversation ledger. No claimed first meeting.
  const legacy=JSON.parse(fs.readFileSync(new URL('./fixtures/wind-edge-real-replay.json',import.meta.url),'utf8')).book;
  assert.ok(g.load(legacy));reach(g,'red-maple');assert.equal(g.journey.keeperTalk,undefined);
  assert.equal(talk(g).emotion,'request');readOut(g);
 }finally{g.dispose();}
});
test('one animated head, one impression across pages; no re-arming after loss of sight, replacement, pause, reset or lifetime',()=>{
 const g=new CampaignGame('low');g.start();try{
  reach(g,OUTER[0]);const l=talk(g),s=g.state,{scene,body,head}=rig(l.asset);
  const e:ScreenSpeaker={line:l,anchor:head,epoch:s.epoch,name:l.name,asset:l.asset,tint:l.tint,prompt:false,reachable:false,x:400,y:215,w:844,h:390};
  const start=()=>{const t=keeperStampTrack();assert.equal(t.sample(s,e,[])?.emotion,'hello');return t;};
  const neverSeen=keeperStampTrack();neverSeen.stop(l);
  assert.equal(neverSeen.sample(s,e,[]),null,'absence on the opening frame is not a deferred surprise');
  const t=start();const slot=t.sample(s,e,[])!;button(g,'interact');button(g,'interact');
  assert.equal(l.page,1);const next=t.sample(s,e,[])!;assert.equal(next.line,slot.line);assert.equal(next.age,s.tick-l.openedAt);
  assert.ok(next.age>slot.age);assert.equal(next.emotion,slot.emotion);
  // Exact mounted object, not another keeper with the same art, asset, name, epoch or screen coordinate.
  t.stop();assert.equal(t.sample(s,e,[]),null);
  assert.equal(keeperStampTrack().sample(s,e,[]),null,'late binding on page two cannot begin a new gesture');
  readOut(g);const fresh=talk(g);Object.assign(e,{line:fresh});assert.equal(fresh.emotion,'chat');
  function active(){const u=keeperStampTrack();assert.ok(u.sample(s,e,[]));return u;}
  let u=active();scene.remove(body);assert.equal(u.sample(s,e,[]),null);scene.add(body);assert.equal(u.sample(s,e,[]),null);
  u=active();body.visible=false;assert.equal(u.sample(s,e,[]),null);body.visible=true;assert.equal(u.sample(s,e,[]),null);
  u=active();assert.equal(u.sample(s,{...e,anchor:rig(fresh.asset).head},[]),null);assert.equal(u.sample(s,e,[]),null);
  u=active();assert.equal(u.sample(s,{...e,asset:'absent'},[]),null);
  u=active();assert.equal(u.sample(s,{...e,epoch:s.epoch+1},[]),null);
  u=active();const aged={...s,tick:fresh.openedAt+STAMP_TICKS-1};assert.ok(u.sample(aged,e,[]));assert.equal(u.sample({...aged,tick:aged.tick+1},e,[]),null);
  u=active();assert.equal(u.sample({...s,playing:false},e,[]),null);
  u=active();g.pause(true);assert.equal(keeperSpeech(s),null);assert.equal(u.sample(s,e,[]),null);g.pause(false);assert.equal(u.sample(s,e,[]),null);
  u=keeperStampTrack();const before=g.diary();assert.ok(g.load(before));assert.equal(keeperSpeech(s),null);assert.equal(u.sample(s,e,[]),null);
 }finally{g.dispose();}
});
test('never steals the overhead paper, its tail, a HUD control or an outer margin; no long-distance screen clamping',()=>{
 const e={x:412,y:197,w:844,h:390},paper={l:320,t:58,r:554,b:185},tail={l:399,t:180,r:425,b:195};
 const p=fitKeeperStamp(e,[],-1,paper,tail)!;assert.ok(p);assert.ok(p.y>=paper.b+2);assert.ok(p.x>tail.r+1||p.x+STAMP_SIZE<tail.l-1);
 const covered={l:p.x-1,t:p.y-1,r:p.x+STAMP_SIZE+1,b:p.y+STAMP_SIZE+1};
 const q=fitKeeperStamp(e,[covered],p.slot,paper,tail)!;assert.ok(q);assert.notEqual(q.slot,p.slot);
 assert.equal(fitKeeperStamp(e,[{l:0,t:0,r:844,b:390}]),null);assert.equal(fitKeeperStamp({...e,x:-52},[]),null);
 for(const w of [568,844,1280])for(const h of [320,390,720])for(const x of [8,20,w/2,w-20,w-8])for(const y of [8,20,h/2,h-20,h-8]){
  const p=fitKeeperStamp({x,y,w,h},[]);if(!p)continue;
  assert.ok(p.x>=8&&p.y>=8&&p.x+STAMP_SIZE<=w-8&&p.y+STAMP_SIZE<=h-8);
  assert.ok(Math.hypot(p.x+15-x,p.y+15-y)<42);
 }
});
