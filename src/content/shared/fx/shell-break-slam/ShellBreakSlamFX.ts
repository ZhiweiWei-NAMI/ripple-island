import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';
export type FloorProbe = (x: number, z: number) => number | null;
export type ShellBreakEventKind = 'heavy-start' | 'heavy-impact' | 'break';

export interface ShellBreakHeroState {
  readonly phase: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

export interface ShellBreakFeedbackEvent {
  readonly id: number;
  readonly tick: number;
  readonly epoch: number;
  readonly kind: string;
  readonly source?: 'hero' | 'boss' | 'world';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius?: number;
  readonly distance?: number;
  readonly yaw?: number;
  readonly nx?: number;
  readonly ny?: number;
  readonly nz?: number;
}

export interface ShellBreakRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly playing: boolean;
  readonly hero: ShellBreakHeroState;
  readonly events: readonly ShellBreakFeedbackEvent[];
}

export interface ShellBreakRuntime {
  readonly state: ShellBreakRuntimeState;
  readonly quality: FXQuality;
}

export interface SkillInk {
  tri: (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: string,
    opacity: number,
    ba?: number,
    ca?: number
  ) => void;
  quad: (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: string,
    opacity: number,
    end?: number
  ) => void;
}

export interface ShellBreakInkParams {
  readonly kind: ShellBreakEventKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly ageTicks: number;
  readonly low?: boolean;
  readonly floorProbe?: FloorProbe | null;
  readonly normalX?: number;
  readonly normalY?: number;
  readonly normalZ?: number;
  readonly camRight?: THREE.Vector3 | null;
  readonly camUp?: THREE.Vector3 | null;
  readonly camForward?: THREE.Vector3 | null;
}

export interface ShellBreakSlamAssetSpec {
  readonly schema: string;
  readonly id: string;
  readonly code: string;
  readonly fxSlot: string;
  readonly displayName: string;
  readonly island: string;
  readonly category: string;
  readonly targetPath: string;
  readonly anchorsConsumed: readonly string[];
  readonly eventsConsumed: readonly string[];
  readonly stateSignalsRead: readonly string[];
  readonly palette: Readonly<Record<string, string>>;
  readonly timing: {
    readonly simulatorHz: number;
    readonly heavyStartTicks: number;
    readonly heavyImpactTicks: number;
    readonly wedgeCrestTicks: number;
    readonly breakCleavageTicks: number;
    readonly maxEventCatchupTicks: number;
    readonly chunkLifetimeSecImpact: readonly [number, number];
    readonly chunkLifetimeSecBreak: readonly [number, number];
  };
  readonly budgets: {
    readonly lockSegments: number;
    readonly ringSegmentsLow: number;
    readonly ringSegmentsHigh: number;
    readonly breakDepthBiasMeters: number;
    readonly groundHoverOffsetMeters: number;
    readonly groundRestY: number;
    readonly gravityMps2: number;
    readonly airDragCoeff: number;
    readonly lowMaxChunks: number;
    readonly highMaxChunks: number;
    readonly chunksPerImpactLow: number;
    readonly chunksPerImpactHigh: number;
    readonly chunksPerBreakLow: number;
    readonly chunksPerBreakHigh: number;
    readonly chunkTrianglesPerInstance: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly markRingCapacity: number;
    readonly materials: number;
  };
}

export interface ShellBreakSlamOptions {
  readonly quality?: FXQuality;
  readonly floorProbe?: FloorProbe | null;
}

export interface ShellBreakSlamStats {
  readonly activeMarks: number;
  readonly activeChunks: number;
  readonly activeInkTriangles: number;
  readonly activeTriangles: number;
  readonly drawCalls: number;
  readonly materials: number;
  readonly quality: FXQuality;
}

const enum SlamMarkCode {
  HeavyStart = 1,
  HeavyImpact = 2,
  Break = 3
}

interface SlamMarkSlot {
  active: boolean;
  code: SlamMarkCode;
  spawnTick: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  nx: number;
  ny: number;
  nz: number;
}

interface RockChunkSlot {
  active: boolean;
  ageSec: number;
  lifeSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  scale: number;
}

interface PreallocUpdateRange {
  start: number;
  count: number;
}

const SPEC = assetSpecJson as unknown as ShellBreakSlamAssetSpec;
const PALETTE = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGETS = SPEC.budgets;
const TAU = Math.PI * 2;

const CHUNK_COLORS_IMPACT = [
  PALETTE.smokySlate,
  PALETTE.rockChunkPlum,
  PALETTE.rockChunkAsh
] as const;

