import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {groundHeight,type WorldPoint} from '../islands/world.ts';
import {Paper,arc,beam,box,drum,type Vec} from './paperGeometry.ts';

export const AKE_STALL_PROPS = {
  root: 'morning-moss.ake-stall',
  mat: 'morning-moss.ake-stall.woven-mat',
  table: 'morning-moss.ake-stall.wooden-counter',
  shells: 'morning-moss.ake-stall.shell-wares',
  signPost: 'morning-moss.ake-stall.sign-and-lantern-post',
  signPivot: 'morning-moss.ake-stall.sign-pivot',
  signBoard: 'morning-moss.ake-stall.hanging-signboard',
  lanternGlow: 'morning-moss.ake-stall.lantern-glow',
  wares: 'morning-moss.ake-stall.swim-ring-and-mending',
  canopy: 'morning-moss.ake-stall.standalone-canopy',
} as const;

/** Flat dry terrace anchor for standalone single-island CoastPrototype ('approach') mode. */
export const COAST_AKE_STALL_SITE = {x: -3.85, z: 2.05} as const;

export interface AkeStallOptions {
  readonly shadow?: boolean;
  readonly includeCanopy?: boolean;
  readonly standaloneGroundY?: number;
}

function finalizeGeometry(p: Paper, grounded = false): T.BufferGeometry {
  if (grounded) {
    for (let i = 1; i < p.p.length; i += 3) {
      if (p.p[i] < 0) p.p[i] = 0;
    }
  }
  const g = p.geom();
  g.computeBoundingBox();
  return g;
}

function buildWovenMat(): T.BufferGeometry {
  const b = new Paper();
  // Centered under the awning & counter footprint: localX in [-0.82, +0.34], localZ in [-0.92, -0.18]
  const cx = -0.24, cz = -0.55, w = 1.16, d = 0.74;
  // Grounded woven reed mat base (bottom flush at y = 0.000)
  box(b, cx, 0, cz, w, 0.014, d, '#9c8863', '#cbb688');
  // Alternating papercraft reed weave strips across the mat top
  const stripsN = 7;
  for (let i = 0; i < stripsN; i++) {
    const sx = cx - w * 0.43 + (i / (stripsN - 1)) * (w * 0.86);
    box(b, sx, 0.014, cz, 0.092, 0.003, d - 0.09, '#ab956c', i % 2 ? '#d8c598' : '#c3ae80');
  }
  // Bamboo green-ochre bound borders (bottom flush at y = 0.000)
  for (const s of [-1, 1]) {
    box(b, cx, 0, cz + s * (d * 0.5 - 0.024), w + 0.016, 0.019, 0.048, '#6f7c5c', '#8b9972');
    box(b, cx + s * (w * 0.5 - 0.024), 0, cz, 0.048, 0.019, d - 0.04, '#6f7c5c', '#84936c');
  }
  // Four folded corner tassels resting on ground (y = 0.000)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tx = cx + sx * (w * 0.5 + 0.022), tz = cz + sz * (d * 0.5 + 0.022);
      box(b, tx, 0, tz, 0.045, 0.012, 0.045, '#8c694b', '#cfa876', 0.35 * sx * sz);
    }
  }
  return finalizeGeometry(b, true);
}

