import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';
export type WindSweepEventKind = 'wind-start' | 'wind-release' | 'wind-contact';

export interface WindHeroState {
  readonly phase: string;
  readonly actionId?: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

export interface WindSweepFeedbackEvent {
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
  readonly distance?: number;
  readonly halfAngle?: number;
  readonly nx?: number;
  readonly nz?: number;
}

export interface WindSweepRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly playing: boolean;
  readonly hero: WindHeroState;
  readonly events: readonly WindSweepFeedbackEvent[];
}

export interface WindSweepRuntime {
  readonly state: WindSweepRuntimeState;
  readonly quality: FXQuality;
}

export interface BladeEndpoints {
  readonly valid: boolean;
  readonly hiltX: number;
  readonly hiltY: number;
  readonly hiltZ: number;
  readonly tipX: number;
  readonly tipY: number;
  readonly tipZ: number;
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

export interface WindSweepAssetSpec {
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
  readonly palette: Readonly<Record<string, string>>;
  readonly timing: {
    readonly simulatorHz: number;
    readonly windStartTicks: number;
    readonly windReleaseTicks: number;
    readonly windContactTicks: number;
    readonly maxEventCatchupTicks: number;
    readonly leafLifetimeSecSwirl: readonly [number, number];
    readonly leafLifetimeSecContact: readonly [number, number];
  };
  readonly budgets: {
    readonly cameraDepthBiasMeters: number;
    readonly groundRestY: number;
    readonly gravityMps2: number;
    readonly lowMaxLeaves: number;
    readonly highMaxLeaves: number;
    readonly leavesPerStartLow: number;
    readonly leavesPerStartHigh: number;
    readonly leavesPerReleaseLow: number;
    readonly leavesPerReleaseHigh: number;
    readonly leavesPerContactLow: number;
    readonly leavesPerContactHigh: number;
    readonly leafTrianglesPerInstance: number;
    readonly arcSegmentsLow: number;
    readonly arcSegmentsHigh: number;
    readonly markRingCapacity: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly materials: number;
  };
}

export interface WindSweepOptions {
  readonly quality?: FXQuality;
}

export interface WindSweepStats {
  readonly activeMarks: number;
  readonly activeLeaves: number;
  readonly activeInkTriangles: number;
  readonly activeTriangles: number;
  readonly drawCalls: number;
  readonly materials: number;
  readonly quality: FXQuality;
}

const enum WindMarkCode {
  Start = 1,
  Release = 2,
  Contact = 3
}

interface WindMarkSlot {
  active: boolean;
  code: WindMarkCode;
  spawnTick: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  reach: number;
  halfAngle: number;
  nx: number;
  nz: number;
}

interface OrigamiLeafSlot {
  active: boolean;
  ageSec: number;
  lifeSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  swirlCenterX: number;
  swirlCenterZ: number;
  swirlOmega: number;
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

const SPEC = assetSpecJson as unknown as WindSweepAssetSpec;
const PALETTE = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGETS = SPEC.budgets;

const LEAF_COLORS = [
  PALETTE.leafMossLight,
  PALETTE.leafMossDark,
  PALETTE.leafStemSage,
  PALETTE.innerSeafoamCrescent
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

let _rngState = 0x3b8f29c1;
function seedRng(seed: number): void {
  const s = (seed | 0) ^ 0x85ebca6b;
  _rngState = s === 0 ? 0x27d4eb2f : s;
}
function nextRng(): number {
  let x = _rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  _rngState = x;
  return ((x >>> 0) % 100000) / 100000;
}

const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _v6 = new THREE.Vector3();
const _v7 = new THREE.Vector3();
const _hiltPos = new THREE.Vector3();
const _tipPos = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _instColor = new THREE.Color();

function setArcTrackPt(
  out: THREE.Vector3,
  ox: number,
  oy: number,
  oz: number,
  ang: number,
  outerR: number,
  radialDepth: number,
  bandScale: number,
  yLift: number
): THREE.Vector3 {
  const r = Math.max(0.04, outerR - radialDepth * bandScale);
  out.set(ox + Math.sin(ang) * r, oy + yLift, oz + Math.cos(ang) * r);
  return out;
}

export function emitWindSweepInk(
  ink: SkillInk,
  kind: WindSweepEventKind,
  originX: number,
  originY: number,
  originZ: number,
  yaw: number,
  reach: number,
  halfAngle: number,
  ageTicks: number,
  low: boolean,
  blade?: BladeEndpoints | null,
  camForward?: THREE.Vector3 | null,
  camRight?: THREE.Vector3 | null,
  camUp?: THREE.Vector3 | null
): void {
  if (kind === 'wind-start') {
    if (ageTicks < 0 || ageTicks > TIMING.windStartTicks) return;
    const progress = clamp((ageTicks + 0.5) / TIMING.windStartTicks, 0, 1);
    const alpha = peakHold(ageTicks, 2.5, TIMING.windStartTicks) * 0.92;
    if (alpha <= 0.01) return;

    const hx = blade && blade.valid ? blade.hiltX : originX + Math.sin(yaw) * 0.22;
    const hy = blade && blade.valid ? blade.hiltY : originY + 0.72;
    const hz = blade && blade.valid ? blade.hiltZ : originZ + Math.cos(yaw) * 0.22;
    const tx = blade && blade.valid ? blade.tipX : hx + Math.sin(yaw + 0.55) * 0.52;
    const ty = blade && blade.valid ? blade.tipY : hy + 0.08;
    const tz = blade && blade.valid ? blade.tipZ : hz + Math.cos(yaw + 0.55) * 0.52;

    const segs = low ? 6 : 9;
    const coilPhase = progress * Math.PI * 2.4;
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs;
      const u1 = (i + 1) / segs;
      const a0 = coilPhase + u0 * Math.PI * 2.2;
      const a1 = coilPhase + u1 * Math.PI * 2.2;
      const r0 = (0.055 + 0.075 * Math.sin(u0 * Math.PI)) * (0.65 + 0.35 * progress);
      const r1 = (0.055 + 0.075 * Math.sin(u1 * Math.PI)) * (0.65 + 0.35 * progress);
      const w = 0.022 + 0.014 * Math.sin(u0 * Math.PI);

      const cx0 = hx + (tx - hx) * u0 + Math.cos(a0) * r0;
      const cy0 = hy + (ty - hy) * u0 + Math.sin(a0) * r0 * 0.65;
      const cz0 = hz + (tz - hz) * u0 + Math.sin(a0) * r0;

      const cx1 = hx + (tx - hx) * u1 + Math.cos(a1) * r1;
      const cy1 = hy + (ty - hy) * u1 + Math.sin(a1) * r1 * 0.65;
      const cz1 = hz + (tz - hz) * u1 + Math.sin(a1) * r1;

      _v0.set(cx0, cy0 + w, cz0);
      _v1.set(cx0, cy0 - w, cz0);
      _v2.set(cx1, cy1 - w, cz1);
      _v3.set(cx1, cy1 + w, cz1);
      ink.quad(
        _v0,
        _v1,
        _v2,
        _v3,
        i % 2 === 0 ? PALETTE.innerSeafoamCrescent : PALETTE.leadingPaperWhite,
        alpha * (0.45 + 0.5 * u0),
        alpha * (0.45 + 0.5 * u1)
      );
    }
    return;
  }

  if (kind === 'wind-release') {
    if (
      ageTicks < 0 ||
      ageTicks > TIMING.windReleaseTicks ||
      !(reach > 0.01) ||
      !(halfAngle > 0.01)
    ) {
      return;
    }
    const n = low ? BUDGETS.arcSegmentsLow : BUDGETS.arcSegmentsHigh;
    const go = smooth01((ageTicks + 0.5) / 8.0);
    const alpha = peakHold(ageTicks, 3.2, TIMING.windReleaseTicks);
    if (alpha <= 0.01) return;

    const outerR = reach * (1 - 0.034 * go);
    const minAng = -halfAngle + go * halfAngle * 0.12;
    const maxAng = halfAngle;
    const thin = 1 - 0.52 * go;

    for (let j = 0; j < n; j++) {
      const u0 = j / n;
      const u1 = (j + 1) / n;
      const a0 = yaw + minAng + (maxAng - minAng) * u0;
      const a1 = yaw + minAng + (maxAng - minAng) * u1;
      const p0 = Math.pow(Math.sin(u0 * Math.PI), 0.72);
      const p1 = Math.pow(Math.sin(u1 * Math.PI), 0.72);
      const band0 = (0.022 + 0.165 * p0) * thin;
      const band1 = (0.022 + 0.165 * p1) * thin;
      const y0 = 0.06 + 0.072 * p0;
      const y1 = 0.06 + 0.072 * p1;

      setArcTrackPt(_v0, originX, originY, originZ, a0, outerR, 0.10, band0, y0 - 0.024);
      setArcTrackPt(_v1, originX, originY, originZ, a0, outerR, 1.15, band0, y0 - 0.028);
      setArcTrackPt(_v2, originX, originY, originZ, a1, outerR, 1.15, band1, y1 - 0.028);
      setArcTrackPt(_v3, originX, originY, originZ, a1, outerR, 0.10, band1, y1 - 0.024);
      ink.quad(_v0, _v1, _v2, _v3, PALETTE.paperDropShadow, alpha * 0.34 * p0, alpha * 0.34 * p1);

      setArcTrackPt(_v0, originX, originY, originZ, a0, outerR, 0.0, band0, y0);
      setArcTrackPt(_v1, originX, originY, originZ, a0, outerR, 1.0, band0, y0 - 0.008);
      setArcTrackPt(_v2, originX, originY, originZ, a1, outerR, 1.0, band1, y1 - 0.008);
      setArcTrackPt(_v3, originX, originY, originZ, a1, outerR, 0.0, band1, y1);
      ink.quad(
        _v0,
        _v1,
        _v2,
        _v3,
        PALETTE.mainTealCrescent,
        alpha * (0.28 + 0.7 * p0),
        alpha * (0.28 + 0.7 * p1)
      );

      setArcTrackPt(_v4, originX, originY, originZ, a0, outerR, 0.42, band0, y0 + 0.006);
      setArcTrackPt(_v5, originX, originY, originZ, a0, outerR, 0.96, band0, y0 + 0.002);
      setArcTrackPt(_v6, originX, originY, originZ, a1, outerR, 0.96, band1, y1 + 0.002);
      setArcTrackPt(_v7, originX, originY, originZ, a1, outerR, 0.42, band1, y1 + 0.006);
      ink.quad(
        _v4,
        _v5,
        _v6,
        _v7,
        PALETTE.innerSeafoamCrescent,
        alpha * (0.22 + 0.62 * p0),
        alpha * (0.22 + 0.62 * p1)
      );

      setArcTrackPt(_v0, originX, originY, originZ, a0, outerR, -0.22, band0, y0 + 0.008);
      setArcTrackPt(_v1, originX, originY, originZ, a0, outerR, 0.16, band0, y0 + 0.005);
      setArcTrackPt(_v2, originX, originY, originZ, a1, outerR, 0.16, band1, y1 + 0.005);
      setArcTrackPt(_v3, originX, originY, originZ, a1, outerR, -0.22, band1, y1 + 0.008);
      ink.quad(
        _v0,
        _v1,
        _v2,
        _v3,
        PALETTE.leadingPaperWhite,
        alpha * (0.26 + 0.72 * p0),
        alpha * (0.26 + 0.72 * p1)
      );

      if (j > 1 && j < n - 2 && j % 5 < 3) {
        setArcTrackPt(_v4, originX, originY, originZ, a0, outerR, 1.2, band0, y0 - 0.012);
        setArcTrackPt(_v5, originX, originY, originZ, a0, outerR, 1.52, band0, y0 - 0.018);
        setArcTrackPt(_v6, originX, originY, originZ, a1, outerR, 1.52, band1, y1 - 0.018);
        setArcTrackPt(_v7, originX, originY, originZ, a1, outerR, 1.2, band1, y1 - 0.012);
        ink.quad(
          _v4,
          _v5,
          _v6,
          _v7,
          PALETTE.reverseFoldSlateTeal,
          alpha * p0 * 0.56,
          alpha * p1 * 0.56
        );
      }
    }
    return;
  }

  if (ageTicks < 0 || ageTicks > TIMING.windContactTicks) return;
  const f = peakHold(ageTicks, 2.0, TIMING.windContactTicks);
  if (f <= 0.01) return;
  const expand = smooth01((ageTicks + 0.5) / 5.0);

  const bias = BUDGETS.cameraDepthBiasMeters;
  const bx = originX - (camForward ? camForward.x * bias : 0);
  const by = originY - (camForward ? camForward.y * bias : 0);
  const bz = originZ - (camForward ? camForward.z * bias : 0);

  const rx = camRight ? camRight.x : Math.cos(yaw);
  const ry = camRight ? camRight.y : 0;
  const rz = camRight ? camRight.z : -Math.sin(yaw);
  const ux = camUp ? camUp.x : 0;
  const uy = camUp ? camUp.y : 1;
  const uz = camUp ? camUp.z : 0;

  for (let s = -1; s <= 1; s += 2) {
    const tilt = s * 0.34;
    const dx = rx * Math.cos(tilt) + ux * Math.sin(tilt);
    const dy = ry * Math.cos(tilt) + uy * Math.sin(tilt);
    const dz = rz * Math.cos(tilt) + uz * Math.sin(tilt);

    const len = 0.24 + 0.16 * expand;
    const off = s * (0.045 + 0.03 * expand);
    const w = 0.032 * (1 - 0.45 * expand);

    const cx = bx + rx * off;
    const cy = by + uy * Math.abs(off) * 0.6;
    const cz = bz + rz * off;

    _v0.set(cx - dx * len * 0.55, cy - dy * len * 0.55 - 0.12, cz - dz * len * 0.55);
    _v1.set(cx + ux * w, cy + uy * w, cz + uz * w);
    _v2.set(cx + dx * len, cy + dy * len + 0.22 + 0.08 * expand, cz + dz * len);
    _v3.set(cx - ux * w, cy - uy * w, cz - uz * w);

    ink.tri(_v0, _v1, _v2, PALETTE.leadingPaperWhite, f * 0.96, f * 0.94, f * 0.85);
    ink.tri(_v0, _v2, _v3, PALETTE.mainTealCrescent, f * 0.90, f * 0.82, f * 0.88);
  }
}

function createCreasedOrigamiLeafGeometry(): THREE.BufferGeometry {
  const base: readonly [number, number, number] = [-0.82, -0.02, 0.0];
  const midSpineA: readonly [number, number, number] = [-0.18, 0.05, 0.02];
  const tip: readonly [number, number, number] = [0.92, -0.04, -0.08];
  const leftWingA: readonly [number, number, number] = [-0.22, 0.16, 0.36];
  const leftWingB: readonly [number, number, number] = [0.34, 0.14, 0.28];
  const rightWingA: readonly [number, number, number] = [-0.20, 0.16, -0.34];
  const rightWingB: readonly [number, number, number] = [0.36, 0.14, -0.29];

  const facets: ReadonlyArray<
    readonly [
      readonly [number, number, number],
      readonly [number, number, number],
      readonly [number, number, number],
      number
    ]
  > = [
    [base, leftWingA, midSpineA, 1.0],
    [midSpineA, leftWingA, leftWingB, 0.98],
    [midSpineA, leftWingB, tip, 0.95],
    [base, midSpineA, rightWingA, 0.74],
    [midSpineA, rightWingB, rightWingA, 0.72],
    [midSpineA, tip, rightWingB, 0.70]
  ];

  const positions = new Float32Array(facets.length * 3 * 3);
  const colors = new Float32Array(facets.length * 3 * 3);
  let ptr = 0;

  for (let i = 0; i < facets.length; i++) {
    const [a, b, c, rawTone] = facets[i];
    const tone = rawTone > 1.0 ? 1.0 : rawTone;
    const pts = [a, b, c];
    for (let k = 0; k < 3; k++) {
      positions[ptr] = pts[k][0];
      positions[ptr + 1] = pts[k][1];
      positions[ptr + 2] = pts[k][2];
      colors[ptr] = tone;
      colors[ptr + 1] = tone;
      colors[ptr + 2] = tone * 0.97;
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

class WindInkStream implements SkillInk {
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
    this.mesh.name = 'fx-wind-sweep-ink';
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

export class WindSweepFX {
  public readonly group: THREE.Group;
  private quality: FXQuality;
  private readonly ink: WindInkStream;
  private readonly leafGeometry: THREE.BufferGeometry;
  private readonly leafMaterial: THREE.MeshLambertMaterial;
  private readonly leafMesh: THREE.InstancedMesh;
  private readonly leafPool: OrigamiLeafSlot[];
  private readonly leafMatRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly leafColRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly marks: WindMarkSlot[];

  private readonly bladeState: {
    valid: boolean;
    hiltX: number;
    hiltY: number;
    hiltZ: number;
    tipX: number;
    tipY: number;
    tipZ: number;
  } = {
    valid: false,
    hiltX: 0,
    hiltY: 0,
    hiltZ: 0,
    tipX: 0,
    tipY: 0,
    tipZ: 0
  };

  private cachedScene: THREE.Object3D | null = null;
  private cachedHiltAnchor: THREE.Object3D | null = null;
  private cachedTipAnchor: THREE.Object3D | null = null;

  private markCursor = 0;
  private leafCursor = 0;
  private activeMarkCount = 0;
  private activeLeafCount = 0;

  private lastTick = -1;
  private lastEpoch = -1;
  private lastConsumedEventId = -1;

  public constructor(options: WindSweepOptions = {}) {
    this.quality = options.quality ?? 'high';
    this.group = new THREE.Group();
    this.group.name = 'fx-A100-wind-sweep';

    this.ink = new WindInkStream(BUDGETS.inkMaxVerticesHigh);
    this.group.add(this.ink.mesh);

    this.leafGeometry = createCreasedOrigamiLeafGeometry();
    this.leafMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      flatShading: true,
      toneMapped: true
    });

    this.leafMesh = new THREE.InstancedMesh(
      this.leafGeometry,
      this.leafMaterial,
      BUDGETS.highMaxLeaves
    );
    this.leafMesh.name = 'fx-wind-sweep-origami-leaves';
    this.leafMesh.count = 0;
    this.leafMesh.frustumCulled = false;
    this.leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const colorArray = new Float32Array(BUDGETS.highMaxLeaves * 3);
    this.leafMesh.instanceColor = new THREE.InstancedBufferAttribute(colorArray, 3);
    this.leafMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.leafMesh.visible = false;
    this.group.add(this.leafMesh);

    this.leafPool = [];
    for (let i = 0; i < BUDGETS.highMaxLeaves; i++) {
      this.leafPool.push({
        active: false,
        ageSec: 0,
        lifeSec: 0.4,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        swirlCenterX: 0,
        swirlCenterZ: 0,
        swirlOmega: 0,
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
        code: WindMarkCode.Release,
        spawnTick: -999,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        reach: 0,
        halfAngle: 0,
        nx: 0,
        nz: 1
      });
    }
  }

  public setQuality(quality: FXQuality): void {
    this.quality = quality;
  }

  public clear(): void {
    for (let i = 0; i < this.marks.length; i++) {
      this.marks[i].active = false;
    }
    for (let i = 0; i < this.leafPool.length; i++) {
      this.leafPool[i].active = false;
    }
    this.activeMarkCount = 0;
    this.activeLeafCount = 0;
    this.leafMesh.count = 0;
    this.leafMesh.visible = false;
    this.ink.begin();
    this.ink.end();
  }

  private resolveBladeAnchors(scene?: THREE.Object3D | null): void {
    if (!scene) {
      this.bladeState.valid = false;
      return;
    }
    if (scene !== this.cachedScene) {
      this.cachedScene = scene;
      this.cachedHiltAnchor = null;
      this.cachedTipAnchor = null;
    }
    if (!this.cachedHiltAnchor || !this.cachedHiltAnchor.parent) {
      this.cachedHiltAnchor = scene.getObjectByName(SPEC.anchorsConsumed[0]) ?? null;
    }
    if (!this.cachedTipAnchor || !this.cachedTipAnchor.parent) {
      this.cachedTipAnchor = scene.getObjectByName(SPEC.anchorsConsumed[1]) ?? null;
    }
    if (!this.cachedHiltAnchor || !this.cachedTipAnchor) {
      this.bladeState.valid = false;
      return;
    }
    this.cachedHiltAnchor.getWorldPosition(_hiltPos);
    this.cachedTipAnchor.getWorldPosition(_tipPos);
    this.bladeState.valid = true;
    this.bladeState.hiltX = _hiltPos.x;
    this.bladeState.hiltY = _hiltPos.y;
    this.bladeState.hiltZ = _hiltPos.z;
    this.bladeState.tipX = _tipPos.x;
    this.bladeState.tipY = _tipPos.y;
    this.bladeState.tipZ = _tipPos.z;
  }

  public triggerEvent(ev: WindSweepFeedbackEvent, fallbackYaw = 0): void {
    const code =
      ev.kind === 'wind-start'
        ? WindMarkCode.Start
        : ev.kind === 'wind-release'
          ? WindMarkCode.Release
          : ev.kind === 'wind-contact'
            ? WindMarkCode.Contact
            : 0;
    if (code === 0) return;

    const reach = ev.radius ?? ev.distance ?? 0;
    const halfAngle = ev.halfAngle ?? 0;

    if (code === WindMarkCode.Release && (!(reach > 0.01) || !(halfAngle > 0.01))) {
      return;
    }

    if (code === WindMarkCode.Release) {
      for (let i = 0; i < this.marks.length; i++) {
        if (this.marks[i].active && this.marks[i].code === WindMarkCode.Start) {
          this.marks[i].active = false;
        }
      }
    }

    const slot = this.marks[this.markCursor % this.marks.length];
    this.markCursor = (this.markCursor + 1) % this.marks.length;
    slot.active = true;
    slot.code = code;
    slot.spawnTick = ev.tick;
    slot.x = ev.x;
    slot.y = ev.y;
    slot.z = ev.z;
    slot.yaw = ev.yaw ?? fallbackYaw;
    slot.reach = reach;
    slot.halfAngle = halfAngle;
    slot.nx = ev.nx ?? Math.sin(slot.yaw);
    slot.nz = ev.nz ?? Math.cos(slot.yaw);

    this.spawnLeavesForEvent(ev.id, ev.tick, slot);
  }

  private spawnLeavesForEvent(seedId: number, tick: number, mark: WindMarkSlot): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxLeaves : BUDGETS.highMaxLeaves;
    const count =
      mark.code === WindMarkCode.Start
        ? low
          ? BUDGETS.leavesPerStartLow
          : BUDGETS.leavesPerStartHigh
        : mark.code === WindMarkCode.Release
          ? low
            ? BUDGETS.leavesPerReleaseLow
            : BUDGETS.leavesPerReleaseHigh
          : low
            ? BUDGETS.leavesPerContactLow
            : BUDGETS.leavesPerContactHigh;

    seedRng(seedId * 173 + tick * 41 + mark.code * 13);
    const lifeRange =
      mark.code === WindMarkCode.Contact
        ? TIMING.leafLifetimeSecContact
        : TIMING.leafLifetimeSecSwirl;

    for (let i = 0; i < count; i++) {
      const idx = this.leafCursor % maxPool;
      this.leafCursor = (this.leafCursor + 1) % maxPool;
      const s = this.leafPool[idx];

      s.active = true;
      s.ageSec = 0;
      s.lifeSec = lifeRange[0] + (lifeRange[1] - lifeRange[0]) * nextRng();
      s.swirlCenterX = mark.x;
      s.swirlCenterZ = mark.z;

      if (mark.code === WindMarkCode.Release) {
        const u = count > 1 ? i / (count - 1) : 0.5;
        const ang = mark.yaw + (-mark.halfAngle + 2 * mark.halfAngle * u) * 0.86;
        const r = mark.reach * (0.72 + 0.24 * nextRng());
        s.x = mark.x + Math.sin(ang) * r;
        s.y = Math.max(BUDGETS.groundRestY + 0.08, mark.y + 0.14 + nextRng() * 0.24);
        s.z = mark.z + Math.cos(ang) * r;
        const tang = ang + Math.PI * 0.5;
        const spd = 1.65 + nextRng() * 1.15;
        s.vx = Math.sin(tang) * spd + Math.sin(ang) * 0.45;
        s.vy = 0.72 + nextRng() * 0.65;
        s.vz = Math.cos(tang) * spd + Math.cos(ang) * 0.45;
        s.swirlOmega = 3.2;
        s.scale = 0.075 + nextRng() * 0.032;
      } else if (mark.code === WindMarkCode.Contact) {
        const burstAng = Math.atan2(mark.nx, mark.nz) + (nextRng() - 0.5) * 1.65;
        const spd = 1.85 + nextRng() * 1.65;
        s.x = mark.x + (nextRng() - 0.5) * 0.12;
        s.y = Math.max(BUDGETS.groundRestY + 0.08, mark.y + 0.06 + nextRng() * 0.14);
        s.z = mark.z + (nextRng() - 0.5) * 0.12;
        s.vx = Math.sin(burstAng) * spd;
        s.vy = 1.45 + nextRng() * 1.35;
        s.vz = Math.cos(burstAng) * spd;
        s.swirlOmega = 0;
        s.scale = 0.068 + nextRng() * 0.028;
      } else {
        const hx = this.bladeState.valid ? this.bladeState.tipX : mark.x;
        const hy = this.bladeState.valid ? this.bladeState.tipY : mark.y + 0.76;
        const hz = this.bladeState.valid ? this.bladeState.tipZ : mark.z;
        const a = nextRng() * Math.PI * 2;
        s.x = hx + Math.cos(a) * 0.12;
        s.y = Math.max(BUDGETS.groundRestY + 0.1, hy);
        s.z = hz + Math.sin(a) * 0.12;
        s.vx = -Math.sin(a) * 0.85;
        s.vy = 0.55 + nextRng() * 0.45;
        s.vz = Math.cos(a) * 0.85;
        s.swirlOmega = 4.0;
        s.scale = 0.064 + nextRng() * 0.024;
      }

      s.rotX = nextRng() * Math.PI * 2;
      s.rotY = nextRng() * Math.PI * 2;
      s.rotZ = nextRng() * Math.PI * 2;
      s.spinX = (nextRng() - 0.5) * 9.5;
      s.spinY = (nextRng() - 0.5) * 11.0;
      s.spinZ = (nextRng() - 0.5) * 9.5;

      const colorHex =
        mark.code === WindMarkCode.Contact && i === 0
          ? PALETTE.leadingPaperWhite
          : LEAF_COLORS[(idx + i) % LEAF_COLORS.length];
      _instColor.copy(getCachedColor(colorHex));
      this.leafMesh.setColorAt(idx, _instColor);
    }
  }

  public update(
    runtime: WindSweepRuntime,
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

    this.resolveBladeAnchors(scene);

    const phase = state.hero.phase;
    if (phase !== 'attack' && phase !== 'charge' && phase !== 'skill') {
      for (let i = 0; i < this.marks.length; i++) {
        if (this.marks[i].active && this.marks[i].code === WindMarkCode.Start) {
          this.marks[i].active = false;
        }
      }
    }

    const events = state.events;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.epoch !== state.epoch) continue;
      if (ev.id <= this.lastConsumedEventId) continue;
      this.lastConsumedEventId = ev.id;
      if (state.tick - ev.tick > TIMING.maxEventCatchupTicks) continue;
      if (ev.source && ev.source !== 'hero') continue;

      if (
        ev.kind === 'wind-start' ||
        ev.kind === 'wind-release' ||
        ev.kind === 'wind-contact'
      ) {
        this.triggerEvent(ev, state.hero.yaw);
      }
    }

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
      const age = state.tick - m.spawnTick;
      const maxTicks =
        m.code === WindMarkCode.Start
          ? TIMING.windStartTicks
          : m.code === WindMarkCode.Release
            ? TIMING.windReleaseTicks
            : TIMING.windContactTicks;
      if (age < 0 || age > maxTicks) {
        m.active = false;
        continue;
      }
      liveMarks += 1;
      const kind: WindSweepEventKind =
        m.code === WindMarkCode.Start
          ? 'wind-start'
          : m.code === WindMarkCode.Release
            ? 'wind-release'
            : 'wind-contact';

      emitWindSweepInk(
        this.ink,
        kind,
        m.code === WindMarkCode.Start ? state.hero.x : m.x,
        m.code === WindMarkCode.Start ? state.hero.y : m.y,
        m.code === WindMarkCode.Start ? state.hero.z : m.z,
        m.code === WindMarkCode.Start ? state.hero.yaw : m.yaw,
        m.reach,
        m.halfAngle,
        age,
        low,
        this.bladeState,
        hasCam ? _camDir : null,
        hasCam ? _camRight : null,
        hasCam ? _camUp : null
      );
    }
    this.activeMarkCount = liveMarks;
    this.ink.end();

