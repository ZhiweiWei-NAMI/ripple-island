import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {resolveObjectURL} from 'node:buffer';
import {readFileSync} from 'node:fs';
import {createRequire,registerHooks} from 'node:module';
import {createElement} from 'react';
import * as THREE from 'three';
import {_roots,advance,createRoot,unmountComponentAtNode} from '@react-three/fiber';
import {CampaignGame} from '../src/game/campaign.ts';
import {MossGame,blank,validDiary,type Cmd,type Frame} from '../src/game/simulation.ts';
import {WORLD,type V2} from '../src/game/contract.ts';
import {readyPhysics,len} from '../src/game/physics.ts';
import {SITE_REACH} from '../src/game/player-reach.ts';
import {readReceipt} from '../src/game/pickup-receipt.ts';
import {exportDiary,parseDiary} from '../src/game/save.ts';
import {chestFoley,islandVoice} from '../src/fx/island-foley.ts';
import {ARCHIPELAGO,groundHeight,roomAt,siteOf,walkable} from '../src/islands/world.ts';
import {
 MOSS_COVE_CHEST_FLAG,
 MOSS_COVE_NODES,
 MOSS_COVE_OPEN_DEG,
 MOSS_COVE_OPEN_RAD,
 MOSS_COVE_OPEN_TICKS,
 MOSS_COVE_PUZZLE_FLAG,
 mossCoveClaspFrame,
 mossCoveClaspPaper,
} from '../src/scene/mossCoveClaspPaper.ts';
import {button,fight,goSite,input,route} from './route-tools.ts';

// Load the actual shipped MossCoveClasp.tsx component for R3F verification.
const require = createRequire(import.meta.resolve('vite'));
const {transformSync} = require('esbuild');
const claspComponentUrl = new URL('../src/scene/MossCoveClasp.tsx', import.meta.url);
const claspPaperUrl = new URL('../src/scene/mossCoveClaspPaper.ts', import.meta.url);
const hook = registerHooks({
 resolve(spec, ctx, next) {
  // Bridge only the component's one extensionless local import.
  if (ctx.parentURL === claspComponentUrl.href && spec === './mossCoveClaspPaper') {
   return next(claspPaperUrl.href, ctx);
  }
  return next(spec, ctx);
 },
 load(url, ctx, next) {
  if (url !== claspComponentUrl.href) return next(url, ctx);
  const code = readFileSync(claspComponentUrl, 'utf8');
  return {
   format: 'module',
   shortCircuit: true,
   source: transformSync(code, {loader: 'tsx', jsx: 'automatic', format: 'esm'}).code,
  };
 },
});
const {MossCoveClasp} = await import(claspComponentUrl.href).finally(() => hook.deregister());

await readyPhysics();

const ISLAND = 'morning-moss' as const;
const CHEST_SITE = siteOf(ISLAND, 'chest')!;
const PUZZLE_SITE = siteOf(ISLAND, 'puzzle')!;
const COVE_ROOM = ARCHIPELAGO[ISLAND].rooms.find((r) => r.id === 'cove')!;

const wait = (g: MossGame, n: number) => {
 for (let i = 0; i < n; i++) g.step(blank());
};

const pressKey = (g: MossGame, cmd: Cmd, extra: Partial<Frame> = {}) => {
 g.step({...blank(), ...extra, edges: new Set([cmd])});
};

function goMoss(g: MossGame, target: V2, eps = 0.17, max = 480) {
 let n = 0;
 for (; n < max && len(target, g.state.hero) > eps; n++) {
  const h = g.state.hero;
  const dx = target.x - h.x;
  const dz = target.z - h.z;
  const d = Math.hypot(dx, dz) || 1;
  g.step({...blank(), x: dx / d, z: dz / d, run: d > 1.1});
 }
 assert.ok(n < max, `MossGame target reachable: ${JSON.stringify(target)}`);
}

function swingToward(g: CampaignGame, target: V2, settleTicks = 28) {
 const h = g.state.hero;
 const dx = target.x - h.x;
 const dz = target.z - h.z;
 const d = Math.hypot(dx, dz) || 1;
 g.step(
  input({
   x: dx / d,
   z: dz / d,
   edges: new Set(['attack']),
   heldAttack: true,
  }),
 );
 for (let t = 0; t < settleTicks; t++) g.step(input());
}

