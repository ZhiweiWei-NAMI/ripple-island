import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as THREE from "three";
import { BELL, bellStart, bellWaveRadius, touchesBellWave } from "../src/game/bell.ts";
import { RULE, WORLD, type CombatCue } from "../src/game/contract.ts";
import { ROLL, previewRoll, touchesRollingBody } from "../src/game/roll-lane.ts";
import { heroTouchesSweepFootprint } from "../src/game/sweep-footprint.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { bellForecastBounds } from "../src/fx/bell-route.ts";
import { guideTip } from "../src/fx/warning-guide.ts";
import { rollerPaper } from "../src/fx/roll-paper.ts";
import {
  ALL_TELEGRAPH_ORNAMENT_SPECS,
  BELL_PAPER_ORNAMENT_SPEC,
  FLOOR_GAUGE_ORNAMENT_SPEC,
  ROLL_PAPER_ACTIVE_SPEC,
  ROLL_PAPER_WINDUP_SPEC,
  computeTelegraphVisualOuterRadius,
  evaluateOutsideMarginSafety,
  isOrnamentContainedInDamageRadius,
} from "../src/fx/telegraph-bounds.ts";
import { button, input } from "./route-tools.ts";

const HERO_R = WORLD.metrics.heroRadius;

function readSrc(relPath: string): string {
  return readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");
}

await readyPhysics();

test("T-CHK-015 正例 1：各类蓄力预警底圈装饰花纹与描边严格收束在真实伤圈半径内且不缩水", () => {
  const realRadii: Array<{ label: string; radius: number; spec: (typeof ALL_TELEGRAPH_ORNAMENT_SPECS)[number] }> = [
    { label: "Boss 圆形砸地 (slam)", radius: RULE.slamRadius, spec: FLOOR_GAUGE_ORNAMENT_SPEC },
    { label: "Boss 扇形横扫 (sweep)", radius: RULE.sweepReach, spec: FLOOR_GAUGE_ORNAMENT_SPEC },
    { label: "月贝岛剪刀蟹扇形 (pinch)", radius: 2.04, spec: FLOOR_GAUGE_ORNAMENT_SPEC },
    { label: "赤枫岛守卫砸地 (guard)", radius: 1.66, spec: FLOOR_GAUGE_ORNAMENT_SPEC },
    { label: "晨苔滚滚蓄力走廊 (roll windup)", radius: ROLL.r, spec: ROLL_PAPER_WINDUP_SPEC },
    { label: "晨苔滚滚行进本体 (roll active)", radius: ROLL.r, spec: ROLL_PAPER_ACTIVE_SPEC },
    { label: "古钟声波环带 (bell)", radius: bellForecastBounds(bellStart({ x: 0, z: 0 }, 0, 1, 1)).outer, spec: BELL_PAPER_ORNAMENT_SPEC },
  ];

  for (const { label, radius, spec } of realRadii) {
    assert.equal(spec.hardClipAtBoundary, true, `${label} 必须启用边界硬剪裁`);
    assert.ok(spec.maxPulseScale <= 1.0, `${label} 脉冲放大系数不得超过 1.0`);
    assert.ok(spec.outerMostStrokeOffset <= 0, `${label} 外缘描边偏移必须 <= 0`);
    const visualOuter = computeTelegraphVisualOuterRadius(radius, spec);
    assert.ok(
      visualOuter <= radius,
      `${label}: visualOuterRadius (${visualOuter}) 必须 <= realDamageRadius (${radius})`,
    );
    assert.ok(
      isOrnamentContainedInDamageRadius(visualOuter, radius),
      `${label}: 视觉外缘 (${visualOuter}) 需贴合真实伤圈 (${radius}) 且不严重缩水`,
    );
  }

  // 蓄力推进游标在任意进度 p ∈ [0, 1]（含蓄满出招前峰值与抵达态）均严格收束在 R - 0.027 内
  for (const R of [RULE.slamRadius, RULE.sweepReach, 2.04, 1.66]) {
    for (let i = 0; i <= 20; i++) {
      const p = i / 20;
      for (const arrived of [false, true]) {
        const tip = guideTip(p, 0, R, arrived, 0.027);
        assert.ok(tip <= R - 0.027 + 1e-9, `guideTip(${p}, arrived=${arrived}) = ${tip} 超出 R-0.027`);
      }
    }
  }
});

