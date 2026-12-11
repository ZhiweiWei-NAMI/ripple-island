import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics, surfaceHeight } from '../src/game/physics.ts';
import { WORLD, type GameState } from '../src/game/contract.ts';
import { ARCHIPELAGO, dist, groundHeight, siteOf, type WorldPoint as P } from '../src/islands/world.ts';
import type { IslandId } from '../src/islands/contract.ts';
import { WalkNotes, objective, type Goal } from '../src/presentation/quest.ts';
import { chartPath, guideBeads, prepareGuide, spaceFor } from '../src/presentation/quest-path.ts';
import {
  GUIDE_HALO_CONVERGE_DISTANCE,
  evaluateGuideHalo,
  guideBeadConvergenceScale,
  guideGoalKey,
  guideTargetSurfaceY,
} from '../src/presentation/quest-halo.ts';
import { button, goSite, input } from './route-tools.ts';

await readyPhysics();

const TRAIL_N = 18;

function computeBeadsForGoal(s: GameState, g: Goal): P[] {
  const env = spaceFor(s, g);
  if (!env || !g.target) return [];
  const step = g.region === 'sea' ? 1.2 : 0.69;
  const path = chartPath(s.hero, g.target, (g.reach || 0.8) * 0.84, env);
  if (!path.length) return [];
  const line = prepareGuide(path, env, step);
  return guideBeads(line, s.hero, step, TRAIL_N, env);
}

