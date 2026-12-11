import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  HIT_LIMITER_CONFIG,
  compressLinearPeak,
  createCombatHitLimiter,
  ensureMasterBusLimiter,
} from '../src/fx/hit-limiter.ts';

test('T-CHK-024 (positive): single hit keeps full 1.0 gain; 3-6 multi-hits within <= 40ms attenuate & cap at 3 voices', () => {
  let clock = 1000;
  const limiter = createCombatHitLimiter(() => clock);

  // 1. Single monster hit: full clarity & volume (scale = 1.0)
  const solo = limiter.admit('hit', 100, clock);
  assert.deepEqual(solo, { allowed: true, gainScale: 1.0, activeInWindow: 1 });

  // After > 40ms & >= 3 ticks, next single hit is also full 1.0
  clock += 60;
  const soloLater = limiter.admit('hit', 104, clock);
  assert.deepEqual(soloLater, { allowed: true, gainScale: 1.0, activeInWindow: 1 });

  // 2. Burst of 6 hits within 32ms (ticks 200..202): 1st=1.0, 2nd=0.65, 3rd=0.45, 4th..6th throttled
  clock = 2000;
  const burstVoices = ['hit', 'heavy', 'shell', 'interrupt', 'hit', 'hurt'] as const;
  const burstTicks = [200, 200, 201, 201, 202, 202];
  const results = burstVoices.map((v, idx) => limiter.admit(v, burstTicks[idx], clock + idx * 6));

  assert.equal(results[0].allowed, true);
  assert.equal(results[0].gainScale, 1.0);
  assert.equal(results[1].allowed, true);
  assert.equal(results[1].gainScale, 0.65);
  assert.equal(results[2].allowed, true);
  assert.equal(results[2].gainScale, 0.45);
  for (const dropped of results.slice(3)) {
    assert.equal(dropped.allowed, false);
    assert.equal(dropped.gainScale, 0);
  }
  const stats = limiter.inspect();
  assert.equal(stats.activeInWindow, HIT_LIMITER_CONFIG.maxConcurrent);
  assert.equal(stats.throttled, 3);

  // Non-combat voices (e.g. ui_open, claim) are never attenuated or throttled by combat hit limiter
  const ui = limiter.admit('ui_open', 202, clock + 32);
  assert.equal(ui.allowed, true);
  assert.equal(ui.gainScale, 1.0);
});

test('T-CHK-024 (positive): WebAudio master bus DynamicsCompressorNode attaches once with soft-limiter params and detaches cleanly', () => {
  const connections: Array<[string, string]> = [];
  const createdParams: Record<string, number> = {};
  let compressorCount = 0;

  const destination = { id: 'destination' } as unknown as AudioDestinationNode;
  const makeParam = (name: string) => ({
    value: 0,
    setValueAtTime(v: number) {
      this.value = v;
      createdParams[name] = v;
    },
  });

  const ctx = {
    state: 'running',
    currentTime: 0,
    destination,
    createDynamicsCompressor() {
      compressorCount++;
      return {
        id: 'compressor',
        threshold: makeParam('threshold'),
        knee: makeParam('knee'),
        ratio: makeParam('ratio'),
        attack: makeParam('attack'),
        release: makeParam('release'),
        connect(target: { id?: string }) {
          connections.push(['compressor', target.id ?? 'unknown']);
        },
        disconnect() {
          connections.push(['compressor:disconnect', 'all']);
        },
      } as unknown as DynamicsCompressorNode;
    },
  } as unknown as AudioContext;

  const masterGain = {
    id: 'masterGain',
    connect(target: { id?: string }) {
      connections.push(['masterGain', target.id ?? 'unknown']);
    },
    disconnect(target?: { id?: string }) {
      connections.push(['masterGain:disconnect', target?.id ?? 'all']);
    },
  } as unknown as GainNode;

  const h1 = ensureMasterBusLimiter(ctx, masterGain);
  const h2 = ensureMasterBusLimiter(ctx, masterGain);
  assert.ok(h1, 'bus limiter handle should be created');
  assert.equal(h1, h2, 'repeated attach must be idempotent without leaking duplicate compressor nodes');
  assert.equal(compressorCount, 1);

  assert.equal(createdParams.threshold, HIT_LIMITER_CONFIG.compressor.threshold);
  assert.equal(createdParams.knee, HIT_LIMITER_CONFIG.compressor.knee);
  assert.equal(createdParams.ratio, HIT_LIMITER_CONFIG.compressor.ratio);
  assert.equal(createdParams.attack, HIT_LIMITER_CONFIG.compressor.attack);
  assert.equal(createdParams.release, HIT_LIMITER_CONFIG.compressor.release);
  assert.deepEqual(connections, [
    ['masterGain:disconnect', 'all'],
    ['masterGain', 'compressor'],
    ['compressor', 'destination'],
  ]);

  h1!.detach();
  assert.deepEqual(connections.slice(3), [
    ['masterGain:disconnect', 'compressor'],
    ['compressor:disconnect', 'all'],
    ['masterGain', 'destination'],
  ]);
});

