import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { RULE } from "../src/game/contract.ts";
import { Controls } from "../src/game/input.ts";
import {
  PARRY_CHAIN_SECONDS,
  grantParryChainWindow,
  isParryChainActive,
  syncParryChainGuard,
} from "../src/game/parry-chain.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { type Diary, type MossGame } from "../src/game/simulation.ts";

await readyPhysics();

const loadBook = (name: string): Diary =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));

function createArenaGame(): CampaignGame {
  const g = new CampaignGame("low");
  assert.ok(g.load(loadBook("earned-two-seal-great-bell-gate")));
  g.start();
  return g;
}

function drive<T>(g: MossGame, work: (hand: ReturnType<typeof makeHand>) => T): T {
  const w = new EventTarget();
  const old = Object.getOwnPropertyDescriptors(globalThis);
  const set = (k: string, value: unknown) =>
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  set("window", w);
  for (const k of ["HTMLInputElement", "HTMLTextAreaElement", "HTMLButtonElement"]) {
    set(k, class {});
  }
  const hand = makeHand(g, w);
  try {
    return work(hand);
  } finally {
    hand.control.dispose();
    g.dispose();
    for (const k of ["window", "HTMLInputElement", "HTMLTextAreaElement", "HTMLButtonElement"]) {
      if (old[k]) Object.defineProperty(globalThis, k, old[k]);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
}

function makeHand(g: MossGame, w: EventTarget) {
  const s = g.state;
  const h = s.hero;
  const control = new Controls(
    () => s.playing && !s.paused,
    () => {},
    () => g.pause(true),
  );
  const key = (code: string, held: boolean) => {
    const e = new Event(held ? "keydown" : "keyup", { cancelable: true });
    Object.assign(e, { code, repeat: false });
    w.dispatchEvent(e);
  };
  const step = () => {
    const f = control.frame();
    g.step(f);
    return {
      tick: s.tick,
      phase: h.phase,
      age: h.phaseT,
      hp: h.hp,
      stamina: h.stamina,
      events: s.events.filter((e) => e.tick === s.tick),
    };
  };
  const enterArena = () => {
    key("KeyE", true);
    step();
    key("KeyE", false);
    // Walk slightly inside the safe arena zone so hero.x >= FIELD.arenaSafeX
    key("KeyD", true);
    for (let i = 0; i < 24; i++) step();
    key("KeyD", false);
    // Stabilize yaw facing +X (toward incoming test projectiles)
    for (let i = 0; i < 4; i++) step();
  };
  return { control, key, step, enterArena };
}

let nextShotId = 9000;
function spawnIncomingShot(
  g: CampaignGame,
  kind: "bubble" | "wave" | "gust",
  fromFront = true,
) {
  const h = g.state.hero;
  const dirX = fromFront ? Math.sin(h.yaw) : -Math.sin(h.yaw);
  const dirZ = fromFront ? Math.cos(h.yaw) : -Math.cos(h.yaw);
  const speed = 6.0;
  // Spawn 0.45m away moving directly toward hero so it intersects on the very next shots() tick
  const dist = 0.42;
  const shot = {
    id: ++nextShotId,
    kind,
    x: h.x + dirX * dist,
    z: h.z + dirZ * dist,
    y: kind === "wave" ? 0.32 : 0.62,
    vx: -dirX * speed,
    vz: -dirZ * speed,
    radius: 0.24,
    ttl: 90,
    reflected: false,
    source: g.state.boss?.id ?? "crab-king",
  };
  g.journey.projectiles.push(shot);
  return shot;
}

test("parry-chain contract: exact 0.25s (15 ticks @ 60Hz) window and immediate phase-exit invalidation", () => {
  assert.equal(RULE.parry, 9);
  assert.equal(RULE.parryChain, 15);
  assert.equal(PARRY_CHAIN_SECONDS, 0.25);

  const guardPawn = { phase: "guard" as const, phaseT: 8, phaseDuration: 90, progress: 8 / 90 };
  const deadline = grantParryChainWindow(guardPawn, 100);
  assert.equal(deadline, 115);

  // Exact +15 ticks (0.250s) is active and clamps phaseT < RULE.parry
  guardPawn.phaseT = 9;
  assert.equal(isParryChainActive(guardPawn, 115, deadline), true);
  assert.equal(syncParryChainGuard(guardPawn, 115, deadline), 115);
  assert.equal(guardPawn.phaseT, RULE.parry - 1);

  // +16 ticks (0.267s > 0.25s) expires and lets phaseT advance past RULE.parry
  guardPawn.phaseT = 9;
  assert.equal(isParryChainActive(guardPawn, 116, deadline), false);
  assert.equal(syncParryChainGuard(guardPawn, 116, deadline), -1);
  assert.equal(guardPawn.phaseT, 9);

  // Non-guard phases immediately clear the window
  for (const phase of ["idle", "walk", "dodge", "attack", "hurt", "dead"] as const) {
    assert.equal(grantParryChainWindow({ phase }, 100), -1);
    assert.equal(isParryChainActive({ phase }, 105, 115), false);
    assert.equal(
      syncParryChainGuard({ phase, phaseT: 2, phaseDuration: 20, progress: 0.1 }, 105, 115),
      -1,
    );
  }
});

test("positive: 3-bubble, 4-sonic-wave, and 5-wind-gust barrages chain-parry smoothly within 0.25s grace window", () => {
  const barrages: Array<{
    label: string;
    kind: "bubble" | "wave" | "gust";
    count: number;
    intervalTicks: number;
  }> = [
    { label: "3-bubble", kind: "bubble", count: 3, intervalTicks: 10 }, // 167ms spacing
    { label: "4-wave", kind: "wave", count: 4, intervalTicks: 12 }, // 200ms spacing
    { label: "5-gust (exact 0.25s boundary)", kind: "gust", count: 5, intervalTicks: 15 }, // 250ms exact boundary
  ];

  for (const barrage of barrages) {
    const g = createArenaGame();
    drive(g, ({ key, step, enterArena }) => {
      enterArena();
      // Keep arena clean of ambient boss shots so only our barrage is tested
      g.journey.projectiles.length = 0;
      const startHp = g.state.hero.hp;

      // Raise Tide Shield
      key("KeyL", true);
      for (let i = 0; i < 6; i++) step(); // phaseT = 6 < 9

      let parriedCount = 0;
      let reflectedCount = 0;

      for (let shotIndex = 0; shotIndex < barrage.count; shotIndex++) {
        if (shotIndex > 0) {
          for (let wait = 0; wait < barrage.intervalTicks - 1; wait++) {
            const idleTick = step();
            assert.equal(
              idleTick.phase,
              "guard",
              `${barrage.label}: hero should remain in guard between shots`,
            );
          }
        }
        const shot = spawnIncomingShot(g, barrage.kind, true);
        const res = step();
        assert.equal(
          res.events.some((e) => e.kind === "tide-parry"),
          true,
          `${barrage.label} shot #${shotIndex + 1} (interval ${barrage.intervalTicks} ticks) must trigger tide-parry`,
        );
        assert.equal(
          res.events.some((e) => e.kind === "reflect"),
          true,
          `${barrage.label} shot #${shotIndex + 1} must trigger reflect`,
        );
        assert.equal(
          res.events.some((e) => e.kind === "hurt" || e.kind === "block"),
          false,
          `${barrage.label} shot #${shotIndex + 1} must not cause hurt or degrade to ordinary block`,
        );
        assert.equal(shot.reflected, true, `${barrage.label} shot #${shotIndex + 1} must be reflected`);
        assert.equal(g.state.hero.hp, startHp, `${barrage.label}: zero HP loss`);
        parriedCount++;
        reflectedCount++;
      }

      assert.equal(parriedCount, barrage.count);
      assert.equal(reflectedCount, barrage.count);
      key("KeyL", false);
    });
  }
});

test("negative: shot arriving after 0.25s grace window (> 15 ticks) reverts to ordinary block, not parry", () => {
  const g = createArenaGame();
  drive(g, ({ key, step, enterArena }) => {
    enterArena();
    g.journey.projectiles.length = 0;

    // Raise Tide Shield and parry shot #1 at phaseT = 7 (< 9)
    key("KeyL", true);
    for (let i = 0; i < 7; i++) step();

    const first = spawnIncomingShot(g, "bubble", true);
    const firstRes = step();
    assert.equal(firstRes.events.some((e) => e.kind === "tide-parry"), true);
    assert.equal(first.reflected, true);

    // Wait 15 full ticks with no incoming shots; next shot arrives on tick +16 (266.7ms > 0.25s)
    for (let i = 0; i < 15; i++) step();

    const staminaBeforeLate = g.state.hero.stamina;
    const late = spawnIncomingShot(g, "bubble", true);
    const lateRes = step();

    assert.equal(lateRes.age >= RULE.parry, true, "guard phaseT must exceed RULE.parry after 0.25s");
    assert.equal(
      lateRes.events.some((e) => e.kind === "tide-parry" || e.kind === "reflect"),
      false,
      "shot after 0.25s window must not trigger tide-parry or reflect",
    );
    assert.equal(
      lateRes.events.some((e) => e.kind === "block"),
      true,
      "shot after 0.25s window while still holding guard must fall back to ordinary block",
    );
    assert.equal(late.reflected, false);
    assert.ok(lateRes.stamina < staminaBeforeLate - 5, "ordinary block must consume stamina");
    key("KeyL", false);
  });
});

test("negative guards: releasing shield, dodging, or getting hit immediately clears the 0.25s chain window", () => {
  // 1. Releasing shield immediately clears chain window -> next shot damages hero (no shieldless invulnerability)
  {
    const g = createArenaGame();
    drive(g, ({ key, step, enterArena }) => {
      enterArena();
      g.journey.projectiles.length = 0;
      const startHp = g.state.hero.hp;

      key("KeyL", true);
      for (let i = 0; i < 5; i++) step();
      const first = spawnIncomingShot(g, "bubble", true);
      assert.equal(step().events.some((e) => e.kind === "tide-parry"), true);
      assert.equal(first.reflected, true);

      // Release shield 2 ticks later (33ms << 250ms)
      step();
      key("KeyL", false);
      const released = step();
      assert.notEqual(released.phase, "guard");

      // Next shot arrives well within 0.25s of shot #1, but shield is down -> must hurt hero
      const second = spawnIncomingShot(g, "bubble", true);
      const hitRes = step();
      assert.equal(hitRes.events.some((e) => e.kind === "tide-parry" || e.kind === "reflect"), false);
      assert.equal(hitRes.events.some((e) => e.kind === "hurt"), true);
      assert.equal(second.reflected, false);
      assert.ok(g.state.hero.hp < startHp, "unshielded hero must take damage");
    });
  }

  // 2. Dodging during 0.25s chain window immediately clears it (hero transitions to dodge, no guard parry)
  {
    const g = createArenaGame();
    drive(g, ({ key, step, enterArena }) => {
      enterArena();
      g.journey.projectiles.length = 0;

      key("KeyL", true);
      for (let i = 0; i < 5; i++) step();
      spawnIncomingShot(g, "wave", true);
      assert.equal(step().events.some((e) => e.kind === "tide-parry"), true);

      // Cancel guard into dodge
      key("KeyK", true);
      const dodged = step();
      key("KeyK", false);
      key("KeyL", false);
      assert.equal(dodged.phase, "dodge");

      // Advance past dodge i-frames (iframeLast = 12) while still within dodge recovery
      for (let i = 0; i < RULE.iframeLast + 1; i++) step();
      const postIframeShot = spawnIncomingShot(g, "wave", true);
      const res = step();
      assert.equal(res.events.some((e) => e.kind === "tide-parry" || e.kind === "reflect"), false);
      assert.equal(postIframeShot.reflected, false);
    });
  }

  // 3. Taking a hit from behind while guarding immediately interrupts & clears chain window
  {
    const g = createArenaGame();
    drive(g, ({ key, step, enterArena }) => {
      enterArena();
      g.journey.projectiles.length = 0;
      const startHp = g.state.hero.hp;

      key("KeyL", true);
      for (let i = 0; i < 5; i++) step();
      spawnIncomingShot(g, "gust", true);
      assert.equal(step().events.some((e) => e.kind === "tide-parry"), true);

      // Shot from behind hits unfaced hero 2 ticks later (33ms << 250ms)
      step();
      spawnIncomingShot(g, "gust", false);
      const backHit = step();
      assert.equal(backHit.events.some((e) => e.kind === "hurt"), true);
      assert.equal(backHit.phase, "hurt");
      assert.ok(g.state.hero.hp < startHp);

      // Front shot arriving 2 ticks later during hurt cannot trigger tide-parry or reflect
      step();
      const followUp = spawnIncomingShot(g, "gust", true);
      const followRes = step();
      assert.equal(followRes.events.some((e) => e.kind === "tide-parry" || e.kind === "reflect"), false);
      assert.equal(followUp.reflected, false);
      key("KeyL", false);
    });
  }
});
