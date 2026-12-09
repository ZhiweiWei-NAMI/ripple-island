import test from "node:test";
import assert from "node:assert/strict";
import {
  readyPhysics,
  len,
  surfaceHeight,
  floorLegal,
} from "../src/game/physics.ts";
import {
  MossGame,
  blank,
  DT,
  validDiary,
  type Frame,
  type Cmd,
} from "../src/game/simulation.ts";
import { WORLD, FIELD, RULE, type V2 } from "../src/game/contract.ts";
await readyPhysics();
const game = () => {
  const g = new MossGame("low");
  g.start();
  return g;
};
const fr = (f: Partial<Frame> = {}): Frame => ({ ...blank(), ...f });
const key = (c: Cmd, f: Partial<Frame> = {}): Frame =>
  fr({ ...f, edges: new Set([c]) });
const ticks = (g: MossGame, n: number, f = fr()) => {
  for (let i = 0; i < n; i++) g.step(f);
};
function go(g: MossGame, p: V2, eps = 0.17, max = 480) {
  let n = 0;
  for (; n < max && len(p, g.state.hero) > eps; n++) {
    const h = g.state.hero,
      dx = p.x - h.x,
      dz = p.z - h.z,
      d = Math.hypot(dx, dz);
    g.step(fr({ x: dx / d, z: dz / d, run: d > 1.1 }));
  }
  assert.ok(
    n < max,
    "reachable " +
      JSON.stringify({
        to: p,
        at: [g.state.hero.x, g.state.hero.z],
        ph: g.state.hero.phase,
      }),
  );
}
function gate(g: MossGame) {
  go(g, { x: -2.49, z: 1.16 });
  go(g, { x: -1.87, z: -0.12 });
  go(g, WORLD.approach.gate);
  assert.equal(g.state.context?.id, "trial");
  const pos = { x: g.state.hero.x, z: g.state.hero.z };
  g.step(key("interact"));
  assert.equal(g.state.mode, "arena");
  return pos;
}
const has = (g: MossGame, k: string) =>
  g.state.events.filter((e) => e.kind === k).length;
