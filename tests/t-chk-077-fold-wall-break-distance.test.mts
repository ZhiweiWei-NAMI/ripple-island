import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics, len } from '../src/game/physics.ts';
import { FOLD_WALL_ID } from '../src/game/purple-wall-contact.ts';
import { Controls } from '../src/game/input.ts';
import { PointerSlots } from '../src/presentation/pointers.ts';
import { activeFoldGuide } from '../src/scene/fold-wall-guide.ts';
import type { Diary } from '../src/game/simulation.ts';
import { PURPLE_SHORTCUT, siteOf, walkable } from '../src/islands/world.ts';
import {
  PURPLE_FOLD_BREAK_MAX_DISTANCE,
  PURPLE_FOLD_BREAK_SHOCK_RADIUS,
  PURPLE_FOLD_WALL as W,
  foldBreakTouch,
  foldTouch,
  foldWallRoot,
} from '../src/islands/world-data/purple-fold-wall.ts';
import { input, route } from './route-tools.ts';

await readyPhysics();

const CLOSED_NEAR_WALL: Diary = JSON.parse(
  readFileSync(
    new URL('./fixtures/earned-purple-010-closed-native.json', import.meta.url),
    'utf8',
  ),
);

const SITE = siteOf('purple-bell', 'puzzle')!;
const ROOT = foldWallRoot(SITE);
const COS = Math.cos(W.yaw);
const SIN = Math.sin(W.yaw);
const HW = W.width / 2;
const HD = W.depth / 2;
const LATCH = 'purple-wall-open';
const BRIDGE_WATER_KNEE = PURPLE_SHORTCUT.points[2]; // { x: 37.08, z: -77.41 } over water

const toWorld = (u: number, v: number) => ({
  x: ROOT.x + COS * u + SIN * v,
  z: ROOT.z - SIN * u + COS * v,
});

const wallDist = (p: { x: number; z: number }) => foldTouch(SITE, p, 99)!.distance;

const wait = (g: CampaignGame, ticks: number) => {
  for (let i = 0; i < ticks; i++) g.step(input());
};

function spawnNearFoldWall(): CampaignGame {
  const g = new CampaignGame('low');
  assert.equal(g.load(structuredClone(CLOSED_NEAR_WALL)), true);
  g.start();
  g.step(input());
  assert.equal(g.journey.island, 'purple-bell');
  assert.equal(g.journey.region, 'land');
  assert.equal(g.journey.skills.includes('break'), true);
  assert.equal(g.journey.flags.includes(LATCH), false);
  return g;
}

/**
 * Walk hero through a pre-approach point (`0.22m` upstream along `-faceDir`) so the
 * natural final approach leaves the hero planted at `target` already facing `faceYaw`.
 */
function moveAndPlant(
  g: CampaignGame,
  target: { x: number; z: number },
  faceYaw: number,
  eps = 0.012,
) {
  assert.equal(
    walkable('purple-bell', target, 0.32, g.journey.flags),
    true,
    `target ${JSON.stringify(target)} must be walkable while wall is closed`,
  );
  const fx = Math.sin(faceYaw);
  const fz = Math.cos(faceYaw);
  const pre = { x: target.x - fx * 0.22, z: target.z - fz * 0.22 };
  if (walkable('purple-bell', pre, 0.32, g.journey.flags)) {
    route(g, pre, 0.045);
    wait(g, 8);
  }
  const h = g.state.hero;
  for (let step = 0; step < 320; step++) {
    const dx = target.x - h.x;
    const dz = target.z - h.z;
    const d = Math.hypot(dx, dz);
    if (d <= eps) break;
    const mag = Math.min(0.65, Math.max(0.08, d / 0.22));
    g.step(input({ x: (dx / d) * mag, z: (dz / d) * mag }));
  }
  wait(g, 14);
}

