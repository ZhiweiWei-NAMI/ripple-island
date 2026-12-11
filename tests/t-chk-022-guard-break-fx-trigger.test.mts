import assert from "node:assert/strict";
import test from "node:test";
import { Scene, Vector3 } from "three";
import { displayFieldCast } from "../src/actors/fieldContactCast.ts";
import { armorReceipt, createArmorPaper, storyCrabReceipt } from "../src/fx/armor-paper.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import type { Feedback } from "../src/game/contract.ts";
import { readyPhysics } from "../src/game/physics.ts";
import type { Cmd } from "../src/game/simulation.ts";
import { fixture, mount, replay } from "./armor-019-play.ts";
import { button, input } from "./route-tools.ts";

await readyPhysics();

const moonBooks = fixture("guard-019-moon.json");
const fieldBooks = fixture("guard-019-field.json");
const dirs = [
  [1, 0],
  [1, -1],
  [1, 1],
  [0, -1],
  [0, 1],
  [-1, 0],
  [-1, -1],
  [-1, 1],
  [0, 0],
] as const;

const axes = {
  X: new Vector3(1, 0, 0),
  Y: new Vector3(0, 1, 0),
  N: new Vector3(0, 0, 1),
};

function makeInkCollector() {
  const tris: { color: string; pts: [number, number, number][] }[] = [];
  const push = (color: string, vs: Vector3[]) =>
    tris.push({ color, pts: vs.map((v) => [v.x, v.y, v.z]) });
  return {
    tris,
    sink: {
      tri(a: Vector3, b: Vector3, c: Vector3, color: string) {
        push(color, [a, b, c]);
      },
      quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: string) {
        push(color, [a, b, c]);
        push(color, [c, d, a]);
      },
    },
  };
}

function stepDir(g: CampaignGame, d: number, held = "", prev = "") {
  const [x, z] = dirs[d];
  const mag = Math.max(1, Math.hypot(x, z));
  const edges = new Set<Cmd>();
  if (held.includes("J") && !prev.includes("J")) edges.add("attack");
  if (held.includes("K") && !prev.includes("K")) edges.add("dodge");
  g.step(
    input({
      x: x / mag,
      z: z / mag,
      heldAttack: held.includes("J"),
      heldDodge: held.includes("K"),
      edges,
    }),
  );
}

function meanCentroid(tris: { pts: [number, number, number][] }[]) {
  let sx = 0;
  let sy = 0;
  let sz = 0;
  let n = 0;
  for (const t of tris) {
    for (const [x, y, z] of t.pts) {
      sx += x;
      sy += y;
      sz += z;
      n++;
    }
  }
  return n ? { x: sx / n, y: sy / n, z: sz / n } : { x: 0, y: 0, z: 0 };
}

test("T-CHK-022 正例1: 月贝岛主线拍浪蟹实战破壳 100% 发射具名 armorBreak 并在实时坐标触发壳片碎裂特效", () => {
  const r = moonBooks["moon-first-ordinary-block"];
  const g = mount(r, "boss");
  try {
    // 赋予破壳重击技能以在主线拍浪蟹实战中测试破壳（不改变主线模式，s.moonRematch 保持 undefined）
    if (!g.journey.skills.includes("break")) g.journey.skills.push("break");
    button(g, "interact");
    const s = g.state;
    assert.equal(s.moonRematch, undefined);
    assert.equal(s.boss?.id, "crab-king");
    assert.equal(s.boss?.foeArmor, undefined);

    const ap = createArmorPaper();
    // 靠近拍浪蟹并释放满蓄力破壳重击
    let breakEvent: Feedback | undefined;
    let breakCrabPos = { x: 0, z: 0 };
    let took = false;
    const collector = makeInkCollector();

    const strikeLegs = moonBooks["moon-two-plates"].legs.slice(0, 6);
    let prev = "";
    for (const [d, n, held = ""] of strikeLegs) {
      for (let i = 0; i < n; i++) {
        stepDir(g, d, held, prev);
        prev = held;
        const b = s.boss!;
        for (const e of s.events) {
          if (e.tick === s.tick && e.kind === "break") {
            breakEvent = e;
            breakCrabPos = { x: b.x, z: b.z };
            const sc = new Scene();
            const w = displayFieldCast(s, b).world;
            sc.add(w);
            sc.updateMatrixWorld(true);
            ap.prepare(sc, s);
            assert.ok(storyCrabReceipt(e, s), "主线拍浪蟹破壳事件必须通过 storyCrabReceipt 校验");
            took = ap.take(sc, s, e);
            ap.draw(collector.sink, s.tick, axes, true, false);
            sc.remove(w);
          }
        }
        if (breakEvent) break;
      }
      if (breakEvent) break;
    }

    assert.ok(breakEvent, "主线拍浪蟹受满蓄破壳重击必须发射 break 事件");
    assert.equal(breakEvent.source, "hero");
    assert.equal(breakEvent.target, "boss");
    assert.equal(took, true, "主线拍浪蟹破壳必须成功挂载 armorPaper 碎裂特效");
    assert.ok(collector.tris.length > 25, "破壳特效必须生成足够几何面片");
    assert.ok(
      collector.tris.some((t) => t.color === "#edd0a1"),
      "拍浪蟹外壳碎裂应使用蟹壳色板 #edd0a1",
    );
    const c = meanCentroid(collector.tris);
    const offset = Math.hypot(c.x - breakCrabPos.x, c.z - breakCrabPos.z);
    assert.ok(offset < 1.3, `破壳特效质心应精准对齐拍浪蟹实时坐标，实际偏移 ${offset.toFixed(3)}m`);

    // 负例守卫：已破壳状态（shieldArmor === 0）下继续普攻或再蓄力重击，绝不重复发射 break/armorBreak
    const afterEvents: Feedback[] = [];
    for (let i = 0; i < 6; i++) {
      g.step(input({ edges: i === 0 ? new Set<Cmd>(["attack"]) : new Set<Cmd>() }));
      afterEvents.push(...s.events.filter((e) => e.tick === s.tick));
    }
    assert.equal(
      afterEvents.filter((e) => e.kind === "break" || e.armorBreak).length,
      0,
      "已破壳的拍浪蟹在倒地追击时绝不能重复触发破壳事件",
    );
  } finally {
    g.dispose();
  }
});

