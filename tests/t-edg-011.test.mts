import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createLanternGustTrails } from "../src/fx/lantern-gust-trail.ts";
import { createLateWarning } from "../src/fx/late-warning.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD, type CombatCue, type Projectile } from "../src/game/contract.ts";
import { len, readyPhysics } from "../src/game/physics.ts";
import { bossBandStore } from "../src/presentation/boss-band-model.ts";
import { button, fight, input, route } from "./route-tools.ts";

await readyPhysics();

function loadFixture(name: string) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
}

function makeProjectile(
  id: number,
  kind: Projectile["kind"],
  x: number,
  z: number,
  vx = -2.2,
  vz = 0,
  owner: Projectile["owner"] = "boss",
): Projectile {
  return {
    id,
    kind,
    owner,
    x,
    y: 0.75,
    z,
    vx,
    vz,
    radius: 0.28,
    damage: 14,
    ttl: 120,
    reflected: owner === "hero",
    hit: false,
  };
}

function makeCue(origin: { x: number; z: number }, target: { x: number; z: number }): CombatCue {
  return {
    kind: "slam",
    origin: { x: origin.x, z: origin.z },
    target: { x: target.x, z: target.z },
    yaw: -Math.PI / 2,
    radius: 1.45,
    halfAngle: 0.9,
    progress: 0.72,
    danger: true,
    activeFirst: 10,
    activeLast: 18,
  };
}

function waitForCampAfterDefeat(g: CampaignGame, maxTicks = 120) {
  for (let i = 0; i < maxTicks && g.journey.region === "arena"; i++) {
    g.step(input());
  }
  assert.equal(g.journey.region, "land", "hero should automatically return to camp after death animation");
  assert.equal(g.state.mode, "approach");
  assert.equal(g.state.boss, null);
  assert.equal(g.state.adds.length, 0);
  assert.equal(g.journey.projectiles.length, 0);
  assert.equal(g.state.cue, null);
  assert.equal(g.state.addCues.length, 0);
  assert.equal(g.state.bossMove, null);
  assert.equal(g.state.bell, null);
  assert.equal(g.state.chargeAim, null);
  assert.equal(g.state.hero.hp, 36);
}

function reenterBossGate(g: CampaignGame) {
  if (g.state.context?.id !== "boss") {
    const gate = g.journey.island === "morning-moss"
      ? { x: g.state.hero.x, z: g.state.hero.z }
      : null;
    if (gate && g.state.context?.id !== "boss") {
      g.step(input());
    }
  }
  assert.equal(g.state.context?.id, "boss", `expected boss gate context at camp, got ${g.state.context?.id}`);
  button(g, "interact");
  assert.equal(g.journey.region, "arena");
  assert.equal(g.journey.encounter, "boss");
  assert.equal(g.state.mode, "arena");
}

