import type { V2 } from "./contract.ts";
import type { SeaShot } from "./campaign-types.ts";

/** Gold Fox (`gold-fox` / `maple-gold`) twin wind-blade launch & damage contract. */
export const FOX_GUST = {
  tell: 46,
  release: 4,
  offsets: [-0.12, 0.12] as const,
  muzzleOffset: 0.72,
  speed: 3.8,
  radius: 0.22,
  y: 0.62,
  baseDamage: 11,
  standardEarnedDamage: 9,
} as const;

/** Normalized crescent geometry matching `liveShot` / `shotPoint` in `src/fx/skill-ink.ts`. */
export const MAPLE_GOLD_GUST_BLADE = {
  facets: 13,
  archBulge: 0.54,
  frontOffset: 0.12,
  foldStep: 0.3,
  frontStrokeWidth: 0.21,
  backStrokeWidth: 0.19,
} as const;

type UnitPt = Readonly<{ s: number; f: number }>;
type UnitQuad = readonly [UnitPt, UnitPt, UnitPt, UnitPt];

function unitArcPoint(u: number, fold: 0 | 1): UnitPt {
  const arch = Math.sin(Math.PI * u);
  return {
    s: 2 * u - 1,
    f:
      arch * MAPLE_GOLD_GUST_BLADE.archBulge +
      MAPLE_GOLD_GUST_BLADE.frontOffset -
      fold * MAPLE_GOLD_GUST_BLADE.foldStep,
  };
}

function buildUnitEnvelope(): {
  quads: readonly UnitQuad[];
  halfSpanSide: number;
  frontApex: number;
  centerBack: number;
  wingtipBack: number;
  boundRadius: number;
} {
  const n = MAPLE_GOLD_GUST_BLADE.facets;
  const quads: UnitQuad[] = [];
  const folds: readonly [0 | 1, number][] = [
    [0, MAPLE_GOLD_GUST_BLADE.frontStrokeWidth * 0.5],
    [1, MAPLE_GOLD_GUST_BLADE.backStrokeWidth * 0.5],
  ];
  let halfSpanSide = 0,
    frontApex = -Infinity,
    wingtipBack = Infinity,
    boundRadius = 0;

  const track = (p: UnitPt) => {
    halfSpanSide = Math.max(halfSpanSide, Math.abs(p.s));
    frontApex = Math.max(frontApex, p.f);
    wingtipBack = Math.min(wingtipBack, p.f);
    boundRadius = Math.max(boundRadius, Math.hypot(p.s, p.f));
  };

  for (const [fold, hw] of folds) {
    for (let i = 0; i < n; i++) {
      const a = unitArcPoint(i / n, fold),
        z = unitArcPoint((i + 1) / n, fold);
      const ds = z.s - a.s,
        df = z.f - a.f,
        len = Math.hypot(ds, df) || 1;
      const ns = (-df / len) * hw,
        nf = (ds / len) * hw;
      // Counter-clockwise winding in (s, f): left-of-segment -> right-of-segment
      const q: UnitQuad = [
        { s: a.s + ns, f: a.f + nf },
        { s: a.s - ns, f: a.f - nf },
        { s: z.s - ns, f: z.f - nf },
        { s: z.s + ns, f: z.f + nf },
      ];
      q.forEach(track);
      quads.push(q);
    }
  }

  // Bridge the two folds into one watertight crescent body without altering outer edges.
  for (let i = 0; i < n; i++) {
    const a0 = unitArcPoint(i / n, 0),
      z0 = unitArcPoint((i + 1) / n, 0);
    const a1 = unitArcPoint(i / n, 1),
      z1 = unitArcPoint((i + 1) / n, 1);
    quads.push([a0, z0, z1, a1]);
  }

  const centerBack =
    MAPLE_GOLD_GUST_BLADE.archBulge +
    MAPLE_GOLD_GUST_BLADE.frontOffset -
    MAPLE_GOLD_GUST_BLADE.foldStep -
    MAPLE_GOLD_GUST_BLADE.backStrokeWidth * 0.5;

  return {
    quads,
    halfSpanSide,
    frontApex,
    centerBack,
    wingtipBack,
    boundRadius,
  };
}

const UNIT_ENVELOPE = buildUnitEnvelope();

