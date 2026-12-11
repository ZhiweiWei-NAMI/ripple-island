import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ResonancePillarState = 'dormant' | 'resonating' | 'damped';

export type ResonancePillarBoneName =
  | 'root_ground'
  | 'pillar_base'
  | 'pillar_shaft'
  | 'flute_pulse'
  | 'damper_collar_low'
  | 'damper_collar_high'
  | 'alcove_crown'
  | 'crystal_core'
  | 'crystal_halo'
  | 'wave_ring_inner'
  | 'wave_ring_outer';

export type ResonancePillarSocketName =
  | 'ground'
  | 'plinthRim'
  | 'fluteCenter'
  | 'crystalCore'
  | 'crownTip'
  | 'waveOrigin';

export interface ResonancePillarAssetSpec {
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
    colliderRadius: number;
    plinthOuterRadius: number;
    plinthLowerHeight: number;
    plinthUpperRadius: number;
    plinthUpperHeight: number;
    shaftBaseRadius: number;
    shaftTopRadius: number;
    shaftBottomY: number;
    shaftTopY: number;
    nicheFloorY: number;
    nicheRoofY: number;
    crownPeakY: number;
    finialTipY: number;
    paperEdgeThickness: number;
  };
  navigation: {
    passable: boolean;
    collider: {
      id: string;
      shape: 'cylinder';
      center: [number, number, number];
      radius: number;
      height: number;
    };
    walkableCorridor: {
      innerBlockedRadius: number;
      outerSafeRadius: number;
      minCorridorWidth: number;
    };
  };
  bones: Array<{
    name: ResonancePillarBoneName;
    parent: ResonancePillarBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    ResonancePillarSocketName,
    {
      bone: ResonancePillarBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  states: {
    dormant: {
      crystalOffsetY: number;
      crystalScale: number;
      crystalSpinSpeed: number;
      haloTiltRad: number;
      fluteScaleY: number;
      waveInnerScale: number;
      waveOuterScale: number;
      emissiveIntensity: number;
      emissiveColor: string;
    };
    resonating: {
      crystalOffsetY: number;
      crystalBobAmp: number;
      crystalBobHz: number;
      crystalScale: number;
      crystalSpinSpeed: number;
      haloTiltRad: number;
      flutePulseAmp: number;
      flutePulseHz: number;
      waveInnerScale: number;
      waveOuterScale: number;
      wavePulseAmp: number;
      emissiveIntensity: number;
      emissiveColor: string;
    };
    damped: {
      crystalOffsetY: number;
      crystalTiltRad: number;
      crystalScale: number;
      crystalSpinSpeed: number;
      haloTiltRad: number;
      collarClampScale: number;
      waveInnerScale: number;
      waveOuterScale: number;
      emissiveIntensity: number;
      emissiveColor: string;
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

export interface ResonancePillarNavigationProxy {
  state: ResonancePillarState;
  passable: boolean;
  footColliders: PropFootCollider[];
  walkableCorridor: {
    innerBlockedRadius: number;
    outerSafeRadius: number;
    minCorridorWidth: number;
    activeWaveVisualRadius: number;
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

export const assetSpec = assetSpecJson as unknown as ResonancePillarAssetSpec;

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
    metalness: opts.metalness ?? 0.06,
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

interface RingStop {
  y: number;
  rx: number;
  rz?: number;
}

interface BandSpec {
  slot: MatSlot;
  colors: string[];
}

export class ResonancePillarProp {
  public readonly spec: ResonancePillarAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<ResonancePillarBoneName, THREE.Bone>;
  public readonly sockets: Record<ResonancePillarSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly emissiveMaterial: THREE.MeshStandardMaterial;

  public skinnedMesh!: THREE.SkinnedMesh;
  public skeleton!: THREE.Skeleton;

  private readonly uniforms: SurfaceUniforms;
  private readonly restBonePos: Record<ResonancePillarBoneName, THREE.Vector3>;
  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap = new Map<THREE.Bone, number>();
  private readonly buckets: [SkinBucket, SkinBucket, SkinBucket] = [
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] }
  ];
  private readonly colorCache = new Map<string, THREE.Color>();

  private currentState: ResonancePillarState = 'dormant';
  private previousState: ResonancePillarState = 'dormant';
  private transitionProgress = 1.0;
  private lastTimeSec = 0;

  constructor(customSpec?: Partial<ResonancePillarAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...assetSpec,
          ...customSpec,
          palette: { ...assetSpec.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...assetSpec.proportions, ...(customSpec.proportions ?? {}) },
          states: { ...assetSpec.states, ...(customSpec.states ?? {}) }
        } as ResonancePillarAssetSpec)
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
      name: 'resonance_pillar_surface',
      flatShading: true,
      roughness: 0.87,
      metalness: 0.08
    });

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      name: 'resonance_pillar_cut_edge',
      flatShading: true,
      roughness: 0.9,
      metalness: 0.02,
      emissiveHex: this.spec.palette.paperWhiteEdge,
      emissiveIntensity: 0.2
    });

    this.emissiveMaterial = createPaperMaterial(this.uniforms, {
      name: 'resonance_pillar_emissive',
      flatShading: true,
      roughness: 0.36,
      metalness: 0.12,
      emissiveHex: this.spec.states.dormant.emissiveColor,
      emissiveIntensity: this.spec.states.dormant.emissiveIntensity
    });

    const boneMap = {} as Record<ResonancePillarBoneName, THREE.Bone>;
    const restMap = {} as Record<ResonancePillarBoneName, THREE.Vector3>;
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

    const socketMap = {} as Record<ResonancePillarSocketName, THREE.Object3D>;
    for (const [key, sDef] of Object.entries(this.spec.sockets)) {
      const sName = key as ResonancePillarSocketName;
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

  private addPrismStack(
    bone: THREE.Bone,
    opts: {
      cx?: number;
      cz?: number;
      sides: number;
      rotRad?: number;
      rings: RingStop[];
      bands: BandSpec[];
      bottomCap?: { slot: MatSlot; color: string } | null;
      topCap?: { slot: MatSlot; color: string } | null;
    }
  ): void {
    const cx = opts.cx ?? 0;
    const cz = opts.cz ?? 0;
    const n = opts.sides;
    const rot = opts.rotRad ?? Math.PI / n;

    const ringPts: THREE.Vector3[][] = opts.rings.map((r) => {
      const rz = r.rz ?? r.rx;
      const arr: THREE.Vector3[] = [];
      for (let i = 0; i < n; i++) {
        const ang = rot + (i / n) * Math.PI * 2;
        arr.push(new THREE.Vector3(cx + Math.cos(ang) * r.rx, r.y, cz + Math.sin(ang) * rz));
      }
      return arr;
    });

    for (let bIdx = 0; bIdx < opts.rings.length - 1; bIdx++) {
      const band = opts.bands[Math.min(bIdx, opts.bands.length - 1)];
      const low = ringPts[bIdx];
      const high = ringPts[bIdx + 1];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const hex = band.colors[i % band.colors.length];
        this.emitQuadWorld(bone, band.slot, low[i], high[i], high[j], low[j], hex);
      }
    }

    if (opts.bottomCap && opts.rings[0].rx > 1e-4) {
      const low = ringPts[0];
      const bc = new THREE.Vector3(cx, opts.rings[0].y, cz);
      const cCol = this.col(opts.bottomCap.color);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.emitTriWorld(bone, opts.bottomCap.slot, bc, low[i], low[j], cCol);
      }
    }

    const lastIdx = opts.rings.length - 1;
    if (opts.topCap && opts.rings[lastIdx].rx > 1e-4) {
      const high = ringPts[lastIdx];
      const tc = new THREE.Vector3(cx, opts.rings[lastIdx].y, cz);
      const cCol = this.col(opts.topCap.color);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.emitTriWorld(bone, opts.topCap.slot, tc, high[j], high[i], cCol);
      }
    }
  }

  private addAnnularRing(
    bone: THREE.Bone,
    opts: {
      sides: number;
      rotRad?: number;
      y0: number;
      y1: number;
      rIn0: number;
      rIn1?: number;
      rOut0: number;
      rOut1?: number;
      outerSlot: MatSlot;
      outerColors: string[];
      innerSlot: MatSlot;
      innerColor: string;
      topSlot: MatSlot;
      topColor: string;
      bottomSlot?: MatSlot | null;
      bottomColor?: string;
    }
  ): void {
    const n = opts.sides;
    const rot = opts.rotRad ?? Math.PI / n;
    const rIn1 = opts.rIn1 ?? opts.rIn0;
    const rOut1 = opts.rOut1 ?? opts.rOut0;

    const inLow: THREE.Vector3[] = [];
    const inHigh: THREE.Vector3[] = [];
    const outLow: THREE.Vector3[] = [];
    const outHigh: THREE.Vector3[] = [];

    for (let i = 0; i < n; i++) {
      const ang = rot + (i / n) * Math.PI * 2;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      inLow.push(new THREE.Vector3(cs * opts.rIn0, opts.y0, sn * opts.rIn0));
      inHigh.push(new THREE.Vector3(cs * rIn1, opts.y1, sn * rIn1));
      outLow.push(new THREE.Vector3(cs * opts.rOut0, opts.y0, sn * opts.rOut0));
      outHigh.push(new THREE.Vector3(cs * rOut1, opts.y1, sn * rOut1));
    }

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const oHex = opts.outerColors[i % opts.outerColors.length];
      this.emitQuadWorld(bone, opts.outerSlot, outLow[i], outHigh[i], outHigh[j], outLow[j], oHex);
      this.emitQuadWorld(bone, opts.innerSlot, inLow[i], inLow[j], inHigh[j], inHigh[i], opts.innerColor);
      this.emitQuadWorld(bone, opts.topSlot, inHigh[i], inHigh[j], outHigh[j], outHigh[i], opts.topColor);
      if (opts.bottomSlot !== null && opts.bottomSlot !== undefined && opts.bottomColor) {
        this.emitQuadWorld(bone, opts.bottomSlot, inLow[i], outLow[i], outLow[j], inLow[j], opts.bottomColor);
      }
    }
  }

  private addOrientedBox(
    bone: THREE.Bone,
    opts: {
      cx: number;
      cz: number;
      y0: number;
      y1: number;
      hx: number;
      hz: number;
      yawRad?: number;
      sideSlot: MatSlot;
      sideColors: [string, string];
      topSlot?: MatSlot | null;
      topColor?: string;
      bottomCap?: boolean;
      edgeBevelH?: number;
      edgeColor?: string;
    }
  ): void {
    const yaw = opts.yawRad ?? 0;
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const corner = (lx: number, y: number, lz: number) =>
      new THREE.Vector3(opts.cx + lx * cs - lz * sn, y, opts.cz + lx * sn + lz * cs);

    const makeLoop = (y: number, sx = 1, sz = 1) => [
      corner(opts.hx * sx, y, -opts.hz * sz),
      corner(opts.hx * sx, y, opts.hz * sz),
      corner(-opts.hx * sx, y, opts.hz * sz),
      corner(-opts.hx * sx, y, -opts.hz * sz)
    ];

    const yMid = opts.edgeBevelH ? opts.y1 - opts.edgeBevelH : opts.y1;
    const bLoop = makeLoop(opts.y0);
    const mLoop = makeLoop(yMid);

    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.emitQuadWorld(
        bone,
        opts.sideSlot,
        bLoop[i],
        mLoop[i],
        mLoop[j],
        bLoop[j],
        opts.sideColors[i % 2]
      );
    }

    let topLoop = mLoop;
    if (opts.edgeBevelH && opts.edgeColor) {
      topLoop = makeLoop(opts.y1, 0.94, 0.94);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        this.emitQuadWorld(bone, 1, mLoop[i], topLoop[i], topLoop[j], mLoop[j], opts.edgeColor);
      }
    }

    if (opts.topSlot !== null && opts.topSlot !== undefined && opts.topColor) {
      this.emitQuadWorld(bone, opts.topSlot, topLoop[0], topLoop[3], topLoop[2], topLoop[1], opts.topColor);
    }
    if (opts.bottomCap) {
      this.emitQuadWorld(bone, 0, bLoop[0], bLoop[1], bLoop[2], bLoop[3], opts.sideColors[1]);
    }
  }

  private buildAllParts(): void {
    const p = this.spec.palette;
    const pr = this.spec.proportions;

    // 1. Wide Stepped Octagonal Stone Plinth (`pillar_base`, y = 0 .. 0.335 m, outer r = 0.46 m <= 0.48 m collider)
    const baseBone = this.bones.pillar_base;
    this.addPrismStack(baseBone, {
      sides: 8,
      rings: [
        { y: 0.0, rx: pr.plinthOuterRadius },
        { y: 0.122, rx: pr.plinthOuterRadius * 0.96 },
        { y: pr.plinthLowerHeight, rx: pr.plinthOuterRadius * 0.92 },
        { y: pr.plinthLowerHeight + 0.004, rx: pr.plinthUpperRadius },
        { y: 0.272, rx: pr.plinthUpperRadius * 0.93 },
        { y: pr.plinthUpperHeight, rx: pr.plinthUpperRadius * 0.89 },
        { y: 0.292, rx: 0.312 },
        { y: 0.324, rx: 0.305 },
        { y: 0.336, rx: 0.28 }
      ],
      bands: [
        { slot: 0, colors: [p.plinthStone, p.plinthShadow] },
        { slot: 1, colors: [p.paperWhiteEdge] },
        { slot: 0, colors: [p.plinthStone] },
        { slot: 0, colors: [p.plinthStone, p.shaftPurple] },
        { slot: 1, colors: [p.paperWhiteEdge] },
        { slot: 0, colors: [p.shaftPurple] },
        { slot: 0, colors: [p.copperGold, p.copperShadow] },
        { slot: 1, colors: [p.paperWhiteEdge] }
      ],
      bottomCap: { slot: 0, color: p.plinthShadow },
      topCap: null
    });

    // 4 Cardinal stepped buttress lugs around plinth step
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2;
      this.addOrientedBox(baseBone, {
        cx: Math.cos(ang) * 0.34,
        cz: Math.sin(ang) * 0.34,
        y0: 0.08,
        y1: 0.24,
        hx: 0.055,
        hz: 0.072,
        yawRad: -ang,
        sideSlot: 0,
        sideColors: [p.plinthStone, p.plinthShadow],
        topSlot: 1,
        topColor: p.paperWhiteEdge
      });
    }

    // 2. Smoky-Purple Octagonal Shaft (`pillar_shaft`, local y = 0 .. 0.85 m -> world y = 0.33 .. 1.18 m)
    const shaftBone = this.bones.pillar_shaft;
    const shaftH = pr.shaftTopY - pr.shaftBottomY;
    this.addPrismStack(shaftBone, {
      sides: 8,
      rings: [
        { y: 0.0, rx: pr.shaftBaseRadius },
        { y: shaftH * 0.5, rx: (pr.shaftBaseRadius + pr.shaftTopRadius) * 0.5 },
        { y: shaftH, rx: pr.shaftTopRadius }
      ],
      bands: [
        { slot: 0, colors: [p.shaftPurple, p.shaftLight] },
        { slot: 0, colors: [p.shaftLight, p.shaftPurple] }
      ],
      bottomCap: null,
      topCap: null
    });

    // 4 Cardinal vertical acoustic groove recesses + 8 warm-white `#FAF6EE` cut-edge relief ribs
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      const rFace = 0.246;

      this.addOrientedBox(shaftBone, {
        cx: cs * rFace,
        cz: sn * rFace,
        y0: 0.05,
        y1: shaftH - 0.05,
        hx: 0.012,
        hz: 0.044,
        yawRad: -ang,
        sideSlot: 0,
        sideColors: [p.fluteRecess, p.plinthShadow],
        topSlot: 0,
        topColor: p.fluteRecess
      });

      for (const side of [-1, 1]) {
        const tx = -sn * side * 0.054;
        const tz = cs * side * 0.054;
        this.addOrientedBox(shaftBone, {
          cx: cs * (rFace + 0.012) + tx,
          cz: sn * (rFace + 0.012) + tz,
          y0: 0.045,
          y1: shaftH - 0.045,
          hx: 0.011,
          hz: 0.011,
          yawRad: -ang,
          sideSlot: 1,
          sideColors: [p.paperWhiteEdge, p.paperWhiteEdge],
          topSlot: 1,
          topColor: p.paperWhiteEdge
        });
      }
    }

    // 3. Emissive Vertical Sound-Groove Crystal Inlays (`flute_pulse`)
    const fluteBone = this.bones.flute_pulse;
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2;
      this.addOrientedBox(fluteBone, {
        cx: Math.cos(ang) * 0.258,
        cz: Math.sin(ang) * 0.258,
        y0: -0.32,
        y1: 0.32,
        hx: 0.011,
        hz: 0.022,
        yawRad: -ang,
        sideSlot: 2,
        sideColors: [p.crystalCyan, p.crystalViolet],
        topSlot: 2,
        topColor: p.crystalWarmGold
      });
    }

    // 4. Two Copper-Gold Hoop Collars (`damper_collar_low` & `damper_collar_high`)
    for (const [cBone, rCollar] of [
      [this.bones.damper_collar_low, 0.284],
      [this.bones.damper_collar_high, 0.272]
    ] as const) {
      this.addPrismStack(cBone, {
        sides: 8,
        rings: [
          { y: -0.026, rx: rCollar * 0.96 },
          { y: 0.016, rx: rCollar },
          { y: 0.028, rx: rCollar * 0.94 }
        ],
        bands: [
          { slot: 0, colors: [p.copperGold, p.copperShadow] },
          { slot: 1, colors: [p.paperWhiteEdge] }
        ],
        bottomCap: null,
        topCap: null
      });
    }

    // 5. Openwork Stone Alcove Niche & Crown (`alcove_crown`, world y = 1.18 .. 1.85 m)
    const crownBone = this.bones.alcove_crown;
    this.addPrismStack(crownBone, {
      sides: 8,
      rings: [
        { y: 0.0, rx: 0.256 },
        { y: 0.078, rx: 0.348 },
        { y: 0.094, rx: 0.336 }
      ],
      bands: [
        { slot: 0, colors: [p.shaftPurple, p.plinthStone] },
        { slot: 1, colors: [p.paperWhiteEdge] }
      ],
      bottomCap: null,
      topCap: { slot: 0, color: p.shaftLight }
    });

    // Recessed acoustic resonator dish on niche floor
    this.addPrismStack(crownBone, {
      sides: 8,
      rings: [
        { y: 0.094, rx: 0.165 },
        { y: 0.112, rx: 0.132 }
      ],
      bands: [{ slot: 0, colors: [p.copperGold, p.copperShadow] }],
      bottomCap: null,
      topCap: { slot: 2, color: p.crystalViolet }
    });

    // 4 Openwork Diagonal Stone Piers (at ±45°, ±135°, wider window height 0.092 .. 0.468 m)
    for (let k = 0; k < 4; k++) {
      const ang = Math.PI * 0.25 + (k * Math.PI) / 2;
      const rPier = 0.232;
      this.addOrientedBox(crownBone, {
        cx: Math.cos(ang) * rPier,
        cz: Math.sin(ang) * rPier,
        y0: 0.092,
        y1: 0.468,
        hx: 0.034,
        hz: 0.034,
        yawRad: -ang,
        sideSlot: 0,
        sideColors: [p.shaftPurple, p.shaftLight],
        edgeBevelH: 0.015,
        edgeColor: p.paperWhiteEdge
      });
    }

    // Stepped octagonal stone cornice roof + copper-gold finial spire reaching exact total height 1.85 m
    this.addPrismStack(crownBone, {
      sides: 8,
      rings: [
        { y: 0.466, rx: 0.352 },
        { y: 0.482, rx: 0.362 },
        { y: 0.54, rx: 0.308 },
        { y: 0.612, rx: 0.118 },
        { y: 0.67, rx: 0.014 }
      ],
      bands: [
        { slot: 1, colors: [p.paperWhiteEdge] },
        { slot: 0, colors: [p.plinthStone, p.shaftPurple] },
        { slot: 0, colors: [p.shaftLight, p.shaftPurple] },
        { slot: 0, colors: [p.copperGold, p.copperShadow] }
      ],
      bottomCap: { slot: 0, color: p.plinthShadow },
      topCap: { slot: 0, color: p.copperGold }
    });

    // 6. Floating Octahedral Purple-Cyan / Warm-Gold Sound Crystal Core (`crystal_core`)
    const crystalBone = this.bones.crystal_core;
    const cTop = new THREE.Vector3(0, 0.155, 0);
    const cBot = new THREE.Vector3(0, -0.155, 0);
    const eqPts: THREE.Vector3[] = [];
    const nCry = 8;
    for (let i = 0; i < nCry; i++) {
      const a = (i / nCry) * Math.PI * 2;
      const rad = i % 2 === 0 ? 0.104 : 0.086;
      eqPts.push(new THREE.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad));
    }
    const colTop = this.col(p.crystalWarmGold);
    const colEqA = this.col(p.crystalCyan);
    const colEqB = this.col(p.crystalViolet);
    const colBot = this.col(p.crystalViolet);
    for (let i = 0; i < nCry; i++) {
      const j = (i + 1) % nCry;
      const eqI = i % 2 === 0 ? colEqA : colEqB;
      const eqJ = j % 2 === 0 ? colEqA : colEqB;
      this.emitTriWorld(crystalBone, 2, eqPts[i], cTop, eqPts[j], eqI, colTop, eqJ);
      this.emitTriWorld(crystalBone, 2, eqPts[i], eqPts[j], cBot, eqI, eqJ, colBot);
    }

    // Crisp `#FAF6EE` equatorial cut-edge girdle around crystal core
    this.addAnnularRing(crystalBone, {
      sides: 8,
      rotRad: 0,
      y0: -0.009,
      y1: 0.009,
      rIn0: 0.082,
      rOut0: 0.108,
      outerSlot: 1,
      outerColors: [p.paperWhiteEdge],
      innerSlot: 1,
      innerColor: p.paperWhiteEdge,
      topSlot: 1,
      topColor: p.paperWhiteEdge,
      bottomSlot: 1,
      bottomColor: p.paperWhiteEdge
    });

    // 7. Copper-Gold Orbital Gyroscopic Resonance Ring (`crystal_halo`)
    this.addAnnularRing(this.bones.crystal_halo, {
      sides: 8,
      y0: -0.011,
      y1: 0.011,
      rIn0: 0.144,
      rOut0: 0.168,
      outerSlot: 0,
      outerColors: [p.copperGold, p.copperShadow],
      innerSlot: 0,
      innerColor: p.copperShadow,
      topSlot: 1,
      topColor: p.paperWhiteEdge,
      bottomSlot: 0,
      bottomColor: p.copperGold
    });

    // 8. Base Harmonic Wave Rings (`wave_ring_inner` & `wave_ring_outer`)
    this.addAnnularRing(this.bones.wave_ring_inner, {
      sides: 8,
      y0: -0.01,
      y1: 0.01,
      rIn0: 0.475,
      rOut0: 0.522,
      outerSlot: 2,
      outerColors: [p.crystalCyan, p.crystalViolet],
      innerSlot: 2,
      innerColor: p.crystalViolet,
      topSlot: 2,
      topColor: p.crystalWarmGold,
      bottomSlot: null
    });

    this.addAnnularRing(this.bones.wave_ring_outer, {
      sides: 8,
      y0: -0.008,
      y1: 0.008,
      rIn0: 0.555,
      rOut0: 0.602,
      outerSlot: 2,
      outerColors: [p.crystalWarmGold, p.crystalCyan],
      innerSlot: 2,
      innerColor: p.crystalCyan,
      topSlot: 1,
      topColor: p.paperWhiteEdge,
      bottomSlot: null
    });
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

  private evaluatePoseForState(
    state: ResonancePillarState,
    t: number
  ): {
    crystalY: number;
    crystalScale: number;
    crystalRotY: number;
    crystalRotZ: number;
    haloRotX: number;
    haloRotY: number;
    fluteScaleXZ: number;
    fluteScaleY: number;
    collarScaleXZ: number;
    waveInnerScale: number;
    waveInnerY: number;
    waveOuterScale: number;
    waveOuterY: number;
    emissiveIntensity: number;
    emissiveColor: THREE.Color;
  } {
    const st = this.spec.states;
    if (state === 'dormant') {
      const d = st.dormant;
      return {
        crystalY: d.crystalOffsetY + Math.sin(t * 0.9) * 0.004,
        crystalScale: d.crystalScale,
        crystalRotY: t * d.crystalSpinSpeed,
        crystalRotZ: 0.04,
        haloRotX: d.haloTiltRad,
        haloRotY: -t * 0.12,
        fluteScaleXZ: 0.96,
        fluteScaleY: d.fluteScaleY,
        collarScaleXZ: 1.0,
        waveInnerScale: d.waveInnerScale,
        waveInnerY: -0.004,
        waveOuterScale: d.waveOuterScale,
        waveOuterY: -0.002,
        emissiveIntensity: d.emissiveIntensity,
        emissiveColor: this.col(d.emissiveColor).clone()
      };
    }

    if (state === 'resonating') {
      const r = st.resonating;
      const pulse = Math.sin(t * Math.PI * 2 * r.flutePulseHz);
      const waveA = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.15);
      const waveB = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.15 - 1.35);
      return {
        crystalY: r.crystalOffsetY + Math.sin(t * Math.PI * 2 * r.crystalBobHz) * r.crystalBobAmp,
        crystalScale: r.crystalScale + pulse * 0.04,
        crystalRotY: t * r.crystalSpinSpeed,
        crystalRotZ: Math.sin(t * 2.2) * 0.12,
        haloRotX: r.haloTiltRad + Math.sin(t * 1.8) * 0.16,
        haloRotY: -t * 2.4,
        fluteScaleXZ: 1.04 + pulse * 0.06,
        fluteScaleY: 1.0 + pulse * r.flutePulseAmp,
        collarScaleXZ: 1.02 + pulse * 0.015,
        waveInnerScale: r.waveInnerScale + waveA * r.wavePulseAmp,
        waveInnerY: 0.012 + waveA * 0.022,
        waveOuterScale: r.waveOuterScale + waveB * (r.wavePulseAmp * 1.25),
        waveOuterY: 0.006 + waveB * 0.016,
        emissiveIntensity: r.emissiveIntensity + pulse * 0.12,
        emissiveColor: this.col(r.emissiveColor).clone()
      };
    }

    const dm = st.damped;
    const micro = Math.sin(t * 4.2) * Math.exp(-((t % 3.5) * 1.1)) * 0.03;
    return {
      crystalY: dm.crystalOffsetY,
      crystalScale: dm.crystalScale,
      crystalRotY: t * dm.crystalSpinSpeed,
      crystalRotZ: dm.crystalTiltRad + micro,
      haloRotX: dm.haloTiltRad,
      haloRotY: t * 0.25,
      fluteScaleXZ: 0.98,
      fluteScaleY: 0.95,
      collarScaleXZ: dm.collarClampScale,
      waveInnerScale: dm.waveInnerScale + micro * 0.4,
      waveInnerY: -0.002,
      waveOuterScale: dm.waveOuterScale,
      waveOuterY: -0.002,
      emissiveIntensity: dm.emissiveIntensity + Math.abs(micro) * 1.5,
      emissiveColor: this.col(dm.emissiveColor).clone()
    };
  }

  public setState(nextState: ResonancePillarState): void {
    if (nextState !== this.currentState) {
      this.previousState = this.currentState;
      this.currentState = nextState;
    }
    this.transitionProgress = 1.0;
    this.sampleAnimation(this.lastTimeSec);
  }

  public getState(): ResonancePillarState {
    return this.currentState;
  }

  public setTransitionProgress(progress01: number): void {
    this.transitionProgress = THREE.MathUtils.clamp(progress01, 0, 1);
    this.sampleAnimation(this.lastTimeSec);
  }

  public sampleAnimation(timeSec: number): void {
    this.lastTimeSec = timeSec;
    const u = THREE.MathUtils.smoothstep(this.transitionProgress, 0, 1);
    const targetPose = this.evaluatePoseForState(this.currentState, timeSec);
    const fromPose =
      u < 0.999 ? this.evaluatePoseForState(this.previousState, timeSec) : targetPose;

    const lerp = THREE.MathUtils.lerp;

    this.bones.root_ground.position.copy(this.restBonePos.root_ground);
    this.bones.root_ground.rotation.set(0, 0, 0);
    this.bones.root_ground.scale.set(1, 1, 1);

    const crystalRest = this.restBonePos.crystal_core;
    this.bones.crystal_core.position.set(
      crystalRest.x,
      crystalRest.y + lerp(fromPose.crystalY, targetPose.crystalY, u),
      crystalRest.z
    );
    this.bones.crystal_core.rotation.set(
      0,
      lerp(fromPose.crystalRotY, targetPose.crystalRotY, u),
      lerp(fromPose.crystalRotZ, targetPose.crystalRotZ, u)
    );
    this.bones.crystal_core.scale.setScalar(lerp(fromPose.crystalScale, targetPose.crystalScale, u));

    const haloRest = this.restBonePos.crystal_halo;
    this.bones.crystal_halo.position.set(
      haloRest.x,
      haloRest.y + lerp(fromPose.crystalY, targetPose.crystalY, u) * 0.75,
      haloRest.z
    );
    this.bones.crystal_halo.rotation.set(
      lerp(fromPose.haloRotX, targetPose.haloRotX, u),
      lerp(fromPose.haloRotY, targetPose.haloRotY, u),
      0
    );

    const fXZ = lerp(fromPose.fluteScaleXZ, targetPose.fluteScaleXZ, u);
    const fY = lerp(fromPose.fluteScaleY, targetPose.fluteScaleY, u);
    this.bones.flute_pulse.scale.set(fXZ, fY, fXZ);

    const cXZ = lerp(fromPose.collarScaleXZ, targetPose.collarScaleXZ, u);
    this.bones.damper_collar_low.scale.set(cXZ, 1, cXZ);
    this.bones.damper_collar_high.scale.set(cXZ, 1, cXZ);

    const wInRest = this.restBonePos.wave_ring_inner;
    const wInS = lerp(fromPose.waveInnerScale, targetPose.waveInnerScale, u);
    this.bones.wave_ring_inner.position.set(
      wInRest.x,
      wInRest.y + lerp(fromPose.waveInnerY, targetPose.waveInnerY, u),
      wInRest.z
    );
    this.bones.wave_ring_inner.scale.set(wInS, 1, wInS);
    this.bones.wave_ring_inner.rotation.y = timeSec * (this.currentState === 'resonating' ? 0.55 : 0.08);

    const wOutRest = this.restBonePos.wave_ring_outer;
    const wOutS = lerp(fromPose.waveOuterScale, targetPose.waveOuterScale, u);
    this.bones.wave_ring_outer.position.set(
      wOutRest.x,
      wOutRest.y + lerp(fromPose.waveOuterY, targetPose.waveOuterY, u),
      wOutRest.z
    );
    this.bones.wave_ring_outer.scale.set(wOutS, 1, wOutS);
    this.bones.wave_ring_outer.rotation.y = -timeSec * (this.currentState === 'resonating' ? 0.38 : 0.05);

    this.emissiveMaterial.emissive.copy(fromPose.emissiveColor).lerp(targetPose.emissiveColor, u);
    this.emissiveMaterial.emissiveIntensity = lerp(
      fromPose.emissiveIntensity,
      targetPose.emissiveIntensity,
      u
    );

    this.root.updateMatrixWorld(true);
  }

  public getNavigationProxy(): ResonancePillarNavigationProxy {
    const c = this.spec.navigation.collider;
    const wc = this.spec.navigation.walkableCorridor;
    const activeWaveVisualRadius =
      this.currentState === 'resonating'
        ? 0.78
        : this.currentState === 'damped'
          ? 0.55
          : 0.49;

    return {
      state: this.currentState,
      passable: false,
      footColliders: [
        {
          id: c.id,
          shape: 'cylinder',
          center: [c.center[0], c.center[1], c.center[2]],
          radius: c.radius,
          height: c.height,
          r: c.radius,
          h: c.height
        }
      ],
      walkableCorridor: {
        innerBlockedRadius: wc.innerBlockedRadius,
        outerSafeRadius: wc.outerSafeRadius,
        minCorridorWidth: wc.minCorridorWidth,
        activeWaveVisualRadius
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
    socketName: ResonancePillarSocketName,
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

export function createResonancePillarProp(
  customSpec?: Partial<ResonancePillarAssetSpec>
): ResonancePillarProp {
  return new ResonancePillarProp(customSpec);
}