function buildWoodenCounter(): T.BufferGeometry {
  const b = new Paper();
  // Matches canopy counter center: localX = -0.20, localZ = -0.4625, top = 0.391
  const cx = -0.20, cz = -0.4625, w = 0.876, d = 0.336;
  // Four mortised cedar legs planted solidly at y = 0.000
  for (const sx of [-0.382, 0.382]) {
    for (const sz of [-0.128, 0.128]) {
      box(b, cx + sx, 0, cz + sz, 0.068, 0.312, 0.064, '#6e5642', '#95775b');
      box(b, cx + sx, 0, cz + sz, 0.084, 0.024, 0.080, '#5a4636', '#7b614b');
    }
  }
  // Lower horizontal stretcher rails & slatted storage shelf
  for (const sz of [-0.126, 0.126]) {
    box(b, cx, 0.096, cz + sz, 0.78, 0.036, 0.038, '#775e48', '#a58767');
  }
  for (const sx of [-0.382, 0.382]) {
    box(b, cx + sx, 0.096, cz, 0.038, 0.036, 0.26, '#775e48', '#a58767');
  }
  for (let i = 0; i < 4; i++) {
    box(b, cx - 0.27 + i * 0.18, 0.126, cz, 0.155, 0.018, 0.244, '#8b6f54', i % 2 ? '#c4a67d' : '#b89970');
  }
  // Folded umbrella-cloth bolts stored on the lower shelf
  box(b, cx - 0.18, 0.144, cz + 0.01, 0.22, 0.052, 0.16, '#5c7c6d', '#7da08e', 0.08);
  box(b, cx - 0.16, 0.196, cz - 0.01, 0.19, 0.044, 0.14, '#a6624d', '#c97e64', -0.06);
  // Tabletop apron & bevelled craftsman lip framing the counter slab (top at y = 0.394)
  box(b, cx, 0.302, cz, w, 0.092, d, '#785f4a', '#c4a47b');
  for (let i = 0; i < 3; i++) {
    box(b, cx - 0.27 + i * 0.27, 0.394, cz, 0.248, 0.004, d - 0.034, '#9a7b5c', i % 2 ? '#d7ba8f' : '#cca97c');
  }
  // Front carved shell-craftsman runner cloth hanging over front lip
  box(b, cx - 0.04, 0.235, cz + d * 0.5 + 0.007, 0.34, 0.158, 0.014, '#527866', '#6d9782');
  box(b, cx - 0.04, 0.222, cz + d * 0.5 + 0.009, 0.30, 0.018, 0.015, '#c9a66b', '#e2c38a');
  return finalizeGeometry(b, true);
}

function addSpiralConch(b: Paper, x: number, y: number, z: number, scale: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (u: number, h: number, v: number): Vec => [
    x + (u * c - v * s) * scale,
    y + h * scale,
    z + (u * s + v * c) * scale,
  ];
  const stations: Array<[number, number, number]> = [
    [-0.13, 0.055, 0.038],
    [-0.08, 0.082, 0.078],
    [-0.01, 0.096, 0.096],
    [0.06, 0.084, 0.076],
    [0.12, 0.062, 0.048],
    [0.175, 0.038, 0.022],
  ];
  const seg = 8;
  const rings = stations.map(([u, h, r], k) =>
    Array.from({length: seg}, (_, i): Vec => {
      const a = (i / seg) * Math.PI * 2 + k * 0.28;
      const dy = Math.max(-h, Math.sin(a) * r * 0.88);
      return P(u, h + dy, Math.cos(a) * r);
    }),
  );
  const cols = ['#e8d4b7', '#d1a88c', '#f0dfc5', '#c5967b'];
  for (let k = 1; k < rings.length; k++) {
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      b.quad(rings[k - 1][i], rings[k - 1][j], rings[k][j], rings[k][i], cols[(i + k) % cols.length]);
    }
  }
  const tip = P(0.215, 0.026, 0);
  const baseCap = P(-0.155, 0.042, 0);
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    b.tri(rings[rings.length - 1][i], rings[rings.length - 1][j], tip, '#b9866c');
    b.tri(baseCap, rings[0][j], rings[0][i], '#e0bfa6');
  }
  b.quad(P(-0.07, 0.002, 0.075), P(0.06, 0.002, 0.085), P(0.05, 0.048, 0.112), P(-0.06, 0.042, 0.102), '#e59f88');
}

function addFanScallop(b: Paper, x: number, y: number, z: number, s: number, tilt = 0.42) {
  const hinge: Vec = [x, y + 0.006 * s, z + 0.07 * s];
  const ribs = 8;
  let prevRim: Vec | null = null;
  let prevCrest: Vec | null = null;
  for (let i = 0; i <= ribs; i++) {
    const t = i / ribs;
    const ang = -1.12 + t * 2.24;
    const r = 0.135 * s;
    const rx = x + Math.sin(ang) * r;
    const rz = z + 0.07 * s - Math.cos(ang) * r * Math.cos(tilt);
    const ry = y + Math.max(0.002 * s, Math.cos(ang) * r * Math.sin(tilt) + (i % 2 ? 0.014 : 0.003) * s);
    const rim: Vec = [rx, ry, rz];
    const crest: Vec = [
      (hinge[0] + rx) * 0.5,
      (hinge[1] + ry) * 0.5 + (i % 2 ? 0.018 : 0.005) * s,
      (hinge[2] + rz) * 0.5,
    ];
    if (prevRim && prevCrest) {
      const col1 = i % 2 ? '#ead7bc' : '#d2b297';
      const col2 = i % 2 ? '#f3e5ce' : '#c8a387';
      b.tri(hinge, prevCrest, crest, col1);
      b.quad(prevCrest, prevRim, rim, crest, col2);
    }
    prevRim = rim;
    prevCrest = crest;
  }
}

