import {mapleVineNotice} from "./maple-vine-notice.ts";
import {readPurpleCrystalSight} from "../islands/purple-bell/sound-crystal.ts";
import {WIND_SIGN} from "../islands/world-data/wind-sign.ts";
import {lampPaneBounds} from "../scene/beaconLensSite.ts";
import { readChimeSight } from "../scene/chimeSight.ts";
import { Vector3, type Camera } from "three";
type XYZ = { x: number; z: number; y?: number };
type Cue = {
  origin: XYZ;
  target: XYZ;
  radius: number;
  distance?: number;
  kind?: string;
  yaw?: number;
  halfAngle?: number;
};
type WorldInput = {
  hero: XYZ & { phase?: string };
  tick?: number;
  epoch?: number;
  journey?: { region: string; island?: string; travel?: string; skills?: readonly string[]; flags?: readonly string[] };
  boss?: XYZ | null;
  context?: ({ id: string } & XYZ) | null;
  cue?: Cue | null;
  addCues?: Cue[];
};
export interface ScreenPoint {
  x: number;
  y: number;
}
export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface SurfaceProjection {
  w: number;
  h: number;
  target: (ScreenPoint & { id: string; bodies?: ScreenBox[] }) | null;
  hero: ScreenBox;
  warning: ScreenBox | null;
  warnings: ScreenBox[];
}
type VisibleSiteBounds = { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };
const postcardBounds = new WeakMap<object, readonly VisibleSiteBounds[]>();
/** Only a mounted, visible echo-post bottle owns its physical bounds. No speculative prompt or extra projection loop. */
export function presentPostcardBounds(s: object, box: readonly VisibleSiteBounds[]) { postcardBounds.set(s,box); }
export function forgetPostcardBounds(s: object, box: readonly VisibleSiteBounds[]) {
  if (postcardBounds.get(s)===box) postcardBounds.delete(s);
}
const frameSinks = new Set<() => void>();
/** Uses the renderer’s existing frame; observers must not drive the simulation. */
export function listenFieldFrame(fn: () => void) {
  frameSinks.add(fn);
  return () => {
    frameSinks.delete(fn);
  };
}
const sinks = new Set<(s: SurfaceProjection) => void>();
const v = new Vector3();
let latest: SurfaceProjection | null = null;
const pooledHeroBox: ScreenBox = { left: 0, top: 0, right: 0, bottom: 0 };
const pooledWarnings: ScreenBox[] = [];
const pooledWarningSlots: ScreenBox[] = [
  { left: 0, top: 0, right: 0, bottom: 0 },
  { left: 0, top: 0, right: 0, bottom: 0 },
  { left: 0, top: 0, right: 0, bottom: 0 },
  { left: 0, top: 0, right: 0, bottom: 0 },
];
const DISC_COS = Array.from({ length: 18 }, (_, i) => Math.cos((i * 2 * Math.PI) / 18));
const DISC_SIN = Array.from({ length: 18 }, (_, i) => Math.sin((i * 2 * Math.PI) / 18));
const pooledProjection: SurfaceProjection = {
  w: 0,
  h: 0,
  hero: pooledHeroBox,
  warning: null,
  warnings: pooledWarnings,
  target: null,
};
export function listenProjection(fn: (s: SurfaceProjection) => void) {
  sinks.add(fn);
  if (latest) fn(latest);
  return () => {
    sinks.delete(fn);
  };
}
const protect = new WeakMap<WorldInput, { epoch: number; until: number }>();
const activeMotion = new Set([
  "attack",
  "charge",
  "dodge",
  "guard",
  "hurt",
  "dead",
]);
/** The object remains genuinely usable; only its world-space sign is hidden for the blow and recovery. */
export function allowWorldLabel(s: WorldInput) {
  const tick = s.tick || 0,
    epoch = s.epoch || 0;
  let rec = protect.get(s);
  if (!rec || rec.epoch !== epoch) {
    rec = { epoch, until: -1 };
    protect.set(s, rec);
  }
  if (s.journey?.region === "sea") {
    rec.until = -1;
    return true;
  } // A skiff may inherit the last ground action phase.
  if (activeMotion.has(s.hero.phase || "")) rec.until = tick + 16;
  return tick > rec.until;
}
function resetBox(out: ScreenBox) {
  out.left = Infinity;
  out.right = -Infinity;
  out.top = Infinity;
  out.bottom = -Infinity;
}
function includeProjected(out: ScreenBox, camera: Camera, w: number, h: number, x: number, y: number, z: number) {
  v.set(x, y, z).project(camera);
  const sx = ((v.x + 1) * w) / 2,
    sy = ((1 - v.y) * h) / 2;
  if (sx < out.left) out.left = sx;
  if (sx > out.right) out.right = sx;
  if (sy < out.top) out.top = sy;
  if (sy > out.bottom) out.bottom = sy;
}
function warningSlot(index: number): ScreenBox {
  let slot = pooledWarningSlots[index];
  if (!slot) {
    slot = { left: 0, top: 0, right: 0, bottom: 0 };
    pooledWarningSlots[index] = slot;
  }
  resetBox(slot);
  return slot;
}
function projectCueBox(q: Cue, out: ScreenBox, camera: Camera, w: number, h: number) {
  const sweep = q.kind === "sweep",
    t = sweep ? q.origin : q.target,
    rr = sweep ? q.distance || q.radius : q.radius;
  // Sweeps use the true oriented sector; slams protect the full indicated ground disc.
  if (sweep && typeof q.yaw === "number" && typeof q.halfAngle === "number") {
    includeProjected(out, camera, w, h, t.x, 0.03, t.z);
    for (let i = 0; i <= 12; i++) {
      const a = q.yaw + q.halfAngle * (i / 6 - 1);
      includeProjected(out, camera, w, h, t.x + Math.sin(a) * rr, 0.03, t.z + Math.cos(a) * rr);
    }
  } else {
    for (let i = 0; i < 18; i++) {
      includeProjected(out, camera, w, h, t.x + DISC_COS[i] * rr, 0.03, t.z + DISC_SIN[i] * rr);
    }
  }
}
/** R3F supplies its actual camera after updating projection; the HUD does not own or render another world. */
export function publishFieldProjection(
  camera: Camera,
  size: { width: number; height: number },
  s: WorldInput,
) {
  for (const fn of frameSinks) fn();
  const allowed = allowWorldLabel(s);
  if (!sinks.size) return;
  const w = size.width,
    h = size.height;
  const at = (x: number, y: number, z: number): ScreenPoint => {
    v.set(x, y, z).project(camera);
    return { x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2 };
  };
  const p = s.hero,
    base = p.y || 0;
  resetBox(pooledHeroBox);
  includeProjected(pooledHeroBox, camera, w, h, p.x - 0.5, base, p.z + 0.24);
  includeProjected(pooledHeroBox, camera, w, h, p.x + 0.5, base, p.z + 0.24);
  includeProjected(pooledHeroBox, camera, w, h, p.x - 0.5, base + 1.7, p.z - 0.24);
  includeProjected(pooledHeroBox, camera, w, h, p.x + 0.5, base + 1.7, p.z - 0.24);

  pooledWarnings.length = 0;
  let wIdx = 0;
  if (s.cue) {
    const slot = warningSlot(wIdx++);
    projectCueBox(s.cue, slot, camera, w, h);
    pooledWarnings.push(slot);
  }
  const addCues = s.addCues;
  if (addCues) {
    for (let i = 0; i < addCues.length; i++) {
      const slot = warningSlot(wIdx++);
      projectCueBox(addCues[i], slot, camera, w, h);
      pooledWarnings.push(slot);
    }
  }
  const c = s.context;
  // Use these actual copper-body extents only during a live bell interaction.
  // The normal interaction, simulation, and single rendered camera stay intact.
  const live = allowed && c
    ? c.id === "postcard" && s.journey?.island === "lighthouse-center" && s.journey.region === "land"
      ? postcardBounds.get(s)
      : c.id === "lighthouse" && s.journey?.island === "lighthouse-center" && s.journey.region === "land"
        ? lampPaneBounds
        : c.id === 'resource' && s.journey?.island === 'purple-bell' && s.journey.region === 'land'
          ? readPurpleCrystalSight(s) : readChimeSight(s)
    : undefined;
  const bodies = live?.map((b) => {
    const out: ScreenBox = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const x of [b.minX, b.maxX])
      for (const y of [b.minY, b.maxY])
        for (const z of [b.minZ, b.maxZ]) includeProjected(out, camera, w, h, x, y, z);
    return out;
  });
  const vine = allowed && !c ? mapleVineNotice(s) : null;
  let vineBody: ScreenBox | null = null;
  if (vine) {
    vineBody = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const k of [-vine.halfWidth, vine.halfWidth]) {
      includeProjected(vineBody, camera, w, h, vine.x + k * vine.side.x, vine.bottom, vine.z + k * vine.side.z);
      includeProjected(vineBody, camera, w, h, vine.x + k * vine.side.x, vine.y, vine.z + k * vine.side.z);
    }
  }
  pooledProjection.w = w;
  pooledProjection.h = h;
  pooledProjection.hero = pooledHeroBox;
  pooledProjection.warning = pooledWarnings[0] || null;
  pooledProjection.warnings = pooledWarnings;
  pooledProjection.target = c && allowed
    ? { id: c.id, ...at(c.x, c.y || 0.12, c.z + (c.id === WIND_SIGN.id ? WIND_SIGN.postZ : 0)), ...(bodies ? { bodies } : {}) }
    : vine && vineBody ? { id: vine.id, ...at(vine.x, vine.y, vine.z), bodies: [vineBody] } : null;
  latest = pooledProjection;
  for (const fn of sinks) fn(latest);
}
export const overlap = (a: ScreenBox, b: ScreenBox, m = 3) =>
  a.left - m < b.right &&
  a.right + m > b.left &&
  a.top - m < b.bottom &&
  a.bottom + m > b.top;
