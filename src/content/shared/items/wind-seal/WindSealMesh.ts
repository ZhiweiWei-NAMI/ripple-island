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

export const WIND_SEAL_BONES = ['root', 'seal_body', 'beam_pivot'] as const;
export type WindSealBoneName = (typeof WIND_SEAL_BONES)[number];

export const WIND_SEAL_SOCKETS = [
  'ground',
  'grip',
  'pedestalMount',
  'lanternBeacon',
  'keyBitTip',
] as const;
export type WindSealSocketName = (typeof WIND_SEAL_SOCKETS)[number];

export interface WindSealPalette {
  goldBright: string;
  goldMain: string;
  goldShade: string;
  goldBronzeWall: string;
  cutEdge: string;
  cutEdgeShade: string;
  skyUpper: string;
  skyLower: string;
  waveTealLight: string;
  waveTealDeep: string;
  waveFoam: string;
  towerWhite: string;
  towerWhiteShade: string;
  towerRed: string;
  towerRedShade: string;
  doorWood: string;
  lanternBright: string;
  lanternGold: string;
  beamLight: string;
  beamGold: string;
  finialAmber: string;
}

export interface WindSealDimensions {
  height: number;
  widthScale: number;
  thicknessScale: number;
  beamSwayRad: number;
  beamSwayHz: number;
}

export interface WindSealConfig {
  palette: WindSealPalette;
  dimensions: WindSealDimensions;
}

