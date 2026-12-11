import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { freshJourney } from '../src/game/campaign-types.ts';
import type { GameState } from '../src/game/contract.ts';
import { createLiveHud } from '../src/presentation/live-hud.ts';
import { carryPaperPress } from '../src/presentation/paper-press.ts';
import {
  COMBAT_DUCK_GAIN_SCALE,
  COMBAT_PRIORITY_WINDOW_MS,
  UI_AUDIO_BURST_WINDOW_MS,
  UI_AUDIO_MAX_BURST,
  UI_AUDIO_MIN_INTERVAL_MS,
  createUiAudioThrottle,
  isCombatPrimaryVoice,
} from '../src/fx/ui-audio-throttle.ts';

function stubBrowserEnv() {
  const saved = {
    window: Object.getOwnPropertyDescriptor(globalThis, 'window'),
    document: Object.getOwnPropertyDescriptor(globalThis, 'document'),
    navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
    matchMedia: Object.getOwnPropertyDescriptor(globalThis, 'matchMedia'),
  };
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  const win = {
    addEventListener(k: string, fn: (e: unknown) => void) {
      if (!listeners.has(k)) listeners.set(k, new Set());
      listeners.get(k)!.add(fn);
    },
    removeEventListener(k: string, fn: (e: unknown) => void) {
      listeners.get(k)?.delete(fn);
    },
    dispatchTrusted(k: string, ev: Record<string, unknown>) {
      for (const fn of listeners.get(k) ?? []) fn({ type: k, isTrusted: true, ...ev });
    },
    setTimeout,
    clearTimeout,
  };
  const doc = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: win });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userActivation: { isActive: true } } });
  return {
    win,
    restore() {
      for (const [k, d] of Object.entries(saved)) {
        if (d) Object.defineProperty(globalThis, k, d);
        else Reflect.deleteProperty(globalThis, k);
      }
    },
  };
}

test('T-UIF-004 positive: 100 consecutive live combat HUD updates coalesce cleanly and run without blocking', () => {
  const s = {
    tick: 1,
    epoch: 1,
    playing: true,
    paused: false,
    hero: { hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, x: 0, z: 0, phase: 'idle' },
    journey: freshJourney(),
    adds: [],
    events: [],
  };
  const g = { tea: 2, state: s };
  let clock = 0;
  let batchCallback: (() => void) | null = null;
  let notifications = 0;

  const hud = createLiveHud(
    g as unknown as Parameters<typeof createLiveHud>[0],
    (fn) => {
      batchCallback = fn;
      return () => {
        batchCallback = null;
      };
    },
    () => clock,
  );
  const unsub = hud.subscribe(() => {
    notifications++;
  });

  // 100 consecutive frames during combat: fractional stamina ticks + steady HP
  const t0 = performance.now();
  const baseVitals = hud.vitals();
  const baseProvisions = hud.provisions();
  for (let i = 0; i < 100; i++) {
    s.tick += 1;
    clock += 16; // 60fps frame step
    // Continuous fractional stamina drift (< 3 per frame) should coalesce to <= 1 per 2 ticks / 33ms
    s.hero.stamina = Math.max(0, 100 - (i + 1) * 0.6);
    batchCallback?.();
  }
  const elapsedMs = performance.now() - t0;

  assert.ok(elapsedMs < 50, `100 consecutive live HUD updates should stay fast (<50ms), got ${elapsedMs.toFixed(2)}ms`);
  assert.ok(notifications > 0 && notifications <= 55, `continuous stamina updates must coalesce, got ${notifications} notifications for 100 ticks`);
  assert.notEqual(hud.vitals(), baseVitals, 'vitals updated after stamina change');
  assert.equal(hud.provisions(), baseProvisions, 'unchanged provisions must keep object reference identity');

  // 100 identical steady frames must trigger zero redundant notifications
  const beforeSteady = notifications;
  const steadyVitals = hud.vitals();
  for (let i = 0; i < 100; i++) {
    clock += 16;
    batchCallback?.();
  }
  assert.equal(notifications, beforeSteady, 'identical frames must emit zero redundant HUD notifications');
  assert.equal(hud.vitals(), steadyVitals, 'unchanged vitals must keep object reference identity');
  unsub();
});

