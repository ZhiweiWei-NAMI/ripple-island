import * as THREE from 'three';

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends ReadonlyArray<infer U>
    ? ReadonlyArray<DeepPartial<U>>
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

export type BellSealBoneName = 'root' | 'seal_body' | 'bell_clapper_pivot';

export type BellSealSocketName =
  | 'ground'
  | 'grip'
  | 'pedestalMount'
  | 'emblemCenter'
  | 'keyBitTip';

export interface SurfaceFeedbackState {
  telegraph: number;
  hitFlash: number;
}

export interface BellSealPalette {
  goldLight: string;
  goldBase: string;
  goldDark: string;
  cutEdge: string;
  duskBasin: string;
  duskDeep: string;
  pillarLight: string;
  pillarShade: string;
  plinthFront: string;
  plinthBack: string;
  bellBronzeLight: string;
  bellBronzeShade: string;
  bellGold: string;
}

export interface BellSealConfig {
  dimensions: {
    width: number;
    height: number;
    thickness: number;
  };
  palette: BellSealPalette;
  material: {
    surfaceRoughness: number;
    surfaceMetalness: number;
    cutEdgeRoughness: number;
  };
  animation: {
    enabled: boolean;
    swingAmplitudeRad: number;
    swingHz: number;
    harmonicRatio: number;
  };
}

export interface BellSealStats {
  readonly triangles: number;
  readonly surfaceTriangles: number;
  readonly cutEdgeTriangles: number;
  readonly bones: number;
  readonly sockets: number;
  readonly materials: number;
  readonly drawCalls: number;
  readonly minWorldY: number;
}

export const DEFAULT_BELL_SEAL_CONFIG: BellSealConfig = {
  dimensions: {
    width: 0.25,
    height: 0.3,
    thickness: 0.038,
  },
  palette: {
    goldLight: '#E5C16E',
    goldBase: '#D9B15F',
    goldDark: '#B58B3D',
    cutEdge: '#FAF6EE',
    duskBasin: '#4D384D',
    duskDeep: '#39273A',
    pillarLight: '#DFC08E',
    pillarShade: '#C49F68',
    plinthFront: '#7B5D79',
    plinthBack: '#644963',
    bellBronzeLight: '#C8A59E',
    bellBronzeShade: '#9E7A84',
    bellGold: '#E2B45A',
  },
  material: {
    surfaceRoughness: 0.85,
    surfaceMetalness: 0.06,
    cutEdgeRoughness: 0.95,
  },
  animation: {
    enabled: true,
    swingAmplitudeRad: 0.092,
    swingHz: 1.15,
    harmonicRatio: 0.22,
  },
};

type Vec2 = readonly [number, number];
type Vec3 = readonly [number, number, number];

interface GeoBucket {
  pos: number[];
  col: number[];
  skinIdx: number[];
  skinW: number[];
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mergeConfig(
  base: BellSealConfig,
  override?: DeepPartial<BellSealConfig>,
): BellSealConfig {
  if (!override) {
    return {
      dimensions: { ...base.dimensions },
      palette: { ...base.palette },
      material: { ...base.material },
      animation: { ...base.animation },
    };
  }
  return {
    dimensions: { ...base.dimensions, ...(override.dimensions ?? {}) },
    palette: { ...base.palette, ...(override.palette ?? {}) },
    material: { ...base.material, ...(override.material ?? {}) },
    animation: { ...base.animation, ...(override.animation ?? {}) },
  };
}

function signedArea2D(poly: readonly Vec2[]): number {
  let area = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = poly[i]!;
    const [x1, y1] = poly[(i + 1) % n]!;
    area += x0 * y1 - x1 * y0;
  }
  return 0.5 * area;
}

function ensureCCW2D(poly: readonly Vec2[]): Vec2[] {
  return signedArea2D(poly) >= 0 ? [...poly] : [...poly].reverse();
}

function pointInTri2D(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  const c1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const c2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0]);
  const c3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0]);
  return c1 >= -1e-10 && c2 >= -1e-10 && c3 >= -1e-10;
}

