import * as THREE from 'three';

export const ACTOR_ADAPTER_ABI = 'ripple.actor/v1' as const;

export type MossRollerClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export const MOSS_ROLLER_CLIPS: readonly MossRollerClipName[] = [
  'idle',
  'move',
  'turn',
  'charge',
  'attack',
  'hit',
  'recover',
  'defeat',
] as const;

export interface MossRollerFeedbackEvent {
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

export interface MossRollerPawnState {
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

export interface MossRollerGameState {
  readonly tick: number;
  readonly elapsed: number;
  readonly epoch: number;
  readonly mode: string;
  readonly playing: boolean;
  readonly paused: boolean;
  readonly boss: MossRollerPawnState | null;
  readonly adds?: readonly MossRollerPawnState[];
  readonly events: readonly MossRollerFeedbackEvent[];
}

export interface MossRollerActorAdapter {
  readonly world: THREE.Group;
  readonly rig: MossRollerRig;
  update(state: MossRollerGameState, pawn: MossRollerPawnState): void;
  setTelegraph(level: number): void;
  setHitFlash(level: number): void;
  getTelegraph(): number;
  getHitFlash(): number;
  playClip(clip: MossRollerClipName, phase01: number, turnDir?: number): void;
  dispose(): void;
}

export interface AuthoredMossRollerActor {
  readonly schema: typeof ACTOR_ADAPTER_ABI;
  readonly look: 'moss-roller';
  readonly originalSource: string;
  readonly rights: string;
  readonly create: (entityId: string) => MossRollerActorAdapter;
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

// Calibrated core moss greens ([P1-4]) so recessed visor renders in soft deep moss green (#3D5438-#494E34)
const PALETTE = {
  coreDeep: '#445C3C',
  coreMid: '#58744D',
  coreVisor: '#4F6A46',
  coreCrown: '#627F54',
  crownSun: '#ACBF60',
  crownShade: '#90A64C',
  crownUnder: '#6D823A',
  upperSun: '#9EB455',
  upperShade: '#819744',
  upperUnder: '#617634',
  midSun: '#8BA24A',
  midShade: '#6E853B',
  midUnder: '#54682E',
  lowerSun: '#799041',
  lowerShade: '#5E7434',
  lowerUnder: '#485B28',
  skirtSun: '#667D38',
  skirtShade: '#50642D',
  skirtUnder: '#3E4F23',
  footTop: '#6B823B',
  footSide: '#55692F',
  footSole: '#425325',
  paperWhite: '#FAF6EE',
} as const;

const clamp = (v: number, lo = 0, hi = 1): number =>
  v < lo ? lo : v > hi ? hi : v;
const smoothstep01 = (v: number): number => {
  const x = clamp(v, 0, 1);
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const add3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
const scale3 = (a: Vec3Tuple, s: number): Vec3Tuple => [
  a[0] * s,
  a[1] * s,
  a[2] * s,
];
const cross3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot3 = (a: Vec3Tuple, b: Vec3Tuple): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm3 = (a: Vec3Tuple): Vec3Tuple => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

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
    roughness: 0.92,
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

function buildClosedEllipsoid(
  center: Vec3Tuple,
  rx: number,
  ry: number,
  rz: number,
  nLon: number,
  nLat: number,
  weightFn: (yNorm: number, pos: Vec3Tuple) => BoneWeightSpec,
  colorFn: (latIdx: number, lonIdx: number, pos: Vec3Tuple) => string
): IndexedComponent {
  const positions: Vec3Tuple[] = [];
  const weights: BoneWeightSpec[] = [];
  const faces: [number, number, number, string][] = [];

  const south: Vec3Tuple = [center[0], center[1] - ry, center[2]];
  positions.push(south);
  weights.push(weightFn(-1, south));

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
      weights.push(weightFn(sinP, p));
    }
  }

  const north: Vec3Tuple = [center[0], center[1] + ry, center[2]];
  const northIdx = positions.length;
  positions.push(north);
  weights.push(weightFn(1, north));

  const ringIdx = (j: number, i: number) => 1 + (j - 1) * nLon + (i % nLon);

