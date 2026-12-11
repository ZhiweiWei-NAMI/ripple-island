import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {groundHeight,type WorldPoint} from '../islands/world.ts';
import {Paper,beam,type Vec} from './paperGeometry.ts';

export const MOON_CHEST_PUZZLE_FLAG = 'puzzle:moon-shell';
export const MOON_CHEST_FLAG = 'chest:moon-shell';

export const MOON_CHEST_NODES = {
 root: 'moon-shell/secret-origami-chest',
 body: 'moon.coffer.recessed-body',
 hinge: 'moon.coffer.rear-fold-hinge',
 lid: 'moon.coffer.double-faced-lid',
 cordLeft: 'moon.coffer.silk-cord-left',
 cordRight: 'moon.coffer.silk-cord-right',
 clasp: 'moon.coffer.brass-clasp',
 particles: 'moon.coffer.gold-particles',
} as const;

export const MOON_CHEST_OPEN_RAD = -1.62;
export const MOON_CHEST_UNTIE_END = 14;
export const MOON_CHEST_LID_START = 8;
export const MOON_CHEST_LID_END = 28;
export const MOON_CHEST_PARTICLE_START = 10;
export const MOON_CHEST_PARTICLE_END = 44;
export const MOON_CHEST_PARTICLE_COUNT = 16;

export type MoonSecretChestState = 'locked' | 'unlocked-closed' | 'untying' | 'opening' | 'opened';

const PIVOT: readonly [number, number, number] = [0, .302, -.258];

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (lo: number, hi: number, t: number) => {
 const u = clamp01((t - lo) / (hi - lo));
 return u * u * (3 - 2 * u);
};

export interface MoonSecretChestFrame {
 state: MoonSecretChestState;
 opened: boolean;
 unlocked: boolean;
 age: number;
 untieProgress: number;
 lidProgress: number;
 lidAngle: number;
 claspAngle: number;
 cordVisible: boolean;
 cordSpread: number;
 cordDrop: number;
 particleProgress: number;
 particlesVisible: boolean;
 particleOpacity: number;
 activeParticles: number;
}

/**
 * Pure frame evaluation for the Moon-Shell secret room origami chest:
 * 1. `locked`: tide sluice unsolved; silk cord taut, clasp latched, lid closed.
 * 2. `unlocked-closed`: sluice drained (`puzzle:moon-shell`), clasp slightly eased, lid still closed.
 * 3. `untying` -> `opening` -> `opened`: on genuine `E` pickup receipt (`chest:moon-shell`),
 *    twin silk cords untie and drop away, rear-hinged lid swings monotonically to `MOON_CHEST_OPEN_RAD`,
 *    and 16 golden origami light particles rise from the recessed interior.
 * 4. Cold reload (`age = Infinity`): settled open with cords cleared and no particle replay.
 */
