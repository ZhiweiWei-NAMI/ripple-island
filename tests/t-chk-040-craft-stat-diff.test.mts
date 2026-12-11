import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshJourney, ITEMS, type Journey } from "../src/game/campaign-types.ts";
import { armorFactor, dealtDamage, receivedDamage, weaponFactor } from "../src/game/equipment-stats.ts";
import {
  diffTone,
  gearComparison,
  signedNumber,
  signedPercent,
} from "../src/presentation/gear-comparison-model.ts";

test("T-CHK-040 正例：武器与护具打造对比直接复用实战攻防公式并输出清晰有符号差值", () => {
  const j: Journey = freshJourney();
  j.tone = "wind";
  j.assist = false;
  j.blessing = 0;

  // Weapon upgrade: 0 (木桨短刃) -> 5 (风灯流刃)
  const wUp = gearComparison(j, "weapon", 5);
  assert.equal(wUp.currentName, ITEMS.weapon[0]);
  assert.equal(wUp.targetName, ITEMS.weapon[5]);
  assert.equal(wUp.isWorn, false);
  assert.equal(wUp.statusLabel, "攻击提升");
  assert.equal(wUp.statusTone, "up");
  assert.ok(wUp.stat);
  assert.equal(wUp.stat.metric, "attack");
  assert.equal(wUp.stat.before, weaponFactor(0) - 1);
  assert.equal(wUp.stat.after, weaponFactor(5) - 1);
  assert.equal(wUp.stat.deltaText, "+35%");
  assert.equal(wUp.stat.tone, "up");
  assert.equal(wUp.stat.sampleBefore, dealtDamage(12, 0, "wind"));
  assert.equal(wUp.stat.sampleAfter, dealtDamage(12, 5, "wind"));
  assert.equal(wUp.stat.sampleDelta, dealtDamage(12, 5, "wind") - dealtDamage(12, 0, "wind"));
  assert.equal(wUp.stat.sampleDeltaText, signedNumber(wUp.stat.sampleDelta));
  assert.ok(wUp.stat.sampleDeltaText.startsWith("+"));
  assert.equal(wUp.stat.sampleTone, "up");

  // Armor upgrade: 0 (草编斗篷) -> 4 (枫漆轻甲), under tide + 2 blessing
  j.tone = "tide";
  j.assist = true;
  j.blessing = 2;
  const aUp = gearComparison(j, "armor", 4);
  assert.equal(aUp.currentName, ITEMS.armor[0]);
  assert.equal(aUp.targetName, ITEMS.armor[4]);
  assert.equal(aUp.statusLabel, "防御提升");
  assert.equal(aUp.statusTone, "up");
  assert.ok(aUp.stat);
  assert.equal(aUp.stat.metric, "defense");
  assert.equal(aUp.stat.before, 1 - armorFactor(0));
  assert.equal(aUp.stat.after, 1 - armorFactor(4));
  assert.equal(aUp.stat.deltaText, "+22%");
  assert.equal(aUp.stat.tone, "up");
  assert.equal(aUp.stat.sampleBefore, receivedDamage(24, 0, "tide", true, 2));
  assert.equal(aUp.stat.sampleAfter, receivedDamage(24, 4, "tide", true, 2));
  assert.equal(
    aUp.stat.sampleDelta,
    receivedDamage(24, 4, "tide", true, 2) - receivedDamage(24, 0, "tide", true, 2),
  );
  assert.ok(aUp.stat.sampleDelta < 0);
  assert.ok(aUp.stat.sampleDeltaText.startsWith("-"));
  // Lower incoming damage is a positive defensive gain
  assert.equal(aUp.stat.sampleTone, "up");
});

test("T-CHK-040 多槽位与空槽/初始裸装适配：同槽位独立对比且零 NaN/undefined", () => {
  const j: Journey = freshJourney();
  j.equipment.weapon = 3;
  j.equipment.armor = 0;
  j.equipment.hat = -1;

  // Armor slot compares strictly against armor=0, unaffected by weapon=3
  const armorCmp = gearComparison(j, "armor", 2);
  assert.equal(armorCmp.worn, 0);
  assert.equal(armorCmp.currentName, ITEMS.armor[0]);
  assert.equal(armorCmp.stat!.deltaText, "+11%");
  assert.equal(armorCmp.stat!.tone, "up");

  // Empty weapon slot (-1) or corrupted NaN slot falls back cleanly to rank 0 baseline
  const emptyWeaponJourney: Journey = {
    ...freshJourney(),
    equipment: { weapon: -1, armor: -1, charm: 0, hat: -1 },
  };
  const fromBareWeapon = gearComparison(emptyWeaponJourney, "weapon", 2);
  assert.equal(fromBareWeapon.currentName, "未装备");
  assert.equal(fromBareWeapon.targetName, ITEMS.weapon[2]);
  assert.equal(fromBareWeapon.isWorn, false);
  assert.ok(Number.isFinite(fromBareWeapon.stat!.before));
  assert.ok(Number.isFinite(fromBareWeapon.stat!.after));
  assert.ok(Number.isFinite(fromBareWeapon.stat!.delta));
  assert.equal(fromBareWeapon.stat!.deltaText, "+14%");
  assert.doesNotMatch(fromBareWeapon.stat!.deltaText, /NaN|undefined/);
  assert.doesNotMatch(fromBareWeapon.stat!.sampleDeltaText, /NaN|undefined/);

  const fromBareArmor = gearComparison(emptyWeaponJourney, "armor", 1);
  assert.equal(fromBareArmor.currentName, "未装备");
  assert.equal(fromBareArmor.stat!.before, 0);
  assert.equal(fromBareArmor.stat!.deltaText, "+5.5%");
  assert.equal(fromBareArmor.stat!.tone, "up");

  // Bare hat (-1) vs target hat (0)
  const hatCmp = gearComparison(j, "hat", 0);
  assert.equal(hatCmp.currentName, "未戴纸帽");
  assert.equal(hatCmp.targetName, ITEMS.hat[0]);
  assert.equal(hatCmp.stat, null);
  assert.equal(hatCmp.statusLabel, "攻防持平（0）");
  assert.equal(hatCmp.statusTone, "same");

  // Guard signed formatting helpers against NaN / -0
  assert.equal(signedPercent(NaN), "0%");
  assert.equal(signedPercent(-0), "0%");
  assert.equal(signedNumber(NaN), "0");
  assert.equal(signedNumber(-0), "0");
  assert.equal(diffTone(NaN), "same");
});

