import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FoldCrackWallState = 'intact' | 'cracked-hint' | 'breached';

export type FoldCrackWallBoneName =
  | 'root_ground'
  | 'wall_frame'
  | 'crack_glow'
  | 'shard_ul'
  | 'shard_ur'
  | 'shard_ll'
  | 'shard_lr'
  | 'back_flap_l'
  | 'back_flap_r'
  | 'grass_tuft_l'
  | 'grass_tuft_r';

export type FoldCrackWallSocketName =
  | 'ground'
  | 'crackCenterSocket'
  | 'passageEntrySocket'
  | 'passageCenterSocket'
  | 'passageExitSocket'
  | 'crestTopSocket';

export interface PropCoordinateSystem {
  up: string;
  forward: string;
  right: string;
  groundY: number;
  unit: string;
}

export interface FoldCrackWallBoneDef {
  name: FoldCrackWallBoneName;
  parent: FoldCrackWallBoneName | null;
  position: [number, number, number];
}

export interface FoldCrackWallSocketDef {
  bone: FoldCrackWallBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface FoldCrackWallAssetSpec {
  schema: string;
  id: string;
  code: string;
  slot: string;
  displayName: string;
  island: string;
  category: string;
  coordinateSystem: PropCoordinateSystem;
  defaultState: FoldCrackWallState;
  states: FoldCrackWallState[];
  palette: Record<string, string>;
  proportions: {
    totalWidth: number;
    wallWidth: number;
    wallHeight: number;
    wallDepth: number;
    thresholdDepth: number;
    thresholdHeight: number;
    archHalfWidth: number;
    archApexY: number;
    paperEdgeThickness: number;
  };
  bones: FoldCrackWallBoneDef[];
  sockets: Record<FoldCrackWallSocketName, FoldCrackWallSocketDef>;
  navigation: {
    corridorWidth: number;
    corridorDepth: number;
    corridorHeight: number;
    passableProgressThreshold: number;
  };
  animation: {
    grassSwayHz: number;
    grassSwayRad: number;
    hintPulseHz: number;
    hintCrackSpread: number;
    hintEmissiveBase: number;
    hintEmissiveAmp: number;
  };
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<Partial<U>>
    : T[K] extends ReadonlyArray<infer U>
      ? ReadonlyArray<Partial<U>>
      : T[K] extends object
        ? DeepPartial<T[K]>
        : T[K];
};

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

export interface FootColliderBox {
  id: string;
  shape: 'aabb';
  min: [number, number, number];
  max: [number, number, number];
  blocking: boolean;
}

export interface WalkableCorridor {
  passable: boolean;
  center: [number, number, number];
  width: number;
  depth: number;
  height: number;
  entryPoint: [number, number, number];
  exitPoint: [number, number, number];
}

export interface NavigationProxy<S extends string = FoldCrackWallState> {
  state: S;
  passable: boolean;
  footColliders: FootColliderBox[];
  walkableCorridor: WalkableCorridor;
}

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

type Pt2 = [number, number];
type Pt3 = [number, number, number];
type MatSlot = 0 | 1 | 2;

const DEFAULT_SPEC = assetSpecJson as unknown as FoldCrackWallAssetSpec;

function resolveSpec(custom?: DeepPartial<FoldCrackWallAssetSpec>): FoldCrackWallAssetSpec {
  const proportions = {
    ...DEFAULT_SPEC.proportions,
    ...(custom?.proportions ?? {})
  };

  const boneOverrides = new Map<FoldCrackWallBoneName, Partial<FoldCrackWallBoneDef>>();
  if (custom?.bones) {
    for (const b of custom.bones) {
      if (b?.name) boneOverrides.set(b.name, b);
    }
  }

  const bones: FoldCrackWallBoneDef[] = DEFAULT_SPEC.bones.map((base) => {
    const ov = boneOverrides.get(base.name);
    return {
      name: base.name,
      parent: ov?.parent !== undefined ? ov.parent : base.parent,
      position: ov?.position
        ? [
            ov.position[0] ?? base.position[0],
            ov.position[1] ?? base.position[1],
            ov.position[2] ?? base.position[2]
          ]
        : [base.position[0], base.position[1], base.position[2]]
    };
  });

  const sockets = {} as Record<FoldCrackWallSocketName, FoldCrackWallSocketDef>;
  for (const k of Object.keys(DEFAULT_SPEC.sockets) as FoldCrackWallSocketName[]) {
    const base = DEFAULT_SPEC.sockets[k];
    const ov = custom?.sockets?.[k];
    sockets[k] = {
      bone: (ov?.bone as FoldCrackWallBoneName | undefined) ?? base.bone,
      offset: ov?.offset
        ? [
            ov.offset[0] ?? base.offset[0],
            ov.offset[1] ?? base.offset[1],
            ov.offset[2] ?? base.offset[2]
          ]
        : [base.offset[0], base.offset[1], base.offset[2]],
      purpose: ov?.purpose ?? base.purpose
    };
  }

  return {
    schema: custom?.schema ?? DEFAULT_SPEC.schema,
    id: custom?.id ?? DEFAULT_SPEC.id,
    code: custom?.code ?? DEFAULT_SPEC.code,
    slot: custom?.slot ?? DEFAULT_SPEC.slot,
    displayName: custom?.displayName ?? DEFAULT_SPEC.displayName,
    island: custom?.island ?? DEFAULT_SPEC.island,
    category: custom?.category ?? DEFAULT_SPEC.category,
    coordinateSystem: {
      ...DEFAULT_SPEC.coordinateSystem,
      ...(custom?.coordinateSystem ?? {})
    },
    defaultState: (custom?.defaultState as FoldCrackWallState | undefined) ?? DEFAULT_SPEC.defaultState,
    states: [...DEFAULT_SPEC.states],
    palette: Object.fromEntries(
      Object.entries({
        ...DEFAULT_SPEC.palette,
        ...(custom?.palette ?? {})
      }).filter((e): e is [string, string] => typeof e[1] === 'string')
    ),
    proportions,
    bones,
    sockets,
    navigation: {
      ...DEFAULT_SPEC.navigation,
      ...(custom?.navigation ?? {})
    },
    animation: {
      ...DEFAULT_SPEC.animation,
      ...(custom?.animation ?? {})
    }
  };
}

function attachPaperShaderHooks(
  mat: THREE.MeshStandardMaterial,
  uniforms: SurfaceUniforms,
  cacheKey: string
): void {
  mat.userData.surfaceUniforms = uniforms;
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    const u = (mat.userData.surfaceUniforms as SurfaceUniforms | undefined) ?? uniforms;
    shader.uniforms.uTelegraph = u.uTelegraph;
    shader.uniforms.uHitFlash = u.uHitFlash;
    shader.uniforms.uTelegraphColor = u.uTelegraphColor;
    shader.uniforms.uHitFlashColor = u.uHitFlashColor;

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
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.1);
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.5;
      }
      if (uHitFlash > 0.001) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
      }
      #include <dithering_fragment>
      `
    );
  };
}

function signedArea2D(poly: Pt2[]): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

function cross2D(a: Pt2, b: Pt2, c: Pt2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function pointInTri2D(p: Pt2, a: Pt2, b: Pt2, c: Pt2): boolean {
  const c1 = cross2D(a, b, p);
  const c2 = cross2D(b, c, p);
  const c3 = cross2D(c, a, p);
  return c1 >= -1e-7 && c2 >= -1e-7 && c3 >= -1e-7;
}

function triangulateSimplePolygon2D(ptsInput: Pt2[]): [number, number, number][] {
  const n = ptsInput.length;
  if (n < 3) return [];
  const idx = Array.from({ length: n }, (_, i) => i);
  if (signedArea2D(ptsInput) < 0) idx.reverse();

  const tris: [number, number, number][] = [];
  let guard = 0;
  while (idx.length > 3 && guard < n * n + 16) {
    guard++;
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const iPrev = idx[(i - 1 + idx.length) % idx.length];
      const iCurr = idx[i];
      const iNext = idx[(i + 1) % idx.length];
      const a = ptsInput[iPrev];
      const b = ptsInput[iCurr];
      const c = ptsInput[iNext];
      if (cross2D(a, b, c) <= 1e-7) continue;

      let hasInside = false;
      for (let j = 0; j < idx.length; j++) {
        const ij = idx[j];
        if (ij === iPrev || ij === iCurr || ij === iNext) continue;
        if (pointInTri2D(ptsInput[ij], a, b, c)) {
          hasInside = true;
          break;
        }
      }
      if (!hasInside) {
        tris.push([iPrev, iCurr, iNext]);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  if (idx.length === 3) {
    tris.push([idx[0], idx[1], idx[2]]);
  }
  return tris;
}

class SkinGeometryBuilder {
  private readonly buckets: {
    pos: number[];
    col: number[];
    sIdx: number[];
    sWgt: number[];
  }[] = [
    { pos: [], col: [], sIdx: [], sWgt: [] },
    { pos: [], col: [], sIdx: [], sWgt: [] },
    { pos: [], col: [], sIdx: [], sWgt: [] }
  ];

  private readonly boneIndexMap: Record<FoldCrackWallBoneName, number>;

  constructor(bones: FoldCrackWallBoneDef[]) {
    this.boneIndexMap = {} as Record<FoldCrackWallBoneName, number>;
    bones.forEach((b, idx) => {
      this.boneIndexMap[b.name] = idx;
    });
  }

  public addTri(
    slot: MatSlot,
    a: Pt3,
    b: Pt3,
    c: Pt3,
    colorA: THREE.Color,
    colorB: THREE.Color,
    colorC: THREE.Color,
    bone: FoldCrackWallBoneName,
    outwardHint?: THREE.Vector3
  ): void {
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const abz = b[2] - a[2];
    const acx = c[0] - a[0];
    const acy = c[1] - a[1];
    const acz = c[2] - a[2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const area2 = Math.hypot(nx, ny, nz);
    if (area2 <= 1e-7) return;

    let p1 = a;
    let p2 = b;
    let p3 = c;
    let c1 = colorA;
    let c2 = colorB;
    let c3 = colorC;

    if (outwardHint && nx * outwardHint.x + ny * outwardHint.y + nz * outwardHint.z < 0) {
      p2 = c;
      p3 = b;
      c2 = colorC;
      c3 = colorB;
    }

    const bucket = this.buckets[slot];
    const bi = this.boneIndexMap[bone];
    for (const [pt, col] of [
      [p1, c1],
      [p2, c2],
      [p3, c3]
    ] as [Pt3, THREE.Color][]) {
      bucket.pos.push(pt[0], pt[1], pt[2]);
      bucket.col.push(col.r, col.g, col.b);
      bucket.sIdx.push(bi, 0, 0, 0);
      bucket.sWgt.push(1, 0, 0, 0);
    }
  }

  public addExtrudedPolygonXY(opts: {
    poly: Pt2[];
    zBack: number;
    zFront: number;
    bone: FoldCrackWallBoneName;
    frontColor: THREE.Color | ((p: Pt3) => THREE.Color);
    backColor: THREE.Color | ((p: Pt3) => THREE.Color);
    sideColor: THREE.Color;
    faceSlot?: MatSlot;
    sideSlot?: MatSlot;
    edgeMask?: (edgeIndex: number, a: Pt2, b: Pt2) => { slot: MatSlot; color: THREE.Color };
    frontRelief?: (u: number, v: number) => number;
    backRelief?: (u: number, v: number) => number;
  }): void {
    const poly = opts.poly.slice();
    if (signedArea2D(poly) < 0) poly.reverse();
    const tris = triangulateSimplePolygon2D(poly);
    const faceSlot = opts.faceSlot ?? 0;
    const defaultSideSlot = opts.sideSlot ?? 0;

    const evalCol = (fn: THREE.Color | ((p: Pt3) => THREE.Color), p: Pt3): THREE.Color =>
      typeof fn === 'function' ? fn(p) : fn;

    const frontPts: Pt3[] = poly.map(([u, v]) => [
      u,
      v,
      opts.zFront + (opts.frontRelief ? opts.frontRelief(u, v) : 0)
    ]);
    const backPts: Pt3[] = poly.map(([u, v]) => [
      u,
      v,
      opts.zBack + (opts.backRelief ? opts.backRelief(u, v) : 0)
    ]);

    const nFront = new THREE.Vector3(0, 0, 1);
    const nBack = new THREE.Vector3(0, 0, -1);

    for (const [ia, ib, ic] of tris) {
      const fa = frontPts[ia];
      const fb = frontPts[ib];
      const fc = frontPts[ic];
      this.addTri(
        faceSlot,
        fa,
        fb,
        fc,
        evalCol(opts.frontColor, fa),
        evalCol(opts.frontColor, fb),
        evalCol(opts.frontColor, fc),
        opts.bone,
        nFront
      );

      const ba = backPts[ia];
      const bb = backPts[ib];
      const bc = backPts[ic];
      this.addTri(
        faceSlot,
        ba,
        bc,
        bb,
        evalCol(opts.backColor, ba),
        evalCol(opts.backColor, bc),
        evalCol(opts.backColor, bb),
        opts.bone,
        nBack
      );
    }

    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const a2 = poly[i];
      const b2 = poly[j];
      const dx = b2[0] - a2[0];
      const dy = b2[1] - a2[1];
      const outSide = new THREE.Vector3(dy, -dx, 0);
      const mask = opts.edgeMask
        ? opts.edgeMask(i, a2, b2)
        : { slot: defaultSideSlot, color: opts.sideColor };

      const bi = backPts[i];
      const bj = backPts[j];
      const fj = frontPts[j];
      const fi = frontPts[i];

      this.addTri(mask.slot, bi, bj, fj, mask.color, mask.color, mask.color, opts.bone, outSide);
      this.addTri(mask.slot, bi, fj, fi, mask.color, mask.color, mask.color, opts.bone, outSide);
    }
  }

  public addLoftedFrustumY(opts: {
    bottomRing: Pt3[];
    topRing: Pt3[];
    bone: FoldCrackWallBoneName;
    topColor: THREE.Color;
    bottomColor: THREE.Color;
    sideColorFn: (edgeIdx: number, mid: Pt3) => { slot: MatSlot; color: THREE.Color };
    topSlot?: MatSlot;
    bottomSlot?: MatSlot;
    capTop?: boolean;
    capBottom?: boolean;
  }): void {
    const n = opts.bottomRing.length;
    if (n < 3 || opts.topRing.length !== n) return;
    const capTop = opts.capTop ?? true;
    const capBottom = opts.capBottom ?? true;

    const centroid: Pt3 = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      centroid[0] += opts.bottomRing[i][0] + opts.topRing[i][0];
      centroid[1] += opts.bottomRing[i][1] + opts.topRing[i][1];
      centroid[2] += opts.bottomRing[i][2] + opts.topRing[i][2];
    }
    centroid[0] /= 2 * n;
    centroid[1] /= 2 * n;
    centroid[2] /= 2 * n;

    const outFromCenter = (a: Pt3, b: Pt3, c: Pt3): THREE.Vector3 =>
      new THREE.Vector3(
        (a[0] + b[0] + c[0]) / 3 - centroid[0],
        (a[1] + b[1] + c[1]) / 3 - centroid[1],
        (a[2] + b[2] + c[2]) / 3 - centroid[2]
      );

    for (let i = 1; i < n - 1; i++) {
      if (capTop) {
        const a = opts.topRing[0];
        const b = opts.topRing[i];
        const c = opts.topRing[i + 1];
        this.addTri(
          opts.topSlot ?? 0,
          a,
          b,
          c,
          opts.topColor,
          opts.topColor,
          opts.topColor,
          opts.bone,
          outFromCenter(a, b, c)
        );
      }

      if (capBottom) {
        const d = opts.bottomRing[0];
        const e = opts.bottomRing[i + 1];
        const f = opts.bottomRing[i];
        this.addTri(
          opts.bottomSlot ?? 0,
          d,
          e,
          f,
          opts.bottomColor,
          opts.bottomColor,
          opts.bottomColor,
          opts.bone,
          outFromCenter(d, e, f)
        );
      }
    }

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const b0 = opts.bottomRing[i];
      const b1 = opts.bottomRing[j];
      const t1 = opts.topRing[j];
      const t0 = opts.topRing[i];
      const mid: Pt3 = [
        (b0[0] + b1[0] + t1[0] + t0[0]) * 0.25,
        (b0[1] + b1[1] + t1[1] + t0[1]) * 0.25,
        (b0[2] + b1[2] + t1[2] + t0[2]) * 0.25
      ];
      const { slot, color } = opts.sideColorFn(i, mid);
      this.addTri(slot, b0, b1, t1, color, color, color, opts.bone, outFromCenter(b0, b1, t1));
      this.addTri(slot, b0, t1, t0, color, color, color, opts.bone, outFromCenter(b0, t1, t0));
    }
  }

  public addGrassBlade(opts: {
    base: Pt3;
    tipOffset: Pt3;
    width: number;
    thickness: number;
    yawRad: number;
    bone: FoldCrackWallBoneName;
    colBase: THREE.Color;
    colTip: THREE.Color;
    colEdge: THREE.Color;
  }): void {
    const cos = Math.cos(opts.yawRad);
    const sin = Math.sin(opts.yawRad);
    const toWorld = (lx: number, ly: number, lz: number): Pt3 => [
      opts.base[0] + lx * cos + lz * sin,
      opts.base[1] + ly,
      opts.base[2] - lx * sin + lz * cos
    ];

    const h = opts.tipOffset[1];
    const bendZ = opts.tipOffset[2];
    const hw = opts.width * 0.5;
    const ht = opts.thickness * 0.5;

    const bRing: Pt3[] = [
      toWorld(-hw, 0, ht),
      toWorld(hw, 0, ht),
      toWorld(hw, 0, -ht),
      toWorld(-hw, 0, -ht)
    ];
    const mRing: Pt3[] = [
      toWorld(-hw * 0.72, h * 0.52, bendZ * 0.42 + ht * 0.8),
      toWorld(hw * 0.72, h * 0.52, bendZ * 0.42 + ht * 0.8),
      toWorld(hw * 0.72, h * 0.52, bendZ * 0.42 - ht * 0.8),
      toWorld(-hw * 0.72, h * 0.52, bendZ * 0.42 - ht * 0.8)
    ];
    const tipPt: Pt3 = toWorld(opts.tipOffset[0], h, bendZ);

    this.addLoftedFrustumY({
      bottomRing: bRing,
      topRing: mRing,
      bone: opts.bone,
      topColor: opts.colTip,
      bottomColor: opts.colBase,
      capTop: false,
      sideColorFn: (idx) =>
        idx === 1 || idx === 3
          ? { slot: 1, color: opts.colEdge }
          : { slot: 0, color: opts.colBase.clone().lerp(opts.colTip, 0.4) }
    });

    const apexCenter: Pt3 = [
      (mRing[0][0] + mRing[2][0] + tipPt[0]) / 3,
      (mRing[0][1] + mRing[2][1] + tipPt[1]) / 3,
      (mRing[0][2] + mRing[2][2] + tipPt[2]) / 3
    ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const a = mRing[i];
      const b = mRing[j];
      const hint = new THREE.Vector3(
        (a[0] + b[0] + tipPt[0]) / 3 - apexCenter[0],
        (a[1] + b[1] + tipPt[1]) / 3 - apexCenter[1],
        (a[2] + b[2] + tipPt[2]) / 3 - apexCenter[2]
      );
      const isEdge = i === 1 || i === 3;
      this.addTri(
        isEdge ? 1 : 0,
        a,
        b,
        tipPt,
        isEdge ? opts.colEdge : opts.colTip,
        isEdge ? opts.colEdge : opts.colTip,
        isEdge ? opts.colEdge : opts.colTip,
        opts.bone,
        hint
      );
    }
  }

  public build(): { geometry: THREE.BufferGeometry; usedMaterialSlots: MatSlot[] } {
    const allPos: number[] = [];
    const allCol: number[] = [];
    const allIdx: number[] = [];
    const allWgt: number[] = [];
    const groups: { start: number; count: number; materialIndex: number }[] = [];
    const usedSlots: MatSlot[] = [];

    let vertexCursor = 0;
    for (let slot = 0 as MatSlot; slot <= 2; slot = (slot + 1) as MatSlot) {
      const b = this.buckets[slot];
      const vCount = b.pos.length / 3;
      if (vCount === 0) continue;
      const matArrayIndex = usedSlots.length;
      usedSlots.push(slot);

      for (let i = 0; i < b.pos.length; i++) allPos.push(b.pos[i]);
      for (let i = 0; i < b.col.length; i++) allCol.push(b.col[i]);
      for (let i = 0; i < b.sIdx.length; i++) allIdx.push(b.sIdx[i]);
      for (let i = 0; i < b.sWgt.length; i++) allWgt.push(b.sWgt[i]);

      groups.push({ start: vertexCursor, count: vCount, materialIndex: matArrayIndex });
      vertexCursor += vCount;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(allPos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(allCol, 3));
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(allIdx, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(allWgt, 4));
    geom.clearGroups();
    for (const g of groups) {
      geom.addGroup(g.start, g.count, g.materialIndex);
    }
    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    return { geometry: geom, usedMaterialSlots: usedSlots };
  }
}

function buildFoldCrackWallGeometry(spec: FoldCrackWallAssetSpec): {
  geometry: THREE.BufferGeometry;
  usedMaterialSlots: MatSlot[];
} {
  const builder = new SkinGeometryBuilder(spec.bones);
  const pal = spec.palette;

  const colEdge = new THREE.Color(pal.paperWhiteEdge);
  const colRockLight = new THREE.Color(pal.rockSmokyLight);
  const colRockMid = new THREE.Color(pal.rockSmokyMid);
  const colRockDark = new THREE.Color(pal.rockSmokyDark);
  const colRockShadow = new THREE.Color(pal.rockCreaseShadow);
  const colSandTop = new THREE.Color(pal.sandstoneTop);
  const colSandHi = new THREE.Color(pal.sandstoneHighlight);
  const colSandShade = new THREE.Color(pal.sandstoneShade);
  const colPassageDeep = new THREE.Color(pal.darkPassageDeep);
  const colPassageLift = colPassageDeep.clone().lerp(colRockDark, 0.28);
  const colPassageInner = new THREE.Color(pal.darkPassageInner);
  const colAmber = new THREE.Color(pal.amberHintGlow);
  const colAmberCore = new THREE.Color(pal.amberHintCore);
  const colGrassLight = new THREE.Color(pal.mossGrassLight);
  const colGrassDark = new THREE.Color(pal.mossGrassDark);

  const p = spec.proportions;
  const halfTW = p.totalWidth * 0.5;
  const halfTD = p.thresholdDepth * 0.5;
  const thH = p.thresholdHeight;

  builder.addLoftedFrustumY({
    bottomRing: [
      [-halfTW, 0.0, halfTD],
      [halfTW, 0.0, halfTD],
      [halfTW - 0.05, 0.0, -halfTD],
      [-halfTW + 0.05, 0.0, -halfTD]
    ],
    topRing: [
      [-halfTW + 0.03, thH, halfTD - 0.02],
      [halfTW - 0.03, thH, halfTD - 0.02],
      [halfTW - 0.07, thH, -halfTD + 0.02],
      [-halfTW + 0.07, thH, -halfTD + 0.02]
    ],
    bone: 'root_ground',
    topColor: colSandTop,
    bottomColor: colSandShade,
    sideColorFn: (idx) =>
      idx === 0 || idx === 2
        ? { slot: 1, color: colEdge }
        : { slot: 0, color: colSandShade }
  });

  const halfWW = p.wallWidth * 0.5;
  const halfWD = p.wallDepth * 0.5;
  const archW = p.archHalfWidth;

  const rockShadeFn = (pt: Pt3): THREE.Color => {
    const hT = THREE.MathUtils.clamp((pt[1] - thH) / 1.85, 0, 1);
    const xFacet = Math.sin(pt[0] * 3.2) * 0.08;
    return colRockDark.clone().lerp(colRockLight, THREE.MathUtils.clamp(hT * 0.85 + 0.15 + xFacet, 0, 1));
  };

  builder.addExtrudedPolygonXY({
    poly: [
      [-halfWW, thH],
      [-0.78, thH],
      [-0.76, 0.96],
      [-0.80, 1.76],
      [-halfWW + 0.04, 1.72]
    ],
    zBack: -halfWD + 0.02,
    zFront: halfWD - 0.01,
    bone: 'wall_frame',
    frontColor: rockShadeFn,
    backColor: colRockDark,
    sideColor: colRockShadow,
    frontRelief: (u, v) => (u > -0.92 ? 0.024 : -0.01) + (v > 1.0 ? -0.012 : 0.008)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [-0.78, thH],
      [-archW, thH],
      [-0.44, 0.62],
      [-0.27, 1.06],
      [0.0, p.archApexY],
      [0.0, 1.84],
      [-0.76, 1.80],
      [-0.76, 0.96]
    ],
    zBack: -halfWD,
    zFront: halfWD,
    bone: 'wall_frame',
    frontColor: (pt) => rockShadeFn(pt).lerp(colRockMid, 0.22),
    backColor: colRockDark,
    sideColor: colRockMid,
    edgeMask: (idx) => {
      if (idx === 1 || idx === 2 || idx === 3) {
        return { slot: 1, color: colEdge };
      }
      return { slot: 0, color: colRockShadow };
    },
    frontRelief: (u, v) => (u > -0.35 && v > 1.25 ? 0.018 : 0.0)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [archW, thH],
      [0.78, thH],
      [0.76, 0.96],
      [0.76, 1.82],
      [0.0, 1.84],
      [0.0, p.archApexY],
      [0.29, 1.04],
      [0.45, 0.58]
    ],
    zBack: -halfWD,
    zFront: halfWD,
    bone: 'wall_frame',
    frontColor: (pt) => rockShadeFn(pt).lerp(colRockDark, 0.16),
    backColor: colRockDark,
    sideColor: colRockMid,
    edgeMask: (idx) => {
      if (idx === 5 || idx === 6 || idx === 7) {
        return { slot: 1, color: colEdge };
      }
      return { slot: 0, color: colRockShadow };
    },
    frontRelief: (u, v) => (u < 0.35 && v > 1.25 ? 0.015 : -0.006)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [0.78, thH],
      [halfWW, thH],
      [halfWW - 0.04, 1.75],
      [0.76, 1.80],
      [0.76, 0.96]
    ],
    zBack: -halfWD + 0.02,
    zFront: halfWD - 0.01,
    bone: 'wall_frame',
    frontColor: (pt) => rockShadeFn(pt).lerp(colRockShadow, 0.18),
    backColor: colRockShadow,
    sideColor: colRockShadow,
    frontRelief: (u) => (u < 0.92 ? 0.02 : -0.012)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [-0.84, thH + 0.02],
      [-0.73, thH + 0.02],
      [-0.71, 1.77],
      [-0.81, 1.75]
    ],
    zBack: halfWD - 0.01,
    zFront: halfWD + 0.032,
    bone: 'wall_frame',
    frontColor: colRockLight,
    backColor: colRockMid,
    sideColor: colRockShadow,
    edgeMask: (idx) => (idx === 1 ? { slot: 1, color: colEdge } : { slot: 0, color: colRockDark })
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [0.73, thH + 0.02],
      [0.85, thH + 0.02],
      [0.82, 1.78],
      [0.72, 1.80]
    ],
    zBack: halfWD - 0.01,
    zFront: halfWD + 0.03,
    bone: 'wall_frame',
    frontColor: colRockMid,
    backColor: colRockDark,
    sideColor: colRockShadow,
    edgeMask: (idx) => (idx === 3 ? { slot: 1, color: colEdge } : { slot: 0, color: colRockShadow })
  });

  const capSegments: { x0: number; x1: number; yL: number; yR: number; peakAdd: number }[] = [
    { x0: -halfWW + 0.03, x1: -0.52, yL: 1.72, yR: 1.81, peakAdd: 0.20 },
    { x0: -0.52, x1: 0.48, yL: 1.81, yR: 1.83, peakAdd: 0.23 },
    { x0: 0.48, x1: halfWW - 0.03, yL: 1.82, yR: 1.75, peakAdd: 0.21 }
  ];
  for (const seg of capSegments) {
    builder.addLoftedFrustumY({
      bottomRing: [
        [seg.x0, seg.yL, halfWD + 0.015],
        [seg.x1, seg.yR, halfWD + 0.015],
        [seg.x1, seg.yR, -halfWD - 0.01],
        [seg.x0, seg.yL, -halfWD - 0.01]
      ],
      topRing: [
        [seg.x0 + 0.03, seg.yL + seg.peakAdd * 0.72, halfWD * 0.36],
        [seg.x1 - 0.03, seg.yR + seg.peakAdd * 0.76, halfWD * 0.36],
        [seg.x1 - 0.03, seg.yR + seg.peakAdd, -halfWD * 0.62],
        [seg.x0 + 0.03, seg.yL + seg.peakAdd * 0.96, -halfWD * 0.62]
      ],
      bone: 'wall_frame',
      topColor: colSandHi,
      bottomColor: colSandShade,
      sideColorFn: (idx) => {
        if (idx === 0) return { slot: 0, color: colSandTop };
        if (idx === 2) return { slot: 0, color: colSandShade };
        return { slot: 1, color: colEdge };
      }
    });
  }

  builder.addExtrudedPolygonXY({
    poly: [
      [-archW - 0.02, thH],
      [archW + 0.02, thH],
      [0.47, 0.59],
      [0.31, 1.05],
      [0.0, p.archApexY + 0.02],
      [-0.29, 1.07],
      [-0.46, 0.63]
    ],
    zBack: -0.07,
    zFront: 0.07,
    bone: 'wall_frame',
    frontColor: (pt) =>
      colPassageDeep.clone().lerp(colPassageLift, THREE.MathUtils.clamp((pt[1] - thH) / 1.35, 0, 1)),
    backColor: colPassageDeep,
    sideColor: colPassageInner
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [-archW + 0.01, thH + 0.001],
      [archW - 0.01, thH + 0.001],
      [archW - 0.04, thH + 0.016],
      [-archW + 0.04, thH + 0.016]
    ],
    zBack: -halfWD + 0.03,
    zFront: halfWD - 0.03,
    bone: 'wall_frame',
    frontColor: colPassageDeep,
    backColor: colPassageDeep,
    sideColor: colPassageInner
  });

  const yBranches: Pt2[][] = [
    [
      [-0.045, thH + 0.03],
      [0.04, thH + 0.03],
      [0.095, 0.43],
      [0.03, 0.78],
      [-0.055, 0.77],
      [0.01, 0.42]
    ],
    [
      [-0.055, 0.75],
      [0.025, 0.79],
      [-0.23, 1.08],
      [-0.30, 1.03]
    ],
    [
      [-0.035, 0.79],
      [0.045, 0.75],
      [0.31, 1.02],
      [0.25, 1.07]
    ],
    [
      [0.03, 0.41],
      [0.08, 0.46],
      [0.24, 0.54],
      [0.21, 0.49]
    ]
  ];
  for (const br of yBranches) {
    builder.addExtrudedPolygonXY({
      poly: br,
      zBack: 0.08,
      zFront: 0.185,
      bone: 'crack_glow',
      frontColor: colAmberCore,
      backColor: colAmber,
      sideColor: colAmber,
      faceSlot: 2,
      sideSlot: 2
    });
  }

  builder.addExtrudedPolygonXY({
    poly: [
      [-0.255, 1.058],
      [0.0, 1.352],
      [0.272, 1.04],
      [0.0, 0.785]
    ],
    zBack: 0.085,
    zFront: halfWD + 0.006,
    bone: 'shard_ul',
    frontColor: (pt) => rockShadeFn(pt).lerp(colRockLight, 0.14),
    backColor: colRockShadow,
    sideColor: colRockDark,
    edgeMask: (idx) =>
      idx === 2 || idx === 3 ? { slot: 1, color: colEdge } : { slot: 0, color: colRockMid },
    frontRelief: (_u, v) => (v < 0.92 ? 0.015 : 0.0)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [-0.476, thH + 0.004],
      [-0.022, thH + 0.004],
      [0.036, 0.425],
      [-0.022, 0.758],
      [-0.268, 1.042],
      [-0.442, 0.62]
    ],
    zBack: 0.085,
    zFront: halfWD + 0.008,
    bone: 'shard_ll',
    frontColor: (pt) => rockShadeFn(pt).lerp(colRockMid, 0.12),
    backColor: colRockShadow,
    sideColor: colRockDark,
    edgeMask: (idx) =>
      idx === 1 || idx === 2 || idx === 3
        ? { slot: 1, color: colEdge }
        : { slot: 0, color: colRockMid },
    frontRelief: (u, v) => (u > -0.22 && v < 0.8 ? 0.018 : 0.0)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [0.016, 0.762],
      [0.066, 0.445],
      [0.446, 0.582],
      [0.284, 1.024]
    ],
    zBack: 0.085,
    zFront: halfWD + 0.007,
    bone: 'shard_ur',
    frontColor: (pt) => rockShadeFn(pt),
    backColor: colRockShadow,
    sideColor: colRockDark,
    edgeMask: (idx) =>
      idx === 0 || idx === 3 ? { slot: 1, color: colEdge } : { slot: 0, color: colRockShadow },
    frontRelief: (u, v) => (u < 0.2 && v > 0.65 ? 0.018 : -0.004)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [0.004, thH + 0.004],
      [0.476, thH + 0.004],
      [0.448, 0.574],
      [0.068, 0.432]
    ],
    zBack: 0.085,
    zFront: halfWD + 0.008,
    bone: 'shard_lr',
    frontColor: (pt) => rockShadeFn(pt).lerp(colRockDark, 0.16),
    backColor: colRockShadow,
    sideColor: colRockShadow,
    edgeMask: (idx) => (idx === 3 ? { slot: 1, color: colEdge } : { slot: 0, color: colRockShadow }),
    frontRelief: (u, v) => (u < 0.2 && v > 0.2 ? 0.015 : -0.005)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [-0.47, thH + 0.005],
      [-0.44, 0.62],
      [-0.27, 1.05],
      [-0.01, 1.34],
      [-0.01, thH + 0.005]
    ],
    zBack: -halfWD - 0.004,
    zFront: -0.085,
    bone: 'back_flap_l',
    frontColor: colRockShadow,
    backColor: colRockMid,
    sideColor: colRockDark,
    edgeMask: (idx) => (idx === 3 ? { slot: 1, color: colEdge } : { slot: 0, color: colRockShadow })
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [0.01, thH + 0.005],
      [0.01, 1.34],
      [0.28, 1.03],
      [0.45, 0.58],
      [0.47, thH + 0.005]
    ],
    zBack: -halfWD - 0.004,
    zFront: -0.085,
    bone: 'back_flap_r',
    frontColor: colRockShadow,
    backColor: colRockDark,
    sideColor: colRockShadow,
    edgeMask: (idx) => (idx === 0 ? { slot: 1, color: colEdge } : { slot: 0, color: colRockShadow })
  });

  const leftGrassOrigin: Pt3 = [-1.05, thH, 0.26];
  builder.addGrassBlade({
    base: leftGrassOrigin,
    tipOffset: [-0.05, 0.30, 0.04],
    width: 0.065,
    thickness: 0.016,
    yawRad: 0.22,
    bone: 'grass_tuft_l',
    colBase: colGrassDark,
    colTip: colGrassLight,
    colEdge
  });
  builder.addGrassBlade({
    base: [leftGrassOrigin[0] + 0.05, thH, leftGrassOrigin[2] + 0.02],
    tipOffset: [0.02, 0.36, 0.05],
    width: 0.07,
    thickness: 0.016,
    yawRad: -0.14,
    bone: 'grass_tuft_l',
    colBase: colGrassDark,
    colTip: colGrassLight,
    colEdge
  });
  builder.addGrassBlade({
    base: [leftGrassOrigin[0] + 0.09, thH, leftGrassOrigin[2] - 0.02],
    tipOffset: [0.07, 0.24, 0.03],
    width: 0.056,
    thickness: 0.015,
    yawRad: -0.4,
    bone: 'grass_tuft_l',
    colBase: colGrassDark,
    colTip: colGrassLight,
    colEdge
  });

  const rightGrassOrigin: Pt3 = [1.05, thH, 0.26];
  builder.addGrassBlade({
    base: rightGrassOrigin,
    tipOffset: [0.05, 0.31, 0.04],
    width: 0.065,
    thickness: 0.016,
    yawRad: -0.22,
    bone: 'grass_tuft_r',
    colBase: colGrassDark,
    colTip: colGrassLight,
    colEdge
  });
  builder.addGrassBlade({
    base: [rightGrassOrigin[0] - 0.05, thH, rightGrassOrigin[2] + 0.02],
    tipOffset: [-0.02, 0.35, 0.05],
    width: 0.068,
    thickness: 0.016,
    yawRad: 0.16,
    bone: 'grass_tuft_r',
    colBase: colGrassDark,
    colTip: colGrassLight,
    colEdge
  });
  builder.addGrassBlade({
    base: [rightGrassOrigin[0] - 0.09, thH, rightGrassOrigin[2] - 0.02],
    tipOffset: [-0.07, 0.23, 0.03],
    width: 0.055,
    thickness: 0.015,
    yawRad: 0.38,
    bone: 'grass_tuft_r',
    colBase: colGrassDark,
    colTip: colGrassLight,
    colEdge
  });

  const pebbles: { cx: number; cz: number; rx: number; rz: number; h: number }[] = [
    { cx: -0.90, cz: 0.38, rx: 0.072, rz: 0.056, h: 0.066 },
    { cx: 0.90, cz: 0.37, rx: 0.078, rz: 0.060, h: 0.072 }
  ];
  for (const pb of pebbles) {
    builder.addLoftedFrustumY({
      bottomRing: [
        [pb.cx - pb.rx, thH, pb.cz + pb.rz],
        [pb.cx + pb.rx, thH, pb.cz + pb.rz * 0.85],
        [pb.cx + pb.rx * 0.9, thH, pb.cz - pb.rz],
        [pb.cx - pb.rx * 0.85, thH, pb.cz - pb.rz * 0.9]
      ],
      topRing: [
        [pb.cx - pb.rx * 0.55, thH + pb.h, pb.cz + pb.rz * 0.5],
        [pb.cx + pb.rx * 0.5, thH + pb.h * 0.92, pb.cz + pb.rz * 0.45],
        [pb.cx + pb.rx * 0.48, thH + pb.h, pb.cz - pb.rz * 0.5],
        [pb.cx - pb.rx * 0.45, thH + pb.h * 0.95, pb.cz - pb.rz * 0.45]
      ],
      bone: 'wall_frame',
      topColor: colRockLight,
      bottomColor: colRockShadow,
      sideColorFn: (idx) => ({
        slot: 0,
        color: idx % 2 === 0 ? colRockMid : colRockDark
      })
    });
  }

  return builder.build();
}

export class FoldCrackWallProp {
  public readonly root: THREE.Group;
  public readonly skinnedMesh: THREE.SkinnedMesh;
  public readonly skeleton: THREE.Skeleton;
  public readonly bones: Record<FoldCrackWallBoneName, THREE.Bone>;
  public readonly sockets: Record<FoldCrackWallSocketName, THREE.Object3D>;
  public readonly spec: FoldCrackWallAssetSpec;

  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly emissiveMaterial: THREE.MeshStandardMaterial;

  private readonly restLocalPos: Record<FoldCrackWallBoneName, THREE.Vector3>;
  private readonly surfaceUniforms: SurfaceUniforms;
  private state: FoldCrackWallState;
  private transitionProgress = 0;
  private animTimeSec = 0;

  constructor(customSpec?: DeepPartial<FoldCrackWallAssetSpec>) {
    this.spec = resolveSpec(customSpec);
    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.surfaceUniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = new THREE.MeshStandardMaterial({
      name: `${this.spec.id}-surface`,
      color: 0xffffff,
      vertexColors: true,
      flatShading: true,
      side: THREE.FrontSide,
      roughness: 0.92,
      metalness: 0.02
    });
    attachPaperShaderHooks(this.surfaceMaterial, this.surfaceUniforms, 'fold-crack-wall-surface-v1');

    this.cutEdgeMaterial = new THREE.MeshStandardMaterial({
      name: `${this.spec.id}-cut-edge`,
      color: 0xffffff,
      vertexColors: true,
      flatShading: false,
      side: THREE.FrontSide,
      roughness: 0.85,
      metalness: 0.01
    });
    attachPaperShaderHooks(this.cutEdgeMaterial, this.surfaceUniforms, 'fold-crack-wall-edge-v1');

    this.emissiveMaterial = new THREE.MeshStandardMaterial({
      name: `${this.spec.id}-amber-glow`,
      color: 0xffffff,
      vertexColors: true,
      flatShading: true,
      side: THREE.FrontSide,
      emissive: new THREE.Color(this.spec.palette.amberHintGlow),
      emissiveIntensity: 0.0,
      roughness: 0.5,
      metalness: 0.0
    });
    attachPaperShaderHooks(this.emissiveMaterial, this.surfaceUniforms, 'fold-crack-wall-emissive-v1');

    const worldPosMap = new Map<FoldCrackWallBoneName, THREE.Vector3>();
    this.bones = {} as Record<FoldCrackWallBoneName, THREE.Bone>;
    this.restLocalPos = {} as Record<FoldCrackWallBoneName, THREE.Vector3>;
    const orderedBones: THREE.Bone[] = [];

    for (const def of this.spec.bones) {
      const bone = new THREE.Bone();
      bone.name = def.name;
      const wPos = new THREE.Vector3(def.position[0], def.position[1], def.position[2]);
      worldPosMap.set(def.name, wPos);

      if (def.parent) {
        const parentWorld = worldPosMap.get(def.parent) ?? new THREE.Vector3();
        const local = wPos.clone().sub(parentWorld);
        bone.position.copy(local);
        this.restLocalPos[def.name] = local.clone();
        this.bones[def.parent].add(bone);
      } else {
        bone.position.copy(wPos);
        this.restLocalPos[def.name] = wPos.clone();
      }

      this.bones[def.name] = bone;
      orderedBones.push(bone);
    }

    this.sockets = {} as Record<FoldCrackWallSocketName, THREE.Object3D>;
    for (const key of Object.keys(this.spec.sockets) as FoldCrackWallSocketName[]) {
      const sDef = this.spec.sockets[key];
      const sock = new THREE.Object3D();
      sock.name = key;
      sock.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(sock);
      this.sockets[key] = sock;
    }

    const { geometry, usedMaterialSlots } = buildFoldCrackWallGeometry(this.spec);
    const allMats = [this.surfaceMaterial, this.cutEdgeMaterial, this.emissiveMaterial];
    const activeMats = usedMaterialSlots.map((s) => allMats[s]);

    this.skinnedMesh = new THREE.SkinnedMesh(
      geometry,
      activeMats.length === 1 ? activeMats[0] : activeMats
    );
    this.skinnedMesh.name = `${this.spec.id}-skinned-mesh`;
    this.skinnedMesh.castShadow = true;
    this.skinnedMesh.receiveShadow = true;
    this.skinnedMesh.frustumCulled = false;

    const rootBone = this.bones.root_ground;
    this.skinnedMesh.add(rootBone);
    this.root.add(this.skinnedMesh);
    this.root.updateMatrixWorld(true);

    this.skeleton = new THREE.Skeleton(orderedBones);
    this.skinnedMesh.bind(this.skeleton);

    this.state = this.spec.defaultState;
    this.setState(this.state);
  }

  public setState(state: FoldCrackWallState): this {
    this.state = state;
    if (state === 'breached') {
      this.transitionProgress = 1;
    } else {
      this.transitionProgress = 0;
    }
    this.applyRigPose();
    return this;
  }

  public getState(): FoldCrackWallState {
    return this.state;
  }

  public setTransitionProgress(progress: number): this {
    const clamped = THREE.MathUtils.clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    this.transitionProgress = clamped;
    if (clamped >= 0.999) {
      this.state = 'breached';
    } else if (clamped <= 0.001 && this.state === 'breached') {
      this.state = 'intact';
    }
    this.applyRigPose();
    return this;
  }

  public getTransitionProgress(): number {
    return this.transitionProgress;
  }

  public sampleAnimation(timeSec: number): this {
    this.animTimeSec = Number.isFinite(timeSec) ? timeSec : 0;
    this.applyRigPose();
    return this;
  }

  private resetDeformBones(): void {
    for (const def of this.spec.bones) {
      const b = this.bones[def.name];
      b.position.copy(this.restLocalPos[def.name]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
  }

  private applyRigPose(): void {
    this.resetDeformBones();

    const b = this.bones;
    const rest = this.restLocalPos;
    const anim = this.spec.animation;
    const t = this.animTimeSec;
    const p = this.transitionProgress;

    const grassWave = Math.sin(t * Math.PI * 2 * anim.grassSwayHz) * anim.grassSwayRad;
    b.grass_tuft_l.rotation.z = grassWave;
    b.grass_tuft_l.rotation.x = grassWave * 0.4;
    b.grass_tuft_r.rotation.z = -grassWave * 0.92;
    b.grass_tuft_r.rotation.x = grassWave * 0.35;

    const isHint = this.state === 'cracked-hint' && p < 0.05;
    const hintPulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * anim.hintPulseHz);

    if (p <= 0.0001) {
      if (isHint) {
        const spread = anim.hintCrackSpread * (0.85 + 0.3 * hintPulse);
        b.shard_ul.position.y = rest.shard_ul.y + spread * 1.15;
        b.shard_ul.position.z = rest.shard_ul.z + spread * 0.55;
        b.shard_ul.rotation.x = -0.035;

        b.shard_ll.position.x = rest.shard_ll.x - spread * 1.05;
        b.shard_ll.position.z = rest.shard_ll.z + spread * 0.5;
        b.shard_ll.rotation.y = -0.04;

        b.shard_ur.position.x = rest.shard_ur.x + spread * 1.05;
        b.shard_ur.position.y = rest.shard_ur.y + spread * 0.35;
        b.shard_ur.position.z = rest.shard_ur.z + spread * 0.55;
        b.shard_ur.rotation.y = 0.042;

        b.shard_lr.position.x = rest.shard_lr.x + spread * 1.05;
        b.shard_lr.position.z = rest.shard_lr.z + spread * 0.5;
        b.shard_lr.rotation.y = 0.038;

        b.crack_glow.position.z = rest.crack_glow.z + 0.072;
        b.crack_glow.scale.set(1.06, 1.02, 1.05);
        this.emissiveMaterial.emissiveIntensity =
          anim.hintEmissiveBase + anim.hintEmissiveAmp * Math.sin(t * Math.PI * 2 * anim.hintPulseHz);
      } else {
        b.crack_glow.position.z = rest.crack_glow.z - 0.09;
        b.crack_glow.scale.set(0.01, 0.01, 0.01);
        this.emissiveMaterial.emissiveIntensity = 0.0;
      }
      this.root.updateMatrixWorld(true);
      return;
    }

    const easeOut = 1 - Math.pow(1 - p, 2.35);
    const popArc = Math.sin(p * Math.PI);

    const flashEnv = Math.max(0, 1 - p * 3.6);
    if (flashEnv > 0.01) {
      b.crack_glow.position.z = rest.crack_glow.z + 0.07 * flashEnv;
      b.crack_glow.scale.set(1.0, 1.0, Math.max(0.05, flashEnv));
      this.emissiveMaterial.emissiveIntensity = 1.8 * flashEnv;
    } else {
      b.crack_glow.position.z = rest.crack_glow.z - 0.12;
      b.crack_glow.scale.setScalar(0.01);
      this.emissiveMaterial.emissiveIntensity = 0.0;
    }

    b.shard_ll.position.set(
      THREE.MathUtils.lerp(rest.shard_ll.x, -0.58, easeOut),
      THREE.MathUtils.lerp(rest.shard_ll.y, 0.09, easeOut) + popArc * 0.07,
      THREE.MathUtils.lerp(rest.shard_ll.z, 0.36, easeOut) + popArc * 0.11
    );
    b.shard_ll.rotation.set(0.24 * easeOut, -1.94 * easeOut, 0.08 * easeOut);
    b.shard_ll.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.42, easeOut));

    b.shard_lr.position.set(
      THREE.MathUtils.lerp(rest.shard_lr.x, 0.58, easeOut),
      THREE.MathUtils.lerp(rest.shard_lr.y, 0.095, easeOut) + popArc * 0.07,
      THREE.MathUtils.lerp(rest.shard_lr.z, 0.36, easeOut) + popArc * 0.11
    );
    b.shard_lr.rotation.set(0.22 * easeOut, 1.92 * easeOut, -0.08 * easeOut);
    b.shard_lr.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.52, easeOut));

    const upperEase = THREE.MathUtils.smoothstep(p, 0.03, 1.0);
    b.shard_ul.position.set(
      THREE.MathUtils.lerp(rest.shard_ul.x, -0.78, upperEase) - popArc * 0.10,
      THREE.MathUtils.lerp(rest.shard_ul.y, 0.115, upperEase) + popArc * 0.16,
      THREE.MathUtils.lerp(rest.shard_ul.z, 0.46, upperEase) + popArc * 0.22
    );
    b.shard_ul.rotation.set(0.28 * upperEase, -0.45 * upperEase, 0.06 * upperEase);
    b.shard_ul.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.38, upperEase));

    b.shard_ur.position.set(
      THREE.MathUtils.lerp(rest.shard_ur.x, 0.85, upperEase) + popArc * 0.10,
      THREE.MathUtils.lerp(rest.shard_ur.y, 0.11, upperEase) + popArc * 0.14,
      THREE.MathUtils.lerp(rest.shard_ur.z, 0.45, upperEase) + popArc * 0.20
    );
    b.shard_ur.rotation.set(0.22 * upperEase, 1.85 * upperEase, -0.06 * upperEase);
    b.shard_ur.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.36, upperEase));

    b.back_flap_l.position.set(
      THREE.MathUtils.lerp(rest.back_flap_l.x, -0.60, easeOut),
      THREE.MathUtils.lerp(rest.back_flap_l.y, 0.17, easeOut),
      THREE.MathUtils.lerp(rest.back_flap_l.z, -0.34, easeOut) - popArc * 0.08
    );
    b.back_flap_l.rotation.set(0, 1.95 * easeOut, 0);
    b.back_flap_l.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.34, easeOut));

    b.back_flap_r.position.set(
      THREE.MathUtils.lerp(rest.back_flap_r.x, 0.60, easeOut),
      THREE.MathUtils.lerp(rest.back_flap_r.y, 0.17, easeOut),
      THREE.MathUtils.lerp(rest.back_flap_r.z, -0.34, easeOut) - popArc * 0.08
    );
    b.back_flap_r.rotation.set(0, -1.95 * easeOut, 0);
    b.back_flap_r.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.34, easeOut));

    this.root.updateMatrixWorld(true);
  }

  public getNavigationProxy(): NavigationProxy<FoldCrackWallState> {
    const nav = this.spec.navigation;
    const p = this.spec.proportions;
    const halfWW = p.wallWidth * 0.5;
    const halfWD = p.wallDepth * 0.5;
    const halfCW = nav.corridorWidth * 0.5;

    const passable =
      this.state === 'breached' || this.transitionProgress >= nav.passableProgressThreshold;

    const footColliders: FootColliderBox[] = [
      {
        id: 'left-wall-wing',
        shape: 'aabb',
        min: [-halfWW, 0, -halfWD - 0.14],
        max: [-halfCW, p.wallHeight, halfWD + (passable ? 0.24 : 0.04)],
        blocking: true
      },
      {
        id: 'right-wall-wing',
        shape: 'aabb',
        min: [halfCW, 0, -halfWD - 0.14],
        max: [halfWW, p.wallHeight, halfWD + (passable ? 0.24 : 0.04)],
        blocking: true
      }
    ];

    if (!passable) {
      footColliders.push({
        id: 'center-sealed-plug',
        shape: 'aabb',
        min: [-halfCW, 0, -halfWD],
        max: [halfCW, p.archApexY, halfWD],
        blocking: true
      });
    }

    return {
      state: this.state,
      passable,
      footColliders,
      walkableCorridor: {
        passable,
        center: [0, 0, 0],
        width: nav.corridorWidth,
        depth: nav.corridorDepth,
        height: nav.corridorHeight,
        entryPoint: [0, 0, nav.corridorDepth * 0.5],
        exitPoint: [0, 0, -nav.corridorDepth * 0.5]
      }
    };
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): this {
    if (feedback.telegraph !== undefined) {
      this.setTelegraph(feedback.telegraph);
    }
    if (feedback.hitFlash !== undefined) {
      this.setHitFlash(feedback.hitFlash);
    }
    return this;
  }

  public setTelegraph(value: number): this {
    this.surfaceUniforms.uTelegraph.value = THREE.MathUtils.clamp(
      Number.isFinite(value) ? value : 0,
      0,
      1
    );
    return this;
  }

  public setHitFlash(value: number): this {
    this.surfaceUniforms.uHitFlash.value = THREE.MathUtils.clamp(
      Number.isFinite(value) ? value : 0,
      0,
      1
    );
    return this;
  }

  public getSocketWorldPosition(
    socket: FoldCrackWallSocketName,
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

    this.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) bones += 1;
      if ((obj as THREE.Mesh).isMesh) {
        meshes += 1;
        const mesh = obj as THREE.Mesh;
        const geom = mesh.geometry;
        triangles += geom.index ? geom.index.count / 3 : geom.getAttribute('position').count / 3;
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
    this.skinnedMesh.geometry.dispose();
    this.skeleton.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
    this.emissiveMaterial.dispose();
  }
}

export function createFoldCrackWallProp(
  customSpec?: DeepPartial<FoldCrackWallAssetSpec>
): FoldCrackWallProp {
  return new FoldCrackWallProp(customSpec);
}