export function moonSecretChestFrame(s: GameState, calm = false): MoonSecretChestFrame {
 const j = s.journey;
 const opened = !!j?.flags.includes(MOON_CHEST_FLAG);
 const unlocked = opened || !!j?.flags.includes(MOON_CHEST_PUZZLE_FLAG);
 const untieEnd = calm ? 8 : MOON_CHEST_UNTIE_END;
 const lidStart = calm ? 4 : MOON_CHEST_LID_START;
 const lidEnd = calm ? 16 : MOON_CHEST_LID_END;
 const pStart = calm ? 5 : MOON_CHEST_PARTICLE_START;
 const pEnd = calm ? 24 : MOON_CHEST_PARTICLE_END;

 let age = opened ? Infinity : -1;
 if (opened && j?.island === 'moon-shell' && j.region === 'land' && !j.transition) {
  for (let i = s.events.length - 1; i >= 0; i--) {
   const e = s.events[i];
   const dt = s.tick - e.tick;
   if (dt > pEnd) break;
   if (e.epoch !== s.epoch || dt < 0) continue;
   if (
    e.kind === 'pickup' &&
    e.source === 'world' &&
    e.target === 'hero' &&
    e.sourceId === MOON_CHEST_FLAG &&
    e.targetId === 'hero'
   ) {
    age = dt;
    break;
   }
  }
 }

 const untieProgress = opened ? (Number.isFinite(age) ? smooth(0, untieEnd, age) : 1) : 0;
 const lidProgress = opened ? (Number.isFinite(age) ? smooth(lidStart, lidEnd, age) : 1) : 0;
 const lidAngle = lidProgress > 0 ? MOON_CHEST_OPEN_RAD * lidProgress : 0;
 const claspAngle = opened
  ? 0.24 + 0.72 * untieProgress
  : unlocked
   ? 0.24
   : 0;
 const cordSpread = opened ? (Number.isFinite(age) ? smooth(0, Math.round(untieEnd * 0.65), age) : 1) : 0;
 const cordDrop = opened ? (Number.isFinite(age) ? smooth(Math.round(untieEnd * 0.45), untieEnd, age) : 1) : 0;
 const cordVisible = !opened || (Number.isFinite(age) && age < untieEnd);

 const particleProgress = opened && Number.isFinite(age) && age >= pStart && age < pEnd
  ? clamp01((age - pStart) / (pEnd - pStart))
  : 0;
 const particlesVisible = opened && Number.isFinite(age) && age >= pStart && age < pEnd;
 const particleOpacity = particlesVisible
  ? Math.sin(Math.PI * Math.pow(particleProgress, 0.72)) * 0.96
  : 0;

 let activeParticles = 0;
 if (particlesVisible) {
  for (let m = 0; m < MOON_CHEST_PARTICLE_COUNT; m++) {
   const s0 = 0.02 + 0.34 * (m / (MOON_CHEST_PARTICLE_COUNT - 1));
   const s1 = 0.56 + 0.44 * (m / (MOON_CHEST_PARTICLE_COUNT - 1));
   if (particleProgress >= s0 && particleProgress < s1) activeParticles++;
  }
 }

 let state: MoonSecretChestState;
 if (!unlocked) state = 'locked';
 else if (!opened) state = 'unlocked-closed';
 else if (Number.isFinite(age) && age < lidStart) state = 'untying';
 else if (Number.isFinite(age) && age < lidEnd) state = 'opening';
 else state = 'opened';

 return {
  state,
  opened,
  unlocked,
  age,
  untieProgress,
  lidProgress,
  lidAngle,
  claspAngle,
  cordVisible,
  cordSpread,
  cordDrop,
  particleProgress,
  particlesVisible,
  particleOpacity,
  activeParticles,
 };
}

const CORNERS = [
 [-.86, -1], [.86, -1], [1, -.76], [1, .76],
 [.86, 1], [-.86, 1], [-1, .76], [-1, -.76],
] as const;
const N = CORNERS.length;
const loop = (hw: number, hd: number, y: number, cx = 0, cz = 0) =>
 CORNERS.map(([x, z]): Vec => [cx + hw * x, y, cz + hd * z]);

function rings(p: Paper, a: Vec[], b: Vec[], colors: string[], reverse = false) {
 for (let i = 0; i < N; i++) {
  const k = (i + 1) % N;
  if (reverse) p.quad(a[k], a[i], b[i], b[k], colors[i % colors.length]);
  else p.quad(a[i], a[k], b[k], b[i], colors[i % colors.length]);
 }
}

function fill(p: Paper, pts: Vec[], color: string, up = true) {
 p.surface(up ? [...pts].reverse() : pts, color);
}

