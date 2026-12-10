import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';
export type FloorProbe = (x: number, z: number) => number | null;
export type EmberEchoEventKind = 'ember-start' | 'ember-contact';

export interface EmberEchoHeroState {
  readonly phase?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw?: number;
}

export interface EmberEchoJourneyState {
  readonly ember: number;
}

export interface EmberEchoFeedbackEvent {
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
  readonly nx?: number;
  readonly nz?: number;
}

export interface EmberEchoRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly playing: boolean;
  readonly hero: EmberEchoHeroState;
  readonly journey?: EmberEchoJourneyState;
  readonly events: readonly EmberEchoFeedbackEvent[];
}

export interface EmberEchoRuntime {
  readonly state: EmberEchoRuntimeState;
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

export interface EmberEchoInkParams {
  readonly kind: EmberEchoEventKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly ageTicks: number;
  readonly low?: boolean;
  readonly floorProbe?: FloorProbe | null;
  readonly camRight?: THREE.Vector3 | null;
  readonly camUp?: THREE.Vector3 | null;
  readonly camForward?: THREE.Vector3 | null;
}

export interface EmberEchoAssetSpec {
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
    readonly emberStartTicks: number;
    readonly emberContactTicks: number;
    readonly maxEventCatchupTicks: number;
    readonly scrapLifetimeSecContact: readonly [number, number];
    readonly scrapLifetimeSecRing: readonly [number, number];
  };
  readonly budgets: {
    readonly maxChargeLeaves: number;
    readonly heroCounterOffsetY: number;
    readonly ringSegmentsPerLobeLow: number;
    readonly ringSegmentsPerLobeHigh: number;
    readonly contactDepthBiasMeters: number;
    readonly groundHoverOffsetMeters: number;
    readonly groundRestY: number;
    readonly gravityMps2: number;
    readonly airDragCoeff: number;
    readonly lowMaxScraps: number;
    readonly highMaxScraps: number;
    readonly scrapsPerContactLow: number;
    readonly scrapsPerContactHigh: number;
    readonly scrapsPerStartLow: number;
    readonly scrapsPerStartHigh: number;
    readonly scrapTrianglesPerInstance: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly markRingCapacity: number;
    readonly materials: number;
  };
}

export interface EmberEchoOptions {
  readonly quality?: FXQuality;
  readonly floorProbe?: FloorProbe | null;
}

export interface EmberEchoStats {
  readonly emberChargeCount: number;
  readonly activeMarks: number;
  readonly activeScraps: number;
  readonly activeInkTriangles: number;
  readonly activeTriangles: number;
  readonly drawCalls: number;
  readonly materials: number;
  readonly quality: FXQuality;
}

const enum EmberMarkCode {
  EmberStart = 1,
  EmberContact = 2
}

interface EmberMarkSlot {
  active: boolean;
  code: EmberMarkCode;
  spawnTick: number;
  x: number;
  y: number;
  z: number;
  radius: number;
}