function buildShellWares(): T.BufferGeometry {
  const b = new Paper();
  const tableTop = 0.398;
  // 1. Ground-planted seaside wooden display crate beside the west counter leg (bottom flush at y = 0.000)
  const crateX = -0.73, crateZ = -0.49;
  box(b, crateX, 0, crateZ, 0.19, 0.21, 0.24, '#7c624c', '#ae8f6b', -0.14);
  box(b, crateX, 0.21, crateZ, 0.205, 0.022, 0.255, '#6d5440', '#c4a47c', -0.14);
  addFanScallop(b, crateX + 0.01, 0.232, crateZ - 0.01, 0.88, 0.72);
  addSpiralConch(b, crateX - 0.02, 0.232, crateZ + 0.05, 0.46, 0.55);

  // 2. Prized tabletop shell & conch wares resting flush on counter top (y = 0.398)
  addSpiralConch(b, -0.43, tableTop, -0.46, 0.92, 0.24);
  addFanScallop(b, -0.17, tableTop, -0.45, 0.96, 0.48);
  drum(b, 0.06, -0.46, [tableTop, tableTop + 0.018, tableTop + 0.044], [0.055, 0.088, 0.096], [['#c5b49b'], ['#efe5d2', '#dcd0bc']], 8, 0.2, 0.82);
  for (const [bx, bz, col] of [
    [0.038, -0.455, '#7cc6b8'],
    [0.075, -0.448, '#f0c97d'],
    [0.062, -0.478, '#d98d74'],
  ] as const) {
    drum(b, bx, bz, [tableTop + 0.016, tableTop + 0.036, tableTop + 0.052], [0.012, 0.020, 0.008], [[col]], 6);
  }
  return finalizeGeometry(b, true);
}

function buildSignAndLanternPost(): T.BufferGeometry {
  const b = new Paper();
  const px = -0.75, pz = -0.82;
  // Stone-and-timber plinth anchored flush at y = 0.000
  drum(b, px, pz, [0, 0.045, 0.11], [0.105, 0.098, 0.068], [['#857f73', '#9b9384'], ['#705a46']], 7);
  beam(b, [px, 0.005, pz], [px - 0.015, 1.18, pz + 0.01], 0.042, 0.032, '#785f49', '#574436', 6);
  beam(b, [px - 0.015, 1.12, pz - 0.04], [px - 0.015, 1.13, -0.32], 0.030, 0.024, '#8d7055', '#644e3d', 6);
  beam(b, [px - 0.01, 0.86, pz + 0.01], [px - 0.015, 1.12, -0.58], 0.022, 0.018, '#82674e', '#5d4939', 5);
  beam(b, [px - 0.015, 1.13, -0.34], [px - 0.015, 1.03, -0.34], 0.012, 0.010, '#9c7c58', '#6e563f', 5);
  drum(b, px - 0.015, -0.34, [0.99, 1.025, 1.045], [0.062, 0.048, 0.016], [['#8e6842', '#b98b56']], 6);
  drum(b, px - 0.015, -0.34, [0.875, 0.895, 0.915], [0.022, 0.056, 0.048], [['#7c5b3b', '#a87d4e']], 6);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.2;
    const rx = px - 0.015 + Math.cos(a) * 0.049, rz = -0.34 + Math.sin(a) * 0.049;
    beam(b, [rx, 0.905, rz], [rx, 1.00, rz], 0.006, 0.006, '#6e523a', '#4f3b2b', 4);
  }
  beam(b, [0.276, 0.835, -0.3095], [0.2675, 0.802, -0.301], 0.018, 0.014, '#85694e', '#5e4938', 5);
  return finalizeGeometry(b, true);
}

