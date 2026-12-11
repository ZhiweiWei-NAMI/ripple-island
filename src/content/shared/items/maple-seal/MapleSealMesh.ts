import * as THREE from 'three';

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends ReadonlyArray<infer U>
    ? ReadonlyArray<DeepPartial<U>>
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

export interface SurfaceFeedbackState {
  telegraph: number;
  hitFlash: number;
}

export const MAPLE_SEAL_BONES = ['root', 'seal_body', 'twin_fox_emblem'] as const;
export type MapleSealBoneName = (typeof MAPLE_SEAL_BONES)[number];

export const MAPLE_SEAL_SOCKETS = [
  'ground',
  'grip',
  'pedestalMount',
  'emblemCenter',
  'keyBitTip',
] as const;
export type MapleSealSocketName = (typeof MAPLE_SEAL_SOCKETS)[number];

export interface MapleSealPalette {
  goldBright: string;
  goldMain: string;
  goldShade: string;
  goldBronzeWall: string;
  cutEdge: string;
  cutEdgeShade: string;
  crimsonBright: string;
  crimsonMain: string;
  crimsonDeep: string;
  foxLight: string;
  foxMid: string;
  foxShade: string;
  foxInnerEar: string;
  foxEye: string;
  smallMapleLight: string;
  smallMapleMain: string;
  smallMapleShade: string;
}

export interface MapleSealDimensions {
  height: number;
  widthScale: number;
  thicknessScale: number;
  idlePulseAmp: number;
  idlePulseHz: number;
}

export interface MapleSealConfig {
  palette: MapleSealPalette;
  dimensions: MapleSealDimensions;
}

export const DEFAULT_MAPLE_SEAL_CONFIG: MapleSealConfig = {
  palette: {
    goldBright: '#E7C574',
    goldMain: '#D9B15F',
    goldShade: '#B58B3D',
    goldBronzeWall: '#9A732C',
    cutEdge: '#FAF6EE',
    cutEdgeShade: '#E9DFCC',
    crimsonBright: '#C85543',
    crimsonMain: '#A34035',
    crimsonDeep: '#882E25',
    foxLight: '#FAF2E1',
    foxMid: '#F2E4CA',
    foxShade: '#E6D6BC',
    foxInnerEar: '#DFC3A1',
    foxEye: '#8C342A',
    smallMapleLight: '#EE7F5A',
    smallMapleMain: '#DF6848',
    smallMapleShade: '#C44B32',
  },
  dimensions: {
    height: 0.3,
    widthScale: 1.0,
    thicknessScale: 1.0,
    idlePulseAmp: 0.012,
    idlePulseHz: 0.55,
  },
};

type Pt2 = readonly [number, number];
type Vec3 = readonly [number, number, number];

interface GeometryStream {
  pos: number[];
  norm: number[];
  col: number[];
  skinIdx: number[];
  skinWgt: number[];
}

function createStream(): GeometryStream {
  return { pos: [], norm: [], col: [], skinIdx: [], skinWgt: [] };
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mergeConfig(
  base: MapleSealConfig,
  override?: DeepPartial<MapleSealConfig>,
): MapleSealConfig {
  if (!override) {
    return {
      palette: { ...base.palette },
      dimensions: { ...base.dimensions },
    };
  }
  return {
    palette: {
      ...base.palette,
      ...(override.palette ?? {}),
    },
    dimensions: {
      ...base.dimensions,
      ...(override.dimensions ?? {}),
    },
  };
}

function signedArea2D(loop: readonly Pt2[]): number {
  let acc = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    acc += a[0] * b[1] - b[0] * a[1];
  }
  return acc * 0.5;
}

function ensureCCW(loop: readonly Pt2[]): Pt2[] {
  return signedArea2D(loop) >= 0 ? [...loop] : [...loop].reverse();
}

function ensureCW(loop: readonly Pt2[]): Pt2[] {
  return signedArea2D(loop) <= 0 ? [...loop] : [...loop].reverse();
}

