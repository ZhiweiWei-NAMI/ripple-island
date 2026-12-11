import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { readyPhysics } from "../src/game/physics.ts";
import { RULE, WORLD, type Feedback } from "../src/game/contract.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import type { SeaShot } from "../src/game/campaign-types.ts";
import { makeInkLines, type SkillInk } from "../src/fx/frame-ink.ts";
import {
  createSkillInk,
  HOSTILE_BUBBLE_PALETTE,
  REFLECTED_BUBBLE_PALETTE,
} from "../src/fx/skill-ink.ts";
import { createTideInk, isTideParry, tideReflect } from "../src/fx/tide-ink.ts";
import { registerHooks } from "node:module";
import { armorReceipt } from "../src/fx/armor-paper.ts";
import { bossBandStore, shellSlotState } from "../src/presentation/boss-band-model.ts";
import { button, input } from "./route-tools.ts";
import { fixture, mount } from "./armor-019-play.ts";

const hook = registerHooks({
  resolve(spec, ctx, next) {
    if (!spec.startsWith(".")) return next(spec, ctx);
    const env = spec.endsWith(".json")
      ? { ...ctx, importAttributes: { ...ctx.importAttributes, type: "json" } }
      : ctx;
    try {
      const r = next(spec, env);
      return spec.endsWith(".json")
        ? { ...r, importAttributes: { type: "json" } }
        : r;
    } catch (e) {
      if (!/\.[a-z0-9]+$/i.test(spec)) {
        for (const suffix of [".ts", ".tsx", "/index.ts"]) {
          try {
            return next(spec + suffix, env);
          } catch {}
        }
      }
      throw e;
    }
  },
});
const howlerMod = await import("howler");
const { voice, createFieldAudio } = await import("../src/fx/audio.ts");
const { ProjectileFamilyFX } = await import(
  "../src/content/shared/fx/projectile-family/ProjectileFamilyFX.ts"
);
hook.deregister();

await readyPhysics();

const books = fixture("guard-019-moon.json");

function captureInk(draw: (b: SkillInk) => void) {
  const ops: { color: string; opacity: number; pts: number[][] }[] = [];
  draw({
    tri(a, b, c, color, alpha) {
      ops.push({ color: color.toLowerCase(), opacity: alpha, pts: [a.toArray(), b.toArray(), c.toArray()] });
    },
    quad(a, b, c, d, color, alpha) {
      ops.push({ color: color.toLowerCase(), opacity: alpha, pts: [a.toArray(), b.toArray(), c.toArray(), d.toArray()] });
    },
  });
  return ops;
}

function enterCrabArena(mode: "story-with-tide" | "rematch"): CampaignGame {
  if (mode === "rematch") {
    const g = mount(books["moon-two-plates"], "boss");
    button(g, "interact");
    assert.equal(g.state.moonRematch, true);
    assert.equal(g.state.boss?.id, "crab-king");
    assert.equal(g.bossShellLayers, 2);
    return g;
  }
  const g = mount(books["moon-first-ordinary-block"], "boss");
  if (!g.journey.skills.includes("tide")) g.journey.skills.push("tide");
  button(g, "interact");
  assert.equal(g.state.moonRematch, undefined);
  assert.equal(g.state.boss?.id, "crab-king");
  assert.equal(g.bossShellLayers, 2);
  return g;
}

/** Position hero safely inside the arena facing crab-king and wait for the natural 3-bubble volley,
 * then automatically raise Tide guard within < 9 frames when the center bubble approaches. */
