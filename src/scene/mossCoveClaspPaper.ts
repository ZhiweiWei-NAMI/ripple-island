import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {groundHeight,siteOf} from '../islands/world.ts';
import {Paper,box,beam,type Vec} from './paperGeometry.ts';
import {addMossCoveClaspLowRope} from './mossCoveClaspLowRope.ts';

export const MOSS_COVE_PUZZLE_FLAG = 'puzzle:morning-moss';
export const MOSS_COVE_CHEST_FLAG = 'chest:morning-moss';
export const MOSS_COVE_OPEN_DEG = -95;
export const MOSS_COVE_OPEN_RAD = (MOSS_COVE_OPEN_DEG * Math.PI) / 180;
export const MOSS_COVE_OPEN_TICKS = 18;

export const MOSS_COVE_NODES = {
 root: 'morning-cove/parcel',
 coffer: 'cove/recessed-coffer-and-eyelets',
 hinge: 'cove/rear-lid-hinge',
 lid: 'cove/lid-on-rear-hinge',
 tied: 'cove/tied-group',
 bound: 'cove/taut-cord-and-bound-sash',
 seal: 'cove/seal-group',
 insignia: 'cove/wind-end-of-knot',
 slack: 'cove/slack-group',
 loose: 'cove/loose-sash-and-cord',
 ends: 'cove/severed-end',
} as const;

export type MossCoveChestState = 'tied' | 'untied-closed' | 'opened';

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => {
 const t = clamp01(n);
 return t * t * (3 - 2 * t);
};

/**
 * Pure three-state frame evaluation for Morning Moss waterfall cove chest:
 * 1. `tied`: red rope taut & knot sealed, lid strictly closed (`angle = 0`).
 * 2. `untied-closed`: wind loosened red rope & tails sagging, lid strictly closed (`angle = 0`).
 * 3. `opened`: player interacted at chest (`E`), lid smoothly opens to `-95°` (`MOSS_COVE_OPEN_RAD`)
 *    and stays settled open across room transitions and cold diary reloads.
 */
export function mossCoveClaspFrame(s: GameState, calm = false) {
 const j = s.journey;
 const opened = !!j?.flags.includes(MOSS_COVE_CHEST_FLAG);
 const loose = opened || !!j?.flags.includes(MOSS_COVE_PUZZLE_FLAG);
 const state: MossCoveChestState = opened ? 'opened' : loose ? 'untied-closed' : 'tied';
 const site = siteOf('morning-moss', 'chest')!;
 const span = calm ? 10 : MOSS_COVE_OPEN_TICKS;
 let opening = opened ? Infinity : -1;
 if (opened && j?.island === 'morning-moss' && j.region === 'land' && !j.transition) {
  for (let i = s.events.length - 1; i >= 0; i--) {
   const e = s.events[i];
   const age = s.tick - e.tick;
   if (age >= span) break;
   if (e.epoch !== s.epoch || age < 0) continue;
   if (
    e.kind === 'pickup' &&
    e.source === 'world' &&
    e.target === 'hero' &&
    (e.sourceId === MOSS_COVE_CHEST_FLAG ||
     (Math.abs(e.x - site.x) < 0.018 && Math.abs(e.z - site.z) < 0.018))
   ) {
    opening = age;
    break;
   }
  }
 }
 const raised = opened ? (Number.isFinite(opening) ? ease((opening + 1) / span) : 1) : 0;
 const angle = raised > 0 ? MOSS_COVE_OPEN_RAD * raised : 0;
 return {
  state,
  opened,
  loose,
  opening,
  raised,
  angle,
  tiedVisible: !loose,
  sealVisible: !loose,
  slackVisible: loose,
 };
}

