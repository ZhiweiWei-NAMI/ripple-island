import test from 'node:test';
import assert from 'node:assert/strict';
import {
 KEEPER_TYPE_MS_PER_GLYPH,
 KEEPER_TYPE_STEP,
 advanceKeeperSpeech,
 keeperGlyphCount,
 keeperSpeech,
 resolveBubbleTapAction,
 type KeeperSpeech,
} from '../src/game/npc-dialogue.ts';
import {
 KEEPER_VOICE,
 NPC_SYLLABLE_PROFILES,
 createInkVoiceClock,
 npc_syllable,
 type KeeperKey,
} from '../src/fx/island-foley.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {button, goSite} from './route-tools.ts';

await readyPhysics();

const makeSpeech = (asset: string, pg0: string, pg1 = '灯火留给你。'): KeeperSpeech => ({
 id: 701,
 epoch: 3,
 island: 'morning-moss',
 name: 'test',
 asset,
 tint: '#528268',
 mark: 'shell',
 text: `${pg0} ${pg1}`,
 until: 600,
 site: {x: 1, z: 1},
 speaker: {x: 2, z: 1},
 openedAt: 100,
 pageAt: 100,
 page: 0,
 pages: [
  {text: pg0, glyphs: [...pg0]},
  {text: pg1, glyphs: [...pg1]},
 ],
 revealed: false,
});

function createMockAudioContext(state: AudioContextState = 'running') {
 const oscillators: Array<{
  type: OscillatorType;
  startHz: number;
  endHz: number;
  startedAt: number;
  stoppedAt: number;
  disconnected: boolean;
  onended: (() => void) | null;
 }> = [];
 let pannerCount = 0;

 const makeParam = (onSet?: (v: number) => void, onRamp?: (v: number) => void) => ({
  setValueAtTime(v: number) {
   onSet?.(v);
  },
  linearRampToValueAtTime(v: number) {
   onRamp?.(v);
  },
  exponentialRampToValueAtTime(v: number) {
   onRamp?.(v);
  },
 });

 const ctx = {
  state,
  currentTime: 1.5,
  createOscillator() {
   const rec = {
    type: 'sine' as OscillatorType,
    startHz: 0,
    endHz: 0,
    startedAt: -1,
    stoppedAt: -1,
    disconnected: false,
    onended: null as (() => void) | null,
   };
   oscillators.push(rec);
   return {
    get type() {
     return rec.type;
    },
    set type(v: OscillatorType) {
     rec.type = v;
    },
    frequency: makeParam(
     (v) => {
      rec.startHz = v;
     },
     (v) => {
      rec.endHz = v;
     },
    ),
    connect() {},
    disconnect() {
     rec.disconnected = true;
    },
    start(t: number) {
     rec.startedAt = t;
    },
    stop(t: number) {
     rec.stoppedAt = t;
    },
    set onended(fn: (() => void) | null) {
     rec.onended = fn;
    },
    get onended() {
     return rec.onended;
    },
   } as unknown as OscillatorNode;
  },
  createGain() {
   return {
    gain: makeParam(),
    connect() {},
    disconnect() {},
   } as unknown as GainNode;
  },
  createStereoPanner() {
   pannerCount++;
   return {
    pan: makeParam(),
    connect() {},
    disconnect() {},
   } as unknown as StereoPannerNode;
  },
 };

 const dest = {} as AudioNode;
 return {ctx, dest, oscillators, getPannerCount: () => pannerCount};
}

test('T-UIB-001 typewriter cadence stays within 28-35ms/glyph without changing the reader state', () => {
 assert.ok(
  KEEPER_TYPE_MS_PER_GLYPH >= 28 && KEEPER_TYPE_MS_PER_GLYPH <= 35,
  `Expected 28-35ms/glyph, got ${KEEPER_TYPE_MS_PER_GLYPH}ms`,
 );
 assert.equal(KEEPER_TYPE_STEP, 2);

 const line = makeSpeech('ake', '潮水退下去，贝壳就亮了。');
 const total = line.pages[0].glyphs.length;

 // At pageAt, 1 glyph is shown; each KEEPER_TYPE_STEP ticks reveals 1 more glyph.
 assert.equal(keeperGlyphCount(line, 100), 1);
 assert.equal(keeperGlyphCount(line, 101), 1);
 assert.equal(keeperGlyphCount(line, 102), 2);
 assert.equal(keeperGlyphCount(line, 104), 3);
 assert.equal(keeperGlyphCount(line, 100 + (total - 1) * KEEPER_TYPE_STEP), total);
 // Clamps at total length.
 assert.equal(keeperGlyphCount(line, 100 + total * 10), total);

 // Reading the visual cadence doesn't mutate the gameplay reader.
 assert.equal(line.revealed, false);
 assert.equal(line.page, 0);
 assert.equal(line.id, 701);
 assert.equal(line.pages.length, 2);
});

