import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { CampaignGame } from '../src/game/campaign.ts';
import { TRADES } from '../src/game/campaign-types.ts';
import { KEEPER_RECOVERY_TICKS, keeperSpeech } from '../src/game/npc-dialogue.ts';
import { readyPhysics } from '../src/game/physics.ts';
import {
  clearDiary,
  parseDiary,
  readDiary,
  resetDiaryCache,
  serializeDiary,
  writeDiary,
} from '../src/game/save.ts';
import type { Diary } from '../src/game/simulation.ts';
import { readPack } from '../src/presentation/pack-ledger.ts';
import { mapleSugarAt } from '../src/islands/world-data/maple-sugar.ts';
import { roomAt, roomInfo, siteOf, surfaceAt } from '../src/islands/world.ts';
import {
  MAPLE_SUGAR_COAT,
  MAPLE_SUGAR_FLAG,
  createMapleSugarCoat,
  mapleSugarActive,
} from '../src/scene/mapleSugarPaper.ts';
import { makeCourier } from '../src/actors/courier.ts';
import { CourierPose } from '../src/actors/pose.ts';
import { MapleSugarTracks } from '../src/fx/MapleSugarTracks.ts';
import { button, input, route } from './route-tools.ts';

await readyPhysics();

const PRE_FOX_PATH = 'tests/fixtures/earned-maple-sugar-fox.json';
const loadPreFoxFixture = (): Diary =>
  JSON.parse(readFileSync(PRE_FOX_PATH, 'utf8')) as Diary;

const ID = 'red-maple';
const MAZE_SUGAR_POINT = { x: 79.55, z: -58.18 };
const CORRIDOR_START = { x: 80.8, z: -59.73 };
const SLIDE_DIR = { x: -0.62, z: 0.78 };

function wait(g: CampaignGame, ticks: number) {
  for (let i = 0; i < ticks; i++) g.step(input());
}

function dismissSpeech(g: CampaignGame, onEachTick?: () => void) {
  let safety = 0;
  while (keeperSpeech(g.state)) {
    assert(++safety <= 24, '对话翻页应在有限次按键内收起');
    button(g, 'interact');
    onEachTick?.();
  }
  wait(g, KEEPER_RECOVERY_TICKS + 2);
  onEachTick?.();
}

function tradeBagItems(g: CampaignGame) {
  return readPack(g.journey, g.tea).filter((item) => item.group === '换物');
}

/** Minimal deterministic in-memory IndexedDB shim for testing save.ts end-to-end in Node. */
function installMockIndexedDB() {
  const previous = globalThis.indexedDB;
  const databases = new Map<string, Map<string, Map<string, unknown>>>();

  const queue = (fn: () => void) => queueMicrotask(fn);

  const factory = {
    open(name: string) {
      const req: Record<string, unknown> = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };
      queue(() => {
        let stores = databases.get(name);
        const isNew = !stores;
        if (!stores) {
          stores = new Map();
          databases.set(name, stores);
        }
        const db = {
          objectStoreNames: {
            contains: (storeName: string) => stores!.has(storeName),
          },
          createObjectStore(storeName: string) {
            if (!stores!.has(storeName)) stores!.set(storeName, new Map());
            return {};
          },
          transaction(storeName: string) {
            const store = stores!.get(storeName);
            if (!store) throw new Error(`Missing objectStore ${storeName}`);
            const tx: Record<string, unknown> = {
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore() {
                return {
                  get(key: string) {
                    const getReq: Record<string, unknown> = {
                      result: undefined,
                      onsuccess: null,
                      onerror: null,
                    };
                    queue(() => {
                      const val = store.get(key);
                      getReq.result =
                        val === undefined ? undefined : structuredClone(val);
                      if (typeof getReq.onsuccess === 'function')
                        (getReq.onsuccess as () => void)();
                      if (typeof tx.oncomplete === 'function')
                        (tx.oncomplete as () => void)();
                    });
                    return getReq;
                  },
                  put(value: unknown, key: string) {
                    const putReq: Record<string, unknown> = {
                      onsuccess: null,
                      onerror: null,
                    };
                    queue(() => {
                      store.set(key, structuredClone(value));
                      if (typeof putReq.onsuccess === 'function')
                        (putReq.onsuccess as () => void)();
                      if (typeof tx.oncomplete === 'function')
                        (tx.oncomplete as () => void)();
                    });
                    return putReq;
                  },
                  delete(key: string) {
                    const delReq: Record<string, unknown> = {
                      onsuccess: null,
                      onerror: null,
                    };
                    queue(() => {
                      store.delete(key);
                      if (typeof delReq.onsuccess === 'function')
                        (delReq.onsuccess as () => void)();
                      if (typeof tx.oncomplete === 'function')
                        (tx.oncomplete as () => void)();
                    });
                    return delReq;
                  },
                };
              },
            };
            return tx;
          },
          close() {},
        };
        req.result = db;
        if (isNew && typeof req.onupgradeneeded === 'function') {
          (req.onupgradeneeded as () => void)();
        }
        if (typeof req.onsuccess === 'function') {
          (req.onsuccess as () => void)();
        }
      });
      return req;
    },
  };

  Object.defineProperty(globalThis, 'indexedDB', {
    value: factory,
    configurable: true,
    writable: true,
  });

  return {
    databases,
    async restore() {
      await resetDiaryCache();
      Object.defineProperty(globalThis, 'indexedDB', {
        value: previous,
        configurable: true,
        writable: true,
      });
    },
  };
}