export function buildMossCoveClaspGeometry(low = false) {
 const site = siteOf('morning-moss', 'chest')!;
 const fall = siteOf('morning-moss', 'puzzle')!;
 const base = groundHeight('morning-moss', site);
 const wood = new Paper(), lid = new Paper(), bound = new Paper(), loose = new Paper(), insignia = new Paper(), ends = new Paper();
 const top = .352, back = -.232, front = .373, w = .865, pivot: Vec = [0, top, back];
 // The original low wooden coffer remains underneath as its plinth. Its old static top
 // is below this recessed dark lining, not a false closed lid left behind when opened.
 box(wood, 0, .025, .064, w + .035, .140, .623, '#665444', '#967454');
 box(wood, 0, .143, .065, w - .025, .108, .547, '#906849', '#aa855b');
 box(wood, 0, .248, .07, w - .105, .014, .470, '#493f37', '#483f36');
 box(wood, 0, .229, back, w, .123, .043, '#725b47', '#b88b5b');
 box(wood, 0, .180, front, w, .172, .053, '#887154', '#caa273');
 for (const side of [-1, 1]) box(wood, side * (w * .5 - .018), .181, .073, .047, .171, .589, '#735f4b', '#bb976c');
 for (const side of [-1, 1]) box(wood, side * .353, .133, front + .030, .065, .143, .025, '#71746a', '#b7b394');
 for (let k = 0; k < 2; k++) box(wood, 0, .182 + k * .073, front + .024, .69, .016, .014, '#a47d50', '#c09967');
 // A brass receiver at the front, visible both tied and after the tab flips down.
 box(wood, -.074, .256, front + .044, .171, .077, .03, '#9f865a', '#dfc785');
 // Real rear hinge. Lid and its decorated underside rotate about the back edge.
 const depth = .635;
 box(lid, 0, .002, depth * .5, w + .050, .083, depth, '#7b654f', '#c5a36e');
 for (let n = 0; n < 4; n++) box(lid, 0, .076, .082 + n * .153, w + .012, .014, .136, '#bfa16f', n % 2 ? '#d3b47c' : '#c8ab76');
 for (const side of [-1, 1]) {
  box(lid, side * .358, .092, depth * .50, .059, .009, depth - .015, '#748a79', '#899c80');
  box(lid, side * .358, .015, depth - .006, .059, .074, .021, '#6d806e', '#9aa586');
  box(lid, side * .350, -.021, depth * .47, .052, .018, depth * .83, '#9d8060', '#a88b62');
 }
 box(lid, 0, -.018, depth * .48, .55, .012, .37, '#59766a', '#789887');
 // Paper, not a UI symbol: the two-tone folded red seal is fixed to the delivery cord.
 const fold = (b: Paper, A: Vec, B: Vec, C: Vec, D: Vec) => { b.tri(A, B, C, '#ab5141'); b.tri(A, C, D, '#d66d50'); };
 const tie = (b: Paper, a: Vec, c: Vec, r = .019, col = '#9e5b41') => beam(b, a, c, r, r * .91, col, '#ebaa70', 5);
 const ribbon = (b: Paper, path: Vec[], ww: number, c1: string, c2: string) => {
  for (let i = 1; i < path.length; i++) {
   const a = path[i - 1], z = path[i];
   b.quad([a[0] - ww, a[1], a[2]], [a[0] + ww, a[1], a[2]], [z[0] + ww, z[1], z[2]], [z[0] - ww, z[1], z[2]], i % 2 ? c1 : c2);
  }
 };
 // Bound sash creases over the top and catches on the face; when released it slips off
 // to the same wooden shoulder, so the untaken coffer stays visibly closed.
 if (!low) {
  ribbon(bound, [[-.074, .343, front + .058], [-.074, .448, front + .039], [-.074, .452, .19], [-.074, .452, -.02], [-.074, .45, back]], .054, '#a74e3e', '#c9644b');
  fold(bound, [-.078, .455, .10], [-.210, .506, .019], [-.208, .487, .159], [-.103, .462, .146]);
  fold(bound, [-.080, .455, .11], [.075, .496, .038], [.111, .486, .140], [-.049, .465, .156]);
  ribbon(loose, [[-.393, .346, .220], [-.466, .306, .306], [-.518, .170, .348], [-.500, .054, .400], [-.576, .032, .447]], .045, '#a75040', '#c96d4b');
 }
 // The string follows a shoulder of the small cove, not a transversely stretched barrier.
 // Its far end is within the real wind-contact point, derived from the actual two sites.
 const sx = fall.x - site.x, sz = fall.z - site.z;
 const floor = (a: number, b: number) => groundHeight('morning-moss', {x: site.x + a, z: site.z + b}) - base;
 const knot: Vec = [sx - .245, floor(sx - .245, sz - .105) + .56, sz - .105];
 const pin = (x: number, z: number, h: number) => {
  const y = floor(x, z);
  beam(wood, [x + .023, y, z], [x, y + h, z], .032, .032, '#867657', '#b9a06f', 7);
  return [x, y + h, z] as Vec;
 };
 const relay = pin(.53, .87, .24), eye = pin(.80, 1.53, .32);
 beam(wood, [knot[0] - .12, floor(knot[0] - .12, knot[2]), knot[2]], [knot[0], knot[1] + .085, knot[2]], .056, .032, '#82775b', '#aa996d', 7);
 const cord = (b: Paper, vs: Vec[]) => { for (let i = 1; i < vs.length; i++) tie(b, vs[i - 1], vs[i], .021); };
 if (low) addMossCoveClaspLowRope({bound,loose,ends,front,back,w,floor,knot,relay,eye});
 else {
  cord(bound, [[-.07, .365, front + .052], [.285, .406, .442], relay, eye, knot]);
  cord(loose, [[-.51, .040, .440], [-.28, .025, .533], [.17, .025, .567], [.35, .036, .670], relay, [.62, .045, 1.12], eye, [.83, .058, 1.66], [knot[0] - .069, .055, knot[2] - .077]]);
 }
 const [kx, ky, kz] = knot;
 fold(insignia, [0, -.01, 0], [-.092, -.03, 0], [-.149, -.235, .019], [-.009, -.177, .044]);
 fold(insignia, [0, -.01, 0], [.12, -.07, .015], [.123, -.216, .061], [.001, -.148, .085]);
 // Two offcut tails sag from the post only after a real hit, matching the loose end at the chest.
 if (!low) ribbon(ends, [[kx, ky, kz], [kx - .02, ky - .115, kz + .032], [kx + .07, ky - .188, kz + .105]], .034, '#ac5341', '#d07752');
 return {
  site,
  base,
  pivot,
  knot,
  wood: wood.geom(),
  lid: lid.geom(),
  bound: bound.geom(),
  loose: loose.geom(),
  insignia: insignia.geom(),
  ends: ends.geom(),
 };
}

