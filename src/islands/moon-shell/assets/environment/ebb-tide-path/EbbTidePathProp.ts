import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type EbbTidePathState = 'high-tide-submerged' | 'ebb-tide-exposed';

export type EbbTidePathBoneName =
  | 'root_ground'
  | 'reef_bed'
  | 'tide_water'
  | 'foam_shore_arc'
  | 'foam_reef_ring'
  | 'coral_branch'
  | 'coral_tubes'
  | 'starfish'
  | 'gauge_pillar'
  | 'tide_buoy';

export type EbbTidePathSocketName =
  | 'ground'
  | 'shoreEntry'
  | 'reefExit'
  | 'midPathCenter'
  | 'waterSurface'
  | 'tideBuoyMark'
  | 'starfishPocket';

export interface EbbTideFootCollider {
  id: string;
  shape: 'cylinder' | 'box';
  center: [number, number, number];
  radius?: number;
  size?: [number, number, number];
  topY: number;
  walkable: boolean;
  blocking: boolean;
  surface: 'dry-stepping-stone' | 'dry-shore' | 'submerged-water' | 'obstacle-rock' | 'tide-gauge';
}

export interface EbbTideWalkableCorridor {
  id: string;
  enabled: boolean;
  width: number;
  minElevationY: number;
  maxElevationY: number;
  waypoints: Array<[number, number, number]>;
}

export interface EbbTideNavigationProxy {
  state: EbbTidePathState;
  passable: boolean;
  footColliders: EbbTideFootCollider[];
  walkableCorridor: EbbTideWalkableCorridor;
}

export interface SurfaceFeedbackState {
  telegraph?: number;
  hitFlash?: number;
}

export interface PropBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
}

