import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';
export type FloorProbe = (x: number, z: number) => number | null;
export type GlidePapersEventKind = 'glide-start' | 'updraft' | 'glide-end';

export interface GlidePapersHeroState {
  readonly phase?: string;
  readonly gliding?: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

export interface GlidePapersJourneyState {
  readonly travel: string;
}

export interface GlidePapersFeedbackEvent {
  readonly id: number;
  readonly tick: number;
  readonly epoch: number;
  readonly kind: string;
  readonly source?: 'hero' | 'boss' | 'world';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw?: number;
  readonly radius?: number;
}

export interface GlidePapersRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly playing: boolean;
  readonly hero: GlidePapersHeroState;
  readonly journey?: GlidePapersJourneyState;
  readonly events: readonly GlidePapersFeedbackEvent[];
}

export interface GlidePapersRuntime {
  readonly state: GlidePapersRuntimeState;
  readonly quality: FXQuality;
}

export interface GlideWakePoint {
  active: boolean;
  segmentId: number;
  tick: number;
  x: number;
  y: number;
  z: number;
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

export interface GlidePapersInkParams {
  readonly mode: 'wake' | 'updraft' | 'glide-end';
  readonly currentTick?: number;
  readonly leftRail?: readonly GlideWakePoint[];
  readonly leftHead?: number;
  readonly leftCount?: number;
  readonly rightRail?: readonly GlideWakePoint[];
  readonly rightHead?: number;
  readonly rightCount?: number;
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  readonly yaw?: number;
  readonly radius?: number;
  readonly ageTicks?: number;
  readonly low?: boolean;
  readonly floorProbe?: FloorProbe | null;
  readonly camNormal?: THREE.Vector3 | null;
}

export interface GlidePapersAssetSpec {
  readonly schema: string;
  readonly id: string;
  readonly code: string;
  readonly fxSlot: string;
  readonly displayName: string;
  readonly island: string;
  readonly category: string;
  readonly targetPath: string;
  readonly anchorsSampled: {
    readonly primary: readonly [string, string];
    readonly fallback: readonly [string, string];
  };
  readonly eventsConsumed: readonly string[];
  readonly stateSignalsRead: readonly string[];
  readonly fiveIslandCycleOrder: readonly [string, string, string, string, string];
  readonly palette: Readonly<Record<string, string>>;
  readonly timing: {
    readonly simulatorHz: number;
    readonly trailSampleIntervalTicks: number;
    readonly trailMaxAgeTicks: number;
    readonly flakeIntervalTicksLow: number;
    readonly flakeIntervalTicksHigh: number;
    readonly updraftTicks: number;
    readonly glideEndTicks: number;
    readonly maxEventCatchupTicks: number;
    readonly confettiLifetimeSec: readonly [number, number];
    readonly landingScrapLifetimeSec: readonly [number, number];
  };
  readonly budgets: {
    readonly minStepThresholdMeters: number;
    readonly minWindowDispMeters: number;
    readonly maxTeleportResetMeters: number;
    readonly trailCapacityPerSide: number;
    readonly updraftHelixSegmentsLow: number;
    readonly updraftHelixSegmentsHigh: number;
    readonly groundRestY: number;
    readonly confettiGravityMps2: number;
    readonly landingGravityMps2: number;
    readonly airDragCoeff: number;
    readonly lowMaxConfetti: number;
    readonly highMaxConfetti: number;
    readonly confettiPerLandingLow: number;
    readonly confettiPerLandingHigh: number;
    readonly confettiTrianglesPerInstance: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly markRingCapacity: number;
    readonly materials: number;
  };
}

export interface GlidePapersOptions {
  readonly quality?: FXQuality;
  readonly floorProbe?: FloorProbe | null;
}

export interface GlidePapersStats {
  readonly activeWakeSamples: number;
  readonly activeMarks: number;
  readonly activeConfetti: number;
  readonly nextIslandColorIndex: number;
  readonly activeInkTriangles: number;
  readonly activeTriangles: number;
  readonly drawCalls: number;
  readonly materials: number;
  readonly quality: FXQuality;
}

const enum GlideMarkCode {
  Updraft = 1,
  GlideEnd = 2
}

interface GlideMarkSlot {
  active: boolean;
  code: GlideMarkCode;
  spawnTick: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  radius: number;
}

interface ConfettiSlot {
  active: boolean;
  isLandingScrap: boolean;
  ageSec: number;
  lifeSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  flutterPhase: number;
  flutterFreq: number;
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

const SPEC = assetSpecJson as unknown as GlidePapersAssetSpec;
const PALETTE = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGETS = SPEC.budgets;
const TAU = Math.PI * 2;

export const FIVE_ISLAND_CONFETTI_COLORS: readonly [
  string,
  string,
  string,
  string,
  string
] = [
  '#6FA86E',
  '#B8DCE0',
  '#857096',
  '#C85A48',
  '#E9C477'
];

const MIN_STEP_SQ = BUDGETS.minStepThresholdMeters * BUDGETS.minStepThresholdMeters;
const MAX_TELEPORT_SQ = BUDGETS.maxTeleportResetMeters * BUDGETS.maxTeleportResetMeters;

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
for (const hex of FIVE_ISLAND_CONFETTI_COLORS) {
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

let _rngState = 0x49d2e7a5;
function seedRng(seed: number): void {
  const s = (seed | 0) ^ 0x9e3779b9;
  _rngState = s === 0 ? 0x94d049bb : s;
}
function nextRng(): number {
  let x = _rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  _rngState = x;
  return ((x >>> 0) % 100000) / 100000;
}

// Pre-allocated module-level ring cursor result (zero heap allocation in pushRingPoint)
const _ringResult = { head: 0, count: 0 };

function pushRingPoint(
  ring: GlideWakePoint[],
  head: number,
  count: number,
  segmentId: number,
  tick: number,
  x: number,
  y: number,
  z: number
): { head: number; count: number } {
  const cap = ring.length;
  const writeIdx = (head + count) % cap;
  const pt = ring[writeIdx];
  pt.active = true;
  pt.segmentId = segmentId;
  pt.tick = tick;
  pt.x = x;
  pt.y = y;
  pt.z = z;

  if (count < cap) {
    _ringResult.head = head;
    _ringResult.count = count + 1;
  } else {
    _ringResult.head = (head + 1) % cap;
    _ringResult.count = cap;
  }
  return _ringResult;
}

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _p3 = new THREE.Vector3();
const _anchorL = new THREE.Vector3();
const _anchorR = new THREE.Vector3();

const _strokeSide = new THREE.Vector3();
const _strokeDiff = new THREE.Vector3();
const _strokeA0 = new THREE.Vector3();
const _strokeA1 = new THREE.Vector3();
const _strokeB0 = new THREE.Vector3();
const _strokeB1 = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _camDir = new THREE.Vector3();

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
  alphaStart: number,
  normal: THREE.Vector3,
  alphaEnd = alphaStart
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
  ink.quad(_strokeA0, _strokeA1, _strokeB0, _strokeB1, color, alphaStart, alphaEnd);
}

function emitSingleWakeRail(
  ink: SkillInk,
  rail: readonly GlideWakePoint[],
  head: number,
  count: number,
  currentTick: number,
  sideIndex: number,
  camNormal: THREE.Vector3
): void {
  if (count < 2) return;
  const cap = rail.length;

  for (let i = 1; i < count; i++) {
    const a = rail[(head + i - 1) % cap];
    const b = rail[(head + i) % cap];
    if (!a.active || !b.active) continue;
    // Never bridge across a hover pause segment break or large tick gap!
    if (a.segmentId !== b.segmentId) continue;
    if (b.tick - a.tick > TIMING.trailSampleIntervalTicks * 2 + 0.5) continue;

    const ageA = currentTick - a.tick;
    const ageB = currentTick - b.tick;
    if (ageA > TIMING.trailMaxAgeTicks && ageB > TIMING.trailMaxAgeTicks) continue;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq < 0.0006 || distSq > MAX_TELEPORT_SQ) continue;

    const fadeA = 1 - smooth01(clamp(ageA / TIMING.trailMaxAgeTicks, 0, 1));
    const fadeB = 1 - smooth01(clamp(ageB / TIMING.trailMaxAgeTicks, 0, 1));
    const progress = i / count;

    _p0.set(a.x, a.y, a.z);
    _p1.set(b.x, b.y, b.z);

    const w = 0.02 + 0.018 * progress;
    emitStroke(
      ink,
      _p0,
      _p1,
      w,
      sideIndex === 0 ? PALETTE.wakeSeafoamCyan : PALETTE.paperCreamTrim,
      0.58 * fadeA,
      camNormal,
      0.66 * fadeB
    );
    emitStroke(
      ink,
      _p0,
      _p1,
      w * 0.44,
      PALETTE.paperWarmEdge,
      0.72 * fadeA,
      camNormal,
      0.82 * fadeB
    );
  }
}

export function emitGlidePapersInk(ink: SkillInk, params: GlidePapersInkParams): void {
  const normal = params.camNormal ?? _yAxis;
  const low = params.low ?? false;

  if (params.mode === 'wake') {
    const tick = params.currentTick ?? 0;
    if (params.leftRail && (params.leftCount ?? 0) >= 2) {
      emitSingleWakeRail(
        ink,
        params.leftRail,
        params.leftHead ?? 0,
        params.leftCount ?? 0,
        tick,
        0,
        normal
      );
    }
    if (params.rightRail && (params.rightCount ?? 0) >= 2) {
      emitSingleWakeRail(
        ink,
        params.rightRail,
        params.rightHead ?? 0,
        params.rightCount ?? 0,
        tick,
        1,
        normal
      );
    }
    return;
  }

  const ox = params.x ?? 0;
  const oy = params.y ?? 0;
  const oz = params.z ?? 0;
  const age = params.ageTicks ?? 0;

  if (params.mode === 'updraft') {
    if (age < 0 || age > TIMING.updraftTicks) return;
    const f = peakHold(age, 4.0, TIMING.updraftTicks);
    if (f <= 0.01) return;
    const climb = smooth01((age + 0.5) / TIMING.updraftTicks);
    const segs = low ? BUDGETS.updraftHelixSegmentsLow : BUDGETS.updraftHelixSegmentsHigh;
    const baseR = Math.max(0.32, params.radius ?? 0.52);

    for (let strand = 0; strand < 2; strand++) {
      const phaseOffset = strand * Math.PI;
      for (let i = 0; i < segs; i++) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const a0 = phaseOffset + climb * 3.4 + u0 * TAU * 1.15;
        const a1 = phaseOffset + climb * 3.4 + u1 * TAU * 1.15;
        const r0 = baseR * (1.0 - 0.34 * u0);
        const r1 = baseR * (1.0 - 0.34 * u1);
        const h0 = oy + 0.06 + (0.95 + 0.45 * climb) * u0;
        const h1 = oy + 0.06 + (0.95 + 0.45 * climb) * u1;

        _p0.set(ox + Math.cos(a0) * r0, h0, oz + Math.sin(a0) * r0);
        _p1.set(ox + Math.cos(a1) * r1, h1, oz + Math.sin(a1) * r1);

        const taper0 = Math.sin(u0 * Math.PI);
        const taper1 = Math.sin(u1 * Math.PI);
        emitStroke(
          ink,
          _p0,
          _p1,
          0.036,
          strand === 0 ? PALETTE.wakeSeafoamCyan : PALETTE.paperWarmEdge,
          f * (0.28 + 0.68 * taper0),
          _yAxis,
          f * (0.28 + 0.68 * taper1)
        );
      }
    }
    return;
  }

