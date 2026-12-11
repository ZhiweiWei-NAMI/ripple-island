import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import type { Feedback, GameState, Pawn, V2 } from "../src/game/contract.ts";
import { bossBandStore, shellSlotState } from "../src/presentation/boss-band-model.ts";
import { readFlair } from "../src/presentation/combat-receipts-model.ts";
import {
  CRAB_ARMOR_SPARK_PALETTE,
  SHELL_CLINK_SECONDS,
  attenuateCrabShellDamage,
  crabShellVoice,
  drawCrabShellSparks,
  isCrabArmorGuarded,
  synthesizeShellClink,
} from "../src/fx/crab-shell-feedback.ts";
import { fixture, mount, replay } from "./armor-019-play.ts";
import { button, goSite } from "./route-tools.ts";

await readyPhysics();
const hand = fixture("guard-019-moon.json");

function watch(game: { state: GameState; bossShellLayers?: number | null }) {
  let send = () => {};
  const store = bossBandStore(game, (cb) => {
    send = cb;
    return () => {
      send = () => {};
    };
  });
  const off = store.subscribe(() => {});
  return { read: store.read, step: () => send(), off };
}

class CrabProbeGame extends CampaignGame {
  probeDealt(baseHit: number, target: Pawn, point: V2 = { x: target.x, z: target.z }) {
    return this.dealt(baseHit, target, point);
  }
  probeTagOrdinary(e: Feedback, target: Pawn) {
    this.tagOrdinaryReceipt(e, target);
  }
  setStoryShield(layers: number) {
    (this as unknown as { shieldArmor: number }).shieldArmor = layers;
  }
}