export function mossCoveClaspPaper(material: T.Material, motion = {epoch: -1, angle: 0}) {
 // This site uses CampaignScene’s Lambert/Standard material pair for low/ordinary.
 const body = buildMossCoveClaspGeometry((material as T.MeshLambertMaterial).isMeshLambertMaterial === true);
 const root = new T.Group();
 root.name = MOSS_COVE_NODES.root;
 root.position.set(body.site.x, body.base, body.site.z);

 const coffer = new T.Mesh(body.wood, material);
 coffer.name = MOSS_COVE_NODES.coffer;
 coffer.receiveShadow = true;

 const hinge = new T.Group();
 hinge.name = MOSS_COVE_NODES.hinge;
 hinge.position.set(...body.pivot);

 const lid = new T.Mesh(body.lid, material);
 lid.name = MOSS_COVE_NODES.lid;
 lid.receiveShadow = true;
 hinge.add(lid);

 const tied = new T.Group();
 tied.name = MOSS_COVE_NODES.tied;
 const boundMesh = new T.Mesh(body.bound, material);
 boundMesh.name = MOSS_COVE_NODES.bound;
 tied.add(boundMesh);

 const seal = new T.Group();
 seal.name = MOSS_COVE_NODES.seal;
 seal.position.set(...body.knot);
 const insigniaMesh = new T.Mesh(body.insignia, material);
 insigniaMesh.name = MOSS_COVE_NODES.insignia;
 seal.add(insigniaMesh);

 const slack = new T.Group();
 slack.name = MOSS_COVE_NODES.slack;
 slack.visible = false;
 const looseMesh = new T.Mesh(body.loose, material);
 looseMesh.name = MOSS_COVE_NODES.loose;
 const endsMesh = new T.Mesh(body.ends, material);
 endsMesh.name = MOSS_COVE_NODES.ends;
 slack.add(looseMesh, endsMesh);

 root.add(coffer, hinge, tied, seal, slack);

 const present = (s: GameState, calm = false) => {
  const desired = mossCoveClaspFrame(s, calm);
  // The current opening may accelerate for reduced motion, but a preference
  // change must never close a lid that's already lifted in this encounter.
  if (motion.epoch !== s.epoch || !desired.opened) {
   motion.epoch = s.epoch;
   motion.angle = 0;
  }
  motion.angle = Math.min(motion.angle, desired.angle);
  const f = motion.angle === desired.angle ? desired :
   {...desired, angle: motion.angle, raised: motion.angle / MOSS_COVE_OPEN_RAD};
  tied.visible = f.tiedVisible;
  seal.visible = f.sealVisible;
  slack.visible = f.slackVisible;
  hinge.rotation.x = f.angle;
  return f;
 };

 return {
  root,
  coffer,
  hinge,
  lid,
  tied,
  seal,
  slack,
  site: body.site,
  base: body.base,
  pivot: body.pivot,
  knot: body.knot,
  present,
  dispose() {
   for (const g of [body.wood, body.lid, body.bound, body.loose, body.insignia, body.ends]) g.dispose();
  },
 };
}