export interface EbbTidePathAssetSpec {
  schema: string;
  id: string;
  code: string;
  displayName: string;
  island: string;
  category: string;
  coordinateSystem: {
    up: string;
    forward: string;
    right: string;
    groundY: number;
    unit: string;
  };
  palette: Record<string, string>;
  proportions: {
    footprintWidth: number;
    footprintDepth: number;
    steppingStoneCount: number;
    highTideWaterY: number;
    ebbTideWaterY: number;
    passableThresholdProgress: number;
    gaugePillarHeight: number;
    buoyHighY: number;
    buoyLowY: number;
    paperEdgeThickness: number;
    corridorWidth: number;
  };
  bones: Array<{
    name: EbbTidePathBoneName;
    parent: EbbTidePathBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    EbbTidePathSocketName,
    {
      bone: EbbTidePathBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  states: Record<
    EbbTidePathState,
    {
      passable: boolean;
      waterLevelY: number;
      buoyY: number;
      foamShoreScale: number;
      foamReefScale: number;
      waveBobAmp: number;
      waveHz: number;
      emissiveIntensity: number;
    }
  >;
}

const DEFAULT_SPEC = assetSpecJson as unknown as EbbTidePathAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

interface SkinnedTriangleBatch {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  skinIndices: number[];
  skinWeights: number[];
}

type Pt2 = [number, number];
type Vec3Tuple = [number, number, number];

interface SteppingStoneDef {
  id: string;
  x: number;
  z: number;
  topY: number;
  rx: number;
  rz: number;
  yaw: number;
  sides: number;
  topHex: string;
  skirtHex: string;
  seed: number;
}

const STEPPING_STONES: readonly SteppingStoneDef[] = [
  {
    id: 'stone-1-shore',
    x: -0.34,
    z: -0.8,
    topY: 0.272,
    rx: 0.3,
    rz: 0.23,
    yaw: 0.22,
    sides: 6,
    topHex: '#C9B894',
    skirtHex: '#9C8B69',
    seed: 11
  },
  {
    id: 'stone-2-arc',
    x: -0.74,
    z: -0.5,
    topY: 0.192,
    rx: 0.28,
    rz: 0.22,
    yaw: -0.35,
    sides: 5,
    topHex: '#8F9B8E',
    skirtHex: '#69766A',
    seed: 23
  },
  {
    id: 'stone-3-low',
    x: -0.96,
    z: -0.12,
    topY: 0.154,
    rx: 0.27,
    rz: 0.23,
    yaw: 0.48,
    sides: 6,
    topHex: '#8F9B8E',
    skirtHex: '#687569',
    seed: 37
  },
  {
    id: 'stone-4-apex',
    x: -0.88,
    z: 0.28,
    topY: 0.146,
    rx: 0.29,
    rz: 0.24,
    yaw: -0.18,
    sides: 6,
    topHex: '#C9B894',
    skirtHex: '#9A8A68',
    seed: 51
  },
  {
    id: 'stone-5-low',
    x: -0.56,
    z: 0.63,
    topY: 0.16,
    rx: 0.28,
    rz: 0.22,
    yaw: 0.34,
    sides: 5,
    topHex: '#8F9B8E',
    skirtHex: '#6A776B',
    seed: 67
  },
  {
    id: 'stone-6-arc',
    x: -0.14,
    z: 0.82,
    topY: 0.196,
    rx: 0.27,
    rz: 0.22,
    yaw: -0.28,
    sides: 6,
    topHex: '#C9B894',
    skirtHex: '#9B8A68',
    seed: 79
  },
  {
    id: 'stone-7-reef',
    x: 0.28,
    z: 0.9,
    topY: 0.276,
    rx: 0.31,
    rz: 0.24,
    yaw: 0.16,
    sides: 6,
    topHex: '#8F9B8E',
    skirtHex: '#6B786C',
    seed: 93
  }
];

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: {
    roughness: number;
    emissiveHex?: string;
    emissiveIntensity?: number;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
    roughness: opts.roughness,
    metalness: 0.03,
    side: THREE.FrontSide,
    emissive: opts.emissiveHex ? new THREE.Color(opts.emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0.0
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;

    shader.fragmentShader =
      `
      uniform float uTelegraph;
      uniform float uHitFlash;
      uniform vec3 uTelegraphColor;
      uniform vec3 uHitFlashColor;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      if (uTelegraph > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.0);
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.6;
      }
      if (uHitFlash > 0.001) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
      }
      #include <dithering_fragment>
      `
    );
  };

  return mat;
}

function seededNoise(seed: number, idx: number): number {
  const x = Math.sin(seed * 127.1 + idx * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function signedAreaXZ(loop: Pt2[]): number {
  let area = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    area += a[0] * b[1] - a[1] * b[0];
  }
  return area * 0.5;
}

function ensurePositiveLoopXZ(loop: Pt2[]): Pt2[] {
  const copy = loop.map(([x, z]): Pt2 => [x, z]);
  if (signedAreaXZ(copy) < 0) {
    copy.reverse();
  }
  return copy;
}

function makeIrregularPolygonXZ(
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  sides: number,
  yaw: number,
  seed: number,
  jitter = 0.14
): Pt2[] {
  const pts: Pt2[] = [];
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  for (let i = 0; i < sides; i++) {
    const ang = (i / sides) * Math.PI * 2;
    const radScale = 1 + (seededNoise(seed, i) - 0.5) * 2 * jitter;
    const lx = Math.cos(ang) * rx * radScale;
    const lz = Math.sin(ang) * rz * radScale;
    pts.push([cx + lx * cosY - lz * sinY, cz + lx * sinY + lz * cosY]);
  }
  return ensurePositiveLoopXZ(pts);
}

class PapercraftBuilder {
  public readonly batches: [SkinnedTriangleBatch, SkinnedTriangleBatch, SkinnedTriangleBatch];
  private readonly colorCache = new Map<string, THREE.Color>();

  constructor() {
    this.batches = [this.makeEmptyBatch(), this.makeEmptyBatch(), this.makeEmptyBatch()];
  }

  private makeEmptyBatch(): SkinnedTriangleBatch {
    return {
      positions: [],
      normals: [],
      uvs: [],
      colors: [],
      skinIndices: [],
      skinWeights: []
    };
  }

  private getColor(hex: string): THREE.Color {
    let c = this.colorCache.get(hex);
    if (!c) {
      c = new THREE.Color(hex);
      this.colorCache.set(hex, c);
    }
    return c;
  }

  public addTri(
    matIndex: 0 | 1 | 2,
    boneIndex: number,
    a: Vec3Tuple,
    b: Vec3Tuple,
    c: Vec3Tuple,
    hex: string,
    expectedOutward?: Vec3Tuple,
    shade = 1.0
  ): void {
    let p1 = b;
    let p2 = c;
    const ux = p1[0] - a[0];
    const uy = p1[1] - a[1];
    const uz = p1[2] - a[2];
    const vx = p2[0] - a[0];
    const vy = p2[1] - a[1];
    const vz = p2[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(len) || len < 1e-8) {
      return;
    }

    if (expectedOutward) {
      const dot = nx * expectedOutward[0] + ny * expectedOutward[1] + nz * expectedOutward[2];
      if (dot < 0) {
        const tmp = p1;
        p1 = p2;
        p2 = tmp;
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
    }

    nx /= len;
    ny /= len;
    nz /= len;

    const col = this.getColor(hex);
    const cr = THREE.MathUtils.clamp(col.r * shade, 0, 1);
    const cg = THREE.MathUtils.clamp(col.g * shade, 0, 1);
    const cb = THREE.MathUtils.clamp(col.b * shade, 0, 1);
    const batch = this.batches[matIndex];

    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);

    for (const v of [a, p1, p2]) {
      batch.positions.push(v[0], v[1], v[2]);
      batch.normals.push(nx, ny, nz);
      const u = (ay >= ax && ay >= az ? v[0] : ax >= az ? v[2] : v[0]) * 0.65;
      const w = (ay >= ax && ay >= az ? v[2] : v[1]) * 0.65;
      batch.uvs.push(u, w);
      batch.colors.push(cr, cg, cb);
      batch.skinIndices.push(boneIndex, 0, 0, 0);
      batch.skinWeights.push(1, 0, 0, 0);
    }
  }

  public addQuad(
    matIndex: 0 | 1 | 2,
    boneIndex: number,
    a: Vec3Tuple,
    b: Vec3Tuple,
    c: Vec3Tuple,
    d: Vec3Tuple,
    hex: string,
    expectedOutward?: Vec3Tuple,
    shade = 1.0
  ): void {
    this.addTri(matIndex, boneIndex, a, b, c, hex, expectedOutward, shade);
    this.addTri(matIndex, boneIndex, a, c, d, hex, expectedOutward, shade);
  }

  public addLayeredPolygonSlab(opts: {
    boneIndex: number;
    loop: Pt2[];
    bottomY: number;
    topY: number;
    edgeThickness: number;
    topHex: string;
    sideHex: string;
    edgeHex: string;
    bottomSpread?: number;
    closeBottom?: boolean;
    topMat?: 0 | 1 | 2;
    edgeMat?: 0 | 1 | 2;
  }): void {
    const loop = ensurePositiveLoopXZ(opts.loop);
    const n = loop.length;
    if (n < 3) return;

    const topMat = opts.topMat ?? 0;
    const edgeMat = opts.edgeMat ?? 1;
    const totalH = Math.max(0.008, opts.topY - opts.bottomY);
    const cutH = Math.min(opts.edgeThickness, totalH);
    const midY = opts.topY - cutH;
    const spread = opts.bottomSpread ?? 0.0;

    let cx = 0;
    let cz = 0;
    for (const [x, z] of loop) {
      cx += x;
      cz += z;
    }
    cx /= n;
    cz /= n;

    const botLoop: Pt2[] = loop.map(([x, z]): Pt2 => {
      const dx = x - cx;
      const dz = z - cz;
      const d = Math.hypot(dx, dz) || 1;
      return [x + (dx / d) * spread, z + (dz / d) * spread];
    });

    const shapePts = loop.map(([x, z]) => new THREE.Vector2(x, z));
    const tris = THREE.ShapeUtils.triangulateShape(shapePts, []);
    for (const [i0, i1, i2] of tris) {
      this.addTri(
        topMat,
        opts.boneIndex,
        [loop[i0][0], opts.topY, loop[i0][1]],
        [loop[i1][0], opts.topY, loop[i1][1]],
        [loop[i2][0], opts.topY, loop[i2][1]],
        opts.topHex,
        [0, 1, 0]
      );
      if (opts.closeBottom) {
        this.addTri(
          0,
          opts.boneIndex,
          [botLoop[i0][0], opts.bottomY, botLoop[i0][1]],
          [botLoop[i2][0], opts.bottomY, botLoop[i2][1]],
          [botLoop[i1][0], opts.bottomY, botLoop[i1][1]],
          opts.sideHex,
          [0, -1, 0],
          0.92
        );
      }
    }

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = loop[i];
      const b = loop[j];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const outDir: Vec3Tuple = [dz, 0.05, -dx];

      this.addQuad(
        edgeMat,
        opts.boneIndex,
        [a[0], midY, a[1]],
        [b[0], midY, b[1]],
        [b[0], opts.topY, b[1]],
        [a[0], opts.topY, a[1]],
        opts.edgeHex,
        outDir
      );

      if (midY - opts.bottomY > 1e-4) {
        const ba = botLoop[i];
        const bb = botLoop[j];
        const shade = 0.9 + 0.14 * ((i % 3) / 2);
        this.addQuad(
          0,
          opts.boneIndex,
          [ba[0], opts.bottomY, ba[1]],
          [bb[0], opts.bottomY, bb[1]],
          [b[0], midY, b[1]],
          [a[0], midY, a[1]],
          opts.sideHex,
          [dz, Math.max(0, spread) * 0.35, -dx],
          shade
        );
      }
    }
  }

  public addTaperedBeam(opts: {
    boneIndex: number;
    p0: Vec3Tuple;
    p1: Vec3Tuple;
    r0: number;
    r1: number;
    sides: number;
    hex: string;
    capTopHex?: string;
    matIndex?: 0 | 1 | 2;
    closeStart?: boolean;
    closeEnd?: boolean;
  }): void {
    const mat = opts.matIndex ?? 0;
    const a = new THREE.Vector3(...opts.p0);
    const b = new THREE.Vector3(...opts.p1);
    const axis = new THREE.Vector3().subVectors(b, a);
    const len = axis.length();
    if (len < 1e-5) return;
    axis.divideScalar(len);

    const ref = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(ref, axis).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u).normalize();

    const ring0: Vec3Tuple[] = [];
    const ring1: Vec3Tuple[] = [];
    const radDirs: Vec3Tuple[] = [];

    for (let i = 0; i < opts.sides; i++) {
      const ang = (i / opts.sides) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const dx = u.x * ca + v.x * sa;
      const dy = u.y * ca + v.y * sa;
      const dz = u.z * ca + v.z * sa;
      radDirs.push([dx, dy, dz]);
      ring0.push([a.x + dx * opts.r0, a.y + dy * opts.r0, a.z + dz * opts.r0]);
      ring1.push([b.x + dx * opts.r1, b.y + dy * opts.r1, b.z + dz * opts.r1]);
    }

    for (let i = 0; i < opts.sides; i++) {
      const j = (i + 1) % opts.sides;
      const outDir: Vec3Tuple = [
        radDirs[i][0] + radDirs[j][0],
        radDirs[i][1] + radDirs[j][1],
        radDirs[i][2] + radDirs[j][2]
      ];
      this.addQuad(
        mat,
        opts.boneIndex,
        ring0[i],
        ring0[j],
        ring1[j],
        ring1[i],
        opts.hex,
        outDir,
        0.93 + 0.07 * (i % 2)
      );
    }

    if (opts.closeEnd !== false && opts.r1 > 1e-4) {
      const endHex = opts.capTopHex ?? opts.hex;
      for (let i = 1; i < opts.sides - 1; i++) {
        this.addTri(
          mat,
          opts.boneIndex,
          ring1[0],
          ring1[i],
          ring1[i + 1],
          endHex,
          [axis.x, axis.y, axis.z]
        );
      }
    }

    if (opts.closeStart && opts.r0 > 1e-4) {
      for (let i = 1; i < opts.sides - 1; i++) {
        this.addTri(
          mat,
          opts.boneIndex,
          ring0[0],
          ring0[i + 1],
          ring0[i],
          opts.hex,
          [-axis.x, -axis.y, -axis.z],
          0.88
        );
      }
    }
  }