export function placeLabel(
  anchor: ScreenPoint & { bodies?: ScreenBox[] },
  w: number,
  h: number,
  screen: { w: number; h: number },
  avoid: ScreenBox[],
  margin = 6,
) {
  if (anchor.bodies?.length) avoid = [...avoid, ...anchor.bodies];
  const x = anchor.x,
    y = anchor.y;
  if (
    x < 0 ||
    y < 0 ||
    x > screen.w ||
    y > screen.h ||
    w > screen.w - 2 * margin
  )
    return null;
  const choices = [
    [x, y - 28],
    [x, y - 50],
    [x + w * 0.4, y - 29],
    [x - w * 0.4, y - 29],
    [x, y + h + 17],
    [x + w * 0.65, y - 3],
    [x - w * 0.65, y - 3],
    [x, y - 77],
  ];
  for (const r of avoid.slice(0, 2))
    choices.push(
      [r.right + w / 2 + 6, y - 14],
      [r.left - w / 2 - 6, y - 14],
      [x, r.top - 7],
      [x, r.bottom + h + 7],
    );
  for (const [u, v] of choices) {
    const fx = Math.max(w / 2 + margin, Math.min(screen.w - w / 2 - margin, u)),
      fy = Math.max(h + margin, Math.min(screen.h - margin, v));
    const r = { left: fx - w / 2, top: fy - h, right: fx + w / 2, bottom: fy };
    if (avoid.some((q) => overlap(r, q))) continue;
    const gap = Math.hypot(
      Math.max(r.left - x, 0, x - r.right),
      Math.max(r.top - y, 0, y - r.bottom),
    );
    if (gap > 105) continue;
    return { x: fx, y: fy };
  }
  return null;
}
