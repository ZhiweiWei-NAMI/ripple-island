import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readyPhysics } from "../src/game/physics.ts";
import { pawn, type Cmd } from "../src/game/simulation.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { type GameState, type Pawn } from "../src/game/contract.ts";
import { ordinaryContacts } from "../src/game/ordinary-cut.ts";
import {
  bladeBlock,
  isMeleeSightOccluder,
  meleeSightBlocked,
  ordinarySteel,
  type SteelCover,
} from "../src/game/ordinary-geometry.ts";
import { falseWallSteelCover, FOLD_WALL_ID } from "../src/game/purple-wall-contact.ts";
import { siteOf } from "../src/islands/world.ts";
import { foldWallRoot, PURPLE_FOLD_WALL } from "../src/islands/world-data/purple-fold-wall.ts";
import { coverNib } from "../src/fx/cover-nib.ts";
import { button, input } from "./route-tools.ts";

await readyPhysics();

const comboFixtures = JSON.parse(
  readFileSync(new URL("./fixtures/ordinary-combo-replays.json", import.meta.url), "utf8"),
);

function mockArenaState(hero: Pawn, boss: Pawn): GameState {
  return {
    mode: "arena",
    epoch: 1,
    tick: 120,
    elapsed: 2,
    hero,
    boss,
    adds: [],
    events: [],
    openedCovers: [],
    cue: null,
    defeated: false,
    victory: false,
    journey: {
      island: "morning-moss",
      region: "arena",
      encounter: "boss",
      travel: "foot",
      flags: [],
      equipment: { weapon: 0, armor: 0, charm: 0 },
    },
  } as unknown as GameState;
}

function sweepContacts(
  hero: Pawn,
  boss: Pawn,
  covers: readonly SteelCover[],
  normalCut: "flat" | "rising" | "cleave",
) {
  hero.normalCut = normalCut;
  const s = mockArenaState(hero, boss);
  const seen = new Set<Pawn>();
  let bodyHits = 0;
  let coverHits = 0;
  for (let age = 6; age <= 11; age++) {
    const contacts = ordinaryContacts(s, hero, age, [boss], covers, seen);
    for (const c of contacts) {
      if (c.type === "body") {
        bodyHits++;
        seen.add(c.who);
      } else if (c.type === "cover") {
        coverHits++;
      }
    }
  }
  return { bodyHits, coverHits };
}

test("T-CHK-005 正例 1：隔着石头、柱子与未掀开假墙挥刀（平斩/上挑/竖劈）严格 0 命中", () => {
  const obstacles: readonly SteelCover[] = [
    { id: "slate-north", x: 0, z: 0.95, r: 0.64, h: 1.12 },
    { id: "stump-south", x: 0, z: 0.95, r: 0.71, h: 1.03 },
    { id: "stone-pillar", x: 0, z: 0.95, r: 0.35, h: 2.2 },
    {
      id: FOLD_WALL_ID,
      x: 0,
      z: 0.95,
      r: Math.hypot(PURPLE_FOLD_WALL.width / 2, PURPLE_FOLD_WALL.depth / 2),
      h: PURPLE_FOLD_WALL.height,
      halfWidth: PURPLE_FOLD_WALL.width / 2,
      halfDepth: PURPLE_FOLD_WALL.depth / 2,
      yaw: 0,
      solid: true,
    },
  ];

  for (const cover of obstacles) {
    assert.equal(isMeleeSightOccluder(cover), true, `${cover.id} 应为实心近战遮挡物`);
    const hero = pawn({ x: 0, z: 0 }, 100, 0);
    const boss = pawn({ x: 0, z: 1.75 }, 100, Math.PI);
    assert.equal(meleeSightBlocked(hero, boss, [cover])?.id, cover.id);

    for (const style of ["flat", "rising", "cleave"] as const) {
      const res = sweepContacts(hero, boss, [cover], style);
      assert.equal(
        res.bodyHits,
        0,
        `${cover.id} 在 ${style} 挥刀下必须严格阻断，不得穿透命中怪物`,
      );
    }
  }

  // 紫钟岛真实世界坐标下的未掀开假墙（带旋转 yaw）同样严格阻断隔墙挥刀
  const puzzleSite = siteOf("purple-bell", "puzzle");
  assert.ok(puzzleSite, "purple-bell puzzle site 必须存在");
  const closedWall = falseWallSteelCover(puzzleSite, false);
  assert.ok(closedWall, "未掀开的紫钟假墙应生成实心 SteelCover");
  const root = foldWallRoot(puzzleSite);
  const nx = Math.sin(PURPLE_FOLD_WALL.yaw);
  const nz = Math.cos(PURPLE_FOLD_WALL.yaw);
  const heroYaw = Math.atan2(-nx, -nz);
  const hero = pawn({ x: root.x + nx * 0.68, z: root.z + nz * 0.68 }, 100, heroYaw);
  const foe = pawn({ x: root.x - nx * 0.68, z: root.z - nz * 0.68 }, 100, heroYaw + Math.PI);
  assert.equal(meleeSightBlocked(hero, foe, [closedWall])?.id, FOLD_WALL_ID);
  assert.equal(sweepContacts(hero, foe, [closedWall], "flat").bodyHits, 0);
  assert.equal(sweepContacts(hero, foe, [closedWall], "cleave").bodyHits, 0);
});