  for (let i = 0; i < nLon; i++) {
    const a = ringIdx(1, i);
    const b = ringIdx(1, i + 1);
    faces.push([0, b, a, colorFn(0, i, positions[a])]);
  }
  for (let j = 1; j < nLat - 1; j++) {
    for (let i = 0; i < nLon; i++) {
      const a = ringIdx(j, i);
      const b = ringIdx(j, i + 1);
      const c = ringIdx(j + 1, i + 1);
      const d = ringIdx(j + 1, i);
      faces.push([a, b, c, colorFn(j, i, positions[a])]);
      faces.push([a, c, d, colorFn(j, i, positions[d])]);
    }
  }
  for (let i = 0; i < nLon; i++) {
    const a = ringIdx(nLat - 1, i);
    const b = ringIdx(nLat - 1, i + 1);
    faces.push([a, b, northIdx, colorFn(nLat - 1, i, positions[a])]);
  }

  return { positions, weights, faces, material: 'body' };
}

function buildOrigamiScaleLeaf(opts: {
  root: Vec3Tuple;
  forward: Vec3Tuple;
  outward: Vec3Tuple;
  length: number;
  halfWidth: number;
  ridgeLift: number;
  thickness: number;
  bone: BoneWeightSpec;
  rootBone?: BoneWeightSpec;
  colLeft: string;
  colRight: string;
  colUnder: string;
  material?: 'body' | 'trim';
}): IndexedComponent {
  const fwd = norm3(opts.forward);
  let side = cross3(opts.outward, fwd);
  if (Math.hypot(side[0], side[1], side[2]) < 1e-5) {
    side = cross3([0, 1, 0], fwd);
  }
  side = norm3(side);
  const out = norm3(cross3(fwd, side));

  const pt = (f: number, s: number, o: number): Vec3Tuple =>
    add3(
      opts.root,
      add3(add3(scale3(fwd, f), scale3(side, s)), scale3(out, o))
    );

  const L = opts.length;
  const W = opts.halfWidth;
  const R = opts.ridgeLift;
  const T = opts.thickness;
  const rootW = opts.rootBone ?? opts.bone;

  const p0 = pt(-0.02, 0.0, R * 0.22);
  const p1 = pt(L * 0.14, -W * 0.78, -0.010);
  const p2 = pt(L * 0.52, -W, R * 0.04);
  const p3 = pt(L, 0.0, R * 0.12);
  const p4 = pt(L * 0.52, W, R * 0.04);
  const p5 = pt(L * 0.14, W * 0.78, -0.010);
  const cOut = pt(L * 0.45, 0.0, R);
  const cIn = pt(L * 0.42, 0.0, -T);

  const positions: Vec3Tuple[] = [p0, p1, p2, p3, p4, p5, cOut, cIn];
  const weights: BoneWeightSpec[] = [
    rootW,
    rootW,
    opts.bone,
    opts.bone,
    opts.bone,
    rootW,
    opts.bone,
    opts.bone,
  ];

  const faces: [number, number, number, string][] = [
    [6, 0, 1, opts.colLeft],
    [6, 1, 2, opts.colLeft],
    [6, 2, 3, opts.colLeft],
    [6, 3, 4, opts.colRight],
    [6, 4, 5, opts.colRight],
    [6, 5, 0, opts.colRight],
    [7, 1, 0, opts.colUnder],
    [7, 2, 1, opts.colUnder],
    [7, 3, 2, opts.colUnder],
    [7, 4, 3, opts.colUnder],
    [7, 5, 4, opts.colUnder],
    [7, 0, 5, opts.colUnder],
  ];

  return {
    positions,
    weights,
    faces,
    material: opts.material ?? 'body',
  };
}

function buildAlmondEye(
  sideSign: -1 | 1,
  bone: BoneWeightSpec
): IndexedComponent {
  // Centered safely inside the deep-moss visor slit with generous clearance from upper brow leaves ([P1-6])
  const cx = sideSign * 0.094;
  const cy = 0.436;
  const cz = 0.354;
  const tilt = -sideSign * 0.33;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);

  const rx = 0.052;
  const ryUpper = 0.021;
  const ryLower = 0.034;

  const ringCount = 7;
  const frontRing: Vec3Tuple[] = [];
  const backRing: Vec3Tuple[] = [];

  for (let k = 0; k < ringCount; k++) {
    const a = (k * Math.PI * 2) / ringCount;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lx = rx * ca;
    const ly =
      (sa >= 0 ? ryUpper : ryLower) * sa * (0.86 + 0.14 * Math.abs(sa));
    const wx = cx + lx * cosT - ly * sinT;
    const wy = cy + lx * sinT + ly * cosT;
    const wzFront = cz + 0.017 - lx * lx * 1.1;
    const wzBack = cz - 0.016 - lx * lx * 1.1;
    frontRing.push([wx, wy, wzFront]);
    backRing.push([wx * 0.97, wy, wzBack]);
  }