function buildLanternGlow(): T.BufferGeometry {
  const g = new Paper();
  drum(g, -0.765, -0.34, [0.912, 0.995], [0.044, 0.042], [['#ffe4a3', '#fff3c6', '#ffc66d']], 6, 0.2);
  return finalizeGeometry(g, false);
}

function buildHangingSignboard(): T.BufferGeometry {
  const b = new Paper();
  for (const dz of [-0.11, 0.11]) {
    beam(b, [0, 0, dz], [0, -0.095, dz], 0.009, 0.009, '#a7916e', '#76654c', 4);
  }
  box(b, 0, -0.31, 0, 0.036, 0.22, 0.34, '#6e533e', '#9c7959');
  box(b, 0, -0.105, 0, 0.052, 0.024, 0.365, '#594232', '#8c6b4e');
  for (const side of [-1, 1]) {
    const xFace = side * 0.020;
    box(b, side * 0.017, -0.288, 0, 0.008, 0.174, 0.292, '#efe0be', '#f5e8cb');
    drum(b, xFace, -0.03, [-0.24, -0.22], [0.052, 0.048], [['#528268']], 7);
    beam(b, [xFace + side * 0.004, -0.26, -0.09], [xFace + side * 0.004, -0.14, 0.09], 0.008, 0.005, '#d4a359', '#9c7238', 4);
    b.tri(
      [xFace + side * 0.005, -0.16, -0.055],
      [xFace + side * 0.005, -0.16, 0.025],
      [xFace + side * 0.005, -0.245, -0.015],
      '#d27b5f',
    );
  }
  return finalizeGeometry(b, false);
}

function buildSwimRingAndMending(): T.BufferGeometry {
  const b = new Paper();
  const rx = 0.08, rz = -0.75;
  for (const sx of [-0.11, 0.11]) {
    box(b, rx + sx, 0, rz - 0.08, 0.052, 0.018, 0.052, '#695c40', '#8d7d58');
    box(b, rx + sx, 0, rz + 0.09, 0.052, 0.018, 0.052, '#695c40', '#8d7d58');
    beam(b, [rx + sx, 0.006, rz - 0.08], [rx + sx * 0.85, 0.46, rz - 0.01], 0.022, 0.018, '#8a7a56', '#63573d', 5);
    beam(b, [rx + sx, 0.006, rz + 0.09], [rx + sx * 0.85, 0.46, rz - 0.01], 0.020, 0.017, '#7d6e4d', '#5a4f37', 5);
  }
  beam(b, [rx - 0.14, 0.44, rz - 0.01], [rx + 0.14, 0.44, rz - 0.01], 0.020, 0.020, '#9b8962', '#6e6043', 5);
  beam(b, [rx - 0.13, 0.14, rz + 0.05], [rx + 0.13, 0.14, rz + 0.05], 0.015, 0.015, '#867652', '#5f533a', 4);

  // Iconic papercraft Frog Swim-Ring (青蛙泳圈陈设)
  const ringCx = rx, ringCy = 0.255, ringCz = rz + 0.055;
  const tiltX = -0.24;
  const ct = Math.cos(tiltX), st = Math.sin(tiltX);
  const RP = (u: number, v: number, w: number): Vec => [
    ringCx + u,
    ringCy + v * ct - w * st,
    ringCz + v * st + w * ct,
  ];
  const majorN = 10, minorN = 6, R = 0.145, rTube = 0.046;
  const tubeRings: Vec[][] = [];
  for (let i = 0; i < majorN; i++) {
    const th = (i / majorN) * Math.PI * 2;
    const ux = Math.cos(th), uy = Math.sin(th);
    const loop: Vec[] = [];
    for (let j = 0; j < minorN; j++) {
      const ph = (j / minorN) * Math.PI * 2;
      const rad = R + Math.cos(ph) * rTube;
      loop.push(RP(ux * rad, uy * rad, Math.sin(ph) * rTube));
    }
    tubeRings.push(loop);
  }
  for (let i = 0; i < majorN; i++) {
    const next = (i + 1) % majorN;
    const stripe = i % 2 === 0 ? '#6ca875' : i % 4 === 1 ? '#88c189' : '#dce8c6';
    for (let j = 0; j < minorN; j++) {
      const nj = (j + 1) % minorN;
      b.quad(tubeRings[i][j], tubeRings[next][j], tubeRings[next][nj], tubeRings[i][nj], stripe);
    }
  }
  for (const ex of [-0.058, 0.058]) {
    const base = RP(ex, R + rTube * 0.72, 0.008);
    box(b, base[0], base[1] - 0.012, base[2], 0.046, 0.044, 0.040, '#5a9464', '#8cc58c');
    box(b, base[0], base[1] + 0.004, base[2] + 0.018, 0.026, 0.024, 0.012, '#f5f1df', '#3a4a3e');
  }

  // Grounded woven rattan mending basket with colorful thread spools (bottom flush at y = 0.000)
  const bx = 0.25, bz = -0.64;
  drum(b, bx, bz, [0, 0.035, 0.145, 0.175], [0.088, 0.105, 0.122, 0.128], [['#7d6347'], ['#a88760', '#967753'], ['#c6a478']], 8);
  box(b, bx - 0.02, 0.135, bz + 0.01, 0.095, 0.048, 0.085, '#597c8a', '#7aa1b0', 0.25);
  drum(b, bx + 0.035, bz - 0.025, [0.135, 0.215, 0.228], [0.026, 0.026, 0.032], [['#b85442'], ['#d9b683']], 7);
  drum(b, bx - 0.038, bz - 0.032, [0.135, 0.202, 0.214], [0.024, 0.024, 0.030], [['#d89c46'], ['#d9b683']], 7);
  arc(b, bx, 0.178, bz, 0.118, 0.112, -0.4, 2.5, 0.016, '#8b6d4e', 8);

  return finalizeGeometry(b, true);
}

