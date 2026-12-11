import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {RULE,type Feedback,type GameState,type Pawn} from '../src/game/contract.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {pawn} from '../src/game/simulation.ts';
import {ARCHIPELAGO} from '../src/islands/world.ts';
import {duskInlay} from '../src/scene/daylight-palette.ts';
import {
 createTideInk,
 isTideDarkDungeon,
 TIDE_EDGE_LIGHT,
 TIDE_OPEN_PULSE_TICKS,
 TIDE_RIM_COLORS,
 tidePrismRimProfile,
 tideReady,
} from '../src/fx/tide-ink.ts';
import type {SkillInk} from '../src/fx/skill-ink.ts';
import {input} from './route-tools.ts';

await readyPhysics();

interface DrawCall {
 kind: 'tri' | 'quad';
 color: string;
 alpha: number;
 endAlpha: number;
}

function makeRecorder() {
 const calls: DrawCall[] = [];
 const ink: SkillInk = {
  tri(_a, _b, _c, col, opacity, ba = opacity, ca = opacity) {
   if (Math.max(opacity, ba, ca) < 0.007) return;
   calls.push({kind: 'tri', color: col, alpha: opacity, endAlpha: Math.max(ba, ca)});
  },
  quad(_a, _b, _c, _d, col, alpha, end = alpha) {
   if (Math.max(alpha, end) < 0.007) return;
   calls.push({kind: 'quad', color: col, alpha, endAlpha: end});
  },
 };
 return {ink, calls, reset() { calls.length = 0; }};
}