function triangulatePolygon2D(ptsInput: readonly Vec2[]): Array<[number, number, number]> {
  const n = ptsInput.length;
  const tris: Array<[number, number, number]> = [];
  if (n < 3) return tris;
  const idx = Array.from({ length: n }, (_, i) => i);
  let guard = n * n * 2;
  while (idx.length > 3 && guard-- > 0) {
    const m = idx.length;
    let clipped = false;
    for (let i = 0; i < m; i++) {
      const iPrev = idx[(i + m - 1) % m]!;
      const iCurr = idx[i]!;
      const iNext = idx[(i + 1) % m]!;
      const a = ptsInput[iPrev]!;
      const b = ptsInput[iCurr]!;
      const c = ptsInput[iNext]!;
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross <= 1e-11) continue;
      let hasInside = false;
      for (let j = 0; j < m; j++) {
        const ij = idx[j]!;
        if (ij === iPrev || ij === iCurr || ij === iNext) continue;
        if (pointInTri2D(ptsInput[ij]!, a, b, c)) {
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
    if (!clipped) {
      tris.push([idx[0]!, idx[1]!, idx[2]!]);
      idx.splice(1, 1);
    }
  }
  if (idx.length === 3) {
    tris.push([idx[0]!, idx[1]!, idx[2]!]);
  }
  return tris;
}

const tmpColor = new THREE.Color();

function rgbLinear(hex: string, shade = 1): Vec3 {
  tmpColor.set(hex);
  return [
    Math.min(1, tmpColor.r * shade),
    Math.min(1, tmpColor.g * shade),
    Math.min(1, tmpColor.b * shade),
  ];
}

function pushTri(
  bucket: GeoBucket,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  color: Vec3,
  boneIndex: number,
  outwardHint?: Vec3,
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
  const areaSq = nx * nx + ny * ny + nz * nz;
  if (areaSq <= 1e-18) return;

  let v1 = b;
  let v2 = c;
  if (outwardHint) {
    const dot = nx * outwardHint[0] + ny * outwardHint[1] + nz * outwardHint[2];
    if (dot < 0) {
      v1 = c;
      v2 = b;
    }
  }

  for (const v of [a, v1, v2]) {
    bucket.pos.push(v[0], v[1], v[2]);
    bucket.col.push(color[0], color[1], color[2]);
    bucket.skinIdx.push(boneIndex, 0, 0, 0);
    bucket.skinW.push(1, 0, 0, 0);
  }
}

function pushQuad(
  bucket: GeoBucket,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  color: Vec3,
  boneIndex: number,
  outwardHint: Vec3,
): void {
  pushTri(bucket, a, b, c, color, boneIndex, outwardHint);
  pushTri(bucket, a, c, d, color, boneIndex, outwardHint);
}

function extrudeClosedSolid2D(
  surfaceBucket: GeoBucket,
  sideBucket: GeoBucket,
  polyRaw: readonly Vec2[],
  zBack: number,
  zFront: number,
  frontHex: string,
  backHex: string,
  sideHex: string,
  boneIndex: number,
  sx: number,
  sy: number,
  sz: number,
): void {
  const poly = ensureCCW2D(polyRaw).map(([x, y]): Vec2 => [x * sx, y * sy]);
  const z0 = zBack * sz;
  const z1 = zFront * sz;
  const tris = triangulatePolygon2D(poly);
  const frontCol = rgbLinear(frontHex, 1.0);
  const backCol = rgbLinear(backHex, 0.94);
  const sideCol = rgbLinear(sideHex, 1.0);

  for (let t = 0; t < tris.length; t++) {
    const [i0, i1, i2] = tris[t]!;
    const p0 = poly[i0]!;
    const p1 = poly[i1]!;
    const p2 = poly[i2]!;
    const tint = 1 + ((t % 3) - 1) * 0.018;
    const fc: Vec3 = [
      Math.min(1, frontCol[0] * tint),
      Math.min(1, frontCol[1] * tint),
      Math.min(1, frontCol[2] * tint),
    ];
    pushTri(
      surfaceBucket,
      [p0[0], p0[1], z1],
      [p1[0], p1[1], z1],
      [p2[0], p2[1], z1],
      fc,
      boneIndex,
      [0, 0, 1],
    );
    pushTri(
      surfaceBucket,
      [p0[0], p0[1], z0],
      [p2[0], p2[1], z0],
      [p1[0], p1[1], z0],
      backCol,
      boneIndex,
      [0, 0, -1],
    );
  }

  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = poly[i]!;
    const [x1, y1] = poly[(i + 1) % n]!;
    const outHint: Vec3 = [y1 - y0, -(x1 - x0), 0];
    pushQuad(
      sideBucket,
      [x0, y0, z0],
      [x1, y1, z0],
      [x1, y1, z1],
      [x0, y0, z1],
      sideCol,
      boneIndex,
      outHint,
    );
  }
}

function buildBufferGeometry(bucket: GeoBucket): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(bucket.col, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bucket.skinIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bucket.skinW, 4));
  geo.computeVertexNormals();
  geo.deleteAttribute('uv');
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function createSealMaterial(
  name: string,
  cacheKey: string,
  roughness: number,
  metalness: number,
  uTelegraph: { value: number },
  uHitFlash: { value: number },
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    name,
    vertexColors: true,
    flatShading: true,
    roughness,
    metalness,
    side: THREE.FrontSide,
  });
  mat.userData.uniforms = { uTelegraph, uHitFlash };
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uTelegraph;
    shader.uniforms.uHitFlash = uHitFlash;
    shader.fragmentShader =
      'uniform float uTelegraph;\nuniform float uHitFlash;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      [
        'if (uTelegraph > 0.0001) {',
        '  vec3 tgColor = vec3(1.0, 0.44, 0.14);',
        '  outgoingLight = mix(outgoingLight, outgoingLight * 0.52 + tgColor * 0.66, clamp(uTelegraph, 0.0, 1.0) * 0.74);',
        '}',
        'if (uHitFlash > 0.0001) {',
        '  vec3 hfColor = vec3(0.992, 0.98, 0.948);',
        '  outgoingLight = mix(outgoingLight, hfColor, clamp(uHitFlash, 0.0, 1.0) * 0.88);',
        '}',
        '#include <opaque_fragment>',
      ].join('\n'),
    );
  };
  return mat;
}

