import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import * as T from "three";
import { NativeCreature } from "../src/actors/creatures.ts";
import { FoeHitWhite, PAPER_HIT_WHITE_MS } from "../src/actors/FoeHitWhite.ts";
import { chargeInk, releaseFraction } from "../src/fx/warning-rim.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD, type CombatCue, type V2 } from "../src/game/contract.ts";
import { readyPhysics } from "../src/game/physics.ts";
import type { Cmd } from "../src/game/simulation.ts";
import { heroTouchesSweepFootprint } from "../src/game/sweep-footprint.ts";
import { readFlair } from "../src/presentation/combat-receipts-model.ts";
import { button, input } from "./route-tools.ts";

await readyPhysics();

const moonFixture = JSON.parse(
  readFileSync(new URL("./fixtures/moon-scissor-finite-fan.json", import.meta.url), "utf8"),
);
const comboFixture = JSON.parse(
  readFileSync(new URL("./fixtures/ordinary-combo-replays.json", import.meta.url), "utf8"),
).two;

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function stepRouteKeys(
  g: CampaignGame,
  keys: readonly [number, string][],
  upTo: number,
  onStep?: (t: number) => void,
) {
  let k = "";
  let idx = 0;
  for (let t = 1; t <= upTo; t++) {
    if (keys[idx]?.[0] === t - 1) {
      k = keys[idx][1];
      idx++;
    }
    const x = Number(k.includes("d")) - Number(k.includes("a"));
    const z = Number(k.includes("s")) - Number(k.includes("w"));
    const norm = Math.max(1, Math.hypot(x, z));
    g.step(input({ x: x / norm, z: z / norm }));
    onStep?.(t);
  }
}

test("T-ISL2-013 [正例] 剪刀蟹横行逼近、出招前双钳高举与双拍咔嗒张合动画", () => {
  const g = new CampaignGame("low");
  const actor = new NativeCreature("scissor-crab", "scissor-crab");
  try {
    assert.ok(g.load(moonFixture.book));
    g.start();
    assert.equal(g.state.context?.id, "skirmish");
    button(g, "interact");
    const s = g.state;
    const crab = s.adds?.[0];
    assert.ok(crab && crab.id === "scissor-crab" && crab.look === "scissor-crab");

    // 1) 验证横行逼近：移动方向相对直指主角方位存在明显横向偏角（~0.42 rad）
    const lateralAngles: number[] = [];
    const route = moonFixture.routes.find((r: { label: string }) => r.label === "moon-real-inner")!;
    stepRouteKeys(g, route.keys, route.warning - 1, () => {
      if (crab.phase === "walk" && crab.speed > 0.5) {
        const directYaw = Math.atan2(s.hero.x - crab.x, s.hero.z - crab.z);
        const moveYaw = Math.atan2(crab.vx, crab.vz);
        lateralAngles.push(Math.abs(angleDiff(moveYaw, directYaw)));
      }
    });
    assert.ok(lateralAngles.length >= 10, `expected crab-walk samples, got ${lateralAngles.length}`);
    const avgLateral = lateralAngles.reduce((a, b) => a + b, 0) / lateralAngles.length;
    assert.ok(
      avgLateral > 0.2 && avgLateral < 1.2,
      `expected oblique lateral crab-walk angle (~0.42 rad), got ${avgLateral.toFixed(3)}`,
    );

    // 2) 验证出招前双钳高举 + 双钳颚部咔嗒张合动画
    const sampleY = (pawnPhase: typeof crab.phase, progress: number, tick: number) => {
      const mockState = { ...s, tick, elapsed: tick / 60, events: [] };
      const mockPawn = {
        ...crab,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        attackYaw: 0,
        phase: pawnPhase,
        progress,
        phaseT: Math.round(progress * 27),
        phaseDuration: 27,
      };
      actor.update(mockState, mockPawn);
      actor.world.updateMatrixWorld(true);
      const clawL = actor.rig.b["mount.claw.L"]!.getWorldPosition(new T.Vector3()).y;
      const clawR = actor.rig.b["mount.claw.R"]!.getWorldPosition(new T.Vector3()).y;
      const jawL = actor.rig.b["jaw.moving.L"]!.quaternion.clone();
      const jawR = actor.rig.b["jaw.moving.R"]!.quaternion.clone();
      return { clawL, clawR, jawL, jawR };
    };

    const idle = sampleY("idle", 0, 1000);
    const windMid = sampleY("windup", 0.5, 1015);
    const windA = sampleY("windup", 0.375, 1018);
    const windB = sampleY("windup", 0.625, 1021);
    const windC = sampleY("windup", 0.875, 1024);
    const windEnd = sampleY("windup", 1.0, 1028);
    const activeMid = sampleY("active", 0.5, 1038);

    // 双钳在前摇阶段显著抬高（抬升超过 0.25m），随后在剪击 active 阶段下压挥剪
    assert.ok(
      windEnd.clawL - idle.clawL > 0.25 && windEnd.clawR - idle.clawR > 0.25,
      `expected both claws raised high in windup: idle=(${idle.clawL.toFixed(3)},${idle.clawR.toFixed(3)}) windEnd=(${windEnd.clawL.toFixed(3)},${windEnd.clawR.toFixed(3)})`,
    );
    assert.ok(
      windMid.clawL > idle.clawL + 0.15 && windMid.clawR > idle.clawR + 0.15,
      "both claws must already be lifted mid-windup",
    );
    assert.ok(
      activeMid.clawL < windEnd.clawL - 0.35 && activeMid.clawR < windEnd.clawR - 0.35,
      "both claws must snap downward during active pinch",
    );
    // 前摇期间左右动颚存在明显的双拍咔嗒张合角位移
    assert.ok(
      windA.jawL.angleTo(windB.jawL) > 0.25 &&
        windA.jawR.angleTo(windB.jawR) > 0.25 &&
        windB.jawL.angleTo(windC.jawL) > 0.1 &&
        windB.jawR.angleTo(windC.jawR) > 0.1,
      "moving pincer jaws must clack during windup",
    );
  } finally {
    actor.dispose();
    g.dispose();
  }
});