test('T-CHK-082 正向 1：交付紫钟蜂糖罐同一帧/同一会话内，无需切岛或重进房间，sugar:red-maple 与落叶迷廊糖霜反光及滑行物理立刻生效', () => {
  const g = new CampaignGame('high');
  const coat = createMapleSugarCoat();
  const rig = makeCourier();
  const pose = new CourierPose(rig);
  const tracks = new MapleSugarTracks();
  const feet = [new Vector3(), new Vector3()] as const;

  try {
    assert.equal(g.load(loadPreFoxFixture()), true);
    g.start();

    // Verify geometry & reflective material contract inside Fallen-Leaf Maze (`maze` / `落叶迷廊`).
    assert.equal(roomInfo(ID, MAZE_SUGAR_POINT).id, 'maze');
    assert.equal(roomAt(ID, MAZE_SUGAR_POINT), '落叶迷廊');
    assert.equal(mapleSugarAt(MAZE_SUGAR_POINT), true);
    assert.equal(coat.root.name, MAPLE_SUGAR_COAT.root);
    assert.equal(coat.paper.name, MAPLE_SUGAR_COAT.paper);
    assert.equal(coat.gloss.name, MAPLE_SUGAR_COAT.gloss);
    assert.equal(coat.chips.name, MAPLE_SUGAR_COAT.chips);
    assert.equal(coat.paper.receiveShadow, true);
    assert.equal(coat.paperMaterial.roughness, 0.29);
    assert.equal(coat.paperMaterial.metalness, 0.15);
    assert.equal(coat.glossMaterial.toneMapped, false);
    assert.equal(coat.chipsMaterial.roughness, 0.27);
    assert(coat.paper.geometry.attributes.position.count > 100);
    assert(coat.gloss.geometry.attributes.position.count > 30);
    assert(coat.chips.geometry.attributes.position.count > 12);

    // Confirm gloss specular facets actually populate inside `落叶迷廊` (`maze`).
    const glossPos = coat.gloss.geometry.attributes.position;
    let mazeGlossVerts = 0;
    for (let i = 0; i < glossPos.count; i++) {
      if (roomInfo(ID, { x: glossPos.getX(i), z: glossPos.getZ(i) }).id === 'maze') {
        mazeGlossVerts++;
      }
    }
    assert(mazeGlossVerts > 0, '落叶迷廊范围内必须包含糖霜高光反光面片顶点');

    // Pre-delivery assertions: holding 紫钟蜂糖罐 at tradeStep === 3, sugar inactive & coat hidden.
    const puzzleSite = siteOf(ID, 'puzzle')!;
    assert.equal(g.journey.island, ID);
    assert.equal(g.journey.room, '落叶迷廊');
    assert.equal(g.journey.tradeStep, 3);
    assert.deepEqual(
      tradeBagItems(g).map((x) => ({ name: x.name, count: x.count })),
      [{ name: TRADES[2], count: 1 }],
    );
    assert.equal(g.journey.flags.includes(MAPLE_SUGAR_FLAG), false);
    assert.equal(mapleSugarActive(g.state), false);
    assert.equal(coat.present(g.state), false);
    assert.equal(coat.root.visible, false);
    assert.equal(surfaceAt(ID, MAZE_SUGAR_POINT, g.journey.flags), 'earth');
    assert.equal(surfaceAt(ID, puzzleSite, g.journey.flags), 'timber');
    assert.equal(g.state.context?.id, 'trade');

    const epochBefore = g.state.epoch;
    const tickBefore = g.state.tick;
    const revBefore = g.saveRevision;

    // Single-tick interaction: deliver 紫钟蜂糖罐 to 偷糖小狐狸.
    button(g, 'interact');

    // Exact same tick / same session: zero island switch, zero room re-entry (`epoch` unchanged).
    const line = keeperSpeech(g.state);
    assert.equal(g.state.tick, tickBefore + 1);
    assert.equal(g.state.epoch, epochBefore, '不得通过切岛或重建图层才使糖霜生效');
    assert.equal(g.journey.island, ID);
    assert.equal(g.journey.room, '落叶迷廊');
    assert.equal(g.journey.tradeStep, 4);
    assert.equal(g.journey.flags.includes('trade:3'), true);
    assert.equal(g.journey.flags.includes(MAPLE_SUGAR_FLAG), true);
    assert.equal(g.journey.bellParcelGuide, undefined);
    assert.equal(g.saveRevision, revBefore + 1);
    assert.notEqual(line, null);
    assert.equal(line?.name, '偷糖小狐狸');
    assert.equal(line?.emotion, 'thanks');
    assert(g.message.includes(`换到了「${TRADES[3]}」。`));

    // Bag immediately swaps 紫钟蜂糖罐 -> 踩扁的砖红纸风车.
    assert.deepEqual(
      tradeBagItems(g).map((x) => ({ name: x.name, count: x.count })),
      [{ name: TRADES[3], count: 1 }],
    );

    // Visual coating & surface mapping immediately flip on the exact delivery frame.
    assert.equal(mapleSugarActive(g.state), true);
    assert.equal(coat.present(g.state), true);
    assert.equal(coat.root.visible, true);
    assert.equal(coat.paper.visible, true);
    assert.equal(coat.gloss.visible, true);
    assert.equal(coat.chips.visible, true);
    assert.equal(surfaceAt(ID, MAZE_SUGAR_POINT, g.journey.flags), 'sugar');
    assert.equal(surfaceAt(ID, CORRIDOR_START, g.journey.flags), 'sugar');
    assert.equal(surfaceAt(ID, puzzleSite, g.journey.flags), 'sugar');

    // Finish closing the speech and walk onto the sugar corridor in the SAME session (`epoch === epochBefore`).
    dismissSpeech(g, () => assert.equal(coat.present(g.state), true));
    assert.equal(keeperSpeech(g.state), null);

    route(g, CORRIDOR_START, 0.065);
    wait(g, 36);
    assert.equal(g.state.epoch, epochBefore, '同一会话内步行进入迷廊糖带未发生重进或重载');
    assert.equal(surfaceAt(ID, g.state.hero, g.journey.flags), 'sugar');

    let peakCrumbs = 0;
    const syncVisuals = () => {
      assert.equal(coat.present(g.state), true);
      pose.update(g.state);
      rig.named['moss.hero.heel.L'].getWorldPosition(feet[0]);
      rig.named['moss.hero.heel.R'].getWorldPosition(feet[1]);
      tracks.sync(g.state, feet);
      peakCrumbs = Math.max(peakCrumbs, tracks.mesh.count);
    };

    for (let i = 0; i < 11; i++) {
      g.step(input({ ...SLIDE_DIR, run: true }));
      syncVisuals();
    }
    const releaseAt = { x: g.state.hero.x, z: g.state.hero.z };
    for (let i = 0; i < 10; i++) {
      g.step(input());
      syncVisuals();
    }
    const slideDist = Math.hypot(
      g.state.hero.x - releaseAt.x,
      g.state.hero.z - releaseAt.z,
    );
    assert(slideDist > 0.26, `同一会话内糖霜低摩擦滑行应立即生效，实测滑行 ${slideDist.toFixed(3)}m`);
    assert(g.state.hero.speed > 1.5, '松开方向后糖面惯性速度应保持滑行');
    assert(peakCrumbs >= 2, '同一会话内糖面脚跟碎屑特效立即生成');
  } finally {
    tracks.dispose();
    rig.dispose();
    coat.dispose();
    g.dispose();
  }
});