  // params.mode === 'glide-end': ground-hugging folded paper landing rim
  if (age < 0 || age > TIMING.glideEndTicks) return;
  const f = peakHold(age, 2.5, TIMING.glideEndTicks);
  if (f <= 0.01) return;
  const spread = smooth01((age + 0.5) / 5.5);
  const r = (params.radius && params.radius > 0.05 ? params.radius : 0.48) * (0.55 + 0.55 * spread);
  const seg = low ? 10 : 14;
  const yaw = params.yaw ?? 0;

  for (let i = 0; i < seg; i++) {
    if (i % 4 === 2) continue;
    const a0 = yaw + (i / seg) * TAU;
    const a1 = yaw + ((i + 0.86) / seg) * TAU;
    const w = 0.068 * (1 - 0.38 * spread);

    if (
      !sampleFloorPt(_p0, ox, oy, oz, a0, r, 0.028, params.floorProbe) ||
      !sampleFloorPt(_p1, ox, oy, oz, a0, Math.max(0.03, r - w), 0.028, params.floorProbe) ||
      !sampleFloorPt(_p2, ox, oy, oz, a1, Math.max(0.03, r - w), 0.028, params.floorProbe) ||
      !sampleFloorPt(_p3, ox, oy, oz, a1, r, 0.028, params.floorProbe)
    ) {
      continue;
    }

    ink.quad(
      _p0,
      _p1,
      _p2,
      _p3,
      i % 2 === 0 ? PALETTE.landingDustSand : PALETTE.landingDustSage,
      f * 0.90
    );
    emitStroke(ink, _p0, _p3, 0.02, PALETTE.paperWarmEdge, f * 0.94, _yAxis);
    emitStroke(ink, _p1, _p2, 0.016, PALETTE.landingFoldShadow, f * 0.72, _yAxis);
  }
}