test("T-ISL2-013 [正例] 出招前咔嗒音效(claw-clack)双拍波形特征与实时触发单次锁定", async () => {
  const plays: { pcm: string | null; rate: number; gain: number; pan: number; stopped: boolean }[] = [];
  const jobs: (() => void)[] = [];
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  const digest = (b: Buffer) => createHash("sha256").update(b).digest("hex");

  class Howl {
    pcm: string | null;
    active = false;
    gain = 0.7;
    last = 0;
    constructor(o: { src: string[] }) {
      const u = o.src[0];
      this.pcm = u.startsWith("data:audio/wav;base64,")
        ? digest(Buffer.from(u.split(",")[1], "base64").subarray(44))
        : null;
    }
    state() {
      return "loaded";
    }
    playing() {
      return this.active;
    }
    play() {
      this.active = true;
      plays.push({ pcm: this.pcm, rate: 1, gain: this.gain, pan: 0, stopped: false });
      return (this.last = plays.length);
    }
    volume(gain?: number, id?: number) {
      if (gain !== undefined) {
        this.gain = gain;
        if (id) plays[id - 1].gain = gain;
      }
      return this.gain;
    }
    rate(rate: number, id: number) {
      plays[id - 1].rate = rate;
    }
    stereo(pan: number, id: number) {
      plays[id - 1].pan = pan;
    }
    stop() {
      this.active = false;
      if (this.last > 0) plays[this.last - 1].stopped = true;
    }
    mute() {}
    unload() {}
    fade() {}
  }

  const shim = {
    Howl,
    Howler: {
      ctx: { state: "running", resume: () => Promise.resolve() },
      masterGain: {},
      usingWebAudio: true,
      volume() {
        return 0.75;
      },
    },
  };
  const globals: Record<string, unknown> = {
    __tIsl2013Mixer: shim,
    window: {
      performance: globalThis.performance,
      setTimeout(f: () => void) {
        jobs.push(f);
        return 1;
      },
      clearTimeout() {},
      addEventListener(k: string, f: (e: unknown) => void) {
        if (!listeners.has(k)) listeners.set(k, new Set());
        listeners.get(k)!.add(f);
      },
      removeEventListener(k: string, f: (e: unknown) => void) {
        listeners.get(k)?.delete(f);
      },
    },
    document: { hidden: false },
    navigator: { userActivation: { isActive: true } },
  };
  const prev = Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
  for (const [k, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  }
  const moduleUrl =
    "data:text/javascript," + encodeURIComponent("export const {Howl,Howler}=globalThis.__tIsl2013Mixer;");
  const hook = registerHooks({
    resolve(spec, ctx, next) {
      if (spec === "howler") return { url: moduleUrl, shortCircuit: true };
      try {
        return next(spec, ctx);
      } catch (e) {
        if (spec.startsWith(".") && !/\.[\w]+$/.test(spec)) return next(spec + ".ts", ctx);
        throw e;
      }
    },
  });

  const g = new CampaignGame("low");
  let destroyAudio = () => {};
  try {
    const { createFieldAudio, voice } = await import("../src/fx/audio.ts");
    hook.deregister();

    // 1) 验证 claw-clack 合成波形：双拍能量峰 + 中间静音谷 + 无削波
    const clackWav = voice("claw-clack");
    const samples = clackWav.channels[0];
    const sr = clackWav.sampleRate;
    assert.ok(samples.length >= Math.floor(sr * 0.19), "claw-clack duration should cover two crisp snaps");
    const rmsWindow = (t0: number, t1: number) => {
      const i0 = Math.max(0, Math.floor(t0 * sr));
      const i1 = Math.min(samples.length, Math.floor(t1 * sr));
      let sum = 0;
      for (let i = i0; i < i1; i++) sum += samples[i] * samples[i];
      return Math.sqrt(sum / Math.max(1, i1 - i0));
    };
    const peak1 = rmsWindow(0.0, 0.025);
    const valley = rmsWindow(0.048, 0.082);
    const peak2 = rmsWindow(0.088, 0.115);
    let maxAbs = 0;
    for (let i = 0; i < samples.length; i++) maxAbs = Math.max(maxAbs, Math.abs(samples[i]));
    assert.ok(peak1 > 0.05 && peak2 > 0.05, `expected two strong snap peaks, got ${peak1.toFixed(4)} / ${peak2.toFixed(4)}`);
    assert.ok(valley < peak1 * 0.25 && valley < peak2 * 0.25, `expected distinct valley between snaps, got ${valley.toFixed(4)}`);
    assert.ok(maxAbs <= 1.0, `claw-clack waveform must not clip, maxAbs=${maxAbs}`);

    // 2) 验证实战进入 scissor-crab windup 时实时触发 claw-clack 且每次出招仅触发一次
    const audio = createFieldAudio();
    destroyAudio = () => audio.destroy();
    for (const fn of listeners.get("pointerdown") ?? []) {
      fn({ type: "pointerdown", isTrusted: true, pointerType: "mouse", button: 0 });
    }
    audio.unlock();
    while (jobs.length) jobs.shift()!();

    assert.ok(g.load(moonFixture.book));
    g.start();
    button(g, "interact");
    const route = moonFixture.routes.find((r: { label: string }) => r.label === "moon-real-inner")!;
    let windupStartTick = -1;
    stepRouteKeys(g, route.keys, route.close, () => {
      if (windupStartTick < 0 && g.state.adds?.[0]?.phase === "windup" && g.state.addCues?.[0]) {
        windupStartTick = g.state.tick;
      }
      audio.sync(g);
    });

    const clacks = audio.inspect().starts.filter((x) => x.kind === "claw-clack");
    assert.ok(windupStartTick > 0, "scissor-crab must enter windup");
    assert.equal(clacks.length, 1, `expected exactly one claw-clack for scissor-crab windup, got ${clacks.length}`);
    assert.equal(clacks[0].tick, windupStartTick, "claw-clack must trigger on the scissor-crab windup entry tick");
  } finally {
    destroyAudio();
    g.dispose();
    for (const [k, desc] of prev) {
      if (desc) Object.defineProperty(globalThis, k, desc);
      else delete (globalThis as Record<string, unknown>)[k];
    }
  }
});

test("T-ISL2-013 [正例+反例] 前方扇形渐深红圈预警、扇形内命中、扇形外与背后免疫", () => {
  const g = new CampaignGame("low");
  try {
    // 1) 正例：进入前摇后前方扇形红圈随进度单调加深，且扇形内命中生效
    const innerRoute = moonFixture.routes.find((r: { label: string }) => r.label === "moon-real-inner")!;
    assert.ok(g.load(moonFixture.book));
    g.start();
    button(g, "interact");
    const s = g.state;
    const crab = s.adds![0];

    const chargeSamples: { tick: number; progress: number; opacity: number; depth: number; rim: number }[] = [];
    let lockedCue: CombatCue | null = null;
    const heroHurtEvents: { tick: number; before: number; after: number; sourceId?: string }[] = [];

    stepRouteKeys(g, innerRoute.keys, innerRoute.close, (t) => {
      const cue = s.addCues?.[0];
      if (crab.phase === "windup" && cue) {
        if (!lockedCue) lockedCue = { ...cue, origin: { ...cue.origin }, target: { ...cue.target } };
        const span = crab.phaseDuration + (cue.activeFirst ?? 5);
        const p = releaseFraction(crab.phaseT, span);
        const out = { x: 0, y: 0, z: 0, w: 0, set(a: number, b: number, c: number, d: number) { this.x = a; this.y = b; this.z = c; this.w = d; } };
        chargeInk(p, false, out);
        chargeSamples.push({ tick: t, progress: p, opacity: out.y, depth: out.w, rim: out.z });
      }
      for (const e of s.events) {
        if (e.tick === s.tick && e.health?.owner === "hero" && e.sourceId === "scissor-crab") {
          heroHurtEvents.push({
            tick: t,
            before: e.health.before,
            after: e.health.after,
            sourceId: e.sourceId,
          });
        }
      }
    });

    assert.ok(lockedCue, "scissor-crab must publish a forward sweep CombatCue during windup");
    assert.equal(lockedCue!.kind, "sweep");
    assert.equal(lockedCue!.radius, 2.04);
    assert.equal(lockedCue!.halfAngle, 0.66);
    assert.equal(lockedCue!.lane, undefined, "scissor-crab uses finite forward fan, not roller lane");

    assert.ok(chargeSamples.length >= 20, "expected full windup progression samples");
    for (let i = 1; i < chargeSamples.length; i++) {
      assert.ok(
        chargeSamples[i].opacity >= chargeSamples[i - 1].opacity - 1e-9,
        "red warning sector opacity must deepen monotonically",
      );
      assert.ok(
        chargeSamples[i].depth >= chargeSamples[i - 1].depth - 1e-9,
        "red warning pigment depth must deepen monotonically",
      );
    }
    assert.ok(
      chargeSamples.at(-1)!.opacity > chargeSamples[0].opacity + 0.4,
      "opacity must visibly deepen from start to end of windup",
    );
    assert.ok(
      chargeSamples.at(-1)!.depth > 0.9,
      "pigment depth must approach deep crimson before pinch release",
    );

    assert.equal(heroHurtEvents.length, 1, "hero inside forward fan must be hit once by scissor-crab");
    assert.equal(heroHurtEvents[0].sourceId, "scissor-crab");
    assert.ok(heroHurtEvents[0].after < heroHurtEvents[0].before, "pinch hit must reduce hero HP");

    // 2) 反例：扇形外与背后位置严格不触发扇形接触判定，且实机外圈走位 0 伤害
    const cue = lockedCue!;
    const heroR = WORLD.metrics.heroRadius;
    const pt = (angOffset: number, dist: number): V2 => ({
      x: cue.origin.x + Math.sin(cue.yaw + angOffset) * dist,
      z: cue.origin.z + Math.cos(cue.yaw + angOffset) * dist,
    });
    // 正前方扇形内 -> true
    assert.equal(heroTouchesSweepFootprint(cue, pt(0, 1.4)), true);
    // 正背后（180°）近距 -> false
    assert.equal(heroTouchesSweepFootprint(cue, pt(Math.PI, 0.9)), false);
    // 侧翼扇形外（> halfAngle + hero angular pad）-> false
    assert.equal(heroTouchesSweepFootprint(cue, pt(cue.halfAngle + 0.55, 1.4)), false);
    assert.equal(heroTouchesSweepFootprint(cue, pt(-(cue.halfAngle + 0.55), 1.4)), false);
    // 正前方超半径 -> false
    assert.equal(heroTouchesSweepFootprint(cue, pt(0, cue.radius + heroR + 0.12)), false);

    // 实机反例：moon-real-outer 位于扇形外，全程不受剪击伤害
    const outerRoute = moonFixture.routes.find((r: { label: string }) => r.label === "moon-real-outer")!;
    const gOuter = new CampaignGame("low");
    try {
      assert.ok(gOuter.load(moonFixture.book));
      gOuter.start();
      button(gOuter, "interact");
      let hpAtWarning = -1;
      let outerHits = 0;
      stepRouteKeys(gOuter, outerRoute.keys, outerRoute.close, (t) => {
        if (t === outerRoute.warning) hpAtWarning = gOuter.state.hero.hp;
        for (const e of gOuter.state.events) {
          if (e.tick === gOuter.state.tick && e.health?.owner === "hero" && e.sourceId === "scissor-crab") {
            outerHits++;
          }
        }
      });
      assert.ok(hpAtWarning > 0);
      assert.equal(outerHits, 0, "hero outside forward fan must take zero scissor-crab damage");
      assert.equal(gOuter.state.hero.hp, hpAtWarning, "hero HP must not drop during scissor-crab active pinch when outside fan");
    } finally {
      gOuter.dispose();
    }
  } finally {
    g.dispose();
  }
});

test("T-ISL2-013 [正例] 剪刀蟹受击完整触发飘字、材质闪白(FoeHitWhite)与击退位移", () => {
  const gHit = new CampaignGame("low");
  const gNoHit = new CampaignGame("low");
  const actor = new NativeCreature("scissor-crab", "scissor-crab");
  const white = new FoeHitWhite("logical");
  try {
    assert.ok(gHit.load(comboFixture.book));
    gHit.start();
    button(gHit, "interact");
    assert.ok(gNoHit.load(comboFixture.book));
    gNoHit.start();
    button(gNoHit, "interact");

    const sHit = gHit.state;
    const sNo = gNoHit.state;
    const crabHit = sHit.adds![0];
    const crabNo = sNo.adds![0];
    assert.equal(crabHit.id, "scissor-crab");

    let index = 0;
    let heldJ = false;
    let heldK = false;
    let hitTick = -1;
    let popupText = "";
    let popupDesc = "";
    let peakFlashWeight = 0;
    let peakRecoil = 0;
    let awayDir: V2 = { x: 0, z: 1 };
    const seen = new Set<number>();

    for (let t = 1; t <= comboFixture.length + 12; t++) {
      if (t <= comboFixture.length && comboFixture.inputChanges[index + 1]?.[0] === t) index++;
      const [, x, z, j, k] = t <= comboFixture.length ? comboFixture.inputChanges[index] : [t, 0, 0, 0, 0];
      const m = Math.max(1, Math.hypot(x, z));
      const edgesHit = new Set<Cmd>();
      const edgesNo = new Set<Cmd>();
      if (j && !heldJ) edgesHit.add("attack");
      if (k && !heldK) {
        edgesHit.add("dodge");
        edgesNo.add("dodge");
      }
      heldJ = !!j;
      heldK = !!k;

      gHit.step(input({ x: x / m, z: z / m, heldAttack: heldJ, heldDodge: heldK, edges: edgesHit }));
      gNoHit.step(input({ x: x / m, z: z / m, heldAttack: false, heldDodge: heldK, edges: edgesNo }));

      white.observe(sHit);
      const w = white.weight("scissor-crab", sHit.tick, false);
      actor.update(sHit, crabHit);
      actor.setHitWhite(w);
      if (w > peakFlashWeight) peakFlashWeight = w;

      for (const e of sHit.events) {
        if (e.epoch !== sHit.epoch || e.tick !== sHit.tick || seen.has(e.id)) continue;
        seen.add(e.id);
        if (e.source === "hero" && e.target === "boss" && e.targetId === "scissor-crab" && e.health) {
          hitTick = sHit.tick;
          const flair = readFlair(e, sHit);
          assert.ok(flair, "scissor-crab damage receipt must resolve to a damage popup");
          assert.equal(flair.who, "scissor-crab");
          popupText = flair.text;
          popupDesc = flair.desc;
          const dx = crabHit.x - sHit.hero.x;
          const dz = crabHit.z - sHit.hero.z;
          const d = Math.hypot(dx, dz) || 1;
          awayDir = { x: dx / d, z: dz / d };
        }
      }
      if (hitTick > 0 && sHit.tick >= hitTick && sHit.tick <= hitTick + 6) {
        const proj = (crabHit.x - crabNo.x) * awayDir.x + (crabHit.z - crabNo.z) * awayDir.z;
        if (proj > peakRecoil) peakRecoil = proj;
      }
    }

    // 1) 受击飘字完整
    assert.ok(hitTick > 0, "expected hero cut to hit scissor-crab");
    assert.equal(popupText, "−9");
    assert.equal(popupDesc, "目标受到伤害9");

    // 2) 材质闪白完整（受击峰值 0.72，超过 PAPER_HIT_WHITE_MS 后归零）
    assert.ok(peakFlashWeight >= 0.7, `expected FoeHitWhite peak ~0.72, got ${peakFlashWeight}`);
    const afterTicks = Math.ceil((PAPER_HIT_WHITE_MS * 60) / 1000) + 2;
    assert.equal(white.weight("scissor-crab", hitTick + afterTicks, false), 0, "hit white must decay cleanly to 0");

    // 3) 受击击退位移完整（相对无出刀对照帧在击退脉冲窗口内沿远离主角方向产生真实物理击退）
    assert.ok(
      peakRecoil > 0.08,
      `expected physical knockback displacement along away vector, got ${peakRecoil.toFixed(4)} m`,
    );
  } finally {
    actor.dispose();
    gHit.dispose();
    gNoHit.dispose();
  }
});

test("T-ISL2-013 [反例] 击败剪刀蟹后前方扇形预警与攻击立即清除，后续不再造成伤害", () => {
  const g = new CampaignGame("low");
  try {
    const innerRoute = moonFixture.routes.find((r: { label: string }) => r.label === "moon-real-inner")!;
    assert.ok(g.load(moonFixture.book));
    g.start();
    button(g, "interact");
    const s = g.state;
    const crab = s.adds![0];

    // 推进至剪刀蟹进入 windup 并亮起前方扇形红圈
    stepRouteKeys(g, innerRoute.keys, innerRoute.warning - 10);
    assert.equal(crab.phase, "windup");
    assert.equal(s.addCues?.length, 1, "warning fan must be active before defeat");

    // 触发击败（通过 CampaignGame 真实 defeat 路径）
    (g as unknown as { defeat: (b: typeof crab) => void }).defeat(crab);

    // 立即验证：HP 归零、进入 dead、addCues 立即清空
    assert.equal(crab.hp, 0);
    assert.equal(crab.phase, "dead");
    assert.equal(s.addCues?.length ?? 0, 0, "defeat must immediately clear scissor-crab warning fan");

    // 继续推进 30 帧（覆盖原定剪击 active 窗口），验证不会复活预警也不会对主角造成伤害
    const hpAfterDefeat = s.hero.hp;
    let strayPinchHits = 0;
    for (let i = 0; i < 30; i++) {
      g.step(input());
      assert.equal(s.addCues?.length ?? 0, 0, "no warning cue may reappear after scissor-crab defeat");
      for (const e of s.events) {
        if (e.tick === s.tick && e.sourceId === "scissor-crab" && e.health?.owner === "hero") {
          strayPinchHits++;
        }
      }
    }
    assert.equal(strayPinchHits, 0, "defeated scissor-crab must never deal pinch damage");
    assert.equal(s.hero.hp, hpAfterDefeat);
  } finally {
    g.dispose();
  }
});