/**
 * Hold attack in place for `holdTicks` with heading `faceYaw` snapped on frame 0,
 * then release attack so release distance equals the exact planted position.
 */
function releasePlantedHeavy(
  g: CampaignGame,
  holdTicks: number,
  faceYaw: number,
  afterReleaseMove?: { x: number; z: number; run?: boolean },
) {
  const s = g.state;
  const startEventCount = s.events.length;
  let lastChargeStatus = g.chargeStatus;
  let lastAim = s.chargeAim;
  for (let i = 0; i < holdTicks; i++) {
    g.step(
      input({
        // Frame 0 mag=0.16 (> 0.15) snaps attackYaw/yaw cleanly without stationary drift on frames 1..N
        x: i === 0 ? Math.sin(faceYaw) * 0.16 : 0,
        z: i === 0 ? Math.cos(faceYaw) * 0.16 : 0,
        heldAttack: true,
        edges: i === 0 ? new Set(['attack']) : new Set(),
      }),
    );
    lastChargeStatus = g.chargeStatus;
    lastAim = s.chargeAim ? structuredClone(s.chargeAim) : null;
  }
  const heroAtRelease = { x: s.hero.x, z: s.hero.z };
  const dHeroRelease = wallDist(heroAtRelease);
  // Release attack
  g.step(input(afterReleaseMove ?? {}));
  for (let i = 0; i < 24; i++) {
    g.step(input(afterReleaseMove ?? {}));
  }
  const newEvents = s.events.slice(startEventCount);
  const heavyStart = newEvents.find((e) => e.kind === 'heavy-start') ?? null;
  const heavyImpact = newEvents.find((e) => e.kind === 'heavy-impact') ?? null;
  const wallBreaks = newEvents.filter(
    (e) => e.kind === 'break' && e.targetId === FOLD_WALL_ID,
  );
  return {
    heroAtRelease,
    dHeroRelease,
    dHeroImpact: wallDist(s.hero),
    dShock: heavyImpact ? wallDist(heavyImpact) : null,
    lastChargeStatus,
    lastAim,
    heavyStart,
    heavyImpact,
    wallBreaks,
  };
}

