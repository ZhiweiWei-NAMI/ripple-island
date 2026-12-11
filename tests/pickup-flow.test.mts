import assert from "node:assert/strict";
import {test} from "node:test";
import {createPickupInbox,pickupLandingShelf,PICKUP_FLIGHT_MS,PICKUP_HOLD_MS} from "../src/presentation/pickup-flow.ts";
import {pickupProvisional,pickupAt,pickupVector,type PickupPocketLayout} from "../src/presentation/pickup-placement.ts";
import type {Receipt} from "../src/game/pickup-receipt.ts";
const receipt=(id:number,epoch=4):Receipt=>({id,epoch,tick:120+id,verb:"采集",lines:[{item:{kind:"material",island:"morning-moss"},quantity:12}]});

test("each committed receipt lands once, new receipts arriving in the same hold don't replay or overwrite",()=>{
 const inbox=createPickupInbox();let signals=0;const off=inbox.subscribe(()=>signals++);
 assert.equal(PICKUP_HOLD_MS,1400);assert.equal(PICKUP_FLIGHT_MS,320);
 inbox.receive(null,"field",false);assert.equal(signals,0);
 inbox.receive(receipt(1),"field",false);
 inbox.receive(receipt(1),"field",false);
 inbox.receive(receipt(2),"field",false);
 assert.equal(inbox.card()?.id,1);assert.equal(signals,1);
 inbox.finish(1,true);assert.equal(inbox.card()?.id,2);assert.deepEqual(inbox.cue(),{unread:true,pulse:1});
 assert.equal(inbox.claimPulse(1),true);assert.equal(inbox.claimPulse(1),false); // remounting the other HUD cannot replay it
 inbox.finish(1,true);assert.equal(signals,2);
 inbox.finish(2,true);assert.equal(inbox.card(),null);assert.deepEqual(inbox.cue(),{unread:true,pulse:2});
 assert.equal(inbox.claimPulse(1),false);assert.equal(inbox.claimPulse(2),true);assert.equal(inbox.claimPulse(2),false);
 inbox.receive(receipt(1),"field",false);inbox.receive(receipt(2),"field",false);
 assert.equal(signals,3);off();
});

test("pause, travel & read consume the visual card; only actual open clears unread",()=>{
 const box=createPickupInbox();box.receive(receipt(1),"field",false);box.receive(receipt(2),"field",false);
 box.interrupt(false);assert.equal(box.card(),null);assert.deepEqual(box.cue(),{unread:true,pulse:0});
 box.receive(receipt(2),"field",false);box.finish(1,true);assert.equal(box.card(),null);assert.equal(box.cue().pulse,0);
 box.interrupt(false);assert.equal(box.cue().unread,true);
 box.interrupt(true);box.receive(receipt(2),"quiet",false);assert.deepEqual(box.cue(),{unread:false,pulse:0});
 box.receive(receipt(3,5),"quiet",false);assert.deepEqual(box.cue(),{unread:true,pulse:0});
 box.receive(receipt(3,5),"field",false);assert.equal(box.card(),null);
 box.interrupt(true);box.receive(receipt(4,5),"reading",false);box.receive(receipt(4,5),"field",false);
 assert.deepEqual(box.cue(),{unread:false,pulse:0});assert.equal(box.card(),null);
});

test("reduced motion shows the exact committed item and marks unread immediately, never jiggles bag",()=>{
 const box=createPickupInbox();const received=receipt(11);box.receive(received,"field",true);
 assert.equal(box.card(),received);assert.deepEqual(box.cue(),{unread:true,pulse:0});
 box.finish(11,false);assert.equal(box.card(),null);assert.deepEqual(box.cue(),{unread:true,pulse:0});
});

test("short safe shelf fits between existing HUD controls with a real gap",()=>{
 const blocks=[{left:12,right:169,top:12,bottom:62},{left:420,right:552,top:12,bottom:76},{left:11,right:220,top:100,bottom:173}];
 const p=pickupLandingShelf(568,320,222,75,blocks,{left:35,right:35,top:14})!;
 assert.ok(p.x-111>=176||p.y>=69);
 assert.ok(p.x+111<=413||p.y>=83);
 assert.ok(p.x-111>=227||p.y+75<=93||p.y>=180);
 assert.ok(p.x-111>=35&&p.x+111<=533);
});


test("cached pickup placement keeps the narrow safe shelf and computes the actual bag flight without a geometry read",()=>{
 const f:PickupPocketLayout={area:{left:38,top:14,right:606,bottom:334,width:568,height:320},safe:{left:35,right:35,top:14},
  blocks:[{left:12,right:169,top:12,bottom:62},{left:420,right:552,top:12,bottom:76},{left:11,right:220,top:100,bottom:173}],target:{x:499,y:46}};
 const a={w:222,h:75},v=pickupAt(f,a)!,dx=pickupVector(f,v,a)!;
 assert.deepEqual(v,pickupLandingShelf(568,320,222,75,f.blocks,f.safe));
 assert.deepEqual([v.x+f.area.left+dx.x,v.y+f.area.top+a.h/2+dx.y],[499,46]);
 const c=pickupProvisional(f,2)!;assert.ok(Number.isFinite(c.x+c.y));
 const moved={...f,area:{...f.area,left:0,top:0},target:{x:451,y:25}};
 const newPlace=pickupAt(moved,a)!,newDelta=pickupVector(moved,newPlace,a)!;
 assert.deepEqual([newPlace.x+newDelta.x,newPlace.y+a.h/2+newDelta.y],[451,25]);
 assert.equal(pickupVector({...moved,target:null},newPlace,a),null);
});

test("when no real clear pickup slot fits, the actual inbox can mark it without a fake arrival pulse",()=>{
 const safe={left:12,right:12,top:12,bottom:12};
 const blocked=[{left:12,top:12,right:556,bottom:305}];
 assert.equal(pickupLandingShelf(568,320,286,142,blocked,safe),null);
 assert.equal(pickupLandingShelf(568,320,300,320,[],safe),null);
 const box=createPickupInbox();
 box.receive(receipt(8),"field",false);
 box.finish(8,false);assert.equal(box.card(),null);
 assert.deepEqual(box.cue(),{unread:true,pulse:0});
 box.interrupt(true);assert.deepEqual(box.cue(),{unread:false,pulse:0});
});
