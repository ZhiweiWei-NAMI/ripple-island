import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {moonDrain,moonSluiceProgress} from '../src/game/moon-sluice.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {DT} from '../src/game/simulation.ts';
import {ARCHIPELAGO,moonPassOpen,surfaceAt} from '../src/islands/world.ts';
import {Paper,box} from '../src/scene/paperGeometry.ts';
import {
  MOON_TIDE_CYCLE_TICKS,
  MOON_TIDE_DESIGN_CYCLE_SECONDS,
  MOON_TIDE_EBB_TICKS,
  MOON_TIDE_WARNING_PULSES,
  MOON_TIDE_WARNING_SECONDS,
  MOON_TIDE_WARNING_START_PHASE,
  MOON_TIDE_WARNING_TICKS,
  TIDE_FLOAT_HIGH_Y,
  TIDE_FLOAT_LOW_Y,
  computeTideWarningTicks,
  createTideBandPainter,
  evaluateTideGauge,
  moonTideFloatY,
  moonTideWetFraction,
  tideGauge,
  type ColorSlice,
} from '../src/scene/tideGauge.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();

const earnedBeforeSluice = JSON.parse(
  readFileSync(new URL('./fixtures/earned-moon-before-sluice.json', import.meta.url), 'utf8'),
);

function meanSliceRgb(geometry: T.BufferGeometry, slice: ColorSlice): [number, number, number] {
  const arr = (geometry.getAttribute('color') as T.BufferAttribute).array as Float32Array;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = slice[0]; i < slice[1]; i += 3) {
    r += arr[i];
    g += arr[i + 1];
    b += arr[i + 2];
    n++;
  }
  return n ? [r / n, g / n, b / n] : [0, 0, 0];
}

function makeMockState(tick: number, flags: string[] = []) {
  return {
    tick,
    elapsed: tick * DT,
    epoch: 1,
    events: [] as any[],
    journey: {flags} as any,
  };
}

test('T-CHK-062: physics DT (1/60s) and 220-tick tidal clock calibrate exact final warning window without full-ebb collapse', () => {
  assert.equal(DT, 1 / 60, 'fixed simulation step must be 1/60s (16.667ms, 60Hz)');
  assert.equal(MOON_TIDE_CYCLE_TICKS, 220);
  assert.equal(MOON_TIDE_EBB_TICKS, 118);
  assert.equal(MOON_TIDE_WARNING_SECONDS, 3);
  assert.equal(MOON_TIDE_DESIGN_CYCLE_SECONDS, 11);

  // Live 3:1 compressed 220-tick cycle at 60Hz maps final 3 tide-seconds to exact 60 ticks (phase 58..117)
  assert.equal(MOON_TIDE_WARNING_TICKS, 60);
  assert.equal(MOON_TIDE_WARNING_START_PHASE, 58);

  // Uncompressed tick rates map 3.0 real seconds directly to round(3 / dt) ticks
  assert.equal(computeTideWarningTicks({cycleTicks: 220, ebbTicks: 118, dt: 1 / 20, warningSeconds: 3}), 60);
  assert.equal(computeTideWarningTicks({cycleTicks: 330, ebbTicks: 177, dt: 1 / 30, warningSeconds: 3}), 90);
  assert.equal(computeTideWarningTicks({cycleTicks: 660, ebbTicks: 354, dt: 1 / 60, warningSeconds: 3}), 180);
});

