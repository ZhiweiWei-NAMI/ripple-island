import {test} from "node:test";
import assert from "node:assert/strict";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {gather} from "../src/game/progression.ts";
import {dealtDamage, receivedDamage} from "../src/game/equipment-stats.ts";
import {createTeaBloomWindow,equipmentAfter,packEquipReceipt,TEA_BLOOM_TICKS} from "../src/presentation/pack-success-model.ts";
import type {Feedback} from "../src/game/contract.ts";

test("real pause-command commits only changed worn objects; two actual changes can share one paused tick",async()=>{
 await readyPhysics();
 const g=new CampaignGame("low"),s=g.state,j=s.journey!;
 g.pause(true);
 const tail=()=>s.events.at(-1)?.id??0;
 function run(op:"equip"|"hat",idx:number,slot:"weapon"|"armor"|"hat") {
  const prior=tail(),ok=g.command(op,idx,slot);
  return {ok,event:equipmentAfter(s,prior)};
 }
 assert.equal(run("equip",5,"weapon").ok,false);
 assert.equal(run("equip",0,"weapon").event,undefined);
 assert.equal(run("hat",-1,"hat").event,undefined);
 gather(j,"morning-moss");
 let old=tail();
 assert.equal(g.command("craft",1,"weapon"),true);
 assert.equal(equipmentAfter(s,old),undefined);
 old=tail();
 assert.equal(g.command("craft",1,"armor"),true);
 assert.equal(equipmentAfter(s,old),undefined);
 const m=j.materials["morning-moss"],crystal=j.crystals;
 const w=run("equip",1,"weapon").event!;
 const a=run("equip",1,"armor").event!;
 assert.deepEqual(w.equipment,{slot:"weapon",before:0,after:1});
 assert.deepEqual(a.equipment,{slot:"armor",before:0,after:1});
 assert.notEqual(w.id,a.id);
 assert.equal(w.tick,a.tick);
 assert.equal(equipmentAfter(s,a.id),undefined);
 assert.equal(j.materials["morning-moss"],m);
 assert.equal(j.crystals,crystal);
 const x=packEquipReceipt(w,j,32),y=packEquipReceipt(a,j,33);
 assert.equal(x.detail,"普通挥击 "+dealtDamage(12,0,j.tone)+" → "+dealtDamage(12,1,j.tone));
 assert.equal(y.detail,"受到伤害 "+receivedDamage(24,0,j.tone,j.assist,j.blessing)+" → "+receivedDamage(24,1,j.tone,j.assist,j.blessing));
 assert.equal(g.command("craft",0,"hat"),true);
 const h=run("hat",0,"hat").event!,r=run("hat",-1,"hat").event!;
 assert.equal(packEquipReceipt(h,j,0).detail,"未戴纸帽 → 苔跳怪伪装帽；攻防不变");
 assert.equal(packEquipReceipt(r,j,0).key,"gear:hat:0");
 assert.equal(run("hat",-1,"hat").event,undefined);
});

test("tea bloom samples real healing; full health and expired/paused/old receipts never glow",async()=>{
 await readyPhysics();
 const g=new CampaignGame("low"),s=g.state;g.start();
 const w=createTeaBloomWindow(s),h=s.hero;
 const expectNo=()=>assert.equal(w.sample(),null);
 g.drink();
 assert.equal(g.tea,2);expectNo();
 h.hp=83;
 g.drink();
 assert.equal(h.hp,100);assert.equal(g.tea,1);
 const receipt=w.sample()!;
 assert.deepEqual([receipt.before,receipt.after],[83,100]);
 assert.equal(w.sample(),receipt);
 assert.equal(createTeaBloomWindow(s).sample(),null);
 s.tick+=TEA_BLOOM_TICKS;expectNo();
 const old=s.events.at(-1)!;
 s.events.push({...old,id:old.id+1,epoch:old.epoch-1,tick:s.tick} as Feedback);
 expectNo();
 g.pause(true);expectNo();g.pause(false);expectNo();
 g.drink();assert.equal(g.tea,1);expectNo();
});