function insetLoop(loop: readonly Pt2[], inset: number): Pt2[] {
  const ccwLoop = ensureCCW(loop);
  const n = ccwLoop.length;
  return ccwLoop.map((curr, i): Pt2 => {
    const prev = ccwLoop[(i + n - 1) % n];
    const next = ccwLoop[(i + 1) % n];
    const d0x = curr[0] - prev[0];
    const d0y = curr[1] - prev[1];
    const l0 = Math.hypot(d0x, d0y) || 1;
    const d1x = next[0] - curr[0];
    const d1y = next[1] - curr[1];
    const l1 = Math.hypot(d1x, d1y) || 1;
    let bx = -d0y / l0 - d1y / l1;
    let by = d0x / l0 + d1x / l1;
    const bl = Math.hypot(bx, by) || 1;
    bx /= bl;
    by /= bl;
    return [curr[0] + bx * inset, curr[1] + by * inset];
  });
}

class LayeredPaperBuilder {
  public readonly surface = createStream();
  public readonly cutEdge = createStream();
  private readonly colorScratch = new THREE.Color();
  private readonly sx: number;
  private readonly sy: number;
  private readonly sz: number;

  constructor(dims: MapleSealDimensions) {
    this.sy = dims.height / 0.3;
    this.sx = dims.widthScale * this.sy;
    this.sz = dims.thicknessScale;
  }

  private scalePt(p: Vec3): Vec3 {
    return [p[0] * this.sx, p[1] * this.sy, p[2] * this.sz];
  }

