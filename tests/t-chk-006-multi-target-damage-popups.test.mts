import assert from "node:assert/strict";
import test from "node:test";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { advanceFieldCast } from "../src/actors/fieldContactCast.ts";
import { type Feedback, type Pawn } from "../src/game/contract.ts";
import { readFlair } from "../src/presentation/combat-receipts-model.ts";
import {
  pickReceiptPawn,
  placeCombatReceiptBox,
  receiptsOverlap,
  type ReceiptBox,
} from "../src/presentation/combat-receipts-layout.ts";
import { button, goSite, input } from "./route-tools.ts";

await readyPhysics();

function makeSideBySideHopper(template: Pawn, id: string, x: number, z: number): Pawn {
  return {
    ...template,
    id,
    look: "moss-hopper",
    x,
    y: template.y,
    z,
    hp: 24,
    maxHp: 24,
    hitFlash: 0,
    poseHold: 0,
  };
}

test("T-CHK-006 正例 1 & 2 & 负例：单刀同时命中 2 只并排苔跳怪各自扣 8 血并弹 2 个独立 −8 飘字，同刀不连扣，第 3 只圈外怪 0 伤 0 飘字", () => {
  const g = new CampaignGame("low");
  try {
    g.start();
    goSite(g, "skirmish");
    button(g, "interact");
    const s = g.state;
    assert.equal(s.boss?.look, "moss-hopper");

    // 跑向第一只苔跳怪进入普攻挥砍扇形（复现晨苔实战接近轨迹）
    for (let i = 0; i < 94; i++) {
      g.step(input({ x: 1, z: 0, run: true }));
    }

    // 保留远端原生第 3 只怪（moss-roller）作为扇形/距离外负例守卫，并排放置第 2 只苔跳怪
    const farOutside = s.adds![0];
    const farHpBefore = farOutside.hp;
    const twin = makeSideBySideHopper(s.boss!, "moss-hopper-2", s.boss!.x, s.boss!.z + 0.25);
    s.adds = [farOutside, twin];

    const swingEvents: Feedback[] = [];
    let swingActionId: number | undefined;
    let oldJ = false;

    for (let i = 94; i < 112; i++) {
      // 在本次单刀挥砍期间保持 2 只苔跳怪并排处于同一有效挥砍扇形内
      twin.x = s.boss!.x;
      twin.z = s.boss!.z + 0.25;
      twin.y = s.boss!.y;
      twin.phase = s.boss!.phase;
      twin.phaseT = s.boss!.phaseT;
      twin.phaseDuration = s.boss!.phaseDuration;
      advanceFieldCast(s);

      const j = i >= 94 && i < 108;
      const x = i === 94 ? 1 : 0;
      const z = i === 94 ? 1 : 0;
      const d = Math.hypot(x, z) || 1;
      g.step(
        input({
          x: x / d,
          z: z / d,
          run: true,
          heldAttack: j,
          edges: new Set(j && !oldJ ? ["attack"] : []),
        }),
      );
      oldJ = j;

      if (i === 94) {
        assert.equal(s.hero.phase, "attack", "挥刀当帧应进入普攻状态");
        swingActionId = s.hero.actionId;
      }

      for (const e of s.events) {
        if (e.tick === s.tick && e.bladeActionId === swingActionId && e.health) {
          swingEvents.push(e);
        }
      }
    }

    assert.ok(swingActionId !== undefined, "应记录本次单刀 actionId");

    // 1. 正例：同一刀同时命中 2 只并排苔跳怪，各自扣 8 HP，不截断、不重复连扣
    const firstHits = swingEvents.filter((e) => e.health?.owner === "moss-hopper");
    const secondHits = swingEvents.filter((e) => e.health?.owner === "moss-hopper-2");
    const outsideHits = swingEvents.filter((e) => e.health?.owner === farOutside.id);

    assert.equal(firstHits.length, 1, "第 1 只苔跳怪同刀应且仅应命中 1 次（防重复连扣）");
    assert.equal(secondHits.length, 1, "第 2 只并排苔跳怪同刀应且仅应命中 1 次（防重复连扣）");
    assert.equal(outsideHits.length, 0, "负例守卫：扇形外第 3 只怪不应被命中");

    assert.equal(s.boss!.hp, 16, "第 1 只苔跳怪应扣血 8（24 -> 16）");
    assert.equal(twin.hp, 16, "第 2 只苔跳怪应扣血 8（24 -> 16）");
    assert.equal(farOutside.hp, farHpBefore, "负例守卫：第 3 只圈外怪血量应保持不变");

    assert.equal(firstHits[0].fieldCutDamage, 8);
    assert.equal(secondHits[0].fieldCutDamage, 8);

    // 2. 正例：readFlair 分别生成 2 个独立 −8 伤害飘字
    const flairs = swingEvents
      .map((e) => readFlair(e, s))
      .filter((v): v is NonNullable<typeof v> => !!v);
    assert.equal(flairs.length, 2, "一刀双中应生成恰好 2 个伤害飘字");
    for (const flair of flairs) {
      assert.equal(flair.kind, "enemy");
      assert.equal(flair.text, "−8");
      assert.equal(flair.desc, "目标受到伤害8");
    }
    assert.deepEqual(
      flairs.map((f) => f.who).sort(),
      ["moss-hopper", "moss-hopper-2"],
    );

    // 3. 正例：2 个同刀 −8 飘字在屏幕投影接近/重合时自动水平错位且零重叠
    const busy: ReceiptBox[] = [];
    const box1 = placeCombatReceiptBox(640, 320, 44, 28, 1280, 720, busy, true);
    assert.ok(box1, "第 1 个 −8 飘字应成功布局");
    busy.push(box1);
    const box2 = placeCombatReceiptBox(640, 320, 44, 28, 1280, 720, busy, true);
    assert.ok(box2, "第 2 个 −8 飘字应成功布局且不被隐藏");
    assert.equal(receiptsOverlap(box1, box2), false, "2 个同刀 −8 飘字不得重叠遮挡");
    const cx1 = (box1.l + box1.r) * 0.5;
    const cx2 = (box2.l + box2.r) * 0.5;
    assert.ok(Math.abs(cx2 - cx1) >= 20, "同刀双飘字应具备清晰水平错位避免重合");
  } finally {
    g.dispose();
  }
});

test("T-CHK-006 锚点去重：当两只并排同种怪共享相同 id 时，pickReceiptPawn 按命中坐标分别锚定各自怪体", () => {
  const g = new CampaignGame("low");
  try {
    g.start();
    goSite(g, "skirmish");
    button(g, "interact");
    const s = g.state;
    const base = s.boss!;
    const left = makeSideBySideHopper(base, "moss-hopper", 1.0, -0.5);
    const right = makeSideBySideHopper(base, "moss-hopper", 1.0, 0.5);
    s.boss = left;
    s.adds = [right];

    const pickedLeft = pickReceiptPawn(s, "moss-hopper", 1.0, -0.45);
    const pickedRight = pickReceiptPawn(s, "moss-hopper", 1.0, 0.45);
    assert.equal(pickedLeft, left, "左侧命中事件应锚定左侧怪体");
    assert.equal(pickedRight, right, "右侧命中事件应锚定右侧怪体");
  } finally {
    g.dispose();
  }
});