export class BellSealMesh {
  public readonly root: THREE.Group;
  public readonly group: THREE.Group;
  public readonly config: BellSealConfig;
  public readonly bones: Readonly<Record<BellSealBoneName, THREE.Bone>>;
  public readonly sockets: Readonly<Record<BellSealSocketName, THREE.Object3D>>;
  public readonly skeleton: THREE.Skeleton;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly materials: {
    readonly surfaceMaterial: THREE.MeshStandardMaterial;
    readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  };
  public readonly surfaceMesh: THREE.SkinnedMesh;
  public readonly cutEdgeMesh: THREE.SkinnedMesh;
  public readonly uniforms: {
    readonly uTelegraph: { value: number };
    readonly uHitFlash: { value: number };
  };
  public readonly stats: BellSealStats;

  private elapsedSec = 0;
  private disposed = false;

  public constructor(options?: DeepPartial<BellSealConfig>) {
    this.config = mergeConfig(DEFAULT_BELL_SEAL_CONFIG, options);
    const sx = this.config.dimensions.width / 0.25;
    const sy = this.config.dimensions.height / 0.3;
    const sz = this.config.dimensions.thickness / 0.038;
    const pal = this.config.palette;

    this.root = new THREE.Group();
    this.root.name = 'bell-seal';
    this.root.position.set(0, 0, 0);
    this.group = this.root;

    const rootBone = new THREE.Bone();
    rootBone.name = 'root';
    rootBone.position.set(0, 0, 0);

    const sealBodyBone = new THREE.Bone();
    sealBodyBone.name = 'seal_body';
    sealBodyBone.position.set(0, 0.17 * sy, 0);
    rootBone.add(sealBodyBone);

    const bellPivotBone = new THREE.Bone();
    bellPivotBone.name = 'bell_clapper_pivot';
    bellPivotBone.position.set(0, (0.224 - 0.17) * sy, 0.0122 * sz);
    sealBodyBone.add(bellPivotBone);

    this.bones = Object.freeze({
      root: rootBone,
      seal_body: sealBodyBone,
      bell_clapper_pivot: bellPivotBone,
    });

    const makeSocket = (
      name: BellSealSocketName,
      parent: THREE.Bone,
      worldPos: Vec3,
      parentWorldPos: Vec3,
    ): THREE.Object3D => {
      const s = new THREE.Object3D();
      s.name = name;
      s.position.set(
        (worldPos[0] - parentWorldPos[0]) * sx,
        (worldPos[1] - parentWorldPos[1]) * sy,
        (worldPos[2] - parentWorldPos[2]) * sz,
      );
      parent.add(s);
      return s;
    };

    this.sockets = Object.freeze({
      ground: makeSocket('ground', rootBone, [0, 0, 0], [0, 0, 0]),
      grip: makeSocket('grip', sealBodyBone, [-0.024, 0.052, 0], [0, 0.17, 0]),
      pedestalMount: makeSocket('pedestalMount', sealBodyBone, [0, 0.022, 0], [0, 0.17, 0]),
      emblemCenter: makeSocket(
        'emblemCenter',
        bellPivotBone,
        [0, 0.176, 0.0188],
        [0, 0.224, 0.0122],
      ),
      keyBitTip: makeSocket('keyBitTip', sealBodyBone, [0.052, 0.069, 0], [0, 0.17, 0]),
    });

    const surfaceBucket: GeoBucket = { pos: [], col: [], skinIdx: [], skinW: [] };
    const cutEdgeBucket: GeoBucket = { pos: [], col: [], skinIdx: [], skinW: [] };

    this.buildFrameAndBasin(surfaceBucket, cutEdgeBucket, pal, sx, sy, sz);
    this.buildBelfryAndPlinth(surfaceBucket, cutEdgeBucket, pal, sx, sy, sz);
    this.buildBellAndClapper(surfaceBucket, pal, sx, sy, sz);
    this.buildBackRelief(surfaceBucket, cutEdgeBucket, pal, sx, sy, sz);

    const surfaceGeo = buildBufferGeometry(surfaceBucket);
    const cutEdgeGeo = buildBufferGeometry(cutEdgeBucket);

    const uTelegraph = { value: 0 };
    const uHitFlash = { value: 0 };
    this.uniforms = Object.freeze({ uTelegraph, uHitFlash });

    this.surfaceMaterial = createSealMaterial(
      'bell-seal.surfaceMaterial',
      'ripple-task30-seal-surface-v1',
      this.config.material.surfaceRoughness,
      this.config.material.surfaceMetalness,
      uTelegraph,
      uHitFlash,
    );
    this.cutEdgeMaterial = createSealMaterial(
      'bell-seal.cutEdgeMaterial',
      'ripple-task30-seal-cutedge-v1',
      this.config.material.cutEdgeRoughness,
      0.0,
      uTelegraph,
      uHitFlash,
    );
    this.materials = Object.freeze({
      surfaceMaterial: this.surfaceMaterial,
      cutEdgeMaterial: this.cutEdgeMaterial,
    });

    const boneList: THREE.Bone[] = [rootBone, sealBodyBone, bellPivotBone];
    this.skeleton = new THREE.Skeleton(boneList);

    this.surfaceMesh = new THREE.SkinnedMesh(surfaceGeo, this.surfaceMaterial);
    this.surfaceMesh.name = 'bell-seal.surface';
    this.surfaceMesh.castShadow = true;
    this.surfaceMesh.receiveShadow = true;

    this.cutEdgeMesh = new THREE.SkinnedMesh(cutEdgeGeo, this.cutEdgeMaterial);
    this.cutEdgeMesh.name = 'bell-seal.cutEdge';
    this.cutEdgeMesh.castShadow = true;
    this.cutEdgeMesh.receiveShadow = true;

    this.root.add(rootBone);
    this.root.add(this.surfaceMesh);
    this.root.add(this.cutEdgeMesh);
    this.root.updateMatrixWorld(true);

    this.surfaceMesh.bind(this.skeleton);
    this.cutEdgeMesh.bind(this.skeleton);

    const surfaceTriangles = surfaceGeo.getAttribute('position').count / 3;
    const cutEdgeTriangles = cutEdgeGeo.getAttribute('position').count / 3;
    const minWorldY = this.computeMinWorldY();

    this.stats = Object.freeze({
      triangles: surfaceTriangles + cutEdgeTriangles,
      surfaceTriangles,
      cutEdgeTriangles,
      bones: boneList.length,
      sockets: 5,
      materials: 2,
      drawCalls: 2,
      minWorldY,
    });
  }

