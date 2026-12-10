import assert from "node:assert/strict";
import test from "node:test";
import { createLiveHud } from "../src/presentation/live-hud.ts";
import type { PresentationMachine } from "../src/presentation/models.ts";
import { freshJourney } from "../src/game/campaign-types.ts";
type Game = PresentationMachine["game"];

function setup(){
  const callbacks = new Set<() => void>();
  let time=0, active=0, notices=0;
  const game={ tea:2, state:{ hero:{ hp:100,maxHp:100,stamina:100,maxStamina:100,x:0,z:0,phase:"idle" },epoch:1,tick:1,
    journey:freshJourney() }} as unknown as Game;
  const feed=createLiveHud(game, f=>{active++;callbacks.add(f);return()=>{active--;callbacks.delete(f)}},()=>time);
  const read=()=>notices;
  const stop=feed.subscribe(()=>{notices++});
  const tick=(dt=16)=>{time+=dt;game.state.tick++;for(const cb of callbacks)cb()};
  return {feed,game,stop,tick,read,active:()=>active};
}
test("one post-batch subscription snapshots the actual discrete state once, never the shell for HP alone",()=>{
  const {feed,game,stop,active,read,tick}=setup();
  const second=feed.subscribe(()=>{});
  const r=feed.shell();
  const v=feed.vitals(), p=feed.provisions();
  for(let i=0;i<60;i++)tick();
  assert.equal(active(),1);assert.strictEqual(feed.vitals(),v);assert.strictEqual(feed.provisions(),p);assert.equal(read(),0);
  game.state.hero.hp=79;
  tick();
  assert.equal(feed.vitals().hp,79);assert.equal(feed.provisions().reason,"");assert.equal(feed.shell(),r);assert.equal(read(),1);
  game.state.hero.hp=100;game.tea=1;
  game.state.journey!.crystals+=8; // in-game gain: the feed sees a read-only committed total
  tick();
  assert.deepEqual([feed.vitals().hp,feed.provisions().tea,feed.provisions().money,feed.provisions().reason],
    [100,1,game.state.journey!.crystals,"生命已满，无需饮用"]);
  assert.equal(read(),2);
  stop();assert.equal(active(),1);second();assert.equal(active(),0);
});

test("stamina covers spending, bounded continuous publication, exact 19 threshold and mode",()=>{
  const {feed,game,tick,read}=setup();
  const hero=game.state.hero;
  hero.stamina=16.6;tick();
  assert.deepEqual([feed.vitals().sp,feed.vitals().floor],[16,19]);
  hero.stamina=17.0;tick();assert.equal(feed.vitals().sp,16);
  hero.stamina=17.4;tick();assert.equal(feed.vitals().sp,17);
  const out=read();hero.stamina=17.8;tick();assert.equal(read(),out);
  hero.stamina=18.9;tick();assert.deepEqual([feed.vitals().sp,feed.vitals().floor],[18,19]);
  hero.stamina=19;tick();assert.deepEqual([feed.vitals().sp,feed.vitals().floor],[19,0]);
  hero.stamina=18;game.state.journey!.travel="boat";tick();assert.equal(feed.vitals().floor,0);
});

test("structural observation is coalesced, and stale/offline subscribers are cleaned up on reopen",()=>{
  const {feed,game,stop,active,tick}=setup();
  const s=feed.shell();
  game.state.context={ id:"resource",label:"采晨苔",detail:"已抵达",at:{x:0,z:0} } as never;
  tick();tick();tick();assert.equal(feed.shell(),s+1);
  for(let i=0;i<20;i++)tick();assert.equal(feed.shell(),s+1);
  stop();assert.equal(active(),0);
  game.state.epoch++;game.state.tick=0;game.state.hero.hp=61;game.tea=0;game.state.journey!.teaMax=3;tick();
  assert.equal(feed.vitals().hp,100);
  const end=feed.subscribe(()=>{});
  assert.deepEqual([feed.vitals().hp,feed.provisions().tea,feed.provisions().teaMax],[61,0,3]);
  end();assert.equal(active(),0);
});