function buildMoonCofferBody() {
 const b = new Paper();
 const heel = loop(.388, .244, .015);
 const low = loop(.412, .260, .064);
 const shoulder = loop(.412, .260, .266);
 const rim = loop(.386, .244, .298);
 const mouth = loop(.318, .182, .298);
 const edge = loop(.310, .174, .280);
 const floor = loop(.312, .176, .096, 0, .010);

 // Moon-shell palette: driftwood base, sea-slate walls, pearl-cream rim, deep shell interior.
 rings(b, heel, low, ['#586b72', '#4f6269', '#677a80']);
 rings(b, low, shoulder, ['#6b868e', '#5d7780', '#79959c', '#647f87']);
 rings(b, shoulder, rim, ['#cbb793', '#d7c4a0', '#bfa882']);
 rings(b, rim, mouth, ['#e2d1ae', '#d4be96', '#ebdcb8']);
 rings(b, mouth, edge, ['#4e6770', '#445c66']);
 rings(b, edge, floor, ['#3a4e57', '#435861', '#364952'], true);
 fill(b, floor, '#2d3f47');

 // Vertical origami shell ribs on the four corners.
 for (const x of [-.316, .316]) {
  for (const z of [-.258, .262]) {
   b.tri([x - .022, .276, z], [x + .024, .276, z], [x + .008, .064, z], z > 0 ? '#decba5' : '#96aba8');
  }
 }
 // Front lock escutcheon facing +Z (toward approaching player).
 const z = .262;
 b.quad([-.028, .134, z], [.028, .134, z], [.032, .194, z + .004], [-.032, .194, z + .004], '#495d65');
 b.tri([-.042, .198, z], [.042, .198, z], [0, .222, z + .003], '#e8cf94');
 // Subtle golden nacre inlay crease on the recessed interior floor.
 b.tri([-.18, .098, .064], [.19, .098, -.032], [.10, .098, -.018], '#637a80');
 return b.geom();
}

function buildMoonCofferLid() {
 const b = new Paper();
 const underside = loop(.392, .256, .003, 0, .258);
 const lip = loop(.416, .270, .018, 0, .258);
 const upper = loop(.394, .246, .064, 0, .258);
 rings(b, underside, lip, ['#b7a483', '#9d8c6e']);
 rings(b, lip, upper, ['#d8c49e', '#c9b38c', '#e2d0ab']);
 fill(b, upper, '#769199');
 fill(b, underside, '#d9c6a0', false);
 // Distinct folded underside lining (down-facing winding) visible when opened.
 fill(b, loop(.334, .206, .001, 0, .258), '#e7d7b4', false);
 fill(b, loop(.296, .174, -.002, 0, .258), '#4d7580', false);
 // Three scalloped moon-shell origami pleats on top of the lid.
 for (let k = 0; k < 3; k++) {
  const x = (k - 1) * .175, z = .254, w = .082 - k * .005;
  b.tri([x - w, .065, z - .058], [x, .065, z + .104], [x + w, .065, z - .058], k % 2 ? '#ead9b5' : '#96b4b8');
  b.tri([x - w, .066, z - .058], [x, .066, z - .090], [x + w, .066, z - .058], '#f1e4c6');
 }
 return b.geom();
}

function buildMoonCordHalf(side: -1 | 1) {
 const b = new Paper();
 const seg = (p: Vec, q: Vec, r = .015) => beam(b, p, q, r, r * .94, '#f3d997', '#b2844b', 6);
 const v = (x: number, y: number, z: number): Vec => [x * side, y, z];
 const wrap: Vec[] = [
  v(.046, .182, .272),
  v(.048, .308, .272),
  v(.044, .372, .232),
  v(.032, .374, .060),
  v(.036, .370, -.120),
  v(.032, .364, -.235),
 ];
 const bow: Vec[] = [
  v(.004, .378, .122),
  v(.084, .388, .068),
  v(.142, .382, .106),
  v(.148, .374, .156),
  v(.086, .376, .176),
  v(.004, .378, .122),
  v(.156, .366, .212),
 ];
 for (let i = 1; i < wrap.length; i++) seg(wrap[i - 1], wrap[i], .014);
 for (let i = 1; i < bow.length; i++) seg(bow[i - 1], bow[i], .013);
 return b.geom();
}