async function mountClaspR3F(runtime: MossGame) {
 const scene = new THREE.Scene();
 const material = new THREE.MeshBasicMaterial({side: THREE.DoubleSide, vertexColors: true});
 const snapshots: {
  tick: number;
  epoch: number;
  lidRx: number;
  tiedVisible: boolean;
  sealVisible: boolean;
  slackVisible: boolean;
 }[] = [];
 const renderer = {
  setSize() {},
  setPixelRatio() {},
  xr: {addEventListener() {}, removeEventListener() {}, isPresenting: false},
  render(s: THREE.Scene) {
   assert.equal(s, scene);
   const hinge = s.getObjectByName(MOSS_COVE_NODES.hinge);
   const tied = s.getObjectByName(MOSS_COVE_NODES.tied);
   const seal = s.getObjectByName(MOSS_COVE_NODES.seal);
   const slack = s.getObjectByName(MOSS_COVE_NODES.slack);
   assert.ok(hinge && tied && seal && slack, 'MossCoveClasp R3F nodes must exist');
   snapshots.push({
    tick: runtime.state.tick,
    epoch: runtime.state.epoch,
    lidRx: hinge.rotation.x,
    tiedVisible: tied.visible,
    sealVisible: seal.visible,
    slackVisible: slack.visible,
   });
  },
 };
 const canvas = {width: 96, height: 64} as unknown as HTMLCanvasElement;
 let closeTask:Promise<void>|undefined;
 const close = () => closeTask ??= (async () => {
  try {
   if (_roots.has(canvas)) await new Promise<void>(done => unmountComponentAtNode(canvas, () => done()));
   assert.ok(!_roots.has(canvas), 'owned root removed after the unmount commit');
  } finally {material.dispose();}
 })();
 try {
 const root = createRoot(canvas);
 await root.configure({
  gl: renderer as unknown as THREE.WebGLRenderer,
  scene,
  frameloop: 'never',
  dpr: 1,
  size: {width: 96, height: 64, top: 0, left: 0},
 });
 const store = root.render(createElement(MossCoveClasp, {runtime, material}));
 return {
  scene,
  frame() {
   const n = snapshots.length;
   advance((n + 1) / 60, false, store.getState());
   assert.equal(snapshots.length, n + 1);
   return snapshots[n];
  },
  close,
 };
 } catch (error) {
  try {await close();}
  catch (cleanup) {throw new AggregateError([error, cleanup], 'Clasp test mount and teardown failed');}
  throw error;
 }
}

function ownClaspGame(t: TestContext, game: MossGame) {
 let view: Awaited<ReturnType<typeof mountClaspR3F>>|undefined;
 t.after(async () => {
  try {await view?.close();}
  finally {game.dispose();}
 });
 return async () => (view = await mountClaspR3F(game));
}

async function exportDiaryJson(game: MossGame) {
 let download = '';
 const anchor = {
  href: '',
  download: '',
  click() {
   download = this.href;
  },
  remove() {},
 };
 const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
 Object.defineProperty(globalThis, 'document', {
  configurable: true,
  value: {createElement: () => anchor, body: {appendChild() {}}},
 });
 try {
  exportDiary(game.diary());
 } finally {
  if (descriptor) Object.defineProperty(globalThis, 'document', descriptor);
  else Reflect.deleteProperty(globalThis, 'document');
 }
 assert.ok(download);
 const blob = resolveObjectURL(download);
 assert.ok(blob);
 try {
  return await blob.text();
 } finally {
  URL.revokeObjectURL(download);
 }
}

test('T-CHK-055 [MossGame path]: training-cove approach + arena reward claim + cold reload keep strict zero-crystal/no-cove-chest isolation and safe tied pose fallback', async (t) => {
 const g = new MossGame('low');
 const mount = ownClaspGame(t, g);
 g.start();
 const view = await mount();

 assert.equal(g.state.journey, undefined);
 const f0 = view.frame();
 assert.equal(f0.lidRx, 0);
 assert.equal(f0.tiedVisible, true);
 assert.equal(f0.sealVisible, true);
 assert.equal(f0.slackVisible, false);
 assert.equal(mossCoveClaspFrame(g.state).state, 'tied');

 // Spam interact (E) and J1/J2/J3/J4 swings in standalone MossGame approach mode
 for (let i = 0; i < 6; i++) pressKey(g, 'interact');
 for (let swing = 0; swing < 4; swing++) {
  pressKey(g, 'attack', {heldAttack: true, x: 1, z: 0});
  wait(g, 28);
 }
 assert.equal(g.state.journey, undefined);
 assert.equal(readReceipt(g.state), null);
 assert.equal(
  g.state.events.some(
   (e) =>
    e.kind === 'chest-rope' ||
    e.kind === 'wind-release' ||
    (e.kind === 'pickup' && e.sourceId === MOSS_COVE_CHEST_FLAG) ||
    chestFoley(e, g.state) !== undefined,
  ),
  false,
 );

 // Walk into MossGame arena, clear guardian, claim single local tide-stone, spam E x 10, exit
 goMoss(g, {x: -2.49, z: 1.16});
 goMoss(g, {x: -1.87, z: -0.12});
 goMoss(g, WORLD.approach.gate);
 assert.equal(g.state.context?.id, 'trial');
 pressKey(g, 'interact');
 assert.equal(g.state.mode, 'arena');

 for (let tick = 0; tick < 2600 && !g.state.defeated; tick++) {
  const b = g.state.boss!;
  const h = g.state.hero;
  const dx = b.x - h.x;
  const dz = b.z - h.z;
  const d = Math.hypot(dx, dz) || 1;
  if (b.phase === 'windup' && b.phaseT > b.phaseDuration - 6 && h.stamina >= 25) {
   pressKey(g, 'dodge', {x: -dz / d, z: dx / d});
  } else if (d > 1.45) {
   g.step({...blank(), x: dx / d, z: dz / d, run: d > 2.4});
  } else if (h.phase === 'idle' || h.phase === 'walk') {
   pressKey(g, 'attack', {x: dx / d, z: dz / d, heldAttack: true});
  } else {
   g.step(blank());
  }
 }
 assert.equal(g.state.defeated, true);
 goMoss(g, WORLD.arena.reward, 0.35);
 for (let w = 0; w < 90 && g.state.context?.id !== 'reward'; w++) g.step(blank());
 assert.equal(g.state.context?.id, 'reward');
 pressKey(g, 'interact');
 assert.equal(g.state.claimed, true);
 const claimCount = g.state.events.filter((e) => e.kind === 'claim').length;
 assert.equal(claimCount, 1);
 for (let i = 0; i < 10; i++) pressKey(g, 'interact');
 assert.equal(g.state.events.filter((e) => e.kind === 'claim').length, 1, 'repeated E in MossGame must not re-claim');

 goMoss(g, WORLD.arena.exit, 0.4);
 pressKey(g, 'interact');
 assert.equal(g.state.mode, 'approach');

 const f1 = view.frame();
 assert.equal(f1.lidRx, 0);
 assert.equal(f1.tiedVisible, true);
 assert.equal(f1.slackVisible, false);

 // Verify v1 training-cove diary serialization round-trip preserves clean isolation
 const raw = await exportDiaryJson(g);
 const parsed = parseDiary(raw);
 assert.ok(parsed && validDiary(parsed) && parsed.version === 1 && parsed.island === 'training-cove');
 const cold = new MossGame('low');
 t.after(() => cold.dispose());
 assert.equal(cold.load(parsed), true);
 cold.start();
 assert.equal(cold.state.claimed, true);
 for (let i = 0; i < 5; i++) pressKey(cold, 'interact');
 assert.equal(cold.state.journey, undefined);
 assert.equal(mossCoveClaspFrame(cold.state).state, 'tied');
 assert.equal(mossCoveClaspFrame(cold.state).angle, 0);
});