function waitFor(
  g: MossGame,
  cond: () => boolean,
  n = 800,
  frame: () => Frame = () => fr(),
) {
  for (let i = 0; i < n; i++) {
    if (cond()) return i;
    g.step(frame());
  }
  assert.fail(
    "timeout " +
      JSON.stringify({
        ph: g.state.boss?.phase,
        t: g.state.boss?.phaseT,
        move: g.state.bossMove,
        cue: g.state.cue,
        hero: g.state.hero,
        bs: g.state.boss,
      }),
  );
}
test("KCC real ground contacts, separate ECS, safe route + slip and updraft", () => {
  const g = game();
  go(g, { x: -2.49, z: 1.16 });
  go(g, { x: 0.11, z: 1.08 });
  assert.equal(g.state.mode, "approach");
  go(g, { x: 1.75, z: 1.52 });
  assert.ok(g.state.hero.y > 0.07);
  assert.equal(g.physics.friction, 0.05);
  const x = g.state.hero.x;
  ticks(g, 8);
  assert.ok(g.state.hero.x - x > 0.1, "nonzero drift on released sugar");
  go(g, FIELD.updraft);
  ticks(g, 36);
  assert.ok(g.state.hero.y > 0.45, "lift");
  go(g, WORLD.approach.lookout);
  assert.equal(g.state.context?.id, "rest");
  g.step(key("interact"));
  assert.ok(g.lookout);
  assert.equal(g.state.attempts, 0);
  assert.equal(g.state.events.filter((e) => e.kind === "enter").length, 0);
  assert.ok(g.physics.contacts > 50);
  assert.ok(g.physics.steps > 100);
  assert.ok(validDiary(g.diary()));
  g.dispose();
});
test("real stair height; choice is deliberate; mid-attack retreat disposes world, exactly restores safe XY, no phantom damage or auto-reentry", () => {
  const g = game();
  const at = gate(g);
  assert.ok(surfaceHeight("approach", at) > 0.1);
  assert.equal(g.ecs.with("pawn", "role").size, 2);
  // Approach the west lantern, then remain in its little sheltered pocket.
  go(g, { x: -6.93, z: -0.1 });
  waitFor(
    g,
    () => g.state.boss?.phase === "windup" && g.state.boss.phaseT >= 40,
  );
  while (g.state.context?.id !== "return") g.step(fr({ x: -1 }));
  waitFor(g, () => g.state.boss?.phase === "active");
  assert.equal(g.state.context?.id, "return");
  const hp = g.state.hero.hp;
  g.step(key("interact"));
  assert.equal(g.state.mode, "approach");
  assert.ok(len(at, g.state.hero) < 0.001);
  assert.equal(g.state.boss, null);
  assert.equal(g.state.cue, null);
  assert.equal(g.ecs.with("pawn", "role").size, 1);
  assert.deepEqual(
    g.state.events.map((e) => e.kind),
    ["retreat"],
  );
  ticks(g, 70);
  assert.equal(g.state.hero.hp, hp);
  assert.equal(g.state.attempts, 1);
  g.step(key("interact"));
  assert.equal(g.state.mode, "arena");
  assert.equal(g.state.attempts, 2);
  assert.equal(g.state.boss?.hp, 138);
  g.dispose();
});
test("wordlessly timed hit controls: deliberate whiff, late tap parry, held block, dodge, untreated wound", () => {
  for (const what of ["parry", "block", "dodge", "hurt"]) {
    const g = game();
    gate(g);
    g.step(key("attack"));
    ticks(g, 24);
    assert.ok(has(g, "whiff"));
    waitFor(
      g,
      () => g.state.boss?.phase === "windup" && g.state.bossMove === "slam",
    );
    const fixed = { ...g.state.cue!.target };
    if (what === "block") g.step(key("guard", { heldGuard: true }));
    waitFor(
      g,
      () =>
        g.state.boss?.phase === "active" && (g.state.boss?.phaseT || 0) >= 12,
      145,
      () => fr({ heldGuard: what === "block" }),
    );
    assert.equal(g.state.cue?.target.x, fixed.x);
    const hp = g.state.hero.hp;
    if (what === "parry") g.step(key("guard", { heldGuard: true }));
    if (what === "dodge") g.step(key("dodge"));
    ticks(g, 11, fr({ heldGuard: what === "parry" || what === "block" }));
    const result = what === "dodge" ? "whiff" : what;
    assert.ok(
      g.state.events.some(
        (e) => e.kind === result && (what !== "dodge" || e.source === "boss"),
      ),
      what + " " + JSON.stringify(g.state.events.map((e) => e.kind)),
    );
    if (what === "hurt") assert.ok(g.state.hero.hp < hp);
    else assert.equal(g.state.hero.hp, hp);
    if (what === "parry") assert.equal(g.state.boss?.phase, "hurt");
    assert.ok(RULE.parry * DT === 0.15);
    g.dispose();
  }
});
test("clear, unique reward, safe diary, revisit; no timers in pause; safe import validation", () => {
  const g = game(),
    entry = gate(g),
    s = g.state;
  for (
    let t = 0;
    t < 2400 && s.boss && s.boss.hp > 0 && s.mode === "arena";
    t++
  ) {
    const h = s.hero,
      b = s.boss,
      dx = b.x - h.x,
      dz = b.z - h.z,
      d = Math.hypot(dx, dz),
      at =
        b.phase === "recover" ||
        b.phase === "hurt" ||
        b.phase === "windup" ||
        d < 1.93;
    let f = fr({
      x: d > 1.5 || b.phase === "recover" || b.phase === "hurt" ? dx / d : 0,
      z: d > 1.5 || b.phase === "recover" || b.phase === "hurt" ? dz / d : 0,
      heldAttack: at && d < 2.12 && h.stamina > 8,
    });
    if (h.hp < 42 && g.tea) f = key("tea", f);
    if (
      b.phase === "active" &&
      ((s.bossMove === "slam" && b.phaseT === 13) ||
        (s.bossMove === "sweep" && b.phaseT === 1))
    ) {
      f = key("guard", { x: dx / d, z: dz / d, heldGuard: true });
    }
    if (h.phase === "guard" && b.phase === "active")
      f = fr({ heldGuard: true });
    g.step(f);
  }
  assert.equal(s.mode, "arena");
  assert.ok(s.defeated, "beat opponent with legal move/attack/guard inputs");
  assert.equal(has(g, "clear"), 1);
  ticks(g, 40);
  go(g, WORLD.arena.reward);
  assert.equal(s.context?.id, "reward");
  g.step(key("interact"));
  g.step(key("interact"));
  assert.equal(has(g, "claim"), 1);
  const diary = g.diary();
  assert.ok(validDiary(diary));
  assert.ok(len(diary.hero, entry) < 0.001);
  const t = s.tick;
  g.pause(true);
  ticks(g, 40, fr({ x: 1 }));
  assert.equal(s.tick, t);
  const other = game();
  assert.ok(other.load(JSON.parse(JSON.stringify(diary))));
  assert.equal(other.state.mode, "approach");
  assert.equal(other.state.claimed, true);
  assert.equal(other.state.context?.id, "trial");
  other.step(key("interact"));
  assert.equal(other.state.boss, null);
  assert.equal(other.state.claimed, true);
  assert.equal(validDiary({ ...diary, claimed: true, defeated: false }), false);
  assert.equal(
    validDiary({ ...diary, hero: { ...diary.hero, x: 1e9 } }),
    false,
  );
  assert.equal(
    validDiary({ ...diary, hero: { ...diary.hero, x: "NaN" } }),
    false,
  );
  other.dispose();
  g.dispose();
});
test("fixed outlines: a full KCC footprint cannot leave land; different shore/cover approach routes exist", () => {
  for (const [path, id] of [
    [
      [
        { x: -4.75, z: -2.7 },
        { x: -3.12, z: -4.24 },
        { x: 0.2, z: -4.5 },
        { x: 3.98, z: -3.5 },
      ],
      "north",
    ],
    [
      [
        { x: -4.35, z: 1.98 },
        { x: -2.05, z: 2.95 },
        { x: -0.45, z: 4.07 },
        { x: 2.85, z: 4.2 },
      ],
      "south",
    ],
  ] as const) {
    const g = game();
    gate(g);
    for (const p of path) go(g, p, 0.24);
    assert.ok(floorLegal("arena", g.state.hero), id);
    g.dispose();
  }
});
test("shared island ABI validates one official layout example, no fake playable islands", async () => {
  const { listIslandSlots, resolveIsland } = await import(
      "../src/islands/manifest.ts"
    ),
    { defineIsland } = await import("../src/islands/contract.ts");
  const spec = resolveIsland("morning-moss");
  assert.ok(spec);
  assert.equal(spec.status, "layout");
  assert.equal(spec.entry.room, "dock-camp");
  assert.equal(
    listIslandSlots().filter((s) => s.status === "unregistered").length,
    5,
  );
  assert.equal(resolveIsland("moon-shell"), null);
  assert.throws(
    () =>
      defineIsland({ ...spec, entry: { ...spec.entry, marker: "made-up" } }),
    /arrival/,
  );
});
