/**
 * A055 风灯砂 (Wind Lantern Sand) — Procedural Origami 3D Gathering Node
 * Pure-code Three.js WebGL2 folded-paper asset for Wind Lantern Island.
 * License: Apache-2.0
 */
import * as THREE from 'three';
import rawAssetConfig from './asset.json';

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends ReadonlyArray<infer U>
    ? ReadonlyArray<U>
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

export type WindLanternSandGatherState = 'intact' | 'depleted';

export interface SurfaceFeedbackState {
  telegraph: number;
  hitFlash: number;
}

export interface WindLanternSandPalette {
  pouchLight: string;
  pouchMid: string;
  pouchShadow: string;
  pouchInterior: string;
  cutEdge: string;
  cutEdgeShade: string;
  emblemRed: string;
  emblemRedShade: string;
  sandBright: string;
  sandMid: string;
  sandDeep: string;
  sandShadow: string;
  residualSand: string;
  telegraph: string;
  hitFlash: string;
}

export interface WindLanternSandDimensions {
  pouchLength: number;
  pouchWidth: number;
  pouchHeight: number;
  collapsedScaleY: number;
  moundRadius: number;
  moundHeight: number;
  cutEdgeThickness: number;
}

export interface WindLanternSandMaterialParams {
  surfaceRoughness: number;
  surfaceMetalness: number;
  edgeRoughness: number;
  edgeMetalness: number;
}

export interface WindLanternSandAnimationParams {
  pulseSpeed: number;
  shimmerAmplitude: number;
  breathAmplitude: number;
}

export interface WindLanternSandConfig {
  defaultState: WindLanternSandGatherState;
  dimensions: WindLanternSandDimensions;
  palette: WindLanternSandPalette;
  material: WindLanternSandMaterialParams;
  animation: WindLanternSandAnimationParams;
}

export interface WindLanternSandBones {
  readonly root: THREE.Bone;
  readonly pouch_body: THREE.Bone;
  readonly sand_mound: THREE.Bone;
  readonly sand_grains: THREE.Bone;
}

export interface WindLanternSandSockets {
  readonly ground: THREE.Object3D;
  readonly grip: THREE.Object3D;
  readonly mouthOrigin: THREE.Object3D;
  readonly sandApex: THREE.Object3D;
}

export interface WindLanternSandMaterials {
  readonly surfaceMaterial: THREE.MeshStandardMaterial;
  readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
}

type Vec3 = readonly [number, number, number];
type Vec2 = readonly [number, number];

interface PaperUniformBag {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uShimmer: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

const PAPER_SURFACE_CACHE_KEY = 'ripple-paper-surface-v1';
const PAPER_EDGE_CACHE_KEY = 'ripple-paper-edge-v1';

const DEFAULT_CONFIG: WindLanternSandConfig = {
  defaultState: rawAssetConfig.defaultState === 'depleted' ? 'depleted' : 'intact',
  dimensions: { ...rawAssetConfig.dimensions },
  palette: { ...rawAssetConfig.palette },
  material: { ...rawAssetConfig.material },
  animation: { ...rawAssetConfig.animation },
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mergeConfig(overrides?: DeepPartial<WindLanternSandConfig>): WindLanternSandConfig {
  if (!overrides) {
    return {
      defaultState: DEFAULT_CONFIG.defaultState,
      dimensions: { ...DEFAULT_CONFIG.dimensions },
      palette: { ...DEFAULT_CONFIG.palette },
      material: { ...DEFAULT_CONFIG.material },
      animation: { ...DEFAULT_CONFIG.animation },
    };
  }
  return {
    defaultState: overrides.defaultState ?? DEFAULT_CONFIG.defaultState,
    dimensions: { ...DEFAULT_CONFIG.dimensions, ...(overrides.dimensions ?? {}) },
    palette: { ...DEFAULT_CONFIG.palette, ...(overrides.palette ?? {}) },
    material: { ...DEFAULT_CONFIG.material, ...(overrides.material ?? {}) },
    animation: { ...DEFAULT_CONFIG.animation, ...(overrides.animation ?? {}) },
  };
}

const vAdd = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vSub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vScale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const vLerp = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const vCross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const vNorm = (a: Vec3): Vec3 => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

class FacetBuilder {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly tmpColor = new THREE.Color();

  tri(a: Vec3, b: Vec3, c: Vec3, hex: string, shade = 1): void {
    this.tmpColor.set(hex);
    const r = Math.min(1, Math.max(0, this.tmpColor.r * shade));
    const g = Math.min(1, Math.max(0, this.tmpColor.g * shade));
    const bl = Math.min(1, Math.max(0, this.tmpColor.b * shade));
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.col.push(r, g, bl, r, g, bl, r, g, bl);
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, hex: string, shadeA = 1, shadeB = shadeA): void {
    this.tri(a, b, c, hex, shadeA);
    this.tri(a, c, d, hex, shadeB);
  }

  closedLoft(
    startCap: Vec3,
    rings: ReadonlyArray<ReadonlyArray<Vec3>>,
    endCap: Vec3,
    faceColor: (segIdx: number, sideIdx: number) => { hex: string; shadeA: number; shadeB: number },
    startCapColor: { hex: string; shade: number },
    endCapColor: { hex: string; shade: number },
  ): void {
    const first = rings[0];
    const n = first.length;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      this.tri(startCap, first[next], first[i], startCapColor.hex, startCapColor.shade);
    }
    for (let s = 0; s < rings.length - 1; s++) {
      const r0 = rings[s];
      const r1 = rings[s + 1];
      for (let i = 0; i < n; i++) {
        const next = (i + 1) % n;
        const fc = faceColor(s, i);
        this.quad(r0[i], r0[next], r1[next], r1[i], fc.hex, fc.shadeA, fc.shadeB);
      }
    }
    const last = rings[rings.length - 1];
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      this.tri(endCap, last[i], last[next], endCapColor.hex, endCapColor.shade);
    }
  }