test('T-CHK-062 positive: final ebb countdown window (phase 58..117) pulses warm-gold/amber on scale ticks, float marker, and gatepost bands', () => {
  const gauge = tideGauge();
  const floatMesh = new T.Object3D();
  const postSlice: ColorSlice = [0, gauge.postFloatCount];

  // Build a gatepost collar band matching MoonTideBridge.tsx
  const bridgePaper = new Paper();
  box(bridgePaper, 0, 0, 0, 0.15, 0.92, 0.16, '#716352', '#aa9470');
  const bandStart = bridgePaper.c.length;
  box(bridgePaper, 0, 0.68, 0.02, 0.168, 0.069, 0.17, '#81948a', '#c4b994');
  const bandSlice: ColorSlice = [bandStart, bridgePaper.c.length];
  const bridgeGeom = bridgePaper.geom();
  const paintBridge = createTideBandPainter(bridgeGeom, [bandSlice]);

  // Capture calm early-ebb baseline at phase 30
  gauge.present(makeMockState(30), floatMesh, false);
  paintBridge(makeMockState(30), false);
  const basePost = meanSliceRgb(gauge.stave, postSlice);
  const baseTicks = gauge.tickSlices.map(s => meanSliceRgb(gauge.stave, s));
  const baseTopBar = meanSliceRgb(gauge.float, gauge.topBarSlice);
  const baseBridgeBand = meanSliceRgb(bridgeGeom, bandSlice);

  const pulses: number[] = [];
  const lowTickReds: number[] = [];
  let peakCount = 0;

  for (let phase = MOON_TIDE_WARNING_START_PHASE; phase < MOON_TIDE_EBB_TICKS; phase++) {
    const st = makeMockState(phase);
    const ev = gauge.present(st, floatMesh, false);
    const bev = paintBridge(st, false);
    assert.equal(ev.mode, 'ebb-warning', `phase ${phase} must be in ebb-warning`);
    assert.equal(bev.mode, 'ebb-warning');
    assert.equal(ev.warningActive, true);
    assert.equal(ev.remainingEbbTicks, MOON_TIDE_EBB_TICKS - phase);
    assert.ok(ev.remainingTideSeconds > 0 && ev.remainingTideSeconds <= 3.0 + 1e-9);
    assert.ok(ev.blinkPulse >= 0.22 && ev.blinkPulse <= 1.0001);
    assert.equal(floatMesh.position.y, moonTideFloatY(moonTideWetFraction(phase, 0)));

    pulses.push(ev.blinkPulse);
    lowTickReds.push(meanSliceRgb(gauge.stave, gauge.tickSlices[0])[0]);

    // Wooden post itself must never flash
    assert.deepEqual(meanSliceRgb(gauge.stave, postSlice), basePost);
  }

  for (let i = 1; i < pulses.length - 1; i++) {
    if (pulses[i] >= pulses[i - 1] && pulses[i] > pulses[i + 1] && pulses[i] > 0.95) {
      peakCount++;
    }
  }
  assert.equal(peakCount, MOON_TIDE_WARNING_PULSES, 'must emit 3 distinct countdown pulses across the 60-tick window');
  assert.ok(Math.max(...pulses) - Math.min(...pulses) > 0.72, 'pulse modulation depth must be clearly visible');
  assert.ok(Math.max(...lowTickReds) - Math.min(...lowTickReds) > 0.35, 'vertex RGB red channel must visibly oscillate');

  // Inspect peak frame (phase 67 = midpoint of first 20-tick pulse)
  gauge.present(makeMockState(67), floatMesh, false);
  paintBridge(makeMockState(67), false);
  for (let k = 0; k < gauge.tickSlices.length; k++) {
    const peakRgb = meanSliceRgb(gauge.stave, gauge.tickSlices[k]);
    const calmRgb = baseTicks[k];
    const peakWarmth = (peakRgb[0] + peakRgb[1]) * 0.5 - peakRgb[2];
    const calmWarmth = (calmRgb[0] + calmRgb[1]) * 0.5 - calmRgb[2];
    assert.ok(peakRgb[0] > calmRgb[0] + 0.35, `tick ${k} red channel must brighten strongly at warning peak`);
    assert.ok(peakWarmth > calmWarmth + 0.55, `tick ${k} must shift unmistakably toward warm gold/amber`);
  }
  const peakTopBar = meanSliceRgb(gauge.float, gauge.topBarSlice);
  const peakBridgeBand = meanSliceRgb(bridgeGeom, bandSlice);
  assert.ok(peakTopBar[0] > baseTopBar[0] + 0.35 && peakTopBar[2] < baseTopBar[2] - 0.25);
  assert.ok(peakBridgeBand[0] > baseBridgeBand[0] + 0.55 && peakBridgeBand[2] < baseBridgeBand[2]);

  gauge.stave.dispose();
  gauge.float.dispose();
  bridgeGeom.dispose();
});