test('T-CHK-035-1: 1.5m threshold convergence, ground-height hugging on NPC/mechanisms, and reduced-motion stillness', () => {
  const g = new CampaignGame('low');
  g.start();
  try {
    const s = g.state;
    const notes = new WalkNotes();
    notes.observe(s);

    // 1) Target NPC on morning-moss (阿壳 trade stall)
    const npcGoal = objective(s, 'keys', notes, 'main')!;
    assert.equal(npcGoal.id, 'morning-moss:trade');
    assert.ok(npcGoal.target);

    // Walk toward NPC until trail reaches within 1.5m
    const beadsNear = computeBeadsForGoal(s, npcGoal);
    assert.ok(beadsNear.length > 0, 'expected ground beads leading to NPC');
    const tailDist = dist(beadsNear[beadsNear.length - 1], npcGoal.target);
    assert.ok(
      tailDist <= GUIDE_HALO_CONVERGE_DISTANCE,
      `expected morning-moss dock->trade trail tail (${tailDist.toFixed(3)}m) within 1.5m`,
    );

    const haloNormalA = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'morning-moss',
      goal: npcGoal,
      hero: s.hero,
      beads: beadsNear,
      elapsedSec: 0.2,
      reducedMotion: false,
    });
    const haloNormalB = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'morning-moss',
      goal: npcGoal,
      hero: s.hero,
      beads: beadsNear,
      elapsedSec: 0.85,
      reducedMotion: false,
    });

    assert.equal(haloNormalA.visible, true);
    assert.equal(haloNormalA.converged, true);
    assert.equal(haloNormalA.reason, 'converged-trail');
    assert.deepEqual(haloNormalA.target, { x: npcGoal.target.x, z: npcGoal.target.z });
    assert.ok(haloNormalA.tailDistance <= GUIDE_HALO_CONVERGE_DISTANCE);

    // Ground-height hugging: flush above terrain, no floating, no clipping
    const expectedY = groundHeight('morning-moss', npcGoal.target);
    assert.equal(haloNormalA.surfaceY, expectedY);
    assert.ok(haloNormalA.footingY > expectedY + 0.02 && haloNormalA.footingY < expectedY + 0.05);
    assert.ok(haloNormalA.auraY > haloNormalA.footingY && haloNormalA.ringY > haloNormalA.auraY);
    assert.ok(haloNormalA.ringY <= expectedY + 0.05);

    // Breathing animation changes smoothly over time when reducedMotion === false
    assert.notEqual(haloNormalA.innerRadius, haloNormalB.innerRadius);
    assert.notEqual(haloNormalA.innerOpacity, haloNormalB.innerOpacity);
    assert.notEqual(haloNormalA.rotationY, haloNormalB.rotationY);
    assert.ok(haloNormalA.innerOpacity >= 0.60 && haloNormalA.innerOpacity <= 0.86);
    assert.ok(haloNormalA.outerOpacity >= 0.22 && haloNormalA.outerOpacity <= 0.40);

    // Reduced-motion mode: completely steady soft halo across time
    const reducedT1 = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'morning-moss',
      goal: npcGoal,
      hero: s.hero,
      beads: beadsNear,
      elapsedSec: 0.1,
      reducedMotion: true,
    });
    const reducedT2 = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'morning-moss',
      goal: npcGoal,
      hero: s.hero,
      beads: beadsNear,
      elapsedSec: 3.7,
      reducedMotion: true,
    });
    assert.equal(reducedT1.visible, true);
    assert.equal(reducedT1.reducedMotion, true);
    assert.equal(reducedT1.rotationY, 0);
    assert.equal(reducedT2.rotationY, 0);
    assert.equal(reducedT1.breath, 0.5);
    assert.equal(reducedT2.breath, 0.5);
    assert.equal(reducedT1.innerRadius, reducedT2.innerRadius);
    assert.equal(reducedT1.outerRadius, reducedT2.outerRadius);
    assert.equal(reducedT1.innerOpacity, reducedT2.innerOpacity);
    assert.equal(reducedT1.outerOpacity, reducedT2.outerOpacity);

    // Standing right beside the NPC (heroDist <= 1.5m, beads = []): halo remains stably visible
    goSite(g, 'trade');
    assert.ok(dist(s.hero, npcGoal.target) <= GUIDE_HALO_CONVERGE_DISTANCE);
    const haloAtFeet = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'morning-moss',
      goal: npcGoal,
      hero: s.hero,
      beads: [],
      elapsedSec: 1.0,
      reducedMotion: false,
    });
    assert.equal(haloAtFeet.visible, true);
    assert.equal(haloAtFeet.converged, true);
    assert.equal(haloAtFeet.reason, 'converged-hero');

    // 2) Elevated NPC & mechanism surfaces across islands + arena reward pedestal
    const elevatedTargets: Array<{ region: 'land' | 'arena'; island: IslandId; id: string; target: P; reach: number }> = [
      { region: 'land', island: 'red-maple', id: 'trade:3:give:red-maple', target: siteOf('red-maple', 'trade')!, reach: 0.98 },
      { region: 'land', island: 'purple-bell', id: 'side:puzzle:purple-bell:1', target: ARCHIPELAGO['purple-bell'].sites.find((q) => q.kind === 'puzzle' && q.order === 1)!, reach: 0.91 },
      { region: 'land', island: 'wind-lantern', id: 'wind-lantern:updraft', target: siteOf('wind-lantern', 'updraft')!, reach: 1.15 },
      { region: 'arena', island: 'morning-moss', id: 'claim:morning-moss', target: WORLD.arena.reward, reach: 1.05 },
    ];
    for (const item of elevatedTargets) {
      const goal: Goal = {
        id: item.id,
        title: item.id,
        instruction: '',
        target: item.target,
        reach: item.reach,
        region: item.region,
        island: item.island,
      };
      const tailAt1m: P = { x: item.target.x + 0.9, z: item.target.z };
      const halo = evaluateGuideHalo({
        active: true,
        region: item.region,
        island: item.island,
        goal,
        hero: { x: item.target.x + 3.0, z: item.target.z },
        beads: [tailAt1m],
        elapsedSec: 0.5,
        reducedMotion: false,
      });
      const expectedSurface =
        item.region === 'arena'
          ? surfaceHeight('arena', item.target)
          : groundHeight(item.island, item.target);
      assert.equal(halo.visible, true, `${item.id} should converge`);
      assert.equal(halo.surfaceY, expectedSurface);
      assert.equal(guideTargetSurfaceY(item.region, item.island, item.target), expectedSurface);
      assert.ok(halo.ringY > expectedSurface + 0.025 && halo.ringY < expectedSurface + 0.05);
    }

    // 3) Bead convergence taper only inside 1.5m when halo is visible
    const target: P = { x: 10, z: -5 };
    assert.equal(guideBeadConvergenceScale({ x: 12.0, z: -5 }, target, true), 1);
    assert.equal(guideBeadConvergenceScale({ x: 11.5, z: -5 }, target, true), 1);
    assert.equal(guideBeadConvergenceScale({ x: 10.2, z: -5 }, target, false), 1);
    const midScale = guideBeadConvergenceScale({ x: 10.75, z: -5 }, target, true);
    const coreScale = guideBeadConvergenceScale({ x: 10.0, z: -5 }, target, true);
    assert.ok(midScale < 1 && midScale > coreScale && coreScale >= 0.55);
  } finally {
    g.dispose();
  }
});

