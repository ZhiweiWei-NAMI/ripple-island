// Moon Shell Giant Shell Arcade (巨贝拱廊｜折纸梯平台 -> 回音贝洞 -> 贝背折纸梯小密室):
// 1. Origami stair treads laid flush onto the continuous walkable elevation field.
// 2. Overarching mother-of-pearl shell arches & giant shell domes with smooth,
//    distance-gated sightline cutaway (100% opaque in Market / Tide-Maze / Duel).
// 3. Smooth vertical stair camera follow & analytic exterior-of-dome near-plane guard.
import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {ARCHIPELAGO,ROOM_PROPS,propAnchor,groundHeight,type WorldPoint} from '../islands/world.ts';
import {Paper,beam,box,drum,type Vec} from './paperGeometry.ts';

export interface ShellDomeVolume {
  id: string;
  center: { x: number; y: number; z: number };
  radii: { x: number; y: number; z: number };
}

export const MOON_SHELL_DOMES: readonly ShellDomeVolume[] = [
  // Giant Shell Arch vault spanning shell-terrace (-18.965,-53.706) <-> (-17.620,-50.580)
  {
    id: 'shell-terrace-arch',
    center: { x: -18.29, y: 1.52, z: -52.14 },
    radii: { x: 1.48, y: 1.48, z: 2.05 },
  },
  // Shell cluster anchored on shell-terrace NW rim (-18.965, -53.592)
  {
    id: 'shell-terrace-dome',
    center: { x: -19.12, y: 0.94, z: -53.58 },
    radii: { x: 1.38, y: 1.08, z: 0.96 },
  },
  // Giant shell cluster & bronze bell frame in echo-cave (-11.749, -54.697)
  {
    id: 'echo-cave-dome',
    center: { x: -11.96, y: 0.96, z: -54.52 },
    radii: { x: 1.88, y: 1.56, z: 1.28 },
  },
  // Dorsal back-stair shell arch spanning echo-cave--secret -> secret (-9.31, -56.86)
  {
    id: 'secret-back-arch',
    center: { x: -9.31, y: 1.18, z: -56.86 },
    radii: { x: 1.34, y: 1.24, z: 0.72 },
  },
] as const;

