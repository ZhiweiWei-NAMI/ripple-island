import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
 CHIMES,
 CHIME_LENGTHS,
 PITCHED_CHIME_VOICES,
 canRingSiteChime,
 chimeSemitoneInterval,
 makeSiteChime,
 siteChime,
} from '../src/fx/puzzle-chimes.ts';
import {completesChimePhrase, createSolvedChimes, SOLVED_PITCHES} from '../src/fx/solved-chimes.ts';
import {SiteNoteWindow} from '../src/fx/site-note-window.ts';
import {audioActivation} from '../src/fx/audio-activation.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {ORDINARY_CUT} from '../src/game/ordinary-geometry.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {ARCHIPELAGO} from '../src/islands/world.ts';
import {chimeBody} from '../src/islands/world-data/chime-layout.ts';
import {button, input} from './route-tools.ts';

await readyPhysics();

const SAMPLE_RATE = 22050;
const FFT_SIZE = 32768; // ~0.6729 Hz bin spacing at 22050 Hz

/** In-place radix-2 Cooley-Tukey FFT on real/imag Float64Arrays (length = power of 2). */
function fftRadix2(re: Float64Array, im: Float64Array): void {
 const n = re.length;
 for (let i = 1, j = 0; i < n; i++) {
  let bit = n >> 1;
  for (; j & bit; bit >>= 1) j ^= bit;
  j ^= bit;
  if (i < j) {
   const tr = re[i];
   re[i] = re[j];
   re[j] = tr;
   const ti = im[i];
   im[i] = im[j];
   im[j] = ti;
  }
 }
 for (let len = 2; len <= n; len <<= 1) {
  const half = len >> 1;
  const ang = (-2 * Math.PI) / len;
  const wLenR = Math.cos(ang);
  const wLenI = Math.sin(ang);
  for (let i = 0; i < n; i += len) {
   let wR = 1;
   let wI = 0;
   for (let j = 0; j < half; j++) {
    const uR = re[i + j];
    const uI = im[i + j];
    const vR = re[i + j + half] * wR - im[i + j + half] * wI;
    const vI = re[i + j + half] * wI + im[i + j + half] * wR;
    re[i + j] = uR + vR;
    im[i + j] = uI + vI;
    re[i + j + half] = uR - vR;
    im[i + j + half] = uI - vI;
    const nextWR = wR * wLenR - wI * wLenI;
    wI = wR * wLenI + wI * wLenR;
    wR = nextWR;
   }
  }
 }
}

function analyzeSpectrum(pcm: Float32Array, fs = SAMPLE_RATE) {
 const re = new Float64Array(FFT_SIZE);
 const im = new Float64Array(FFT_SIZE);
 const m = Math.min(pcm.length, FFT_SIZE);
 for (let i = 0; i < m; i++) {
  const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (m - 1));
  re[i] = pcm[i] * hann;
 }
 fftRadix2(re, im);

 const minBin = Math.ceil((80 * FFT_SIZE) / fs);
 const maxBin = Math.floor((4500 * FFT_SIZE) / fs);
 const mag = new Float64Array(maxBin + 1);
 let peakBin = minBin;
 let peakMag = -1;
 let weightedFreqSum = 0;
 let magSum = 0;

 for (let k = minBin; k <= maxBin; k++) {
  const a = Math.hypot(re[k], im[k]);
  mag[k] = a;
  const freq = (k * fs) / FFT_SIZE;
  weightedFreqSum += freq * a;
  magSum += a;
  if (a > peakMag) {
   peakMag = a;
   peakBin = k;
  }
 }

 // Parabolic interpolation around FFT peak bin for sub-bin accuracy
 const alpha = mag[Math.max(minBin, peakBin - 1)];
 const beta = mag[peakBin];
 const gamma = mag[Math.min(maxBin, peakBin + 1)];
 const denom = alpha - 2 * beta + gamma;
 const delta = Math.abs(denom) > 1e-12 ? (0.5 * (alpha - gamma)) / denom : 0;
 const peakHz = ((peakBin + delta) * fs) / FFT_SIZE;
 const centroidHz = weightedFreqSum / (magSum || 1);

 return {peakHz, peakMag, centroidHz};
}

function dftMagnitudeAt(pcm: Float32Array, targetHz: number, fs = SAMPLE_RATE): number {
 let re = 0;
 let im = 0;
 const n = pcm.length;
 for (let i = 0; i < n; i++) {
  const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  const phase = (2 * Math.PI * targetHz * i) / fs;
  re += pcm[i] * w * Math.cos(phase);
  im -= pcm[i] * w * Math.sin(phase);
 }
 return Math.hypot(re, im);
}