test('T-CHK-077 几何边界：foldBreakTouch 严格区分 <= 0.6m 贴墙正击与 > 0.6m / 背对 / 偏侧未贴墙端', () => {
  assert.equal(PURPLE_FOLD_BREAK_MAX_DISTANCE, 0.6);
  assert.equal(PURPLE_FOLD_BREAK_SHOCK_RADIUS, 0.6);

  const yawToward = (
    from: { x: number; z: number },
    to: { x: number; z: number },
    degOffset = 0,
  ) => Math.atan2(to.x - from.x, to.z - from.z) + (degOffset * Math.PI) / 180;
  const aimFrom = (hero: { x: number; z: number }, yaw: number) => ({
    x: hero.x + 0.68 * Math.sin(yaw),
    z: hero.z + 0.68 * Math.cos(yaw),
  });

  // Positive: <= 0.60m across all 4 wall ends/faces
  for (const d of [0.05, 0.25, 0.45, 0.599, 0.6]) {
    const probes: [{ x: number; z: number }, { x: number; z: number }][] = [
      [toWorld(0, -(HD + d)), ROOT], // south face
      [toWorld(-0.2, +(HD + d)), toWorld(-0.2, 0)], // north apron face
      [toWorld(-(HW + d), 0), toWorld(-HW, 0)], // west wall end
      [toWorld(+(HW + d), -0.04), toWorld(+HW, -0.04)], // east wall end
    ];
    for (const [hero, target] of probes) {
      const yaw = yawToward(hero, target);
      const hit = foldBreakTouch(SITE, hero, aimFrom(hero, yaw), 2.05);
      assert.notEqual(hit, null, `expected hit at d=${d}`);
      assert(wallDist(hit!) < 1e-7, 'break contact point must lie on wall slab');
    }
  }

  // Negative 1: > 0.60m (0.602m, 0.62m, 0.80m, 1.50m) even when shock center lands right on wall
  for (const d of [0.602, 0.62, 0.8, 1.5]) {
    for (const [hero, target] of [
      [toWorld(0, -(HD + d)), ROOT],
      [toWorld(-0.2, +(HD + d)), toWorld(-0.2, 0)],
      [toWorld(-(HW + d), 0), toWorld(-HW, 0)],
      [toWorld(+(HW + d), -0.04), toWorld(+HW, -0.04)],
    ] as const) {
      const yaw = yawToward(hero, target);
      assert.equal(
        foldBreakTouch(SITE, hero, aimFrom(hero, yaw), 2.05),
        null,
        `expected miss at d=${d} (> 0.6m)`,
      );
    }
  }

  // Negative 2: <= 0.60m, but facing away (180° back) or sideways off wall end (90° / 115°)
  for (const d of [0.1, 0.35, 0.55]) {
    const south = toWorld(0, -(HD + d));
    assert.equal(
      foldBreakTouch(SITE, south, aimFrom(south, yawToward(south, ROOT, 180)), 2.05),
      null,
      `back-facing at south d=${d} must miss`,
    );
    assert.equal(
      foldBreakTouch(SITE, south, aimFrom(south, yawToward(south, ROOT, 115)), 2.05),
      null,
      `oblique-away 115° at south d=${d} must miss`,
    );
    const west = toWorld(-(HW + d), 0);
    assert.equal(
      foldBreakTouch(SITE, west, aimFrom(west, yawToward(west, toWorld(-HW, 0), 180)), 2.05),
      null,
      `back-facing at westEnd d=${d} must miss`,
    );
    assert.equal(
      foldBreakTouch(SITE, west, aimFrom(west, yawToward(west, toWorld(-HW, 0), 90)), 2.05),
      null,
      `90° sideways off westEnd d=${d} must miss`,
    );
  }
});

test('T-CHK-077 负例 1（离墙 > 0.6m 释放破壳重击打空绝不破墙）：0.62m、0.80m、1.50m 及释放后前冲均严格保持 purple-wall-open = false', (t) => {
  for (const desiredDist of [0.62, 0.8, 1.5]) {
    const g = spawnNearFoldWall();
    try {
      const westEnd = toWorld(-HW, 0);
      const stand = toWorld(-(HW + desiredDist), 0);
      const faceYaw = Math.atan2(westEnd.x - stand.x, westEnd.z - stand.z);
      moveAndPlant(g, stand, faceYaw, 0.008);

      const res = releasePlantedHeavy(g, 26, faceYaw);
      assert(
        res.dHeroRelease > 0.6 && Math.abs(res.dHeroRelease - desiredDist) < 0.02,
        `expected release hero distance ~${desiredDist}m (> 0.6m), got ${res.dHeroRelease}`,
      );
      assert.equal(res.lastChargeStatus?.ready, true);
      assert.notEqual(res.heavyStart, null);
      assert.notEqual(res.heavyImpact, null);
      assert.equal(res.heavyImpact!.tick - res.heavyStart!.tick, 13);
      assert.equal(
        res.wallBreaks.length,
        0,
        `>0.6m (${res.dHeroRelease.toFixed(3)}m) must emit 0 break events`,
      );
      assert.equal(g.journey.flags.includes(LATCH), false, 'purple-wall-open must stay false');
      assert.equal(walkable('purple-bell', BRIDGE_WATER_KNEE, 0.32, g.journey.flags), false);
      t.diagnostic(
        JSON.stringify({
          case: `far-${desiredDist}m`,
          dHeroRelease: +res.dHeroRelease.toFixed(3),
          dShock: res.dShock !== null ? +res.dShock.toFixed(3) : null,
          wallOpen: g.journey.flags.includes(LATCH),
        }),
      );
    } finally {
      g.dispose();
    }
  }

  // Subcase: release at ~0.68m (> 0.6m) and sprint toward the wall during the 13-tick windup so impact hero < 0.55m
  const gRush = spawnNearFoldWall();
  try {
    const westEnd = toWorld(-HW, 0);
    const stand = toWorld(-(HW + 0.68), 0);
    const faceYaw = Math.atan2(westEnd.x - stand.x, westEnd.z - stand.z);
    moveAndPlant(gRush, stand, faceYaw, 0.008);
    const rushMove = { x: Math.sin(faceYaw), z: Math.cos(faceYaw), run: true };
    const res = releasePlantedHeavy(gRush, 25, faceYaw, rushMove);
    assert(res.dHeroRelease > 0.6, `release distance must be > 0.6m, got ${res.dHeroRelease}`);
    assert(res.dHeroImpact < 0.55, `post-release rush moved hero to ${res.dHeroImpact}`);
    assert.notEqual(res.heavyImpact, null);
    assert.equal(
      res.wallBreaks.length,
      0,
      'releasing > 0.6m must never break even if walking closer during windup',
    );
    assert.equal(gRush.journey.flags.includes(LATCH), false);
  } finally {
    gRush.dispose();
  }
});