  const frontCenter: Vec3Tuple = [cx, cy - 0.001, cz + 0.022];
  const backCenter: Vec3Tuple = [cx * 0.97, cy - 0.001, cz - 0.02];

  const positions: Vec3Tuple[] = [
    ...frontRing,
    ...backRing,
    frontCenter,
    backCenter,
  ];
  const weights: BoneWeightSpec[] = positions.map(() => bone);
  const fCenterIdx = ringCount * 2;
  const bCenterIdx = ringCount * 2 + 1;

  const faces: [number, number, number, string][] = [];
  for (let k = 0; k < ringCount; k++) {
    const kn = (k + 1) % ringCount;
    faces.push([fCenterIdx, k, kn, PALETTE.paperWhite]);
    faces.push([k, ringCount + k, ringCount + kn, PALETTE.paperWhite]);
    faces.push([k, ringCount + kn, kn, PALETTE.paperWhite]);
    faces.push([bCenterIdx, ringCount + kn, ringCount + k, PALETTE.paperWhite]);
  }

  return { positions, weights, faces, material: 'trim' };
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

export class MossRollerRig {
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
    this.world.name = `moss.actor.moss-roller.${entityId}`;

    // 1. Construct 15 articulated bones (within 8-18 budget)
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
    addBone('pelvis_lift', 'root', [0, 0.445, 0]);
    addBone('roll_spinner', 'pelvis_lift', [0, 0.445, 0]);
    addBone('core_body', 'roll_spinner', [0, 0.445, 0]);
    addBone('eye_brow', 'core_body', [0, 0.436, 0.35]);
    addBone('crown_leaves', 'roll_spinner', [0, 0.78, 0]);
    addBone('petal_front_upper', 'roll_spinner', [0, 0.64, 0.27]);
    addBone('petal_front_lower', 'roll_spinner', [0, 0.28, 0.28]);
    addBone('petal_left_upper', 'roll_spinner', [-0.31, 0.55, 0.01]);
    addBone('petal_right_upper', 'roll_spinner', [0.31, 0.55, 0.01]);
    addBone('petal_left_lower', 'roll_spinner', [-0.29, 0.30, -0.01]);
    addBone('petal_right_lower', 'roll_spinner', [0.29, 0.30, -0.01]);
    addBone('petal_back', 'roll_spinner', [0, 0.445, -0.32]);
    // foot_L and foot_R drive the curved bottom-skirt support moss leaves ([P2-3])
    addBone('foot_L', 'pelvis_lift', [-0.12, 0.05, 0.04]);
    addBone('foot_R', 'pelvis_lift', [0.12, 0.05, 0.04]);

    for (const b of this.boneList) {
      this.rest.push({
        pos: b.position.clone(),
        quat: b.quaternion.clone(),
        scale: b.scale.clone(),
      });
      this.boneWorldMatrices.push(new THREE.Matrix4());
    }

    // 2. Attach contract sockets for verifyActor & gameplayFX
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
    mountSocket(`${prefix}strike`, 'roll_spinner', [0, 0.44, 0.44]);
    mountSocket(`${prefix}weak`, 'core_body', [0, 0.445, 0.14]);
    mountSocket(`${prefix}head`, 'crown_leaves', [0, 0.86, 0.02]);
    mountSocket(`${prefix}ground`, 'root', [0, 0, 0]);

    // 3. Build all watertight origami components
    const components: IndexedComponent[] = [];

    // 3a. Soft deep-moss spherical core ([P1-4], 12x6 = 120 tris)
    components.push(
      buildClosedEllipsoid(
        [0, 0.445, 0],
        0.356,
        0.348,
        0.356,
        12,
        6,
        () => 'core_body',
        (_lat, _lon, pos) => {
          if (pos[2] > 0.16 && pos[1] > 0.32 && pos[1] < 0.60) {
            return PALETTE.coreVisor;
          }
          return pos[1] > 0.56
            ? PALETTE.coreCrown
            : pos[1] < 0.28
            ? PALETTE.coreDeep
            : PALETTE.coreMid;
        }
      )
    );

    // 3b. Two inward-tilted warm-white (#FAF6EE) almond eyes (2x28 = 56 tris)
    components.push(buildAlmondEye(-1, 'eye_brow'));
    components.push(buildAlmondEye(1, 'eye_brow'));

