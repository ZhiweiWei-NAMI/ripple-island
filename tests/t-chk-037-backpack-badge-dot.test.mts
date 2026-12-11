import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {readReceipt} from "../src/game/pickup-receipt.ts";
import {keeperSpeech} from "../src/game/npc-dialogue.ts";
import {createPickupInbox} from "../src/presentation/pickup-flow.ts";
import {button,goSite,input} from "./route-tools.ts";

await readyPhysics();
const shell=readFileSync(new URL("../src/presentation/PaperPresentation.tsx",import.meta.url),"utf8");
// Drive the exact identity tuple supplied to React's useMemo. An ordinary scene
// travels in the same diary; the persistent GameState can also load another one.
function mountedInbox(){
 const spec=shell.match(/pickupInbox\s*=\s*useMemo\(createPickupInbox,\s*\[([^\]]+)\]/);
 assert(spec,"expected the pickup mailbox's memo binding");
 const keys=spec[1].split(",").map(k=>k.trim());
 let previous:unknown[]|undefined,inbox:ReturnType<typeof createPickupInbox>;
 return (g:CampaignGame)=>{
  const fields:Record<string,unknown>={s:g.state,j:g.journey};
  const deps=keys.map(k=>{assert(k in fields);return fields[k];});
  if(!previous||deps.some((d,k)=>!Object.is(d,previous![k]))){previous=deps;inbox=createPickupInbox();}
  return inbox;
 };
}
const wait=(g:CampaignGame,n:number)=>{for(let k=0;k<n;k++)g.step(input());};
const closePages=(g:CampaignGame)=>{for(let k=0;k<15&&keeperSpeech(g.state);k++)button(g,"interact");assert(!keeperSpeech(g.state));};
const pickup=(g:CampaignGame,kind:"trade"|"resource")=>{
 goSite(g,kind);button(g,"interact");const r=readReceipt(g.state);assert(r);
 assert.equal(r.lines[0].item.kind,kind==="resource"?"material":"trade");return r;
};
test("T-CHK-037 同一次航行/进战场保留未读，真实读回旧游记隔离旧在途回调",()=>{
 for(const via of ["dock","skirmish"] as const){
  const game=new CampaignGame("low");
  try{
   game.start();const start=game.diary(),owner=game.journey,s=game.state,getBox=mountedInbox(),box=getBox(game);
   const gift=pickup(game,"trade");box.receive(gift,"field",false);assert(!box.cue().unread);
   if(via==="dock")box.finish(gift.id,true); // real timer is separately covered; other case keeps the card in flight
   closePages(game);const previous=s.epoch;goSite(game,via);button(game,"interact");
   assert(s.epoch>previous);assert.equal(s.journey,owner);assert.equal(s.journey.region,via==="dock"?"sea":"arena");
   assert.equal(readReceipt(s),null);assert.equal(getBox(game),box);
   box.interrupt(false);assert.equal(box.card(),null);assert(box.cue().unread);
   assert(game.load(start));game.pause(true);assert.equal(game.state,s);assert.notEqual(s.journey,owner);assert.equal(s.journey!.tradeStep,0);
   const fresh=getBox(game);assert.notEqual(fresh,box);assert.deepEqual(fresh.cue(),{unread:false,pulse:0});assert.equal(readReceipt(s),null);
   box.finish(gift.id,true);assert.equal(fresh.card(),null);assert(!fresh.cue().unread);
   game.start();const next=pickup(game,"trade");assert.equal(next.id,gift.id+1);
   fresh.receive(next,"field",false);assert.equal(fresh.card(),next);fresh.finish(next.id,true);assert(fresh.cue().unread);
  }finally{game.dispose();}
 }
});
test("T-CHK-037 实采和真换物：正常等抵达，减动态立即亮；打开清除，旧票据不会重亮",()=>{
 for(const reduced of [false,true]){
  const g=new CampaignGame("low");try{
   g.start();const box=mountedInbox()(g),material=pickup(g,"resource");assert.deepEqual(material.lines,[{item:{kind:"material",island:"morning-moss"},quantity:12},{item:{kind:"crystal"},quantity:8}]);
   box.receive(material,"field",reduced);assert.equal(box.cue().unread,reduced);box.finish(material.id,!reduced);assert(box.cue().unread);assert.equal(!!box.cue().pulse,!reduced);
   g.pause(true);box.interrupt(true);box.receive(readReceipt(g.state),"reading",reduced);assert(!box.cue().unread);
   g.start();box.receive(readReceipt(g.state),"field",reduced);assert.equal(box.card(),null);assert(!box.cue().unread);
   const gift=pickup(g,"trade");assert.equal(gift.id,material.id+1);box.receive(gift,"field",reduced);assert.equal(box.cue().unread,reduced);box.finish(gift.id,!reduced);assert(box.cue().unread);
  }finally{g.dispose();}
 }
});
test("T-CHK-037 新实例合法首票 ID1 小于此前 ID2 仍可抵达；旧实例迟到回调不修改新收件箱",()=>{
 const old=new CampaignGame("low"),next=new CampaignGame("low");
 try{
  old.start();const owner=mountedInbox(),first=owner(old),m=pickup(old,"resource");
  first.receive(m,"field",false);first.finish(m.id,true);
  const r=pickup(old,"trade");first.receive(r,"field",false);assert.equal(r.id,2);
  next.start();const fresh=owner(next),small=pickup(next,"trade");assert.equal(small.id,1);
  fresh.receive(small,"field",false);assert.equal(fresh.card(),small);first.finish(r.id,true);assert(!fresh.cue().unread);
  fresh.finish(small.id,true);assert(fresh.cue().unread);wait(next,1);
  fresh.receive(readReceipt(next.state),"field",false);assert.equal(fresh.card(),null);
 }finally{old.dispose();next.dispose();}
});
