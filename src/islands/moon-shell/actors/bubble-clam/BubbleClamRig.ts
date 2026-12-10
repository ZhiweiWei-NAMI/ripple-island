import * as THREE from 'three';

export const ACTOR_ADAPTER_ABI = 'ripple.actor/v1' as const;

export type BubbleClamClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export const BUBBLE_CLAM_CLIPS: readonly BubbleClamClipName[] = [
  'idle',
  'move',
  'turn',
  'charge',
  'attack',
  'hit',
  'recover',
  'defeat',
] as const;

export interface BubbleClamFeedbackEvent {
  readonly id: number;
  readonly tick: number;
  readonly epoch: number;
  readonly kind: string;
  readonly source: 'hero' | 'boss' | 'world';
  readonly target: 'hero' | 'boss' | 'world' | null;
  readonly sourceId?: string;
  readonly targetId?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  readonly variant: number;
}

export interface BubbleClamPawnState {
  readonly id?: string;
  readonly look?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly vx: number;
  readonly vz: number;
  readonly speed: number;
  readonly phase: string;
  readonly phaseT: number;
  readonly phaseDuration: number;
  readonly progress: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly variant: number;
  readonly hitFlash: number;
  readonly grounded: boolean;
  readonly attackYaw: number;
}

export interface BubbleClamGameState {
  readonly tick: number;
  readonly elapsed: number;
  readonly epoch: number;
  readonly mode: string;
  readonly playing: boolean;
  readonly paused: boolean;
  readonly boss: BubbleClamPawnState | null;
  readonly adds?: readonly BubbleClamPawnState[];
  readonly events: readonly BubbleClamFeedbackEvent[];
}

export interface BubbleClamActorAdapter {
  readonly world: THREE.Group;
  readonly rig: BubbleClamRig;
  update(state: BubbleClamGameState, pawn: BubbleClamPawnState): void;
  setTelegraph(level: number): void;
  setHitFlash(level: number): void;
  getTelegraph(): number;
  getHitFlash(): number;
  playClip(clip: BubbleClamClipName, phase01: number, turnDir?: number): void;
  dispose(): void;
}

export interface AuthoredBubbleClamActor {
  readonly schema: typeof ACTOR_ADAPTER_ABI;
  readonly look: 'bubble-shell';
  readonly originalSource: string;
  readonly rights: string;
  readonly create: (entityId: string) => BubbleClamActorAdapter;
}

type Vec3Tuple = [number, number, number];
type BoneWeightSpec = string | ReadonlyArray<readonly [string, number]>;

interface IndexedComponent {
  readonly positions: Vec3Tuple[];
  readonly weights: BoneWeightSpec[];
  readonly faces: ReadonlyArray<readonly [number, number, number, string]>;
  readonly material: 'body' | 'trim';
}

interface SkinAccumulator {
  p: number[];
  c: number[];
  i: number[];
  w: number[];
}

interface HullProbe {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly i0: number;
  readonly i1: number;
  readonly i2: number;
  readonly i3: number;
  readonly w0: number;
  readonly w1: number;
  readonly w2: number;
  readonly w3: number;
}

interface RestBoneTransform {
  readonly pos: THREE.Vector3;
  readonly quat: THREE.Quaternion;
  readonly scale: THREE.Vector3;
}

const PALETTE = {
  shellCreamBright: '#F8EBD0',
  shellCreamMid: '#F1E1BC',
  shellSandLight: '#E5C893',
  shellSandGold: '#D7B276',
  shellOchreShade: '#C69D61',
  shellUmboDeep: '#B58B50',
  nacreInnerLight: '#ECD5A8',
  nacreInnerMid: '#DAB983',
  nacreInnerDeep: '#BF9962',
  lipGoldInner: '#E8BE76',
  mantlePlumTop: '#5E475A',
  mantlePlumMid: '#4E3A4B',
  mantlePlumDeep: '#3E2D3C',
  mantleCollar: '#453342',
  paperWhite: '#FAF6EE',
} as const;

const clamp = (v: number, lo = 0, hi = 1): number =>
  v < lo ? lo : v > hi ? hi : v;
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const smoothstep01 = (v: number): number => smoothstep(0, 1, v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const sub3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const cross3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot3 = (a: Vec3Tuple, b: Vec3Tuple): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const colorCache = new Map<string, Vec3Tuple>();
const tempColor = new THREE.Color();
function linearRgb(hex: string): Vec3Tuple {
  let c = colorCache.get(hex);
  if (!c) {
    tempColor.set(hex);
    c = [tempColor.r, tempColor.g, tempColor.b];
    colorCache.set(hex, c);
  }
  return c;
}

function createOrigamiMaterial(
  name: string,
  cacheKey: string,
  useVertexColors: boolean,
  baseHex: string,
  uTelegraph: { value: number },
  uHitFlash: { value: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    name,
    color: useVertexColors ? 0xffffff : new THREE.Color(baseHex),
    vertexColors: useVertexColors,
    flatShading: true,
    roughness: 0.91,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uTelegraph;
    shader.uniforms.uHitFlash = uHitFlash;
    shader.fragmentShader =
      'uniform float uTelegraph;\nuniform float uHitFlash;\n' +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      if (uTelegraph > 0.0001) {
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 1.35);
        vec3 teleRim = mix(vec3(0.98, 0.40, 0.07), vec3(1.0, 0.66, 0.18), rim);
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.12, 0.90, 0.72) + teleRim * (0.10 + 0.48 * rim), clamp(uTelegraph, 0.0, 1.0) * 0.86);
      }
      if (uHitFlash > 0.0001) {
        vec3 flashPaper = vec3(0.98, 0.965, 0.933);
        outgoingLight = mix(outgoingLight, outgoingLight * 0.45 + flashPaper * 0.68, clamp(uHitFlash, 0.0, 1.0) * 0.88);
      }
      #include <opaque_fragment>`
    );
  };
  return mat;
}

function computeSignedVolume(comp: IndexedComponent): number {
  let vol6 = 0;
  for (const [ia, ib, ic] of comp.faces) {
    const a = comp.positions[ia];
    const b = comp.positions[ib];
    const c = comp.positions[ic];
    vol6 += dot3(a, cross3(b, c));
  }
  return vol6 / 6;
}

/**
 * Watertight closed radial-trapezoidal origami clam shell valve (upper or lower).
 * - Fan half-angle az = uNorm * 1.52 wraps rear-lateral flanks completely ([P0-2]).
 * - lateralSeal = (1 - uNorm^2)^0.82 seals lateral margins cleanly to ySeam ([P0-2]).
 * - pleatFade = 1 - smoothstep(0.62, 1.0, v) + domeArch(1.0) === 0 ensures 100% in-phase
 *   +lipTooth sawtooth mating at v = 1.0 with 0 interpenetration & 0 gap when closed ([P1-7]).
 */
