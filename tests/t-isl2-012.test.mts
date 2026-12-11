import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { CampaignGame } from '../src/game/campaign.ts';
import { DT, type Cmd } from '../src/game/simulation.ts';
import { RULE, WORLD } from '../src/game/contract.ts';
import { readyPhysics, len } from '../src/game/physics.ts';
import {
  BUBBLE_SHELL,
  BUBBLE_SHELL_ID,
  bubbleHitsHero,
  bubbleShellWarning,
} from '../src/game/bubble-shell.ts';
import { displayFieldCast } from '../src/actors/fieldContactCast.ts';
import { createBubbleClamActor } from '../src/islands/moon-shell/actors/bubble-clam/BubbleClamRig.ts';
import { createSkillInk } from '../src/fx/skill-ink.ts';
import { button, input } from './route-tools.ts';

await readyPhysics();

const BASE_BOOK = JSON.parse(
  readFileSync(new URL('./fixtures/ordinary-combo-replays.json', import.meta.url), 'utf8'),
).two.book;

function makeBook(opts: { tide: boolean }) {
  const book = structuredClone(BASE_BOOK);
  book.journey.equipment.armor = 0;
  book.journey.assist = false;
  book.journey.tone = 'wind';
  if (opts.tide) {
    book.journey.keys = ['morning-moss', 'moon-shell'];
    book.journey.clears = ['morning-moss', 'moon-shell'];
    book.journey.skills = ['wind', 'tide'];
  } else {
    book.journey.keys = ['morning-moss'];
    book.journey.clears = ['morning-moss'];
    book.journey.skills = ['wind'];
  }
  return book;
}

function enterMoonField(opts: { tide: boolean }) {
  const g = new CampaignGame('low');
  assert.ok(g.load(makeBook(opts)), 'diary load must succeed');
  g.start();
  assert.equal(g.state.context?.id, 'skirmish');
  button(g, 'interact');
  assert.equal(g.journey.island, 'moon-shell');
  assert.equal(g.journey.region, 'arena');
  assert.equal(g.journey.encounter, 'field');
  assert.equal(g.state.boss?.id, BUBBLE_SHELL_ID);
  return g;
}

test('T-ISL2-012 [正例1]: 泡泡贝吐泡前贝壳张开蓄力 0.6s（36 帧）并亮起水泡预警，随后发射实体泡泡', (t) => {
  const g = enterMoonField({ tide: true });
  const clamActor = createBubbleClamActor(BUBBLE_SHELL_ID);
  try {
    const s = g.state,
      b = s.boss!;
    let warnCount = 0;
    let firstWarn = -1;
    let lastWarn = -1;
    let prevProgress = 0;
    let prevRadius = 0;
    let maxTelegraph = 0;
    let chargeClipSeen = false;
    let lastWarnPos: { x: number; y: number; z: number; radius: number } | null = null;
    let spawnTick = -1;
    let spawnShot: { id: number; x: number; y: number; z: number; radius: number; speed: number } | null = null;

    for (let i = 1; i <= 160; i++) {
      g.step(input({ x: i <= 40 ? 1 : 0 }));
      clamActor.update(s, b);
      const w = bubbleShellWarning(s, b);
      const q = g.journey.projectiles.find((p) => p.source === BUBBLE_SHELL_ID && p.kind === 'bubble');

      if (w) {
        warnCount++;
        if (firstWarn < 0) firstWarn = i;
        lastWarn = i;
        assert.equal(w.durationSec, 0.6);
        assert.ok(w.progress >= prevProgress, 'warning progress must be monotonic');
        assert.ok(w.radius >= prevRadius, 'warning bubble radius must swell monotonically');
        prevProgress = w.progress;
        prevRadius = w.radius;
        lastWarnPos = { x: w.x, y: w.y, z: w.z, radius: w.radius };
        assert.equal(q, undefined, 'no bubble projectile may spawn while charging');

        // Verify field contact cast is in windup/telegraph AND BubbleClamRig opens shell in 'charge' clip
        const castMotion = displayFieldCast(s, b).world.userData.motion;
        assert.equal(castMotion.look, BUBBLE_SHELL_ID);
        assert.equal(castMotion.phase, 'windup');
        assert.equal(castMotion.sourceClip, 'telegraph');

        const rigMotion = clamActor.world.userData.motion;
        assert.equal(rigMotion.clip, 'charge');
        assert.ok(rigMotion.telegraph > 0, 'shell telegraph glow must be lit during charge');
        chargeClipSeen = true;
        maxTelegraph = Math.max(maxTelegraph, rigMotion.telegraph);
      }

      if (q && spawnTick < 0) {
        spawnTick = i;
        assert.equal(w, undefined, 'warning must clear once bubble is fired');
        spawnShot = {
          id: q.id,
          x: q.x,
          y: q.y,
          z: q.z,
          radius: q.radius,
          speed: Math.hypot(q.vx, q.vz),
        };
      }
    }

    assert.equal(warnCount, BUBBLE_SHELL.chargeTicks, 'charge warning must span exact 36 ticks (0.6s)');
    assert.ok(Math.abs(warnCount * DT - 0.6) < 1e-9, 'charge duration must be exact 0.6s');
    assert.ok(chargeClipSeen && maxTelegraph > 0.5);
    assert.ok(lastWarnPos && spawnShot);
    assert.ok(Math.abs(lastWarnPos.radius - BUBBLE_SHELL.radius) < 1e-9, 'final warning bubble radius matches projectile radius');
    assert.equal(spawnShot.radius, BUBBLE_SHELL.radius);
    assert.ok(Math.abs(spawnShot.speed - BUBBLE_SHELL.speed) < 1e-6);
    assert.ok(spawnTick > lastWarn && spawnTick - lastWarn <= 2);

    t.diagnostic(
      JSON.stringify({
        warnCount,
        chargeSec: +(warnCount * DT).toFixed(3),
        firstWarn,
        lastWarn,
        spawnTick,
        maxTelegraph: +maxTelegraph.toFixed(3),
        spawnShot,
      }),
    );
  } finally {
    clamActor.dispose();
    g.dispose();
  }
});

