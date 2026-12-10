import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { Controls } from "../src/game/input.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";
import { PAD_BINDINGS } from "../src/presentation/bindings.ts";
import { input } from "./route-tools.ts";
await readyPhysics();
const earned = JSON.parse(readFileSync(new URL("./fixtures/earned-break-wind-gate.json", import.meta.url), "utf8"));
test("last attack cancellation clears only its hold and edge; other owners survive", () => {
  const win = Object.getOwnPropertyDescriptor(globalThis, "window");
  const nav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const pad = Array.from({length: 16}, () => ({pressed: false}));
  Object.defineProperty(globalThis, "window", { value: new EventTarget(), configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: {getGamepads: () => [{connected: true, axes: [0,0], buttons: pad}]}, configurable: true,
  });
  try {
    const c = new Controls(() => true, () => {}, () => {});
    let stops = 0;
    const p = new PointerSlots(c, () => ++stops);
    p.startStick(1); p.moveStick(1, 0.45, -0.25);
    p.startButton(2, "attack", "touch"); p.startButton(3, "attack", "touch");
    p.startButton(4, "guard", "touch"); p.startButton(5, "dodge", "touch");
    assert(p.cancel(2));
    assert(c.isHeld("attack")); assert.equal(stops, 0);
    assert(p.cancel(3)); assert(!p.cancel(3)); assert.equal(stops, 1);
    const f = c.frame();
    assert(!f.heldAttack && !f.edges.has("attack") && f.heldGuard && f.heldDodge);
    assert(f.edges.has("guard") && f.edges.has("dodge"));
    assert.deepEqual([f.x, f.z], [0.45, -0.25]);
    // Normal up owns the real edge; the browser's extra lost capture does nothing.
    p.startButton(6, "attack", "touch"); assert(p.end(6)); assert(!p.cancel(6));
    assert.equal(stops, 1); assert(c.frame().edges.has("attack"));
    const rawPad = PAD_BINDINGS.attack;
    assert(rawPad < pad.length);
    pad[rawPad].pressed = true;
    p.startButton(7, "attack", "touch"); assert(p.cancel(7)); assert.equal(stops, 1);
    assert(c.frame().heldAttack);
    p.clear(); c.dispose();
  } finally {
    if (win) Object.defineProperty(globalThis, "window", win);
    else Reflect.deleteProperty(globalThis, "window");
    if (nav) Object.defineProperty(globalThis, "navigator", nav);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});
test("a cancelled charge cannot lunge or spend; subsequent real release and impact survive", () => {
  const g = new CampaignGame("low"), s = g.state;
  const count = (k: string) => s.events.filter(e => e.kind === k).length;
  const advance = (n: number) => { for (let i = 0; i < n; i++) g.step(input()); };
  const hold = () => { for (let i = 0; i < 23; i++) g.step(input({heldAttack: true, edges: new Set(i === 0 ? ["attack"] : [])})); assert(g.chargeStatus?.ready); };
  try {
    assert(g.load(earned)); g.start(); hold();
    const sp = s.hero.stamina;
    g.cancelAttackContactIntent();
    assert.equal(s.hero.phase, "idle");
    assert.equal(g.chargeStatus, null); assert.equal(s.chargeAim, null);
    advance(20);
    assert.equal(s.hero.stamina, sp); assert.equal(count("heavy-start"), 0); assert.equal(count("heavy-impact"), 0);
    hold(); g.step(input());
    assert.equal(count("heavy-start"), 1);
    g.cancelAttackContactIntent();
    assert.equal(s.hero.phase, "attack"); assert.equal(s.hero.stamina, sp - 18);
    advance(18);
    assert.equal(count("heavy-start"), 1); assert.equal(count("heavy-impact"), 1);
  } finally { g.dispose(); }
});
