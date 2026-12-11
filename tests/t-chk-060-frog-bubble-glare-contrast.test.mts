import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import * as T from 'three';
import {
  BUBBLE_SAFE_GAP,
  NPC_BUBBLE_SURFACE_TOKENS,
  SPEAKER_BADGE_THEMES,
  frogBubblePaintedBounds,
  resolveFrogBubblePlacement,
  resolveSpeakerBadge,
  type FrogBubbleBox,
} from '../src/presentation/npc-bubble-model.ts';
import { publishSpeakerScreen, watchSpeaker, type ScreenSpeaker } from '../src/presentation/npc-sight.ts';
import { StallKeepers } from '../src/actors/stallKeepers.ts';
import {
  DIALOGUE_STATES,
  NPC_DIALOGUE_TREES,
  TALKERS,
  keeperApproach,
  keeperStand,
  speakAtTrade,
} from '../src/game/npc-dialogue.ts';
import { freshJourney, TRADES } from '../src/game/campaign-types.ts';
import type { GameState } from '../src/game/contract.ts';
import { ARCHIPELAGO, groundHeight, signedLand, siteOf, walkable } from '../src/islands/world.ts';
import { paperDaybook, openDay } from '../src/scene/daylight-palette.ts';
import { harbourLook } from '../src/scene/beaconFleet.ts';

type RGB = readonly [number, number, number];

function parseHex(hex: string): RGB {
  const clean = hex.trim().replace(/^#/, '');
  assert.equal(clean.length, 6, `expected 6-digit opaque hex color, got ${hex}`);
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function compositeOver(fg: RGB, alpha: number, bg: RGB): RGB {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    fg[0] * a + bg[0] * (1 - a),
    fg[1] * a + bg[1] * (1 - a),
    fg[2] * a + bg[2] * (1 - a),
  ];
}

function relativeLuminance([r, g, b]: RGB): number {
  const lin = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function wcagContrastRgb(a: RGB, b: RGB): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function wcagContrast(hexA: string, hexB: string): number {
  return wcagContrastRgb(parseHex(hexA), parseHex(hexB));
}

function boxOverlapArea(a: FrogBubbleBox, b: FrogBubbleBox): number {
  const w = Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l));
  const h = Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
  return w * h;
}

