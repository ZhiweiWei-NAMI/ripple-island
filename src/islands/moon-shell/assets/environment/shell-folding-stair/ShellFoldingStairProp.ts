import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ShellFoldingStairState = 'folded-up' | 'unfolded-down';

export type ShellFoldingStairBoneName =
  | 'root_ground'
  | 'terrace_base'
  | 'latch_lever'
  | 'stair_hinge_root'
  | 'tread_6'
  | 'riser_6'
  | 'tread_5'
  | 'riser_5'
  | 'tread_4'
  | 'riser_4'
  | 'tread_3'
  | 'riser_3'
  | 'tread_2'
  | 'riser_2'
  | 'tread_1'
  | 'riser_1';

export type ShellFoldingStairSocketName =
  | 'ground'
  | 'bottomLanding'
  | 'topTerrace'
  | 'latchHandle'
  | 'midStairFold'
  | 'bottomStepEdge';

export interface ShellStairFootCollider {
  id: string;
  shape: 'box' | 'cylinder';
  center: [number, number, number];
  size?: [number, number, number];
  radius?: number;
  topY: number;
  walkable: boolean;
  blocking: boolean;
  surface: 'lower-landing' | 'shell-step' | 'upper-terrace' | 'cliff-blocker' | 'latch-post';
}

export interface ShellStairWalkableCorridor {
  id: string;
  enabled: boolean;
  width: number;
  stepCount: number;
  stepRiseMeters: number;
  totalRiseMeters: number;
  waypoints: Array<[number, number, number]>;
}

export interface ShellStairNavigationProxy {
  state: ShellFoldingStairState;
  passable: boolean;
  footColliders: ShellStairFootCollider[];
  walkableCorridor: ShellStairWalkableCorridor;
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

export interface ShellFoldingStairAssetSpec {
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
    terraceHeight: number;
    terraceWidth: number;
    terraceDepth: number;
    shoulderPeakHeight: number;
    stepCount: number;
    stepRise: number;
    stepRun: number;
    totalStairRise: number;
    totalStairRun: number;
    stairWidth: number;
    pleatWingWidth: number;
    paperEdgeThickness: number;
    passableThresholdProgress: number;
  };
  bones: Array<{
    name: ShellFoldingStairBoneName;
    parent: ShellFoldingStairBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    ShellFoldingStairSocketName,
    {
      bone: ShellFoldingStairBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  states: Record<
    ShellFoldingStairState,
    {
      passable: boolean;
      leverPitchRad: number;
      baseTreadFoldPitchRad: number;
      treadFanDeltaRad: number;
      baseRiserFoldPitchRad: number;
      riserFanDeltaRad: number;
      idleBreathAmpRad: number;
      emissiveIntensity: number;
    }
  >;
}

const DEFAULT_SPEC = assetSpecJson as unknown as ShellFoldingStairAssetSpec;

const TREAD_BONES: readonly ShellFoldingStairBoneName[] = [
  'tread_6',
  'tread_5',
  'tread_4',
  'tread_3',
  'tread_2',
  'tread_1'
];

const RISER_BONES: readonly ShellFoldingStairBoneName[] = [
  'riser_6',
  'riser_5',
  'riser_4',
  'riser_3',
  'riser_2',
  'riser_1'
];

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

class StairPapercraftBuilder {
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

  public addPolygonPrismXZ(opts: {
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
    const totalH = Math.max(0.006, opts.topY - opts.bottomY);
    const cutH = Math.min(opts.edgeThickness, totalH);
    const midY = opts.topY - cutH;
    const spread = opts.bottomSpread ?? 0;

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
      const outDir: Vec3Tuple = [dz, 0.04, -dx];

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
          [dz, Math.max(0, spread) * 0.3, -dx],
          shade
        );
      }
    }
  }