  private buildFrameAndBasin(
    surfaceBucket: GeoBucket,
    cutEdgeBucket: GeoBucket,
    pal: BellSealPalette,
    sx: number,
    sy: number,
    sz: number,
  ): void {
    const boneIdx = 1; // seal_body
    const outerRightToTop: Vec2[] = [
      [0.0, 0.0],
      [0.014, 0.0],
      [0.025, 0.011],
      [0.025, 0.034],
      [0.046, 0.034],
      [0.046, 0.048],
      [0.025, 0.048],
      [0.025, 0.062],
      [0.052, 0.062],
      [0.052, 0.076],
      [0.042, 0.081],
      [0.104, 0.104],
      [0.125, 0.15],
      [0.094, 0.204],
      [0.088, 0.244],
      [0.048, 0.258],
      [0.0, 0.3],
    ];
    const outerTopToLeft: Vec2[] = [
      [-0.048, 0.258],
      [-0.088, 0.244],
      [-0.094, 0.204],
      [-0.125, 0.15],
      [-0.104, 0.104],
      [-0.025, 0.081],
      [-0.025, 0.011],
      [-0.014, 0.0],
    ];
    const outerLoop: Vec2[] = [...outerRightToTop, ...outerTopToLeft].map(
      ([x, y]): Vec2 => [x * sx, y * sy],
    );

    const innerRightToTop: Vec2[] = [
      [0.0, 0.017],
      [0.0095, 0.017],
      [0.0095, 0.096],
      [0.088, 0.118],
      [0.105, 0.152],
      [0.074, 0.216],
      [0.036, 0.242],
      [0.0, 0.281],
    ];
    const innerTopToLeft: Vec2[] = [
      [-0.036, 0.242],
      [-0.074, 0.216],
      [-0.105, 0.152],
      [-0.088, 0.118],
      [-0.0095, 0.096],
      [-0.0095, 0.017],
    ];
    const innerLoop: Vec2[] = [...innerRightToTop, ...innerTopToLeft].map(
      ([x, y]): Vec2 => [x * sx, y * sy],
    );

    const zFront = 0.0105 * sz;
    const zBasin = 0.0035 * sz;
    const zBack = -0.008 * sz;

    const rightRingPoly: Vec2[] = [
      ...outerRightToTop.map(([x, y]): Vec2 => [x * sx, y * sy]),
      ...[...innerRightToTop].reverse().map(([x, y]): Vec2 => [x * sx, y * sy]),
    ];
    const leftRingPoly: Vec2[] = [
      [0, 0.3 * sy],
      ...outerTopToLeft.map(([x, y]): Vec2 => [x * sx, y * sy]),
      [0, 0],
      [0, 0.017 * sy],
      ...[...innerTopToLeft].reverse().map(([x, y]): Vec2 => [x * sx, y * sy]),
      [0, 0.281 * sy],
    ];

    const goldLight = rgbLinear(pal.goldLight, 1.0);
    const goldBase = rgbLinear(pal.goldBase, 1.0);
    const goldDark = rgbLinear(pal.goldDark, 0.96);
    const cutCol = rgbLinear(pal.cutEdge, 1.0);

    for (const half of [rightRingPoly, leftRingPoly]) {
      const ccw = ensureCCW2D(half);
      const tris = triangulatePolygon2D(ccw);
      for (const [i0, i1, i2] of tris) {
        const p0 = ccw[i0]!;
        const p1 = ccw[i1]!;
        const p2 = ccw[i2]!;
        const cy = (p0[1] + p1[1] + p2[1]) / (3 * sy);
        pushTri(
          surfaceBucket,
          [p0[0], p0[1], zFront],
          [p1[0], p1[1], zFront],
          [p2[0], p2[1], zFront],
          cy > 0.21 ? goldLight : goldBase,
          boneIdx,
          [0, 0, 1],
        );
      }
    }

    for (let i = 0; i < innerLoop.length; i++) {
      const [x0, y0] = innerLoop[i]!;
      const [x1, y1] = innerLoop[(i + 1) % innerLoop.length]!;
      const inwardHint: Vec3 = [-(y1 - y0), x1 - x0, 0];
      pushQuad(
        cutEdgeBucket,
        [x0, y0, zFront],
        [x1, y1, zFront],
        [x1, y1, zBasin],
        [x0, y0, zBasin],
        cutCol,
        boneIdx,
        inwardHint,
      );
    }

    const duskBasin = rgbLinear(pal.duskBasin, 1.0);
    const duskDeep = rgbLinear(pal.duskDeep, 1.0);
    const basinTris = triangulatePolygon2D(innerLoop);
    for (const [i0, i1, i2] of basinTris) {
      const p0 = innerLoop[i0]!;
      const p1 = innerLoop[i1]!;
      const p2 = innerLoop[i2]!;
      const cy = (p0[1] + p1[1] + p2[1]) / (3 * sy);
      pushTri(
        surfaceBucket,
        [p0[0], p0[1], zBasin],
        [p1[0], p1[1], zBasin],
        [p2[0], p2[1], zBasin],
        cy > 0.145 ? duskBasin : duskDeep,
        boneIdx,
        [0, 0, 1],
      );
    }

    for (let i = 0; i < outerLoop.length; i++) {
      const [x0, y0] = outerLoop[i]!;
      const [x1, y1] = outerLoop[(i + 1) % outerLoop.length]!;
      const outHint: Vec3 = [y1 - y0, -(x1 - x0), 0];
      pushQuad(
        surfaceBucket,
        [x0, y0, zBack],
        [x1, y1, zBack],
        [x1, y1, zFront],
        [x0, y0, zFront],
        goldDark,
        boneIdx,
        outHint,
      );
    }

    const backCol = rgbLinear(pal.goldDark, 0.82);
    const backTris = triangulatePolygon2D(outerLoop);
    for (const [i0, i1, i2] of backTris) {
      const p0 = outerLoop[i0]!;
      const p1 = outerLoop[i1]!;
      const p2 = outerLoop[i2]!;
      pushTri(
        surfaceBucket,
        [p0[0], p0[1], zBack],
        [p2[0], p2[1], zBack],
        [p1[0], p1[1], zBack],
        backCol,
        boneIdx,
        [0, 0, -1],
      );
    }
  }