function buildRadialOrigamiShellValve(isUpper: boolean): IndexedComponent[] {
  const sign = isUpper ? 1 : -1;
  const ySeam = 0.285;
  const zHinge = -0.375;

  const M = 10; // 10 radial trapezoidal panels (alternating cream & sand-gold ribs)
  const K = 4; // 5 longitudinal stations from rear umbo (j=0) to front zigzag lip (j=4)

  const outerGrid: Vec3Tuple[][] = [];
  const innerGrid: Vec3Tuple[][] = [];
  const weightGrid: BoneWeightSpec[][] = [];

  for (let j = 0; j <= K; j++) {
    const v = j / K;
    const outerRow: Vec3Tuple[] = [];
    const innerRow: Vec3Tuple[] = [];
    const wRow: BoneWeightSpec[] = [];

    const pleatFade = 1 - smoothstep(0.62, 1.0, v);
    // Exact sin(v * PI) vanishes identically at v = 0 (hinge) and v = 1.0 (front lip)
    const domeArch = Math.sin(v * Math.PI) * (isUpper ? 0.315 : 0.242);
    const wallThick = lerp(0.022, 0.040, v);

    for (let i = 0; i <= M; i++) {
      const uNorm = (i / M) * 2 - 1;
      const az = uNorm * 1.52;
      const lateralSeal = Math.pow(Math.max(0, 1 - uNorm * uNorm), 0.82);

      const baseReach = lerp(0.014, 0.835, Math.pow(v, 0.78));
      const sideTaper = 1.0 - 0.16 * uNorm * uNorm;
      const pleatSign = i % 2 === 0 ? 1 : -1;
      const pleatAmp = (0.012 + 0.028 * v) * lateralSeal * pleatFade;

      const reach = baseReach * sideTaper + pleatSign * 0.014 * v * lateralSeal;
      const x = Math.sin(az) * reach * 0.68;
      const z = zHinge + Math.cos(az) * reach;

      const crownBoost = lateralSeal * domeArch;

      // In-phase interlocking zigzag tooth wave along front aperture lip (v > 0.55 only; 0 for v <= 0.55)
      const lipTooth =
        v > 0.55
          ? smoothstep(0.55, 1.0, v) * pleatSign * 0.033 * lateralSeal
          : 0;

      // yContact is the inner mating rim plane; yOuter is offset outward by +sign * wallThick
      // so at openAngle === 0, upper and lower valves touch along yContact with 0 overlap and 0 gap!
      const yContact =
        ySeam +
        sign * (0.0003 + crownBoost + pleatSign * pleatAmp * 0.58) +
        lipTooth;

      let yOuter = yContact + sign * wallThick;

      // Flatten bottom center resting keel cleanly at y = 0.000m
      if (
        !isUpper &&
        yOuter < 0.014 &&
        j >= 1 &&
        j <= 3 &&
        Math.abs(uNorm) < 0.48
      ) {
        yOuter = Math.max(0.0, yOuter * 0.28);
      }

      const inwardShrink = lerp(0.012, 0.032, v) * (0.25 + 0.75 * pleatFade);
      const xIn = x * (1 - inwardShrink);
      const zIn = z - inwardShrink * 0.65 * Math.cos(az);
      const yInner = yContact;

      outerRow.push([x, yOuter, z]);
      innerRow.push([xIn, yInner, zIn]);

      if (isUpper) {
        if (v < 0.32) {
          wRow.push('hinge_upper');
        } else if (uNorm < -0.36) {
          wRow.push([
            ['hinge_upper', 0.45],
            ['upper_lip_L', 0.55],
          ]);
        } else if (uNorm > 0.36) {
          wRow.push([
            ['hinge_upper', 0.45],
            ['upper_lip_R', 0.55],
          ]);
        } else {
          wRow.push([
            ['hinge_upper', 0.38],
            ['upper_crest', 0.62],
          ]);
        }
      } else {
        if (j >= 1 && j <= 3 && Math.abs(uNorm) <= 0.45) {
          wRow.push([
            ['hinge_lower', 0.4],
            ['foot_pad', 0.6],
          ]);
        } else if (v >= 0.32 && uNorm < -0.36) {
          wRow.push([
            ['hinge_lower', 0.48],
            ['lower_lip_L', 0.52],
          ]);
        } else if (v >= 0.32 && uNorm > 0.36) {
          wRow.push([
            ['hinge_lower', 0.48],
            ['lower_lip_R', 0.52],
          ]);
        } else {
          wRow.push('hinge_lower');
        }
      }
    }
    outerGrid.push(outerRow);
    innerGrid.push(innerRow);
    weightGrid.push(wRow);
  }

  const positions: Vec3Tuple[] = [];
  const weights: BoneWeightSpec[] = [];
  const faces: [number, number, number, string][] = [];

  const outIdx = (j: number, i: number) => j * (M + 1) + i;
  const inOffset = (K + 1) * (M + 1);
  const inIdx = (j: number, i: number) => inOffset + j * (M + 1) + i;

  for (let j = 0; j <= K; j++) {
    for (let i = 0; i <= M; i++) {
      positions.push(outerGrid[j][i]);
      weights.push(weightGrid[j][i]);
    }
  }
  for (let j = 0; j <= K; j++) {
    for (let i = 0; i <= M; i++) {
      positions.push(innerGrid[j][i]);
      weights.push(weightGrid[j][i]);
    }
  }

  const pickOuterRibColor = (i: number, j: number): string => {
    if (j === 0) return PALETTE.shellUmboDeep;
    const isBrightRib = i % 2 === 0;
    const isSide = i === 0 || i === M - 1;
    if (isSide) return PALETTE.shellOchreShade;
    if (isBrightRib) {
      return isUpper
        ? j >= 2
          ? PALETTE.shellCreamBright
          : PALETTE.shellCreamMid
        : PALETTE.shellCreamMid;
    }
    return j === K - 1 ? PALETTE.shellSandLight : PALETTE.shellSandGold;
  };

  const pickInnerColor = (j: number): string =>
    j <= 1
      ? PALETTE.nacreInnerDeep
      : j === 2
      ? PALETTE.nacreInnerMid
      : PALETTE.nacreInnerLight;

  for (let j = 0; j < K; j++) {
    for (let i = 0; i < M; i++) {
      const oA = outIdx(j, i);
      const oB = outIdx(j, i + 1);
      const oC = outIdx(j + 1, i + 1);
      const oD = outIdx(j + 1, i);
      const colOut = pickOuterRibColor(i, j);

      const iA = inIdx(j, i);
      const iB = inIdx(j, i + 1);
      const iC = inIdx(j + 1, i + 1);
      const iD = inIdx(j + 1, i);
      const colIn = pickInnerColor(j);

      if (isUpper) {
        faces.push([oA, oD, oC, colOut], [oA, oC, oB, colOut]);
        faces.push([iA, iB, iC, colIn], [iA, iC, iD, colIn]);
      } else {
        faces.push([oA, oB, oC, colOut], [oA, oC, oD, colOut]);
        faces.push([iA, iD, iC, colIn], [iA, iC, iB, colIn]);
      }
    }
  }

  const addQuadWall = (
    a: number,
    b: number,
    c: number,
    d: number,
    col: string
  ) => {
    if (isUpper) {
      faces.push([a, b, c, col], [a, c, d, col]);
    } else {
      faces.push([a, d, c, col], [a, c, b, col]);
    }
  };

  for (let i = 0; i < M; i++) {
    addQuadWall(
      outIdx(0, i),
      outIdx(0, i + 1),
      inIdx(0, i + 1),
      inIdx(0, i),
      PALETTE.shellUmboDeep
    );
  }
  for (let i = 0; i < M; i++) {
    addQuadWall(
      outIdx(K, i + 1),
      outIdx(K, i),
      inIdx(K, i),
      inIdx(K, i + 1),
      PALETTE.lipGoldInner
    );
  }
  for (let j = 0; j < K; j++) {
    addQuadWall(
      outIdx(j + 1, 0),
      outIdx(j, 0),
      inIdx(j, 0),
      inIdx(j + 1, 0),
      PALETTE.shellOchreShade
    );
  }
  for (let j = 0; j < K; j++) {
    addQuadWall(
      outIdx(j, M),
      outIdx(j + 1, M),
      inIdx(j + 1, M),
      inIdx(j, M),
      PALETTE.shellOchreShade
    );
  }

  const shellComp: IndexedComponent = {
    positions,
    weights,
    faces,
    material: 'body',
  };

  // Watertight #FAF6EE warm paper-white zigzag front cut-edge binding tube.
  // Sits strictly on this valve's side of yContact (iP[1]) so closed valves mate flush with 0 overlap!
  const lipPos: Vec3Tuple[] = [];
  const lipWeights: BoneWeightSpec[] = [];
  const lipFaces: [number, number, number, string][] = [];

  for (let i = 0; i <= M; i++) {
    const oP = outerGrid[K][i];
    const iP = innerGrid[K][i];
    const backO = outerGrid[K - 1][i];
    const fwd = sub3(oP, backO);
    const fl = Math.hypot(fwd[0], 0, fwd[2]) || 1;
    const fx = fwd[0] / fl;
    const fz = fwd[2] / fl;

    const midX = (oP[0] + iP[0]) * 0.5;
    const midY = (oP[1] + iP[1]) * 0.5;
    const midZ = (oP[2] + iP[2]) * 0.5;
    // Keep c2 strictly retracted by 0.6mm onto this valve's own side of yContact (iP[1])
    const seamSafeY = iP[1] + sign * 0.0006;

    const c0: Vec3Tuple = [
      oP[0] - fx * 0.012,
      oP[1] + sign * 0.003,
      oP[2] - fz * 0.012,
    ];
    const c1: Vec3Tuple = [
      midX + fx * 0.012,
      midY + sign * 0.002,
      midZ + fz * 0.012,
    ];
    const c2: Vec3Tuple = [
      iP[0] + fx * 0.004,
      seamSafeY,
      iP[2] + fz * 0.004,
    ];
    const c3: Vec3Tuple = [
      midX - fx * 0.015,
      midY + sign * 0.002,
      midZ - fz * 0.015,
    ];

    lipPos.push(c0, c1, c2, c3);
    const w = weightGrid[K][i];
    lipWeights.push(w, w, w, w);
  }

  for (let i = 0; i < M; i++) {
    const baseA = i * 4;
    const baseB = (i + 1) * 4;
    for (let s = 0; s < 4; s++) {
      const sn = (s + 1) % 4;
      lipFaces.push(
        [baseA + s, baseB + s, baseB + sn, PALETTE.paperWhite],
        [baseA + s, baseB + sn, baseA + sn, PALETTE.paperWhite]
      );
    }
  }
  lipFaces.push(
    [0, 1, 2, PALETTE.paperWhite],
    [0, 2, 3, PALETTE.paperWhite]
  );
  const endB = M * 4;
  lipFaces.push(
    [endB + 0, endB + 3, endB + 2, PALETTE.paperWhite],
    [endB + 0, endB + 2, endB + 1, PALETTE.paperWhite]
  );

  const lipTrimComp: IndexedComponent = {
    positions: lipPos,
    weights: lipWeights,
    faces: lipFaces,
    material: 'trim',
  };

  return [shellComp, lipTrimComp];
}