  public addTri(
    target: GeometryStream,
    aRaw: Vec3,
    bRaw: Vec3,
    cRaw: Vec3,
    outwardHint: Vec3,
    hex: string,
    boneIndex: number,
    gain = 1.0,
  ): void {
    const a = this.scalePt(aRaw);
    let b = this.scalePt(bRaw);
    let c = this.scalePt(cRaw);

    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];

    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len <= 1e-9) return;

    const dot = nx * outwardHint[0] + ny * outwardHint[1] + nz * outwardHint[2];
    if (dot < 0) {
      const tmp = b;
      b = c;
      c = tmp;
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }

    const inv = 1 / len;
    nx *= inv;
    ny *= inv;
    nz *= inv;

    this.colorScratch.set(hex);
    const r = Math.min(1, this.colorScratch.r * gain);
    const g = Math.min(1, this.colorScratch.g * gain);
    const bl = Math.min(1, this.colorScratch.b * gain);

    for (const v of [a, b, c]) {
      target.pos.push(v[0], v[1], v[2]);
      target.norm.push(nx, ny, nz);
      target.col.push(r, g, bl);
      target.skinIdx.push(boneIndex, 0, 0, 0);
      target.skinWgt.push(1, 0, 0, 0);
    }
  }

  public addQuad(
    target: GeometryStream,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d: Vec3,
    outwardHint: Vec3,
    hex: string,
    boneIndex: number,
    gain = 1.0,
  ): void {
    this.addTri(target, a, b, c, outwardHint, hex, boneIndex, gain);
    this.addTri(target, a, c, d, outwardHint, hex, boneIndex, gain);
  }

  public addCapPolygon(
    target: GeometryStream,
    loopRaw: readonly Pt2[],
    z: number,
    signZ: 1 | -1,
    colorFn: (triCentroidY: number, triCentroidX: number) => string,
    boneIndex: number,
  ): void {
    const loop = ensureCCW(loopRaw);
    const contour = loop.map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    for (const [i0, i1, i2] of tris) {
      const p0 = loop[i0];
      const p1 = loop[i1];
      const p2 = loop[i2];
      const cx = (p0[0] + p1[0] + p2[0]) / 3;
      const cy = (p0[1] + p1[1] + p2[1]) / 3;
      this.addTri(
        target,
        [p0[0], p0[1], z],
        [p1[0], p1[1], z],
        [p2[0], p2[1], z],
        [0, 0, signZ],
        colorFn(cy, cx),
        boneIndex,
      );
    }
  }

  public addRingCap(
    target: GeometryStream,
    outerRaw: readonly Pt2[],
    innerRaw: readonly Pt2[],
    zOuter: number,
    zInner: number,
    signZ: 1 | -1,
    colorFn: (cy: number, cx: number) => string,
    boneIndex: number,
  ): void {
    const outer = ensureCCW(outerRaw);
    const inner = ensureCW(innerRaw);
    const contour = outer.map(([x, y]) => new THREE.Vector2(x, y));
    const hole = inner.map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, [hole]);
    const allPts: Vec3[] = [
      ...outer.map(([x, y]): Vec3 => [x, y, zOuter]),
      ...inner.map(([x, y]): Vec3 => [x, y, zInner]),
    ];
    for (const [i0, i1, i2] of tris) {
      const a = allPts[i0];
      const b = allPts[i1];
      const c = allPts[i2];
      const cx = (a[0] + b[0] + c[0]) / 3;
      const cy = (a[1] + b[1] + c[1]) / 3;
      this.addTri(target, a, b, c, [0, 0, signZ], colorFn(cy, cx), boneIndex);
    }
  }

  public addLoopWall(
    target: GeometryStream,
    loopAtBackRaw: readonly Pt2[],
    loopAtFrontRaw: readonly Pt2[],
    zBack: number,
    zFront: number,
    isOuterWall: boolean,
    colorFn: (ny: number, nx: number) => string,
    boneIndex: number,
  ): void {
    const n = loopAtBackRaw.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const b0 = loopAtBackRaw[i];
      const b1 = loopAtBackRaw[j];
      const f1 = loopAtFrontRaw[j];
      const f0 = loopAtFrontRaw[i];
      const dx = f1[0] - f0[0];
      const dy = f1[1] - f0[1];
      const len = Math.hypot(dx, dy) || 1;
      const sign = isOuterWall ? 1 : -1;
      const nx = (sign * dy) / len;
      const ny = (-sign * dx) / len;
      const nz = isOuterWall ? 0.08 : 0.28;
      this.addQuad(
        target,
        [b0[0], b0[1], zBack],
        [b1[0], b1[1], zBack],
        [f1[0], f1[1], zFront],
        [f0[0], f0[1], zFront],
        [nx, ny, nz],
        colorFn(ny, nx),
        boneIndex,
      );
    }
  }

  public addFoldedDiamondLobe(
    surfaceTarget: GeometryStream,
    edgeTarget: GeometryStream,
    quadLoopRaw: readonly [Pt2, Pt2, Pt2, Pt2],
    zBase: number,
    zRim: number,
    ridgePt: Vec3,
    colors: readonly [string, string, string, string],
    edgeHex: string,
    boneIndex: number,
  ): void {
    const loop = ensureCCW(quadLoopRaw);
    for (const i of [1, 2]) {
      const p0 = loop[i];
      const p1 = loop[(i + 1) % 4];
      const dx = p1[0] - p0[0];
      const dy = p1[1] - p0[1];
      this.addQuad(
        edgeTarget,
        [p0[0], p0[1], zBase],
        [p1[0], p1[1], zBase],
        [p1[0], p1[1], zRim],
        [p0[0], p0[1], zRim],
        [dy, -dx, 0.25],
        edgeHex,
        boneIndex,
      );
    }
    for (let i = 0; i < 4; i++) {
      const p0 = loop[i];
      const p1 = loop[(i + 1) % 4];
      const z0 = i >= 1 && i <= 3 ? zRim : zBase;
      const z1 = i + 1 >= 1 && i + 1 <= 3 ? zRim : zBase;
      this.addTri(
        surfaceTarget,
        [p0[0], p0[1], z0],
        [p1[0], p1[1], z1],
        ridgePt,
        [0, 0, 1],
        colors[i],
        boneIndex,
      );
    }
  }

  public addTaperedBackRib(
    surfaceTarget: GeometryStream,
    pStart: Pt2,
    pEnd: Pt2,
    halfWidth: number,
    zBase: number,
    zApex: number,
    hexLit: string,
    hexShade: string,
    boneIndex: number,
  ): void {
    const dx = pEnd[0] - pStart[0];
    const dy = pEnd[1] - pStart[1];
    const len = Math.hypot(dx, dy) || 1;
    const px = (-dy / len) * halfWidth;
    const py = (dx / len) * halfWidth;

    const midX = (pStart[0] + pEnd[0]) * 0.5;
    const midY = (pStart[1] + pEnd[1]) * 0.5;
    const sTip: Vec3 = [pStart[0], pStart[1], zBase];
    const eTip: Vec3 = [pEnd[0], pEnd[1], zBase];
    const mL: Vec3 = [midX + px, midY + py, zBase];
    const mR: Vec3 = [midX - px, midY - py, zBase];
    const apex: Vec3 = [midX, midY, zApex];

    this.addTri(surfaceTarget, sTip, mL, apex, [px, py, -1], hexLit, boneIndex);
    this.addTri(surfaceTarget, mL, eTip, apex, [px, py, -1], hexLit, boneIndex, 0.96);
    this.addTri(surfaceTarget, eTip, mR, apex, [-px, -py, -1], hexShade, boneIndex);
    this.addTri(surfaceTarget, mR, sTip, apex, [-px, -py, -1], hexShade, boneIndex, 0.94);
  }

  public toGeometry(stream: GeometryStream): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(stream.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(stream.norm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(stream.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(stream.skinIdx, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(stream.skinWgt, 4));
    g.deleteAttribute('uv');
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

function configurePaperFeedbackMaterial(
  material: THREE.MeshStandardMaterial,
  cacheKey: string,
  uniforms: { uTelegraph: { value: number }; uHitFlash: { value: number } },
): THREE.MeshStandardMaterial {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.fragmentShader =
      'uniform float uTelegraph;\nuniform float uHitFlash;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        [
          'if (uTelegraph > 0.0001) {',
          '  float rim = 1.0 - abs(dot(normalize(normal), vec3(0.0, 0.0, 1.0)));',
          '  float tele = clamp(uTelegraph, 0.0, 1.0);',
          '  vec3 teleCol = vec3(1.0, 0.44, 0.11) * (0.68 + 0.52 * rim);',
          '  outgoingLight = mix(outgoingLight, teleCol, tele * (0.36 + 0.44 * rim));',
          '}',
          'if (uHitFlash > 0.0001) {',
          '  float hf = clamp(uHitFlash, 0.0, 1.0);',
          '  outgoingLight = mix(outgoingLight, vec3(0.99, 0.975, 0.935), hf * 0.88);',
          '}',
          '#include <opaque_fragment>',
        ].join('\n'),
      );
  };
  return material;
}

