import test from "node:test";
import assert from "node:assert/strict";
import { bossBandStore } from "../src/presentation/boss-band-model.ts";
import type { GameState } from "../src/game/contract.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { fixture, mount, replay } from "./armor-019-play.ts";
import { button } from "./route-tools.ts";

function watch(game: {state: GameState; bossShellLayers?: number | null}) {
  let send = () => {};
  const store = bossBandStore(game, cb => { send = cb; return () => { send = () => {}; }; });
  const off = store.subscribe(() => {});
  return { read: store.read, step: () => send(), off };
}
const hand = fixture("guard-019-moon.json");
await readyPhysics();

test("boss shield HUD reads the story's live armour, not the optional rematch pawn", () => {
  const r = hand["moon-first-ordinary-block"], game = mount(r,"boss"), feed = watch(game);
  try {
    assert.equal(game.bossShellLayers,null); assert.equal(feed.read(),null);
    button(game,"interact"); feed.step();
    assert.equal(game.state.boss?.foeArmor,undefined);
    assert.equal(game.bossShellLayers,2); assert.equal(feed.read()?.layers,2);
    const z = replay(game,r.legs); feed.step();
    assert.ok(z.events.some(e=>e.kind==="block"&&e.sourceId==="crab-king"));
    assert.equal(feed.read()?.flying,0); assert.equal(feed.read()?.layers,2);
  } finally {feed.off(); game.dispose();}
});

test("misses do not spend crab shields and actual two-plate rematch cannot leak into the next encounter", () => {
  const r = hand["moon-rematch-empty"], game = mount(r,"boss"), feed = watch(game);
  try {
    button(game,"interact"); feed.step(); const full = feed.read();
    assert.equal(full?.hp,120); assert.equal(full?.echo,120); assert.equal(full?.layers,2);
    const wrong = replay(game,r.legs); feed.step();
    assert.ok(wrong.events.some(e=>e.kind==="heavy-impact")); assert.ok(!wrong.events.some(e=>e.armorBreak));
    assert.equal(feed.read(),full);
    const real = hand["moon-two-plates"]; assert.ok(game.load(real.book)); game.start(); feed.step();
    assert.equal(feed.read(),null);button(game,"interact");feed.step();
    const hits=replay(game,real.legs);feed.step();
    assert.deepEqual(hits.events.filter(e=>e.armorBreak).map(e=>e.armorBreak!.after),[1,0]);
    assert.equal(game.bossShellLayers,0);assert.equal(feed.read()?.layers,0);
    assert.ok(game.load(real.book));game.start();feed.step();assert.equal(feed.read(),null);
    button(game,"interact");feed.step();
    assert.deepEqual([feed.read()?.hp,feed.read()?.echo,feed.read()?.layers,feed.read()?.flying],[120,120,2,0]);
    assert.ok(!Object.hasOwn(game.diary(),"bossShellLayers"));
  } finally {feed.off();game.dispose();}
});

test("the real total includes both foxes; the white edge holds, drains, restarts on a second real loss, and clears after the final hit", () => {
  const state={tick:1,epoch:4,mode:"arena",journey:{region:"arena",encounter:"boss",island:"red-maple"},
    boss:{id:"red-fox",hp:65,maxHp:65},adds:[{id:"gold-fox",hp:63,maxHp:63}]} as unknown as GameState;
  const feed=watch({state});assert.equal(feed.read()?.max,128);assert.equal(feed.read()?.count,2);assert.equal(feed.read()?.layers,null);
  state.tick=4;state.adds![0].hp=43;feed.step();
  assert.equal(feed.read()?.hp,108);assert.equal(feed.read()?.echo,128);
  state.tick=14;feed.step();assert.equal(feed.read()?.echo,128);
  state.tick=20;feed.step();const partial=feed.read()!.echo;assert.ok(partial>108&&partial<128);
  state.tick=21;state.boss!.hp=0;feed.step();assert.equal(feed.read()?.alive,1);assert.equal(feed.read()?.hp,43);
  assert.ok(feed.read()!.echo>108 && feed.read()!.echo<=partial);
  state.tick=49;feed.step();assert.equal(feed.read()?.echo,43);
  state.tick=50;state.adds![0].hp=0;feed.step();assert.equal(feed.read()?.hp,0);assert.equal(feed.read()?.echo,43);
  state.tick=77;feed.step();assert.equal(feed.read(),null);
  state.journey!.encounter="field";state.boss!.hp=54;feed.step();assert.equal(feed.read(),null);feed.off();
});