const CHUNK_COLORS_BREAK = [
  PALETTE.crystalLavenderLight,
  PALETTE.crystalLavenderMid,
  PALETTE.rockChunkPlum,
  PALETTE.crestCreamBorder
] as const;

const COLOR_CACHE = new Map<string, THREE.Color>();
function getCachedColor(hex: string): THREE.Color {
  let c = COLOR_CACHE.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    COLOR_CACHE.set(hex, c);
  }
  return c;
}
for (const hex of Object.values(PALETTE)) {
  getCachedColor(hex);
}

function setAttrUpdateRange(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  rangeSlot: PreallocUpdateRange,
  count: number
): void {
  if ('updateRanges' in attr) {
    rangeSlot.start = 0;
    rangeSlot.count = count;
    attr.updateRanges.length = 1;
    attr.updateRanges[0] = rangeSlot;
  }
  attr.needsUpdate = true;
}

function clamp(v: number, lo = 0, hi = 1): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smooth01(v: number): number {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
}

function peakHold(age: number, hold: number, end: number): number {
  return 1 - smooth01((age - hold) / Math.max(0.001, end - hold));
}

let _rngState = 0x62b4d91f;
function seedRng(seed: number): void {
  const s = (seed | 0) ^ 0x85ebca6b;
  _rngState = s === 0 ? 0xc2b2ae35 : s;
}
function nextRng(): number {
  let x = _rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  _rngState = x;
  return ((x >>> 0) % 100000) / 100000;
}

const _u0 = new THREE.Vector3();
const _u1 = new THREE.Vector3();
const _u2 = new THREE.Vector3();
const _u3 = new THREE.Vector3();
const _c0 = new THREE.Vector3();
const _c1 = new THREE.Vector3();
const _c2 = new THREE.Vector3();
const _c3 = new THREE.Vector3();
const _cleavOrigin = new THREE.Vector3();
const _cleavToward = new THREE.Vector3();
const _cleavUp = new THREE.Vector3();
const _cleavNorm = new THREE.Vector3();

const _strokeSide = new THREE.Vector3();
const _strokeDiff = new THREE.Vector3();
const _strokeA0 = new THREE.Vector3();
const _strokeA1 = new THREE.Vector3();
const _strokeB0 = new THREE.Vector3();
const _strokeB1 = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);

const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _instColor = new THREE.Color();

function sampleFloorPt(
  out: THREE.Vector3,
  ox: number,
  oy: number,
  oz: number,
  ang: number,
  r: number,
  hoverOffset: number,
  probe?: FloorProbe | null
): boolean {
  const px = ox + Math.sin(ang) * r;
  const pz = oz + Math.cos(ang) * r;
  let py = oy + hoverOffset;
  if (probe) {
    const h = probe(px, pz);
    if (h === null) return false;
    py = h + hoverOffset;
  }
  out.set(px, py, pz);
  return true;
}

function emitStroke(
  ink: SkillInk,
  a: THREE.Vector3,
  b: THREE.Vector3,
  width: number,
  color: string,
  alpha: number,
  normal: THREE.Vector3
): void {
  _strokeDiff.subVectors(b, a);
  _strokeSide.crossVectors(_strokeDiff, normal);
  const lenSq = _strokeSide.lengthSq();
  if (lenSq < 1e-7) return;
  _strokeSide.multiplyScalar((width * 0.5) / Math.sqrt(lenSq));
  _strokeA0.copy(a).add(_strokeSide);
  _strokeA1.copy(a).sub(_strokeSide);
  _strokeB0.copy(b).sub(_strokeSide);
  _strokeB1.copy(b).add(_strokeSide);
  ink.quad(_strokeA0, _strokeA1, _strokeB0, _strokeB1, color, alpha);
}

/**
 * Module-level pure point builder for break cleavage plates (zero inline closure allocation).
 */
function setBreakCleavagePt(
  out: THREE.Vector3,
  side: number,
  gap: number,
  u: number,
  vOff: number
): THREE.Vector3 {
  const v = side * (gap + vOff);
  out
    .copy(_cleavOrigin)
    .addScaledVector(_cleavToward, u)
    .addScaledVector(_cleavUp, v);
  return out;
}