test('T-CHK-082 正向 2：自动存档、刷新冷重开、以及 JSON 导出再清库导入后，sugar:red-maple、迷廊糖霜反光与踩扁的砖红纸风车 100% 保留', async () => {
  const idb = installMockIndexedDB();
  const live = new CampaignGame('low');
  const refreshed = new CampaignGame('low');
  const clearedAndImported = new CampaignGame('low');
  const coat = createMapleSugarCoat();

  try {
    assert.equal(live.load(loadPreFoxFixture()), true);
    live.start();

    // Deliver 紫钟蜂糖罐 at 落叶迷廊.
    button(live, 'interact');
    assert.equal(live.journey.tradeStep, 4);
    assert.equal(live.journey.flags.includes(MAPLE_SUGAR_FLAG), true);

    // 1) Auto-save (`writeDiary`) & cold refresh (`resetDiaryCache` -> `readDiary` -> `refreshed.load`).
    const writeMode = await writeDiary(live.diary());
    assert.equal(writeMode, 'IndexedDB');

    await resetDiaryCache();
    const saved = await readDiary();
    assert.equal(saved.kind, 'IndexedDB');
    assert.notEqual(saved.found, null);

    assert.equal(refreshed.load(saved.found!), true);
    // Frame-0 mount check before any simulation step after refresh:
    assert.equal(refreshed.journey.island, ID);
    assert.equal(refreshed.journey.room, '落叶迷廊');
    assert.equal(refreshed.journey.tradeStep, 4);
    assert.equal(refreshed.journey.flags.includes('trade:3'), true);
    assert.equal(refreshed.journey.flags.includes(MAPLE_SUGAR_FLAG), true);
    assert.equal(refreshed.journey.keeperTalk?.spokenTo.includes(ID), true);
    assert.deepEqual(
      tradeBagItems(refreshed).map((x) => ({ name: x.name, count: x.count })),
      [{ name: TRADES[3], count: 1 }],
    );
    assert.equal(coat.present(refreshed.state), true);
    assert.equal(coat.root.visible, true);
    assert.equal(surfaceAt(ID, MAZE_SUGAR_POINT, refreshed.journey.flags), 'sugar');

    // Verify physical sugar slide still works immediately after cold reload.
    refreshed.start();
    route(refreshed, CORRIDOR_START, 0.065);
    wait(refreshed, 36);
    for (let i = 0; i < 11; i++) refreshed.step(input({ ...SLIDE_DIR, run: true }));
    const from = { x: refreshed.state.hero.x, z: refreshed.state.hero.z };
    for (let i = 0; i < 10; i++) refreshed.step(input());
    assert(Math.hypot(refreshed.state.hero.x - from.x, refreshed.state.hero.z - from.z) > 0.26);

    // 2) JSON export -> clear IndexedDB -> verify clean boot has NO sugar -> JSON import -> persist & verify.
    const exportedJson = serializeDiary(refreshed.diary());
    assert.equal(await clearDiary(), 'IndexedDB');
    await resetDiaryCache();

    const afterClear = await readDiary();
    assert.equal(afterClear.kind, 'IndexedDB');
    assert.equal(afterClear.found, null, '清库后本地 IndexedDB 不得残留旧游记');

    // Fresh boot after DB clear starts on Morning Moss without sugar.
    assert.equal(clearedAndImported.journey.island, 'morning-moss');
    assert.equal(clearedAndImported.journey.flags.includes(MAPLE_SUGAR_FLAG), false);
    assert.equal(coat.present(clearedAndImported.state), false);
    assert.equal(coat.root.visible, false);

    // Import the exported JSON (matching SaveTransferModal + main.tsx restore flow).
    const parsed = parseDiary(exportedJson);
    assert.notEqual(parsed, null, '导出的游记 JSON 必须通过 parseDiary 严格校验');
    const epochBeforeImport = clearedAndImported.state.epoch;
    assert.equal(clearedAndImported.load(parsed!), true);
    clearedAndImported.pause(true);
    assert.equal(await writeDiary(clearedAndImported.diary()), 'IndexedDB');

    assert(
      clearedAndImported.state.epoch > epochBeforeImport,
      '清库导入必须推进 epoch，确保 CampaignScene 暂停态同帧挂载赤枫岛与糖霜层',
    );
    assert.equal(clearedAndImported.journey.island, ID);
    assert.equal(clearedAndImported.journey.flags.includes('trade:3'), true);
    assert.equal(clearedAndImported.journey.flags.includes(MAPLE_SUGAR_FLAG), true);
    assert.equal(clearedAndImported.journey.tradeStep, 4);
    assert.deepEqual(
      tradeBagItems(clearedAndImported).map((x) => ({ name: x.name, count: x.count })),
      [{ name: TRADES[3], count: 1 }],
    );
    assert.equal(coat.present(clearedAndImported.state), true);
    assert.equal(coat.root.visible, true);
    assert.equal(
      surfaceAt(ID, MAZE_SUGAR_POINT, clearedAndImported.journey.flags),
      'sugar',
    );

    // Re-read IndexedDB one more time after import to confirm re-persisted storage matches.
    await resetDiaryCache();
    const persistedAgain = await readDiary();
    assert.notEqual(persistedAgain.found, null);
    assert.equal(
      persistedAgain.found!.journey?.flags.includes(MAPLE_SUGAR_FLAG),
      true,
    );
    assert.equal(persistedAgain.found!.journey?.tradeStep, 4);
  } finally {
    coat.dispose();
    clearedAndImported.dispose();
    refreshed.dispose();
    live.dispose();
    await idb.restore();
  }
});