test('T-CHK-077 负例 2（近墙 <= 0.6m 但背对或偏侧震圈未贴合墙端）：满蓄力释放绝不误破墙', (t) => {
  // 2A: Standing <= 0.45m from south wall face, facing 180° away from wall
  const gBack = spawnNearFoldWall();
  try {
    const stand = toWorld(0, -(HD + 0.38));
    const awayYaw = Math.atan2(stand.x - ROOT.x, stand.z - ROOT.z);
    moveAndPlant(gBack, stand, awayYaw, 0.015);
    const res = releasePlantedHeavy(gBack, 26, awayYaw);
    assert(res.dHeroRelease <= 0.6, `hero must be <= 0.6m, got ${res.dHeroRelease}`);
    assert.notEqual(res.heavyImpact, null);
    assert(
      res.dShock! > 0.6,
      `back-facing shock center must be > 0.6m from wall, got ${res.dShock}`,
    );
    assert.equal(res.wallBreaks.length, 0);
    assert.equal(gBack.journey.flags.includes(LATCH), false);
    t.diagnostic(
      JSON.stringify({
        case: 'back-180',
        dHero: +res.dHeroRelease.toFixed(3),
        dShock: +res.dShock!.toFixed(3),
      }),
    );
  } finally {
    gBack.dispose();
  }

  // 2B: Standing <= 0.40m outside west wall end, aiming 90° sideways (-v direction) so shock ring misses wall end
  const gSideEnd = spawnNearFoldWall();
  try {
    const westEnd = toWorld(-HW, 0);
    const stand = toWorld(-(HW + 0.34), -0.04);
    const toEndYaw = Math.atan2(westEnd.x - stand.x, westEnd.z - stand.z);
    const sideYaw = toEndYaw + Math.PI / 2; // 90° sideways away from wall end
    moveAndPlant(gSideEnd, stand, sideYaw, 0.015);
    const res = releasePlantedHeavy(gSideEnd, 26, sideYaw);
    assert(res.dHeroRelease <= 0.6, `hero must be <= 0.6m, got ${res.dHeroRelease}`);
    assert.notEqual(res.heavyImpact, null);
    assert(
      res.dShock! > 0.6,
      `sideways shock center must miss wall end (> 0.6m), got ${res.dShock}`,
    );
    assert.equal(res.wallBreaks.length, 0);
    assert.equal(gSideEnd.journey.flags.includes(LATCH), false);
    t.diagnostic(
      JSON.stringify({
        case: 'side-90-westEnd',
        dHero: +res.dHeroRelease.toFixed(3),
        dShock: +res.dShock!.toFixed(3),
      }),
    );
  } finally {
    gSideEnd.dispose();
  }
});