    // 3c. Densely shingled spherical origami moss leaf scales
    const center: Vec3Tuple = [0, 0.445, 0];
    const addRingLeaf = (
      azDeg: number,
      elDeg: number,
      radius: number,
      tiltOutDeg: number,
      length: number,
      halfWidth: number,
      bone: string,
      colLeft: string,
      colRight: string,
      colUnder: string,
      pointDown = true,
      yawSweepDeg = 0,
      material: 'body' | 'trim' = 'body',
      rootWeightBlend = true
    ) => {
      const az = (azDeg * Math.PI) / 180;
      const el = (elDeg * Math.PI) / 180;
      const dir: Vec3Tuple = [
        Math.cos(el) * Math.sin(az),
        Math.sin(el),
        Math.cos(el) * Math.cos(az),
      ];
      const root = add3(center, scale3(dir, radius));

      const meridianDown: Vec3Tuple = [
        Math.sin(el) * Math.sin(az),
        -Math.cos(el),
        Math.sin(el) * Math.cos(az),
      ];
      const latSide: Vec3Tuple = [Math.cos(az), 0, -Math.sin(az)];
      const baseTang = pointDown ? meridianDown : scale3(meridianDown, -1);
      const sweep = (yawSweepDeg * Math.PI) / 180;
      const sweptTang = norm3(
        add3(scale3(baseTang, Math.cos(sweep)), scale3(latSide, Math.sin(sweep)))
      );
      const tiltOut = (tiltOutDeg * Math.PI) / 180;
      const forward = norm3(
        add3(scale3(sweptTang, Math.cos(tiltOut)), scale3(dir, Math.sin(tiltOut)))
      );

      components.push(
        buildOrigamiScaleLeaf({
          root,
          forward,
          outward: dir,
          length,
          halfWidth,
          ridgeLift: 0.032,
          thickness: 0.022,
          bone,
          rootBone: rootWeightBlend
            ? [
                [bone, 0.84],
                ['core_body', 0.16],
              ]
            : bone,
          colLeft,
          colRight,
          colUnder,
          material,
        })
      );
    };

    const pickLateralBone = (azDeg: number, upper: boolean): string => {
      const a = ((azDeg + 540) % 360) - 180;
      if (Math.abs(a) > 122) return 'petal_back';
      if (a < 0) return upper ? 'petal_left_upper' : 'petal_left_lower';
      return upper ? 'petal_right_upper' : 'petal_right_lower';
    };

    // Tier 0 ([P1-5]): 6 downward-cupping crown leaves sunk into core (el=76, r=0.344, tiltOut=-21)
    for (let k = 0; k < 6; k++) {
      const az = k * 60 + 30;
      addRingLeaf(
        az,
        76,
        0.344,
        -21,
        0.175,
        0.138,
        'crown_leaves',
        PALETTE.crownSun,
        PALETTE.crownShade,
        PALETTE.crownUnder,
        true
      );
    }

    // Tier 1: Upper dome shingle ring hugging down onto Tier 2 (7 wide leaves)
    for (let k = 0; k < 7; k++) {
      const az = (k * 360) / 7;
      addRingLeaf(
        az,
        56,
        0.354,
        -7,
        0.255,
        0.164,
        'crown_leaves',
        PALETTE.crownSun,
        PALETTE.crownShade,
        PALETTE.crownUnder,
        true
      );
    }

    // Tier 2 ([P1-4]): Wide mid-upper shingle ring (9 leaves, halfWidth 0.168..0.172 sealing all upper-flank seams)
    for (let k = 0; k < 9; k++) {
      const az = k * 40 + 20;
      const relAz = Math.abs(((az + 180) % 360) - 180);
      const isFront = relAz < 42;
      addRingLeaf(
        az,
        isFront ? 42 : 36,
        0.366,
        isFront ? 4 : 6,
        isFront ? 0.235 : 0.285,
        isFront ? 0.156 : 0.172,
        isFront ? 'petal_front_upper' : 'crown_leaves',
        PALETTE.upperSun,
        PALETTE.upperShade,
        PALETTE.upperUnder,
        true,
        isFront ? (az < 180 ? 24 : -24) : 0
      );
    }