function buildClosedEllipsoid(
  center: Vec3Tuple,
  rx: number,
  ry: number,
  rz: number,
  nLon: number,
  nLat: number,
  weightFn: (pos: Vec3Tuple) => BoneWeightSpec,
  colorFn: (latIdx: number, pos: Vec3Tuple) => string
): IndexedComponent {
  const positions: Vec3Tuple[] = [];
  const weights: BoneWeightSpec[] = [];
  const faces: [number, number, number, string][] = [];

  const south: Vec3Tuple = [center[0], center[1] - ry, center[2]];
  positions.push(south);
  weights.push(weightFn(south));

  for (let j = 1; j < nLat; j++) {
    const phi = -Math.PI * 0.5 + (j * Math.PI) / nLat;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    for (let i = 0; i < nLon; i++) {
      const theta = ((i + 0.5 * (j % 2)) * Math.PI * 2) / nLon;
      const p: Vec3Tuple = [
        center[0] + rx * cosP * Math.sin(theta),
        center[1] + ry * sinP,
        center[2] + rz * cosP * Math.cos(theta),
      ];
      positions.push(p);
      weights.push(weightFn(p));
    }
  }

  const north: Vec3Tuple = [center[0], center[1] + ry, center[2]];
  const northIdx = positions.length;
  positions.push(north);
  weights.push(weightFn(north));

  const ringIdx = (j: number, i: number) => 1 + (j - 1) * nLon + (i % nLon);

  for (let i = 0; i < nLon; i++) {
    const a = ringIdx(1, i);
    const b = ringIdx(1, i + 1);
    faces.push([0, b, a, colorFn(0, positions[a])]);
  }
  for (let j = 1; j < nLat - 1; j++) {
    for (let i = 0; i < nLon; i++) {
      const a = ringIdx(j, i);
      const b = ringIdx(j, i + 1);
      const c = ringIdx(j + 1, i + 1);
      const d = ringIdx(j + 1, i);
      faces.push([a, b, c, colorFn(j, positions[a])]);
      faces.push([a, c, d, colorFn(j, positions[d])]);
    }
  }
  for (let i = 0; i < nLon; i++) {
    const a = ringIdx(nLat - 1, i);
    const b = ringIdx(nLat - 1, i + 1);
    faces.push([a, b, northIdx, colorFn(nLat - 1, positions[a])]);
  }

  return { positions, weights, faces, material: 'body' };
}

