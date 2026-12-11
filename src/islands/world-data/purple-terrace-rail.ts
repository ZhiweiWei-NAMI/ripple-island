import type { V2 } from '../../game/contract.ts';
import { mapleBankStep } from '../../game/maple-coast-contact.ts';
import { NORMALIZED } from './normalized.ts';

const purpleRaw = NORMALIZED['purple-bell'];
const terraceRoom = purpleRaw.rooms.find((r) => r.id === 'terrace')!;

/** West Terrace (`古钟西看台`) center & authored balustrade parameters. */
export const PURPLE_TERRACE_CENTER = {
  x: terraceRoom.at.x,
  z: terraceRoom.at.z,
  r: terraceRoom.r,
} as const;

const R_RAIL = terraceRoom.r * 0.884;

export const PURPLE_TERRACE_RAIL = {
  /** Radial placement inside the unmodified coastal lip (`signedLand <= -0.186m`). */
  radius: R_RAIL,
  /** Physical Rapier collider half-thickness (metres) for posts and rail bays. */
  colliderHalf: 0.05,
  /** Analytic walkable clearance half-thickness (`colliderHalf + KCC EPS + 2mm`). */
  walkHalf: 0.06,
  /** Physical barrier height above local terrace stone floor (metres). */
  height: 0.48,
  /** Visual seaward north-northwest cliff balustrade stations (all strictly inside terrace circle). */
  northVisualStations: [
    [233, R_RAIL],
    [260, R_RAIL],
    [287, R_RAIL],
    [314, R_RAIL],
    [340, R_RAIL],
  ] as const,
  /** Strictly convex gentle-curvature north barrier enveloping the built-in overlook bench (~20° vertex turns). */
  northBarrierStations: [
    [233, R_RAIL],
    [260, 1.35],
    [287, 1.33],
    [314, 1.35],
    [340, R_RAIL],
  ] as const,
  /** Inner-lagoon south-southeast cliff balustrade stations (all strictly inside terrace circle). */
  southStations: [
    [54, R_RAIL],
    [87, R_RAIL],
    [121, R_RAIL],
    [154, R_RAIL],
  ] as const,
} as const;

export interface TerraceRailPost {
  readonly deg: number;
  readonly rad: number;
  readonly x: number;
  readonly z: number;
}

export interface OrientedRailPanel {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly hw: number;
  readonly hh: number;
  readonly hd: number;
  readonly yaw: number;
}

const buildArc = (
  stations: readonly (readonly [number, number])[],
): TerraceRailPost[] =>
  stations.map(([deg, rad]) => {
    const a = (deg * Math.PI) / 180;
    return {
      deg,
      rad,
      x: PURPLE_TERRACE_CENTER.x + Math.cos(a) * rad,
      z: PURPLE_TERRACE_CENTER.z + Math.sin(a) * rad,
    };
  });

/** Visual balustrade arcs rendered in `purpleTerraceRail.ts`. */
export const PURPLE_TERRACE_ARCS: readonly [
  readonly TerraceRailPost[],
  readonly TerraceRailPost[],
] = [
  buildArc(PURPLE_TERRACE_RAIL.northVisualStations),
  buildArc(PURPLE_TERRACE_RAIL.southStations),
];

/** Strictly convex physical barrier chains (zero concave bench-to-rail corner pockets). */
export const PURPLE_TERRACE_BARRIERS: readonly [
  readonly TerraceRailPost[],
  readonly TerraceRailPost[],
] = [
  buildArc(PURPLE_TERRACE_RAIL.northBarrierStations),
  buildArc(PURPLE_TERRACE_RAIL.southStations),
];

const benchApex = PURPLE_TERRACE_BARRIERS[0][2],
  benchLeft = PURPLE_TERRACE_BARRIERS[0][1],
  benchRight = PURPLE_TERRACE_BARRIERS[0][3],
  chordDx = benchRight.x - benchLeft.x,
  chordDz = benchRight.z - benchLeft.z,
  chordLen = Math.hypot(chordDx, chordDz),
  candNx = -chordDz / chordLen,
  candNz = chordDx / chordLen,
  outDot =
    (benchApex.x - PURPLE_TERRACE_CENTER.x) * candNx +
    (benchApex.z - PURPLE_TERRACE_CENTER.z) * candNz,
  outX = outDot >= 0 ? candNx : -candNx,
  outZ = outDot >= 0 ? candNz : -candNz;

/** Built-in overlook bench (`古钟看台`) nestled flush inside the north seaward balustrade (`287°`). */
export const PURPLE_TERRACE_BENCH = {
  x: benchApex.x + outX * 0.03,
  z: benchApex.z + outZ * 0.03,
  yaw: -Math.atan2(chordDz, chordDx),
  halfWidth: 0.45,
  depth: 0.24,
  seatTop: 0.315,
  height: 0.52,
  outX,
  outZ,
} as const;

