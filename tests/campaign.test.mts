import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readyPhysics, len } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { foldBreakTouch, foldTouch, foldWallRoot, PURPLE_FOLD_WALL } from "../src/islands/world-data/purple-fold-wall.ts";
import { validDiary } from "../src/game/simulation.ts";
import {
  ARCHIPELAGO,
  ISLAND_ORDER,
  walkable,
  sailable,
  PURPLE_SHORTCUT,
  groundHeight,
  surfaceAt,
} from "../src/islands/world.ts";
import { OUTER } from "../src/game/campaign-types.ts";
import { WORLD } from "../src/game/contract.ts";
import { validateBellFight } from "./bell-play.ts";
import { validateMapleDoor } from "./maple-door-play.ts";
import { validateMoonDoor } from "./moon-door-play.ts";
import { goSite, route, fight, input, button } from "./route-tools.ts";
await readyPhysics();
test("one fresh input-only journey: six island berths, five distinct bosses, finite resources, trades, craft, gliding and ending", () => {
  const g = new CampaignGame("low");
  g.start();
  const s = g.state,
    j = g.journey;
  const log: any[] = [];
  const write = (name: string) => {
    const d = g.diary();
    assert.ok(validDiary(d), "valid save " + name);
    log.push({
      name,
      t: s.tick,
      island: j.island,
      keys: j.keys.length,
      region: j.region,
      loc: j.travel,
      hp: s.hero.hp,
      tea: g.tea,
      events: s.events.map((e) => e.kind),
    });
    if (process.env.RIPPLE_ROUTE_EVIDENCE) {
      const dir = process.env.RIPPLE_ROUTE_EVIDENCE;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(dir + "/" + name + ".json", JSON.stringify(d));
      fs.writeFileSync(dir + "/route.json", JSON.stringify(log, null, 2));
    }
  };
  const transfer = (id: (typeof ISLAND_ORDER)[number]) => {
    goSite(g, "dock");
    button(g, "interact");
    assert.equal(j.region, "sea");
    for (let q = 0; q < 23 && j.transition; q++) g.step(input());
    const start = { x: s.hero.x, z: s.hero.z };
    route(g, ARCHIPELAGO[id].dock.water, 0.28);
    assert.ok(len(start, s.hero) > 10);
    assert.equal(s.context?.id, "dock-in:" + id);
    button(g, "interact");
    for (let q = 0; q < 23 && j.transition; q++) g.step(input());
    assert.equal(j.region, "land");
    assert.equal(j.island, id);
  };
  const centralBerth = (expected: number) => {
    // Independent fork of the *actually earned* current diary. Only movement, E, and steering.
    const q = new CampaignGame("low");
    assert.ok(q.load(g.diary()));
    q.start();
    const j = q.journey,
      h = q.state.hero;
    goSite(q, "dock");
    button(q, "interact");
    for (let u = 0; u < 23 && j.transition; u++) q.step(input());
    const to = ARCHIPELAGO["lighthouse-center"].dock.water;
    route(q, to, 0.27);
    assert.equal(j.keys.length, expected);
    if (process.env.RIPPLE_ROUTE_EVIDENCE) {
      fs.mkdirSync(process.env.RIPPLE_ROUTE_EVIDENCE, { recursive: true });
      fs.writeFileSync(
        process.env.RIPPLE_ROUTE_EVIDENCE +
          "/center-harbor-" +
          expected +
          ".json",
        JSON.stringify(q.diary()),
      );
    }
    assert.equal(
      q.state.context?.id,
      (expected < 5 ? "dock-sealed:" : "dock-in:") + "lighthouse-center",
    );
    if (expected < 5) {
      assert.match(q.state.context!.detail, new RegExp(String(5 - expected)));
      button(q, "interact");
      assert.equal(j.travel, "boat");
      assert.ok(!j.transition && !j.visited.includes("lighthouse-center"));
      assert.match(q.message, new RegExp(String(5 - expected)));
      const original = q.diary(),
        bad = structuredClone(original);
      bad.journey!.region = "land";
      bad.journey!.travel = "foot";
      bad.journey!.island = "lighthouse-center";
      bad.journey!.visited.push("lighthouse-center");
      Object.assign(bad.hero, ARCHIPELAGO["lighthouse-center"].dock.land);
      assert.equal(q.load(bad), false);
      assert.deepEqual(
        q.diary(),
        original,
        "invalid imported central access never changes current progress",
      );
      // Sail past the closed harbor instead of trapping/auto-turning the boat.
      const pts = Array.from({ length: 16 }, (_, i) => ({
        x: to.x + Math.cos((i * Math.PI) / 8) * 4,
        z: to.z + Math.sin((i * Math.PI) / 8) * 4,
      })).filter((p) => sailable(p, 0.5));
      route(q, pts[0], 0.34);
      assert.ok(len(h, to) > 3.5 && !q.state.context);
    } else {
      button(q, "interact");
      for (let u = 0; u < 23 && j.transition; u++) q.step(input());
      assert.equal(j.island, "lighthouse-center");
      assert.equal(j.region, "land");
      assert.equal(q.state.boss, null);
    }
    q.dispose();
  };
  const settle = () => {
    for (let t = 0; t < 88; t++) g.step(input());
  };
  centralBerth(0);
  for (const [i, id] of OUTER.entries()) {
    if (i) transfer(id);
    console.log("physical arrive", id, "tick", s.tick);
    const a = ARCHIPELAGO[id];
    assert.ok(!s.boss && s.mode === "approach");
    for (const r of a.sites.filter((q) => q.kind === "resource")) {
      goSite(g, "resource", r.order);
      button(g, "interact");
    }
    assert.equal(j.materials[id], 12);
    button(g, "interact");
    assert.equal(j.materials[id], 12);
    goSite(g, "trade");
    button(g, "interact");
    assert.equal(j.tradeStep, i + 1);
    goSite(g, "rest");
    button(g, "interact");
    settle();
    assert.equal(g.tea, j.teaMax);
    assert.equal(s.hero.hp, 100);
    assert.ok(g.command("craft", i + 1, "weapon"));
    assert.ok(g.command("equip", i + 1, "weapon"));
    assert.ok(g.command("craft", i + 1, "armor"));
    assert.ok(g.command("equip", i + 1, "armor"));
    if (id === "red-maple") {
      write("pre-awaken");
      assert.ok(g.command("craft", 3, "charm"));
      assert.ok(g.command("awaken"));
      assert.equal(j.teaMax, 3);
    }
    goSite(g, "skirmish");
    const fieldAt = { x: s.hero.x, z: s.hero.z },
      beforeCrystals = j.crystals;
    button(g, "interact");
    assert.equal(j.encounter, "field");
    assert.ok(
      s.boss && s.adds?.length === 1 && s.boss.look !== s.adds[0].look,
      "two specified bodies",
    );
    route(g, WORLD.arena.exit, 0.37);
    button(g, "interact");
    assert.equal(j.region, "land");
    assert.ok(len(s.hero, fieldAt) < 0.03);
    assert.equal(j.crystals, beforeCrystals);
    assert.equal(j.keys.length, i);
    button(g, "interact");
    assert.equal(j.encounter, "field");
    fight(g);
    assert.equal(j.keys.length, i);
    assert.ok(!j.clears.includes(id));
    assert.ok(j.flags.includes("field:" + id));
    assert.equal(j.crystals, beforeCrystals + 3);
    route(g, WORLD.arena.exit, 0.37);
    button(g, "interact");
    assert.equal(j.region, "land");
    assert.ok(len(s.hero, fieldAt) < 0.03);
    button(g, "interact");
    assert.equal(j.region, "land");
    assert.equal(j.crystals, beforeCrystals + 3);
    write("field-" + id);
    goSite(g, "rest");
    button(g, "interact");
    settle();
    goSite(g, "boss");
    const at = { x: s.hero.x, z: s.hero.z };
    button(g, "interact");
    assert.equal(j.region, "arena");
    if (id === "red-maple") assert.equal(s.adds?.length, 1);
    if (id === "purple-bell") validateBellFight(g.diary());
    fight(g);
    for (let t = 0; t < 44; t++) g.step(input());
    assert.ok(j.clears.includes(id));
    assert.equal(j.keys.length, i);
    route(g, WORLD.arena.reward, 0.4);
    button(g, "interact");
    button(g, "interact");
    assert.equal(j.keys.length, i + 1);
    assert.ok(j.skills[i]);
    write("seal-" + (i + 1));
    route(g, WORLD.arena.exit, 0.36);
    button(g, "interact");
    assert.equal(j.region, "land");
    assert.ok(len(s.hero, at) < 0.03);
    const savedAtGate = g.diary();
    assert.ok(validDiary(savedAtGate));
    // All puzzles use normal movement and actions. Strike from one reachable metre
    // away, so the lamp/fog is in the actual committed sector, not under the hilt.
    const site = a.sites.find((p) => p.kind === "puzzle")!;
    const windOrLamp = () => {
      const candidates = Array.from({ length: 16 }, (_, k) => ({
        x: site.x + Math.sin((k * Math.PI) / 8),
        z: site.z + Math.cos((k * Math.PI) / 8),
      })).filter((p) => walkable(id, p, 0.36, j.flags));
      assert.ok(candidates.length);
      route(g, candidates[0], 0.1);
      for (
        let swing = 0;
        swing < 8 && !j.flags.includes("puzzle:" + id);
        swing++
      ) {
        const dx = site.x - s.hero.x,
          dz = site.z - s.hero.z,
          d = Math.hypot(dx, dz);
        g.step(
          input({
            x: dx / d,
            z: dz / d,
            edges: new Set(["attack"]),
            heldAttack: true,
          }),
        );
        for (let t = 0; t < 35; t++) g.step(input());
      }
    };
    if (id === "morning-moss" || id === "red-maple") {
      if(id==="red-maple")validateMapleDoor(g,false);
      windOrLamp();
      if(id==="red-maple")validateMapleDoor(g,true);
      if (id === "red-maple") {
        assert.ok(j.flags.includes("sugar:" + id));
        assert.equal(surfaceAt(id, site, j.flags), "sugar");
      }
    }
    if (id === "moon-shell") {
      validateMoonDoor(g, false);
      goSite(g, "puzzle");
      while (s.tick % 220 !== 150) g.step(input());
      button(g, "interact");
      assert.ok(
        !j.flags.includes("puzzle:" + id),
        "high tide does not open the gate",
      );
      while (s.tick % 220 !== 11) g.step(input());
      button(g, "interact");
      validateMoonDoor(g, true);
    }
    if (id === "purple-bell") {
      goSite(g, "puzzle", 2);
      button(g, "interact");
      assert.equal(j.puzzles[id], 0);
      for (let k = 1; k <= 3; k++) {
        goSite(g, "puzzle", k);
        button(g, "interact");
      }
      goSite(g, "puzzle", 1);
      g.step(input({ edges: new Set(["attack"]), heldAttack: true }));
      for (let t = 0; t < 305; t++) g.step(input({ heldAttack: true }));
      assert.equal(s.hero.phase, "charge", "long holds do not expire");
      assert.ok(s.chargeAim, "grounded charge provides a real mark");
      const heldBefore = { x: s.hero.x, z: s.hero.z };
      for (let t = 0; t < 29; t++) g.step(input({ x: -1, heldAttack: true }));
      assert.ok(
        len(s.hero, heldBefore) < 0.37,
        "charge plants rather than full-speed strafing",
      );
      assert.ok(Math.abs(s.hero.attackYaw - s.hero.yaw) < 1e-6);
      const stillTick = s.tick,
        still = structuredClone(s.chargeAim);
      g.pause(true);
      for (let t = 0; t < 27; t++) g.step(input());
      assert.equal(s.tick, stillTick);
      assert.deepEqual(s.chargeAim, still, "menu cannot advance an aim/impact");
      g.pause(false);
      g.step(input());
      assert.equal(s.chargeAim, null);
      assert.equal(
        s.events.filter((e) => e.kind === "heavy-start").length,
        0,
        "releasing in pause cannot attack on resume",
      );
      const trg =
        a.sites.find((p) => p.kind === "puzzle" && p.order === 1) ?? site;
      // The old chime-centre line released beside the wall at .682m while
      // facing away from its face. Walk to the original paper end before the
      // follow-up charge; the long hold/pause, timing and route remain covered.
      const fold = foldWallRoot(trg), w = PURPLE_FOLD_WALL;
      const dx = Math.sin(w.yaw), dz = Math.cos(w.yaw);
      const stand = (d:number) => ({
        x: fold.x + .18 * dz - (w.depth / 2 + d) * dx,
        z: fold.z - .18 * dx - (w.depth / 2 + d) * dz,
      });
      route(g, stand(.9), .045);
      for (let t = 0; t < 8; t++) g.step(input());
      route(g, stand(.53), .018);
      for (let t = 0; t < 14; t++) g.step(input());
      for (let t = 0; t < 39; t++) g.step(input({
        x: t===0?dx*.16:0, z:t===0?dz*.16:0, heldAttack:true,
        edges:t===0?new Set(["attack"]):new Set(),
      }));
      const mark = s.chargeAim;
      assert.ok(mark);
      assert.ok(foldTouch(trg,s.hero,.6), "lawful release foot at the actual fold wall");
      assert.ok(foldBreakTouch(trg,s.hero,mark,mark.radius), "visible ring truly meets the fold end");
      g.step(input());
      const commit = s.events.findLast((e) => e.kind === "heavy-start");
      assert.ok(commit);
      assert.ok(
        len(mark, commit) < 0.00001,
        "heavy release uses the last player-visible mark",
      );
      for (let t = 0; t < 36; t++) g.step(input());
      const actual = s.events.findLast((e) => e.kind === "heavy-impact");
      assert.ok(actual);
      assert.equal(actual.tick - commit.tick, 13);
      assert.ok(len(mark, actual) < 0.00001);
      assert.equal(s.chargeAim, null);
      assert.ok(
        j.flags.includes("purple-wall-open"),
        "grounded released heavy opened a physical shortcut",
      );
      const bridge = PURPLE_SHORTCUT.points.find(
        (p) => walkable(id, p, 0.35, j.flags) && !walkable(id, p, 0.28, []),
      )!;
      assert.ok(bridge);
      route(g, bridge, 0.07);
      const onBridge = g.diary(),
        fromBridge = new CampaignGame("low");
      assert.ok(
        fromBridge.load(onBridge),
        "save restores on unlocked shortcut not original water",
      );
      fromBridge.dispose();
    }
    if (id === "wind-lantern") {
      goSite(g, "puzzle");
      button(g, "interact");
      // One real E starts a grounded turn; wait through the latch and stow
      // before the next normal walking command. Nothing pays out here.
      assert.ok(!j.flags.includes("puzzle:wind-lantern"));
      for (let i = 0; i < 60; i++) g.step(input());
    }
    assert.ok(j.flags.includes("puzzle:" + id), "physical puzzle on " + id);
    goSite(g, "chest");
    const crystal = j.crystals;
    button(g, "interact");
    button(g, "interact");
    assert.ok(j.flags.includes("chest:" + id));
    assert.equal(j.crystals, crystal + 7);
    write("secret-" + id);
    if (id === "red-maple") centralBerth(4);
    if (id === "wind-lantern") centralBerth(5);
  }
  assert.equal(j.skills[4], "glide");
  goSite(g, "updraft");
  write("wind-launch");
  {
    const a = new CampaignGame("low"),
      b = new CampaignGame("low");
    assert.ok(a.load(g.diary()) && b.load(g.diary()));
    a.start();
    b.start();
    a.step(input({ heldDodge: true, edges: new Set(["dodge"]) }));
    for (let n = 0; n < 15; n++) a.step(input({ heldDodge: true }));
    assert.equal(a.journey.travel, "glide", "K hold without a premature dodge");
    b.step(input({ heldDodge: true, edges: new Set(["dodge"]) }));
    b.step(input({ heldDodge: true }));
    b.step(input());
    assert.equal(b.journey.travel, "foot");
    assert.equal(
      b.state.hero.phase,
      "dodge",
      "actual short pad tap still dodges",
    );
    a.dispose();
    b.dispose();
  }
  // In a fork of this genuinely earned save, deliberately fly aimlessly until the
  // stamina bar empties far from an island. No debug controls or edited charge.
  {
    const f = new CampaignGame("low");
    assert.ok(f.load(g.diary()));
    f.start();
    button(f, "interact");
    assert.equal(f.journey.travel, "glide");
    let sample = false,
      exhausted = false;
    const c = { x: 57, z: -35 };
    for (let t = 0; t < 1800; t++) {
      const h = f.state.hero,
        d = len(h, c),
        a = Math.atan2(h.z - c.z, h.x - c.x),
        target =
          t < 135
            ? { x: c.x, z: c.z }
            : {
                x: c.x + 4.0 * Math.cos(a + 0.78),
                z: c.z + 4.0 * Math.sin(a + 0.78),
              },
        dx = target.x - h.x,
        dz = target.z - h.z,
        v = Math.hypot(dx, dz) || 1;
      f.step(input({ x: dx / v, z: dz / v }));
      if (!sample && t > 165 && sailable(h, 0.44)) {
        const d = f.diary(),
          r = new CampaignGame("low");
        assert.ok(validDiary(d) && r.load(d));
        assert.equal(r.journey.travel, "boat");
        assert.ok(len(r.state.hero, h) < 0.05);
        r.dispose();
        sample = true;
      }
      if (f.journey.travel === "boat") {
        assert.ok(h.stamina < 0.01);
        assert.ok(sailable(h, 0.4));
        for (let u = 0; u < 80; u++) f.step(input());
        assert.ok(h.stamina >= 21);
        for (let u = 0; u < 18; u++) f.step(input({ heldDodge: true }));
        assert.equal(f.journey.travel, "glide");
        exhausted = true;
        break;
      }
    }
    assert.ok(
      sample && exhausted,
      "mid-sea exhaustion/save both recover to the actual hull, flight reacquirable",
    );
    f.dispose();
  }
  button(g, "interact");
  assert.equal(j.travel, "glide");
  const st = s.hero.stamina,
    p0 = { x: s.hero.x, z: s.hero.z },
    dest = ARCHIPELAGO["lighthouse-center"].sites.find(
      (q) => q.kind === "updraft",
    )!;
  let landed = false;
  for (let t = 0; t < 1400; t++) {
    const h = s.hero,
      dx = dest.x - h.x,
      dz = dest.z - h.z,
      d = Math.hypot(dx, dz);
    if (g.state.context?.id === "land-glide" && d < 2.5) {
      button(g, "interact");
      landed = true;
      break;
    }
    g.step(input({ x: dx / d, z: dz / d }));
    if (j.travel !== "glide") break;
  }
  assert.ok(
    landed,
    "a real wind-to-center flight reaches walkable shore without warp",
  );
  assert.equal(j.island, "lighthouse-center");
  assert.ok(len(p0, s.hero) > 20);
  assert.ok(s.hero.stamina < st);
  assert.ok(j.flags.some((f) => f.startsWith("thermal:")));
  assert.equal(s.boss, null);
  goSite(g, "lighthouse");
  button(g, "interact");
  assert.equal(j.ending, "lit");
  goSite(g, "postcard");
  button(g, "interact");
  write("ready-postcard");
  assert.ok(g.command("postcard", "boat"));
  assert.equal(j.ending, "postcard");
  transfer("morning-moss");
  goSite(g, "trade");
  button(g, "interact");
  assert.equal(j.tradeStep, 6);
  assert.ok(j.owned.charm.includes(5));
  write("epilogue");
  const copy = new CampaignGame("low");
  assert.ok(copy.load(g.diary()));
  assert.deepEqual(copy.journey.keys, j.keys);
  assert.equal(copy.journey.ending, "postcard");
  assert.equal(copy.journey.teaMax, 3);
  copy.dispose();
  g.dispose();
});