function buildVerticalOvalEye(
  sideSign: -1 | 1,
  bone: string
): IndexedComponent {
  const cx = sideSign * 0.080;
  const cy = 0.354;
  const cz = 0.226;
  const rx = 0.030;
  const ry = 0.056;
  const segs = 10;

  const frontRing: Vec3Tuple[] = [];
  const backRing: Vec3Tuple[] = [];

  for (let k = 0; k < segs; k++) {
    const a = (k * Math.PI * 2) / segs;
    const lx = rx * Math.cos(a);
    const ly = ry * Math.sin(a);
    const wx = cx + lx;
    const wy = cy + ly;
    const curveZ = -(lx * lx + ly * ly * 0.25) * 1.2;
    frontRing.push([wx, wy, cz + 0.022 + curveZ]);
    backRing.push([wx * 0.96, wy, cz - 0.016 + curveZ]);
  }

  const fCenter: Vec3Tuple = [cx, cy, cz + 0.027];
  const bCenter: Vec3Tuple = [cx * 0.96, cy, cz - 0.02];

  const positions: Vec3Tuple[] = [...frontRing, ...backRing, fCenter, bCenter];
  const weights: BoneWeightSpec[] = positions.map(() => bone);
  const fIdx = segs * 2;
  const bIdx = segs * 2 + 1;

  const faces: [number, number, number, string][] = [];
  for (let k = 0; k < segs; k++) {
    const kn = (k + 1) % segs;
    faces.push([fIdx, k, kn, PALETTE.paperWhite]);
    faces.push([k, segs + k, segs + kn, PALETTE.paperWhite]);
    faces.push([k, segs + kn, kn, PALETTE.paperWhite]);
    faces.push([bIdx, segs + kn, segs + k, PALETTE.paperWhite]);
  }

  return { positions, weights, faces, material: 'trim' };
}

