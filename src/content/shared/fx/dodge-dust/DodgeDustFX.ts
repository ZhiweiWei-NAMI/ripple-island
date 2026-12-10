import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';

export interface DodgeHeroState {
  readonly phase: string;
  readonly progress?: number;
  readonly phaseT?: number;
  readonly actionId: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly dodgeYaw?: number;
}

export interface DodgeFeedbackEvent {
  readonly id: number;
  readonly tick: number;
  readonly epoch: number;
  readonly kind: string;
  readonly source?: 'hero' | 'boss' | 'world';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw?: number;
  readonly nx?: number;
  readonly nz?: number;
}

export interface DodgeDustRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly playing: boolean;
  readonly hero: DodgeHeroState;
  readonly events: readonly DodgeFeedbackEvent[];
}

export interface DodgeDustRuntime {
  readonly state: DodgeDustRuntimeState;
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

export interface DodgeAfterimageSnapshot {
  active: boolean;
  spawnTick: number;
  actionId: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  lean: number;
  slotIndex: number;
}

export interface DodgeDustAssetSpec {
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
    readonly dodgeDurationTicks: number;
    readonly iframeFirstTick: number;
    readonly iframeLastTick: number;
    readonly afterimageCaptureTicks: readonly number[];
    readonly afterimageFadeTicks: number;
    readonly maxEventCatchupTicks: number;
    readonly puffLifetimeSecTakeoff: readonly [number, number];
    readonly puffLifetimeSecLand: readonly [number, number];
  };
  readonly budgets: {
    readonly groundRestY: number;
    readonly gravityMps2: number;
    readonly airDragCoeff: number;
    readonly lowMaxPuffs: number;
    readonly highMaxPuffs: number;
    readonly takeoffPuffsLow: number;
    readonly takeoffPuffsHigh: number;
    readonly skimPuffsLow: number;
    readonly skimPuffsHigh: number;
    readonly landPuffsLow: number;
    readonly landPuffsHigh: number;
    readonly puffTrianglesPerInstance: number;
    readonly maxAfterimages: number;
    readonly minGhostSeparationMeters: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly materials: number;
  };
}

export interface DodgeDustOptions {
  readonly quality?: FXQuality;
}

export interface DodgeDustStats {
  readonly activeAfterimages: number;
  readonly activePuffs: number;
  readonly activeInkTriangles: number;
  readonly activeTriangles: number;
  readonly drawCalls: number;
  readonly materials: number;
  readonly quality: FXQuality;
}

interface DustPuffSlot {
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
  baseRadius: number;
  endRadius: number;
  squashY: number;
}

interface PreallocUpdateRange {
  start: number;
  count: number;
}

const SPEC = assetSpecJson as unknown as DodgeDustAssetSpec;
const PALETTE = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGETS = SPEC.budgets;