test('T-CHK-055 [CampaignGame + R3F Three-State Lifecycle]: Neg-1 tied guards -> Pos-1/Neg-2 wind unties (+0, closed, far-E rejected) -> Pos-2 near-E opens (-95°, +7, foley/receipt) -> Neg-3 idempotent & persistent', async (t) => {
 const g = new CampaignGame('low');
 const mount = ownClaspGame(t, g);
 g.start();
 const liveView = await mount();

 const s = g.state;
 const j = g.journey;
 assert.equal(j.island, ISLAND);
 assert.equal(j.crystals, 3);
 assert.equal(j.skills.length, 0);

 // =========================================================================
 // 负例 1A（未习得 wind，红绳绑紧态）：靠近纸匣按 E、连按 E、J1/J2/J3 普攻 -> +0 晶，绑紧闭合
 // =========================================================================
 const chestFront = {x: CHEST_SITE.x + 0.08, z: CHEST_SITE.z + 0.36};
 assert.ok(walkable(ISLAND, chestFront, 0.32, j.flags));
 route(g, chestFront, 0.06);
 wait(g, 6);
 assert.equal(j.room, COVE_ROOM.label);
 assert.ok(len(s.hero, CHEST_SITE) <= CHEST_SITE.reach);
 assert.equal(s.context?.id, 'chest');
 assert.equal(s.context?.label, '查看纸匣');

 let snap = liveView.frame();
 assert.equal(mossCoveClaspFrame(s).state, 'tied');
 assert.equal(snap.lidRx, 0);
 assert.equal(snap.tiedVisible, true);
 assert.equal(snap.sealVisible, true);
 assert.equal(snap.slackVisible, false);

 const baseCrystals0 = j.crystals;
 button(g, 'interact');
 assert.match(g.message, /回风印/);
 for (let i = 0; i < 10; i++) button(g, 'interact');
 for (let k = 0; k < 4; k++) swingToward(g, CHEST_SITE);
 swingToward(g, PUZZLE_SITE);
 swingToward(g, PUZZLE_SITE);
 swingToward(g, PUZZLE_SITE);

 assert.equal(j.crystals - baseCrystals0, 0, 'tied chest before wind must yield +0 crystals');
 assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false);
 assert.equal(j.flags.includes(MOSS_COVE_CHEST_FLAG), false);
 assert.equal(readReceipt(s), null);
 assert.equal(s.events.some((e) => chestFoley(e, s) !== undefined), false);
 snap = liveView.frame();
 assert.equal(snap.lidRx, 0);
 assert.equal(snap.tiedVisible, true);
 assert.equal(snap.slackVisible, false);

 // =========================================================================
 // 真实击败苔跳王并拾取第 1 枚钥印以习得 `wind`（回风斩）
 // =========================================================================
 goSite(g, 'boss');
 button(g, 'interact');
 fight(g);
 route(g, WORLD.arena.reward, 0.25);
 for (let w = 0; w < 90 && s.context?.id !== 'reward'; w++) g.step(input());
 assert.equal(s.context?.id, 'reward');
 button(g, 'interact');
 assert.ok(j.skills.includes('wind'));
 assert.equal(j.windBeat, 0);
 route(g, WORLD.arena.exit, 0.32);
 button(g, 'interact');
 assert.equal(j.region, 'land');

 const walletAfterSeal = j.crystals;
 assert.equal(walletAfterSeal, 11); // 初始 3 + 首枚钥印 8 = 11

 // =========================================================================
 // 负例 1B（已习得 wind，但红绳仍绑紧）：按 E / 连按 E、J1/J2 普攻、超距与背向回风斩 -> +0 晶，仍绑紧
 // =========================================================================
 route(g, chestFront, 0.06);
 wait(g, 6);
 assert.equal(s.context?.id, 'chest');
 assert.equal(s.context?.label, '查看纸匣');
 button(g, 'interact');
 assert.match(g.message, /回风斩/);
 for (let i = 0; i < 6; i++) button(g, 'interact');
 assert.equal(j.crystals - walletAfterSeal, 0);
 assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false);
 assert.equal(j.flags.includes(MOSS_COVE_CHEST_FLAG), false);

 // 在瀑帘可命中位置只挥出 J1、J2 两段普攻：不放回风斩，红绳绝不松开
 const coveMouthSpot = {x: -4.16, z: -10.82};
 assert.ok(walkable(ISLAND, coveMouthSpot, 0.32, j.flags));
 route(g, coveMouthSpot, 0.06);
 wait(g, 5);
 assert.equal(j.windBeat, 0);
 swingToward(g, PUZZLE_SITE); // J1
 assert.equal(j.windBeat, 1);
 assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false);
 assert.equal(j.crystals - walletAfterSeal, 0);

 swingToward(g, PUZZLE_SITE); // J2
 assert.equal(j.windBeat, 2);
 assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false);
 assert.equal(j.crystals - walletAfterSeal, 0);
 assert.equal(liveView.frame().lidRx, 0);

 // 超距攻击负例：退至超出 SITE_REACH.wind + 0.55 (3.10m) 之外释放第 3 击回风斩 -> 不得吹松红绳
 const outOfWindRange = {x: -0.45, z: -7.25};
 assert.ok(walkable(ISLAND, outOfWindRange, 0.32, j.flags));
 route(g, outOfWindRange, 0.07);
 wait(g, 5);
 const farDistToPuzzle = len(s.hero, PUZZLE_SITE);
 assert.ok(farDistToPuzzle > SITE_REACH.wind + 0.55 + 0.4, `must exceed wind reach: ${farDistToPuzzle}`);
 const windReleasesBeforeFar = s.events.filter((e) => e.kind === 'wind-release').length;
 swingToward(g, PUZZLE_SITE); // J3 (超距回风斩)
 assert.equal(j.windBeat, 0);
 assert.equal(
  s.events.filter((e) => e.kind === 'wind-release').length,
  windReleasesBeforeFar + 1,
  'out-of-range 3rd swing must still emit wind-release',
 );
 assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false, 'out-of-range wind must not untie rope');
 assert.equal(j.crystals - walletAfterSeal, 0);

 // 背向攻击负例：回到密室纸匣前背对瀑帘（朝 -Z 纸匣方向）打出 J1 -> J2 -> J3 回风斩 -> 不命中瀑帘扣眼，不得吹松红绳
 route(g, chestFront, 0.06);
 wait(g, 5);
 const awayTarget = {x: CHEST_SITE.x - 0.3, z: CHEST_SITE.z - 1.5};
 swingToward(g, awayTarget); // J1
 swingToward(g, awayTarget); // J2
 swingToward(g, awayTarget); // J3 facing away from waterfall knot
 assert.equal(j.windBeat, 0);
 assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false, 'wrong-facing wind must not untie waterfall knot');
 assert.equal(j.crystals - walletAfterSeal, 0);
 snap = liveView.frame();
 assert.equal(snap.lidRx, 0);
 assert.equal(snap.tiedVisible, true);
 assert.equal(snap.slackVisible, false);

 // =========================================================================
 // 正例 1 & 负例 2：在密室前朝瀑帘打出 J1 -> J2 -> J3 回风斩吹松红绳 -> “绳松盖未开” (+0 晶，盖闭合)，远距离按 E 不开盖不发奖
 // =========================================================================
 route(g, coveMouthSpot, 0.06);
 wait(g, 5);
 assert.equal(roomAt(ISLAND, s.hero), COVE_ROOM.label, 'hero stands inside waterfall cove room');
 assert.ok(len(s.hero, CHEST_SITE) > CHEST_SITE.reach, 'hero is outside chest E interaction radius');

 swingToward(g, PUZZLE_SITE); // J1
 assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false);
 swingToward(g, PUZZLE_SITE); // J2
 assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false);

 const eventsBeforeJ3 = s.events.length;
 swingToward(g, PUZZLE_SITE); // J3 回风斩命中吹松红绳!
 const newEventsJ3 = s.events.slice(eventsBeforeJ3);

 assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), true, '3rd swing wind must untie red rope');
 assert.equal(j.puzzles[ISLAND], 1);
 assert.equal(j.flags.includes(MOSS_COVE_CHEST_FLAG), false, 'untied chest must NOT be marked claimed');
 assert.equal(j.crystals - walletAfterSeal, 0, 'untying red rope must award +0 crystals');
 assert.equal(readReceipt(s), null, 'untying red rope must NOT create a pickup receipt');

 const ropeEv = newEventsJ3.find((e) => e.kind === 'chest-rope');
 assert.ok(ropeEv, 'must emit chest-rope event at chest location');
 assert.equal(ropeEv.sourceId, MOSS_COVE_PUZZLE_FLAG);
 assert.equal(ropeEv.targetId, MOSS_COVE_CHEST_FLAG);
 assert.ok(Math.hypot(ropeEv.x - CHEST_SITE.x, ropeEv.z - CHEST_SITE.z) < 0.001);
 assert.equal(chestFoley(ropeEv, s), 'chest_rope');
 assert.equal(newEventsJ3.some((e) => chestFoley(e, s) === 'chest_open' || e.kind === 'pickup'), false);

 // 核验三态之第 2 态（绳松盖未开）：红绳解开垂落，但匣盖严格闭合 (0 rad / 0°)
 const untiedFrame = mossCoveClaspFrame(s);
 assert.equal(untiedFrame.state, 'untied-closed');
 assert.equal(untiedFrame.angle, 0);
 snap = liveView.frame();
 assert.equal(snap.lidRx, 0, 'untied-closed lid angle must remain strictly 0 rad');
 assert.equal(snap.tiedVisible, false);
 assert.equal(snap.sealVisible, false);
 assert.equal(snap.slackVisible, true);

 // 负例 2：远距离（超出纸匣交互半径 reach=0.92m，含 1.03m 密室近外侧与瀑帘入口处）按 E 不发奖不开盖
 for (const farSpot of [
  coveMouthSpot,
  {x: CHEST_SITE.x + 0.16, z: CHEST_SITE.z + 1.02}, // 距离约 1.03m > 0.92m，同在瀑布密室内但超出交互半径
 ]) {
  assert.ok(walkable(ISLAND, farSpot, 0.32, j.flags));
  route(g, farSpot, 0.04);
  wait(g, 5);
  const dChest = len(s.hero, CHEST_SITE);
  assert.ok(dChest > CHEST_SITE.reach, `spot must be outside chest reach (${dChest} > ${CHEST_SITE.reach})`);
  assert.notEqual(s.context?.id, 'chest');
  for (let i = 0; i < 4; i++) button(g, 'interact');
  assert.equal(j.crystals - walletAfterSeal, 0, 'far E must award +0 crystals');
  assert.equal(j.flags.includes(MOSS_COVE_CHEST_FLAG), false, 'far E must not open chest');
  assert.equal(liveView.frame().lidRx, 0, 'far E must keep lid strictly closed at 0 rad');
  assert.equal(readReceipt(s), null);
 }

 // 额外核验：第 2 态（绳松盖未开）存档并冷启动重读，仍保持绳松盖未开且 +0 晶
 {
  const midSaved = parseDiary(await exportDiaryJson(g));
  assert.ok(midSaved);
  const midCold = new CampaignGame('low');
  t.after(() => midCold.dispose());
  assert.equal(midCold.load(midSaved), true);
  midCold.start();
  assert.equal(midCold.journey.crystals, walletAfterSeal);
  assert.equal(midCold.journey.flags.includes(MOSS_COVE_PUZZLE_FLAG), true);
  assert.equal(midCold.journey.flags.includes(MOSS_COVE_CHEST_FLAG), false);
  const midPose = mossCoveClaspFrame(midCold.state);
  assert.equal(midPose.state, 'untied-closed');
  assert.equal(midPose.angle, 0);
  assert.equal(midPose.slackVisible, true);
 }

 // =========================================================================
 // 正例 2：走回纸匣交互半径内 (<= 0.92m) 按 E 开盖 -> 精确 +7 晶、开箱音效与拾取回执、匣盖平滑掀开至 -95°
 // =========================================================================
 route(g, chestFront, 0.05);
 wait(g, 5);
 const nearDist = len(s.hero, CHEST_SITE);
 assert.ok(nearDist <= CHEST_SITE.reach, `hero must stand inside chest reach (${nearDist} <= ${CHEST_SITE.reach})`);
 assert.equal(s.context?.id, 'chest');
 assert.equal(s.context?.label, '开启纸匣');
 assert.equal(j.crystals, walletAfterSeal);
 assert.equal(liveView.frame().lidRx, 0);

 const eventsBeforeOpen = s.events.length;
 button(g, 'interact'); // 按 E 开盖!
 const openEvents = s.events.slice(eventsBeforeOpen);

 const claimedCrystals = j.crystals;
 assert.equal(claimedCrystals - walletAfterSeal, 7, 'opening chest must grant exact +7 crystals');
 assert.equal(j.flags.includes(MOSS_COVE_CHEST_FLAG), true);
 assert.equal(s.context, null, 'chest interaction prompt must disappear immediately after opening');
 assert.match(g.message, /\+7/);

 const pickupEv = openEvents.find((e) => e.kind === 'pickup');
 assert.ok(pickupEv, 'must emit pickup event on chest open');
 assert.equal(pickupEv.source, 'world');
 assert.equal(pickupEv.target, 'hero');
 assert.equal(pickupEv.sourceId, MOSS_COVE_CHEST_FLAG);
 assert.equal(pickupEv.targetId, 'hero');
 assert.equal(pickupEv.tick, s.tick);
 assert.deepEqual([pickupEv.x, pickupEv.z], [CHEST_SITE.x, CHEST_SITE.z]);
 assert.equal(chestFoley(pickupEv, s), 'chest_open');

 const receipt = readReceipt(s);
 assert.ok(receipt);
 assert.equal(receipt.verb, '开匣');
 assert.deepEqual(receipt.lines, [{item: {kind: 'crystal'}, quantity: 7}]);

 // 校验 chest_open 与 chest_rope 独立合成音频 PCM 有效性与区分度
 const openPcm = islandVoice('chest_open', 22050);
 const ropePcm = islandVoice('chest_rope', 22050);
 assert.equal((openPcm.channels[0].length / openPcm.sampleRate).toFixed(3), '0.366');
 assert.equal((ropePcm.channels[0].length / ropePcm.sampleRate).toFixed(3), '0.216');

 // 逐帧采样 R3F 匣盖平滑掀开曲线：从 < 0 单调平滑递减，在 MOSS_COVE_OPEN_TICKS 内精确抵达 -95°
 const lidTrajectory: number[] = [];
 lidTrajectory.push(liveView.frame().lidRx);
 for (let step = 1; step <= MOSS_COVE_OPEN_TICKS + 3; step++) {
  wait(g, 1);
  const f = liveView.frame();
  assert.equal(f.tiedVisible, false);
  assert.equal(f.sealVisible, false);
  assert.equal(f.slackVisible, true);
  lidTrajectory.push(f.lidRx);
 }
 assert.ok(lidTrajectory[0] < 0 && lidTrajectory[0] > -0.1, `frame 0 must start opening smoothly: ${lidTrajectory[0]}`);
 assert.ok(
  lidTrajectory[8] < -0.6 && lidTrajectory[8] > -1.1,
  `mid-animation lid must pass near half-open (-47.5°): ${lidTrajectory[8]}`,
 );
 assert.ok(
  lidTrajectory.every((v, idx) => idx === 0 || v <= lidTrajectory[idx - 1] + 1e-12),
  'lid opening curve must be strictly monotonic without snap or bounce-back',
 );
 assert.equal(MOSS_COVE_OPEN_DEG, -95);
 assert.ok(Math.abs(lidTrajectory.at(-1)! - MOSS_COVE_OPEN_RAD) < 1e-12, 'settled lid angle must be exact -95°');

 // =========================================================================
 // 负例 3：开盖后连按 E 10 次、再放回风斩、切房间/进出试场往返、以及序列化存档冷启动重读后再按 E -> +0 晶，保持已开盖态
 // =========================================================================
 // 3A: 原地连按 E 10 次
 for (let i = 0; i < 10; i++) button(g, 'interact');
 assert.equal(j.crystals, claimedCrystals, '10 repeated E presses must add +0 crystals');
 assert.equal(s.events.filter((e) => chestFoley(e, s) === 'chest_open').length, 1);
 assert.equal(liveView.frame().lidRx, MOSS_COVE_OPEN_RAD);

 // 3B: 再次释放回风斩（分别朝瀑帘与朝纸匣）后再按 E
 route(g, coveMouthSpot, 0.05);
 for (let k = 0; k < 3; k++) swingToward(g, PUZZLE_SITE);
 route(g, chestFront, 0.05);
 for (let k = 0; k < 3; k++) swingToward(g, CHEST_SITE);
 button(g, 'interact');
 assert.equal(j.crystals, claimedCrystals, 're-casting wind slash and pressing E must add +0 crystals');
 assert.equal(s.events.filter((e) => chestFoley(e, s) === 'chest_rope').length, 1);
 assert.equal(s.events.filter((e) => chestFoley(e, s) === 'chest_open').length, 1);
 assert.equal(liveView.frame().lidRx, MOSS_COVE_OPEN_RAD);

 // 3C: 切房间（瀑布密室 -> 纸雾小径 -> 苔林广场）及进出试场（epoch 切换、events 清空）往返后再按 E
 goSite(g, 'rest'); // 纸雾小径
 assert.notEqual(j.room, COVE_ROOM.label);
 goSite(g, 'resource'); // 苔林广场
 goSite(g, 'boss');
 const epochBeforeArena = s.epoch;
 button(g, 'interact'); // 进入试场重访
 assert.equal(j.region, 'arena');
 assert.ok(s.epoch > epochBeforeArena);
 route(g, WORLD.arena.exit, 0.32);
 button(g, 'interact'); // 离开试场返回陆地
 assert.equal(j.region, 'land');

 route(g, chestFront, 0.05);
 wait(g, 5);
 assert.equal(j.room, COVE_ROOM.label);
 assert.equal(s.context, null, 'revisited opened chest must remain non-interactable');
 snap = liveView.frame();
 assert.equal(snap.lidRx, MOSS_COVE_OPEN_RAD, 'revisited opened chest must settle immediately at -95° without replay');
 assert.equal(snap.tiedVisible, false);
 assert.equal(snap.slackVisible, true);
 for (let i = 0; i < 4; i++) button(g, 'interact');
 assert.equal(j.crystals, claimedCrystals, 'room & arena round-trip E must add +0 crystals');
 assert.equal(s.events.some((e) => chestFoley(e, s) !== undefined), false);

 // 3D: 序列化存档导出并冷启动重读后再按 E
 const exportedText = await exportDiaryJson(g);
 const parsedDiary = parseDiary(exportedText);
 assert.ok(parsedDiary && validDiary(parsedDiary) && parsedDiary.version === 2);

 const cold = new CampaignGame('low');
 const mountCold = ownClaspGame(t, cold);
 assert.equal(cold.load(parsedDiary), true);
 cold.start();
 const coldView = await mountCold();

 const coldSnap0 = coldView.frame();
 assert.equal(cold.journey.crystals, claimedCrystals);
 assert.equal(cold.journey.room, COVE_ROOM.label);
 assert.equal(cold.journey.flags.filter((f) => f === MOSS_COVE_PUZZLE_FLAG).length, 1);
 assert.equal(cold.journey.flags.filter((f) => f === MOSS_COVE_CHEST_FLAG).length, 1);
 assert.equal(mossCoveClaspFrame(cold.state).state, 'opened');
 assert.equal(mossCoveClaspFrame(cold.state).opening, Infinity);
 assert.equal(coldSnap0.lidRx, MOSS_COVE_OPEN_RAD, 'cold-reloaded chest must start open at -95° on frame 1');
 assert.equal(coldSnap0.tiedVisible, false);
 assert.equal(coldSnap0.sealVisible, false);
 assert.equal(coldSnap0.slackVisible, true);

 route(cold, chestFront, 0.04);
 wait(cold, 4);
 assert.equal(cold.state.context, null);
 for (let i = 0; i < 5; i++) button(cold, 'interact');
 assert.equal(cold.journey.crystals, claimedCrystals, 'cold-reloaded E presses must add +0 crystals');
 assert.equal(readReceipt(cold.state), null);
 assert.equal(cold.state.events.some((e) => chestFoley(e, cold.state) !== undefined), false);
 assert.equal(coldView.frame().lidRx, MOSS_COVE_OPEN_RAD);

 t.diagnostic(
  JSON.stringify({
   initialCrystals: baseCrystals0,
   afterSealCrystals: walletAfterSeal,
   afterUntieDelta: 0,
   afterOpenCrystals: claimedCrystals,
   chestGrantExact: claimedCrystals - walletAfterSeal,
   lidClosedRad: 0,
   lidOpenedRad: Number(MOSS_COVE_OPEN_RAD.toFixed(6)),
   lidOpenedDeg: MOSS_COVE_OPEN_DEG,
   openTicks: MOSS_COVE_OPEN_TICKS,
  }),
 );
});

