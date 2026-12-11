import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import type {Journey} from '../game/campaign-types.ts';
import type {IslandId} from '../islands/contract.ts';
import {groundHeight,siteOf,type WorldSite} from '../islands/world.ts';
import {isGatherPickup} from '../fx/gather-claim.ts';
import {Paper,type Vec} from './paperGeometry.ts';

export const MOON_NACRE_ISLAND: IslandId = 'moon-shell';
export const MOON_NACRE_SITE = siteOf(MOON_NACRE_ISLAND, 'resource')!;

export const MOON_NACRE_OPEN_RAD = -0.64;
export const MOON_NACRE_CLOSED_RAD = 0;
export const MOON_NACRE_PEARL_FLIGHT_TICKS = 28;
export const MOON_NACRE_CLOSE_DELAY_TICKS = 4;
export const MOON_NACRE_CLOSE_TICKS = 22;
export const MOON_NACRE_HINGE_POS: Vec = [0, 0.132, -0.215];
export const MOON_NACRE_PEARL_REST: Vec = [0, 0.168, 0.024];
export const MOON_NACRE_YAW = -0.35;

export const MOON_NACRE_NODES = {
  root: 'moon-nacre.site',
  sandBed: 'moon-nacre.sand-bed',
  lowerShell: 'moon-nacre.lower-shell',
  upperHinge: 'moon-nacre.upper-hinge',
  upperShell: 'moon-nacre.upper-shell',
  pearlGlow: 'moon-nacre.pearl-glow',
} as const;

export type MoonNacreState = 'intact' | 'harvesting' | 'depleted';