const PUFF_PALETTE_KEYS = [
  PALETTE.puffCreamSand,
  PALETTE.puffMidSand,
  PALETTE.puffWarmTaupe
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

let _rngState = 0x51a9d3c7;
function seedRng(seed: number): void {
  const s = (seed | 0) ^ 0x9e3779b9;
  _rngState = s === 0 ? 0x6d2b79f5 : s;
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
const _p4 = new THREE.Vector3();
const _p5 = new THREE.Vector3();
const _p6 = new THREE.Vector3();
const _p7 = new THREE.Vector3();
const _p8 = new THREE.Vector3();
const _p9 = new THREE.Vector3();
const _p10 = new THREE.Vector3();
const _p11 = new THREE.Vector3();

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _instColor = new THREE.Color();

function setLocalGhostPt(
  out: THREE.Vector3,
  ox: number,
  oy: number,
  oz: number,
  sinYaw: number,
  cosYaw: number,
  lean: number,
  side: number,
  up: number,
  fwd: number
): THREE.Vector3 {
  const pitchedFwd = fwd + up * lean;
  const pitchedUp = up - fwd * lean * 0.22;
  out.set(
    ox + cosYaw * side + sinYaw * pitchedFwd,
    oy + pitchedUp,
    oz - sinYaw * side + cosYaw * pitchedFwd
  );
  return out;
}

export function emitDodgeAfterimageInk(
  ink: SkillInk,
  snapshot: Readonly<DodgeAfterimageSnapshot>,
  ageTicks: number
): void {
  if (!snapshot.active || ageTicks < 0 || ageTicks > TIMING.afterimageFadeTicks) {
    return;
  }
  const lifeT = ageTicks / TIMING.afterimageFadeTicks;
  const fade = 1 - smooth01(lifeT);
  const slotAtten = 1 - snapshot.slotIndex * 0.14;
  const alpha = clamp(fade * 0.62 * slotAtten, 0, 0.72);
  if (alpha <= 0.012) {
    return;
  }

  const ox = snapshot.x;
  const oy = snapshot.y + 0.03 + ageTicks * 0.003;
  const oz = snapshot.z;
  const sinY = Math.sin(snapshot.yaw);
  const cosY = Math.cos(snapshot.yaw);
  const lean = snapshot.lean;

  // 1. Folded teal paper hood (6 tris)
  const apex = setLocalGhostPt(_p0, ox, oy, oz, sinY, cosY, lean, 0.0, 1.16, 0.10);
  const brow = setLocalGhostPt(_p1, ox, oy, oz, sinY, cosY, lean, 0.0, 0.96, 0.24);
  const cheekL = setLocalGhostPt(_p2, ox, oy, oz, sinY, cosY, lean, -0.17, 0.88, 0.07);
  const cheekR = setLocalGhostPt(_p3, ox, oy, oz, sinY, cosY, lean, 0.17, 0.88, 0.07);
  const napeL = setLocalGhostPt(_p4, ox, oy, oz, sinY, cosY, lean, -0.15, 0.86, -0.18);
  const napeR = setLocalGhostPt(_p5, ox, oy, oz, sinY, cosY, lean, 0.15, 0.86, -0.18);
  const crownBack = setLocalGhostPt(_p6, ox, oy, oz, sinY, cosY, lean, 0.0, 1.04, -0.16);

  ink.tri(apex, brow, cheekL, PALETTE.afterimageHoodLight, alpha * 0.94);
  ink.tri(apex, cheekR, brow, PALETTE.afterimageHoodTeal, alpha * 0.90);
  ink.tri(apex, cheekL, napeL, PALETTE.afterimageHoodTeal, alpha * 0.84);
  ink.tri(apex, napeR, cheekR, PALETTE.afterimageHoodLight, alpha * 0.84);
  ink.tri(apex, napeL, crownBack, PALETTE.afterimageInkSeam, alpha * 0.76);
  ink.tri(apex, crownBack, napeR, PALETTE.afterimageInkSeam, alpha * 0.76);

  // 2. Folded warm-gold origami cloak body (7 tris)
  const shoulderL = setLocalGhostPt(_p0, ox, oy, oz, sinY, cosY, lean, -0.24, 0.82, 0.02);
  const shoulderR = setLocalGhostPt(_p1, ox, oy, oz, sinY, cosY, lean, 0.24, 0.82, 0.02);
  const chest = setLocalGhostPt(_p2, ox, oy, oz, sinY, cosY, lean, 0.0, 0.78, 0.16);
  const spineMid = setLocalGhostPt(_p3, ox, oy, oz, sinY, cosY, lean, 0.0, 0.56, -0.16);
  const hemFront = setLocalGhostPt(_p4, ox, oy, oz, sinY, cosY, lean, 0.0, 0.26, 0.18);
  const hemL = setLocalGhostPt(_p5, ox, oy, oz, sinY, cosY, lean, -0.34, 0.24, -0.16);
  const hemR = setLocalGhostPt(_p6, ox, oy, oz, sinY, cosY, lean, 0.34, 0.24, -0.16);
  const hemTail = setLocalGhostPt(_p7, ox, oy, oz, sinY, cosY, lean, 0.0, 0.20, -0.34);

  ink.tri(chest, hemFront, shoulderL, PALETTE.afterimageCloakGold, alpha * 0.88);
  ink.tri(chest, shoulderR, hemFront, PALETTE.afterimageCloakShade, alpha * 0.85);
  ink.tri(shoulderL, hemFront, hemL, PALETTE.afterimageCloakGold, alpha * 0.80, alpha * 0.80, alpha * 0.45);
  ink.tri(shoulderR, hemR, hemFront, PALETTE.afterimageCloakShade, alpha * 0.78, alpha * 0.45, alpha * 0.78);
  ink.tri(shoulderL, hemL, spineMid, PALETTE.afterimageCloakShade, alpha * 0.76);
  ink.tri(shoulderR, spineMid, hemR, PALETTE.afterimageCloakGold, alpha * 0.76);
  ink.tri(spineMid, hemL, hemTail, PALETTE.afterimageCloakShade, alpha * 0.68, alpha * 0.42, alpha * 0.38);

  // 3. Crisp #FAF6EE warm-paper cut trim ribbons (5 quads = 10 tris)
  const trimA0 = setLocalGhostPt(_p8, ox, oy, oz, sinY, cosY, lean, -0.012, 1.16, 0.11);
  const trimA1 = setLocalGhostPt(_p9, ox, oy, oz, sinY, cosY, lean, 0.012, 1.16, 0.11);
  const trimB0 = setLocalGhostPt(_p10, ox, oy, oz, sinY, cosY, lean, -0.014, 0.78, 0.175);
  const trimB1 = setLocalGhostPt(_p11, ox, oy, oz, sinY, cosY, lean, 0.014, 0.78, 0.175);
  ink.quad(trimA0, trimA1, trimB1, trimB0, PALETTE.afterimagePaperTrim, alpha * 0.96, alpha * 0.86);

  const hemLIn = setLocalGhostPt(_p8, ox, oy, oz, sinY, cosY, lean, -0.32, 0.265, -0.15);
  const hemFIn = setLocalGhostPt(_p9, ox, oy, oz, sinY, cosY, lean, 0.0, 0.285, 0.175);
  const hemRIn = setLocalGhostPt(_p10, ox, oy, oz, sinY, cosY, lean, 0.32, 0.265, -0.15);
  const hemTIn = setLocalGhostPt(_p11, ox, oy, oz, sinY, cosY, lean, 0.0, 0.225, -0.32);

  ink.quad(hemL, hemLIn, hemFIn, hemFront, PALETTE.afterimagePaperTrim, alpha * 0.88);
  ink.quad(hemFront, hemFIn, hemRIn, hemR, PALETTE.afterimagePaperTrim, alpha * 0.88);
  ink.quad(hemL, hemTail, hemTIn, hemLIn, PALETTE.afterimagePaperTrim, alpha * 0.76);
  ink.quad(hemTail, hemR, hemRIn, hemTIn, PALETTE.afterimagePaperTrim, alpha * 0.76);
}

function createOrigamiPuffGeometry(): THREE.BufferGeometry {
  const top: readonly [number, number, number] = [0.0, 0.64, 0.0];
  const bot: readonly [number, number, number] = [0.0, -0.26, 0.0];
  const ring: Array<readonly [number, number, number]> = [];

  for (let i = 0; i < 6; i++) {
    const even = i % 2 === 0;
    const a = (i / 6) * Math.PI * 2 + (even ? 0.08 : -0.06);
    const rad = even ? 0.66 : 0.58;
    const y = even ? 0.14 : 0.06;
    ring.push([rad * Math.cos(a), y, rad * Math.sin(a)]);
  }

  const positions = new Float32Array(12 * 3 * 3);
  const colors = new Float32Array(12 * 3 * 3);
  let ptr = 0;

  const pushTri = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    tone: number
  ): void => {
    const clampedTone = tone > 1.0 ? 1.0 : tone;
    const pts = [a, b, c];
    for (let k = 0; k < 3; k++) {
      positions[ptr] = pts[k][0];
      positions[ptr + 1] = pts[k][1];
      positions[ptr + 2] = pts[k][2];
      colors[ptr] = clampedTone;
      colors[ptr + 1] = clampedTone * 0.99;
      colors[ptr + 2] = clampedTone * 0.97;
      ptr += 3;
    }
  };

  for (let i = 0; i < 6; i++) {
    const pA = ring[i];
    const pB = ring[(i + 1) % 6];
    const even = i % 2 === 0;
    pushTri(top, pB, pA, even ? 1.0 : 0.93);
    pushTri(bot, pA, pB, even ? 0.80 : 0.74);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

class DodgeInkStream implements SkillInk {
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
    this.mesh.name = 'fx-dodge-dust-afterimage-ink';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 14;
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

export class DodgeDustFX {
  public readonly group: THREE.Group;
  private quality: FXQuality;
  private readonly ink: DodgeInkStream;
  private readonly puffGeometry: THREE.BufferGeometry;
  private readonly puffMaterial: THREE.MeshLambertMaterial;
  private readonly puffMesh: THREE.InstancedMesh;
  private readonly puffPool: DustPuffSlot[];
  private readonly puffMatRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly puffColRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly snapshots: DodgeAfterimageSnapshot[];

  private puffCursor = 0;
  private activePuffCount = 0;
  private activeAfterimageCount = 0;

  private lastTick = -1;
  private lastEpoch = -1;
  private lastConsumedEventId = -1;
  private activeDodgeActionId = -1;
  private activeDodgeStartTick = -1;
  private capturedSlotMask = 0;
  private skimEmittedMask = 0;
  private landingSettledForAction = -1;
  private lastGhostX = Number.NaN;
  private lastGhostZ = Number.NaN;

  public constructor(options: DodgeDustOptions = {}) {
    this.quality = options.quality ?? 'high';
    this.group = new THREE.Group();
    this.group.name = 'fx-A099-dodge-dust';

    this.ink = new DodgeInkStream(BUDGETS.inkMaxVerticesHigh);
    this.group.add(this.ink.mesh);

    this.puffGeometry = createOrigamiPuffGeometry();
    this.puffMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.FrontSide,
      flatShading: true,
      toneMapped: true
    });

    this.puffMesh = new THREE.InstancedMesh(
      this.puffGeometry,
      this.puffMaterial,
      BUDGETS.highMaxPuffs
    );
    this.puffMesh.name = 'fx-dodge-origami-puffs';
    this.puffMesh.count = 0;
    this.puffMesh.frustumCulled = false;
    this.puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const colorArray = new Float32Array(BUDGETS.highMaxPuffs * 3);
    this.puffMesh.instanceColor = new THREE.InstancedBufferAttribute(colorArray, 3);
    this.puffMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.puffMesh.visible = false;
    this.group.add(this.puffMesh);

    this.puffPool = [];
    for (let i = 0; i < BUDGETS.highMaxPuffs; i++) {
      this.puffPool.push({
        active: false,
        ageSec: 0,
        lifeSec: 0.4,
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
        baseRadius: 0.1,
        endRadius: 0.22,
        squashY: 0.76
      });
    }

    this.snapshots = [];
    for (let i = 0; i < BUDGETS.maxAfterimages; i++) {
      this.snapshots.push({
        active: false,
        spawnTick: -999,
        actionId: -1,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        lean: 0.22,
        slotIndex: i
      });
    }
  }

  public setQuality(quality: FXQuality): void {
    this.quality = quality;
  }

  public clear(): void {
    this.clearAfterimages();
    for (let i = 0; i < this.puffPool.length; i++) {
      this.puffPool[i].active = false;
    }
    this.activePuffCount = 0;
    this.puffMesh.count = 0;
    this.puffMesh.visible = false;
    this.ink.begin();
    this.ink.end();
    this.activeDodgeActionId = -1;
    this.activeDodgeStartTick = -1;
    this.capturedSlotMask = 0;
    this.skimEmittedMask = 0;
    this.landingSettledForAction = -1;
  }

  private clearAfterimages(): void {
    for (let i = 0; i < this.snapshots.length; i++) {
      this.snapshots[i].active = false;
    }
    this.activeAfterimageCount = 0;
    this.lastGhostX = Number.NaN;
    this.lastGhostZ = Number.NaN;
  }

  public spawnHeelDustBurst(
    seedId: number,
    spawnTick: number,
    worldX: number,
    worldY: number,
    worldZ: number,
    travelYaw: number,
    mode: 'takeoff' | 'skim' | 'land'
  ): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxPuffs : BUDGETS.highMaxPuffs;
    const burstCount =
      mode === 'takeoff'
        ? low
          ? BUDGETS.takeoffPuffsLow
          : BUDGETS.takeoffPuffsHigh
        : mode === 'skim'
          ? low
            ? BUDGETS.skimPuffsLow
            : BUDGETS.skimPuffsHigh
          : low
            ? BUDGETS.landPuffsLow
            : BUDGETS.landPuffsHigh;

    seedRng(seedId * 131 + spawnTick * 37 + (mode === 'land' ? 19 : 7));
    const backYaw = travelYaw + Math.PI;
    const lifeRange =
      mode === 'land' ? TIMING.puffLifetimeSecLand : TIMING.puffLifetimeSecTakeoff;

    for (let i = 0; i < burstCount; i++) {
      const idx = this.puffCursor % maxPool;
      this.puffCursor = (this.puffCursor + 1) % maxPool;
      const slot = this.puffPool[idx];

      slot.active = true;
      slot.ageSec = 0;
      slot.lifeSec = lifeRange[0] + (lifeRange[1] - lifeRange[0]) * nextRng();

      let dirYaw: number;
      let speed: number;
      let jitterR: number;

      if (mode !== 'land' && i < 2) {
        dirYaw = backYaw + (i === 0 ? -0.42 : 0.42);
        jitterR = 0.12;
        speed = mode === 'takeoff' ? 0.96 : 0.48;
        slot.baseRadius = 0.115;
        slot.endRadius = mode === 'takeoff' ? 0.255 : 0.195;
        slot.squashY = 0.78;
      } else if (mode === 'land') {
        dirYaw = (i / burstCount) * Math.PI * 2 + (nextRng() - 0.5) * 0.45;
        jitterR = 0.14 + nextRng() * 0.12;
        speed = 0.52 + nextRng() * 0.54;
        slot.baseRadius = 0.082 + nextRng() * 0.036;
        slot.endRadius = slot.baseRadius * (1.85 + nextRng() * 0.45);
        slot.squashY = 0.64;
      } else {
        dirYaw = backYaw + (nextRng() - 0.5) * 1.24;
        jitterR = 0.08 + nextRng() * 0.12;
        speed = (mode === 'takeoff' ? 0.62 : 0.34) + nextRng() * 0.56;
        slot.baseRadius = 0.078 + nextRng() * 0.042;
        slot.endRadius = slot.baseRadius * (1.9 + nextRng() * 0.5);
        slot.squashY = 0.74;
      }

      const groundY = Math.max(BUDGETS.groundRestY, worldY + BUDGETS.groundRestY);
      slot.x = worldX + Math.sin(dirYaw) * jitterR;
      slot.y = groundY + 0.02 + nextRng() * 0.035;
      slot.z = worldZ + Math.cos(dirYaw) * jitterR;

      slot.vx = Math.sin(dirYaw) * speed;
      slot.vy = (mode === 'takeoff' ? 0.38 : 0.24) + nextRng() * 0.28;
      slot.vz = Math.cos(dirYaw) * speed;

      slot.rotX = (nextRng() - 0.5) * 0.45;
      slot.rotY = nextRng() * Math.PI * 2;
      slot.rotZ = (nextRng() - 0.5) * 0.45;
      slot.spinX = (nextRng() - 0.5) * 2.2;
      slot.spinY = (nextRng() - 0.5) * 3.4;
      slot.spinZ = (nextRng() - 0.5) * 2.2;

      const colorHex = PUFF_PALETTE_KEYS[(idx + i) % PUFF_PALETTE_KEYS.length];
      _instColor.copy(getCachedColor(colorHex));
      this.puffMesh.setColorAt(idx, _instColor);
    }
  }

  private captureAfterimage(
    slotIndex: number,
    tick: number,
    hero: DodgeHeroState,
    travelYaw: number
  ): void {
    if (slotIndex < 0 || slotIndex >= this.snapshots.length) return;
    if (!Number.isNaN(this.lastGhostX)) {
      const dx = hero.x - this.lastGhostX;
      const dz = hero.z - this.lastGhostZ;
      if (dx * dx + dz * dz < BUDGETS.minGhostSeparationMeters * BUDGETS.minGhostSeparationMeters) {
        return;
      }
    }
    const snap = this.snapshots[slotIndex];
    snap.active = true;
    snap.spawnTick = tick;
    snap.actionId = hero.actionId;
    snap.x = hero.x;
    snap.y = hero.y;
    snap.z = hero.z;
    snap.yaw = travelYaw;
    snap.lean = 0.24 - slotIndex * 0.04;
    snap.slotIndex = slotIndex;
    this.lastGhostX = hero.x;
    this.lastGhostZ = hero.z;
  }

  public update(runtime: DodgeDustRuntime): void {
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

    const hero = state.hero;
    const travelYaw = hero.dodgeYaw ?? hero.yaw;

    if (hero.phase === 'hurt' || hero.phase === 'dead') {
      this.clearAfterimages();
      this.activeDodgeActionId = -1;
      this.activeDodgeStartTick = -1;
    }

    const events = state.events;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.epoch !== state.epoch) continue;
      if (ev.id <= this.lastConsumedEventId) continue;
      this.lastConsumedEventId = ev.id;
      if (state.tick - ev.tick > TIMING.maxEventCatchupTicks) continue;
      if (ev.source && ev.source !== 'hero') continue;

      if (ev.kind === 'dodge') {
        const yaw = ev.yaw ?? travelYaw;
        this.activeDodgeActionId = hero.actionId;
        this.activeDodgeStartTick = ev.tick;
        this.capturedSlotMask = 0;
        this.skimEmittedMask = 0;
        this.spawnHeelDustBurst(ev.id, ev.tick, ev.x, ev.y, ev.z, yaw, 'takeoff');
      } else if (ev.kind === 'land') {
        const yaw = ev.yaw ?? travelYaw;
        this.spawnHeelDustBurst(ev.id, ev.tick, ev.x, ev.y, ev.z, yaw, 'land');
        this.landingSettledForAction = hero.actionId;
      }
    }

    if (hero.phase === 'dodge') {
      if (hero.actionId !== this.activeDodgeActionId) {
        const inferredPhaseTick =
          hero.phaseT !== undefined
            ? Math.round(hero.phaseT)
            : Math.round(clamp(hero.progress ?? 0, 0, 1) * TIMING.dodgeDurationTicks);
        this.activeDodgeActionId = hero.actionId;
        this.activeDodgeStartTick = state.tick - inferredPhaseTick;
        this.capturedSlotMask = 0;
        this.skimEmittedMask = 0;
        if (inferredPhaseTick <= 2) {
          this.spawnHeelDustBurst(
            hero.actionId + 1,
            state.tick,
            hero.x,
            hero.y,
            hero.z,
            travelYaw,
            'takeoff'
          );
        }
      }

      const dodgeTick =
        hero.phaseT !== undefined
          ? hero.phaseT
          : this.activeDodgeStartTick >= 0
            ? state.tick - this.activeDodgeStartTick
            : clamp(hero.progress ?? 0, 0, 1) * TIMING.dodgeDurationTicks;

      if (dodgeTick >= TIMING.iframeFirstTick && dodgeTick <= TIMING.iframeLastTick) {
        const captureTicks = TIMING.afterimageCaptureTicks;
        for (let s = 0; s < captureTicks.length; s++) {
          const bit = 1 << s;
          if ((this.capturedSlotMask & bit) === 0 && dodgeTick >= captureTicks[s]) {
            this.capturedSlotMask |= bit;
            this.captureAfterimage(s, state.tick, hero, travelYaw);
          }
        }

        if ((this.skimEmittedMask & 1) === 0 && dodgeTick >= 6) {
          this.skimEmittedMask |= 1;
          this.spawnHeelDustBurst(
            hero.actionId * 17 + 6,
            state.tick,
            hero.x,
            hero.y,
            hero.z,
            travelYaw,
            'skim'
          );
        }
      }

      if (
        dodgeTick >= TIMING.dodgeDurationTicks - 2 &&
        this.landingSettledForAction !== hero.actionId
      ) {
        this.landingSettledForAction = hero.actionId;
        this.spawnHeelDustBurst(
          hero.actionId * 31 + 19,
          state.tick,
          hero.x,
          hero.y,
          hero.z,
          travelYaw,
          'land'
        );
      }
    } else if (this.activeDodgeActionId >= 0) {
      if (this.landingSettledForAction !== this.activeDodgeActionId) {
        this.landingSettledForAction = this.activeDodgeActionId;
        this.spawnHeelDustBurst(
          this.activeDodgeActionId * 31 + 20,
          state.tick,
          hero.x,
          hero.y,
          hero.z,
          travelYaw,
          'land'
        );
      }
      this.activeDodgeActionId = -1;
      this.activeDodgeStartTick = -1;
    }

    this.ink.begin();
    let liveGhosts = 0;
    for (let i = 0; i < this.snapshots.length; i++) {
      const snap = this.snapshots[i];
      if (!snap.active) continue;
      const ageTicks = state.tick - snap.spawnTick;
      if (ageTicks < 0 || ageTicks > TIMING.afterimageFadeTicks) {
        snap.active = false;
        continue;
      }
      liveGhosts += 1;
      emitDodgeAfterimageInk(this.ink, snap, ageTicks);
    }
    this.activeAfterimageCount = liveGhosts;
    this.ink.end();

    this.stepPuffs(dtSec);
  }

  private stepPuffs(dtSec: number): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxPuffs : BUDGETS.highMaxPuffs;
    let highestActive = -1;
    let liveCount = 0;
    const drag = Math.exp(-BUDGETS.airDragCoeff * dtSec);

    for (let i = 0; i < maxPool; i++) {
      const s = this.puffPool[i];
      if (!s.active) {
        _mat4.makeScale(0, 0, 0);
        this.puffMesh.setMatrixAt(i, _mat4);
        continue;
      }

      s.ageSec += dtSec;
      if (s.ageSec >= s.lifeSec) {
        s.active = false;
        _mat4.makeScale(0, 0, 0);
        this.puffMesh.setMatrixAt(i, _mat4);
        continue;
      }

      if (dtSec > 0) {
        s.vx *= drag;
        s.vz *= drag;
        s.vy -= BUDGETS.gravityMps2 * dtSec;
        s.x += s.vx * dtSec;
        s.y += s.vy * dtSec;
        s.z += s.vz * dtSec;

        if (s.y <= BUDGETS.groundRestY) {
          s.y = BUDGETS.groundRestY;
          s.vy = 0;
          s.vx *= 0.78;
          s.vz *= 0.78;
          s.spinX *= 0.7;
          s.spinZ *= 0.7;
        }

        s.rotX += s.spinX * dtSec;
        s.rotY += s.spinY * dtSec;
        s.rotZ += s.spinZ * dtSec;
      }

      const t = clamp(s.ageSec / s.lifeSec, 0, 1);
      const grow = smooth01(Math.min(1, t * 2.1));
      const shrink = 1 - smooth01(clamp((t - 0.56) / 0.44, 0, 1));
      const radius = (s.baseRadius + (s.endRadius - s.baseRadius) * grow) * shrink;

      _pos.set(s.x, s.y, s.z);
      _euler.set(s.rotX, s.rotY, s.rotZ);
      _quat.setFromEuler(_euler);
      _scale.set(radius, radius * s.squashY, radius);
      _mat4.compose(_pos, _quat, _scale);
      this.puffMesh.setMatrixAt(i, _mat4);

      highestActive = i;
      liveCount += 1;
    }

    this.activePuffCount = liveCount;
    const drawInstances = highestActive + 1;
    this.puffMesh.count = drawInstances;
    this.puffMesh.visible = liveCount > 0;
    if (drawInstances > 0) {
      setAttrUpdateRange(this.puffMesh.instanceMatrix, this.puffMatRange, drawInstances * 16);
      if (this.puffMesh.instanceColor) {
        setAttrUpdateRange(this.puffMesh.instanceColor, this.puffColRange, drawInstances * 3);
      }
    }
  }

  public getStats(): DodgeDustStats {
    const inkTris = this.ink.activeTriangles;
    const puffTris = this.activePuffCount * BUDGETS.puffTrianglesPerInstance;
    return {
      activeAfterimages: this.activeAfterimageCount,
      activePuffs: this.activePuffCount,
      activeInkTriangles: inkTris,
      activeTriangles: inkTris + puffTris,
      drawCalls: (this.ink.mesh.visible ? 1 : 0) + (this.puffMesh.visible ? 1 : 0),
      materials: BUDGETS.materials,
      quality: this.quality
    };
  }

  public dispose(): void {
    this.ink.dispose();
    this.puffGeometry.dispose();
    this.puffMaterial.dispose();
    this.puffMesh.dispose();
  }
}

export function createDodgeDustFX(options: DodgeDustOptions = {}): DodgeDustFX {
  return new DodgeDustFX(options);
}
