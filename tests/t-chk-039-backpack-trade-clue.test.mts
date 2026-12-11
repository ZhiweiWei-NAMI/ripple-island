import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  freshJourney,
  NAMES,
  OUTER,
  TRADES,
  type Journey,
  type OuterId,
} from "../src/game/campaign-types.ts";
import { TALKERS } from "../src/game/npc-dialogue.ts";
import { exchange, gather } from "../src/game/progression.ts";
import { pendingTrade } from "../src/presentation/quest.ts";
import { packEmptyMessage, readPack } from "../src/presentation/pack-ledger.ts";

const EXPECTED_ROUTE: ReadonlyArray<{
  readonly stepIndex: number;
  readonly fromIsland: OuterId;
  readonly nextIsland: OuterId;
}> = [
  { stepIndex: 0, fromIsland: "morning-moss", nextIsland: "moon-shell" },
  { stepIndex: 1, fromIsland: "moon-shell", nextIsland: "purple-bell" },
  { stepIndex: 2, fromIsland: "purple-bell", nextIsland: "red-maple" },
  { stepIndex: 3, fromIsland: "red-maple", nextIsland: "wind-lantern" },
  { stepIndex: 4, fromIsland: "wind-lantern", nextIsland: "morning-moss" },
];

type FixtureBundle = Record<string, { diary: { journey: Journey; tea: number } }>;
const readFixtureBundle = (name: string) =>
  JSON.parse(
    readFileSync(new URL("./fixtures/" + name, import.meta.url), "utf8"),
  ) as FixtureBundle;

test("T-CHK-039 正例：五棒换物关键件逐棒展示当前持有人线索与明确下一站岛屿，且与实际换物进度完全一致", () => {
  const j = freshJourney();

  for (const leg of EXPECTED_ROUTE) {
    assert.ok(
      exchange(j, leg.fromIsland),
      `第 ${leg.stepIndex + 1} 步在 ${NAMES[leg.fromIsland]} 换物应成功`,
    );
    const rows = readPack(j, 3);
    const tradeRows = rows.filter((r) => r.group === "换物");
    assert.equal(tradeRows.length, 1, "同一时刻背包中仅持有一件当前换物关键件");

    const row = tradeRows[0]!;
    assert.equal(row.key, `trade:${leg.stepIndex}`);
    assert.equal(row.name, TRADES[leg.stepIndex]);
    assert.ok(row.tradeClue, `${row.name} 必须包含结构化换物线索`);

    const clue = row.tradeClue;
    assert.equal(clue.completed, false);
    assert.equal(clue.step, leg.stepIndex + 1);
    assert.equal(clue.total, 5);
    assert.equal(clue.fromIsland, leg.fromIsland);
    assert.equal(clue.fromIslandName, NAMES[leg.fromIsland]);
    assert.equal(clue.fromKeeper, TALKERS[leg.fromIsland].name);
    assert.equal(clue.nextIsland, leg.nextIsland);
    assert.equal(clue.nextIslandName, NAMES[leg.nextIsland]);
    assert.equal(clue.nextKeeper, TALKERS[leg.nextIsland].name);

    // 与任务引导 pendingTrade 的下一站岛屿严格一致
    assert.equal(pendingTrade(j)?.island, clue.nextIsland);

    // The player holds this parcel. Its supplier and next recipient are distinct facts.
    assert.equal(clue.holderClue, "你（行囊）");
    assert.equal(row.name,pendingTrade(j)?.item);
    assert.ok(row.where.includes(clue.fromIslandName), row.where);
    assert.ok(row.where.includes(clue.fromKeeper), row.where);
    assert.ok(row.use.includes(clue.nextIslandName!), row.use);
    assert.ok(row.use.includes(clue.nextKeeper!), row.use);
    for (const text of [row.where, row.use, clue.holderClue]) {
      assert.ok(text.trim().length > 0);
      assert.doesNotMatch(text, /undefined|null|NaN|韧筋纸翼/i);
    }
  }
});

test("T-CHK-039 正例：最终步骤闭环后无悬空 undefined，也不错误指回前一站", () => {
  const j = freshJourney();
  for (const island of [...OUTER, "morning-moss"] as const) {
    assert.ok(exchange(j, island));
  }
  assert.equal(j.tradeStep, TRADES.length);

  const rows = readPack(j, 3);
  assert.equal(rows.filter((r) => r.group === "换物").length, 0);

  const emptyText = packEmptyMessage("换物", j);
  assert.ok(emptyText.includes("已完成") || emptyText.includes("全部完成"), emptyText);
  assert.ok(emptyText.includes(TRADES[5]), emptyText);
  assert.doesNotMatch(emptyText, /undefined|null|NaN|月贝岛|紫钟岛|赤枫岛|风灯岛/);

  const finalCharm = rows.find((r) => r.key === "gear:charm:5");
  assert.ok(finalCharm, "完成全部换物后应持有终极信物 晴雨草挂坠·真");
  assert.equal(finalCharm.name, TRADES[5]);
  assert.ok(finalCharm.tradeClue, "终极回礼应展示换物闭环信息");
  assert.equal(finalCharm.tradeClue.completed, true);
  assert.equal(finalCharm.tradeClue.fromIsland, "morning-moss");
  assert.equal(finalCharm.tradeClue.fromIslandName, "晨苔岛");
  assert.equal(finalCharm.tradeClue.fromKeeper, "阿壳");
  assert.equal(finalCharm.tradeClue.nextIsland, null);
  assert.equal(finalCharm.tradeClue.nextIslandName, null);
  assert.equal(finalCharm.tradeClue.nextKeeper, null);
  assert.equal(finalCharm.tradeClue.holderClue,"你（行囊）");
  assert.equal(finalCharm.tradeClue.step,finalCharm.tradeClue.total);
  assert.doesNotMatch(
    finalCharm.tradeClue.holderClue,
    /undefined|null|NaN|月贝岛|紫钟岛|赤枫岛|风灯岛/,
  );
});

