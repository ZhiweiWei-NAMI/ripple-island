import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHIPELAGO,
  TRADE_NPC_CLEARANCE_RADIUS,
  dist,
  siteOf,
  surfaceAt,
  walkable,
} from '../src/islands/world.ts';
import { keeperApproach, keeperSpeech, keeperStand, TALKERS } from '../src/game/npc-dialogue.ts';
import { OUTER, type OuterId } from '../src/game/campaign-types.ts';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics } from '../src/game/physics.ts';
import { button, goSite, route } from './route-tools.ts';
import type { GameState } from '../src/game/types.ts';

await readyPhysics();

const HERO_RADIUS = 0.32;

function mockLandState(id: OuterId, x: number, z: number): GameState {
  return {
    hero: { x, z },
    journey: { island: id, region: 'land', flags: [] },
  } as unknown as GameState;
}

/** Longest contiguous angular span (in degrees) where predicate holds on [-180, 180) sampled every stepDeg. */
function longestContiguousArcDeg(
  stepDeg: number,
  predicate: (deg: number) => boolean,
): { spanDeg: number; includesFrontZero: boolean } {
  const n = Math.round(360 / stepDeg);
  const ok = Array.from({ length: n }, (_, i) => {
    const deg = -180 + i * stepDeg;
    return { deg, pass: predicate(deg) };
  });
  let bestSpan = 0;
  let bestIncludesZero = false;
  for (let start = 0; start < n; start++) {
    if (!ok[start]!.pass) continue;
    let len = 0;
    let hasZero = false;
    while (len < n && ok[(start + len) % n]!.pass) {
      if (Math.abs(ok[(start + len) % n]!.deg) < 1e-6) hasZero = true;
      len++;
    }
    const span = len * stepDeg;
    if (span > bestSpan || (span === bestSpan && hasZero && !bestIncludesZero)) {
      bestSpan = span;
      bestIncludesZero = hasZero;
    }
  }
  return { spanDeg: bestSpan, includesFrontZero: bestIncludesZero };
}

test('T-EDG-003 正例 1：五岛全部 5 位换物 NPC 均保留 >= 1.2m 无障碍交互半径且正前方可顺畅触发对话', () => {
  assert.equal(OUTER.length, 5);
  assert.ok(TRADE_NPC_CLEARANCE_RADIUS >= 1.2);

  for (const id of OUTER) {
    const site = siteOf(id, 'trade');
    assert.ok(site, `${id} 必须存在换物 NPC 站点`);
    assert.ok(
      site.reach >= TRADE_NPC_CLEARANCE_RADIUS,
      `${id} (${TALKERS[id].name}) 交互半径 reach=${site.reach} 必须 >= ${TRADE_NPC_CLEARANCE_RADIUS}m`,
    );

    // 正前方 0° (+Z) 从近到 1.2m 边界全程可站立且 keeperApproach 返回 true
    for (const r of [0.35, 0.6, 0.9, 1.15, TRADE_NPC_CLEARANCE_RADIUS]) {
      const pt = { x: site.x, z: site.z + r };
      assert.ok(
        walkable(id, pt, HERO_RADIUS, []),
        `${id} (${site.label}) 正前方 r=${r}m 处 (${pt.x.toFixed(2)}, ${pt.z.toFixed(2)}) 必须无障碍可站立`,
      );
      assert.ok(
        keeperApproach(mockLandState(id, pt.x, pt.z), id, site),
        `${id} (${site.label}) 正前方 r=${r}m 处必须可触发 keeperApproach 对话判定`,
      );
    }

    // 在 r = 1.2m 圆周上，必须存在包含正前方 0°、宽度 >= 120° 的连续无障碍可达交互扇区
    const arc = longestContiguousArcDeg(5, (deg) => {
      const rad = (deg * Math.PI) / 180;
      const pt = {
        x: site.x + Math.sin(rad) * TRADE_NPC_CLEARANCE_RADIUS,
        z: site.z + Math.cos(rad) * TRADE_NPC_CLEARANCE_RADIUS,
      };
      return (
        walkable(id, pt, HERO_RADIUS, []) &&
        keeperApproach(mockLandState(id, pt.x, pt.z), id, site)
      );
    });
    assert.ok(
      arc.includesFrontZero && arc.spanDeg >= 120,
      `${id} (${site.label}) 在 r=${TRADE_NPC_CLEARANCE_RADIUS}m 处需包含正前方且连续无障碍交互扇区 >= 120°，实际 span=${arc.spanDeg}°, includesFrontZero=${arc.includesFrontZero}`,
    );

    // NPC 站立点本身有效（不越界）且紫钟岛码头木栈表面属性未被破坏
    const stand = keeperStand(id, site);
    assert.ok(Number.isFinite(stand.x + stand.z));
    const dock = ARCHIPELAGO[id].dock.land;
    assert.equal(surfaceAt(id, dock, []), 'timber', `${id} 码头木栈材质应保持 timber`);
  }
});