function playTwoBubbleParriesToCrackShell(g: CampaignGame, lateralEvasion = false) {
  const s = g.state,
    h = s.hero,
    b = s.boss!;
  let emit = () => {};
  const band = bossBandStore(g, (cb) => {
    emit = cb;
    return () => {
      emit = () => {};
    };
  });
  const unsub = band.subscribe(() => {});

  const parriedShots: SeaShot[] = [];
  const allEvents: Feedback[] = [];
  const bandSnapshots: { tick: number; layers: number | null; slots: string[] }[] = [];
  let seenEventId = -1;
  let guardHoldLeft = 0;
  let guardCooldown = 0;

  try {
    // Enter arena cleanly past FIELD.arenaSafeX and hold mid-range (~3.3m from crab-king).
    for (let i = 0; i < 34; i++) {
      g.step(input({ x: 1 }));
      emit();
    }

    for (let step = 0; step < 960; step++) {
      const incoming = g.journey.projectiles
        .filter((q) => q.kind === "bubble" && !q.reflected && q.ttl > 0)
        .sort(
          (a, c) =>
            Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(c.x - h.x, c.z - h.z),
        )[0];

      let holdGuard = false,
        doDodge = false;
      let moveX = 0,
        moveZ = 0;

      if (guardCooldown > 0) guardCooldown--;

      // Keep comfortable mid-range spacing so crab-king fires 3-bubble sweep volleys cleanly.
      const distBoss = Math.hypot(b.x - h.x, b.z - h.z);
      if (guardHoldLeft > 0) {
        guardHoldLeft--;
        if (incoming) h.yaw = Math.atan2(-incoming.vx, -incoming.vz);
        holdGuard = true;
      } else if (incoming) {
        const distShot = Math.hypot(incoming.x - h.x, incoming.z - h.z);
        // Trigger fresh guard within < 9 frames right before bubble contact (< 0.78m at 2.8m/s ~ 4-5 frames).
        if (distShot <= 0.78 && guardCooldown === 0 && h.phase !== "guard") {
          h.yaw = Math.atan2(-incoming.vx, -incoming.vz);
          holdGuard = true;
          guardHoldLeft = 26;
          guardCooldown = 28;
        } else if (distShot > 0.9) {
          // Align laterally with the incoming bubble so we catch it squarely.
          const dz = incoming.z - h.z;
          if (Math.abs(dz) > 0.06) moveZ = Math.sign(dz) * 0.65;
        }
      } else if (s.cue && (b.phase === "windup" || b.phase === "active")) {
        const refPt = s.cue.kind === "slam" ? s.cue.target : s.cue.origin;
        const awayX = h.x - refPt.x,
          awayZ = h.z - refPt.z,
          awayD = Math.hypot(awayX, awayZ);
        if (awayD < s.cue.radius + 0.75) {
          moveX = h.x > -2.1 ? (awayD > 1e-3 ? awayX / awayD : -1) : 0.2;
          moveZ = Math.abs(awayZ) > 0.1 ? Math.sign(awayZ) : (h.z >= 0 ? 1 : -1);
        }
        if (
          s.cue.kind === "slam" &&
          b.phase === "active" &&
          b.phaseT >= RULE.slamImpact - 4 &&
          b.phaseT <= RULE.slamImpact &&
          h.phase !== "dodge"
        ) {
          doDodge = true;
        }
      } else {
        if (h.x < -2.25) moveX = 0.8;
        else if (distBoss < 3.25 && h.x > -2.1) moveX = -0.85;
        else if (distBoss > 3.85) moveX = 0.75;
      }

      // Perturb crab-king laterally while reflected bubbles are in flight to test homing accuracy!
      if (
        lateralEvasion &&
        g.journey.projectiles.some((q) => q.kind === "bubble" && q.reflected)
      ) {
        const dirSign = step % 24 < 12 ? 1 : -1;
        b.z = Math.max(-2.6, Math.min(2.6, b.z + dirSign * 0.055));
      }

      const edges = new Set<"guard" | "dodge">();
      if (holdGuard && h.phase !== "guard") edges.add("guard");
      if (doDodge) edges.add("dodge");
      g.step(
        input({
          x: moveX,
          z: moveZ,
          heldGuard: holdGuard,
          heldDodge: doDodge,
          edges,
        }),
      );
      emit();

      for (const q of g.journey.projectiles) {
        if (q.kind === "bubble" && q.reflected && !parriedShots.some((p) => p.id === q.id)) {
          parriedShots.push({ ...q });
        }
      }
      for (const e of s.events) {
        if (e.id > seenEventId) {
          seenEventId = e.id;
          allEvents.push(e);
          if (e.kind === "break" || e.kind === "reflect-contact") {
            const v = band.read();
            if (v && v.layers !== null) {
              bandSnapshots.push({
                tick: s.tick,
                layers: v.layers,
                slots: [1, 2].map((slot) => shellSlotState(slot, v.layers!, v.flying)),
              });
            }
          }
        }
      }

      if (g.bossShellLayers === 0) break;
    }

    return { parriedShots, allEvents, bandSnapshots };
  } finally {
    unsub();
  }
}

