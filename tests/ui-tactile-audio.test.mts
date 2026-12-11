import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { Howl, Howler } from 'howler';
import {
  UI_TACTILE_VOICES,
  UI_THROTTLE_MS,
  createFieldAudio,
  resolveNpcSyllableRate,
  synthesizeNpcSyllable,
  voice,
  type UiTactileVoice,
} from '../src/fx/audio.ts';
import type { GameState } from '../src/game/contract.ts';
import type { KeeperSpeech } from '../src/game/npc-dialogue.ts';

function sha256(samples: Float32Array): string {
  return createHash('sha256')
    .update(Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength))
    .digest('hex');
}

function makeTestSpeech(asset: string, text = '你好，旅人！'): KeeperSpeech {
  return {
    id: 42,
    epoch: 3,
    island: 'morning-moss',
    name: asset,
    asset,
    tint: '#557766',
    mark: 'shell',
    text,
    until: 500,
    site: { x: 2, z: 2 },
    speaker: { x: 3, z: 2 },
    openedAt: 10,
    pageAt: 10,
    page: 0,
    pages: [{ text, glyphs: [...text] }],
    revealed: false,
  };
}

function makeTestState(overrides: Partial<GameState> = {}): GameState {
  return {
    epoch: 3,
    tick: 120,
    playing: true,
    paused: true,
    hero: { x: 0, y: 0, z: 0 } as GameState['hero'],
    events: [],
    journey: {
      island: 'morning-moss',
      region: 'land',
      volume: 1,
      keys: [],
      flags: [],
      ending: 'unlit',
    } as unknown as GameState['journey'],
    ...overrides,
  } as GameState;
}

interface MockAudioEnv {
  triggerTrustedGesture(): void;
  setHidden(hidden: boolean): void;
  setContextState(state: AudioContextState): void;
  plays: Array<{ src: string; volume: number; rate: number; stereo: number }>;
  restore(): void;
}