  public addCardstockRibbonXZ(opts: {
    boneIndex: number;
    centerline: Pt2[];
    width: number;
    bottomY: number;
    topY: number;
    topHex: string;
    edgeHex: string;
    topMat?: 0 | 1 | 2;
    edgeMat?: 0 | 1 | 2;
  }): void {
    const pts = opts.centerline;
    if (pts.length < 2) return;
    const leftPts: Pt2[] = [];
    const rightPts: Pt2[] = [];
    const hw = opts.width * 0.5;

    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      leftPts.push([pts[i][0] + nx * hw, pts[i][1] + nz * hw]);
      rightPts.push([pts[i][0] - nx * hw, pts[i][1] - nz * hw]);
    }

    const loop: Pt2[] = [...leftPts, ...rightPts.reverse()];
    this.addLayeredPolygonSlab({
      boneIndex: opts.boneIndex,
      loop,
      bottomY: opts.bottomY,
      topY: opts.topY,
      edgeThickness: opts.topY - opts.bottomY,
      topHex: opts.topHex,
      sideHex: opts.edgeHex,
      edgeHex: opts.edgeHex,
      closeBottom: false,
      topMat: opts.topMat ?? 1,
      edgeMat: opts.edgeMat ?? 1
    });
  }
}

export class EbbTidePathProp {
  public readonly spec: EbbTidePathAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<EbbTidePathBoneName, THREE.Bone>;
  public readonly sockets: Record<EbbTidePathSocketName, THREE.Object3D>;
  public readonly skeleton: THREE.Skeleton;
  public readonly skinnedMesh: THREE.SkinnedMesh;

  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap = new Map<EbbTidePathBoneName, number>();
  private readonly restBonePositions: Record<EbbTidePathBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly emissiveMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private currentState: EbbTidePathState = 'high-tide-submerged';
  private transitionProgress = 0.0;
  private lastAnimTimeSec = 0.0;