test('T-UIF-004 positive: UI CSS animations stay on compositor properties with reduced-motion and containment guards', () => {
  const cssDir = new URL('../src/presentation/', import.meta.url);
  const files = readdirSync(cssDir)
    .filter((f) => f.endsWith('.css'))
    .map((f) => ({ name: f, text: readFileSync(new URL(f, cssDir), 'utf8') }));
  files.push({ name: 'base.css', text: readFileSync(new URL('../src/base.css', import.meta.url), 'utf8') });

  const layoutPropRe = /(?:^|[;{]\s*)(width|height|top|left|right|bottom|margin(?:-(?:top|right|bottom|left))?|padding(?:-(?:top|right|bottom|left))?|font-size)\s*:/i;

  for (const { name, text } of files) {
    // Check @keyframes blocks do not animate layout-reflow properties
    const kfRe = /@keyframes\s+([\w-]+)\s*\{([\s\S]*?\})\s*\}/g;
    for (const match of text.matchAll(kfRe)) {
      const [, kfName, body] = match;
      assert.doesNotMatch(
        body,
        layoutPropRe,
        `${name} @keyframes ${kfName} must not animate layout-triggering properties`,
      );
    }

    // Check transition declarations do not transition `all` or layout properties
    const trRe = /transition(?:-property)?\s*:\s*([^;{}]+);/gi;
    for (const match of text.matchAll(trRe)) {
      const val = match[1];
      assert.doesNotMatch(
        val,
        /\b(all|width|height|top|left|right|bottom|margin|padding)\b/i,
        `${name} transition "${val.trim()}" must avoid layout properties or "all"`,
      );
    }
  }

  const paperPressCss = files.find((f) => f.name === 'paper-press.css')!.text;
  assert.match(paperPressCss, /contain:\s*layout style paint;/, 'paper-press flash should isolate layout/style/paint');
  assert.match(paperPressCss, /will-change:\s*scale,\s*opacity;/, 'paper-press flash should hint compositor layer');
  assert.match(paperPressCss, /@media\s*\(prefers-reduced-motion:\s*no-preference\)/);

  const fieldCss = files.find((f) => f.name === 'field.css')!.text;
  assert.match(
    fieldCss,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)/,
    'field.css must include prefers-reduced-motion fallback',
  );
});

test('T-UIF-004 positive: UI audio throttle enforces >=35ms debounce, burst cap, and combat-SFX priority ducking', () => {
  assert.ok(UI_AUDIO_MIN_INTERVAL_MS >= 35, `min interval must be >= 35ms, got ${UI_AUDIO_MIN_INTERVAL_MS}`);
  assert.ok(isCombatPrimaryVoice('hit') && isCombatPrimaryVoice('parry') && isCombatPrimaryVoice('block'));
  assert.equal(isCombatPrimaryVoice('ui_tab'), false);

  let nowMs = 1000;
  const throttle = createUiAudioThrottle({ now: () => nowMs });

  // Rapid 10 clicks on same kind within 18ms -> only 1 allowed
  let allowedCount = 0;
  for (let i = 0; i < 10; i++) {
    const res = throttle.acquire('ui_tab', 0.43);
    if (res.allowed) {
      allowedCount++;
      assert.equal(res.gain, 0.43);
      assert.equal(res.ducked, false);
    } else {
      assert.equal(res.reason, 'kind-throttle');
    }
    nowMs += 2;
  }
  assert.equal(allowedCount, 1, 'rapid repeated clicks within <40ms must collapse to 1 playback');

  // After >= 40ms elapses from initial click, next ui_tab succeeds
  nowMs = 1000 + UI_AUDIO_MIN_INTERVAL_MS;
  const afterWindow = throttle.acquire('ui_tab', 0.43);
  assert.equal(afterWindow.allowed, true);
  assert.equal(afterWindow.ducked, false);

  // Burst cap across distinct UI kinds within burst window
  const burstThrottle = createUiAudioThrottle({ now: () => nowMs });
  const kinds = ['ui_open', 'ui_close', 'ui_tab', 'ui_deny', 'quest_ping', 'ui_equip', 'extra_1', 'extra_2'];
  let burstAllowed = 0;
  let burstCapped = 0;
  for (const k of kinds) {
    const r = burstThrottle.acquire(k, 0.5);
    if (r.allowed) burstAllowed++;
    else if (r.reason === 'burst-cap') burstCapped++;
  }
  assert.equal(burstAllowed, UI_AUDIO_MAX_BURST);
  assert.equal(burstCapped, kinds.length - UI_AUDIO_MAX_BURST);

  // After burst window passes, UI audio recovers
  nowMs += UI_AUDIO_BURST_WINDOW_MS + 1;
  assert.equal(burstThrottle.acquire('ui_open', 0.5).allowed, true);

  // Combat priority: active combat SFX ducks UI SFX without blocking combat
  throttle.noteCombat('parry', nowMs);
  const duringCombat = throttle.acquire('quest_ping', 0.62, nowMs + 10);
  assert.equal(duringCombat.allowed, true);
  assert.equal(duringCombat.ducked, true);
  assert.ok(Math.abs(duringCombat.gain - 0.62 * COMBAT_DUCK_GAIN_SCALE) < 1e-6);

  // After combat priority window expires, UI gain returns to normal
  const afterCombat = throttle.acquire('quest_ping', 0.62, nowMs + COMBAT_PRIORITY_WINDOW_MS + 20);
  assert.equal(afterCombat.allowed, true);
  assert.equal(afterCombat.ducked, false);
  assert.equal(afterCombat.gain, 0.62);
});