    // Tier 3 ([P1-4] & [P1-6]): Signature brow chevron hood + wide upper-equatorial ring (12 leaves + 2 outer fold tabs)
    addRingLeaf(
      -26,
      28,
      0.376,
      8,
      0.225,
      0.136,
      'petal_front_upper',
      PALETTE.upperSun,
      PALETTE.upperShade,
      PALETTE.upperUnder,
      true,
      -44
    );
    addRingLeaf(
      26,
      28,
      0.376,
      8,
      0.225,
      0.136,
      'petal_front_upper',
      PALETTE.upperShade,
      PALETTE.upperSun,
      PALETTE.upperUnder,
      true,
      44
    );
    addRingLeaf(
      0,
      47,
      0.380,
      6,
      0.235,
      0.148,
      'petal_front_upper',
      PALETTE.crownSun,
      PALETTE.upperShade,
      PALETTE.upperUnder,
      true,
      0
    );
    // Subtle #FAF6EE paper-white inner fold edge accent at outer cheek/brow corners (well clear of eyes!)
    addRingLeaf(
      -44,
      22,
      0.364,
      8,
      0.13,
      0.052,
      'petal_front_upper',
      PALETTE.paperWhite,
      PALETTE.paperWhite,
      PALETTE.paperWhite,
      true,
      -36,
      'trim'
    );
    addRingLeaf(
      44,
      22,
      0.364,
      8,
      0.13,
      0.052,
      'petal_front_upper',
      PALETTE.paperWhite,
      PALETTE.paperWhite,
      PALETTE.paperWhite,
      true,
      36,
      'trim'
    );

    const tier3Angles = [-56, -86, -116, -148, 180, 148, 116, 86, 56];
    for (const az of tier3Angles) {
      addRingLeaf(
        az,
        16,
        0.372,
        10,
        0.295,
        0.175,
        pickLateralBone(az, true),
        PALETTE.upperSun,
        PALETTE.upperShade,
        PALETTE.upperUnder,
        true
      );
    }

    // Tier 4 ([P1-4]): Extra-wide equatorial flank & back scales (10 leaves, halfWidth 0.175 sealing side/rear completely!)
    const tier4Angles = [-47, -75, -104, -134, -164, 164, 134, 104, 75, 47];
    for (const az of tier4Angles) {
      addRingLeaf(
        az,
        -3,
        0.374,
        12,
        0.295,
        0.175,
        pickLateralBone(az, Math.abs(az) < 95),
        PALETTE.midSun,
        PALETTE.midShade,
        PALETTE.midUnder,
        true
      );
    }

    // Tier 5: Lower-visor chin shingle & belly ring (11 wide leaves)
    addRingLeaf(
      0,
      -15,
      0.378,
      10,
      0.27,
      0.158,
      'petal_front_lower',
      PALETTE.midSun,
      PALETTE.lowerShade,
      PALETTE.lowerUnder,
      true,
      0
    );
    addRingLeaf(
      -27,
      -13,
      0.375,
      11,
      0.27,
      0.155,
      'petal_front_lower',
      PALETTE.midSun,
      PALETTE.lowerShade,
      PALETTE.lowerUnder,
      true,
      -10
    );
    addRingLeaf(
      27,
      -13,
      0.375,
      11,
      0.27,
      0.155,
      'petal_front_lower',
      PALETTE.lowerShade,
      PALETTE.midSun,
      PALETTE.lowerUnder,
      true,
      10
    );
    const tier5Angles = [-58, -90, -124, -158, 158, 124, 90, 58];
    for (const az of tier5Angles) {
      addRingLeaf(
        az,
        -23,
        0.370,
        11,
        0.275,
        0.170,
        pickLateralBone(az, false),
        PALETTE.lowerSun,
        PALETTE.lowerShade,
        PALETTE.lowerUnder,
        true
      );
    }

    // Tier 6: Lower-hemisphere skirt ring (10 leaves cupping down toward bottom contour)
    for (let k = 0; k < 10; k++) {
      const az = k * 36;
      const relAz = Math.abs(((az + 180) % 360) - 180);
      const bName =
        relAz < 48 ? 'petal_front_lower' : pickLateralBone(az, false);
      addRingLeaf(
        az,
        relAz < 48 ? -36 : -45,
        0.360,
        5,
        0.225,
        0.152,
        bName,
        PALETTE.skirtSun,
        PALETTE.skirtShade,
        PALETTE.skirtUnder,
        true
      );
    }

        // Tier 7: 6-leaf south-pole cap on roll_spinner sealing bottom pole during 360-deg rolling ([P1-4])
    for (let k = 0; k < 6; k++) {
      const az = k * 60 + 30;
      const relAz = Math.abs(((az + 180) % 360) - 180);
      addRingLeaf(
        az,
        -73,
        0.344,
        -20,
        0.175,
        0.142,
        relAz < 90 ? 'petal_front_lower' : 'petal_back',
        PALETTE.skirtSun,
        PALETTE.skirtShade,
        PALETTE.skirtUnder,
        true
      );
    }

