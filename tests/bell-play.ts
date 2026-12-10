/** Branch from the already earned physical Purple doorway save in the campaign test.
 * Only normal move/action frames are sent. No poses, timers, keys or HP are assigned. */
import assert from "node:assert/strict";
import type { Diary, Cmd } from "../src/game/simulation.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { RULE, WORLD } from "../src/game/contract.ts";
import { input, button, route } from "./route-tools.ts";
export function validateBellFight(diary: Diary) {
  const out: {
    [key: string]: {
      ticks: number;
      hp: number;
      bossHP: number;
      reflect: number;
      deflect: number;
    };
  } = {};
  for (const policy of ["rush", "parry", "dodge", "distance", "retreat"]) {
    const g = new CampaignGame("low");
    assert.ok(g.load(diary));
    g.start();
    assert.equal(g.journey.keys.length, 2);
    assert.equal(g.state.context?.id, "boss");
    button(g, "interact");
    const s = g.state,
      h = s.hero,
      b = s.boss!,
      j = g.journey,
      t0 = s.tick;
    assert.equal(b.maxHp, 147);
    let published: { id:number; origin:{x:number;z:number}; clapper:{x:number;y:number;z:number}; yaw:number; quietYaw:number } | undefined;
    let guardTo = -1,
      lastTap = -50,
      handled = -1,
      reflect = 0,
      rejects = 0,
      lastEvent = 0,
      ringEvents = 0,
      escaped = false,
      pulseTick = -1,
      lastProof = -1;
    for (let n = 0; n < 2100 && j.region === "arena" && !s.defeated; n++) {
      const d = Math.hypot(b.x - h.x, b.z - h.z) || 1,
        ux = (b.x - h.x) / d,
        uz = (b.z - h.z) / d,
        m = s.bell,
        keys = new Set<Cmd>(),
        f = input({ x: ux, z: uz, edges: keys });
      const swing = () => {
        if (d < 2.05 && h.stamina > 8 && n - lastTap >= 9) {
          keys.add("attack");
          f.heldAttack = true;
          lastTap = n;
        }
      };
      if (m) {
        const fixed={id:m.strikeId,origin:{...m.origin},clapper:{...m.clapper},yaw:m.yaw,quietYaw:m.quietYaw};
        if(published?.id!==m.strikeId) published=fixed;
        else assert.deepEqual(fixed,published,"published source, bearing, quiet sector and reflected target never move");
        const travel=Math.hypot(b.x-m.origin.x,b.z-m.origin.z);
        const cut=s.events.some(e=>e.tick<=s.tick&&s.tick-e.tick<=7&&e.epoch===s.epoch&&
          e.source==="hero"&&e.targetId===b.id&&e.bladeActionId!==undefined&&
          (e.kind==="hit"||e.kind==="interrupt")&&e.health&&e.health.after<e.health.before);
        assert.ok(travel<=.100,"the physical hull never stacks another displacement on this phrase");
        if(!cut)assert.ok(travel<.015,"at rest on the fixed phrase without a recent real steel impact");
      }
      if (policy === "rush" || !m) swing();
      else {
        assert.equal(s.cue, null, "no legacy jump shadow or generic sector");
        assert.equal(s.bossMove, null);
        if (d < 1.7) {
          f.x = 0.05 * ux;
          f.z = 0.05 * uz;
        }
        if (m.phase === "open" || m.phase === "stunned") swing();
        if ((policy === "parry" || policy === "dodge") && m.phase === "wave") {
          const left =
            (d - m.radius - m.halfWidth - WORLD.metrics.heroRadius) /
            ((m.outerRadius - m.innerRadius) / 33);
          if (handled !== m.strikeId && left <= 5 && left >= -0.3) {
            if (policy === "parry") {
              keys.add("guard");
              f.heldGuard = true;
              guardTo = n + 8;
              f.x = ux;
              f.z = uz;
            } else {
              keys.add("dodge");
              f.x = -uz;
              f.z = ux;
            }
            handled = m.strikeId;
          }
          if (n < guardTo) {
            f.heldGuard = true;
            f.x = ux * 0.3;
            f.z = uz * 0.3;
          }
        }
        if (
          policy === "distance" &&
          (m.phase === "windup" || m.phase === "wave")
        ) {
          f.x = d < 4.47 ? -ux : 0;
          f.z = d < 4.47 ? -uz : 0;
        }
        if (policy === "retreat" && m.phase === "wave") escaped = true;
      }
      if (escaped) {
        const dx = WORLD.arena.exit.x - h.x,
          dz = WORLD.arena.exit.z - h.z,
          l = Math.hypot(dx, dz);
        f.x = dx / (l || 1);
        f.z = dz / (l || 1);
        if (l < 0.65) keys.add("interact");
      }
      g.step(f);
      for (const e of s.events)
        if (e.id > lastEvent) {
          lastEvent = e.id;
          if (e.kind === "reflect") {
            pulseTick = e.tick;
            assert.ok(e.source === "hero" && e.y === 0.32);
          }
          if (e.kind === "reflect-contact") {
            reflect++;
            assert.ok(
              e.tick > pulseTick + 4,
              "reflected energy really travels to the core",
            );
            assert.ok(e.y > 0.6);
            lastProof = e.tick;
          }
          if (e.kind === "block" && e.sourceId === "great-bell") rejects++;
          if (e.kind === "bell-ring") ringEvents++;
        }
    }
    out[policy] = {
      ticks: s.tick - t0,
      hp: h.hp,
      bossHP: b.hp,
      reflect,
      deflect: rejects,
    };
    if (policy === "retreat") {
      assert.equal(j.region, "land");
      assert.equal(s.bell, null);
      assert.equal(s.boss, null);
      assert.equal(j.projectiles.length, 0);
      const hp = h.hp,
        ep = s.epoch;
      for (let n = 0; n < 180; n++) g.step(input());
      assert.equal(s.epoch, ep);
      assert.equal(s.hero.hp, hp);
      assert.equal(j.clears.includes("purple-bell"), false);
    } else {
      assert.ok(s.defeated && b.hp === 0, "viable " + policy);
      assert.ok(ringEvents > 0);
      assert.equal(s.bell, null);
      assert.equal(j.projectiles.length, 0);
      assert.equal(
        j.keys.length,
        2,
        "a winning input alone does not claim a key",
      );
    }
    if (policy === "parry") {
      assert.ok(reflect >= 1 && lastProof >= 0);
      assert.equal(h.hp, 100);
    }
    if (policy === "dodge" || policy === "distance") assert.equal(h.hp, 100);
    g.dispose();
  }
  assert.ok(out.rush.deflect >= 3 && out.rush.hp <= 80);
  assert.ok(out.parry.ticks + 60 < out.rush.ticks);
  assert.ok(out.dodge.ticks < out.distance.ticks);
}
