import test from "node:test";
import assert from "node:assert/strict";
import type { Vector3 } from "three";
import type { Feedback } from "../src/game/contract.ts";
import { clearReach, PLAYER_REACH, SITE_REACH, skillIntersects, skillRange } from "../src/game/player-reach.ts";
import { ARCHIPELAGO, groundHeight, signedLand } from "../src/islands/world.ts";
import {
  createBreakDisk,
  createBreakInk,
  HEAVY_RIPPLE_CREST_LIFT,
  HEAVY_RIPPLE_LIFT_MAX,
  HEAVY_RIPPLE_LIFT_MIN,
  HEAVY_RIPPLE_OUTER_LIFT,
  HEAVY_RIPPLE_TICKS,
  resolveHeavyRippleRadius,
  sampleHeavyRippleFloor,
} from "../src/fx/break-ink.ts";
import type { SkillInk } from "../src/fx/skill-ink.ts";

interface RecordedQuad {
  pts: Array<{ x: number; y: number; z: number }>;
  color: string;
}

function makeRecorder() {
  const quads: RecordedQuad[] = [];
  const tris: RecordedQuad[] = [];
  const clone = (v: Vector3) => ({ x: v.x, y: v.y, z: v.z });
  const ink = {
    tri(a: Vector3, b: Vector3, c: Vector3, color: string) {
      tris.push({ pts: [clone(a), clone(b), clone(c)], color });
    },
    quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: string) {
      quads.push({ pts: [clone(a), clone(b), clone(c), clone(d)], color });
    },
  } as unknown as SkillInk;
  return { ink, quads, tris };
}

function makeHeavyEvent(overrides: Partial<Feedback> = {}): Feedback {
  return {
    id: 101,
    epoch: 1,
    tick: 50,
    kind: "heavy-impact",
    source: "hero",
    target: "world",
    x: 0,
    y: 0.045,
    z: 0,
    nx: 0,
    nz: 1,
    variant: 0,
    radius: skillRange("heavy", true),
    halfAngle: Math.PI,
    skillCoverMask: 0,
    ...overrides,
  };
}

test("T-CHK-019 正例：砸地波纹峰值外圈半径与实战破甲范围（竞技场 2.71m / 野外 2.05m）1:1 严密对齐", () => {
  for (const [combat, expectedRadius] of [
    [true, PLAYER_REACH.heavy],
    [false, SITE_REACH.heavy],
  ] as const) {
    assert.equal(skillRange("heavy", combat), expectedRadius);
    const ev = makeHeavyEvent({ radius: skillRange("heavy", combat) });
    assert.equal(resolveHeavyRippleRadius(ev), expectedRadius);

    const inkFx = createBreakInk();
    inkFx.begin(ev);
    const rec = makeRecorder();
    inkFx.impact(rec.ink, ev.tick, false, false, undefined, "rim");
    assert.ok(rec.quads.length > 0, "outer rim must emit quads on confirmed heavy-impact");

    let maxRadius = 0;
    const colors = new Set<string>();
    for (const q of rec.quads) {
      colors.add(q.color);
      for (const p of q.pts) {
        const d = Math.hypot(p.x - ev.x, p.z - ev.z);
        if (d > maxRadius) maxRadius = d;
        assert.ok(
          d <= expectedRadius + 1e-6,
          `ripple vertex radius ${d} must never exceed true break radius ${expectedRadius}`,
        );
      }
    }
    assert.ok(
      Math.abs(maxRadius - expectedRadius) < 1e-4,
      `peak outer ripple radius ${maxRadius} must align 1:1 with true break radius ${expectedRadius}`,
    );

    // Dual-contrast outer rim contains both dark outer ink and bright inner crest
    assert.ok(colors.has("#442633"), "outer rim must include dark backing for bright sand readability");
    assert.ok(
      colors.has("#ffe4a8") || colors.has("#f8b46b"),
      "outer rim must include warm light crest for dark dungeon readability",
    );

    // Points just inside the outer rim intersect the real break check; points outside do not
    assert.equal(skillIntersects(ev, 0, { x: ev.x + maxRadius - 0.01, z: ev.z }, 0, expectedRadius, Math.PI), true);
    assert.equal(skillIntersects(ev, 0, { x: ev.x + maxRadius + 0.02, z: ev.z }, 0, expectedRadius, Math.PI), false);
  }

  // With arena cover occlusion, ripple boundary clips cleanly to clearReach without leaking behind rock
  const occluded = makeHeavyEvent({ x: -1.5, z: -1.2, skillCoverMask: 3 });
  const disk = createBreakDisk();
  disk.begin(occluded);
  for (let i = 0; i < disk.count - 1; i++) {
    const mid = (disk.a[i] + disk.a[i + 1]) * 0.5;
    const realClear = clearReach(occluded, Math.sin(mid), Math.cos(mid), occluded.radius!, occluded.skillCoverMask!);
    assert.ok(disk.bound[i] <= realClear + 1e-3);
  }
});