interface MapleScrapSlot {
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

const SPEC = assetSpecJson as unknown as EmberEchoAssetSpec;
const PALETTE = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGETS = SPEC.budgets;
const TAU = Math.PI * 2;

const MAPLE_LEAF_OUTLINE: ReadonlyArray<readonly [number, number]> = [
  [0.0, -0.82],
  [-0.21, -0.39],
  [-0.73, -0.23],
  [-0.48, -0.07],
  [-0.78, 0.26],
  [-0.39, 0.22],
  [-0.46, 0.60],
  [-0.20, 0.43],
  [0.0, 1.04],
  [0.20, 0.43],
  [0.46, 0.60],
  [0.39, 0.22],
  [0.78, 0.26],
  [0.48, -0.07],
  [0.73, -0.23],
  [0.24, -0.39]
];

const SCRAP_COLORS = [
  PALETTE.mapleBrickCrimson,
  PALETTE.mapleTerracotta,
  PALETTE.apricotFlameGold,
  PALETTE.paperCreamCut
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

let _rngState = 0x8a4d2c19;
function seedRng(seed: number): void {
  const s = (seed | 0) ^ 0x9e3779b9;
  _rngState = s === 0 ? 0x4cf5ad43 : s;
}
function nextRng(): number {
  let x = _rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  _rngState = x;
  return ((x >>> 0) % 100000) / 100000;
}

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _p3 = new THREE.Vector3();
const _q0 = new THREE.Vector3();
const _q1 = new THREE.Vector3();
const _q2 = new THREE.Vector3();
const _q3 = new THREE.Vector3();

const _leafRoot = new THREE.Vector3();
const _leafA = new THREE.Vector3();
const _leafB = new THREE.Vector3();
const _axisX = new THREE.Vector3();
const _axisY = new THREE.Vector3();

const _seedRight = new THREE.Vector3();
const _seedUp = new THREE.Vector3();
const _seedFwd = new THREE.Vector3();

const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _defaultRight = new THREE.Vector3(1, 0, 0);
const _defaultUp = new THREE.Vector3(0, 1, 0);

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

function setMaplePt(
  out: THREE.Vector3,
  ox: number,
  oy: number,
  oz: number,
  ax: THREE.Vector3,
  ay: THREE.Vector3,
  size: number,
  u: number,
  v: number
): THREE.Vector3 {
  out.set(
    ox + (ax.x * u + ay.x * v) * size,
    oy + (ax.y * u + ay.y * v) * size,
    oz + (ax.z * u + ay.z * v) * size
  );
  return out;
}

function emitFoldedMapleLeaf(
  ink: SkillInk,
  ox: number,
  oy: number,
  oz: number,
  ax: THREE.Vector3,
  ay: THREE.Vector3,
  size: number,
  leftHex: string,
  rightHex: string,
  alpha: number
): void {
  setMaplePt(_leafRoot, ox, oy, oz, ax, ay, size, 0.0, -0.24);
  const len = MAPLE_LEAF_OUTLINE.length;
  for (let i = 0; i < len; i++) {
    const a = MAPLE_LEAF_OUTLINE[i];
    const b = MAPLE_LEAF_OUTLINE[(i + 1) % len];
    setMaplePt(_leafA, ox, oy, oz, ax, ay, size, a[0], a[1]);
    setMaplePt(_leafB, ox, oy, oz, ax, ay, size, b[0], b[1]);
    ink.tri(_leafRoot, _leafA, _leafB, a[0] < 0 ? leftHex : rightHex, alpha);
  }
}

export function emitEmberCounterInk(
  ink: SkillInk,
  x: number,
  y: number,
  z: number,
  count: number,
  phaseTick: number,
  camRight?: THREE.Vector3 | null,
  camUp?: THREE.Vector3 | null
): void {
  const n = Math.min(BUDGETS.maxChargeLeaves, Math.max(0, Math.floor(count)));
  if (n < 1) return;

  const rx = camRight ?? _defaultRight;
  const ry = camUp ?? _defaultUp;

  for (let i = 0; i < n; i++) {
    const slot = i - (n - 1) * 0.5;
    const sway = 0.12 * slot + 0.11 * Math.sin(phaseTick * 0.055 + i * 1.4);
    const c = Math.cos(sway);
    const s = Math.sin(sway);

    const ox = x + rx.x * (slot * 0.148) + ry.x * (0.02 * (1 - Math.abs(slot)));
    const oy = y + rx.y * (slot * 0.148) + ry.y * (0.02 * (1 - Math.abs(slot)));
    const oz = z + rx.z * (slot * 0.148) + ry.z * (0.02 * (1 - Math.abs(slot)));

    _axisX.copy(rx).multiplyScalar(c).addScaledVector(ry, s);
    _axisY.copy(ry).multiplyScalar(c).addScaledVector(rx, -s);

    emitFoldedMapleLeaf(
      ink,
      ox,
      oy,
      oz,
      _axisX,
      _axisY,
      0.078,
      PALETTE.apricotFlameGold,
      PALETTE.mapleBrickCrimson,
      0.92
    );
  }
}

/**
 * Module-level pure point builder for folded ember flame wick seed (zero inline closures).
 */
function setEmberSeedPt(
  out: THREE.Vector3,
  ox: number,
  oy: number,
  oz: number,
  rise: number,
  u: number,
  v: number,
  depth = 0
): THREE.Vector3 {
  out.set(
    ox + _seedRight.x * u + _seedUp.x * (v + rise) + _seedFwd.x * depth,
    oy + _seedRight.y * u + _seedUp.y * (v + rise) + _seedFwd.y * depth,
    oz + _seedRight.z * u + _seedUp.z * (v + rise) + _seedFwd.z * depth
  );
  return out;
}

function emitEmberContactFlameSeed(
  ink: SkillInk,
  x: number,
  y: number,
  z: number,
  ageTicks: number,
  camRight?: THREE.Vector3 | null,
  camUp?: THREE.Vector3 | null,
  camForward?: THREE.Vector3 | null
): void {
  if (ageTicks < 0 || ageTicks > TIMING.emberContactTicks) return;
  const f = peakHold(ageTicks, 3.5, TIMING.emberContactTicks);
  if (f <= 0.01) return;
  const bloom = smooth01((ageTicks + 0.5) / 5.5);

  if (camForward) {
    _seedFwd.copy(camForward).negate();
  } else {
    _seedFwd.set(0, 0, 1);
  }
  _seedRight.copy(camRight ?? _defaultRight);
  _seedUp.copy(camUp ?? _defaultUp);

  const bias = BUDGETS.contactDepthBiasMeters;
  const bx = x + _seedFwd.x * bias;
  const by = y + _seedFwd.y * bias;
  const bz = z + _seedFwd.z * bias;
  const rise = 0.04 * bloom;
  const sc = 0.86 + 0.28 * bloom;

  // Outer folded origami flame seed petals + bright warm paper edge for dark moss readability
  setEmberSeedPt(_p0, bx, by, bz, rise, 0.0, -0.11 * sc, 0.01);
  setEmberSeedPt(_p1, bx, by, bz, rise, -0.14 * sc, 0.09 * sc, 0.02);
  setEmberSeedPt(_p2, bx, by, bz, rise, 0.0, 0.34 * sc, 0.0);
  setEmberSeedPt(_p3, bx, by, bz, rise, 0.14 * sc, 0.09 * sc, 0.02);

  ink.tri(_p0, _p1, _p2, PALETTE.apricotFlameGold, f * 0.96);
  ink.tri(_p0, _p2, _p3, PALETTE.mapleBrickCrimson, f * 0.94);

  // Inner bright apricot-white wick core
  setEmberSeedPt(_q0, bx, by, bz, rise, 0.0, -0.05 * sc, 0.025);
  setEmberSeedPt(_q1, bx, by, bz, rise, -0.065 * sc, 0.08 * sc, 0.03);
  setEmberSeedPt(_q2, bx, by, bz, rise, 0.0, 0.23 * sc, 0.02);
  setEmberSeedPt(_q3, bx, by, bz, rise, 0.065 * sc, 0.08 * sc, 0.03);

  ink.tri(_q0, _q1, _q2, PALETTE.paperWarmEdge, f * 0.98);
  ink.tri(_q0, _q2, _q3, PALETTE.apricotVeinBright, f * 0.96);

  // Flanking side ember sparks
  for (let side = -1; side <= 1; side += 2) {
    const spread = (0.16 + 0.11 * bloom) * side;
    setEmberSeedPt(_q0, bx, by, bz, rise, spread * 0.65, 0.02, 0.01);
    setEmberSeedPt(_q1, bx, by, bz, rise, spread * 1.15, 0.14 * sc, 0.01);
    setEmberSeedPt(_q2, bx, by, bz, rise, spread * 0.78, 0.22 * sc, 0.01);
    ink.tri(
      _q0,
      _q1,
      _q2,
      side < 0 ? PALETTE.mapleTerracotta : PALETTE.apricotVeinBright,
      f * 0.90
    );
  }
}

export function emitEmberEchoInk(ink: SkillInk, params: EmberEchoInkParams): void {
  if (params.kind === 'ember-contact') {
    emitEmberContactFlameSeed(
      ink,
      params.x,
      params.y,
      params.z,
      params.ageTicks,
      params.camRight,
      params.camUp,
      params.camForward
    );
    return;
  }

  // params.kind === 'ember-start'
  const age = params.ageTicks;
  const reach = params.radius;
  if (age < 0 || age > TIMING.emberStartTicks || !(reach > 0.01)) return;

  const low = params.low ?? false;
  const f = peakHold(age, 4.0, TIMING.emberStartTicks);
  if (f <= 0.01) return;
  const out = smooth01((age + 0.5) / 6.0);
  const r = reach * (0.78 + 0.22 * out);
  const seg = (low ? BUDGETS.ringSegmentsPerLobeLow : BUDGETS.ringSegmentsPerLobeHigh) * 3;
  const probe = params.floorProbe;

  for (let i = 0; i < seg; i++) {
    const a0 = (TAU * i) / seg;
    const a1 = (TAU * (i + 0.92)) / seg;
    const lobe = (1 + Math.cos(3 * (a0 + a1) * 0.5)) * 0.5;
    const w = 0.05 + 0.095 * lobe * (1 - 0.42 * out);

    if (
      !sampleFloorPt(_p0, params.x, params.y, params.z, a0, r, BUDGETS.groundHoverOffsetMeters, probe) ||
      !sampleFloorPt(_p1, params.x, params.y, params.z, a0, Math.max(0.03, r - w), BUDGETS.groundHoverOffsetMeters, probe) ||
      !sampleFloorPt(_p2, params.x, params.y, params.z, a1, Math.max(0.03, r - w), BUDGETS.groundHoverOffsetMeters, probe) ||
      !sampleFloorPt(_p3, params.x, params.y, params.z, a1, r, BUDGETS.groundHoverOffsetMeters, probe)
    ) {
      continue;
    }

    ink.quad(
      _p0,
      _p1,
      _p2,
      _p3,
      i % 3 === 0 ? PALETTE.mapleBrickDark : PALETTE.mapleBrickCrimson,
      f * 0.95
    );

    // High-contrast apricot gold & warm paper outer vein crest for dark-moss readability
    if (lobe > 0.48) {
      _q0.copy(_p0).lerp(_p1, 0.08);
      _q1.copy(_p0).lerp(_p1, 0.36);
      _q2.copy(_p3).lerp(_p2, 0.36);
      _q3.copy(_p3).lerp(_p2, 0.08);
      ink.quad(
        _q0,
        _q1,
        _q2,
        _q3,
        lobe > 0.82 ? PALETTE.paperWarmEdge : PALETTE.apricotFlameGold,
        f * 0.94
      );
    }
  }

  for (let j = 0; j < 3; j++) {
    const a = 0.3 + (j * TAU) / 3;
    if (
      sampleFloorPt(
        _p0,
        params.x,
        params.y,
        params.z,
        a,
        r * (0.59 + 0.15 * out),
        BUDGETS.groundHoverOffsetMeters + 0.016,
        probe
      )
    ) {
      _axisX.set(Math.cos(a), 0, -Math.sin(a));
      _axisY.set(Math.sin(a), 0, Math.cos(a));
      emitFoldedMapleLeaf(
        ink,
        _p0.x,
        _p0.y,
        _p0.z,
        _axisX,
        _axisY,
        0.13,
        PALETTE.apricotFlameGold,
        PALETTE.mapleTerracotta,
        f * 0.88
      );
    }
  }
}

/**
 * 5-triangle folded maple scrap geometry.
 * Winding [A, F, B]..[E, F, A] is strictly CCW around apex F so 5/5 normals face +Y and tone <= 1.0.
 */
function createFiveFacetMapleScrapGeometry(): THREE.BufferGeometry {
  const A: readonly [number, number, number] = [-0.66, -0.03, -0.28];
  const B: readonly [number, number, number] = [0.0, 0.06, -0.72];
  const C: readonly [number, number, number] = [0.66, 0.04, -0.22];
  const D: readonly [number, number, number] = [0.44, -0.05, 0.42];
  const E: readonly [number, number, number] = [-0.44, -0.06, 0.44];
  const F: readonly [number, number, number] = [0.0, 0.23, 0.02];

  const facets: ReadonlyArray<
    readonly [
      readonly [number, number, number],
      readonly [number, number, number],
      readonly [number, number, number],
      number
    ]
  > = [
    [A, F, B, 1.0],
    [B, F, C, 0.94],
    [C, F, D, 0.80],
    [D, F, E, 0.72],
    [E, F, A, 0.88]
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
      colors[ptr + 1] = tone * 0.97;
      colors[ptr + 2] = tone * 0.94;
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

class EmberInkStream implements SkillInk {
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
    this.mesh.name = 'fx-ember-echo-ink';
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

export class EmberEchoFX {
  public readonly group: THREE.Group;
  private quality: FXQuality;
  private floorProbe: FloorProbe | null;
  private readonly ink: EmberInkStream;
  private readonly scrapGeometry: THREE.BufferGeometry;
  private readonly scrapMaterial: THREE.MeshLambertMaterial;
  private readonly scrapMesh: THREE.InstancedMesh;
  private readonly scrapPool: MapleScrapSlot[];
  private readonly scrapMatRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly scrapColRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly marks: EmberMarkSlot[];

  private counterX = 0;
  private counterY = BUDGETS.heroCounterOffsetY;
  private counterZ = 0;
  private emberChargeCount = 0;

  private markCursor = 0;
  private scrapCursor = 0;
  private activeMarkCount = 0;
  private activeScrapCount = 0;

  private lastTick = -1;
  private lastEpoch = -1;
  private lastConsumedEventId = -1;

  public constructor(options: EmberEchoOptions = {}) {
    this.quality = options.quality ?? 'high';
    this.floorProbe = options.floorProbe ?? null;
    this.group = new THREE.Group();
    this.group.name = 'fx-A103-ember-echo';

    this.ink = new EmberInkStream(BUDGETS.inkMaxVerticesHigh);
    this.group.add(this.ink.mesh);

    this.scrapGeometry = createFiveFacetMapleScrapGeometry();
    this.scrapMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      flatShading: true,
      toneMapped: true
    });

    this.scrapMesh = new THREE.InstancedMesh(
      this.scrapGeometry,
      this.scrapMaterial,
      BUDGETS.highMaxScraps
    );
    this.scrapMesh.name = 'fx-ember-echo-maple-scraps';
    this.scrapMesh.count = 0;
    this.scrapMesh.frustumCulled = false;
    this.scrapMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const colorArray = new Float32Array(BUDGETS.highMaxScraps * 3);
    this.scrapMesh.instanceColor = new THREE.InstancedBufferAttribute(colorArray, 3);
    this.scrapMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.scrapMesh.visible = false;
    this.group.add(this.scrapMesh);

    this.scrapPool = [];
    for (let i = 0; i < BUDGETS.highMaxScraps; i++) {
      this.scrapPool.push({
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
        scale: 0.065
      });
    }

    this.marks = [];
    for (let i = 0; i < BUDGETS.markRingCapacity; i++) {
      this.marks.push({
        active: false,
        code: EmberMarkCode.EmberStart,
        spawnTick: -999,
        x: 0,
        y: 0,
        z: 0,
        radius: 0
      });
    }
  }

  public setFloorProbe(probe: FloorProbe | null): void {
    this.floorProbe = probe;
  }

  public setQuality(quality: FXQuality): void {
    this.quality = quality;
  }

  public setEmberCounter(heroX: number, heroY: number, heroZ: number, emberCount: number): void {
    this.counterX = heroX;
    this.counterY = heroY + BUDGETS.heroCounterOffsetY;
    this.counterZ = heroZ;
    this.emberChargeCount = Math.min(
      BUDGETS.maxChargeLeaves,
      Math.max(0, Math.floor(emberCount))
    );
  }

  public clear(): void {
    this.emberChargeCount = 0;
    for (let i = 0; i < this.marks.length; i++) {
      this.marks[i].active = false;
    }
    for (let i = 0; i < this.scrapPool.length; i++) {
      this.scrapPool[i].active = false;
    }
    this.activeMarkCount = 0;
    this.activeScrapCount = 0;
    this.scrapMesh.count = 0;
    this.scrapMesh.visible = false;
    this.ink.begin();
    this.ink.end();
  }

  public triggerEvent(event: EmberEchoFeedbackEvent): void {
    const code =
      event.kind === 'ember-start'
        ? EmberMarkCode.EmberStart
        : event.kind === 'ember-contact'
          ? EmberMarkCode.EmberContact
          : 0;
    if (code === 0) return;

    // Strictly enforce src/fx/README.md contract: NEVER invent a private fallback damage radius!
    const r = event.radius ?? event.distance ?? 0;
    if (code === EmberMarkCode.EmberStart && !(r > 0.01)) {
      return;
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

    this.spawnScraps(event.id, event.tick, slot);
  }

  private spawnScraps(seedId: number, tick: number, mark: EmberMarkSlot): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxScraps : BUDGETS.highMaxScraps;
    const isContact = mark.code === EmberMarkCode.EmberContact;
    const count = isContact
      ? low
        ? BUDGETS.scrapsPerContactLow
        : BUDGETS.scrapsPerContactHigh
      : low
        ? BUDGETS.scrapsPerStartLow
        : BUDGETS.scrapsPerStartHigh;

    seedRng(seedId * 223 + tick * 61 + mark.code * 29);
    const lifeRange = isContact
      ? TIMING.scrapLifetimeSecContact
      : TIMING.scrapLifetimeSecRing;

    for (let i = 0; i < count; i++) {
      const idx = this.scrapCursor % maxPool;
      this.scrapCursor = (this.scrapCursor + 1) % maxPool;
      const s = this.scrapPool[idx];

      s.active = true;
      s.ageSec = 0;
      s.lifeSec = lifeRange[0] + (lifeRange[1] - lifeRange[0]) * nextRng();

      const ang = (i / count) * TAU + (nextRng() - 0.5) * 0.6;
      const radial = isContact ? 0.08 + nextRng() * 0.14 : mark.radius * (0.55 + 0.35 * nextRng());
      const spd = isContact ? 1.65 + nextRng() * 1.55 : 0.95 + nextRng() * 0.85;

      s.x = mark.x + Math.sin(ang) * radial;
      s.y = Math.max(
        BUDGETS.groundRestY + 0.06,
        mark.y + (isContact ? 0.12 + nextRng() * 0.22 : 0.08 + nextRng() * 0.12)
      );
      s.z = mark.z + Math.cos(ang) * radial;

      s.vx = Math.sin(ang) * spd;
      s.vy = (isContact ? 1.85 : 1.15) + nextRng() * 1.25;
      s.vz = Math.cos(ang) * spd;

      s.rotX = nextRng() * TAU;
      s.rotY = nextRng() * TAU;
      s.rotZ = nextRng() * TAU;
      s.spinX = (nextRng() - 0.5) * 9.5;
      s.spinY = (nextRng() - 0.5) * 11.0;
      s.spinZ = (nextRng() - 0.5) * 9.5;
      s.scale = isContact ? 0.068 + nextRng() * 0.032 : 0.056 + nextRng() * 0.024;

      _instColor.copy(getCachedColor(SCRAP_COLORS[(idx + i) % SCRAP_COLORS.length]));
      this.scrapMesh.setColorAt(idx, _instColor);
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

    if (this.emberChargeCount > 0) {
      emitEmberCounterInk(
        this.ink,
        this.counterX,
        this.counterY,
        this.counterZ,
        this.emberChargeCount,
        tick,
        hasCam ? _camRight : null,
        hasCam ? _camUp : null
      );
    }

    let liveMarks = 0;
    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i];
      if (!m.active) continue;
      const age = tick - m.spawnTick;
      const maxTicks =
        m.code === EmberMarkCode.EmberStart
          ? TIMING.emberStartTicks
          : TIMING.emberContactTicks;

      if (age < 0 || age > maxTicks) {
        m.active = false;
        continue;
      }
      liveMarks += 1;

      emitEmberEchoInk(this.ink, {
        kind: m.code === EmberMarkCode.EmberStart ? 'ember-start' : 'ember-contact',
        x: m.x,
        y: m.y,
        z: m.z,
        radius: m.radius,
        ageTicks: age,
        low,
        floorProbe: this.floorProbe,
        camRight: hasCam ? _camRight : null,
        camUp: hasCam ? _camUp : null,
        camForward: hasCam ? _camDir : null
      });
    }
    this.activeMarkCount = liveMarks;
    this.ink.end();

    this.stepScraps(dtSec);
  }

  public update(runtime: EmberEchoRuntime, camera?: THREE.Camera | null): void {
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

    this.setEmberCounter(
      state.hero.x,
      state.hero.y,
      state.hero.z,
      state.journey ? state.journey.ember : 0
    );

    const events = state.events;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.epoch !== state.epoch) continue;
      if (ev.id <= this.lastConsumedEventId) continue;
      this.lastConsumedEventId = ev.id;
      if (state.tick - ev.tick > TIMING.maxEventCatchupTicks) continue;

      if (ev.kind === 'ember-start' || ev.kind === 'ember-contact') {
        this.triggerEvent(ev);
      }
    }

    this.stepAtTick(state.tick, dtSec, camera);
  }

