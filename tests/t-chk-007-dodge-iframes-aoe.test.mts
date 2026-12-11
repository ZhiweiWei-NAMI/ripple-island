import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {heroDodgeInvulnerable,RULE,WORLD,type Frame,type Pawn} from '../src/game/contract.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {pawn} from '../src/game/simulation.ts';
import {
 createDodgeIframeInk,
 DODGE_IFRAME_COLORS,
 dodgeIframeVisual,
} from '../src/fx/dodge-iframe-ink.ts';
import type {SkillInk} from '../src/fx/skill-ink.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();

const slamBook = JSON.parse(
 readFileSync(new URL('./fixtures/ordinary-combo-replays.json', import.meta.url), 'utf8'),
).back.book;

interface DrawCall {
 kind: 'tri' | 'quad';
 color: string;
 alpha: number;
}

function makeRecorder() {
 const calls: DrawCall[] = [];
 const ink: SkillInk = {
  tri(_a, _b, _c, col, opacity, ba = opacity, ca = opacity) {
   if (Math.max(opacity, ba, ca) < 0.007) return;
   calls.push({kind: 'tri', color: col, alpha: opacity});
  },
  quad(_a, _b, _c, _d, col, alpha, end = alpha) {
   if (Math.max(alpha, end) < 0.007) return;
   calls.push({kind: 'quad', color: col, alpha});
  },
 };
 return {ink, calls, reset() { calls.length = 0; }};
}

/** Run the real CampaignGame moss-hopper arena red-circle slam encounter.
 * `dodgeBeforeImpact` specifies how many ticks before RULE.slamImpact to press Dodge
 * (null = stand inside red circle without dodging). */
function runBossSlamTrial(dodgeBeforeImpact: number | null) {
 const game = new CampaignGame('low');
 try {
  assert.ok(game.load(slamBook));
  game.start();
  button(game, 'interact');
  const s = game.state;
  assert.equal(s.boss?.id, 'moss-hopper');

  let enteredSlamActive = false;
  let slamImpactTick = -1;
  let hpBefore = s.hero.hp;
  let phaseAtImpact = '';
  let phaseTAtImpact = -1;
  let invulnAtImpact = false;
  let distAtImpact = Infinity;
  let slamRadius = 0;
  let slamEvents: string[] = [];
  let dodgeTriggeredAt = -1;

  for (let i = 0; i < 240; i++) {
   const b = s.boss!;
   const h = s.hero;
   const c = s.cue;
   const edges = new Set<Frame['edges'] extends Set<infer K> ? K : never>();
   let mx = 0;
   let mz = 0;
   let rollInPlace = false;

   if (c?.kind === 'slam') {
    const dx = c.target.x - h.x;
    const dz = c.target.z - h.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.2 && h.phase !== 'dodge') {
     mx = dx / d;
     mz = dz / d;
    }
    if (b.phase === 'active') {
     enteredSlamActive = true;
     const ticksLeft = RULE.slamImpact - b.phaseT;
     if (dodgeBeforeImpact !== null && dodgeTriggeredAt < 0 && ticksLeft === dodgeBeforeImpact) {
      edges.add('dodge');
      dodgeTriggeredAt = s.tick;
     }
     if (dodgeBeforeImpact !== null && (h.phase === 'dodge' || edges.has('dodge'))) {
      rollInPlace = true;
     }
    }
   } else if (i < 95) {
    mx = 1;
   }

   const prevEventCount = s.events.length;
   const hpPrev = h.hp;
   game.step(input({x: mx, z: mz, run: !c, edges, rollInPlace}));

   const newEvents = s.events.slice(prevEventCount);
   const slamEvt = newEvents.find(e => e.kind === 'slam');
   if (slamEvt) {
    slamImpactTick = s.tick;
    hpBefore = hpPrev;
    phaseAtImpact = h.phase;
    phaseTAtImpact = h.phaseT;
    invulnAtImpact = heroDodgeInvulnerable(h);
    slamRadius = s.cue?.radius ?? RULE.slamRadius;
    distAtImpact = Math.hypot(h.x - slamEvt.x, h.z - slamEvt.z);
    slamEvents = newEvents.map(e => e.kind);
    break;
   }
  }

  return {
   enteredSlamActive,
   slamImpactTick,
   hpBefore,
   hpAfter: s.hero.hp,
   phaseAtImpact,
   phaseTAtImpact,
   invulnAtImpact,
   distAtImpact,
   slamRadius,
   slamEvents,
   dodgeTriggeredAt,
  };
 } finally {
  game.dispose();
 }
}

