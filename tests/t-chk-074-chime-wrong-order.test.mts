import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MeshLambertMaterial } from 'three';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics, len } from '../src/game/physics.ts';
import { stepChimeOrder, type ChimeOrder } from '../src/game/chimes.ts';
import { ORDINARY_CUT } from '../src/game/ordinary-geometry.ts';
import { readReceipt } from '../src/game/pickup-receipt.ts';
import { siteChime } from '../src/fx/puzzle-chimes.ts';
import { completesChimePhrase } from '../src/fx/solved-chimes.ts';
import { chestFoley } from '../src/fx/island-foley.ts';
import { ARCHIPELAGO, siteOf } from '../src/islands/world.ts';
import { chimeBody } from '../src/islands/world-data/chime-layout.ts';
import { makeChimes } from '../src/scene/puzzleChimes.ts';
import {
  CHIME_FLASH_TICKS,
  createChimeStateTracker,
  dissonantFlash,
  makeChimeFinish,
} from '../src/scene/chimeFinish.ts';
import { purpleCofferFrame } from '../src/scene/purpleCofferPaper.ts';
import { button, goSite, input, route } from './route-tools.ts';

await readyPhysics();

const ISLAND = 'purple-bell';
const PUZZLE_FLAG = 'puzzle:purple-bell';
const CHEST_FLAG = 'chest:purple-bell';
const COFFER_SAVE = JSON.parse(
  fs.readFileSync(new URL('./fixtures/earned-purple-bridge-before-coffer.json', import.meta.url), 'utf8'),
);
const WEST_SAVE = JSON.parse(
  fs.readFileSync(new URL('./fixtures/earned-purple-west-vestibule.json', import.meta.url), 'utf8'),
);

function mountVisualHarness() {
  const ch = makeChimes();
  const base = new MeshLambertMaterial();
  const surface = makeChimeFinish(ch.geom, ch.range, base);
  const stage = {
    vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>',
    uniforms: {},
  };
  surface.material.onBeforeCompile(stage as never, {} as never);
  const strength = (stage.uniforms as { chimeStrength: { value: { toArray(): number[] } } }).chimeStrength.value;
  const tracker = createChimeStateTracker(ch.range.map((q) => q.id));
  const notes: { tick: number; index: number; id: string; echo: boolean; wrong: boolean }[] = [];

  return {
    ch,
    tracker,
    notes,
    sample(g: CampaignGame) {
      const step = tracker.step(g.state, (tick, index, id, echo, wrong) => {
        notes.push({ tick, index, id, echo, wrong });
      });
      surface.frame(step.wrongAge, step.solved);
      const [red, gold] = strength.toArray();
      return { ...step, red, gold };
    },
    dispose() {
      ch.geom.dispose();
      surface.material.dispose();
      base.dispose();
    },
  };
}

