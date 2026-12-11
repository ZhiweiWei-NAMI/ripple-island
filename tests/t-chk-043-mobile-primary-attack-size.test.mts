import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ActionName, FaceName } from "../src/presentation/bindings.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";
import {
  TOUCH_FACE_EDGE_SAFETY_RING_RATIO,
  TOUCH_PRIMARY_MIN_DIAMETER_PX,
  TOUCH_PRIMARY_SECONDARY_MIN_RATIO,
  TOUCH_SECONDARY_MIN_DIAMETER_PX,
  computeTouchFaceLayout,
  faceEdgeGap,
  isWithinCircularFaceHitbox,
  resolveTouchFaceHit,
  touchFaceTier,
} from "../src/presentation/thumb-face-hit.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

const LANDSCAPE_VIEWPORTS = [
  { name: "667x375 (compact mobile landscape)", width: 667, height: 375 },
  { name: "844x390 (standard mobile landscape)", width: 844, height: 390 },
  { name: "932x430 (large mobile landscape)", width: 932, height: 430 },
] as const;

const SECONDARY_FACES: readonly FaceName[] = ["dodge", "guard", "interact"];

test("T-CHK-043: CSS & controls.tsx wire >=72px primary attack hierarchy, circular hit-guard, and blind-operation visual anchor", () => {
  const thumbCss = read("src/presentation/thumb-deck.css");
  const paperCss = read("src/presentation/island-paper-ui.css");
  const controlsTsx = read("src/presentation/controls.tsx");

  assert.match(
    thumbCss,
    /--main\s*:\s*clamp\(\s*72px\b/,
    "thumb-deck.css must enforce a >=72px floor for --main on landscape viewports",
  );
  assert.match(
    thumbCss,
    /--sat\s*:\s*clamp\(\s*46px\b/,
    "thumb-deck.css must keep --sat >= 44px floor",
  );
  assert.match(
    thumbCss,
    /@media\s*\(\s*max-aspect-ratio\s*:\s*1\s*\/\s*1\s*\)[\s\S]*?--main\s*:\s*72px\b/,
    "thumb-deck.css portrait fallback must also preserve >=72px primary attack diameter",
  );
  assert.match(
    thumbCss,
    /\.q-touch\s+\.pf-faces\s*\{[\s\S]*?pointer-events\s*:\s*none/,
    ".pf-faces container must keep pointer-events:none so dead-zone gaps never capture touches",
  );
  assert.match(
    thumbCss,
    /\.q-touch\s+\.pf-face\s*\{[\s\S]*?border-radius\s*:\s*50%/,
    "touch action buttons must be circular",
  );
  assert.match(
    thumbCss,
    /\.q-touch\s+\.pf-attack\s*\{[\s\S]*?border-width\s*:\s*2\.5px/,
    "primary attack button must have stronger tactile border anchor",
  );
  assert.match(
    thumbCss,
    /\.q-touch\s+\.pf-attack\s+\.pf-face-name\s*\{[\s\S]*?font-weight\s*:\s*800/,
    "primary attack label must carry heavier visual weight",
  );
  assert.match(
    paperCss,
    /\.pf-stage\s+\.q-touch\s+\.pf-attack\s*\{[\s\S]*?--cap\s*:\s*#ffe18a[\s\S]*?border-width\s*:\s*2\.5px/,
    "island-paper-ui.css must reinforce golden primary attack blind-operation anchor",
  );
  assert.match(
    controlsTsx,
    /data-touch-tier=\{input === "touch" \? touchFaceTier\(face\.id\) : undefined\}/,
    "ActionFace must expose data-touch-tier semantic attribute in touch mode",
  );
  assert.match(
    controlsTsx,
    /isWithinCircularFaceHitbox\(/,
    "ActionFace.onPointerDown must guard touch hits against circular hitbox",
  );
  assert.equal(touchFaceTier("attack"), "primary");
  for (const sec of SECONDARY_FACES) {
    assert.equal(touchFaceTier(sec), "secondary");
  }
});

test("T-CHK-043: primary attack diameter strictly >= 1.25x every secondary button (>=72px vs >=44px) and fits bottom-right safe area across 667x375, 844x390, 932x430", () => {
  for (const vp of [
    ...LANDSCAPE_VIEWPORTS,
    { name: "667x340 (short browser-chrome landscape)", width: 667, height: 340 },
  ]) {
    for (const cliffLaunch of [false, true]) {
      const layout = computeTouchFaceLayout(vp.width, vp.height, undefined, {
        cliffLaunch,
      });
      const label = `${vp.name} (cliffLaunch=${cliffLaunch})`;

      assert.ok(
        layout.attackDiameter >= TOUCH_PRIMARY_MIN_DIAMETER_PX,
        `${label}: attack diameter ${layout.attackDiameter.toFixed(2)}px must be >= ${TOUCH_PRIMARY_MIN_DIAMETER_PX}px`,
      );
      assert.ok(
        layout.minSecondaryDiameter >= TOUCH_SECONDARY_MIN_DIAMETER_PX,
        `${label}: min secondary diameter ${layout.minSecondaryDiameter.toFixed(2)}px must be >= ${TOUCH_SECONDARY_MIN_DIAMETER_PX}px`,
      );
      assert.ok(
        layout.primaryToSecondaryRatio >= TOUCH_PRIMARY_SECONDARY_MIN_RATIO,
        `${label}: attack/secondary ratio ${layout.primaryToSecondaryRatio.toFixed(3)} must be >= ${TOUCH_PRIMARY_SECONDARY_MIN_RATIO}`,
      );

      for (const secId of SECONDARY_FACES) {
        const sec = layout.byId[secId];
        assert.ok(
          layout.attackDiameter >= sec.diameter * TOUCH_PRIMARY_SECONDARY_MIN_RATIO,
          `${label}: attack (${layout.attackDiameter.toFixed(2)}px) must be >= 1.25x ${secId} (${sec.diameter.toFixed(2)}px)`,
        );
      }

      // Safe-area non-clipping check (especially critical on compact 667x375)
      for (const face of layout.faces) {
        assert.ok(
          face.safeClearance.right >= 0,
          `${label}: ${face.id} clips right safe edge (${face.safeClearance.right.toFixed(2)}px)`,
        );
        assert.ok(
          face.safeClearance.bottom >= 0,
          `${label}: ${face.id} clips bottom safe edge (${face.safeClearance.bottom.toFixed(2)}px)`,
        );
        assert.ok(
          face.safeClearance.left >= 0 && face.safeClearance.top >= 0,
          `${label}: ${face.id} must remain within safe viewport bounds`,
        );
      }
    }
  }
});

test("T-CHK-043: zero hitbox overlap and positive boundary separation between primary attack and every surrounding secondary button", () => {
  for (const vp of LANDSCAPE_VIEWPORTS) {
    const layout = computeTouchFaceLayout(vp.width, vp.height);
    const attack = layout.byId.attack;

    for (const secId of SECONDARY_FACES) {
      const sec = layout.byId[secId];
      const gap = faceEdgeGap(attack, sec);
      assert.ok(
        gap >= 6,
        `${vp.name}: attack <-> ${secId} circular edge gap ${gap.toFixed(2)}px must be >= 6px (zero overlap)`,
      );
    }

    // Secondary-to-secondary pairwise separation must also be strictly positive
    for (let i = 0; i < SECONDARY_FACES.length; i++) {
      for (let j = i + 1; j < SECONDARY_FACES.length; j++) {
        const a = layout.byId[SECONDARY_FACES[i]];
        const b = layout.byId[SECONDARY_FACES[j]];
        const gap = faceEdgeGap(a, b);
        assert.ok(
          gap > 0,
          `${vp.name}: ${a.id} <-> ${b.id} edge gap ${gap.toFixed(2)}px must be > 0`,
        );
      }
    }
  }
});

test("T-CHK-043 positive: center and edge safety-ring taps inside primary attack circle trigger ONLY attack (zero cross-triggering)", () => {
  for (const vp of LANDSCAPE_VIEWPORTS) {
    const layout = computeTouchFaceLayout(vp.width, vp.height);
    const attack = layout.byId.attack;
    const pressed: ActionName[] = [];
    const slots = new PointerSlots({
      press(action) {
        pressed.push(action);
      },
      release() {},
      stick() {},
    });

    // Center hit + 8 compass directions on the inner edge safety ring and perimeter
    const samplePoints: Array<{ x: number; y: number; tag: string }> = [
      { x: attack.cx, y: attack.cy, tag: "center" },
    ];
    for (let step = 0; step < 8; step++) {
      const angle = (step * Math.PI) / 4;
      for (const ratio of [TOUCH_FACE_EDGE_SAFETY_RING_RATIO, 1.0]) {
        samplePoints.push({
          x: attack.cx + Math.cos(angle) * attack.radius * ratio,
          y: attack.cy + Math.sin(angle) * attack.radius * ratio,
          tag: `ring-${ratio}@${step * 45}deg`,
        });
      }
    }

    let pointerId = 100;
    for (const pt of samplePoints) {
      const hit = resolveTouchFaceHit(pt.x, pt.y, layout);
      assert.equal(
        hit,
        "attack",
        `${vp.name} (${pt.tag}): expected hit="attack", got ${String(hit)}`,
      );
      for (const secId of SECONDARY_FACES) {
        assert.equal(
          isWithinCircularFaceHitbox(pt.x, pt.y, layout.byId[secId].rect),
          false,
          `${vp.name} (${pt.tag}): primary attack contact must NEVER cross-trigger ${secId}`,
        );
      }
      if (hit) {
        slots.startButton(pointerId, hit, "touch");
        slots.end(pointerId);
        pointerId++;
      }
    }

    assert.equal(pressed.length, samplePoints.length);
    assert.ok(
      pressed.every((action) => action === "attack"),
      `${vp.name}: all primary attack touches must dispatch exclusively "attack"`,
    );

    // Secondary center taps trigger only their own action, never attack
    for (const secId of SECONDARY_FACES) {
      const sec = layout.byId[secId];
      assert.equal(resolveTouchFaceHit(sec.cx, sec.cy, layout), secId);
      assert.equal(
        isWithinCircularFaceHitbox(sec.cx, sec.cy, attack.rect),
        false,
        `${vp.name}: ${secId} center must not register inside attack circle`,
      );
    }
  }
});

test("T-CHK-043 negative: dead-zone gaps between attack and secondary buttons and bounding-box corners trigger zero actions", () => {
  for (const vp of LANDSCAPE_VIEWPORTS) {
    const layout = computeTouchFaceLayout(vp.width, vp.height);
    const attack = layout.byId.attack;
    const pressed: ActionName[] = [];
    const slots = new PointerSlots({
      press(action) {
        pressed.push(action);
      },
      release() {},
      stick() {},
    });

    // 1. Exact edge-to-edge dead-zone midpoints between attack and every secondary button
    for (const secId of SECONDARY_FACES) {
      const sec = layout.byId[secId];
      const dx = sec.cx - attack.cx;
      const dy = sec.cy - attack.cy;
      const dist = Math.hypot(dx, dy);
      const midFromAttackCenter = attack.radius + faceEdgeGap(attack, sec) / 2;
      const deadX = attack.cx + (dx / dist) * midFromAttackCenter;
      const deadY = attack.cy + (dy / dist) * midFromAttackCenter;

      const hit = resolveTouchFaceHit(deadX, deadY, layout);
      assert.equal(
        hit,
        null,
        `${vp.name}: dead-zone midpoint between attack and ${secId} must return null, got ${String(hit)}`,
      );
      if (hit) {
        slots.startButton(900, hit, "touch");
      }
    }

    // 2. All 4 square bounding-box corners of the primary attack button (outside inscribed circle)
    const corners = [
      { x: attack.rect.left + 1, y: attack.rect.top + 1 },
      { x: attack.rect.left + attack.rect.width - 1, y: attack.rect.top + 1 },
      { x: attack.rect.left + 1, y: attack.rect.top + attack.rect.height - 1 },
      {
        x: attack.rect.left + attack.rect.width - 1,
        y: attack.rect.top + attack.rect.height - 1,
      },
    ];
    for (const corner of corners) {
      assert.equal(
        isWithinCircularFaceHitbox(corner.x, corner.y, attack.rect),
        false,
        `${vp.name}: primary attack bounding-box corner (${corner.x.toFixed(1)}, ${corner.y.toFixed(1)}) must be rejected`,
      );
      const hit = resolveTouchFaceHit(corner.x, corner.y, layout);
      if (hit === "attack") {
        assert.fail(`${vp.name}: corner outside attack circle must never trigger attack`);
      }
    }

    assert.equal(
      pressed.length,
      0,
      `${vp.name}: dead-zone gap taps must trigger 0 actions`,
    );
  }
});