test('T-CHK-007 positive 1: rolling into a red-circle boss slam during i-frames (tick 0 instant & mid-window) takes 0 damage and 0 hurt stun', () => {
 // Case A: Instantaneous i-frame on tick 0 (pressing dodge on the exact slam impact tick)
 const instant = runBossSlamTrial(1);
 assert.equal(instant.enteredSlamActive, true, 'boss must execute red-circle slam');
 assert.ok(instant.slamImpactTick > 0, 'slam impact must occur');
 assert.ok(
  instant.distAtImpact <= instant.slamRadius + WORLD.metrics.heroRadius,
  `hero must be inside red-circle slam footprint (${instant.distAtImpact.toFixed(2)} <= ${(instant.slamRadius + WORLD.metrics.heroRadius).toFixed(2)})`,
 );
 assert.equal(instant.phaseAtImpact, 'dodge');
 assert.equal(instant.phaseTAtImpact, 0, 'dodge pressed on impact tick must be at phaseT=0');
 assert.equal(instant.invulnAtImpact, true, 'i-frames must activate immediately at phaseT=0');
 assert.equal(instant.hpAfter, instant.hpBefore, 'hero must take strictly 0 damage on instant roll into slam');
 assert.ok(instant.slamEvents.includes('whiff'), 'i-framed slam must emit whiff instead of hurt');
 assert.ok(!instant.slamEvents.includes('hurt'), 'i-framed slam must not emit hurt event');

 // Case B: Mid-window i-frame (pressing dodge 6 ticks before slam impact)
 const mid = runBossSlamTrial(7);
 assert.ok(mid.slamImpactTick > 0);
 assert.ok(mid.distAtImpact <= mid.slamRadius + WORLD.metrics.heroRadius);
 assert.equal(mid.phaseAtImpact, 'dodge');
 assert.ok(mid.phaseTAtImpact >= RULE.iframeFirst && mid.phaseTAtImpact <= RULE.iframeLast);
 assert.equal(mid.invulnAtImpact, true);
 assert.equal(mid.hpAfter, mid.hpBefore, 'hero must take strictly 0 damage mid-i-frame in red-circle slam');
 assert.ok(mid.slamEvents.includes('whiff'));
 assert.ok(!mid.slamEvents.includes('hurt'));
});