test('T-CHK-062 accessibility: prefers-reduced-motion retains steady high-contrast warm-amber warning without flashing', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  Object.defineProperty(globalThis, 'matchMedia', {
    value: (query: string) => ({matches: query.includes('prefers-reduced-motion')}),
    configurable: true,
  });

  try {
    const gauge = tideGauge();
    const floatMesh = new T.Object3D();

    gauge.present(makeMockState(30), floatMesh, false);
    const calmLowTick = meanSliceRgb(gauge.stave, gauge.tickSlices[0]);

    let firstWarnTick: [number, number, number] | null = null;
    for (let phase = MOON_TIDE_WARNING_START_PHASE; phase < MOON_TIDE_EBB_TICKS; phase++) {
      const ev = gauge.present(makeMockState(phase), floatMesh);
      assert.equal(ev.reducedMotion, true);
      assert.equal(ev.mode, 'ebb-warning');
      assert.equal(ev.warningActive, true);
      assert.equal(ev.blinkPulse, 1);

      const rgb = meanSliceRgb(gauge.stave, gauge.tickSlices[0]);
      if (!firstWarnTick) {
        firstWarnTick = rgb;
        assert.ok(rgb[0] > calmLowTick[0] + 0.25, 'reduced-motion warning must stay clearly highlighted in warm amber');
        assert.ok(rgb[2] < calmLowTick[2] - 0.20, 'reduced-motion warning must shift blue channel down for amber contrast');
      } else {
        assert.deepEqual(rgb, firstWarnTick, 'reduced-motion warning color must remain completely steady without oscillation');
      }
    }

    gauge.stave.dispose();
    gauge.float.dispose();
  } finally {
    if (previous) Object.defineProperty(globalThis, 'matchMedia', previous);
    else Reflect.deleteProperty(globalThis, 'matchMedia');
  }
});

test('T-CHK-062 negative guards: calm early ebb (0..57) never blinks and high tide (118..219) shows high-water state without ebb alarm', () => {
  const gauge = tideGauge();
  const floatMesh = new T.Object3D();

  // 1. Early safe ebb (0..57 across multiple 220-tick cycles): zero blink, invariant vertex colors
  gauge.present(makeMockState(0), floatMesh, false);
  const safeSnapshot = gauge.tickSlices.map(s => meanSliceRgb(gauge.stave, s));

  for (const cycleOffset of [0, 220, 660]) {
    for (let phase = 0; phase < MOON_TIDE_WARNING_START_PHASE; phase++) {
      const ev = gauge.present(makeMockState(cycleOffset + phase), floatMesh, false);
      assert.equal(ev.mode, 'ebb-safe', `tick ${cycleOffset + phase} (phase ${phase}) must stay ebb-safe`);
      assert.equal(ev.warningActive, false);
      assert.equal(ev.blinkPulse, 0);
      if (phase >= 22) {
        assert.ok(Math.abs(floatMesh.position.y - TIDE_FLOAT_LOW_Y) < 1e-6);
      }
      const current = gauge.tickSlices.map(s => meanSliceRgb(gauge.stave, s));
      assert.deepEqual(current, safeSnapshot, `early ebb phase ${phase} must never flicker`);
    }
  }

  // 2. High tide (118..219): high-water indicator state, zero ebb countdown blink
  for (let phase = MOON_TIDE_EBB_TICKS; phase < MOON_TIDE_CYCLE_TICKS; phase++) {
    const ev = gauge.present(makeMockState(phase), floatMesh, false);
    assert.equal(ev.mode, 'high-tide', `phase ${phase} must be high-tide`);
    assert.equal(ev.warningActive, false);
    assert.equal(ev.blinkPulse, 0);
  }

  // Mid-high-tide (phase 160): float sits at high mark (0.540) and top scale bar shows cool wet seafoam (not warm amber)
  gauge.present(makeMockState(160), floatMesh, false);
  assert.ok(Math.abs(floatMesh.position.y - TIDE_FLOAT_HIGH_Y) < 1e-6);
  const highTopTick = meanSliceRgb(gauge.stave, gauge.tickSlices[2]);
  assert.ok(highTopTick[2] > safeSnapshot[2][2], 'high-tide top mark shifts cool cyan/seafoam rather than warm amber');

  gauge.stave.dispose();
  gauge.float.dispose();
});