  closedExtrudedPolygon2D(
    polyInput: ReadonlyArray<Vec2>,
    origin: Vec3,
    axisU: Vec3,
    axisV: Vec3,
    normalOut: Vec3,
    hIn: number,
    hOut: number,
    topHex: string,
    sideHex: string,
  ): void {
    let signedArea2 = 0;
    for (let i = 0; i < polyInput.length; i++) {
      const p = polyInput[i];
      const q = polyInput[(i + 1) % polyInput.length];
      signedArea2 += p[0] * q[1] - q[0] * p[1];
    }
    const poly: Vec2[] = signedArea2 >= 0 ? [...polyInput] : [...polyInput].reverse();
    const tris = triangulateEarClip(poly);

    const to3D = (uv: Vec2, h: number): Vec3 =>
      vAdd(
        vAdd(origin, vScale(axisU, uv[0])),
        vAdd(vScale(axisV, uv[1]), vScale(normalOut, h)),
      );

    const topPts = poly.map((uv) => to3D(uv, hOut));
    const botPts = poly.map((uv) => to3D(uv, -hIn));

    for (let t = 0; t < tris.length; t++) {
      const [i0, i1, i2] = tris[t];
      const shade = 0.99 + ((t % 3) - 1) * 0.02;
      this.tri(topPts[i0], topPts[i1], topPts[i2], topHex, shade);
      this.tri(botPts[i0], botPts[i2], botPts[i1], sideHex, 0.85);
    }
    for (let i = 0; i < poly.length; i++) {
      const next = (i + 1) % poly.length;
      this.quad(botPts[i], botPts[next], topPts[next], topPts[i], sideHex, 0.92, 0.88);
    }
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.deleteAttribute('uv');
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

function cross2D(a: Vec2, b: Vec2, c: Vec2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function pointInTri2D(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  const c1 = cross2D(a, b, p);
  const c2 = cross2D(b, c, p);
  const c3 = cross2D(c, a, p);
  return c1 >= -1e-9 && c2 >= -1e-9 && c3 >= -1e-9;
}

function triangulateEarClip(poly: ReadonlyArray<Vec2>): Array<[number, number, number]> {
  const idx = poly.map((_, i) => i);
  const out: Array<[number, number, number]> = [];
  let guard = poly.length * poly.length + 16;
  while (idx.length > 3 && guard-- > 0) {
    let earFound = false;
    for (let k = 0; k < idx.length; k++) {
      const iPrev = idx[(k + idx.length - 1) % idx.length];
      const iCurr = idx[k];
      const iNext = idx[(k + 1) % idx.length];
      const a = poly[iPrev];
      const b = poly[iCurr];
      const c = poly[iNext];
      if (cross2D(a, b, c) <= 1e-8) continue;
      let blocked = false;
      for (let m = 0; m < idx.length; m++) {
        const im = idx[m];
        if (im === iPrev || im === iCurr || im === iNext) continue;
        if (pointInTri2D(poly[im], a, b, c)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        out.push([iPrev, iCurr, iNext]);
        idx.splice(k, 1);
        earFound = true;
        break;
      }
    }
    if (!earFound) {
      out.push([idx[0], idx[1], idx[2]]);
      idx.splice(1, 1);
    }
  }
  if (idx.length === 3) {
    out.push([idx[0], idx[1], idx[2]]);
  }
  return out;
}

function attachPaperShader(
  material: THREE.MeshStandardMaterial,
  cacheKey: string,
  uniforms: PaperUniformBag,
  grainStrength: number,
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uShimmer = uniforms.uShimmer;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;
    shader.uniforms.uGrainStrength = { value: grainStrength };

    shader.vertexShader =
      'varying vec3 vPaperWorldPos;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvPaperWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );

    shader.fragmentShader =
      `varying vec3 vPaperWorldPos;
uniform float uTelegraph;
uniform float uHitFlash;
uniform float uShimmer;
uniform float uGrainStrength;
uniform vec3 uTelegraphColor;
uniform vec3 uHitFlashColor;
float ripplePaperHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float fiberA = ripplePaperHash(floor(vPaperWorldPos * 190.0));
float fiberB = ripplePaperHash(floor(vPaperWorldPos * 72.0 + vec3(11.7, 5.3, 19.1)));
float paperGrain = ((fiberA * 0.55 + fiberB * 0.45) - 0.5) * uGrainStrength;
outgoingLight *= (1.0 + paperGrain + uShimmer);
float teleMix = clamp(uTelegraph, 0.0, 1.0);
outgoingLight = mix(outgoingLight, outgoingLight * 0.38 + uTelegraphColor * 0.86, teleMix * 0.78);
float flashMix = clamp(uHitFlash, 0.0, 1.0);
outgoingLight = mix(outgoingLight, uHitFlashColor * 1.06, flashMix * 0.90);
#include <opaque_fragment>`,
      );
  };
}

function buildPouchAndEdgeGeometries(cfg: WindLanternSandConfig): {
  pouchSurfaceGeo: THREE.BufferGeometry;
  pouchEdgeGeo: THREE.BufferGeometry;
} {
  const sx = cfg.dimensions.pouchLength / 0.38;
  const sy = cfg.dimensions.pouchHeight / 0.266;
  const sz = cfg.dimensions.pouchWidth / 0.28;
  const sc = (p: Vec3): Vec3 => [p[0] * sx, p[1] * sy, p[2] * sz];
  const pal = cfg.palette;

  const panelA = sc([-0.066, 0.266, -0.082]);
  const panelB = sc([0.098, 0.236, -0.036]);
  const panelC = sc([0.030, 0.146, 0.056]);
  const panelD: Vec3 = vAdd(
    panelA,
    vAdd(vScale(vSub(panelC, panelB), 1.04), vScale(vSub(panelB, panelA), -0.04)),
  );

  const rTail: Vec3[] = [
    sc([-0.194, 0.014, 0.048]),
    sc([-0.124, 0.008, -0.088]),
    sc([-0.088, 0.092, -0.118]),
    sc([-0.124, 0.178, -0.072]),
    sc([-0.176, 0.136, 0.016]),
    sc([-0.198, 0.076, 0.056]),
  ];

  const rMid: Vec3[] = [
    sc([-0.112, 0.000, 0.086]),
    sc([-0.012, 0.000, -0.094]),
    sc([0.048, 0.136, -0.122]),
    panelA,
    panelD,
    sc([-0.088, 0.112, 0.106]),
  ];

  const rMouth: Vec3[] = [
    sc([-0.010, 0.000, 0.132]),
    sc([0.144, 0.024, 0.014]),
    sc([0.192, 0.134, -0.042]),
    panelB,
    panelC,
    sc([-0.020, 0.124, 0.102]),
  ];

  const mouthCenter = sc([0.064, 0.106, 0.036]);
  const rMouthInner: Vec3[] = rMouth.map((p) => {
    const inward = vLerp(p, mouthCenter, 0.065);
    return [inward[0] - 0.004 * sx, Math.max(0.0065 * sy, inward[1]), inward[2] - 0.003 * sz];
  });

  const cavityCenter = sc([-0.065, 0.086, -0.022]);
  const rCavityInner: Vec3[] = rMid.map((p) => {
    const inward = vLerp(p, cavityCenter, 0.22);
    return [inward[0] + 0.018 * sx, Math.max(0.010 * sy, inward[1]), inward[2] + 0.010 * sz];
  });

  const tailCap = sc([-0.168, 0.084, -0.024]);
  const cavityCap = sc([-0.088, 0.082, -0.028]);

  const surfaceBuilder = new FacetBuilder();

  const outerSideColors = [
    { hex: pal.pouchShadow, shadeA: 0.94, shadeB: 0.89 },
    { hex: pal.pouchMid, shadeA: 0.95, shadeB: 1.00 },
    { hex: pal.pouchMid, shadeA: 1.02, shadeB: 0.96 },
    { hex: pal.pouchLight, shadeA: 1.02, shadeB: 1.02 },
    { hex: pal.pouchLight, shadeA: 0.97, shadeB: 0.92 },
    { hex: pal.pouchMid, shadeA: 0.96, shadeB: 0.90 },
  ];

  surfaceBuilder.closedLoft(
    tailCap,
    [rTail, rMid, rMouth, rMouthInner, rCavityInner],
    cavityCap,
    (segIdx, sideIdx) => {
      if (segIdx === 0) {
        const c = outerSideColors[sideIdx];
        return { hex: c.hex, shadeA: c.shadeA * 0.95, shadeB: c.shadeB * 0.98 };
      }
      if (segIdx === 1) {
        return outerSideColors[sideIdx];
      }
      if (segIdx === 2) {
        return { hex: pal.pouchLight, shadeA: 1.03, shadeB: 0.99 };
      }
      return {
        hex: pal.pouchInterior,
        shadeA: sideIdx === 2 || sideIdx === 1 ? 1.14 : 0.92,
        shadeB: sideIdx === 3 ? 0.78 : 0.98,
      };
    },
    { hex: pal.pouchMid, shade: 0.92 },
    { hex: pal.pouchInterior, shade: 0.76 },
  );

  const resBaseCenter = sc([0.008, 0.0085, 0.018]);
  const resRing0: Vec3[] = [
    sc([-0.030, 0.0085, 0.062]),
    sc([0.024, 0.0085, 0.076]),
    sc([0.076, 0.0095, 0.036]),
    sc([0.064, 0.0095, -0.020]),
    sc([0.004, 0.0085, -0.036]),
    sc([-0.042, 0.0085, 0.004]),
  ];
  const resApex = sc([0.016, 0.022, 0.022]);
  surfaceBuilder.closedLoft(
    resBaseCenter,
    [resRing0],
    resApex,
    (_s, i) => ({
      hex: pal.residualSand,
      shadeA: 0.94 + (i % 3) * 0.06,
      shadeB: 0.94 + (i % 3) * 0.06,
    }),
    { hex: pal.residualSand, shade: 0.82 },
    { hex: pal.sandDeep, shade: 0.94 },
  );

  const uAxis = vNorm(vSub(panelB, panelA));
  const rawV = vSub(panelA, panelD);
  const nPanel = vNorm(vCross(uAxis, rawV));
  const vAxis = vNorm(vCross(nPanel, uAxis));

  const panelOrigin = vLerp(vLerp(panelD, panelC, 0.50), vLerp(panelA, panelB, 0.50), 0.50);

  const cometOrbPoly: Vec2[] = [
    [-0.056, 0.010],
    [-0.038, 0.018],
    [-0.023, 0.020],
    [-0.021, 0.010],
    [-0.012, 0.004],
    [0.001, 0.007],
    [0.009, 0.019],
    [0.006, 0.032],
    [-0.006, 0.040],
    [-0.021, 0.037],
    [-0.038, 0.027],
  ];
  surfaceBuilder.closedExtrudedPolygon2D(
    cometOrbPoly,
    panelOrigin,
    uAxis,
    vAxis,
    nPanel,
    0.0006,
    0.0022,
    pal.emblemRed,
    pal.emblemRedShade,
  );

  const windRibbonPoly: Vec2[] = [
    [-0.068, -0.044],
    [-0.044, -0.030],
    [-0.014, -0.025],
    [0.022, -0.024],
    [0.048, -0.016],
    [0.063, -0.001],
    [0.064, 0.015],
    [0.052, 0.025],
    [0.035, 0.024],
    [0.014, 0.012],
    [-0.014, 0.008],
    [-0.038, 0.001],
    [-0.056, -0.014],
    [-0.034, -0.008],
    [-0.008, -0.004],
    [0.020, -0.004],
    [0.039, 0.004],
    [0.046, 0.013],
    [0.045, 0.001],
    [0.031, -0.011],
    [0.004, -0.015],
    [-0.026, -0.016],
    [-0.048, -0.024],
  ];
  surfaceBuilder.closedExtrudedPolygon2D(
    windRibbonPoly,
    panelOrigin,
    uAxis,
    vAxis,
    nPanel,
    0.0006,
    0.0022,
    pal.emblemRed,
    pal.emblemRedShade,
  );

  const edgeBuilder = new FacetBuilder();
  const halfT = cfg.dimensions.cutEdgeThickness * 0.5;
  const axialDir = vNorm([0.80, -0.08, 0.58]);
  const collarRings: Array<[Vec3, Vec3, Vec3]> = rMouth.map((p, idx) => {
    const prev = rMouth[(idx + rMouth.length - 1) % rMouth.length];
    const next = rMouth[(idx + 1) % rMouth.length];
    const tangent = vNorm(vSub(next, prev));
    const radOut = vNorm(vSub(p, mouthCenter));
    const binorm = vNorm(vCross(tangent, radOut));
    const pOut = vAdd(vAdd(p, vScale(radOut, halfT * 0.72)), vScale(axialDir, halfT * 0.95));
    const pInA = vAdd(vAdd(p, vScale(radOut, -halfT * 0.85)), vScale(binorm, halfT * 0.75));
    const pInB = vAdd(vAdd(p, vScale(radOut, -halfT * 0.85)), vScale(binorm, -halfT * 0.75));
    const clampY = (q: Vec3): Vec3 => [q[0], Math.max(0.0002, q[1]), q[2]];
    const c0 = clampY(pOut);
    let c1 = clampY(pInA);
    let c2 = clampY(pInB);
    const cr = vCross(vSub(c1, c0), vSub(c2, c0));
    if (cr[0] * tangent[0] + cr[1] * tangent[1] + cr[2] * tangent[2] < 0) {
      const tmp = c1;
      c1 = c2;
      c2 = tmp;
    }
    return [c0, c1, c2];
  });

  for (let i = 0; i < collarRings.length; i++) {
    const next = (i + 1) % collarRings.length;
    const r0 = collarRings[i];
    const r1 = collarRings[next];
    for (let k = 0; k < 3; k++) {
      const kn = (k + 1) % 3;
      const hex = k === 0 ? pal.cutEdge : pal.cutEdgeShade;
      const sh = k === 0 ? 1.02 : 0.96;
      edgeBuilder.quad(r0[k], r0[kn], r1[kn], r1[k], hex, sh, sh);
    }
  }

  return {
    pouchSurfaceGeo: surfaceBuilder.build(),
    pouchEdgeGeo: edgeBuilder.build(),
  };
}

function buildSandMoundGeometry(
  cfg: WindLanternSandConfig,
  boneOrigin: Vec3,
): THREE.BufferGeometry {
  const builder = new FacetBuilder();
  const pal = cfg.palette;
  const rScale = cfg.dimensions.moundRadius / 0.165;
  const hScale = cfg.dimensions.moundHeight / 0.156;
  const toLocal = (worldPt: Vec3): Vec3 => [
    (worldPt[0] - boneOrigin[0]) * rScale,
    (worldPt[1] - boneOrigin[1]) * hScale,
    (worldPt[2] - boneOrigin[2]) * rScale,
  ];

  const baseWorld: Vec3[] = [
    [0.042, 0.0000, 0.136],
    [0.136, 0.0000, 0.132],
    [0.228, 0.0000, 0.088],
    [0.194, 0.0000, 0.018],
    [0.128, 0.0000, -0.032],
    [0.042, 0.0000, -0.044],
    [-0.018, 0.0000, 0.006],
    [-0.006, 0.0000, 0.106],
  ];

  const midWorld: Vec3[] = [
    [0.046, 0.056, 0.098],
    [0.114, 0.062, 0.092],
    [0.168, 0.042, 0.064],
    [0.144, 0.068, 0.016],
    [0.096, 0.094, -0.018],
    [0.038, 0.108, -0.022],
    [0.002, 0.096, 0.014],
    [0.012, 0.068, 0.076],
  ];

  const crownWorld: Vec3[] = [
    [0.048, 0.106, 0.056],
    [0.092, 0.102, 0.052],
    [0.118, 0.084, 0.038],
    [0.104, 0.106, 0.010],
    [0.074, 0.128, -0.008],
    [0.038, 0.134, -0.006],
    [0.018, 0.122, 0.016],
    [0.026, 0.106, 0.046],
  ];

  const baseCenter = toLocal([0.084, 0.0000, 0.048]);
  const apex = toLocal([0.056, 0.146, 0.022]);

  const facetPalette: Array<{ hex: string; shadeA: number; shadeB: number }> = [
    { hex: pal.sandMid, shadeA: 0.98, shadeB: 0.92 },
    { hex: pal.sandBright, shadeA: 1.02, shadeB: 0.96 },
    { hex: pal.sandBright, shadeA: 1.05, shadeB: 0.99 },
    { hex: pal.sandMid, shadeA: 0.97, shadeB: 0.92 },
    { hex: pal.sandDeep, shadeA: 0.93, shadeB: 0.88 },
    { hex: pal.sandShadow, shadeA: 0.90, shadeB: 0.84 },
    { hex: pal.sandShadow, shadeA: 0.93, shadeB: 0.88 },
    { hex: pal.sandDeep, shadeA: 0.96, shadeB: 0.90 },
  ];

  builder.closedLoft(
    baseCenter,
    [baseWorld.map(toLocal), midWorld.map(toLocal), crownWorld.map(toLocal)],
    apex,
    (segIdx, sideIdx) => {
      const f = facetPalette[sideIdx];
      const lift = segIdx === 1 ? 1.03 : 1.0;
      return { hex: f.hex, shadeA: f.shadeA * lift, shadeB: f.shadeB * lift };
    },
    { hex: pal.sandDeep, shade: 0.84 },
    { hex: pal.sandBright, shade: 1.03 },
  );

  return builder.build();
}

function buildSandGrainsGeometry(
  cfg: WindLanternSandConfig,
  boneOrigin: Vec3,
): THREE.BufferGeometry {
  const builder = new FacetBuilder();
  const pal = cfg.palette;

  const grains: ReadonlyArray<{
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    h: number;
    yaw: number;
  }> = [
    { cx: 0.072, cz: 0.168, rx: 0.031, rz: 0.026, h: 0.030, yaw: 0.16 },
    { cx: 0.160, cz: 0.154, rx: 0.024, rz: 0.021, h: 0.023, yaw: -0.28 },
    { cx: 0.006, cz: 0.158, rx: 0.019, rz: 0.017, h: 0.018, yaw: 0.48 },
  ];

  for (const g of grains) {
    const ox = g.cx - boneOrigin[0];
    const oz = g.cz - boneOrigin[2];
    const cosY = Math.cos(g.yaw);
    const sinY = Math.sin(g.yaw);
    const rotPt = (lx: number, y: number, lz: number): Vec3 => [
      ox + lx * cosY - lz * sinY,
      y,
      oz + lx * sinY + lz * cosY,
    ];

    const baseRing: Vec3[] = [
      rotPt(0, 0.0000, g.rz * 0.78),
      rotPt(g.rx * 0.78, 0.0000, 0),
      rotPt(0, 0.0000, -g.rz * 0.78),
      rotPt(-g.rx * 0.78, 0.0000, 0),
    ];
    const waistRing: Vec3[] = [
      rotPt(0, g.h * 0.34, g.rz),
      rotPt(g.rx, g.h * 0.34, 0),
      rotPt(0, g.h * 0.34, -g.rz),
      rotPt(-g.rx, g.h * 0.34, 0),
    ];
    const baseCenter: Vec3 = [ox, 0.0000, oz];
    const apex: Vec3 = [ox, g.h, oz];

    const sideCols = [
      { hex: pal.sandMid, shadeA: 1.00, shadeB: 0.96 },
      { hex: pal.sandBright, shadeA: 1.05, shadeB: 1.01 },
      { hex: pal.sandBright, shadeA: 0.99, shadeB: 0.95 },
      { hex: pal.sandDeep, shadeA: 0.94, shadeB: 0.90 },
    ];

    builder.closedLoft(
      baseCenter,
      [baseRing, waistRing],
      apex,
      (_s, i) => sideCols[i],
      { hex: pal.sandDeep, shade: 0.84 },
      { hex: pal.sandBright, shade: 1.04 },
    );
  }

  return builder.build();
}

export class WindLanternSandMesh {
  readonly id = 'A055' as const;
  readonly root: THREE.Group;
  readonly group: THREE.Group;
  readonly config: WindLanternSandConfig;
  readonly bones: WindLanternSandBones;
  readonly sockets: WindLanternSandSockets;
  readonly materials: WindLanternSandMaterials;
  readonly surfaceMaterial: THREE.MeshStandardMaterial;
  readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly pouchSurfaceMesh: THREE.Mesh;
  private readonly pouchEdgeMesh: THREE.Mesh;
  private readonly sandMoundMesh: THREE.Mesh;
  private readonly sandGrainsMesh: THREE.Mesh;
  private readonly geometries: THREE.BufferGeometry[];
  private readonly uniforms: PaperUniformBag;

  private gatherState: WindLanternSandGatherState;
  private feedback: SurfaceFeedbackState = { telegraph: 0, hitFlash: 0 };
  private elapsedSec = 0;
  private disposed = false;

  constructor(overrides?: DeepPartial<WindLanternSandConfig>) {
    this.config = mergeConfig(overrides);
    this.gatherState = this.config.defaultState;

    this.root = new THREE.Group();
    this.root.name = 'wind-lantern-sand';
    this.root.position.set(0, 0, 0);
    this.group = this.root;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uShimmer: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.config.palette.telegraph) },
      uHitFlashColor: { value: new THREE.Color(this.config.palette.hitFlash) },
    };

