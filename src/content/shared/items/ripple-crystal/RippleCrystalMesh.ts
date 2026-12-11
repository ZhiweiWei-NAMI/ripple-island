/**
 * A056 涟漪晶 (Ripple Crystal) — Procedural Origami 3D Currency / Crystal Cluster
 * Pure-code Three.js WebGL2 folded-paper sea-teal crystal with two flush-wrapped parallel S-wave bands.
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

export interface SurfaceFeedbackState {
  telegraph: number;
  hitFlash: number;
}

export interface RippleCrystalPalette {
  crystalCrownIce: string;
  crystalBright: string;
  crystalLight: string;
  crystalMid: string;
  crystalDeep: string;
  crystalAbyss: string;
  bandAquaBright: string;
  bandAqua: string;
  bandAquaShade: string;
  cutEdge: string;
  cutEdgeShade: string;
  telegraph: string;
  hitFlash: string;
}

export interface RippleCrystalDimensions {
  width: number;
  depth: number;
  height: number;
  bandRelief: number;
  cutEdgeRelief: number;
}

export interface RippleCrystalMaterialParams {
  surfaceRoughness: number;
  surfaceMetalness: number;
  edgeRoughness: number;
  edgeMetalness: number;
}

export interface RippleCrystalAnimationParams {
  pulseSpeed: number;
  shimmerAmplitude: number;
  breathAmplitude: number;
  floatHeight: number;
  floatBobAmplitude: number;
}

export interface RippleCrystalConfig {
  floatVisualDefault: boolean;
  dimensions: RippleCrystalDimensions;
  palette: RippleCrystalPalette;
  material: RippleCrystalMaterialParams;
  animation: RippleCrystalAnimationParams;
}

export interface RippleCrystalBones {
  readonly root: THREE.Bone;
  readonly crystal_core: THREE.Bone;
  readonly ripple_bands: THREE.Bone;
}

export interface RippleCrystalSockets {
  readonly ground: THREE.Object3D;
  readonly grip: THREE.Object3D;
  readonly coreGlow: THREE.Object3D;
  readonly crystalApex: THREE.Object3D;
}

export interface RippleCrystalMaterials {
  readonly surfaceMaterial: THREE.MeshStandardMaterial;
  readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
}

type Vec3 = readonly [number, number, number];

interface PaperUniformBag {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uShimmer: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

const PAPER_SURFACE_CACHE_KEY = 'ripple-paper-surface-v1';
const PAPER_EDGE_CACHE_KEY = 'ripple-paper-edge-v1';

const DEFAULT_CONFIG: RippleCrystalConfig = {
  floatVisualDefault: Boolean(rawAssetConfig.floatVisualDefault),
  dimensions: { ...rawAssetConfig.dimensions },
  palette: { ...rawAssetConfig.palette },
  material: { ...rawAssetConfig.material },
  animation: { ...rawAssetConfig.animation },
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mergeConfig(overrides?: DeepPartial<RippleCrystalConfig>): RippleCrystalConfig {
  if (!overrides) {
    return {
      floatVisualDefault: DEFAULT_CONFIG.floatVisualDefault,
      dimensions: { ...DEFAULT_CONFIG.dimensions },
      palette: { ...DEFAULT_CONFIG.palette },
      material: { ...DEFAULT_CONFIG.material },
      animation: { ...DEFAULT_CONFIG.animation },
    };
  }
  return {
    floatVisualDefault: overrides.floatVisualDefault ?? DEFAULT_CONFIG.floatVisualDefault,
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
const vBary = (a: Vec3, b: Vec3, c: Vec3, u: number, v: number): Vec3 => {
  const w = 1 - u - v;
  return [
    a[0] * u + b[0] * v + c[0] * w,
    a[1] * u + b[1] * v + c[1] * w,
    a[2] * u + b[2] * v + c[2] * w,
  ];
};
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

interface BandStation {
  botSurf: Vec3;
  topSurf: Vec3;
  normal: Vec3;
  shade: number;
}

function emitRibbonTube(
  builder: FacetBuilder,
  stations: ReadonlyArray<BandStation>,
  closedLoop: boolean,
  hIn: number,
  hOut: number,
  outerHex: string,
  bevelHex: string,
  bandsBoneOrigin: Vec3,
): void {
  const rings: Array<[Vec3, Vec3, Vec3]> = stations.map((st) => {
    const midSurf = vLerp(st.botSurf, st.topSurf, 0.5);
    const c0 = vSub(vAdd(midSurf, vScale(st.normal, hIn)), bandsBoneOrigin);
    const c1 = vSub(vAdd(st.topSurf, vScale(st.normal, hOut)), bandsBoneOrigin);
    const c2 = vSub(vAdd(st.botSurf, vScale(st.normal, hOut)), bandsBoneOrigin);
    return [c0, c1, c2];
  });

  const segCount = closedLoop ? rings.length : rings.length - 1;
  for (let k = 0; k < segCount; k++) {
    const r0 = rings[k];
    const r1 = rings[(k + 1) % rings.length];
    const sh = stations[k].shade;
    builder.quad(r0[0], r0[1], r1[1], r1[0], bevelHex, sh * 0.98, sh * 0.96);
    builder.quad(r0[1], r0[2], r1[2], r1[1], outerHex, sh * 1.02, sh * 0.99);
    builder.quad(r0[2], r0[0], r1[0], r1[2], bevelHex, sh * 0.92, sh * 0.90);
  }

  if (!closedLoop && rings.length >= 2) {
    const first = rings[0];
    const last = rings[rings.length - 1];
    builder.tri(first[0], first[2], first[1], bevelHex, 0.98);
    builder.tri(last[0], last[1], last[2], bevelHex, 0.96);
  }
}

function buildCrystalAndBandGeometries(
  cfg: RippleCrystalConfig,
  bandsBoneOrigin: Vec3,
): {
  crystalSurfaceGeo: THREE.BufferGeometry;
  bandsSurfaceGeo: THREE.BufferGeometry;
  bandsCutEdgeGeo: THREE.BufferGeometry;
} {
  const sx = cfg.dimensions.width / 0.372;
  const sy = cfg.dimensions.height / 0.358;
  const sz = cfg.dimensions.depth / 0.304;
  const sc = (p: Vec3): Vec3 => [p[0] * sx, p[1] * sy, p[2] * sz];
  const pal = cfg.palette;

  const rBase: Vec3[] = [
    sc([-0.044, 0.0000, 0.146]),
    sc([0.072, 0.0000, 0.118]),
    sc([0.156, 0.0000, 0.028]),
    sc([0.108, 0.0000, -0.106]),
    sc([-0.036, 0.0000, -0.142]),
    sc([-0.148, 0.0000, -0.022]),
    sc([-0.116, 0.0000, 0.088]),
  ];

  const rLowWaist: Vec3[] = [
    sc([-0.056, 0.068, 0.156]),
    sc([0.078, 0.056, 0.132]),
    sc([0.184, 0.078, 0.034]),
    sc([0.128, 0.068, -0.118]),
    sc([-0.042, 0.064, -0.152]),
    sc([-0.184, 0.098, -0.014]),
    sc([-0.136, 0.072, 0.104]),
  ];

  const rHighWaist: Vec3[] = [
    sc([-0.018, 0.218, 0.124]),
    sc([0.076, 0.194, 0.108]),
    sc([0.188, 0.204, 0.018]),
    sc([0.118, 0.214, -0.104]),
    sc([-0.034, 0.222, -0.132]),
    sc([-0.162, 0.184, -0.010]),
    sc([-0.114, 0.206, 0.084]),
  ];

  const rCrown: Vec3[] = [
    sc([-0.012, 0.278, 0.078]),
    sc([0.054, 0.264, 0.072]),
    sc([0.134, 0.252, 0.016]),
    sc([0.092, 0.276, -0.068]),
    sc([-0.014, 0.296, -0.084]),
    sc([-0.078, 0.274, -0.022]),
    sc([-0.058, 0.292, 0.036]),
  ];

  const baseCenter = sc([0.004, 0.0000, -0.004]);
  const apex = sc([0.068, 0.358, 0.008]);

  const crystalBuilder = new FacetBuilder();
  const n = rBase.length;

  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    crystalBuilder.tri(baseCenter, rBase[next], rBase[i], pal.crystalAbyss, 0.90);
  }

  const skirtColors: Array<[string, string]> = [
    [pal.crystalBright, pal.crystalLight],
    [pal.crystalDeep, pal.crystalAbyss],
    [pal.crystalMid, pal.crystalDeep],
    [pal.crystalDeep, pal.crystalAbyss],
    [pal.crystalMid, pal.crystalDeep],
    [pal.crystalDeep, pal.crystalMid],
    [pal.crystalLight, pal.crystalMid],
  ];
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const [cA, cB] = skirtColors[i];
    crystalBuilder.tri(rBase[i], rBase[next], rLowWaist[next], cA, 1.0);
    crystalBuilder.tri(rBase[i], rLowWaist[next], rLowWaist[i], cB, 0.96);
  }

  const waistColors: Array<[string, string]> = [
    [pal.crystalMid, pal.crystalLight],
    [pal.crystalDeep, pal.crystalMid],
    [pal.crystalLight, pal.crystalMid],
    [pal.crystalMid, pal.crystalDeep],
    [pal.crystalLight, pal.crystalMid],
    [pal.crystalLight, pal.crystalBright],
    [pal.crystalMid, pal.crystalLight],
  ];
  const triLeftNormals: Vec3[] = [];
  const triRightNormals: Vec3[] = [];

  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const [cRight, cLeft] = waistColors[i];
    crystalBuilder.tri(rLowWaist[i], rLowWaist[next], rHighWaist[next], cRight, 0.98);
    crystalBuilder.tri(rLowWaist[i], rHighWaist[next], rHighWaist[i], cLeft, 1.02);

    const nRight = vNorm(
      vCross(vSub(rLowWaist[next], rLowWaist[i]), vSub(rHighWaist[next], rLowWaist[i])),
    );
    const nLeft = vNorm(
      vCross(vSub(rHighWaist[next], rLowWaist[i]), vSub(rHighWaist[i], rLowWaist[i])),
    );
    triRightNormals.push(nRight);
    triLeftNormals.push(nLeft);
  }

  const upperColors: Array<[string, string]> = [
    [pal.crystalLight, pal.crystalBright],
    [pal.crystalDeep, pal.crystalLight],
    [pal.crystalMid, pal.crystalLight],
    [pal.crystalDeep, pal.crystalMid],
    [pal.crystalMid, pal.crystalLight],
    [pal.crystalMid, pal.crystalBright],
    [pal.crystalBright, pal.crystalCrownIce],
  ];
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const [cA, cB] = upperColors[i];
    crystalBuilder.tri(rHighWaist[i], rHighWaist[next], rCrown[next], cA, 1.0);
    crystalBuilder.tri(rHighWaist[i], rCrown[next], rCrown[i], cB, 1.03);
  }

  const apexFacetColors: string[] = [
    pal.crystalCrownIce,
    pal.crystalDeep,
    pal.crystalMid,
    pal.crystalDeep,
    pal.crystalMid,
    pal.crystalLight,
    pal.crystalBright,
  ];
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const shade = i === 0 ? 1.04 : 1.0;
    crystalBuilder.tri(apex, rCrown[i], rCrown[next], apexFacetColors[i], shade);
  }

  const buildFlushStations = (
    tAtRidge: ReadonlyArray<number>,
    diagCamber: ReadonlyArray<number>,
    startSector: number,
    sectorCount: number,
    closedLoop: boolean,
    halfWidthT: number,
    extraRightMidSector: number,
  ): BandStation[] => {
    const stations: BandStation[] = [];
    const clampT = (v: number) => Math.max(0.03, Math.min(0.97, v));

    for (let step = 0; step < sectorCount; step++) {
      const i = (startSector + step) % n;
      const prev = (i + n - 1) % n;
      const next = (i + 1) % n;

      const tL = tAtRidge[i];
      const tR = tAtRidge[next];
      const camber = diagCamber[i];
      const sDiag = clampT(0.5 * (tL + tR) + camber);

      const nEdge = vNorm(vAdd(triRightNormals[prev], triLeftNormals[i]));
      stations.push({
        botSurf: vLerp(rLowWaist[i], rHighWaist[i], clampT(tL - halfWidthT)),
        topSurf: vLerp(rLowWaist[i], rHighWaist[i], clampT(tL + halfWidthT)),
        normal: nEdge,
        shade: i === 0 || i === 6 ? 1.03 : i === 1 || i === 2 ? 0.99 : 0.95,
      });

      const nDiag = vNorm(vAdd(triLeftNormals[i], triRightNormals[i]));
      stations.push({
        botSurf: vLerp(rLowWaist[i], rHighWaist[next], clampT(sDiag - halfWidthT * 0.90)),
        topSurf: vLerp(rLowWaist[i], rHighWaist[next], clampT(sDiag + halfWidthT * 0.90)),
        normal: nDiag,
        shade: i === 6 || i === 0 ? 1.03 : 0.96,
      });

      if (i === extraRightMidSector) {
        const tMidR = clampT(0.5 * (sDiag + tR) + camber * 0.55);
        const wBot = clampT(tMidR - halfWidthT * 0.92);
        const wTop = clampT(tMidR + halfWidthT * 0.92);
        stations.push({
          botSurf: vBary(
            rLowWaist[i],
            rLowWaist[next],
            rHighWaist[next],
            0.5 * (1 - wBot),
            0.5 * (1 - wBot),
          ),
          topSurf: vBary(
            rLowWaist[i],
            rLowWaist[next],
            rHighWaist[next],
            0.5 * (1 - wTop),
            0.5 * (1 - wTop),
          ),
          normal: triRightNormals[i],
          shade: 1.00,
        });
      }
    }

    if (!closedLoop) {
      const endRidge = (startSector + sectorCount) % n;
      const prev = (endRidge + n - 1) % n;
      const tEnd = tAtRidge[endRidge];
      const nEdge = vNorm(vAdd(triRightNormals[prev], triLeftNormals[endRidge]));
      stations.push({
        botSurf: vLerp(rLowWaist[endRidge], rHighWaist[endRidge], clampT(tEnd - halfWidthT)),
        topSurf: vLerp(rLowWaist[endRidge], rHighWaist[endRidge], clampT(tEnd + halfWidthT)),
        normal: nEdge,
        shade: 0.95,
      });
    }

    return stations;
  };

  const tUpperWave: readonly number[] = [0.78, 0.54, 0.70, 0.75, 0.55, 0.42, 0.62];
  const upperCamber: readonly number[] = [-0.05, -0.06, 0.03, -0.02, -0.03, 0.02, 0.08];

  const tLowerWave: readonly number[] = [0.41, 0.19, 0.36, 0.41, 0.22, 0.18, 0.30];
  const lowerCamber: readonly number[] = [-0.05, -0.05, 0.03, -0.02, 0.0, 0.0, 0.0];

  const bandsAquaBuilder = new FacetBuilder();
  const bandsEdgeBuilder = new FacetBuilder();

  const hAquaOut = cfg.dimensions.bandRelief;
  const hEdgeOut = cfg.dimensions.cutEdgeRelief;

  const band1EdgeStations = buildFlushStations(tUpperWave, upperCamber, 0, n, true, 0.126, -1);
  const band1AquaStations = buildFlushStations(tUpperWave, upperCamber, 0, n, true, 0.090, -1);

  emitRibbonTube(
    bandsEdgeBuilder,
    band1EdgeStations,
    true,
    -0.0010,
    hEdgeOut,
    pal.cutEdge,
    pal.cutEdgeShade,
    bandsBoneOrigin,
  );
  emitRibbonTube(
    bandsAquaBuilder,
    band1AquaStations,
    true,
    hEdgeOut * 0.42,
    hAquaOut,
    pal.bandAqua,
    pal.bandAquaShade,
    bandsBoneOrigin,
  );

  const band2EdgeStations = buildFlushStations(tLowerWave, lowerCamber, 0, 4, false, 0.118, -1);
  const band2AquaStations = buildFlushStations(tLowerWave, lowerCamber, 0, 4, false, 0.084, -1);

  emitRibbonTube(
    bandsEdgeBuilder,
    band2EdgeStations,
    false,
    -0.0010,
    hEdgeOut,
    pal.cutEdge,
    pal.cutEdgeShade,
    bandsBoneOrigin,
  );
  emitRibbonTube(
    bandsAquaBuilder,
    band2AquaStations,
    false,
    hEdgeOut * 0.42,
    hAquaOut,
    pal.bandAquaBright,
    pal.bandAquaShade,
    bandsBoneOrigin,
  );

  return {
    crystalSurfaceGeo: crystalBuilder.build(),
    bandsSurfaceGeo: bandsAquaBuilder.build(),
    bandsCutEdgeGeo: bandsEdgeBuilder.build(),
  };
}

export class RippleCrystalMesh {
  readonly id = 'A056' as const;
  readonly root: THREE.Group;
  readonly group: THREE.Group;
  readonly config: RippleCrystalConfig;
  readonly bones: RippleCrystalBones;
  readonly sockets: RippleCrystalSockets;
  readonly materials: RippleCrystalMaterials;
  readonly surfaceMaterial: THREE.MeshStandardMaterial;
  readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly crystalSurfaceMesh: THREE.Mesh;
  private readonly bandsSurfaceMesh: THREE.Mesh;
  private readonly bandsCutEdgeMesh: THREE.Mesh;
  private readonly geometries: THREE.BufferGeometry[];
  private readonly uniforms: PaperUniformBag;

  private floatVisual: boolean;
  private feedback: SurfaceFeedbackState = { telegraph: 0, hitFlash: 0 };
  private elapsedSec = 0;
  private disposed = false;

  constructor(overrides?: DeepPartial<RippleCrystalConfig>) {
    this.config = mergeConfig(overrides);
    this.floatVisual = this.config.floatVisualDefault;

    this.root = new THREE.Group();
    this.root.name = 'ripple-crystal';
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
      name: 'ripple-crystal.surface',
      vertexColors: true,
      flatShading: true,
      roughness: this.config.material.surfaceRoughness,
      metalness: this.config.material.surfaceMetalness,
      side: THREE.FrontSide,
    });
    attachPaperShader(this.surfaceMaterial, PAPER_SURFACE_CACHE_KEY, this.uniforms, 0.038);

    this.cutEdgeMaterial = new THREE.MeshStandardMaterial({
      name: 'ripple-crystal.cut-edge',
      vertexColors: true,
      flatShading: true,
      roughness: this.config.material.edgeRoughness,
      metalness: this.config.material.edgeMetalness,
      side: THREE.FrontSide,
    });
    attachPaperShader(this.cutEdgeMaterial, PAPER_EDGE_CACHE_KEY, this.uniforms, 0.022);

    this.materials = {
      surfaceMaterial: this.surfaceMaterial,
      cutEdgeMaterial: this.cutEdgeMaterial,
    };

    const rootBone = new THREE.Bone();
    rootBone.name = 'root';
    rootBone.position.set(0, 0, 0);

    const crystalCoreBone = new THREE.Bone();
    crystalCoreBone.name = 'crystal_core';
    crystalCoreBone.position.set(0, 0, 0);

    const bandsOrigin: Vec3 = [0, 0.145, 0];
    const rippleBandsBone = new THREE.Bone();
    rippleBandsBone.name = 'ripple_bands';
    rippleBandsBone.position.set(...bandsOrigin);

    crystalCoreBone.add(rippleBandsBone);
    rootBone.add(crystalCoreBone);
    this.root.add(rootBone);

    this.bones = {
      root: rootBone,
      crystal_core: crystalCoreBone,
      ripple_bands: rippleBandsBone,
    };

    const groundSocket = new THREE.Object3D();
    groundSocket.name = 'ground';
    groundSocket.position.set(0, 0, 0);
    rootBone.add(groundSocket);

    const sx = this.config.dimensions.width / 0.372;
    const sy = this.config.dimensions.height / 0.358;
    const sz = this.config.dimensions.depth / 0.304;

    const gripSocket = new THREE.Object3D();
    gripSocket.name = 'grip';
    gripSocket.position.set(0.004 * sx, 0.158 * sy, 0.012 * sz);
    crystalCoreBone.add(gripSocket);

    const coreGlowSocket = new THREE.Object3D();
    coreGlowSocket.name = 'coreGlow';
    coreGlowSocket.position.set(0.012 * sx, 0.184 * sy, 0.008 * sz);
    crystalCoreBone.add(coreGlowSocket);

    const crystalApexSocket = new THREE.Object3D();
    crystalApexSocket.name = 'crystalApex';
    crystalApexSocket.position.set(0.068 * sx, 0.358 * sy, 0.008 * sz);
    crystalCoreBone.add(crystalApexSocket);

    this.sockets = {
      ground: groundSocket,
      grip: gripSocket,
      coreGlow: coreGlowSocket,
      crystalApex: crystalApexSocket,
    };

    const { crystalSurfaceGeo, bandsSurfaceGeo, bandsCutEdgeGeo } = buildCrystalAndBandGeometries(
      this.config,
      bandsOrigin,
    );
    this.geometries = [crystalSurfaceGeo, bandsSurfaceGeo, bandsCutEdgeGeo];

    this.crystalSurfaceMesh = new THREE.Mesh(crystalSurfaceGeo, this.surfaceMaterial);
    this.crystalSurfaceMesh.name = 'crystal_core_surface';
    this.crystalSurfaceMesh.castShadow = true;
    this.crystalSurfaceMesh.receiveShadow = true;
    crystalCoreBone.add(this.crystalSurfaceMesh);

    this.bandsSurfaceMesh = new THREE.Mesh(bandsSurfaceGeo, this.surfaceMaterial);
    this.bandsSurfaceMesh.name = 'ripple_bands_surface';
    this.bandsSurfaceMesh.castShadow = true;
    this.bandsSurfaceMesh.receiveShadow = true;

    this.bandsCutEdgeMesh = new THREE.Mesh(bandsCutEdgeGeo, this.cutEdgeMaterial);
    this.bandsCutEdgeMesh.name = 'ripple_bands_cut_edge';
    this.bandsCutEdgeMesh.castShadow = true;
    this.bandsCutEdgeMesh.receiveShadow = true;

    rippleBandsBone.add(this.bandsCutEdgeMesh, this.bandsSurfaceMesh);

    this.applyPose();
    this.root.updateMatrixWorld(true);
  }

  setFloatVisual(enabled: boolean): void {
    this.floatVisual = Boolean(enabled);
    this.applyPose();
    this.root.updateMatrixWorld(true);
  }

  getFloatVisual(): boolean {
    return this.floatVisual;
  }

  private applyPose(): void {
    if (this.floatVisual) {
      const bob =
        Math.sin(this.elapsedSec * this.config.animation.pulseSpeed) *
        this.config.animation.floatBobAmplitude;
      this.bones.crystal_core.position.set(
        0,
        Math.max(0, this.config.animation.floatHeight + bob),
        0,
      );
    } else {
      this.bones.crystal_core.position.set(0, 0, 0);
    }
    this.root.position.set(0, 0, 0);
  }

  update(dtSec: number): void {
    if (this.disposed || !Number.isFinite(dtSec) || dtSec <= 0) return;
    this.elapsedSec += dtSec;

    const w = this.elapsedSec * this.config.animation.pulseSpeed;
    const pulse = Math.sin(w);
    const shimmerWave = 0.5 + 0.5 * Math.sin(w * 1.4 + 0.35);
    this.uniforms.uShimmer.value = shimmerWave * this.config.animation.shimmerAmplitude;

    const breath = this.config.animation.breathAmplitude;
    this.bones.crystal_core.scale.set(
      1 - pulse * breath * 0.45,
      1 + pulse * breath,
      1 - pulse * breath * 0.45,
    );

    const bandPulse = Math.sin(w * 1.4 + 0.9) * 0.003;
    this.bones.ripple_bands.scale.set(1 + bandPulse, 1, 1 + bandPulse);

    this.applyPose();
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

  getSocket(name: keyof RippleCrystalSockets): THREE.Object3D {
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

export function createRippleCrystalMesh(
  overrides?: DeepPartial<RippleCrystalConfig>,
): RippleCrystalMesh {
  return new RippleCrystalMesh(overrides);
}