const quintic = (u: number) => {
  const t = Math.max(0, Math.min(1, u));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

function boxExteriorDistance(p: WorldPoint, cx: number, cz: number, hx: number, hz: number) {
  return Math.hypot(Math.max(0, Math.abs(p.x - cx) - hx), Math.max(0, Math.abs(p.z - cz) - hz));
}

/**
 * Spatial weights on Moon Shell land:
 * - `cutWeight` is 1 inside the two northern shell-arcade / origami-stair sightline envelopes,
 *   eases smoothly to 0 over a 1.55m apron, and is strictly 0 across Market, Tide-Maze,
 *   Duel, and Optional-Hunt.
 * - `cameraWeight` gently lifts the overhead camera pitch while traversing the arcade & stairs.
 */
export function moonShellArchZoneWeights(p: WorldPoint): { cutWeight: number; cameraWeight: number } {
  const dTerrace = boxExteriorDistance(p, -18.65, -53.60, 1.85, 3.60);
  const dBackStair = boxExteriorDistance(p, -10.80, -56.00, 3.10, 2.90);
  const dCut = Math.min(dTerrace, dBackStair);
  const cutWeight = dCut <= 0 ? 1 : dCut >= 1.55 ? 0 : 1 - quintic(dCut / 1.55);

  const dCamA = boxExteriorDistance(p, -18.35, -51.80, 2.45, 3.55);
  const dCamB = boxExteriorDistance(p, -10.45, -55.85, 2.85, 2.85);
  const dCam = Math.min(dCamA, dCamB);
  const cameraWeight = dCam <= 0 ? 1 : dCam >= 2.85 ? 0 : 1 - quintic(dCam / 2.85);
  return { cutWeight, cameraWeight };
}

/**
 * Minimum signed metric clearance (in metres) from a 3D point to all Moon Shell
 * overhead shell dome & arch volumes (> 0 strictly outside all domes, <= 0 inside).
 */
export function signedShellDomeClearance(p: { x: number; y: number; z: number }): number {
  let minClear = Infinity;
  for (const d of MOON_SHELL_DOMES) {
    const nx = (p.x - d.center.x) / d.radii.x;
    const ny = (p.y - d.center.y) / d.radii.y;
    const nz = (p.z - d.center.z) / d.radii.z;
    const norm = Math.hypot(nx, ny, nz);
    const minR = Math.min(d.radii.x, d.radii.y, d.radii.z);
    minClear = Math.min(minClear, (norm - 1) * minR);
  }
  return minClear;
}

const tmpDir = new T.Vector3();
const tmpProbe = new T.Vector3();

/**
 * Guarantees that both `camPos` and the camera near clipping plane (`nearDist` ahead of `camPos`)
 * remain at least `minMargin` metres outside every Moon Shell dome volume, even for anisotropic ellipsoids.
 */
export function ensureCameraOutsideShellDomes(
  camPos: T.Vector3,
  focusPos: T.Vector3,
  nearDist = 0.1,
  minMargin = 0.45,
): number {
  tmpDir.subVectors(focusPos, camPos);
  const len = tmpDir.length();
  if (len < 1e-6) return signedShellDomeClearance(camPos);
  tmpDir.divideScalar(len);

  const evalWorst = () =>
    Math.min(
      signedShellDomeClearance(camPos),
      signedShellDomeClearance(tmpProbe.copy(camPos).addScaledVector(tmpDir, nearDist)),
    );

  let worst = evalWorst();
  for (let iter = 0; iter < 6 && worst < minMargin; iter++) {
    const push = (minMargin - worst) * 1.45 + 0.025;
    camPos.addScaledVector(tmpDir, -push);
    worst = evalWorst();
  }
  return worst;
}

export interface MoonShellArchView {
  epoch: number;
  activeIsland: boolean;
  heroY: number;
  camWeight: number;
  dampedCut: number;
  focusLiftY: number;
  backLiftY: number;
  cutWeight: number;
  active: boolean;
}

export const newMoonShellArchView = (): MoonShellArchView => ({
  epoch: -1,
  activeIsland: false,
  heroY: 0,
  camWeight: 0,
  dampedCut: 0,
  focusLiftY: 0,
  backLiftY: 0,
  cutWeight: 0,
  active: false,
});

/**
 * Pure camera follow & cutaway controller for Moon Shell's Giant Shell Arcade and origami stairs.
 * Never mutates `GameState` or `Journey`. Inactive (all zeros) outside Moon Shell on-foot land play.
 */
export function updateMoonShellArchCamera(
  view: MoonShellArchView,
  state: GameState,
  dt: number,
): MoonShellArchView {
  const j = state.journey;
  const h = state.hero;
  const eligible =
    state.mode === 'approach' &&
    j?.island === 'moon-shell' &&
    j.region === 'land' &&
    j.travel === 'foot' &&
    !j.transition;

  if (!eligible) {
    view.epoch = state.epoch;
    view.activeIsland = false;
    view.heroY = 0;
    view.camWeight = 0;
    view.dampedCut = 0;
    view.focusLiftY = 0;
    view.backLiftY = 0;
    view.cutWeight = 0;
    view.active = false;
    return view;
  }

  const { cutWeight: rawCut, cameraWeight: rawCam } = moonShellArchZoneWeights(h);
  const clampedDt = Math.min(0.15, Math.max(0, dt));

  if (!view.activeIsland || view.epoch !== state.epoch) {
    view.epoch = state.epoch;
    view.activeIsland = true;
    view.heroY = Math.max(0, h.y);
    view.camWeight = rawCam;
    view.dampedCut = rawCut;
  } else {
    const kY = 1 - Math.exp(-clampedDt * 8.5);
    const kW = 1 - Math.exp(-clampedDt * 3.6);
    const kC = 1 - Math.exp(-clampedDt * 18.0);
    view.heroY += (Math.max(0, h.y) - view.heroY) * kY;
    view.camWeight += (rawCam - view.camWeight) * kW;
    view.dampedCut += (rawCut - view.dampedCut) * kC;
  }

  const effectiveCut = rawCut <= 0 && view.dampedCut < 0.015 ? 0 : Math.max(rawCut, rawCut > 0 ? view.dampedCut : 0);
  if (rawCut <= 0) view.dampedCut = 0;

  view.focusLiftY = view.heroY;
  view.backLiftY = 0.76 * view.camWeight;
  view.cutWeight = effectiveCut;
  view.active = effectiveCut > 0.001;
  return view;
}

function shellFan(b: Paper, x: number, y: number, z: number, s: number) {
  const a: Vec[] = [[x, y + 0.03 * s, z]];
  const r: Vec[] = [];
  for (let j = 0; j <= 13; j++) {
    const t = j / 13;
    const an = 0.04 + t * (Math.PI - 0.08);
    const u = Math.cos(an) * s;
    const h = Math.sin(an) * s;
    const pt: Vec = [x + u * 0.95, y + h * 0.97 + 0.07 * s, z - 0.17 * s - 0.18 * s * h];
    const ridge: Vec = [x + u * 0.82, y + h * 0.8 + 0.11 * s, z + (j % 2 ? 0.06 : -0.06) * s];
    if (j > 0) {
      b.tri(a[0], r[r.length - 1], ridge, j % 2 ? '#d6bda9' : '#e8d8bd');
      b.quad(r[r.length - 1], a[a.length - 1], pt, ridge, j % 2 ? '#c6a995' : '#eadac2');
    }
    a.push(pt);
    r.push(ridge);
  }
}

function bronzeBellRack(b: Paper, x: number, y: number, z: number, s: number) {
  beam(b, [x - 0.46 * s, y, z], [x - 0.45 * s, y + 1.11 * s, z], 0.053 * s, 0.049 * s, '#756654');
  beam(b, [x + 0.45 * s, y, z], [x + 0.45 * s, y + 1.11 * s, z], 0.05 * s, 0.046 * s, '#77675d');
  beam(b, [x - 0.54 * s, y + 1.1 * s, z], [x + 0.55 * s, y + 1.1 * s, z], 0.057 * s, 0.057 * s, '#8b765e');
  beam(b, [x, y + 1.09 * s, z], [x, y + 0.89 * s, z], 0.017 * s, 0.017 * s, '#a89777');
  drum(
    b,
    x,
    z,
    [0.4, 0.44, 0.51, 0.71, 0.84, 0.89].map((t) => y + t * s),
    [0.32, 0.35, 0.28, 0.22, 0.12, 0.06].map((t) => t * s),
    [['#82765c', '#8f8768'], ['#d0b583'], ['#7d806b', '#919277'], ['#b0a681'], ['#baa981']],
    10,
  );
  beam(b, [x, y + 0.48 * s, z], [x + 0.031 * s, y + 0.32 * s, z], 0.02 * s, 0.036 * s, '#675b56');
}

function buildRibbedShellArch(
  b: Paper,
  pierA: WorldPoint,
  pierB: WorldPoint,
  pierRadius: number,
  springLift: number,
  archRise: number,
  halfDepth: number,
  ribs: number,
) {
  const floor = (x: number, z: number) => groundHeight('moon-shell', { x, z });
  const ya = floor(pierA.x, pierA.z);
  const yb = floor(pierB.x, pierB.z);
  const springY = Math.max(ya, yb) + springLift;

  for (const [p, y0] of [
    [pierA, ya],
    [pierB, yb],
  ] as const) {
    drum(
      b,
      p.x,
      p.z,
      [y0 - 0.02, y0 + 0.14, y0 + 0.62, y0 + 1.12, springY + 0.03],
      [pierRadius, pierRadius * 0.96, pierRadius * 0.84, pierRadius * 0.82, pierRadius * 0.92],
      [['#8a7358', '#9e8466'], ['#c9a978', '#b79666'], ['#9c8468'], ['#DEC9A4', '#c7ae86']],
      7,
      0.18,
    );
  }

  const dx = pierB.x - pierA.x;
  const dz = pierB.z - pierA.z;
  const span = Math.hypot(dx, dz) || 1;
  const ux = dx / span;
  const uz = dz / span;
  const nx = -uz;
  const nz = ux;
  const mx = (pierA.x + pierB.x) * 0.5;
  const mz = (pierA.z + pierB.z) * 0.5;
  const halfSpan = span * 0.5;

  const pearlFaces = ['#faf0dc', '#f4c6d2', '#d7ccf2', '#b3e3ea', '#f5e6cc'];
  const soffitFaces = ['#cbb69b', '#bfa99a', '#b6b8cc', '#9ec5cc', '#d4c0a1'];

  const V = (along: number, y: number, depth: number): Vec => [
    mx + ux * along + nx * depth,
    y,
    mz + uz * along + nz * depth,
  ];

  for (let i = 0; i < ribs; i++) {
    const a0 = (i / ribs) * Math.PI;
    const a1 = ((i + 1) / ribs) * Math.PI;
    const isKey = i === Math.floor(ribs / 2);
    const rIn = 1.0;
    const rOut = isKey ? 1.24 : 1.18 + (i % 2) * 0.03;
    const dFront = halfDepth + (isKey ? 0.045 : (i % 2) * 0.02);
    const dBack = -halfDepth - (isKey ? 0.045 : (i % 2) * 0.02);

    const pt = (ang: number, rad: number, dep: number): Vec =>
      V(-Math.cos(ang) * halfSpan * (0.94 + (rad - 1) * 0.32), springY + Math.sin(ang) * archRise * rad, dep);

    const F = [pt(a0, rIn, dFront), pt(a1, rIn, dFront), pt(a1, rOut, dFront), pt(a0, rOut, dFront)];
    const B = [pt(a0, rIn, dBack), pt(a1, rIn, dBack), pt(a1, rOut, dBack), pt(a0, rOut, dBack)];
    const outerCol = pearlFaces[i % pearlFaces.length];
    const soffitCol = soffitFaces[i % soffitFaces.length];

    b.quad(F[0], F[1], F[2], F[3], outerCol);
    b.quad(B[3], B[2], B[1], B[0], outerCol);
    b.quad(F[3], F[2], B[2], B[3], outerCol);
    b.quad(B[0], B[1], F[1], F[0], soffitCol);
    b.quad(F[0], B[0], B[3], F[3], '#eadac2');
    b.quad(F[1], F[2], B[2], B[1], '#eadac2');
  }

  const crownY = springY + archRise * 1.11;
  drum(
    b,
    mx + nx * (halfDepth + 0.03),
    mz + nz * (halfDepth + 0.03),
    [crownY - 0.11, crownY, crownY + 0.11],
    [0.08, 0.15, 0.07],
    [['#e7c29f'], ['#fff2cc']],
    8,
  );
}

/**
 * Builds the 3D BufferGeometry for Moon Shell's Giant Shell Arcade:
 * - Overarching 11-rib Giant Shell Archway across `shell-terrace` (巨贝拱廊｜折纸梯平台)
 * - Dorsal 7-rib Back-Stair Shell Arch across `echo-cave--secret` -> `secret` (贝背折纸梯小密室)
 * - The overhanging `shell-terrace` & `echo-cave` giant shell clusters and `far-bronze-bell`
 */
export function buildMoonShellArchGeometry(): T.BufferGeometry {
  const isle = ARCHIPELAGO['moon-shell'];
  const b = new Paper();
  const floor = (x: number, z: number) => groundHeight('moon-shell', { x, z });

  for (const [roomId, tag, sc] of ROOM_PROPS['moon-shell'] ?? []) {
    if (tag !== 'shell' || (roomId !== 'echo-cave' && roomId !== 'shell-terrace')) continue;
    const room = isle.rooms.find((r) => r.id === roomId);
    if (!room) continue;
    const p = propAnchor(room);
    const y = floor(p.x, p.z);
    shellFan(b, p.x, y, p.z, sc);
    shellFan(b, p.x - 0.48 * sc, y, p.z + 0.13 * sc, sc * 0.43);
  }

  const bellPin = isle.landmarks.find((l) => l.id === 'far-bronze-bell')?.at;
  if (bellPin) {
    bronzeBellRack(b, bellPin.x, floor(bellPin.x, bellPin.z), bellPin.z, 0.84);
  }

  // 11-rib Giant Shell Arch spanning shell-terrace crest (piers strictly outside walkable centres)
  buildRibbedShellArch(
    b,
    { x: -18.965, z: -53.706 },
    { x: -17.62, z: -50.58 },
    0.17,
    1.54,
    0.72,
    0.24,
    11,
  );

  // 7-rib Dorsal Back-Stair Shell Arch spanning echo-cave--secret origami stair entrance
  buildRibbedShellArch(
    b,
    { x: -10.36, z: -56.86 },
    { x: -8.26, z: -56.86 },
    0.15,
    1.52,
    0.52,
    0.2,
    7,
  );

  return b.geom();
}

function layOrigamiFlight(
  b: Paper,
  from: WorldPoint,
  to: WorldPoint,
  steps: number,
  width: number,
) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz) || 1;
  const yaw = -Math.atan2(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const sx = -uz;
  const sz = ux;
  const pitch = len / steps;
  const treads = ['#f2e4cb', '#e8d5b5', '#f6ebd6', '#dfc9a6'];

  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const cx = from.x + dx * t;
    const cz = from.z + dz * t;
    const y = groundHeight('moon-shell', { x: cx, z: cz });
    box(b, cx, y + 0.004, cz, width, 0.012, pitch * 0.86, '#c7ab84', treads[i % treads.length], yaw);
    for (const side of [-1, 1] as const) {
      const wx = cx + sx * side * (width * 0.5 + 0.015);
      const wz = cz + sz * side * (width * 0.5 + 0.015);
      b.tri(
        [wx, y + 0.017, wz - uz * pitch * 0.34 - ux * side * 0.01],
        [wx + sx * side * 0.095, y + 0.028, wz],
        [wx, y + 0.017, wz + uz * pitch * 0.34 - ux * side * 0.01],
        '#faf6ee',
      );
    }
  }
}

