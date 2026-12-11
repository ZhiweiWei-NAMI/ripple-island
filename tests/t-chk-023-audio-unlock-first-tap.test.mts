import test from "node:test";
import assert from "node:assert/strict";
import {
  audioActivation,
  canWakeAudio,
  createAudioUnlockController,
  onAudioActivation,
  primeSilentAudioBuffer,
  resolveAudioContextCtor,
  type UnlockableAudioContext,
} from "../src/fx/audio-activation.ts";

function makeFakeAudioContext(initialState: string = "suspended") {
  let state = initialState;
  const stateListeners = new Set<() => void>();
  let resumeCalls = 0;
  let silentBuffersStarted = 0;
  const gainValues: number[] = [];
  let bufferLengths: number[] = [];
  let rejectNextResume = false;

  const destination = { kind: "destination" } as unknown as AudioNode;
  const ctx: UnlockableAudioContext & {
    setRejectNextResume(v: boolean): void;
    triggerStateChange(next: string): void;
    stats(): {
      state: string;
      resumeCalls: number;
      silentBuffersStarted: number;
      gainValues: number[];
      bufferLengths: number[];
      stateListenerCount: number;
    };
  } = {
    get state() {
      return state;
    },
    sampleRate: 44100,
    destination,
    createBuffer(channels: number, length: number, sampleRate: number) {
      assert.equal(channels, 1);
      assert.equal(sampleRate, 44100);
      bufferLengths.push(length);
      return { length, numberOfChannels: channels, sampleRate } as unknown as AudioBuffer;
    },
    createGain() {
      const gainParam = {
        _value: 1,
        get value() {
          return this._value;
        },
        set value(v: number) {
          this._value = v;
          gainValues.push(v);
        },
      };
      return {
        gain: gainParam,
        connect(target: unknown) {
          assert.equal(target, destination);
        },
      } as unknown as GainNode;
    },
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start(when?: number) {
          assert.equal(when, 0);
          silentBuffersStarted++;
        },
      } as unknown as AudioBufferSourceNode;
    },
    resume() {
      resumeCalls++;
      if (rejectNextResume) {
        rejectNextResume = false;
        return Promise.reject(new Error("NotAllowedError"));
      }
      state = "running";
      return Promise.resolve();
    },
    addEventListener(type: string, fn: () => void) {
      if (type === "statechange") stateListeners.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      if (type === "statechange") stateListeners.delete(fn);
    },
    setRejectNextResume(v: boolean) {
      rejectNextResume = v;
    },
    triggerStateChange(next: string) {
      state = next;
      for (const fn of [...stateListeners]) fn();
    },
    stats() {
      return {
        state,
        resumeCalls,
        silentBuffersStarted,
        gainValues: gainValues.slice(),
        bufferLengths: bufferLengths.slice(),
        stateListenerCount: stateListeners.size,
      };
    },
  };
  return ctx;
}

function withFakeDom<T>(fn: (listeners: Map<string, Set<(e: unknown) => void>>) => Promise<T> | T): Promise<T> {
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  const keys = ["window", "document", "navigator"] as const;
  const prev = keys.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: {
      addEventListener(type: string, cb: (e: unknown) => void) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(cb);
      },
      removeEventListener(type: string, cb: (e: unknown) => void) {
        listeners.get(type)?.delete(cb);
      },
    },
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: { hidden: false },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    writable: true,
    value: { userActivation: { isActive: true } },
  });

  const restore = () => {
    for (const [k, d] of prev) {
      if (d) Object.defineProperty(globalThis, k, d);
      else Reflect.deleteProperty(globalThis, k);
    }
  };

  return Promise.resolve()
    .then(() => fn(listeners))
    .finally(restore);
}

