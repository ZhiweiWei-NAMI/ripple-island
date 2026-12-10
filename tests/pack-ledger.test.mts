import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {PACK_GROUPS,PACK_GROUP_LABEL,readPack} from "../src/presentation/pack-ledger.ts";
import {freshJourney,OUTER,TRADES} from "../src/game/campaign-types.ts";
import {gather,craft,exchange} from "../src/game/progression.ts";
test("bag reads real nonnegative stacks; one-time gathering updates same inventory and a revisit adds zero",()=>{
 const j=freshJourney();assert.deepEqual(readPack(j,2).filter(r=>r.ref.kind==="material"),[]);
 assert.equal(readPack(j,2).find(r=>r.key==="crystal")?.count,3);
 assert(gather(j,"morning-moss"));assert.equal(gather(j,"morning-moss"),null);
 let read=()=>readPack(j,2);assert.equal(read().find(r=>r.key==="material:morning-moss")?.count,12);
 assert.equal(read().find(r=>r.key==="crystal")?.count,11);
 assert(craft(j,"weapon",1));assert.equal(read().find(r=>r.key==="material:morning-moss")?.count,10);
 assert.equal(read().find(r=>r.key==="gear:weapon:1")?.count,1);
 assert.equal(read().find(r=>r.key==="crystal")?.count,9);
});
test("current trade item replaces the previous one; final reward is one equipped-capable charm, never two copies",()=>{
 const j=freshJourney();for(let i=0;i<6;i++){
   assert.equal(exchange(j,[...OUTER,"morning-moss" as const][i]),TRADES[i]);
   const held=readPack(j,2);assert.equal(held.filter(r=>r.ref.kind==="trade").length,i===5?0:1);
   assert.equal(held.find(r=>i===5?r.key==="gear:charm:5":r.ref.kind==="trade")?.name,TRADES[i]);
   assert.equal(held.filter(r=>r.group==="换物").length,i===5?0:1);
 }
});
test("read-only inventory from earned original diaries preserves save and shows actual tea capacity, gear ownership and seals",()=>{
 const files=process.env.RIPPLE_EARNED!;for(const f of ["field-morning-moss","field-purple-bell","epilogue"]){
 const diary=JSON.parse(fs.readFileSync(files+"/"+f+".json","utf8")),state=JSON.stringify(diary),j=diary.journey,rows=readPack(j,diary.tea);
 assert.equal(rows.find(r=>r.key==="tea")?.count,diary.tea);
 assert.equal(rows.filter(r=>r.group==="钥印").length,j.keys.length);
 assert.equal(rows.filter(r=>r.group==="装备").length,j.owned.weapon.length+j.owned.armor.length+j.owned.charm.length);
 assert.equal(rows.filter(r=>r.group==="纸帽").length,j.owned.hat.length);
 assert.equal(JSON.stringify(diary),state);
 }
});

test("exactly five named compartments; actual crafting and exchange are correctly classified",()=>{
 assert.deepEqual(PACK_GROUPS.map(x=>PACK_GROUP_LABEL[x]),["特产素材","换物关键件","装备打造","纸帽收集","五岛印记"]);
 const j=freshJourney();assert.ok(readPack(j,2).every(row=>PACK_GROUPS.includes(row.group)));
 assert.equal(readPack(j,2).filter(row=>row.group==="纸帽").length,0);
 assert.ok(gather(j,"morning-moss"));assert.ok(craft(j,"hat",0));assert.ok(exchange(j,"morning-moss"));
 const rows=readPack(j,2);
 assert.deepEqual(rows.filter(row=>row.group==="纸帽").map(row=>row.key),["gear:hat:0"]);
 assert.deepEqual(rows.filter(row=>row.group==="换物").map(row=>row.key),["trade:0"]);
 assert.ok(rows.filter(row=>row.group==="装备").every(row=>row.ref.kind==="gear"&&row.ref.slot!=="hat"));
 assert.deepEqual(rows.filter(row=>row.group==="材料").map(row=>row.key),["tea","crystal","material:morning-moss"]);
});