/**
 * Appends folded mother-of-pearl origami stair treads flush onto Moon Shell's walkable ramps:
 * 1. Market -> Shell-Terrace ramp (`集市内坡折纸梯`)
 * 2. Shell-Terrace -> Echo-Cave ramp (`巨贝背坡折纸梯`)
 * 3. Echo-Cave -> Secret spur (`贝背折纸梯`)
 */
export function appendMoonOrigamiStairs(b: Paper): void {
  layOrigamiFlight(b, { x: -20.35, z: -47.68 }, { x: -18.55, z: -51.72 }, 9, 1.24);
  layOrigamiFlight(b, { x: -17.78, z: -51.96 }, { x: -14.72, z: -51.28 }, 8, 1.22);
  layOrigamiFlight(b, { x: -9.29, z: -56.72 }, { x: -9.33, z: -57.52 }, 6, 1.08);
}

type Vertex = number[];
type Plane = [number, number, number, number];

/**
 * Smooth `cutWeight`-parameterized architectural sightline sectioner for Moon Shell's
 * Giant Shell Arcade. When `cutWeight <= 0.001`, returns `source` untouched (100% opaque).
 * When `cutWeight > 0.001`, sections out only the chamfered sightline cone physically
 * between the camera and the hero's body/head/boots while keeping piers and outer ribs opaque.
 */