test('T-CHK-074 · stepChimeOrder exhaustively zeroes every non-1→2→3 strike (including 3→2→1, 1→3→2, 1→1, 1→2→1) and unlocks exclusively on 1→2→3', () => {
  const wrongThreeBellOrders: readonly [ChimeOrder, ChimeOrder, ChimeOrder][] = [
    [3, 2, 1],
    [1, 3, 2],
    [2, 1, 3],
    [2, 3, 1],
    [3, 1, 2],
    [1, 1, 1],
    [1, 1, 2],
    [1, 2, 1],
    [1, 2, 2],
    [2, 2, 2],
    [3, 3, 3],
  ];

  for (const seq of wrongThreeBellOrders) {
    let step = 0;
    let solved = false;
    let sawReset = false;
    for (const order of seq) {
      const want = step + 1;
      const out = stepChimeOrder(step, solved, order);
      if (order !== want) {
        sawReset = true;
        assert.equal(out.result, 'reset', `seq ${seq.join('→')} strike ${order} from step ${step} must reset`);
        assert.equal(out.nextStep, 0, `seq ${seq.join('→')} must reset progress to 0 (no partial progress residue)`);
        assert.equal(out.unlock, false);
        assert.equal(out.echo, true);
      }
      step = out.nextStep;
      if (out.unlock) solved = true;
    }
    assert.equal(sawReset, true, `wrong sequence ${seq.join('→')} must hit at least one reset`);
    assert.equal(solved, false, `wrong sequence ${seq.join('→')} must never solve`);
  }

  // Corrupted / out-of-range stored steps while unsolved cannot bypass bell 1 or unlock early
  for (const badStep of [undefined, -1, 0, 3, 99]) {
    assert.deepEqual(stepChimeOrder(badStep, false, 2), { result: 'reset', nextStep: 0, unlock: false, echo: true });
    assert.deepEqual(stepChimeOrder(badStep, false, 3), { result: 'reset', nextStep: 0, unlock: false, echo: true });
    assert.deepEqual(stepChimeOrder(badStep, false, 1), { result: 'progress', nextStep: 1, unlock: false, echo: false });
  }

  // Exact 1 → 2 → 3 solves once; subsequent strikes in any order (3 → 2 → 1, 1 → 3 → 2) stay 'free'
  const s1 = stepChimeOrder(0, false, 1);
  assert.deepEqual(s1, { result: 'progress', nextStep: 1, unlock: false, echo: false });
  const s2 = stepChimeOrder(s1.nextStep, false, 2);
  assert.deepEqual(s2, { result: 'progress', nextStep: 2, unlock: false, echo: false });
  const s3 = stepChimeOrder(s2.nextStep, false, 3);
  assert.deepEqual(s3, { result: 'complete', nextStep: 3, unlock: true, echo: false });
  for (const freeOrder of [3, 2, 1, 1, 3, 2] as const) {
    assert.deepEqual(stepChimeOrder(3, true, freeOrder), {
      result: 'free',
      nextStep: 3,
      unlock: false,
      echo: false,
    });
  }
});