function emitBreakCleavagePlates(
  ink: SkillInk,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  ageTicks: number,
  camRight?: THREE.Vector3 | null,
  camUp?: THREE.Vector3 | null,
  camForward?: THREE.Vector3 | null
): void {
  if (ageTicks < 0 || ageTicks > TIMING.breakCleavageTicks) return;
  const f = peakHold(ageTicks, 5.0, TIMING.breakCleavageTicks);
  if (f <= 0.01) return;
  const gap = 0.026 + 0.21 * smooth01((ageTicks + 0.5) / 7.0);

  if (camForward) {
    _cleavNorm.copy(camForward).negate();
  } else {
    _cleavNorm.set(nx, ny, nz);
    if (_cleavNorm.lengthSq() < 1e-5) _cleavNorm.set(0, 0, 1);
    _cleavNorm.normalize();
  }

  if (camRight && camUp) {
    _cleavToward.copy(camRight);
    _cleavUp.copy(camUp);
  } else {
    _cleavUp.set(0, 1, 0);
    _cleavToward.crossVectors(_cleavUp, _cleavNorm);
    if (_cleavToward.lengthSq() < 1e-5) _cleavToward.set(1, 0, 0);
    _cleavToward.normalize();
  }

  _cleavOrigin
    .set(x, y, z)
    .addScaledVector(_cleavNorm, BUDGETS.breakDepthBiasMeters);

  for (let side = -1; side <= 1; side += 2) {
    setBreakCleavagePt(_u0, side, gap, -0.34, 0.01);
    setBreakCleavagePt(_u1, side, gap, -0.11, -0.052);
    setBreakCleavagePt(_u2, side, gap, 0.024, 0.02);
    setBreakCleavagePt(_u3, side, gap, -0.14, 0.082);

    ink.quad(
      _u0,
      _u1,
      _u2,
      _u3,
      side === 1 ? PALETTE.crystalLavenderMid : PALETTE.crystalLavenderLight,
      f * 0.96
    );

    setBreakCleavagePt(_c0, side, gap, 0.29, 0.028);
    ink.tri(_u1, _u2, _c0, PALETTE.crystalLavenderDeep, f * 0.92);

    // High-contrast warm paper/cleavage seam edges readable on pale sand & #242A31 dark moss
    emitStroke(ink, _u0, _u1, 0.024, PALETTE.paperWarmEdge, f * 0.96, _cleavNorm);
    emitStroke(ink, _u1, _u2, 0.022, PALETTE.cleavageSeamPale, f * 0.94, _cleavNorm);
  }
}