test("T-CHK-005 正例 2：竞技场真实隔石挥刀严格 0 伤害、无伤害飘字、无闪白硬直且无受击音", () => {
  const d = comboFixtures.rock;
  const g = new CampaignGame("low");
  try {
    const s = g.state;
    assert.ok(g.load(d.book));
    g.start();
    assert.equal(s.context?.id, d.gate);
    button(g, "interact");
    assert.equal(g.journey.region, "arena");

    const boss = s.boss!;
    assert.ok(boss, "竞技场怪物应存在");
    const hpBefore = boss.hp;
    const origin = s.tick;
    const seenIds = new Set<number>();
    const emitted = [];
    let maxHitFlash = 0;
    let maxPoseHold = 0;

    let n = 0;
    let f = d.inputChanges[0];
    let j = false;
    let k = false;
    for (let t = 1; t <= d.length; t++) {
      if (d.inputChanges[n + 1]?.[0] === t) f = d.inputChanges[++n];
      const [, x, z, fj, fk] = f;
      const mag = Math.max(1, Math.hypot(x, z));
      const edges = new Set<Cmd>();
      if (fj && !j) edges.add("attack");
      if (fk && !k) edges.add("dodge");
      j = !!fj;
      k = !!fk;
      g.step(input({ x: x / mag, z: z / mag, edges, heldAttack: j, heldDodge: k }));
      maxHitFlash = Math.max(maxHitFlash, boss.hitFlash);
      maxPoseHold = Math.max(maxPoseHold, boss.poseHold);
      for (const e of s.events) {
        if (e.tick > origin && !seenIds.has(e.id)) {
          seenIds.add(e.id);
          emitted.push(e);
        }
      }
    }

    const damageEvents = emitted.filter(
      (e) =>
        e.source === "hero" &&
        (e.kind === "hit" ||
          e.kind === "interrupt" ||
          e.kind === "wind-contact" ||
          e.kind === "ember-contact"),
    );
    const receiptEvents = emitted.filter(
      (e) => e.health && e.health.after < e.health.before && e.targetId === boss.id,
    );
    const coverEvents = emitted.filter(
      (e) => e.kind === "blade-cover" && e.source === "hero" && e.target === "world",
    );

    assert.equal(boss.hp, hpBefore, "隔着石头挥刀怪物血量必须严格保持不变（0 伤害）");
    assert.equal(damageEvents.length, 0, "隔障挥刀绝不可触发 hit/interrupt 受击事件或受击音效");
    assert.equal(receiptEvents.length, 0, "隔障挥刀绝不可产生伤害飘字回执");
    assert.equal(maxHitFlash, 0, "隔障挥刀绝不可触发怪物受击闪白");
    assert.equal(maxPoseHold, 0, "隔障挥刀绝不可触发怪物受击顿帧/硬直");
    assert.ok(coverEvents.length >= 1, "刀锋触碰石头表面应记录 blade-cover 物理碰撞反馈");
    for (const ce of coverEvents) {
      assert.ok(
        coverNib(ce) === "blade-stone" || coverNib(ce) === "blade-wood",
        "障碍物轻碰音应为石/木表面轻响，绝非怪物受击音",
      );
    }
  } finally {
    g.dispose();
  }
});