  private stepScraps(dtSec: number): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxScraps : BUDGETS.highMaxScraps;
    let highestActive = -1;
    let liveCount = 0;
    const drag = Math.exp(-BUDGETS.airDragCoeff * dtSec);

    for (let i = 0; i < maxPool; i++) {
      const s = this.scrapPool[i];
      if (!s.active) {
        _mat4.makeScale(0, 0, 0);
        this.scrapMesh.setMatrixAt(i, _mat4);
        continue;
      }

      s.ageSec += dtSec;
      if (s.ageSec >= s.lifeSec) {
        s.active = false;
        _mat4.makeScale(0, 0, 0);
        this.scrapMesh.setMatrixAt(i, _mat4);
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
          s.vy = 0;
          s.vx *= 0.62;
          s.vz *= 0.62;
          s.rotX *= 0.35;
          s.rotZ *= 0.35;
          s.spinX = 0;
          s.spinY *= 0.4;
          s.spinZ = 0;
        } else {
          s.rotX += s.spinX * dtSec;
          s.rotY += s.spinY * dtSec;
          s.rotZ += s.spinZ * dtSec;
        }
      }

      const t = clamp(s.ageSec / s.lifeSec, 0, 1);
      const shrink = 1 - smooth01(clamp((t - 0.7) / 0.3, 0, 1));
      const sc = s.scale * shrink;