test("T-CHK-023: first gesture silently unlocks suspended AudioContext with 0-gain buffer and removes global listeners", async () => {
  await withFakeDom(async (listeners) => {
    const ctx = makeFakeAudioContext("suspended");
    const ctrl = createAudioUnlockController({ getContext: () => ctx });

    try {
      assert.equal(ctrl.invited, false);
      assert.equal(ctrl.listening, true);
      assert.ok((listeners.get("pointerdown")?.size ?? 0) > 0);
      assert.ok((listeners.get("touchend")?.size ?? 0) > 0);
      assert.ok((listeners.get("keydown")?.size ?? 0) > 0);
      assert.ok((listeners.get("click")?.size ?? 0) > 0);

      // Untrusted synthetic click must not unlock audio
      for (const fn of [...(listeners.get("click") ?? [])]) {
        fn({ type: "click", isTrusted: false, button: 0 });
      }
      assert.equal(ctrl.invited, false);
      assert.equal(ctx.stats().resumeCalls, 0);

      // First genuine mouse pointerdown unlocks silently
      for (const fn of [...(listeners.get("pointerdown") ?? [])]) {
        fn({ type: "pointerdown", isTrusted: true, pointerType: "mouse", button: 0 });
      }
      await Promise.resolve();

      const st = ctx.stats();
      assert.equal(ctrl.invited, true);
      assert.equal(st.state, "running");
      assert.equal(st.resumeCalls, 1);
      assert.equal(st.silentBuffersStarted, 1, "must prime a 1-sample silent buffer on unlock");
      assert.deepEqual(st.bufferLengths, [1]);
      assert.deepEqual(st.gainValues, [0], "silent unlock buffer must route through 0-gain to avoid audible clicks");

      // Global activation listeners are automatically removed once running (zero leak)
      assert.equal(ctrl.listening, false);
      for (const type of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) {
        assert.equal(listeners.get(type)?.size ?? 0, 0, `listener for ${type} should be detached once running`);
      }
    } finally {
      ctrl.destroy();
      assert.equal(ctx.stats().stateListenerCount, 0);
    }
  });
});

test("T-CHK-023: supports webkitAudioContext, retries rejected resume, and re-arms on iOS interrupted state", async () => {
  class FakeWebkitAudioContext {}
  assert.equal(
    resolveAudioContextCtor({ webkitAudioContext: FakeWebkitAudioContext }),
    FakeWebkitAudioContext as unknown,
  );
  assert.equal(resolveAudioContextCtor({}), null);

  await withFakeDom(async (listeners) => {
    const ctx = makeFakeAudioContext("suspended");
    ctx.setRejectNextResume(true);
    const ctrl = createAudioUnlockController({ getContext: () => ctx });

    try {
      // First gesture fails resume -> stays suspended and keeps listeners armed for retry
      for (const fn of [...(listeners.get("keydown") ?? [])]) {
        fn({ type: "keydown", isTrusted: true, repeat: false });
      }
      await Promise.resolve();
      assert.equal(ctx.stats().state, "suspended");
      assert.equal(ctrl.listening, true, "listeners must stay armed when first resume fails");

      // Second gesture succeeds -> reaches running and detaches listeners
      for (const fn of [...(listeners.get("click") ?? [])]) {
        fn({ type: "click", isTrusted: true, button: 0 });
      }
      await Promise.resolve();
      assert.equal(ctx.stats().state, "running");
      assert.equal(ctrl.listening, false);

      // iOS Safari backgrounding transitions state to 'interrupted' -> controller re-arms listeners
      ctx.triggerStateChange("interrupted");
      assert.equal(ctrl.listening, true, "controller must re-arm global listeners on interrupted state");

      // Subsequent touch release resumes back to running and detaches listeners again
      for (const fn of [...(listeners.get("touchend") ?? [])]) {
        fn({ type: "touchend", isTrusted: true });
      }
      await Promise.resolve();
      assert.equal(ctx.stats().state, "running");
      assert.equal(ctrl.listening, false);
      assert.equal(ctx.stats().resumeCalls, 3);
    } finally {
      ctrl.destroy();
    }
  });
});