  constructor(customSpec?: Partial<EbbTidePathAssetSpec>) {
    this.spec = {
      ...DEFAULT_SPEC,
      ...customSpec,
      palette: { ...DEFAULT_SPEC.palette, ...(customSpec?.palette ?? {}) },
      proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec?.proportions ?? {}) },
      states: { ...DEFAULT_SPEC.states, ...(customSpec?.states ?? {}) }
    };

    this.root = new THREE.Group();
    this.root.name = `prop_${this.spec.id}`;

    this.uniforms = {
      uTelegraph: { value: 0.0 },
      uHitFlash: { value: 0.0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { roughness: 0.9 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { roughness: 0.95 });
    this.emissiveMaterial = createPaperMaterial(this.uniforms, {
      roughness: 0.52,
      emissiveHex: this.spec.palette.buoyLuminous,
      emissiveIntensity: 0.25
    });

    const bonesMap = {} as Record<EbbTidePathBoneName, THREE.Bone>;
    const restMap = {} as Record<EbbTidePathBoneName, THREE.Vector3>;

    this.spec.bones.forEach((bDef, idx) => {
      const bone = new THREE.Bone();
      bone.name = bDef.name;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      bonesMap[bDef.name] = bone;
      restMap[bDef.name] = new THREE.Vector3(...bDef.position);
      this.boneList.push(bone);
      this.boneIndexMap.set(bDef.name, idx);
    });

    for (const bDef of this.spec.bones) {
      const bone = bonesMap[bDef.name];
      if (bDef.parent === null) {
        this.root.add(bone);
      } else {
        bonesMap[bDef.parent].add(bone);
      }
    }
    this.bones = bonesMap;
    this.restBonePositions = restMap;

    const socketsMap = {} as Record<EbbTidePathSocketName, THREE.Object3D>;
    (
      Object.entries(this.spec.sockets) as Array<
        [EbbTidePathSocketName, EbbTidePathAssetSpec['sockets'][EbbTidePathSocketName]]
      >
    ).forEach(([sName, sDef]) => {
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketsMap[sName] = anchor;
    });
    this.sockets = socketsMap;

    this.root.updateMatrixWorld(true);

    const geom = this.buildMergedSkinnedGeometry();
    this.ownedGeometries.push(geom);

    this.skeleton = new THREE.Skeleton(this.boneList);
    this.skinnedMesh = new THREE.SkinnedMesh(geom, [
      this.surfaceMaterial,
      this.cutEdgeMaterial,
      this.emissiveMaterial
    ]);
    this.skinnedMesh.name = `${this.spec.id}_skinned_mesh`;
    this.skinnedMesh.castShadow = true;
    this.skinnedMesh.receiveShadow = true;
    this.skinnedMesh.frustumCulled = false;
    this.root.add(this.skinnedMesh);
    this.root.updateMatrixWorld(true);
    this.skinnedMesh.bind(this.skeleton, new THREE.Matrix4());

    this.applyPose(0.0);
  }

  private boneIdx(name: EbbTidePathBoneName): number {
    return this.boneIndexMap.get(name) ?? 0;
  }

  private buildMergedSkinnedGeometry(): THREE.BufferGeometry {
    const builder = new PapercraftBuilder();
    const pal = this.spec.palette;
    const edgeT = this.spec.proportions.paperEdgeThickness;

    const bBed = this.boneIdx('reef_bed');
    const bWater = this.boneIdx('tide_water');
    const bFoamShore = this.boneIdx('foam_shore_arc');
    const bFoamReef = this.boneIdx('foam_reef_ring');
    const bCoralBranch = this.boneIdx('coral_branch');
    const bCoralTubes = this.boneIdx('coral_tubes');
    const bStarfish = this.boneIdx('starfish');
    const bPillar = this.boneIdx('gauge_pillar');
    const bBuoy = this.boneIdx('tide_buoy');

    // 1. Seabed sandy basin floor (grounded at y = 0..0.026m)
    const bedLoop = makeIrregularPolygonXZ(-0.04, 0.04, 1.54, 1.32, 9, 0.08, 5, 0.04);
    builder.addLayeredPolygonSlab({
      boneIndex: bBed,
      loop: bedLoop,
      bottomY: 0.0,
      topY: 0.026,
      edgeThickness: 0.01,
      topHex: pal.warmSandShade,
      sideHex: pal.warmSandShade,
      edgeHex: pal.paperWhiteEdge
    });

    // 2. Shoreward curved terraced honey-sand beach threshold
    const shoreLowerLoop: Pt2[] = [
      [-1.32, -1.24],
      [0.74, -1.26],
      [0.82, -0.78],
      [0.14, -0.72],
      [-0.58, -0.82],
      [-1.08, -0.58],
      [-1.38, -0.84]
    ];
    builder.addLayeredPolygonSlab({
      boneIndex: bBed,
      loop: shoreLowerLoop,
      bottomY: 0.0,
      topY: 0.255,
      edgeThickness: edgeT,
      topHex: pal.warmSandRock,
      sideHex: pal.warmSandShade,
      edgeHex: pal.paperWhiteEdge,
      bottomSpread: 0.04
    });

    const shoreUpperLoop: Pt2[] = [
      [-1.26, -1.28],
      [0.64, -1.3],
      [0.68, -0.98],
      [-0.56, -0.98],
      [-1.02, -0.76],
      [-1.3, -0.94]
    ];
    builder.addLayeredPolygonSlab({
      boneIndex: bBed,
      loop: shoreUpperLoop,
      bottomY: 0.255,
      topY: 0.305,
      edgeThickness: edgeT,
      topHex: pal.warmSandBeach,
      sideHex: pal.warmSandShade,
      edgeHex: pal.paperWhiteEdge
    });

    // 3. Outer reef dry landing pad (+Z side)
    const exitReefLoop = makeIrregularPolygonXZ(0.24, 1.12, 0.56, 0.24, 6, -0.14, 19, 0.09);
    builder.addLayeredPolygonSlab({
      boneIndex: bBed,
      loop: exitReefLoop,
      bottomY: 0.0,
      topY: 0.28,
      edgeThickness: edgeT,
      topHex: pal.warmSandRock,
      sideHex: pal.warmSandShade,
      edgeHex: pal.paperWhiteEdge,
      bottomSpread: 0.05
    });

    // 4. Arc of 7 staggered polygonal stepping stones + 2 inner lagoon reef pebbles
    for (const st of STEPPING_STONES) {
      const stoneLoop = makeIrregularPolygonXZ(st.x, st.z, st.rx, st.rz, st.sides, st.yaw, st.seed, 0.12);
      builder.addLayeredPolygonSlab({
        boneIndex: bBed,
        loop: stoneLoop,
        bottomY: 0.02,
        topY: st.topY,
        edgeThickness: edgeT,
        topHex: st.topHex,
        sideHex: st.skirtHex,
        edgeHex: pal.paperWhiteEdge,
        bottomSpread: 0.045
      });
    }

    for (const peb of [
      { x: -0.48, z: -0.22, topY: 0.126, r: 0.125, seed: 103 },
      { x: -0.44, z: 0.24, topY: 0.118, r: 0.115, seed: 117 }
    ]) {
      builder.addLayeredPolygonSlab({
        boneIndex: bBed,
        loop: makeIrregularPolygonXZ(peb.x, peb.z, peb.r, peb.r * 0.86, 5, 0.4, peb.seed, 0.1),
        bottomY: 0.02,
        topY: peb.topY,
        edgeThickness: 0.012,
        topHex: pal.reefGreyGreen,
        sideHex: pal.reefMossShade,
        edgeHex: pal.paperWhiteEdge,
        bottomSpread: 0.02
      });
    }

    // 5. Four chunky faceted barrier reef boulders framing the right/east lagoon rim
    const boulders = [
      { x: 0.64, z: -0.36, topY: 0.36, rx: 0.26, rz: 0.22, yaw: 0.3, seed: 131 },
      { x: 1.02, z: -0.02, topY: 0.44, rx: 0.3, rz: 0.25, yaw: -0.24, seed: 149 },
      { x: 1.02, z: 0.5, topY: 0.41, rx: 0.29, rz: 0.24, yaw: 0.45, seed: 163 },
      { x: 0.72, z: 0.86, topY: 0.35, rx: 0.25, rz: 0.22, yaw: -0.38, seed: 179 }
    ];
    for (const bd of boulders) {
      builder.addLayeredPolygonSlab({
        boneIndex: bBed,
        loop: makeIrregularPolygonXZ(bd.x, bd.z, bd.rx, bd.rz, 5, bd.yaw, bd.seed, 0.1),
        bottomY: 0.02,
        topY: bd.topY,
        edgeThickness: edgeT,
        topHex: pal.barrierRockLight,
        sideHex: pal.barrierRockShade,
        edgeHex: pal.paperWhiteEdge,
        bottomSpread: 0.055
      });
    }

    // Low sandy shoal pad underneath the starfish & right coral shelf alcove
    builder.addLayeredPolygonSlab({
      boneIndex: bBed,
      loop: makeIrregularPolygonXZ(0.06, 0.22, 0.32, 0.27, 5, 0.2, 191, 0.08),
      bottomY: 0.02,
      topY: 0.086,
      edgeThickness: 0.011,
      topHex: pal.warmSandRock,
      sideHex: pal.warmSandShade,
      edgeHex: pal.paperWhiteEdge,
      bottomSpread: 0.03
    });
    builder.addLayeredPolygonSlab({
      boneIndex: bBed,
      loop: makeIrregularPolygonXZ(0.54, 0.24, 0.21, 0.19, 5, -0.1, 197, 0.07),
      bottomY: 0.02,
      topY: 0.15,
      edgeThickness: 0.012,
      topHex: pal.reefGreyGreen,
      sideHex: pal.reefMossShade,
      edgeHex: pal.paperWhiteEdge
    });

    // 6. Two-tone turquoise tidal water sheet neatly contained inside seabed basin
    const waterOuterLoop = makeIrregularPolygonXZ(-0.08, 0.04, 1.38, 1.14, 9, 0.08, 211, 0.03);
    builder.addLayeredPolygonSlab({
      boneIndex: bWater,
      loop: waterOuterLoop,
      bottomY: -0.022,
      topY: 0.0,
      edgeThickness: 0.008,
      topHex: pal.lagoonDeep,
      sideHex: pal.lagoonDeep,
      edgeHex: pal.lagoonShallow,
      topMat: 0,
      edgeMat: 0
    });

    const waterInnerLoop = makeIrregularPolygonXZ(-0.18, 0.1, 0.9, 0.74, 8, -0.12, 223, 0.05);
    builder.addLayeredPolygonSlab({
      boneIndex: bWater,
      loop: waterInnerLoop,
      bottomY: -0.003,
      topY: 0.004,
      edgeThickness: 0.007,
      topHex: pal.lagoonShallow,
      sideHex: pal.lagoonShallow,
      edgeHex: pal.lagoonShallow,
      topMat: 0,
      edgeMat: 0
    });

    // 7. Warm-white (#FAF6EE) cardstock shoreline & reef foam arcs
    const shoreFoamPts: Pt2[] = [
      [-0.96, -0.38],
      [-0.68, -0.44],
      [-0.32, -0.52],
      [0.08, -0.49],
      [0.44, -0.46]
    ];
    builder.addCardstockRibbonXZ({
      boneIndex: bFoamShore,
      centerline: shoreFoamPts,
      width: 0.072,
      bottomY: -0.002,
      topY: 0.008,
      topHex: pal.foamCream,
      edgeHex: pal.paperWhiteEdge,
      topMat: 1,
      edgeMat: 1
    });

    const reefFoamPts: Pt2[] = [
      [0.2, -0.38],
      [0.44, -0.1],
      [0.46, 0.28],
      [0.24, 0.58]
    ];
    builder.addCardstockRibbonXZ({
      boneIndex: bFoamReef,
      centerline: reefFoamPts,
      width: 0.066,
      bottomY: -0.002,
      topY: 0.008,
      topHex: pal.foamCream,
      edgeHex: pal.paperWhiteEdge,
      topMat: 1,
      edgeMat: 1
    });

    // 8. White branching staghorn coral cluster
    builder.addTaperedBeam({
      boneIndex: bCoralBranch,
      p0: [0, -0.01, 0],
      p1: [0, 0.13, 0],
      r0: 0.042,
      r1: 0.032,
      sides: 4,
      hex: pal.coralCreamShade,
      capTopHex: pal.coralWhite,
      matIndex: 1
    });
    const coralBranches: Array<{ p0: Vec3Tuple; p1: Vec3Tuple; r0: number; r1: number }> = [
      { p0: [0, 0.09, 0], p1: [-0.1, 0.25, -0.05], r0: 0.028, r1: 0.018 },
      { p0: [-0.06, 0.18, -0.03], p1: [-0.13, 0.29, 0.04], r0: 0.02, r1: 0.014 },
      { p0: [0, 0.1, 0], p1: [0.09, 0.27, -0.03], r0: 0.028, r1: 0.018 },
      { p0: [0.05, 0.19, -0.02], p1: [0.03, 0.31, -0.09], r0: 0.019, r1: 0.013 },
      { p0: [0, 0.11, 0], p1: [-0.02, 0.26, 0.1], r0: 0.026, r1: 0.017 }
    ];
    for (const cb of coralBranches) {
      builder.addTaperedBeam({
        boneIndex: bCoralBranch,
        p0: cb.p0,
        p1: cb.p1,
        r0: cb.r0,
        r1: cb.r1,
        sides: 4,
        hex: pal.coralWhite,
        capTopHex: pal.paperWhiteEdge,
        matIndex: 1
      });
    }

    // 9. Shoreward tubular white coral polyps
    const tubes: Array<{ x: number; z: number; h: number; r: number; tiltX: number; tiltZ: number }> = [
      { x: 0.0, z: 0.0, h: 0.19, r: 0.044, tiltX: -0.02, tiltZ: 0.02 },
      { x: 0.09, z: 0.04, h: 0.14, r: 0.036, tiltX: 0.04, tiltZ: 0.02 },
      { x: -0.08, z: 0.05, h: 0.13, r: 0.035, tiltX: -0.04, tiltZ: 0.03 },
      { x: 0.02, z: -0.09, h: 0.11, r: 0.032, tiltX: 0.01, tiltZ: -0.03 }
    ];
    for (const tb of tubes) {
      builder.addTaperedBeam({
        boneIndex: bCoralTubes,
        p0: [tb.x, -0.01, tb.z],
        p1: [tb.x + tb.tiltX, tb.h, tb.z + tb.tiltZ],
        r0: tb.r * 0.92,
        r1: tb.r,
        sides: 5,
        hex: pal.coralCreamShade,
        capTopHex: pal.coralWhite,
        matIndex: 1
      });
    }

    // 10. Faceted origami orange-red starfish
    const starOuterR = 0.205;
    const starInnerR = 0.078;
    const starApex: Vec3Tuple = [0, 0.052, 0];
    const starBaseY = 0.002;
    const starRimY = 0.016;
    const starLoop: Pt2[] = [];
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
      const rad = i % 2 === 0 ? starOuterR : starInnerR;
      starLoop.push([Math.cos(ang) * rad, Math.sin(ang) * rad]);
    }
    const ccwStar = ensurePositiveLoopXZ(starLoop);
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10;
      const a = ccwStar[i];
      const b = ccwStar[j];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      builder.addQuad(
        1,
        bStarfish,
        [a[0], starBaseY, a[1]],
        [b[0], starBaseY, b[1]],
        [b[0], starRimY, b[1]],
        [a[0], starRimY, a[1]],
        pal.paperWhiteEdge,
        [dz, 0.04, -dx]
      );
      builder.addTri(
        0,
        bStarfish,
        [a[0], starRimY, a[1]],
        [b[0], starRimY, b[1]],
        starApex,
        i % 2 === 0 ? pal.starfishOrange : pal.starfishShade,
        [(a[0] + b[0]) * 0.35, 1.0, (a[1] + b[1]) * 0.35]
      );
    }

    // 11. Shore-side tide-scale stone pillar
    builder.addLayeredPolygonSlab({
      boneIndex: bPillar,
      loop: makeIrregularPolygonXZ(0, 0, 0.17, 0.16, 6, 0.1, 241, 0.02),
      bottomY: 0.0,
      topY: 0.3,
      edgeThickness: 0.014,
      topHex: pal.gaugePillarLight,
      sideHex: pal.gaugePillarStone,
      edgeHex: pal.paperWhiteEdge,
      bottomSpread: 0.02
    });
    builder.addLayeredPolygonSlab({
      boneIndex: bPillar,
      loop: makeIrregularPolygonXZ(0, 0, 0.092, 0.088, 6, 0.0, 251, 0.0),
      bottomY: 0.29,
      topY: 0.81,
      edgeThickness: 0.014,
      topHex: pal.gaugePillarLight,
      sideHex: pal.gaugePillarStone,
      edgeHex: pal.paperWhiteEdge
    });
    for (const tickY of [0.37, 0.68]) {
      builder.addLayeredPolygonSlab({
        boneIndex: bPillar,
        loop: makeIrregularPolygonXZ(0, 0, 0.106, 0.102, 6, 0.0, 257, 0.0),
        bottomY: tickY - 0.01,
        topY: tickY + 0.01,
        edgeThickness: 0.02,
        topHex: pal.paperWhiteEdge,
        sideHex: pal.paperWhiteEdge,
        edgeHex: pal.paperWhiteEdge,
        closeBottom: true,
        topMat: 1,
        edgeMat: 1
      });
    }
    builder.addTaperedBeam({
      boneIndex: bPillar,
      p0: [0, 0.81, 0],
      p1: [0, 0.885, 0],
      r0: 0.075,
      r1: 0.018,
      sides: 5,
      hex: pal.warmSandBeach,
      capTopHex: pal.paperWhiteEdge,
      matIndex: 0
    });

    // 12. Sliding cyan-white origami buoy collar
    builder.addLayeredPolygonSlab({
      boneIndex: bBuoy,
      loop: makeIrregularPolygonXZ(0, 0, 0.155, 0.148, 6, Math.PI / 6, 269, 0.0),
      bottomY: -0.036,
      topY: 0.036,
      edgeThickness: 0.016,
      topHex: pal.buoyCyan,
      sideHex: pal.lagoonDeep,
      edgeHex: pal.paperWhiteEdge,
      closeBottom: true
    });
    builder.addLayeredPolygonSlab({
      boneIndex: bBuoy,
      loop: makeIrregularPolygonXZ(0, 0.016, 0.168, 0.158, 6, 0.0, 277, 0.0),
      bottomY: -0.014,
      topY: 0.014,
      edgeThickness: 0.028,
      topHex: pal.buoyLuminous,
      sideHex: pal.buoyLuminous,
      edgeHex: pal.buoyLuminous,
      closeBottom: true,
      topMat: 2,
      edgeMat: 2
    });

    return this.assembleGeometryFromBatches(builder.batches);
  }

  private assembleGeometryFromBatches(
    batches: [SkinnedTriangleBatch, SkinnedTriangleBatch, SkinnedTriangleBatch]
  ): THREE.BufferGeometry {
    this.root.updateMatrixWorld(true);
    const boneWorldMatrices = this.boneList.map((b) => b.matrixWorld.clone());
    const boneNormalMatrices = boneWorldMatrices.map((m) => new THREE.Matrix3().getNormalMatrix(m));

    const allPos: number[] = [];
    const allNorm: number[] = [];
    const allUv: number[] = [];
    const allCol: number[] = [];
    const allSi: number[] = [];
    const allSw: number[] = [];

    const geom = new THREE.BufferGeometry();
    const vTmp = new THREE.Vector3();
    const nTmp = new THREE.Vector3();
    let vertOffset = 0;

    batches.forEach((batch, matIdx) => {
      const vCount = batch.positions.length / 3;
      if (vCount === 0) return;

      for (let i = 0; i < vCount; i++) {
        const bIdx = batch.skinIndices[i * 4];
        vTmp
          .set(batch.positions[i * 3], batch.positions[i * 3 + 1], batch.positions[i * 3 + 2])
          .applyMatrix4(boneWorldMatrices[bIdx]);
        nTmp
          .set(batch.normals[i * 3], batch.normals[i * 3 + 1], batch.normals[i * 3 + 2])
          .applyMatrix3(boneNormalMatrices[bIdx])
          .normalize();

        allPos.push(vTmp.x, vTmp.y, vTmp.z);
        allNorm.push(nTmp.x, nTmp.y, nTmp.z);
        allUv.push(batch.uvs[i * 2], batch.uvs[i * 2 + 1]);
        allCol.push(batch.colors[i * 3], batch.colors[i * 3 + 1], batch.colors[i * 3 + 2]);
        allSi.push(bIdx, 0, 0, 0);
        allSw.push(1, 0, 0, 0);
      }

      geom.addGroup(vertOffset, vCount, matIdx);
      vertOffset += vCount;
    });

    geom.setAttribute('position', new THREE.Float32BufferAttribute(allPos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(allNorm, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(allUv, 2));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(allCol, 3));
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(allSi, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(allSw, 4));
    geom.computeBoundingSphere();
    geom.computeBoundingBox();
    return geom;
  }

  private applyPose(timeSec: number): void {
    const p = this.transitionProgress;
    const smoothP = p * p * (3 - 2 * p);
    const highCfg = this.spec.states['high-tide-submerged'];
    const ebbCfg = this.spec.states['ebb-tide-exposed'];

    const baseWaterY = THREE.MathUtils.lerp(highCfg.waterLevelY, ebbCfg.waterLevelY, smoothP);
    const baseBuoyY = THREE.MathUtils.lerp(highCfg.buoyY, ebbCfg.buoyY, smoothP);
    const bobAmp = THREE.MathUtils.lerp(highCfg.waveBobAmp, ebbCfg.waveBobAmp, smoothP);
    const waveHz = THREE.MathUtils.lerp(highCfg.waveHz, ebbCfg.waveHz, smoothP);
    const phase = timeSec * waveHz * Math.PI * 2;

    this.bones.root_ground.position.copy(this.restBonePositions.root_ground);
    this.bones.root_ground.rotation.set(0, 0, 0);

    const waveHeave = Math.sin(phase) * bobAmp;
    this.bones.tide_water.position.set(0, baseWaterY + waveHeave, 0);
    this.bones.tide_water.rotation.set(
      Math.sin(phase * 0.85) * 0.008,
      0,
      Math.cos(phase * 0.92) * 0.008
    );

    const shoreFoamBase = THREE.MathUtils.lerp(highCfg.foamShoreScale, ebbCfg.foamShoreScale, smoothP);
    const reefFoamBase = THREE.MathUtils.lerp(highCfg.foamReefScale, ebbCfg.foamReefScale, smoothP);
    const foamBreath = Math.sin(phase * 1.3) * 0.022;
    this.bones.foam_shore_arc.scale.set(shoreFoamBase + foamBreath, 1, shoreFoamBase - foamBreath * 0.5);
    this.bones.foam_reef_ring.scale.set(reefFoamBase - foamBreath * 0.6, 1, reefFoamBase + foamBreath);

    this.bones.coral_branch.rotation.set(
      Math.sin(phase * 0.9 + 0.6) * 0.032 * (1 - 0.5 * smoothP),
      0,
      Math.cos(phase * 0.85) * 0.036 * (1 - 0.5 * smoothP)
    );
    const starScale = 1.0 + Math.sin(phase * 0.7 + 1.2) * 0.015;
    this.bones.starfish.scale.set(starScale, 1.0, starScale);

    const buoyBob = Math.sin(phase + 0.45) * (bobAmp * 0.95);
    this.bones.tide_buoy.position.set(0, baseBuoyY + buoyBob, 0);
    this.bones.tide_buoy.rotation.set(0, Math.sin(phase * 0.6) * 0.06, Math.cos(phase) * 0.025);

    this.emissiveMaterial.emissiveIntensity = THREE.MathUtils.lerp(
      highCfg.emissiveIntensity,
      ebbCfg.emissiveIntensity,
      smoothP
    );

    this.root.updateMatrixWorld(true);
  }

  public setState(state: EbbTidePathState): void {
    this.currentState = state;
    this.transitionProgress = state === 'ebb-tide-exposed' ? 1.0 : 0.0;
    this.applyPose(this.lastAnimTimeSec);
  }

  public getState(): EbbTidePathState {
    return this.currentState;
  }

  public setTransitionProgress(progress: number): void {
    this.transitionProgress = THREE.MathUtils.clamp(progress, 0, 1);
    this.currentState =
      this.transitionProgress >= this.spec.proportions.passableThresholdProgress
        ? 'ebb-tide-exposed'
        : 'high-tide-submerged';
    this.applyPose(this.lastAnimTimeSec);
  }

  public getTransitionProgress(): number {
    return this.transitionProgress;
  }

  public sampleAnimation(timeSec: number): void {
    this.lastAnimTimeSec = Number.isFinite(timeSec) ? timeSec : 0;
    this.applyPose(this.lastAnimTimeSec);
  }

  public getNavigationProxy(): EbbTideNavigationProxy {
    const isPassable = this.currentState === 'ebb-tide-exposed';
    const colliders: EbbTideFootCollider[] = [
      {
        id: 'shore-entry-terrace',
        shape: 'box',
        center: [-0.24, 0, -1.04],
        size: [1.9, 0.28, 0.48],
        topY: 0.28,
        walkable: true,
        blocking: false,
        surface: 'dry-shore'
      },
      {
        id: 'outer-reef-exit-pad',
        shape: 'box',
        center: [0.24, 0, 1.12],
        size: [1.05, 0.28, 0.44],
        topY: 0.28,
        walkable: true,
        blocking: false,
        surface: 'dry-shore'
      },
      {
        id: 'tide-gauge-pillar',
        shape: 'cylinder',
        center: [0.48, 0, -0.92],
        radius: 0.18,
        topY: 0.88,
        walkable: false,
        blocking: true,
        surface: 'tide-gauge'
      },
      {
        id: 'east-barrier-reef-wall',
        shape: 'box',
        center: [0.9, 0, 0.24],
        size: [0.68, 0.44, 1.48],
        topY: 0.44,
        walkable: false,
        blocking: true,
        surface: 'obstacle-rock'
      }
    ];

    if (isPassable) {
      for (const st of STEPPING_STONES) {
        colliders.push({
          id: st.id,
          shape: 'cylinder',
          center: [st.x, 0, st.z],
          radius: Math.max(st.rx, st.rz) * 0.92,
          topY: st.topY,
          walkable: true,
          blocking: false,
          surface: 'dry-stepping-stone'
        });
      }
    } else {
      for (const st of [STEPPING_STONES[0], STEPPING_STONES[STEPPING_STONES.length - 1]]) {
        colliders.push({
          id: st.id,
          shape: 'cylinder',
          center: [st.x, 0, st.z],
          radius: Math.max(st.rx, st.rz) * 0.9,
          topY: st.topY,
          walkable: true,
          blocking: false,
          surface: 'dry-stepping-stone'
        });
      }
      colliders.push({
        id: 'high-tide-submerged-channel-blocker',
        shape: 'box',
        center: [-0.66, 0, 0.14],
        size: [1.32, this.spec.proportions.highTideWaterY, 1.56],
        topY: this.spec.proportions.highTideWaterY,
        walkable: false,
        blocking: true,
        surface: 'submerged-water'
      });
    }

    const waypoints: Array<[number, number, number]> = isPassable
      ? [
          [-0.24, 0.27, -1.04],
          ...STEPPING_STONES.map((s): [number, number, number] => [s.x, s.topY, s.z]),
          [0.24, 0.28, 1.08]
        ]
      : [];

    return {
      state: this.currentState,
      passable: isPassable,
      footColliders: colliders,
      walkableCorridor: {
        id: 'moon-shell-ebb-tide-path',
        enabled: isPassable,
        width: isPassable ? this.spec.proportions.corridorWidth : 0,
        minElevationY: isPassable ? 0.146 : 0.272,
        maxElevationY: 0.28,
        waypoints
      }
    };
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(feedback.telegraph, 0, 1);
    }
    if (feedback.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(feedback.hitFlash, 0, 1);
    }
  }

  public setTelegraph(weight: number): void {
    this.setSurfaceFeedback({ telegraph: weight });
  }

  public setHitFlash(weight: number): void {
    this.setSurfaceFeedback({ hitFlash: weight });
  }

  public getSocketWorldPosition(
    socket: EbbTidePathSocketName,
    target = new THREE.Vector3()
  ): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): PropBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    const matSet = new Set<THREE.Material>();

    this.root.traverse((obj: THREE.Object3D) => {
      if ((obj as THREE.Bone).isBone) {
        bones += 1;
      }
      if ((obj as THREE.Mesh).isMesh) {
        meshes += 1;
        const mesh = obj as THREE.Mesh;
        const geom = mesh.geometry;
        const triCount = geom.index
          ? geom.index.count / 3
          : (geom.getAttribute('position')?.count ?? 0) / 3;
        triangles += triCount;
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => matSet.add(m));
        } else if (mesh.material) {
          matSet.add(mesh.material);
        }
      }
    });

    return {
      triangles: Math.round(triangles),
      bones,
      materials: matSet.size,
      meshes
    };
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    this.skinnedMesh?.geometry?.dispose();
    this.skeleton?.dispose();
    this.skinnedMesh?.skeleton?.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
    this.emissiveMaterial.dispose();
  }
}

export function createEbbTidePathProp(
  customSpec?: Partial<EbbTidePathAssetSpec>
): EbbTidePathProp {
  return new EbbTidePathProp(customSpec);
}