test('T-CHK-082 负向反例 1：未携带或未交付紫钟蜂糖罐时对话（tradeStep 0/1/2、距离外按键、伪造存档）绝不提前激活糖霜反光', () => {
  const coat = createMapleSugarCoat();
  try {
    // Subcase A: Standing right at 偷糖小狐狸 (`context.id === 'trade'`) without 紫钟蜂糖罐 (tradeStep = 0, 1, 2).
    for (const step of [0, 1, 2] as const) {
      const d = loadPreFoxFixture();
      d.journey!.tradeStep = step;
      d.journey!.flags = ['trade:0', 'trade:1'].slice(0, step);
      delete d.journey!.bellParcelGuide;

      const g = new CampaignGame('low');
      try {
        assert.equal(g.load(d), true);
        g.start();
        assert.equal(g.state.context?.id, 'trade');

        // Talk to 偷糖小狐狸, advance through all pages, and talk a second time.
        button(g, 'interact');
        const line = keeperSpeech(g.state);
        assert.notEqual(line, null);
        assert.equal(line?.name, '偷糖小狐狸');
        assert.notEqual(line?.emotion, 'thanks');
        dismissSpeech(g, () => assert.equal(coat.present(g.state), false));

        button(g, 'interact');
        assert.equal(keeperSpeech(g.state)?.name, '偷糖小狐狸');
        dismissSpeech(g, () => assert.equal(coat.present(g.state), false));

        assert.equal(g.journey.tradeStep, step);
        assert.equal(g.journey.flags.includes('trade:3'), false);
        assert.equal(g.journey.flags.includes(MAPLE_SUGAR_FLAG), false);
        assert.equal(mapleSugarActive(g.state), false);
        assert.equal(coat.present(g.state), false);
        assert.equal(coat.root.visible, false);
        assert.equal(surfaceAt(ID, MAZE_SUGAR_POINT, g.journey.flags), 'earth');
        assert.equal(
          tradeBagItems(g).some((x) => x.name === TRADES[3]),
          false,
          `tradeStep=${step} 时绝不能发放踩扁的砖红纸风车`,
        );

        // Verify dry-earth braking on the corridor (no sugar skid).
        route(g, CORRIDOR_START, 0.065);
        wait(g, 36);
        for (let i = 0; i < 11; i++) g.step(input({ ...SLIDE_DIR, run: true }));
        const stopStart = { x: g.state.hero.x, z: g.state.hero.z };
        for (let i = 0; i < 10; i++) g.step(input());
        const dryStop = Math.hypot(
          g.state.hero.x - stopStart.x,
          g.state.hero.z - stopStart.z,
        );
        assert(dryStop < 0.2, `未交糖罐时迷廊地面应保持泥土高摩擦止步，实测 ${dryStop.toFixed(3)}m`);
      } finally {
        g.dispose();
      }
    }

    // Subcase B: Carrying 紫钟蜂糖罐 (`tradeStep === 3`) in `落叶迷廊` without delivering (outside `trade.reach`).
    const undelivered = new CampaignGame('low');
    try {
      assert.equal(undelivered.load(loadPreFoxFixture()), true);
      undelivered.start();
      route(undelivered, MAZE_SUGAR_POINT, 0.08);
      wait(undelivered, 10);
      assert.notEqual(undelivered.state.context?.id, 'trade');

      button(undelivered, 'interact');
      button(undelivered, 'attack');
      wait(undelivered, 20);

      assert.equal(undelivered.journey.tradeStep, 3);
      assert.equal(undelivered.journey.flags.includes(MAPLE_SUGAR_FLAG), false);
      assert.equal(coat.present(undelivered.state), false);
      assert.equal(coat.root.visible, false);
      assert.deepEqual(
        tradeBagItems(undelivered).map((x) => x.name),
        [TRADES[2]],
      );
    } finally {
      undelivered.dispose();
    }

    // Subcase C: Forged/corrupted diaries attempting to carry `sugar:red-maple` without completing trade step 4.
    const forgedPreStep = loadPreFoxFixture();
    forgedPreStep.journey!.flags.push(MAPLE_SUGAR_FLAG);
    assert.equal(mapleSugarActive({ journey: forgedPreStep.journey }), false);
    assert.equal(parseDiary(serializeDiary(forgedPreStep)), null);
    const rejectGame = new CampaignGame('low');
    try {
      assert.equal(rejectGame.load(forgedPreStep), false);
      const forgedMissingTradeFlag = loadPreFoxFixture();
      forgedMissingTradeFlag.journey!.tradeStep = 4;
      forgedMissingTradeFlag.journey!.flags.push(MAPLE_SUGAR_FLAG);
      assert.equal(parseDiary(serializeDiary(forgedMissingTradeFlag)), null);
      assert.equal(rejectGame.load(forgedMissingTradeFlag), false);
    } finally {
      rejectGame.dispose();
    }
  } finally {
    coat.dispose();
  }
});