export const purpleTerracePostColliders: {
  x: number;
  z: number;
  r: number;
  h: number;
}[] = [...PURPLE_TERRACE_ARCS.flat(), ...PURPLE_TERRACE_BARRIERS[0]].map((p) => ({
  x: p.x,
  z: p.z,
  r: PURPLE_TERRACE_RAIL.colliderHalf,
  h: PURPLE_TERRACE_RAIL.height,
}));

function segDist(p: V2, a: V2, b: V2): number {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    l2 = dx * dx + dz * dz,
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (l2 || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

function pointInTriangle(p: V2, a: V2, b: V2, c: V2): boolean {
  const s1 = (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x),
    s2 = (c.x - b.x) * (p.z - b.z) - (c.z - b.z) * (p.x - b.x),
    s3 = (a.x - c.x) * (p.z - c.z) - (a.z - c.z) * (p.x - c.x);
  const hasNeg = s1 < 0 || s2 < 0 || s3 < 0,
    hasPos = s1 > 0 || s2 > 0 || s3 > 0;
  return !(hasNeg && hasPos);
}

export function purpleTerraceSeatMark(_restSite?: V2): V2 {
  return {
    x: benchApex.x - outX * 0.45,
    z: benchApex.z - outZ * 0.45,
  };
}

export function purpleTerraceRailBlocks(p: V2, radius: number): boolean {
  const r = Math.max(0.001, radius) + PURPLE_TERRACE_RAIL.walkHalf;
  if (
    Math.abs(p.x - PURPLE_TERRACE_CENTER.x) > PURPLE_TERRACE_CENTER.r + r ||
    Math.abs(p.z - PURPLE_TERRACE_CENTER.z) > PURPLE_TERRACE_CENTER.r + r
  )
    return false;
  for (const chain of [...PURPLE_TERRACE_BARRIERS, PURPLE_TERRACE_ARCS[0]]) {
    for (let i = 1; i < chain.length; i++) {
      if (segDist(p, chain[i - 1], chain[i]) < r) return true;
    }
  }
  const inner = PURPLE_TERRACE_BARRIERS[0],
    vis = PURPLE_TERRACE_ARCS[0];
  for (let i = 1; i < inner.length; i++) {
    if (
      pointInTriangle(p, inner[i - 1], vis[i - 1], vis[i]) ||
      pointInTriangle(p, inner[i - 1], vis[i], inner[i])
    )
      return true;
  }
  return false;
}

export function purpleTerraceBlocks(
  _restSite: V2,
  p: V2,
  radius: number,
): boolean {
  return purpleTerraceRailBlocks(p, radius);
}

/** Builds physical Rapier cuboid colliders for all convex barrier spans and visual balustrade spans. */
export function purpleTerracePanels(
  _restSite: V2,
  heightAt: (p: V2) => number,
): OrientedRailPanel[] {
  const panels: OrientedRailPanel[] = [];
  const hh = (PURPLE_TERRACE_RAIL.height + 0.08) * 0.5;
  for (const chain of [...PURPLE_TERRACE_BARRIERS, PURPLE_TERRACE_ARCS[0]]) {
    for (let i = 1; i < chain.length; i++) {
      const a = chain[i - 1],
        b = chain[i],
        mx = (a.x + b.x) * 0.5,
        mz = (a.z + b.z) * 0.5,
        dx = b.x - a.x,
        dz = b.z - a.z,
        span = Math.hypot(dx, dz),
        groundY = Math.min(heightAt(a), heightAt(b), heightAt({ x: mx, z: mz }));
      panels.push({
        x: mx,
        y: groundY - 0.08 + hh,
        z: mz,
        hw: span * 0.5,
        hh,
        hd: PURPLE_TERRACE_RAIL.colliderHalf,
        yaw: -Math.atan2(dz, dx),
      });
    }
  }
  return panels;
}

/** Smooth multi-chord tangential step along curved outdoor stair curbs & terrace balustrades. */
export function purpleOutdoorSlideStep(
  x: number,
  z: number,
  dx: number,
  dz: number,
  can: (px: number, pz: number) => boolean,
): V2 {
  const total = Math.hypot(dx, dz);
  if (total < 1e-8 || can(x + dx, z + dz) || !can(x, z)) return { x: dx, z: dz };
  const chunks = Math.min(3, Math.max(1, Math.ceil(total / 0.045)));
  let cx = x,
    cz = z;
  const ux = dx / chunks,
    uz = dz / chunks;
  for (let i = 0; i < chunks; i++) {
    if (can(cx + ux, cz + uz)) {
      cx += ux;
      cz += uz;
      continue;
    }
    const step = mapleBankStep(cx, cz, ux, uz, can);
    if (!can(cx + step.dx, cz + step.dz)) break;
    cx += step.dx;
    cz += step.dz;
    if (Math.hypot(step.dx, step.dz) < 1e-5) break;
  }
  return { x: cx - x, z: cz - z };
}