  private buildBelfryAndPlinth(
    surfaceBucket: GeoBucket,
    cutEdgeBucket: GeoBucket,
    pal: BellSealPalette,
    sx: number,
    sy: number,
    sz: number,
  ): void {
    const boneIdx = 1; // seal_body

    const leftPillar: Vec2[] = [
      [-0.073, 0.122],
      [-0.056, 0.122],
      [-0.049, 0.224],
      [-0.066, 0.224],
    ];
    const rightPillar: Vec2[] = [
      [0.056, 0.122],
      [0.073, 0.122],
      [0.066, 0.224],
      [0.049, 0.224],
    ];
    extrudeClosedSolid2D(
      surfaceBucket,
      cutEdgeBucket,
      leftPillar,
      0.0037,
      0.0086,
      pal.pillarLight,
      pal.pillarShade,
      pal.cutEdge,
      boneIdx,
      sx,
      sy,
      sz,
    );
    extrudeClosedSolid2D(
      surfaceBucket,
      cutEdgeBucket,
      rightPillar,
      0.0037,
      0.0086,
      pal.pillarLight,
      pal.pillarShade,
      pal.cutEdge,
      boneIdx,
      sx,
      sy,
      sz,
    );

    const archCrossbeam: Vec2[] = [
      [0.0, 0.273],
      [-0.078, 0.23],
      [-0.072, 0.214],
      [0.0, 0.242],
      [0.072, 0.214],
      [0.078, 0.23],
    ];
    extrudeClosedSolid2D(
      surfaceBucket,
      cutEdgeBucket,
      archCrossbeam,
      0.0088,
      0.0134,
      pal.pillarLight,
      pal.pillarShade,
      pal.cutEdge,
      boneIdx,
      sx,
      sy,
      sz,
    );

    const backPlinth: Vec2[] = [
      [-0.088, 0.114],
      [0.0, 0.098],
      [0.088, 0.114],
      [0.058, 0.136],
      [0.0, 0.11],
      [-0.058, 0.136],
    ];
    extrudeClosedSolid2D(
      surfaceBucket,
      cutEdgeBucket,
      backPlinth,
      0.0088,
      0.0114,
      pal.plinthBack,
      pal.duskDeep,
      pal.cutEdge,
      boneIdx,
      sx,
      sy,
      sz,
    );

    const frontPlinth: Vec2[] = [
      [-0.08, 0.108],
      [0.0, 0.095],
      [0.08, 0.108],
      [0.054, 0.124],
      [0.02, 0.116],
      [0.0, 0.103],
      [-0.02, 0.116],
      [-0.054, 0.124],
    ];
    extrudeClosedSolid2D(
      surfaceBucket,
      cutEdgeBucket,
      frontPlinth,
      0.0116,
      0.0144,
      pal.plinthFront,
      pal.plinthBack,
      pal.cutEdge,
      boneIdx,
      sx,
      sy,
      sz,
    );
  }