    this.surfaceMaterial = new THREE.MeshStandardMaterial({
      name: 'wind-lantern-sand.surface',
      vertexColors: true,
      flatShading: true,
      roughness: this.config.material.surfaceRoughness,
      metalness: this.config.material.surfaceMetalness,
      side: THREE.FrontSide,
    });
    attachPaperShader(this.surfaceMaterial, PAPER_SURFACE_CACHE_KEY, this.uniforms, 0.045);

    this.cutEdgeMaterial = new THREE.MeshStandardMaterial({
      name: 'wind-lantern-sand.cut-edge',
      vertexColors: true,
      flatShading: true,
      roughness: this.config.material.edgeRoughness,
      metalness: this.config.material.edgeMetalness,
      side: THREE.FrontSide,
    });
    attachPaperShader(this.cutEdgeMaterial, PAPER_EDGE_CACHE_KEY, this.uniforms, 0.025);

    this.materials = {
      surfaceMaterial: this.surfaceMaterial,
      cutEdgeMaterial: this.cutEdgeMaterial,
    };

    const rootBone = new THREE.Bone();
    rootBone.name = 'root';
    rootBone.position.set(0, 0, 0);

    const pouchBone = new THREE.Bone();
    pouchBone.name = 'pouch_body';
    pouchBone.position.set(0, 0, 0);