function buildStandaloneCanopy(): {solid: T.BufferGeometry; glow: T.BufferGeometry} {
  const b = new Paper(), g = new Paper();
  const x = -0.20, y = 0, z = -0.59, s = 0.85;
  for (const a of [-1, 1]) {
    for (const d of [-1, 1]) {
      beam(b, [x + a * 0.56 * s, y, z + d * 0.33 * s], [x + a * 0.56 * s, y + 1.06 * s, z + d * 0.33 * s], s * 0.038, s * 0.026, '#7e6c56');
    }
  }
  const ap: Vec = [x + 0.02 * s, y + 1.43 * s, z - 0.12 * s];
  const r: Vec[] = [
    [-0.69, -0.43],
    [0.69, -0.43],
    [0.69, 0.43],
    [-0.69, 0.43],
  ].map(([u, v]) => [x + u * s, y + 1.02 * s, z + v * s]);
  for (let j = 0; j < 4; j++) {
    b.tri(r[j], r[(j + 1) % 4], ap, j % 2 ? '#b79d6f' : '#dcd1ad');
  }
  const lx = x + 0.55 * s, ly = y + 0.77 * s, lz = z + 0.34 * s, lSize = 0.18 * s, u = lSize * 0.49;
  drum(b, lx, lz, [ly, ly + lSize * 0.11, ly + lSize * 0.19], [u * 0.77, u, u * 0.84], [['#8e6741', '#d2a56a']], 6, 0.2);
  drum(g, lx, lz, [ly + lSize * 0.18, ly + lSize * 0.72], [u * 0.69, u * 0.57], [['#ffe2a3', '#fff4c4', '#ffbd66']], 6, 0.2);
  drum(b, lx, lz, [ly + lSize * 0.70, ly + lSize * 0.80, ly + lSize * 0.96], [u * 0.8, u * 0.95, u * 0.12], [['#8e6741'], ['#7e5f46', '#ad7e4f']], 6, 0.2);
  return {solid: finalizeGeometry(b, true), glow: finalizeGeometry(g, false)};
}

