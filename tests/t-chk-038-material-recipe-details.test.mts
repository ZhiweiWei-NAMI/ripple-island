import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {freshJourney, ITEMS, NAMES, OUTER, type ItemSlot, type Journey, type OuterId} from "../src/game/campaign-types.ts";
import {gather, recipe} from "../src/game/progression.ts";
import {readPack} from "../src/presentation/pack-ledger.ts";

const original = () => JSON.parse(readFileSync(new URL("./fixtures/earned-purple-return-all-dyes.json",import.meta.url),"utf8")) as {journey:Journey;tea:number};
const titles:Record<OuterId,readonly string[]> = {
  "morning-moss":["潮汐折刃","苔纹披风","苔跳怪伪装帽"],
  "moon-shell":["贝母轻锋","月贝护肩","退潮贝铃","反戴大贝壳帽"],
  "purple-bell":["紫钟音刃","共振石甲","小音叉挂坠","走音小钟帽"],
  "red-maple":["赤枫炽刃","枫漆轻甲","温热枫糖扣","枫叶茶杯帽"],
  "wind-lantern":["风灯流刃","风铃羽衣","顺风小纸鸢"],
};

test("five genuinely held island materials expose their accurate provenance and every named recipe, including the fourth",()=>{
  const diary=original(), before=JSON.stringify(diary);
  const rows=readPack(diary.journey,diary.tea);
  for (const island of OUTER) {
    const material=rows.find(row=>row.ref.kind==="material"&&row.ref.island===island)!;
    assert.equal(material.count,diary.journey.materials[island]);
    assert.ok(material.where.startsWith(NAMES[island]),material.where);
    assert.deepEqual(material.recipes,titles[island],material.name);
    const producing=(Object.keys(ITEMS) as ItemSlot[]).flatMap(slot=>
      ITEMS[slot].filter((_,i)=>recipe(slot,i)?.island===island));
    assert.deepEqual(material.recipes,producing);
  }
  assert.equal(JSON.stringify(diary),before,"reading names must not change ownership or consume supplies");
});

test("normal no-material pockets and tea/coins/owned equipment do not masquerade as material details",()=>{
  const j=freshJourney(), initially=readPack(j,2);
  assert.ok(initially.every(row=>row.recipes===undefined));
  assert.ok(gather(j,"morning-moss"));
  const now=readPack(j,2);
  assert.deepEqual(now.filter(row=>row.recipes?.length).map(row=>row.key),["material:morning-moss"]);
  assert.equal(now.find(row=>row.key==="tea")?.count,2);
  assert.equal(now.find(row=>row.key==="crystal")?.count,11);
  assert.equal(now.find(row=>row.key==="gear:weapon:0")?.equipped,true);
});