test("T-EDG-011 [正例1]: 拍浪蟹主线 Boss 扣血破甲进二阶段且残留弹幕/预警圈 -> 落败回营 -> 重入斗场完整重置", () => {
  const g = new CampaignGame("low");
  let emit = () => {};
  const band = bossBandStore(g, cb => {
    emit = cb;
    return () => { emit = () => {}; };
  });
  const unsub = band.subscribe(() => {});
  try {
    assert.ok(g.load(loadFixture("earned-one-seal-crab-king-gate.json")));
    g.start();
    assert.equal(g.state.context?.id, "boss");
    button(g, "interact");
    emit();

    const s = g.state;
    assert.equal(s.boss?.id, "crab-king");
    assert.equal(s.boss?.hp, 120);
    assert.equal(s.boss?.maxHp, 120);
    assert.equal(g.bossShellLayers, 2);
    assert.equal(band.read()?.layers, 2);
    const epochBeforeDefeat = s.epoch;

    // 模拟拍浪蟹受创进入二阶段(hp < 68)、破甲(shieldArmor = 0)、位移偏离出生点，并残留弹幕与预警圈
    const boss = s.boss!;
    boss.hp = 42;
    boss.x = -0.8;
    boss.z = 1.65;
    boss.yaw = 0.45;
    boss.phase = "windup";
    boss.phaseT = 18;
    (g as unknown as { shieldArmor: number }).shieldArmor = 0;
    s.cue = makeCue(boss, s.hero);
    s.bossMove = "sweep";
    g.journey.projectiles.push(
      makeProjectile(9001, "bubble", boss.x - 1.2, boss.z),
      makeProjectile(9002, "bubble", boss.x - 2.4, boss.z - 0.6),
    );
    emit();
    assert.equal(g.bossShellLayers, 0);
    assert.equal(band.read()?.hp, 42);
    assert.equal(band.read()?.layers, 0);
    assert.equal(g.journey.projectiles.length, 2);
    assert.ok(s.cue !== null);

    // 触发玩家落败（生命归零进入 54 tick 死亡动画 -> 自动 exit(true) 回营）
    s.hero.hp = 0;
    s.hero.phase = "dead";
    s.hero.phaseT = 0;
    s.hero.phaseDuration = 54;
    waitForCampAfterDefeat(g);
    emit();

    assert.equal(g.bossShellLayers, null);
    assert.equal(band.read(), null);
    assert.ok(s.epoch > epochBeforeDefeat);

    // 再次踏入斗场，验证血量、护甲 shieldArmor=2、阶段、位置朝向及旧场弹幕/预警圈全部重置
    reenterBossGate(g);
    emit();

    const resetBoss = s.boss!;
    assert.ok(resetBoss !== null);
    assert.equal(resetBoss.id, "crab-king");
    assert.equal(resetBoss.hp, 120);
    assert.equal(resetBoss.maxHp, 120);
    assert.equal(g.bossShellLayers, 2);
    assert.equal(resetBoss.phase, "idle");
    assert.equal(resetBoss.phaseT, 0);
    assert.ok(len(resetBoss, WORLD.arena.boss) < 0.01);
    assert.ok(Math.abs(resetBoss.yaw - (-Math.PI / 2)) < 1e-6);
    assert.equal(g.journey.projectiles.length, 0);
    assert.equal(s.cue, null);
    assert.equal(s.addCues.length, 0);
    assert.equal(s.bossMove, null);
    assert.equal(s.bell, null);
    assert.equal(band.read()?.hp, 120);
    assert.equal(band.read()?.layers, 2);
  } finally {
    unsub();
    g.dispose();
  }
});

test("T-EDG-011 [正例2]: 拍浪蟹重战 (moonRematch) 破甲与裂壳计时后落败回营 -> 重入斗场护甲与状态完整重置", () => {
  const g = new CampaignGame("low");
  try {
    assert.ok(g.load(loadFixture("earned-uid004-rematch-gate.json")));
    g.start();
    assert.equal(g.state.context?.id, "boss");
    button(g, "interact");

    const s = g.state;
    assert.equal(s.moonRematch, true);
    assert.equal(s.boss?.id, "crab-king");
    assert.equal(s.boss?.hp, 120);
    assert.equal(s.boss?.foeArmor?.layers, 2);
    assert.equal(g.bossShellLayers, 2);

    // 扣血进二阶段、破除 foeArmor、写入裂壳计时并注入旧场弹幕与预警圈
    const boss = s.boss!;
    boss.hp = 50;
    boss.foeArmor!.layers = 0;
    s.moonCrackedUntil = s.tick + 180;
    s.cue = makeCue(boss, s.hero);
    g.journey.projectiles.push(makeProjectile(9101, "bubble", 0.5, 0.2));
    assert.equal(g.bossShellLayers, 0);

    s.hero.hp = 0;
    s.hero.phase = "dead";
    s.hero.phaseT = 0;
    s.hero.phaseDuration = 54;
    waitForCampAfterDefeat(g);
    assert.equal(s.moonRematch, undefined);
    assert.equal(s.moonCrackedUntil, undefined);

    reenterBossGate(g);
    assert.equal(s.moonRematch, true);
    assert.equal(s.moonCrackedUntil, undefined);
    assert.equal(s.boss?.hp, 120);
    assert.equal(s.boss?.foeArmor?.layers, 2);
    assert.equal(g.bossShellLayers, 2);
    assert.equal(g.journey.projectiles.length, 0);
    assert.equal(s.cue, null);
  } finally {
    g.dispose();
  }
});