test('T-CHK-060: frog dialogue bubble enforces 100% opaque warm-cream backing, dark warm-brown border, and anti-glare umbra halo in CSS', () => {
  const css = fs.readFileSync(new URL('../src/presentation/npc-bubble.css', import.meta.url), 'utf8');
  const baseCss = fs.readFileSync(new URL('../src/base.css', import.meta.url), 'utf8');

  // 1. Extract main .ri-npc-card rule and verify opaque cream backing (zero rgba/hsla translucency or glass blur).
  const cardRule = css.match(/\.pf-stage \.ri-npc-talk\.ri-npc-cloud \.ri-npc-card\s*\{([^}]+)\}/)?.[1];
  assert.ok(cardRule, 'expected .ri-npc-card rule in npc-bubble.css');
  assert.match(cardRule, /opacity\s*:\s*1\b/);
  assert.match(cardRule, new RegExp(`background-color\\s*:\\s*${NPC_BUBBLE_SURFACE_TOKENS.cardBgSolid}`, 'i'));
  assert.match(
    cardRule,
    new RegExp(
      `linear-gradient\\(180deg,\\s*${NPC_BUBBLE_SURFACE_TOKENS.cardBgTop}\\s+0%,\\s*${NPC_BUBBLE_SURFACE_TOKENS.cardBgMid}\\s+36%,\\s*${NPC_BUBBLE_SURFACE_TOKENS.cardBgBottom}\\s+100%\\)`,
      'i',
    ),
  );
  assert.doesNotMatch(cardRule, /backdrop-filter/i, 'must not use translucent glass blur on dialogue paper');
  assert.doesNotMatch(cardRule, /background(?:-color)?\s*:\s*(?:rgba|hsla|transparent)/i);

  // Verify 0% background bleed when composited over pure white (#FFFFFF) sea glare vs pitch dark (#000000).
  const white: RGB = [255, 255, 255];
  const black: RGB = [0, 0, 0];
  for (const stop of [
    NPC_BUBBLE_SURFACE_TOKENS.cardBgTop,
    NPC_BUBBLE_SURFACE_TOKENS.cardBgMid,
    NPC_BUBBLE_SURFACE_TOKENS.cardBgBottom,
  ]) {
    const overWhite = compositeOver(parseHex(stop), NPC_BUBBLE_SURFACE_TOKENS.cardAlpha, white);
    const overBlack = compositeOver(parseHex(stop), NPC_BUBBLE_SURFACE_TOKENS.cardAlpha, black);
    assert.deepEqual(overWhite, overBlack, `${stop} backing must transmit 0% sea glare bleed`);
  }

  // 2. Verify solid warm-brown border + outer keyline sealing all sides & bottom lip + soft dark ambient halo drop-shadow.
  assert.match(cardRule, new RegExp(`border\\s*:\\s*2\\.5px\\s+solid\\s+${NPC_BUBBLE_SURFACE_TOKENS.cardBorder}`, 'i'));
  assert.match(cardRule, /box-shadow\s*:[^;]*0\s+5px\s+0\s+#8C6D46/i);
  assert.match(cardRule, new RegExp(`0\\s+0\\s+0\\s+1\\.5px\\s+${NPC_BUBBLE_SURFACE_TOKENS.cardKeylineShadow}`, 'i'));
  assert.match(cardRule, new RegExp(`0\\s+6\\.5px\\s+0\\s+${NPC_BUBBLE_SURFACE_TOKENS.cardKeylineShadow}`, 'i'));
  assert.match(cardRule, /0\s+10px\s+24px\s+rgba\(42,\s*28,\s*12,\s*0\.38\)/);

  const haloRule = css.match(/\.pf-stage \.ri-npc-talk\.ri-npc-cloud \.ri-npc-card::before\s*\{([^}]+)\}/)?.[1];
  assert.ok(haloRule, 'expected .ri-npc-card::before anti-glare halo rule');
  assert.doesNotMatch(haloRule, /rgba\(255,\s*248,\s*231/i, 'outer ::before halo must not use pale cream ring that merges with sea glare');
  assert.match(haloRule, /background\s*:\s*rgba\(58,\s*39,\s*18,\s*0\.14\)/);
  assert.match(haloRule, /border\s*:\s*1\.5px\s+solid\s+rgba\(92,\s*65,\s*34,\s*0\.44\)/);
  assert.match(haloRule, /box-shadow\s*:\s*0\s+6px\s+18px\s+rgba\(42,\s*28,\s*12,\s*0\.34\)/);

  // Entrance pop animation must start at high opacity (>= 0.9) so bright sea glare never flashes through on open.
  const pageInFrom = css.match(/@keyframes\s+npc-page-in\s*\{\s*from\s*\{\s*opacity\s*:\s*([0-9.]+)/)?.[1];
  assert.ok(pageInFrom && Number(pageInFrom) >= 0.9, `expected npc-page-in initial opacity >= 0.9, got ${pageInFrom}`);

  // Frog CSS fallback variables match SPEAKER_BADGE_THEMES.frog.
  const frogTheme = resolveSpeakerBadge('frog', 'reed');
  assert.equal(frogTheme, SPEAKER_BADGE_THEMES.frog);
  const frogCss = css.match(/\[data-speaker="frog"\][\s\S]*?\{([^}]+)\}/)?.[1];
  assert.ok(frogCss, 'expected frog speaker CSS rule');
  assert.match(frogCss, new RegExp(`--badge-bg\\s*:\\s*${frogTheme.bg}`, 'i'));
  assert.match(frogCss, new RegExp(`--badge-ink\\s*:\\s*${frogTheme.ink}`, 'i'));
  assert.match(frogCss, new RegExp(`--badge-border\\s*:\\s*${frogTheme.border}`, 'i'));
  assert.match(baseCss, /--badge-brown-ink\s*:\s*#3c2918/i);
});

test('T-CHK-060: outer rims achieve >= 3:1 contrast against #FFFFFF sea glare & Moon-Shell sand, and body/frog-badge/indicators achieve >= 7:1 WCAG AAA contrast', () => {
  const moonPalette = paperDaybook('moon-shell');
  const brightBackgrounds: ReadonlyArray<readonly [string, string]> = [
    ['pure-white-sea-glare', '#FFFFFF'],
    ['sunlit-sky-fill', openDay.fill],
    ['horizon-sea-sky', openDay.sky],
    ['moon-shell-cut-sand', moonPalette.paper[2]],
    ['moon-shell-top-sand', moonPalette.paper[0]],
    ['moon-shell-walk-sand', moonPalette.walk],
  ];

  const frogBadge = resolveSpeakerBadge('frog');
  // Every true outer boundary in contact with the world background (card border, full-perimeter
  // keyline including bottom 6.5px seal, tail border, and frog nameplate border) exceeds >= 3.0:1.
  const outerBoundaries: ReadonlyArray<readonly [string, string]> = [
    ['bubble-card-border', NPC_BUBBLE_SURFACE_TOKENS.cardBorder],
    ['bubble-outer-keyline-and-bottom-seal', NPC_BUBBLE_SURFACE_TOKENS.cardKeylineShadow],
    ['frog-nameplate-border', frogBadge.border],
  ];

  for (const [edgeName, edgeHex] of outerBoundaries) {
    for (const [bgName, bgHex] of brightBackgrounds) {
      const ratio = wcagContrast(edgeHex, bgHex);
      assert.ok(
        ratio >= 3.0,
        `${edgeName} (${edgeHex}) vs ${bgName} (${bgHex}) contrast ${ratio.toFixed(2)}:1 must be >= 3.0:1`,
      );
    }
  }
  // Even the inner decorative caramel bevel lip (#8C6D46) exceeds >= 3.0:1 against #FFFFFF sea glare and bright beach sand.
  assert.ok(wcagContrast(NPC_BUBBLE_SURFACE_TOKENS.cardLipShadow, '#FFFFFF') >= 4.5);
  assert.ok(wcagContrast(NPC_BUBBLE_SURFACE_TOKENS.cardLipShadow, moonPalette.paper[2]) >= 3.5);
  assert.ok(wcagContrast(NPC_BUBBLE_SURFACE_TOKENS.cardLipShadow, moonPalette.paper[0]) >= 3.0);

  // Verify frog nameplate text contrast >= 7.0:1 (WCAG AAA)
  const frogNameplateContrast = wcagContrast(frogBadge.bg, frogBadge.ink);
  assert.ok(
    frogNameplateContrast >= 7.0,
    `frog nameplate (${frogBadge.ink} on ${frogBadge.bg}) contrast ${frogNameplateContrast.toFixed(2)}:1 must be >= 7.0:1`,
  );

  // Verify body text, turn/close controls, folio counter, and SVG page indicators across all 3 opaque cream gradient stops.
  const paperStops: ReadonlyArray<readonly [string, string]> = [
    ['card-top', NPC_BUBBLE_SURFACE_TOKENS.cardBgTop],
    ['card-mid', NPC_BUBBLE_SURFACE_TOKENS.cardBgMid],
    ['card-bottom', NPC_BUBBLE_SURFACE_TOKENS.cardBgBottom],
  ];

  for (const [stopName, paperHex] of paperStops) {
    const bodyRatio = wcagContrast(paperHex, NPC_BUBBLE_SURFACE_TOKENS.bodyInk);
    assert.ok(bodyRatio >= 7.0, `body ink on ${stopName} (${paperHex}) = ${bodyRatio.toFixed(2)}:1 < 7.0:1`);

    const actionRatio = wcagContrast(paperHex, NPC_BUBBLE_SURFACE_TOKENS.actionInk);
    assert.ok(actionRatio >= 7.0, `turn/close ink on ${stopName} (${paperHex}) = ${actionRatio.toFixed(2)}:1 < 7.0:1`);

    const folioRatio = wcagContrast(paperHex, NPC_BUBBLE_SURFACE_TOKENS.folioInk);
    assert.ok(folioRatio >= 7.0, `folio step ink on ${stopName} (${paperHex}) = ${folioRatio.toFixed(2)}:1 < 7.0:1`);

    const pipNextSolidRatio = wcagContrast(paperHex, NPC_BUBBLE_SURFACE_TOKENS.pipNextInk);
    assert.ok(pipNextSolidRatio >= 7.0, `next pip arrow on ${stopName} (${paperHex}) = ${pipNextSolidRatio.toFixed(2)}:1 < 7.0:1`);

    const paperRgb = parseHex(paperHex);
    const dotRgb = compositeOver(parseHex(NPC_BUBBLE_SURFACE_TOKENS.pipNextInk), 1, paperRgb);
    const dotRatio = wcagContrastRgb(paperRgb, dotRgb);
    assert.ok(dotRatio >= 7.0, `next pip dots on ${stopName} = ${dotRatio.toFixed(2)}:1 < 7.0:1`);

    const pipDoneRatio = wcagContrast(paperHex, NPC_BUBBLE_SURFACE_TOKENS.pipDoneInk);
    assert.ok(pipDoneRatio >= 7.0, `done pip check on ${stopName} (${paperHex}) = ${pipDoneRatio.toFixed(2)}:1 < 7.0:1`);
  }
});

test('T-CHK-060: Moon-Shell market frog 3D head projection & bubble placement clear frog face and top-bar safe zones on 1280x720 and 844x390', () => {
  const moonShell = ARCHIPELAGO['moon-shell'];
  const site = siteOf('moon-shell', 'trade');
  assert.ok(site, 'expected trade site on moon-shell');
  const stand = keeperStand('moon-shell', site);

  // Confirm Moon-Shell frog stall really backs onto open sea within ~2.5m north (-Z), creating the coastal glare backdrop.
  assert.ok(
    signedLand(moonShell, { x: stand.x - 1, z: stand.z - 2.2 }) > 0 ||
      signedLand(moonShell, { x: stand.x + 1, z: stand.z - 2.2 }) > 0,
    'frog stall at Moon-Shell market sits directly in front of open sea shoreline',
  );

  // Collect reachable hero talk positions around the frog stall using the real walkability & keeperApproach contract.
  const heroPositions: Array<{ x: number; z: number }> = [];
  for (let dx = -0.9; dx <= 0.9; dx += 0.3) {
    for (let dz = -0.9; dz <= 0.9; dz += 0.3) {
      if (Math.hypot(dx, dz) > site.reach) continue;
      const p = { x: site.x + dx, z: site.z + dz };
      if (!walkable('moon-shell', p, 0.32, [])) continue;
      const probeJourney = freshJourney();
      probeJourney.island = 'moon-shell';
      probeJourney.region = 'land';
      const probeState = { hero: p, journey: probeJourney } as unknown as GameState;
      if (keeperApproach(probeState, 'moon-shell', site)) {
        heroPositions.push(p);
      }
    }
  }
  assert.ok(heroPositions.length >= 12, `expected >= 12 reachable hero talk spots, got ${heroPositions.length}`);

  // Verify all 4 dialogue states exist for Moon-Shell frog.
  for (const st of DIALOGUE_STATES) {
    assert.ok(NPC_DIALOGUE_TREES['moon-shell'].states[st].length >= 2);
  }

  const scene = new T.Scene();
  const keepers = new StallKeepers();
  scene.add(keepers.group);

  try {
    const viewports: ReadonlyArray<{
      label: string;
      w: number;
      h: number;
      touch: boolean;
      topInset: number;
      full: { w: number; h: number };
      compact: { w: number; h: number } | null;
      hud: FrogBubbleBox[];
    }> = [
      {
        label: 'desktop-1280x720',
        w: 1280,
        h: 720,
        touch: false,
        topInset: 14,
        full: { w: 352, h: 142 },
        compact: null,
        hud: [
          { l: 17, t: 14, r: 248, b: 104 }, // top-left .pf-vitals
          { l: 17, t: 112, r: 238, b: 168 }, // top-left .q-task
          { l: 1046, t: 14, r: 1263, b: 62 }, // top-right .pf-tools
        ],
      },
      {
        label: 'mobile-landscape-844x390-touch',
        w: 844,
        h: 390,
        touch: true,
        topInset: 12,
        full: { w: 253, h: 128 },
        compact: { w: 152, h: 142 },
        hud: [
          { l: 12, t: 10, r: 192, b: 70 }, // top-left .pf-vitals
          { l: 12, t: 74, r: 168, b: 112 }, // .pf-provision-shelf
          { l: 12, t: 116, r: 212, b: 162 }, // .q-task
          { l: 642, t: 10, r: 832, b: 56 }, // top-right .pf-tools & .pf-mini
          { l: 34, t: 252, r: 146, b: 364 }, // bottom-left thumb stick
          { l: 652, t: 238, r: 818, b: 374 }, // bottom-right action buttons
        ],
      },
      {
        label: 'mobile-landscape-844x390-fine',
        w: 844,
        h: 390,
        touch: false,
        topInset: 12,
        full: { w: 270, h: 124 },
        compact: null,
        hud: [
          { l: 12, t: 10, r: 204, b: 84 },
          { l: 642, t: 10, r: 832, b: 56 },
        ],
      },
    ];

    for (const vp of viewports) {
      const aspect = vp.w / vp.h;
      let checked = 0;

      for (let i = 0; i < heroPositions.length; i++) {
        const p = heroPositions[i];
        const j = freshJourney();
        j.island = 'moon-shell';
        j.region = 'land';
        const state = {
          playing: true,
          paused: false,
          epoch: i + 1,
          tick: 90,
          mode: 'field',
          elapsed: 1.5,
          hero: {
            x: p.x,
            y: groundHeight('moon-shell', p),
            z: p.z,
            hp: 100,
            maxHp: 100,
            phase: 'idle',
            speed: 0,
            yaw: Math.atan2(stand.x - p.x, stand.z - p.z),
          },
          boss: null,
          adds: [],
          events: [],
          journey: j,
          context: { id: 'trade' },
        } as unknown as GameState;

        const step = i % 3;
        const item = step === 1 ? TRADES[0] : null;
        speakAtTrade(state, 'moon-shell', site, item, step, i % 2 === 0 ? 'first' : 'repeat');
        keepers.update(state);

        // Authentic orthographic follow camera matching GameView.tsx.
        const focus = new T.Vector3(p.x, 0.46, p.z);
        const normalWidth = Math.max(12.1, aspect * 6.35);
        const frameWidth = harbourLook(state, focus, normalWidth, aspect, false);
        const cam = new T.OrthographicCamera(
          -frameWidth / 2,
          frameWidth / 2,
          frameWidth / (aspect * 2),
          -frameWidth / (aspect * 2),
          0.1,
          110,
        );
        cam.position.set(focus.x, focus.y + 8.2, focus.z + 11.15);
        cam.lookAt(focus);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();

        let projected: ScreenSpeaker | null = null;
        const stop = watchSpeaker(
          state,
          (e) => {
            projected = e;
          },
          () => false,
        );
        publishSpeakerScreen(
          state,
          keepers.speakerAnchor(),
          cam,
          scene,
          { width: vp.w, height: vp.h },
          keepers.workEnvelope(),
        );
        stop();

        assert.ok(projected, `${vp.label}: expected projected frog speaker at hero (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
        const speaker = projected as ScreenSpeaker;
        assert.equal(speaker.asset, TALKERS['moon-shell'].asset);
        assert.equal(speaker.name, '青蛙');
        assert.ok(speaker.frogFace, `${vp.label}: expected projected 3D frogFace envelope`);

        // Verify projected crown anchor is strictly above the frog's eyes (lid.L / lid.R).
        const frogRoot = keepers.group.children[0];
        const lidL = frogRoot.getObjectByName('moss.trader.frog.lid.L')!;
        const lidR = frogRoot.getObjectByName('moss.trader.frog.lid.R')!;
        const eyeVec = new T.Vector3();
        const eyeYs = [lidL, lidR].map((lid) => {
          lid.getWorldPosition(eyeVec).project(cam);
          return (1 - eyeVec.y) * 0.5 * vp.h;
        });
        const highestEyeY = Math.min(...eyeYs);
        assert.ok(
          speaker.y < highestEyeY - 6,
          `${vp.label}: frog crown anchor y=${speaker.y.toFixed(1)} must sit clearly above eyes y=${highestEyeY.toFixed(1)}`,
        );

        const placement = resolveFrogBubblePlacement(
          speaker,
          speaker.frogFace!,
          vp.hud,
          vp.full,
          vp.compact,
          vp.touch,
        );
        const chosenSize = placement.fit && vp.compact ? vp.compact : vp.full;
        const { sheet, tail } = frogBubblePaintedBounds(placement, chosenSize, speaker.x);

        // 1. Must stay anchored in the upper-head region (never flipped underneath on normal market HUD).
        assert.equal(
          placement.below,
          false,
          `${vp.label}: bubble should anchor above/upper-beside frog head, got below=true at (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`,
        );
        if (vp.w === 1280 && vp.h === 720) {
          assert.equal(placement.catchSide, undefined, '1280x720 desktop has full overhead crown clearance');
        }

        // 2. Must NOT overlap the frog's 3D face (eyes, goggles, mouth).
        assert.equal(
          boxOverlapArea(sheet, speaker.frogFace!),
          0,
          `${vp.label}: bubble sheet ${JSON.stringify(sheet)} overlaps frog face ${JSON.stringify(speaker.frogFace)}`,
        );
        assert.equal(
          boxOverlapArea(tail, speaker.frogFace!),
          0,
          `${vp.label}: bubble tail ${JSON.stringify(tail)} overlaps frog face ${JSON.stringify(speaker.frogFace)}`,
        );

        // 3. Must NOT overflow viewport top-bar / side / bottom safe zones.
        assert.ok(
          placement.y >= vp.topInset && sheet.t >= BUBBLE_SAFE_GAP,
          `${vp.label}: bubble top (${sheet.t}) overflowed top safe zone (${vp.topInset} / ${BUBBLE_SAFE_GAP})`,
        );
        assert.ok(
          placement.x >= BUBBLE_SAFE_GAP && placement.x + chosenSize.w <= vp.w - BUBBLE_SAFE_GAP,
          `${vp.label}: bubble x=[${placement.x}, ${placement.x + chosenSize.w}] overflowed side safe zone`,
        );
        assert.ok(
          Math.max(sheet.b, tail.b) <= vp.h - BUBBLE_SAFE_GAP,
          `${vp.label}: bubble bottom (${Math.max(sheet.b, tail.b)}) overflowed bottom safe zone`,
        );

        // 4. Must NOT collide with top-bar vitals/tools or mobile thumb HUD controls.
        for (const hBox of vp.hud) {
          assert.equal(
            boxOverlapArea(sheet, hBox),
            0,
            `${vp.label}: bubble sheet ${JSON.stringify(sheet)} collided with HUD ${JSON.stringify(hBox)}`,
          );
          assert.equal(
            boxOverlapArea(tail, hBox),
            0,
            `${vp.label}: bubble tail ${JSON.stringify(tail)} collided with HUD ${JSON.stringify(hBox)}`,
          );
        }
        checked++;
      }
      assert.equal(checked, heroPositions.length);
    }
  } finally {
    keepers.dispose();
  }
});