test("T-CHK-015 正例 2：所有活跃地面预警着色器强制内剪裁，杜绝外溢花纹与双侧抗锯齿越界", () => {
  const fieldFx = readSrc("src/fx/FieldFX.tsx");
  const rollPaper = readSrc("src/fx/roll-paper.ts");
  const bellPaperSrc = readSrc("src/fx/bell-paper.ts");
  const lanternSwirl = readSrc("src/fx/lantern-gust-ink.ts");

  // 1. FieldFX floorGauge: 硬剪裁 d >= 0，单侧内抗锯齿，直接由 q.radius 驱动
  assert.match(fieldFx, /if\(d>=0\.\)discard;/);
  assert.match(fieldFx, /float clip=1\.-smoothstep\(-aa,0\.,d\);/);
  assert.match(fieldFx, /u\.uRadius\.value=Math\.max\(\.01,q\.radius\)/);

  // 2. lanternPaperCurl: 仅绘制在 r ∈ (0.14, 0.84) 内部
  assert.match(lanternSwirl, /if\(r<=\.14\|\|r>=\.84\)return 0\.;/);

  // 3. roll-paper.ts: 蓄力与行进双分支均硬剪裁 >= 0，无 edge > aa + .011 或 sd > aa 外溢
  assert.match(rollPaper, /if\(edge>=0\.\)discard;/);
  assert.match(rollPaper, /if\(sd>=0\.\)discard;/);
  assert.match(rollPaper, /float inside=1\.-smoothstep\(-aa,0\.,edge\);/);
  assert.match(rollPaper, /float inside=1\.-smoothstep\(-aa,0\.,sd\),/);
  assert.doesNotMatch(rollPaper, /edge>aa\+\.011/);
  assert.doesNotMatch(rollPaper, /if\(sd>aa\)discard/);
  assert.doesNotMatch(rollPaper, /smoothstep\(-aa,aa,edge\)/);
  assert.doesNotMatch(rollPaper, /smoothstep\(-aa,aa,sd\)/);

  // 4. bell-paper.ts: 严格裁剪在 (uInner, uOuter) 内部，且无目标时立即隐藏
  assert.match(bellPaperSrc, /if\(r>=uOuter\|\|r<=uInner\)discard;/);
  assert.match(bellPaperSrc, /if\(band>=0\.&&arrive<=0\.\)discard;/);
  assert.match(bellPaperSrc, /mesh\.visible=!!m/);
});

test("T-CHK-015 正例 3：视觉预警与真实战斗伤害判定共享同源半径参数，无分叉硬编码", () => {
  const sim = readSrc("src/game/simulation.ts");
  const camp = readSrc("src/game/campaign.ts");

  // Boss slam & sweep cue 与伤害判定同源
  assert.match(sim, /radius:\s*m === "slam" \? RULE\.slamRadius : RULE\.sweepReach/);
  assert.match(sim, /if \(len\(c\.target, h\) <= c\.radius \+ WORLD\.metrics\.heroRadius\)/);
  assert.match(sim, /heroTouchesSweepFootprint\(c,h\)/);

  // 小怪 pinch 与 guard 伤害判定受 heroTouchesSweepFootprint(c, h) 与 c.radius 守卫
  assert.match(camp, /heroTouchesSweepFootprint\(c,h\)/);
  assert.match(camp, /near\(h, c\.target, c\.radius \+ 0\.32\)/);
  assert.equal(HERO_R, 0.32);
});

test("T-CHK-015 负例守卫 1：站立于真实伤圈外 +0.05m 处同时位于所有装饰花纹之外且 0 伤害", () => {
  const margin = 0.05;

  // 1. 圆形砸地 (slam)
  const slamR = RULE.slamRadius;
  const slamAtVisualEdge = evaluateOutsideMarginSafety(slamR + margin, slamR, HERO_R, FLOOR_GAUGE_ORNAMENT_SPEC);
  assert.equal(slamAtVisualEdge.outsideVisualOrnament, true, "距离 R+0.05m 必须位于视觉花纹外");
  const slamSafe = evaluateOutsideMarginSafety(slamR + HERO_R + margin, slamR, HERO_R, FLOOR_GAUGE_ORNAMENT_SPEC);
  assert.equal(slamSafe.outsideVisualOrnament, true);
  assert.equal(slamSafe.outsideDamageRange, true, "距离 R+heroR+0.05m 必须 0 伤害");

  // 2. 扇形横扫 (sweep)
  const sweepCue: CombatCue = {
    kind: "sweep",
    origin: { x: 0, z: 0 },
    target: { x: 0, z: RULE.sweepReach },
    yaw: 0,
    radius: RULE.sweepReach,
    distance: RULE.sweepReach,
    halfAngle: RULE.sweepHalf,
    progress: 1,
  };
  const sweepSafePoint = { x: 0, z: RULE.sweepReach + HERO_R + margin };
  assert.equal(heroTouchesSweepFootprint(sweepCue, sweepSafePoint), false, "扇形外 +0.05m 必须 0 命中");
  assert.equal(
    evaluateOutsideMarginSafety(RULE.sweepReach + HERO_R + margin, RULE.sweepReach, HERO_R, FLOOR_GAUGE_ORNAMENT_SPEC)
      .outsideVisualOrnament,
    true,
  );

  // 3. 滚滚预警通道 (roll-lane)
  const lane = previewRoll({ x: -3.2, z: 0 }, Math.PI / 2, []);
  const midX = (lane.from.x + lane.to.x) * 0.5;
  assert.equal(
    touchesRollingBody(lane.from, lane.to, { x: midX, z: lane.from.z + ROLL.r + HERO_R + margin }, []),
    false,
    "滚滚通道外 +0.05m 必须 0 命中",
  );
  assert.equal(
    evaluateOutsideMarginSafety(ROLL.r + margin, ROLL.r, HERO_R, ROLL_PAPER_WINDUP_SPEC).outsideVisualOrnament,
    true,
  );

  // 4. 古钟声波环带 (bell)
  const m = bellStart({ x: 1.5, z: 0 }, -Math.PI / 2, 1, 1);
  const bounds = bellForecastBounds(m);
  const peakWave = { ...m, phase: "wave" as const, age: BELL.wave, radius: bellWaveRadius(BELL.wave) };
  assert.equal(
    touchesBellWave(peakWave, { x: m.origin.x - (bounds.outer + HERO_R + margin), z: m.origin.z }, HERO_R),
    false,
    "古钟外环 +0.05m 必须 0 命中",
  );
  assert.equal(
    evaluateOutsideMarginSafety(bounds.outer + margin, bounds.outer, HERO_R, BELL_PAPER_ORNAMENT_SPEC)
      .outsideVisualOrnament,
    true,
  );
});