test("T-EDG-011 [正例3]: 红枫双狐落败死亡动画期间不续刷弹幕/不误判通关，回营重入后主副 Boss 完整重置", () => {
  const g = new CampaignGame("low");
  try {
    assert.ok(g.load(loadFixture("earned-maple-fox-gate.json")));
    g.start();
    assert.equal(g.state.context?.id, "boss");
    button(g, "interact");

    const s = g.state;
    assert.equal(s.boss?.id, "red-fox");
    assert.equal(s.boss?.hp, 82);
    assert.equal(s.adds.length, 1);
    assert.equal(s.adds[0].id, "gold-fox");
    assert.equal(s.adds[0].hp, 63);

    // 主狐残血、副狐濒死并偏离位置，放置一个反弹向主狐的弹幕验证死亡动画期间不会误杀 Boss
    const redFox = s.boss!;
    const goldFox = s.adds[0];
    redFox.hp = 10;
    redFox.x = 0.4;
    redFox.z = -1.2;
    goldFox.hp = 15;
    goldFox.x = -1.1;
    goldFox.z = 2.4;
    s.cue = makeCue(redFox, s.hero);
    s.addCues = [makeCue(goldFox, s.hero)];
    g.journey.projectiles.push(
      makeProjectile(9201, "gust", redFox.x - 0.1, redFox.z, 3.0, 0, "hero"),
    );

    // 触发玩家死亡，验证 54 tick 死亡动画期间 twinStep/shots 被冻结，不误杀 Boss 也不新增弹幕
    s.hero.hp = 0;
    s.hero.phase = "dead";
    s.hero.phaseT = 0;
    s.hero.phaseDuration = 54;
    for (let i = 0; i < 20; i++) {
      g.step(input());
      assert.equal(g.journey.region, "arena");
      assert.ok(!g.journey.clears.includes("red-maple"), "dead hero must not clear boss via post-mortem shot");
      assert.equal(g.journey.projectiles.length, 1, "no new projectiles should be spawned while hero is dead");
    }

    waitForCampAfterDefeat(g);
    assert.ok(!g.journey.clears.includes("red-maple"));

    reenterBossGate(g);
    assert.equal(s.boss?.id, "red-fox");
    assert.equal(s.boss?.hp, 82);
    assert.equal(s.boss?.maxHp, 82);
    assert.ok(len(s.boss!, WORLD.arena.boss) < 0.01);
    assert.equal(s.adds.length, 1);
    assert.equal(s.adds[0].id, "gold-fox");
    assert.equal(s.adds[0].hp, 63);
    assert.equal(s.adds[0].maxHp, 63);
    assert.ok(len(s.adds[0], { x: 4.3, z: 1.88 }) < 0.01);
    assert.equal(s.cue, null);
    assert.equal(s.addCues.length, 0);
    assert.equal(g.journey.projectiles.length, 0);
  } finally {
    g.dispose();
  }
});

test("T-EDG-011 [正例4]: 紫钟大钟与风灯 Boss 落败回营重入，钟波/风弹/预警音频与尾迹全部清空", () => {
  // 1) 紫钟大钟 (purple-bell)
  const bellGame = new CampaignGame("low");
  try {
    assert.ok(bellGame.load(loadFixture("earned-two-seal-great-bell-gate.json")));
    bellGame.start();
    button(bellGame, "interact");
    const s = bellGame.state;
    assert.equal(s.boss?.id, "great-bell");
    assert.equal(s.boss?.hp, 147);

    s.boss!.hp = 55;
    s.bell = { x: 2.1, z: -0.2, r: 2.8, maxR: 8.6, width: 0.72, hit: false };
    s.cue = makeCue(s.boss!, s.hero);
    bellGame.journey.projectiles.push(makeProjectile(9301, "gust", 1.2, 0));

    s.hero.hp = 0;
    s.hero.phase = "dead";
    s.hero.phaseT = 0;
    s.hero.phaseDuration = 54;
    waitForCampAfterDefeat(bellGame);

    reenterBossGate(bellGame);
    assert.equal(s.boss?.hp, 147);
    assert.equal(s.bell, null);
    assert.equal(s.cue, null);
    assert.equal(bellGame.journey.projectiles.length, 0);
  } finally {
    bellGame.dispose();
  }

  // 2) 风灯 (wind-lantern) + 尾迹/预警模块 epoch 重置
  const lanternGame = new CampaignGame("low");
  try {
    assert.ok(lanternGame.load(loadFixture("earned-four-seal-lantern-gate.json")));
    lanternGame.start();
    button(lanternGame, "interact");
    const s = lanternGame.state;
    assert.equal(s.boss?.id, "sea-lantern");
    assert.equal(s.boss?.hp, 170);

    const trails = createLanternGustTrails();
    const countTrails = () => {
      let quads = 0;
      trails.draw({ tri() {}, quad() { quads++; } }, s);
      return quads;
    };
    const warningEvents: number[] = [];
    const lateWarn = createLateWarning(e => warningEvents.push(e.epoch));

    s.boss!.hp = 48;
    s.boss!.phase = "windup";
    s.boss!.phaseT = 22;
    s.cue = makeCue(s.boss!, s.hero);
    lanternGame.journey.projectiles.push(
      makeProjectile(9401, "gust", 1.8, -0.4, -2.5, 0.2),
      makeProjectile(9402, "gust", 1.5, 0.4, -2.5, -0.2),
    );
    countTrails();
    for (let i = 0; i < 6; i++) lanternGame.step(input());
    assert.ok(countTrails() > 0, "active gust projectiles should emit lantern gust trail quads");
    lateWarn.sample(s);

    s.hero.hp = 0;
    s.hero.phase = "dead";
    s.hero.phaseT = 0;
    s.hero.phaseDuration = 54;
    waitForCampAfterDefeat(lanternGame);

    assert.equal(countTrails(), 0, "lantern gust trails must clear after defeat");
    lateWarn.sample(s);

    reenterBossGate(lanternGame);
    assert.equal(s.boss?.hp, 170);
    assert.equal(s.boss?.phase, "idle");
    assert.equal(s.cue, null);
    assert.equal(lanternGame.journey.projectiles.length, 0);
    assert.equal(countTrails(), 0, "no residual lantern gust trails on re-entry");
  } finally {
    lanternGame.dispose();
  }
});