function buildMoonClasp() {
 const b = new Paper();
 const pts: Vec[] = [
  [-.044, .068, .008],
  [.044, .068, .008],
  [.040, .008, .018],
  [0, -.014, .016],
  [-.040, .008, .018],
 ];
 b.surface(pts, '#ebd08d');
 b.tri([-.028, .052, .010], [.026, .050, .010], [.012, .024, .020], '#bc8d4d');
 return b.geom();
}

interface GoldParticleSeed {
 x: number;
 y: number;
 z: number;
 driftX: number;
 driftZ: number;
 rise: number;
 start: number;
 end: number;
 size: number;
 phase: number;
 colorA: [number, number, number];
 colorB: [number, number, number];
}

function buildGoldParticles() {
 const paper = new Paper();
 const brightGold = new T.Color('#fff4c2').toArray() as [number, number, number];
 const warmGold = new T.Color('#ffd15c').toArray() as [number, number, number];
 const amberGold = new T.Color('#f0a63a').toArray() as [number, number, number];

 const seeds: GoldParticleSeed[] = Array.from({length: MOON_CHEST_PARTICLE_COUNT}, (_, m) => {
  const r1 = ((m * 31 + 11) % 53) / 53;
  const r2 = ((m * 43 + 7) % 61) / 61;
  const r3 = ((m * 19 + 5) % 47) / 47;
  const angle = (m / MOON_CHEST_PARTICLE_COUNT) * Math.PI * 2 + r1 * 0.45;
  const rad = 0.04 + 0.17 * r2;
  const x = Math.cos(angle) * rad;
  const z = Math.sin(angle) * rad * 0.72;
  const y = 0.18 + 0.08 * r3;
  const size = 0.028 + 0.022 * r2;
  paper.tri([x, y, z], [x + size, y + size * 0.85, z + 0.012], [x - size * 0.8, y + size * 1.15, z - 0.010], '#ffd15c');
  return {
   x,
   y,
   z,
   driftX: Math.cos(angle) * (0.14 + 0.16 * r1),
   driftZ: Math.sin(angle) * (0.10 + 0.12 * r3),
   rise: 0.48 + 0.34 * r2,
   start: 0.02 + 0.34 * (m / (MOON_CHEST_PARTICLE_COUNT - 1)),
   end: 0.56 + 0.44 * (m / (MOON_CHEST_PARTICLE_COUNT - 1)),
   size,
   phase: r1 * Math.PI * 2,
   colorA: m % 2 === 0 ? brightGold : warmGold,
   colorB: amberGold,
  };
 });

 const geom = paper.geom();
 const mat = new T.MeshBasicMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  toneMapped: false,
 });
 return {geom, mat, seeds};
}