    this.stepLeaves(dtSec);
  }

  private stepLeaves(dtSec: number): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxLeaves : BUDGETS.highMaxLeaves;
    let highestActive = -1;
    let liveCount = 0;
    const drag = Math.exp(-1.15 * dtSec);

    for (let i = 0; i < maxPool; i++) {
      const s = this.leafPool[i];
      if (!s.active) {
        _mat4.makeScale(0, 0, 0);
        this.leafMesh.setMatrixAt(i, _mat4);
        continue;
      }

      s.ageSec += dtSec;
      if (s.ageSec >= s.lifeSec) {
        s.active = false;
        _mat4.makeScale(0, 0, 0);
        this.leafMesh.setMatrixAt(i, _mat4);
        continue;
      }

      if (dtSec > 0) {
        if (s.swirlOmega > 0 && s.y > BUDGETS.groundRestY + 0.01) {
          const dx = s.x - s.swirlCenterX;
          const dz = s.z - s.swirlCenterZ;
          s.vx += -dz * s.swirlOmega * dtSec * 0.45;
          s.vz += dx * s.swirlOmega * dtSec * 0.45;
        }
        s.vx *= drag;
        s.vz *= drag;
        s.vy -= BUDGETS.gravityMps2 * dtSec;
        s.x += s.vx * dtSec;
        s.y += s.vy * dtSec;
        s.z += s.vz * dtSec;

        if (s.y <= BUDGETS.groundRestY) {
          s.y = BUDGETS.groundRestY;
          s.vy = 0;
          s.vx *= 0.65;
          s.vz *= 0.65;
          s.rotX *= 0.5;
          s.rotZ *= 0.5;
          s.spinX = 0;
          s.spinY *= 0.5;
          s.spinZ = 0;
        } else {
          s.rotX += s.spinX * dtSec;
          s.rotY += s.spinY * dtSec;
          s.rotZ += s.spinZ * dtSec;
        }
      }

      const t = clamp(s.ageSec / s.lifeSec, 0, 1);
      const shrink = 1 - smooth01(clamp((t - 0.68) / 0.32, 0, 1));
      const sc = s.scale * shrink;

      _pos.set(s.x, s.y, s.z);
      _euler.set(s.rotX, s.rotY, s.rotZ);
      _quat.setFromEuler(_euler);
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      this.leafMesh.setMatrixAt(i, _mat4);

      highestActive = i;
      liveCount += 1;
    }