test('T-CHK-035-2: target completion and objective switch immediately clear old halo and migrate to new target', () => {
  const g = new CampaignGame('low');
  g.start();
  try {
    const s = g.state;
    const notes = new WalkNotes();
    const wait = (n: number) => {
      while (n--) g.step(input());
    };

    // Walk to 阿壳 and confirm halo is active on morning-moss:trade
    notes.observe(s);
    const goal1 = objective(s, 'keys', notes, 'main')!;
    assert.equal(goal1.id, 'morning-moss:trade');
    goSite(g, 'trade');
    const halo1 = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'morning-moss',
      goal: goal1,
      hero: s.hero,
      beads: computeBeadsForGoal(s, goal1),
      elapsedSec: 0.4,
      reducedMotion: false,
    });
    assert.equal(halo1.visible, true);
    assert.equal(halo1.goalId, 'morning-moss:trade');
    const prevKey = guideGoalKey(goal1);

    // Complete dialogue/exchange with 阿壳 -> objective advances to next stage
    for (let k = 0; k < 8 && g.journey.tradeStep === 0; k++) {
      button(g, 'interact');
      wait(3);
    }
    assert.ok(g.journey.tradeStep >= 1, 'expected tradeStep to advance after talking to 阿壳');
    notes.observe(s);
    const goal2 = objective(s, 'keys', notes, 'main')!;
    assert.notEqual(goal2.id, goal1.id, 'objective must advance to next target after interaction');
    assert.ok(goal2.target);

    const beads2 = computeBeadsForGoal(s, goal2);
    const halo2 = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'morning-moss',
      goal: goal2,
      hero: s.hero,
      beads: beads2,
      elapsedSec: 0.45,
      reducedMotion: false,
      prevGoalKey: prevKey,
    });
    assert.equal(halo2.switched, true, 'must flag immediate target switch');
    assert.notEqual(halo2.goalKey, prevKey);
    if (halo2.visible) {
      assert.deepEqual(halo2.target, { x: goal2.target.x, z: goal2.target.z });
      assert.notDeepEqual(halo2.target, { x: goal1.target!.x, z: goal1.target!.z });
    }

    // Mechanism sequence migration: purple-bell chime 1 -> chime 2 -> chest
    const bellSites = ARCHIPELAGO['purple-bell'].sites;
    const chime1 = bellSites.find((q) => q.kind === 'puzzle' && q.order === 1)!;
    const chime2 = bellSites.find((q) => q.kind === 'puzzle' && q.order === 2)!;
    const chest = siteOf('purple-bell', 'chest')!;

    const mGoal1: Goal = { id: 'side:puzzle:purple-bell:1', title: '1', instruction: '', target: chime1, reach: chime1.reach, region: 'land', island: 'purple-bell' };
    const mGoal2: Goal = { id: 'side:puzzle:purple-bell:2', title: '2', instruction: '', target: chime2, reach: chime2.reach, region: 'land', island: 'purple-bell' };
    const mGoalChest: Goal = { id: 'side:purple-bell:chest', title: 'chest', instruction: '', target: chest, reach: chest.reach, region: 'land', island: 'purple-bell' };

    const hChime1 = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'purple-bell',
      goal: mGoal1,
      hero: chime1,
      beads: [],
      elapsedSec: 0.5,
      reducedMotion: false,
    });
    assert.equal(hChime1.visible, true);
    assert.equal(hChime1.goalId, mGoal1.id);

    // Immediately upon switching to chime 2 while beads are still far (>1.5m), old halo vanishes
    const farBeadTowardChime2: P = { x: chime2.x + 3.2, z: chime2.z };
    const hSwitchFar = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'purple-bell',
      goal: mGoal2,
      hero: chime1,
      beads: [farBeadTowardChime2],
      elapsedSec: 0.52,
      reducedMotion: false,
      prevGoalKey: hChime1.goalKey,
    });
    assert.equal(hSwitchFar.switched, true);
    assert.equal(hSwitchFar.visible, false);
    assert.equal(hSwitchFar.reason, 'far');

    // Once trail reaches <= 1.5m of chime 2, halo appears at chime 2's feet, then migrates to chest
    const hChime2 = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'purple-bell',
      goal: mGoal2,
      hero: { x: chime2.x + 2.5, z: chime2.z },
      beads: [{ x: chime2.x + 1.1, z: chime2.z }],
      elapsedSec: 0.8,
      reducedMotion: false,
      prevGoalKey: hChime1.goalKey,
    });
    assert.equal(hChime2.visible, true);
    assert.equal(hChime2.goalId, mGoal2.id);
    assert.deepEqual(hChime2.target, { x: chime2.x, z: chime2.z });

    const hChest = evaluateGuideHalo({
      active: true,
      region: 'land',
      island: 'purple-bell',
      goal: mGoalChest,
      hero: { x: chest.x + 2.0, z: chest.z },
      beads: [{ x: chest.x + 0.8, z: chest.z }],
      elapsedSec: 1.0,
      reducedMotion: false,
      prevGoalKey: hChime2.goalKey,
    });
    assert.equal(hChest.switched, true);
    assert.equal(hChest.visible, true);
    assert.equal(hChest.goalId, mGoalChest.id);
    assert.equal(hChest.surfaceY, groundHeight('purple-bell', chest));
  } finally {
    g.dispose();
  }
});

