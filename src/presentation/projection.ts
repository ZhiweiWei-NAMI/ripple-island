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
export const BOTTOM_BAR_CLEARANCE_PX = 12;
export const WORLD_PROMPT_TAIL_PX = 7;
export interface PlaceLabelOptions {
  bottomBars?: readonly ScreenBox[];
  bottomClearance?: number;
  tailAllowance?: number;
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
  const box = (a: ScreenPoint[]) => ({
    left: Math.min(...a.map((p) => p.x)),
    right: Math.max(...a.map((p) => p.x)),
    top: Math.min(...a.map((p) => p.y)),
    bottom: Math.max(...a.map((p) => p.y)),
  });
  const p = s.hero,
    base = p.y || 0,
    body = box([
      at(p.x - 0.5, base, p.z + 0.24),
      at(p.x + 0.5, base, p.z + 0.24),
      at(p.x - 0.5, base + 1.7, p.z - 0.24),
      at(p.x + 0.5, base + 1.7, p.z - 0.24),
    ]);
  const warnings: ScreenBox[] = [];
  for (const q of [...(s.cue ? [s.cue] : []), ...(s.addCues || [])]) {
    const sweep = q.kind === "sweep",
      t = sweep ? q.origin : q.target,
      rr = sweep ? q.distance || q.radius : q.radius;
    // Sweeps use the true oriented sector; slams protect the full indicated ground disc.
    let ps: ScreenPoint[];
    if (sweep && typeof q.yaw === "number" && typeof q.halfAngle === "number") {
      ps = [at(t.x, 0.03, t.z)];
      for (let i = 0; i <= 12; i++) {
        const a = q.yaw + q.halfAngle * (i / 6 - 1);
        ps.push(at(t.x + Math.sin(a) * rr, 0.03, t.z + Math.cos(a) * rr));
      }
    } else
      ps = Array.from({ length: 18 }, (_, i) =>
        at(
          t.x + Math.cos((i * 2 * Math.PI) / 18) * rr,
          0.03,
          t.z + Math.sin((i * 2 * Math.PI) / 18) * rr,
        ),
      );
    warnings.push(box(ps));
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
    const corners: ScreenPoint[] = [];
    for (const x of [b.minX, b.maxX])
      for (const y of [b.minY, b.maxY])
        for (const z of [b.minZ, b.maxZ]) corners.push(at(x, y, z));
    return box(corners);
  });
  const vine=allowed && !c ? mapleVineNotice(s) : null;
  const vineBody=vine ? box([-vine.halfWidth,vine.halfWidth].flatMap(k=>[vine.bottom,vine.y].map(y=>at(vine.x+k*vine.side.x,y,vine.z+k*vine.side.z)))) : null;
  latest = {
    w,
    h,
    hero: body,
    warning: warnings[0] || null,
    warnings,
    target: c && allowed
      ? { id: c.id, ...at(c.x, c.y || 0.12, c.z+(c.id===WIND_SIGN.id?WIND_SIGN.postZ:0)), ...(bodies ? { bodies } : {}) }
      : vine && vineBody ? {id:vine.id,...at(vine.x,vine.y,vine.z),bodies:[vineBody]} : null,
  };
  for (const fn of sinks) fn(latest);
}
export const overlap = (a: ScreenBox, b: ScreenBox, m = 3) =>
  a.left - m < b.right &&
  a.right + m > b.left &&
  a.top - m < b.bottom &&
  a.bottom + m > b.top;
export function rectIntersectionArea(a: ScreenBox, b: ScreenBox): number {
  const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return ix * iy;
}
export function rectClearancePx(a: ScreenBox, b: ScreenBox): number {
  if (rectIntersectionArea(a, b) > 0) return 0;
  const dx = Math.max(a.left - b.right, 0, b.left - a.right);
  const dy = Math.max(a.top - b.bottom, 0, b.top - a.bottom);
  return Math.hypot(dx, dy);
}
export function isBottomDeckElement(el: Element): boolean {
  return el.hasAttribute("data-bottom-deck") || !!el.closest("[data-bottom-deck]");
}
export function placeLabel(
  anchor: ScreenPoint & { bodies?: ScreenBox[] },
  w: number,
  h: number,
  screen: { w: number; h: number },
  avoid: ScreenBox[],
  margin = 6,
  opts?: PlaceLabelOptions,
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
  const bottomBars = opts?.bottomBars ?? [];
  const bottomClearance = Math.max(margin, opts?.bottomClearance ?? BOTTOM_BAR_CLEARANCE_PX);
  const tailAllowance = Math.max(0, opts?.tailAllowance ?? 0);
  const bottomEdgeMargin =
    bottomBars.length > 0 ? Math.max(margin, bottomClearance + tailAllowance) : margin + tailAllowance;
  const choices: [number, number][] = [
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
  if (bottomBars.length > 0) {
    for (const bar of bottomBars) {
      const safeY = bar.top - bottomClearance - tailAllowance;
      choices.push(
        [x, safeY],
        [x - w * 0.45, safeY],
        [x + w * 0.45, safeY],
        [bar.left - w / 2 - bottomClearance, Math.min(y - 16, screen.h - bottomEdgeMargin)],
        [bar.right + w / 2 + bottomClearance, Math.min(y - 16, screen.h - bottomEdgeMargin)],
      );
    }
    const highestTop = bottomBars.reduce((acc, b) => Math.min(acc, b.top), screen.h);
    if (highestTop < screen.h) {
      const liftY = highestTop - bottomClearance - tailAllowance;
      choices.push(
        [x, liftY],
        [screen.w * 0.5, Math.min(y - 18, liftY)],
        [screen.w * 0.5, liftY],
      );
    }
  }
  const maxGap = y > screen.h * 0.55 && bottomBars.length > 0 ? Math.max(195, screen.h * 0.56) : 105;
  for (const [u, v] of choices) {
    const clampedX = Math.max(w / 2 + margin, Math.min(screen.w - w / 2 - margin, u));
    let clampedY = Math.max(h + margin, Math.min(screen.h - bottomEdgeMargin, v));
    for (const bar of bottomBars) {
      const horizNear =
        clampedX + w / 2 + bottomClearance > bar.left &&
        clampedX - w / 2 - bottomClearance < bar.right;
      if (horizNear && clampedY + tailAllowance + bottomClearance > bar.top) {
        const candidateTopY = bar.top - bottomClearance - tailAllowance;
        if (candidateTopY >= h + margin) clampedY = candidateTopY;
      }
    }
    const fx = Math.round(clampedX),
      fy = Math.round(clampedY);
    if (
      fx - w / 2 < margin - 0.5 ||
      fx + w / 2 > screen.w - margin + 0.5 ||
      fy - h < margin - 0.5 ||
      fy > screen.h - bottomEdgeMargin + 0.5
    )
      continue;
    const r: ScreenBox = { left: fx - w / 2, top: fy - h, right: fx + w / 2, bottom: fy };
    const rWithTail: ScreenBox = {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom + tailAllowance,
    };
    if (avoid.some((q) => overlap(rWithTail, q))) continue;
    if (
      bottomBars.some(
        (bar) =>
          rectIntersectionArea(rWithTail, bar) > 0 ||
          rectClearancePx(rWithTail, bar) < bottomClearance,
      )
    )
      continue;
    const gap = Math.hypot(
      Math.max(r.left - x, 0, x - r.right),
      Math.max(r.top - y, 0, y - r.bottom),
    );
    if (gap > maxGap) continue;
    return { x: fx, y: fy };
  }
  return null;
}