function buildMapleSealGeometries(config: MapleSealConfig): {
  surfaceGeometry: THREE.BufferGeometry;
  cutEdgeGeometry: THREE.BufferGeometry;
} {
  const builder = new LayeredPaperBuilder(config.dimensions);
  const pal = config.palette;

  const BONE_BODY = 1;
  const BONE_EMBLEM = 2;

  // 1. 5-pointed maple leaf key outer silhouette + bottom right-side double-tooth F key bits (minY = 0.000, maxY = 0.300)
  const outerLoop: Pt2[] = ensureCCW([
    [-0.011, 0.0],
    [0.009, 0.0],
    [0.017, 0.008],
    [0.017, 0.022],
    [0.036, 0.022],
    [0.036, 0.034],
    [0.017, 0.034],
    [0.017, 0.045],
    [0.044, 0.045],
    [0.044, 0.058],
    [0.017, 0.058],
    [0.017, 0.075],
    [0.068, 0.088],
    [0.106, 0.132],
    [0.089, 0.155],
    [0.101, 0.177],
    [0.097, 0.236],
    [0.039, 0.227],
    [0.029, 0.268],
    [0.0, 0.3],
    [-0.029, 0.268],
    [-0.039, 0.227],
    [-0.097, 0.236],
    [-0.101, 0.177],
    [-0.089, 0.155],
    [-0.106, 0.132],
    [-0.068, 0.088],
    [-0.019, 0.075],
    [-0.019, 0.008],
  ]);

  // 2. Inner maple & stem-channel aperture loop
  const innerRimLoop: Pt2[] = ensureCCW([
    [-0.007, 0.018],
    [0.005, 0.018],
    [0.005, 0.089],
    [0.057, 0.1],
    [0.088, 0.133],
    [0.073, 0.154],
    [0.085, 0.175],
    [0.082, 0.219],
    [0.031, 0.211],
    [0.019, 0.258],
    [0.0, 0.279],
    [-0.019, 0.258],
    [-0.031, 0.211],
    [-0.082, 0.219],
    [-0.085, 0.175],
    [-0.073, 0.154],
    [-0.088, 0.133],
    [-0.057, 0.1],
    [-0.007, 0.089],
  ]);
  const innerFloorLoop = insetLoop(innerRimLoop, 0.0026);

  // Back (-Z) antique gold cap (z = -0.0110)
  builder.addCapPolygon(
    builder.surface,
    outerLoop,
    -0.011,
    -1,
    (cy, cx) => (cy > 0.17 && cx < 0 ? pal.goldMain : pal.goldShade),
    BONE_BODY,
  );

  // Outer perimeter side wall in dark bronze antique gold (#B58B3D / #9A732C) on surfaceMaterial
  builder.addLoopWall(
    builder.surface,
    outerLoop,
    outerLoop,
    -0.011,
    0.0112,
    true,
    (ny, nx) => (ny >= 0.15 || nx <= -0.35 ? pal.goldShade : pal.goldBronzeWall),
    BONE_BODY,
  );

  // Front beveled antique gold frame ring
  builder.addRingCap(
    builder.surface,
    outerLoop,
    innerRimLoop,
    0.0112,
    0.0122,
    1,
    (cy, cx) => {
      if (cy > 0.21 || (cy > 0.13 && cx < -0.025)) return pal.goldBright;
      if (cy < 0.09 || cx > 0.03) return pal.goldShade;
      return pal.goldMain;
    },
    BONE_BODY,
  );

  // Inner recessed window cutout wall in warm paper-white (#FAF6EE) on cutEdgeMaterial
  builder.addLoopWall(
    builder.cutEdge,
    innerFloorLoop,
    innerRimLoop,
    0.0024,
    0.0122,
    false,
    (ny) => (ny <= 0.25 ? pal.cutEdge : pal.cutEdgeShade),
    BONE_BODY,
  );

  // Recessed crimson-brick maple base floor (z = +0.0024) with left/right fold shading
  builder.addCapPolygon(
    builder.surface,
    innerFloorLoop,
    0.0024,
    1,
    (_cy, cx) => (cx <= 0 ? pal.crimsonMain : pal.crimsonDeep),
    BONE_BODY,
  );

  // Central origami top maple diamond fold inside the upper maple lobe
  const topDiamondTop: Vec3 = [0.0, 0.273, 0.0042];
  const topDiamondMid: Vec3 = [0.0, 0.228, 0.0052];
  const topDiamondBot: Vec3 = [0.0, 0.194, 0.0038];
  const topDiamondL: Vec3 = [-0.028, 0.216, 0.0027];
  const topDiamondR: Vec3 = [0.028, 0.216, 0.0027];
  builder.addTri(
    builder.surface,
    topDiamondTop,
    topDiamondL,
    topDiamondMid,
    [-0.15, 0.05, 1],
    pal.crimsonBright,
    BONE_BODY,
  );
  builder.addTri(
    builder.surface,
    topDiamondMid,
    topDiamondL,
    topDiamondBot,
    [-0.15, -0.1, 1],
    pal.crimsonBright,
    BONE_BODY,
    0.94,
  );
  builder.addTri(
    builder.surface,
    topDiamondTop,
    topDiamondMid,
    topDiamondR,
    [0.15, 0.05, 1],
    pal.crimsonMain,
    BONE_BODY,
  );
  builder.addTri(
    builder.surface,
    topDiamondMid,
    topDiamondBot,
    topDiamondR,
    [0.15, -0.1, 1],
    pal.crimsonDeep,
    BONE_BODY,
  );

  // 3. Twin Back-to-Back Symmetric Origami Cream-White Fox Heads (refined 13-pt profile + slender almond slit eye)
  const buildFox = (dir: -1 | 1): void => {
    const foxLoop: Pt2[] = ensureCCW([
      [dir * 0.023, 0.098],
      [dir * 0.005, 0.098],
      [dir * 0.0018, 0.138],
      [dir * 0.018, 0.181],
      [dir * 0.028, 0.207],
      [dir * 0.037, 0.186],
      [dir * 0.046, 0.199],
      [dir * 0.051, 0.18],
      [dir * 0.059, 0.171],
      [dir * 0.074, 0.163],
      [dir * 0.068, 0.155],
      [dir * 0.048, 0.149],
      [dir * 0.032, 0.133],
    ]);

    builder.addLoopWall(
      builder.cutEdge,
      foxLoop,
      foxLoop,
      0.0053,
      0.0132,
      true,
      (ny) => (ny >= -0.1 ? pal.cutEdge : pal.cutEdgeShade),
      BONE_EMBLEM,
    );

    builder.addCapPolygon(
      builder.surface,
      foxLoop,
      0.0132,
      1,
      (cy, cx) => {
        if (cy > 0.166) return dir === -1 ? pal.foxLight : pal.foxMid;
        if (Math.abs(cx) > 0.046) return pal.foxLight;
        return dir === -1 ? pal.foxMid : pal.foxShade;
      },
      BONE_EMBLEM,
    );

    // Tall inner ear & front ear subtle recessed origami triangles (z = +0.0135)
    builder.addTri(
      builder.surface,
      [dir * 0.022, 0.184, 0.0135],
      [dir * 0.028, 0.201, 0.0135],
      [dir * 0.034, 0.185, 0.0135],
      [0, 0, 1],
      pal.foxInnerEar,
      BONE_EMBLEM,
    );

    // Slender upturned almond-slit fox eye (delicate 2.6mm crescent, never a bulky diamond)
    builder.addQuad(
      builder.surface,
      [dir * 0.054, 0.1612, 0.0136],
      [dir * 0.045, 0.1646, 0.0136],
      [dir * 0.037, 0.1636, 0.0136],
      [dir * 0.046, 0.1612, 0.0136],
      [0, 0, 1],
      pal.foxEye,
      BONE_EMBLEM,
    );
  };

  buildFox(-1);
  buildFox(1);

  // 4. Foreground Bright Orange-Red 3-Pointed Small Maple Leaf Emblem (z = +0.0139 .. +0.0190)
  builder.addFoldedDiamondLobe(
    builder.surface,
    builder.cutEdge,
    [
      [-0.003, 0.09],
      [-0.026, 0.123],
      [-0.064, 0.136],
      [-0.044, 0.101],
    ],
    0.0139,
    0.0152,
    [-0.033, 0.114, 0.0168],
    [pal.smallMapleLight, pal.smallMapleLight, pal.smallMapleMain, pal.smallMapleMain],
    pal.cutEdge,
    BONE_EMBLEM,
  );

  builder.addFoldedDiamondLobe(
    builder.surface,
    builder.cutEdge,
    [
      [0.003, 0.09],
      [0.044, 0.101],
      [0.064, 0.136],
      [0.026, 0.123],
    ],
    0.0139,
    0.0152,
    [0.033, 0.114, 0.0168],
    [pal.smallMapleShade, pal.smallMapleShade, pal.smallMapleMain, pal.smallMapleLight],
    pal.cutEdge,
    BONE_EMBLEM,
  );

  builder.addFoldedDiamondLobe(
    builder.surface,
    builder.cutEdge,
    [
      [0.0, 0.085],
      [0.019, 0.119],
      [0.0, 0.155],
      [-0.019, 0.119],
    ],
    0.0169,
    0.0178,
    [0.0, 0.12, 0.019],
    [pal.smallMapleShade, pal.smallMapleShade, pal.smallMapleLight, pal.smallMapleMain],
    pal.cutEdge,
    BONE_EMBLEM,
  );

  // 5. Back (-Z) Raised Antique-Gold Key Spine & Branching Maple-Vein Relief (z = -0.0110 .. -0.0190)
  builder.addTaperedBackRib(
    builder.surface,
    [-0.001, 0.016],
    [-0.001, 0.276],
    0.011,
    -0.011,
    -0.019,
    pal.goldBright,
    pal.goldShade,
    BONE_BODY,
  );
  builder.addTaperedBackRib(
    builder.surface,
    [-0.006, 0.154],
    [-0.078, 0.218],
    0.007,
    -0.011,
    -0.0162,
    pal.goldMain,
    pal.goldShade,
    BONE_BODY,
  );
  builder.addTaperedBackRib(
    builder.surface,
    [0.004, 0.154],
    [0.078, 0.218],
    0.007,
    -0.011,
    -0.0162,
    pal.goldBright,
    pal.goldShade,
    BONE_BODY,
  );
  builder.addTaperedBackRib(
    builder.surface,
    [-0.006, 0.116],
    [-0.084, 0.136],
    0.0064,
    -0.011,
    -0.0156,
    pal.goldMain,
    pal.goldShade,
    BONE_BODY,
  );
  builder.addTaperedBackRib(
    builder.surface,
    [0.004, 0.116],
    [0.084, 0.136],
    0.0064,
    -0.011,
    -0.0156,
    pal.goldBright,
    pal.goldShade,
    BONE_BODY,
  );

  return {
    surfaceGeometry: builder.toGeometry(builder.surface),
    cutEdgeGeometry: builder.toGeometry(builder.cutEdge),
  };
}

