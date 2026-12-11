import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BUBBLE_OUTER_STROKE_BLEED,
  BUBBLE_SAFE_GAP,
  BUBBLE_TOP_BADGE_BLEED,
  clampBubbleToViewport,
  isValidScreenAnchor,
  resolveBubbleSafeMargins,
  solveNpcBubblePlacement,
  type BubbleBox,
} from '../src/presentation/npc-bubble-model.ts';

test('T-CHK-031 positive: 1280x720 desktop & 844x390 mobile never overflow top or horizontal bounds even near upper edge', () => {
  const viewports = [
    { name: 'desktop 1280x720', w: 1280, h: 720, touch: false, bubbleW: 352, insets: {} },
    { name: 'mobile 844x390', w: 844, h: 390, touch: true, bubbleW: 270, insets: {} },
    {
      name: 'mobile 844x390 with notch/safe-area insets',
      w: 844,
      h: 390,
      touch: true,
      bubbleW: 270,
      insets: { top: 24, left: 44, right: 44, bottom: 21 },
    },
  ];

  const heights = [
    { label: '1-line short', h: 104 },
    { label: '3-line medium', h: 164 },
    { label: '4-line long', h: 208 },
  ];

  for (const vp of viewports) {
    const margins = resolveBubbleSafeMargins(vp.insets);
    const headXs = [24, 160, Math.round(vp.w / 2), vp.w - 160, vp.w - 24];
    const headYs = [-8, 0, 18, 45, 90, 140, 190];

    for (const { label, h: bubbleH } of heights) {
      for (const headX of headXs) {
        for (const headY of headYs) {
          const res = solveNpcBubblePlacement({
            headX,
            headY,
            viewportW: vp.w,
            viewportH: vp.h,
            bubbleW: vp.bubbleW,
            bubbleH,
            touch: vp.touch,
            insets: vp.insets,
          });
          assert.ok(res, `${vp.name} (${label}) at (${headX}, ${headY}) must return a valid placement`);
          assert.ok(Number.isFinite(res.x) && Number.isFinite(res.y), 'coordinates must be finite');

          // Top boundary (including floating tilted nameplate + outer halo stroke)
          assert.ok(
            res.visualTop >= margins.safeTop && res.visualTop >= BUBBLE_SAFE_GAP,
            `${vp.name} (${label}) at (${headX}, ${headY}) visualTop=${res.visualTop} < safeTop=${margins.safeTop}`,
          );
          assert.ok(
            res.y - BUBBLE_TOP_BADGE_BLEED >= margins.safeTop,
            `${vp.name} wrapper y=${res.y} must leave room for badge overhang`,
          );

          // Left/right boundaries (including outer halo stroke)
          assert.ok(
            res.visualLeft >= margins.safeLeft,
            `${vp.name} (${label}) visualLeft=${res.visualLeft} < safeLeft=${margins.safeLeft}`,
          );
          assert.ok(
            res.visualRight <= vp.w - margins.safeRight,
            `${vp.name} (${label}) visualRight=${res.visualRight} > ${vp.w - margins.safeRight}`,
          );

          // Tail pointer stays attached to card width and tracks NPC horizontally
          assert.ok(
            res.tipX >= 15 && res.tipX <= vp.bubbleW - 19,
            `${vp.name} tipX=${res.tipX} out of card tail range`,
          );
          const expectedTip = Math.round(Math.max(15, Math.min(vp.bubbleW - 19, headX - res.x)));
          assert.equal(res.tipX, expectedTip);
        }
      }
    }
  }
});

test('T-CHK-031 positive: top HUD obstacles on 1280x720 and 844x390 are avoided without clipping top edge', () => {
  const topHudDesktop: BubbleBox[] = [
    { l: 12, t: 10, r: 230, b: 86 }, // vitals
    { l: 12, t: 94, r: 260, b: 174 }, // task card
    { l: 1050, t: 10, r: 1268, b: 64 }, // tools/pause
  ];
  const topHudMobile: BubbleBox[] = [
    { l: 10, t: 8, r: 196, b: 74 }, // vitals
    { l: 10, t: 80, r: 210, b: 148 }, // task card
    { l: 700, t: 8, r: 834, b: 56 }, // pause/minimap
  ];

  const desktopRes = solveNpcBubblePlacement({
    headX: 140,
    headY: 110,
    viewportW: 1280,
    viewportH: 720,
    bubbleW: 340,
    bubbleH: 156,
    touch: false,
    blocks: topHudDesktop,
  });
  assert.ok(desktopRes);
  assert.equal(desktopRes.cover, 0, 'desktop bubble should steer clear of top-left HUD');
  assert.ok(desktopRes.visualTop >= BUBBLE_SAFE_GAP);

  const mobileRes = solveNpcBubblePlacement({
    headX: 120,
    headY: 100,
    viewportW: 844,
    viewportH: 390,
    bubbleW: 264,
    bubbleH: 144,
    touch: true,
    blocks: topHudMobile,
  });
  assert.ok(mobileRes);
  assert.equal(mobileRes.cover, 0, 'mobile 844x390 bubble should steer clear of top-left HUD');
  assert.ok(mobileRes.visualTop >= BUBBLE_SAFE_GAP);
});