test("1. 视觉与音效区分：未弹反敌方泡泡弹 vs <9 帧潮盾弹反玩家侧金蓝色泡泡弹、金色浪花爆散与 reflect 合成音", () => {
  const { stroke } = makeInkLines();
  const skillInk = createSkillInk(stroke);
  const tideInk = createTideInk();
  const X = new Vector3(1, 0, 0),
    Y = new Vector3(0, 1, 0),
    N = new Vector3(0, 0, 1);

  const hostileShot: SeaShot = {
    id: 11,
    kind: "bubble",
    source: "crab-king",
    x: 1.8,
    y: 0.62,
    z: 0.15,
    vx: -2.8,
    vz: 0.12,
    radius: 0.28,
    ttl: 96,
    reflected: false,
  };
  const reflectedShot: SeaShot = {
    ...hostileShot,
    reflected: true,
    tint: "gold-blue",
    targetId: "crab-king",
    vx: 6.8,
    vz: -0.25,
    ttl: 150,
  };

  const hostilePalette = new Set<string>(Object.values(HOSTILE_BUBBLE_PALETTE));
  const goldBlueColors = Object.values(REFLECTED_BUBBLE_PALETTE);

  for (const low of [false, true]) {
    for (const crowded of [false, true]) {
      const hostileOps = captureInk((b) =>
        skillInk.liveShot(b, hostileShot, X, Y, N, low, crowded),
      );
      const reflectedOps = captureInk((b) =>
        skillInk.liveShot(b, reflectedShot, X, Y, N, low, crowded),
      );

      assert.ok(hostileOps.length > 0 && reflectedOps.length > 0);
      const hostileSeen = new Set(hostileOps.map((o) => o.color));
      const reflectedSeen = new Set(reflectedOps.map((o) => o.color));

      // Hostile bubble uses dark violet-indigo palette and ZERO gold-blue hues.
      assert.ok(hostileSeen.has("#594f70"));
      if (!crowded) assert.ok(hostileSeen.has("#c1bcd3") && hostileSeen.has("#a09ab5"));
      for (const c of goldBlueColors) {
        assert.equal(
          hostileSeen.has(c),
          false,
          `unreflected bubble must not contain player gold-blue color ${c}`,
        );
      }

      // Reflected bubble switches completely to ocean-blue core + warm-gold prism rim & wake.
      for (const c of hostilePalette) {
        assert.equal(
          reflectedSeen.has(c),
          false,
          `reflected gold-blue bubble must purge hostile color ${c}`,
        );
      }
      assert.ok(reflectedSeen.has("#238cb3"), "ocean-blue outer body/wake");
      assert.ok(reflectedSeen.has("#35cdf1"), "ocean-blue luminous inner core");
      assert.ok(reflectedSeen.has("#ffc251"), "warm-gold prism rim & spine trail");
      if (!crowded) assert.ok(reflectedSeen.has("#fff1a1"), "warm-gold crest foam highlight");
    }
  }

  // 3D InstancedMesh ProjectileFamilyFX also distinguishes hostile violet vs reflected gold-blue + burst shards.
  const family = new ProjectileFamilyFX(false);
  assert.notEqual(
    family.colorForShot(hostileShot).toLowerCase(),
    family.colorForShot(reflectedShot).toLowerCase(),
  );
  assert.equal(family.colorForShot(reflectedShot).toLowerCase(), "#238cb3");
  assert.equal(family.spec.palette.reflectedBubbleGold.toLowerCase(), "#ffc251");
  family.syncProjectiles([hostileShot, reflectedShot], 100);
  assert.equal(family.root.children.length >= 4, true);
  family.clear();

  // Tide counter wave-spray burst pairs reflect + tide-parry and emits golden foam (#ffca67 / #fff6bd) + ocean surge (#35cdf1).
  const reflectEv: Feedback = {
    id: 21,
    tick: 100,
    epoch: 2,
    kind: "reflect",
    source: "hero",
    target: "boss",
    sourceId: "hero",
    targetId: "crab-king",
    x: 0.2,
    y: 0.62,
    z: 0,
    nx: 1,
    nz: 0,
    variant: 0,
  };
  const parryEv: Feedback = {
    ...reflectEv,
    id: 22,
    kind: "tide-parry",
    nx: 1,
    nz: 0,
  };
  assert.equal(isTideParry(parryEv), true);
  assert.equal(tideReflect([reflectEv, parryEv], parryEv), reflectEv);
  const sprayOps = captureInk((b) => tideInk.counter(b, parryEv, reflectEv, 1, false));
  const sprayColors = new Set(sprayOps.map((o) => o.color));
  assert.ok(sprayColors.has("#ffca67") && sprayColors.has("#fff6bd") && sprayColors.has("#35cdf1"));

  // Offline Web Audio reflect / tide / pearl / shell synthesis produces finite, click-safe PCM waveforms.
  for (const k of ["tide", "reflect", "pearl", "shell"] as const) {
    const pcm = voice(k).channels[0];
    assert.ok(pcm.length > 3000 && pcm.every(Number.isFinite));
    assert.ok(pcm.some((v) => Math.abs(v) > 0.08), `${k} must be audible`);
    assert.equal(Math.abs(pcm[0]) < 1e-4, true, `${k} onset click guard`);
    assert.equal(Math.abs(pcm.at(-1)!) === 0, true, `${k} tail fade guard`);
  }
});