test('T-UIB-001 syllable clock triggers every 2-3 non-punctuation glyphs and skips whitespace & CN/EN punctuation', () => {
 const clock = createInkVoiceClock();
 // Non-punctuation chars: 1:早, 2:安, 3:A, 4:1, 5:海, 6:风, 7:轻, 8:吹, 9:过, 10:岸, 11:边
 // Expected triggers at non-punctuation counts: 2, 5, 7, 10 (alternating +3, +2, +3...)
 const line = makeSpeech('ake', '  早，安！\u3000A-1... 海、风：“轻吹”过, 岸边?! ');
 const pulses: Array<{letters: number; shown: number}> = [];

 for (let shown = 0; shown <= line.pages[0].glyphs.length; shown++) {
  const pulse = clock(line, shown);
  if (pulse) pulses.push({letters: pulse.letters, shown: pulse.shown});
  // Negative: re-painting same visible count must not re-trigger.
  assert.equal(clock(line, shown), null);
 }

 assert.deepEqual(
  pulses.map((p) => p.letters),
  [2, 5, 7, 10],
 );

 // Negative: punctuation- and whitespace-only line triggers 0 syllables.
 const silentClock = createInkVoiceClock();
 const punctOnly = makeSpeech('fox', '  ，。！？、：；“”……—,.!?:;()- \u3000');
 for (let shown = 0; shown <= punctOnly.pages[0].glyphs.length; shown++) {
  assert.equal(silentClock(punctOnly, shown), null);
 }
});

test('T-UIB-001 five characters have distinct base frequencies and npc_syllable obeys mute & unlocked AudioContext guards', () => {
 // Verify 5 distinct fundamental frequencies matching vocal roles:
 // frog (低沉咕噜) < bell (带微弱铃音泛音) < ake (温暖中音) < apprentice (清脆中音) < fox (俏皮高音)
 const keys: KeeperKey[] = ['frog', 'bell', 'ake', 'apprentice', 'fox'];
 const freqs = keys.map((k) => NPC_SYLLABLE_PROFILES[k].hz);
 assert.equal(new Set(freqs).size, 5);
 assert.ok(
  KEEPER_VOICE.frog.hz < KEEPER_VOICE.bell.hz &&
   KEEPER_VOICE.bell.hz < KEEPER_VOICE.ake.hz &&
   KEEPER_VOICE.ake.hz < KEEPER_VOICE.apprentice.hz &&
   KEEPER_VOICE.apprentice.hz < KEEPER_VOICE.fox.hz,
 );

 // Bell keeper has inharmonic overtone + faint bell shimmer.
 assert.ok(NPC_SYLLABLE_PROFILES.bell.overtoneRatio > 2.1);
 assert.ok((NPC_SYLLABLE_PROFILES.bell.bellShimmerRatio ?? 0) > 3.0);

 // Positive: each character synthesizes distinct fundamental frequencies on a running AudioContext.
 const measuredMainHz = new Map<KeeperKey, number>();
 for (const key of keys) {
  const {ctx, dest, oscillators, getPannerCount} = createMockAudioContext('running');
  const ok = npc_syllable(ctx, dest, key, {muted: false, volume: 0.5, rate: 1, pan: 0.15});
  assert.ok(ok);
  assert.equal(getPannerCount(), 1);
  assert.equal(oscillators.length, key === 'bell' ? 3 : 2);
  measuredMainHz.set(key, oscillators[0].startHz);
  assert.ok(oscillators[0].stoppedAt > oscillators[0].startedAt);
  oscillators[0].onended?.();
  assert.equal(oscillators[0].disconnected, true);
 }
 assert.equal(new Set(measuredMainHz.values()).size, 5);
 assert.ok(measuredMainHz.get('frog')! < measuredMainHz.get('ake')!);
 assert.ok(measuredMainHz.get('ake')! < measuredMainHz.get('fox')!);

 // Negative: muted, near-zero volume, suspended/closed/null AudioContext, and unknown speaker never play.
 {
  const {ctx, dest, oscillators} = createMockAudioContext('running');
  assert.equal(npc_syllable(ctx, dest, 'ake', {muted: true, volume: 0.5}), null);
  assert.equal(npc_syllable(ctx, dest, 'ake', {muted: false, volume: 0}), null);
  assert.equal(npc_syllable(ctx, dest, 'unknown_npc', {muted: false, volume: 0.5}), null);
  assert.equal(oscillators.length, 0);
 }
 {
  const {ctx, dest, oscillators} = createMockAudioContext('suspended');
  assert.equal(npc_syllable(ctx, dest, 'fox', {muted: false, volume: 0.5}), null);
  assert.equal(oscillators.length, 0);
 }
 {
  const {ctx, dest, oscillators} = createMockAudioContext('closed');
  assert.equal(npc_syllable(ctx, dest, 'frog', {muted: false, volume: 0.5}), null);
  assert.equal(oscillators.length, 0);
 }
 assert.equal(npc_syllable(null, null, 'ake', {muted: false, volume: 0.5}), null);
});


