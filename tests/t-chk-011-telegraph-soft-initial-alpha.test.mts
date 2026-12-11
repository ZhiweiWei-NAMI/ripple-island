import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  chargeInk,
  releaseFraction,
  TELEGRAPH_INITIAL_FILL_ALPHA,
  TELEGRAPH_PEAK_FILL_ALPHA,
} from "../src/fx/warning-rim.ts";

type Vec4Out = {x:number;y:number;z:number;w:number;set:(a:number,b:number,c:number,d:number)=>void};

function sampleCharge(p:number, calm=false): {p:number;fillAlpha:number;rimPulse:number;pigmentDepth:number} {
  const out: Vec4Out = {
    x: 0, y: 0, z: 0, w: 0,
    set(a, b, c, d) {
      this.x = a;
      this.y = b;
      this.z = c;
      this.w = d;
    },
  };
  chargeInk(p, calm, out);
  return {p: out.x, fillAlpha: out.y, rimPulse: out.z, pigmentDepth: out.w};
}

/** Mirrors warningPigment(float deep) in src/fx/warning-rim.ts */
function warningPigmentRGB(deep:number): [number, number, number] {
  const a: [number, number, number] = [1.0, 0.561, 0.239];
  const b: [number, number, number] = [0.480, 0.026, 0.043];
  return [
    a[0] + (b[0] - a[0]) * deep,
    a[1] + (b[1] - a[1]) * deep,
    a[2] + (b[2] - a[2]) * deep,
  ];
}

function compositeRGB(
  ground: [number, number, number],
  wash: [number, number, number],
  alpha: number,
): [number, number, number] {
  return [
    ground[0] * (1 - alpha) + wash[0] * alpha,
    ground[1] * (1 - alpha) + wash[1] * alpha,
    ground[2] * (1 - alpha) + wash[2] * alpha,
  ];
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

test("T-CHK-011 positive: initial telegraph fill alpha in progress 0..0.1 stays soft translucent (0.12..0.28) with depthWrite disabled", () => {
  for (const calm of [false, true]) {
    for (const p of [0, 0.02, 0.05, 0.08, 0.1]) {
      const s = sampleCharge(p, calm);
      assert.ok(
        s.fillAlpha >= 0.12 && s.fillAlpha <= 0.28,
        `progress=${p} (calm=${calm}) fillAlpha=${s.fillAlpha.toFixed(4)} must stay in soft translucent range [0.12, 0.28]`
      );
      assert.equal(s.rimPulse, 0, `progress=${p} must not trigger late-stage rim flash early`);
    }
  }

  // Verify live ground telegraph shaders in FieldFX.tsx and bell-paper.ts disable depthWrite & tone mapping
  const fieldFxSrc = readFileSync(new URL("../src/fx/FieldFX.tsx", import.meta.url), "utf8");
  const floorGaugeMatMatch = fieldFxSrc.match(/name:'Moss · true amber ground footprint'[\s\S]*?\}\);/);
  assert.ok(floorGaugeMatMatch, "FieldFX floorGauge ShaderMaterial must exist");
  const floorGaugeMat = floorGaugeMatMatch[0];
  assert.match(floorGaugeMat, /transparent:\s*true/, "floorGauge must be transparent");
  assert.match(floorGaugeMat, /depthWrite:\s*false/, "floorGauge must disable depthWrite to preserve ground texture details");
  assert.match(floorGaugeMat, /depthTest:\s*true/, "floorGauge must keep depthTest enabled");
  assert.match(floorGaugeMat, /toneMapped:\s*false/, "floorGauge must disable toneMapped to prevent overexposure");

  const bellPaperSrc = readFileSync(new URL("../src/fx/bell-paper.ts", import.meta.url), "utf8");
  const bellMatMatch = bellPaperSrc.match(/name:'Purple Bell · planted bronze & empty quiet notch'[\s\S]*?\}\);/);
  assert.ok(bellMatMatch, "bellPaper ShaderMaterial must exist");
  assert.match(bellMatMatch[0], /transparent:\s*true/, "bellPaper must be transparent");
  assert.match(bellMatMatch[0], /depthWrite:\s*false/, "bellPaper must disable depthWrite to preserve floor details");
});

test("T-CHK-011 positive: initial telegraph remains visibly legible yet ground-preserving on both sunlit grass and dark dungeon stone", () => {
  const sunlitGrass: [number, number, number] = [0.46, 0.58, 0.30];
  const darkDungeonStone: [number, number, number] = [0.10, 0.09, 0.14];

  for (const p of [0, 0.05, 0.1]) {
    const s = sampleCharge(p, false);
    const wash = warningPigmentRGB(s.pigmentDepth);

    for (const [label, ground] of [
      ["sunlit grass", sunlitGrass],
      ["dark dungeon stone", darkDungeonStone],
    ] as const) {
      const blended = compositeRGB(ground, wash, s.fillAlpha);
      const delta = colorDistance(ground, blended);
      assert.ok(
        delta > 0.06,
        `initial telegraph at p=${p} on ${label} must remain visibly distinguishable (delta=${delta.toFixed(4)})`
      );
      assert.ok(
        1 - s.fillAlpha >= 0.80,
        `initial telegraph at p=${p} on ${label} must keep >= 80% ground texture visibility (remaining=${(1 - s.fillAlpha).toFixed(4)})`
      );
    }
  }
});

test("T-CHK-011 negative: initial alpha is strictly > 0 and < 0.35, clamps out-of-range inputs, and ramps smoothly with zero jumps", () => {
  // Out-of-range / boundary windup inputs
  for (const raw of [-0.5, -0.01, 0, releaseFraction(0, 48), releaseFraction(1, 48), 0.1]) {
    const s = sampleCharge(raw, false);
    assert.ok(s.fillAlpha > 0, `raw progress=${raw} fillAlpha must be strictly > 0 (never invisible)`);
    assert.ok(s.fillAlpha < 0.35, `raw progress=${raw} fillAlpha=${s.fillAlpha} must be strictly < 0.35 (never harsh/glaring)`);
  }

  // Smooth monotonic ramp from p = 0 to p = 0.30 with fine 0.005 steps (zero sudden jumps)
  let prev = sampleCharge(0, false).fillAlpha;
  assert.equal(prev, TELEGRAPH_INITIAL_FILL_ALPHA);
  for (let i = 1; i <= 60; i++) {
    const p = i * 0.005;
    const cur = sampleCharge(p, false).fillAlpha;
    assert.ok(cur >= prev, `fillAlpha must be non-decreasing at p=${p.toFixed(3)} (${prev} -> ${cur})`);
    assert.ok(
      cur - prev < 0.015,
      `fillAlpha must transition smoothly without jump at p=${p.toFixed(3)} (step delta=${(cur - prev).toFixed(5)})`
    );
    prev = cur;
  }

  // Preserve downstream ceiling (0.68 at p >= 0.9) so T-CHK-012/013/FieldFX normalization remain intact
  const peak = sampleCharge(0.9, false);
  assert.equal(peak.fillAlpha, TELEGRAPH_PEAK_FILL_ALPHA, "peak fillAlpha at p=0.9 must stay at 0.68");
});
