import assert from "node:assert/strict";
import type { CampaignGame as Session } from "../src/game/campaign.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import {
  ARCHIPELAGO,
  MOON_TIDE_GATE as M,
  moonPassOpen,
} from "../src/islands/world.ts";
import { route, input } from "./route-tools.ts";
const progress = (h: { x: number; z: number }) =>
  (h.x - M.center.x) * M.forward.x + (h.z - M.center.z) * M.forward.z;
export function validateMoonDoor(g: Session, isOpen: boolean) {
  const j = g.journey;
  assert.equal(j.island, "moon-shell");
  assert.equal(moonPassOpen(j.flags), isOpen);
  route(g, M.outside, 0.04);
  for (let i = 0; i < 23; i++) g.step(input());
  const saved = g.diary(),
    chest = ARCHIPELAGO["moon-shell"].sites.find((s) => s.kind === "chest")!;
  for (const roll of [false, true]) {
    const q = new CampaignGame("low");
    assert.ok(q.load(saved));
    q.start();
    const h = q.state.hero,
      amount = q.journey.crystals;
    let deepest = -Infinity,
      everChest = false,
      minDist = 999;
    for (let n = 0; n < 92; n++) {
      let x = M.forward.x,
        z = M.forward.z;
      const d = Math.hypot(h.x - chest.x, h.z - chest.z);
      if (d < 0.35) {
        x = (chest.x - h.x) * 1.3;
        z = (chest.z - h.z) * 1.3;
      }
      q.step(
        input({
          x,
          z,
          run: true,
          edges:
            n === 14 && roll
              ? new Set(["dodge"])
              : [59, 71, 89].includes(n)
                ? new Set(["interact"])
                : new Set(),
        }),
      );
      everChest ||= q.state.context?.id === chest.id;
      deepest = Math.max(deepest, progress(h));
      minDist = Math.min(minDist, Math.hypot(h.x - chest.x, h.z - chest.z));
    }
    assert.equal(everChest, isOpen);
    assert.equal(
      q.journey.crystals - amount,
      isOpen ? 7 : 0,
      "repeated E pays at most once",
    );
    if (isOpen) {
      assert.ok(deepest > 1.6 && minDist < 0.35);
      assert.equal(q.journey.room, "贝背折纸梯小密室");
      const q2 = new CampaignGame("low");
      assert.ok(q2.load(q.diary()));
      assert.ok(progress(q2.state.hero) > 1.6);
      q2.dispose();
    } else {
      assert.ok(deepest < -0.38 && minDist > 2.55);
      assert.equal(q.journey.room, "回音贝洞");
    }
    q.dispose();
  }
  if (!isOpen) {
    // Schema-level migration test. Separately the original unpatched input route
    // exported a genuinely earned save at this same position for a full-file A/B.
    const old = structuredClone(saved);
    old.hero.x = chest.x;
    old.hero.z = chest.z;
    const q = new CampaignGame("low");
    assert.ok(q.load(old));
    assert.ok(
      Math.hypot(
        q.state.hero.x - M.safeReturn.x,
        q.state.hero.z - M.safeReturn.z,
      ) < 0.01,
    );
    assert.deepEqual(q.journey.flags, old.journey!.flags);
    assert.deepEqual(q.journey.keys, old.journey!.keys);
    assert.equal(q.journey.crystals, old.journey!.crystals);
    assert.equal(q.tea, old.tea);
    const bad = structuredClone(old);
    bad.hero.x = 333;
    bad.hero.z = 555;
    assert.equal(q.load(bad), false);
    q.dispose();
  }
}