  public addClosedBox(opts: {
    boneIndex: number;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    z0: number;
    z1: number;
    topHex: string;
    frontHex: string;
    sideHex: string;
    bottomHex?: string;
    matIndex?: 0 | 1 | 2;
    sideMatIndex?: 0 | 1 | 2;
  }): void {
    const mat = opts.matIndex ?? 0;
    const sMat = opts.sideMatIndex ?? mat;
    const { x0, x1, y0, y1, z0, z1 } = opts;
    const botHex = opts.bottomHex ?? opts.sideHex;

    this.addQuad(mat, opts.boneIndex, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], opts.topHex, [0, 1, 0]);
    this.addQuad(mat, opts.boneIndex, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], botHex, [0, -1, 0]);
    this.addQuad(mat, opts.boneIndex, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], opts.frontHex, [0, 0, 1]);
    this.addQuad(mat, opts.boneIndex, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], opts.frontHex, [0, 0, -1], 0.92);
    this.addQuad(sMat, opts.boneIndex, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], opts.sideHex, [1, 0, 0]);
    this.addQuad(sMat, opts.boneIndex, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], opts.sideHex, [-1, 0, 0], 0.96);
  }

  public addClosedTriPrism(opts: {
    boneIndex: number;
    p0: Vec3Tuple;
    p1: Vec3Tuple;
    p2: Vec3Tuple;
    extrudeVec: Vec3Tuple;
    faceHex: string;
    edgeHex: string;
    faceMat?: 0 | 1 | 2;
    edgeMat?: 0 | 1 | 2;
  }): void {
    const fMat = opts.faceMat ?? 1;
    const eMat = opts.edgeMat ?? 1;
    const [ex, ey, ez] = opts.extrudeVec;
    const q0: Vec3Tuple = [opts.p0[0] + ex, opts.p0[1] + ey, opts.p0[2] + ez];
    const q1: Vec3Tuple = [opts.p1[0] + ex, opts.p1[1] + ey, opts.p1[2] + ez];
    const q2: Vec3Tuple = [opts.p2[0] + ex, opts.p2[1] + ey, opts.p2[2] + ez];

    const cx = (opts.p0[0] + opts.p1[0] + opts.p2[0] + q0[0] + q1[0] + q2[0]) / 6;
    const cy = (opts.p0[1] + opts.p1[1] + opts.p2[1] + q0[1] + q1[1] + q2[1]) / 6;
    const cz = (opts.p0[2] + opts.p1[2] + opts.p2[2] + q0[2] + q1[2] + q2[2]) / 6;

    this.addTri(fMat, opts.boneIndex, opts.p0, opts.p1, opts.p2, opts.faceHex, [-ex, -ey, -ez]);
    this.addTri(fMat, opts.boneIndex, q0, q2, q1, opts.faceHex, [ex, ey, ez]);

    const edges: Array<[Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple]> = [
      [opts.p0, opts.p1, q1, q0],
      [opts.p1, opts.p2, q2, q1],
      [opts.p2, opts.p0, q0, q2]
    ];
    for (const [a, b, c, d] of edges) {
      const mx = (a[0] + b[0] + c[0] + d[0]) * 0.25 - cx;
      const my = (a[1] + b[1] + c[1] + d[1]) * 0.25 - cy;
      const mz = (a[2] + b[2] + c[2] + d[2]) * 0.25 - cz;
      this.addQuad(eMat, opts.boneIndex, a, b, c, d, opts.edgeHex, [mx, my, mz]);
    }
  }
}

export class ShellFoldingStairProp {
  public readonly spec: ShellFoldingStairAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<ShellFoldingStairBoneName, THREE.Bone>;
  public readonly sockets: Record<ShellFoldingStairSocketName, THREE.Object3D>;
  public readonly skeleton: THREE.Skeleton;
  public readonly skinnedMesh: THREE.SkinnedMesh;

  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap = new Map<ShellFoldingStairBoneName, number>();
  private readonly restBonePositions: Record<ShellFoldingStairBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly emissiveMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private currentState: ShellFoldingStairState = 'folded-up';
  private transitionProgress = 0.0;
  private lastAnimTimeSec = 0.0;