test("2. 精准回击与破壳闭环（故事模式 shieldArmor + 练习再战 foeArmor + 横移制导）：2->1->0 削甲、扣血、150 帧破壳倒地与弹体销毁", () => {
  for (const mode of ["story-with-tide", "rematch"] as const) {
    const g = enterCrabArena(mode);
    try {
      const heroStartHp = g.state.hero.hp;
      const { parriedShots, allEvents, bandSnapshots } =
        playTwoBubbleParriesToCrackShell(g, true);

      assert.ok(
        parriedShots.length >= 2,
        `${mode}: expected at least 2 Tide-reflected bubbles, got ${parriedShots.length}`,
      );
      for (const shot of parriedShots) {
        assert.equal(shot.reflected, true);
        assert.equal(shot.tint, "gold-blue");
        assert.equal(shot.targetId, "crab-king");
        assert.ok(Math.hypot(shot.vx, shot.vz) >= 6.79, "high-speed return lock");
      }

      // Verify reflect + tide-parry emitted on parry, and reflect-contact + break emitted on crab-king impact.
      const reflects = allEvents.filter((e) => e.kind === "reflect" && e.targetId === "crab-king");
      const tideParries = allEvents.filter((e) => e.kind === "tide-parry" && e.targetId === "crab-king");
      const contacts = allEvents.filter(
        (e) => e.kind === "reflect-contact" && e.targetId === "crab-king",
      );
      const breaks = allEvents.filter(
        (e) =>
          e.kind === "break" &&
          e.targetId === "crab-king" &&
          e.armorBreak?.cause === "reflect",
      );

      assert.ok(reflects.length >= 2 && tideParries.length >= 2);
      assert.ok(contacts.length >= 2, `${mode}: reflected bubbles must hit crab-king despite lateral motion`);
      assert.equal(breaks.length, 2, `${mode}: two reflected hits must strip armor 2 -> 1 -> 0`);
      assert.deepEqual(
        breaks.map((e) => [e.armorBreak?.before, e.armorBreak?.after]),
        [
          [2, 1],
          [1, 0],
        ],
      );

      // Every reflect armorBreak receipt validates cleanly in armorReceipt() for 3D shell/bib paper fracture.
      for (const br of breaks) {
        const sameTick = allEvents.filter((e) => e.tick === br.tick);
        assert.ok(
          armorReceipt(br, sameTick),
          `${mode}: armorReceipt must validate cause="reflect" break event`,
        );
      }

      // HP deducted accurately by 23 per reflected bubble (120 -> 97 -> 74) and projectile immediately destroyed on hit.
      assert.equal(contacts[0].health?.before, 120);
      assert.equal(contacts[0].health?.after, 97);
      assert.equal(contacts[1].health?.after, 74);
      assert.equal(g.bossShellLayers, 0);
      assert.ok(
        bandSnapshots.some((b) => b.layers === 1) &&
          bandSnapshots.some((b) => b.layers === 0),
      );

      // The projectile that triggered the 2nd break was destroyed immediately on impact (not lingering at crab center).
      const crackTick = breaks[1].tick;
      assert.equal(g.state.tick, crackTick);
      assert.equal(
        g.journey.projectiles.some(
          (q) => q.id === breaks[1].armorBreak?.actionId,
        ),
        false,
        "hitting reflected bubble must be destroyed immediately",
      );

      // At 0 armor, crab-king enters full 150-tick (2.5s) shell-break knockdown ("hurt").
      assert.equal(g.state.boss?.phase, "hurt");
      assert.equal(g.state.boss?.phaseDuration, 150);

      // Reflected bubbles never deal friendly-fire damage to hero, and no bubble slipped past Tide parry/guard.
      const bubbleHurts = allEvents.filter(
        (e) => e.kind === "hurt" && e.target === "hero" && e.sourceId === "crab-king",
      );
      assert.equal(bubbleHurts.length, 0, `${mode}: zero bubble damage taken during Tide parry sequence`);
    } finally {
      g.dispose();
    }
  }
});