/** Time (seconds) at which cumulative squared energy reaches 50% of total energy. */
function energyHalfLifeSeconds(pcm: Float32Array, fs = SAMPLE_RATE): number {
 let total = 0;
 for (let i = 0; i < pcm.length; i++) total += pcm[i] * pcm[i];
 const half = total * 0.5;
 let acc = 0;
 for (let i = 0; i < pcm.length; i++) {
  acc += pcm[i] * pcm[i];
  if (acc >= half) return i / fs;
 }
 return pcm.length / fs;
}

test('T-CHK-073 fundamental pitches are strictly monotonic with adjacent intervals >= 4 semitones (P5 + P4 = 1 octave)', () => {
 const fLow = CHIMES.chime_low.frequency;
 const fMid = CHIMES.chime_mid.frequency;
 const fHigh = CHIMES.chime_high.frequency;

 assert.ok(fLow < fMid && fMid < fHigh, `Expected f_low < f_mid < f_high, got ${fLow}, ${fMid}, ${fHigh}`);

 const lowToMidSemitones = chimeSemitoneInterval(fLow, fMid);
 const midToHighSemitones = chimeSemitoneInterval(fMid, fHigh);
 const totalSemitones = chimeSemitoneInterval(fLow, fHigh);

 // Strictly >= 4 semitones (major third or wider); calibrated to +7 (P5) and +5 (P4).
 assert.ok(lowToMidSemitones >= 4, `Expected low->mid >= 4 st, got ${lowToMidSemitones}`);
 assert.ok(midToHighSemitones >= 4, `Expected mid->high >= 4 st, got ${midToHighSemitones}`);
 assert.ok(Math.abs(lowToMidSemitones - 7) < 1e-6, `Expected P5 (7 st), got ${lowToMidSemitones}`);
 assert.ok(Math.abs(midToHighSemitones - 5) < 1e-6, `Expected P4 (5 st), got ${midToHighSemitones}`);
 assert.ok(Math.abs(totalSemitones - 12) < 1e-6, `Expected octave (12 st), got ${totalSemitones}`);
});

test('T-CHK-073 synthesized PCM FFT/DFT dominant peaks, blind-listening decay/timbre separation, and anti-clipping headroom', () => {
 const pcms = PITCHED_CHIME_VOICES.map((v) => ({
  voice: v,
  targetHz: CHIMES[v].frequency,
  seconds: CHIME_LENGTHS[v],
  pcm: makeSiteChime(v, SAMPLE_RATE).channels[0],
 }));

 const spectra = pcms.map((item) => ({
  ...item,
  ...analyzeSpectrum(item.pcm),
  halfLife: energyHalfLifeSeconds(item.pcm),
 }));

 for (const s of spectra) {
  assert.equal(s.pcm.length, Math.ceil(s.seconds * SAMPLE_RATE));
  assert.ok(s.pcm.every(Number.isFinite));
  // Anti-clipping & click-free boundaries
  const maxAbs = Math.max(...s.pcm.map(Math.abs));
  assert.ok(maxAbs > 0.45 && maxAbs <= 0.511, `Expected controlled unclipped peak ~0.51, got ${maxAbs}`);
  assert.equal(Math.abs(s.pcm[0]), 0);
  assert.ok(Math.abs(s.pcm.at(-1)!) < 1e-5);

  // FFT global dominant peak matches configured fundamental within +-1.2 Hz (< 10 cents)
  assert.ok(
   Math.abs(s.peakHz - s.targetHz) < 1.2,
   `${s.voice}: FFT peak ${s.peakHz.toFixed(2)}Hz deviated from ${s.targetHz.toFixed(2)}Hz`,
  );

  // Cross-bell DFT isolation: own fundamental amplitude exceeds other two bells' fundamentals by > 25x (> 28 dB)
  const ownDft = dftMagnitudeAt(s.pcm, s.targetHz);
  for (const other of spectra) {
   if (other.voice === s.voice) continue;
   const leak = dftMagnitudeAt(s.pcm, other.targetHz);
   assert.ok(
    ownDft > leak * 25,
    `${s.voice}: insufficient isolation against ${other.voice} (${ownDft.toFixed(2)} vs ${leak.toFixed(2)})`,
   );
  }
 }

 // Measured FFT peaks themselves satisfy f_low < f_mid < f_high and >= 4 semitones spacing
 const [low, mid, high] = spectra;
 assert.ok(low.peakHz < mid.peakHz && mid.peakHz < high.peakHz);
 assert.ok(chimeSemitoneInterval(low.peakHz, mid.peakHz) >= 4);
 assert.ok(chimeSemitoneInterval(mid.peakHz, high.peakHz) >= 4);

 // Blind-listening size cues: large bell sustains longest & darkest; small bell is shortest & brightest
 assert.ok(
  low.seconds > mid.seconds && mid.seconds > high.seconds,
  'Duration must decrease from large -> medium -> small bell',
 );
 assert.ok(
  low.halfLife > mid.halfLife && mid.halfLife > high.halfLife,
  `Energy half-life must decrease from large -> medium -> small (${low.halfLife}, ${mid.halfLife}, ${high.halfLife})`,
 );
 assert.ok(
  low.centroidHz < mid.centroidHz && mid.centroidHz < high.centroidHz,
  `Spectral centroid must rise from large -> medium -> small (${low.centroidHz}, ${mid.centroidHz}, ${high.centroidHz})`,
 );

 // 3-bell simultaneous completion chord headroom (bus gain 0.52 in solvedChimes) never clips (< 1.0)
 const maxLen = Math.max(...spectra.map((s) => s.pcm.length));
 let chordPeak = 0;
 for (let i = 0; i < maxLen; i++) {
  const sum = ((low.pcm[i] ?? 0) + (mid.pcm[i] ?? 0) + (high.pcm[i] ?? 0)) * 0.52;
  chordPeak = Math.max(chordPeak, Math.abs(sum));
 }
 assert.ok(chordPeak < 0.85, `Expected 3-bell completion chord peak < 0.85, got ${chordPeak}`);
});