  constructor(customSpec?: Partial<ShellFoldingStairAssetSpec>) {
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

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { roughness: 0.88 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { roughness: 0.94 });
    this.emissiveMaterial = createPaperMaterial(this.uniforms, {
      roughness: 0.45,
      emissiveHex: this.spec.palette.latchPearlGlow,
      emissiveIntensity: 0.2
    });

    const bonesMap = {} as Record<ShellFoldingStairBoneName, THREE.Bone>;
    const restMap = {} as Record<ShellFoldingStairBoneName, THREE.Vector3>;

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

    const socketsMap = {} as Record<ShellFoldingStairSocketName, THREE.Object3D>;
    (
      Object.entries(this.spec.sockets) as Array<
        [
          ShellFoldingStairSocketName,
          ShellFoldingStairAssetSpec['sockets'][ShellFoldingStairSocketName]
        ]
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

  private boneIdx(name: ShellFoldingStairBoneName): number {
    return this.boneIndexMap.get(name) ?? 0;
  }

  private buildMergedSkinnedGeometry(): THREE.BufferGeometry {
    const builder = new StairPapercraftBuilder();
    const pal = this.spec.palette;
    const prop = this.spec.proportions;
    const edgeT = prop.paperEdgeThickness;

    const bBase = this.boneIdx('terrace_base');
    const bLatch = this.boneIdx('latch_lever');

    // 1. Honey-gold sandstone cliff terrace pedestal (y = 0 -> 0.96 m, z in [-0.74, 0.12])
    const cliffLoop: Pt2[] = [
      [-0.74, 0.12],
      [0.74, 0.12],
      [0.78, -0.26],
      [0.64, -0.7],
      [0.0, -0.78],
      [-0.64, -0.7],
      [-0.78, -0.26]
    ];
    builder.addPolygonPrismXZ({
      boneIndex: bBase,
      loop: cliffLoop,
      bottomY: 0.0,
      topY: prop.terraceHeight,
      edgeThickness: edgeT,
      topHex: pal.sandstoneHighlight,
      sideHex: pal.sandstoneShade,
      edgeHex: pal.paperWhiteEdge,
      bottomSpread: 0.05
    });

    for (const side of [-1, 1] as const) {
      const ledgeLoop: Pt2[] = [
        [side * 0.48, 0.13],
        [side * 0.77, 0.12],
        [side * 0.82, -0.24],
        [side * 0.56, -0.28]
      ];
      builder.addPolygonPrismXZ({
        boneIndex: bBase,
        loop: ledgeLoop,
        bottomY: 0.0,
        topY: 0.52,
        edgeThickness: 0.014,
        topHex: pal.sandstoneGold,
        sideHex: pal.sandstoneDeep,
        edgeHex: pal.paperWhiteEdge,
        bottomSpread: 0.03
      });
    }

    // 2. Sculpted Pearl-Shell Dorsal Rib Buttresses (珠贝背棱) flanking the central 0.90 m stair notch
    for (const side of [-1, 1] as const) {
      const shoulderLoop: Pt2[] = [
        [side * 0.46, 0.11],
        [side * 0.73, 0.11],
        [side * 0.74, -0.34],
        [side * 0.48, -0.38]
      ];
      builder.addPolygonPrismXZ({
        boneIndex: bBase,
        loop: shoulderLoop,
        bottomY: 0.96,
        topY: 1.11,
        edgeThickness: 0.014,
        topHex: pal.sandstoneGold,
        sideHex: pal.sandstoneShade,
        edgeHex: pal.paperWhiteEdge
      });

      for (let r = 0; r < 3; r++) {
        const zOff = -0.02 - r * 0.11;
        const ribPeakY = 1.24 - r * 0.035;
        const xIn = side * (0.47 + r * 0.02);
        const xOut = side * (0.71 - r * 0.015);
        const ribLoop: Pt2[] = [
          [xIn, zOff + 0.042],
          [xOut, zOff + 0.036],
          [xOut, zOff - 0.036],
          [xIn, zOff - 0.042]
        ];
        builder.addPolygonPrismXZ({
          boneIndex: bBase,
          loop: ribLoop,
          bottomY: 1.1,
          topY: ribPeakY,
          edgeThickness: 0.012,
          topHex: r % 2 === 0 ? pal.nacreTreadLight : pal.nacreFluteWarm,
          sideHex: pal.nacreRiserShade,
          edgeHex: pal.paperWhiteEdge
        });
      }
    }

    // Three vertical radiating pearl-sandstone dorsal shell ribs on the rear cliff face (-Z back silhouette)
    for (const rSpec of [
      { x: -0.34, z: -0.74, h: 0.94, w: 0.11 },
      { x: 0.0, z: -0.79, h: 0.95, w: 0.13 },
      { x: 0.34, z: -0.74, h: 0.94, w: 0.11 }
    ]) {
      builder.addPolygonPrismXZ({
        boneIndex: bBase,
        loop: [
          [rSpec.x - rSpec.w, rSpec.z + 0.06],
          [rSpec.x + rSpec.w, rSpec.z + 0.06],
          [rSpec.x + rSpec.w * 0.72, rSpec.z - 0.07],
          [rSpec.x - rSpec.w * 0.72, rSpec.z - 0.07]
        ],
        bottomY: 0.04,
        topY: rSpec.h,
        edgeThickness: 0.014,
        topHex: pal.nacreFluteWarm,
        sideHex: pal.nacreRiserShade,
        edgeHex: pal.paperWhiteEdge,
        bottomSpread: 0.03
      });
    }

    // Two faceted sandstone blocks atop the rear terrace
    builder.addPolygonPrismXZ({
      boneIndex: bBase,
      loop: [
        [-0.44, -0.46],
        [-0.24, -0.44],
        [-0.22, -0.64],
        [-0.46, -0.66]
      ],
      bottomY: 0.96,
      topY: 1.13,
      edgeThickness: 0.012,
      topHex: pal.nacreFluteWarm,
      sideHex: pal.sandstoneShade,
      edgeHex: pal.paperWhiteEdge
    });
    builder.addPolygonPrismXZ({
      boneIndex: bBase,
      loop: [
        [0.22, -0.46],
        [0.44, -0.44],
        [0.46, -0.65],
        [0.24, -0.67]
      ],
      bottomY: 0.96,
      topY: 1.16,
      edgeThickness: 0.012,
      topHex: pal.sandstoneHighlight,
      sideHex: pal.sandstoneShade,
      edgeHex: pal.paperWhiteEdge
    });

    // 3. Lower landing sandy stone threshold apron (y = 0 -> 0.022 m)
    const apronLoop: Pt2[] = [
      [-0.54, 1.36],
      [0.54, 1.36],
      [0.58, 0.1],
      [-0.58, 0.1]
    ];
    builder.addPolygonPrismXZ({
      boneIndex: bBase,
      loop: apronLoop,
      bottomY: 0.0,
      topY: 0.022,
      edgeThickness: 0.008,
      topHex: pal.nacreRiserShade,
      sideHex: pal.sandstoneShade,
      edgeHex: pal.paperWhiteEdge
    });

    // 4. Side shell latch mounting housing on right cliff wall + articulated `latch_lever`
    builder.addClosedBox({
      boneIndex: bBase,
      x0: 0.72,
      x1: 0.81,
      y0: 0.5,
      y1: 0.66,
      z0: -0.06,
      z1: 0.1,
      topHex: pal.sandstoneHighlight,
      frontHex: pal.sandstoneGold,
      sideHex: pal.sandstoneDeep
    });

    builder.addClosedBox({
      boneIndex: bLatch,
      x0: 0.01,
      x1: 0.055,
      y0: -0.03,
      y1: 0.27,
      z0: -0.024,
      z1: 0.024,
      topHex: pal.sandstoneHighlight,
      frontHex: pal.latchTimber,
      sideHex: pal.sandstoneDeep
    });

    const shellKnobLoop: Pt2[] = [
      [0.005, -0.02],
      [0.075, -0.068],
      [0.092, 0.0],
      [0.075, 0.068],
      [0.005, 0.02]
    ];
    builder.addPolygonPrismXZ({
      boneIndex: bLatch,
      loop: shellKnobLoop,
      bottomY: 0.24,
      topY: 0.34,
      edgeThickness: 0.014,
      topHex: pal.nacreTreadLight,
      sideHex: pal.nacreRiserShade,
      edgeHex: pal.paperWhiteEdge,
      closeBottom: true
    });
    builder.addClosedBox({
      boneIndex: bLatch,
      x0: 0.052,
      x1: 0.098,
      y0: 0.272,
      y1: 0.312,
      z0: -0.022,
      z1: 0.022,
      topHex: pal.latchPearlGlow,
      frontHex: pal.latchPearlGlow,
      sideHex: pal.latchPearlGlow,
      matIndex: 2
    });

    // 5. Six-step Accordion-Hinged Mother-of-Pearl Origami Staircase (`tread_6..1` + `riser_6..1`)
    const halfW = prop.stairWidth * 0.5;
    const run = prop.stepRun;
    const rise = prop.stepRise;
    const wingW = prop.pleatWingWidth;

    for (let idx = 0; idx < 6; idx++) {
      const bTread = this.boneIdx(TREAD_BONES[idx]);
      const bRiser = this.boneIdx(RISER_BONES[idx]);
      const hw = halfW - idx * 0.003;

      const treadOuterLoop: Pt2[] = [
        [-hw, 0.005],
        [-hw, run - 0.012],
        [-hw * 0.45, run],
        [hw * 0.45, run],
        [hw, run - 0.012],
        [hw, 0.005]
      ];
      builder.addPolygonPrismXZ({
        boneIndex: bTread,
        loop: treadOuterLoop,
        bottomY: -0.018,
        topY: 0.0,
        edgeThickness: 0.011,
        topHex: idx % 2 === 0 ? pal.nacreTreadLight : pal.nacreFluteWarm,
        sideHex: pal.nacreRiserShade,
        edgeHex: pal.paperWhiteEdge,
        closeBottom: true
      });

      builder.addClosedTriPrism({
        boneIndex: bTread,
        p0: [-hw, -0.002, 0.014],
        p1: [-hw - wingW, -0.036, run * 0.62],
        p2: [-hw, -0.002, run - 0.01],
        extrudeVec: [0, -0.01, 0],
        faceHex: pal.origamiPleatWhite,
        edgeHex: pal.paperWhiteEdge,
        faceMat: 1,
        edgeMat: 1
      });
      builder.addClosedTriPrism({
        boneIndex: bTread,
        p0: [hw, -0.002, 0.014],
        p1: [hw, -0.002, run - 0.01],
        p2: [hw + wingW, -0.036, run * 0.62],
        extrudeVec: [0, -0.01, 0],
        faceHex: pal.origamiPleatWhite,
        edgeHex: pal.paperWhiteEdge,
        faceMat: 1,
        edgeMat: 1
      });

      const rHw = hw - 0.006;
      builder.addClosedBox({
        boneIndex: bRiser,
        x0: -rHw,
        x1: rHw,
        y0: -rise + 0.004,
        y1: -0.018,
        z0: -0.016,
        z1: 0.0,
        topHex: pal.paperWhiteEdge,
        frontHex: pal.nacreRiserShade,
        sideHex: pal.paperWhiteEdge,
        bottomHex: pal.nacreCreaseTan,
        matIndex: 0,
        sideMatIndex: 1
      });

      builder.addClosedTriPrism({
        boneIndex: bRiser,
        p0: [-rHw, -0.02, -0.002],
        p1: [-rHw - wingW * 0.92, -rise * 0.48, -0.042],
        p2: [-rHw, -rise + 0.012, -0.002],
        extrudeVec: [0, 0, -0.01],
        faceHex: pal.origamiPleatWhite,
        edgeHex: pal.paperWhiteEdge,
        faceMat: 1,
        edgeMat: 1
      });
      builder.addClosedTriPrism({
        boneIndex: bRiser,
        p0: [rHw, -0.02, -0.002],
        p1: [rHw, -rise + 0.012, -0.002],
        p2: [rHw + wingW * 0.92, -rise * 0.48, -0.042],
        extrudeVec: [0, 0, -0.01],
        faceHex: pal.origamiPleatWhite,
        edgeHex: pal.paperWhiteEdge,
        faceMat: 1,
        edgeMat: 1
      });
    }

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
    const foldedCfg = this.spec.states['folded-up'];
    const unfoldedCfg = this.spec.states['unfolded-down'];

    this.bones.root_ground.position.copy(this.restBonePositions.root_ground);
    this.bones.root_ground.rotation.set(0, 0, 0);

    const leverT = THREE.MathUtils.clamp(p / 0.32, 0, 1);
    const leverEase = leverT * leverT * (3 - 2 * leverT);
    const breathPhase = timeSec * 1.4;
    const leverOsc = Math.sin(breathPhase) * 0.015 * (1 - leverEase);
    this.bones.latch_lever.rotation.set(
      THREE.MathUtils.lerp(foldedCfg.leverPitchRad, unfoldedCfg.leverPitchRad, leverEase) + leverOsc,
      0,
      0
    );

    const idleAmp = THREE.MathUtils.lerp(
      foldedCfg.idleBreathAmpRad,
      unfoldedCfg.idleBreathAmpRad,
      p
    );

    let parentWorldPitch = 0.0;
    this.bones.stair_hinge_root.rotation.set(0, 0, 0);

    for (let idx = 0; idx < 6; idx++) {
      const startP = 0.06 + idx * 0.068;
      const spanP = 1.0 - startP;
      const rawStepU = THREE.MathUtils.clamp((p - startP) / spanP, 0, 1);
      const stepEase = rawStepU * rawStepU * (3 - 2 * rawStepU);

      const foldTreadPitch = foldedCfg.baseTreadFoldPitchRad + idx * foldedCfg.treadFanDeltaRad;
      const foldRiserPitch = foldedCfg.baseRiserFoldPitchRad + idx * foldedCfg.riserFanDeltaRad;

      const breathOffset =
        Math.sin(breathPhase + idx * 0.35) * idleAmp * (1.0 - stepEase * 0.85);

      const worldTreadPitch =
        THREE.MathUtils.lerp(foldTreadPitch, unfoldedCfg.baseTreadFoldPitchRad, stepEase) +
        breathOffset;
      const worldRiserPitch =
        THREE.MathUtils.lerp(foldRiserPitch, unfoldedCfg.baseRiserFoldPitchRad, stepEase) -
        breathOffset * 0.5;

      const treadBone = this.bones[TREAD_BONES[idx]];
      const riserBone = this.bones[RISER_BONES[idx]];

      treadBone.rotation.set(worldTreadPitch - parentWorldPitch, 0, 0);
      riserBone.rotation.set(worldRiserPitch - worldTreadPitch, 0, 0);
      parentWorldPitch = worldRiserPitch;
    }

    const smoothP = p * p * (3 - 2 * p);
    this.emissiveMaterial.emissiveIntensity = THREE.MathUtils.lerp(
      foldedCfg.emissiveIntensity,
      unfoldedCfg.emissiveIntensity,
      smoothP
    );

    this.root.updateMatrixWorld(true);
  }

  public setState(state: ShellFoldingStairState): void {
    this.currentState = state;
    this.transitionProgress = state === 'unfolded-down' ? 1.0 : 0.0;
    this.applyPose(this.lastAnimTimeSec);
  }

  public getState(): ShellFoldingStairState {
    return this.currentState;
  }

  public setTransitionProgress(progress: number): void {
    this.transitionProgress = THREE.MathUtils.clamp(progress, 0, 1);
    this.currentState =
      this.transitionProgress >= this.spec.proportions.passableThresholdProgress
        ? 'unfolded-down'
        : 'folded-up';
    this.applyPose(this.lastAnimTimeSec);
  }

  public getTransitionProgress(): number {
    return this.transitionProgress;
  }

  public sampleAnimation(timeSec: number): void {
    this.lastAnimTimeSec = Number.isFinite(timeSec) ? timeSec : 0;
    this.applyPose(this.lastAnimTimeSec);
  }

  public getNavigationProxy(): ShellStairNavigationProxy {
    const isPassable = this.currentState === 'unfolded-down';
    const prop = this.spec.proportions;

    const colliders: ShellStairFootCollider[] = [
      {
        id: 'lower-landing-apron',
        shape: 'box',
        center: [0, 0, 0.74],
        size: [1.1, 0.022, 1.24],
        topY: 0.022,
        walkable: true,
        blocking: false,
        surface: 'lower-landing'
      },
      {
        id: 'left-pearl-shoulder-buttress',
        shape: 'box',
        center: [-0.6, 0, -0.14],
        size: [0.3, prop.shoulderPeakHeight, 0.54],
        topY: prop.shoulderPeakHeight,
        walkable: false,
        blocking: true,
        surface: 'cliff-blocker'
      },
      {
        id: 'right-pearl-shoulder-buttress',
        shape: 'box',
        center: [0.6, 0, -0.14],
        size: [0.3, prop.shoulderPeakHeight, 0.54],
        topY: prop.shoulderPeakHeight,
        walkable: false,
        blocking: true,
        surface: 'cliff-blocker'
      },
      {
        id: 'latch-lever-post',
        shape: 'cylinder',
        center: [0.78, 0, 0.02],
        radius: 0.12,
        topY: 0.92,
        walkable: false,
        blocking: true,
        surface: 'latch-post'
      }
    ];

    if (!isPassable) {
      colliders.push({
        id: 'folded-cliff-wall-blocker',
        shape: 'box',
        center: [0, 0, -0.28],
        size: [1.48, prop.shoulderPeakHeight, 0.96],
        topY: prop.terraceHeight,
        walkable: false,
        blocking: true,
        surface: 'cliff-blocker'
      });
    } else {
      colliders.push({
        id: 'upper-sandstone-terrace',
        shape: 'box',
        center: [0, 0, -0.32],
        size: [0.9, prop.terraceHeight, 0.88],
        topY: prop.terraceHeight,
        walkable: true,
        blocking: false,
        surface: 'upper-terrace'
      });

      for (let stepNum = 1; stepNum <= 6; stepNum++) {
        const idxFromTop = 6 - stepNum;
        const zCenter = 0.12 + (idxFromTop + 0.5) * prop.stepRun;
        const stepTopY = stepNum * prop.stepRise;
        colliders.push({
          id: `shell-step-${stepNum}`,
          shape: 'box',
          center: [0, 0, Number(zCenter.toFixed(3))],
          size: [prop.stairWidth, Number(stepTopY.toFixed(3)), prop.stepRun],
          topY: Number(stepTopY.toFixed(3)),
          walkable: true,
          blocking: false,
          surface: 'shell-step'
        });
      }
    }

    const waypoints: Array<[number, number, number]> = isPassable
      ? [
          [0, 0.022, 1.34],
          [0, 0.16, 1.165],
          [0, 0.32, 0.975],
          [0, 0.48, 0.785],
          [0, 0.64, 0.595],
          [0, 0.8, 0.405],
          [0, 0.96, 0.215],
          [0, 0.96, -0.34]
        ]
      : [];

    return {
      state: this.currentState,
      passable: isPassable,
      footColliders: colliders,
      walkableCorridor: {
        id: 'moon-shell-folding-stair-corridor',
        enabled: isPassable,
        width: isPassable ? prop.stairWidth : 0,
        stepCount: prop.stepCount,
        stepRiseMeters: prop.stepRise,
        totalRiseMeters: prop.totalStairRise,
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
    socket: ShellFoldingStairSocketName,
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

export function createShellFoldingStairProp(
  customSpec?: Partial<ShellFoldingStairAssetSpec>
): ShellFoldingStairProp {
  return new ShellFoldingStairProp(customSpec);
}