export class MapleSealMesh extends THREE.Group {
  public readonly root: THREE.Group;
  public readonly config: MapleSealConfig;
  public readonly bones: Readonly<Record<MapleSealBoneName, THREE.Bone>>;
  public readonly sockets: Readonly<Record<MapleSealSocketName, THREE.Object3D>>;
  public readonly skeleton: THREE.Skeleton;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly surfaceMesh: THREE.SkinnedMesh;
  public readonly cutEdgeMesh: THREE.SkinnedMesh;

  private readonly feedbackUniforms = {
    uTelegraph: { value: 0 },
    uHitFlash: { value: 0 },
  };
  private elapsedSec = 0;
  private isDisposed = false;

  constructor(options?: DeepPartial<MapleSealConfig>) {
    super();
    this.name = 'maple-seal';
    this.position.set(0, 0, 0);
    this.root = this;
    this.config = mergeConfig(DEFAULT_MAPLE_SEAL_CONFIG, options);

    const sy = this.config.dimensions.height / 0.3;
    const sx = this.config.dimensions.widthScale * sy;
    const sz = this.config.dimensions.thicknessScale;

    const rootBone = new THREE.Bone();
    rootBone.name = 'root';
    rootBone.position.set(0, 0, 0);

    const sealBodyBone = new THREE.Bone();
    sealBodyBone.name = 'seal_body';
    sealBodyBone.position.set(0, 0.15 * sy, 0);
    rootBone.add(sealBodyBone);

    const twinFoxBone = new THREE.Bone();
    twinFoxBone.name = 'twin_fox_emblem';
    twinFoxBone.position.set(0, 0.008 * sy, 0.009 * sz);
    sealBodyBone.add(twinFoxBone);

    this.add(rootBone);
    this.bones = Object.freeze({
      root: rootBone,
      seal_body: sealBodyBone,
      twin_fox_emblem: twinFoxBone,
    });

    const makeSocket = (
      name: MapleSealSocketName,
      parent: THREE.Object3D,
      localPos: Vec3,
    ): THREE.Object3D => {
      const s = new THREE.Object3D();
      s.name = name;
      s.position.set(localPos[0], localPos[1], localPos[2]);
      parent.add(s);
      return s;
    };

    this.sockets = Object.freeze({
      ground: makeSocket('ground', rootBone, [0, 0, 0]),
      grip: makeSocket('grip', sealBodyBone, [-0.001 * sx, -0.098 * sy, 0]),
      pedestalMount: makeSocket('pedestalMount', sealBodyBone, [-0.001 * sx, -0.136 * sy, 0]),
      emblemCenter: makeSocket('emblemCenter', twinFoxBone, [0, 0.004 * sy, 0.008 * sz]),
      keyBitTip: makeSocket('keyBitTip', sealBodyBone, [0.044 * sx, -0.099 * sy, 0]),
    });

    this.skeleton = new THREE.Skeleton([rootBone, sealBodyBone, twinFoxBone]);

    this.surfaceMaterial = configurePaperFeedbackMaterial(
      new THREE.MeshStandardMaterial({
        name: 'maple-seal.surface',
        vertexColors: true,
        flatShading: true,
        roughness: 0.86,
        metalness: 0.08,
        side: THREE.FrontSide,
      }),
      'ripple-item-paper-surface-v1',
      this.feedbackUniforms,
    );

    this.cutEdgeMaterial = configurePaperFeedbackMaterial(
      new THREE.MeshStandardMaterial({
        name: 'maple-seal.cut-edge',
        vertexColors: true,
        flatShading: true,
        roughness: 0.95,
        metalness: 0.0,
        side: THREE.FrontSide,
      }),
      'ripple-item-paper-cutedge-v1',
      this.feedbackUniforms,
    );

    const { surfaceGeometry, cutEdgeGeometry } = buildMapleSealGeometries(this.config);

    this.surfaceMesh = new THREE.SkinnedMesh(surfaceGeometry, this.surfaceMaterial);
    this.surfaceMesh.name = 'maple-seal.surface-mesh';
    this.surfaceMesh.castShadow = true;
    this.surfaceMesh.receiveShadow = true;
    this.surfaceMesh.frustumCulled = false;

    this.cutEdgeMesh = new THREE.SkinnedMesh(cutEdgeGeometry, this.cutEdgeMaterial);
    this.cutEdgeMesh.name = 'maple-seal.cut-edge-mesh';
    this.cutEdgeMesh.castShadow = true;
    this.cutEdgeMesh.receiveShadow = true;
    this.cutEdgeMesh.frustumCulled = false;

    this.add(this.surfaceMesh, this.cutEdgeMesh);
    this.updateMatrixWorld(true);
    this.surfaceMesh.bind(this.skeleton);
    this.cutEdgeMesh.bind(this.skeleton);
  }