test('T-CHK-035-3: negative guard — intermediate nodes > 1.5m from target never spawn premature halos', () => {
  const target = siteOf('purple-bell', 'boss')!;
  const goal: Goal = {
    id: 'purple-bell:boss',
    title: '去挑战古钟兽',
    instruction: '',
    target,
    reach: target.reach,
    region: 'land',
    island: 'purple-bell',
  };

  // Exact boundary check around 1.5m
  const justOutside = evaluateGuideHalo({
    active: true,
    region: 'land',
    island: 'purple-bell',
    goal,
    hero: { x: target.x + 5.0, z: target.z },
    beads: [{ x: target.x + 3.0, z: target.z }, { x: target.x + 1.501, z: target.z }],
    elapsedSec: 0.5,
    reducedMotion: false,
  });
  assert.equal(justOutside.visible, false);
  assert.equal(justOutside.converged, false);
  assert.equal(justOutside.reason, 'far');

  const exactAtThreshold = evaluateGuideHalo({
    active: true,
    region: 'land',
    island: 'purple-bell',
    goal,
    hero: { x: target.x + 5.0, z: target.z },
    beads: [{ x: target.x + 3.0, z: target.z }, { x: target.x + 1.5, z: target.z }],
    elapsedSec: 0.5,
    reducedMotion: false,
  });
  assert.equal(exactAtThreshold.visible, true);
  assert.equal(exactAtThreshold.converged, true);
  assert.equal(exactAtThreshold.reason, 'converged-trail');

  // Real long-distance path on purple-bell: dock -> boss (> 15m away, 18 beads stop far short of boss)
  const dock = ARCHIPELAGO['purple-bell'].dock.land;
  const fakeState = {
    hero: { ...dock },
    journey: { region: 'land', island: 'purple-bell', flags: [] },
  } as unknown as GameState;
  const longBeads = computeBeadsForGoal(fakeState, goal);
  assert.equal(longBeads.length, TRAIL_N, 'long path should saturate the 18-bead horizon');
  const tailDist = dist(longBeads[longBeads.length - 1], target);
  assert.ok(tailDist > 5.0, `expected long-path tail distance (${tailDist.toFixed(2)}m) >> 1.5m`);

  const farHalo = evaluateGuideHalo({
    active: true,
    region: 'land',
    island: 'purple-bell',
    goal,
    hero: dock,
    beads: longBeads,
    elapsedSec: 1.2,
    reducedMotion: false,
  });
  assert.equal(farHalo.visible, false);
  assert.equal(farHalo.converged, false);
  assert.equal(farHalo.reason, 'far');

  // Empty bead list while hero is > 1.5m away must also stay hidden
  const emptyFar = evaluateGuideHalo({
    active: true,
    region: 'land',
    island: 'purple-bell',
    goal,
    hero: { x: target.x + 1.55, z: target.z },
    beads: [],
    elapsedSec: 1.2,
    reducedMotion: false,
  });
  assert.equal(emptyFar.visible, false);
  assert.equal(emptyFar.reason, 'far');
});