    const sandMoundOrigin: Vec3 = [0.068, 0, 0.042];
    const sandMoundBone = new THREE.Bone();
    sandMoundBone.name = 'sand_mound';
    sandMoundBone.position.set(...sandMoundOrigin);

    const sandGrainsOrigin: Vec3 = [0.078, 0, 0.160];
    const sandGrainsBone = new THREE.Bone();
    sandGrainsBone.name = 'sand_grains';
    sandGrainsBone.position.set(...sandGrainsOrigin);

    rootBone.add(pouchBone, sandMoundBone, sandGrainsBone);
    this.root.add(rootBone);

    this.bones = {
      root: rootBone,
      pouch_body: pouchBone,
      sand_mound: sandMoundBone,
      sand_grains: sandGrainsBone,
    };

    const groundSocket = new THREE.Object3D();
    groundSocket.name = 'ground';
    groundSocket.position.set(0, 0, 0);
    rootBone.add(groundSocket);

    const gripSocket = new THREE.Object3D();
    gripSocket.name = 'grip';
    gripSocket.position.set(-0.048, 0.142, -0.012);
    pouchBone.add(gripSocket);

    const mouthOriginSocket = new THREE.Object3D();
    mouthOriginSocket.name = 'mouthOrigin';
    mouthOriginSocket.position.set(0.056, 0.108, 0.036);
    pouchBone.add(mouthOriginSocket);