test('T-CHK-024 (end-to-end & negative guard): createFieldAudio limits 6-enemy burst peak < 1.0, preserves solo hit, and leaks zero nodes when muted or spamming', async () => {
  const { registerHooks } = await import('node:module');

  let fakeNow = 5000;
  let compressorCreates = 0;
  let compressorDisconnects = 0;
  let unloadedHowls = 0;
  const played: Array<{ vol: number; rate: number; pan: number }> = [];
  const listeners = new Map<string, Set<(e: unknown) => void>>();

  class FakeHowl {
    private vol = 0.7;
    private loop: boolean;
    constructor(opts?: { loop?: boolean }) {
      this.loop = !!opts?.loop;
    }
    state() {
      return 'loaded';
    }
    playing() {
      return false;
    }
    play() {
      if (this.loop) return 0;
      played.push({ vol: this.vol, rate: 1, pan: 0 });
      return played.length;
    }
    volume(v?: number, id?: number) {
      if (v !== undefined) {
        this.vol = v;
        if (id && played[id - 1]) played[id - 1].vol = v;
      }
      return this.vol;
    }
    rate(r: number, id: number) {
      if (id && played[id - 1]) played[id - 1].rate = r;
    }
    stereo(p: number, id: number) {
      if (id && played[id - 1]) played[id - 1].pan = p;
    }
    stop() {}
    mute() {}
    fade() {}
    unload() {
      unloadedHowls++;
    }
  }

  const destination = { id: 'dest' };
  const fakeCtx = {
    state: 'running',
    currentTime: 0,
    destination,
    resume: () => Promise.resolve(),
    createDynamicsCompressor() {
      compressorCreates++;
      const param = () => ({ value: 0, setValueAtTime(v: number) { this.value = v; } });
      return {
        threshold: param(),
        knee: param(),
        ratio: param(),
        attack: param(),
        release: param(),
        connect() {},
        disconnect() {
          compressorDisconnects++;
        },
      };
    },
  };
  const fakeMasterGain = { connect() {}, disconnect() {} };
  const shim = {
    Howl: FakeHowl,
    Howler: {
      ctx: fakeCtx,
      masterGain: fakeMasterGain,
      usingWebAudio: true,
      volume() {
        return 1;
      },
    },
  };

  const globals = {
    __tChk024Mixer: shim,
    window: {
      performance: { now: () => fakeNow },
      setTimeout: (fn: () => void) => {
        fn();
        return 1;
      },
      clearTimeout: () => {},
      addEventListener(k: string, fn: (e: unknown) => void) {
        if (!listeners.has(k)) listeners.set(k, new Set());
        listeners.get(k)!.add(fn);
      },
      removeEventListener(k: string, fn: (e: unknown) => void) {
        listeners.get(k)?.delete(fn);
      },
    },
    document: { hidden: false },
    navigator: { userActivation: { isActive: true } },
  };
  const prev = Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
  for (const [k, val] of Object.entries(globals)) {
    Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: val });
  }

  const modUrl = 'data:text/javascript,' + encodeURIComponent('export const {Howl,Howler}=globalThis.__tChk024Mixer;');
  const hook = registerHooks({
    resolve(spec, ctx, next) {
      if (spec === 'howler') return { url: modUrl, shortCircuit: true };
      try {
        return next(spec, ctx);
      } catch (e) {
        if (spec.startsWith('.') && !/\.[\w]+$/.test(spec)) return next(spec + '.ts', ctx);
        throw e;
      }
    },
  });

  try {
    const { createFieldAudio, voice } = await import('../src/fx/audio.ts?tchk024=1');
    hook.deregister();

    const audio = createFieldAudio();
    for (const fn of listeners.get('pointerdown') ?? []) {
      fn({ type: 'pointerdown', isTrusted: true, pointerType: 'mouse', button: 0 });
    }
    audio.unlock();

    let nextId = 1;
    const makeRt = (tick: number, events: Array<{ kind: string; tick: number; x?: number }>) =>
      ({
        state: {
          playing: true,
          paused: false,
          epoch: 1,
          tick,
          hero: { x: 0, y: 0, z: 0 },
          journey: { region: 'land', island: 'morning-moss', flags: [], volume: 1 },
          events: events.map((ev) => ({
            id: nextId++,
            epoch: 1,
            tick: ev.tick,
            kind: ev.kind,
            source: 'hero',
            target: 'foe',
            x: ev.x ?? 1,
            y: 0,
            z: 0,
            nx: 0,
            nz: 1,
            variant: 0,
          })),
        },
      }) as Parameters<typeof audio.sync>[0];

    // 1. Solo hit keeps full 0.77 volume
    audio.sync(makeRt(10, [{ kind: 'hit', tick: 10 }]));
    assert.equal(played.length, 1);
    assert.ok(Math.abs(played[0].vol - 0.77) < 1e-6, `solo hit volume should stay 0.77, got ${played[0].vol}`);
    assert.equal(audio.inspect().busLimiterAttached, true);
    assert.equal(compressorCreates, 1);

    // 2. 6-monster burst within 25ms (ticks 50..52): capped at 3 voices with progressive attenuation
    played.length = 0;
    fakeNow += 200;
    audio.sync(
      makeRt(52, [
        { kind: 'hit', tick: 50 },
        { kind: 'heavy-impact', tick: 50 },
        { kind: 'hit', tick: 51 },
        { kind: 'break', tick: 51 },
        { kind: 'hit', tick: 52 },
        { kind: 'interrupt', tick: 52 },
      ]),
    );
    assert.equal(played.length, 3, '6-enemy burst within <= 40ms must cap at 3 concurrent voices');
    assert.ok(Math.abs(played[0].vol - 0.77 * 1.0) < 1e-6);
    assert.ok(Math.abs(played[1].vol - 0.77 * 0.65) < 1e-6);
    assert.ok(Math.abs(played[2].vol - 0.77 * 0.45) < 1e-6);

    // Verify actual synthesized PCM peak of the 3 admitted hits + compressor stays strictly < 1.0 (no clipping),
    // while 6 unattenuated raw hits would clip > 1.0.
    const hitPcm = voice('hit').channels[0];
    const heavyPcm = voice('heavy').channels[0];
    const peakOf = (buf: Float32Array) => {
      let m = 0;
      for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]));
      return m;
    };
    const rawSixSumPeak = 6 * 0.77 * peakOf(hitPcm);
    assert.ok(rawSixSumPeak > 1.0, `sanity: 6 unattenuated hits clip (${rawSixSumPeak.toFixed(2)})`);

    const limitedLinearPeak =
      played[0].vol * peakOf(hitPcm) +
      played[1].vol * peakOf(heavyPcm) +
      played[2].vol * peakOf(hitPcm);
    const busOutputPeak = compressLinearPeak(limitedLinearPeak);
    assert.ok(
      busOutputPeak < 0.98,
      `compressed multi-hit bus peak must stay strictly below 1.0 clipping threshold, got ${busOutputPeak.toFixed(3)}`,
    );

    // 3. Negative guard: muted state spawns ZERO audio nodes and does not mutate limiter counts
    played.length = 0;
    const beforeMuted = audio.inspect().hitLimiter;
    audio.setMuted(true);
    for (let i = 0; i < 20; i++) {
      fakeNow += 5;
      audio.sync(makeRt(100 + i, [{ kind: 'hit', tick: 100 + i }]));
    }
    assert.equal(played.length, 0, 'muted bursts must not spawn any audio playback nodes');
    assert.equal(audio.inspect().hitLimiter.admitted, beforeMuted.admitted);

    // 4. Negative guard: sustained high-frequency combo keeps sliding window bounded <= maxConcurrent
    audio.setMuted(false);
    for (let i = 0; i < 60; i++) {
      fakeNow += 16;
      audio.sync(makeRt(200 + i, [{ kind: 'hit', tick: 200 + i }]));
      assert.ok(
        audio.inspect().hitLimiter.activeInWindow <= HIT_LIMITER_CONFIG.maxConcurrent,
        'active window must stay bounded by maxConcurrent',
      );
    }

    // 5. Destroy cleanly disconnects compressor and unloads Howl instances
    audio.destroy();
    assert.equal(compressorDisconnects, 1, 'destroy() must disconnect master bus compressor');
    assert.ok(unloadedHowls > 0, 'destroy() must unload Howl instances');
    assert.equal(audio.inspect().busLimiterAttached, false);
  } finally {
    hook.deregister();
    for (const [k, desc] of prev) {
      if (desc) Object.defineProperty(globalThis, k, desc);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
});