test('cancelling a live syllable cuts all its voices; partial graph failures do not leak an oscillator', () => {
 const active=createMockAudioContext();
 const voice=npc_syllable(active.ctx,active.dest,'bell',{volume:.48});
 assert.ok(voice);
 assert.equal(active.oscillators.length,3);
 active.ctx.currentTime+=.001;
 voice.stop();voice.stop();
 assert(active.oscillators.every(o=>o.stoppedAt===active.ctx.currentTime&&o.disconnected&&o.onended===null));

 const fault=createMockAudioContext();
 const osc=fault.ctx.createOscillator;
 let made=0;
 fault.ctx.createOscillator=()=>{
  if(made++>0)throw Error('device graph refused a node');
  return osc();
 };
 assert.equal(npc_syllable(fault.ctx,fault.dest,'ake'),null);
 assert.equal(fault.oscillators.length,1);
 assert(fault.oscillators[0].disconnected);
 assert.equal(fault.oscillators[0].stoppedAt,fault.ctx.currentTime);
});

test('T-UIB-001 while typing a press only completes; only the labeled control or E may close a complete final page', () => {
 // Pure two-stage bubble tap decision tests (positive & negative).
 const line = makeSpeech('ake', '潮水慢慢退去。', '这是最后一页。');
 // While typing on page 0 -> reveal only, never page.
 for(const region of ['paper','turn'] as const)assert.equal(resolveBubbleTapAction(line, 102, true, region), 'reveal');
 // Negative race guard: gesture started while typing, but final glyph lands at tick+1 -> ignore so it does NOT skip page 0.
 const almostDoneTick = 100 + (line.pages[0].glyphs.length - 1) * KEEPER_TYPE_STEP - 1;
 for(const region of ['paper','turn'] as const)assert.equal(resolveBubbleTapAction(line, almostDoneTick, true, region), 'ignore');
 // After completion on page 0 -> advance to page 1.
 line.revealed = true;
 for(const region of ['paper','turn'] as const)assert.equal(resolveBubbleTapAction(line, 102, false, region), 'page');
 // On final page while typing -> reveal only, never close.
 line.page = 1;
 line.pageAt = 200;
 line.revealed = false;
 for(const region of ['paper','turn'] as const)assert.equal(resolveBubbleTapAction(line, 202, true, region), 'reveal');
 // After completion on final page, the paper stays readable; only the labeled button closes.
 line.revealed = true;
 assert.equal(resolveBubbleTapAction(line, 202, false, 'paper'), 'ignore');
 assert.equal(resolveBubbleTapAction(line, 202, false, 'turn'), 'close');

 // End-to-end CampaignGame E-key two-stage pagination & close verification.
 const g = new CampaignGame('low');
 try {
  g.start();
  goSite(g, 'trade');
  button(g, 'interact');
  const s = g.state;
  const active = keeperSpeech(s)!;
  assert.ok(active && active.pages.length >= 2);
  assert.equal(active.page, 0);
  assert.ok(keeperGlyphCount(active, s.tick) < active.pages[0].glyphs.length);

  // 1st press while typing: instant reveal only, stays on page 0.
  assert.equal(advanceKeeperSpeech(s), 'reveal');
  assert.equal(active.page, 0);
  assert.equal(active.revealed, true);
  assert.equal(keeperGlyphCount(active, s.tick), active.pages[0].glyphs.length);

  // 2nd press after reveal: turns to page 1, starts typing from 1 glyph.
  assert.equal(advanceKeeperSpeech(s), 'page');
  assert.equal(active.page, 1);
  assert.equal(active.revealed, false);
  assert.equal(keeperGlyphCount(active, s.tick), 1);

  // Advance to last page if >2 pages.
  while (active.page + 1 < active.pages.length) {
   assert.equal(advanceKeeperSpeech(s), 'reveal');
   assert.equal(advanceKeeperSpeech(s), 'page');
  }

  // On final page while typing: reveal only, does NOT close yet.
  assert.equal(advanceKeeperSpeech(s), 'reveal');
  assert.ok(keeperSpeech(s) !== null);
  assert.equal(active.revealed, true);

  // After final page is complete: closes dialogue cleanly.
  assert.equal(advanceKeeperSpeech(s), 'close');
  assert.equal(keeperSpeech(s), null);
 } finally {
  g.dispose();
 }
});
