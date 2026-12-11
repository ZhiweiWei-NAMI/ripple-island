import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';
export type TelegraphAbility = 'slam' | 'sweep' | 'line';
export type TelegraphFoePhase =
  | 'idle'
  | 'walk'
  | 'windup'
  | 'active'
  | 'recover'
  | 'hurt'
  | 'dead';
export type FloorProbe = (x: number, z: number) => number | null;

export interface TelegraphV2 {
  readonly x: number;
  readonly z: number;
}

export interface TelegraphCombatCue {
  readonly activeFirst?: number;
  readonly activeLast?: number;
  readonly sweepDirection?: 1 | -1;
  readonly lineWidth?: number;
  readonly kind: TelegraphAbility;
  readonly origin: TelegraphV2;
  readonly target: TelegraphV2;
  readonly yaw: number;
  readonly radius: number;
  readonly distance: number;
  readonly halfAngle: number;
  readonly progress: number;
}

export interface TelegraphFoeActor {
  readonly id?: string;
  readonly look?: string;
  readonly faction?: 'hostile' | 'friendly' | 'npc';
  readonly friendly?: boolean;
  readonly isNpc?: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly hp: number;
  readonly phase: TelegraphFoePhase | string;
  readonly phaseT: number;
}

export interface EnemyTelegraphRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly mode: 'approach' | 'arena' | string;
  readonly playing: boolean;
  readonly boss: TelegraphFoeActor | null;
  readonly cue: TelegraphCombatCue | null;
  readonly adds?: readonly TelegraphFoeActor[];
  readonly addCues?: readonly (TelegraphCombatCue | null | undefined)[];
}

export interface EnemyTelegraphRuntime {
  readonly state: EnemyTelegraphRuntimeState;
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

export interface EnemyTelegraphAssetSpec {
  readonly schema: string;
  readonly id: string;
  readonly code: string;
  readonly fxSlot: string;
  readonly displayName: string;
  readonly island: string;
  readonly category: string;
  readonly targetPath: string;
  readonly anchorsConsumed: readonly string[];
  readonly cuesConsumed: readonly string[];
  readonly friendlyNpcBlocklist: readonly string[];
  readonly palette: Readonly<Record<string, string>>;
  readonly timing: {
    readonly simulatorHz: number;
    readonly defaultSlamImpactTick: number;
    readonly defaultSweepFirstTick: number;
    readonly defaultSweepLastTick: number;
    readonly defaultLineFirstTick: number;
    readonly defaultLineLastTick: number;
    readonly organWakeTrailTicks: number;
  };
  readonly budgets: {
    readonly groundOffsetY: number;
    readonly defaultArenaSafeX: number;
    readonly defaultLineWidthMeters: number;
    readonly maxConcurrentGauges: number;
    readonly gaugeGridSubdivisions: number;
    readonly gaugeTrianglesPerPatch: number;
    readonly sunTickCount: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly materials: number;
  };
}

export interface EnemyTelegraphOptions {
  readonly quality?: FXQuality;
  readonly arenaSafeX?: number;
  readonly floorProbe?: FloorProbe;
}

export interface EnemyTelegraphStats {
  readonly activeGauges: number;
  readonly primaryRimWeight: number;
  readonly secondaryRimWeight: number;
  readonly gaugeTriangles: number;
  readonly inkVertices: number;
  readonly inkTriangles: number;
  readonly totalTriangles: number;
  readonly materials: number;
}

interface MutableTellEval {
  visible: boolean;
  hot: boolean;
  rimWeight: number;
}

interface WakeSampleSlot {
  live: boolean;
  tick: number;
  x: number;
  y: number;
  z: number;
}

const SPEC = assetSpecJson as unknown as EnemyTelegraphAssetSpec;
const PAL = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGET = SPEC.budgets;

const COL_INK_UMBER = PAL.inkBorderUmber ?? '#3F1408';
const COL_CUT_ORANGE = PAL.cutOrangeBase ?? '#FA6712';
const COL_CUT_ACTIVE = PAL.cutOrangeActive ?? '#FF9B2A';
const COL_GLINT_BRASS = PAL.organGlintBrass ?? '#D98A3C';
const COL_GLINT_WHITE = PAL.organGlintWarmWhite ?? '#FAF6EE';
const COL_WAKE_AMBER = PAL.organWakeAmber ?? '#F2C279';

const FRIENDLY_NPC_IDS = new Set<string>(SPEC.friendlyNpcBlocklist);

const COLOR_CACHE = new Map<string, THREE.Color>();
function getCachedColor(hex: string): THREE.Color {
  let c = COLOR_CACHE.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    COLOR_CACHE.set(hex, c);
  }
  return c;
}

for (const k of Object.keys(PAL)) {
  getCachedColor(PAL[k]);
}