test("T-CHK-040 负例守卫：当前已穿戴显示持平(0)，低阶装备显示负差值且绝不标绿", () => {
  const j: Journey = freshJourney();
  j.owned.weapon = [0, 1, 2, 3, 4];
  j.owned.armor = [0, 1, 2, 3, 4];
  j.owned.hat = [0];
  j.equipment = { weapon: 4, armor: 4, charm: 0, hat: 0 };
  j.tone = "wind";
  j.assist = false;

  // 1. Currently worn items across all slots must show 当前已穿戴 · 持平（0） and tone="same"
  for (const [slot, idx] of [
    ["weapon", 4],
    ["armor", 4],
    ["charm", 0],
    ["hat", 0],
  ] as const) {
    const wornCmp = gearComparison(j, slot, idx);
    assert.equal(wornCmp.isWorn, true);
    assert.equal(wornCmp.statusLabel, "当前已穿戴 · 持平（0）");
    assert.equal(wornCmp.statusTone, "same");
    if (wornCmp.stat) {
      assert.equal(wornCmp.stat.delta, 0);
      assert.equal(wornCmp.stat.deltaText, "0%");
      assert.equal(wornCmp.stat.tone, "same");
      assert.equal(wornCmp.stat.sampleDelta, 0);
      assert.equal(wornCmp.stat.sampleDeltaText, "0");
      assert.equal(wornCmp.stat.sampleTone, "same");
    }
  }

  // 2. Lower-tier unequipped weapon (wearing 4, viewing 1) -> negative delta & warning tone
  const wDown = gearComparison(j, "weapon", 1);
  assert.equal(wDown.isWorn, false);
  assert.equal(wDown.statusLabel, "攻击下降");
  assert.equal(wDown.statusTone, "down");
  assert.notEqual(wDown.statusTone, "up");
  assert.equal(wDown.stat!.deltaText, "-21%");
  assert.equal(wDown.stat!.tone, "down");
  assert.ok(wDown.stat!.sampleDelta < 0);
  assert.ok(wDown.stat!.sampleDeltaText.startsWith("-"));
  assert.equal(wDown.stat!.sampleTone, "down");

  // 3. Lower-tier unequipped armor (wearing 4, viewing 1) -> negative defense & higher damage taken (both "down")
  const aDown = gearComparison(j, "armor", 1);
  assert.equal(aDown.isWorn, false);
  assert.equal(aDown.statusLabel, "防御下降");
  assert.equal(aDown.statusTone, "down");
  assert.notEqual(aDown.statusTone, "up");
  assert.equal(aDown.stat!.deltaText, "-16.5%");
  assert.equal(aDown.stat!.tone, "down");
  assert.ok(aDown.stat!.sampleDelta > 0);
  assert.ok(aDown.stat!.sampleDeltaText.startsWith("+"));
  assert.equal(aDown.stat!.sampleTone, "down");
});

test("T-CHK-040 组件与样式契约：显式绑定差值属性并严格区分正/平/负三态配色", () => {
  const tsx = readFileSync(new URL("../src/presentation/GearComparison.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/presentation/gear-studio.css", import.meta.url), "utf8");

  assert.match(tsx, /data-diff-tone=\{d\.statusTone\}/);
  assert.match(tsx, /data-gear-worn=\{d\.isWorn\}/);
  assert.match(tsx, /data-gear-delta=\{stat\.deltaText\}/);
  assert.match(tsx, /data-sample-delta=\{stat\.sampleDeltaText\}/);
  assert.match(tsx, /\{d\.statusLabel\}/);

  const upRule = css.match(/\.gear-delta\[data-diff-tone="up"\]\{([^}]+)\}/)?.[1] ?? "";
  const sameRule = css.match(/\.gear-delta\[data-diff-tone="same"\]\{([^}]+)\}/)?.[1] ?? "";
  const downRule = css.match(/\.gear-delta\[data-diff-tone="down"\]\{([^}]+)\}/)?.[1] ?? "";
  assert.ok(upRule.includes("color:#1f5a38"), "up delta should use positive green ink");
  assert.ok(sameRule.includes("color:#575a48"), "same delta should use neutral ink");
  assert.ok(downRule.includes("color:#9a3320"), "down delta should use warning red/rust ink");
  assert.notEqual(upRule, downRule, "negative delta styling must not reuse positive green styling");
});