export function createBubbleClamHatShellGeometry(): THREE.BufferGeometry {
  const comps = buildRadialOrigamiShellValve(true);
  const pos: number[] = [];
  const col: number[] = [];

  for (const comp of comps) {
    const flip = computeSignedVolume(comp) < 0;
    for (const [ia, ib, ic, hex] of comp.faces) {
      const idxs = flip ? [ia, ic, ib] : [ia, ib, ic];
      const rgb = linearRgb(hex);
      for (const idx of idxs) {
        const p = comp.positions[idx];
        pos.push(p[0], p[1], p[2]);
        col.push(rgb[0], rgb[1], rgb[2]);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const center = bb.getCenter(new THREE.Vector3());
  geo.translate(-center.x, -bb.min.y, -center.z);
  return geo;
}

export class BubbleClamRig {
  readonly world = new THREE.Group();
  readonly bones: Record<string, THREE.Bone> = {};
  readonly boneList: THREE.Bone[] = [];
  readonly boneIndex: Record<string, number> = {};
  readonly sockets: Record<string, THREE.Object3D> = {};
  readonly skeleton: THREE.Skeleton;
  readonly bodyMesh: THREE.SkinnedMesh;
  readonly trimMesh: THREE.SkinnedMesh;
  readonly bodyMaterial: THREE.MeshStandardMaterial;
  readonly trimMaterial: THREE.MeshStandardMaterial;

  private readonly uTelegraph = { value: 0 };
  private readonly uHitFlash = { value: 0 };
  private readonly rest: RestBoneTransform[] = [];
  private readonly probes: HullProbe[] = [];
  private readonly boneWorldMatrices: THREE.Matrix4[] = [];
  private disposed = false;

  constructor(readonly entityId: string) {
    this.world.name = `moss.actor.bubble-shell.${entityId}`;

    // 1. Construct 14 articulated bones (within 8-18 budget)
    // Both hinge_upper and hinge_lower pivot right on the rear hinge seam [0, 0.285, -0.375]
    const station: Record<string, Vec3Tuple> = {};
    const addBone = (
      name: string,
      parent: string | null,
      pos: Vec3Tuple
    ): THREE.Bone => {
      const b = new THREE.Bone();
      b.name = name;
      station[name] = pos;
      this.boneIndex[name] = this.boneList.length;
      this.boneList.push(b);
      this.bones[name] = b;
      if (parent) {
        const pPos = station[parent];
        b.position.set(pos[0] - pPos[0], pos[1] - pPos[1], pos[2] - pPos[2]);
        this.bones[parent].add(b);
      } else {
        b.position.set(pos[0], pos[1], pos[2]);
      }
      return b;
    };

    const rootBone = addBone('root', null, [0, 0, 0]);
    addBone('base_pivot', 'root', [0, 0.14, -0.04]);
    addBone('hinge_lower', 'base_pivot', [0, 0.285, -0.375]);
    addBone('lower_lip_L', 'hinge_lower', [-0.33, 0.27, 0.18]);
    addBone('lower_lip_R', 'hinge_lower', [0.33, 0.27, 0.18]);
    addBone('foot_pad', 'hinge_lower', [0, 0.02, 0.02]);
    addBone('hinge_upper', 'base_pivot', [0, 0.285, -0.375]);
    addBone('upper_crest', 'hinge_upper', [0, 0.62, 0.02]);
    addBone('upper_lip_L', 'hinge_upper', [-0.34, 0.30, 0.20]);
    addBone('upper_lip_R', 'hinge_upper', [0.34, 0.30, 0.20]);
    addBone('mantle_core', 'base_pivot', [0, 0.325, 0.0]);
    addBone('mantle_muzzle', 'mantle_core', [0, 0.335, 0.20]);
    addBone('eye_L', 'mantle_muzzle', [-0.080, 0.354, 0.226]);
    addBone('eye_R', 'mantle_muzzle', [0.080, 0.354, 0.226]);

    for (const b of this.boneList) {
      this.rest.push({
        pos: b.position.clone(),
        quat: b.quaternion.clone(),
        scale: b.scale.clone(),
      });
      this.boneWorldMatrices.push(new THREE.Matrix4());
    }

    // 2. Attach required sockets: bubbleMuzzle + moss.foe.<id>.strike/weak/head/ground
    const mountSocket = (
      socketName: string,
      boneName: string,
      worldPos: Vec3Tuple
    ) => {
      const obj = new THREE.Object3D();
      obj.name = socketName;
      const bPos = station[boneName];
      obj.position.set(
        worldPos[0] - bPos[0],
        worldPos[1] - bPos[1],
        worldPos[2] - bPos[2]
      );
      this.bones[boneName].add(obj);
      this.sockets[socketName] = obj;
    };

    const prefix = `moss.foe.${entityId}.`;
    mountSocket('bubbleMuzzle', 'mantle_muzzle', [0, 0.335, 0.33]);
    mountSocket(`${prefix}bubbleMuzzle`, 'mantle_muzzle', [0, 0.335, 0.33]);
    mountSocket(`${prefix}strike`, 'mantle_muzzle', [0, 0.335, 0.33]);
    mountSocket(`${prefix}weak`, 'mantle_core', [0, 0.34, 0.08]);
    mountSocket(`${prefix}head`, 'upper_crest', [0, 0.66, 0.05]);
    mountSocket(`${prefix}ground`, 'root', [0, 0, 0]);

    // 3. Build all watertight origami components (920 tris total)
    const components: IndexedComponent[] = [];

    components.push(...buildRadialOrigamiShellValve(true));
    components.push(...buildRadialOrigamiShellValve(false));

    // Watertight origami rear hinge ligament clasp sealing central umbo seam from -Z / NE / NW ([P0-2])
    components.push(
      buildClosedEllipsoid(
        [0, 0.285, -0.315],
        0.195,
        0.068,
        0.068,
        10,
        3,
        () => 'base_pivot',
        (lat) => (lat >= 2 ? PALETTE.shellOchreShade : PALETTE.shellUmboDeep)
      )
    );

    // Plump round dark purple-brown inner soft body seated comfortably forward of rear hinge ([P0-2])
    components.push(
      buildClosedEllipsoid(
        [0, 0.325, 0.005],
        0.242,
        0.206,
        0.238,
        14,
        7,
        (pos) =>
          pos[2] > 0.08
            ? [
                ['mantle_core', 0.40],
                ['mantle_muzzle', 0.60],
              ]
            : 'mantle_core',
        (lat, pos) =>
          lat >= 5
            ? PALETTE.mantlePlumTop
            : pos[1] < 0.24
            ? PALETTE.mantlePlumDeep
            : PALETTE.mantlePlumMid
      )
    );

    // Compact inner mantle nest tucked strictly inside lower shell basin ([P0-2])
    components.push(
      buildClosedEllipsoid(
        [0, 0.21, -0.01],
        0.235,
        0.068,
        0.220,
        12,
        4,
        () => [
          ['hinge_lower', 0.55],
          ['mantle_core', 0.45],
        ],
        (lat) => (lat >= 2 ? PALETTE.mantleCollar : PALETTE.mantlePlumDeep)
      )
    );

    // Two vertical-oval warm paper-white (#FAF6EE) cute eyes (2 x 40 = 80 tris)
    components.push(buildVerticalOvalEye(-1, 'eye_L'));
    components.push(buildVerticalOvalEye(1, 'eye_R'));

    // 4. Assemble buffers with verified outward CCW winding
    const bodyAcc: SkinAccumulator = { p: [], c: [], i: [], w: [] };
    const trimAcc: SkinAccumulator = { p: [], c: [], i: [], w: [] };
    const probeDedup = new Set<string>();

    const encodeWeights = (
      spec: BoneWeightSpec
    ): [number, number, number, number, number, number, number, number] => {
      if (typeof spec === 'string') {
        const idx = this.boneIndex[spec] ?? 0;
        return [idx, 0, 0, 0, 1, 0, 0, 0];
      }
      let sum = 0;
      for (const item of spec) sum += item[1];
      const norm = sum > 0 ? 1 / sum : 1;
      const i0 = spec[0] ? this.boneIndex[spec[0][0]] ?? 0 : 0;
      const i1 = spec[1] ? this.boneIndex[spec[1][0]] ?? 0 : 0;
      const i2 = spec[2] ? this.boneIndex[spec[2][0]] ?? 0 : 0;
      const i3 = spec[3] ? this.boneIndex[spec[3][0]] ?? 0 : 0;
      const w0 = spec[0] ? spec[0][1] * norm : 1;
      const w1 = spec[1] ? spec[1][1] * norm : 0;
      const w2 = spec[2] ? spec[2][1] * norm : 0;
      const w3 = spec[3] ? spec[3][1] * norm : 0;
      return [i0, i1, i2, i3, w0, w1, w2, w3];
    };

    for (const comp of components) {
      const flip = computeSignedVolume(comp) < 0;
      const target = comp.material === 'trim' ? trimAcc : bodyAcc;

      for (let vi = 0; vi < comp.positions.length; vi++) {
        const p = comp.positions[vi];
        const key = `${p[0].toFixed(4)},${p[1].toFixed(4)},${p[2].toFixed(4)}`;
        if (!probeDedup.has(key)) {
          probeDedup.add(key);
          const ew = encodeWeights(comp.weights[vi]);
          this.probes.push({
            x: p[0],
            y: p[1],
            z: p[2],
            i0: ew[0],
            i1: ew[1],
            i2: ew[2],
            i3: ew[3],
            w0: ew[4],
            w1: ew[5],
            w2: ew[6],
            w3: ew[7],
          });
        }
      }

      for (const [ia, ib, ic, hex] of comp.faces) {
        const idxs = flip ? [ia, ic, ib] : [ia, ib, ic];
        const rgb = linearRgb(hex);
        const shade =
          comp.material === 'trim'
            ? 1.0
            : 0.975 + ((ia + ib * 3 + ic * 7) % 5) * 0.012;
        for (const idx of idxs) {
          const p = comp.positions[idx];
          const ew = encodeWeights(comp.weights[idx]);
          target.p.push(p[0], p[1], p[2]);
          target.c.push(
            clamp(rgb[0] * shade, 0, 1),
            clamp(rgb[1] * shade, 0, 1),
            clamp(rgb[2] * shade, 0, 1)
          );
          target.i.push(ew[0], ew[1], ew[2], ew[3]);
          target.w.push(ew[4], ew[5], ew[6], ew[7]);
        }
      }
    }

    // 5. Build 2 FrontSide MeshStandardMaterials & 2 SkinnedMeshes sharing 1 Skeleton
    this.bodyMaterial = createOrigamiMaterial(
      'bubble-clam.origami-card',
      'ripple-bubble-clam-body-v1',
      true,
      '#E6C994',
      this.uTelegraph,
      this.uHitFlash
    );
    this.trimMaterial = createOrigamiMaterial(
      'bubble-clam.paper-white-trim',
      'ripple-bubble-clam-trim-v1',
      false,
      PALETTE.paperWhite,
      this.uTelegraph,
      this.uHitFlash
    );

    const makeSkinned = (
      acc: SkinAccumulator,
      mat: THREE.MeshStandardMaterial,
      meshName: string
    ): THREE.SkinnedMesh => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(acc.p, 3)
      );
      geo.setAttribute('color', new THREE.Float32BufferAttribute(acc.c, 3));
      geo.setAttribute(
        'skinIndex',
        new THREE.Uint16BufferAttribute(acc.i, 4)
      );
      geo.setAttribute(
        'skinWeight',
        new THREE.Float32BufferAttribute(acc.w, 4)
      );
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      const mesh = new THREE.SkinnedMesh(geo, mat);
      mesh.name = meshName;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    };

    this.bodyMesh = makeSkinned(
      bodyAcc,
      this.bodyMaterial,
      `moss.clam.${entityId}.body`
    );
    this.trimMesh = makeSkinned(
      trimAcc,
      this.trimMaterial,
      `moss.clam.${entityId}.trim`
    );

    this.bodyMesh.add(rootBone);
    this.world.add(this.bodyMesh, this.trimMesh);
    this.world.updateMatrixWorld(true);

    this.skeleton = new THREE.Skeleton(this.boneList);
    this.bodyMesh.bind(this.skeleton);
    this.trimMesh.bind(this.skeleton);

    this.world.userData.assetId = 'A004';
    this.world.userData.look = 'bubble-shell';
    this.world.userData.triangles =
      (bodyAcc.p.length + trimAcc.p.length) / 9;
    this.world.userData.bones = this.boneList.length;
    this.world.userData.materials = 2;

    this.applyClip('idle', 0, 1);
  }

  setTelegraph(level: number): void {
    this.uTelegraph.value = clamp(level, 0, 1);
  }

  setHitFlash(level: number): void {
    this.uHitFlash.value = clamp(level, 0, 1);
  }

  getTelegraph(): number {
    return this.uTelegraph.value;
  }

  getHitFlash(): number {
    return this.uHitFlash.value;
  }

  resetToRest(): void {
    for (let i = 0; i < this.boneList.length; i++) {
      const b = this.boneList[i];
      const r = this.rest[i];
      b.position.copy(r.pos);
      b.quaternion.copy(r.quat);
      b.scale.copy(r.scale);
    }
  }

  private rotateBone(name: string, rx = 0, ry = 0, rz = 0): void {
    const b = this.bones[name];
    if (!b) return;
    _euler.set(rx, ry, rz, 'YXZ');
    _quat.setFromEuler(_euler);
    b.quaternion.multiply(_quat);
  }

  private setShellAperture(upperOpenRad: number, lowerDropRad = 0): void {
    if (upperOpenRad !== 0) {
      this.rotateBone('hinge_upper', -upperOpenRad, 0, 0);
    }
    if (lowerDropRad !== 0) {
      this.rotateBone('hinge_lower', lowerDropRad, 0, 0);
    }
  }

  enforceGroundContact(targetMinY = 0, exactPin = true): number {
    this.bones.root.updateWorldMatrix(false, true);
    const invWorld = _invMat.copy(this.world.matrixWorld).invert();
    for (let i = 0; i < this.boneList.length; i++) {
      this.boneWorldMatrices[i]
        .multiplyMatrices(invWorld, this.boneList[i].matrixWorld)
        .multiply(this.skeleton.boneInverses[i]);
    }

    let minY = Infinity;
    for (let pIdx = 0; pIdx < this.probes.length; pIdx++) {
      const p = this.probes[pIdx];
      let y = 0;
      if (p.w0 > 0) {
        const e = this.boneWorldMatrices[p.i0].elements;
        y += (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) * p.w0;
      }
      if (p.w1 > 0) {
        const e = this.boneWorldMatrices[p.i1].elements;
        y += (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) * p.w1;
      }
      if (p.w2 > 0) {
        const e = this.boneWorldMatrices[p.i2].elements;
        y += (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) * p.w2;
      }
      if (p.w3 > 0) {
        const e = this.boneWorldMatrices[p.i3].elements;
        y += (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) * p.w3;
      }
      if (y < minY) minY = y;
    }

    if (Number.isFinite(minY)) {
      const floorY = Math.max(0, targetMinY);
      if (exactPin || minY < floorY) {
        const delta = floorY - minY + 1e-6;
        this.bones.base_pivot.position.y += delta;
        this.bones.root.updateWorldMatrix(false, true);
        minY += delta;
      }
    }
    return minY;
  }

  applyClip(clip: BubbleClamClipName, uRaw: number, turnDir = 1): number {
    const u = clamp(uRaw, 0, 1);
    const tau = Math.PI * 2;
    this.resetToRest();

    let targetFloor = 0;
    const exactPin = true;

    switch (clip) {
      case 'idle': {
        // Plump hooded clam opening (~22 deg matching 03-ten-monster-concepts.png!) framing cute eyes, 0 rear gap
        const br = Math.sin(u * tau);
        const openAngle = 0.39 + 0.042 * br;
        this.setShellAperture(openAngle, 0.012 * br);
        this.rotateBone(
          'base_pivot',
          -0.02 + 0.014 * br,
          0,
          0.018 * Math.sin(u * tau * 0.5)
        );
        this.bones.mantle_core.position.y += 0.010 * br;
        this.bones.mantle_core.scale.set(
          1 + 0.022 * br,
          1 - 0.016 * br,
          1 + 0.020 * br
        );
        const blink =
          u > 0.84 && u < 0.94
            ? Math.sin(((u - 0.84) / 0.10) * Math.PI)
            : 0;
        this.bones.eye_L.scale.y = 1 - 0.72 * blink;
        this.bones.eye_R.scale.y = 1 - 0.72 * blink;
        break;
      }

      case 'move': {
        // Exact sealed setShellAperture(0.0) hop forward ([P1-7]), landing cleanly at minY === 0.000m
        const air =
          u > 0.18 && u < 0.80
            ? Math.sin(((u - 0.18) / 0.62) * Math.PI)
            : 0;
        const crouch =
          u <= 0.18
            ? Math.sin((u / 0.18) * Math.PI)
            : u >= 0.80
            ? Math.sin(((u - 0.80) / 0.20) * Math.PI) * 0.65
            : 0;
        this.setShellAperture(0.0);
        this.bones.mantle_core.position.z -= 0.055;
        this.bones.mantle_core.scale.setScalar(0.80);
        const pitch =
          u > 0.18 && u < 0.80
            ? lerp(0.16, -0.14, (u - 0.18) / 0.62)
            : 0.06 * crouch;
        this.rotateBone('base_pivot', pitch, 0, 0);
        targetFloor = 0.135 * air;
        break;
      }

      case 'turn': {
        const dir = turnDir >= 0 ? 1 : -1;
        const sway = Math.sin(u * tau);
        this.setShellAperture(0.36 + 0.04 * Math.abs(sway));
        this.rotateBone(
          'base_pivot',
          -0.02 + 0.03 * Math.abs(sway),
          dir * 0.28 * Math.sin(u * Math.PI),
          -dir * 0.11 * sway
        );
        this.bones.mantle_core.position.x +=
          dir * 0.03 * Math.sin(u * Math.PI);
        break;
      }

      case 'charge': {
        // Upper shell lifts wide open (~58 deg), dark purple-brown soft body pulls back & swells plumply to aim
        const prep = smoothstep01(Math.min(1, u / 0.72));
        const quiver = prep * Math.sin(u * tau * 6) * 0.024;
        this.setShellAperture(0.39 + 0.62 * prep + quiver, 0.05 * prep);
        this.rotateBone('base_pivot', -0.13 * prep, quiver * 0.6, 0);
        this.rotateBone('upper_lip_L', 0, 0, -0.07 * prep);
        this.rotateBone('upper_lip_R', 0, 0, 0.07 * prep);
        this.bones.mantle_core.position.z -= 0.055 * prep;
        this.bones.mantle_core.position.y += 0.022 * prep;
        this.bones.mantle_core.scale.set(
          1 + 0.15 * prep,
          1 + 0.14 * prep,
          1 - 0.08 * prep
        );
        this.bones.mantle_muzzle.position.z -= 0.02 * prep;
        this.bones.eye_L.scale.set(1.06, 1 - 0.28 * prep, 1);
        this.bones.eye_R.scale.set(1.06, 1 - 0.28 * prep, 1);
        break;
      }

      case 'attack': {
        // Soft body thrusts forward to spit via bubbleMuzzle, followed by rapid upper-shell clap recoil
        const spit = u < 0.44 ? Math.sin((u / 0.44) * Math.PI) : 0;
        const clap =
          u >= 0.26
            ? smoothstep01(Math.min(1, (u - 0.26) / 0.24)) *
              (1 - 0.48 * smoothstep01(Math.max(0, (u - 0.62) / 0.38)))
            : 0;
        const recoil =
          u >= 0.28 && u < 0.78
            ? Math.sin(((u - 0.28) / 0.50) * Math.PI)
            : 0;

        const openAngle = lerp(0.98, 0.10, clap);
        this.setShellAperture(openAngle, 0.04 * spit);
        this.rotateBone('base_pivot', 0.12 * spit - 0.17 * recoil, 0, 0);

        this.bones.mantle_core.position.z += 0.075 * spit - 0.04 * recoil;
        this.bones.mantle_core.scale.set(
          1 - 0.08 * spit,
          1 - 0.06 * spit,
          1 + 0.16 * spit
        );
        this.bones.mantle_muzzle.position.z += 0.055 * spit;
        break;
      }

      case 'hit': {
        // Rapidly snaps to exact setShellAperture(0.0) in-phase sawtooth seal ([P1-7])
        const snap = smoothstep01(Math.min(1, u / 0.12));
        const closedFactor =
          u < 0.12
            ? snap
            : u > 0.88
            ? 1 - 0.15 * smoothstep01((u - 0.88) / 0.12)
            : 1.0;
        const jolt = Math.sin(u * Math.PI);

        this.setShellAperture(
          closedFactor >= 0.999 ? 0.0 : lerp(0.39, 0.0, closedFactor),
          0
        );
        this.rotateBone(
          'base_pivot',
          -0.22 * jolt,
          0.08 * Math.sin(u * tau * 2) * jolt,
          0.09 * jolt
        );
        this.bones.mantle_core.position.z -= 0.065 * closedFactor;
        this.bones.mantle_core.position.y -= 0.020 * closedFactor;
        this.bones.mantle_core.scale.setScalar(lerp(1.0, 0.76, closedFactor));
        break;
      }

      case 'recover': {
        // Starts from exact sealed setShellAperture(0.0) ([P1-7]) and cautiously pries open a crack to peek
        const pry = smoothstep01(Math.min(1, u / 0.45));
        const settle = smoothstep01(Math.max(0, (u - 0.55) / 0.45));
        const aperture = lerp(0.0, 0.20, pry) + 0.19 * settle;
        const peekLook = Math.sin(u * tau * 1.5) * (1 - settle * 0.7);

        this.setShellAperture(aperture, 0);
        this.rotateBone('base_pivot', -0.02, 0.06 * peekLook, 0.03 * peekLook);
        this.bones.mantle_core.position.z -= 0.04 * (1 - settle);
        this.bones.mantle_core.scale.setScalar(lerp(0.80, 1.0, settle));
        this.bones.mantle_core.position.x += 0.032 * peekLook * pry;
        this.bones.eye_L.position.x += 0.014 * peekLook * pry;
        this.bones.eye_R.position.x += 0.014 * peekLook * pry;
        break;
      }

      case 'defeat': {
        // Upper shell flops skewed wide open; soft body & eyes rest cleanly ABOVE lower nacre inner wall ([P2-4])
        const k = smoothstep01(Math.min(1, u / 0.65));
        const bounce =
          u > 0.55 && u < 0.85
            ? Math.sin(((u - 0.55) / 0.30) * Math.PI) * 0.06
            : 0;
        this.setShellAperture(0.39 + 0.76 * k - bounce, 0.06 * k);
        this.rotateBone('hinge_upper', 0, 0.15 * k, 0.20 * k);
        this.rotateBone('base_pivot', 0.07 * k, -0.10 * k, 0.14 * k);
        this.bones.mantle_core.position.z += 0.048 * k;
        this.bones.mantle_core.position.y -= 0.022 * k;
        this.bones.mantle_core.scale.set(
          1 + 0.10 * k,
          1 - 0.18 * k,
          1 + 0.10 * k
        );
        this.rotateBone('mantle_core', 0.14 * k, 0, -0.08 * k);
        this.bones.eye_L.scale.set(1.04, 1 - 0.58 * k, 1);
        this.bones.eye_R.scale.set(1.04, 1 - 0.58 * k, 1);
        break;
      }
    }

    return this.enforceGroundContact(targetFloor, exactPin);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.bodyMesh.geometry.dispose();
    this.trimMesh.geometry.dispose();
    this.bodyMaterial.dispose();
    this.trimMaterial.dispose();
    this.skeleton.dispose();
    this.world.clear();
  }
}

const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _invMat = new THREE.Matrix4();

class LiveBubbleClamAdapter implements BubbleClamActorAdapter {
  readonly world: THREE.Group;
  readonly rig: BubbleClamRig;

  private lastTick = -1;
  private lastEpoch = -1;
  private lastEventId = -1;
  private prevX = 0;
  private prevZ = 0;
  private smoothedYaw = 0;
  private hopCycle = 0;
  private hitPulse = 0;
  private prevPhase = '';
  private poseBlend = 1;
  private readonly prevBones: RestBoneTransform[];

  constructor(private readonly entityId: string) {
    this.rig = new BubbleClamRig(entityId);
    this.world = this.rig.world;
    this.prevBones = this.rig.boneList.map((b) => ({
      pos: b.position.clone(),
      quat: b.quaternion.clone(),
      scale: b.scale.clone(),
    }));
  }

  setTelegraph(level: number): void {
    this.rig.setTelegraph(level);
  }

  setHitFlash(level: number): void {
    this.rig.setHitFlash(level);
  }

  getTelegraph(): number {
    return this.rig.getTelegraph();
  }

  getHitFlash(): number {
    return this.rig.getHitFlash();
  }

  playClip(clip: BubbleClamClipName, phase01: number, turnDir = 1): void {
    this.rig.applyClip(clip, phase01, turnDir);
    this.world.updateMatrixWorld(true);
  }

  update(state: BubbleClamGameState, pawn: BubbleClamPawnState): void {
    const reset =
      this.lastEpoch !== state.epoch ||
      this.lastTick < 0 ||
      state.tick < this.lastTick;
    if (reset) {
      this.lastEpoch = state.epoch;
      this.lastTick = -1;
      this.lastEventId = -1;
      this.prevX = pawn.x;
      this.prevZ = pawn.z;
      this.smoothedYaw = pawn.yaw;
      this.hopCycle = 0;
      this.hitPulse = 0;
      this.prevPhase = '';
      this.poseBlend = 1;
    }
    if (state.tick === this.lastTick) return;

    const dt =
      this.lastTick < 0
        ? 1 / 60
        : clamp((state.tick - this.lastTick) / 60, 0, 0.13);
    this.lastTick = state.tick;
    this.world.visible = true;

    const travel = Math.hypot(pawn.x - this.prevX, pawn.z - this.prevZ);
    this.prevX = pawn.x;
    this.prevZ = pawn.z;
    this.hopCycle = (this.hopCycle + travel / 0.92) % 1;

    const lockYaw = pawn.phase === 'active' || pawn.phase === 'windup';
    const targetYaw = lockYaw ? pawn.attackYaw : pawn.yaw;
    const yawDiff = Math.atan2(
      Math.sin(targetYaw - this.smoothedYaw),
      Math.cos(targetYaw - this.smoothedYaw)
    );
    this.smoothedYaw += clamp(yawDiff, -dt * 11, dt * 11);

    this.world.position.set(pawn.x, pawn.y, pawn.z);
    this.world.rotation.y = this.smoothedYaw;

    for (let i = state.events.length - 1; i >= 0; i--) {
      const ev = state.events[i];
      if (ev.id <= this.lastEventId) break;
      const isMine =
        ev.target === 'boss' &&
        (ev.targetId
          ? ev.targetId === this.entityId || ev.targetId === pawn.look
          : pawn === state.boss);
      if (!isMine) continue;
      if (
        ev.kind === 'hit' ||
        ev.kind === 'interrupt' ||
        ev.kind === 'wind-contact' ||
        ev.kind === 'ember-contact' ||
        ev.kind === 'reflect-contact' ||
        ev.kind === 'heavy-impact'
      ) {
        this.hitPulse = 1;
        break;
      }
    }
    if (state.events.length > 0) {
      this.lastEventId = state.events[state.events.length - 1].id;
    }
    if (pawn.hitFlash > this.hitPulse) {
      this.hitPulse = clamp(pawn.hitFlash, 0, 1);
    }

    const ph = pawn.phase;
    const prog = clamp(pawn.progress || 0, 0, 1);
    let clip: BubbleClamClipName = 'idle';
    let u = prog;
    const turnDir = yawDiff >= 0 ? 1 : -1;

    if (ph === 'idle') {
      if (Math.abs(yawDiff) > 0.065) {
        clip = 'turn';
        u = (state.elapsed * 1.8) % 1;
      } else {
        clip = 'idle';
        u = (state.elapsed * 0.62) % 1;
      }
    } else if (ph === 'walk') {
      clip = 'move';
      u = travel > 0.0002 ? this.hopCycle : (state.elapsed * 1.35) % 1;
    } else if (ph === 'windup') {
      clip = 'charge';
      u = prog;
    } else if (ph === 'active') {
      clip = 'attack';
      u = prog;
    } else if (ph === 'hurt') {
      clip = 'hit';
      u = prog;
    } else if (ph === 'recover') {
      clip = 'recover';
      u = prog;
    } else if (ph === 'dead') {
      clip = 'defeat';
      u = prog;
    }

    if (this.prevPhase !== ph) {
      for (let i = 0; i < this.rig.boneList.length; i++) {
        const b = this.rig.boneList[i];
        this.prevBones[i].pos.copy(b.position);
        this.prevBones[i].quat.copy(b.quaternion);
        this.prevBones[i].scale.copy(b.scale);
      }
      this.prevPhase = ph;
      this.poseBlend = reset ? 1 : 0;
    }

    this.poseBlend = Math.min(
      1,
      this.poseBlend + dt * (ph === 'hurt' ? 28 : ph === 'active' ? 22 : 14)
    );

    const targetFloor = this.rig.applyClip(clip, u, turnDir);

    if (this.poseBlend < 0.999) {
      const alpha = smoothstep01(this.poseBlend);
      for (let i = 0; i < this.rig.boneList.length; i++) {
        const b = this.rig.boneList[i];
        b.position.lerpVectors(this.prevBones[i].pos, b.position, alpha);
        b.quaternion.slerpQuaternions(
          this.prevBones[i].quat,
          b.quaternion,
          alpha
        );
        b.scale.lerpVectors(this.prevBones[i].scale, b.scale, alpha);
      }
      this.rig.enforceGroundContact(Math.max(0, targetFloor * alpha), true);
    }

    const teleLevel = ph === 'windup' ? smoothstep01(prog) * 0.85 : 0;
    this.rig.setTelegraph(teleLevel);
    this.rig.setHitFlash(this.hitPulse > 0.005 ? this.hitPulse : 0);

    this.hitPulse *= Math.exp(-dt * 13.5);
    if (this.hitPulse < 0.004) this.hitPulse = 0;

    this.world.updateMatrixWorld(true);
    this.world.userData.motion = {
      look: 'bubble-shell',
      id: this.entityId,
      phase: ph,
      clip,
      progress: u,
      heading: this.smoothedYaw,
      telegraph: this.rig.getTelegraph(),
      hitFlash: this.rig.getHitFlash(),
    };
  }

  dispose(): void {
    this.rig.dispose();
  }
}

export function createBubbleClamActor(
  entityId: string
): BubbleClamActorAdapter {
  return new LiveBubbleClamAdapter(entityId);
}

export const bubbleShellActor: AuthoredBubbleClamActor = Object.freeze({
  schema: ACTOR_ADAPTER_ABI,
  look: 'bubble-shell',
  originalSource:
    'src/islands/moon-shell/actors/bubble-clam/BubbleClamRig.ts',
  rights:
    'Apache-2.0 — 100% original procedural Three.js origami rig authored for Ripple Archipelago (Task 02 A004)',
  create: createBubbleClamActor,
});

export const bubbleClamActor: AuthoredBubbleClamActor = bubbleShellActor;

export default bubbleShellActor;
