import test from "node:test";
import assert from "node:assert/strict";
import { QuestPreference, QUEST_PREF_KEY } from "../src/presentation/quest-preferences.ts";

function surface() {
  let written = 0;
  const values = new Map<string, string>();
  return {
    values,
    get writes() { return written; },
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, text: string) { written++; values.set(key, text); },
  };
}

test("guide accepts at exactly 200ms, rejects at <200ms without queue or writes", () => {
  const io = surface(), p = new QuestPreference(io);
  assert.deepEqual(p.value, {lights:true,compact:false});
  assert.equal(io.writes, 0);
  assert.equal(p.toggleGuide(40)?.lights, false);
  assert.equal(p.toggleGuide(239.99), null);
  assert.equal(io.writes, 1);
  assert.equal(p.toggleGuide(240)?.lights, true);
  assert.equal(p.toggleGuide(240), null);
  assert.equal(io.writes, 2);
  assert.deepEqual(new QuestPreference(io).value, p.value);
});

test("fold and lights are independent browser settings kept by recreating the display controller", () => {
  const io = surface(), p = new QuestPreference(io);
  p.toggleGuide(0);
  p.toggleCompact();
  assert.equal(io.values.size, 1);
  assert.deepEqual(JSON.parse(io.values.get(QUEST_PREF_KEY)!), {v:1,lights:false,compact:true});
  const next = new QuestPreference(io);
  assert.deepEqual(next.value, {lights:false,compact:true});
  next.toggleCompact();
  assert.deepEqual(next.value, {lights:false,compact:false});
});

test("corrupt or blocked local storage cannot stop the task controls or edit a save", () => {
  const io = surface();
  io.setItem(QUEST_PREF_KEY, '{ "v":1,"lights":"false","compact":true }');
  assert.deepEqual(new QuestPreference(io).value, {lights:true,compact:false});
  const inaccessible = {getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
  const p = new QuestPreference(inaccessible);
  assert.equal(p.toggleGuide(100)?.lights, false);
  assert.deepEqual(p.toggleCompact(), {lights:false,compact:true});
});