test("T-CHK-023 end-to-end & negative guard: first-session audio plays after first tap, mute is never bypassed", async () => {
  const { registerHooks } = await import("node:module");
  const ctx = makeFakeAudioContext("suspended");
  const played: number[] = [];
  const jobs: (() => void)[] = [];
  const listeners = new Map<string, Set<(e: unknown) => void>>();

  class FakeHowl {
    muted = false;
    constructor(opts: { mute?: boolean }) {
      this.muted = !!opts.mute;
    }
    state() { return "loaded"; }
    playing() { return false; }
    play() {
      played.push(1);
      return played.length;
    }
    volume() { return 0.7; }
    rate() {}
    stereo() {}
    stop() {}
    mute(m?: boolean) { if (m !== undefined) this.muted = m; }
    unload() {}
    fade() {}
  }

  const fakeHowler = {
    ctx: null as UnlockableAudioContext | null,
    masterGain: {},
    usingWebAudio: true,
    volume() {
      if (!this.ctx) this.ctx = ctx;
      return 1;
    },
  };

  const globals = {
    __tChk023Howler: { Howl: FakeHowl, Howler: fakeHowler },
    AudioContext: function () { return ctx; },
    window: {
      performance: globalThis.performance,
      setTimeout(f: () => void) { jobs.push(f); return 1; },
      addEventListener(k: string, f: (e: unknown) => void) {
        if (!listeners.has(k)) listeners.set(k, new Set());
        listeners.get(k)!.add(f);
      },
      removeEventListener(k: string, f: (e: unknown) => void) {
        listeners.get(k)?.delete(f);
      },
    },
    document: { hidden: false },
    navigator: { userActivation: { isActive: true } },
  };

  const prev = Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
  for (const [k, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  }

  const moduleUrl =
    "data:text/javascript," + encodeURIComponent("export const {Howl,Howler}=globalThis.__tChk023Howler;");
  const hook = registerHooks({
    resolve(spec, ctxResolve, next) {
      if (spec === "howler") return { url: moduleUrl, shortCircuit: true };
      try {
        return next(spec, ctxResolve);
      } catch (e) {
        if (spec.startsWith(".") && !/\.[\w]+$/.test(spec)) return next(spec + ".ts", ctxResolve);
        throw e;
      }
    },
  });

  try {
    const { createFieldAudio } = await import("../src/fx/audio.ts?t_chk_023=1");
    hook.deregister();

    const audio = createFieldAudio();
    try {
      // Negative: explicit mute enabled BEFORE first tap
      audio.setMuted(true);

      // First tap unlocks AudioContext silently (0-gain silent buffer), but mute must stay enforced
      for (const fn of [...(listeners.get("touchend") ?? [])]) {
        fn({ type: "touchend", isTrusted: true });
      }
      await Promise.resolve();
      audio.unlock();

      assert.equal(audio.inspect().unlocked, true);
      assert.equal(audio.inspect().contextState, "running");
      assert.equal(ctx.stats().silentBuffersStarted, 1);

      // While muted, UI SFX must NOT play (never bypass mute)
      assert.equal(audio.playUiSfx("ui_open", { tick: 1 }), false);
      assert.equal(played.length, 0, "silent unlock must never bypass explicit mute");

      // Unmute: very first UI SFX plays immediately (no first-session silent bug)
      audio.setMuted(false);
      assert.equal(audio.playUiSfx("ui_open", { tick: 2 }), true);
      assert.equal(played.length, 1, "first UI SFX must play immediately once unlocked and unmuted");
    } finally {
      audio.destroy();
    }
  } finally {
    hook.deregister();
    for (const [k, d] of prev) {
      if (d) Object.defineProperty(globalThis, k, d);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
});

test("T-CHK-023 negative guard: headless environment without WebAudio or DOM degrades cleanly without throwing", () => {
  assert.equal(typeof canWakeAudio(), "boolean");
  const stop = onAudioActivation(() => {});
  assert.equal(typeof stop, "function");
  stop();
  assert.equal(primeSilentAudioBuffer(null), false);
  assert.equal(primeSilentAudioBuffer(undefined), false);
  assert.equal(primeSilentAudioBuffer({ state: "closed" }), false);
  assert.equal(audioActivation({ type: "pointerdown", isTrusted: false, pointerType: "mouse", button: 0 }, true), false);

  const ctrl = createAudioUnlockController({ getContext: () => null });
  assert.equal(ctrl.wake(), false);
  ctrl.rearmIfSuspended();
  ctrl.destroy();
});