test('T-ISL2-012 [正例2]: 泡泡飞行轨迹与渲染/碰撞体严密吻合，直击造成基础伤害 11', (t) => {
  const g = enterMoonField({ tide: false });
  const { liveShot } = createSkillInk(() => {});
  const camX = new Vector3(1, 0, 0),
    camY = new Vector3(0, 1, 0),
    camN = new Vector3(0, 0, 1);
  try {
    const s = g.state,
      h = s.hero;
    let prevPos: { x: number; z: number; vx: number; vz: number } | null = null;
    let maxStepDrift = 0;
    let maxRenderRadiusDrift = 0;
    let hpBeforeHit = 0;
    let hitTick = -1;
    let hitDist = Infinity;

    for (let i = 1; i <= 210; i++) {
      const preQ = g.journey.projectiles.find((p) => p.source === BUBBLE_SHELL_ID && p.kind === 'bubble');
      if (preQ) hpBeforeHit = h.hp;

      g.step(input({ x: i <= 40 ? 1 : 0 }));
      const q = g.journey.projectiles.find((p) => p.source === BUBBLE_SHELL_ID && p.kind === 'bubble');
      if (q) {
        if (prevPos) {
          const drift = Math.hypot(
            q.x - (prevPos.x + prevPos.vx * DT),
            q.z - (prevPos.z + prevPos.vz * DT),
          );
          maxStepDrift = Math.max(maxStepDrift, drift);
        }
        prevPos = { x: q.x, z: q.z, vx: q.vx, vz: q.vz };

        // Verify live ink bubble renderer outer billboard radius matches q.radius 1:1
        let maxR = 0;
        const sink = {
          quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3) {
            for (const v of [a, b, c, d]) {
              maxR = Math.max(maxR, Math.hypot(v.x - q.x, v.y - q.y, v.z - q.z));
            }
          },
          tri() {},
        };
        liveShot(sink as any, q, camX, camY, camN, false, false);
        maxRenderRadiusDrift = Math.max(maxRenderRadiusDrift, Math.abs(maxR - q.radius));

        // Must not trigger hit while outside combined collision radius
        assert.ok(!bubbleHitsHero(h, q), 'live surviving bubble must still be outside hero collision radius');
      }

      const hurt = s.events.find(
        (e) => e.tick === s.tick && e.kind === 'hurt' && e.sourceId === BUBBLE_SHELL_ID,
      );
      if (hurt && hitTick < 0) {
        hitTick = i;
        assert.ok(prevPos, 'bubble must have been in flight before impact');
        const impactPos = { x: prevPos.x + prevPos.vx * DT, z: prevPos.z + prevPos.vz * DT };
        hitDist = len(h, impactPos);
        assert.ok(
          hitDist <= WORLD.metrics.heroRadius + BUBBLE_SHELL.radius + 1e-6,
          `impact distance ${hitDist} must be within heroRadius + bubbleRadius (${WORLD.metrics.heroRadius + BUBBLE_SHELL.radius})`,
        );
        assert.deepEqual(hurt.health, {
          owner: 'hero',
          before: hpBeforeHit,
          after: hpBeforeHit - BUBBLE_SHELL.baseDamage,
        });
      }
    }

    assert.ok(hitTick > 0, 'standing hero in trajectory must be struck by bubble');
    assert.ok(maxStepDrift < 1e-9, `trajectory integration drift too high: ${maxStepDrift}`);
    assert.ok(maxRenderRadiusDrift < 1e-6, `render-to-collider drift too high: ${maxRenderRadiusDrift}`);

    t.diagnostic(
      JSON.stringify({
        hitTick,
        baseDamage: BUBBLE_SHELL.baseDamage,
        hitDist: +hitDist.toFixed(4),
        combinedRadius: +(WORLD.metrics.heroRadius + BUBBLE_SHELL.radius).toFixed(4),
        maxStepDrift,
        maxRenderRadiusDrift,
      }),
    );
  } finally {
    g.dispose();
  }
});

