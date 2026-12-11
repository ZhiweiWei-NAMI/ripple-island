import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BUBBLE_SAFE_GAP,
  DEFAULT_SPEAKER_BADGE,
  SPEAKER_BADGE_THEMES,
  resolvePageIndicator,
  resolveSpeakerBadge,
} from '../src/presentation/npc-bubble-model.ts';
import { TALKERS, keeperGlyphCount, type KeeperSpeech } from '../src/game/npc-dialogue.ts';

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function wcagContrast(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

test('all 5 islanders and default speaker have distinct pill badge themes with >= 4.5:1 WCAG contrast and slight tilt', () => {
  const talkerList = Object.values(TALKERS);
  assert.equal(talkerList.length, 5);

  const seenBg = new Set<string>();
  for (const talker of talkerList) {
    const byAsset = resolveSpeakerBadge(talker.asset);
    const byMark = resolveSpeakerBadge(undefined, talker.mark);
    const byName = resolveSpeakerBadge(talker.name);

    assert.equal(byAsset.id, talker.asset);
    assert.equal(byAsset.label, talker.name);
    assert.deepEqual(byMark, byAsset);
    assert.deepEqual(byName, byAsset);
    assert.ok(!seenBg.has(byAsset.bg), `duplicate badge bg for ${talker.name}`);
    seenBg.add(byAsset.bg);

    const ratio = wcagContrast(byAsset.bg, byAsset.ink);
    assert.ok(ratio >= 4.5, `${talker.name} badge contrast ${ratio.toFixed(2)} must be >= 4.5`);
    assert.ok(byAsset.tiltDeg <= -1 && byAsset.tiltDeg >= -4, `${talker.name} tilt ${byAsset.tiltDeg}deg out of slight-tilt range`);
  }

  // Negative / fallback cases for unknown or empty speakers
  for (const unknown of [undefined, null, '', '   ', 'unknown-visitor', '路人甲']) {
    const fallback = resolveSpeakerBadge(unknown, unknown);
    assert.deepEqual(fallback, DEFAULT_SPEAKER_BADGE);
  }
  const defaultRatio = wcagContrast(DEFAULT_SPEAKER_BADGE.bg, DEFAULT_SPEAKER_BADGE.ink);
  assert.ok(defaultRatio >= 4.5, `default badge contrast ${defaultRatio.toFixed(2)} must be >= 4.5`);
  assert.equal(Object.keys(SPEAKER_BADGE_THEMES).length, 5);
});

test('page indicator stays hidden while typing and shows next/done only after the full page finishes', () => {
  // Typing in progress on page 0 of 2 -> hidden
  assert.equal(resolvePageIndicator(0, 12, 0, 2), 'hidden');
  assert.equal(resolvePageIndicator(1, 12, 0, 2), 'hidden');
  assert.equal(resolvePageIndicator(11, 12, 0, 2), 'hidden');

  // Typing complete on page 0 of 2 -> next (bouncing triangle/paw)
  assert.equal(resolvePageIndicator(12, 12, 0, 2), 'next');

  // Typing in progress on final page (page 1 of 2) -> hidden
  assert.equal(resolvePageIndicator(5, 8, 1, 2), 'hidden');

  // Typing complete on final page -> done (close/complete icon)
  assert.equal(resolvePageIndicator(8, 8, 1, 2), 'done');

  // Single-page speech -> hidden while typing, done once complete
  assert.equal(resolvePageIndicator(3, 6, 0, 1), 'hidden');
  assert.equal(resolvePageIndicator(6, 6, 0, 1), 'done');

  // Degenerate empty page/script -> hidden
  assert.equal(resolvePageIndicator(0, 0, 0, 1), 'hidden');
  assert.equal(resolvePageIndicator(5, 5, 0, 0), 'hidden');

  // Integration with real keeperGlyphCount progression across 2 pages
  const mockSpeech: KeeperSpeech = {
    id: 1,
    epoch: 1,
    island: 'morning-moss',
    name: TALKERS['morning-moss'].name,
    asset: TALKERS['morning-moss'].asset,
    tint: TALKERS['morning-moss'].tint,
    mark: TALKERS['morning-moss'].mark,
    text: '第一页话 第二页话',
    until: 500,
    site: { x: 0, z: 0 },
    speaker: { x: 0, z: 0 },
    openedAt: 100,
    pageAt: 100,
    page: 0,
    pages: [
      { text: '第一页话', glyphs: [...'第一页话'] },
      { text: '第二页话', glyphs: [...'第二页话'] },
    ],
    revealed: false,
  };
  assert.equal(resolvePageIndicator(keeperGlyphCount(mockSpeech, 100), 4, 0, 2), 'hidden');
  assert.equal(resolvePageIndicator(keeperGlyphCount(mockSpeech, 104), 4, 0, 2), 'hidden');
  assert.equal(resolvePageIndicator(keeperGlyphCount(mockSpeech, 106), 4, 0, 2), 'next');
  mockSpeech.page = 1;
  mockSpeech.pageAt = 120;
  assert.equal(resolvePageIndicator(keeperGlyphCount(mockSpeech, 120), 4, 1, 2), 'hidden');
  assert.equal(resolvePageIndicator(keeperGlyphCount(mockSpeech, 126), 4, 1, 2), 'done');
});

test('NpcBubble component and CSS enforce double-layer cloud frame, SVG indicator, reduced motion, >=13px readability, and zero dead · · · text', () => {
  const tsx = fs.readFileSync(new URL('../src/presentation/NpcBubble.tsx', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/presentation/npc-bubble.css', import.meta.url), 'utf8');

  // Zero dead-text ellipsis/stitch decoration
  assert.ok(!tsx.includes('· · ·'), 'NpcBubble.tsx must not contain dead · · · text');
  assert.ok(!tsx.includes('···'), 'NpcBubble.tsx must not contain dead ··· text');
  assert.ok(!tsx.includes('ri-npc-stitch'), 'NpcBubble.tsx must not reference removed ri-npc-stitch');
  assert.ok(!css.includes('· · ·'), 'npc-bubble.css must not contain dead · · · text');
  assert.ok(!css.includes('ri-npc-stitch'), 'npc-bubble.css must remove legacy ri-npc-stitch rule');

  // Double-layer cloud frame visual tokens
  assert.match(css, /border-radius\s*:\s*28px/);
  assert.match(css, /#FFF8E7/i);
  assert.match(css, /#8C6D46/i);
  assert.match(css, /border\s*:[^;]*dashed/);
  assert.match(css, /box-shadow\s*:[^;]*0\s+5px\s+0\s+#8C6D46/i);

  // SVG indicator & reduced motion compatibility
  assert.match(tsx, /className="ri-npc-page-pip"/);
  assert.match(tsx, /className="ri-pip-next"/);
  assert.match(tsx, /className="ri-pip-done"/);
  assert.match(css, /@media\s*\(prefers-reduced-motion\s*:\s*reduce\)/);
  assert.match(css, /@keyframes\s+ri-npc-pip-bounce/);

  // Readability floor: body & nameplate font sizes stay >= 13px (including 844x390 landscape)
  const fontSizes = [...css.matchAll(/font-size\s*:\s*([0-9.]+)px/g)].map((m) => Number(m[1]));
  assert.ok(fontSizes.length >= 4, 'expected explicit px font-size rules in npc-bubble.css');
  for (const size of fontSizes) {
    assert.ok(size >= 13, `npc-bubble.css font-size ${size}px must be >= 13px for desktop & 844x390 readability`);
  }
  assert.ok(BUBBLE_SAFE_GAP >= 12, 'safe viewport gap must be >= 12px');
});