test('T-CHK-007 positive 2: i-frame window [0, 12] has exact boundaries and emits clear translucent afterimage visual strictly while invulnerable', () => {
 assert.equal(RULE.iframeFirst, 0, 'dodge i-frames must activate immediately on tick 0');
 assert.equal(RULE.iframeLast, 12, 'dodge i-frames must span a stable 13-tick window [0..12]');
 assert.equal(RULE.dodge, 20, 'T-CHK-008 dodge total duration must remain untouched');

 const fx = createDodgeIframeInk();
 const rec = makeRecorder();
 const eye = {x: 0, y: 0.55, z: 0.83};
 const h: Pawn = pawn({x: 0, z: 0}, 60, 0);
 h.phase = 'dodge';

 // Every tick inside [iframeFirst, iframeLast] is invulnerable and draws translucent afterimage + rim
 for (let t = RULE.iframeFirst; t <= RULE.iframeLast; t++) {
  h.phaseT = t;
  assert.equal(heroDodgeInvulnerable(h), true, `tick ${t} must be invulnerable`);
  const vis = dodgeIframeVisual(h, false);
  assert.equal(vis.active, true, `visual must be active at tick ${t}`);
  assert.ok(vis.opacity > 0.3, `visual opacity must be clearly visible at tick ${t}, got ${vis.opacity}`);
  rec.reset();
  fx.draw(rec.ink, h, eye, false);
  assert.ok(rec.calls.some(c => c.color === DODGE_IFRAME_COLORS.ghostBody), `afterimage body missing at tick ${t}`);
  assert.ok(rec.calls.some(c => c.color === DODGE_IFRAME_COLORS.ghostRim), `slip rim missing at tick ${t}`);
 }

 // Reduced-motion (calm = true) keeps clear single afterimage without flicker
 h.phaseT = 4;
 const calmVis = dodgeIframeVisual(h, true);
 assert.equal(calmVis.active, true);
 assert.ok(calmVis.opacity >= 0.5);
 rec.reset();
 fx.draw(rec.ink, h, eye, true);
 assert.ok(rec.calls.length > 0);

 // Post-i-frame recovery ticks [13..19]: strictly vulnerable and 0 visual primitives
 for (let t = RULE.iframeLast + 1; t < RULE.dodge; t++) {
  h.phaseT = t;
  assert.equal(heroDodgeInvulnerable(h), false, `tick ${t} after iframeLast must be vulnerable`);
  const vis = dodgeIframeVisual(h, false);
  assert.equal(vis.active, false);
  assert.equal(vis.opacity, 0);
  rec.reset();
  fx.draw(rec.ink, h, eye, false);
  assert.equal(rec.calls.length, 0, `no i-frame afterimage may remain at vulnerable tick ${t}`);
 }

 // Non-dodge or dead hero never invulnerable or drawn
 h.phase = 'idle';
 h.phaseT = 0;
 assert.equal(heroDodgeInvulnerable(h), false);
 rec.reset();
 fx.draw(rec.ink, h, eye, false);
 assert.equal(rec.calls.length, 0);

 h.phase = 'dodge';
 h.phaseT = 2;
 h.hp = 0;
 assert.equal(heroDodgeInvulnerable(h), false);
 rec.reset();
 fx.draw(rec.ink, h, eye, false);
 assert.equal(rec.calls.length, 0);

 // FieldFX wires dodgeIframe into the unlit ink pass
 const fxSrc = readFileSync(new URL('../src/fx/FieldFX.tsx', import.meta.url), 'utf8');
 assert.match(fxSrc, /dodgeIframe\.draw\(ink,p,axes\.N,!!calm\?\.matches\)/);
});

test('T-CHK-007 negative guard: staying inside red-circle slam after i-frames expire (or without dodging) takes normal damage', () => {
 // Case A: Dodged too early -> at slam impact hero is in vulnerable tail (phaseT > iframeLast) inside red circle
 const tooEarly = runBossSlamTrial(16);
 assert.ok(tooEarly.slamImpactTick > 0);
 assert.ok(tooEarly.distAtImpact <= tooEarly.slamRadius + WORLD.metrics.heroRadius);
 assert.equal(tooEarly.invulnAtImpact, false, 'post-iframe hero must not be permanently invulnerable');
 assert.ok(tooEarly.hpAfter < tooEarly.hpBefore, `expected real slam damage after i-frames expire, hp ${tooEarly.hpBefore} -> ${tooEarly.hpAfter}`);
 assert.equal(tooEarly.phaseAtImpact, 'hurt', 'vulnerable hero hit by slam must enter hurt phase');
 assert.ok(tooEarly.slamEvents.includes('hurt'), 'vulnerable hero hit by slam must emit hurt event');

 // Case B: Standing inside red circle without dodging takes normal slam damage
 const noDodge = runBossSlamTrial(null);
 assert.ok(noDodge.slamImpactTick > 0);
 assert.ok(noDodge.distAtImpact <= noDodge.slamRadius + WORLD.metrics.heroRadius);
 assert.ok(noDodge.hpAfter < noDodge.hpBefore, 'standing in red-circle slam without dodging must take damage');
 assert.equal(noDodge.phaseAtImpact, 'hurt');
 assert.ok(noDodge.slamEvents.includes('hurt'));
});