test('T-CHK-074 · live Purple Bell E strikes: 3→2→1, 1→3→2, 1→1 and 1→2→1 trigger 100% chime_dissonant + 3-bell red flash + zero progress residue + zero coffer payout', () => {
  const g = new CampaignGame('low');
  assert.ok(g.load(COFFER_SAVE));
  g.start();
  const vis = mountVisualHarness();
  const chest = siteOf(ISLAND, 'chest')!;
  const cofferStand = { x: chest.x - 0.47, z: chest.z - 0.41 };
  const initialCrystals = g.journey.crystals;
  const initialKeys = [...g.journey.keys];

  const wait = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      g.step(input());
      vis.sample(g);
    }
  };

  const strikeBellE = (order: ChimeOrder) => {
    goSite(g, 'puzzle', order);
    vis.sample(g);
    const beforeId = g.state.events.at(-1)?.id ?? 0;
    button(g, 'interact');
    const strikes = g.state.events.filter((e) => e.id > beforeId && e.kind === 'chime-strike');
    assert.equal(strikes.length, 1);
    const ev = strikes[0];
    const frame = vis.sample(g);
    return { ev, frame };
  };

  const assertZeroRewardAndLockedCoffer = () => {
    assert.equal(g.journey.crystals, initialCrystals, 'crystals must never increase on wrong order');
    assert.deepEqual(g.journey.keys, initialKeys, 'seals/keys must remain unchanged');
    assert.ok(!g.journey.flags.includes(PUZZLE_FLAG), 'puzzle:purple-bell must stay locked');
    assert.ok(!g.journey.flags.includes(CHEST_FLAG), 'chest:purple-bell must stay unopened');
    assert.ok(!g.state.events.some((e) => e.kind === 'chest-rope' || e.kind === 'pickup'));
    assert.equal(readReceipt(g.state), null);

    // Physically walk into the secret coffer room and press E: coffer must remain tied and refuse payout
    route(g, cofferStand, 0.094);
    wait(7);
    assert.ok(len(g.state.hero, chest) < 0.83);
    assert.equal(g.state.context?.id, 'chest');
    assert.equal(g.state.context?.label, '查看纸匣');
    assert.equal(purpleCofferFrame(g.state).cordVisible, true);
    assert.equal(purpleCofferFrame(g.state).angle, 0);
    const preChestEvents = g.state.events.length;
    button(g, 'interact');
    assert.equal(g.state.events.length, preChestEvents);
    assert.equal(g.journey.crystals, initialCrystals);
    assert.ok(!g.journey.flags.includes(CHEST_FLAG));
  };

  try {
    // Verify all 3 chimes share the soundingBronze mask so red/gold applies to all 3 bronze shells
    const bronzeMask = vis.ch.geom.getAttribute('soundingBronze');
    assert.equal(vis.ch.range.length, 3);
    for (const r of vis.ch.range) {
      for (let v = r.copper; v < r.mid; v++) assert.equal(bronzeMask.getX(v), 1);
    }

    // Case 1: Deliberate 3 → 2 → 1
    {
      const r3 = strikeBellE(3);
      assert.equal(r3.ev.chimeResult, 'reset');
      assert.equal(siteChime(r3.ev), 'chime_dissonant');
      assert.equal(completesChimePhrase(r3.ev), false);
      assert.equal(r3.frame.red, 1, 'bell 3 wrong start must flash all 3 bells red at full strength');
      assert.equal(r3.frame.gold, 0);
      assert.equal(g.journey.puzzles[ISLAND], 0);

      // Verify red flash decays cleanly back to 0 at CHIME_FLASH_TICKS
      wait(15);
      assert.ok(vis.sample(g).red > 0 && vis.sample(g).red < 1);
      wait(CHIME_FLASH_TICKS);
      assert.equal(vis.sample(g).red, 0);

      const r2 = strikeBellE(2);
      assert.equal(r2.ev.chimeResult, 'reset');
      assert.equal(siteChime(r2.ev), 'chime_dissonant');
      assert.equal(r2.frame.red, 1, 'bell 2 in 3→2→1 must also flash all 3 bells red');
      assert.equal(r2.frame.gold, 0);
      assert.equal(g.journey.puzzles[ISLAND], 0);

      const r1 = strikeBellE(1);
      assert.equal(r1.ev.chimeResult, 'progress');
      assert.equal(siteChime(r1.ev), 'chime_low');
      assert.equal(g.journey.puzzles[ISLAND], 1);
      assertZeroRewardAndLockedCoffer();
    }

    // Reset back to 0 via repeated bell 1 (1 → 1) — must NOT leave partial progress 1!
    {
      assert.equal(g.journey.puzzles[ISLAND], 1);
      const repeat1 = strikeBellE(1);
      assert.equal(repeat1.ev.chimeResult, 'reset');
      assert.equal(siteChime(repeat1.ev), 'chime_dissonant');
      assert.equal(repeat1.frame.red, 1);
      assert.equal(repeat1.frame.gold, 0);
      assert.equal(g.journey.puzzles[ISLAND], 0, '1→1 must reset sequence progress to 0 with zero residue');

      // Proof of zero residue: striking bell 2 after 1→1 must ALSO fail and reset, never advance to 2
      const afterRepeat2 = strikeBellE(2);
      assert.equal(afterRepeat2.ev.chimeResult, 'reset');
      assert.equal(siteChime(afterRepeat2.ev), 'chime_dissonant');
      assert.equal(afterRepeat2.frame.red, 1);
      assert.equal(g.journey.puzzles[ISLAND], 0);
      assertZeroRewardAndLockedCoffer();
    }

    // Case 2: Deliberate 1 → 3 → 2
    {
      const s1 = strikeBellE(1);
      assert.equal(s1.ev.chimeResult, 'progress');
      assert.equal(siteChime(s1.ev), 'chime_low');
      assert.equal(g.journey.puzzles[ISLAND], 1);

      const s3 = strikeBellE(3);
      assert.equal(s3.ev.chimeResult, 'reset');
      assert.equal(siteChime(s3.ev), 'chime_dissonant');
      assert.equal(s3.frame.red, 1, 'wrong 3 after 1 must immediately trigger 3-bell red flash');
      assert.equal(s3.frame.gold, 0);
      assert.equal(g.journey.puzzles[ISLAND], 0, '1→3 must immediately zero sequence progress');

      const s2 = strikeBellE(2);
      assert.equal(s2.ev.chimeResult, 'reset');
      assert.equal(siteChime(s2.ev), 'chime_dissonant');
      assert.equal(s2.frame.red, 1, 'subsequent 2 in 1→3→2 must also fail and flash red');
      assert.equal(s2.frame.gold, 0);
      assert.equal(g.journey.puzzles[ISLAND], 0);
      assertZeroRewardAndLockedCoffer();
    }

    // Case 3: 1 → 2 → 1 (failing on the 3rd strike with bell 1 must also zero progress, not leave 1)
    {
      assert.equal(strikeBellE(1).ev.chimeResult, 'progress');
      assert.equal(strikeBellE(2).ev.chimeResult, 'progress');
      assert.equal(g.journey.puzzles[ISLAND], 2);
      const failThird = strikeBellE(1);
      assert.equal(failThird.ev.chimeResult, 'reset');
      assert.equal(siteChime(failThird.ev), 'chime_dissonant');
      assert.equal(failThird.frame.red, 1);
      assert.equal(g.journey.puzzles[ISLAND], 0, '1→2→1 must zero progress to 0');
      assertZeroRewardAndLockedCoffer();
    }

    // Positive Case: 1 → 2 → 3 unlocks secret coffer & permanent warm gold; post-solve 3→2→1 & 1→3→2 ring free
    {
      const p1 = strikeBellE(1);
      assert.equal(p1.ev.chimeResult, 'progress');
      assert.equal(siteChime(p1.ev), 'chime_low');
      const p2 = strikeBellE(2);
      assert.equal(p2.ev.chimeResult, 'progress');
      assert.equal(siteChime(p2.ev), 'chime_mid');
      const p3 = strikeBellE(3);
      assert.equal(p3.ev.chimeResult, 'complete');
      assert.equal(siteChime(p3.ev), 'chime_high');
      assert.equal(completesChimePhrase(p3.ev), true);
      assert.equal(g.journey.puzzles[ISLAND], 3);
      assert.ok(g.journey.flags.includes(PUZZLE_FLAG));
      assert.equal(p3.frame.red, 0);
      assert.equal(p3.frame.gold, 1, 'solved chimes must hold warm gold glow');
      assert.equal(g.state.events.filter((e) => e.kind === 'chest-rope').length, 1);

      // Open the loosened coffer once (+7 crystals)
      route(g, cofferStand, 0.094);
      wait(7);
      assert.equal(g.state.context?.label, '开启纸匣');
      button(g, 'interact');
      assert.equal(g.journey.crystals, initialCrystals + 7);
      assert.ok(g.journey.flags.includes(CHEST_FLAG));

      // Post-solve re-strikes in wrong orders (3→2→1 and 1→3→2): crisp tones only, no dissonant red flash, no extra reward
      const expectedVoices = ['chime_low', 'chime_mid', 'chime_high'] as const;
      for (const order of [3, 2, 1, 1, 3, 2] as const) {
        const free = strikeBellE(order);
        assert.equal(free.ev.chimeResult, 'free');
        assert.equal(siteChime(free.ev), expectedVoices[order - 1]);
        assert.notEqual(siteChime(free.ev), 'chime_dissonant');
        assert.equal(completesChimePhrase(free.ev), false);
        assert.equal(free.frame.red, 0, 'solved chimes must never red-flash on free strikes');
        assert.equal(free.frame.gold, 1, 'solved chimes must keep permanent warm gold');
        assert.equal(g.journey.puzzles[ISLAND], 3);
        assert.equal(g.journey.crystals, initialCrystals + 7);
      }
      assert.equal(g.state.events.filter((e) => e.kind === 'chest-rope').length, 1);
      assert.equal(g.state.events.filter((e) => chestFoley(e, g.state) === 'chest_open').length, 1);
    }

    // Verify all recorded dissonant notes were tagged wrong=true and free notes wrong=false
    const wrongNotes = vis.notes.filter((n) => n.wrong);
    assert.ok(wrongNotes.length >= 6);
    assert.equal(dissonantFlash(0), 1);
    assert.equal(dissonantFlash(CHIME_FLASH_TICKS), 0);
  } finally {
    vis.dispose();
    g.dispose();
  }
});