    // 3d ([P2-3]): Curved bottom-skirt support moss leaves bound to foot_L & foot_R (4 x 12 = 48 tris)
    // Replaces blocky nub feet with sphere-hugging curved moss skirt leaves touching y = 0.000m,
    // delivering a pure round leafy moss-ball silhouette matching 03-ten-monster-concepts.png #2!
    for (const [sign, bName] of [
      [-1, 'foot_L'],
      [1, 'foot_R'],
    ] as const) {
      addRingLeaf(
        sign * 34,
        -60,
        0.352,
        -16,
        0.215,
        0.148,
        bName,
        sign < 0 ? PALETTE.skirtSun : PALETTE.skirtShade,
        sign < 0 ? PALETTE.skirtShade : PALETTE.skirtSun,
        PALETTE.skirtUnder,
        true,
        sign * 8,
        'body',
        false
      );
      addRingLeaf(
        sign * 118,
        -62,
        0.350,
        -17,
        0.210,
        0.148,
        bName,
        PALETTE.skirtShade,
        PALETTE.footSide,
        PALETTE.footSole,
        true,
        0,
        'body',
        false
      );
    }

    // 4. Assemble buffers with verified outward CCW winding (signedVolume > 0 per component)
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
            : 0.97 + ((ia + ib * 3 + ic * 5) % 5) * 0.014;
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
      'moss-roller.origami-card',
      'ripple-moss-roller-body-v1',
      true,
      '#788E42',
      this.uTelegraph,
      this.uHitFlash
    );
    this.trimMaterial = createOrigamiMaterial(
      'moss-roller.paper-white-trim',
      'ripple-moss-roller-trim-v1',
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
      `moss.roller.${entityId}.body`
    );
    this.trimMesh = makeSkinned(
      trimAcc,
      this.trimMaterial,
      `moss.roller.${entityId}.trim`
    );

    this.bodyMesh.add(rootBone);
    this.world.add(this.bodyMesh, this.trimMesh);
    this.world.updateMatrixWorld(true);

    this.skeleton = new THREE.Skeleton(this.boneList);
    this.bodyMesh.bind(this.skeleton);
    this.trimMesh.bind(this.skeleton);

    this.world.userData.assetId = 'A003';
    this.world.userData.look = 'moss-roller';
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

  private tuckLeaves(amount: number): void {
    this.rotateBone('crown_leaves', 0.05 * amount, 0, 0);
    this.bones.crown_leaves.position.y =
      this.rest[this.boneIndex.crown_leaves].pos.y - 0.018 * amount;
    this.rotateBone('petal_front_upper', 0.12 * amount, 0, 0);
    this.rotateBone('petal_front_lower', 0.11 * amount, 0, 0);
    this.rotateBone('petal_left_upper', 0, 0, 0.14 * amount);
    this.rotateBone('petal_right_upper', 0, 0, -0.14 * amount);
    this.rotateBone('petal_left_lower', 0, 0, 0.13 * amount);
    this.rotateBone('petal_right_lower', 0, 0, -0.13 * amount);
    this.rotateBone('petal_back', -0.14 * amount, 0, 0);
  }

  private retractFeet(amount01: number): void {
    const k = smoothstep01(amount01);
    for (const [bName, sign] of [
      ['foot_L', -1],
      ['foot_R', 1],
    ] as const) {
      const idx = this.boneIndex[bName];
      const b = this.bones[bName];
      const r = this.rest[idx];
      // Retract bottom-skirt support leaves snugly into spherical contour for 360-deg rolling
      b.position.set(
        lerp(r.pos.x, sign * 0.05, k),
        lerp(r.pos.y, 0.04, k),
        lerp(r.pos.z, 0.0, k)
      );
      const sc = lerp(1.0, 0.78, k);
      b.scale.set(sc, sc, sc);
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
        this.bones.pelvis_lift.position.y += delta;
        this.bones.root.updateWorldMatrix(false, true);
        minY += delta;
      }
    }
    return minY;
  }