test('T-CHK-082 负向反例 2：交付糖罐后重复与偷糖小狐狸对话，绝不关闭糖霜反光且绝不重复发放纸风车', () => {
  const g = new CampaignGame('low');
  const coat = createMapleSugarCoat();

  try {
    assert.equal(g.load(loadPreFoxFixture()), true);
    g.start();

    // Initial delivery: step 3 -> step 4.
    button(g, 'interact');
    assert.equal(g.journey.tradeStep, 4);
    assert.equal(g.journey.flags.includes(MAPLE_SUGAR_FLAG), true);
    assert.equal(coat.present(g.state), true);
    assert.equal(keeperSpeech(g.state)?.emotion, 'thanks');

    // Advance through initial thanks speech until closed and past recovery guard.
    dismissSpeech(g, () => {
      assert.equal(g.journey.flags.includes(MAPLE_SUGAR_FLAG), true);
      assert.equal(coat.present(g.state), true);
    });

    // Repeat talking to 偷糖小狐狸 across 3 full dialogue cycles.
    for (let round = 0; round < 3; round++) {
      assert.equal(g.state.context?.id, 'trade');
      button(g, 'interact');
      const line = keeperSpeech(g.state);
      assert.notEqual(line, null);
      assert.equal(line?.name, '偷糖小狐狸');
      assert.equal(line?.emotion, 'chat');
      assert(g.message.includes('换物下一站：风灯岛。'));
      assert.equal(g.journey.tradeStep, 4, '重复对话绝不能再次推进 tradeStep');
      assert.equal(
        g.journey.flags.filter((f) => f === MAPLE_SUGAR_FLAG).length,
        1,
        'sugar:red-maple 标记必须唯一且持续保留',
      );
      assert.deepEqual(
        tradeBagItems(g).map((x) => ({ name: x.name, count: x.count })),
        [{ name: TRADES[3], count: 1 }],
        '踩扁的砖红纸风车绝不能重复发放或丢失',
      );
      assert.equal(coat.present(g.state), true);
      assert.equal(coat.root.visible, true);
      assert.equal(surfaceAt(ID, MAZE_SUGAR_POINT, g.journey.flags), 'sugar');

      dismissSpeech(g, () => assert.equal(coat.present(g.state), true));
    }
  } finally {
    coat.dispose();
    g.dispose();
  }
});