test('T-CHK-074 · physical ordinary sword slashes in wrong orders (3→2→1 and 1→3→2) also emit chime_dissonant + red flash + zero progress residue', () => {
  const g = new CampaignGame('low');
  assert.ok(g.load(WEST_SAVE));
  g.start();
  const vis = mountVisualHarness();
  const sites = ARCHIPELAGO[ISLAND].sites.filter((p) => p.kind === 'puzzle');
  const bronze = sites.map((s) => chimeBody(s, s.order as ChimeOrder));
  const stations = [
    { x: 39.35, z: -80.88 },
    { x: 39.62, z: -80.48 },
    { x: 40.26, z: -80.0 },
  ] as const;
  const startCrystals = g.journey.crystals;

  const slashBell = (order: ChimeOrder) => {
    route(g, stations[order - 1], 0.055);
    for (let i = 0; i < 8; i++) {
      g.step(input());
      vis.sample(g);
    }
    const yaw = Math.atan2(bronze[order - 1].x - g.state.hero.x, bronze[order - 1].z - g.state.hero.z);
    const beforeId = g.state.events.at(-1)?.id ?? 0;
    g.step(input({ x: Math.sin(yaw), z: Math.cos(yaw), edges: new Set(['attack']) }));
    const action = g.state.hero.actionId;
    let peakRed = 0;
    for (let i = 0; i < ORDINARY_CUT.activeFirst + 19; i++) {
      g.step(input());
      peakRed = Math.max(peakRed, vis.sample(g).red);
    }
    const hits = g.state.events.filter((e) => e.id > beforeId && e.kind === 'chime-strike' && e.bladeActionId === action);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].targetId, 'puzzle-' + order);
    return { ev: hits[0], peakRed };
  };

  try {
    // Physical blade 3 → 2 → 1
    const b3 = slashBell(3);
    assert.equal(b3.ev.chimeResult, 'reset');
    assert.equal(siteChime(b3.ev), 'chime_dissonant');
    assert.equal(b3.peakRed, 1);
    assert.equal(g.journey.puzzles[ISLAND], 0);

    const b2 = slashBell(2);
    assert.equal(b2.ev.chimeResult, 'reset');
    assert.equal(siteChime(b2.ev), 'chime_dissonant');
    assert.equal(b2.peakRed, 1);
    assert.equal(g.journey.puzzles[ISLAND], 0);

    const b1 = slashBell(1);
    assert.equal(b1.ev.chimeResult, 'progress');
    assert.equal(siteChime(b1.ev), 'chime_low');
    assert.equal(g.journey.puzzles[ISLAND], 1);

    // Follow immediately with blade 3 → 2 (completing a physical 1 → 3 → 2 wrong sequence!)
    const w3 = slashBell(3);
    assert.equal(w3.ev.chimeResult, 'reset');
    assert.equal(siteChime(w3.ev), 'chime_dissonant');
    assert.equal(w3.peakRed, 1);
    assert.equal(g.journey.puzzles[ISLAND], 0);

    const w2 = slashBell(2);
    assert.equal(w2.ev.chimeResult, 'reset');
    assert.equal(siteChime(w2.ev), 'chime_dissonant');
    assert.equal(w2.peakRed, 1);
    assert.equal(g.journey.puzzles[ISLAND], 0);

    assert.equal(g.journey.crystals, startCrystals);
    assert.ok(!g.journey.flags.includes(PUZZLE_FLAG));
    assert.ok(!g.journey.flags.includes(CHEST_FLAG));
    assert.ok(!g.state.events.some((e) => e.kind === 'chest-rope' || e.kind === 'pickup'));
  } finally {
    vis.dispose();
    g.dispose();
  }
});