test("T-CHK-019 正例：砸地波纹在平地、高台、斜坡与紫钟地牢均严格贴地（+0.03~0.05m），绝不悬空或沉底", () => {
  // 1. Arena flat floor (y = 0)
  const arenaEv = makeHeavyEvent({ y: 0.045 });
  const inkFx = createBreakInk();
  inkFx.begin(arenaEv);
  const arenaRec = makeRecorder();
  inkFx.impact(arenaRec.ink, arenaEv.tick + 2, false, false, undefined, "rim");
  assert.ok(arenaRec.quads.length > 0);
  for (const q of arenaRec.quads) {
    for (const p of q.pts) {
      assert.ok(
        p.y >= HEAVY_RIPPLE_LIFT_MIN - 1e-6 && p.y <= HEAVY_RIPPLE_LIFT_MAX + 1e-6,
        `arena ripple Y=${p.y} must stay strictly within [+0.03m, +0.05m]`,
      );
    }
  }

  // 2. Real elevated terrace / slope / purple-bell dungeon ground via FloorProbe
  const testSites = [
    { island: "wind-lantern" as const, room: "runway" }, // elevated terrace (0.76m)
    { island: "moon-shell" as const, room: "shell-terrace" }, // bright sand terrace (0.48m)
    { island: "purple-bell" as const, room: "middle-forge" }, // purple-bell dungeon floor
  ];
  for (const { island, room } of testSites) {
    const space = ARCHIPELAGO[island];
    const targetRoom = space.rooms.find((r) => r.id === room)!;
    const probe = (x: number, z: number) =>
      signedLand(space, { x, z }) <= 0.015 ? groundHeight(island, { x, z }) : null;
    const centerY = groundHeight(island, targetRoom.at);
    const ev = makeHeavyEvent({
      x: targetRoom.at.x,
      y: centerY + 0.045,
      z: targetRoom.at.z,
      radius: skillRange("heavy", false),
    });
    const fx = createBreakInk();
    fx.begin(ev);
    const rec = makeRecorder();
    fx.impact(rec.ink, ev.tick + 1, false, false, probe, "rim");
    assert.ok(rec.quads.length > 0, `expected ground-hugging ripple quads on ${island}/${room}`);
    for (const q of rec.quads) {
      for (const p of q.pts) {
        const floorY = probe(p.x, p.z);
        assert.notEqual(floorY, null, "off-ledge null floor points must be dropped rather than floating");
        const lift = p.y - floorY!;
        assert.ok(
          lift >= HEAVY_RIPPLE_LIFT_MIN - 1e-6 && lift <= HEAVY_RIPPLE_LIFT_MAX + 1e-6,
          `lift ${lift.toFixed(4)}m on ${island}/${room} must stay in [+0.03m, +0.05m]`,
        );
      }
    }
  }

  // 3. Explicit off-ledge / void drop check & lift clamping
  const ledgeEv = makeHeavyEvent();
  assert.equal(sampleHeavyRippleFloor(ledgeEv, 0, 1.0, HEAVY_RIPPLE_OUTER_LIFT, () => null), null);
  const clampedLow = sampleHeavyRippleFloor(ledgeEv, 0, 1.0, -0.5, () => 0.4)!;
  const clampedHigh = sampleHeavyRippleFloor(ledgeEv, 0, 1.0, 0.8, () => 0.4)!;
  assert.ok(Math.abs(clampedLow.y - (0.4 + HEAVY_RIPPLE_LIFT_MIN)) < 1e-6);
  assert.ok(Math.abs(clampedHigh.y - (0.4 + HEAVY_RIPPLE_LIFT_MAX)) < 1e-6);
  assert.ok(HEAVY_RIPPLE_OUTER_LIFT >= 0.03 && HEAVY_RIPPLE_CREST_LIFT <= 0.05);
});

test("T-CHK-019 负例守卫：未释放/取消/非法事件不播波纹，生命周期结束后干净隐藏零残留", () => {
  const fx = createBreakInk();

  // 1. Never started (cancelled charge) -> emits 0 primitives
  const emptyRec = makeRecorder();
  fx.impact(emptyRec.ink, 50, false, false, undefined, "all");
  assert.equal(emptyRec.quads.length, 0);
  assert.equal(emptyRec.tris.length, 0);

  // 2. Non-heavy-impact or missing/zero radius events are strictly rejected
  assert.equal(resolveHeavyRippleRadius(makeHeavyEvent({ kind: "heavy-start" })), null);
  assert.equal(resolveHeavyRippleRadius(makeHeavyEvent({ radius: 0 })), null);
  assert.equal(resolveHeavyRippleRadius(makeHeavyEvent({ radius: undefined })), null);
  assert.equal(resolveHeavyRippleRadius(makeHeavyEvent({ halfAngle: 0.9 })), null);

  fx.begin(makeHeavyEvent({ kind: "heavy-start" }));
  fx.begin(makeHeavyEvent({ radius: 0 }));
  const rejectedRec = makeRecorder();
  fx.impact(rejectedRec.ink, 50, false, false, undefined, "all");
  assert.equal(rejectedRec.quads.length, 0);
  assert.equal(rejectedRec.tris.length, 0);

  // 3. After HEAVY_RIPPLE_TICKS lifecycle expires, ripple cleanly resets and leaves 0 residual geometry
  const ev = makeHeavyEvent({ tick: 100 });
  fx.begin(ev);
  const activeRec = makeRecorder();
  fx.impact(activeRec.ink, 100 + HEAVY_RIPPLE_TICKS - 1, false, false, undefined, "all");
  assert.ok(activeRec.quads.length > 0, "ripple should remain visible on final active tick");

  const expiredRec = makeRecorder();
  fx.impact(expiredRec.ink, 100 + HEAVY_RIPPLE_TICKS, false, false, undefined, "all");
  assert.equal(expiredRec.quads.length, 0, "expired ripple must leave zero residual quads");
  assert.equal(expiredRec.tris.length, 0, "expired ripple must leave zero residual tris");

  // Calling again at an earlier tick must still draw nothing because clip.reset() cleared state
  const afterResetRec = makeRecorder();
  fx.impact(afterResetRec.ink, 102, false, false, undefined, "all");
  assert.equal(afterResetRec.quads.length, 0);
});