test('T-CHK-035-4: negative guard — guide disabled, missing target, combat, or region mismatch render zero residual halo', () => {
  const target = siteOf('morning-moss', 'trade')!;
  const validGoal: Goal = {
    id: 'morning-moss:trade',
    title: '去码头找阿壳',
    instruction: '',
    target,
    reach: target.reach,
    region: 'land',
    island: 'morning-moss',
  };

  // Guide toggled off (active = false), even while standing right on top of the NPC
  const disabled = evaluateGuideHalo({
    active: false,
    region: 'land',
    island: 'morning-moss',
    goal: validGoal,
    hero: target,
    beads: [target],
    elapsedSec: 1.0,
    reducedMotion: false,
    prevGoalKey: guideGoalKey(validGoal),
  });
  assert.equal(disabled.visible, false);
  assert.equal(disabled.converged, false);
  assert.equal(disabled.innerOpacity, 0);
  assert.equal(disabled.outerOpacity, 0);
  assert.equal(disabled.reason, 'inactive');

  // No active goal
  const noGoal = evaluateGuideHalo({
    active: true,
    region: 'land',
    island: 'morning-moss',
    goal: null,
    hero: target,
    beads: [target],
    elapsedSec: 1.0,
    reducedMotion: false,
  });
  assert.equal(noGoal.visible, false);
  assert.equal(noGoal.reason, 'inactive');

  // Goal without target (e.g. 'done' or 'choose-postcard')
  const doneGoal: Goal = { id: 'done', title: '灯塔已亮', instruction: '' };
  const noTarget = evaluateGuideHalo({
    active: true,
    region: 'land',
    island: 'morning-moss',
    goal: doneGoal,
    hero: target,
    beads: [target],
    elapsedSec: 1.0,
    reducedMotion: false,
  });
  assert.equal(noTarget.visible, false);
  assert.equal(noTarget.reason, 'inactive');

  // Combat goal must never render a target halo
  const combatGoal: Goal = { ...validGoal, id: 'boss-fight:morning-moss', combat: true };
  const inCombat = evaluateGuideHalo({
    active: true,
    region: 'land',
    island: 'morning-moss',
    goal: combatGoal,
    hero: target,
    beads: [target],
    elapsedSec: 1.0,
    reducedMotion: false,
  });
  assert.equal(inCombat.visible, false);
  assert.equal(inCombat.reason, 'inactive');

  // Region mismatch (e.g., sea goal while on land)
  const regionMismatch = evaluateGuideHalo({
    active: true,
    region: 'land',
    island: 'morning-moss',
    goal: { ...validGoal, region: 'sea' },
    hero: target,
    beads: [target],
    elapsedSec: 1.0,
    reducedMotion: false,
  });
  assert.equal(regionMismatch.visible, false);
  assert.equal(regionMismatch.reason, 'inactive');

  // Verify QuestTrail.tsx wires the halo group, reduced-motion check, and convergence helpers
  const trailSrc = readFileSync(new URL('../src/presentation/QuestTrail.tsx', import.meta.url), 'utf8');
  assert.match(trailSrc, /evaluateGuideHalo/);
  assert.match(trailSrc, /guideBeadConvergenceScale/);
  assert.match(trailSrc, /quest\.path\.target-halo/);
  assert.match(trailSrc, /prefers-reduced-motion:\s*reduce/);
});