test("3. 高速防隧穿线段扫掠：单帧跨过拍浪蟹碰撞盒中心的金蓝回击泡泡弹仍 100% 命中削甲并销毁", () => {
  const g = enterCrabArena("story-with-tide");
  try {
    const b = g.state.boss!;
    // Walk into arena so combat simulation is live.
    for (let i = 0; i < 10; i++) g.step(input({ x: 1 }));

    // Inject a reflected gold-blue bubble positioned just in front of crab-king with extreme velocity
    // that would step from (b.x - 1.05) to (b.x + 1.15) in a single 60Hz tick — tunneling past point checks!
    g.journey.projectiles.push({
      id: 777,
      kind: "bubble",
      source: "crab-king",
      targetId: "crab-king",
      tint: "gold-blue",
      reflected: true,
      x: b.x - 1.05,
      y: 0.62,
      z: b.z + 0.15,
      vx: 132, // 2.2m per tick (> diameter of crab collider)
      vz: 0,
      radius: 0.28,
      ttl: 40,
    });

    g.step(input({}));

    assert.equal(g.bossShellLayers, 1, "swept segment hit must strip 2 -> 1 without tunneling");
    assert.equal(b.hp, 97, "swept hit must deal 23 damage");
    assert.equal(
      g.journey.projectiles.some((q) => q.id === 777),
      false,
      "swept hit projectile must be destroyed on the contact tick",
    );
    assert.equal(
      g.state.events.some(
        (e) =>
          e.tick === g.state.tick &&
          e.kind === "break" &&
          e.armorBreak?.cause === "reflect" &&
          e.armorBreak.before === 2 &&
          e.armorBreak.after === 1,
      ),
      true,
    );
  } finally {
    g.dispose();
  }
});