test('T-CHK-077 负例 3（未蓄满 < 23 帧提前松手）：贴墙 <= 0.5m 按住 1 / 12 / 22 帧提前释放仅普攻弹刀绝不破墙', () => {
  for (const holdTicks of [1, 12, 22]) {
    const g = spawnNearFoldWall();
    try {
      const stand = toWorld(0, -(HD + 0.4));
      const faceYaw = Math.atan2(ROOT.x - stand.x, ROOT.z - stand.z);
      moveAndPlant(g, stand, faceYaw, 0.015);
      const res = releasePlantedHeavy(g, holdTicks, faceYaw);
      assert(res.dHeroRelease <= 0.6);
      assert.equal(res.lastChargeStatus?.heldTicks, holdTicks);
      assert.equal(res.lastChargeStatus?.readyTicks, 23);
      assert.equal(res.lastChargeStatus?.ready, false);
      assert.equal(res.lastAim, null);
      assert.equal(res.heavyStart, null);
      assert.equal(res.heavyImpact, null);
      assert.equal(res.wallBreaks.length, 0);
      assert.equal(g.journey.flags.includes(LATCH), false);
      assert.equal(walkable('purple-bell', BRIDGE_WATER_KNEE, 0.32, g.journey.flags), false);
    } finally {
      g.dispose();
    }
  }
});

test('T-CHK-077 正例（两侧有效交互端距墙 <= 0.6m 且震圈覆盖墙端）：满 23+ 帧释放裂开成桥、桥面可通行且存档持久化', (t) => {
  const validEnds = [
    {
      label: 'echo-wing-south-east-side-0.58m',
      stand: toWorld(0.18, -(HD + 0.58)),
      aimTarget: toWorld(0.18, 0),
    },
    {
      label: 'bridge-apron-west-north-end-0.45m',
      stand: toWorld(-(HW + 0.42), 0.16),
      aimTarget: toWorld(-HW, 0.04),
    },
  ] as const;

  for (const arm of validEnds) {
    const g = spawnNearFoldWall();
    const reloaded = new CampaignGame('low');
    try {
      const revBefore = g.saveRevision;
      const crystalsBefore = g.journey.crystals;
      const faceYaw = Math.atan2(
        arm.aimTarget.x - arm.stand.x,
        arm.aimTarget.z - arm.stand.z,
      );
      moveAndPlant(g, arm.stand, faceYaw, 0.008);
      assert.equal(walkable('purple-bell', BRIDGE_WATER_KNEE, 0.32, g.journey.flags), false);

      // Hold exactly 23 frames (minimum full charge threshold) and release
      const res = releasePlantedHeavy(g, 23, faceYaw);
      assert(
        res.dHeroRelease <= 0.6,
        `${arm.label}: expected release distance <= 0.6m, got ${res.dHeroRelease}`,
      );
      assert.equal(res.lastChargeStatus?.ready, true);
      assert.notEqual(res.heavyStart, null);
      assert.notEqual(res.heavyImpact, null);
      assert.equal(res.heavyImpact!.tick - res.heavyStart!.tick, 13);
      assert(
        res.dShock! <= 0.6,
        `${arm.label}: expected shock distance <= 0.6m, got ${res.dShock}`,
      );
      assert.equal(
        res.wallBreaks.length,
        1,
        `${arm.label}: must emit exactly 1 wall break event`,
      );
      assert.equal(res.wallBreaks[0].tick, res.heavyImpact!.tick);
      assert(wallDist(res.wallBreaks[0]) < 1e-7);
      assert.equal(g.journey.flags.includes(LATCH), true);
      assert(g.saveRevision > revBefore);
      assert.equal(
        g.journey.crystals,
        crystalsBefore,
        'breaking shortcut wall does not grant crystals',
      );

      // Bridge over water is now physically walkable
      assert.equal(walkable('purple-bell', BRIDGE_WATER_KNEE, 0.32, g.journey.flags), true);
      route(g, BRIDGE_WATER_KNEE, 0.08);
      assert(len(g.state.hero, BRIDGE_WATER_KNEE) <= 0.1);

      // Persistence check: export diary -> cold load preserves purple-wall-open & walkable bridge
      const saved = g.diary();
      assert.equal(reloaded.load(saved), true);
      reloaded.start();
      wait(reloaded, 2);
      assert.equal(reloaded.journey.flags.includes(LATCH), true);
      assert.equal(
        walkable('purple-bell', BRIDGE_WATER_KNEE, 0.32, reloaded.journey.flags),
        true,
      );
      assert.equal(
        reloaded.state.events.some((e) => e.targetId === FOLD_WALL_ID),
        false,
        'cold reload must not replay transient break event',
      );
      t.diagnostic(
        JSON.stringify({
          case: arm.label,
          dHeroRelease: +res.dHeroRelease.toFixed(3),
          dShock: +res.dShock!.toFixed(3),
          breakContact: [
            +res.wallBreaks[0].x.toFixed(3),
            +res.wallBreaks[0].z.toFixed(3),
          ],
        }),
      );
    } finally {
      reloaded.dispose();
      g.dispose();
    }
  }
});