test('T-CHK-073 negative cases: sword whiff/miss emits zero chime voices; muted or un-unlocked AudioContext stays strictly silent', () => {
 // 1. Sword whiff / away-slash in real purple-bell scene emits whiff, never chime-strike
 const saved = JSON.parse(
  fs.readFileSync(new URL('./fixtures/earned-purple-west-vestibule.json', import.meta.url), 'utf8'),
 );
 const g = new CampaignGame('low');
 assert.ok(g.load(saved));
 g.start();

 const sites = ARCHIPELAGO['purple-bell'].sites.filter((p) => p.kind === 'puzzle');
 const bell1 = chimeBody(sites[0], 1);

 try {
  // Slash in open vestibule air far from the chime rack -> whiff only, zero chime-strike
  const tickBeforeWhiff = g.state.tick;
  g.step(input({x: 0, z: 1, edges: new Set(['attack'])}));
  for (let i = 0; i < ORDINARY_CUT.activeFirst + 19; i++) g.step(input());
  const whiffBatch = g.state.events.filter((e) => e.tick > tickBeforeWhiff);
  assert.equal(whiffBatch.filter((e) => e.kind === 'chime-strike').length, 0);
  assert.equal(whiffBatch.filter((e) => e.kind === 'whiff').length, 1);
  for (const e of whiffBatch) {
   assert.equal(siteChime(e), undefined, `Unexpected chime voice on non-hit event ${e.kind}`);
   assert.equal(completesChimePhrase(e), false);
  }

  // Walk up to puzzle-1, then slash directly AWAY (+PI) -> reverse miss produces whiff, zero chime
  const h = g.state.hero;
  for (let t = 0; t < 240 && g.state.context?.id !== 'puzzle-1'; t++) {
   const dx = 39.35 - h.x;
   const dz = -80.88 - h.z;
   const d = Math.hypot(dx, dz) || 1;
   g.step(input({x: dx / d, z: dz / d}));
  }
  assert.equal(g.state.context?.id, 'puzzle-1');
  const awayYaw = Math.atan2(bell1.x - h.x, bell1.z - h.z) + Math.PI;
  const tickBeforeReverse = g.state.tick;
  g.step(input({x: Math.sin(awayYaw), z: Math.cos(awayYaw), edges: new Set(['attack'])}));
  for (let i = 0; i < ORDINARY_CUT.activeFirst + 19; i++) g.step(input());
  const reverseBatch = g.state.events.filter((e) => e.tick > tickBeforeReverse);
  assert.equal(reverseBatch.filter((e) => e.kind === 'chime-strike').length, 0);
  assert.equal(reverseBatch.filter((e) => e.kind === 'whiff').length, 1);

  // Positive control across all 3 bells in order: puzzle-1 -> chime_low, puzzle-2 -> chime_mid, puzzle-3 -> chime_high
  const targets: Array<[number, number, string, (typeof PITCHED_CHIME_VOICES)[number]]> = [
   [39.35, -80.88, 'puzzle-1', 'chime_low'],
   [39.62, -80.48, 'puzzle-2', 'chime_mid'],
   [40.26, -80.0, 'puzzle-3', 'chime_high'],
  ];
  for (const [tx, tz, siteId, expectedVoice] of targets) {
   for (let t = 0; t < 240 && g.state.context?.id !== siteId; t++) {
    const dx = tx - h.x;
    const dz = tz - h.z;
    const d = Math.hypot(dx, dz) || 1;
    g.step(input({x: dx / d, z: dz / d}));
   }
   assert.equal(g.state.context?.id, siteId);
   const lastId = g.state.events.at(-1)?.id ?? 0;
   button(g, 'interact');
   const hit = g.state.events.find((e) => e.id > lastId && e.kind === 'chime-strike')!;
   assert.ok(hit);
   assert.equal(siteChime(hit), expectedVoice);
  }
 } finally {
  g.dispose();
 }

 // 2. Site chime playback gate: muted, zero-volume, hidden tab, or un-unlocked / non-running AudioContext all block
 assert.equal(
  canRingSiteChime({unlocked: true, muted: false, volume: 0.8, hidden: false, contextState: 'running', hasMasterGain: true}),
  true,
 );
 assert.equal(canRingSiteChime({unlocked: false, muted: false, volume: 0.8, contextState: 'running'}), false);
 assert.equal(canRingSiteChime({unlocked: true, muted: true, volume: 0.8, contextState: 'running'}), false);
 assert.equal(canRingSiteChime({unlocked: true, muted: false, volume: 0, contextState: 'running'}), false);
 assert.equal(canRingSiteChime({unlocked: true, muted: false, volume: 0.8, hidden: true, contextState: 'running'}), false);
 assert.equal(canRingSiteChime({unlocked: true, muted: false, volume: 0.8, contextState: 'suspended'}), false);
 assert.equal(canRingSiteChime({unlocked: true, muted: false, volume: 0.8, contextState: 'closed'}), false);
 assert.equal(canRingSiteChime({unlocked: true, muted: false, volume: 0.8, contextState: null}), false);
 assert.equal(
  canRingSiteChime({unlocked: true, muted: false, volume: 0.8, contextState: 'running', hasMasterGain: false}),
  false,
 );

 // 3. Untrusted or non-activating browser events cannot silently unlock AudioContext
 assert.equal(audioActivation({type: 'click', button: 0, isTrusted: false}, true), false);
 assert.equal(audioActivation({type: 'pointermove', pointerType: 'mouse', isTrusted: true}, true), false);
 assert.equal(audioActivation({type: 'keydown', isTrusted: true}, false), false);

 // 4. Solved-chimes Web Audio bus strictly refuses suspended/closed contexts and SiteNoteWindow blocks non-live replay
 const solved = createSolvedChimes();
 for (const k of SOLVED_PITCHES) solved.keep(k, makeSiteChime(k, SAMPLE_RATE).channels[0], SAMPLE_RATE);
 let startedNodes = 0;
 const makeMockCtx = (state: AudioContextState) =>
  ({
   state,
   currentTime: 1,
   createGain: () => ({gain: {value: 0}, connect() {}, disconnect() {}}),
   createBuffer: (_c: number, len: number) => ({getChannelData: () => new Float32Array(len)}),
   createBufferSource: () => ({
    connect() {},
    disconnect() {},
    start() {
     startedNodes++;
    },
    stop() {},
   }),
  }) as unknown as AudioContext;
 assert.equal(solved.play(makeMockCtx('suspended'), {} as AudioNode), false);
 assert.equal(solved.play(makeMockCtx('closed'), {} as AudioNode), false);
 assert.equal(startedNodes, 0);

 const noteWin = new SiteNoteWindow();
 noteWin.advance(3, 120, false); // paused / hidden / non-live
 assert.equal(noteWin.contains(120), false);
 noteWin.advance(3, 130, true); // resumed later: prior strike at tick 120 cannot retroactively replay
 assert.equal(noteWin.contains(120), false);
 assert.equal(noteWin.contains(130), true);
});