test("T-CHK-022 正例2: 月贝岛拍浪蟹练习再战双层破壳（2->1、1->0）均 100% 触发并对齐实时坐标", () => {
  const r = moonBooks["moon-two-plates"];
  const g = mount(r, "boss");
  try {
    button(g, "interact");
    const s = g.state;
    const ap = createArmorPaper();
    const hits: { before: number; after: number; tris: number; offset: number; hasPalette: boolean }[] = [];
    let prev = "";
    for (const [d, n, held = ""] of r.legs) {
      for (let i = 0; i < n; i++) {
        stepDir(g, d, held, prev);
        prev = held;
        const b = s.boss!;
        for (const e of s.events) {
          if (e.tick === s.tick && e.kind === "break" && e.armorBreak) {
            const sc = new Scene();
            const w = displayFieldCast(s, b).world;
            sc.add(w);
            sc.updateMatrixWorld(true);
            ap.prepare(sc, s);
            assert.ok(armorReceipt(e, s.events));
            assert.equal(ap.take(sc, s, e), true);
            const col = makeInkCollector();
            ap.draw(col.sink, s.tick, axes, true, false);
            const c = meanCentroid(col.tris);
            const expectedColor = e.armorBreak.before === 2 ? "#edd0a1" : "#d88e68";
            hits.push({
              before: e.armorBreak.before,
              after: e.armorBreak.after,
              tris: col.tris.length,
              offset: Math.hypot(c.x - b.x, c.z - b.z),
              hasPalette: col.tris.some((t) => t.color === expectedColor),
            });
            sc.remove(w);
          }
        }
      }
    }
    assert.equal(hits.length, 2, "再战拍浪蟹双层护甲应分别触发两次破壳特效");
    assert.deepEqual(
      hits.map((h) => [h.before, h.after]),
      [
        [2, 1],
        [1, 0],
      ],
    );
    for (const h of hits) {
      assert.ok(h.tris > 25);
      assert.ok(h.hasPalette);
      assert.ok(h.offset < 1.3, `再战破壳特效偏离拍浪蟹实时坐标过大: ${h.offset.toFixed(3)}m`);
    }
  } finally {
    g.dispose();
  }
});

test("T-CHK-022 正例3: 风灯岛风盾卫实战破盾 100% 触发破防特效并精准对齐风盾卫坐标", () => {
  const r = fieldBooks["wind-practice-owned-plate-hit"];
  const g = mount(r, "skirmish");
  try {
    button(g, "interact");
    const s = g.state;
    const ap = createArmorPaper();
    let triggered = 0;
    let prev = "";
    for (const [d, n, held = ""] of r.legs) {
      for (let i = 0; i < n; i++) {
        stepDir(g, d, held, prev);
        prev = held;
        const b = s.adds![0];
        assert.equal(b.id, "wind-guard");
        for (const e of s.events) {
          if (e.tick === s.tick && e.kind === "break" && e.armorBreak) {
            triggered++;
            assert.equal(e.targetId, "wind-guard");
            assert.equal(e.armorBreak.material, "wind-shield");
            assert.equal(e.armorBreak.before, 1);
            assert.equal(e.armorBreak.after, 0);
            const sc = new Scene();
            const w = displayFieldCast(s, b).world;
            sc.add(w);
            sc.updateMatrixWorld(true);
            ap.prepare(sc, s);
            assert.ok(armorReceipt(e, s.events));
            assert.equal(ap.take(sc, s, e), true, "风盾卫破盾必须成功挂载 armorPaper 破防特效");
            const col = makeInkCollector();
            ap.draw(col.sink, s.tick, axes, true, false);
            assert.ok(col.tris.length > 25);
            assert.ok(
              col.tris.some((t) => t.color === "#76c5bd"),
              "风盾卫破盾应渲染青色风盾碎纸 #76c5bd",
            );
            const c = meanCentroid(col.tris);
            const offset = Math.hypot(c.x - b.x, c.z - b.z);
            assert.ok(offset < 1.3, `风盾卫破防特效应精准对齐实时坐标，实际偏移 ${offset.toFixed(3)}m`);
            sc.remove(w);
          }
        }
      }
    }
    assert.equal(triggered, 1, "风盾卫实战破盾应精准触发 1 次破防特效");

    // 负例守卫：风盾卫已破盾（layers === 0）后继续普通追击，绝不重复触发破防事件
    const followUp: Feedback[] = [];
    for (const [d, n, held = ""] of [
      [8, 40],
      [0, 23],
      [8, 18],
      [0, 1, "J"],
      [8, 18],
    ] as const) {
      for (let i = 0; i < n; i++) {
        stepDir(g, d, held, prev);
        prev = held;
        followUp.push(...s.events.filter((e) => e.tick === s.tick));
      }
    }
    assert.equal(
      followUp.filter((e) => e.kind === "break" || e.armorBreak).length,
      0,
      "已破盾风盾卫受后续普攻追击绝不能重复触发破防事件",
    );
  } finally {
    g.dispose();
  }
});