export interface MoonNacreFrame {
  state: MoonNacreState;
  gathered: boolean;
  lidAngle: number;
  closeProgress: number;
  pearlVisible: boolean;
  pearlFlightProgress: number;
  pearlLocalPos: Vec;
  pearlScale: number;
  pearlSpinY: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

export function isMoonNacreResourceSite(island: IslandId, kind: WorldSite['kind']): boolean {
  return island === MOON_NACRE_ISLAND && kind === 'resource';
}

export function moonNacreFull(j: Journey | null | undefined): boolean {
  return !j?.gathered.includes(MOON_NACRE_ISLAND);
}

/**
 * Pure frame evaluator for the Moon Shell island's Moon Nacre harvest node:
 * - `intact`: slightly parted mother-of-pearl bivalve revealing a luminous pearl.
 * - `harvesting`: pearl launches along a parabolic arc toward the hero while the
 *   upper valve smoothly closes onto the lower valve.
 * - `depleted`: pearl is gone and the closed empty bivalve pedestal stays in place
 *   (including on cold diary reloads).
 */
export function moonNacreFrame(s: GameState, calm = false): MoonNacreFrame {
  const j = s.journey;
  const gathered = !moonNacreFull(j);
  const baseY = groundHeight(MOON_NACRE_ISLAND, MOON_NACRE_SITE);

  if (!gathered) {
    const live = !calm && j?.island === MOON_NACRE_ISLAND && j.region === 'land' && !j.transition;
    const t = s.tick / 60;
    const breath = live ? 0.036 * Math.sin(t * 2.15) : 0;
    const bob = live ? 0.011 * Math.sin(t * 2.7 + 0.6) : 0;
    return {
      state: 'intact',
      gathered: false,
      lidAngle: MOON_NACRE_OPEN_RAD - Math.abs(breath),
      closeProgress: 0,
      pearlVisible: true,
      pearlFlightProgress: 0,
      pearlLocalPos: [
        MOON_NACRE_PEARL_REST[0],
        MOON_NACRE_PEARL_REST[1] + bob,
        MOON_NACRE_PEARL_REST[2],
      ],
      pearlScale: 1,
      pearlSpinY: live ? t * 0.85 : 0,
    };
  }

  const flightTicks = calm ? 12 : MOON_NACRE_PEARL_FLIGHT_TICKS;
  const closeDelay = calm ? 2 : MOON_NACRE_CLOSE_DELAY_TICKS;
  const closeTicks = calm ? 10 : MOON_NACRE_CLOSE_TICKS;
  const totalSpan = Math.max(flightTicks, closeDelay + closeTicks);

  let age = Infinity;
  if (j?.island === MOON_NACRE_ISLAND && j.region === 'land' && !j.transition) {
    for (let i = s.events.length - 1; i >= 0; i--) {
      const e = s.events[i];
      const dt = s.tick - e.tick;
      if (dt >= totalSpan) break;
      if (e.epoch !== s.epoch || dt < 0) continue;
      if (
        isGatherPickup(e) &&
        Math.abs(e.x - MOON_NACRE_SITE.x) < 0.025 &&
        Math.abs(e.z - MOON_NACRE_SITE.z) < 0.025
      ) {
        age = dt;
        break;
      }
    }
  }

  if (!Number.isFinite(age) || age >= totalSpan) {
    return {
      state: 'depleted',
      gathered: true,
      lidAngle: MOON_NACRE_CLOSED_RAD,
      closeProgress: 1,
      pearlVisible: false,
      pearlFlightProgress: 1,
      pearlLocalPos: [...MOON_NACRE_PEARL_REST],
      pearlScale: 0,
      pearlSpinY: 0,
    };
  }

  const closeRaw = clamp01((age - closeDelay + 1) / closeTicks);
  const closeProgress = smoothstep(closeRaw);
  const lidAngle = MOON_NACRE_OPEN_RAD + (MOON_NACRE_CLOSED_RAD - MOON_NACRE_OPEN_RAD) * closeProgress;

  const flightProgress = clamp01((age + 1) / flightTicks);
  const travel = smoothstep(flightProgress);
  const pearlVisible = age < flightTicks;

  const dx = s.hero.x - MOON_NACRE_SITE.x;
  const dy = (s.hero.y - baseY) + 0.72;
  const dz = s.hero.z - MOON_NACRE_SITE.z;
  const cosYaw = Math.cos(MOON_NACRE_YAW);
  const sinYaw = Math.sin(MOON_NACRE_YAW);
  const targetX = dx * cosYaw - dz * sinYaw;
  const targetY = dy;
  const targetZ = dx * sinYaw + dz * cosYaw;
  const arcLift = 0.56 * Math.sin(Math.PI * flightProgress);

  const px = MOON_NACRE_PEARL_REST[0] + (targetX - MOON_NACRE_PEARL_REST[0]) * travel;
  const py = MOON_NACRE_PEARL_REST[1] + (targetY - MOON_NACRE_PEARL_REST[1]) * travel + arcLift;
  const pz = MOON_NACRE_PEARL_REST[2] + (targetZ - MOON_NACRE_PEARL_REST[2]) * travel;

  const shrink = flightProgress > 0.76 ? smoothstep((flightProgress - 0.76) / 0.24) : 0;
  const pearlScale = pearlVisible ? Math.max(0.25, 1 - 0.65 * shrink) : 0;

  return {
    state: 'harvesting',
    gathered: true,
    lidAngle,
    closeProgress,
    pearlVisible,
    pearlFlightProgress: flightProgress,
    pearlLocalPos: [px, py, pz],
    pearlScale,
    pearlSpinY: flightProgress * Math.PI * 3,
  };
}

// A052 palette (from src/islands/moon-shell/assets/items/moon-nacre/asset.json)
const PAL = {
  paperWhite: '#FAF6EE',
  sandLight: '#E5CDB8',
  sandMid: '#CCA990',
  sandShade: '#9C7A62',
  sandDeep: '#7E614D',
  nacreLavender: '#DCD0EC',
  nacreCyan: '#C4E2E6',
  nacreCherry: '#F2D6E0',
  pearlCore: '#FFFDF7',
  reefBase: '#A99C8A',
  reefSide: '#877B6C',
} as const;

const RIBS = 9;

function buildSandBedGeometry(): T.BufferGeometry {
  const b = new Paper();
  const n = 10;
  const ring = (r: number, y: number, squash: number, i: number): Vec => {
    const a = (i * Math.PI * 2) / n + 0.24;
    const wob = 1 + 0.08 * Math.sin(i * 2.3);
    return [Math.cos(a) * r * wob, y, Math.sin(a) * r * squash * wob - 0.015];
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const b0 = ring(0.41, -0.012, 0.84, i);
    const b1 = ring(0.41, -0.012, 0.84, j);
    const m0 = ring(0.34, 0.044, 0.82, i);
    const m1 = ring(0.34, 0.044, 0.82, j);
    const t0 = ring(0.24, 0.062, 0.78, i);
    const t1 = ring(0.24, 0.062, 0.78, j);
    b.quad(b0, b1, m1, m0, i % 2 ? PAL.reefSide : PAL.sandShade);
    b.quad(m0, m1, t1, t0, i % 2 ? PAL.reefBase : PAL.sandMid);
    b.tri([0, 0.056, -0.015], t1, t0, PAL.sandLight);
  }
  return b.geom();
}

/**
 * Fan-ribbed scalloped lower bivalve resting on the sand bed.
 * Hinge is at the rear (-Z), fluted scalloped lip opens forward (+Z).
 */
function buildLowerShellGeometry(): T.BufferGeometry {
  const b = new Paper();
  const hingeY = 0.128;
  const hingeZ = -0.215;

  const ribPoint = (i: number, u: number, isInner: boolean): Vec => {
    const frac = i / RIBS; // 0..1 from left (-X) to right (+X)
    const sweep = (frac - 0.5) * Math.PI * 1.16; // wide fan spread
    const fluted = (i % 2 === 0 ? 1 : -1) * 0.018 * u * u;
    const radius = 0.05 + u * (0.445 + (i % 2 === 0 ? 0.022 : -0.008));
    const x = Math.sin(sweep) * radius;
    const z = hingeZ + Math.cos(sweep) * radius * 0.96;
    // Bowl drops toward middle then lifts cleanly at the scalloped lip
    const bowl = -0.088 * Math.sin(Math.PI * u) + 0.026 * u * u;
    const thickness = isInner ? 0.028 * (0.35 + 0.65 * Math.sin(Math.PI * u * 0.85)) : 0;
    const y = hingeY + bowl + thickness + fluted;
    return [x, y, z];
  };

  const innerNacre = [PAL.nacreLavender, PAL.nacreCyan, PAL.nacreCherry, PAL.paperWhite];
  const outerSand = [PAL.sandLight, PAL.sandMid, PAL.sandShade];

  const steps = [0.0, 0.34, 0.68, 1.0];
  for (let s = 0; s + 1 < steps.length; s++) {
    const u0 = steps[s];
    const u1 = steps[s + 1];
    for (let i = 0; i < RIBS; i++) {
      // Outer shell surface
      const o00 = ribPoint(i, u0, false);
      const o10 = ribPoint(i + 1, u0, false);
      const o11 = ribPoint(i + 1, u1, false);
      const o01 = ribPoint(i, u1, false);
      const outerCol = outerSand[(i + s) % outerSand.length];
      b.quad(o00, o01, o11, o10, outerCol);

      // Inner mother-of-pearl bowl surface
      const n00 = ribPoint(i, u0, true);
      const n10 = ribPoint(i + 1, u0, true);
      const n11 = ribPoint(i + 1, u1, true);
      const n01 = ribPoint(i, u1, true);
      const innerCol = s === 0 ? PAL.sandShade : innerNacre[(i + s) % innerNacre.length];
      b.quad(n00, n10, n11, n01, innerCol);
    }
  }

  // Scalloped front paper-white lip connecting outer and inner edge
  for (let i = 0; i < RIBS; i++) {
    const o0 = ribPoint(i, 1, false);
    const o1 = ribPoint(i + 1, 1, false);
    const n1 = ribPoint(i + 1, 1, true);
    const n0 = ribPoint(i, 1, true);
    b.quad(o0, n0, n1, o1, PAL.paperWhite);
  }

  // Rear umbo / hinge ear tabs
  for (const side of [-1, 1]) {
    const e0: Vec = [side * 0.04, hingeY - 0.02, hingeZ - 0.03];
    const e1: Vec = [side * 0.145, hingeY - 0.01, hingeZ - 0.015];
    const e2: Vec = [side * 0.12, hingeY + 0.025, hingeZ + 0.025];
    const e3: Vec = [side * 0.03, hingeY + 0.02, hingeZ + 0.01];
    b.quad(e0, e1, e2, e3, PAL.sandMid);
  }

  return b.geom();
}

/**
 * Domed scalloped upper bivalve built in local hinge space (pivot at [0, 0, 0]).
 * At rotation.x === 0 (MOON_NACRE_CLOSED_RAD) it closes snugly over the lower shell;
 * at rotation.x === MOON_NACRE_OPEN_RAD (-0.64 rad) it opens upward to reveal the pearl.
 */
function buildUpperShellGeometry(): T.BufferGeometry {
  const b = new Paper();

  const ribPoint = (i: number, u: number, isInner: boolean): Vec => {
    const frac = i / RIBS;
    const sweep = (frac - 0.5) * Math.PI * 1.16;
    const fluted = (i % 2 === 0 ? 1 : -1) * 0.020 * u * u;
    const radius = 0.05 + u * (0.45 + (i % 2 === 0 ? 0.024 : -0.008));
    const x = Math.sin(sweep) * radius;
    const z = Math.cos(sweep) * radius * 0.96;
    // Domed upward arch, closing down to meet the lower lip at u = 1
    const dome = 0.175 * Math.sin(Math.PI * Math.pow(u, 0.88)) + 0.016 * (1 - u);
    const thickness = isInner ? -0.026 * (0.35 + 0.65 * Math.sin(Math.PI * u * 0.85)) : 0;
    const y = dome + thickness + fluted;
    return [x, y, z];
  };

  const outerSand = [PAL.sandLight, PAL.paperWhite, PAL.sandMid, PAL.sandLight];
  const innerNacre = [PAL.nacreCyan, PAL.nacreCherry, PAL.nacreLavender, PAL.paperWhite];

  const steps = [0.0, 0.34, 0.68, 1.0];
  for (let s = 0; s + 1 < steps.length; s++) {
    const u0 = steps[s];
    const u1 = steps[s + 1];
    for (let i = 0; i < RIBS; i++) {
      const o00 = ribPoint(i, u0, false);
      const o10 = ribPoint(i + 1, u0, false);
      const o11 = ribPoint(i + 1, u1, false);
      const o01 = ribPoint(i, u1, false);
      const outerCol = s === steps.length - 2 && i % 2 === 0
        ? PAL.paperWhite
        : outerSand[(i + s) % outerSand.length];
      b.quad(o00, o10, o11, o01, outerCol);

      const n00 = ribPoint(i, u0, true);
      const n10 = ribPoint(i + 1, u0, true);
      const n11 = ribPoint(i + 1, u1, true);
      const n01 = ribPoint(i, u1, true);
      b.quad(n00, n01, n11, n10, innerNacre[(i + s) % innerNacre.length]);
    }
  }

  // Front scalloped lip
  for (let i = 0; i < RIBS; i++) {
    const o0 = ribPoint(i, 1, false);
    const o1 = ribPoint(i + 1, 1, false);
    const n1 = ribPoint(i + 1, 1, true);
    const n0 = ribPoint(i, 1, true);
    b.quad(o0, o1, n1, n0, PAL.paperWhite);
  }

  return b.geom();
}

/**
 * Faceted luminous mother-of-pearl orb with a soft iridescent nacre halo collar.
 */
function buildPearlGlowGeometry(): T.BufferGeometry {
  const b = new Paper();
  const segs = 10;
  const rings: [number, number][] = [
    [-0.104, 0.0],
    [-0.078, 0.072],
    [-0.022, 0.106],
    [0.036, 0.102],
    [0.084, 0.064],
    [0.108, 0.0],
  ];
  const pearlPalette = [
    PAL.pearlCore,
    PAL.nacreCherry,
    PAL.paperWhite,
    PAL.nacreCyan,
    PAL.nacreLavender,
  ];

  const pt = (rIdx: number, sIdx: number): Vec => {
    const [y, r] = rings[rIdx];
    const a = (sIdx * Math.PI * 2) / segs + rIdx * 0.28;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };

  for (let r = 0; r + 1 < rings.length; r++) {
    for (let s = 0; s < segs; s++) {
      const sNext = (s + 1) % segs;
      const col = pearlPalette[(s + r) % pearlPalette.length];
      if (r === 0) {
        b.tri(pt(0, 0), pt(1, sNext), pt(1, s), col);
      } else if (r === rings.length - 2) {
        b.tri(pt(r, s), pt(r, sNext), pt(r + 1, 0), PAL.pearlCore);
      } else {
        b.quad(pt(r, s), pt(r, sNext), pt(r + 1, sNext), pt(r + 1, s), col);
      }
    }
  }

  // Iridescent petal halo ring hugging the pearl equator
  const petals = 8;
  for (let i = 0; i < petals; i++) {
    const a0 = (i * Math.PI * 2) / petals;
    const a1 = ((i + 0.5) * Math.PI * 2) / petals;
    const a2 = ((i + 1) * Math.PI * 2) / petals;
    const innerR = 0.102;
    const outerR = 0.156;
    const col = i % 3 === 0 ? PAL.nacreCyan : i % 3 === 1 ? PAL.nacreCherry : PAL.nacreLavender;
    b.tri(
      [Math.cos(a0) * innerR, -0.018, Math.sin(a0) * innerR],
      [Math.cos(a2) * innerR, -0.018, Math.sin(a2) * innerR],
      [Math.cos(a1) * outerR, 0.008, Math.sin(a1) * outerR],
      col,
    );
  }

  return b.geom();
}

export function moonNacrePaper(shellMat: T.Material, glowMat: T.Material) {
  const root = new T.Group();
  root.name = MOON_NACRE_NODES.root;
  root.position.set(
    MOON_NACRE_SITE.x,
    groundHeight(MOON_NACRE_ISLAND, MOON_NACRE_SITE),
    MOON_NACRE_SITE.z,
  );
  // Orient shell slightly toward the tide-maze approach path
  root.rotation.y = MOON_NACRE_YAW;

  const sandBed = new T.Mesh(buildSandBedGeometry(), shellMat);
  sandBed.name = MOON_NACRE_NODES.sandBed;
  sandBed.receiveShadow = true;

  const lowerShell = new T.Mesh(buildLowerShellGeometry(), shellMat);
  lowerShell.name = MOON_NACRE_NODES.lowerShell;
  lowerShell.receiveShadow = true;

  const upperHinge = new T.Group();
  upperHinge.name = MOON_NACRE_NODES.upperHinge;
  upperHinge.position.set(...MOON_NACRE_HINGE_POS);

  const upperShell = new T.Mesh(buildUpperShellGeometry(), shellMat);
  upperShell.name = MOON_NACRE_NODES.upperShell;
  upperShell.receiveShadow = true;
  upperHinge.add(upperShell);

  const pearlGlow = new T.Mesh(buildPearlGlowGeometry(), glowMat);
  pearlGlow.name = MOON_NACRE_NODES.pearlGlow;
  pearlGlow.position.set(...MOON_NACRE_PEARL_REST);

  root.add(sandBed, lowerShell, upperHinge, pearlGlow);

  function present(s: GameState, calm: boolean): MoonNacreFrame {
    const f = moonNacreFrame(s, calm);
    sandBed.visible = true;
    lowerShell.visible = true;
    upperShell.visible = true;
    upperHinge.rotation.x = f.lidAngle;

    pearlGlow.visible = f.pearlVisible;
    if (f.pearlVisible) {
      pearlGlow.position.set(...f.pearlLocalPos);
      pearlGlow.scale.setScalar(f.pearlScale);
      pearlGlow.rotation.y = f.pearlSpinY;
    }
    return f;
  }

  return {
    root,
    sandBed,
    lowerShell,
    upperHinge,
    upperShell,
    pearlGlow,
    present,
    dispose() {
      sandBed.geometry.dispose();
      lowerShell.geometry.dispose();
      upperShell.geometry.dispose();
      pearlGlow.geometry.dispose();
    },
  };
}
