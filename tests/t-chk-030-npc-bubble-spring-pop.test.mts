import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  INITIAL_BUBBLE_POP_STATE,
  advanceBubblePopState,
} from '../src/presentation/npc-bubble-model.ts';
import { TALKERS, keeperGlyphCount, type KeeperSpeech } from '../src/game/npc-dialogue.ts';

const css = fs.readFileSync(new URL('../src/presentation/npc-bubble.css', import.meta.url), 'utf8');
const tsx = fs.readFileSync(new URL('../src/presentation/NpcBubble.tsx', import.meta.url), 'utf8');
const tokensCss = fs.readFileSync(new URL('../src/presentation/island-paper-ui.css', import.meta.url), 'utf8');

test('T-CHK-030 正例：动森风气泡弹出采用 scale(0.85 -> 1) + --spring-pop 弹性曲线与尖角锚点，且不与定位 translate 冲突', () => {
  // Design token --spring-pop uses elastic overshoot cubic-bezier(0.34, 1.56, 0.64, 1).
  assert.match(tokensCss, /--spring-pop\s*:\s*cubic-bezier\(\s*0\.34\s*,\s*1\.56\s*,\s*0\.64\s*,\s*1\s*\)/);

  const noPrefBlock = css
    .split('@media(prefers-reduced-motion:no-preference)')
    .find((b) => b.includes('@keyframes npc-page-in'));
  assert.ok(noPrefBlock, 'expected prefers-reduced-motion:no-preference entrance block');

  // Card entrance uses var(--spring-pop, cubic-bezier(0.34, 1.56, 0.64, 1)) and bottom-tail transform-origin.
  assert.match(
    noPrefBlock,
    /\.ri-npc-card\s*\{[^}]*animation\s*:\s*npc-page-in\s+0?\.22s\s+var\(--spring-pop\s*,\s*cubic-bezier\(0\.34\s*,\s*1\.56\s*,\s*0\.64\s*,\s*1\)\)\s+both/,
  );
  assert.match(noPrefBlock, /transform-origin\s*:\s*var\(--tip\s*,\s*50%\)\s+100%/);
  assert.match(
    noPrefBlock,
    /\.ri-npc-talk\[data-side=below\]\s+\.ri-npc-card\s*\{[^}]*transform-origin\s*:\s*var\(--tip\s*,\s*50%\)\s+0%/,
  );
  assert.match(
    noPrefBlock,
    /\.ri-npc-talk\[data-pop=b\]:is\(\[data-phase=present\],\[data-phase=leaving\]\):not\(\[hidden\]\)\s+\.ri-npc-card\s*\{[^}]*animation-name\s*:\s*npc-page-in-b/,
  );

  // Both alternating keyframes start strictly at scale(0.85) and settle strictly at scale(1).
  for (const name of ['npc-page-in', 'npc-page-in-b']) {
    const kf = noPrefBlock.match(new RegExp(`@keyframes\\s+${name}\\s*\\{([\\s\\S]*?)\\}\\s*(?=@keyframes|\\})`));
    assert.ok(kf, `expected @keyframes ${name}`);
    assert.match(kf[1], /from\s*\{[^}]*scale\(\s*0?\.85\s*\)/, `${name} must start at scale(0.85)`);
    assert.match(kf[1], /to\s*\{[^}]*scale\(\s*1\s*\)/, `${name} must settle at scale(1)`);
  }

  // Transform isolation: outer .ri-npc-talk carries translate3d positioning, inner .ri-npc-card carries scale pop.
  assert.match(tsx, /el\.style\.transform='translate3d\('\+x\+'px,'\+y\+'px,0\)'/);
  assert.doesNotMatch(
    noPrefBlock,
    /\.ri-npc-talk(?![^{]*\.ri-npc-card)[^{]*\{[^}]*animation\s*:\s*npc-page-in/,
    'scale pop animation must live on .ri-npc-card, never overwriting .ri-npc-talk translate3d positioning',
  );
});

test('T-CHK-030 正例：切换不同 NPC/新对话时重触发弹出周期，同一对话逐字打字机推进绝不重播', () => {
  // 1. First NPC opens -> cycle 'a'
  let pop = INITIAL_BUBBLE_POP_STATE;
  pop = advanceBubblePopState(pop, 10);
  assert.deepEqual(pop, { lineId: 10, cycle: 'a' });

  // 2. Real typewriter glyph ticks across 2 pages of the same conversation never change pop cycle.
  const speech: KeeperSpeech = {
    id: 10,
    epoch: 1,
    island: 'morning-moss',
    name: TALKERS['morning-moss'].name,
    asset: TALKERS['morning-moss'].asset,
    tint: TALKERS['morning-moss'].tint,
    mark: TALKERS['morning-moss'].mark,
    text: '你好旅人 欢迎登岛',
    site: { x: 0, z: 0 },
    speaker: { x: 0, z: 0 },
    openedAt: 100,
    pageAt: 100,
    page: 0,
    pages: [
      { text: '你好旅人', glyphs: [...'你好旅人'] },
      { text: '欢迎登岛', glyphs: [...'欢迎登岛'] },
    ],
    revealed: false,
  };
  for (let tick = 100; tick <= 112; tick++) {
    keeperGlyphCount(speech, tick);
    const next = advanceBubblePopState(pop, speech.id);
    assert.equal(next, pop, `typewriter tick ${tick} must not retrigger pop animation`);
  }
  // Advancing page inside same speech keeps pop stable.
  speech.page = 1;
  speech.pageAt = 120;
  for (let tick = 120; tick <= 132; tick++) {
    keeperGlyphCount(speech, tick);
    assert.equal(advanceBubblePopState(pop, speech.id), pop);
  }

  // 3. Switching directly to another NPC (new lineId) toggles cycle 'a' -> 'b' -> 'a'.
  const npc2 = advanceBubblePopState(pop, 11);
  assert.deepEqual(npc2, { lineId: 11, cycle: 'b' });
  const npc3 = advanceBubblePopState(npc2, 12);
  assert.deepEqual(npc3, { lineId: 12, cycle: 'a' });

  // 4. Component wiring: pop cycle updates only in `if(fresh)` and never in the glyph loop.
  assert.match(tsx, /if\(fresh\)\{[\s\S]*?pop=advanceBubblePopState\(pop,l\.id\);[\s\S]*?el\.dataset\.pop=pop\.cycle/);
  const glyphBlock = tsx.match(/if\(visible!==glyphs\)\{([\s\S]*?)\n\s*\}/)?.[1] ?? '';
  assert.ok(glyphBlock.length > 0, 'expected typewriter glyph update block');
  assert.doesNotMatch(glyphBlock, /advanceBubblePopState|dataset\.pop/, 'typewriter loop must never touch pop cycle');
});

test('T-CHK-030 负例与无障碍守卫：reduced-motion 直接稳态 scale(1)，关闭/离开对话干净重置不残留 0.85 缩放态', () => {
  // 1. prefers-reduced-motion:reduce disables spring pop and pins .ri-npc-card to scale(1).
  const reduceBlock = css.match(/@media\s*\(prefers-reduced-motion\s*:\s*reduce\)\s*\{([\s\S]*?)\n\}/)?.[1];
  assert.ok(reduceBlock, 'expected prefers-reduced-motion:reduce block in npc-bubble.css');
  assert.match(
    reduceBlock,
    /\.ri-npc-card\s*\{[^}]*animation\s*:\s*none!important[^}]*transition\s*:\s*none!important[^}]*transform\s*:\s*scale\(1\)[^}]*scale\s*:\s*1/,
  );
  assert.match(
    reduceBlock,
    /\.ri-npc-tail\s*\{[^}]*animation\s*:\s*none!important[^}]*transition\s*:\s*none!important[^}]*scale\s*:\s*1/,
  );

  // 2. Closing / leaving / invalid line IDs reset pop state cleanly.
  let pop = advanceBubblePopState(INITIAL_BUBBLE_POP_STATE, 5);
  assert.deepEqual(pop, { lineId: 5, cycle: 'a' });
  for (const closed of [null, undefined, -1, -99, Number.NaN, 1.5]) {
    assert.deepEqual(advanceBubblePopState(pop, closed), INITIAL_BUBBLE_POP_STATE);
  }
  // Reopening after close starts fresh on cycle 'a'.
  pop = advanceBubblePopState(INITIAL_BUBBLE_POP_STATE, 6);
  assert.deepEqual(pop, { lineId: 6, cycle: 'a' });

  // 3. NpcBubble hide() clears both data-phase and data-pop so leaving scale(.82/.85) never lingers.
  const hideFn = tsx.match(/const hide=\(\)=>\{([\s\S]*?)\};/)?.[1] ?? '';
  assert.ok(hideFn.includes('delete el.dataset.phase'), 'hide() must clear data-phase');
  assert.ok(hideFn.includes('delete el.dataset.pop'), 'hide() must clear data-pop');
  assert.ok(hideFn.includes('advanceBubblePopState(pop,null)'), 'hide() must reset pop cycle state');
});