      _pos.set(s.x, s.y, s.z);
      _euler.set(s.rotX, s.rotY, s.rotZ);
      _quat.setFromEuler(_euler);
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      this.scrapMesh.setMatrixAt(i, _mat4);

      highestActive = i;
      liveCount += 1;
    }

    this.activeScrapCount = liveCount;
    const drawInstances = highestActive + 1;
    this.scrapMesh.count = drawInstances;
    this.scrapMesh.visible = liveCount > 0;
    if (drawInstances > 0) {
      setAttrUpdateRange(this.scrapMesh.instanceMatrix, this.scrapMatRange, drawInstances * 16);
      if (this.scrapMesh.instanceColor) {
        setAttrUpdateRange(this.scrapMesh.instanceColor, this.scrapColRange, drawInstances * 3);
      }
    }
  }

  public getStats(): EmberEchoStats {
    const inkTris = this.ink.activeTriangles;
    const scrapTris = this.activeScrapCount * BUDGETS.scrapTrianglesPerInstance;
    return {
      emberChargeCount: this.emberChargeCount,
      activeMarks: this.activeMarkCount,
      activeScraps: this.activeScrapCount,
      activeInkTriangles: inkTris,
      activeTriangles: inkTris + scrapTris,
      drawCalls: (this.ink.mesh.visible ? 1 : 0) + (this.scrapMesh.visible ? 1 : 0),
      materials: BUDGETS.materials,
      quality: this.quality
    };
  }

  public dispose(): void {
    this.ink.dispose();
    this.scrapGeometry.dispose();
    this.scrapMaterial.dispose();
    this.scrapMesh.dispose();
  }
}

export function createEmberEchoFX(options: EmberEchoOptions = {}): EmberEchoFX {
  return new EmberEchoFX(options);
}