function relativeLuminance(hex: string): number {
 const n = parseInt(hex.slice(1), 16);
 const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
 });
 return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function contrastRatio(a: string, b: string): number {
 const l1 = relativeLuminance(a);
 const l2 = relativeLuminance(b);
 return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('T-CHK-016 positive 1: opening guard emits crisp prism rim reflection & flash pulse, then settles to stable high-contrast rim', () => {
 const tide = createTideInk();
 const rec = makeRecorder();
 const eye = {x: 0, y: 0.55, z: 0.83};
 const hero: Pawn = pawn({x: 0, z: 0}, 60, 0);
 hero.phase = 'guard';
 hero.stamina = 80;

 // Opening tick (phaseT = 0): full pulse + moon-white outer prism rim + prism-gold flash glints
 hero.phaseT = 0;
 const p0 = tidePrismRimProfile(0, 0.4, false, false);
 assert.equal(p0.openPulse, 1);
 assert.equal(p0.rimColor, TIDE_RIM_COLORS.moonWhite);
 assert.equal(p0.sheenColor, TIDE_RIM_COLORS.prismGold);
 assert.ok(p0.outerRimAlpha >= 0.76, `expected crisp opening rim alpha >= 0.76, got ${p0.outerRimAlpha}`);

 tide.shield(rec.ink, hero, eye, false, null, 100, false);
 const openingRimQuads = rec.calls.filter(c => c.kind === 'quad' && c.color === TIDE_RIM_COLORS.moonWhite);
 const openingGlints = rec.calls.filter(c => c.kind === 'tri' && c.color === TIDE_RIM_COLORS.prismGold);
 assert.equal(openingRimQuads.length, 10, 'all 10 prism edges should emit a crisp outer rim quad on opening');
 assert.ok(openingGlints.length >= 5, `expected opening prism flash glints >= 5, got ${openingGlints.length}`);
 const openingRimPeak = Math.max(...openingRimQuads.map(c => c.alpha));

 // Monotonic pulse decay across TIDE_OPEN_PULSE_TICKS
 let prevPulse = p0.openPulse;
 for (let t = 1; t <= TIDE_OPEN_PULSE_TICKS; t++) {
  const prof = tidePrismRimProfile(t, 0.4, false, false);
  assert.ok(prof.openPulse <= prevPulse, `openPulse must decay monotonically at tick ${t}`);
  prevPulse = prof.openPulse;
 }
 assert.equal(prevPulse, 0, 'openPulse must settle cleanly to 0 at TIDE_OPEN_PULSE_TICKS');

 // Held steady state (phaseT = 14, after parry window and opening pulse)
 rec.reset();
 hero.phaseT = 14;
 tide.shield(rec.ink, hero, eye, false, null, 100, false);
 const steadyRimQuads = rec.calls.filter(
  c => c.kind === 'quad' && (c.color === TIDE_RIM_COLORS.moonWhite || c.color === TIDE_RIM_COLORS.prismCyan),
 );
 assert.equal(steadyRimQuads.length, 10, 'held shield must maintain all 10 steady prism rim edges');
 const steadyRimPeak = Math.max(...steadyRimQuads.map(c => c.alpha));
 assert.ok(openingRimPeak > steadyRimPeak, `opening rim peak (${openingRimPeak}) should exceed steady rim (${steadyRimPeak})`);
 assert.ok(steadyRimPeak >= 0.54, `steady rim alpha (${steadyRimPeak}) must remain clearly legible`);

 // Reduced-motion (calm = true) skips animated pulse while keeping crisp steady rim
 const calmProfile = tidePrismRimProfile(0, 0.5, false, true);
 assert.equal(calmProfile.openPulse, 0);
 assert.ok(calmProfile.outerRimAlpha >= 0.58);
});

test('T-CHK-016 positive 2: dark purple-bell dungeon & bell-hall elevate self-lit prism rim contrast independently of sunlight', () => {
 const purpleBell = ARCHIPELAGO['purple-bell'];
 const vestibule = purpleBell.rooms.find(r => r.id === 'vestibule')!;
 const echoWing = purpleBell.rooms.find(r => r.id === 'echo-wing')!;
 const stairs = purpleBell.rooms.find(r => r.id === 'stairs')!;
 const morningGrove = ARCHIPELAGO['morning-moss'].rooms.find(r => r.id === 'grove')!;

 const mkState = (island: NonNullable<GameState['journey']>['island'], region: 'land' | 'arena' | 'sea', x: number, z: number) => ({
  journey: {island, region} as NonNullable<GameState['journey']>,
  hero: {...pawn({x, z}, 60, 0)},
 });

 // Dungeon indoor rooms & bell-hall boss arena are dark dungeon environments
 assert.equal(isTideDarkDungeon(mkState('purple-bell', 'land', vestibule.at.x, vestibule.at.z)), true);
 assert.equal(isTideDarkDungeon(mkState('purple-bell', 'land', echoWing.at.x, echoWing.at.z)), true);
 assert.equal(isTideDarkDungeon(mkState('purple-bell', 'arena', 0, 0)), true);

 // Outdoor areas on purple-bell and other islands are not dark dungeons
 assert.equal(isTideDarkDungeon(mkState('purple-bell', 'land', stairs.at.x, stairs.at.z)), false);
 assert.equal(isTideDarkDungeon(mkState('morning-moss', 'land', morningGrove.at.x, morningGrove.at.z)), false);
 assert.equal(isTideDarkDungeon(mkState('moon-shell', 'arena', 0, 0)), false);

 // Dark dungeon boosts self-lit Fresnel floor and steady outer rim alpha with moon-white highlights
 for (const optical of [0, 0.35, 0.8, 1]) {
  const outdoor = tidePrismRimProfile(15, optical, false, false);
  const dungeon = tidePrismRimProfile(15, optical, true, false);
  assert.ok(dungeon.fresnel > outdoor.fresnel, `dungeon fresnel should exceed outdoor at optical=${optical}`);
  assert.ok(dungeon.outerRimAlpha > outdoor.outerRimAlpha, `dungeon outerRimAlpha should exceed outdoor at optical=${optical}`);
  assert.equal(dungeon.rimColor, TIDE_RIM_COLORS.moonWhite);
  assert.ok(dungeon.outerRimAlpha >= 0.74);
 }

 // High luminance contrast ratio between self-lit moon-white rim and dark purple dungeon floor
 const ratio = contrastRatio(TIDE_RIM_COLORS.moonWhite, duskInlay.paper);
 assert.ok(ratio >= 4.5, `expected dark-dungeon rim contrast >= 4.5:1, got ${ratio.toFixed(2)}:1`);

 // Verify rendered vertex stream in dark dungeon emits elevated rim alpha via unlit MeshBasicMaterial (toneMapped: false)
 const tide = createTideInk();
 const recOut = makeRecorder();
 const recDark = makeRecorder();
 const eye = {x: 0, y: 0.55, z: 0.83};
 const hero: Pawn = pawn({x: 0, z: 0}, 60, 0);
 hero.phase = 'guard';
 hero.phaseT = 15;
 hero.stamina = 70;
 tide.shield(recOut.ink, hero, eye, false, null, 100, false);
 tide.shield(recDark.ink, hero, eye, false, null, 100, true);
 const avgOut = recOut.calls
  .filter(c => c.kind === 'quad' && (c.color === TIDE_RIM_COLORS.moonWhite || c.color === TIDE_RIM_COLORS.prismCyan))
  .reduce((s, c) => s + c.alpha, 0) / 10;
 const avgDark = recDark.calls
  .filter(c => c.kind === 'quad' && c.color === TIDE_RIM_COLORS.moonWhite)
  .reduce((s, c) => s + c.alpha, 0) / 10;
 assert.ok(avgDark > avgOut + 0.12, `dark dungeon avg rim alpha (${avgDark.toFixed(3)}) must clearly lift over outdoor (${avgOut.toFixed(3)})`);

 const fxSrc = readFileSync(new URL('../src/fx/FieldFX.tsx', import.meta.url), 'utf8');
 assert.match(fxSrc, /new T\.MeshBasicMaterial\(\{name:'Ink, chalk and mica strips'[\s\S]*?toneMapped:false\}\)/);
 assert.match(fxSrc, /tide\.shield\(ink,p,axes\.N,!!calm\?\.matches,load,age,isTideDarkDungeon\(s\)\)/);
});

test('T-CHK-016 negative guard: releasing guard, exhausting stamina, or hp<=0 immediately emits zero residual prism geometry', () => {
 const tide = createTideInk();
 const rec = makeRecorder();
 const eye = {x: 0, y: 0.55, z: 0.83};

 // 1. Real CampaignGame simulation: hold guard -> release guard on exact frame
 const g = new CampaignGame('low');
 try {
  g.start();
  g.journey.skills.push('tide');
  // Start guard
  g.step(input({heldGuard: true, edges: new Set(['guard'])}));
  assert.equal(g.state.hero.phase, 'guard');
  tide.shield(rec.ink, g.state.hero, eye, false, null, 100, true);
  assert.ok(rec.calls.length > 0, 'shield must render while guarding with tide');

  // Release guard: exact next tick exits guard and emits 0 shield primitives
  g.step(input());
  assert.notEqual(g.state.hero.phase, 'guard', 'releasing guard must exit guard phase immediately');
  rec.reset();
  tide.shield(rec.ink, g.state.hero, eye, false, null, 100, true);
  assert.equal(rec.calls.length, 0, 'released guard must leave zero residual prism shell');

  // 2. Real CampaignGame simulation: wait past 15-tick re-press gate, then hold guard until stamina runs out
  for (let w = 0; w < 16; w++) g.step(input());
  g.step(input({heldGuard: true, edges: new Set(['guard'])}));
  assert.equal(g.state.hero.phase, 'guard');
  let exhausted = false;
  for (let i = 0; i < 1000; i++) {
   g.step(input({heldGuard: true}));
   if (g.state.hero.phase !== 'guard') {
    exhausted = true;
    break;
   }
  }
  assert.equal(exhausted, true, 'holding guard until stamina exhaustion must auto-drop guard');
  rec.reset();
  tide.shield(rec.ink, g.state.hero, eye, false, null, 100, true);
  assert.equal(rec.calls.length, 0, 'stamina-exhausted guard must emit zero residual prism shell');
 } finally {
  g.dispose();
 }

 // 3. Defensive guards inside tide.shield for synthetic edge states
 const zeroStamina: Pawn = pawn({x: 0, z: 0}, 60, 0);
 zeroStamina.phase = 'guard';
 zeroStamina.phaseT = 2;
 zeroStamina.stamina = 0;
 rec.reset();
 tide.shield(rec.ink, zeroStamina, eye, false, null, 100, true);
 assert.equal(rec.calls.length, 0, 'stamina <= 0 must never render shield');

 const deadGuard: Pawn = pawn({x: 0, z: 0}, 60, 0);
 deadGuard.phase = 'guard';
 deadGuard.phaseT = 2;
 deadGuard.hp = 0;
 deadGuard.stamina = 50;
 rec.reset();
 tide.shield(rec.ink, deadGuard, eye, false, null, 100, true);
 assert.equal(rec.calls.length, 0, 'hp <= 0 must never render shield');
});

test('T-CHK-016 boundary guard: preserves TIDE_EDGE_LIGHT and T-CHK-017 perfect-parry golden wave behavior', () => {
 assert.equal(TIDE_EDGE_LIGHT, 0.72);
 const h = pawn({x: 0, z: 0}, 60, 0);
 h.phase = 'guard';
 h.phaseT = RULE.parry - 1;
 assert.equal(tideReady(h, true), true);
 assert.equal(tideReady(h, false), false);
 h.phaseT = RULE.parry;
 assert.equal(tideReady(h, true), false);

 const tide = createTideInk();
 const rec = makeRecorder();
 const parryEvt: Feedback = {
  id: 1,
  epoch: 0,
  tick: 10,
  kind: 'tide-parry',
  source: 'hero',
  target: 'boss',
  x: 0,
  y: 0.8,
  z: 0.5,
  nx: 0,
  nz: 1,
 };
 tide.counter(rec.ink, parryEvt, null, 1, false);
 assert.ok(rec.calls.some(c => c.color === '#ffca67' || c.color === '#fff6bd'), 'T-CHK-017 golden parry splash remains intact');
});