test('T-CHK-055 [synthetic model only, not route acceptance]: placed non-Wind skill guards and forced rear-hinge mesh raycasts', () => {
 // Deliberately edited diary: no acquisition, return travel or earned position.
 // 1. 非风系技能负例：拥有 tide（潮汐架势）、break（破壳重击）、ember（余烬回响）时，架盾、翻滚、对瀑帘释放蓄力重击均不得解开红绳或发奖
 const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/earned-four-seal-lantern-gate.json', import.meta.url), 'utf8'),
 );
 fixture.journey.island = ISLAND;
 fixture.journey.region = 'land';
 fixture.journey.travel = 'foot';
 fixture.journey.room = '纸雾小径';
 fixture.journey.flags = fixture.journey.flags.filter(
  (f: string) => f !== MOSS_COVE_PUZZLE_FLAG && f !== MOSS_COVE_CHEST_FLAG,
 );
 delete fixture.journey.puzzles[ISLAND];
 const dock = ARCHIPELAGO[ISLAND].dock;
 fixture.journey.boat = {...dock.water, yaw: dock.yaw, speed: 0};
 const standNearFall = {x: PUZZLE_SITE.x - 0.55, z: PUZZLE_SITE.z - 0.72};
 assert.ok(walkable(ISLAND, standNearFall, 0.32, fixture.journey.flags));
 fixture.hero.x = standNearFall.x;
 fixture.hero.z = standNearFall.z;
 fixture.hero.hp = 100;
 fixture.hero.stamina = 100;
 assert.ok(validDiary(fixture));

 const g = new CampaignGame('low');
 try {
  assert.equal(g.load(fixture), true);
  g.start();
  const s = g.state;
  const j = g.journey;
  const startCrystals = j.crystals;
  assert.ok(j.skills.includes('tide') && j.skills.includes('break') && j.skills.includes('ember'));

  const dx = PUZZLE_SITE.x - s.hero.x;
  const dz = PUZZLE_SITE.z - s.hero.z;
  const d = Math.hypot(dx, dz);

  // 1a. 朝瀑帘展开 `tide`（潮盾）并翻滚 (`dodge`)
  g.step(input({x: dx / d, z: dz / d, heldGuard: true, edges: new Set(['guard'])}));
  for (let i = 0; i < 10; i++) g.step(input({heldGuard: true}));
  g.step(input());
  wait(g, 4);
  g.step(input({x: dx / d, z: dz / d, heldDodge: true, edges: new Set(['dodge'])}));
  wait(g, 24);
  route(g, standNearFall, 0.06);
  wait(g, 5);
  assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false, 'tide guard and dodge must NOT untie rope');
  assert.equal(j.crystals - startCrystals, 0);

  // 1b. 朝瀑帘蓄力释放 `break`（破壳重击）
  const hdx = PUZZLE_SITE.x - s.hero.x;
  const hdz = PUZZLE_SITE.z - s.hero.z;
  const hd = Math.hypot(hdx, hdz) || 1;
  for (let tick = 0; tick < 28; tick++) {
   g.step(
    input({
     x: tick === 0 ? hdx / hd : 0,
     z: tick === 0 ? hdz / hd : 0,
     heldAttack: true,
     edges: tick === 0 ? new Set(['attack']) : new Set(),
    }),
   );
  }
  assert.equal(s.hero.phase, 'charge');
  g.step(input()); // 松手释放重击
  wait(g, 32);
  const heavyImpact = s.events.findLast((e) => e.kind === 'heavy-impact');
  assert.ok(heavyImpact, 'heavy-impact must fire right at waterfall site');
  assert.ok(len(heavyImpact, PUZZLE_SITE) < SITE_REACH.heavy + 0.55);
  assert.equal(j.flags.includes(MOSS_COVE_PUZZLE_FLAG), false, 'break heavy slam must NOT untie waterfall rope');
  assert.equal(j.flags.includes(MOSS_COVE_CHEST_FLAG), false);
  assert.equal(j.crystals - startCrystals, 0);
 } finally {
  g.dispose();
 }

 // Direct local rotation exercises mesh geometry, not live animation.
 // 2. 三维几何与射线核验：后铰链固定不漂移，闭合态遮盖内腔，-95° 开盖态完整露出内凹底衬且全顶点高于地面
 const mat = new THREE.MeshBasicMaterial({side: THREE.DoubleSide, vertexColors: true});
 const art = mossCoveClaspPaper(mat);
 try {
  const base = groundHeight(ISLAND, CHEST_SITE);
  assert.equal(art.root.name, MOSS_COVE_NODES.root);
  assert.deepEqual(art.root.position.toArray(), [CHEST_SITE.x, base, CHEST_SITE.z]);

  const ray = new THREE.Raycaster();
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const castDown = (lx: number, lz: number, target: THREE.Object3D) => {
   art.root.updateMatrixWorld(true);
   const origin = art.root.localToWorld(V(lx, 2.0, lz));
   ray.set(origin, V(0, -1, 0));
   return ray.intersectObject(target, true)[0]?.point.y;
  };

  // 闭合态 (0 rad)：顶盖遮住内腔上方，且比内凹底衬高出 > 0.08m
  art.hinge.rotation.x = 0;
  const floorY = castDown(0, 0.07, art.coffer)!;
  const closedLidY = castDown(0, 0.07, art.hinge)!;
  assert.ok(Number.isFinite(floorY) && Number.isFinite(closedLidY));
  assert.ok(closedLidY - floorY > 0.08, `closed lid must cover recessed interior (${closedLidY} vs ${floorY})`);

  // 开盖态 (-95°)：后铰链世界坐标零漂移，内腔正上方完全敞开，且顶盖所有顶点高度均 >= base + 0.30m（不穿地）
  const hingeBefore = art.hinge.getWorldPosition(new THREE.Vector3());
  const frontLipBefore = art.lid.localToWorld(V(0, 0.01, 0.6));
  art.hinge.rotation.x = MOSS_COVE_OPEN_RAD;
  art.root.updateMatrixWorld(true);
  const hingeAfter = art.hinge.getWorldPosition(new THREE.Vector3());
  const frontLipAfter = art.lid.localToWorld(V(0, 0.01, 0.6));

  assert.ok(hingeAfter.distanceTo(hingeBefore) < 1e-12, 'rear hinge world pivot must remain fixed');
  assert.ok(frontLipAfter.y - frontLipBefore.y > 0.55, 'front lip must lift > 0.55m when rotated to -95°');
  assert.equal(castDown(0, 0.12, art.hinge), undefined, 'recessed interior cavity must be unobstructed at -95°');

  const posAttr = art.lid.geometry.getAttribute('position');
  let minWorldY = Infinity;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
   tmp.fromBufferAttribute(posAttr, i).applyMatrix4(art.lid.matrixWorld);
   if (tmp.y < minWorldY) minWorldY = tmp.y;
  }
  assert.ok(minWorldY > base + 0.3, `opened -95° lid must stay cleanly above ground (${minWorldY} > ${base + 0.3})`);
 } finally {
  art.dispose();
  mat.dispose();
 }
});