export function emitShellBreakSlamInk(ink: SkillInk, params: ShellBreakInkParams): void {
  const low = params.low ?? false;
  const ox = params.x;
  const oy = params.y;
  const oz = params.z;
  const reach = params.radius;
  const age = params.ageTicks;
  const probe = params.floorProbe;

  if (params.kind === 'heavy-start') {
    if (age < 0 || age > TIMING.heavyStartTicks || !(reach > 0.01)) return;
    const tighten = smooth01((age + 0.5) / TIMING.heavyStartTicks);
    const alpha = (0.45 + 0.5 * tighten) * peakHold(age, 9.0, TIMING.heavyStartTicks);
    if (alpha <= 0.01) return;

    const r = reach * (1.06 - 0.08 * tighten);
    const seg = BUDGETS.lockSegments;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * TAU + 0.14;
      const a1 = ((i + 0.58) / seg) * TAU + 0.14;
      if (
        !sampleFloorPt(_u0, ox, oy, oz, a0, r, BUDGETS.groundHoverOffsetMeters, probe) ||
        !sampleFloorPt(_u1, ox, oy, oz, a0, r - 0.085, BUDGETS.groundHoverOffsetMeters, probe) ||
        !sampleFloorPt(_u2, ox, oy, oz, a1, r - 0.085, BUDGETS.groundHoverOffsetMeters, probe) ||
        !sampleFloorPt(_u3, ox, oy, oz, a1, r, BUDGETS.groundHoverOffsetMeters, probe)
      ) {
        continue;
      }
      ink.quad(_u0, _u1, _u2, _u3, PALETTE.smokyViolet, alpha * 0.86);
      emitStroke(ink, _u0, _u3, 0.024, PALETTE.crestCreamBorder, alpha * 0.92, _yAxis);

      if (i % 2 === 0) {
        const mid = (a0 + a1) * 0.5;
        if (
          sampleFloorPt(_c0, ox, oy, oz, mid, r + 0.05, BUDGETS.groundHoverOffsetMeters + 0.004, probe) &&
          sampleFloorPt(_c1, ox, oy, oz, mid, r - 0.17, BUDGETS.groundHoverOffsetMeters + 0.004, probe)
        ) {
          emitStroke(ink, _c0, _c1, 0.036, PALETTE.lockBracketLilac, alpha * 0.9, _yAxis);
        }
      }
    }
    return;
  }

  if (params.kind === 'heavy-impact') {
    if (age < 0 || age > TIMING.heavyImpactTicks || !(reach > 0.01)) return;
    const alpha = peakHold(age, 3.2, TIMING.heavyImpactTicks);
    if (alpha <= 0.01) return;
    const broad = smooth01((age + 0.5) / 6.0);
    const r = reach * (0.36 + 0.64 * broad);
    const seg = low ? BUDGETS.ringSegmentsLow : BUDGETS.ringSegmentsHigh;

    for (let i = 0; i < seg; i++) {
      if (i % 7 === 3) continue;
      const a0 = (i / seg) * TAU;
      const a1 = ((i + 0.91) / seg) * TAU;
      const s = Math.sin(((i + 0.25) / seg) * Math.PI);
      const w = (0.084 + 0.052 * s * s) * (1 - 0.28 * broad);

      if (
        !sampleFloorPt(_u0, ox, oy, oz, a0, r, BUDGETS.groundHoverOffsetMeters, probe) ||
        !sampleFloorPt(_u1, ox, oy, oz, a0, Math.max(0.03, r - w), BUDGETS.groundHoverOffsetMeters, probe) ||
        !sampleFloorPt(_u2, ox, oy, oz, a1, Math.max(0.03, r - w), BUDGETS.groundHoverOffsetMeters, probe) ||
        !sampleFloorPt(_u3, ox, oy, oz, a1, r, BUDGETS.groundHoverOffsetMeters, probe)
      ) {
        continue;
      }

      ink.quad(
        _u0,
        _u1,
        _u2,
        _u3,
        i % 2 === 0 ? PALETTE.smokySlate : PALETTE.smokySlateDark,
        alpha * 0.96
      );

      // High-contrast warm cream/paper outer crest border (#F2E6D0 / #FAF6EE) for dark-moss readability
      _c0.copy(_u0).lerp(_u1, 0.05);
      _c1.copy(_u0).lerp(_u1, 0.42);
      _c2.copy(_u3).lerp(_u2, 0.42);
      _c3.copy(_u3).lerp(_u2, 0.05);
      ink.quad(
        _c0,
        _c1,
        _c2,
        _c3,
        i % 3 === 0 ? PALETTE.paperWarmEdge : PALETTE.crestCreamBorder,
        alpha * 0.94
      );

      if (age < TIMING.wedgeCrestTicks && i % 5 === 0) {
        const wAlpha = alpha * peakHold(age, 2.0, TIMING.wedgeCrestTicks);
        if (
          sampleFloorPt(_c0, ox, oy, oz, a0, reach, BUDGETS.groundHoverOffsetMeters + 0.005, probe) &&
          sampleFloorPt(_c1, ox, oy, oz, a0, Math.max(0.04, reach - 0.21), BUDGETS.groundHoverOffsetMeters + 0.005, probe)
        ) {
          emitStroke(ink, _c0, _c1, 0.046, PALETTE.smokyMauve, wAlpha * 0.92, _yAxis);
        }
      }
    }
    return;
  }

  // params.kind === 'break'
  emitBreakCleavagePlates(
    ink,
    ox,
    oy,
    oz,
    params.normalX ?? 0,
    params.normalY ?? 0,
    params.normalZ ?? 1,
    age,
    params.camRight,
    params.camUp,
    params.camForward
  );
}

/**
 * Watertight 6-triangle closed triangular bipyramid rock/shell chunk geometry.
 * Every edge is shared by 2 faces (V=5, E=9, F=6), 6/6 face normals point strictly outward, tone <= 1.0.
 */
