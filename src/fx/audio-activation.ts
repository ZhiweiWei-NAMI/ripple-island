const activationInputs = ['pointerdown','pointerup','touchend','click','keydown'] as const;

export type AudioContextCtor = new () => UnlockableAudioContext;

export type UnlockableAudioContext = {
 state: string;
 sampleRate?: number;
 destination?: AudioNode;
 resume?: () => Promise<void> | void;
 createBuffer?: (numberOfChannels: number, length: number, sampleRate: number) => AudioBuffer;
 createBufferSource?: () => AudioBufferSourceNode;
 createGain?: () => GainNode;
 addEventListener?: (type: string, listener: () => void) => void;
 removeEventListener?: (type: string, listener: () => void) => void;
};

export function resolveAudioContextCtor(host: Record<string, unknown> = globalThis as Record<string, unknown>): AudioContextCtor | null {
 const ctor = host.AudioContext ?? host.webkitAudioContext;
 return typeof ctor === 'function' ? (ctor as AudioContextCtor) : null;
}

export function audioActivation(input: Readonly<{
 type:string; isTrusted:boolean; button?:number; pointerType?:string; repeat?:boolean;
}>, allowed: boolean): boolean {
 if (!input.isTrusted || !allowed) return false;
 switch (input.type) {
  case 'keydown': return !input.repeat;
  case 'pointerdown': return input.button === 0 && input.pointerType === 'mouse';
  case 'pointerup': return input.button === 0 && (input.pointerType === 'touch' || input.pointerType === 'pen');
  case 'click': return input.button === 0;
  case 'touchend': return true;
  default: return false;
 }
}

export function canWakeAudio(): boolean {
 if (typeof document !== 'undefined' && document.hidden) return false;
 if (typeof navigator !== 'undefined' && navigator.userActivation) {
  return navigator.userActivation.isActive;
 }
 return true;
}

export function onAudioActivation(wake: () => void): () => void {
 if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => {};
 const receive = (e:Event) => {
  if (audioActivation(e,canWakeAudio())) wake();
 };
 // Touch/pen grant activation on release. Do not cancel input, set focus, or
 // let synthetic events turn this page's first interaction into an autoplay.
 for(const type of activationInputs) window.addEventListener(type,receive,{capture:true,passive:true});
 return () => {for(const type of activationInputs) window.removeEventListener(type,receive,true);};
}

/**
 * Schedules a 1-sample zero-filled buffer through a 0-gain node so iOS/Safari
 * WebKit unlocks hardware audio output without any audible click or pop.
 */
export function primeSilentAudioBuffer(ctx: UnlockableAudioContext | null | undefined): boolean {
 if (!ctx || ctx.state === 'closed') return false;
 if (typeof ctx.createBuffer !== 'function' || typeof ctx.createBufferSource !== 'function' || !ctx.destination) {
  return false;
 }
 try {
  const sampleRate = typeof ctx.sampleRate === 'number' && ctx.sampleRate > 0 ? ctx.sampleRate : 22050;
  const buffer = ctx.createBuffer(1, 1, sampleRate);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  if (typeof ctx.createGain === 'function') {
   const gain = ctx.createGain();
   if (gain.gain) gain.gain.value = 0;
   source.connect(gain);
   gain.connect(ctx.destination);
  } else {
   source.connect(ctx.destination);
  }
  source.start(0);
  return true;
 } catch {
  return false;
 }
}

export function createAudioUnlockController(options: {
 getContext: () => UnlockableAudioContext | null | undefined;
 onGesture?: () => void;
}) {
 let invited = false;
 let disposed = false;
 let stopListeners: (() => void) | null = null;
 let observedCtx: UnlockableAudioContext | null = null;
 const primed = new WeakSet<UnlockableAudioContext>();

 const detachListeners = () => {
  if (!stopListeners) return;
  const stop = stopListeners;
  stopListeners = null;
  stop();
 };

 const attachListeners = () => {
  if (disposed || stopListeners) return;
  stopListeners = onAudioActivation(() => {
   invited = true;
   options.onGesture?.();
   wake();
  });
 };

 const onStateChange = () => {
  if (disposed || !observedCtx) return;
  if (observedCtx.state === 'running') {
   detachListeners();
  } else if (observedCtx.state === 'suspended' || observedCtx.state === 'interrupted') {
   attachListeners();
  }
 };

 const observeContext = (ctx: UnlockableAudioContext) => {
  if (observedCtx === ctx) return;
  if (observedCtx && typeof observedCtx.removeEventListener === 'function') {
   observedCtx.removeEventListener('statechange', onStateChange);
  }
  observedCtx = ctx;
  if (typeof ctx.addEventListener === 'function') {
   ctx.addEventListener('statechange', onStateChange);
  }
 };

 const wake = (): boolean => {
  if (disposed) return false;
  let ctx: UnlockableAudioContext | null | undefined;
  try {
   ctx = options.getContext();
  } catch {
   return false;
  }
  if (!ctx || ctx.state === 'closed') return false;
  observeContext(ctx);
  if (!primed.has(ctx) || ctx.state !== 'running') {
   if (primeSilentAudioBuffer(ctx)) primed.add(ctx);
  }
  if (ctx.state === 'running') {
   detachListeners();
   return true;
  }
  try {
   const res = ctx.resume?.();
   if (res && typeof (res as Promise<void>).then === 'function') {
    void (res as Promise<void>).then(
     () => {
      if (!disposed && ctx && ctx.state === 'running') detachListeners();
     },
     () => {
      /* A browser that refuses can be retried by another real input. */
     },
    );
   }
  } catch {
   /* Audio is optional; the game is not. */
  }
  if (ctx.state === 'running') {
   detachListeners();
   return true;
  }
  return false;
 };

 attachListeners();

 return {
  get invited() { return invited; },
  get listening() { return stopListeners !== null; },
  wake,
  rearmIfSuspended() {
   if (disposed) return;
   if (!observedCtx || observedCtx.state !== 'running') attachListeners();
  },
  destroy() {
   disposed = true;
   detachListeners();
   if (observedCtx && typeof observedCtx.removeEventListener === 'function') {
    observedCtx.removeEventListener('statechange', onStateChange);
   }
   observedCtx = null;
  },
 };
}
