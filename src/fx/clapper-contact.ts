import { bellSkirtBlock } from '../game/bell-skirt.ts';
import type { Feedback, GameState } from '../game/contract';

/** The shield's catch, the outward toll and open pose are not clapper impacts.
 * The collision is authored by the physics engine, on the actual hanging sphere.
 * Neither distance nor boss phase is an independent authorization to make a sound. */
export function strikesHangingCopper(e: Feedback, s: GameState): boolean {
  const j = s.journey;
  return e.epoch === s.epoch && e.kind === 'reflect-contact' &&
    e.source === 'hero' && e.target === 'boss' && e.targetId === 'great-bell' &&
    s.boss?.id === e.targetId && j?.island === 'purple-bell' &&
    j.region === 'arena' && j.encounter === 'boss';
}

/** Dull damped metallic stop when an ordinary blade or gust rebounds off a raised bronze bell rim or bell-shell skirt. */
export function isBronzeStop(e: Feedback): boolean {
  return (e.kind === 'block' && e.source === 'boss' && e.sourceId === 'great-bell') || bellSkirtBlock(e);
}

/** Only authoritative events for this one planted instrument. A wood/footstep,
 * other enemy, idle guard and unstruck open state keep their normal policy. */
export function isPlantedBellSound(e: Feedback): boolean {
  if (e.kind === 'bell-ring') return e.source === 'boss' && e.sourceId === 'great-bell' && e.target === 'world';
  return (e.kind === 'tide-parry' || e.kind === 'block' || e.kind === 'reflect-contact') &&
    e.source === 'hero' && e.target === 'boss' && e.targetId === 'great-bell';
}

export const clapperSeconds = .364;
/** One struck, promptly damped piece of bronze on a wooden yoke. Partial onsets
 * coincide: no fake second contact, melodic reward, puzzle note, or added background.
 * The leading woody knock and short inharmonic ring are one physical-space voice. */
export function copperLoad(sampleRate: number) {
  const n = Math.ceil(sampleRate * clapperSeconds), a = new Float32Array(n);
  const tau = 2 * Math.PI;
  let seed = 0x3e3279b1, last = 0;
  for(let i = 0; i < n; ++i) {
    const t = i / sampleRate;
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    const noise = (seed >>> 0) / 2147483648 - 1, scrape = noise - last; last = noise;
    const attack = 1 - Math.exp(-t / .00105), contact = 1-Math.exp(-t/.00055);
    const mode = (hz: number, decay: number, amp: number) =>
      amp * Math.sin(tau * hz * t) * Math.exp(-t / decay);
    // A low yoke knock and a dull sideband precede the much longer 510 Hz bronze pair.
    const knock = mode(112,.024,.32) + mode(287,.021,.11);
    const bronze = mode(509,.080,.20)+mode(515,.089,.093)+mode(1399,.050,.137)+
      mode(2257,.026,.071)+mode(3171,.0098,.032);
    a[i] = Math.tanh(attack*(knock+bronze) + .079*contact*scrape*Math.exp(-t/.007)) *
      Math.max(0,Math.min(1,(n-1-i)/(sampleRate*.012)));
  }
  return {channels: [a], sampleRate};
}