test('T-CHK-031 positive: dynamic multi-line height changes top clamp rather than using a hardcoded height', () => {
  // At headY=160 on 1280x720:
  // - short 1-line (h=96): ideal above y = 160 - 96 - 12 = 52 (well above minY=18 -> floats naturally above)
  // - tall 4-line (h=210): ideal above y = 160 - 210 - 12 = -62 -> clamped/flipped cleanly while visualTop >= 12
  const shortBubble = solveNpcBubblePlacement({
    headX: 640,
    headY: 160,
    viewportW: 1280,
    viewportH: 720,
    bubbleW: 340,
    bubbleH: 96,
    touch: false,
  });
  const tallBubble = solveNpcBubblePlacement({
    headX: 640,
    headY: 160,
    viewportW: 1280,
    viewportH: 720,
    bubbleW: 340,
    bubbleH: 210,
    touch: false,
  });
  assert.ok(shortBubble && tallBubble);
  assert.equal(shortBubble.below, false);
  assert.equal(shortBubble.y, 160 - 96 - 12);
  assert.ok(tallBubble.visualTop >= BUBBLE_SAFE_GAP);
  assert.notEqual(shortBubble.y, tallBubble.y, 'bubble placement must adapt to actual dynamic height');

  // Extreme tall bubble exceeding viewport height still strictly protects top boundary
  const extreme = clampBubbleToViewport(100, -90, 280, 420, 844, 390);
  assert.equal(extreme.y, BUBBLE_SAFE_GAP + BUBBLE_TOP_BADGE_BLEED);
  assert.ok(extreme.y - BUBBLE_TOP_BADGE_BLEED >= BUBBLE_SAFE_GAP);
  assert.ok(extreme.x - BUBBLE_OUTER_STROKE_BLEED >= BUBBLE_SAFE_GAP);
});

test('T-CHK-031 negative: centered/lower NPC keeps natural overhead float without sticking to top edge', () => {
  const desktopNormal = solveNpcBubblePlacement({
    headX: 640,
    headY: 460,
    viewportW: 1280,
    viewportH: 720,
    bubbleW: 340,
    bubbleH: 132,
    touch: false,
  });
  assert.ok(desktopNormal);
  assert.equal(desktopNormal.below, false, 'normal desktop NPC should have bubble above head');
  assert.equal(desktopNormal.y, 460 - 132 - 12, 'bubble must hover naturally above head, not stick to top');
  assert.ok(desktopNormal.y > 250);

  const mobileNormal = solveNpcBubblePlacement({
    headX: 422,
    headY: 285,
    viewportW: 844,
    viewportH: 390,
    bubbleW: 264,
    bubbleH: 118,
    touch: true,
  });
  assert.ok(mobileNormal);
  assert.equal(mobileNormal.below, false, 'normal mobile NPC should have bubble above head');
  assert.equal(mobileNormal.y, 285 - 118 - 12, 'mobile bubble must hover naturally above head, not stick to top');
  assert.ok(mobileNormal.y > 100);
});

test('T-CHK-031 negative: behind-camera or non-finite projection coordinates safely reject without NaN/Infinity', () => {
  const badInputs = [
    { headX: Number.NaN, headY: 200, viewportW: 1280, viewportH: 720, bubbleW: 320, bubbleH: 120 },
    { headX: 640, headY: Number.NEGATIVE_INFINITY, viewportW: 1280, viewportH: 720, bubbleW: 320, bubbleH: 120 },
    { headX: Number.POSITIVE_INFINITY, headY: 120, viewportW: 844, viewportH: 390, bubbleW: 260, bubbleH: 120 },
    { headX: 400, headY: 200, viewportW: 0, viewportH: 390, bubbleW: 260, bubbleH: 120 },
    { headX: 400, headY: 200, viewportW: 844, viewportH: 390, bubbleW: 260, bubbleH: 0 },
  ];

  for (const input of badInputs) {
    assert.equal(solveNpcBubblePlacement(input), null);
  }
  assert.equal(isValidScreenAnchor(Number.NaN, 100, 1280, 720), false);
  assert.equal(isValidScreenAnchor(100, Number.NEGATIVE_INFINITY, 844, 390), false);

  const sightTs = fs.readFileSync(new URL('../src/presentation/npc-sight.ts', import.meta.url), 'utf8');
  const bubbleTsx = fs.readFileSync(new URL('../src/presentation/NpcBubble.tsx', import.meta.url), 'utf8');
  assert.match(sightTs, /!Number\.isFinite\(clip\.x\)\|\|!Number\.isFinite\(clip\.y\)\|\|!Number\.isFinite\(clip\.z\)/);
  assert.match(bubbleTsx, /isValidScreenAnchor\(e\.x,e\.y,e\.w,e\.h\)/);
  assert.match(bubbleTsx, /solveNpcBubblePlacement\(/);
  assert.match(bubbleTsx, /readStageInsets\(stage\)/);
});