test('T-EDG-003 正例 2：五岛摊位装饰及环境碰撞体均不侵入正面 1.2m 交互区，实机 1.15m 正前方可稳定对话', () => {
  for (const id of OUTER) {
    const island = ARCHIPELAGO[id];
    const site = siteOf(id, 'trade')!;

    // 检查所有碰撞体：没有任何碰撞体落在正面半圆 (dz >= 0) 的 1.2m + 玩家半径 范围内
    for (const c of island.colliders) {
      const dz = c.z - site.z;
      const d = dist(c, site);
      if (dz >= 0) {
        assert.ok(
          d - c.r >= TRADE_NPC_CLEARANCE_RADIUS + HERO_RADIUS,
          `${id} 存在正面碰撞体侵入 1.2m 交互区: dx=${(c.x - site.x).toFixed(3)}, dz=${dz.toFixed(3)}, edge=${(d - c.r).toFixed(3)}`,
        );
      }
    }

    // 确认摊位自身的 7 个支撑柱/柜台碰撞体全部严格位于服务线后侧 (dz <= -0.25)
    const stallColliders = island.colliders.filter(
      (c) => dist(c, site) <= 1.2 && c.z < site.z,
    );
    assert.ok(
      stallColliders.length >= 7,
      `${id} 应保留摊位后侧防穿模碰撞体（实际 ${stallColliders.length} 个）`,
    );
    for (const c of stallColliders) {
      const frontEdgeZ = c.z + c.r;
      assert.ok(
        frontEdgeZ <= site.z - 0.25,
        `${id} 摊位碰撞体前沿 z=${frontEdgeZ.toFixed(3)} 距服务点过近（site.z=${site.z.toFixed(3)}）`,
      );
    }
  }

  // 实机 CampaignGame 端到端验证：主角走到晨苔岛阿壳摊位正前方 1.15m 处，可直接触发交互对话
  const g = new CampaignGame('low');
  g.start();
  try {
    const p = goSite(g, 'trade');
    route(g, { x: p.x, z: p.z + 1.15 }, 0.04);
    const actualDist = dist(g.state.hero, p);
    assert.ok(actualDist >= 1.1 && actualDist <= p.reach, `期望位于 1.1~${p.reach}m，实际 ${actualDist.toFixed(3)}m`);
    assert.equal(g.state.context?.id, 'trade', '正前方 1.15m 处应激活换物交互提示');
    button(g, 'interact');
    const speech = keeperSpeech(g.state);
    assert.ok(speech, '正前方 1.15m 处按 E 应成功打开阿壳对话气泡');
    assert.equal(speech.name, TALKERS['morning-moss'].name);
  } finally {
    g.dispose();
  }
});

test('T-EDG-003 负例 1：防穿模与防穿柜台对话保护保持有效（不可穿透柜台/立柱，摊后不可触发对话）', () => {
  for (const id of OUTER) {
    const site = siteOf(id, 'trade')!;

    // 摊位柜台中心与前排左右立柱均不可穿模进入
    const solidSpots = [
      { label: 'counter-center', x: site.x - 0.2, z: site.z - 0.461 },
      { label: 'front-left-post', x: site.x - 0.676, z: site.z - 0.3095 },
      { label: 'front-right-post', x: site.x + 0.276, z: site.z - 0.3095 },
    ];
    for (const spot of solidSpots) {
      assert.equal(
        walkable(id, spot, HERO_RADIUS, []),
        false,
        `${id} 摊位实体 ${spot.label} 必须保持不可穿模`,
      );
    }

    // 站在摊位正后方（虽距 site 约 0.97m < 1.2m，但视线/路径被柜台阻挡），绝不可隔柜台触发对话
    const behindCounter = { x: site.x - 0.2, z: site.z - 0.95 };
    assert.ok(dist(behindCounter, site) < site.reach);
    assert.equal(
      keeperApproach(mockLandState(id, behindCounter.x, behindCounter.z), id, site),
      false,
      `${id} 站在摊位柜台正后方绝不可隔柜台触发 keeperApproach`,
    );
  }
});

test('T-EDG-003 负例 2：超出交互半径不误触发对话', () => {
  for (const id of OUTER) {
    const site = siteOf(id, 'trade')!;
    for (const extra of [0.15, 0.6]) {
      const farPt = { x: site.x, z: site.z + site.reach + extra };
      assert.equal(
        keeperApproach(mockLandState(id, farPt.x, farPt.z), id, site),
        false,
        `${id} 超出交互半径 +${extra}m 时 keeperApproach 必须返回 false`,
      );
    }
  }

  // 实机 CampaignGame 验证：晨苔岛阿壳摊位正前方 1.45m（超出 1.2m 半径）不激活 trade 提示且按 E 不触发对话
  const g = new CampaignGame('low');
  g.start();
  try {
    const p = goSite(g, 'trade');
    route(g, { x: p.x, z: p.z + p.reach + 0.25 }, 0.04);
    assert.ok(dist(g.state.hero, p) > p.reach);
    assert.notEqual(g.state.context?.id, 'trade', '超出交互半径后不应激活换物提示');
    button(g, 'interact');
    assert.equal(keeperSpeech(g.state), null, '超出交互半径后按 E 不应误触发对话气泡');
  } finally {
    g.dispose();
  }
});
