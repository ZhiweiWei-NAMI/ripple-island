import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ThreeChimesState = 'idle' | 'chime-struck' | 'solved-harmony';
export type ChimeSizeId = 'small' | 'medium' | 'large';

export type ThreeChimesBoneName =
  | 'root_ground'
  | 'frame_beam'
  | 'mallet'
  | 'bell_small'
  | 'clapper_small'
  | 'bell_medium'
  | 'clapper_medium'
  | 'bell_large'
  | 'clapper_large'
  | 'crystal_small'
  | 'crystal_medium'
  | 'crystal_large';

export type ThreeChimesSocketName =
  | 'ground'
  | 'malletHead'
  | 'chimeSmallHit'
  | 'chimeMediumHit'
  | 'chimeLargeHit'
  | 'clapperSmallTip'
  | 'clapperMediumTip'
  | 'clapperLargeTip'
  | 'harmonyCrest';

export interface ChimePhysicsSpec {
  pitchLabel: string;
  scale: number;
  freqHz: number;
  damping: number;
  maxSwingRad: number;
  clapperCounterRatio: number;
}

export interface ThreeChimesAssetSpec {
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
    totalHeight: number;
    beamCenterY: number;
    beamBottomY: number;
    beamHalfSpanX: number;
    postBaseX: number;
    postTopX: number;
    smallScale: number;
    mediumScale: number;
    largeScale: number;
    smallX: number;
    mediumX: number;
    largeX: number;
    malletPos: [number, number, number];
    malletYawRad: number;
  };
  chimePhysics: Record<ChimeSizeId, ChimePhysicsSpec>;
  navigation: {
    passable: boolean;
    footColliders: Array<{
      id: string;
      shape: 'cylinder';
      center: [number, number, number];
      radius: number;
      height: number;
    }>;
    walkableCorridor: {
      frontInteractionZ: number;
      frontClearCorridorZ: [number, number];
      rearClearCorridorZ: [number, number];
      lateralSpanX: [number, number];
    };
  };
  bones: Array<{
    name: ThreeChimesBoneName;
    parent: ThreeChimesBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    ThreeChimesSocketName,
    {
      bone: ThreeChimesBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  states: {
    idle: {
      ambientSwayRad: number;
      emissiveColor: string;
      emissiveIntensity: number;
    };
    'chime-struck': {
      defaultCascadeOffsetsSec: [number, number, number];
      emissiveColor: string;
      emissiveIntensity: number;
    };
    'solved-harmony': {
      harmonySwayRad: number;
      harmonyHz: number;
      emissiveColor: string;
      emissiveIntensity: number;
    };
  };
}

export interface SurfaceFeedbackState {
  telegraph?: number;
  hitFlash?: number;
}

export interface PropFootCollider {
  id: string;
  shape: 'cylinder';
  center: [number, number, number];
  radius: number;
  height: number;
  r: number;
  h: number;
}

export interface ThreeChimesNavigationProxy {
  state: ThreeChimesState;
  passable: boolean;
  footColliders: PropFootCollider[];
  walkableCorridor: {
    frontInteractionZ: number;
    frontClearCorridorZ: [number, number];
    rearClearCorridorZ: [number, number];
    lateralSpanX: [number, number];
  };
}

export interface PropBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
}

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

type MatSlot = 0 | 1 | 2;

interface SkinBucket {
  pos: number[];
  norm: number[];
  col: number[];
  si: number[];
  sw: number[];
}