interface PreallocUpdateRange {
  start: number;
  count: number;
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

/**
 * Checks whether an actor is a friendly NPC. Friendly NPCs are strictly barred
 * from ever emitting an orange ground warning ring or hostile rim telegraph.
 */
export function isFriendlyNpcActor(actor: TelegraphFoeActor | null | undefined): boolean {
  if (!actor) return false;
  if (actor.friendly === true || actor.isNpc === true) return true;
  if (actor.faction === 'friendly' || actor.faction === 'npc') return true;
  if (actor.id && (FRIENDLY_NPC_IDS.has(actor.id) || actor.id.startsWith('npc-'))) return true;
  if (actor.look && (FRIENDLY_NPC_IDS.has(actor.look) || actor.look.startsWith('npc-'))) return true;
  return false;
}

/**
 * Computes normalized `[0, 1]` warm-orange rim telegraph weight for enemy actor materials.
 * Strictly returns `0` for friendly NPCs, interrupted/hurt/recover/dead phases, or out-of-window ticks.
 */
export function computeEnemyTelegraphRimWeight(
  phase: TelegraphFoePhase | string,
  progress: number,
  isFriendly = false
): number {
  if (isFriendly) return 0;
  const p = clamp(progress, 0, 1);
  if (phase === 'windup') {
    const ramp = 0.16 + 0.76 * smooth01(p);
    const pulse = 0.08 * Math.sin(p * Math.PI * 3.0) * smooth01(p * 1.4);
    return clamp(ramp + pulse, 0, 1);
  }
  if (phase === 'active') {
    return clamp(1.0 - 0.72 * smooth01(p), 0, 1);
  }
  return 0;
}

const TELEGRAPH_VERTEX_SHADER = /* glsl */ `
attribute float aLand;
varying vec2 vXZ;
varying float vLand;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vXZ = wp.xz;
  vLand = aLand;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// Non-additive cut-paper ground ShaderMaterial supporting:
// - uMode == 1.0 ('slam'): circular landing footprint + 12 radial sun-ray tick teeth
// - uMode == 0.0 ('sweep'): cone sector + outer radial tick teeth + active uRay sweep
// - uMode == 2.0 ('line'): grounded straight trajectory corridor + progressive origami chevron arrow ticks
// All modes feature #3F1408 burnt-umber ink frame, #FA6712 -> #FF9B2A warm-orange cut edges, FloorProbe & uSafeX clip.
const TELEGRAPH_FRAGMENT_SHADER = /* glsl */ `
varying vec2 vXZ;
varying float vLand;
uniform vec2 uFoot;
uniform vec2 uDir;
uniform float uRadius;
uniform float uHalf;
uniform float uMode;
uniform float uLineWidth;
uniform float uProgress;
uniform float uActive;
uniform float uSafeX;
uniform float uRay;

void main() {
  if (vLand < 0.25) discard;
  vec2 rel = vXZ - uFoot;
  float fw = dot(rel, uDir);
  float side = dot(rel, vec2(uDir.y, -uDir.x));
  float safeClip = uSafeX - vXZ.x;

  vec3 inkCol = vec3(0.247, 0.078, 0.031);      // #3F1408 deep burnt-umber ink
  vec3 orangeBase = vec3(0.980, 0.404, 0.071);  // #FA6712 warm cut-paper orange
  vec3 orangeHot = vec3(1.000, 0.608, 0.165);   // #FF9B2A active bright amber-orange
  vec3 sunToothCol = mix(vec3(0.961, 0.463, 0.102), orangeHot, 0.35 + 0.65 * uActive);
  vec3 washCol = mix(vec3(0.490, 0.118, 0.024), vec3(0.780, 0.180, 0.027), uActive);
  vec3 lipOrange = mix(orangeBase, orangeHot, 0.25 * uProgress + 0.75 * uActive);

  if (uMode > 1.5) {
    // Grounded straight trajectory corridor ('line') for ranged / dash attacks
    float halfW = max(0.14, uLineWidth * 0.5);
    float dSide = abs(side) - halfW;
    float dBack = -fw;
    float dFront = fw + abs(side) * 0.58 - uRadius;
    float dCorridor = max(dSide, max(dBack, dFront));
    float d = max(dCorridor, safeClip);

    float tabReach = clamp(halfW * 0.32, 0.09, 0.17) * (0.84 + 0.16 * uProgress);
    float aa = clamp(fwidth(d) * 0.88, 0.004, 0.026);
    if (d > tabReach + 0.055 + aa || safeClip > aa) discard;

    float inside = 1.0 - smoothstep(-aa, aa, d);

    // Segmented cut-paper corridor border + #3F1408 burnt-umber ink frame
    float borderDist = abs(d + 0.032) - 0.028;
    float segPhase = fract(fw * 1.85);
    float sideMask = step(fw, uRadius - halfW * 0.62) * step(0.06, fw);
    float segGap = mix(
      1.0,
      smoothstep(0.05, 0.09, segPhase) * (1.0 - smoothstep(0.91, 0.95, segPhase)),
      sideMask * (1.0 - uActive * 0.88)
    );
    float paperBorder = (1.0 - smoothstep(0.0, aa, borderDist)) * segGap;
    float borderInk = (1.0 - smoothstep(0.0, aa, borderDist - 0.017)) * mix(segGap, 1.0, 0.42);

    // Outer lateral cut-paper scale tabs along corridor rails
    float tabStep = 0.56;
    float tabIdx = floor((fw - 0.24) / tabStep + 0.5);
    float tabCenterFw = 0.24 + tabIdx * tabStep;
    float tabValid = step(0.22, tabCenterFw) * step(tabCenterFw, uRadius - halfW * 0.72);
    float outLat = abs(side) - (halfW + 0.036);
    float tabAlong = abs(fw - tabCenterFw + outLat * 0.32) - 0.048;
    float tabBox = max(tabAlong, max(-outLat, outLat - tabReach));
    float tabFill = (1.0 - smoothstep(0.0, aa, tabBox)) * tabValid * step(safeClip, -aa);
    float tabInk = (1.0 - smoothstep(0.0, aa, tabBox - 0.015)) * tabValid * step(safeClip, 0.0);

    // Progressive origami chevron arrow ticks marching along +uDir
    float chevStep = 0.52;
    float chevIdx = floor((fw - 0.16) / chevStep);
    float chevCenterFw = 0.16 + (chevIdx + 0.5) * chevStep;
    float chevValid = step(0.18, chevCenterFw) * step(chevCenterFw, uRadius - halfW * 0.58 - 0.08);
    float chevSpine = (fw - chevCenterFw) + abs(side) * 0.76;
    float chevSdf = max(abs(chevSpine) - 0.040, abs(side) - (halfW - 0.082));
    float chevOrder = clamp(chevCenterFw / max(0.25, uRadius - 0.18), 0.0, 1.0);
    float chevProg = uActive > 0.5
      ? 1.0
      : smoothstep(chevOrder - 0.20, chevOrder + 0.05, 0.12 + 0.94 * uProgress);
    float chevFill = (1.0 - smoothstep(0.0, aa, chevSdf)) * chevValid * inside * (0.42 + 0.58 * chevProg);
    float chevInk = (1.0 - smoothstep(0.0, aa, chevSdf - 0.015)) * chevValid * inside * (0.50 + 0.50 * chevProg);

    // Advancing windup charge front & diagonal origami paper grain inside corridor
    float chargeFront = uRadius * clamp(0.12 + 0.88 * uProgress, 0.0, 1.0);
    float chargeFill = (1.0 - smoothstep(-0.04, 0.04, fw - chargeFront)) * inside;
    float chargeLip = (1.0 - smoothstep(0.016, 0.016 + aa, abs(fw - chargeFront))) * inside * (1.0 - uActive) * 0.55;
    float diagStripe = (1.0 - smoothstep(0.032, 0.092, abs(fract((fw + side * 0.44) * 2.4) - 0.5)))
                       * inside * (1.0 - smoothstep(-0.18, -0.06, d));
    float centerRail = (1.0 - smoothstep(0.011, 0.011 + aa, abs(side))) * inside
                       * smoothstep(0.22, 0.28, fract(fw * 2.6)) * 0.48;

    float baseWash = (0.140 + 0.065 * chargeFill + 0.050 * uActive) * inside;
    float allInk = max(borderInk, max(tabInk, chevInk));
    float allOrange = max(paperBorder, max(tabFill, chevFill));

    vec3 chevCol = mix(orangeBase, orangeHot, 0.30 + 0.70 * max(chevProg, uActive));
    vec3 col = washCol;
    col = mix(col, orangeBase, clamp(centerRail + chargeLip, 0.0, 1.0));
    col = mix(col, inkCol, clamp(allInk, 0.0, 1.0));
    col = mix(col, sunToothCol, clamp(tabFill, 0.0, 1.0));
    col = mix(col, chevCol, clamp(chevFill, 0.0, 1.0));
    col = mix(col, lipOrange, clamp(paperBorder, 0.0, 1.0));

    float alpha = max(
      baseWash + 0.042 * diagStripe + chargeLip * 0.60,
      max(0.86 * allInk, max(0.97 * allOrange, 0.48 * centerRail))
    );
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
    return;
  }

  float isDisc = step(0.5, uMode);
  float len = length(rel);
  float relAngle = atan(side, fw);

  float dRing = len - uRadius;
  float dCone = abs(side) * cos(uHalf) - fw * sin(uHalf);
  float d = isDisc > 0.5 ? dRing : max(dRing, dCone);
  d = max(d, safeClip);

  float tickReach = clamp(uRadius * 0.22, 0.19, 0.36) * (0.82 + 0.18 * uProgress);
  float aa = clamp(fwidth(d) * 0.88, 0.004, 0.028);
  if (d > tickReach + 0.065 + aa || safeClip > aa) discard;

  float inside = 1.0 - smoothstep(-aa, aa, d);

  // Segmented cut-paper outer ring (8 origami paper arc strips that lock solid on active)
  float ringBandDist = abs(d + 0.042) - 0.036;
  float segCount = isDisc > 0.5 ? 8.0 : max(3.0, floor(uHalf * 4.2));
  float segPhase = fract((relAngle + 3.14159265) / 6.2831853 * segCount);
  float segGap = smoothstep(0.055, 0.085, segPhase) * (1.0 - smoothstep(0.915, 0.945, segPhase));
  segGap = mix(segGap, 1.0, uActive * 0.85);
  float sideBorder = isDisc < 0.5 ? (1.0 - smoothstep(0.022, 0.022 + aa, abs(dCone + 0.020))) * step(len, uRadius + 0.02) : 0.0;

  float paperRing = (1.0 - smoothstep(0.0, aa, ringBandDist)) * segGap;
  paperRing = max(paperRing, sideBorder);
  float ringInk = (1.0 - smoothstep(0.0, aa, ringBandDist - 0.017)) * mix(segGap, 1.0, 0.35);
  ringInk = max(ringInk, (1.0 - smoothstep(0.038, 0.038 + aa, abs(dCone + 0.020))) * step(len, uRadius + 0.035) * (1.0 - isDisc));

  // Outer radial sun-ray orange paper tick teeth (12 trapezoidal cut-paper ticks around outer arc)
  float toothCount = 12.0;
  float toothAngleStep = 6.2831853 / toothCount;
  float toothSector = floor((relAngle + 3.14159265) / toothAngleStep + 0.5);
  float toothCenterAng = toothSector * toothAngleStep - 3.14159265;
  float dAng = relAngle - toothCenterAng;
  dAng = atan(sin(dAng), cos(dAng));
  float toothArcAllowed = isDisc > 0.5 ? 1.0 : (1.0 - smoothstep(uHalf - 0.09, uHalf - 0.02, abs(toothCenterAng)));

  float rOut = len - (uRadius + 0.056);
  float tNorm = clamp(rOut / max(0.05, tickReach), 0.0, 1.0);
  float halfToothW = mix(0.042, 0.068, tNorm);
  float lateralDist = abs(sin(dAng)) * max(len, 0.05) - halfToothW;
  float radialBox = max(-rOut, rOut - tickReach);
  float toothSdf = max(lateralDist, radialBox);

  float toothFill = (1.0 - smoothstep(0.0, aa, toothSdf)) * toothArcAllowed * step(safeClip, -aa);
  float toothInk = (1.0 - smoothstep(0.0, aa, toothSdf - 0.015)) * toothArcAllowed * step(safeClip, 0.0);

  // Inner subtle paper shadow wash + diagonal origami stripes + expanding windup gauge ring
  float baseWash = (0.145 + 0.065 * uProgress + 0.045 * uActive) * inside;
  float diagStripe = (1.0 - smoothstep(0.032, 0.092, abs(fract((fw + side * 0.44) * 2.35) - 0.5)))
                     * inside * (1.0 - smoothstep(-0.24, -0.09, d));
  float innerSubNotch = smoothstep(0.20, 0.25, fract((isDisc > 0.5 ? (relAngle + 3.14159265) * uRadius : fw + abs(side) * 0.43) * 2.2));
  float innerSub = (1.0 - smoothstep(0.013, 0.013 + aa, abs(d + 0.145))) * inside * mix(innerSubNotch, 1.0, uActive);

  float chargeRadius = uRadius * clamp(0.18 + 0.82 * uProgress, 0.0, 1.0);
  float chargeLip = (1.0 - smoothstep(0.015, 0.015 + aa, abs(len - chargeRadius))) * inside * (1.0 - uActive) * 0.45;

  // Sweep active-window live sweeping ray uRay
  float sweepRayMask = 0.0;
  if (isDisc < 0.5 && uActive > 0.5 && abs(uRay) < 9.0) {
    float rayDiff = abs(relAngle - uRay);
    float radialFade = smoothstep(0.14, 0.42, len) * (1.0 - smoothstep(uRadius - 0.09, uRadius, len));
    sweepRayMask = (1.0 - smoothstep(0.19, 0.25, rayDiff)) * radialFade * inside;
  }

  float allInk = max(ringInk, toothInk);
  float allOrange = max(paperRing, toothFill);

  vec3 col = washCol;
  col = mix(col, orangeBase, clamp(innerSub * 0.68 + chargeLip, 0.0, 1.0));
  if (sweepRayMask > 0.001) {
    col = mix(col, vec3(0.941, 0.306, 0.043), sweepRayMask * 0.62);
  }
  col = mix(col, inkCol, clamp(allInk, 0.0, 1.0));
  col = mix(col, sunToothCol, clamp(toothFill, 0.0, 1.0));
  col = mix(col, lipOrange, clamp(paperRing, 0.0, 1.0));

  float alpha = max(
    baseWash + 0.042 * diagStripe + 0.22 * sweepRayMask + chargeLip * 0.55,
    max(0.84 * allInk, max(0.97 * allOrange, 0.54 * innerSub))
  );
  if (alpha < 0.008) discard;

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  #include <colorspace_fragment>
}
`;

// Pre-allocated scratch vectors for 0-heap-allocation organ glint & wake drawing
const _camN = new THREE.Vector3();
const _organPos = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _side = new THREE.Vector3();
const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _p3 = new THREE.Vector3();
const _bDiff = new THREE.Vector3();
const _bSide = new THREE.Vector3();

function drawBeam(
  ink: SkillInk,
  a: THREE.Vector3,
  b: THREE.Vector3,
  width: number,
  colorHex: string,
  alphaStart: number,
  normal: THREE.Vector3,
  alphaEnd = alphaStart
): void {
  _bDiff.subVectors(b, a);
  _bSide.crossVectors(_bDiff, normal);
  const lenSq = _bSide.lengthSq();
  if (lenSq < 1e-8) {
    _bSide.set(width * 0.5, 0, 0);
  } else {
    _bSide.multiplyScalar((width * 0.5) / Math.sqrt(lenSq));
  }
  _p0.copy(a).add(_bSide);
  _p1.copy(a).sub(_bSide);
  _p2.copy(b).sub(_bSide);
  _p3.copy(b).add(_bSide);
  ink.quad(_p0, _p1, _p2, _p3, colorHex, alphaStart, alphaEnd);
}

/**
 * Emits the origami charge glint chevrons & diamond spark on the enemy's strike organ
 * (`moss.foe.<id>.strike` / `moss.warden.lamp.wick`) during `windup`.
 * Zero heap allocations per call.
 */
export function emitEnemyStrikeGlintInk(
  ink: SkillInk,
  organWorldPos: THREE.Vector3,
  cueYaw: number,
  progress: number,
  cameraNormal: THREE.Vector3
): void {
  const p = clamp(progress, 0, 1);
  const alpha = 0.42 + 0.54 * smooth01(p);
  const spread = 0.095 + 0.048 * smooth01(p);
  const lift = 0.05 + 0.085 * smooth01(p);

  _fwd.set(Math.sin(cueYaw), 0, Math.cos(cueYaw));
  _side.set(Math.cos(cueYaw), 0, -Math.sin(cueYaw));

  // Twin symmetrical origami charge horns with #3F1408 ink backing & #FA6712/#FAF6EE ridge
  for (let s = -1; s <= 1; s += 2) {
    _p0.set(
      organWorldPos.x + _side.x * (s * 0.068),
      organWorldPos.y + 0.036,
      organWorldPos.z + _side.z * (s * 0.068)
    );
    _p1.set(
      organWorldPos.x + _side.x * (s * (spread + 0.052)) - _fwd.x * 0.125,
      organWorldPos.y + 0.055 + lift,
      organWorldPos.z + _side.z * (s * (spread + 0.052)) - _fwd.z * 0.125
    );
    const ax = _p0.x;
    const ay = _p0.y;
    const az = _p0.z;
    const tipTmpX = _p1.x;
    const tipTmpY = _p1.y;
    const tipTmpZ = _p1.z;

    _bDiff.set(tipTmpX - ax, tipTmpY - ay, tipTmpZ - az);
    _bSide.crossVectors(_bDiff, cameraNormal);
    const lsq = _bSide.lengthSq();
    if (lsq < 1e-8) _bSide.set(0.022, 0, 0);
    else _bSide.multiplyScalar(1 / Math.sqrt(lsq));

    // Ink backing
    const wInk = 0.024;
    _p0.set(ax + _bSide.x * wInk, ay + _bSide.y * wInk, az + _bSide.z * wInk);
    _p1.set(ax - _bSide.x * wInk, ay - _bSide.y * wInk, az - _bSide.z * wInk);
    _p2.set(tipTmpX - _bSide.x * (wInk * 0.35), tipTmpY - _bSide.y * (wInk * 0.35), tipTmpZ - _bSide.z * (wInk * 0.35));
    _p3.set(tipTmpX + _bSide.x * (wInk * 0.35), tipTmpY + _bSide.y * (wInk * 0.35), tipTmpZ + _bSide.z * (wInk * 0.35));
    ink.quad(_p0, _p1, _p2, _p3, COL_INK_UMBER, alpha * 0.92, alpha * 0.85);

    // Warm orange origami facet
    const wMid = 0.014;
    _p0.set(ax + _bSide.x * wMid, ay + _bSide.y * wMid, az + _bSide.z * wMid);
    _p1.set(ax - _bSide.x * wMid, ay - _bSide.y * wMid, az - _bSide.z * wMid);
    _p2.set(tipTmpX - _bSide.x * (wMid * 0.25), tipTmpY - _bSide.y * (wMid * 0.25), tipTmpZ - _bSide.z * (wMid * 0.25));
    _p3.set(tipTmpX + _bSide.x * (wMid * 0.25), tipTmpY + _bSide.y * (wMid * 0.25), tipTmpZ + _bSide.z * (wMid * 0.25));
    ink.quad(_p0, _p1, _p2, _p3, p > 0.72 ? COL_CUT_ACTIVE : COL_GLINT_BRASS, alpha * 0.98, alpha * 0.95);
  }

  // Central diamond paper glint when windup >= 35%
  if (p > 0.35) {
    const sparkR = 0.038 + 0.034 * smooth01((p - 0.35) / 0.65);
    const cy = organWorldPos.y + 0.065;
    _p0.set(organWorldPos.x - _side.x * sparkR, cy, organWorldPos.z - _side.z * sparkR);
    _p1.set(organWorldPos.x, cy - sparkR * 1.15, organWorldPos.z);
    _p2.set(organWorldPos.x + _side.x * sparkR, cy, organWorldPos.z + _side.z * sparkR);
    _p3.set(organWorldPos.x, cy + sparkR * 1.35, organWorldPos.z);
    ink.quad(_p0, _p1, _p2, _p3, COL_CUT_ORANGE, alpha * 0.95);

    const innerR = sparkR * 0.55;
    _p0.set(organWorldPos.x - _side.x * innerR, cy, organWorldPos.z - _side.z * innerR);
    _p1.set(organWorldPos.x, cy - innerR * 1.1, organWorldPos.z);
    _p2.set(organWorldPos.x + _side.x * innerR, cy, organWorldPos.z + _side.z * innerR);
    _p3.set(organWorldPos.x, cy + innerR * 1.3, organWorldPos.z);
    ink.quad(_p0, _p1, _p2, _p3, COL_GLINT_WHITE, alpha);
  }
}

class GroundTelegraphGauge {
  public readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly posAttr: THREE.Float32BufferAttribute;
  private readonly landAttr: THREE.Float32BufferAttribute;
  private readonly gridN: number;
  private lastCenterX = 1e9;
  private lastCenterZ = 1e9;
  private lastExtent = -1;
  private hadProbe = false;

  public constructor(name: string, safeX: number) {
    const n = BUDGET.gaugeGridSubdivisions; // 18x18 quads -> 648 tris
    this.gridN = n;
    const vertsPerSide = n + 1;
    const vertCount = vertsPerSide * vertsPerSide;

    const positions = new Float32Array(vertCount * 3);
    const landMask = new Float32Array(vertCount);
    let ptr = 0;
    for (let iz = 0; iz <= n; iz++) {
      const vz = (iz / n) * 2 - 1;
      for (let ix = 0; ix <= n; ix++) {
        const vx = (ix / n) * 2 - 1;
        positions[ptr * 3] = vx;
        positions[ptr * 3 + 1] = 0;
        positions[ptr * 3 + 2] = vz;
        landMask[ptr] = 1.0;
        ptr++;
      }
    }

    const indices: number[] = [];
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const a = iz * vertsPerSide + ix;
        const b = a + 1;
        const c = a + vertsPerSide;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.Float32BufferAttribute(positions, 3);
    this.landAttr = new THREE.Float32BufferAttribute(landMask, 1);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.landAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aLand', this.landAttr);
    this.geometry.setIndex(indices);
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();

    this.material = new THREE.ShaderMaterial({
      name: 'fx.enemy-telegraph-paper-shader',
      uniforms: {
        uFoot: { value: new THREE.Vector2(0, 0) },
        uDir: { value: new THREE.Vector2(0, 1) },
        uRadius: { value: 1.5 },
        uHalf: { value: 1.0 },
        uMode: { value: 1.0 },
        uLineWidth: { value: BUDGET.defaultLineWidthMeters },
        uProgress: { value: 0.0 },
        uActive: { value: 0.0 },
        uSafeX: { value: safeX },
        uRay: { value: 20.0 }
      },
      vertexShader: TELEGRAPH_VERTEX_SHADER,
      fragmentShader: TELEGRAPH_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.NormalBlending,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      toneMapped: false
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  public setSafeX(safeX: number): void {
    this.material.uniforms.uSafeX.value = safeX;
  }

  public hide(): void {
    this.mesh.visible = false;
  }

  public draw(
    cue: TelegraphCombatCue,
    active: boolean,
    rayAngle: number,
    floorProbe?: FloorProbe
  ): void {
    const isLine = cue.kind === 'line';
    const isDisc = cue.kind === 'slam';
    const dirX = Math.sin(cue.yaw);
    const dirZ = Math.cos(cue.yaw);

    let footX: number;
    let footZ: number;
    let patchX: number;
    let patchZ: number;
    let radiusOrLength: number;
    let lineWidth = BUDGET.defaultLineWidthMeters;
    let halfExtent: number;

    if (isLine) {
      const targetDist = Math.hypot(cue.target.x - cue.origin.x, cue.target.z - cue.origin.z);
      radiusOrLength = Math.max(
        0.25,
        cue.distance > 0 ? cue.distance : cue.radius > 0 ? cue.radius : targetDist
      );
      lineWidth = Math.max(
        0.28,
        cue.lineWidth ??
          (cue.halfAngle > 0.05 && cue.halfAngle < 1.2
            ? cue.halfAngle * 2
            : BUDGET.defaultLineWidthMeters)
      );
      footX = cue.origin.x;
      footZ = cue.origin.z;
      patchX = footX + dirX * (radiusOrLength * 0.5);
      patchZ = footZ + dirZ * (radiusOrLength * 0.5);
      halfExtent = Math.max(radiusOrLength * 0.5, lineWidth * 0.5) + 0.52;
    } else {
      const center = isDisc ? cue.target : cue.origin;
      radiusOrLength = Math.max(0.05, cue.radius > 0 ? cue.radius : cue.distance);
      footX = center.x;
      footZ = center.z;
      patchX = center.x;
      patchZ = center.z;
      halfExtent = radiusOrLength + 0.52;
    }

    this.mesh.visible = true;
    this.mesh.position.set(patchX, BUDGET.groundOffsetY, patchZ);

    const u = this.material.uniforms;
    (u.uFoot.value as THREE.Vector2).set(footX, footZ);
    (u.uDir.value as THREE.Vector2).set(dirX, dirZ);
    u.uRadius.value = radiusOrLength;
    u.uHalf.value = Math.max(0.05, cue.halfAngle);
    u.uMode.value = isLine ? 2.0 : isDisc ? 1.0 : 0.0;
    u.uLineWidth.value = lineWidth;
    u.uActive.value = active ? 1.0 : 0.0;
    u.uRay.value = rayAngle;
    u.uProgress.value = clamp(cue.progress, 0, 1);

    const moved =
      Math.abs(patchX - this.lastCenterX) > 0.004 ||
      Math.abs(patchZ - this.lastCenterZ) > 0.004 ||
      Math.abs(halfExtent - this.lastExtent) > 0.004 ||
      (floorProbe !== undefined) !== this.hadProbe;

    if (moved) {
      this.lastCenterX = patchX;
      this.lastCenterZ = patchZ;
      this.lastExtent = halfExtent;
      this.hadProbe = floorProbe !== undefined;

      const n = this.gridN;
      let idx = 0;
      for (let iz = 0; iz <= n; iz++) {
        const lz = ((iz / n) * 2 - 1) * halfExtent;
        for (let ix = 0; ix <= n; ix++) {
          const lx = ((ix / n) * 2 - 1) * halfExtent;
          if (floorProbe) {
            const h = floorProbe(patchX + lx, patchZ + lz);
            if (h === null) {
              this.posAttr.setXYZ(idx, lx, 0, lz);
              this.landAttr.setX(idx, 0.0);
            } else {
              this.posAttr.setXYZ(idx, lx, h, lz);
              this.landAttr.setX(idx, 1.0);
            }
          } else {
            this.posAttr.setXYZ(idx, lx, 0, lz);
            this.landAttr.setX(idx, 1.0);
          }
          idx++;
        }
      }
      this.posAttr.needsUpdate = true;
      this.landAttr.needsUpdate = true;
      this.geometry.computeVertexNormals();
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

class OrganInkStream implements SkillInk {
  public readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly posAttr: THREE.Float32BufferAttribute;
  private readonly colAttr: THREE.Float32BufferAttribute;
  private readonly maxVertices: number;
  private readonly posRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly colRange: PreallocUpdateRange = { start: 0, count: 0 };
  private vertexCount = 0;

  public constructor(maxVertices: number) {
    this.maxVertices = maxVertices;
    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.Float32BufferAttribute(new Float32Array(maxVertices * 3), 3);
    this.colAttr = new THREE.Float32BufferAttribute(new Float32Array(maxVertices * 4), 4);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('color', this.colAttr);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.MeshBasicMaterial({
      name: 'fx.enemy-telegraph-organ-glint-mat',
      vertexColors: true,
      transparent: true,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      toneMapped: false
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'fx.enemy-telegraph-organ-glint';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  public begin(): void {
    this.vertexCount = 0;
  }

  private pushVertex(p: THREE.Vector3, c: THREE.Color, a: number): void {
    const i = this.vertexCount;
    this.posAttr.setXYZ(i, p.x, p.y, p.z);
    this.colAttr.setXYZW(i, c.r, c.g, c.b, a);
    this.vertexCount = i + 1;
  }

  public tri = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    colorHex: string,
    opacity: number,
    ba = opacity,
    ca = opacity
  ): void => {
    if (this.vertexCount + 3 > this.maxVertices) return;
    if (opacity < 0.007 && ba < 0.007 && ca < 0.007) return;
    const col = getCachedColor(colorHex);
    this.pushVertex(a, col, opacity);
    this.pushVertex(b, col, ba);
    this.pushVertex(c, col, ca);
  };

  public quad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    colorHex: string,
    opacity: number,
    end = opacity
  ): void => {
    this.tri(a, b, c, colorHex, opacity, opacity, end);
    this.tri(c, d, a, colorHex, end, end, opacity);
  };

  public end(): void {
    const n = this.vertexCount;
    this.geometry.setDrawRange(0, n);
    this.mesh.visible = n > 0;
    if (n > 0) {
      setAttrUpdateRange(this.posAttr, this.posRange, n * 3);
      setAttrUpdateRange(this.colAttr, this.colRange, n * 4);
    }
  }

  public clear(): void {
    this.vertexCount = 0;
    this.geometry.setDrawRange(0, 0);
    this.mesh.visible = false;
  }

  public get count(): number {
    return this.vertexCount;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

const WAKE_CAPACITY = 6;
const _wakeOrdered: WakeSampleSlot[] = new Array<WakeSampleSlot>(WAKE_CAPACITY);

/**
 * Standalone & FieldFX-compatible controller for A096 F02 Enemy Telegraph & Landing Footprint.
 * Strictly read-only consumer of hostile `CombatCue` (`slam` | `sweep` | `line`) & `FoePhase`.
 * Friendly NPCs never show orange warnings.
 */
export class EnemyTelegraphFX {
  public readonly group: THREE.Group;
  public readonly primaryGaugeMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  public readonly secondaryGaugeMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  public readonly organGlintMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  private readonly primaryGauge: GroundTelegraphGauge;
  private readonly secondaryGauge: GroundTelegraphGauge;
  private readonly inkStream: OrganInkStream;
  private readonly wakeRing: readonly WakeSampleSlot[];
  private readonly primaryTellState: MutableTellEval = { visible: false, hot: false, rimWeight: 0 };
  private readonly secondaryTellState: MutableTellEval = { visible: false, hot: false, rimWeight: 0 };

  private quality: FXQuality;
  private floorProbe: FloorProbe | undefined;
  private primaryOrganAnchor: THREE.Object3D | null = null;
  private primaryOrganId = '';
  private secondaryOrganAnchor: THREE.Object3D | null = null;
  private secondaryOrganId = '';
  private wakeHead = 0;
  private wakeCount = 0;
  private epoch = -999999;
  private lastTick = -1;
  private activeGaugeCount = 0;
  private primaryRimWeight = 0;
  private secondaryRimWeight = 0;

  public constructor(options: EnemyTelegraphOptions = {}) {
    this.quality = options.quality ?? 'high';
    this.floorProbe = options.floorProbe;
    const safeX = options.arenaSafeX ?? BUDGET.defaultArenaSafeX;

    this.group = new THREE.Group();
    this.group.name = 'fx.A096.enemy-telegraph';

    this.primaryGauge = new GroundTelegraphGauge('fx.physical-ground-forewarning', safeX);
    this.secondaryGauge = new GroundTelegraphGauge('fx.second-foe-commitment', safeX);
    this.primaryGaugeMesh = this.primaryGauge.mesh;
    this.secondaryGaugeMesh = this.secondaryGauge.mesh;

    this.inkStream = new OrganInkStream(BUDGET.inkMaxVerticesHigh);
    this.organGlintMesh = this.inkStream.mesh;

    const wakeSlots: WakeSampleSlot[] = [];
    for (let i = 0; i < WAKE_CAPACITY; i++) {
      wakeSlots.push({ live: false, tick: -999, x: 0, y: 0, z: 0 });
    }
    this.wakeRing = wakeSlots;

    this.group.add(this.primaryGaugeMesh, this.secondaryGaugeMesh, this.organGlintMesh);
  }

  public setQuality(quality: FXQuality): void {
    this.quality = quality;
  }

  public setFloorProbe(probe: FloorProbe | undefined): void {
    this.floorProbe = probe;
  }

  public setArenaSafeX(safeX: number): void {
    this.primaryGauge.setSafeX(safeX);
    this.secondaryGauge.setSafeX(safeX);
  }

  private clearWake(): void {
    for (let i = 0; i < this.wakeRing.length; i++) {
      this.wakeRing[i].live = false;
    }
    this.wakeHead = 0;
    this.wakeCount = 0;
  }

  public clear(): void {
    this.primaryGauge.hide();
    this.secondaryGauge.hide();
    this.inkStream.clear();
    this.clearWake();
    this.activeGaugeCount = 0;
    this.primaryRimWeight = 0;
    this.secondaryRimWeight = 0;
  }

  private resolveOrganAnchor(
    scene: THREE.Object3D,
    foe: TelegraphFoeActor,
    isSecondary: boolean
  ): THREE.Object3D | null {
    const key = foe.id ? 'moss.foe.' + foe.id + '.strike' : 'moss.warden.lamp.wick';
    if (!isSecondary) {
      if (!this.primaryOrganAnchor || !this.primaryOrganAnchor.parent || this.primaryOrganId !== key) {
        this.primaryOrganAnchor = scene.getObjectByName(key) ?? null;
        this.primaryOrganId = key;
      }
      return this.primaryOrganAnchor;
    }
    if (!this.secondaryOrganAnchor || !this.secondaryOrganAnchor.parent || this.secondaryOrganId !== key) {
      this.secondaryOrganAnchor = scene.getObjectByName(key) ?? null;
      this.secondaryOrganId = key;
    }
    return this.secondaryOrganAnchor;
  }

  private evaluateFoeTell(
    out: MutableTellEval,
    gauge: GroundTelegraphGauge,
    mode: string,
    foe: TelegraphFoeActor | null | undefined,
    cue: TelegraphCombatCue | null | undefined
  ): MutableTellEval {
    const friendly = isFriendlyNpcActor(foe);
    if (
      !foe ||
      !cue ||
      friendly ||
      mode !== 'arena' ||
      foe.hp <= 0 ||
      (foe.phase !== 'windup' && foe.phase !== 'active')
    ) {
      gauge.hide();
      out.visible = false;
      out.hot = false;
      out.rimWeight = 0;
      return out;
    }

    const first =
      cue.activeFirst ??
      (cue.kind === 'slam'
        ? TIMING.defaultSlamImpactTick
        : cue.kind === 'line'
          ? TIMING.defaultLineFirstTick
          : TIMING.defaultSweepFirstTick);
    const last =
      cue.activeLast ??
      (cue.kind === 'slam'
        ? TIMING.defaultSlamImpactTick
        : cue.kind === 'line'
          ? TIMING.defaultLineLastTick
          : TIMING.defaultSweepLastTick);
    const isAction = foe.phase === 'active';
    const tt = foe.phaseT;

    if (isAction && tt > last) {
      gauge.hide();
      out.visible = false;
      out.hot = false;
      out.rimWeight = 0;
      return out;
    }

    const hot = isAction && tt >= first && tt <= last;
    const yd = cue.sweepDirection;
    const ray =
      hot && cue.kind === 'sweep' && yd !== undefined && last > first
        ? yd * (2 * clamp((tt - first) / (last - first)) - 1) * cue.halfAngle
        : 20.0;

    gauge.draw(cue, hot, ray, this.floorProbe);
    const activeProg = isAction && last > 0 ? clamp(tt / Math.max(1, last)) : cue.progress;
    out.visible = true;
    out.hot = hot;
    out.rimWeight = computeEnemyTelegraphRimWeight(foe.phase, activeProg, false);
    return out;
  }

  public update(
    runtime: EnemyTelegraphRuntime,
    scene: THREE.Object3D,
    camera: THREE.Camera
  ): void {
    const state = runtime.state;
    const nowTick = state.tick;
    this.setQuality(runtime.quality);

    if (this.epoch !== state.epoch || nowTick < this.lastTick) {
      this.epoch = state.epoch;
      this.lastTick = -1;
      this.primaryOrganAnchor = null;
      this.secondaryOrganAnchor = null;
      this.clear();
    }

    this.group.visible = state.playing;
    if (!state.playing) return;

    const boss = state.boss;
    const bossTell = this.evaluateFoeTell(this.primaryTellState, this.primaryGauge, state.mode, boss, state.cue);
    const extraFoe = state.adds && state.adds.length > 0 ? state.adds[0] : null;
    const extraCue = state.addCues && state.addCues.length > 0 ? state.addCues[0] ?? null : null;
    const extraTell = this.evaluateFoeTell(this.secondaryTellState, this.secondaryGauge, state.mode, extraFoe, extraCue);

    this.activeGaugeCount = (bossTell.visible ? 1 : 0) + (extraTell.visible ? 1 : 0);
    this.primaryRimWeight = bossTell.rimWeight;
    this.secondaryRimWeight = extraTell.rimWeight;

    // Sample primary boss sweep organ wake on new ticks
    if (nowTick !== this.lastTick) {
      if (
        boss &&
        bossTell.visible &&
        bossTell.hot &&
        state.cue &&
        state.cue.kind === 'sweep' &&
        state.cue.sweepDirection !== undefined
      ) {
        const anchor = this.resolveOrganAnchor(scene, boss, false);
        if (anchor) {
          anchor.getWorldPosition(_organPos);
          if (this.wakeCount > 0) {
            const prevIdx = (this.wakeHead - 1 + WAKE_CAPACITY) % WAKE_CAPACITY;
            const prev = this.wakeRing[prevIdx];
            if (prev.live) {
              const dx = _organPos.x - prev.x;
              const dy = _organPos.y - prev.y;
              const dz = _organPos.z - prev.z;
              if (dx * dx + dy * dy + dz * dz > 2.1) {
                this.clearWake();
              }
            }
          }
          const slot = this.wakeRing[this.wakeHead];
          slot.live = true;
          slot.tick = nowTick;
          slot.x = _organPos.x;
          slot.y = _organPos.y;
          slot.z = _organPos.z;
          this.wakeHead = (this.wakeHead + 1) % WAKE_CAPACITY;
          if (this.wakeCount < WAKE_CAPACITY) this.wakeCount++;
        }
      } else {
        this.clearWake();
      }
      this.lastTick = nowTick;
    }

    _camN.set(0, 0, 1).applyQuaternion(camera.quaternion);
    this.inkStream.begin();

    if (boss && bossTell.visible && boss.phase === 'windup' && state.cue) {
      const anchor = this.resolveOrganAnchor(scene, boss, false);
      if (anchor) {
        anchor.getWorldPosition(_organPos);
        emitEnemyStrikeGlintInk(this.inkStream, _organPos, state.cue.yaw, state.cue.progress, _camN);
      }
    }

    if (extraFoe && extraTell.visible && extraFoe.phase === 'windup' && extraCue) {
      const anchor = this.resolveOrganAnchor(scene, extraFoe, true);
      if (anchor) {
        anchor.getWorldPosition(_organPos);
        emitEnemyStrikeGlintInk(this.inkStream, _organPos, extraCue.yaw, extraCue.progress, _camN);
      }
    }

    // Active sweep organ wake ribbon
    if (this.wakeCount > 1) {
      const start = (this.wakeHead - this.wakeCount + WAKE_CAPACITY) % WAKE_CAPACITY;
      let valid = 0;
      for (let i = 0; i < this.wakeCount; i++) {
        const s = this.wakeRing[(start + i) % WAKE_CAPACITY];
        if (!s.live) continue;
        if (nowTick - s.tick > TIMING.organWakeTrailTicks) {
          s.live = false;
          continue;
        }
        _wakeOrdered[valid++] = s;
      }
      for (let k = 1; k < valid; k++) {
        const a = _wakeOrdered[k - 1];
        const b = _wakeOrdered[k];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        if (dx * dx + dy * dy + dz * dz > 0.0004) {
          const ratio = k / valid;
          _fwd.set(a.x, a.y, a.z);
          _side.set(b.x, b.y, b.z);
          drawBeam(this.inkStream, _fwd, _side, 0.036, COL_GLINT_BRASS, 0.42 * ratio, _camN);
          drawBeam(this.inkStream, _fwd, _side, 0.016, COL_WAKE_AMBER, 0.84 * ratio, _camN);
        }
      }
    }

    this.inkStream.end();
  }

  public getPrimaryRimWeight(): number {
    return this.primaryRimWeight;
  }

  public getSecondaryRimWeight(): number {
    return this.secondaryRimWeight;
  }

  public getStats(): EnemyTelegraphStats {
    const gaugeTris = this.activeGaugeCount * BUDGET.gaugeTrianglesPerPatch;
    const inkVerts = this.inkStream.count;
    const inkTris = Math.floor(inkVerts / 3);
    return {
      activeGauges: this.activeGaugeCount,
      primaryRimWeight: this.primaryRimWeight,
      secondaryRimWeight: this.secondaryRimWeight,
      gaugeTriangles: gaugeTris,
      inkVertices: inkVerts,
      inkTriangles: inkTris,
      totalTriangles: gaugeTris + inkTris,
      materials: this.quality === 'low' ? BUDGET.materials : BUDGET.materials
    };
  }

  public dispose(): void {
    this.clear();
    this.primaryGauge.dispose();
    this.secondaryGauge.dispose();
    this.inkStream.dispose();
    this.primaryOrganAnchor = null;
    this.secondaryOrganAnchor = null;
    this.group.clear();
  }
}

export function createEnemyTelegraphFX(
  options?: EnemyTelegraphOptions
): EnemyTelegraphFX {
  return new EnemyTelegraphFX(options);
}