test("4. 负例守卫：>=9 帧普通持盾格挡仅挡消绝不转金蓝回击；未举盾吃泡正常扣血；回击弹穿过玩家自身绝不友伤", () => {
  // 4A: Held guard past 9 frames (phaseT >= RULE.parry = 9) blocks & destroys bubble, ZERO gold-blue reflection.
  {
    const g = enterCrabArena("story-with-tide");
    try {
      for (let i = 0; i < 20; i++) g.step(input({ x: 1 }));
      const h = g.state.hero,
        b = g.state.boss!;
      h.yaw = Math.atan2(b.x - h.x, b.z - h.z);

      // Hold guard for 12 frames first so h.phase === "guard" and h.phaseT >= 9 (RULE.parry).
      for (let i = 0; i < 12; i++) {
        g.step(
          input({
            heldGuard: true,
            edges: i === 0 ? new Set(["guard"]) : new Set(),
          }),
        );
      }
      assert.equal(h.phase, "guard");
      assert.ok(h.phaseT >= RULE.parry, `expected phaseT >= ${RULE.parry}, got ${h.phaseT}`);

      const hpBefore = h.hp;
      g.journey.projectiles.push({
        id: 801,
        kind: "bubble",
        source: "crab-king",
        reflected: false,
        x: h.x + Math.sin(h.yaw) * 0.42,
        y: 0.62,
        z: h.z + Math.cos(h.yaw) * 0.42,
        vx: -Math.sin(h.yaw) * 2.8,
        vz: -Math.cos(h.yaw) * 2.8,
        radius: 0.28,
        ttl: 80,
      });

      g.step(input({ heldGuard: true }));

      assert.equal(
        g.state.events.some((e) => e.tick === g.state.tick && e.kind === "block"),
        true,
        "late held shield must emit ordinary block",
      );
      assert.equal(
        g.state.events.some(
          (e) =>
            e.tick === g.state.tick &&
            (e.kind === "reflect" || e.kind === "tide-parry"),
        ),
        false,
        "late held shield (>= 9 frames) must NEVER trigger perfect parry or reflect",
      );
      assert.equal(
        g.journey.projectiles.length,
        0,
        "blocked bubble must be destroyed and never converted to gold-blue shot",
      );
      assert.equal(h.hp, hpBefore, "blocked bubble deals 0 HP damage to hero");
      assert.equal(b.hp, 120);
      assert.equal(g.bossShellLayers, 2);
    } finally {
      g.dispose();
    }
  }

  // 4B: Unguarded hero hit by bubble takes normal HP damage and zero reflection.
  {
    const g = enterCrabArena("story-with-tide");
    try {
      for (let i = 0; i < 20; i++) g.step(input({ x: 1 }));
      const h = g.state.hero,
        hpBefore = h.hp;
      assert.notEqual(h.phase, "guard");

      g.journey.projectiles.push({
        id: 802,
        kind: "bubble",
        source: "crab-king",
        reflected: false,
        x: h.x + 0.35,
        y: 0.62,
        z: h.z,
        vx: -2.8,
        vz: 0,
        radius: 0.28,
        ttl: 80,
      });

      g.step(input({}));

      assert.ok(h.hp < hpBefore, `unguarded hero must lose HP (${hpBefore} -> ${h.hp})`);
      assert.equal(
        g.state.events.some(
          (e) => e.tick === g.state.tick && e.kind === "hurt" && e.target === "hero",
        ),
        true,
      );
      assert.equal(g.journey.projectiles.length, 0);
      assert.equal(g.bossShellLayers, 2);
    } finally {
      g.dispose();
    }
  }

  // 4C: Reflected player-side gold-blue bubble overlapping/crossing hero collider NEVER deals friendly-fire self-damage.
  {
    const g = enterCrabArena("story-with-tide");
    try {
      for (let i = 0; i < 20; i++) g.step(input({ x: 1 }));
      const h = g.state.hero,
        hpBefore = h.hp;

      g.journey.projectiles.push({
        id: 803,
        kind: "bubble",
        source: "crab-king",
        targetId: "crab-king",
        tint: "gold-blue",
        reflected: true,
        x: h.x - 0.15,
        y: 0.62,
        z: h.z,
        vx: 6.8,
        vz: 0,
        radius: 0.28,
        ttl: 120,
      });

      for (let i = 0; i < 4; i++) g.step(input({}));

      assert.equal(h.hp, hpBefore, "reflected gold-blue bubble must never damage hero");
      assert.equal(
        g.state.events.some((e) => e.kind === "hurt" && e.target === "hero"),
        false,
      );
    } finally {
      g.dispose();
    }
  }
});