test('T-ISL2-012 [正例3]: 主角翻滚无敌帧可完整躲开泡泡弹幕且不受伤害', (t) => {
  const g = enterMoonField({ tide: false });
  try {
    const s = g.state,
      h = s.hero;
    let dodgeTick = -1;
    let hpBeforeDodge = 0;
    let whiffTick = -1;
    let iframeAtWhiff = -1;
    let hurtByBubble = false;

    for (let i = 1; i <= 210; i++) {
      // Standing hit occurs at tick 187; rolling at tick 180 puts contact squarely in i-frames (3..12)
      const shouldDodge = i === 180;
      if (shouldDodge) {
        dodgeTick = i;
        hpBeforeDodge = h.hp;
      }
      g.step(
        input(
          i <= 40
            ? { x: 1 }
            : shouldDodge
              ? { x: 1, heldDodge: true, edges: new Set<Cmd>(['dodge']) }
              : {},
        ),
      );
      if (
        s.events.some(
          (e) => e.tick === s.tick && e.kind === 'whiff' && e.sourceId === BUBBLE_SHELL_ID,
        )
      ) {
        whiffTick = i;
        iframeAtWhiff = h.phaseT;
        assert.equal(h.phase, 'dodge');
        assert.ok(
          h.phaseT >= RULE.iframeFirst && h.phaseT <= RULE.iframeLast,
          `evade must happen inside roll i-frames (${RULE.iframeFirst}..${RULE.iframeLast}), got ${h.phaseT}`,
        );
      }
      if (
        s.events.some(
          (e) => e.tick === s.tick && e.kind === 'hurt' && e.sourceId === BUBBLE_SHELL_ID,
        )
      ) {
        hurtByBubble = true;
      }
    }

    assert.ok(dodgeTick > 0, 'roll must trigger on bubble approach');
    assert.ok(whiffTick > 0, 'roll i-frame whiff event must fire on bubble pass-through');
    assert.equal(hurtByBubble, false, 'hero must take zero bubble damage during roll i-frames');
    assert.equal(h.hp, hpBeforeDodge, 'hero HP must remain intact after roll evade');
    assert.equal(
      g.journey.projectiles.filter((p) => p.source === BUBBLE_SHELL_ID).length,
      0,
      'evaded bubble must be cleared',
    );

    t.diagnostic(JSON.stringify({ dodgeTick, whiffTick, iframeAtWhiff, hpBeforeDodge, hpAfter: h.hp }));
  } finally {
    g.dispose();
  }
});