export function akeStallPaper(
  site: WorldPoint,
  material: T.Material,
  emission: T.Material,
  opts: AkeStallOptions = {},
) {
  const shadow = opts.shadow ?? false;
  const baseY = opts.standaloneGroundY ?? groundHeight('morning-moss', site);

  const root = new T.Group();
  root.name = AKE_STALL_PROPS.root;
  root.position.set(site.x, baseY, site.z);

  const matMesh = new T.Mesh(buildWovenMat(), material);
  matMesh.name = AKE_STALL_PROPS.mat;
  matMesh.receiveShadow = true;

  const tableMesh = new T.Mesh(buildWoodenCounter(), material);
  tableMesh.name = AKE_STALL_PROPS.table;
  tableMesh.receiveShadow = true;
  tableMesh.castShadow = shadow;

  const shellsMesh = new T.Mesh(buildShellWares(), material);
  shellsMesh.name = AKE_STALL_PROPS.shells;
  shellsMesh.receiveShadow = true;
  shellsMesh.castShadow = shadow;

  const signPostMesh = new T.Mesh(buildSignAndLanternPost(), material);
  signPostMesh.name = AKE_STALL_PROPS.signPost;
  signPostMesh.receiveShadow = true;
  signPostMesh.castShadow = shadow;

  const lanternGlowMesh = new T.Mesh(buildLanternGlow(), emission);
  lanternGlowMesh.name = AKE_STALL_PROPS.lanternGlow;

  const signPivot = new T.Group();
  signPivot.name = AKE_STALL_PROPS.signPivot;
  signPivot.position.set(-0.765, 1.12, -0.55);

  const signBoardMesh = new T.Mesh(buildHangingSignboard(), material);
  signBoardMesh.name = AKE_STALL_PROPS.signBoard;
  signBoardMesh.castShadow = shadow;
  signBoardMesh.receiveShadow = true;
  signPivot.add(signBoardMesh);

  const waresMesh = new T.Mesh(buildSwimRingAndMending(), material);
  waresMesh.name = AKE_STALL_PROPS.wares;
  waresMesh.receiveShadow = true;
  waresMesh.castShadow = shadow;

  root.add(matMesh, tableMesh, shellsMesh, signPostMesh, lanternGlowMesh, signPivot, waresMesh);

  let canopyMesh: T.Mesh | null = null;
  let canopyGlowMesh: T.Mesh | null = null;
  if (opts.includeCanopy) {
    const c = buildStandaloneCanopy();
    canopyMesh = new T.Mesh(c.solid, material);
    canopyMesh.name = AKE_STALL_PROPS.canopy;
    canopyMesh.receiveShadow = true;
    canopyMesh.castShadow = shadow;
    canopyGlowMesh = new T.Mesh(c.glow, emission);
    canopyGlowMesh.name = AKE_STALL_PROPS.canopy + '-glow';
    root.add(canopyMesh, canopyGlowMesh);
  }

  const groundedMeshes = [
    matMesh,
    tableMesh,
    shellsMesh,
    signPostMesh,
    waresMesh,
    ...(canopyMesh ? [canopyMesh] : []),
  ];

  const meshes = [
    matMesh,
    tableMesh,
    shellsMesh,
    signPostMesh,
    lanternGlowMesh,
    signBoardMesh,
    waresMesh,
    ...(canopyMesh ? [canopyMesh] : []),
    ...(canopyGlowMesh ? [canopyGlowMesh] : []),
  ];

  const setShadow = (cast: boolean) => {
    for (const m of [tableMesh, shellsMesh, signPostMesh, signBoardMesh, waresMesh, canopyMesh]) {
      if (m) m.castShadow = cast;
    }
  };

  const present = (state: Pick<GameState, 'elapsed'>, calm = false) => {
    signPivot.rotation.z = calm ? 0 : Math.sin(state.elapsed * 1.65) * 0.045;
    signPivot.rotation.x = calm ? 0 : Math.cos(state.elapsed * 1.12) * 0.018;
  };

  root.updateMatrixWorld(true);

  return {
    root,
    matMesh,
    tableMesh,
    shellsMesh,
    signPostMesh,
    lanternGlowMesh,
    signPivot,
    signBoardMesh,
    waresMesh,
    canopyMesh,
    groundedMeshes,
    meshes,
    setShadow,
    present,
    dispose() {
      for (const m of meshes) m.geometry.dispose();
    },
  };
}