test("5. 音频路由与掩体微绕行：弹反同帧同时触发 tide + reflect 音效（静音时静默），掩体边缘回击弹微绕行精准命中拍浪蟹", () => {
  // 5A: Cover-edge tangent steering — launch a reflected gold-blue bubble whose straight chord grazes an intact arena cover.
  const g = enterCrabArena("story-with-tide");
  try {
    for (let i = 0; i < 12; i++) g.step(input({ x: 1 }));
    const b = g.state.boss!;
    const cover = WORLD.arena.covers[0];
    // Place crab-king beyond cover and launch reflected bubble slightly offset so cover-avoidance steers past cover rim.
    b.x = cover.x + 1.85;
    b.z = cover.z + 0.18;
    g.journey.projectiles.push({
      id: 901,
      kind: "bubble",
      source: "crab-king",
      targetId: "crab-king",
      tint: "gold-blue",
      reflected: true,
      x: cover.x - 1.35,
      y: 0.62,
      z: cover.z + cover.r + 0.22,
      vx: 6.8,
      vz: -0.2,
      radius: 0.28,
      ttl: 120,
    });

    let hit = false;
    for (let i = 0; i < 45; i++) {
      g.step(input({}));
      if (
        g.state.events.some(
          (e) => e.kind === "reflect-contact" && e.targetId === "crab-king",
        )
      ) {
        hit = true;
        break;
      }
    }
    assert.equal(hit, true, "reflected bubble must steer past cover rim and hit crab-king");
    assert.equal(g.bossShellLayers, 1);
    assert.equal(b.hp, 97);
  } finally {
    g.dispose();
  }

  // 5B: createFieldAudio() plays both 'tide' and 'reflect' on same-tick bubble parry, and stays silent when muted.
  const listeners = new Map<string, Set<(ev?: unknown) => void>>();
  const prevWin = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const fakeWin = {
    addEventListener(type: string, fn: (ev?: unknown) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (ev?: unknown) => void) {
      listeners.get(type)?.delete(fn);
    },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
  const fakeDoc = {
    hidden: false,
    addEventListener: fakeWin.addEventListener,
    removeEventListener: fakeWin.removeEventListener,
  };
  (globalThis as Record<string, unknown>).window = fakeWin;
  (globalThis as Record<string, unknown>).document = fakeDoc;

  const { Howl, Howler } = howlerMod;
  const origInit = (Howl.prototype as unknown as { init: () => unknown }).init;
  const origState = Howl.prototype.state;
  const origPlay = Howl.prototype.play;
  const origVol = Howl.prototype.volume;
  const origRate = Howl.prototype.rate;
  const origStereo = Howl.prototype.stereo;
  const origFade = Howl.prototype.fade;
  const origMute = Howl.prototype.mute;
  const origStop = Howl.prototype.stop;
  const origUnload = Howl.prototype.unload;
  const origPlaying = Howl.prototype.playing;
  const origUsing = Howler.usingWebAudio;
  const origCtx = Howler.ctx;
  const origMaster = Howler.masterGain;

  (Howl.prototype as unknown as { init: () => unknown }).init = function () {
    return this;
  };
  Howl.prototype.state = () => "loaded";
  Howl.prototype.play = () => 1;
  Howl.prototype.volume = (() => 0.7) as unknown as typeof Howl.prototype.volume;
  Howl.prototype.rate = (() => 1) as unknown as typeof Howl.prototype.rate;
  Howl.prototype.stereo = (() => Howl.prototype) as unknown as typeof Howl.prototype.stereo;
  Howl.prototype.fade = (() => Howl.prototype) as unknown as typeof Howl.prototype.fade;
  Howl.prototype.mute = (() => Howl.prototype) as unknown as typeof Howl.prototype.mute;
  Howl.prototype.stop = (() => Howl.prototype) as unknown as typeof Howl.prototype.stop;
  Howl.prototype.unload = (() => {}) as unknown as typeof Howl.prototype.unload;
  Howl.prototype.playing = () => false;
  Howler.usingWebAudio = true;
  const makeGain = () => ({
    gain: { value: 1, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} },
    connect() {},
    disconnect() {},
  });
  (Howler as unknown as Record<string, unknown>).ctx = {
    state: "running",
    sampleRate: 22050,
    currentTime: 0,
    resume: () => Promise.resolve(),
    createGain: makeGain,
    createBiquadFilter: () => ({ frequency: makeGain().gain, Q: makeGain().gain, type: "lowpass", connect() {}, disconnect() {} }),
    createOscillator: () => ({ frequency: makeGain().gain, type: "sine", connect() {}, disconnect() {}, start() {}, stop() {} }),
    createBuffer: (_c: number, len: number, sr: number) => ({ getChannelData: () => new Float32Array(len), sampleRate: sr }),
    createBufferSource: () => ({ buffer: null, loop: false, playbackRate: makeGain().gain, connect() {}, disconnect() {}, start() {}, stop() {} }),
  };
  (Howler as unknown as Record<string, unknown>).masterGain = makeGain();

  const audio = createFieldAudio();
  try {
    // Trigger genuine user gesture unlock.
    for (const fn of listeners.get("keydown") ?? []) {
      fn({ type: "keydown", isTrusted: true, repeat: false });
    }
    audio.unlock();
    assert.equal(audio.inspect().unlocked, true);

    const g2 = enterCrabArena("story-with-tide");
    try {
      const s = g2.state;
      s.events.push(
        {
          id: 5001,
          tick: s.tick,
          epoch: s.epoch,
          kind: "reflect",
          source: "hero",
          target: "boss",
          sourceId: "hero",
          targetId: "crab-king",
          x: 0.3,
          y: 0.62,
          z: 0,
          nx: 1,
          nz: 0,
          variant: 0,
        },
        {
          id: 5002,
          tick: s.tick,
          epoch: s.epoch,
          kind: "tide-parry",
          source: "hero",
          target: "boss",
          sourceId: "hero",
          targetId: "crab-king",
          x: 0.3,
          y: 0.62,
          z: 0,
          nx: 1,
          nz: 0,
          variant: 0,
        },
      );
      audio.sync({ state: s, quality: "high" });
      const kinds = audio.inspect().starts.map((x) => x.kind);
      assert.equal(kinds.includes("reflect"), true, "reflect audio must play alongside tide-parry");
      assert.equal(kinds.includes("tide"), true, "tide audio must play on tide-parry");

      // Muted negative guard: reflect-contact + break while muted must emit zero new audio starts.
      const beforeCount = audio.inspect().starts.length;
      audio.setMuted(true);
      s.tick += 1;
      s.events.push({
        id: 5003,
        tick: s.tick,
        epoch: s.epoch,
        kind: "reflect-contact",
        source: "hero",
        target: "boss",
        sourceId: "hero",
        targetId: "crab-king",
        x: 1.5,
        y: 0.62,
        z: 0,
        nx: 1,
        nz: 0,
        variant: 0,
      });
      audio.sync({ state: s, quality: "high" });
      assert.equal(audio.inspect().starts.length, beforeCount, "muted audio must not play starts");
    } finally {
      g2.dispose();
    }
  } finally {
    audio.destroy();
    (Howl.prototype as unknown as { init: () => unknown }).init = origInit;
    Howl.prototype.state = origState;
    Howl.prototype.play = origPlay;
    Howl.prototype.volume = origVol;
    Howl.prototype.rate = origRate;
    Howl.prototype.stereo = origStereo;
    Howl.prototype.fade = origFade;
    Howl.prototype.mute = origMute;
    Howl.prototype.stop = origStop;
    Howl.prototype.unload = origUnload;
    Howl.prototype.playing = origPlaying;
    Howler.usingWebAudio = origUsing;
    (Howler as unknown as Record<string, unknown>).ctx = origCtx;
    (Howler as unknown as Record<string, unknown>).masterGain = origMaster;
    if (prevWin === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = prevWin;
    if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = prevDoc;
  }
});