test('T-ISL2-012 [正例4]: 习得潮盾后在完美弹反窗口内反弹泡泡回击泡泡贝造成 2× 双倍伤害（22）', (t) => {
  const g = enterMoonField({ tide: true });
  try {
    const s = g.state,
      h = s.hero,
      b = s.boss!;
    const bossHpStart = b.hp;
    let guardStart = -1;
    let hpAtGuard = 0;
    let parryTick = -1;
    let reflectTick = -1;
    let reflectContactTick = -1;
    let reflectedId = -1;
    let bossStaggered = false;
    let reflectDamageDealt = 0;

    for (let i = 1; i <= 230; i++) {
      const q = g.journey.projectiles.find(
        (p) => p.source === BUBBLE_SHELL_ID && p.kind === 'bubble' && !p.reflected,
      );
      const triggerGuard =
        guardStart < 0 &&
        !!q &&
        len(h, q) <= WORLD.metrics.heroRadius + q.radius + 0.14;
      if (triggerGuard) {
        guardStart = i;
        hpAtGuard = h.hp;
        reflectedId = q.id;
      }
      const heldGuard = guardStart > 0 && i >= guardStart && i < guardStart + 14;
      g.step(
        input(
          i <= 40
            ? { x: 1 }
            : {
                heldGuard,
                edges: triggerGuard ? new Set<Cmd>(['guard']) : new Set<Cmd>(),
              },
        ),
      );

      for (const e of s.events) {
        if (e.tick !== s.tick) continue;
        if (e.kind === 'tide-parry' && e.sourceId === BUBBLE_SHELL_ID) {
          parryTick = i;
          assert.equal(e.targetId, BUBBLE_SHELL_ID);
          assert.ok(h.phaseT < RULE.parry, `parry must occur inside window < ${RULE.parry}`);
        }
        if (e.kind === 'reflect' && e.sourceId === BUBBLE_SHELL_ID) {
          reflectTick = i;
          assert.equal(e.targetId, BUBBLE_SHELL_ID);
          const refQ = g.journey.projectiles.find((p) => p.id === reflectedId);
          assert.ok(refQ && refQ.reflected, 'same physical bubble must flip to reflected');
          assert.ok(Math.abs(Math.hypot(refQ.vx, refQ.vz) - BUBBLE_SHELL.reflectSpeed) < 1e-6);
        }
        if (e.kind === 'reflect-contact' && e.targetId === BUBBLE_SHELL_ID) {
          reflectContactTick = i;
          assert.equal(e.sourceId, BUBBLE_SHELL_ID);
          assert.ok(e.health);
          reflectDamageDealt = e.health.before - e.health.after;
          assert.equal(reflectDamageDealt, BUBBLE_SHELL.baseDamage * 2, 'reflected bubble must deal exact 2× baseDamage (22)');
          assert.deepEqual(e.health, {
            owner: BUBBLE_SHELL_ID,
            before: bossHpStart,
            after: bossHpStart - BUBBLE_SHELL.reflectDamage,
          });
          if (b.phase === 'hurt') bossStaggered = true;
        }
      }
    }

    assert.ok(parryTick > 0 && reflectTick === parryTick, 'tide-parry and reflect must fire together');
    assert.ok(reflectContactTick > reflectTick, 'reflected bubble must travel back and strike bubble-shell');
    assert.equal(reflectDamageDealt, 22);
    assert.equal(b.hp, bossHpStart - 22);
    assert.equal(h.hp, hpAtGuard, 'perfect parry must leave hero unharmed');
    assert.ok(bossStaggered, 'reflected bubble impact must stagger bubble-shell');

    t.diagnostic(
      JSON.stringify({
        guardStart,
        parryTick,
        reflectContactTick,
        baseDamage: BUBBLE_SHELL.baseDamage,
        reflectDamageDealt,
        bossHpBefore: bossHpStart,
        bossHpAfter: b.hp,
      }),
    );
  } finally {
    g.dispose();
  }
});

test('T-ISL2-012 [反例1]: 未习得潮盾时在弹反窗口按下举盾键无法触发完美弹反回击', (t) => {
  const g = enterMoonField({ tide: false });
  try {
    const s = g.state,
      h = s.hero,
      b = s.boss!;
    assert.ok(!g.journey.skills.includes('tide'));
    const bossHpStart = b.hp;
    let guardPressTick = -1;
    let hurtTick = -1;
    let hpBeforeHit = 0;

    for (let i = 1; i <= 220; i++) {
      const q = g.journey.projectiles.find((p) => p.source === BUBBLE_SHELL_ID && p.kind === 'bubble');
      const triggerGuard =
        guardPressTick < 0 &&
        !!q &&
        len(h, q) <= WORLD.metrics.heroRadius + q.radius + 0.14;
      if (triggerGuard) {
        guardPressTick = i;
        hpBeforeHit = h.hp;
      }
      const heldGuard = guardPressTick > 0 && i >= guardPressTick && i < guardPressTick + 14;
      g.step(
        input(
          i <= 40
            ? { x: 1 }
            : {
                heldGuard,
                edges: triggerGuard ? new Set<Cmd>(['guard']) : new Set<Cmd>(),
              },
        ),
      );
      if (
        s.events.some(
          (e) => e.tick === s.tick && e.kind === 'hurt' && e.sourceId === BUBBLE_SHELL_ID,
        )
      ) {
        hurtTick = i;
      }
    }

    assert.ok(guardPressTick > 0);
    assert.ok(hurtTick > 0, 'without Tide Shield, pressing guard cannot parry or reflect incoming bubble');
    assert.equal(h.hp, hpBeforeHit - BUBBLE_SHELL.baseDamage);
    assert.equal(s.events.filter((e) => e.kind === 'tide-parry').length, 0);
    assert.equal(s.events.filter((e) => e.kind === 'reflect').length, 0);
    assert.equal(s.events.filter((e) => e.kind === 'reflect-contact').length, 0);
    assert.equal(b.hp, bossHpStart, 'bubble-shell must take 0 damage when Tide Shield is not learned');

    t.diagnostic(JSON.stringify({ guardPressTick, hurtTick, heroHp: h.hp, bossHp: b.hp }));
  } finally {
    g.dispose();
  }
});