  applyClip(clip: MossRollerClipName, uRaw: number, turnDir = 1): number {
    const u = clamp(uRaw, 0, 1);
    const tau = Math.PI * 2;
    this.resetToRest();

    const targetFloor = 0;
    const exactPin = true;

    switch (clip) {
      case 'idle': {
        const br = Math.sin(u * tau);
        const brLag = Math.sin(u * tau - 0.65);
        this.tuckLeaves(-0.12 * brLag);
        this.rotateBone(
          'roll_spinner',
          0.028 * br,
          0.036 * Math.sin(u * tau * 0.5),
          0.022 * brLag
        );
        this.rotateBone('eye_brow', -0.025 * br, 0, 0);
        this.bones.core_body.scale.set(
          1 + 0.015 * br,
          1 - 0.014 * br,
          1 + 0.015 * br
        );
        break;
      }

      case 'move': {
        this.retractFeet(1.0);
        this.tuckLeaves(0.68);
        this.bones.eye_brow.position.y -= 0.020;
        this.bones.eye_brow.position.z -= 0.016;
        this.rotateBone(
          'roll_spinner',
          u * tau,
          0,
          0.028 * Math.sin(u * tau * 2)
        );
        break;
      }

      case 'turn': {
        const stepL = Math.max(0, Math.sin(u * tau));
        const stepR = Math.max(0, -Math.sin(u * tau));
        const dir = turnDir >= 0 ? 1 : -1;
        this.bones.foot_L.position.y += 0.028 * stepL;
        this.bones.foot_L.position.z += 0.018 * Math.sin(u * tau);
        this.bones.foot_R.position.y += 0.028 * stepR;
        this.bones.foot_R.position.z -= 0.018 * Math.sin(u * tau);
        this.rotateBone(
          'roll_spinner',
          0.035 * Math.sin(u * tau * 2),
          dir * 0.30 * Math.sin(u * Math.PI),
          -dir * 0.11 * Math.sin(u * tau)
        );
        this.tuckLeaves(-0.12 * Math.abs(Math.sin(u * tau)));
        break;
      }

      case 'charge': {
        // Tuck eyes down-and-inward synchronously with lowered brow ([P1-6]) so 0 eye-leaf clipping!
        const prep = smoothstep01(Math.min(1, u / 0.65));
        const tremor = prep * Math.sin(u * tau * 7) * 0.034;
        this.retractFeet(prep);
        this.tuckLeaves(0.82 * prep);
        this.rotateBone('petal_front_upper', 0.08 * prep, 0, 0);
        this.bones.eye_brow.position.y -= 0.034 * prep;
        this.bones.eye_brow.position.z -= 0.026 * prep;
        this.bones.eye_brow.scale.set(1.0, 1 - 0.24 * prep, 1.0);
        this.rotateBone(
          'roll_spinner',
          -0.42 * prep + tremor * 0.5,
          tremor,
          tremor * 0.8
        );
        this.bones.core_body.scale.set(
          1 + 0.035 * prep,
          1 - 0.045 * prep,
          1 + 0.025 * prep
        );
        break;
      }

      case 'attack': {
        this.retractFeet(1.0);
        const uncoil = 1 - smoothstep01(Math.max(0, (u - 0.88) / 0.12));
        this.tuckLeaves(0.80 * uncoil);
        this.bones.eye_brow.position.y -= 0.026 * uncoil;
        this.bones.eye_brow.position.z -= 0.020 * uncoil;
        this.bones.eye_brow.scale.set(1.0, 1 - 0.18 * uncoil, 1.0);
        this.rotateBone(
          'roll_spinner',
          u * tau,
          0,
          0.032 * Math.sin(u * tau * 2)
        );
        this.bones.core_body.scale.set(1.02, 0.97, 1.02);
        break;
      }

      case 'hit': {
        // Flinch eyes slightly inward/squinted rather than scaling outward through brow leaves ([P1-6])
        const pulse = Math.sin(u * Math.PI);
        this.retractFeet(0.20 * pulse);
        this.tuckLeaves(-0.88 * pulse);
        this.rotateBone(
          'roll_spinner',
          -0.44 * pulse,
          0.14 * Math.sin(u * tau * 2) * pulse,
          0.15 * pulse
        );
        this.bones.eye_brow.position.y -= 0.014 * pulse;
        this.bones.eye_brow.position.z -= 0.014 * pulse;
        this.bones.eye_brow.scale.set(0.96, 1 - 0.18 * pulse, 0.96);
        break;
      }

      case 'recover': {
        const damp = 1 - smoothstep01(u);
        const extendFeet = smoothstep01(Math.min(1, u / 0.36));
        this.retractFeet(1 - extendFeet);
        this.tuckLeaves(-0.74 * damp);
        this.rotateBone(
          'roll_spinner',
          0.25 * Math.cos(u * tau * 2) * damp,
          0.22 * Math.sin(u * tau * 2) * damp,
          0.23 * Math.sin(u * tau * 2) * damp
        );
        this.bones.eye_brow.position.y -= 0.010 * damp;
        this.bones.eye_brow.position.z -= 0.008 * damp;
        this.rotateBone(
          'eye_brow',
          0,
          0,
          0.11 * Math.sin(u * tau * 2) * damp
        );
        break;
      }

      case 'defeat': {
        const k = smoothstep01(Math.min(1, u / 0.68));
        const settle = Math.sin(Math.min(1, u / 0.68) * Math.PI) * 0.08;
        this.retractFeet(0.28 * k);
        this.tuckLeaves(-1.20 * k - settle);
        this.rotateBone('roll_spinner', 0.28 * k, 0.14 * k, 0.20 * k);
        this.bones.core_body.scale.set(
          1 + 0.08 * k,
          1 - 0.14 * k,
          1 + 0.08 * k
        );
        this.bones.eye_brow.position.y -= 0.018 * k;
        this.bones.eye_brow.position.z -= 0.014 * k;
        this.bones.eye_brow.scale.set(0.98, 1 - 0.62 * k, 0.98);
        this.rotateBone('foot_L', 0, 0, 0.18 * k);
        this.rotateBone('foot_R', 0, 0, -0.18 * k);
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

class LiveMossRollerAdapter implements MossRollerActorAdapter {
  readonly world: THREE.Group;
  readonly rig: MossRollerRig;

  private lastTick = -1;
  private lastEpoch = -1;
  private lastEventId = -1;
  private prevX = 0;
  private prevZ = 0;
  private smoothedYaw = 0;
  private rollCycle = 0;
  private hitPulse = 0;
  private prevPhase = '';
  private poseBlend = 1;
  private readonly prevBones: RestBoneTransform[];

  constructor(private readonly entityId: string) {
    this.rig = new MossRollerRig(entityId);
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

  playClip(clip: MossRollerClipName, phase01: number, turnDir = 1): void {
    this.rig.applyClip(clip, phase01, turnDir);
    this.world.updateMatrixWorld(true);
  }

  update(state: MossRollerGameState, pawn: MossRollerPawnState): void {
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
      this.rollCycle = 0;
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

    const dx = pawn.x - this.prevX;
    const dz = pawn.z - this.prevZ;
    const travel = Math.hypot(dx, dz);
    this.prevX = pawn.x;
    this.prevZ = pawn.z;
    this.rollCycle = (this.rollCycle + travel / 2.83) % 1;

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
    let clip: MossRollerClipName = 'idle';
    let u = prog;
    const turnDir = yawDiff >= 0 ? 1 : -1;

    if (ph === 'idle') {
      if (Math.abs(yawDiff) > 0.065) {
        clip = 'turn';
        u = (state.elapsed * 1.9) % 1;
      } else {
        clip = 'idle';
        u = (state.elapsed * 0.65) % 1;
      }
    } else if (ph === 'walk') {
      clip = 'move';
      u = travel > 0.0002 ? this.rollCycle : (state.elapsed * 0.9) % 1;
    } else if (ph === 'windup') {
      clip = 'charge';
      u = prog;
    } else if (ph === 'active') {
      clip = 'attack';
      u = travel > 0.002 ? this.rollCycle : prog;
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
      this.poseBlend + dt * (ph === 'hurt' ? 26 : ph === 'active' ? 22 : 14)
    );

    this.rig.applyClip(clip, u, turnDir);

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
      this.rig.enforceGroundContact(0, true);
    }

    const teleLevel = ph === 'windup' ? smoothstep01(prog) * 0.85 : 0;
    this.rig.setTelegraph(teleLevel);
    this.rig.setHitFlash(this.hitPulse > 0.005 ? this.hitPulse : 0);

    this.hitPulse *= Math.exp(-dt * 13.5);
    if (this.hitPulse < 0.004) this.hitPulse = 0;

    this.world.updateMatrixWorld(true);
    this.world.userData.motion = {
      look: 'moss-roller',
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

export function createMossRollerActor(
  entityId: string
): MossRollerActorAdapter {
  return new LiveMossRollerAdapter(entityId);
}

export const mossRollerActor: AuthoredMossRollerActor = Object.freeze({
  schema: ACTOR_ADAPTER_ABI,
  look: 'moss-roller',
  originalSource:
    'src/islands/morning-moss/actors/moss-roller/MossRollerRig.ts',
  rights:
    'Apache-2.0 — 100% original procedural Three.js origami rig authored for Ripple Archipelago (Task 02 A003)',
  create: createMossRollerActor,
});

export default mossRollerActor;
