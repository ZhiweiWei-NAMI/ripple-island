import test from "node:test";
import assert from "node:assert/strict";
import type { GameState } from "../src/game/contract.ts";
import { livePostcardOpening, stampPostcardOpening } from "../src/game/postcard-opening.ts";
import { voyageEdge,voyageSurface } from "../src/presentation/voyage-surfaces.ts";

const newFixture=()=>({
  epoch:7,tick:42,playing:true,paused:false,
  context:{id:"postcard"},
  journey:{
    keys:["morning-moss","moon-shell","purple-bell","red-maple","wind-lantern"],
    ending:"lit",island:"lighthouse-center",region:"land",
    flags:["beacon-lit","postcard-open"],
  }
}) as GameState;

test("postcard opening only exists just after the recorded genuine world edge, never a restored flag",()=>{
 const s=newFixture(),j=s.journey!;
 assert.equal(livePostcardOpening(s),null);
 stampPostcardOpening(s);
 const a=livePostcardOpening(s)!;assert.deepEqual(a,{id:1,epoch:7,tick:42});
 stampPostcardOpening(s);assert.equal(livePostcardOpening(s),a);
 s.paused=true;assert.equal(livePostcardOpening(s),null);
 s.paused=false;s.tick++;
 stampPostcardOpening(s);assert.deepEqual(livePostcardOpening(s),{id:2,epoch:7,tick:43});
 s.tick+=16;assert.equal(livePostcardOpening(s),null);
 s.epoch++;
 assert.equal(livePostcardOpening(s),null);
 stampPostcardOpening(s);
 assert.deepEqual(livePostcardOpening(s),{id:3,epoch:8,tick:59});
 j.ending="postcard";j.flags.push("postcard-sent");
 assert.equal(livePostcardOpening(s),null);
 stampPostcardOpening(s);assert.equal(livePostcardOpening(s),null);
});
test("no premature postcard or view escape from the wrong site, moving sea state or missing seal",()=>{
 for(const [k,val] of [["ending","unlit"],["keys",[]],["island","morning-moss"],["region","sea"],["flags",["beacon-lit"]]]as const){
  const s=newFixture();Object.assign(s.journey!,{[k]:val});
  stampPostcardOpening(s);assert.equal(livePostcardOpening(s),null,k);
 }
 const s=newFixture();s.context=null;stampPostcardOpening(s);assert.equal(livePostcardOpening(s),null);
});
test("paper transitions emit exactly one suitable cue, save dialogs and a stable/sent view emit none",()=>{
 const idle=voyageSurface("playing","home"),h=voyageSurface("pause","home"),c=voyageSurface("pause","chart"),p=voyageSurface("pause","postcard"),d=voyageSurface("diary","home");
 assert.equal(h,"pause");assert.equal(voyageEdge(h,h),null);
 assert.deepEqual(voyageEdge(idle,h),{sheet:"pause",stage:"open"});assert.deepEqual(voyageEdge(h,c),{sheet:"chart",stage:"open"});
 assert.deepEqual(voyageEdge(c,h),{sheet:"chart",stage:"close"});assert.deepEqual(voyageEdge(idle,p),{sheet:"postcard",stage:"open"});
 assert.equal(voyageEdge(p,p),null);assert.deepEqual(voyageEdge(p,idle),{sheet:"postcard",stage:"close"});
 assert.equal(voyageEdge(d,h),null);assert.equal(voyageEdge(h,d),null);
 const bag=voyageSurface("pause","gear");assert.equal(bag,"pack");
 assert.equal(voyageEdge(idle,bag),null);assert.equal(voyageEdge(h,bag),null);assert.equal(voyageEdge(bag,bag),null);
 assert.deepEqual(voyageEdge(bag,idle),{sheet:"pack",stage:"close"});
 assert.deepEqual(voyageEdge(bag,h),{sheet:"pack",stage:"close"});assert.equal(voyageEdge(bag,d),null);
});
