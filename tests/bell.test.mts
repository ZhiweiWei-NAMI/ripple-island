import test from "node:test";
import assert from "node:assert/strict";
import {
  BELL,
  bellStart,
  bellWaveRadius,
  touchesBellWave,
  bellRimRejects,
} from "../src/game/bell.ts";
test("GP03: committed bell is a traveling annular arc with two actual endpoints, never a filled disk", () => {
  for (const yaw of [0, 2.3, -1.72])
    for (const side of [-1, 1] as const) {
      const m = bellStart({ x: 3.2, z: -0.85 }, yaw, side, 7);
      const p = (a: number, d: number) => ({
        x: m.origin.x + Math.sin(a) * d,
        z: m.origin.z + Math.cos(a) * d,
      });
      assert.ok(
        !touchesBellWave(m, p(m.yaw, 1.11), 0.32),
        "windup is harmless",
      );
      assert.ok(bellRimRejects(m, p(m.yaw, 0.75)));
      assert.equal(bellRimRejects(m, m.clapper), false);
      m.phase = "wave";
      m.age = 20;
      m.radius = bellWaveRadius(m.age);
      for (const d of [m.radius - 0.12, m.radius, m.radius + 0.12])
        assert.ok(touchesBellWave(m, p(m.yaw, d), 0.01));
      assert.equal(
        touchesBellWave(m, p(m.yaw, m.radius - 0.46), 0.32),
        false,
        "already passed",
      );
      assert.equal(
        touchesBellWave(m, p(m.yaw, m.radius + 0.46), 0.32),
        false,
        "not reached",
      );
      assert.equal(
        touchesBellWave(m, p(m.quietYaw, m.radius), 0.32),
        false,
        "fully inside rear stillness",
      );
      assert.ok(
        touchesBellWave(m, p(m.quietYaw + m.quietHalf - 0.024, m.radius), 0.32),
        "body can touch arc tip",
      );
      assert.equal(
        touchesBellWave(m, p(m.quietYaw + m.quietHalf - 0.3, m.radius), 0.32),
        false,
      );
      m.phase = "open";
      assert.equal(bellRimRejects(m, p(m.yaw, 0.75)), false);
      assert.equal(touchesBellWave(m, p(m.yaw, m.radius), 0.32), false);
    }
  assert.equal(bellWaveRadius(1), BELL.min);
  assert.equal(bellWaveRadius(34), BELL.max);
});