function createSixFacetRockChunkGeometry(): THREE.BufferGeometry {
  const T: readonly [number, number, number] = [0.04, 0.38, -0.02];
  const B: readonly [number, number, number] = [-0.04, -0.32, 0.02];
  const W0: readonly [number, number, number] = [-0.74, 0.06, -0.42];
  const W1: readonly [number, number, number] = [0.76, 0.02, -0.34];
  const W2: readonly [number, number, number] = [0.06, 0.05, 0.68];

  const facets: ReadonlyArray<
    readonly [
      readonly [number, number, number],
      readonly [number, number, number],
      readonly [number, number, number],
      number
    ]
  > = [
    [T, W0, W2, 1.0],
    [T, W2, W1, 0.90],
    [T, W1, W0, 0.82],
    [B, W2, W0, 0.72],
    [B, W1, W2, 0.64],
    [B, W0, W1, 0.68]
  ];

  const positions = new Float32Array(facets.length * 3 * 3);
  const colors = new Float32Array(facets.length * 3 * 3);
  let ptr = 0;

  for (let i = 0; i < facets.length; i++) {
    const [pA, pB, pC, rawTone] = facets[i];
    const tone = rawTone > 1.0 ? 1.0 : rawTone;
    const pts = [pA, pB, pC];
    for (let k = 0; k < 3; k++) {
      positions[ptr] = pts[k][0];
      positions[ptr + 1] = pts[k][1];
      positions[ptr + 2] = pts[k][2];
      colors[ptr] = tone;
      colors[ptr + 1] = tone * 0.98;
      colors[ptr + 2] = tone;
      ptr += 3;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

class SlamInkStream implements SkillInk {
  public readonly mesh: THREE.Mesh;
  public readonly geometry: THREE.BufferGeometry;
  public readonly material: THREE.MeshBasicMaterial;
  private readonly maxVertices: number;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly posRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly colRange: PreallocUpdateRange = { start: 0, count: 0 };
  private vertexCount = 0;

  public constructor(maxVertices: number) {
    this.maxVertices = maxVertices;
    this.positions = new Float32Array(maxVertices * 3);
    this.colors = new Float32Array(maxVertices * 4);
    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.colors, 4);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('color', this.colAttr);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      toneMapped: true
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'fx-shell-break-slam-ink';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 16;
  }

  public begin(): void {
    this.vertexCount = 0;
  }

  public get activeTriangles(): number {
    return Math.floor(this.vertexCount / 3);
  }

  public tri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: string,
    opacity: number,
    ba = opacity,
    ca = opacity
  ): void {
    if (opacity <= 0.004 && ba <= 0.004 && ca <= 0.004) return;
    if (this.vertexCount + 3 > this.maxVertices) return;
    const rgb = getCachedColor(color);
    this.writeVertex(a, rgb, opacity);
    this.writeVertex(b, rgb, ba);
    this.writeVertex(c, rgb, ca);
  }

  public quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: string,
    opacity: number,
    end = opacity
  ): void {
    this.tri(a, b, c, color, opacity, opacity, end);
    this.tri(a, c, d, color, opacity, end, end);
  }

  private writeVertex(p: THREE.Vector3, c: THREE.Color, a: number): void {
    const i3 = this.vertexCount * 3;
    const i4 = this.vertexCount * 4;
    this.positions[i3] = p.x;
    this.positions[i3 + 1] = p.y;
    this.positions[i3 + 2] = p.z;
    this.colors[i4] = c.r;
    this.colors[i4 + 1] = c.g;
    this.colors[i4 + 2] = c.b;
    this.colors[i4 + 3] = clamp(a, 0, 1);
    this.vertexCount += 1;
  }

  public end(): void {
    this.geometry.setDrawRange(0, this.vertexCount);
    if (this.vertexCount > 0) {
      setAttrUpdateRange(this.posAttr, this.posRange, this.vertexCount * 3);
      setAttrUpdateRange(this.colAttr, this.colRange, this.vertexCount * 4);
    }
    this.mesh.visible = this.vertexCount > 0;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export class ShellBreakSlamFX {
  public readonly group: THREE.Group;
  private quality: FXQuality;
  private floorProbe: FloorProbe | null;
  private readonly ink: SlamInkStream;
  private readonly chunkGeometry: THREE.BufferGeometry;
  private readonly chunkMaterial: THREE.MeshLambertMaterial;
  private readonly chunkMesh: THREE.InstancedMesh;
  private readonly chunkPool: RockChunkSlot[];
  private readonly chunkMatRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly chunkColRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly marks: SlamMarkSlot[];

  private markCursor = 0;
  private chunkCursor = 0;
  private activeMarkCount = 0;
  private activeChunkCount = 0;

  private lastTick = -1;
  private lastEpoch = -1;
  private lastConsumedEventId = -1;

  public constructor(options: ShellBreakSlamOptions = {}) {
    this.quality = options.quality ?? 'high';
    this.floorProbe = options.floorProbe ?? null;
    this.group = new THREE.Group();
    this.group.name = 'fx-A102-shell-break-slam';

    this.ink = new SlamInkStream(BUDGETS.inkMaxVerticesHigh);
    this.group.add(this.ink.mesh);

    this.chunkGeometry = createSixFacetRockChunkGeometry();
    this.chunkMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.FrontSide,
      flatShading: true,
      toneMapped: true
    });

    this.chunkMesh = new THREE.InstancedMesh(
      this.chunkGeometry,
      this.chunkMaterial,
      BUDGETS.highMaxChunks
    );
    this.chunkMesh.name = 'fx-shell-break-rock-chunks';
    this.chunkMesh.count = 0;
    this.chunkMesh.frustumCulled = false;
    this.chunkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const colorArray = new Float32Array(BUDGETS.highMaxChunks * 3);
    this.chunkMesh.instanceColor = new THREE.InstancedBufferAttribute(colorArray, 3);
    this.chunkMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.chunkMesh.visible = false;
    this.group.add(this.chunkMesh);

    this.chunkPool = [];
    for (let i = 0; i < BUDGETS.highMaxChunks; i++) {
      this.chunkPool.push({
        active: false,
        ageSec: 0,
        lifeSec: 0.5,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        spinX: 0,
        spinY: 0,
        spinZ: 0,
        scale: 0.08
      });
    }

    this.marks = [];
    for (let i = 0; i < BUDGETS.markRingCapacity; i++) {
      this.marks.push({
        active: false,
        code: SlamMarkCode.HeavyImpact,
        spawnTick: -999,
        x: 0,
        y: 0,
        z: 0,
        radius: 0,
        nx: 0,
        ny: 0,
        nz: 1
      });
    }
  }

  public setFloorProbe(probe: FloorProbe | null): void {
    this.floorProbe = probe;
  }

  public setQuality(quality: FXQuality): void {
    this.quality = quality;
  }

  public clear(): void {
    for (let i = 0; i < this.marks.length; i++) {
      this.marks[i].active = false;
    }
    for (let i = 0; i < this.chunkPool.length; i++) {
      this.chunkPool[i].active = false;
    }
    this.activeMarkCount = 0;
    this.activeChunkCount = 0;
    this.chunkMesh.count = 0;
    this.chunkMesh.visible = false;
    this.ink.begin();
    this.ink.end();
  }

  private cancelHeavyStartLocks(): void {
    for (let i = 0; i < this.marks.length; i++) {
      if (this.marks[i].active && this.marks[i].code === SlamMarkCode.HeavyStart) {
        this.marks[i].active = false;
      }
    }
  }

  public triggerEvent(event: ShellBreakFeedbackEvent): void {
    if (event.kind === 'interrupt') {
      this.cancelHeavyStartLocks();
      return;
    }

    const code =
      event.kind === 'heavy-start'
        ? SlamMarkCode.HeavyStart
        : event.kind === 'heavy-impact'
          ? SlamMarkCode.HeavyImpact
          : event.kind === 'break'
            ? SlamMarkCode.Break
            : 0;
    if (code === 0) return;

    // Strictly enforce src/fx/README.md contract: NEVER invent a private fallback damage radius!
    const r = event.radius ?? event.distance ?? 0;
    if (code !== SlamMarkCode.Break && !(r > 0.01)) {
      return;
    }

    if (code === SlamMarkCode.HeavyImpact) {
      this.cancelHeavyStartLocks();
    }

    const slot = this.marks[this.markCursor % this.marks.length];
    this.markCursor = (this.markCursor + 1) % this.marks.length;
    slot.active = true;
    slot.code = code;
    slot.spawnTick = event.tick;
    slot.x = event.x;
    slot.y = event.y;
    slot.z = event.z;
    slot.radius = r;
    slot.nx = event.nx ?? 0;
    slot.ny = event.ny ?? 0;
    slot.nz = event.nz ?? 1;

    if (code === SlamMarkCode.HeavyImpact || code === SlamMarkCode.Break) {
      this.spawnChunks(event.id, event.tick, slot);
    }
  }

  private spawnChunks(seedId: number, tick: number, mark: SlamMarkSlot): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxChunks : BUDGETS.highMaxChunks;
    const isBreak = mark.code === SlamMarkCode.Break;
    const count = isBreak
      ? low
        ? BUDGETS.chunksPerBreakLow
        : BUDGETS.chunksPerBreakHigh
      : low
        ? BUDGETS.chunksPerImpactLow
        : BUDGETS.chunksPerImpactHigh;

    seedRng(seedId * 211 + tick * 59 + mark.code * 23);
    const lifeRange = isBreak
      ? TIMING.chunkLifetimeSecBreak
      : TIMING.chunkLifetimeSecImpact;

    for (let i = 0; i < count; i++) {
      const idx = this.chunkCursor % maxPool;
      this.chunkCursor = (this.chunkCursor + 1) % maxPool;
      const s = this.chunkPool[idx];

      s.active = true;
      s.ageSec = 0;
      s.lifeSec = lifeRange[0] + (lifeRange[1] - lifeRange[0]) * nextRng();

      const ang = (i / count) * TAU + (nextRng() - 0.5) * 0.55;
      const radialStart = isBreak ? 0.12 + nextRng() * 0.18 : mark.radius * (0.35 + 0.45 * nextRng());
      const spd = isBreak ? 2.2 + nextRng() * 2.1 : 1.15 + nextRng() * 1.1;

      s.x = mark.x + Math.sin(ang) * radialStart;
      s.y = Math.max(
        BUDGETS.groundRestY + 0.05,
        mark.y + (isBreak ? 0.35 + nextRng() * 0.35 : 0.06 + nextRng() * 0.08)
      );
      s.z = mark.z + Math.cos(ang) * radialStart;

      s.vx = Math.sin(ang) * spd + mark.nx * (isBreak ? 0.65 : 0);
      s.vy = (isBreak ? 2.1 : 1.25) + nextRng() * 1.45;
      s.vz = Math.cos(ang) * spd + mark.nz * (isBreak ? 0.65 : 0);

      s.rotX = nextRng() * TAU;
      s.rotY = nextRng() * TAU;
      s.rotZ = nextRng() * TAU;
      s.spinX = (nextRng() - 0.5) * 10.5;
      s.spinY = (nextRng() - 0.5) * 12.0;
      s.spinZ = (nextRng() - 0.5) * 10.5;
      s.scale = isBreak ? 0.082 + nextRng() * 0.046 : 0.056 + nextRng() * 0.026;

      const palette = isBreak ? CHUNK_COLORS_BREAK : CHUNK_COLORS_IMPACT;
      _instColor.copy(getCachedColor(palette[(idx + i) % palette.length]));
      this.chunkMesh.setColorAt(idx, _instColor);
    }
  }

  public stepAtTick(tick: number, dtSec: number, camera?: THREE.Camera | null): void {
    let hasCam = false;
    if (camera) {
      hasCam = true;
      camera.getWorldDirection(_camDir);
      _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    }

    const low = this.quality === 'low';
    this.ink.begin();
    let liveMarks = 0;

    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i];
      if (!m.active) continue;
      const age = tick - m.spawnTick;
      const maxTicks =
        m.code === SlamMarkCode.HeavyStart
          ? TIMING.heavyStartTicks
          : m.code === SlamMarkCode.HeavyImpact
            ? TIMING.heavyImpactTicks
            : TIMING.breakCleavageTicks;

      if (age < 0 || age > maxTicks) {
        m.active = false;
        continue;
      }
      liveMarks += 1;

      const kind: ShellBreakEventKind =
        m.code === SlamMarkCode.HeavyStart
          ? 'heavy-start'
          : m.code === SlamMarkCode.HeavyImpact
            ? 'heavy-impact'
            : 'break';

      emitShellBreakSlamInk(this.ink, {
        kind,
        x: m.x,
        y: m.y,
        z: m.z,
        radius: m.radius,
        ageTicks: age,
        low,
        floorProbe: this.floorProbe,
        normalX: m.nx,
        normalY: m.ny,
        normalZ: m.nz,
        camRight: hasCam ? _camRight : null,
        camUp: hasCam ? _camUp : null,
        camForward: hasCam ? _camDir : null
      });
    }
    this.activeMarkCount = liveMarks;
    this.ink.end();

    this.stepChunks(dtSec);
  }

  public update(runtime: ShellBreakRuntime, camera?: THREE.Camera | null): void {
    const { state } = runtime;
    if (this.quality !== runtime.quality) {
      this.quality = runtime.quality;
    }

    if (state.epoch !== this.lastEpoch || state.tick < this.lastTick) {
      this.clear();
      this.lastEpoch = state.epoch;
      this.lastTick = state.tick;
      this.lastConsumedEventId = -1;
    }

    const dtTicks = this.lastTick < 0 ? 1 : Math.max(0, state.tick - this.lastTick);
    const dtSec = state.playing ? Math.min(dtTicks, 4) / TIMING.simulatorHz : 0;
    this.lastTick = state.tick;

    if (
      state.hero.phase === 'hurt' ||
      state.hero.phase === 'dead' ||
      state.hero.phase === 'dodge'
    ) {
      this.cancelHeavyStartLocks();
    }

    const events = state.events;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.epoch !== state.epoch) continue;
      if (ev.id <= this.lastConsumedEventId) continue;
      this.lastConsumedEventId = ev.id;
      if (state.tick - ev.tick > TIMING.maxEventCatchupTicks) continue;

      if (
        ev.kind === 'heavy-start' ||
        ev.kind === 'heavy-impact' ||
        ev.kind === 'break' ||
        ev.kind === 'interrupt'
      ) {
        this.triggerEvent(ev);
      }
    }

    this.stepAtTick(state.tick, dtSec, camera);
  }

  private stepChunks(dtSec: number): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxChunks : BUDGETS.highMaxChunks;
    let highestActive = -1;
    let liveCount = 0;
    const drag = Math.exp(-BUDGETS.airDragCoeff * dtSec);

    for (let i = 0; i < maxPool; i++) {
      const s = this.chunkPool[i];
      if (!s.active) {
        _mat4.makeScale(0, 0, 0);
        this.chunkMesh.setMatrixAt(i, _mat4);
        continue;
      }

      s.ageSec += dtSec;
      if (s.ageSec >= s.lifeSec) {
        s.active = false;
        _mat4.makeScale(0, 0, 0);
        this.chunkMesh.setMatrixAt(i, _mat4);
        continue;
      }

      if (dtSec > 0) {
        s.vx *= drag;
        s.vz *= drag;
        s.vy -= BUDGETS.gravityMps2 * dtSec;
        s.x += s.vx * dtSec;
        s.y += s.vy * dtSec;
        s.z += s.vz * dtSec;

        let floorY = BUDGETS.groundRestY;
        if (this.floorProbe) {
          const h = this.floorProbe(s.x, s.z);
          if (h !== null) {
            floorY = h + BUDGETS.groundRestY;
          }
        }

        if (s.y <= floorY) {
          s.y = floorY;
          if (Math.abs(s.vy) > 0.85) {
            s.vy = -s.vy * 0.24;
          } else {
            s.vy = 0;
          }
          s.vx *= 0.64;
          s.vz *= 0.64;
          s.spinX *= 0.45;
          s.spinY *= 0.5;
          s.spinZ *= 0.45;
        } else {
          s.rotX += s.spinX * dtSec;
          s.rotY += s.spinY * dtSec;
          s.rotZ += s.spinZ * dtSec;
        }
      }

      const t = clamp(s.ageSec / s.lifeSec, 0, 1);
      const shrink = 1 - smooth01(clamp((t - 0.72) / 0.28, 0, 1));
      const sc = s.scale * shrink;

      _pos.set(s.x, s.y, s.z);
      _euler.set(s.rotX, s.rotY, s.rotZ);
      _quat.setFromEuler(_euler);
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      this.chunkMesh.setMatrixAt(i, _mat4);

      highestActive = i;
      liveCount += 1;
    }

    this.activeChunkCount = liveCount;
    const drawInstances = highestActive + 1;
    this.chunkMesh.count = drawInstances;
    this.chunkMesh.visible = liveCount > 0;
    if (drawInstances > 0) {
      setAttrUpdateRange(this.chunkMesh.instanceMatrix, this.chunkMatRange, drawInstances * 16);
      if (this.chunkMesh.instanceColor) {
        setAttrUpdateRange(this.chunkMesh.instanceColor, this.chunkColRange, drawInstances * 3);
      }
    }
  }

  public getStats(): ShellBreakSlamStats {
    const inkTris = this.ink.activeTriangles;
    const chunkTris = this.activeChunkCount * BUDGETS.chunkTrianglesPerInstance;
    return {
      activeMarks: this.activeMarkCount,
      activeChunks: this.activeChunkCount,
      activeInkTriangles: inkTris,
      activeTriangles: inkTris + chunkTris,
      drawCalls: (this.ink.mesh.visible ? 1 : 0) + (this.chunkMesh.visible ? 1 : 0),
      materials: BUDGETS.materials,
      quality: this.quality
    };
  }

  public dispose(): void {
    this.ink.dispose();
    this.chunkGeometry.dispose();
    this.chunkMaterial.dispose();
    this.chunkMesh.dispose();
  }
}

export function createShellBreakSlamFX(options: ShellBreakSlamOptions = {}): ShellBreakSlamFX {
  return new ShellBreakSlamFX(options);
}