    const sandApexSocket = new THREE.Object3D();
    sandApexSocket.name = 'sandApex';
    sandApexSocket.position.set(-0.012, 0.146, -0.020);
    sandMoundBone.add(sandApexSocket);

    this.sockets = {
      ground: groundSocket,
      grip: gripSocket,
      mouthOrigin: mouthOriginSocket,
      sandApex: sandApexSocket,
    };

    const { pouchSurfaceGeo, pouchEdgeGeo } = buildPouchAndEdgeGeometries(this.config);
    const sandMoundGeo = buildSandMoundGeometry(this.config, sandMoundOrigin);
    const sandGrainsGeo = buildSandGrainsGeometry(this.config, sandGrainsOrigin);

    this.geometries = [pouchSurfaceGeo, pouchEdgeGeo, sandMoundGeo, sandGrainsGeo];

    this.pouchSurfaceMesh = new THREE.Mesh(pouchSurfaceGeo, this.surfaceMaterial);
    this.pouchSurfaceMesh.name = 'pouch_surface';
    this.pouchSurfaceMesh.castShadow = true;
    this.pouchSurfaceMesh.receiveShadow = true;

    this.pouchEdgeMesh = new THREE.Mesh(pouchEdgeGeo, this.cutEdgeMaterial);
    this.pouchEdgeMesh.name = 'pouch_cut_edge';
    this.pouchEdgeMesh.castShadow = true;
    this.pouchEdgeMesh.receiveShadow = true;

