import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {CampaignGame} from '../src/game/campaign.ts';
import {keeperGlyphCount, keeperSpeech} from '../src/game/npc-dialogue.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {button, goSite} from './route-tools.ts';

await readyPhysics();

// Opening compositing contract for the CSS actually used by this paper.
// This checks source, not a claim about anti-aliasing, sea rendering or DOM coordinates.
function entrance(appearance: string, speaker: string) {
  const normal = appearance.split('@media(prefers-reduced-motion:no-preference)')
    .find(block => block.includes('@keyframes npc-page-in'));
  assert.ok(normal?.match(/\.ri-npc-card\s*\{animation:npc-page-in\b/));
  const first = normal.match(/@keyframes npc-page-in\s*\{\s*from\s*\{[^}]*?opacity\s*:\s*(var\([^)]*\)|[\d.]+)/)?.[1];
  assert.ok(first, 'normal motion uses an explicit start paint');
  const variable = first.match(/^var\((--[\w-]+)\s*,\s*([\d.]+)\)$/);
  if (!variable) return Number(first);
  const rule = normal.split('}').find(part =>
    part.includes(`.ri-npc-talk.ri-npc-cloud[data-speaker="${speaker}"] .ri-npc-card{`));
  return Number(rule?.match(new RegExp(`${variable[1]}\\s*:\\s*([\\d.]+)`))?.[1] ?? variable[2]);
}

function over(rgb: readonly number[], backdrop: number, alpha: number) {
  assert.ok(Number.isFinite(alpha) && alpha >= 0 && alpha <= 1);
  return rgb.map(channel => channel * alpha + backdrop * (1 - alpha));
}

test('real first Frog glyph is backed by the same paper on glare and shade; Ake keeps its original fade', () => {
  const css = readFileSync(new URL('../src/presentation/npc-bubble.css', import.meta.url), 'utf8');
  const hooked = readFileSync(new URL('../src/presentation/NpcBubble.tsx', import.meta.url), 'utf8');
  assert.match(hooked, /import '.\/npc-bubble\.css'/);
  assert.match(hooked, /el\.dataset\.speaker=l\.asset/);
  const swatch = css.match(/background-color:\s*#([0-9a-f]{6})\s*;/i)?.[1];
  assert.ok(swatch);
  const paper = swatch.match(/../g)!.map(c => Number.parseInt(c, 16));
  const readFixture = () => JSON.parse(readFileSync(new URL('./fixtures/earned-moon-before-sluice.json', import.meta.url), 'utf8'));

  for (const expected of ['frog', 'ake']) {
    const g = new CampaignGame('low');
    try {
      g.start();
      if (expected === 'frog') { assert.ok(g.load(readFixture())); g.start(); }
      goSite(g, 'trade');
      assert.equal(keeperSpeech(g.state), null, 'approaching physically must not spawn speech');
      button(g, 'interact');
      const line = keeperSpeech(g.state);
      assert.ok(line);
      assert.equal(line?.asset, expected);
      assert.equal(keeperGlyphCount(line, g.state.tick), 1);
      const a = entrance(css, line.asset);
      const bright = over(paper, 255, a), shade = over(paper, 0, a);
      if (expected === 'frog') assert.deepEqual(bright, shade, 'Frog first glyph backing must not transmit the backdrop');
      else {
        assert.notDeepEqual(bright, shade, 'non-Frog visual entrances retain a fade');
        assert.ok(a < 0.6, 'an all-NPC near-opaque entrance is not the Frog fix');
      }
    } finally { g.dispose(); }
  }
});
