import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  chargeDeepening,
  chargeInk,
  ink01,
  releaseFraction,
  warningInkGLSL,
  warningPigmentColor,
  warningStrokeColor,
  type WarningRgb,
} from '../src/fx/warning-rim.ts';

type ChargeTuple = { p: number; fillAlpha: number; rimPulse: number; deep: number };

function sampleCharge(progress: number, calm = false): ChargeTuple {
  let out: ChargeTuple = { p: -1, fillAlpha: -1, rimPulse: -1, deep: -1 };
  chargeInk(progress, calm, {
    set(a, b, c, d) {
      out = { p: a, fillAlpha: b, rimPulse: c, deep: d };
    },
  });
  return out;
}

function luminance([r, g, b]: WarningRgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function rgbDistance(a: WarningRgb, b: WarningRgb): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function linearToSrgb(c: number): number {
  const x = Math.max(0, Math.min(1, c));
  return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
}

function rgbHueDeg([rLin, gLin, bLin]: WarningRgb): number {
  const r = linearToSrgb(rLin);
  const g = linearToSrgb(gLin);
  const b = linearToSrgb(bLin);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 1e-6) return 0;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

test('T-CHK-012 正例：50% 蓄力进度较 5% 初现态在填充色、描边色与不透明度上均显著单调加深', () => {
  const early = sampleCharge(0.05);
  const mid = sampleCharge(0.50);

  const fillEarly = warningPigmentColor(early.deep);
  const fillMid = warningPigmentColor(mid.deep);
  const strokeEarly = warningStrokeColor(early.deep);
  const strokeMid = warningStrokeColor(mid.deep);

  // 1. 填充与描边不透明度与加深权重明显提升
  assert.ok(mid.deep - early.deep >= 0.45, `expected deep jump >= 0.45, got ${mid.deep - early.deep}`);
  assert.ok(
    mid.fillAlpha - early.fillAlpha >= 0.30,
    `expected fillAlpha jump >= 0.30, got ${mid.fillAlpha - early.fillAlpha}`,
  );
  assert.ok(mid.fillAlpha >= 0.40, `expected 50% fillAlpha >= 0.40, got ${mid.fillAlpha}`);

  // 2. 填充与描边明度明显下降（肉眼一眼识别颜色加深）
  const fillLumEarly = luminance(fillEarly);
  const fillLumMid = luminance(fillMid);
  const strokeLumEarly = luminance(strokeEarly);
  const strokeLumMid = luminance(strokeMid);
  assert.ok(
    (fillLumEarly - fillLumMid) / fillLumEarly >= 0.45,
    `expected fill luminance drop >= 45%, got ${((fillLumEarly - fillLumMid) / fillLumEarly) * 100}%`,
  );
  assert.ok(
    (strokeLumEarly - strokeLumMid) / strokeLumEarly >= 0.35,
    `expected stroke luminance drop >= 35%, got ${((strokeLumEarly - strokeLumMid) / strokeLumEarly) * 100}%`,
  );

  // 3. 量化色差显著且色相从暖琥珀向橙红/深琥珀移动
  assert.ok(rgbDistance(fillEarly, fillMid) >= 0.35, `fill RGB delta too small: ${rgbDistance(fillEarly, fillMid)}`);
  assert.ok(
    rgbDistance(strokeEarly, strokeMid) >= 0.30,
    `stroke RGB delta too small: ${rgbDistance(strokeEarly, strokeMid)}`,
  );
  assert.ok(
    rgbHueDeg(fillMid) < rgbHueDeg(fillEarly) - 10,
    `expected hue shift toward orange-red: early=${rgbHueDeg(fillEarly)}°, mid=${rgbHueDeg(fillMid)}°`,
  );

  // 4. 在 [0, 0.90] 区间内严格单调加深，避免前 80% 停滞后瞬间突变
  let prevDeep = -1;
  let prevAlpha = -1;
  let prevFillLum = Infinity;
  let prevStrokeLum = Infinity;
  for (let i = 0; i <= 18; i++) {
    const p = i * 0.05;
    const c = sampleCharge(p);
    const fLum = luminance(warningPigmentColor(c.deep));
    const sLum = luminance(warningStrokeColor(c.deep));
    assert.ok(c.deep >= prevDeep, `deep regressed at p=${p}`);
    assert.ok(c.fillAlpha >= prevAlpha, `fillAlpha regressed at p=${p}`);
    assert.ok(fLum <= prevFillLum + 1e-9, `fill luminance increased at p=${p}`);
    assert.ok(sLum <= prevStrokeLum + 1e-9, `stroke luminance increased at p=${p}`);
    prevDeep = c.deep;
    prevAlpha = c.fillAlpha;
    prevFillLum = fLum;
    prevStrokeLum = sLum;
  }
});

test('T-CHK-012 正例：5% -> 50% -> 90% 形成清晰三段梯度，50% 为醒目中危且为 90% 深红急闪留出充足警示空间', () => {
  const s05 = sampleCharge(0.05);
  const s50 = sampleCharge(0.50);
  const s90 = sampleCharge(0.90);

  const fill05 = warningPigmentColor(s05.deep);
  const fill50 = warningPigmentColor(s50.deep);
  const fill90 = warningPigmentColor(s90.deep);

  const stroke05 = warningStrokeColor(s05.deep);
  const stroke50 = warningStrokeColor(s50.deep);
  const stroke90 = warningStrokeColor(s90.deep);

  // 三段 deepening 梯度严格分离，且 50% 不提前触顶
  assert.ok(s05.deep < 0.15, `5% deep should remain early amber: ${s05.deep}`);
  assert.ok(s50.deep >= 0.48 && s50.deep <= 0.72, `50% deep should sit in mid-danger band: ${s50.deep}`);
  assert.equal(s90.deep, 1);

  // 50% 到 90% 之间仍有显著色差、明度下降与不透明度提升
  assert.ok(rgbDistance(fill50, fill90) >= 0.20, `insufficient 50%->90% fill headroom: ${rgbDistance(fill50, fill90)}`);
  assert.ok(
    rgbDistance(stroke50, stroke90) >= 0.20,
    `insufficient 50%->90% stroke headroom: ${rgbDistance(stroke50, stroke90)}`,
  );
  assert.ok(luminance(fill05) > luminance(fill50) && luminance(fill50) > luminance(fill90));
  assert.ok(luminance(stroke05) > luminance(stroke50) && luminance(stroke50) > luminance(stroke90));
  assert.ok(s90.fillAlpha - s50.fillAlpha >= 0.20);

  // 边界守卫：不越界改动 T-CHK-011 初始透明度 (p=0 => 0.10) 与 T-CHK-013 脉冲区间 (50% 时 rimPulse=0)
  const s00 = sampleCharge(0);
  assert.equal(s00.fillAlpha, 0.10);
  assert.equal(s50.rimPulse, 0);
  assert.ok(sampleCharge(0.8875, false).rimPulse > 0.9);
});

test('T-CHK-012 负例守卫：异常进度 (<0, >1, NaN, ±Infinity) 安全钳制，不产生非法色值或溢出不透明度', () => {
  const badInputs = [-5, -0.001, 1.001, 99, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const raw of badInputs) {
    const clamped = ink01(raw);
    assert.ok(Number.isFinite(clamped) && clamped >= 0 && clamped <= 1, `ink01(${raw}) invalid: ${clamped}`);

    const c = sampleCharge(raw);
    for (const [label, val] of Object.entries(c)) {
      assert.ok(Number.isFinite(val) && val >= 0 && val <= 1, `chargeInk(${raw}).${label} invalid: ${val}`);
    }

    const fill = warningPigmentColor(chargeDeepening(raw));
    const stroke = warningStrokeColor(chargeDeepening(raw));
    for (const ch of [...fill, ...stroke]) {
      assert.ok(Number.isFinite(ch) && ch >= 0 && ch <= 1, `illegal RGB channel ${ch} for input ${raw}`);
    }
  }

  // releaseFraction 对异常 elapsed / span 安全钳制
  assert.equal(releaseFraction(Number.NaN, 60), 0);
  assert.equal(releaseFraction(30, Number.NaN), 0);
  assert.equal(releaseFraction(-10, 60), 0);
  assert.equal(releaseFraction(120, 60), 1);
  assert.equal(releaseFraction(Number.POSITIVE_INFINITY, 60), 1);
  assert.equal(releaseFraction(Number.NEGATIVE_INFINITY, 60), 0);
  assert.equal(releaseFraction(30, Number.POSITIVE_INFINITY), 0);
});

test('T-CHK-012 着色器接入校验：warningInkGLSL 与 FieldFX / bell-paper 同步使用 warningPigment 与 warningStroke', () => {
  assert.match(warningInkGLSL, /vec3 warningPigment\(float deep\)/);
  assert.match(warningInkGLSL, /vec3 warningStroke\(float deep\)/);
  assert.match(warningInkGLSL, /clamp\(deep,0\.,1\.\)/);

  const fieldFx = readFileSync(new URL('../src/fx/FieldFX.tsx', import.meta.url), 'utf8');
  const bellPaper = readFileSync(new URL('../src/fx/bell-paper.ts', import.meta.url), 'utf8');
  assert.match(fieldFx, /warningPigment\(uCharge\.w\)/);
  assert.match(fieldFx, /warningStroke\(uCharge\.w\)/);
  assert.match(bellPaper, /warningPigment\(uCharge\.w\)/);
  assert.match(bellPaper, /warningStroke\(uCharge\.w\)/);
});