  private buildBellAndClapper(
    surfaceBucket: GeoBucket,
    pal: BellSealPalette,
    sx: number,
    sy: number,
    sz: number,
  ): void {
    const boneIdx = 2; // bell_clapper_pivot
    const zCenter = 0.0122 * sz;

    const bellGoldBright = rgbLinear(pal.bellGold, 1.04);
    const bellGoldShade = rgbLinear(pal.goldDark, 0.96);
    const bronzeLit = rgbLinear(pal.bellBronzeLight, 1.02);
    const bronzeShade = rgbLinear(pal.bellBronzeShade, 0.98);
    const cavityCol = rgbLinear(pal.duskDeep, 0.8);

    const N = 6;
    const makeRing = (yVal: number, rxVal: number, rzVal: number): Vec3[] => {
      const pts: Vec3[] = [];
      for (let i = 0; i < N; i++) {
        const ang = (i * Math.PI * 2) / N;
        const x = Math.sin(ang) * rxVal * sx;
        const z = zCenter + Math.cos(ang) * rzVal * sz;
        pts.push([x, yVal * sy, z]);
      }
      return pts;
    };

    const topApex: Vec3 = [0, 0.223 * sy, zCenter];
    const rShoulder = makeRing(0.208, 0.029, 0.0052);
    const rWaistTop = makeRing(0.159, 0.038, 0.0062);
    const rMouth = makeRing(0.143, 0.043, 0.0068);
    const cavityApex: Vec3 = [0, 0.149 * sy, zCenter];

    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const midAng = ((i + 0.5) * Math.PI * 2) / N;
      const radialOut: Vec3 = [Math.sin(midAng), 0.15, Math.cos(midAng)];
      const isLeftLit = Math.sin(midAng) < 0;

      pushTri(
        surfaceBucket,
        topApex,
        rShoulder[next]!,
        rShoulder[i]!,
        isLeftLit ? bellGoldBright : bellGoldShade,
        boneIdx,
        [Math.sin(midAng), 0.45, Math.cos(midAng)],
      );
      pushQuad(
        surfaceBucket,
        rShoulder[i]!,
        rShoulder[next]!,
        rWaistTop[next]!,
        rWaistTop[i]!,
        isLeftLit ? bronzeLit : bronzeShade,
        boneIdx,
        radialOut,
      );
      pushQuad(
        surfaceBucket,
        rWaistTop[i]!,
        rWaistTop[next]!,
        rMouth[next]!,
        rMouth[i]!,
        isLeftLit ? bellGoldBright : bellGoldShade,
        boneIdx,
        radialOut,
      );
      pushTri(
        surfaceBucket,
        cavityApex,
        rMouth[i]!,
        rMouth[next]!,
        cavityCol,
        boneIdx,
        [0, -1, 0],
      );
    }