test('T-UIF-004 positive & negative: createFieldAudio throttles rapid UI taps and stays silent/error-free when muted or WebAudio missing', async () => {
  const { registerHooks } = await import('node:module');
  const env = stubBrowserEnv();
  let playCalls = 0;
  const playedVolumes: number[] = [];
  let nextId = 1;

  class MockHowl {
    state() { return 'loaded'; }
    play() { playCalls++; return nextId++; }
    volume(v?: number) { if (typeof v === 'number') playedVolumes.push(v); return 0.5; }
    rate() { return this; }
    stereo() { return this; }
    stop() { return this; }
    mute() { return this; }
    unload() { return this; }
    fade() { return this; }
    playing() { return false; }
  }
  const mockHowler: {
    ctx: { state: string; resume: () => Promise<void> } | null;
    masterGain: Record<string, unknown>;
    usingWebAudio: boolean;
    volume: () => number;
  } = {
    ctx: null,
    masterGain: {},
    usingWebAudio: false,
    volume: () => 0.75,
  };
  const globalShimKey = '__tUif004Mixer';
  const prevShim = Object.getOwnPropertyDescriptor(globalThis, globalShimKey);
  Object.defineProperty(globalThis, globalShimKey, {
    configurable: true,
    writable: true,
    value: { Howl: MockHowl, Howler: mockHowler },
  });
  const moduleUrl = 'data:text/javascript,' + encodeURIComponent(`export const {Howl,Howler}=globalThis.${globalShimKey};`);
  const hook = registerHooks({
    resolve(spec, ctx, next) {
      if (spec === 'howler') return { url: moduleUrl, shortCircuit: true };
      try {
        return next(spec, ctx);
      } catch (e) {
        if (spec.startsWith('.') && !/\.[\w]+$/.test(spec)) return next(spec + '.ts', ctx);
        throw e;
      }
    },
  });

  const { createFieldAudio } = await import('../src/fx/audio.ts');
  hook.deregister();

  const audio = createFieldAudio();
  const s = {
    tick: 12,
    epoch: 1,
    playing: true,
    paused: false,
    hero: { hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, x: 0, z: 0, phase: 'idle' },
    journey: freshJourney(),
    adds: [],
    events: [],
  } as unknown as GameState;

  try {
    // 1. Negative guard: missing WebAudio context -> zero throws, zero playCalls, zero throttle writes
    mockHowler.usingWebAudio = false;
    mockHowler.ctx = null;
    env.win.dispatchTrusted('pointerdown', { pointerType: 'mouse', button: 0 });
    audio.unlock();

    for (let i = 0; i < 10; i++) {
      assert.equal(audio.playUiSfx('ui_open', { tick: s.tick }), false);
      audio.playPackMenu('ui_tab', s.tick);
      audio.playQuestPing(s, 'route');
      audio.playUiDeny(s);
    }
    assert.equal(playCalls, 0, 'missing WebAudio must spawn zero audio nodes');
    assert.equal(audio.inspect().errors.length, 0);
    assert.equal(audio.inspect().uiThrottle.accepted, 0);
    assert.equal(audio.inspect().uiThrottle.dropped, 0);

    // 2. Negative guard: WebAudio running, but muted -> zero throws, zero playCalls, zero throttle writes
    mockHowler.usingWebAudio = true;
    mockHowler.ctx = { state: 'running', resume: () => Promise.resolve() };
    audio.setMuted(true);
    for (let i = 0; i < 10; i++) {
      assert.equal(audio.playUiSfx('ui_open', { tick: s.tick }), false);
      audio.playPackMenu('ui_tab', s.tick);
      audio.playQuestPing(s, 'on');
    }
    assert.equal(playCalls, 0, 'muted state must spawn zero audio nodes');
    assert.equal(audio.inspect().uiThrottle.accepted, 0);
    assert.equal(audio.inspect().uiThrottle.dropped, 0);

    // 3. Positive: unmuted rapid UI clicks throttle to 1 per kind (no audio node storm)
    audio.setMuted(false);
    let openAccepted = 0;
    for (let i = 0; i < 12; i++) {
      if (audio.playUiSfx('ui_open', { tick: s.tick })) openAccepted++;
      audio.playPackMenu('ui_tab', s.tick);
    }
    assert.equal(openAccepted, 1, '12 rapid ui_open calls in tight loop must collapse to 1');
    assert.equal(playCalls, 2, '12 rapid ui_open + 12 rapid ui_tab must spawn only 2 audio plays total');
    assert.ok(audio.inspect().uiThrottle.dropped >= 22, 'excess rapid UI taps must be dropped by throttle');
    assert.equal(audio.inspect().errors.length, 0);

    // 4. Negative guard: carryPaperPress with reduced-motion or absent matchMedia does zero DOM work and never throws
    let domCreated = 0;
    const fakeButton = {
      disabled: false,
      getAttribute: () => null,
      closest: () => ({ querySelector: () => null, append: () => { domCreated++; } }),
      ownerDocument: { createElement: () => { domCreated++; return {}; } },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 64, height: 32 }),
    } as unknown as HTMLButtonElement;

    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
    carryPaperPress(fakeButton);
    Reflect.deleteProperty(globalThis, 'matchMedia');
    carryPaperPress(fakeButton);
    assert.equal(domCreated, 0, 'reduced-motion or missing matchMedia must not create press-carry DOM nodes');
  } finally {
    audio.destroy();
    if (prevShim) Object.defineProperty(globalThis, globalShimKey, prevShim);
    else Reflect.deleteProperty(globalThis, globalShimKey);
    env.restore();
  }
});