    this.activeLeafCount = liveCount;
    const drawInstances = highestActive + 1;
    this.leafMesh.count = drawInstances;
    this.leafMesh.visible = liveCount > 0;
    if (drawInstances > 0) {
      setAttrUpdateRange(this.leafMesh.instanceMatrix, this.leafMatRange, drawInstances * 16);
      if (this.leafMesh.instanceColor) {
        setAttrUpdateRange(this.leafMesh.instanceColor, this.leafColRange, drawInstances * 3);
      }
    }
  }

  public getStats(): WindSweepStats {
    const inkTris = this.ink.activeTriangles;
    const leafTris = this.activeLeafCount * BUDGETS.leafTrianglesPerInstance;
    return {
      activeMarks: this.activeMarkCount,
      activeLeaves: this.activeLeafCount,
      activeInkTriangles: inkTris,
      activeTriangles: inkTris + leafTris,
      drawCalls: (this.ink.mesh.visible ? 1 : 0) + (this.leafMesh.visible ? 1 : 0),
      materials: BUDGETS.materials,
      quality: this.quality
    };
  }

  public dispose(): void {
    this.ink.dispose();
    this.leafGeometry.dispose();
    this.leafMaterial.dispose();
    this.leafMesh.dispose();
  }
}

export function createWindSweepFX(options: WindSweepOptions = {}): WindSweepFX {
  return new WindSweepFX(options);
}