    const M = 4;
    const clapperTop: Vec3 = [0, 0.14 * sy, zCenter];
    const clapperBot: Vec3 = [0, 0.118 * sy, zCenter];
    const clapperEq: Vec3[] = [];
    for (let i = 0; i < M; i++) {
      const ang = (i * Math.PI * 2) / M + Math.PI / 4;
      clapperEq.push([
        Math.sin(ang) * 0.0108 * sx,
        0.127 * sy,
        zCenter + Math.cos(ang) * 0.0058 * sz,
      ]);
    }
    for (let i = 0; i < M; i++) {
      const next = (i + 1) % M;
      const midAng = ((i + 0.5) * Math.PI * 2) / M + Math.PI / 4;
      const col = Math.sin(midAng) < 0.15 ? bellGoldBright : bellGoldShade;
      pushTri(
        surfaceBucket,
        clapperTop,
        clapperEq[next]!,
        clapperEq[i]!,
        col,
        boneIdx,
        [Math.sin(midAng), 0.4, Math.cos(midAng)],
      );
      pushTri(
        surfaceBucket,
        clapperBot,
        clapperEq[i]!,
        clapperEq[next]!,
        col,
        boneIdx,
        [Math.sin(midAng), -0.4, Math.cos(midAng)],
      );
    }
  }

  private buildBackRelief(
    surfaceBucket: GeoBucket,
    cutEdgeBucket: GeoBucket,
    pal: BellSealPalette,
    sx: number,
    sy: number,
    sz: number,
  ): void {
    const boneIdx = 1; // seal_body
    const forkSpinePoly: Vec2[] = [
      [0.0, 0.018],
      [0.03, 0.172],
      [0.028, 0.238],
      [0.014, 0.236],
      [0.0, 0.174],
      [-0.014, 0.236],
      [-0.028, 0.238],
      [-0.03, 0.172],
    ];
    extrudeClosedSolid2D(
      surfaceBucket,
      cutEdgeBucket,
      forkSpinePoly,
      -0.019,
      -0.0082,
      pal.goldDark,
      pal.bellGold,
      pal.cutEdge,
      boneIdx,
      sx,
      sy,
      sz,
    );

    const leftWaveBar: Vec2[] = [
      [-0.066, 0.18],
      [-0.046, 0.172],
      [-0.052, 0.228],
    ];
    const rightWaveBar: Vec2[] = [
      [0.046, 0.172],
      [0.066, 0.18],
      [0.052, 0.228],
    ];
    extrudeClosedSolid2D(
      surfaceBucket,
      cutEdgeBucket,
      leftWaveBar,
      -0.0148,
      -0.0082,
      pal.plinthFront,
      pal.bellBronzeLight,
      pal.cutEdge,
      boneIdx,
      sx,
      sy,
      sz,
    );
    extrudeClosedSolid2D(
      surfaceBucket,
      cutEdgeBucket,
      rightWaveBar,
      -0.0148,
      -0.0082,
      pal.plinthFront,
      pal.bellBronzeLight,
      pal.cutEdge,
      boneIdx,
      sx,
      sy,
      sz,
    );
  }

  private computeMinWorldY(): number {
    this.root.updateMatrixWorld(true);
    let minY = Infinity;
    const v = new THREE.Vector3();
    for (const mesh of [this.surfaceMesh, this.cutEdgeMesh]) {
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        if (v.y < minY) minY = v.y;
      }
    }
    return Math.abs(minY) < 1e-9 ? 0 : minY;
  }

  public update(dtSec: number): void {
    if (this.disposed || !Number.isFinite(dtSec) || dtSec <= 0) return;
    this.elapsedSec += dtSec;
    if (!this.config.animation.enabled) return;
    const amp = this.config.animation.swingAmplitudeRad;
    const omega = Math.PI * 2 * this.config.animation.swingHz;
    const h = this.config.animation.harmonicRatio;
    const swing =
      (Math.sin(this.elapsedSec * omega) + h * Math.sin(this.elapsedSec * omega * 2.0)) /
      (1 + Math.abs(h));
    this.bones.bell_clapper_pivot.rotation.z = swing * amp;
    this.root.updateMatrixWorld(true);
  }

  public setSurfaceFeedback(feedback: Partial<SurfaceFeedbackState>): void {
    if (feedback.telegraph !== undefined) {
      this.uniforms.uTelegraph.value = clamp01(feedback.telegraph);
    }
    if (feedback.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = clamp01(feedback.hitFlash);
    }
  }

  public setTelegraph(value: number): void {
    this.uniforms.uTelegraph.value = clamp01(value);
  }

  public setHitFlash(value: number): void {
    this.uniforms.uHitFlash.value = clamp01(value);
  }

  public getSurfaceFeedback(): SurfaceFeedbackState {
    return {
      telegraph: this.uniforms.uTelegraph.value,
      hitFlash: this.uniforms.uHitFlash.value,
    };
  }

  public getSocket(name: BellSealSocketName): THREE.Object3D {
    return this.sockets[name];
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.surfaceMesh.geometry.dispose();
    this.cutEdgeMesh.geometry.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
    this.skeleton.dispose();
  }
}

export function createBellSealMesh(options?: DeepPartial<BellSealConfig>): BellSealMesh {
  return new BellSealMesh(options);
}

export const BELL_SEAL_ASSET_ID = 'A060' as const;
export const BELL_SEAL_SLUG = 'bell-seal' as const;
export const BELL_SEAL_BONES = ['root', 'seal_body', 'bell_clapper_pivot'] as const;
export const BELL_SEAL_SOCKETS = [
  'ground',
  'grip',
  'pedestalMount',
  'emblemCenter',
  'keyBitTip',
] as const;