test("T-CHK-022 正例4: 拍浪蟹 360° 全方向破壳（含单层残壳背面/侧面命中）均 100% 吸附蒙皮护甲面", () => {
  const r = moonBooks["moon-two-plates"];
  const g = mount(r, "boss");
  try {
    button(g, "interact");
    g.step(input({}));
    const s = g.state;
    const b = s.boss!;
    const sc = new Scene();
    const w = displayFieldCast(s, b).world;
    sc.add(w);
    sc.updateMatrixWorld(true);

    for (const [before, after] of [
      [2, 1],
      [1, 0],
    ] as const) {
      for (let deg = 0; deg < 360; deg += 15) {
        const rad = (deg * Math.PI) / 180;
        const nx = Math.sin(rad);
        const nz = Math.cos(rad);
        const px = b.x + nx * 0.71;
        const pz = b.z + nz * 0.71;
        const ap = createArmorPaper();
        const heavy: Feedback = {
          id: 10,
          epoch: s.epoch,
          tick: s.tick,
          kind: "heavy-impact",
          source: "hero",
          target: "world",
          x: px,
          y: 0.045,
          z: pz,
          nx,
          nz,
          variant: 0,
        };
        const ev: Feedback = {
          id: 12,
          epoch: s.epoch,
          tick: s.tick,
          kind: "break",
          source: "hero",
          target: "boss",
          sourceId: "hero",
          targetId: "crab-king",
          x: px,
          y: 0.84,
          z: pz,
          nx,
          nz,
          variant: 0,
          armorBreak: {
            material: "crab-shell",
            before,
            after,
            actionId: 7,
            impactEventId: 10,
            cause: "heavy",
          },
        };
        assert.equal(
          ap.take(sc, { ...s, events: [heavy, ev] }, ev),
          true,
          `crab-king (${before}->${after}) 在角度 ${deg}° 处破壳特效挂载失败`,
        );
      }
    }
    sc.remove(w);
  } finally {
    g.dispose();
  }
});

test("T-CHK-022 负例守卫: 普通轻击打在拍浪蟹硬壳或风盾卫护盾上绝不触发破防/破壳特效", () => {
  // 1. 拍浪蟹正面带壳格挡普攻
  {
    const r = moonBooks["moon-first-ordinary-block"];
    const g = mount(r, "boss");
    try {
      button(g, "interact");
      const z = replay(g, r.legs);
      assert.ok(z.events.some((e) => e.kind === "block" && e.sourceId === "crab-king"));
      assert.equal(
        z.events.filter((e) => e.kind === "break" || e.armorBreak).length,
        0,
        "普通轻击打在拍浪蟹带盾硬壳上绝不能发射 break/armorBreak 事件",
      );
      const ap = createArmorPaper();
      const sc = new Scene();
      const w = displayFieldCast(g.state, g.state.boss!).world;
      sc.add(w);
      sc.updateMatrixWorld(true);
      for (const e of z.events) {
        assert.equal(ap.take(sc, g.state, e), false);
      }
      sc.remove(w);
    } finally {
      g.dispose();
    }
  }

  // 2. 风盾卫举盾正面受普通轻击
  {
    const r = fieldBooks["wind-practice-front-windup-direct"];
    const g = mount(r, "skirmish");
    try {
      button(g, "interact");
      const z = replay(g, r.legs);
      assert.equal(
        z.events.filter((e) => e.kind === "break" || e.armorBreak).length,
        0,
        "普通轻击打在风盾卫举盾正面上绝不能发射 break/armorBreak 事件",
      );
      assert.equal(g.state.adds![0].foeArmor?.layers, 1);
    } finally {
      g.dispose();
    }
  }
});