test("T-CHK-039 实档夹具校验：已取得的真实进度存档可无副作用读取准确持有人线索与下一站", () => {
  const bellBundle = readFixtureBundle("earned-bell-parcel.json");
  const bellSnapshot = JSON.stringify(bellBundle);
  const bellEmpty = bellBundle.empty!.diary;
  assert.equal(readPack(bellEmpty.journey, bellEmpty.tea).filter((r) => r.group === "换物").length, 0);

  const bellCarrying = bellBundle.carrying!.diary;
  const bellTrade = readPack(bellCarrying.journey, bellCarrying.tea).find((r) => r.group === "换物");
  assert.ok(bellTrade?.tradeClue);
  assert.equal(bellTrade.name, "走音的小海螺");
  assert.equal(bellTrade.tradeClue.fromKeeper, "青蛙");
  assert.equal(bellTrade.tradeClue.nextIslandName, "紫钟岛");
  assert.equal(bellTrade.tradeClue.nextKeeper, "音痴钟壳兽");
  assert.equal(JSON.stringify(bellBundle), bellSnapshot);

  const retBundle = readFixtureBundle("earned-trade-return.json");
  const retSnapshot = JSON.stringify(retBundle);

  const beforeApprentice = retBundle.beforeApprentice!.diary;
  const pinwheelTrade = readPack(beforeApprentice.journey, beforeApprentice.tea).find((r) => r.group === "换物");
  assert.ok(pinwheelTrade?.tradeClue);
  assert.equal(pinwheelTrade.name, "踩扁的砖红纸风车");
  assert.equal(pinwheelTrade.tradeClue.fromKeeper, "偷糖小狐狸");
  assert.equal(pinwheelTrade.tradeClue.nextIslandName, "风灯岛");
  assert.equal(pinwheelTrade.tradeClue.nextKeeper, "修灯学徒");

  const fiveSeals = retBundle.fiveSealsAtSea!.diary;
  const eyemaskTrade = readPack(fiveSeals.journey, fiveSeals.tea).find((r) => r.group === "换物");
  assert.ok(eyemaskTrade?.tradeClue);
  assert.equal(eyemaskTrade.name, "海风午睡眼罩");
  assert.equal(eyemaskTrade.tradeClue.fromKeeper, "修灯学徒");
  assert.equal(eyemaskTrade.tradeClue.nextIslandName, "晨苔岛");
  assert.equal(eyemaskTrade.tradeClue.nextKeeper, "阿壳");
  assert.equal(JSON.stringify(retBundle), retSnapshot);
});

test("T-CHK-039 负例守卫：未开启换物时不剧透且不崩溃；普通特产、装备、纸帽、钥印不误套换物下一站模板", () => {
  const j = freshJourney();
  assert.equal(j.tradeStep, 0);

  const beforeStart = readPack(j, 3);
  assert.equal(beforeStart.filter((r) => r.group === "换物").length, 0);
  const unstartedEmpty = packEmptyMessage("换物", j);
  assert.ok(unstartedEmpty.includes("晨苔岛") && unstartedEmpty.includes("阿壳"), unstartedEmpty);
  for (const futureItem of TRADES) {
    assert.ok(!unstartedEmpty.includes(futureItem), `未获得前不应剧透 ${futureItem}`);
  }
  assert.doesNotMatch(unstartedEmpty, /undefined|null|NaN/i);

  // 持有全部特产、钥印、普通装备与纸帽（不含终极换物饰品 charm:5）
  for (const island of OUTER) {
    gather(j, island);
    j.keys.push(island);
  }
  j.owned.weapon.push(1, 2);
  j.owned.armor.push(1);
  j.owned.charm.push(1, 2);
  j.owned.hat.push(1);

  const all = readPack(j, 3);
  for (const row of all) {
    assert.equal(row.tradeClue, undefined, `${row.key} 不应带有换物线索结构`);
    assert.ok(!row.use.includes("下一站："), `${row.key} 不应误套换物下一站模板`);
    assert.ok(!row.where.includes("换物第"), `${row.key} 不应误套换物进度文案`);
  }
});

test("T-CHK-039 不用单边存档记录捏造交付或终点回礼", () => {
  const j = freshJourney();
  j.owned.charm.push(5);
  const early = readPack(j,2).find(r=>r.key==="gear:charm:5")!;
  assert.equal(early.tradeClue,undefined);
  assert.doesNotMatch(early.where,/阿壳|终点|启程/);
  const bare = freshJourney(); bare.tradeStep=TRADES.length;
  assert.doesNotMatch(packEmptyMessage("换物",bare),/已完成|已收|挂坠|闭环|开启/);
  assert.ok(!readPack(bare,2).some(r=>r.key==="gear:charm:5"));
});

test("T-CHK-039 UI 渲染契约：PackInventory 详情区绑定换物线索与闭环区块，切换选中项时以 chosen.key 刷新", () => {
  const source = readFileSync(
    new URL("../src/presentation/PackInventory.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(source.includes("data-pack-trade-clue={chosen.key}"));
  assert.ok(source.includes("data-trade-holder"));
  assert.ok(source.includes("data-trade-next-island"));
  assert.ok(source.includes('data-pack-trade-clue="trade:complete"'));
  assert.ok(source.includes("data-trade-status"));
  assert.ok(source.includes("packEmptyMessage(group,j)"));
  // 切换点击不同物品时通过 chosen.key 重建阅读区，避免残留
  assert.ok(source.includes("key={chosen.key"));
});
