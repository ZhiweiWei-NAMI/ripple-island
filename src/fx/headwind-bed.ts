import type { GameState } from '../game/contract.ts';
import { ARCHIPELAGO, dist, routeDistance, type WorldPoint } from '../islands/world.ts';

const island = ARCHIPELAGO['wind-lantern'];
const path = island.routes.find(r => r.id === 'village--headwind')!;
const head = island.rooms.find(r => r.id === 'headwind')!;
const reach = dist(path.points[0], head.at);
const inner = path.r + .35, outer = head.r + .8;
const ease = (v:number) => { const t = Math.max(0, Math.min(1, v)); return t*t*(3-2*t); };

export const WIND_CEILING = .10;
export const WIND_RATE = 12000, WIND_FRAMES = 76800; // 6.4 s, mono, 300 KiB of PCM, never encoded.
const CHASE = .14, RELEASE = .016, MIN_START = .0005;

/** Same world point, same wind in either direction. The room label, facing and frame rate
 * don't enter the mix. The authored bend and its feathered shoulders exclude the other trails. */
export function headwindGain(p:WorldPoint):number {
  const d = dist(p, head.at);
  if (!(d < reach)) return 0;
  const side = routeDistance(p, path);
  return WIND_CEILING * ease((reach-d)/(reach-.28)) * ease((outer-side)/(outer-inner));
}

/** Original continuous sailcloth air, not the wind skill or the score. One noise period is
 * filtered in a circle. Its last 512 samples warm the filters before index zero, and its slow
 * breath envelope is periodic. No fade-to-silence notch or reset of filter state at the wrap. */
export function fillHeadwindPcm(a:Float32Array):void {
  const n = a.length; let seed = 0x541b98f;
  for (let i=0; i<n; i++) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    a[i] = (seed >>> 0) / 2147483648 - 1;
  }
  let body=0, cloth=0, low=0, air=0, veil=0, strength=0, step=0;
  const breath = (k:number) => { const t=k/n*(Math.PI*2); return .84-.09*Math.cos(t)-.055*Math.cos(3*t+.8); };
  for (let i=-Math.min(512,n); i<n; i++) {
    const w = a[i<0 ? n+i : i];
    body += .21*(w-body); cloth += .30*(body-cloth); low += .041*(cloth-low);
    air += .46*(w-air); veil += .53*(air-veil);
    if (i<0) continue;
    if (i%48===0) {
      strength = breath(i); step = (breath(i+48)-strength)/48;
    }
    a[i] = strength*(.96*(cloth-low)+.24*(veil-cloth));
    strength += step;
  }
}

type Bed = {
  source:AudioBufferSourceNode; gain:GainNode; out:AudioNode; epoch:number;
  since:number; from:number; to:number; end:number;
};
const level = (b:Bed, now:number) => {
  const raw = b.to+(b.from-b.to)*Math.exp(-Math.max(0,now-b.since)/CHASE);
  return Number.isFinite(raw) ? Math.max(0, Math.min(WIND_CEILING, raw)) : 0;
};

/** One owned source, including during its short de-click release. No Howl queue, timers,
 * decoded downloads or per-frame DSP: the native audio clock carries both ramps and the loop. */
export function createHeadwindBed(report:(reason:unknown)=>void) {
  let bed:Bed|null=null, buffer:AudioBuffer|null=null, owner:BaseAudioContext|null=null;
  let failed:BaseAudioContext|null=null, closed=false, x=NaN, z=NaN, target=0;
  function drop(b:Bed) {
    b.source.onended=null;
    b.out.context.removeEventListener('statechange', contextChanged);
    b.source.disconnect(); b.gain.disconnect();
    if (bed===b) bed=null;
  }
  function contextChanged() { if (bed && bed.out.context.state!=='running') silence(true); }
  function silence(hard=false) {
    const b=bed; if (!b) return;
    const ctx=b.out.context, now=ctx.currentTime;
    if (hard || ctx.state!=='running' || !Number.isFinite(now) || (b.end>0 && now>=b.end)) {
      try { b.source.stop(); } catch { /* already ended */ }
      drop(b); return;
    }
    if (b.end>0) return;
    b.end=now+RELEASE;
    const g=b.gain.gain; g.cancelScheduledValues(now);
    g.setValueAtTime(level(b,now),now); g.linearRampToValueAtTime(0,b.end);
    b.source.stop(b.end);
  }
  function sync(s:GameState,out:AudioNode|null) {
    const j=s.journey, ctx=out?.context;
    if (closed || !s.playing || s.paused || j?.island!=='wind-lantern' || j.region!=='land' ||
        j.travel!=='foot' || !out || !ctx || ctx.state!=='running') { silence(); return; }
    if (bed && (bed.out!==out || bed.epoch!==s.epoch || bed.end>0)) {
      // Retire on the OLD context's clock; a closed/suspended device detaches at once.
      // Do not overlap sources even if a new scene resumes within one render quantum.
      silence(); if (bed) return;
    }
    if (s.hero.x!==x || s.hero.z!==z) { x=s.hero.x; z=s.hero.z; target=headwindGain(s.hero); }
    if (!(target>0)) { silence(); return; }
    if (ctx===failed) return;
    if (!bed && target<MIN_START) return;
    try {
      const now=ctx.currentTime;
      if (!Number.isFinite(now)) { silence(true); return; }
      if (!bed) {
        if (!buffer || owner!==ctx) {
          buffer=ctx.createBuffer(1,WIND_FRAMES,WIND_RATE);
          fillHeadwindPcm(buffer.getChannelData(0)); owner=ctx;
        }
        const source=ctx.createBufferSource(), gain=ctx.createGain();
        const b:Bed={source,gain,out,epoch:s.epoch,since:now,from:0,to:0,end:0};
        bed=b; gain.gain.setValueAtTime(0,now);
        source.buffer=buffer; source.loop=true; source.connect(gain); gain.connect(out);
        source.onended=()=>{if(bed===b) drop(b);};
        ctx.addEventListener('statechange',contextChanged);
        source.start();
      }
      const b=bed;
      // The held target is native/exponential; another setTarget starts from its current
      // instantaneous value. Skip inaudible changes and all writes at a stationary point.
      const clampedTarget = Math.max(0, Math.min(WIND_CEILING, target));
      if (Math.abs(clampedTarget-b.to)>.00012 || (clampedTarget===WIND_CEILING && b.to!==clampedTarget)) {
        b.from=level(b,now); b.since=now; b.to=clampedTarget;
        b.gain.gain.setTargetAtTime(clampedTarget,now,CHASE);
      }
    } catch (err) { failed=ctx; silence(true); report(err); }
  }
  function destroy() { closed=true; silence(); buffer=null; owner=null; failed=null; }
  return {sync,silence,destroy};
}