test("T-CHK-005 正例 3：无遮挡、障碍物在侧后方、贴边绕过与假墙掀开后均正常命中", () => {
  const stone: SteelCover = { id: "slate-north", x: 0, z: 0.95, r: 0.64, h: 1.12 };
  const boss = pawn({ x: 0, z: 1.65 }, 100, Math.PI);

  // 1) 无遮挡正常命中
  assert.equal(sweepContacts(pawn({ x: 0, z: 0 }, 100, 0), boss, [], "flat").bodyHits, 1);

  // 2) 障碍物在怪物身后，未截断主角->怪物连线，正常命中
  const behind: SteelCover = { ...stone, z: 2.65 };
  assert.equal(meleeSightBlocked(pawn({ x: 0, z: 0 }, 100, 0), boss, [behind]), null);
  assert.equal(sweepContacts(pawn({ x: 0, z: 0 }, 100, 0), boss, [behind], "flat").bodyHits, 1);

  // 3) 障碍物在侧方，未截断连线，正常命中
  const side: SteelCover = { ...stone, x: 1.45, z: 0.95 };
  assert.equal(meleeSightBlocked(pawn({ x: 0, z: 0 }, 100, 0), boss, [side]), null);
  assert.equal(sweepContacts(pawn({ x: 0, z: 0 }, 100, 0), boss, [side], "flat").bodyHits, 1);

  // 4) 主角贴边绕过石头到侧前缘（主角->怪物连线不穿过 r=0.64 石头）-> 正常命中
  const sidestepped = pawn({ x: 0.95, z: 1.45 }, 100, Math.atan2(-0.95, 1.65 - 1.45));
  assert.equal(meleeSightBlocked(sidestepped, boss, [stone]), null);
  assert.equal(sweepContacts(sidestepped, boss, [stone], "flat").bodyHits, 1);

  // 5) 紫钟假墙已掀开（opened = true）返回 null，不再阻挡近战
  const puzzleSite = siteOf("purple-bell", "puzzle")!;
  assert.equal(falseWallSteelCover(puzzleSite, true), null);
});

test("T-CHK-005 负例守卫：低矮装饰物与已吹开/非实体纸雾绝不误阻挡近战挥刀", () => {
  const hero = pawn({ x: 0, z: 0 }, 100, 0);
  const boss = pawn({ x: 0, z: 1.65 }, 100, Math.PI);

  // 低矮装饰物（低于刀面高度）
  const lowBush: SteelCover = { id: "low-moss-tuft", x: 0, z: 0.95, r: 0.45, h: 0.45 };
  const lowStump: SteelCover = { id: "low-open-stump", x: 0, z: 0.95, r: 0.28, h: 0.91 };
  assert.equal(isMeleeSightOccluder(lowBush), false);
  assert.equal(isMeleeSightOccluder(lowStump), false);
  assert.equal(meleeSightBlocked(hero, boss, [lowBush, lowStump]), null);
  assert.equal(sweepContacts(hero, boss, [lowBush, lowStump], "flat").bodyHits, 1);

  // 非实体纸雾 / 已吹开雾气（solid: false），即便半径与高度很大也绝不误挡刀锋
  const clearedPaperFog: SteelCover = {
    id: "paper-fog-cleared",
    x: 0,
    z: 0.95,
    r: 0.9,
    h: 2.0,
    solid: false,
  };
  assert.equal(isMeleeSightOccluder(clearedPaperFog), false);
  assert.equal(meleeSightBlocked(hero, boss, [clearedPaperFog]), null);
  assert.equal(bladeBlock(ordinarySteel(hero, 8), [clearedPaperFog], 0.024), null);
  assert.equal(sweepContacts(hero, boss, [clearedPaperFog], "flat").bodyHits, 1);
  assert.equal(sweepContacts(hero, boss, [clearedPaperFog], "cleave").bodyHits, 1);
});
