import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type WaterfallEntryState = 'curtain-closed' | 'parted-reveal';

export type WaterfallEntryBoneName =
  | 'root_ground'
  | 'cliff_base'
  | 'alcove_glow'
  | 'alcove_clover'
  | 'fern_top'
  | 'vine_l'
  | 'vine_r'
  | 'pool_ripple'
  | 'curtain_u0'
  | 'curtain_l0'
  | 'curtain_u1'
  | 'curtain_l1'
  | 'curtain_u2'
  | 'curtain_l2'
  | 'curtain_u3'
  | 'curtain_l3'
  | 'foam_0'
  | 'foam_1'
  | 'foam_2'
  | 'foam_3';

export type WaterfallEntrySocketName =
  | 'ground'
  | 'waterfallCrestSocket'
  | 'splashPoolSocket'
  | 'secretAlcoveSocket'
  | 'chestSocket';

export interface PropCoordinateSystem {
  up: string;
  forward: string;
  right: string;
  groundY: number;
  unit: string;
}

export interface WaterfallEntryBoneDef {
  name: WaterfallEntryBoneName;
  parent: WaterfallEntryBoneName | null;
  position: [number, number, number];
}

export interface WaterfallEntrySocketDef {
  bone: WaterfallEntryBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface WaterfallEntryAssetSpec {
  schema: string;
  id: string;
  code: string;
  slot: string;
  displayName: string;
  island: string;
  category: string;
  coordinateSystem: PropCoordinateSystem;
  defaultState: WaterfallEntryState;
  states: WaterfallEntryState[];
  palette: Record<string, string>;
  proportions: {
    cliffWidth: number;
    cliffHeight: number;
    cliffDepth: number;
    poolRadiusX: number;
    poolRadiusZ: number;
    poolCenterZ: number;
    alcoveHalfWidth: number;
    alcoveApexY: number;
    paperEdgeThickness: number;
  };
  bones: WaterfallEntryBoneDef[];
  sockets: Record<WaterfallEntrySocketName, WaterfallEntrySocketDef>;
  navigation: {
    corridorCenterX: number;
    corridorWidth: number;
    corridorDepth: number;
    corridorHeight: number;
    passableProgressThreshold: number;
  };
  animation: {
    waterWaveHz: number;
    waterWaveAmpZ: number;
    waterWaveAmpX: number;
    foamBobHz: number;
    foamBobAmp: number;
    foliageSwayHz: number;
    foliageSwayRad: number;
    goldBreathHz: number;
    closedGlowIntensity: number;
    revealedGlowIntensity: number;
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

export interface NavigationProxy<S extends string = WaterfallEntryState> {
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
type WeightSpec =
  | WaterfallEntryBoneName
  | readonly [readonly [WaterfallEntryBoneName, number], readonly [WaterfallEntryBoneName, number]];

const DEFAULT_SPEC = assetSpecJson as unknown as WaterfallEntryAssetSpec;

function resolveSpec(custom?: DeepPartial<WaterfallEntryAssetSpec>): WaterfallEntryAssetSpec {
  const proportions = {
    ...DEFAULT_SPEC.proportions,
    ...(custom?.proportions ?? {})
  };

  const boneOverrides = new Map<WaterfallEntryBoneName, Partial<WaterfallEntryBoneDef>>();
  if (custom?.bones) {
    for (const b of custom.bones) {
      if (b?.name) boneOverrides.set(b.name, b);
    }
  }

  const bones: WaterfallEntryBoneDef[] = DEFAULT_SPEC.bones.map((base) => {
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

  const sockets = {} as Record<WaterfallEntrySocketName, WaterfallEntrySocketDef>;
  for (const k of Object.keys(DEFAULT_SPEC.sockets) as WaterfallEntrySocketName[]) {
    const base = DEFAULT_SPEC.sockets[k];
    const ov = custom?.sockets?.[k];
    sockets[k] = {
      bone: (ov?.bone as WaterfallEntryBoneName | undefined) ?? base.bone,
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
    defaultState: (custom?.defaultState as WaterfallEntryState | undefined) ?? DEFAULT_SPEC.defaultState,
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

class WaterfallGeometryBuilder {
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

  private readonly boneIndexMap: Record<WaterfallEntryBoneName, number>;

  constructor(bones: WaterfallEntryBoneDef[]) {
    this.boneIndexMap = {} as Record<WaterfallEntryBoneName, number>;
    bones.forEach((b, idx) => {
      this.boneIndexMap[b.name] = idx;
    });
  }

  private pushWeights(bucket: { sIdx: number[]; sWgt: number[] }, w: WeightSpec): void {
    if (typeof w === 'string') {
      bucket.sIdx.push(this.boneIndexMap[w], 0, 0, 0);
      bucket.sWgt.push(1, 0, 0, 0);
    } else {
      const w0 = Math.max(0, w[0][1]);
      const w1 = Math.max(0, w[1][1]);
      const sum = w0 + w1 || 1;
      bucket.sIdx.push(this.boneIndexMap[w[0][0]], this.boneIndexMap[w[1][0]], 0, 0);
      bucket.sWgt.push(w0 / sum, w1 / sum, 0, 0);
    }
  }

  public addTriWeighted(
    slot: MatSlot,
    a: Pt3,
    b: Pt3,
    c: Pt3,
    colA: THREE.Color,
    colB: THREE.Color,
    colC: THREE.Color,
    wA: WeightSpec,
    wB: WeightSpec,
    wC: WeightSpec,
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
    if (Math.hypot(nx, ny, nz) <= 1e-7) return;

    let p1 = a,
      p2 = b,
      p3 = c;
    let c1 = colA,
      c2 = colB,
      c3 = colC;
    let sw1 = wA,
      sw2 = wB,
      sw3 = wC;

    if (outwardHint && nx * outwardHint.x + ny * outwardHint.y + nz * outwardHint.z < 0) {
      p2 = c;
      p3 = b;
      c2 = colC;
      c3 = colB;
      sw2 = wC;
      sw3 = wB;
    }

    const bucket = this.buckets[slot];
    for (const [pt, col, w] of [
      [p1, c1, sw1],
      [p2, c2, sw2],
      [p3, c3, sw3]
    ] as [Pt3, THREE.Color, WeightSpec][]) {
      bucket.pos.push(pt[0], pt[1], pt[2]);
      bucket.col.push(col.r, col.g, col.b);
      this.pushWeights(bucket, w);
    }
  }

  public addExtrudedPolygonXY(opts: {
    poly: Pt2[];
    zBack: number;
    zFront: number;
    bone: WeightSpec;
    frontColor: THREE.Color | ((p: Pt3) => THREE.Color);
    backColor: THREE.Color | ((p: Pt3) => THREE.Color);
    sideColor: THREE.Color;
    faceSlot?: MatSlot;
    sideSlot?: MatSlot;
    edgeMask?: (edgeIndex: number, a: Pt2, b: Pt2) => { slot: MatSlot; color: THREE.Color };
    frontRelief?: (u: number, v: number) => number;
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
    const backPts: Pt3[] = poly.map(([u, v]) => [u, v, opts.zBack]);

    const nFront = new THREE.Vector3(0, 0, 1);
    const nBack = new THREE.Vector3(0, 0, -1);

    for (const [ia, ib, ic] of tris) {
      const fa = frontPts[ia];
      const fb = frontPts[ib];
      const fc = frontPts[ic];
      this.addTriWeighted(
        faceSlot,
        fa,
        fb,
        fc,
        evalCol(opts.frontColor, fa),
        evalCol(opts.frontColor, fb),
        evalCol(opts.frontColor, fc),
        opts.bone,
        opts.bone,
        opts.bone,
        nFront
      );

      const ba = backPts[ia];
      const bb = backPts[ib];
      const bc = backPts[ic];
      this.addTriWeighted(
        faceSlot,
        ba,
        bc,
        bb,
        evalCol(opts.backColor, ba),
        evalCol(opts.backColor, bc),
        evalCol(opts.backColor, bb),
        opts.bone,
        opts.bone,
        opts.bone,
        nBack
      );
    }

    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const dx = poly[j][0] - poly[i][0];
      const dy = poly[j][1] - poly[i][1];
      const outSide = new THREE.Vector3(dy, -dx, 0);
      const mask = opts.edgeMask
        ? opts.edgeMask(i, poly[i], poly[j])
        : { slot: defaultSideSlot, color: opts.sideColor };

      const bi = backPts[i];
      const bj = backPts[j];
      const fj = frontPts[j];
      const fi = frontPts[i];
      this.addTriWeighted(
        mask.slot,
        bi,
        bj,
        fj,
        mask.color,
        mask.color,
        mask.color,
        opts.bone,
        opts.bone,
        opts.bone,
        outSide
      );
      this.addTriWeighted(
        mask.slot,
        bi,
        fj,
        fi,
        mask.color,
        mask.color,
        mask.color,
        opts.bone,
        opts.bone,
        opts.bone,
        outSide
      );
    }
  }

  public addExtrudedPolygonXZ(opts: {
    poly: Pt2[];
    yBottom: number;
    yTop: number;
    bone: WeightSpec;
    topColor: THREE.Color | ((p: Pt3) => THREE.Color);
    bottomColor: THREE.Color;
    sideColor: THREE.Color;
    faceSlot?: MatSlot;
    sideSlot?: MatSlot;
    edgeMask?: (edgeIndex: number, a: Pt2, b: Pt2) => { slot: MatSlot; color: THREE.Color };
  }): void {
    const poly = opts.poly.slice();
    const uvPoly: Pt2[] = poly.map(([x, z]) => [x, -z]);
    if (signedArea2D(uvPoly) < 0) {
      poly.reverse();
      uvPoly.reverse();
    }
    const tris = triangulateSimplePolygon2D(uvPoly);
    const faceSlot = opts.faceSlot ?? 0;
    const defaultSideSlot = opts.sideSlot ?? 0;
    const evalCol = (fn: THREE.Color | ((p: Pt3) => THREE.Color), p: Pt3): THREE.Color =>
      typeof fn === 'function' ? fn(p) : fn;

    const topPts: Pt3[] = poly.map(([x, z]) => [x, opts.yTop, z]);
    const botPts: Pt3[] = poly.map(([x, z]) => [x, opts.yBottom, z]);
    const nUp = new THREE.Vector3(0, 1, 0);
    const nDown = new THREE.Vector3(0, -1, 0);

    for (const [ia, ib, ic] of tris) {
      const ta = topPts[ia];
      const tb = topPts[ib];
      const tc = topPts[ic];
      this.addTriWeighted(
        faceSlot,
        ta,
        tb,
        tc,
        evalCol(opts.topColor, ta),
        evalCol(opts.topColor, tb),
        evalCol(opts.topColor, tc),
        opts.bone,
        opts.bone,
        opts.bone,
        nUp
      );

      const ba = botPts[ia];
      const bb = botPts[ib];
      const bc = botPts[ic];
      this.addTriWeighted(
        faceSlot,
        ba,
        bc,
        bb,
        opts.bottomColor,
        opts.bottomColor,
        opts.bottomColor,
        opts.bone,
        opts.bone,
        opts.bone,
        nDown
      );
    }

    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const du = uvPoly[j][0] - uvPoly[i][0];
      const dv = uvPoly[j][1] - uvPoly[i][1];
      const outSide = new THREE.Vector3(dv, 0, du);
      const mask = opts.edgeMask
        ? opts.edgeMask(i, poly[i], poly[j])
        : { slot: defaultSideSlot, color: opts.sideColor };

      const bi = botPts[i];
      const bj = botPts[j];
      const tj = topPts[j];
      const ti = topPts[i];
      this.addTriWeighted(
        mask.slot,
        bi,
        bj,
        tj,
        mask.color,
        mask.color,
        mask.color,
        opts.bone,
        opts.bone,
        opts.bone,
        outSide
      );
      this.addTriWeighted(
        mask.slot,
        bi,
        tj,
        ti,
        mask.color,
        mask.color,
        mask.color,
        opts.bone,
        opts.bone,
        opts.bone,
        outSide
      );
    }
  }

  public addLoftedFrustumY(opts: {
    bottomRing: Pt3[];
    topRing: Pt3[];
    bone: WeightSpec;
    topColor: THREE.Color;
    bottomColor: THREE.Color;
    sideColorFn: (edgeIdx: number) => { slot: MatSlot; color: THREE.Color };
    topSlot?: MatSlot;
    capTop?: boolean;
    capBottom?: boolean;
  }): void {
    const n = opts.bottomRing.length;
    if (n < 3 || opts.topRing.length !== n) return;
    const capTop = opts.capTop ?? true;
    const capBottom = opts.capBottom ?? true;

    const c: Pt3 = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      c[0] += opts.bottomRing[i][0] + opts.topRing[i][0];
      c[1] += opts.bottomRing[i][1] + opts.topRing[i][1];
      c[2] += opts.bottomRing[i][2] + opts.topRing[i][2];
    }
    c[0] /= 2 * n;
    c[1] /= 2 * n;
    c[2] /= 2 * n;

    const hint = (p1: Pt3, p2: Pt3, p3: Pt3): THREE.Vector3 =>
      new THREE.Vector3(
        (p1[0] + p2[0] + p3[0]) / 3 - c[0],
        (p1[1] + p2[1] + p3[1]) / 3 - c[1],
        (p1[2] + p2[2] + p3[2]) / 3 - c[2]
      );

    for (let i = 1; i < n - 1; i++) {
      if (capTop) {
        const a = opts.topRing[0];
        const b = opts.topRing[i];
        const d = opts.topRing[i + 1];
        this.addTriWeighted(
          opts.topSlot ?? 0,
          a,
          b,
          d,
          opts.topColor,
          opts.topColor,
          opts.topColor,
          opts.bone,
          opts.bone,
          opts.bone,
          hint(a, b, d)
        );
      }

      if (capBottom) {
        const e = opts.bottomRing[0];
        const f = opts.bottomRing[i + 1];
        const g = opts.bottomRing[i];
        this.addTriWeighted(
          0,
          e,
          f,
          g,
          opts.bottomColor,
          opts.bottomColor,
          opts.bottomColor,
          opts.bone,
          opts.bone,
          opts.bone,
          hint(e, f, g)
        );
      }
    }

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const b0 = opts.bottomRing[i];
      const b1 = opts.bottomRing[j];
      const t1 = opts.topRing[j];
      const t0 = opts.topRing[i];
      const { slot, color } = opts.sideColorFn(i);
      this.addTriWeighted(
        slot,
        b0,
        b1,
        t1,
        color,
        color,
        color,
        opts.bone,
        opts.bone,
        opts.bone,
        hint(b0, b1, t1)
      );
      this.addTriWeighted(
        slot,
        b0,
        t1,
        t0,
        color,
        color,
        color,
        opts.bone,
        opts.bone,
        opts.bone,
        hint(b0, t1, t0)
      );
    }
  }

  public addFoliageBlade(opts: {
    base: Pt3;
    tipOffset: Pt3;
    width: number;
    thickness: number;
    yawRad: number;
    bone: WeightSpec;
    colBase: THREE.Color;
    colTip: THREE.Color;
    colEdge: THREE.Color;
  }): void {
    const cos = Math.cos(opts.yawRad);
    const sin = Math.sin(opts.yawRad);
    const toW = (lx: number, ly: number, lz: number): Pt3 => [
      opts.base[0] + lx * cos + lz * sin,
      opts.base[1] + ly,
      opts.base[2] - lx * sin + lz * cos
    ];
    const h = opts.tipOffset[1];
    const bz = opts.tipOffset[2];
    const hw = opts.width * 0.5;
    const ht = opts.thickness * 0.5;

    const bRing: Pt3[] = [
      toW(-hw, 0, ht),
      toW(hw, 0, ht),
      toW(hw, 0, -ht),
      toW(-hw, 0, -ht)
    ];
    const mRing: Pt3[] = [
      toW(-hw * 0.75, h * 0.5, bz * 0.45 + ht * 0.8),
      toW(hw * 0.75, h * 0.5, bz * 0.45 + ht * 0.8),
      toW(hw * 0.75, h * 0.5, bz * 0.45 - ht * 0.8),
      toW(-hw * 0.75, h * 0.5, bz * 0.45 - ht * 0.8)
    ];
    const tip: Pt3 = toW(opts.tipOffset[0], h, bz);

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
          : { slot: 0, color: opts.colBase.clone().lerp(opts.colTip, 0.45) }
    });

    const center: Pt3 = [
      (mRing[0][0] + mRing[2][0] + tip[0]) / 3,
      (mRing[0][1] + mRing[2][1] + tip[1]) / 3,
      (mRing[0][2] + mRing[2][2] + tip[2]) / 3
    ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const a = mRing[i];
      const b = mRing[j];
      const out = new THREE.Vector3(
        (a[0] + b[0] + tip[0]) / 3 - center[0],
        (a[1] + b[1] + tip[1]) / 3 - center[1],
        (a[2] + b[2] + tip[2]) / 3 - center[2]
      );
      const isEdge = i === 1 || i === 3;
      const col = isEdge ? opts.colEdge : opts.colTip;
      this.addTriWeighted(
        isEdge ? 1 : 0,
        a,
        b,
        tip,
        col,
        col,
        col,
        opts.bone,
        opts.bone,
        opts.bone,
        out
      );
    }
  }

  public addFoamDome(opts: {
    center: Pt3;
    rx: number;
    ry: number;
    rz: number;
    bone: WeightSpec;
    colTop: THREE.Color;
    colShade: THREE.Color;
  }): void {
    const sides = 5;
    const [cx, cy, cz] = opts.center;
    const bRing: Pt3[] = [];
    const mRing: Pt3[] = [];
    const tRing: Pt3[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      bRing.push([cx + ca * opts.rx, cy, cz + sa * opts.rz]);
      mRing.push([cx + ca * opts.rx * 0.84, cy + opts.ry * 0.58, cz + sa * opts.rz * 0.84]);
      tRing.push([cx + ca * opts.rx * 0.36, cy + opts.ry, cz + sa * opts.rz * 0.36]);
    }
    this.addLoftedFrustumY({
      bottomRing: bRing,
      topRing: mRing,
      bone: opts.bone,
      topColor: opts.colTop,
      bottomColor: opts.colShade,
      capTop: false,
      sideColorFn: () => ({ slot: 0, color: opts.colShade.clone().lerp(opts.colTop, 0.65) })
    });
    this.addLoftedFrustumY({
      bottomRing: mRing,
      topRing: tRing,
      bone: opts.bone,
      topColor: opts.colTop,
      bottomColor: opts.colShade,
      capBottom: false,
      sideColorFn: () => ({ slot: 0, color: opts.colTop })
    });
  }

  public addWaterfallRibbon(opts: {
    centerX: number;
    yTop: number;
    yBot: number;
    zTop: number;
    zBot: number;
    halfWidth: number;
    thickness: number;
    upperBone: WaterfallEntryBoneName;
    lowerBone: WaterfallEntryBoneName;
    colBaseTeal: THREE.Color;
    colLightAqua: THREE.Color;
    colFoamEdge: THREE.Color;
  }): void {
    const steps = 3;
    type Ring6 = [Pt3, Pt3, Pt3, Pt3, Pt3, Pt3];
    const rings: Ring6[] = [];
    const weights: WeightSpec[] = [];

    for (let s = 0; s <= steps; s++) {
      const v = s / steps;
      const y = THREE.MathUtils.lerp(opts.yTop, opts.yBot, v);
      const archZ =
        THREE.MathUtils.lerp(opts.zTop, opts.zBot, v) + Math.sin(v * Math.PI) * 0.045;
      const hw = opts.halfWidth * (1.0 + v * 0.08);
      const ht = opts.thickness * 0.5;
      const pleat = 0.022 * (1 + 0.25 * Math.sin(v * Math.PI));

      rings.push([
        [opts.centerX - hw, y, archZ + ht],
        [opts.centerX, y, archZ + ht + pleat],
        [opts.centerX + hw, y, archZ + ht],
        [opts.centerX + hw, y, archZ - ht],
        [opts.centerX, y, archZ - ht + pleat * 0.35],
        [opts.centerX - hw, y, archZ - ht]
      ]);

      const lowerW = THREE.MathUtils.smoothstep(v, 0.12, 0.82);
      weights.push([
        [opts.upperBone, 1 - lowerW],
        [opts.lowerBone, lowerW]
      ]);
    }

    const nUp = new THREE.Vector3(0, 1, 0);
    const nDown = new THREE.Vector3(0, -1, 0);

    const topR = rings[0];
    const topW = weights[0];
    for (let i = 1; i < 5; i++) {
      this.addTriWeighted(
        0,
        topR[0],
        topR[i],
        topR[i + 1],
        opts.colLightAqua,
        opts.colLightAqua,
        opts.colLightAqua,
        topW,
        topW,
        topW,
        nUp
      );
    }

    const botR = rings[steps];
    const botW = weights[steps];
    for (let i = 1; i < 5; i++) {
      this.addTriWeighted(
        0,
        botR[0],
        botR[i + 1],
        botR[i],
        opts.colFoamEdge,
        opts.colFoamEdge,
        opts.colFoamEdge,
        botW,
        botW,
        botW,
        nDown
      );
    }

    const faceOutHints = [
      new THREE.Vector3(-0.18, 0, 1),
      new THREE.Vector3(0.18, 0, 1),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0.1, 0, -1),
      new THREE.Vector3(-0.1, 0, -1),
      new THREE.Vector3(-1, 0, 0)
    ];

    for (let s = 0; s < steps; s++) {
      const rA = rings[s];
      const rB = rings[s + 1];
      const wA = weights[s];
      const wB = weights[s + 1];
      const vMid = (s + 0.5) / steps;
      const foamMix = Math.pow(vMid, 2.6) * 0.42;

      const cTeal = opts.colBaseTeal.clone().lerp(opts.colFoamEdge, foamMix * 0.6);
      const cAqua = opts.colLightAqua.clone().lerp(opts.colFoamEdge, foamMix);

      for (let k = 0; k < 6; k++) {
        const kn = (k + 1) % 6;
        const isCutEdge = k === 2 || k === 5;
        const slot: MatSlot = isCutEdge ? 1 : 0;
        const col = isCutEdge
          ? opts.colFoamEdge
          : k === 1
            ? cAqua
            : k === 0
              ? cTeal
              : opts.colBaseTeal;
        const out = faceOutHints[k];

        this.addTriWeighted(slot, rA[k], rA[kn], rB[kn], col, col, col, wA, wA, wB, out);
        this.addTriWeighted(slot, rA[k], rB[kn], rB[k], col, col, col, wA, wB, wB, out);
      }
    }
  }

  public build(): { geometry: THREE.BufferGeometry; usedMaterialSlots: MatSlot[] } {
    const allPos: number[] = [];
    const allCol: number[] = [];
    const allIdx: number[] = [];
    const allWgt: number[] = [];
    const groups: { start: number; count: number; materialIndex: number }[] = [];
    const usedSlots: MatSlot[] = [];

    let cursor = 0;
    for (let slot = 0 as MatSlot; slot <= 2; slot = (slot + 1) as MatSlot) {
      const b = this.buckets[slot];
      const count = b.pos.length / 3;
      if (count === 0) continue;
      const matIdx = usedSlots.length;
      usedSlots.push(slot);

      for (let i = 0; i < b.pos.length; i++) allPos.push(b.pos[i]);
      for (let i = 0; i < b.col.length; i++) allCol.push(b.col[i]);
      for (let i = 0; i < b.sIdx.length; i++) allIdx.push(b.sIdx[i]);
      for (let i = 0; i < b.sWgt.length; i++) allWgt.push(b.sWgt[i]);

      groups.push({ start: cursor, count, materialIndex: matIdx });
      cursor += count;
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

function buildWaterfallEntryGeometry(spec: WaterfallEntryAssetSpec): {
  geometry: THREE.BufferGeometry;
  usedMaterialSlots: MatSlot[];
} {
  const builder = new WaterfallGeometryBuilder(spec.bones);
  const pal = spec.palette;

  const colEdge = new THREE.Color(pal.paperWhiteEdge);
  const colCliffLight = new THREE.Color(pal.cliffPurpleLight);
  const colCliffMid = new THREE.Color(pal.cliffPurpleMid);
  const colCliffDark = new THREE.Color(pal.cliffPurpleDark);
  const colCliffShadow = new THREE.Color(pal.cliffCreaseShadow);
  const colAlcoveDeep = new THREE.Color(pal.alcoveDarkDeep);
  const colAlcoveMid = new THREE.Color(pal.alcoveDarkMid).lerp(colCliffMid, 0.25);
  const colMossBright = new THREE.Color(pal.mossCapBright);
  const colMossShade = new THREE.Color(pal.mossCapShade);
  const colCloverBright = new THREE.Color(pal.cloverBright);
  const colCloverShade = new THREE.Color(pal.cloverShade);
  const colTeal = new THREE.Color(pal.waterTealDeep);
  const colAqua = new THREE.Color(pal.waterAquaLight);
  const colFoam = new THREE.Color(pal.foamWhite);
  const colGoldCore = new THREE.Color(pal.alcoveGoldCore);
  const colGoldWarm = new THREE.Color(pal.alcoveGoldWarm);
  const colSand = new THREE.Color(pal.sandBank);

  const p = spec.proportions;

  const bankPoly: Pt2[] = [
    [-1.24, -0.58],
    [1.24, -0.58],
    [1.20, 0.42],
    [0.52, 0.95],
    [-0.52, 0.95],
    [-1.20, 0.42]
  ];
  builder.addExtrudedPolygonXZ({
    poly: bankPoly,
    yBottom: 0.0,
    yTop: 0.022,
    bone: 'root_ground',
    topColor: colMossShade.clone().lerp(colSand, 0.45),
    bottomColor: colCliffShadow,
    sideColor: colSand,
    edgeMask: (idx) => (idx >= 2 && idx <= 4 ? { slot: 1, color: colEdge } : { slot: 0, color: colSand })
  });

  const poolOuter: Pt2[] = [];
  const poolSegs = 6;
  for (let i = 0; i <= poolSegs; i++) {
    const a = (i / poolSegs) * Math.PI;
    poolOuter.push([
      -Math.cos(a) * p.poolRadiusX * 0.92,
      p.poolCenterZ + Math.sin(a) * p.poolRadiusZ * 0.92
    ]);
  }
  builder.addExtrudedPolygonXZ({
    poly: poolOuter,
    yBottom: 0.018,
    yTop: 0.036,
    bone: 'root_ground',
    topColor: (pt) =>
      colTeal.clone().lerp(colAqua, THREE.MathUtils.clamp(1 - Math.hypot(pt[0], pt[2] - 0.34) / 1.05, 0, 1) * 0.55),
    bottomColor: colTeal,
    sideColor: colEdge,
    sideSlot: 1
  });

  const rippleArcA: Pt2[] = [
    [-0.54, 0.43],
    [0.0, 0.64],
    [0.54, 0.44],
    [0.42, 0.37],
    [0.0, 0.54],
    [-0.44, 0.37]
  ];
  builder.addExtrudedPolygonXZ({
    poly: rippleArcA,
    yBottom: 0.034,
    yTop: 0.043,
    bone: 'pool_ripple',
    topColor: colAqua,
    bottomColor: colTeal,
    sideColor: colEdge,
    sideSlot: 1
  });

  const rippleArcB: Pt2[] = [
    [-0.36, 0.69],
    [0.0, 0.80],
    [0.35, 0.69],
    [0.26, 0.63],
    [0.0, 0.72],
    [-0.27, 0.63]
  ];
  builder.addExtrudedPolygonXZ({
    poly: rippleArcB,
    yBottom: 0.035,
    yTop: 0.044,
    bone: 'pool_ripple',
    topColor: colFoam,
    bottomColor: colAqua,
    faceSlot: 1,
    sideColor: colEdge,
    sideSlot: 1
  });

  const cliffShade = (pt: Pt3): THREE.Color => {
    const tY = THREE.MathUtils.clamp(pt[1] / 1.75, 0, 1);
    return colCliffDark.clone().lerp(colCliffLight, tY * 0.82 + 0.12);
  };

  builder.addExtrudedPolygonXY({
    poly: [
      [-1.16, 0.02],
      [-0.78, 0.02],
      [-0.75, 1.56],
      [-1.10, 1.48]
    ],
    zBack: -0.52,
    zFront: 0.24,
    bone: 'cliff_base',
    frontColor: cliffShade,
    backColor: colCliffDark,
    sideColor: colCliffShadow,
    frontRelief: (u) => (u > -0.92 ? 0.035 : -0.015)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [-0.78, 0.02],
      [-p.alcoveHalfWidth, 0.02],
      [-0.44, 0.88],
      [0.0, p.alcoveApexY],
      [0.0, 1.66],
      [-0.75, 1.68]
    ],
    zBack: -0.54,
    zFront: 0.18,
    bone: 'cliff_base',
    frontColor: (pt) => cliffShade(pt).lerp(colCliffMid, 0.2),
    backColor: colCliffDark,
    sideColor: colCliffShadow,
    edgeMask: (idx) =>
      idx === 1 || idx === 2 ? { slot: 1, color: colEdge } : { slot: 0, color: colCliffShadow }
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [p.alcoveHalfWidth, 0.02],
      [0.78, 0.02],
      [0.76, 1.70],
      [0.0, 1.66],
      [0.0, p.alcoveApexY],
      [0.45, 0.86]
    ],
    zBack: -0.54,
    zFront: 0.18,
    bone: 'cliff_base',
    frontColor: (pt) => cliffShade(pt).lerp(colCliffDark, 0.12),
    backColor: colCliffDark,
    sideColor: colCliffShadow,
    edgeMask: (idx) =>
      idx === 4 || idx === 5 ? { slot: 1, color: colEdge } : { slot: 0, color: colCliffShadow }
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [0.78, 0.02],
      [1.16, 0.02],
      [1.10, 1.52],
      [0.76, 1.60]
    ],
    zBack: -0.52,
    zFront: 0.24,
    bone: 'cliff_base',
    frontColor: (pt) => cliffShade(pt).lerp(colCliffShadow, 0.15),
    backColor: colCliffShadow,
    sideColor: colCliffShadow,
    frontRelief: (u) => (u < 0.92 ? 0.03 : -0.015)
  });

  builder.addLoftedFrustumY({
    bottomRing: [
      [-1.02, 1.52, -0.02],
      [-0.48, 1.58, -0.02],
      [-0.48, 1.58, -0.50],
      [-1.02, 1.52, -0.50]
    ],
    topRing: [
      [-0.94, 1.92, -0.10],
      [-0.54, 1.96, -0.10],
      [-0.54, 1.96, -0.44],
      [-0.94, 1.92, -0.44]
    ],
    bone: 'cliff_base',
    topColor: colCliffLight,
    bottomColor: colCliffDark,
    sideColorFn: (idx) => ({ slot: 0, color: idx === 0 ? colCliffLight : colCliffMid })
  });

  const shoreRocks = [
    { cx: -0.96, cz: 0.40, rx: 0.20, rz: 0.17, h: 0.29 },
    { cx: 0.94, cz: 0.42, rx: 0.22, rz: 0.18, h: 0.31 }
  ];
  for (const sr of shoreRocks) {
    builder.addLoftedFrustumY({
      bottomRing: [
        [sr.cx - sr.rx, 0.02, sr.cz + sr.rz],
        [sr.cx + sr.rx, 0.02, sr.cz + sr.rz * 0.88],
        [sr.cx + sr.rx * 0.92, 0.02, sr.cz - sr.rz],
        [sr.cx - sr.rx * 0.9, 0.02, sr.cz - sr.rz * 0.92]
      ],
      topRing: [
        [sr.cx - sr.rx * 0.62, sr.h, sr.cz + sr.rz * 0.56],
        [sr.cx + sr.rx * 0.58, sr.h * 0.94, sr.cz + sr.rz * 0.52],
        [sr.cx + sr.rx * 0.55, sr.h, sr.cz - sr.rz * 0.58],
        [sr.cx - sr.rx * 0.56, sr.h * 0.96, sr.cz - sr.rz * 0.54]
      ],
      bone: 'cliff_base',
      topColor: colCliffLight,
      bottomColor: colCliffShadow,
      sideColorFn: (idx) => ({ slot: 0, color: idx === 0 ? colCliffMid : colCliffDark })
    });
  }

  builder.addExtrudedPolygonXY({
    poly: [
      [-p.alcoveHalfWidth - 0.03, 0.02],
      [p.alcoveHalfWidth + 0.03, 0.02],
      [0.48, 0.88],
      [0.0, p.alcoveApexY + 0.03],
      [-0.47, 0.89]
    ],
    zBack: -0.55,
    zFront: -0.26,
    bone: 'cliff_base',
    frontColor: (pt) =>
      colAlcoveDeep.clone().lerp(colAlcoveMid, THREE.MathUtils.clamp(pt[1] / 1.35, 0, 1)),
    backColor: colCliffDark,
    sideColor: colAlcoveDeep
  });

  builder.addExtrudedPolygonXZ({
    poly: [
      [-0.46, -0.32],
      [0.46, -0.32],
      [0.45, 0.14],
      [-0.45, 0.14]
    ],
    yBottom: 0.02,
    yTop: 0.08,
    bone: 'cliff_base',
    topColor: colCliffMid,
    bottomColor: colCliffShadow,
    sideColor: colCliffDark,
    edgeMask: (idx) => (idx === 2 ? { slot: 1, color: colEdge } : { slot: 0, color: colCliffDark })
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [-1.16, 1.48],
      [-1.08, 1.24],
      [-0.88, 1.34],
      [-0.72, 1.20],
      [-0.44, 1.66],
      [-0.50, 1.78],
      [-0.98, 1.74]
    ],
    zBack: -0.48,
    zFront: 0.29,
    bone: 'cliff_base',
    frontColor: (pt) => (pt[1] > 1.56 ? colMossBright : colMossShade),
    backColor: colMossShade,
    sideColor: colMossBright,
    edgeMask: (idx) =>
      idx <= 3 ? { slot: 1, color: colEdge } : { slot: 0, color: colMossBright },
    frontRelief: (_u, v) => (v < 1.4 ? 0.015 : 0.0)
  });

  builder.addExtrudedPolygonXY({
    poly: [
      [0.36, 1.66],
      [0.54, 1.28],
      [0.76, 1.38],
      [0.94, 1.20],
      [1.16, 1.50],
      [1.04, 1.84],
      [0.44, 1.86]
    ],
    zBack: -0.48,
    zFront: 0.29,
    bone: 'cliff_base',
    frontColor: (pt) => (pt[1] > 1.58 ? colMossBright : colMossShade),
    backColor: colMossShade,
    sideColor: colMossBright,
    edgeMask: (idx) =>
      idx >= 0 && idx <= 3 ? { slot: 1, color: colEdge } : { slot: 0, color: colMossBright },
    frontRelief: (_u, v) => (v < 1.42 ? 0.015 : 0.0)
  });

  builder.addExtrudedPolygonXZ({
    poly: [
      [-0.46, -0.46],
      [0.39, -0.46],
      [0.41, 0.25],
      [-0.48, 0.25]
    ],
    yBottom: 1.63,
    yTop: 1.695,
    bone: 'cliff_base',
    topColor: (pt) => colTeal.clone().lerp(colAqua, (pt[2] + 0.46) / 0.72),
    bottomColor: colTeal,
    sideColor: colEdge,
    sideSlot: 1
  });

  const goldShards: Pt2[][] = [
    [
      [0.05, 0.08],
      [0.25, 0.08],
      [0.27, 0.62],
      [0.15, 0.86],
      [0.02, 0.58]
    ],
    [
      [-0.10, 0.08],
      [0.38, 0.08],
      [0.34, 0.52],
      [-0.08, 0.48]
    ]
  ];
  for (let i = 0; i < goldShards.length; i++) {
    builder.addExtrudedPolygonXY({
      poly: goldShards[i],
      zBack: -0.25,
      zFront: i === 0 ? -0.17 : -0.21,
      bone: 'alcove_glow',
      frontColor: i === 0 ? colGoldCore : colGoldWarm,
      backColor: colGoldWarm,
      sideColor: colGoldCore,
      faceSlot: 2,
      sideSlot: 2
    });
  }

  const cloverCx = 0.16;
  const cloverCy = 0.44;
  const cloverZ = -0.07;
  builder.addExtrudedPolygonXY({
    poly: [
      [cloverCx - 0.016, 0.08],
      [cloverCx + 0.016, 0.08],
      [cloverCx + 0.013, cloverCy - 0.01],
      [cloverCx - 0.013, cloverCy - 0.01]
    ],
    zBack: cloverZ - 0.014,
    zFront: cloverZ + 0.014,
    bone: 'alcove_clover',
    frontColor: colCloverShade,
    backColor: colCloverShade,
    sideColor: colEdge,
    sideSlot: 1
  });

  const baseLeaf: Pt2[] = [
    [0.0, 0.022],
    [0.082, 0.125],
    [0.044, 0.195],
    [0.0, 0.152],
    [-0.044, 0.195],
    [-0.082, 0.125]
  ];
  for (let q = 0; q < 4; q++) {
    const ang = (q * 0.5 + 0.25) * Math.PI;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const rotLeaf: Pt2[] = baseLeaf.map(([lx, ly]) => [
      cloverCx + lx * ca - ly * sa,
      cloverCy + lx * sa + ly * ca
    ]);
    builder.addExtrudedPolygonXY({
      poly: rotLeaf,
      zBack: cloverZ - 0.015,
      zFront: cloverZ + 0.018,
      bone: 'alcove_clover',
      frontColor: q % 2 === 0 ? colCloverBright : colCloverBright.clone().lerp(colCloverShade, 0.22),
      backColor: colCloverShade,
      sideColor: colEdge,
      sideSlot: 1,
      frontRelief: (u, v) =>
        Math.hypot(u - cloverCx, v - cloverCy) > 0.06 ? 0.012 : -0.004
    });
  }

  const addHeartVine = (vx: number, bone: 'vine_l' | 'vine_r', sign: number) => {
    builder.addExtrudedPolygonXY({
      poly: [
        [vx - 0.014, 0.56],
        [vx + 0.014, 0.56],
        [vx + 0.016, 1.42],
        [vx - 0.016, 1.42]
      ],
      zBack: 0.24,
      zFront: 0.268,
      bone,
      frontColor: colMossShade,
      backColor: colMossShade,
      sideColor: colMossShade
    });

    const leafHeights = [1.22, 0.94, 0.66];
    for (let idx = 0; idx < leafHeights.length; idx++) {
      const ly = leafHeights[idx];
      const lx = vx + (idx % 2 === 0 ? 0.024 : -0.022) * sign;
      const s = idx === 2 ? 0.84 : 1.0;
      const heartPoly: Pt2[] = [
        [lx, ly - 0.095 * s],
        [lx + 0.074 * s, ly + 0.015 * s],
        [lx + 0.036 * s, ly + 0.064 * s],
        [lx, ly + 0.032 * s],
        [lx - 0.036 * s, ly + 0.064 * s],
        [lx - 0.074 * s, ly + 0.015 * s]
      ];
      builder.addExtrudedPolygonXY({
        poly: heartPoly,
        zBack: 0.26,
        zFront: 0.288,
        bone,
        frontColor: idx % 2 === 0 ? colMossBright : colCloverBright,
        backColor: colMossShade,
        sideColor: colEdge,
        sideSlot: 1
      });
    }
  };
  addHeartVine(-0.78, 'vine_l', -1);
  addHeartVine(0.78, 'vine_r', 1);

  const fernOrigin: Pt3 = [0.34, 1.84, 0.06];
  const fernSpecs: { tip: Pt3; yaw: number; w: number }[] = [
    { tip: [-0.14, 0.34, 0.05], yaw: 0.30, w: 0.088 },
    { tip: [0.0, 0.42, 0.07], yaw: 0.02, w: 0.096 },
    { tip: [0.13, 0.35, 0.04], yaw: -0.28, w: 0.088 }
  ];
  for (const fs of fernSpecs) {
    builder.addFoliageBlade({
      base: fernOrigin,
      tipOffset: fs.tip,
      width: fs.w,
      thickness: 0.018,
      yawRad: fs.yaw,
      bone: 'fern_top',
      colBase: colMossShade,
      colTip: colMossBright,
      colEdge
    });
  }

  const bankTufts: { pos: Pt3; sign: number }[] = [
    { pos: [-0.72, 0.022, 0.36], sign: -1 },
    { pos: [0.72, 0.022, 0.38], sign: 1 }
  ];
  for (const bt of bankTufts) {
    builder.addFoliageBlade({
      base: bt.pos,
      tipOffset: [0.05 * bt.sign, 0.32, 0.04],
      width: 0.068,
      thickness: 0.016,
      yawRad: -0.2 * bt.sign,
      bone: 'cliff_base',
      colBase: colMossShade,
      colTip: colMossBright,
      colEdge
    });
    builder.addFoliageBlade({
      base: [bt.pos[0] + 0.05 * bt.sign, bt.pos[1], bt.pos[2] + 0.02],
      tipOffset: [-0.02 * bt.sign, 0.26, 0.05],
      width: 0.06,
      thickness: 0.015,
      yawRad: 0.18 * bt.sign,
      bone: 'cliff_base',
      colBase: colMossShade,
      colTip: colMossBright,
      colEdge
    });
  }

  const stripDefs: {
    cx: number;
    zTop: number;
    zBot: number;
    hw: number;
    uBone: WaterfallEntryBoneName;
    lBone: WaterfallEntryBoneName;
  }[] = [
    { cx: -0.41, zTop: 0.22, zBot: 0.31, hw: 0.165, uBone: 'curtain_u0', lBone: 'curtain_l0' },
    { cx: -0.14, zTop: 0.235, zBot: 0.33, hw: 0.168, uBone: 'curtain_u1', lBone: 'curtain_l1' },
    { cx: 0.13, zTop: 0.225, zBot: 0.32, hw: 0.168, uBone: 'curtain_u2', lBone: 'curtain_l2' },
    { cx: 0.39, zTop: 0.21, zBot: 0.30, hw: 0.162, uBone: 'curtain_u3', lBone: 'curtain_l3' }
  ];
  for (const sd of stripDefs) {
    builder.addWaterfallRibbon({
      centerX: sd.cx,
      yTop: 1.66,
      yBot: 0.06,
      zTop: sd.zTop,
      zBot: sd.zBot,
      halfWidth: sd.hw,
      thickness: 0.024,
      upperBone: sd.uBone,
      lowerBone: sd.lBone,
      colBaseTeal: colTeal,
      colLightAqua: colAqua,
      colFoamEdge: colFoam
    });
  }

  const foamShade = colFoam.clone().lerp(colAqua, 0.16);
  const foamDefs: { bone: WaterfallEntryBoneName; c: Pt3; rx: number; ry: number; rz: number }[] = [
    { bone: 'foam_0', c: [-0.44, 0.034, 0.35], rx: 0.19, ry: 0.16, rz: 0.14 },
    { bone: 'foam_1', c: [-0.15, 0.034, 0.39], rx: 0.21, ry: 0.19, rz: 0.15 },
    { bone: 'foam_2', c: [0.15, 0.034, 0.38], rx: 0.20, ry: 0.17, rz: 0.14 },
    { bone: 'foam_3', c: [0.43, 0.034, 0.34], rx: 0.18, ry: 0.15, rz: 0.13 }
  ];
  for (const fd of foamDefs) {
    builder.addFoamDome({
      center: fd.c,
      rx: fd.rx,
      ry: fd.ry,
      rz: fd.rz,
      bone: fd.bone,
      colTop: colFoam,
      colShade: foamShade
    });
  }

  return builder.build();
}

export class WaterfallEntryProp {
  public readonly root: THREE.Group;
  public readonly skinnedMesh: THREE.SkinnedMesh;
  public readonly skeleton: THREE.Skeleton;
  public readonly bones: Record<WaterfallEntryBoneName, THREE.Bone>;
  public readonly sockets: Record<WaterfallEntrySocketName, THREE.Object3D>;
  public readonly spec: WaterfallEntryAssetSpec;

  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly emissiveMaterial: THREE.MeshStandardMaterial;

  private readonly restLocalPos: Record<WaterfallEntryBoneName, THREE.Vector3>;
  private readonly surfaceUniforms: SurfaceUniforms;
  private state: WaterfallEntryState;
  private transitionProgress = 0;
  private animTimeSec = 0;

  constructor(customSpec?: DeepPartial<WaterfallEntryAssetSpec>) {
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
      roughness: 0.88,
      metalness: 0.03
    });
    attachPaperShaderHooks(this.surfaceMaterial, this.surfaceUniforms, 'waterfall-entry-surface-v1');

    this.cutEdgeMaterial = new THREE.MeshStandardMaterial({
      name: `${this.spec.id}-cut-edge`,
      color: 0xffffff,
      vertexColors: true,
      flatShading: false,
      side: THREE.FrontSide,
      roughness: 0.84,
      metalness: 0.01
    });
    attachPaperShaderHooks(this.cutEdgeMaterial, this.surfaceUniforms, 'waterfall-entry-edge-v1');

    this.emissiveMaterial = new THREE.MeshStandardMaterial({
      name: `${this.spec.id}-alcove-gold`,
      color: 0xffffff,
      vertexColors: true,
      flatShading: true,
      side: THREE.FrontSide,
      emissive: new THREE.Color(this.spec.palette.alcoveGoldWarm),
      emissiveIntensity: this.spec.animation.closedGlowIntensity,
      roughness: 0.45,
      metalness: 0.02
    });
    attachPaperShaderHooks(this.emissiveMaterial, this.surfaceUniforms, 'waterfall-entry-emissive-v1');

    const worldPosMap = new Map<WaterfallEntryBoneName, THREE.Vector3>();
    this.bones = {} as Record<WaterfallEntryBoneName, THREE.Bone>;
    this.restLocalPos = {} as Record<WaterfallEntryBoneName, THREE.Vector3>;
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

    this.sockets = {} as Record<WaterfallEntrySocketName, THREE.Object3D>;
    for (const key of Object.keys(this.spec.sockets) as WaterfallEntrySocketName[]) {
      const sDef = this.spec.sockets[key];
      const sock = new THREE.Object3D();
      sock.name = key;
      sock.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(sock);
      this.sockets[key] = sock;
    }

    const { geometry, usedMaterialSlots } = buildWaterfallEntryGeometry(this.spec);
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

    this.skinnedMesh.add(this.bones.root_ground);
    this.root.add(this.skinnedMesh);
    this.root.updateMatrixWorld(true);

    this.skeleton = new THREE.Skeleton(orderedBones);
    this.skinnedMesh.bind(this.skeleton);

    this.state = this.spec.defaultState;
    this.setState(this.state);
  }