export function sectionedMoonShellArch(source: T.BufferGeometry) {
  const A = source.attributes;
  const src: Vertex[] = [];
  const stride = 11;
  for (let i = 0; i < A.position.count; i++) {
    src.push([
      A.position.getX(i),
      A.position.getY(i),
      A.position.getZ(i),
      A.normal.getX(i),
      A.normal.getY(i),
      A.normal.getZ(i),
      A.color.getX(i),
      A.color.getY(i),
      A.color.getZ(i),
      A.uv.getX(i),
      A.uv.getY(i),
    ]);
  }
  const section = new T.BufferGeometry();
  section.boundingSphere = source.boundingSphere?.clone() ?? null;
  let pool!: T.InterleavedBuffer;
  let arr!: Float32Array;
  function allocate(n: number) {
    arr = new Float32Array(n * stride);
    pool = new T.InterleavedBuffer(arr, stride).setUsage(T.DynamicDrawUsage);
    for (const [name, size, offset] of [
      ['position', 3, 0],
      ['normal', 3, 3],
      ['color', 3, 6],
      ['uv', 2, 9],
    ] as const) {
      section.setAttribute(name, new T.InterleavedBufferAttribute(pool, size, offset));
    }
  }
  allocate(Math.ceil(src.length * 1.65 + 128));
  const evalPlane = (p: Plane, v: Vertex) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2] + p[3];
  const mix = (p: Vertex, q: Vertex, t: number) => p.map((v, i) => v + (q[i] - v) * t);
  const polys: Vertex[][] = [];

  return {
    source,
    triangleCount: src.length / 3,
    dispose() {
      source.dispose();
      section.dispose();
    },
    cut(hero: { x: number; y: number; z: number }, basis: T.Matrix4, cutWeight = 1): T.BufferGeometry {
      const w = Math.max(0, Math.min(1, cutWeight));
      if (w <= 0.001) return source;

      const e = basis.elements;
      const x = hero.x;
      const y = hero.y + 0.74;
      const z = hero.z;
      const ps: Plane[] = [];
      const add = (i: number, j: number, k: number, b: number) =>
        ps.push([i, j, k, b - i * x - j * y - k * z]);
      const frame = (u: number, v: number, edge: number) =>
        add(u * e[0] + v * e[4], u * e[1] + v * e[5], u * e[2] + v * e[6], -edge);

      frame(1, 0, 0.78 * w);
      frame(-1, 0, 0.78 * w);
      frame(0, 1, 0.98 * w);
      frame(0, -1, 0.94 * w);
      for (const i of [-1, 1]) {
        for (const j of [-1, 1]) {
          frame(i * 0.76, j * 0.64, 1.02 * w);
        }
      }
      const l = Math.hypot(e[8], e[10]) || 1;
      add(-e[8] / l, 0, -e[10] / l, -0.38 * w);

      const fullMask = (1 << ps.length) - 1;
      let n = 0;
      polys.length = 0;
      for (let i = 0; i < src.length; i += 3) {
        const tri = [src[i], src[i + 1], src[i + 2]];
        let all = fullMask;
        let any = 0;
        for (const v of tri) {
          let mask = 0;
          for (let k = 0; k < ps.length; k++) if (evalPlane(ps[k], v) > 0) mask |= 1 << k;
          all &= mask;
          any |= mask;
        }
        if (all) {
          polys.push(tri);
          n += 3;
          continue;
        }
        if (!any) continue;
        let inside = tri;
        for (const p of ps) {
          if (!inside.length) break;
          const out: Vertex[] = [];
          const rest: Vertex[] = [];
          let prev = inside[inside.length - 1];
          let da = evalPlane(p, prev);
          for (const cur of inside) {
            const db = evalPlane(p, cur);
            if (da > 0 !== db > 0) {
              const v = mix(prev, cur, da / (da - db));
              out.push(v);
              rest.push(v);
            }
            (db > 0 ? out : rest).push(cur);
            prev = cur;
            da = db;
          }
          if (out.length >= 3) {
            polys.push(out);
            n += (out.length - 2) * 3;
          }
          inside = rest;
        }
      }
      if (n * stride > arr.length) {
        section.dispose();
        allocate(Math.ceil(n * 1.15));
      }
      let at = 0;
      for (const poly of polys) {
        for (let j = 1; j < poly.length - 1; j++) {
          arr.set(poly[0], at);
          arr.set(poly[j], at + stride);
          arr.set(poly[j + 1], at + 2 * stride);
          at += 3 * stride;
        }
      }
      section.setDrawRange(0, n);
      pool.clearUpdateRanges();
      pool.addUpdateRange(0, at);
      pool.needsUpdate = true;
      return section;
    },
  };
}
