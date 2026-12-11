import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics } from '../src/game/physics.ts';
import { ORDINARY_CUT } from '../src/game/ordinary-geometry.ts';
import { readReceipt } from '../src/game/pickup-receipt.ts';
import { siteChime } from '../src/fx/puzzle-chimes.ts';
import { completesChimePhrase } from '../src/fx/solved-chimes.ts';
import { siteOf } from '../src/islands/world.ts';
import { chimeBody } from '../src/islands/world-data/chime-layout.ts';
import { purpleCofferFrame } from '../src/scene/purpleCofferPaper.ts';
import { button, goSite, input, route } from './route-tools.ts';

await readyPhysics();
const island = 'purple-bell';
const cofferSave = JSON.parse(fs.readFileSync(new URL('./fixtures/earned-purple-bridge-before-coffer.json', import.meta.url), 'utf8'));
const vestSave = JSON.parse(fs.readFileSync(new URL('./fixtures/earned-purple-west-vestibule.json', import.meta.url), 'utf8'));
const highBladeStation = { x: 40.68, z: -79.75 };
const cases = [
  { order: [3, 2, 1], stages: [0, 0, 1], notes: ['chime_dissonant', 'chime_dissonant', 'chime_low'] },
  { order: [1, 3, 2], stages: [1, 0, 0], notes: ['chime_low', 'chime_dissonant', 'chime_dissonant'] },
] as const;

for (const { order, stages, notes, mixed } of [
  ...cases.map(c => ({ ...c, mixed: false })),
  { ...cases[0], mixed: true },
]) {
  test(`T-CHK-074 · ${mixed ? 'blade/E/E' : 'E'} ${order.join('→')}: genuine wrong strikes cannot loosen or pay the coffer`, () => {
    const g = new CampaignGame('low');
    const wait = (n: number) => { for (let i = 0; i < n; i++) g.step(input()); };
    try {
      assert.ok(g.load(mixed ? vestSave : cofferSave));
      g.start();
      assert.equal(g.journey.island, island);
      assert.equal(g.journey.puzzles[island] ?? 0, 0);
      assert.equal(g.journey.keys.length, mixed ? 2 : 3);
      const purse = g.journey.crystals;
      const keys = [...g.journey.keys];
      const flags = [...g.journey.flags];
      const assertNoPayout = () => {
        assert.equal(g.journey.crystals, purse);
        assert.deepEqual(g.journey.keys, keys);
        assert.deepEqual(g.journey.flags, flags);
        assert.ok(!g.state.events.some(e => e.kind === 'chest-rope' || e.kind === 'pickup'));
        assert.equal(readReceipt(g.state), null);
        assert.equal(purpleCofferFrame(g.state).angle, 0);
        assert.equal(purpleCofferFrame(g.state).cordVisible, true);
      };
      for (let i = 0; i < order.length; i++) {
        const n = order[i];
        const p = siteOf(island, 'puzzle', n)!;
        let action: number | undefined;
        const blade = mixed && i === 0;
        if (blade) { route(g, highBladeStation, .055); wait(8); }
        else goSite(g, 'puzzle', n);
        const before = g.state.events.at(-1)?.id ?? 0;
        if (!blade) button(g, 'interact');
        else {
          const q = chimeBody(p, n), h = g.state.hero;
          const yaw = Math.atan2(q.x - h.x, q.z - h.z);
          g.step(input({ x: Math.sin(yaw), z: Math.cos(yaw), edges: new Set(['attack']) }));
          action = h.actionId;
          wait(ORDINARY_CUT.activeFirst + 19);
        }
        const strikes = g.state.events.filter(e => e.id > before && e.kind === 'chime-strike');
        assert.equal(strikes.length, 1);
        const event = strikes[0];
        assert.equal(event.source, 'hero');
        assert.equal(event.targetId, 'puzzle-' + n);
        assert.equal(event.bladeActionId, action);
        if (action !== undefined) assert.ok(Number.isFinite(event.bladeContactAge) && event.bladeHilt);
        assert.equal(siteChime(event), notes[i]);
        assert.equal(event.chimeResult, notes[i] === 'chime_low' ? 'progress' : 'reset');
        assert.equal(completesChimePhrase(event), false);
        // A low following genuine resets is the legal start of a new phrase.
        assert.equal(g.journey.puzzles[island], stages[i]);
        assertNoPayout();
      }
      if (!mixed) {
        const chest = siteOf(island, 'chest')!;
        route(g, { x: chest.x - .47, z: chest.z - .41 }, .094);
        wait(7);
        assert.equal(g.state.context?.id, 'chest');
        assert.equal(g.state.context?.label, '查看纸匣');
        button(g, 'interact');
        assertNoPayout();
        if (order[0] === 3) {
          // The locked coffer did not consume the fresh low: a real middle
          // is now legal, but still cannot loosen the box without a high.
          goSite(g, 'puzzle', 2);
          const before = g.state.events.at(-1)?.id ?? 0;
          button(g, 'interact');
          const next = g.state.events.filter(e => e.id > before && e.kind === 'chime-strike');
          assert.equal(next.length, 1);
          assert.equal(next[0].targetId, 'puzzle-2');
          assert.equal(siteChime(next[0]), 'chime_mid');
          assert.equal(g.journey.puzzles[island], 2);
          assertNoPayout();
        }
      }
    } finally {
      g.dispose();
    }
  });
}