test('T-ISL2-012 [反例2]: 已习得潮盾但提前举盾超出弹反窗口，只触发普通格挡而非 2× 回击', (t) => {
  const g = enterMoonField({ tide: true });
  try {
    const s = g.state,
      h = s.hero,
      b = s.boss!;
    assert.ok(g.journey.skills.includes('tide'));
    const bossHpStart = b.hp;
    const guardStart = 174; // 13 ticks before bubble arrival at 187 -> phaseT = 13 >= RULE.parry (9)
    let blockedTick = -1;
    let guardPhaseTAtBlock = -1;

    for (let i = 1; i <= 220; i++) {
      const heldGuard = i >= guardStart && i < guardStart + 25;
      g.step(
        input(
          i <= 40
            ? { x: 1 }
            : {
                heldGuard,
                edges: i === guardStart ? new Set<Cmd>(['guard']) : new Set<Cmd>(),
              },
        ),
      );
      if (s.events.some((e) => e.tick === s.tick && e.kind === 'block')) {
        blockedTick = i;
        guardPhaseTAtBlock = h.phaseT;
      }
    }

    assert.ok(blockedTick > 0, 'early-held guard outside parry window must block');
    assert.ok(
      guardPhaseTAtBlock >= RULE.parry,
      `guard phaseT (${guardPhaseTAtBlock}) must be >= RULE.parry (${RULE.parry})`,
    );
    assert.equal(s.events.filter((e) => e.kind === 'tide-parry').length, 0);
    assert.equal(s.events.filter((e) => e.kind === 'reflect').length, 0);
    assert.equal(s.events.filter((e) => e.kind === 'reflect-contact').length, 0);
    assert.equal(b.hp, bossHpStart, 'bubble-shell must take 0 damage outside parry window');

    t.diagnostic(JSON.stringify({ guardStart, blockedTick, guardPhaseTAtBlock, parryLimit: RULE.parry }));
  } finally {
    g.dispose();
  }
});

test('T-ISL2-012 [反例3]: 侧移至泡泡轨迹与碰撞半径之外时不误伤', (t) => {
  const g = enterMoonField({ tide: false });
  try {
    const s = g.state,
      h = s.hero;
    let sawBubble = false;
    let minClearance = Infinity;
    let hpAtSpawn = 0;

    for (let i = 1; i <= 220; i++) {
      // Walk into arena briefly, then sidestep well north (-z) out of the bubble's path
      const move = i <= 40 ? { x: 1 } : i >= 115 && i <= 155 ? { z: -1 } : {};
      g.step(input(move));
      const q = g.journey.projectiles.find((p) => p.source === BUBBLE_SHELL_ID && p.kind === 'bubble');
      if (q) {
        if (!sawBubble) {
          sawBubble = true;
          hpAtSpawn = h.hp;
        }
        const d = len(h, q);
        minClearance = Math.min(minClearance, d);
        assert.ok(!bubbleHitsHero(h, q), 'sidestepped hero must stay outside collision radius');
      }
    }

    assert.ok(sawBubble, 'bubble must be fired during test');
    assert.ok(
      minClearance > WORLD.metrics.heroRadius + BUBBLE_SHELL.radius,
      `minClearance ${minClearance} must exceed combined radius ${WORLD.metrics.heroRadius + BUBBLE_SHELL.radius}`,
    );
    assert.equal(
      s.events.filter((e) => e.kind === 'hurt' && e.sourceId === BUBBLE_SHELL_ID).length,
      0,
      'no bubble hurt event may fire outside trajectory',
    );
    assert.equal(h.hp, hpAtSpawn, 'hero HP must remain completely unchanged');

    t.diagnostic(
      JSON.stringify({
        minClearance: +minClearance.toFixed(4),
        combinedRadius: +(WORLD.metrics.heroRadius + BUBBLE_SHELL.radius).toFixed(4),
        hpAtSpawn,
        hpAfter: h.hp,
      }),
    );
  } finally {
    g.dispose();
  }
});