test("T-ISL2-014 positive: crab-king starts at HP 120 with shieldArmor=2 and renders 2 blue shield emblems that decrement to 0", () => {
  const r = hand["moon-first-ordinary-block"];
  const game = mount(r, "boss");
  const feed = watch(game);
  try {
    button(game, "interact");
    feed.step();

    const boss = game.state.boss!;
    assert.equal(boss.id, "crab-king");
    assert.equal(boss.hp, 120);
    assert.equal(boss.maxHp, 120);
    assert.equal(game.bossShellLayers, 2);

    const band = feed.read()!;
    assert.equal(band.name, "潮壳王·拍浪蟹");
    assert.equal(band.hp, 120);
    assert.equal(band.max, 120);
    assert.equal(band.layers, 2);
    assert.equal(band.maxLayers, 2);
    assert.equal(band.flying, 0);
    assert.equal(shellSlotState(1, band.layers!, band.flying), "whole");
    assert.equal(shellSlotState(2, band.layers!, band.flying), "whole");

    // Verify blue hard-shell emblem rendering markup & attenuated gray CSS exist
    const bossBandSrc = readFileSync(new URL("../src/presentation/BossBand.tsx", import.meta.url), "utf8");
    const receiptsCss = readFileSync(new URL("../src/presentation/combat-receipts.css", import.meta.url), "utf8");
    assert.match(bossBandSrc, /#3b859c/);
    assert.match(bossBandSrc, /#7ec8d1/);
    assert.match(bossBandSrc, /#266175/);
    assert.match(bossBandSrc, /硬壳护甲：\$\{v\.layers\}\/\$\{v\.maxLayers\} 层/);
    assert.match(receiptsCss, /\.ri-combat-crab-armor\{[^}]*color:#a6a9ad/);

    // Live 2 -> 1 -> 0 shield decrement in real rematch replay
    const real = hand["moon-two-plates"];
    assert.ok(game.load(real.book));
    game.start();
    button(game, "interact");
    feed.step();
    assert.equal(feed.read()?.layers, 2);

    const z = replay(game, real.legs);
    feed.step();
    assert.deepEqual(
      z.events.filter((e) => e.armorBreak).map((e) => e.armorBreak!.after),
      [1, 0],
    );
    assert.equal(game.bossShellLayers, 0);
    assert.equal(feed.read()?.layers, 0);
    assert.equal(shellSlotState(1, 0, 0), "empty");
    assert.equal(shellSlotState(2, 0, 0), "empty");
  } finally {
    feed.off();
    game.dispose();
  }
});

test("T-ISL2-014 positive: armored ordinary hit triggers attenuated damage, gray crab-armor popup, metallic sparks, and shell-clink audio", () => {
  // 1. Real frontal windup block while shieldArmor=2
  const r = hand["moon-first-ordinary-block"];
  const game = mount(r, "boss");
  try {
    button(game, "interact");
    const z = replay(game, r.legs);
    const blockEvt = z.events.find((e) => e.kind === "block" && e.sourceId === "crab-king");
    assert.ok(blockEvt, "expected frontal windup block event on crab-king");
    assert.equal(blockEvt.moonShellCut, "guarded");
    assert.equal(isCrabArmorGuarded(blockEvt), true);
    assert.equal(crabShellVoice(blockEvt), "shell-clink");

    const blockFlair = readFlair(blockEvt, game.state);
    assert.deepEqual(blockFlair, {
      who: "crab-king",
      kind: "crab-armor",
      text: "0",
      desc: "硬壳挡住了这一击，伤害为零",
    });

    const blockStrokes: { color: string; alpha: number }[] = [];
    const drewBlock = drawCrabShellSparks(blockEvt, 1, (_x, _y, _xx, _yy, _w, color, alpha) => {
      blockStrokes.push({ color, alpha });
    });
    assert.equal(drewBlock, true);
    assert.ok(blockStrokes.length >= 15, "expected radiating metallic spark strokes");
    assert.ok(blockStrokes.some((s) => s.color === "#ffd27d"));
    assert.ok(blockStrokes.some((s) => s.color === "#f4fdff"));
    assert.ok(blockStrokes.some((s) => s.color === "#7ec8d1"));
  } finally {
    game.dispose();
  }

  // 2. Neutral-phase ordinary slash with shieldArmor=2 vs shieldArmor=0: 50% attenuation + gray popup + sparks + metallic clink
  const probe = new CrabProbeGame("low");
  try {
    assert.ok(probe.load(r.book));
    probe.start();
    button(probe, "interact");
    const boss = probe.state.boss!;
    boss.phase = "idle";
    assert.equal(probe.bossShellLayers, 2);

    const armoredDamage = attenuateCrabShellDamage(probe.probeDealt(12, boss), boss, probe.bossShellLayers);
    probe.setStoryShield(0);
    const unarmoredDamage = attenuateCrabShellDamage(probe.probeDealt(12, boss), boss, probe.bossShellLayers);
    assert.ok(armoredDamage > 0 && armoredDamage < unarmoredDamage, "armored neutral slash must be attenuated");
    assert.equal(armoredDamage, Math.max(1, Math.round(unarmoredDamage * 0.5)));

    // Restore shieldArmor=2 and verify receipt tagging -> gray popup + sparks + clink
    probe.setStoryShield(2);
    const guardedHit: Feedback = {
      id: 901,
      epoch: probe.state.epoch,
      tick: probe.state.tick,
      kind: "hit",
      source: "hero",
      target: "boss",
      targetId: "crab-king",
      x: boss.x,
      y: 0.9,
      z: boss.z,
      nx: 1,
      nz: 0,
      variant: 0,
      bladeActionId: 1,
      health: { before: 120, after: 120 - armoredDamage, owner: "crab-king" },
    };
    probe.probeTagOrdinary(guardedHit, boss);
    assert.equal(guardedHit.moonShellCut, "guarded");
    assert.equal(isCrabArmorGuarded(guardedHit), true);
    assert.equal(crabShellVoice(guardedHit), "shell-clink");

    const flair = readFlair(guardedHit, probe.state);
    assert.equal(flair?.kind, "crab-armor");
    assert.equal(flair?.text, `−${armoredDamage}`);

    const strokes: string[] = [];
    assert.equal(
      drawCrabShellSparks(guardedHit, 2, (_x, _y, _xx, _yy, _w, color) => {
        strokes.push(color);
      }),
      true,
    );
    assert.ok(strokes.length >= 15);
    assert.ok(CRAB_ARMOR_SPARK_PALETTE.length >= 3);
  } finally {
    probe.dispose();
  }

  // 3. Synthesized metallic clink audio waveform sanity check
  const wav = synthesizeShellClink(22050);
  const samples = wav.channels[0];
  assert.equal(wav.sampleRate, 22050);
  assert.equal(samples.length, Math.ceil(22050 * SHELL_CLINK_SECONDS));
  let peak = 0;
  let zeroCrossings = 0;
  for (let i = 1; i < samples.length; i++) {
    peak = Math.max(peak, Math.abs(samples[i]));
    if ((samples[i - 1] >= 0 && samples[i] < 0) || (samples[i - 1] < 0 && samples[i] >= 0)) {
      zeroCrossings++;
    }
  }
  assert.ok(peak > 0.2, `expected audible metallic clink peak > 0.2, got ${peak}`);
  const approxHz = (zeroCrossings / 2) / SHELL_CLINK_SECONDS;
  assert.ok(approxHz > 1200, `expected bright metallic high-frequency tone (>1200 Hz), got ${approxHz.toFixed(1)} Hz`);
});

test("T-ISL2-014 negative: once shieldArmor reaches 0, ordinary slash restores full white damage with no metallic clink or shell sparks", () => {
  const r = hand["moon-first-ordinary-block"];
  const probe = new CrabProbeGame("low");
  try {
    assert.ok(probe.load(r.book));
    probe.start();
    button(probe, "interact");
    const boss = probe.state.boss!;
    boss.phase = "idle";
    probe.setStoryShield(0);
    assert.equal(probe.bossShellLayers, 0);

    const fullDamage = attenuateCrabShellDamage(probe.probeDealt(12, boss), boss, probe.bossShellLayers);
    const unarmoredHit: Feedback = {
      id: 902,
      epoch: probe.state.epoch,
      tick: probe.state.tick,
      kind: "hit",
      source: "hero",
      target: "boss",
      targetId: "crab-king",
      x: boss.x,
      y: 0.9,
      z: boss.z,
      nx: 1,
      nz: 0,
      variant: 0,
      bladeActionId: 2,
      health: { before: 120, after: 120 - fullDamage, owner: "crab-king" },
    };
    probe.probeTagOrdinary(unarmoredHit, boss);
    assert.equal(unarmoredHit.moonShellCut, undefined);
    assert.equal(isCrabArmorGuarded(unarmoredHit), false);
    assert.equal(crabShellVoice(unarmoredHit), undefined);

    const flair = readFlair(unarmoredHit, probe.state);
    assert.equal(flair?.kind, "enemy");
    assert.equal(flair?.text, `−${fullDamage}`);

    let sparkCount = 0;
    assert.equal(
      drawCrabShellSparks(unarmoredHit, 1, () => {
        sparkCount++;
      }),
      false,
    );
    assert.equal(sparkCount, 0);
  } finally {
    probe.dispose();
  }
});

test("T-ISL2-014 negative: unarmored bosses and field foes never show blue shield emblems or trigger crab-armor feedback", () => {
  const game = new CampaignGame("low");
  const feed = watch(game);
  try {
    game.start();
    goSite(game, "boss");
    button(game, "interact");
    feed.step();

    const mossBoss = game.state.boss!;
    assert.equal(mossBoss.id, "moss-king");
    assert.equal(game.bossShellLayers, null);
    assert.equal(feed.read()?.layers, null);
    assert.equal(feed.read()?.maxLayers, 0);

    const mossHit: Feedback = {
      id: 903,
      epoch: game.state.epoch,
      tick: game.state.tick,
      kind: "hit",
      source: "hero",
      target: "boss",
      targetId: "crab-king" === mossBoss.id ? "crab-king" : "moss-king",
      x: mossBoss.x,
      y: 0.9,
      z: mossBoss.z,
      nx: 1,
      nz: 0,
      variant: 0,
      bladeActionId: 3,
      health: { before: 104, after: 92, owner: "moss-king" },
    };
    assert.equal(isCrabArmorGuarded(mossHit), false);
    assert.equal(crabShellVoice(mossHit), undefined);
    assert.equal(readFlair(mossHit, game.state)?.kind, "enemy");
    assert.equal(drawCrabShellSparks(mossHit, 1, () => {}), false);
  } finally {
    feed.off();
    game.dispose();
  }
});