export const DEFAULT_WIND_SEAL_CONFIG: WindSealConfig = {
  palette: {
    goldBright: '#E8C675',
    goldMain: '#D9B15F',
    goldShade: '#B58B3D',
    goldBronzeWall: '#9A732C',
    cutEdge: '#FAF6EE',
    cutEdgeShade: '#E9DFCC',
    skyUpper: '#467385',
    skyLower: '#355968',
    waveTealLight: '#6BA0AE',
    waveTealDeep: '#4B7E8C',
    waveFoam: '#DCE7E2',
    towerWhite: '#FAF2E4',
    towerWhiteShade: '#E2D2B8',
    towerRed: '#C85A48',
    towerRedShade: '#A44030',
    doorWood: '#9B6B42',
    lanternBright: '#FFE37E',
    lanternGold: '#F5B841',
    beamLight: '#F4CF7B',
    beamGold: '#E8BE6B',
    finialAmber: '#E29A45',
  },
  dimensions: {
    height: 0.3,
    widthScale: 1.0,
    thicknessScale: 1.0,
    beamSwayRad: 0.052,
    beamSwayHz: 0.48,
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
  base: WindSealConfig,
  override?: DeepPartial<WindSealConfig>,
): WindSealConfig {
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

  constructor(dims: WindSealDimensions) {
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
    colorFn: (cy: number, cx: number) => string,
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

function buildWindSealGeometries(config: WindSealConfig): {
  surfaceGeometry: THREE.BufferGeometry;
  cutEdgeGeometry: THREE.BufferGeometry;
} {
  const builder = new LayeredPaperBuilder(config.dimensions);
  const pal = config.palette;

  const BONE_BODY = 1;
  const BONE_BEAM = 2;

  // 1. Quatrefoil cloud-arch antique gold key frame + bottom right-side double-tooth F key bits (minY = 0.000, maxY = 0.300)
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
    [0.017, 0.077],
    [0.048, 0.081],
    [0.088, 0.116],
    [0.106, 0.156],
    [0.103, 0.194],
    [0.082, 0.224],
    [0.055, 0.238],
    [0.045, 0.274],
    [0.024, 0.294],
    [0.0, 0.3],
    [-0.024, 0.294],
    [-0.045, 0.274],
    [-0.055, 0.238],
    [-0.082, 0.224],
    [-0.103, 0.194],
    [-0.106, 0.156],
    [-0.088, 0.116],
    [-0.048, 0.081],
    [-0.019, 0.077],
    [-0.019, 0.008],
  ]);

  // 2. Quatrefoil cloud-arch inner aperture + key-stem recessed blue channel
  const innerRimLoop: Pt2[] = ensureCCW([
    [-0.007, 0.018],
    [0.005, 0.018],
    [0.005, 0.091],
    [0.042, 0.095],
    [0.076, 0.126],
    [0.091, 0.158],
    [0.088, 0.192],
    [0.046, 0.227],
    [0.034, 0.266],
    [0.0, 0.284],
    [-0.034, 0.266],
    [-0.046, 0.227],
    [-0.088, 0.192],
    [-0.091, 0.158],
    [-0.076, 0.126],
    [-0.042, 0.095],
    [-0.007, 0.091],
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

  // Recessed dusk-sea slate-blue sky base plate (z = +0.0024)
  builder.addCapPolygon(
    builder.surface,
    innerFloorLoop,
    0.0024,
    1,
    (cy) => (cy >= 0.15 ? pal.skyUpper : pal.skyLower),
    BONE_BODY,
  );

  // 3. Symmetric Left & Right Fan-Shaped Warm-Gold Light Beams (bound to beam_pivot, z = +0.0046 .. +0.0074)
  const buildFanBeam = (dir: -1 | 1): void => {
    const innerTop: Vec3 = [dir * 0.016, 0.231, 0.0048];
    const innerMid: Vec3 = [dir * 0.016, 0.224, 0.0074];
    const innerBot: Vec3 = [dir * 0.016, 0.217, 0.0048];
    const outerTop: Vec3 = [dir * 0.076, 0.206, 0.0048];
    const outerMid: Vec3 = [dir * 0.081, 0.186, 0.0068];
    const outerBot: Vec3 = [dir * 0.077, 0.166, 0.0048];

    builder.addQuad(
      builder.surface,
      innerMid,
      outerMid,
      outerTop,
      innerTop,
      [0, 0.25, 1],
      pal.beamLight,
      BONE_BEAM,
    );
    builder.addQuad(
      builder.surface,
      innerBot,
      outerBot,
      outerMid,
      innerMid,
      [0, -0.25, 1],
      pal.beamGold,
      BONE_BEAM,
    );
    builder.addTri(
      builder.cutEdge,
      outerTop,
      outerMid,
      [dir * 0.078, 0.186, 0.0046],
      [dir, 0.2, 0.4],
      pal.cutEdge,
      BONE_BEAM,
    );
    builder.addTri(
      builder.cutEdge,
      outerMid,
      outerBot,
      [dir * 0.078, 0.186, 0.0046],
      [dir, -0.2, 0.4],
      pal.cutEdgeShade,
      BONE_BEAM,
    );
  };
  buildFanBeam(-1);
  buildFanBeam(1);

  // 4. Mid-ground Left & Right Swelling Sea Waves + Warm-White Foam Crests
  const buildFlankWave = (dir: -1 | 1): void => {
    const bodyLoop: Pt2[] = ensureCCW([
      [dir * 0.025, 0.122],
      [dir * 0.081, 0.128],
      [dir * 0.084, 0.149],
      [dir * 0.056, 0.163],
      [dir * 0.027, 0.146],
    ]);
    builder.addCapPolygon(
      builder.surface,
      bodyLoop,
      0.0082,
      1,
      () => (dir === -1 ? pal.waveTealLight : pal.waveTealDeep),
      BONE_BODY,
    );

    const crestLoop: Pt2[] = ensureCCW([
      [dir * 0.027, 0.142],
      [dir * 0.056, 0.157],
      [dir * 0.083, 0.144],
      [dir * 0.084, 0.151],
      [dir * 0.056, 0.165],
      [dir * 0.026, 0.148],
    ]);
    builder.addCapPolygon(builder.surface, crestLoop, 0.0092, 1, () => pal.waveFoam, BONE_BODY);
    builder.addQuad(
      builder.cutEdge,
      [dir * 0.026, 0.148, 0.0082],
      [dir * 0.056, 0.165, 0.0082],
      [dir * 0.056, 0.165, 0.0094],
      [dir * 0.026, 0.148, 0.0094],
      [-dir * 0.3, 1, 0.3],
      pal.cutEdge,
      BONE_BODY,
    );
    builder.addQuad(
      builder.cutEdge,
      [dir * 0.056, 0.165, 0.0082],
      [dir * 0.084, 0.151, 0.0082],
      [dir * 0.084, 0.151, 0.0094],
      [dir * 0.056, 0.165, 0.0094],
      [dir * 0.3, 1, 0.3],
      pal.cutEdge,
      BONE_BODY,
    );
  };
  buildFlankWave(-1);
  buildFlankWave(1);

  // 5. 3D Tapered Faceted Origami Echo Lighthouse
  const addFrustumBand = (
    y0: number,
    y1: number,
    w0: number,
    w1: number,
    zSide: number,
    zFront: number,
    colLeft: string,
    colCenter: string,
    colRight: string,
  ): void => {
    const f0 = w0 * 0.48;
    const f1 = w1 * 0.48;
    builder.addQuad(
      builder.surface,
      [-w0, y0, zSide],
      [-f0, y0, zFront],
      [-f1, y1, zFront],
      [-w1, y1, zSide],
      [-0.7, 0.08, 0.7],
      colLeft,
      BONE_BODY,
    );
    builder.addQuad(
      builder.surface,
      [-f0, y0, zFront],
      [f0, y0, zFront],
      [f1, y1, zFront],
      [-f1, y1, zFront],
      [0, 0.08, 1],
      colCenter,
      BONE_BODY,
    );
    builder.addQuad(
      builder.surface,
      [f0, y0, zFront],
      [w0, y0, zSide],
      [w1, y1, zSide],
      [f1, y1, zFront],
      [0.7, 0.08, 0.7],
      colRight,
      BONE_BODY,
    );
  };

  addFrustumBand(
    0.11,
    0.158,
    0.032,
    0.0265,
    0.0086,
    0.0152,
    pal.towerWhite,
    pal.towerWhite,
    pal.towerWhiteShade,
  );
  addFrustumBand(
    0.158,
    0.184,
    0.0265,
    0.0235,
    0.0086,
    0.015,
    pal.towerRed,
    pal.towerRed,
    pal.towerRedShade,
  );
  addFrustumBand(
    0.184,
    0.203,
    0.0235,
    0.0212,
    0.0086,
    0.0148,
    pal.towerWhite,
    pal.towerWhite,
    pal.towerWhiteShade,
  );

  // Small arched doorway at base of lighthouse
  const doorLoop: Pt2[] = ensureCCW([
    [-0.001, 0.117],
    [0.012, 0.117],
    [0.012, 0.139],
    [0.0055, 0.145],
    [-0.001, 0.139],
  ]);
  builder.addCapPolygon(builder.surface, doorLoop, 0.0158, 1, () => pal.doorWood, BONE_BODY);
  builder.addLoopWall(
    builder.cutEdge,
    doorLoop,
    doorLoop,
    0.0151,
    0.0159,
    true,
    () => pal.cutEdge,
    BONE_BODY,
  );

  // Projecting brick-red gallery collar / balcony
  addFrustumBand(
    0.203,
    0.214,
    0.0265,
    0.0272,
    0.0088,
    0.0165,
    pal.towerRed,
    pal.towerRed,
    pal.towerRedShade,
  );
  builder.addQuad(
    builder.surface,
    [-0.0265, 0.203, 0.0088],
    [-0.0127, 0.203, 0.0165],
    [0.0127, 0.203, 0.0165],
    [0.0265, 0.203, 0.0088],
    [0, -1, 0.2],
    pal.towerRedShade,
    BONE_BODY,
  );

  // Glowing warm-gold 3D lantern room
  addFrustumBand(
    0.214,
    0.243,
    0.0215,
    0.021,
    0.009,
    0.0156,
    pal.lanternBright,
    pal.lanternBright,
    pal.lanternGold,
  );

  // Conical 3-faceted brick-red pointed roof cap + amber finial knob
  const rSide = 0.0088;
  const rFront = 0.0165;
  const rApex: Vec3 = [0.0, 0.268, 0.0128];
  const rLL: Vec3 = [-0.0275, 0.243, rSide];
  const rCL: Vec3 = [-0.013, 0.243, rFront];
  const rCR: Vec3 = [0.013, 0.243, rFront];
  const rRR: Vec3 = [0.0275, 0.243, rSide];

  builder.addTri(builder.surface, rLL, rCL, rApex, [-0.6, 0.5, 0.7], pal.towerRed, BONE_BODY);
  builder.addTri(builder.surface, rCL, rCR, rApex, [0, 0.5, 1], pal.towerRed, BONE_BODY, 1.06);
  builder.addTri(builder.surface, rCR, rRR, rApex, [0.6, 0.5, 0.7], pal.towerRedShade, BONE_BODY);
  builder.addQuad(
    builder.surface,
    rLL,
    rCL,
    rCR,
    rRR,
    [0, -1, 0.15],
    pal.towerRedShade,
    BONE_BODY,
  );

  const fBot: Vec3 = [0.0, 0.267, 0.0128];
  const fMidL: Vec3 = [-0.0065, 0.273, 0.0132];
  const fMidF: Vec3 = [0.0, 0.273, 0.0156];
  const fMidR: Vec3 = [0.0065, 0.273, 0.0132];
  const fTop: Vec3 = [0.0, 0.279, 0.0128];
  builder.addTri(builder.surface, fBot, fMidF, fMidL, [-0.6, -0.5, 0.8], pal.finialAmber, BONE_BODY);
  builder.addTri(
    builder.surface,
    fBot,
    fMidR,
    fMidF,
    [0.6, -0.5, 0.8],
    pal.finialAmber,
    BONE_BODY,
    0.88,
  );
  builder.addTri(
    builder.surface,
    fMidL,
    fMidF,
    fTop,
    [-0.6, 0.5, 0.8],
    pal.finialAmber,
    BONE_BODY,
    1.06,
  );
  builder.addTri(builder.surface, fMidF, fMidR, fTop, [0.6, 0.5, 0.8], pal.finialAmber, BONE_BODY);

  // 6. Foreground Interleaved Sweeping Teal & Warm-White Origami Sea Wave
  const frontWaveBody: Pt2[] = ensureCCW([
    [-0.068, 0.111],
    [-0.032, 0.1],
    [0.032, 0.1],
    [0.068, 0.111],
    [0.072, 0.123],
    [0.026, 0.113],
    [-0.016, 0.125],
    [-0.072, 0.116],
  ]);
  builder.addCapPolygon(
    builder.surface,
    frontWaveBody,
    0.0176,
    1,
    (_cy, cx) => (cx <= 0.01 ? pal.waveTealLight : pal.waveTealDeep),
    BONE_BODY,
  );

  const frontFoamRibbon: Pt2[] = ensureCCW([
    [-0.072, 0.115],
    [-0.016, 0.124],
    [0.026, 0.112],
    [0.072, 0.122],
    [0.068, 0.129],
    [0.026, 0.119],
    [-0.016, 0.131],
    [-0.068, 0.121],
  ]);
  builder.addCapPolygon(
    builder.surface,
    frontFoamRibbon,
    0.019,
    1,
    () => pal.waveFoam,
    BONE_BODY,
  );
  for (const [p0, p1] of [
    [
      [-0.068, 0.121],
      [-0.016, 0.131],
    ],
    [
      [-0.016, 0.131],
      [0.026, 0.119],
    ],
    [
      [0.026, 0.119],
      [0.068, 0.129],
    ],
  ] as const) {
    builder.addQuad(
      builder.cutEdge,
      [p0[0], p0[1], 0.0172],
      [p1[0], p1[1], 0.0172],
      [p1[0], p1[1], 0.019],
      [p0[0], p0[1], 0.019],
      [0, 1, 0.25],
      pal.cutEdge,
      BONE_BODY,
    );
  }

  // 7. Back (-Z) Raised Antique-Gold Key Spine & Symmetric Wind-Crest Relief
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
    [-0.008, 0.184],
    [-0.084, 0.17],
    0.0072,
    -0.011,
    -0.0162,
    pal.goldMain,
    pal.goldShade,
    BONE_BODY,
  );
  builder.addTaperedBackRib(
    builder.surface,
    [0.006, 0.184],
    [0.084, 0.17],
    0.0072,
    -0.011,
    -0.0162,
    pal.goldBright,
    pal.goldShade,
    BONE_BODY,
  );
  builder.addTaperedBackRib(
    builder.surface,
    [-0.008, 0.144],
    [-0.074, 0.128],
    0.0064,
    -0.011,
    -0.0155,
    pal.goldMain,
    pal.goldShade,
    BONE_BODY,
  );
  builder.addTaperedBackRib(
    builder.surface,
    [0.006, 0.144],
    [0.074, 0.128],
    0.0064,
    -0.011,
    -0.0155,
    pal.goldBright,
    pal.goldShade,
    BONE_BODY,
  );

  return {
    surfaceGeometry: builder.toGeometry(builder.surface),
    cutEdgeGeometry: builder.toGeometry(builder.cutEdge),
  };
}

export class WindSealMesh extends THREE.Group {
  public readonly root: THREE.Group;
  public readonly config: WindSealConfig;
  public readonly bones: Readonly<Record<WindSealBoneName, THREE.Bone>>;
  public readonly sockets: Readonly<Record<WindSealSocketName, THREE.Object3D>>;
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

  constructor(options?: DeepPartial<WindSealConfig>) {
    super();
    this.name = 'wind-seal';
    this.position.set(0, 0, 0);
    this.root = this;
    this.config = mergeConfig(DEFAULT_WIND_SEAL_CONFIG, options);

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

    const beamPivotBone = new THREE.Bone();
    beamPivotBone.name = 'beam_pivot';
    beamPivotBone.position.set(0, 0.074 * sy, 0.0062 * sz);
    sealBodyBone.add(beamPivotBone);

    this.add(rootBone);
    this.bones = Object.freeze({
      root: rootBone,
      seal_body: sealBodyBone,
      beam_pivot: beamPivotBone,
    });

    const makeSocket = (
      name: WindSealSocketName,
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
      lanternBeacon: makeSocket('lanternBeacon', beamPivotBone, [0, 0.004 * sy, 0.0098 * sz]),
      keyBitTip: makeSocket('keyBitTip', sealBodyBone, [0.044 * sx, -0.099 * sy, 0]),
    });

    this.skeleton = new THREE.Skeleton([rootBone, sealBodyBone, beamPivotBone]);

    this.surfaceMaterial = configurePaperFeedbackMaterial(
      new THREE.MeshStandardMaterial({
        name: 'wind-seal.surface',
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
        name: 'wind-seal.cut-edge',
        vertexColors: true,
        flatShading: true,
        roughness: 0.95,
        metalness: 0.0,
        side: THREE.FrontSide,
      }),
      'ripple-item-paper-cutedge-v1',
      this.feedbackUniforms,
    );

    const { surfaceGeometry, cutEdgeGeometry } = buildWindSealGeometries(this.config);

    this.surfaceMesh = new THREE.SkinnedMesh(surfaceGeometry, this.surfaceMaterial);
    this.surfaceMesh.name = 'wind-seal.surface-mesh';
    this.surfaceMesh.castShadow = true;
    this.surfaceMesh.receiveShadow = true;
    this.surfaceMesh.frustumCulled = false;

    this.cutEdgeMesh = new THREE.SkinnedMesh(cutEdgeGeometry, this.cutEdgeMaterial);
    this.cutEdgeMesh.name = 'wind-seal.cut-edge-mesh';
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
    const { beamSwayRad, beamSwayHz } = this.config.dimensions;
    const phase = this.elapsedSec * Math.PI * 2 * beamSwayHz;
    this.bones.beam_pivot.rotation.z = Math.sin(phase) * beamSwayRad;
    const scaleBreath = 1 + Math.sin(phase * 2) * 0.028;
    this.bones.beam_pivot.scale.set(scaleBreath, 1, 1);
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

export function createWindSealMesh(options?: DeepPartial<WindSealConfig>): WindSealMesh {
  return new WindSealMesh(options);
}