test('foldTouch remains plain surface geometry even if the query carries a facing angle and 2.05m radius',()=>{
 const q={...toWorld(-(HW+.95),-.01),yaw:Math.PI/4};
 assert.deepEqual(foldTouch(SITE,q,2.05),foldTouch(SITE,{x:q.x,z:q.z},2.05));
 assert(foldTouch(SITE,q,2.05));
});

test('real key and thumb releases use pre-move feet at .599/.601m, with honest wall guide and 13th-tick cancel',t=>{
 const trials=[
  {d:.599,move:0,kind:'key',opens:true},
  {d:.601,move:0,kind:'key',opens:false},
  {d:.599,move:-.9,kind:'touch',opens:true},
  {d:.601,move:.9,kind:'touch',opens:false},
  {d:.599,move:0,kind:'touch',opens:false,cancel:true},
 ] as const;
 for(const q of trials){
  const g=spawnNearFoldWall(),{state:s,journey:j}=g,h=s.hero;
  const w=new EventTarget(), names=['window','HTMLInputElement','HTMLTextAreaElement','HTMLButtonElement'];
  const descriptors=names.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  names.forEach((key,index)=>Object.defineProperty(globalThis,key,{configurable:true,writable:true,value:index===0?w:class{}}));
  const controls=new Controls(()=>s.playing&&!s.paused,()=>{},()=>{assert.fail('unexpected menu');});
  const pointers=new PointerSlots(controls,()=>g.cancelAttackContactIntent());
  const move=(x:number)=>{
   if(!pointers.wasStick(1))assert(pointers.startStick(1));
   assert(pointers.moveStick(1,COS*x,-SIN*x));
  };
  const sample=()=>({tick:s.tick,x:h.x,z:h.z,d:wallDist(h)});
  const step=()=>{
   g.step(controls.frame());assert(h.grounded);
   assert(walkable('purple-bell',h,.29,j.flags));assert(!j.transition);
   return sample();
  };
  const key=(type:string,code:string)=>{
   const e=Object.assign(new Event(type,{cancelable:true}),{code,repeat:false});
   w.dispatchEvent(e);if(type==='keydown')assert(e.defaultPrevented);
  };
  const cold=new CampaignGame('low');
  try{
   route(g,toWorld(-(HW+.75),-.01),.009);
   for(let t=0;t<8;t++)step();
   if(q.kind==='key')key('keydown','KeyJ');else assert(pointers.startButton(2,'attack','touch'));
   for(let t=0;t<23;t++)step();
   assert(g.chargeStatus?.ready);
   assert(!activeFoldGuide(s,SITE));
   for(let n=0;n<360&&wallDist(h)>q.d+.000015;n++){
    const delta=wallDist(h)-q.d;
    // Slow authentic charge stride, not a spawn or actor adjustment.
    const mag=Math.min(.19,Math.max(.072,(delta>.00175&&delta<.003?delta-.00084:delta)/(3.08*.18/60)));
    move(mag);step();
   }
   const release=sample(),aim=s.chargeAim;
   assert(Math.abs(release.d-q.d)<.00047,JSON.stringify(release));
   assert(aim&&wallDist(aim)<.15&&foldTouch(SITE,aim,aim.radius));
   assert.equal(!!activeFoldGuide(s,SITE),q.d<.6);
   assert(!j.flags.includes(LATCH));
   const revision=g.saveRevision,crystals=j.crystals;
   if(q.move)move(q.move);else assert(pointers.end(1));
   if(q.kind==='key')key('keyup','KeyJ');else assert(pointers.end(2));
   const after=step();
   const start=s.events.findLast(e=>e.kind==='heavy-start');
   assert(start?.foldWallRelease);
   assert.deepEqual(start.foldWallRelease.foot,{x:release.x,z:release.z});
   assert.equal(start.foldWallRelease.actionId,h.actionId);
   assert.equal(start.foldWallRelease.impactAt,start.tick+13);
   if(q.move)assert.equal(after.d<.6,q.move>0);
   assert.equal(!!activeFoldGuide(s,SITE),q.d<.6,'newly measured foot cannot alter committed guide');
   while(s.tick<start.tick+12)step();
   assert.equal(!!activeFoldGuide(s,SITE),q.d<.6);
   assert(!j.flags.includes(LATCH));
   if('cancel' in q)key('keydown','KeyK'); // The real K is legal exactly on the scheduled 13th step.
   const impactFoot=step();
   if('cancel' in q){key('keyup','KeyK');assert.equal(h.phase,'dodge');}
   assert.equal(impactFoot.tick,start.tick+13);
   assert(!activeFoldGuide(s,SITE),'no retained bright fibre after miss, impact or cancelled action');
   const impact=s.events.findLast(e=>e.kind==='heavy-impact');
   if('cancel' in q)assert.equal(impact,undefined);
   else {assert(impact);assert.equal(impact.tick,start.tick+13);assert(len(aim,impact)<1e-7);assert.equal(impact.radius,2.05);}
   const breaks=s.events.filter(e=>e.kind==='break'&&e.targetId===FOLD_WALL_ID);
   assert.equal(breaks.length,Number(q.opens));
   if(q.opens){assert.equal(breaks[0].tick,impact?.tick);assert(wallDist(breaks[0])<1e-7);}
   assert.equal(j.flags.includes(LATCH),q.opens);
   assert.equal(walkable('purple-bell',BRIDGE_WATER_KNEE,.32,j.flags),q.opens);
   assert.equal(g.saveRevision,revision+Number(q.opens));assert.equal(j.crystals,crystals);
   assert(cold.load(g.diary()));cold.start();
   assert.equal(cold.journey.flags.includes(LATCH),q.opens);
   assert(!cold.state.events.some(e=>e.targetId===FOLD_WALL_ID));
   t.diagnostic(JSON.stringify({kind:q.kind,foot:release.d,after:after.d,impactFoot:impactFoot.d,
    truthfulGuide:q.d<.6,sourceShapeTouch:wallDist(aim),start:start.tick,impact:impact?.tick,
    cancelled:'cancel' in q,opens:q.opens}));
  }finally{
   pointers.clear();controls.dispose();g.dispose();cold.dispose();
   names.forEach((k,i)=>{const prior=descriptors[i];if(prior)Object.defineProperty(globalThis,k,prior);else Reflect.deleteProperty(globalThis,k);});
  }
 }
});