test('T-CHK-062 live CampaignGame guard: pulling sluice immediately silences warning blink and stays drained across future 220-tick cycles and cold reloads', () => {
  const game = new CampaignGame('low');
  game.start();
  assert.ok(game.load(earnedBeforeSluice));

  const site = ARCHIPELAGO['moon-shell'].sites.find(s => s.kind === 'puzzle')!;
  const gauge = tideGauge();
  const floatMesh = new T.Object3D();

  // Step into the active ebb warning window (phase 72 ∈ [58, 117]) before pulling the sluice
  while (game.state.tick % MOON_TIDE_CYCLE_TICKS !== 72) game.step(input());
  const beforePull = gauge.present(game.state, floatMesh, false);
  assert.equal(beforePull.mode, 'ebb-warning');
  assert.equal(beforePull.warningActive, true);
  assert.ok(beforePull.blinkPulse > 0.22);
  assert.equal(surfaceAt('moon-shell', site, game.journey.flags), 'shallows');

  // Pull the sluice during the warning window (advances to phase 73 with puzzle:moon-shell unlocked)
  button(game, 'interact');
  assert.equal(game.state.tick % MOON_TIDE_CYCLE_TICKS, 73);
  assert.ok(moonPassOpen(game.journey.flags));

  // Immediately on tick age=0 (even though phase 73 is inside 58..117!), warning blink must be silenced
  const onPull = gauge.present(game.state, floatMesh, false);
  assert.equal(onPull.mode, 'drained');
  assert.equal(onPull.warningActive, false);
  assert.equal(onPull.blinkPulse, 0);

  // Step across 260+ ticks covering 74..117 (old warning range), 118..219 (high tide), 0..57, and next cycle's 58..117
  for (let i = 0; i < 260; i++) {
    game.step(input());
    const ev = gauge.present(game.state, floatMesh, false);
    assert.equal(ev.mode, 'drained', `post-sluice frame +${i} (phase ${ev.phase}) must remain drained`);
    assert.equal(ev.warningActive, false);
    assert.equal(ev.blinkPulse, 0);
    assert.equal(surfaceAt('moon-shell', site, game.journey.flags), 'earth');
    if (moonDrain(moonSluiceProgress(game.state)) >= 1) {
      assert.ok(
        Math.abs(floatMesh.position.y - TIDE_FLOAT_LOW_Y) < 1e-6,
        `drained float must rest stably at ${TIDE_FLOAT_LOW_Y} even at phase ${ev.phase}`,
      );
    }
  }

  // Cold-reload exported diary and verify next warning window (58..117) and high tide (118..219) never blink or jump
  const diary = game.diary();
  const cold = new CampaignGame('low');
  cold.start();
  assert.ok(cold.load(diary));
  for (let i = 0; i < 225; i++) {
    cold.step(input());
    const ev = evaluateTideGauge({
      tick: cold.state.tick,
      elapsed: cold.state.elapsed,
      drained: cold.journey.flags.includes('puzzle:moon-shell'),
      drainProgress: moonDrain(moonSluiceProgress(cold.state)),
      reducedMotion: false,
    });
    assert.equal(ev.mode, 'drained');
    assert.equal(ev.warningActive, false);
    assert.equal(ev.blinkPulse, 0);
    assert.ok(Math.abs(ev.floatY - TIDE_FLOAT_LOW_Y) < 1e-6);
  }

  gauge.stave.dispose();
  gauge.float.dispose();
  game.dispose();
  cold.dispose();
});