    pouchBone.add(this.pouchSurfaceMesh, this.pouchEdgeMesh);

    this.sandMoundMesh = new THREE.Mesh(sandMoundGeo, this.surfaceMaterial);
    this.sandMoundMesh.name = 'sand_mound_surface';
    this.sandMoundMesh.castShadow = true;
    this.sandMoundMesh.receiveShadow = true;
    sandMoundBone.add(this.sandMoundMesh);

    this.sandGrainsMesh = new THREE.Mesh(sandGrainsGeo, this.surfaceMaterial);
    this.sandGrainsMesh.name = 'sand_grains_surface';
    this.sandGrainsMesh.castShadow = true;
    this.sandGrainsMesh.receiveShadow = true;
    sandGrainsBone.add(this.sandGrainsMesh);

    this.applyGatherPose();
    this.root.updateMatrixWorld(true);
  }

  setGatherState(state: WindLanternSandGatherState): void {
    if (state !== 'intact' && state !== 'depleted') return;
    this.gatherState = state;
    this.applyGatherPose();
    this.root.updateMatrixWorld(true);
  }

  setVariantState(state: WindLanternSandGatherState): void {
    this.setGatherState(state);
  }

  getGatherState(): WindLanternSandGatherState {
    return this.gatherState;
  }

  getVariantState(): WindLanternSandGatherState {
    return this.gatherState;
  }

  private applyGatherPose(): void {
    if (this.gatherState === 'intact') {
      this.bones.pouch_body.position.set(0, 0, 0);
      this.bones.pouch_body.rotation.set(0, 0, 0);
      this.bones.pouch_body.scale.set(1, 1, 1);

      this.sandMoundMesh.visible = true;
      this.sandGrainsMesh.visible = true;
      this.bones.sand_mound.scale.set(1, 1, 1);
      this.bones.sand_grains.scale.set(1, 1, 1);
      this.bones.sand_grains.rotation.set(0, 0, 0);
    } else {
      const cy = Math.max(0.18, Math.min(0.45, this.config.dimensions.collapsedScaleY));
      this.bones.pouch_body.position.set(0, 0, 0);
      this.bones.pouch_body.rotation.set(0, 0, 0);
      this.bones.pouch_body.scale.set(1.07, cy, 1.06);

      this.sandMoundMesh.visible = false;
      this.sandGrainsMesh.visible = false;
      this.bones.sand_mound.scale.set(0.0001, 0.0001, 0.0001);
      this.bones.sand_grains.scale.set(0.0001, 0.0001, 0.0001);
      this.uniforms.uShimmer.value = 0;
    }
    this.root.position.set(0, 0, 0);
  }

  update(dtSec: number): void {
    if (this.disposed || !Number.isFinite(dtSec) || dtSec <= 0) return;
    this.elapsedSec += dtSec;
    const w = this.elapsedSec * this.config.animation.pulseSpeed;
    const breath = this.config.animation.breathAmplitude;

    if (this.gatherState === 'intact') {
      const pulse = Math.sin(w);
      const shimmerWave = 0.5 + 0.5 * Math.sin(w * 1.35 + 0.4);
      this.uniforms.uShimmer.value = shimmerWave * this.config.animation.shimmerAmplitude;

      this.bones.pouch_body.scale.set(
        1 - pulse * breath * 0.45,
        1 + pulse * breath,
        1 - pulse * breath * 0.45,
      );
      const sandPulse = Math.sin(w + 0.85);
      this.bones.sand_mound.scale.set(
        1 + sandPulse * breath * 0.4,
        1 + sandPulse * breath * 0.9,
        1 + sandPulse * breath * 0.4,
      );
      const grainPulse = Math.sin(w * 1.5 + 1.4);
      this.bones.sand_grains.scale.set(
        1 + grainPulse * breath * 0.6,
        1 + grainPulse * breath * 1.1,
        1 + grainPulse * breath * 0.6,
      );
      this.bones.sand_grains.rotation.y = Math.sin(w * 0.7) * 0.018;
    } else {
      const cy = Math.max(0.18, Math.min(0.45, this.config.dimensions.collapsedScaleY));
      const settle = Math.sin(w * 0.65) * breath * 0.25;
      this.bones.pouch_body.scale.set(1.07 + settle, cy, 1.06 + settle);
      this.uniforms.uShimmer.value = 0;
    }

    this.root.position.set(0, 0, 0);
  }

  setTelegraph(amount: number): void {
    const clamped = clamp01(amount);
    this.feedback.telegraph = clamped;
    this.uniforms.uTelegraph.value = clamped;
  }

  setHitFlash(amount: number): void {
    const clamped = clamp01(amount);
    this.feedback.hitFlash = clamped;
    this.uniforms.uHitFlash.value = clamped;
  }

  setSurfaceFeedback(feedback: Partial<SurfaceFeedbackState>): void {
    if (feedback.telegraph !== undefined) {
      this.setTelegraph(feedback.telegraph);
    }
    if (feedback.hitFlash !== undefined) {
      this.setHitFlash(feedback.hitFlash);
    }
  }

  getSurfaceFeedback(): SurfaceFeedbackState {
    return {
      telegraph: this.feedback.telegraph,
      hitFlash: this.feedback.hitFlash,
    };
  }

  getSocket(name: keyof WindLanternSandSockets): THREE.Object3D {
    return this.sockets[name];
  }

  getTriangleCount(onlyVisible = false): number {
    let total = 0;
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (onlyVisible && !mesh.visible) return;
      const pos = mesh.geometry.getAttribute('position');
      if (pos) total += Math.floor(pos.count / 3);
    });
    return total;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const geo of this.geometries) {
      geo.dispose();
    }
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createWindLanternSandMesh(
  overrides?: DeepPartial<WindLanternSandConfig>,
): WindLanternSandMesh {
  return new WindLanternSandMesh(overrides);
}