export function moonSecretChestPaper(site: WorldPoint, material: T.Material) {
 const root = new T.Group();
 root.name = MOON_CHEST_NODES.root;
 root.position.set(site.x, groundHeight('moon-shell', site), site.z);

 const body = new T.Mesh(buildMoonCofferBody(), material);
 body.name = MOON_CHEST_NODES.body;
 body.receiveShadow = true;

 const hinge = new T.Group();
 hinge.name = MOON_CHEST_NODES.hinge;
 hinge.position.set(...PIVOT);

 const lid = new T.Mesh(buildMoonCofferLid(), material);
 lid.name = MOON_CHEST_NODES.lid;
 lid.receiveShadow = true;
 hinge.add(lid);

 const cordLeft = new T.Mesh(buildMoonCordHalf(-1), material);
 cordLeft.name = MOON_CHEST_NODES.cordLeft;

 const cordRight = new T.Mesh(buildMoonCordHalf(1), material);
 cordRight.name = MOON_CHEST_NODES.cordRight;

 const clasp = new T.Mesh(buildMoonClasp(), material);
 clasp.name = MOON_CHEST_NODES.clasp;
 clasp.position.set(0, .185, .260);

 const gold = buildGoldParticles();
 const particles = new T.Mesh(gold.geom, gold.mat);
 particles.name = MOON_CHEST_NODES.particles;
 particles.visible = false;
 particles.renderOrder = 4;

 root.add(body, hinge, cordLeft, cordRight, clasp, particles);

 const posAttr = gold.geom.getAttribute('position') as T.BufferAttribute;
 const colAttr = gold.geom.getAttribute('color') as T.BufferAttribute;
 const xyz = posAttr.array as Float32Array;
 const rgb = colAttr.array as Float32Array;

 const present = (s: GameState, calm = false): MoonSecretChestFrame => {
  const f = moonSecretChestFrame(s, calm);
  hinge.rotation.x = f.lidAngle;
  clasp.rotation.x = f.claspAngle;

  cordLeft.visible = f.cordVisible;
  cordRight.visible = f.cordVisible;
  if (f.cordVisible) {
   for (const [side, mesh] of [[-1, cordLeft], [1, cordRight]] as const) {
    mesh.position.set(
     side * (0.24 * f.cordSpread + 0.08 * f.cordDrop),
     0.055 * f.cordSpread - 0.22 * f.cordDrop,
     0.03 * f.cordSpread + 0.11 * f.cordDrop,
    );
    mesh.rotation.set(0, side * (-0.54 * f.cordSpread + 0.14 * f.cordDrop), side * (0.22 * f.cordSpread - 0.36 * f.cordDrop));
   }
  }

  particles.visible = f.particlesVisible;
  gold.mat.opacity = f.particleOpacity;
  if (f.particlesVisible) {
   const u = f.particleProgress;
   for (let m = 0; m < gold.seeds.length; m++) {
    const seed = gold.seeds[m];
    const baseIdx = m * 9;
    const local = (u - seed.start) / (seed.end - seed.start);
    if (local <= 0 || local >= 1) {
     for (let k = 0; k < 9; k++) xyz[baseIdx + k] = 0;
     continue;
    }
    const lift = seed.y + seed.rise * (1 - (1 - local) * (1 - local));
    const sway = Math.sin(seed.phase + local * Math.PI * 2.4) * 0.035;
    const cx = seed.x + seed.driftX * local + sway;
    const cz = seed.z + seed.driftZ * local;
    const scale = seed.size * Math.sin(Math.PI * local);
    const spin = seed.phase + local * 3.8;
    const cs = Math.cos(spin), sn = Math.sin(spin);

    xyz[baseIdx] = cx;
    xyz[baseIdx + 1] = lift;
    xyz[baseIdx + 2] = cz;

    xyz[baseIdx + 3] = cx + scale * cs;
    xyz[baseIdx + 4] = lift + scale * 0.9;
    xyz[baseIdx + 5] = cz + scale * sn;

    xyz[baseIdx + 6] = cx - scale * 0.8 * cs;
    xyz[baseIdx + 7] = lift + scale * 1.2;
    xyz[baseIdx + 8] = cz - scale * 0.8 * sn;

    const r = seed.colorA[0] + (seed.colorB[0] - seed.colorA[0]) * local;
    const g = seed.colorA[1] + (seed.colorB[1] - seed.colorA[1]) * local;
    const b = seed.colorA[2] + (seed.colorB[2] - seed.colorA[2]) * local;
    for (let v = 0; v < 3; v++) {
     rgb[baseIdx + v * 3] = r;
     rgb[baseIdx + v * 3 + 1] = g;
     rgb[baseIdx + v * 3 + 2] = b;
    }
   }
   posAttr.needsUpdate = true;
   colAttr.needsUpdate = true;
  }

  return f;
 };

 return {
  root,
  body,
  hinge,
  lid,
  cordLeft,
  cordRight,
  clasp,
  particles,
  particleMaterial: gold.mat,
  present,
  dispose() {
   for (const mesh of [body, lid, cordLeft, cordRight, clasp, particles]) {
    mesh.geometry.dispose();
   }
   gold.mat.dispose();
  },
 };
}