export const assetSpec = assetSpecJson as unknown as ThreeChimesAssetSpec;

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: {
    name: string;
    flatShading: boolean;
    roughness: number;
    metalness?: number;
    emissiveHex?: string;
    emissiveIntensity?: number;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    name: opts.name,
    color: 0xffffff,
    vertexColors: true,
    side: THREE.FrontSide,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: opts.metalness ?? 0.08,
    emissive: opts.emissiveHex ? new THREE.Color(opts.emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0.0
  });

  mat.onBeforeCompile = (shader: {
    uniforms: Record<string, { value: unknown }>;
    fragmentShader: string;
  }) => {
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
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.55;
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

export class ThreeChimesProp {
  public readonly spec: ThreeChimesAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<ThreeChimesBoneName, THREE.Bone>;
  public readonly sockets: Record<ThreeChimesSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly emissiveMaterial: THREE.MeshStandardMaterial;

  public skinnedMesh!: THREE.SkinnedMesh;
  public skeleton!: THREE.Skeleton;

  private readonly uniforms: SurfaceUniforms;
  private readonly restBonePos: Record<ThreeChimesBoneName, THREE.Vector3>;
  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap = new Map<THREE.Bone, number>();
  private readonly buckets: [SkinBucket, SkinBucket, SkinBucket] = [
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] }
  ];
  private readonly colorCache = new Map<string, THREE.Color>();

  private currentState: ThreeChimesState = 'idle';
  private previousState: ThreeChimesState = 'idle';
  private transitionProgress = 1.0;
  private lastTimeSec = 0;

  private readonly strikeTimestamps: Record<ChimeSizeId, number | null> = {
    small: null,
    medium: null,
    large: null
  };
  private primaryStruckChime: ChimeSizeId | null = null;
  private explicitStrikeMode = false;

  constructor(customSpec?: Partial<ThreeChimesAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...assetSpec,
          ...customSpec,
          palette: { ...assetSpec.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...assetSpec.proportions, ...(customSpec.proportions ?? {}) },
          chimePhysics: { ...assetSpec.chimePhysics, ...(customSpec.chimePhysics ?? {}) },
          states: { ...assetSpec.states, ...(customSpec.states ?? {}) }
        } as ThreeChimesAssetSpec)
      : assetSpec;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, {
      name: 'three_chimes_surface',
      flatShading: true,
      roughness: 0.82,
      metalness: 0.14
    });

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      name: 'three_chimes_cut_edge',
      flatShading: true,
      roughness: 0.9,
      metalness: 0.02,
      emissiveHex: this.spec.palette.paperWhiteEdge,
      emissiveIntensity: 0.2
    });

    this.emissiveMaterial = createPaperMaterial(this.uniforms, {
      name: 'three_chimes_emissive',
      flatShading: true,
      roughness: 0.34,
      metalness: 0.18,
      emissiveHex: this.spec.states.idle.emissiveColor,
      emissiveIntensity: this.spec.states.idle.emissiveIntensity
    });

    const boneMap = {} as Record<ThreeChimesBoneName, THREE.Bone>;
    const restMap = {} as Record<ThreeChimesBoneName, THREE.Vector3>;
    for (const bDef of this.spec.bones) {
      const bone = new THREE.Bone();
      bone.name = bDef.name;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bDef.name] = bone.position.clone();
      this.boneIndexMap.set(bone, this.boneList.length);
      this.boneList.push(bone);
      boneMap[bDef.name] = bone;
      if (bDef.parent) {
        boneMap[bDef.parent].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePos = restMap;

    const socketMap = {} as Record<ThreeChimesSocketName, THREE.Object3D>;
    for (const [key, sDef] of Object.entries(this.spec.sockets)) {
      const sName = key as ThreeChimesSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.root.updateMatrixWorld(true);
    this.buildAllParts();
    this.finalizeSkinnedMesh();
    this.sampleAnimation(0);
  }

  private col(hex: string): THREE.Color {
    let c = this.colorCache.get(hex);
    if (!c) {
      c = new THREE.Color(hex);
      this.colorCache.set(hex, c);
    }
    return c;
  }

  private emitTriWorld(
    bone: THREE.Bone,
    slot: MatSlot,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ca: THREE.Color,
    cb?: THREE.Color,
    cc?: THREE.Color
  ): void {
    const boneIdx = this.boneIndexMap.get(bone) ?? 0;
    const wm = bone.matrixWorld;
    const p0 = a.clone().applyMatrix4(wm);
    const p1 = b.clone().applyMatrix4(wm);
    const p2 = c.clone().applyMatrix4(wm);

    const e1 = new THREE.Vector3().subVectors(p1, p0);
    const e2 = new THREE.Vector3().subVectors(p2, p0);
    const n = new THREE.Vector3().crossVectors(e1, e2);
    const lenSq = n.lengthSq();
    if (lenSq < 1e-11 || !Number.isFinite(lenSq)) return;
    n.multiplyScalar(1 / Math.sqrt(lenSq));

    const bucket = this.buckets[slot];
    const c1 = cb ?? ca;
    const c2 = cc ?? ca;
    bucket.pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    bucket.norm.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    bucket.col.push(ca.r, ca.g, ca.b, c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
    for (let k = 0; k < 3; k++) {
      bucket.si.push(boneIdx, 0, 0, 0);
      bucket.sw.push(1, 0, 0, 0);
    }
  }

  private emitQuadWorld(
    bone: THREE.Bone,
    slot: MatSlot,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    hex: string
  ): void {
    const color = this.col(hex);
    this.emitTriWorld(bone, slot, a, b, c, color);
    this.emitTriWorld(bone, slot, a, c, d, color);
  }

  private addTaperedQuadPrism(
    bone: THREE.Bone,
    opts: {
      y0: number;
      y1: number;
      bCx: number;
      bCz: number;
      bHx: number;
      bHz: number;
      tCx?: number;
      tCz?: number;
      tHx?: number;
      tHz?: number;
      yawRad?: number;
      sideSlot?: MatSlot;
      sideColors: [string, string, string, string];
      topSlot?: MatSlot | null;
      topColor?: string;
      bottomCap?: boolean;
      bottomColor?: string;
      bevelH?: number;
      bevelColor?: string;
    }
  ): void {
    const yaw = opts.yawRad ?? 0;
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const tCx = opts.tCx ?? opts.bCx;
    const tCz = opts.tCz ?? opts.bCz;
    const tHx = opts.tHx ?? opts.bHx;
    const tHz = opts.tHz ?? opts.bHz;

    const mkLoop = (cx: number, cz: number, y: number, hx: number, hz: number) => {
      const pts: Array<[number, number]> = [
        [hx, -hz],
        [hx, hz],
        [-hx, hz],
        [-hx, -hz]
      ];
      return pts.map(
        ([lx, lz]) => new THREE.Vector3(cx + lx * cs - lz * sn, y, cz + lx * sn + lz * cs)
      );
    };

    const low = mkLoop(opts.bCx, opts.bCz, opts.y0, opts.bHx, opts.bHz);
    const sideSlot = opts.sideSlot ?? 0;

    let upperMain = mkLoop(tCx, tCz, opts.y1, tHx, tHz);
    if (opts.bevelH && opts.bevelColor) {
      const f = THREE.MathUtils.clamp((opts.y1 - opts.bevelH - opts.y0) / (opts.y1 - opts.y0), 0.1, 0.96);
      const mCx = THREE.MathUtils.lerp(opts.bCx, tCx, f);
      const mCz = THREE.MathUtils.lerp(opts.bCz, tCz, f);
      const mHx = THREE.MathUtils.lerp(opts.bHx, tHx, f);
      const mHz = THREE.MathUtils.lerp(opts.bHz, tHz, f);
      const mid = mkLoop(mCx, mCz, opts.y1 - opts.bevelH, mHx, mHz);
      upperMain = mkLoop(tCx, tCz, opts.y1, tHx * 0.94, tHz * 0.94);

      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        this.emitQuadWorld(bone, sideSlot, low[i], mid[i], mid[j], low[j], opts.sideColors[i]);
        this.emitQuadWorld(bone, 1, mid[i], upperMain[i], upperMain[j], mid[j], opts.bevelColor);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        this.emitQuadWorld(bone, sideSlot, low[i], upperMain[i], upperMain[j], low[j], opts.sideColors[i]);
      }
    }

    if (opts.topSlot !== null && opts.topColor) {
      this.emitQuadWorld(
        bone,
        opts.topSlot ?? 0,
        upperMain[0],
        upperMain[3],
        upperMain[2],
        upperMain[1],
        opts.topColor
      );
    }
    if (opts.bottomCap) {
      this.emitQuadWorld(
        bone,
        0,
        low[0],
        low[1],
        low[2],
        low[3],
        opts.bottomColor ?? opts.sideColors[1]
      );
    }
  }

  private addAxialDrum(
    bone: THREE.Bone,
    opts: {
      axis: 'X' | 'Y' | 'Z';
      cx?: number;
      cy?: number;
      cz?: number;
      sides: number;
      rotRad?: number;
      stops: Array<{ t: number; r: number }>;
      bands: Array<{ slot: MatSlot; colors: string[] }>;
      startCapColor?: string | null;
      startCapSlot?: MatSlot;
      endCapColor?: string | null;
      endCapSlot?: MatSlot;
    }
  ): void {
    const cx = opts.cx ?? 0;
    const cy = opts.cy ?? 0;
    const cz = opts.cz ?? 0;
    const n = opts.sides;
    const rot = opts.rotRad ?? Math.PI / n;

    const u =
      opts.axis === 'Y'
        ? new THREE.Vector3(0, 0, 1)
        : opts.axis === 'X'
          ? new THREE.Vector3(0, 1, 0)
          : new THREE.Vector3(1, 0, 0);
    const v =
      opts.axis === 'Y'
        ? new THREE.Vector3(1, 0, 0)
        : opts.axis === 'X'
          ? new THREE.Vector3(0, 0, 1)
          : new THREE.Vector3(0, 1, 0);
    const axisVec =
      opts.axis === 'Y'
        ? new THREE.Vector3(0, 1, 0)
        : opts.axis === 'X'
          ? new THREE.Vector3(1, 0, 0)
          : new THREE.Vector3(0, 0, 1);

    const rings: THREE.Vector3[][] = opts.stops.map((st) => {
      const arr: THREE.Vector3[] = [];
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * Math.PI * 2;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const p = new THREE.Vector3(cx, cy, cz)
          .addScaledVector(axisVec, st.t)
          .addScaledVector(u, cs * st.r)
          .addScaledVector(v, sn * st.r);
        arr.push(p);
      }
      return arr;
    });

    for (let sIdx = 0; sIdx < opts.stops.length - 1; sIdx++) {
      const band = opts.bands[Math.min(sIdx, opts.bands.length - 1)];
      const r0 = rings[sIdx];
      const r1 = rings[sIdx + 1];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const hex = band.colors[i % band.colors.length];
        this.emitQuadWorld(bone, band.slot, r0[i], r0[j], r1[j], r1[i], hex);
      }
    }

    if (opts.startCapColor && opts.stops[0].r > 1e-4) {
      const sc = new THREE.Vector3(cx, cy, cz).addScaledVector(axisVec, opts.stops[0].t);
      const r0 = rings[0];
      const cStart = this.col(opts.startCapColor);
      const slotS = opts.startCapSlot ?? 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.emitTriWorld(bone, slotS, sc, r0[j], r0[i], cStart);
      }
    }

    const last = opts.stops.length - 1;
    if (opts.endCapColor && opts.stops[last].r > 1e-4) {
      const ec = new THREE.Vector3(cx, cy, cz).addScaledVector(axisVec, opts.stops[last].t);
      const rEnd = rings[last];
      const cEnd = this.col(opts.endCapColor);
      const slotE = opts.endCapSlot ?? 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.emitTriWorld(bone, slotE, ec, rEnd[i], rEnd[j], cEnd);
      }
    }
  }

  private addBipyramid(
    bone: THREE.Bone,
    sides: number,
    yBot: number,
    yEq: number,
    yTop: number,
    rEq: number,
    slot: MatSlot,
    colors: [string, string]
  ): void {
    const bot = new THREE.Vector3(0, yBot, 0);
    const top = new THREE.Vector3(0, yTop, 0);
    const eq: THREE.Vector3[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      eq.push(new THREE.Vector3(Math.sin(a) * rEq, yEq, Math.cos(a) * rEq));
    }
    const cA = this.col(colors[0]);
    const cB = this.col(colors[1]);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const colF = i % 2 === 0 ? cA : cB;
      this.emitTriWorld(bone, slot, eq[i], eq[j], top, colF);
      this.emitTriWorld(bone, slot, eq[j], eq[i], bot, colF);
    }
  }

  private addGrassBlade(
    bone: THREE.Bone,
    baseX: number,
    baseZ: number,
    tipOffset: [number, number, number],
    halfW: number,
    yawRad: number,
    frontHex: string,
    backHex: string
  ): void {
    const cs = Math.cos(yawRad);
    const sn = Math.sin(yawRad);
    const pL = new THREE.Vector3(baseX - halfW * cs, 0.002, baseZ - halfW * sn);
    const pR = new THREE.Vector3(baseX + halfW * cs, 0.002, baseZ + halfW * sn);
    const pB = new THREE.Vector3(baseX + sn * halfW * 0.75, 0.002, baseZ - cs * halfW * 0.75);
    const tip = new THREE.Vector3(baseX + tipOffset[0], tipOffset[1], baseZ + tipOffset[2]);

    const cFront = this.col(frontHex);
    const cBack = this.col(backHex);
    this.emitTriWorld(bone, 0, pL, pR, tip, cFront);
    this.emitTriWorld(bone, 0, pR, pB, tip, cBack);
    this.emitTriWorld(bone, 0, pB, pL, tip, cBack);
  }

  private buildOctagonalChime(
    bellBone: THREE.Bone,
    clapperBone: THREE.Bone,
    rank: ChimeSizeId,
    scale: number
  ): void {
    const p = this.spec.palette;
    const wideFactor = rank === 'large' ? 1.05 : 1.0;
    const skirtFlare = rank === 'large' ? 1.15 : rank === 'medium' ? 1.02 : 0.96;

    // 1. Golden vertical suspension shackle loop clasping underside of crossbeam
    this.addTaperedQuadPrism(bellBone, {
      y0: -0.155 * scale,
      y1: 0.014,
      bCx: 0,
      bCz: 0,
      bHx: 0.026 * scale,
      bHz: 0.036 * scale,
      tHx: 0.032 * scale,
      tHz: 0.048 * scale,
      sideColors: [p.bellBronze, p.bellHoneyGold, p.bellBronze, p.bellHoneyGold],
      topSlot: null
    });

    // 2. Sculpted Octagonal Origami Bell Profile
    const n = 8;
    const rot = Math.PI / 8;

    let profile: Array<{ y: number; r: number }>;
    let bandSpecs: Array<{ slot: MatSlot; colors: string[] }>;

    if (rank === 'small') {
      profile = [
        { y: -0.145 * scale, r: 0.068 * scale },
        { y: -0.185 * scale, r: 0.095 * scale },
        { y: -0.222 * scale, r: 0.174 * scale },
        { y: -0.242 * scale, r: 0.162 * scale },
        { y: -0.445 * scale, r: 0.194 * scale },
        { y: -0.598 * scale, r: 0.274 * scale * skirtFlare },
        { y: -0.625 * scale, r: 0.266 * scale * skirtFlare }
      ];
      bandSpecs = [
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 1, colors: [p.paperWhiteEdge] },
        { slot: 0, colors: [p.bellBronze, p.bellHoneyGold] },
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 0, colors: [p.bellBronze, p.bellHoneyGold] },
        { slot: 1, colors: [p.paperWhiteEdge] }
      ];
    } else if (rank === 'medium') {
      profile = [
        { y: -0.145 * scale, r: 0.068 * scale },
        { y: -0.185 * scale, r: 0.096 * scale },
        { y: -0.228 * scale, r: 0.165 * scale },
        { y: -0.335 * scale, r: 0.186 * scale },
        { y: -0.352 * scale, r: 0.208 * scale },
        { y: -0.396 * scale, r: 0.208 * scale },
        { y: -0.412 * scale, r: 0.194 * scale },
        { y: -0.598 * scale, r: 0.276 * scale * skirtFlare },
        { y: -0.625 * scale, r: 0.268 * scale * skirtFlare }
      ];
      bandSpecs = [
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 1, colors: [p.paperWhiteEdge] },
        { slot: 0, colors: [p.bellBronze, p.bellHoneyGold] },
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 0, colors: [p.bellBronze, p.bellHoneyGold] },
        { slot: 1, colors: [p.paperWhiteEdge] }
      ];
    } else {
      profile = [
        { y: -0.145 * scale, r: 0.072 * scale * wideFactor },
        { y: -0.185 * scale, r: 0.098 * scale * wideFactor },
        { y: -0.238 * scale, r: 0.182 * scale * wideFactor },
        { y: -0.255 * scale, r: 0.202 * scale * wideFactor },
        { y: -0.285 * scale, r: 0.184 * scale * wideFactor },
        { y: -0.415 * scale, r: 0.206 * scale * wideFactor },
        { y: -0.432 * scale, r: 0.234 * scale * wideFactor },
        { y: -0.468 * scale, r: 0.214 * scale * wideFactor },
        { y: -0.598 * scale, r: 0.278 * scale * skirtFlare },
        { y: -0.625 * scale, r: 0.27 * scale * skirtFlare }
      ];
      bandSpecs = [
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 1, colors: [p.paperWhiteEdge] },
        { slot: 0, colors: [p.bellBronze, p.bellHoneyGold] },
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 2, colors: [p.harmonyGlow] },
        { slot: 0, colors: [p.bellBronze, p.bellHoneyGold] },
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] },
        { slot: 1, colors: [p.paperWhiteEdge] }
      ];
    }

    const mkRing = (y: number, r: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r));
      }
      return pts;
    };

    const outerRings = profile.map((st) => mkRing(st.y, st.r));

    const topC = new THREE.Vector3(0, profile[0].y, 0);
    const cHoney = this.col(p.bellHoneyGold);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.emitTriWorld(bellBone, 0, topC, outerRings[0][i], outerRings[0][j], cHoney);
    }

    for (let s = 0; s < profile.length - 1; s++) {
      const rUpper = outerRings[s];
      const rLower = outerRings[s + 1];
      const band = bandSpecs[s];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const hex = band.colors[i % band.colors.length];
        this.emitQuadWorld(bellBone, band.slot, rLower[i], rLower[j], rUpper[j], rUpper[i], hex);
      }
    }

    if (rank === 'medium') {
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const rBase = 0.2 * scale;
        const rPeak = 0.228 * scale;
        const yC = -0.374 * scale;
        const dh = 0.044 * scale;
        const dw = 0.036 * scale;
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);

        const pTop = new THREE.Vector3(sn * rBase, yC + dh, cs * rBase);
        const pBot = new THREE.Vector3(sn * rBase, yC - dh, cs * rBase);
        const pL = new THREE.Vector3(sn * rBase - cs * dw, yC, cs * rBase + sn * dw);
        const pR = new THREE.Vector3(sn * rBase + cs * dw, yC, cs * rBase - sn * dw);
        const apex = new THREE.Vector3(sn * rPeak, yC, cs * rPeak);

        const cBright = this.col(p.bellHoneyGold);
        const cShade = this.col(p.bellBronze);
        const cEdge = this.col(p.paperWhiteEdge);
        this.emitTriWorld(bellBone, 1, apex, pR, pTop, cEdge);
        this.emitTriWorld(bellBone, 0, apex, pTop, pL, cBright);
        this.emitTriWorld(bellBone, 0, apex, pL, pBot, cShade);
        this.emitTriWorld(bellBone, 0, apex, pBot, pR, cShade);
      }
    }

    // Bottom `#FAF6EE` mouth rim annulus (-Y) + conical recessed dark-bronze hollow bell cavity (-Y, -radial)
    const rMouthOut = outerRings[outerRings.length - 1];
    const rMouthIn = mkRing(-0.625 * scale, 0.224 * scale * skirtFlare);
    const cavApex = new THREE.Vector3(0, -0.34 * scale, 0);
    const cCav = this.col(p.bellDeepCavity);

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.emitQuadWorld(
        bellBone,
        1,
        rMouthIn[i],
        rMouthOut[i],
        rMouthOut[j],
        rMouthIn[j],
        p.paperWhiteEdge
      );
      this.emitTriWorld(bellBone, 0, rMouthIn[i], cavApex, rMouthIn[j], cCav);
    }

    // 3. Independent Clapper Bone (`clapper_small` / `clapper_medium` / `clapper_large`)
    const rodLen = 0.315 * scale;
    this.addTaperedQuadPrism(clapperBone, {
      y0: -rodLen,
      y1: 0,
      bCx: 0,
      bCz: 0,
      bHx: 0.017 * scale,
      bHz: 0.017 * scale,
      tHx: 0.013 * scale,
      tHz: 0.013 * scale,
      sideColors: [p.bellBronze, p.bellDeepCavity, p.bellBronze, p.bellDeepCavity],
      topSlot: null
    });

    const ballR = 0.078 * scale;
    const ballY = -0.355 * scale;
    this.addAxialDrum(clapperBone, {
      axis: 'Y',
      cy: ballY,
      sides: 6,
      stops: [
        { t: -ballR * 0.88, r: ballR * 0.44 },
        { t: 0, r: ballR },
        { t: ballR * 0.88, r: ballR * 0.44 }
      ],
      bands: [
        { slot: 0, colors: [p.bellBronze, p.bellHoneyGold] },
        { slot: 0, colors: [p.bellHoneyGold, p.bellBronze] }
      ],
      startCapColor: p.bellBronze,
      endCapColor: p.bellHoneyGold
    });
  }

  private buildAllParts(): void {
    const p = this.spec.palette;
    const pr = this.spec.proportions;
    const rootBone = this.bones.root_ground;
    const beamBone = this.bones.frame_beam;

    // 1. Left & Right Trapezoidal Stone Plinths + Inward-Tapered Portal Uprights (`11-interaction-states.png` bottom-right)
    for (const side of [-1, 1] as const) {
      const baseX = side * pr.postBaseX;
      const topX = side * pr.postTopX;

      this.addTaperedQuadPrism(rootBone, {
        y0: 0,
        y1: 0.225,
        bCx: baseX,
        bCz: 0,
        bHx: 0.225,
        bHz: 0.21,
        tCx: baseX * 0.985,
        tCz: 0,
        tHx: 0.165,
        tHz: 0.155,
        sideColors: [p.frameShadow, p.framePurple, p.frameShadow, p.frameHighlight],
        topColor: p.frameHighlight,
        bottomCap: true,
        bottomColor: p.frameShadow,
        bevelH: 0.022,
        bevelColor: p.paperWhiteEdge
      });

      this.addTaperedQuadPrism(rootBone, {
        y0: 0.21,
        y1: 1.5,
        bCx: baseX * 0.985,
        bCz: 0,
        bHx: 0.072,
        bHz: 0.068,
        tCx: topX,
        tCz: 0,
        tHx: 0.066,
        tHz: 0.064,
        sideColors: [p.frameShadow, p.framePurple, p.frameShadow, p.frameHighlight],
        topSlot: null
      });

      this.addTaperedQuadPrism(rootBone, {
        y0: 0.225,
        y1: 1.47,
        bCx: baseX * 0.985 - side * 0.052,
        bCz: 0.066,
        bHx: 0.011,
        bHz: 0.008,
        tCx: topX - side * 0.048,
        tCz: 0.062,
        tHx: 0.011,
        tHz: 0.008,
        sideSlot: 1,
        sideColors: [p.paperWhiteEdge, p.paperWhiteEdge, p.paperWhiteEdge, p.paperWhiteEdge],
        topSlot: null
      });

      this.addTaperedQuadPrism(beamBone, {
        y0: -0.055,
        y1: 0.175,
        bCx: topX,
        bCz: 0,
        bHx: 0.105,
        bHz: 0.102,
        tCx: topX,
        tCz: 0,
        tHx: 0.098,
        tHz: 0.095,
        sideColors: [p.frameShadow, p.framePurple, p.frameShadow, p.frameHighlight],
        topColor: p.paperWhiteEdge,
        topSlot: 1,
        bottomCap: true
      });
    }

    // Horizontal Mortise-and-Tenon Crossbeam (`榫卯门式横梁`) with protruding tenon ends
    this.addTaperedQuadPrism(beamBone, {
      y0: 0.0,
      y1: 0.125,
      bCx: 0,
      bCz: 0,
      bHx: pr.beamHalfSpanX,
      bHz: 0.066,
      tCx: 0,
      tCz: 0,
      tHx: pr.beamHalfSpanX * 0.992,
      tHz: 0.062,
      sideColors: [p.frameShadow, p.framePurple, p.frameShadow, p.frameHighlight],
      topColor: p.frameHighlight,
      bottomCap: true,
      bottomColor: p.frameShadow,
      bevelH: 0.016,
      bevelColor: p.paperWhiteEdge
    });

    // 3 Puzzle Progress Crystal Bezels & Top Octahedral Crystals
    const chimeXs: Array<[ChimeSizeId, number, THREE.Bone]> = [
      ['small', pr.smallX, this.bones.crystal_small],
      ['medium', pr.mediumX, this.bones.crystal_medium],
      ['large', pr.largeX, this.bones.crystal_large]
    ];

    for (const [, xPos, cryBone] of chimeXs) {
      this.addTaperedQuadPrism(beamBone, {
        y0: 0.122,
        y1: 0.156,
        bCx: xPos,
        bCz: 0,
        bHx: 0.05,
        bHz: 0.05,
        tCx: xPos,
        tCz: 0,
        tHx: 0.036,
        tHz: 0.036,
        sideColors: [p.bellBronze, p.bellHoneyGold, p.bellBronze, p.bellHoneyGold],
        topColor: p.paperWhiteEdge,
        topSlot: 1
      });

      this.addBipyramid(cryBone, 4, -0.052, 0, 0.06, 0.036, 2, [p.harmonyGlow, p.crystalActive]);
    }

    // 2. Ground Faceted Pebbles & 3 Origami Grass Clusters
    const pebbles: Array<{ x: number; z: number; hx: number; hz: number; h: number; yaw: number }> = [
      { x: -1.5, z: 0.08, hx: 0.095, hz: 0.078, h: 0.082, yaw: 0.28 },
      { x: -0.82, z: 0.36, hx: 0.088, hz: 0.074, h: 0.072, yaw: -0.32 },
      { x: 1.5, z: 0.12, hx: 0.108, hz: 0.086, h: 0.094, yaw: -0.22 }
    ];
    for (const pb of pebbles) {
      this.addTaperedQuadPrism(rootBone, {
        y0: 0,
        y1: pb.h,
        bCx: pb.x,
        bCz: pb.z,
        bHx: pb.hx,
        bHz: pb.hz,
        tCx: pb.x + 0.01,
        tCz: pb.z - 0.006,
        tHx: pb.hx * 0.68,
        tHz: pb.hz * 0.68,
        yawRad: pb.yaw,
        sideColors: [p.frameShadow, p.pebbleLight, p.frameShadow, p.framePurple],
        topColor: p.paperWhiteEdge,
        topSlot: 1
      });
    }

    const grassClusters: Array<{ x: number; z: number; scale: number }> = [
      { x: -1.48, z: -0.08, scale: 1.05 },
      { x: -0.97, z: 0.04, scale: 0.92 },
      { x: 1.48, z: -0.06, scale: 1.0 }
    ];
    for (const gc of grassClusters) {
      const s = gc.scale;
      this.addGrassBlade(rootBone, gc.x, gc.z, [-0.07 * s, 0.22 * s, 0.03 * s], 0.028 * s, 0.15, p.grassLight, p.grassDark);
      this.addGrassBlade(rootBone, gc.x + 0.03, gc.z + 0.02, [0.02 * s, 0.26 * s, 0.02 * s], 0.026 * s, -0.1, p.grassLight, p.grassDark);
      this.addGrassBlade(rootBone, gc.x + 0.06, gc.z - 0.01, [0.08 * s, 0.19 * s, -0.02 * s], 0.025 * s, -0.35, p.grassDark, p.grassLight);
    }

    // 3. Foreground Coaxial Red-and-White Striped Wooden Bell Mallet (`mallet` bone)
    const malletBone = this.bones.mallet;
    this.addAxialDrum(malletBone, {
      axis: 'X',
      cy: -0.006,
      sides: 6,
      stops: [
        { t: 0.02, r: 0.025 },
        { t: 0.37, r: 0.032 }
      ],
      bands: [{ slot: 0, colors: [p.malletWood, p.malletWoodDark] }],
      startCapColor: null,
      endCapColor: p.malletWood
    });

    this.addAxialDrum(malletBone, {
      axis: 'X',
      cy: 0.0,
      sides: 6,
      stops: [
        { t: -0.145, r: 0.036 },
        { t: -0.115, r: 0.066 },
        { t: -0.072, r: 0.074 },
        { t: -0.028, r: 0.074 },
        { t: 0.015, r: 0.066 },
        { t: 0.04, r: 0.038 }
      ],
      bands: [
        { slot: 0, colors: [p.malletTan] },
        { slot: 1, colors: [p.malletCream] },
        { slot: 0, colors: [p.malletRed] },
        { slot: 1, colors: [p.malletCream] },
        { slot: 0, colors: [p.malletTan] }
      ],
      startCapColor: p.malletTan,
      endCapColor: p.malletWoodDark
    });

    // 4. Three Hanging Honey-Gold Octagonal Origami Chimes: Small (0.62x), Medium (0.84x), Large (1.12x)
    this.buildOctagonalChime(this.bones.bell_small, this.bones.clapper_small, 'small', pr.smallScale);
    this.buildOctagonalChime(this.bones.bell_medium, this.bones.clapper_medium, 'medium', pr.mediumScale);
    this.buildOctagonalChime(this.bones.bell_large, this.bones.clapper_large, 'large', pr.largeScale);
  }

  private finalizeSkinnedMesh(): void {
    const allPos: number[] = [];
    const allNorm: number[] = [];
    const allCol: number[] = [];
    const allSi: number[] = [];
    const allSw: number[] = [];

    const geom = new THREE.BufferGeometry();
    geom.clearGroups();
    let vertOffset = 0;

    for (let slot = 0; slot < 3; slot++) {
      const b = this.buckets[slot as MatSlot];
      const count = b.pos.length / 3;
      if (count > 0) {
        allPos.push(...b.pos);
        allNorm.push(...b.norm);
        allCol.push(...b.col);
        allSi.push(...b.si);
        allSw.push(...b.sw);
        geom.addGroup(vertOffset, count, slot);
        vertOffset += count;
      }
      b.pos.length = 0;
      b.norm.length = 0;
      b.col.length = 0;
      b.si.length = 0;
      b.sw.length = 0;
    }

    geom.setAttribute('position', new THREE.Float32BufferAttribute(allPos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(allNorm, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(allCol, 3));
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(allSi, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(allSw, 4));
    geom.computeBoundingBox();
    geom.computeBoundingSphere();

    this.skinnedMesh = new THREE.SkinnedMesh(geom, [
      this.surfaceMaterial,
      this.cutEdgeMaterial,
      this.emissiveMaterial
    ]);
    this.skinnedMesh.name = `${this.spec.id}_mesh`;
    this.skinnedMesh.castShadow = true;
    this.skinnedMesh.receiveShadow = true;
    this.skinnedMesh.frustumCulled = false;

    this.skeleton = new THREE.Skeleton(this.boneList);
    this.root.add(this.skinnedMesh);
    this.root.updateMatrixWorld(true);
    this.skinnedMesh.bind(this.skeleton, this.skinnedMesh.matrixWorld);
  }

  /**
   * Triggers a single chime strike (`'small' | 'medium' | 'large'`) at its natural eigenfrequency,
   * resetting transitionProgress to 1.0 and driving coupled lateral roll + anti-phase clapper swing.
   */
  public strikeChime(which: ChimeSizeId, atTimeSec?: number): void {
    const t0 = atTimeSec ?? this.lastTimeSec;
    this.explicitStrikeMode = true;
    this.primaryStruckChime = which;
    for (const k of ['small', 'medium', 'large'] as const) {
      if (k !== which && this.strikeTimestamps[k] !== null && this.strikeTimestamps[k]! >= t0 - 1e-4) {
        this.strikeTimestamps[k] = null;
      }
    }
    this.strikeTimestamps[which] = t0;
    if (this.currentState !== 'chime-struck') {
      this.previousState = this.currentState;
      this.currentState = 'chime-struck';
    }
    this.transitionProgress = 1.0;
    this.sampleAnimation(t0);
  }

  private evaluateChimeAngles(
    state: ThreeChimesState,
    which: ChimeSizeId,
    t: number
  ): {
    bellPitchX: number;
    bellRollZ: number;
    clapperPitchX: number;
    clapperRollZ: number;
    crystalLiftY: number;
    crystalSpinY: number;
    crystalScale: number;
  } {
    const phys = this.spec.chimePhysics[which];
    const phaseSeed = which === 'small' ? 0.0 : which === 'medium' ? 2.1 : 4.2;

    if (state === 'idle') {
      const amp = this.spec.states.idle.ambientSwayRad;
      const pitch = Math.sin(t * 1.1 + phaseSeed) * amp;
      const roll = Math.cos(t * 0.85 + phaseSeed) * amp * 0.35;
      return {
        bellPitchX: pitch,
        bellRollZ: roll,
        clapperPitchX: pitch * -0.45,
        clapperRollZ: roll * -0.45,
        crystalLiftY: 0,
        crystalSpinY: t * 0.2,
        crystalScale: 0.76
      };
    }

    if (state === 'solved-harmony') {
      const hm = this.spec.states['solved-harmony'];
      const phase = which === 'small' ? 0 : which === 'medium' ? (Math.PI * 2) / 3 : (Math.PI * 4) / 3;
      const w = Math.PI * 2 * hm.harmonyHz;
      const pitch = Math.sin(t * w + phase) * hm.harmonySwayRad;
      const roll = Math.cos(t * w + phase) * (hm.harmonySwayRad * 0.55);
      const clapPitch = THREE.MathUtils.clamp(
        Math.sin(t * w + phase + Math.PI * 0.85) * hm.harmonySwayRad * 0.82,
        -0.34,
        0.34
      );
      const clapRoll = THREE.MathUtils.clamp(-roll * 0.75, -0.34, 0.34);
      return {
        bellPitchX: pitch,
        bellRollZ: roll,
        clapperPitchX: clapPitch,
        clapperRollZ: clapRoll,
        crystalLiftY: 0.048 + Math.sin(t * 3.2 + phase) * 0.014,
        crystalSpinY: t * 2.2 + phase,
        crystalScale: 1.28
      };
    }

    // state === 'chime-struck'
    let elapsed = -1;
    let atten = 1.0;
    if (this.explicitStrikeMode) {
      const ts = this.strikeTimestamps[which];
      if (ts !== null && t >= ts) {
        elapsed = t - ts;
        if (this.primaryStruckChime && this.primaryStruckChime !== which) {
          atten = 0.22;
        }
      }
    } else {
      const offsets = this.spec.states['chime-struck'].defaultCascadeOffsetsSec;
      const idx = which === 'small' ? 0 : which === 'medium' ? 1 : 2;
      const localT = (t % 3.2) - offsets[idx];
      if (localT >= 0) elapsed = localT;
    }

    if (elapsed < 0) {
      const amp = this.spec.states.idle.ambientSwayRad * 0.25;
      const pitch = Math.sin(t * 1.1 + phaseSeed) * amp;
      return {
        bellPitchX: pitch,
        bellRollZ: 0,
        clapperPitchX: -pitch * 0.4,
        clapperRollZ: 0,
        crystalLiftY: 0,
        crystalSpinY: t * 0.15,
        crystalScale: 0.76
      };
    }

    const env = Math.exp(-phys.damping * elapsed) * atten;
    const omega = Math.PI * 2 * phys.freqHz;
    const rollSign = which === 'small' ? -1 : 1;
    const bellPitch = Math.cos(omega * elapsed) * (phys.maxSwingRad * 0.56) * env;
    // Coupled in-phase lateral roll (`8.1°–11.6°` immediate transverse silhouette shift with wide neighbor daylight!)
    const bellRoll = rollSign * Math.cos(omega * elapsed) * (phys.maxSwingRad * 0.44) * env;
    const clapperPitch = THREE.MathUtils.clamp(
      Math.cos(omega * elapsed + 0.35) * (phys.maxSwingRad * 0.56) * phys.clapperCounterRatio * env,
      -0.34,
      0.34
    );
    const clapperRoll = THREE.MathUtils.clamp(-bellRoll * 0.92, -0.34, 0.34);

    return {
      bellPitchX: bellPitch,
      bellRollZ: bellRoll,
      clapperPitchX: clapperPitch,
      clapperRollZ: clapperRoll,
      crystalLiftY: 0.056 * env,
      crystalSpinY: t * (0.35 + 2.8 * env),
      crystalScale: env > 0.05 ? 0.95 + 0.48 * env : 0.76 + 0.3 * env
    };
  }

  public setState(nextState: ThreeChimesState): void {
    const raw = nextState as string;
    if (raw === 'strike_small' || raw === 'strike_medium' || raw === 'strike_large') {
      this.strikeChime(raw.replace('strike_', '') as ChimeSizeId, this.lastTimeSec);
      return;
    }
    const normalized: ThreeChimesState =
      raw === 'chord_unlocked' ? 'solved-harmony' : nextState;

    if (normalized !== this.currentState) {
      this.previousState = this.currentState;
      this.currentState = normalized;
      if (normalized === 'chime-struck' && !this.explicitStrikeMode) {
        this.strikeTimestamps.small = null;
        this.strikeTimestamps.medium = null;
        this.strikeTimestamps.large = null;
        this.primaryStruckChime = null;
      } else if (normalized !== 'chime-struck') {
        this.explicitStrikeMode = false;
        this.primaryStruckChime = null;
      }
    }
    this.transitionProgress = 1.0;
    this.sampleAnimation(this.lastTimeSec);
  }

  public getState(): ThreeChimesState {
    return this.currentState;
  }

  public setTransitionProgress(progress01: number): void {
    this.transitionProgress = THREE.MathUtils.clamp(progress01, 0, 1);
    this.sampleAnimation(this.lastTimeSec);
  }

  public sampleAnimation(timeSec: number): void {
    this.lastTimeSec = timeSec;
    const u = THREE.MathUtils.smoothstep(this.transitionProgress, 0, 1);
    const lerp = THREE.MathUtils.lerp;

    this.bones.root_ground.position.copy(this.restBonePos.root_ground);
    this.bones.root_ground.rotation.set(0, 0, 0);
    this.bones.root_ground.scale.set(1, 1, 1);

    this.bones.mallet.position.copy(this.restBonePos.mallet);
    this.bones.mallet.rotation.set(0, this.spec.proportions.malletYawRad, -0.07);

    const sizes: Array<{
      id: ChimeSizeId;
      bell: THREE.Bone;
      clapper: THREE.Bone;
      crystal: THREE.Bone;
      crystalRest: THREE.Vector3;
    }> = [
      {
        id: 'small',
        bell: this.bones.bell_small,
        clapper: this.bones.clapper_small,
        crystal: this.bones.crystal_small,
        crystalRest: this.restBonePos.crystal_small
      },
      {
        id: 'medium',
        bell: this.bones.bell_medium,
        clapper: this.bones.clapper_medium,
        crystal: this.bones.crystal_medium,
        crystalRest: this.restBonePos.crystal_medium
      },
      {
        id: 'large',
        bell: this.bones.bell_large,
        clapper: this.bones.clapper_large,
        crystal: this.bones.crystal_large,
        crystalRest: this.restBonePos.crystal_large
      }
    ];

    for (const item of sizes) {
      const target = this.evaluateChimeAngles(this.currentState, item.id, timeSec);
      const from =
        u < 0.999 ? this.evaluateChimeAngles(this.previousState, item.id, timeSec) : target;

      item.bell.rotation.set(
        lerp(from.bellPitchX, target.bellPitchX, u),
        0,
        lerp(from.bellRollZ, target.bellRollZ, u)
      );
      item.clapper.rotation.set(
        lerp(from.clapperPitchX, target.clapperPitchX, u),
        0,
        lerp(from.clapperRollZ, target.clapperRollZ, u)
      );
      item.crystal.position.set(
        item.crystalRest.x,
        item.crystalRest.y + lerp(from.crystalLiftY, target.crystalLiftY, u),
        item.crystalRest.z
      );
      item.crystal.rotation.set(0, lerp(from.crystalSpinY, target.crystalSpinY, u), 0);
      item.crystal.scale.setScalar(lerp(from.crystalScale, target.crystalScale, u));
    }

    const stTarget = this.spec.states[this.currentState];
    const stFrom = this.spec.states[this.previousState];
    const pulse =
      this.currentState === 'solved-harmony' ? 0.14 * Math.sin(timeSec * Math.PI * 2 * 1.15) : 0;
    this.emissiveMaterial.emissive
      .copy(this.col(stFrom.emissiveColor))
      .lerp(this.col(stTarget.emissiveColor), u);
    this.emissiveMaterial.emissiveIntensity =
      lerp(stFrom.emissiveIntensity, stTarget.emissiveIntensity, u) + pulse;

    this.root.updateMatrixWorld(true);
  }

  public getNavigationProxy(): ThreeChimesNavigationProxy {
    const nav = this.spec.navigation;
    return {
      state: this.currentState,
      passable: nav.passable,
      footColliders: nav.footColliders.map((c) => ({
        id: c.id,
        shape: 'cylinder',
        center: [c.center[0], c.center[1], c.center[2]],
        radius: c.radius,
        height: c.height,
        r: c.radius,
        h: c.height
      })),
      walkableCorridor: {
        frontInteractionZ: nav.walkableCorridor.frontInteractionZ,
        frontClearCorridorZ: [...nav.walkableCorridor.frontClearCorridorZ] as [number, number],
        rearClearCorridorZ: [...nav.walkableCorridor.rearClearCorridorZ] as [number, number],
        lateralSpanX: [...nav.walkableCorridor.lateralSpanX] as [number, number]
      }
    };
  }

  public setTelegraph(value: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(value, 0, 1);
  }

  public setHitFlash(value: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(value, 0, 1);
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) this.setTelegraph(feedback.telegraph);
    if (feedback.hitFlash !== undefined) this.setHitFlash(feedback.hitFlash);
  }

  public getSocketWorldPosition(
    socketName: ThreeChimesSocketName,
    target = new THREE.Vector3()
  ): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.sockets[socketName].getWorldPosition(target);
  }

  public getBudgetStats(): PropBudgetStats {
    const pos = this.skinnedMesh.geometry.getAttribute('position');
    let meshCount = 0;
    this.root.traverse((obj: THREE.Object3D) => {
      if ((obj as THREE.Mesh).isMesh) meshCount++;
    });
    return {
      triangles: pos ? pos.count / 3 : 0,
      bones: this.boneList.length,
      materials: Array.isArray(this.skinnedMesh.material) ? this.skinnedMesh.material.length : 1,
      meshes: meshCount
    };
  }

  public dispose(): void {
    this.skinnedMesh.geometry.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
    this.emissiveMaterial.dispose();
    this.skeleton?.dispose();
  }
}

export function createThreeChimesProp(
  customSpec?: Partial<ThreeChimesAssetSpec>
): ThreeChimesProp {
  return new ThreeChimesProp(customSpec);
}