  public setState(state: WaterfallEntryState): this {
    this.state = state;
    this.transitionProgress = state === 'parted-reveal' ? 1 : 0;
    this.applyRigPose();
    return this;
  }

  public getState(): WaterfallEntryState {
    return this.state;
  }

  public setTransitionProgress(progress: number): this {
    const clamped = THREE.MathUtils.clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    this.transitionProgress = clamped;
    if (clamped >= 0.999) {
      this.state = 'parted-reveal';
    } else if (clamped <= 0.001) {
      this.state = 'curtain-closed';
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
    const ease = THREE.MathUtils.smoothstep(p, 0, 1);

    const sway = Math.sin(t * Math.PI * 2 * anim.foliageSwayHz) * anim.foliageSwayRad;
    b.fern_top.rotation.z = sway;
    b.fern_top.rotation.x = sway * 0.45;
    b.vine_l.rotation.z = sway * 0.65;
    b.vine_r.rotation.z = -sway * 0.6;

    const goldWave = Math.sin(t * Math.PI * 2 * anim.goldBreathHz);
    b.alcove_clover.rotation.z = Math.sin(t * Math.PI * 2 * 0.6) * 0.04 * (0.3 + 0.7 * ease);
    b.alcove_glow.scale.setScalar(1 + 0.035 * goldWave * (0.4 + 0.6 * ease));
    this.emissiveMaterial.emissiveIntensity =
      THREE.MathUtils.lerp(anim.closedGlowIntensity, anim.revealedGlowIntensity, ease) +
      0.22 * goldWave * (0.35 + 0.65 * ease);

    const partSpecs: {
      uName: WaterfallEntryBoneName;
      lName: WaterfallEntryBoneName;
      dxU: number;
      dyU: number;
      dzU: number;
      rotZU: number;
      scaleXU: number;
      dxL: number;
      dzL: number;
      rotZL: number;
      phase: number;
    }[] = [
      {
        uName: 'curtain_u0',
        lName: 'curtain_l0',
        dxU: -0.02,
        dyU: -0.015,
        dzU: -0.008,
        rotZU: -0.08,
        scaleXU: 0.78,
        dxL: -0.05,
        dzL: 0.0,
        rotZL: 0.03,
        phase: 0.0
      },
      {
        uName: 'curtain_u1',
        lName: 'curtain_l1',
        dxU: -0.13,
        dyU: -0.024,
        dzU: 0.012,
        rotZU: -0.17,
        scaleXU: 0.72,
        dxL: -0.16,
        dzL: 0.012,
        rotZL: 0.06,
        phase: 1.35
      },
      {
        uName: 'curtain_u2',
        lName: 'curtain_l2',
        dxU: -0.25,
        dyU: -0.032,
        dzU: 0.030,
        rotZU: -0.24,
        scaleXU: 0.68,
        dxL: -0.26,
        dzL: 0.022,
        rotZL: 0.09,
        phase: 2.65
      },
      {
        uName: 'curtain_u3',
        lName: 'curtain_l3',
        dxU: -0.36,
        dyU: -0.038,
        dzU: 0.048,
        rotZU: -0.29,
        scaleXU: 0.65,
        dxL: -0.36,
        dzL: 0.030,
        rotZL: 0.11,
        phase: 4.0
      }
    ];

    const wOmega = t * Math.PI * 2 * anim.waterWaveHz;
    for (const ps of partSpecs) {
      const uBone = b[ps.uName];
      const lBone = b[ps.lName];
      const rU = rest[ps.uName];
      const rL = rest[ps.lName];

      const waveU = Math.sin(wOmega + ps.phase);
      const waveL = Math.sin(wOmega - 1.15 + ps.phase);

      uBone.position.set(
        rU.x + ps.dxU * ease + waveU * anim.waterWaveAmpX * 0.45,
        rU.y + ps.dyU * ease,
        rU.z + ps.dzU * ease + waveU * anim.waterWaveAmpZ * 0.55
      );
      uBone.rotation.z = ps.rotZU * ease;
      uBone.scale.x = THREE.MathUtils.lerp(1.0, ps.scaleXU, ease);

      lBone.position.set(
        rL.x + ps.dxL * ease + waveL * anim.waterWaveAmpX,
        rL.y,
        rL.z + ps.dzL * ease + waveL * anim.waterWaveAmpZ
      );
      lBone.rotation.z = ps.rotZL * ease;
      lBone.rotation.x = waveL * 0.045;
    }

    const fOmega = t * Math.PI * 2 * anim.foamBobHz;
    const foamPart: {
      name: WaterfallEntryBoneName;
      dx: number;
      dz: number;
      sc: number;
      ph: number;
    }[] = [
      { name: 'foam_0', dx: -0.02, dz: 0.01, sc: 1.02, ph: 0.0 },
      { name: 'foam_1', dx: -0.17, dz: 0.05, sc: 0.96, ph: 1.5 },
      { name: 'foam_2', dx: -0.41, dz: -0.02, sc: 0.84, ph: 3.1 },
      { name: 'foam_3', dx: -0.71, dz: 0.06, sc: 0.76, ph: 4.6 }
    ];

    for (const fp of foamPart) {
      const fb = b[fp.name];
      const rf = rest[fp.name];
      const bob = Math.sin(fOmega + fp.ph);
      const baseScale = THREE.MathUtils.lerp(1.0, fp.sc, ease);

      fb.position.set(
        rf.x + fp.dx * ease,
        rf.y + Math.max(0, bob) * anim.foamBobAmp * 0.45,
        rf.z + fp.dz * ease + bob * 0.008
      );
      fb.scale.set(
        baseScale * (1 + bob * 0.045),
        baseScale * (1 - bob * 0.055),
        baseScale * (1 + bob * 0.04)
      );
    }

    const ripplePulse = Math.sin(wOmega * 0.8);
    b.pool_ripple.position.x = rest.pool_ripple.x - 0.12 * ease;
    b.pool_ripple.position.z = rest.pool_ripple.z + ripplePulse * 0.016;
    b.pool_ripple.scale.set(1 + ripplePulse * 0.025, 1, 1 - ripplePulse * 0.02);

    this.root.updateMatrixWorld(true);
  }

  public getNavigationProxy(): NavigationProxy<WaterfallEntryState> {
    const nav = this.spec.navigation;
    const p = this.spec.proportions;
    const halfCW = p.cliffWidth * 0.5;
    const passable =
      this.state === 'parted-reveal' || this.transitionProgress >= nav.passableProgressThreshold;

    const corridorMinX = nav.corridorCenterX - nav.corridorWidth * 0.5;
    const corridorMaxX = nav.corridorCenterX + nav.corridorWidth * 0.5;

    const footColliders: FootColliderBox[] = [
      {
        id: 'left-cliff-and-parted-stream',
        shape: 'aabb',
        min: [-halfCW, 0, -0.64],
        max: [corridorMinX, p.cliffHeight, 0.52],
        blocking: true
      },
      {
        id: 'right-cliff-buttress',
        shape: 'aabb',
        min: [corridorMaxX, 0, -0.64],
        max: [halfCW, p.cliffHeight, 0.52],
        blocking: true
      },
      {
        id: 'alcove-back-wall',
        shape: 'aabb',
        min: [corridorMinX, 0, -0.66],
        max: [corridorMaxX, p.cliffHeight, -0.34],
        blocking: true
      }
    ];

    if (!passable) {
      footColliders.push({
        id: 'closed-waterfall-curtain',
        shape: 'aabb',
        min: [-p.alcoveHalfWidth, 0, 0.08],
        max: [p.alcoveHalfWidth, p.alcoveApexY, 0.44],
        blocking: true
      });
    }

    return {
      state: this.state,
      passable,
      footColliders,
      walkableCorridor: {
        passable,
        center: [nav.corridorCenterX, 0, 0.14],
        width: nav.corridorWidth,
        depth: nav.corridorDepth,
        height: nav.corridorHeight,
        entryPoint: [nav.corridorCenterX, 0, 0.70],
        exitPoint: [nav.corridorCenterX, 0.08, -0.14]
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
    socket: WaterfallEntrySocketName,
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

export function createWaterfallEntryProp(
  customSpec?: DeepPartial<WaterfallEntryAssetSpec>
): WaterfallEntryProp {
  return new WaterfallEntryProp(customSpec);
}
