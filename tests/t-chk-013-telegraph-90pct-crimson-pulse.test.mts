import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  CRITICAL_WARNING_THRESHOLD,
  chargeInk,
  isCriticalWarning,
  warningInkGLSL,
  warningOuterRimGeometry,
  warningPigmentRGB,
  warningRimPulse,
} from "../src/fx/warning-rim.ts";

function sampleCharge(p: number, calm = false) {
  const out = { x: -1, y: -1, z: -1, w: -1 };
  chargeInk(p, calm, {
    set(a, b, c, d) {
      out.x = a;
      out.y = b;
      out.z = c;
      out.w = d;
    },
  });
  return out;
}

function rgbDist(a: [number, number, number], b: [number, number, number]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

test("T-CHK-013 正例1: 进度 >= 90% 时底圈明确切换为高危深红（crimson），与 50% 阶段存在清晰色阶跃升", () => {
  assert.equal(CRITICAL_WARNING_THRESHOLD, 0.9);
  const mid = sampleCharge(0.5);
  const pre = sampleCharge(0.89);
  const crit90 = sampleCharge(0.9);
  const crit95 = sampleCharge(0.95);
  const crit100 = sampleCharge(1.0);

  const midRGB = warningPigmentRGB(mid.w);
  const preRGB = warningPigmentRGB(pre.w);
  const crit90RGB = warningPigmentRGB(crit90.w);
  const crit100RGB = warningPigmentRGB(crit100.w);

  assert.equal(isCriticalWarning(0.9), true);
  assert.equal(isCriticalWarning(0.95), true);
  assert.equal(isCriticalWarning(1.0), true);
  assert.ok(crit90.w >= 0.92 && crit95.w >= 0.96 && crit100.w === 1.0);

  // 高危深红特征：高红占比、极低绿通道、蓝略高于绿呈现深绯红（crimson）色相
  assert.ok(crit90RGB[0] > 0.5 && crit90RGB[1] < 0.03 && crit90RGB[2] > crit90RGB[1]);
  assert.ok(crit90RGB[0] / crit90RGB[1] > 20, "90% 深红应具有显著高红绿比");
  assert.deepEqual(crit90RGB, crit100RGB);

  // 与 50% 阶段（橙朱色）及 89% 临门前存在清晰色值阶跃
  const stepFrom50 = rgbDist(midRGB, crit90RGB);
  const stepFrom89 = rgbDist(preRGB, crit90RGB);
  assert.ok(stepFrom50 > 0.28, `90% 深红与 50% 色差应清晰可辨，实际 ${stepFrom50.toFixed(3)}`);
  assert.ok(stepFrom89 > 0.20, `90% 阈值处应出现明确深红阶跃，实际 ${stepFrom89.toFixed(3)}`);

  // GLSL 与 CPU 镜像一致
  assert.match(warningInkGLSL, /smoothstep\(\.84,\.92,deep\)/);
  assert.match(warningInkGLSL, /vec3\(\.540,\.018,\.042\)/);
});

test("T-CHK-013 正例2: 进度 >= 90% 时外圈触发高频双峰脉冲急闪，且低画质下同样保留急闪信号", () => {
  const p90 = warningRimPulse(0.9, false);
  const peak1 = warningRimPulse(0.925, false);
  const valley = warningRimPulse(0.95, false);
  const peak2 = warningRimPulse(0.975, false);

  assert.ok(p90 >= 0.25, "到达 90% 瞬间即进入外圈急闪激活态");
  assert.ok(peak1 > 0.99 && peak2 > 0.99, "90%~100% 窗口内应形成两次清晰峰值急闪");
  assert.ok(valley < 0.35 && peak1 - valley >= 0.7, "脉冲振幅应足够大以给出明确闪避信号");

  // 减少动态偏好（calm=true）下保持平滑增强而不高频频闪
  const c90 = warningRimPulse(0.9, true);
  const c95 = warningRimPulse(0.95, true);
  const c100 = warningRimPulse(1.0, true);
  assert.ok(c90 >= 0.4 && c95 > c90 && c100 === 1.0);

  // FieldFX 着色器将 critPulse 直接绑定到外圈边缘与不透明度，不受 low 画质屏蔽
  const fxSource = fs.readFileSync(new URL("../src/fx/FieldFX.tsx", import.meta.url), "utf8");
  assert.match(fxSource, /float critPulse=uCharge\.z\*\(1\.-uActive\);/);
  assert.match(fxSource, /vec3 rimCol=mix\(brick,vec3\(\.88,\.045,\.085\),step\(\.01,critPulse\)\);/);
  assert.match(fxSource, /\(\.94\+\.06\*critPulse\)\*edge/);
});

test("T-CHK-013 正例3: 外圈脉冲缩放严格约束在真实伤圈内侧，且底圈不透明度不遮挡怪物起手动作", () => {
  const fxSource = fs.readFileSync(new URL("../src/fx/FieldFX.tsx", import.meta.url), "utf8");
  assert.match(fxSource, /if\(d>=0\.\)discard;/, "着色器必须严格裁切真实伤圈外缘 d >= 0");

  const normalRim = warningOuterRimGeometry(0.5, false);
  const peakRim = warningOuterRimGeometry(0.925, false);

  assert.ok(peakRim.halfWidth > normalRim.halfWidth, "90% 急闪峰值应显著增宽外圈可读性");
  assert.ok(peakRim.opacity > normalRim.opacity && peakRim.opacity <= 1.0);
  assert.ok(peakRim.inset >= 0.02, "外圈脉冲中心必须严格停留在真实伤圈内侧，不突破外缘");

  // 底圈填充透明度最高 <= 0.68，不遮挡怪物本体起手动作
  for (const p of [0, 0.5, 0.89, 0.9, 0.925, 0.975, 1.0]) {
    const c = sampleCharge(p, false);
    assert.ok(c.y <= 0.6801, `进度 ${p} 下底圈填充透明度 ${c.y} 过高，可能遮挡怪物起手`);
  }
});

test("T-CHK-013 负例守卫1: 进度 < 90% 时绝不提前触发 90% 急闪或深红临界态", () => {
  for (const p of [0, 0.1, 0.5, 0.75, 0.85, 0.88, 0.89, 0.899]) {
    assert.equal(isCriticalWarning(p), false, `进度 ${p} 不应判定为 90% 临界态`);
    assert.equal(warningRimPulse(p, false), 0, `进度 ${p} 下普通模式绝不能提前触发外圈急闪`);
    assert.equal(warningRimPulse(p, true), 0, `进度 ${p} 下减动效模式绝不能提前触发外圈急闪`);
    const c = sampleCharge(p, false);
    assert.equal(c.z, 0, `进度 ${p} 下 uCharge.z 必须严格为 0`);
    assert.ok(c.w < 0.8, `进度 ${p} 下 deep=${c.w} 不应提前进入深红临界区间`);
    const rgb = warningPigmentRGB(c.w);
    assert.ok(rgb[1] > 0.15, `进度 ${p} 下不应提前切为深红，绿通道应保持橙暖色范围`);
  }
});

test("T-CHK-013 负例守卫2: 蓄力归零重置后脉冲相位与颜色恢复默认初始态", () => {
  const out = { x: 0, y: 0, z: 0, w: 0 };
  const target = {
    set(a: number, b: number, c: number, d: number) {
      out.x = a;
      out.y = b;
      out.z = c;
      out.w = d;
    },
  };

  // 先推进到 97.5% 高危深红峰值急闪态
  chargeInk(0.975, false, target);
  assert.ok(out.z > 0.99 && out.w > 0.95);

  // 蓄力归零重置
  chargeInk(0, false, target);
  assert.equal(out.x, 0);
  assert.ok(Math.abs(out.y - 0.1) < 1e-9);
  assert.equal(out.z, 0);
  assert.equal(out.w, 0);
  assert.deepEqual(warningPigmentRGB(out.w), [1, 0.561, 0.239]);

  // 确认 FieldFX 在预警取消/清零时显式调用 chargeInk(0, ...) 重置 uniform
  const fxSource = fs.readFileSync(new URL("../src/fx/FieldFX.tsx", import.meta.url), "utf8");
  assert.match(fxSource, /if\(!q\)\{[^}]*chargeInk\(0,false,mat\.uniforms\.uCharge\.value\);return\}/);
});