test("T-EDG-011 [反例1]: 已击败的 Boss 离开并再次踏入斗场后不会误复活", () => {
  const g = new CampaignGame("low");
  try {
    assert.ok(g.load(loadFixture("earned-zero-seal-moss-king-gate.json")));
    g.start();
    button(g, "interact");
    fight(g);
    assert.equal(g.state.defeated, true);
    assert.ok(g.journey.clears.includes("morning-moss"));

    // 正常退场回营
    route(g, WORLD.arena.exit, 0.18);
    assert.equal(g.state.context?.id, "return");
    button(g, "interact");
    assert.equal(g.journey.region, "land");
    assert.equal(g.state.boss, null);

    // 再次进入已通关斗场，Boss 必须保持已击败状态而不复活
    assert.equal(g.state.context?.id, "boss");
    button(g, "interact");
    assert.equal(g.journey.region, "arena");
    assert.equal(g.state.defeated, true);
    assert.equal(g.state.boss, null);
    assert.equal(g.state.adds.length, 0);
    assert.equal(g.journey.projectiles.length, 0);
    assert.equal(g.state.cue, null);
  } finally {
    g.dispose();
  }
});

test("T-EDG-011 [反例2]: 非 Boss 战（野外普通遭遇）落败回营不破坏已解锁进度", () => {
  const g = new CampaignGame("low");
  try {
    assert.ok(g.load(loadFixture("earned-two-seal-great-bell-gate.json")));
    g.start();

    const snapshotBefore = {
      keys: [...g.journey.keys],
      clears: [...g.journey.clears],
      skills: [...g.journey.skills],
      flags: [...g.journey.flags],
      crystals: g.journey.crystals,
      equipment: { ...g.journey.equipment },
      puzzles: { ...g.journey.puzzles },
    };
    assert.ok(snapshotBefore.keys.length >= 2);
    assert.ok(snapshotBefore.clears.length >= 2);

    // 直接触发非 Boss 战落败（模拟野外/普通遭遇战回营）
    const s = g.state;
    g.journey.encounter = "field";
    s.hero.hp = 0;
    s.hero.phase = "dead";
    s.hero.phaseT = 0;
    s.hero.phaseDuration = 54;
    for (let i = 0; i < 65 && s.hero.phase === "dead"; i++) {
      g.step(input());
    }

    assert.equal(g.journey.region, "land");
    assert.equal(g.journey.encounter, null);
    assert.equal(s.hero.hp, 36);
    assert.deepEqual(g.journey.keys, snapshotBefore.keys);
    assert.deepEqual(g.journey.clears, snapshotBefore.clears);
    assert.deepEqual(g.journey.skills, snapshotBefore.skills);
    assert.deepEqual(g.journey.flags, snapshotBefore.flags);
    assert.equal(g.journey.crystals, snapshotBefore.crystals);
    assert.deepEqual(g.journey.equipment, snapshotBefore.equipment);
    assert.deepEqual(g.journey.puzzles, snapshotBefore.puzzles);
  } finally {
    g.dispose();
  }
});