  public update(dtSec: number): void {
    if (this.isDisposed || !Number.isFinite(dtSec) || dtSec <= 0) return;
    this.elapsedSec += dtSec;
    const { idlePulseAmp, idlePulseHz } = this.config.dimensions;
    const phase = this.elapsedSec * Math.PI * 2 * idlePulseHz;
    this.bones.twin_fox_emblem.rotation.y = Math.sin(phase) * idlePulseAmp;
    this.position.set(0, 0, 0);
  }

  public setTelegraph(value: number): void {
    this.feedbackUniforms.uTelegraph.value = clamp01(value);
  }

  public setHitFlash(value: number): void {
    this.feedbackUniforms.uHitFlash.value = clamp01(value);
  }

  public setSurfaceFeedback(feedback: Partial<SurfaceFeedbackState>): void {
    if (feedback.telegraph !== undefined) {
      this.setTelegraph(feedback.telegraph);
    }
    if (feedback.hitFlash !== undefined) {
      this.setHitFlash(feedback.hitFlash);
    }
  }

  public getSurfaceFeedback(): SurfaceFeedbackState {
    return {
      telegraph: this.feedbackUniforms.uTelegraph.value,
      hitFlash: this.feedbackUniforms.uHitFlash.value,
    };
  }

  public getTriangleCount(): number {
    const sCount = this.surfaceMesh.geometry.getAttribute('position')?.count ?? 0;
    const cCount = this.cutEdgeMesh.geometry.getAttribute('position')?.count ?? 0;
    return (sCount + cCount) / 3;
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.surfaceMesh.geometry.dispose();
    this.cutEdgeMesh.geometry.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
    this.skeleton.dispose();
  }
}

export function createMapleSealMesh(options?: DeepPartial<MapleSealConfig>): MapleSealMesh {
  return new MapleSealMesh(options);
}