function installMockAudioEnv(): MockAudioEnv {
  const listeners = new Map<string, Set<(e: Event) => void>>();
  let hidden = false;
  let playSeq = 0;
  const plays: Array<{ src: string; volume: number; rate: number; stereo: number }> = [];
  const playById = new Map<number, (typeof plays)[number]>();

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDocument = (globalThis as Record<string, unknown>).document;
  const prevNavigator = (globalThis as Record<string, unknown>).navigator;

  const mockWindow = {
    addEventListener(type: string, fn: (e: Event) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (e: Event) => void) {
      listeners.get(type)?.delete(fn);
    },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };

  const mockDocument = {
    get hidden() {
      return hidden;
    },
    addEventListener() {},
    removeEventListener() {},
  };

  const mockNavigator = {
    userActivation: { isActive: true },
  };

  Object.defineProperty(globalThis, 'window', { value: mockWindow, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: mockDocument, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { value: mockNavigator, configurable: true, writable: true });

  const mockCtx = {
    state: 'running' as AudioContextState,
    resume: () => Promise.resolve(),
    destination: {},
    createBuffer: () => ({}),
    createBufferSource: () => ({ buffer: null, connect() {}, start() {}, stop() {} }),
  };

  const prevUsingWebAudio = Howler.usingWebAudio;
  const prevCtx = Howler.ctx;
  const prevMasterGain = Howler.masterGain;
  const prevProtoLoad = Howl.prototype.load;
  const prevProtoState = Howl.prototype.state;
  const prevProtoPlay = Howl.prototype.play;
  const prevProtoVolume = Howl.prototype.volume;
  const prevProtoRate = Howl.prototype.rate;
  const prevProtoStereo = Howl.prototype.stereo;
  const prevProtoMute = Howl.prototype.mute;
  const prevProtoUnload = Howl.prototype.unload;
  const prevProtoStop = Howl.prototype.stop;

  Howler.usingWebAudio = true;
  Howler.ctx = mockCtx as unknown as AudioContext;
  Howler.masterGain = {} as GainNode;

  Howl.prototype.load = function () {
    return this;
  };
  Howl.prototype.state = function () {
    return 'loaded';
  };
  Howl.prototype.play = function () {
    const id = ++playSeq;
    const src = String((this as unknown as { _src?: string[] })._src?.[0] ?? '');
    const rec = { src, volume: 1, rate: 1, stereo: 0 };
    plays.push(rec);
    playById.set(id, rec);
    return id;
  };
  Howl.prototype.volume = function (vol?: number, id?: number) {
    if (typeof vol === 'number' && typeof id === 'number') {
      const rec = playById.get(id);
      if (rec) rec.volume = vol;
      return this;
    }
    return 1 as unknown as Howl;
  };
  Howl.prototype.rate = function (rate?: number, id?: number) {
    if (typeof rate === 'number' && typeof id === 'number') {
      const rec = playById.get(id);
      if (rec) rec.rate = rate;
      return this;
    }
    return 1 as unknown as Howl;
  };
  Howl.prototype.stereo = function (pan?: number, id?: number) {
    if (typeof pan === 'number' && typeof id === 'number') {
      const rec = playById.get(id);
      if (rec) rec.stereo = pan;
    }
    return this;
  };
  Howl.prototype.mute = function () {
    return this;
  };
  Howl.prototype.unload = function () {
    return this;
  };
  Howl.prototype.stop = function () {
    return this;
  };

  return {
    triggerTrustedGesture() {
      const evt = { type: 'pointerdown', pointerType: 'mouse', button: 0, isTrusted: true } as unknown as Event;
      for (const fn of listeners.get('pointerdown') ?? []) fn(evt);
    },
    setHidden(next: boolean) {
      hidden = next;
    },
    setContextState(state: AudioContextState) {
      mockCtx.state = state;
    },
    plays,
    restore() {
      Howler.usingWebAudio = prevUsingWebAudio;
      Howler.ctx = prevCtx;
      Howler.masterGain = prevMasterGain;
      Howl.prototype.load = prevProtoLoad;
      Howl.prototype.state = prevProtoState;
      Howl.prototype.play = prevProtoPlay;
      Howl.prototype.volume = prevProtoVolume;
      Howl.prototype.rate = prevProtoRate;
      Howl.prototype.stereo = prevProtoStereo;
      Howl.prototype.mute = prevProtoMute;
      Howl.prototype.unload = prevProtoUnload;
      Howl.prototype.stop = prevProtoStop;
      Object.defineProperty(globalThis, 'window', { value: prevWindow, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'document', { value: prevDocument, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'navigator', { value: prevNavigator, configurable: true, writable: true });
    },
  };
}

test('all 7 UI tactile voices are exported and synthesize distinct finite anti-pop offline PCM', () => {
  assert.deepEqual(UI_TACTILE_VOICES, [
    'ui_open',
    'ui_close',
    'ui_tab',
    'ui_equip',
    'ui_deny',
    'npc_syllable',
    'quest_done',
  ]);

  const hashes = new Set<string>();
  for (const kind of UI_TACTILE_VOICES) {
    assert.ok(UI_THROTTLE_MS[kind] > 0, `throttle defined for ${kind}`);
    const wav = voice(kind);
    assert.equal(wav.sampleRate, 22050, `${kind} sampleRate`);
    assert.equal(wav.channels.length, 1, `${kind} mono channel`);
    const pcm = wav.channels[0];
    assert.ok(pcm.length > 500, `${kind} non-trivial length`);
    assert.ok(pcm.every(Number.isFinite), `${kind} finite samples`);
    assert.ok(pcm.some((x) => Math.abs(x) > 0.08), `${kind} audible peak`);
    assert.ok(pcm.every((x) => Math.abs(x) < 0.99), `${kind} no hard clipping`);
    assert.ok(Math.abs(pcm[0]) < 0.05, `${kind} soft anti-pop attack`);
    assert.equal(Math.abs(pcm[pcm.length - 1]), 0, `${kind} zero tail anti-pop release`);
    hashes.add(sha256(pcm));
  }
  assert.equal(hashes.size, UI_TACTILE_VOICES.length, 'each of the 7 UI tactile voices has a unique waveform');
});

test('npc_syllable supports speaker/timbre hints and Animal-Crossing-style pitch variation', () => {
  const frog = synthesizeNpcSyllable('frog');
  const ake = synthesizeNpcSyllable('ake');
  const fox = synthesizeNpcSyllable('fox');
  const customA = synthesizeNpcSyllable({ speaker: 'lantern-guide', seed: 11 });
  const customB = synthesizeNpcSyllable({ speaker: 'lantern-guide', seed: 29, pitch: 1.15 });

  assert.ok(frog.pitch < ake.pitch && ake.pitch < fox.pitch, 'keeper timbre pitch hierarchy preserved');
  assert.notEqual(sha256(customA.channels[0]), sha256(customB.channels[0]), 'different seeds/pitches produce distinct syllables');
  assert.equal(customA.channels[0][0], 0);
  assert.equal(Math.abs(customA.channels[0][customA.channels[0].length - 1]), 0);

  const r1 = resolveNpcSyllableRate({ speaker: 'fox', seed: 1 });
  const r2 = resolveNpcSyllableRate({ speaker: 'fox', seed: 2 });
  const r3 = resolveNpcSyllableRate({ speaker: 'new-islander', seed: 3, pitch: 1.2 });
  assert.equal(r1.voice, 'ink_fox');
  assert.notEqual(r1.rate, r2.rate, 'randomized pitch varies across syllables');
  assert.equal(r3.voice, 'npc_syllable');
  assert.ok(r3.rate >= 0.72 && r3.rate <= 1.45, 'rate clamped within safe audible bounds');
});

test('createFieldAudio registers and triggers all 7 UI tactile voices with throttling and guards', () => {
  const env = installMockAudioEnv();
  const audio = createFieldAudio();
  try {
    // 1. Negative guard: before first-touch activation & unlock, everything is silent and error-free.
    assert.equal(audio.inspect().unlocked, false);
    audio.unlock(); // no trusted gesture yet
    assert.equal(audio.inspect().unlocked, false);
    for (const kind of UI_TACTILE_VOICES) {
      assert.equal(audio.playUiSfx(kind, { tick: 10, now: 1000 }), false, `${kind} blocked before unlock`);
    }
    assert.equal(audio.playNpcSyllable('ake', { tick: 10, now: 1000 }), false);
    assert.equal(env.plays.length, 0);

    // 2. Positive: trusted first-touch activation + unlock enables all 7 UI voices.
    env.triggerTrustedGesture();
    audio.unlock();
    const info = audio.inspect();
    assert.equal(info.unlocked, true);
    assert.deepEqual(info.uiVoices, [...UI_TACTILE_VOICES]);

    let now = performance.now() - 20_000;
    for (const kind of UI_TACTILE_VOICES) {
      const ok = audio.playUiSfx(kind, { tick: 20, now, hint: kind === 'npc_syllable' ? { speaker: 'fox', seed: 5 } : undefined });
      assert.equal(ok, true, `${kind} triggers after unlock`);
      // Immediate duplicate within throttle window is suppressed.
      assert.equal(
        audio.playUiSfx(kind, { tick: 20, now: now + Math.max(1, UI_THROTTLE_MS[kind] - 10) }),
        false,
        `${kind} throttled within ${UI_THROTTLE_MS[kind]}ms`,
      );
      now += UI_THROTTLE_MS[kind] + 500;
    }

    const playedKinds = audio.inspect().starts.map((s) => s.kind);
    for (const kind of UI_TACTILE_VOICES) {
      assert.ok(playedKinds.includes(kind), `starts log includes ${kind}`);
    }
    assert.equal(env.plays.length, UI_TACTILE_VOICES.length);

    // 3. Direct npc_syllable supports custom/unknown speaker hints with stereo pan & pitch variation,
    // while stale/unattached dialogue speech in playNpcInk stays strictly silent.
    const liveState = makeTestState({ paused: false });
    const customSpeech = makeTestSpeech('harbor-child', '喂！');
    const beforeNpc = env.plays.length;
    assert.equal(
      audio.playNpcSyllable({ speaker: 'harbor-child', pitch: 1.12, seed: 19 }, { tick: 25, pan: 0.2, now: performance.now() }),
      true,
    );
    assert.equal(env.plays.length, beforeNpc + 1);
    assert.ok(env.plays.at(-1)!.rate >= 0.72 && env.plays.at(-1)!.rate <= 1.45);
    assert.equal(env.plays.at(-1)!.stereo, 0.2);
    // Unattached/stale dialogue line must not speak.
    audio.playNpcInk(liveState, customSpeech, 1);
    assert.equal(env.plays.length, beforeNpc + 1);

    // 4. Negative guard: muted state suppresses all 7 voices with zero errors and no delayed replay.
    const beforeMute = env.plays.length;
    audio.setMuted(true);
    now += 1000;
    for (const kind of UI_TACTILE_VOICES) {
      assert.equal(audio.playUiSfx(kind, { tick: 30, now }), false, `${kind} silent when muted`);
    }
    audio.playPackMenu('ui_open', 30);
    audio.playUiDeny(makeTestState({ paused: true }));
    audio.playVoyagePaper({ sheet: 'pause', stage: 'open' }, makeTestState({ paused: true }));
    audio.playQuestDone({ from: 'a', to: 'b', epoch: 3, tick: 120 }, makeTestState({ paused: false }));
    assert.equal(env.plays.length, beforeMute, 'no sound played while muted');

    // Unmuting does not replay suppressed sounds.
    audio.setMuted(false);
    assert.equal(env.plays.length, beforeMute, 'unmuting never replays queued sounds');

    // 5. Negative guard: hidden document or suspended AudioContext suppresses output cleanly.
    now += 1000;
    env.setHidden(true);
    assert.equal(audio.playUiSfx('ui_open', { tick: 40, now }), false);
    env.setHidden(false);
    env.setContextState('suspended');
    now += 1000;
    assert.equal(audio.playUiSfx('ui_tab', { tick: 41, now }), false);
    assert.equal(env.plays.length, beforeMute);
    assert.equal(audio.inspect().errors.length, 0);
  } finally {
    audio.destroy();
    env.restore();
  }
});