test("T-CHK-015 负例守卫 2：蓄力取消或出招结束当帧，预警底圈立即隐藏且实战圈外 0 伤害", () => {
  // 1. rollerPaper 真实 ShaderMaterial 运行时验证：蓄力可见、半径同源、取消/结束当帧隐藏
  const dummyArena = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial());
  const roller = rollerPaper(dummyArena);
  const lane = previewRoll({ x: -3.0, z: 0 }, Math.PI / 2, []);
  roller.draw(lane, false, Math.PI / 2, 0.95);
  assert.equal(roller.mesh.visible, true);
  assert.equal((roller.mesh.material as THREE.ShaderMaterial).uniforms.uWidth.value, lane.halfWidth);
  roller.draw(null, false, 0, 0);
  assert.equal(roller.mesh.visible, false, "rollerPaper 取消当帧必须立即隐藏");
  roller.dispose();
  dummyArena.geometry.dispose();
  (dummyArena.material as THREE.Material).dispose();

  // 2. 真实 CampaignGame 实战验证：剪刀蟹蓄力预警半径与伤害同源，出招结束当帧 addCues 清零，圈外 0 伤害
  const moon = JSON.parse(readFileSync(new URL("./fixtures/moon-scissor-finite-fan.json", import.meta.url), "utf8"));
  const safeRoute = moon.routes.find((r: { label: string }) => !r.label.endsWith("inner"));
  assert.ok(safeRoute, "应存在圈外安全对照组路径");
  const g = new CampaignGame("low");
  try {
    assert.ok(g.load(moon.book));
    g.start();
    button(g, "interact");
    let k = "", j = 0;
    let sawWindupCue = false;
    let hpAtWindup: number | null = null;
    const scissorHits: number[] = [];
    for (let t = 1; t <= safeRoute.close + 2; t++) {
      if (safeRoute.keys[j]?.[0] === t - 1) {
        k = safeRoute.keys[j][1];
        j++;
      }
      const x = Number(k.includes("d")) - Number(k.includes("a"));
      const z = Number(k.includes("s")) - Number(k.includes("w"));
      const norm = Math.max(1, Math.hypot(x, z));
      g.step(input({ x: x / norm, z: z / norm }));
      const add = g.state.adds?.[0];
      const cue = g.state.addCues?.[0];
      if (add?.phase === "windup" && cue) {
        if (!sawWindupCue) hpAtWindup = g.state.hero.hp;
        sawWindupCue = true;
        const visualOuter = computeTelegraphVisualOuterRadius(cue.radius, FLOOR_GAUGE_ORNAMENT_SPEC);
        assert.ok(visualOuter <= cue.radius, "实战蓄力期间视觉外缘必须 <= 真实伤圈半径");
      }
      for (const e of g.state.events) {
        if (e.tick === g.state.tick && e.health?.owner === "hero" && e.sourceId === "scissor-crab") {
          scissorHits.push(t);
        }
      }
    }
    assert.equal(sawWindupCue, true, "应观测到实战蓄力预警");
    assert.equal(scissorHits.length, 0, "站立于真实伤圈与装饰花纹之外应 0 命中");
    assert.equal(g.state.hero.hp, hpAtWindup, "剪刀蟹蓄力至出招结束期间圈外应 0 伤害");
    // 推进至出招结束进入 recover 的精确当帧，验证 addCues 立即清零无残留
    for (let extra = 0; extra < 20 && g.state.adds?.[0]?.phase === "active"; extra++) {
      g.step(input({ x: 0, z: 0 }));
    }
    assert.equal(g.state.adds?.[0]?.phase, "recover");
    assert.equal(g.state.addCues?.length ?? 0, 0, "出招结束当帧预警数据必须清零无残留");
  } finally {
    g.dispose();
  }
});