export const MAPLE_GOLD_GUST_ENVELOPE = Object.freeze({
  unitHalfSpanSide: UNIT_ENVELOPE.halfSpanSide,
  unitFrontApex: UNIT_ENVELOPE.frontApex,
  unitCenterBack: UNIT_ENVELOPE.centerBack,
  unitWingtipBack: UNIT_ENVELOPE.wingtipBack,
  unitBoundRadius: UNIT_ENVELOPE.boundRadius,
  halfSpanSide: FOX_GUST.radius * UNIT_ENVELOPE.halfSpanSide,
  frontApex: FOX_GUST.radius * UNIT_ENVELOPE.frontApex,
  centerBack: FOX_GUST.radius * UNIT_ENVELOPE.centerBack,
  wingtipBack: FOX_GUST.radius * UNIT_ENVELOPE.wingtipBack,
  boundRadius: FOX_GUST.radius * UNIT_ENVELOPE.boundRadius,
});

export function isMapleGoldGust(
  q: Pick<SeaShot, "kind" | "source" | "reflected">,
): boolean {
  return q.kind === "gust" && q.source === "gold-fox" && !q.reflected;
}

function insideConvexQuad(s: number, f: number, q: UnitQuad): boolean {
  let pos = false,
    neg = false;
  for (let i = 0; i < 4; i++) {
    const a = q[i],
      b = q[(i + 1) & 3];
    const cross = (b.s - a.s) * (f - a.f) - (b.f - a.f) * (s - a.s);
    if (cross > 1e-12) pos = true;
    else if (cross < -1e-12) neg = true;
    if (pos && neg) return false;
  }
  return true;
}

function closestOnUnitEnvelope(
  s: number,
  f: number,
  out: { s: number; f: number; d2: number },
): void {
  for (const q of UNIT_ENVELOPE.quads) {
    if (insideConvexQuad(s, f, q)) {
      out.s = s;
      out.f = f;
      out.d2 = 0;
      return;
    }
  }
  let bestD2 = Infinity,
    bestS = s,
    bestF = f;
  for (const q of UNIT_ENVELOPE.quads) {
    for (let i = 0; i < 4; i++) {
      const a = q[i],
        b = q[(i + 1) & 3];
      const ds = b.s - a.s,
        df = b.f - a.f,
        l2 = ds * ds + df * df;
      const t =
        l2 > 0
          ? Math.max(0, Math.min(1, ((s - a.s) * ds + (f - a.f) * df) / l2))
          : 0;
      const cs = a.s + ds * t,
        cf = a.f + df * t;
      const d2 = (s - cs) * (s - cs) + (f - cf) * (f - cf);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestS = cs;
        bestF = cf;
      }
    }
  }
  out.s = bestS;
  out.f = bestF;
  out.d2 = bestD2;
}

const scratch = { s: 0, f: 0, d2: 0 };

export type MapleGoldGustContact = {
  x: number;
  z: number;
  distance: number;
  side: number;
  fwd: number;
};

/** Exact XZ distance (metres) from `point` to the rendered Gold Fox crescent wind-blade (`0` inside). */
export function mapleGoldGustBladeDistance(
  q: Pick<SeaShot, "x" | "z" | "vx" | "vz" | "radius">,
  point: V2,
): number {
  const r = Math.max(0.045, q.radius);
  const speed = Math.hypot(q.vx, q.vz);
  const sin = speed > 1e-9 ? q.vx / speed : 0,
    cos = speed > 1e-9 ? q.vz / speed : 1;
  const dx = point.x - q.x,
    dz = point.z - q.z;
  const side = cos * dx - sin * dz,
    fwd = sin * dx + cos * dz;
  closestOnUnitEnvelope(side / r, fwd / r, scratch);
  return Math.sqrt(scratch.d2) * r;
}

/** Oriented crescent wind-blade vs circular disc (`target`, `targetRadius`) contact test. */
export function mapleGoldGustBladeContact(
  q: Pick<SeaShot, "x" | "z" | "vx" | "vz" | "radius">,
  target: V2,
  targetRadius: number,
): MapleGoldGustContact | null {
  const r = Math.max(0.045, q.radius);
  const dx = target.x - q.x,
    dz = target.z - q.z;
  const bound = targetRadius + r * UNIT_ENVELOPE.boundRadius;
  if (dx * dx + dz * dz > bound * bound) return null;

  const speed = Math.hypot(q.vx, q.vz);
  const sin = speed > 1e-9 ? q.vx / speed : 0,
    cos = speed > 1e-9 ? q.vz / speed : 1;
  const side = cos * dx - sin * dz,
    fwd = sin * dx + cos * dz;
  closestOnUnitEnvelope(side / r, fwd / r, scratch);
  const distance = Math.sqrt(scratch.d2) * r;
  if (distance > targetRadius) return null;

  const sideC = scratch.s * r,
    fwdC = scratch.f * r;
  return {
    x: q.x + cos * sideC + sin * fwdC,
    z: q.z - sin * sideC + cos * fwdC,
    distance,
    side,
    fwd,
  };
}