/**
 * 4-triangle folded-corner origami paper confetti geometry.
 * Winding [N, C, E], [E, C, S], [S, C, W], [W, C, N] guarantees 4/4 face normals toward +Y and tone <= 1.0.
 */
function createFoldedCornerConfettiGeometry(): THREE.BufferGeometry {
  const N: readonly [number, number, number] = [0.0, 0.08, -0.78];
  const E: readonly [number, number, number] = [0.62, -0.04, -0.06];
  const S: readonly [number, number, number] = [0.04, 0.24, 0.72];
  const W: readonly [number, number, number] = [-0.62, -0.04, 0.04];
  const C: readonly [number, number, number] = [0.0, 0.06, 0.02];

  const facets: ReadonlyArray<
    readonly [
      readonly [number, number, number],
      readonly [number, number, number],
      readonly [number, number, number],
      number
    ]
  > = [
    [N, C, E, 0.94],
    [E, C, S, 1.0],
    [S, C, W, 0.76],
    [W, C, N, 0.84]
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
      colors[ptr + 1] = tone;
      colors[ptr + 2] = tone * 0.98;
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

class GlideInkStream implements SkillInk {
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
    this.mesh.name = 'fx-glide-papers-ink';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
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

export class GlidePapersFX {
  public readonly group: THREE.Group;
  private quality: FXQuality;
  private floorProbe: FloorProbe | null;
  private readonly ink: GlideInkStream;
  private readonly confettiGeometry: THREE.BufferGeometry;
  private readonly confettiMaterial: THREE.MeshLambertMaterial;
  private readonly confettiMesh: THREE.InstancedMesh;
  private readonly confettiPool: ConfettiSlot[];
  private readonly confettiMatRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly confettiColRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly marks: GlideMarkSlot[];

  private readonly leftRail: GlideWakePoint[];
  private readonly rightRail: GlideWakePoint[];
  private leftHead = 0;
  private leftCount = 0;
  private rightHead = 0;
  private rightCount = 0;
  private currentSegmentId = 1;

  private hasPrevSamplePos = false;
  private prevSampleX = 0;
  private prevSampleY = 0;
  private prevSampleZ = 0;
  private lastTrailSampleTick = -999;
  private lastFlakeEmitTick = -999;

  private cachedScene: THREE.Object3D | null = null;
  private cachedLeftAnchor: THREE.Object3D | null = null;
  private cachedRightAnchor: THREE.Object3D | null = null;

  private markCursor = 0;
  private confettiCursor = 0;
  private islandColorCursor = 0;
  private activeMarkCount = 0;
  private activeConfettiCount = 0;

  private lastTick = -1;
  private lastEpoch = -1;
  private lastConsumedEventId = -1;

  public constructor(options: GlidePapersOptions = {}) {
    this.quality = options.quality ?? 'high';
    this.floorProbe = options.floorProbe ?? null;
    this.group = new THREE.Group();
    this.group.name = 'fx-A104-glide-papers';

    this.ink = new GlideInkStream(BUDGETS.inkMaxVerticesHigh);
    this.group.add(this.ink.mesh);

    this.confettiGeometry = createFoldedCornerConfettiGeometry();
    this.confettiMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      flatShading: true,
      toneMapped: true
    });

    this.confettiMesh = new THREE.InstancedMesh(
      this.confettiGeometry,
      this.confettiMaterial,
      BUDGETS.highMaxConfetti
    );
    this.confettiMesh.name = 'fx-glide-five-island-confetti';
    this.confettiMesh.count = 0;
    this.confettiMesh.frustumCulled = false;
    this.confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const colorArray = new Float32Array(BUDGETS.highMaxConfetti * 3);
    this.confettiMesh.instanceColor = new THREE.InstancedBufferAttribute(colorArray, 3);
    this.confettiMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.confettiMesh.visible = false;
    this.group.add(this.confettiMesh);

    this.confettiPool = [];
    for (let i = 0; i < BUDGETS.highMaxConfetti; i++) {
      this.confettiPool.push({
        active: false,
        isLandingScrap: false,
        ageSec: 0,
        lifeSec: 1.0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        flutterPhase: 0,
        flutterFreq: 6.0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        spinX: 0,
        spinY: 0,
        spinZ: 0,
        scale: 0.06
      });
    }

    this.marks = [];
    for (let i = 0; i < BUDGETS.markRingCapacity; i++) {
      this.marks.push({
        active: false,
        code: GlideMarkCode.Updraft,
        spawnTick: -999,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        radius: 0.5
      });
    }

    this.leftRail = [];
    this.rightRail = [];
    for (let i = 0; i < BUDGETS.trailCapacityPerSide; i++) {
      this.leftRail.push({ active: false, segmentId: 0, tick: -999, x: 0, y: 0, z: 0 });
      this.rightRail.push({ active: false, segmentId: 0, tick: -999, x: 0, y: 0, z: 0 });
    }
  }

  public setFloorProbe(probe: FloorProbe | null): void {
    this.floorProbe = probe;
  }

  public setQuality(quality: FXQuality): void {
    this.quality = quality;
  }

  private clearWakeRails(): void {
    for (let i = 0; i < this.leftRail.length; i++) {
      this.leftRail[i].active = false;
      this.rightRail[i].active = false;
    }
    this.leftHead = 0;
    this.leftCount = 0;
    this.rightHead = 0;
    this.rightCount = 0;
    this.hasPrevSamplePos = false;
    this.currentSegmentId += 1;
  }

  /**
   * Breaks the active wake segment when hovering stationary so resuming glide motion
   * starts a fresh segment from the post-hover position without bridging a false long chord.
   */
  private resetHoverSegmentStart(): void {
    this.hasPrevSamplePos = false;
    this.currentSegmentId += 1;
  }

  public clear(): void {
    this.clearWakeRails();
    for (let i = 0; i < this.marks.length; i++) {
      this.marks[i].active = false;
    }
    for (let i = 0; i < this.confettiPool.length; i++) {
      this.confettiPool[i].active = false;
    }
    this.activeMarkCount = 0;
    this.activeConfettiCount = 0;
    this.islandColorCursor = 0;
    this.lastTrailSampleTick = -999;
    this.lastFlakeEmitTick = -999;
    this.confettiMesh.count = 0;
    this.confettiMesh.visible = false;
    this.ink.begin();
    this.ink.end();
  }

  private resolveAnchors(scene?: THREE.Object3D | null): boolean {
    if (!scene) return false;
    if (scene !== this.cachedScene) {
      this.cachedScene = scene;
      this.cachedLeftAnchor = null;
      this.cachedRightAnchor = null;
    }

    if (
      !this.cachedLeftAnchor ||
      !this.cachedRightAnchor ||
      !this.cachedLeftAnchor.parent ||
      !this.cachedRightAnchor.parent
    ) {
      const primaryL = scene.getObjectByName(SPEC.anchorsSampled.primary[0]) ?? null;
      const primaryR = scene.getObjectByName(SPEC.anchorsSampled.primary[1]) ?? null;
      if (primaryL && primaryR) {
        this.cachedLeftAnchor = primaryL;
        this.cachedRightAnchor = primaryR;
      } else {
        const fallbackL = scene.getObjectByName(SPEC.anchorsSampled.fallback[0]) ?? null;
        const fallbackR = scene.getObjectByName(SPEC.anchorsSampled.fallback[1]) ?? null;
        if (fallbackL && fallbackR) {
          this.cachedLeftAnchor = fallbackL;
          this.cachedRightAnchor = fallbackR;
        } else {
          this.cachedLeftAnchor = null;
          this.cachedRightAnchor = null;
          return false;
        }
      }
    }

    this.cachedLeftAnchor.getWorldPosition(_anchorL);
    this.cachedRightAnchor.getWorldPosition(_anchorR);
    return true;
  }

  private spawnNextCyclicConfetti(
    tick: number,
    lx: number,
    ly: number,
    lz: number,
    rx: number,
    ry: number,
    rz: number,
    heroYaw: number
  ): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxConfetti : BUDGETS.highMaxConfetti;
    const idx = this.confettiCursor % maxPool;
    this.confettiCursor = (this.confettiCursor + 1) % maxPool;
    const s = this.confettiPool[idx];

    seedRng(tick * 167 + idx * 31 + this.islandColorCursor * 13);
    const useRight = this.islandColorCursor % 2 === 1;
    const ax = useRight ? rx : lx;
    const ay = useRight ? ry : ly;
    const az = useRight ? rz : lz;

    s.active = true;
    s.isLandingScrap = false;
    s.ageSec = 0;
    s.lifeSec =
      TIMING.confettiLifetimeSec[0] +
      (TIMING.confettiLifetimeSec[1] - TIMING.confettiLifetimeSec[0]) * nextRng();

    s.x = ax + (nextRng() - 0.5) * 0.08;
    s.y = Math.max(BUDGETS.groundRestY + 0.08, ay + (nextRng() - 0.5) * 0.05);
    s.z = az + (nextRng() - 0.5) * 0.08;

    const backYaw = heroYaw + Math.PI + (nextRng() - 0.5) * 0.7;
    const drift = 0.28 + nextRng() * 0.34;
    s.vx = Math.sin(backYaw) * drift;
    s.vy = 0.16 + nextRng() * 0.24;
    s.vz = Math.cos(backYaw) * drift;

    s.flutterPhase = nextRng() * TAU;
    s.flutterFreq = 5.2 + nextRng() * 3.4;
    s.rotX = nextRng() * TAU;
    s.rotY = nextRng() * TAU;
    s.rotZ = nextRng() * TAU;
    s.spinX = (nextRng() - 0.5) * 5.5;
    s.spinY = (nextRng() - 0.5) * 7.0;
    s.spinZ = (nextRng() - 0.5) * 5.5;
    s.scale = 0.062 + nextRng() * 0.024;

    const colorHex = FIVE_ISLAND_CONFETTI_COLORS[this.islandColorCursor % 5];
    this.islandColorCursor = (this.islandColorCursor + 1) % 5;
    _instColor.copy(getCachedColor(colorHex));
    this.confettiMesh.setColorAt(idx, _instColor);
  }

  private spawnLandingScraps(
    seedId: number,
    tick: number,
    x: number,
    y: number,
    z: number
  ): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxConfetti : BUDGETS.highMaxConfetti;
    const count = low ? BUDGETS.confettiPerLandingLow : BUDGETS.confettiPerLandingHigh;
    seedRng(seedId * 193 + tick * 47);

    for (let i = 0; i < count; i++) {
      const idx = this.confettiCursor % maxPool;
      this.confettiCursor = (this.confettiCursor + 1) % maxPool;
      const s = this.confettiPool[idx];

      s.active = true;
      s.isLandingScrap = true;
      s.ageSec = 0;
      s.lifeSec =
        TIMING.landingScrapLifetimeSec[0] +
        (TIMING.landingScrapLifetimeSec[1] - TIMING.landingScrapLifetimeSec[0]) * nextRng();

      const ang = (i / count) * TAU + (nextRng() - 0.5) * 0.5;
      const spd = 1.05 + nextRng() * 0.95;
      s.x = x + Math.sin(ang) * 0.14;
      s.y = Math.max(BUDGETS.groundRestY + 0.04, y + 0.06 + nextRng() * 0.06);
      s.z = z + Math.cos(ang) * 0.14;
      s.vx = Math.sin(ang) * spd;
      s.vy = 0.85 + nextRng() * 0.75;
      s.vz = Math.cos(ang) * spd;

      s.flutterPhase = nextRng() * TAU;
      s.flutterFreq = 4.0;
      s.rotX = nextRng() * TAU;
      s.rotY = nextRng() * TAU;
      s.rotZ = nextRng() * TAU;
      s.spinX = (nextRng() - 0.5) * 8.0;
      s.spinY = (nextRng() - 0.5) * 9.0;
      s.spinZ = (nextRng() - 0.5) * 8.0;
      s.scale = 0.056 + nextRng() * 0.022;

      const colorHex = FIVE_ISLAND_CONFETTI_COLORS[this.islandColorCursor % 5];
      this.islandColorCursor = (this.islandColorCursor + 1) % 5;
      _instColor.copy(getCachedColor(colorHex));
      this.confettiMesh.setColorAt(idx, _instColor);
    }
  }

  public triggerEvent(ev: GlidePapersFeedbackEvent, fallbackYaw = 0): void {
    if (ev.kind === 'glide-start') {
      this.resetHoverSegmentStart();
      return;
    }

    const code =
      ev.kind === 'updraft'
        ? GlideMarkCode.Updraft
        : ev.kind === 'glide-end'
          ? GlideMarkCode.GlideEnd
          : 0;
    if (code === 0) return;

    const slot = this.marks[this.markCursor % this.marks.length];
    this.markCursor = (this.markCursor + 1) % this.marks.length;
    slot.active = true;
    slot.code = code;
    slot.spawnTick = ev.tick;
    slot.x = ev.x;
    slot.y = ev.y;
    slot.z = ev.z;
    slot.yaw = ev.yaw ?? fallbackYaw;
    slot.radius = ev.radius && ev.radius > 0.05 ? ev.radius : 0.52;

    if (code === GlideMarkCode.GlideEnd) {
      this.resetHoverSegmentStart();
      this.spawnLandingScraps(ev.id, ev.tick, ev.x, ev.y, ev.z);
    }
  }

  private sampleAirborneGlide(
    tick: number,
    hero: GlidePapersHeroState,
    journey: GlidePapersJourneyState | undefined,
    scene?: THREE.Object3D | null
  ): void {
    const hasGlideSkill = journey ? journey.travel === 'glide' : false;
    const isGliding = Boolean(hero.gliding || hero.phase === 'glide');
    if (!hasGlideSkill || !isGliding) {
      this.resetHoverSegmentStart();
      return;
    }

    // Never invent fake wings if neither cape.edge nor travel.glide anchors exist in scene
    if (!this.resolveAnchors(scene)) {
      this.resetHoverSegmentStart();
      return;
    }

    if (tick - this.lastTrailSampleTick < TIMING.trailSampleIntervalTicks) {
      return;
    }
    this.lastTrailSampleTick = tick;

    const mx = (_anchorL.x + _anchorR.x) * 0.5;
    const my = (_anchorL.y + _anchorR.y) * 0.5;
    const mz = (_anchorL.z + _anchorR.z) * 0.5;

    if (!this.hasPrevSamplePos) {
      this.hasPrevSamplePos = true;
      this.prevSampleX = mx;
      this.prevSampleY = my;
      this.prevSampleZ = mz;

      const resL = pushRingPoint(
        this.leftRail,
        this.leftHead,
        this.leftCount,
        this.currentSegmentId,
        tick,
        _anchorL.x,
        _anchorL.y,
        _anchorL.z
      );
      this.leftHead = resL.head;
      this.leftCount = resL.count;

      const resR = pushRingPoint(
        this.rightRail,
        this.rightHead,
        this.rightCount,
        this.currentSegmentId,
        tick,
        _anchorR.x,
        _anchorR.y,
        _anchorR.z
      );
      this.rightHead = resR.head;
      this.rightCount = resR.count;
      return;
    }

    const dx = mx - this.prevSampleX;
    const dy = my - this.prevSampleY;
    const dz = mz - this.prevSampleZ;
    const stepSq = dx * dx + dy * dy + dz * dz;

    if (stepSq > MAX_TELEPORT_SQ) {
      this.clearWakeRails();
      return;
    }

    // Stationary hover in mid-air: emit 0 exhaust AND break segment start to prevent chord bridging!
    if (stepSq < MIN_STEP_SQ) {
      this.resetHoverSegmentStart();
      return;
    }

    this.prevSampleX = mx;
    this.prevSampleY = my;
    this.prevSampleZ = mz;

    const resL = pushRingPoint(
      this.leftRail,
      this.leftHead,
      this.leftCount,
      this.currentSegmentId,
      tick,
      _anchorL.x,
      _anchorL.y,
      _anchorL.z
    );
    this.leftHead = resL.head;
    this.leftCount = resL.count;

    const resR = pushRingPoint(
      this.rightRail,
      this.rightHead,
      this.rightCount,
      this.currentSegmentId,
      tick,
      _anchorR.x,
      _anchorR.y,
      _anchorR.z
    );
    this.rightHead = resR.head;
    this.rightCount = resR.count;

    const flakeInterval =
      this.quality === 'low'
        ? TIMING.flakeIntervalTicksLow
        : TIMING.flakeIntervalTicksHigh;
    if (tick - this.lastFlakeEmitTick >= flakeInterval) {
      this.lastFlakeEmitTick = tick;
      this.spawnNextCyclicConfetti(
        tick,
        _anchorL.x,
        _anchorL.y,
        _anchorL.z,
        _anchorR.x,
        _anchorR.y,
        _anchorR.z,
        hero.yaw
      );
    }
  }

  public update(
    runtime: GlidePapersRuntime,
    scene?: THREE.Object3D | null,
    camera?: THREE.Camera | null
  ): void {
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

    const events = state.events;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.epoch !== state.epoch) continue;
      if (ev.id <= this.lastConsumedEventId) continue;
      this.lastConsumedEventId = ev.id;
      if (state.tick - ev.tick > TIMING.maxEventCatchupTicks) continue;

      if (
        ev.kind === 'glide-start' ||
        ev.kind === 'updraft' ||
        ev.kind === 'glide-end'
      ) {
        this.triggerEvent(ev, state.hero.yaw);
      }
    }

    if (state.playing) {
      this.sampleAirborneGlide(state.tick, state.hero, state.journey, scene);
    }

    if (camera) {
      camera.getWorldDirection(_camDir).negate();
    } else {
      _camDir.set(0, 1, 0);
    }

    const low = this.quality === 'low';
    this.ink.begin();

    emitGlidePapersInk(this.ink, {
      mode: 'wake',
      currentTick: state.tick,
      leftRail: this.leftRail,
      leftHead: this.leftHead,
      leftCount: this.leftCount,
      rightRail: this.rightRail,
      rightHead: this.rightHead,
      rightCount: this.rightCount,
      low,
      camNormal: _camDir
    });

    let liveMarks = 0;
    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i];
      if (!m.active) continue;
      const age = state.tick - m.spawnTick;
      const maxTicks =
        m.code === GlideMarkCode.Updraft ? TIMING.updraftTicks : TIMING.glideEndTicks;
      if (age < 0 || age > maxTicks) {
        m.active = false;
        continue;
      }
      liveMarks += 1;

      emitGlidePapersInk(this.ink, {
        mode: m.code === GlideMarkCode.Updraft ? 'updraft' : 'glide-end',
        x: m.x,
        y: m.y,
        z: m.z,
        yaw: m.yaw,
        radius: m.radius,
        ageTicks: age,
        low,
        floorProbe: this.floorProbe,
        camNormal: _camDir
      });
    }
    this.activeMarkCount = liveMarks;
    this.ink.end();

    this.stepConfetti(dtSec);
  }

  private stepConfetti(dtSec: number): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxConfetti : BUDGETS.highMaxConfetti;
    let highestActive = -1;
    let liveCount = 0;
    const drag = Math.exp(-BUDGETS.airDragCoeff * dtSec);

    for (let i = 0; i < maxPool; i++) {
      const s = this.confettiPool[i];
      if (!s.active) {
        _mat4.makeScale(0, 0, 0);
        this.confettiMesh.setMatrixAt(i, _mat4);
        continue;
      }

      s.ageSec += dtSec;
      if (s.ageSec >= s.lifeSec) {
        s.active = false;
        _mat4.makeScale(0, 0, 0);
        this.confettiMesh.setMatrixAt(i, _mat4);
        continue;
      }

      if (dtSec > 0) {
        const grav = s.isLandingScrap
          ? BUDGETS.landingGravityMps2
          : BUDGETS.confettiGravityMps2;
        const flutter = s.isLandingScrap
          ? 0
          : Math.sin(s.flutterPhase + s.ageSec * s.flutterFreq) * 0.55;

        s.vx = s.vx * drag + flutter * dtSec;
        s.vz = s.vz * drag + Math.cos(s.flutterPhase + s.ageSec * s.flutterFreq) * 0.4 * dtSec;
        s.vy -= grav * dtSec;
        if (!s.isLandingScrap && s.vy < -1.35) {
          s.vy = -1.35;
        }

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
          s.vy = 0;
          s.vx *= 0.58;
          s.vz *= 0.58;
          s.rotX *= 0.35;
          s.rotZ *= 0.35;
          s.spinX = 0;
          s.spinY *= 0.35;
          s.spinZ = 0;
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
      this.confettiMesh.setMatrixAt(i, _mat4);

      highestActive = i;
      liveCount += 1;
    }

    this.activeConfettiCount = liveCount;
    const drawInstances = highestActive + 1;
    this.confettiMesh.count = drawInstances;
    this.confettiMesh.visible = liveCount > 0;
    if (drawInstances > 0) {
      setAttrUpdateRange(
        this.confettiMesh.instanceMatrix,
        this.confettiMatRange,
        drawInstances * 16
      );
      if (this.confettiMesh.instanceColor) {
        setAttrUpdateRange(
          this.confettiMesh.instanceColor,
          this.confettiColRange,
          drawInstances * 3
        );
      }
    }
  }

  public getStats(): GlidePapersStats {
    const inkTris = this.ink.activeTriangles;
    const confettiTris = this.activeConfettiCount * BUDGETS.confettiTrianglesPerInstance;
    let liveWake = 0;
    for (let i = 0; i < this.leftCount; i++) {
      const pt = this.leftRail[(this.leftHead + i) % this.leftRail.length];
      if (pt.active && this.lastTick - pt.tick <= TIMING.trailMaxAgeTicks) {
        liveWake += 1;
      }
    }
    return {
      activeWakeSamples: liveWake,
      activeMarks: this.activeMarkCount,
      activeConfetti: this.activeConfettiCount,
      nextIslandColorIndex: this.islandColorCursor,
      activeInkTriangles: inkTris,
      activeTriangles: inkTris + confettiTris,
      drawCalls: (this.ink.mesh.visible ? 1 : 0) + (this.confettiMesh.visible ? 1 : 0),
      materials: BUDGETS.materials,
      quality: this.quality
    };
  }

  public dispose(): void {
    this.ink.dispose();
    this.confettiGeometry.dispose();
    this.confettiMaterial.dispose();
    this.confettiMesh.dispose();
  }
}

export function createGlidePapersFX(options: GlidePapersOptions = {}): GlidePapersFX {
  return new GlidePapersFX(options);
}
