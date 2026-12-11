import * as THREE from 'three';

export type DeepPartial<T> = T extends ReadonlyArray<infer U>
  ? ReadonlyArray<DeepPartial<U>>
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export type UmbrellaStage = 1 | 2 | 3 | 4 | 5 | 6;
export type UmbrellaPosture = 'folded' | 'open' | 'glide';
export type UmbrellaClipName = 'folded_idle' | 'open_idle' | 'open_unfurl' | 'glide_soar';
export type UmbrellaBoneName =
  | 'root_ground'
  | 'shaft_core'
  | 'runner_collar'
  | 'canopy_hub'
  | 'wing_left'
  | 'wing_right'
  | 'handle_left'
  | 'handle_right';
export type UmbrellaSocketName =
  | 'ground'
  | 'gripCenter'
  | 'gripL'
  | 'gripR'
  | 'canopyApex'
  | 'ferruleTip'
  | 'trailOrigin';

export interface SurfaceFeedbackState {
  telegraph: number;
  hitFlash: number;
}

export interface UmbrellaStageSpec {
  readonly stage: UmbrellaStage;
  readonly key: string;
  readonly titleZh: string;
  readonly summaryZh: string;
  readonly accentHex: string;
}

export const UMBRELLA_STAGES: ReadonlyArray<UmbrellaStageSpec> = [
  {
    stage: 1,
    key: 'tattered-base',
    titleZh: '阶段 1 · 破旧残伞',
    summaryZh: '暖纸白旧伞面带茶渍色斑、撕裂缺口与外露竹木伞骨及弯钩木柄',
    accentHex: '#F4EBDD',
  },
  {
    stage: 2,
    key: 'moss-patch',
    titleZh: '阶段 2 · 苔绿补丁',
    summaryZh: '保留旧伞底，修补主破口并缝上立体苔绿方形补丁与暖白十字缝线',
    accentHex: '#6FA86E',
  },
  {
    stage: 3,
    key: 'moon-scallop',
    titleZh: '阶段 3 · 月白镶边',
    summaryZh: '累计补齐残缺扇面，沿伞檐缝上月白与浅水青扇贝波浪镶边',
    accentHex: '#BFDDE0',
  },
  {
    stage: 4,
    key: 'purple-panel',
    titleZh: '阶段 4 · 烟紫涂片',
    summaryZh: '累计在右前扇区缝上烟紫折面补片与手工锁边白缝线',
    accentHex: '#7C688A',
  },
  {
    stage: 5,
    key: 'maple-trim',
    titleZh: '阶段 5 · 砖红收边',
    summaryZh: '累计加上砖红枫叶折带与扇片，并以砖红绳带缠裹弯钩伞柄',
    accentHex: '#C85A48',
  },
  {
    stage: 6,
    key: 'honey-glide-wing',
    titleZh: '阶段 6 · 蜜金成翼',
    summaryZh: '累计缝上蜜金扇面与前中蜜金方补丁，完整保留苔绿补丁并可展开双握把滑翔翼',
    accentHex: '#E9C477',
  },
];

export interface CoreUmbrellaPalette {
  paperAgedLight: string;
  paperAgedMid: string;
  paperTeaStain: string;
  mossGreen: string;
  mossDark: string;
  moonWhite: string;
  moonAqua: string;
  smokyPurple: string;
  purpleDark: string;
  brickRed: string;
  brickLight: string;
  brickDark: string;
  honeyGold: string;
  honeyLight: string;
  bambooWood: string;
  bambooDark: string;
  ropeKnot: string;
  cutEdge: string;
}

export interface CoreUmbrellaConfig {
  initialStage: UmbrellaStage;
  initialPosture: UmbrellaPosture;
  standingHeight: number;
  openRadius: number;
  glideSpan: number;
  glideDepth: number;
  glideGripHalfSpan: number;
  palette: CoreUmbrellaPalette;
}

export const DEFAULT_CORE_UMBRELLA_CONFIG: CoreUmbrellaConfig = {
  initialStage: 6,
  initialPosture: 'open',
  standingHeight: 0.9,
  openRadius: 0.56,
  glideSpan: 2.0,
  glideDepth: 1.04,
  glideGripHalfSpan: 0.29,
  palette: {
    paperAgedLight: '#F4EBDD',
    paperAgedMid: '#DFCFAF',
    paperTeaStain: '#CBB592',
    mossGreen: '#6FA86E',
    mossDark: '#4A7A4E',
    moonWhite: '#FAF6EE',
    moonAqua: '#BFDDE0',
    smokyPurple: '#7C688A',
    purpleDark: '#5E4C6C',
    brickRed: '#C85A48',
    brickLight: '#DF7A5E',
    brickDark: '#9E3F31',
    honeyGold: '#E9C477',
    honeyLight: '#F4D794',
    bambooWood: '#8B5E3C',
    bambooDark: '#6E472B',
    ropeKnot: '#E5D4B7',
    cutEdge: '#FAF6EE',
  },
};

type Vec3Tuple = [number, number, number];

interface SkinStream {
  pos: number[];
  norm: number[];
  col: number[];
  skinIdx: number[];
  skinWgt: number[];
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampStage(s: number): UmbrellaStage {
  const r = Math.round(s);
  return (r <= 1 ? 1 : r >= 6 ? 6 : r) as UmbrellaStage;
}

function mergeUmbrellaConfig(
  base: CoreUmbrellaConfig,
  override?: DeepPartial<CoreUmbrellaConfig>,
): CoreUmbrellaConfig {
  if (!override) return { ...base, palette: { ...base.palette } };
  const p = override.palette;
  return {
    initialStage: override.initialStage ? clampStage(override.initialStage) : base.initialStage,
    initialPosture: override.initialPosture ?? base.initialPosture,
    standingHeight: override.standingHeight ?? base.standingHeight,
    openRadius: override.openRadius ?? base.openRadius,
    glideSpan: override.glideSpan ?? base.glideSpan,
    glideDepth: override.glideDepth ?? base.glideDepth,
    glideGripHalfSpan: override.glideGripHalfSpan ?? base.glideGripHalfSpan,
    palette: {
      paperAgedLight: p?.paperAgedLight ?? base.palette.paperAgedLight,
      paperAgedMid: p?.paperAgedMid ?? base.palette.paperAgedMid,
      paperTeaStain: p?.paperTeaStain ?? base.palette.paperTeaStain,
      mossGreen: p?.mossGreen ?? base.palette.mossGreen,
      mossDark: p?.mossDark ?? base.palette.mossDark,
      moonWhite: p?.moonWhite ?? base.palette.moonWhite,
      moonAqua: p?.moonAqua ?? base.palette.moonAqua,
      smokyPurple: p?.smokyPurple ?? base.palette.smokyPurple,
      purpleDark: p?.purpleDark ?? base.palette.purpleDark,
      brickRed: p?.brickRed ?? base.palette.brickRed,
      brickLight: p?.brickLight ?? base.palette.brickLight,
      brickDark: p?.brickDark ?? base.palette.brickDark,
      honeyGold: p?.honeyGold ?? base.palette.honeyGold,
      honeyLight: p?.honeyLight ?? base.palette.honeyLight,
      bambooWood: p?.bambooWood ?? base.palette.bambooWood,
      bambooDark: p?.bambooDark ?? base.palette.bambooDark,
      ropeKnot: p?.ropeKnot ?? base.palette.ropeKnot,
      cutEdge: p?.cutEdge ?? base.palette.cutEdge,
    },
  };
}

const sub3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale3 = (a: Vec3Tuple, s: number): Vec3Tuple => [a[0] * s, a[1] * s, a[2] * s];
const lerp3 = (a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const cross3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a: Vec3Tuple): Vec3Tuple => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

const B_SHAFT = 1;
const B_RUNNER = 2;
const B_HUB = 3;
const B_WING_L = 4;
const B_WING_R = 5;
const B_HANDLE_L = 6;
const B_HANDLE_R = 7;

class UmbrellaBuilder {
  private readonly surface: SkinStream = { pos: [], norm: [], col: [], skinIdx: [], skinWgt: [] };
  private readonly cutEdge: SkinStream = { pos: [], norm: [], col: [], skinIdx: [], skinWgt: [] };
  private readonly colorTmp = new THREE.Color();

  public addTri(
    a: Vec3Tuple,
    b: Vec3Tuple,
    c: Vec3Tuple,
    outwardHint: Vec3Tuple,
    hex: string,
    boneIdx: number,
    isCutEdge = false,
    shade = 1,
  ): void {
    let p1 = b;
    let p2 = c;
    const ux = p1[0] - a[0], uy = p1[1] - a[1], uz = p1[2] - a[2];
    const vx = p2[0] - a[0], vy = p2[1] - a[1], vz = p2[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len <= 1e-8 || !Number.isFinite(len)) return;

    if (nx * outwardHint[0] + ny * outwardHint[1] + nz * outwardHint[2] < 0) {
      const tmp = p1; p1 = p2; p2 = tmp;
      nx = -nx; ny = -ny; nz = -nz;
    }
    nx /= len; ny /= len; nz /= len;

    this.colorTmp.set(hex);
    const cr = Math.min(1, this.colorTmp.r * shade);
    const cg = Math.min(1, this.colorTmp.g * shade);
    const cb = Math.min(1, this.colorTmp.b * shade);
    const dst = isCutEdge ? this.cutEdge : this.surface;

    for (const pt of [a, p1, p2]) {
      dst.pos.push(pt[0], pt[1], pt[2]);
      dst.norm.push(nx, ny, nz);
      dst.col.push(cr, cg, cb);
      dst.skinIdx.push(boneIdx, 0, 0, 0);
      dst.skinWgt.push(1, 0, 0, 0);
    }
  }

  public addQuad(
    a: Vec3Tuple,
    b: Vec3Tuple,
    c: Vec3Tuple,
    d: Vec3Tuple,
    outwardHint: Vec3Tuple,
    hex: string,
    boneIdx: number,
    isCutEdge = false,
    shade = 1,
  ): void {
    this.addTri(a, b, c, outwardHint, hex, boneIdx, isCutEdge, shade);
    this.addTri(a, c, d, outwardHint, hex, boneIdx, isCutEdge, shade);
  }

  public addBeam(
    p0: Vec3Tuple,
    p1: Vec3Tuple,
    r0: number,
    r1: number,
    sides: number,
    hexMain: string,
    hexShade: string,
    boneIdx: number,
    capStart = true,
    capEnd = true,
    isCutEdge = false,
  ): void {
    const dir = sub3(p1, p0);
    const len = Math.hypot(dir[0], dir[1], dir[2]);
    if (len <= 1e-5) return;
    const axis = scale3(dir, 1 / len);
    const ref: Vec3Tuple = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = norm3(cross3(ref, axis));
    const v = norm3(cross3(axis, u));

    const ring0: Vec3Tuple[] = [];
    const ring1: Vec3Tuple[] = [];
    for (let i = 0; i < sides; i++) {
      const a = ((i + 0.5) * Math.PI * 2) / sides;
      const ca = Math.cos(a), sa = Math.sin(a);
      const radial: Vec3Tuple = [
        u[0] * ca + v[0] * sa,
        u[1] * ca + v[1] * sa,
        u[2] * ca + v[2] * sa,
      ];
      ring0.push(add3(p0, scale3(radial, r0)));
      ring1.push(add3(p1, scale3(radial, r1)));
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const out = sub3(lerp3(ring0[i], ring0[j], 0.5), p0);
      this.addQuad(ring0[i], ring0[j], ring1[j], ring1[i], out, i % 2 === 0 ? hexMain : hexShade, boneIdx, isCutEdge);
    }
    if (capStart && r0 > 1e-4) {
      const outStart = scale3(axis, -1);
      for (let i = 1; i < sides - 1; i++) {
        this.addTri(ring0[0], ring0[i + 1], ring0[i], outStart, hexShade, boneIdx, isCutEdge);
      }
    }
    if (capEnd && r1 > 1e-4) {
      for (let i = 1; i < sides - 1; i++) {
        this.addTri(ring1[0], ring1[i], ring1[i + 1], axis, hexMain, boneIdx, isCutEdge);
      }
    }
  }

  public addCurvedJHandle(
    centerX: number,
    topY: number,
    centerZ: number,
    hookDirX: number,
    hookDirZ: number,
    radius: number,
    wrappedRed: boolean,
    pal: CoreUmbrellaPalette,
    boneIdx: number,
  ): void {
    const r = radius;
    const hookR = 0.052;
    const turnY = r + hookR;
    const pts: Vec3Tuple[] = [
      [centerX, topY, centerZ],
      [centerX, Math.max(turnY + 0.045, (topY + turnY) * 0.52), centerZ],
      [centerX, turnY, centerZ],
      [centerX + hookDirX * hookR * 0.38, r + hookR * 0.32, centerZ + hookDirZ * hookR * 0.38],
      [centerX + hookDirX * hookR, r, centerZ + hookDirZ * hookR],
      [centerX + hookDirX * hookR * 1.62, r + hookR * 0.32, centerZ + hookDirZ * hookR * 1.62],
      [centerX + hookDirX * hookR * 1.84, r + hookR * 0.92, centerZ + hookDirZ * hookR * 1.84],
    ];

    const sides = 4;
    const rings: Vec3Tuple[][] = pts.map((c, idx) => {
      const prev = pts[Math.max(0, idx - 1)];
      const next = pts[Math.min(pts.length - 1, idx + 1)];
      const tang = norm3(sub3(next, prev));
      let sideAxis: Vec3Tuple = [-hookDirZ, 0, hookDirX];
      if (Math.hypot(sideAxis[0], sideAxis[1], sideAxis[2]) < 1e-4) sideAxis = [0, 0, 1];
      sideAxis = norm3(sideAxis);
      const inPlaneNormal = norm3(cross3(tang, sideAxis));
      const rr = idx === pts.length - 1 ? r * 0.82 : r;
      return [
        add3(c, scale3(inPlaneNormal, rr)),
        add3(c, scale3(sideAxis, rr)),
        add3(c, scale3(inPlaneNormal, -rr)),
        add3(c, scale3(sideAxis, -rr)),
      ];
    });

    const cMain = wrappedRed ? pal.brickRed : pal.bambooWood;
    const cDark = wrappedRed ? pal.brickDark : pal.bambooDark;

    for (let s = 0; s < rings.length - 1; s++) {
      const cMid = lerp3(pts[s], pts[s + 1], 0.5);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const faceMid = lerp3(
          lerp3(rings[s][i], rings[s][j], 0.5),
          lerp3(rings[s + 1][i], rings[s + 1][j], 0.5),
          0.5,
        );
        this.addQuad(
          rings[s][i],
          rings[s][j],
          rings[s + 1][j],
          rings[s + 1][i],
          sub3(faceMid, cMid),
          i % 2 === 0 ? cMain : cDark,
          boneIdx,
          false,
          s % 2 === 0 ? 1.02 : 0.95,
        );
      }
    }
    this.addQuad(rings[0][0], rings[0][1], rings[0][2], rings[0][3], norm3(sub3(pts[0], pts[1])), cMain, boneIdx);
    const last = rings.length - 1;
    this.addQuad(rings[last][0], rings[last][1], rings[last][2], rings[last][3], norm3(sub3(pts[last], pts[last - 1])), cDark, boneIdx);

    const collarCol = wrappedRed ? pal.cutEdge : pal.ropeKnot;
    this.addBeam(
      [centerX, topY + 0.004, centerZ],
      [centerX, topY - 0.022, centerZ],
      r * 1.18,
      r * 1.18,
      4,
      collarCol,
      pal.paperTeaStain,
      boneIdx,
      true,
      true,
      wrappedRed,
    );
  }

  public addDoubleTri(
    a: Vec3Tuple,
    b: Vec3Tuple,
    c: Vec3Tuple,
    upNormalHint: Vec3Tuple,
    thickness: number,
    topColor: string,
    bottomColor: string,
    boneIdx: number,
    closeEdges: [boolean, boolean, boolean] = [false, false, false],
    edgeColor?: string,
    edgeIsCut = false,
  ): void {
    const n = norm3(upNormalHint);
    const off = scale3(n, thickness * 0.5);
    const aT = add3(a, off), bT = add3(b, off), cT = add3(c, off);
    const aB = sub3(a, off), bB = sub3(b, off), cB = sub3(c, off);

    this.addTri(aT, bT, cT, n, topColor, boneIdx);
    this.addTri(aB, cB, bB, scale3(n, -1), bottomColor, boneIdx, false, 0.88);

    const centroid: Vec3Tuple = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    const pairs: Array<[Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple, boolean]> = [
      [aT, bT, bB, aB, closeEdges[0]],
      [bT, cT, cB, bB, closeEdges[1]],
      [cT, aT, aB, cB, closeEdges[2]],
    ];
    for (const [p0T, p1T, p1B, p0B, shouldClose] of pairs) {
      if (!shouldClose) continue;
      this.addQuad(p0T, p1T, p1B, p0B, sub3(lerp3(p0T, p1B, 0.5), centroid), edgeColor ?? topColor, boneIdx, edgeIsCut);
    }
  }

  public addDoubleQuad(
    a: Vec3Tuple,
    b: Vec3Tuple,
    c: Vec3Tuple,
    d: Vec3Tuple,
    upNormalHint: Vec3Tuple,
    thickness: number,
    topColor: string,
    bottomColor: string,
    boneIdx: number,
    closeEdges: [boolean, boolean, boolean, boolean] = [false, false, false, false],
    edgeColor?: string,
    edgeIsCut = false,
  ): void {
    const n = norm3(upNormalHint);
    const off = scale3(n, thickness * 0.5);
    const aT = add3(a, off), bT = add3(b, off), cT = add3(c, off), dT = add3(d, off);
    const aB = sub3(a, off), bB = sub3(b, off), cB = sub3(c, off), dB = sub3(d, off);

    this.addQuad(aT, bT, cT, dT, n, topColor, boneIdx);
    this.addQuad(aB, dB, cB, bB, scale3(n, -1), bottomColor, boneIdx, false, 0.88);

    const centroid: Vec3Tuple = [
      (a[0] + b[0] + c[0] + d[0]) * 0.25,
      (a[1] + b[1] + c[1] + d[1]) * 0.25,
      (a[2] + b[2] + c[2] + d[2]) * 0.25,
    ];
    const edges: Array<[Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple, boolean]> = [
      [aT, bT, bB, aB, closeEdges[0]],
      [bT, cT, cB, bB, closeEdges[1]],
      [cT, dT, dB, cB, closeEdges[2]],
      [dT, aT, aB, dB, closeEdges[3]],
    ];
    for (const [p0T, p1T, p1B, p0B, shouldClose] of edges) {
      if (!shouldClose) continue;
      this.addQuad(p0T, p1T, p1B, p0B, sub3(lerp3(p0T, p1B, 0.5), centroid), edgeColor ?? topColor, boneIdx, edgeIsCut);
    }
  }

  public addStitchBar(
    p0: Vec3Tuple,
    p1: Vec3Tuple,
    surfaceNormal: Vec3Tuple,
    halfWidth: number,
    height: number,
    hex: string,
    boneIdx: number,
  ): void {
    const dir = sub3(p1, p0);
    if (Math.hypot(dir[0], dir[1], dir[2]) <= 1e-5) return;
    const n = norm3(surfaceNormal);
    const side = norm3(cross3(n, dir));
    const lift = scale3(n, height);
    const w = scale3(side, halfWidth);
    const a = add3(sub3(p0, w), lift);
    const b = add3(add3(p0, w), lift);
    const c = add3(add3(p1, w), lift);
    const d = add3(sub3(p1, w), lift);
    this.addDoubleQuad(a, b, c, d, n, height * 0.8, hex, hex, boneIdx, [true, false, true, false], hex, true);
  }

  private toGeometry(stream: SkinStream): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(stream.pos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(stream.norm, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(stream.col, 3));
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(stream.skinIdx, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(stream.skinWgt, 4));
    geom.deleteAttribute('uv');
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    return geom;
  }

  public build() {
    return {
      surfaceGeometry: this.toGeometry(this.surface),
      cutEdgeGeometry: this.toGeometry(this.cutEdge),
      totalTriangles: (this.surface.pos.length + this.cutEdge.pos.length) / 9,
    };
  }
}

interface SectorColors {
  crown: string;
  mid: string;
  skirt: string;
  tornSkirt: boolean;
  tornMid: boolean;
  stitchSeam: boolean;
}

function resolveSectorColors(
  sectorIdx: number,
  stage: UmbrellaStage,
  pal: CoreUmbrellaPalette,
): SectorColors {
  const agedBase: SectorColors[] = [
    { crown: pal.paperAgedLight, mid: pal.paperTeaStain, skirt: pal.paperAgedMid, tornMid: false, tornSkirt: true, stitchSeam: false },
    { crown: pal.paperAgedLight, mid: pal.paperAgedMid, skirt: pal.paperAgedLight, tornMid: true, tornSkirt: true, stitchSeam: false },
    { crown: pal.paperAgedLight, mid: pal.paperAgedLight, skirt: pal.paperTeaStain, tornMid: false, tornSkirt: true, stitchSeam: false },
    { crown: pal.paperAgedMid, mid: pal.paperAgedLight, skirt: pal.paperAgedMid, tornMid: false, tornSkirt: true, stitchSeam: false },
    { crown: pal.paperAgedLight, mid: pal.paperTeaStain, skirt: pal.paperAgedMid, tornMid: true, tornSkirt: true, stitchSeam: false },
    { crown: pal.paperAgedMid, mid: pal.paperAgedLight, skirt: pal.paperAgedMid, tornMid: false, tornSkirt: true, stitchSeam: false },
    { crown: pal.paperAgedLight, mid: pal.paperTeaStain, skirt: pal.paperAgedLight, tornMid: true, tornSkirt: true, stitchSeam: false },
    { crown: pal.paperAgedLight, mid: pal.paperAgedMid, skirt: pal.paperTeaStain, tornMid: false, tornSkirt: false, stitchSeam: false },
  ];

  const sc = { ...agedBase[sectorIdx % 8] };

  if (stage >= 2) {
    if (sectorIdx === 1) {
      sc.crown = pal.mossGreen; sc.mid = pal.mossGreen; sc.skirt = pal.mossDark;
      sc.tornMid = false; sc.tornSkirt = false; sc.stitchSeam = true;
    } else if (sectorIdx === 7) {
      sc.mid = pal.mossGreen; sc.skirt = pal.mossDark; sc.tornSkirt = false;
    }
  }

  if (stage >= 3) {
    sc.tornMid = false; sc.tornSkirt = false;
    if (sectorIdx === 2) {
      sc.crown = pal.moonWhite; sc.mid = pal.moonWhite; sc.skirt = '#E3EEEE'; sc.stitchSeam = true;
    } else if (sectorIdx === 5) {
      sc.mid = pal.moonWhite; sc.skirt = pal.paperAgedLight;
    }
  }

  if (stage >= 4 && sectorIdx === 3) {
    sc.crown = stage >= 5 ? pal.brickRed : pal.paperAgedLight;
    sc.mid = pal.smokyPurple;
    sc.skirt = pal.purpleDark;
    sc.stitchSeam = true;
  }

  if (stage >= 5) {
    if (sectorIdx === 4) {
      sc.crown = pal.brickRed; sc.mid = pal.brickLight; sc.skirt = pal.brickRed; sc.stitchSeam = true;
    } else if (sectorIdx === 2) {
      sc.crown = pal.brickLight;
    }
  }

  if (stage >= 6) {
    if (sectorIdx === 0) {
      sc.mid = pal.honeyLight; sc.skirt = pal.honeyGold; sc.stitchSeam = true;
    } else if (sectorIdx === 6) {
      sc.crown = pal.honeyLight; sc.mid = pal.honeyGold; sc.skirt = '#D5A753'; sc.stitchSeam = true;
    }
  }

  return sc;
}

function emitCanopyPatch(
  b: UmbrellaBuilder,
  q00: Vec3Tuple,
  q10: Vec3Tuple,
  q11: Vec3Tuple,
  q01: Vec3Tuple,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  outNormal: Vec3Tuple,
  liftDist: number,
  patchColorTop: string,
  patchColorBot: string,
  stitchColor: string,
  boneIdx: number,
): void {
  const n = norm3(outNormal);
  const lift = scale3(n, liftDist);
  const evalUV = (u: number, v: number): Vec3Tuple =>
    add3(lerp3(lerp3(q00, q10, u), lerp3(q01, q11, u), v), lift);

  const p00 = evalUV(u0, v0);
  const p10 = evalUV(u1, v0);
  const p11 = evalUV(u1, v1);
  const p01 = evalUV(u0, v1);
  b.addDoubleQuad(p00, p01, p11, p10, n, 0.0032, patchColorTop, patchColorBot, boneIdx, [true, true, true, true], patchColorBot);

  const du = 0.11, dv = 0.13;
  const um = (u0 + u1) * 0.5, vm = (v0 + v1) * 0.5;
  b.addStitchBar(evalUV(um, v0 - dv), evalUV(um, v0 + dv), n, 0.004, 0.003, stitchColor, boneIdx);
  b.addStitchBar(evalUV(um, v1 - dv), evalUV(um, v1 + dv), n, 0.004, 0.003, stitchColor, boneIdx);
  b.addStitchBar(evalUV(u0 - du, vm), evalUV(u0 + du, vm), n, 0.004, 0.003, stitchColor, boneIdx);
  b.addStitchBar(evalUV(u1 - du, vm), evalUV(u1 + du, vm), n, 0.004, 0.003, stitchColor, boneIdx);
}

function buildOpenUmbrella(
  b: UmbrellaBuilder,
  stage: UmbrellaStage,
  cfg: CoreUmbrellaConfig,
): void {
  const pal = cfg.palette;
  const H = cfg.standingHeight;
  const R = cfg.openRadius;
  const wrappedHandle = stage >= 5;

  const handleTopY = 0.17;
  const hubY = H - 0.068;
  const ferruleTopY = H + 0.005;
  b.addCurvedJHandle(0, handleTopY, 0, -0.82, 0.57, 0.017, wrappedHandle, pal, B_HANDLE_L);
  b.addBeam([0, handleTopY - 0.005, 0], [0, hubY, 0], 0.013, 0.012, 5, pal.bambooWood, pal.bambooDark, B_SHAFT);

  const runnerY = 0.56;
  b.addBeam([0, runnerY - 0.018, 0], [0, runnerY + 0.018, 0], 0.022, 0.022, 6, pal.ropeKnot, pal.bambooDark, B_RUNNER);
  b.addBeam([0, hubY - 0.01, 0], [0, hubY + 0.018, 0], 0.028, 0.024, 6, pal.ropeKnot, pal.paperTeaStain, B_HUB);
  b.addBeam([0, hubY + 0.018, 0], [0, ferruleTopY, 0], 0.016, 0.006, 5, pal.bambooWood, pal.bambooDark, B_HUB);

  const N = 8;
  const ribAngle = (i: number) => ((i - 2) * Math.PI) / 4;
  const r1 = R * 0.34, r2 = R * 0.68, r3 = R;
  const y0 = hubY + 0.006, y1 = hubY - 0.048, y2 = hubY - 0.125, y3 = hubY - 0.228;

  const ring1: Vec3Tuple[] = [], ring2: Vec3Tuple[] = [], ring3: Vec3Tuple[] = [];
  for (let i = 0; i < N; i++) {
    const a = ribAngle(i);
    const sx = Math.sin(a), cz = Math.cos(a);
    ring1.push([sx * r1, y1, cz * r1]);
    ring2.push([sx * r2, y2, cz * r2]);
    ring3.push([sx * r3, y3, cz * r3]);

    const ribBone = sx < -0.05 ? B_WING_L : sx > 0.05 ? B_WING_R : B_HUB;
    const tipPt: Vec3Tuple = [sx * (r3 + 0.026), y3 - 0.014, cz * (r3 + 0.026)];
    b.addBeam([sx * 0.018, hubY - 0.006, cz * 0.018], ring2[i], 0.0065, 0.0055, 4, pal.bambooWood, pal.bambooDark, ribBone, false, false);
    b.addBeam(ring2[i], tipPt, 0.0055, 0.0045, 4, pal.bambooWood, pal.bambooDark, ribBone, false, true);
    b.addBeam([sx * 0.018, runnerY, cz * 0.018], [sx * (r2 * 0.88), y2 - 0.008, cz * (r2 * 0.88)], 0.0048, 0.0042, 3, pal.bambooDark, pal.bambooWood, B_RUNNER, false, false);
  }

  const apex: Vec3Tuple = [0, y0, 0];
  const paperThick = 0.0035;

  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const midAng = (ribAngle(i) + ribAngle(j)) * 0.5;
    const outHint: Vec3Tuple = [Math.sin(midAng) * 0.42, 0.91, Math.cos(midAng) * 0.42];
    const secBone = Math.sin(midAng) < 0 ? B_WING_L : B_WING_R;
    const sc = resolveSectorColors(i, stage, pal);

    b.addDoubleTri(apex, ring1[i], ring1[j], outHint, paperThick, sc.crown, pal.paperAgedMid, secBone, [false, sc.tornMid, false], pal.cutEdge, true);

    if (sc.tornMid) {
      b.addDoubleTri(ring1[i], lerp3(ring1[i], ring2[i], 0.65), lerp3(ring1[j], ring2[i], 0.48), outHint, paperThick, sc.mid, pal.paperAgedMid, secBone, [false, true, true], pal.cutEdge, true);
    } else {
      b.addDoubleQuad(ring1[i], ring2[i], ring2[j], ring1[j], outHint, paperThick, sc.mid, pal.paperAgedMid, secBone, [false, sc.tornSkirt, false, false], pal.cutEdge, true);
    }

    if (!sc.tornMid) {
      if (sc.tornSkirt) {
        const notchMid = lerp3(lerp3(ring2[i], ring2[j], 0.52), lerp3(ring3[i], ring3[j], 0.52), 0.32);
        b.addDoubleTri(ring2[i], ring3[i], notchMid, outHint, paperThick, sc.skirt, pal.paperAgedMid, secBone, [false, true, false], pal.cutEdge, true);
        b.addDoubleTri(notchMid, ring3[j], ring2[j], outHint, paperThick, pal.paperAgedLight, pal.paperAgedMid, secBone, [true, false, false], pal.cutEdge, true);
      } else {
        b.addDoubleQuad(ring2[i], ring3[i], ring3[j], ring2[j], outHint, paperThick, sc.skirt, pal.paperAgedMid, secBone, [false, true, false, false], pal.cutEdge, true);
      }
    }

    if (stage >= 3) {
      const mEdge = lerp3(ring3[i], ring3[j], 0.5);
      for (let lobe = 0; lobe < 2; lobe++) {
        const pA = lobe === 0 ? ring3[i] : mEdge;
        const pB = lobe === 0 ? mEdge : ring3[j];
        const lobeMid = lerp3(pA, pB, 0.5);
        const radDir = norm3([lobeMid[0], 0, lobeMid[2]]);
        const peak: Vec3Tuple = [lobeMid[0] + radDir[0] * 0.026, lobeMid[1] - 0.032, lobeMid[2] + radDir[2] * 0.026];
        b.addDoubleTri(pA, peak, pB, outHint, 0.0028, lobe % 2 === 0 ? pal.moonAqua : pal.moonWhite, pal.moonAqua, secBone, [true, true, false], pal.cutEdge, true);
      }
    }

    if (sc.stitchSeam) {
      const sPt = lerp3(ring2[i], ring3[i], 0.42);
      const tang: Vec3Tuple = [-Math.cos(ribAngle(i)) * 0.022, 0, Math.sin(ribAngle(i)) * 0.022];
      b.addStitchBar(sub3(sPt, tang), add3(sPt, tang), outHint, 0.004, 0.0035, pal.cutEdge, secBone);
    }
  }

  // Stage 2: Moss-Green Cross-Stitched Square Patch on front-left sector 1 (100% uncovered through Stage 6!)
  if (stage >= 2) {
    const midA1 = (ribAngle(1) + ribAngle(2)) * 0.5;
    const n1: Vec3Tuple = [Math.sin(midA1) * 0.42, 0.91, Math.cos(midA1) * 0.42];
    emitCanopyPatch(b, ring1[1], ring1[2], ring2[2], ring2[1], 0.18, 0.82, 0.18, 0.86, n1, 0.006, pal.mossDark, pal.mossGreen, pal.cutEdge, B_WING_L);
  }

  // Stage 5: Brick-Red Maple Origami Collar Accent Diamonds
  if (stage >= 5) {
    for (const sIdx of [2, 3, 4]) {
      const j = (sIdx + 1) % N;
      const midA = (ribAngle(sIdx) + ribAngle(j)) * 0.5;
      const nS: Vec3Tuple = [Math.sin(midA) * 0.4, 0.91, Math.cos(midA) * 0.4];
      const liftS = scale3(norm3(nS), 0.0055);
      const mTop = add3(lerp3(apex, lerp3(ring1[sIdx], ring1[j], 0.5), 0.54), liftS);
      const mBot = add3(lerp3(apex, lerp3(ring1[sIdx], ring1[j], 0.5), 0.88), liftS);
      const mL = add3(lerp3(apex, ring1[sIdx], 0.71), liftS);
      const mR = add3(lerp3(apex, ring1[j], 0.71), liftS);
      b.addDoubleQuad(mTop, mL, mBot, mR, nS, 0.0028, pal.honeyLight, pal.brickRed, B_HUB, [true, true, true, true], pal.brickRed);
    }
  }

  // Stage 6: Honey-Gold Cross-Stitched Square Patch on adjacent front-center moon-white sector 2 (zero overlap with Stage 2 Moss-Green patch on sector 1!)
  if (stage >= 6) {
    const midA2 = (ribAngle(2) + ribAngle(3)) * 0.5;
    const n2: Vec3Tuple = [Math.sin(midA2) * 0.42, 0.91, Math.cos(midA2) * 0.42];
    emitCanopyPatch(b, ring1[2], ring1[3], ring2[3], ring2[2], 0.12, 0.76, 0.24, 0.90, n2, 0.0065, pal.honeyLight, pal.honeyGold, pal.cutEdge, B_WING_R);
  }
}

function buildFoldedUmbrella(
  b: UmbrellaBuilder,
  stage: UmbrellaStage,
  cfg: CoreUmbrellaConfig,
): void {
  const pal = cfg.palette;
  const H = cfg.standingHeight;
  const wrappedHandle = stage >= 5;

  const handleTopY = 0.18;
  const hubY = H - 0.068;
  b.addCurvedJHandle(0, handleTopY, 0, -0.82, 0.57, 0.017, wrappedHandle, pal, B_HANDLE_L);
  b.addBeam([0, handleTopY - 0.005, 0], [0, hubY, 0], 0.013, 0.012, 5, pal.bambooWood, pal.bambooDark, B_SHAFT);
  b.addBeam([0, hubY, 0], [0, H + 0.005, 0], 0.018, 0.006, 5, pal.bambooWood, pal.bambooDark, B_HUB);

  const N = 8;
  const yTop = hubY - 0.005, yMid = 0.54, yBot = 0.285;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const a0 = ((i - 2) * Math.PI) / 4;
    const a1 = ((j - 2) * Math.PI) / 4;
    const aCrease = (a0 + a1) * 0.5;
    const sc = resolveSectorColors(i, stage, pal);
    const pBone = Math.sin(aCrease) < 0 ? B_WING_L : B_WING_R;

    const rTop = 0.026, rMid = 0.072, rValMid = 0.048;
    const rBot = sc.tornSkirt ? 0.056 : 0.088;
    const yBotEff = sc.tornSkirt ? yBot + 0.055 : yBot;

    const ptTop: Vec3Tuple = [Math.sin(aCrease) * rTop, yTop, Math.cos(aCrease) * rTop];
    const v0Mid: Vec3Tuple = [Math.sin(a0) * rValMid, yMid, Math.cos(a0) * rValMid];
    const crMid: Vec3Tuple = [Math.sin(aCrease) * rMid, yMid, Math.cos(aCrease) * rMid];
    const v1Mid: Vec3Tuple = [Math.sin(a1) * rValMid, yMid, Math.cos(a1) * rValMid];
    const v0Bot: Vec3Tuple = [Math.sin(a0) * (rBot * 0.68), yBotEff, Math.cos(a0) * (rBot * 0.68)];
    const crBot: Vec3Tuple = [Math.sin(aCrease) * rBot, yBotEff - 0.015, Math.cos(aCrease) * rBot];
    const v1Bot: Vec3Tuple = [Math.sin(a1) * (rBot * 0.68), yBotEff, Math.cos(a1) * (rBot * 0.68)];

    const outL: Vec3Tuple = [Math.sin(a0 + 0.2), 0.15, Math.cos(a0 + 0.2)];
    const outR: Vec3Tuple = [Math.sin(a1 - 0.2), 0.15, Math.cos(a1 - 0.2)];

    b.addDoubleTri(ptTop, v0Mid, crMid, outL, 0.003, sc.crown, pal.paperAgedMid, pBone);
    b.addDoubleTri(ptTop, crMid, v1Mid, outR, 0.003, sc.mid, pal.paperAgedMid, pBone);
    b.addDoubleQuad(v0Mid, v0Bot, crBot, crMid, outL, 0.003, sc.mid, pal.paperAgedMid, pBone, [false, true, false, false], pal.cutEdge, true);
    b.addDoubleQuad(crMid, crBot, v1Bot, v1Mid, outR, 0.003, sc.skirt, pal.paperAgedMid, pBone, [false, true, false, false], pal.cutEdge, true);

    b.addBeam(
      [Math.sin(a0) * 0.042, yMid - 0.02, Math.cos(a0) * 0.042],
      [Math.sin(a0) * 0.062, yBot - 0.028, Math.cos(a0) * 0.062],
      0.0045,
      0.0038,
      4,
      pal.bambooWood,
      pal.bambooDark,
      pBone,
    );

    if (stage >= 3) {
      const scPeak: Vec3Tuple = [Math.sin(aCrease) * (rBot + 0.012), yBotEff - 0.036, Math.cos(aCrease) * (rBot + 0.012)];
      b.addDoubleTri(v0Bot, scPeak, crBot, outL, 0.0025, pal.moonAqua, pal.moonWhite, pBone, [true, true, false], pal.cutEdge, true);
      b.addDoubleTri(crBot, scPeak, v1Bot, outR, 0.0025, pal.moonWhite, pal.moonAqua, pBone, [false, true, true], pal.cutEdge, true);
    }
  }

  const tieCol = stage >= 5 ? pal.brickRed : stage >= 2 ? pal.mossGreen : pal.ropeKnot;
  b.addBeam([0, 0.51, 0], [0, 0.545, 0], 0.073, 0.071, 8, tieCol, pal.cutEdge, B_RUNNER);
}

function buildGlideUmbrella(
  b: UmbrellaBuilder,
  stage: UmbrellaStage,
  cfg: CoreUmbrellaConfig,
): void {
  const pal = cfg.palette;
  const halfSpan = cfg.glideSpan * 0.5;
  const halfDepth = cfg.glideDepth * 0.5;
  const gripX = cfg.glideGripHalfSpan;
  const wrappedHandle = stage >= 5;

  const handleTopY = 0.27;
  const gripZ = 0.05;
  b.addCurvedJHandle(-gripX, handleTopY, gripZ, -0.78, 0.62, 0.017, wrappedHandle, pal, B_HANDLE_L);
  b.addCurvedJHandle(gripX, handleTopY, gripZ, 0.78, 0.62, 0.017, wrappedHandle, pal, B_HANDLE_R);

  const hub: Vec3Tuple = [0, 0.86, 0.02];
  b.addBeam([0, 0.50, 0.04], [0, 0.90, 0.02], 0.012, 0.015, 5, pal.bambooWood, pal.bambooDark, B_SHAFT);
  b.addBeam([0, 0.835, 0.02], [0, 0.885, 0.02], 0.038, 0.036, 6, pal.ropeKnot, pal.paperTeaStain, B_HUB);

  for (const sign of [-1, 1] as const) {
    const hBone = sign < 0 ? B_HANDLE_L : B_HANDLE_R;
    const elbow: Vec3Tuple = [sign * (gripX * 0.72), 0.56, 0.04];
    const hTop: Vec3Tuple = [sign * gripX, handleTopY, gripZ];
    b.addBeam(hub, elbow, 0.014, 0.013, 4, pal.bambooWood, pal.bambooDark, B_HUB, false, false);
    b.addBeam(elbow, hTop, 0.013, 0.014, 4, pal.bambooWood, pal.bambooDark, hBone, false, true);
    b.addBeam(
      [elbow[0] - sign * 0.015, elbow[1] + 0.012, elbow[2]],
      [elbow[0] + sign * 0.015, elbow[1] - 0.015, elbow[2]],
      0.023,
      0.023,
      5,
      pal.ropeKnot,
      pal.paperTeaStain,
      hBone,
    );
  }

  const wingStations: Vec3Tuple[] = [
    [-halfSpan, 0.45, -halfDepth * 0.92],
    [-halfSpan * 0.72, 0.68, halfDepth * 0.28],
    [-halfSpan * 0.08, 0.75, halfDepth],
    [halfSpan * 0.68, 0.69, halfDepth * 0.30],
    [halfSpan, 0.45, -halfDepth * 0.92],
    [halfSpan * 0.46, 0.60, -halfDepth],
    [-halfSpan * 0.46, 0.60, -halfDepth],
  ];

  const panelSpecs: Array<{ inner: string; outer: string; trim: string; bone: number }> = [
    {
      inner: stage >= 6 ? pal.honeyLight : stage >= 3 ? pal.paperAgedLight : pal.paperTeaStain,
      outer: stage >= 6 ? pal.honeyGold : pal.paperAgedMid,
      trim: stage >= 2 ? pal.mossGreen : pal.cutEdge,
      bone: B_WING_L,
    },
    {
      inner: stage >= 2 ? pal.mossGreen : pal.paperAgedLight,
      outer: stage >= 2 ? pal.mossDark : pal.paperAgedMid,
      trim: stage >= 2 ? pal.mossGreen : pal.cutEdge,
      bone: B_WING_L,
    },
    {
      inner: stage >= 3 ? pal.moonWhite : pal.paperAgedLight,
      outer: stage >= 3 ? '#EAE4D7' : pal.paperTeaStain,
      trim: stage >= 3 ? '#58B4C4' : pal.cutEdge,
      bone: B_WING_R,
    },
    {
      inner: stage >= 4 ? pal.smokyPurple : stage >= 3 ? pal.paperAgedLight : pal.paperAgedMid,
      outer: stage >= 4 ? pal.purpleDark : pal.paperAgedMid,
      trim: stage >= 4 ? pal.smokyPurple : pal.cutEdge,
      bone: B_WING_R,
    },
    {
      inner: stage >= 5 ? pal.brickLight : pal.paperAgedLight,
      outer: stage >= 5 ? pal.brickRed : pal.paperTeaStain,
      trim: stage >= 5 ? pal.brickDark : pal.cutEdge,
      bone: B_WING_R,
    },
    {
      inner: stage >= 6 ? pal.honeyGold : pal.paperAgedLight,
      outer: stage >= 6 ? pal.honeyLight : pal.paperAgedMid,
      trim: stage >= 6 ? pal.mossGreen : pal.cutEdge,
      bone: B_WING_L,
    },
  ];

  const panelPairs: Array<[number, number, number]> = [
    [0, 1, 0],
    [1, 2, 1],
    [2, 3, 2],
    [3, 4, 3],
    [4, 5, 4],
    [6, 0, 5],
  ];

  for (const [iA, iB, specIdx] of panelPairs) {
    const pA = wingStations[iA], pB = wingStations[iB];
    const spec = panelSpecs[specIdx];
    const midA = lerp3(hub, pA, 0.56);
    const midB = lerp3(hub, pB, 0.56);
    midA[1] += 0.036;
    midB[1] += 0.036;

    let upN = cross3(sub3(pA, hub), sub3(pB, hub));
    if (upN[1] < 0) upN = scale3(upN, -1);
    if (Math.hypot(upN[0], upN[1], upN[2]) < 1e-5) upN = [0, 1, 0];

    b.addDoubleTri(hub, midA, midB, upN, 0.004, spec.inner, pal.paperAgedMid, spec.bone);
    const trimA = lerp3(hub, pA, 0.91);
    const trimB = lerp3(hub, pB, 0.91);
    trimA[1] += 0.008;
    trimB[1] += 0.008;
    b.addDoubleQuad(midA, trimA, trimB, midB, upN, 0.004, spec.outer, pal.paperAgedMid, spec.bone);
    b.addDoubleQuad(trimA, pA, pB, trimB, upN, 0.0042, spec.trim, spec.outer, spec.bone, [false, true, false, false], pal.cutEdge, true);
  }

  const rearUp: Vec3Tuple = [0, 0.95, -0.22];
  b.addDoubleTri(
    hub,
    lerp3(hub, wingStations[5], 0.62),
    lerp3(hub, wingStations[6], 0.62),
    rearUp,
    0.004,
    stage >= 5 ? pal.brickRed : pal.paperAgedMid,
    pal.paperAgedMid,
    B_HUB,
    [false, true, false],
    pal.cutEdge,
    true,
  );

  for (let i = 0; i < wingStations.length; i++) {
    const pTip = wingStations[i];
    const sBone = pTip[0] < -0.05 ? B_WING_L : pTip[0] > 0.05 ? B_WING_R : B_HUB;
    const midS = lerp3(hub, pTip, 0.56);
    midS[1] += 0.037;
    const tipExt = add3(pTip, scale3(norm3(sub3(pTip, hub)), 0.024));
    b.addBeam(hub, midS, 0.0105, 0.009, 4, pal.bambooWood, pal.bambooDark, sBone, false, false);
    b.addBeam(midS, tipExt, 0.009, 0.0075, 4, pal.bambooWood, pal.bambooDark, sBone, false, true);

    b.addBeam(lerp3(hub, pTip, 0.94), lerp3(hub, pTip, 1.01), 0.02, 0.019, 5, pal.ropeKnot, pal.paperTeaStain, sBone);

    for (const t of [0.34, 0.68]) {
      const sp = lerp3(hub, pTip, t);
      sp[1] += t < 0.6 ? 0.03 : 0.022;
      b.addStitchBar(
        [sp[0] - 0.014, sp[1] + 0.006, sp[2] - 0.01],
        [sp[0] + 0.014, sp[1] + 0.006, sp[2] + 0.01],
        [0, 1, 0],
        0.0045,
        0.0035,
        pal.cutEdge,
        sBone,
      );
    }
  }

  b.addBeam(wingStations[6], hub, 0.008, 0.01, 4, pal.bambooDark, pal.bambooWood, B_WING_L, false, false);
  b.addBeam(wingStations[5], hub, 0.008, 0.01, 4, pal.bambooDark, pal.bambooWood, B_WING_R, false, false);

  const lGripAnchor: Vec3Tuple = [-gripX, handleTopY - 0.04, gripZ];
  const rGripAnchor: Vec3Tuple = [gripX, handleTopY - 0.04, gripZ];
  b.addBeam(lGripAnchor, lerp3(hub, wingStations[0], 0.88), 0.0042, 0.0038, 3, pal.ropeKnot, pal.paperTeaStain, B_WING_L, false, false);
  b.addBeam(lGripAnchor, lerp3(hub, wingStations[1], 0.82), 0.0042, 0.0038, 3, pal.ropeKnot, pal.paperTeaStain, B_WING_L, false, false);
  b.addBeam(rGripAnchor, lerp3(hub, wingStations[4], 0.88), 0.0042, 0.0038, 3, pal.ropeKnot, pal.paperTeaStain, B_WING_R, false, false);
  b.addBeam(rGripAnchor, lerp3(hub, wingStations[3], 0.82), 0.0042, 0.0038, 3, pal.ropeKnot, pal.paperTeaStain, B_WING_R, false, false);
}

function createUmbrellaMaterial(
  cacheKey: string,
  roughness: number,
  uniforms: { uTelegraph: { value: number }; uHitFlash: { value: number } },
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
  mat.name = cacheKey;
  mat.userData.uniforms = uniforms;
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.fragmentShader = 'uniform float uTelegraph;\nuniform float uHitFlash;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float tg=clamp(uTelegraph,0.0,1.0);if(tg>0.0001){outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.16,0.82,0.52)+vec3(0.42,0.19,0.04),tg*0.68);}
       float hf=clamp(uHitFlash,0.0,1.0);if(hf>0.0001){outgoingLight=mix(outgoingLight,vec3(0.980,0.965,0.933),hf*0.88);}
       #include <opaque_fragment>`,
    );
  };
  return mat;
}

export class CoreUmbrellaRig {
  public readonly root: THREE.Group;
  public readonly config: CoreUmbrellaConfig;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly surfaceMesh: THREE.SkinnedMesh;
  public readonly cutEdgeMesh: THREE.SkinnedMesh;
  public readonly bones: Record<UmbrellaBoneName, THREE.Bone>;
  public readonly sockets: Record<UmbrellaSocketName, THREE.Object3D>;
  public skeleton!: THREE.Skeleton;

  private readonly boneList: THREE.Bone[];
  private readonly feedbackUniforms = { uTelegraph: { value: 0 }, uHitFlash: { value: 0 } };
  private stage: UmbrellaStage;
  private posture: UmbrellaPosture;
  private activeClip: UmbrellaClipName = 'open_idle';
  private clipTime = 0;
  private currentTriangleCount = 0;
  private disposed = false;

  public constructor(options?: DeepPartial<CoreUmbrellaConfig>) {
    this.config = mergeUmbrellaConfig(DEFAULT_CORE_UMBRELLA_CONFIG, options);
    this.stage = this.config.initialStage;
    this.posture = this.config.initialPosture;

    this.root = new THREE.Group();
    this.root.name = 'A064_core_umbrella';
    this.root.position.set(0, 0, 0);

    const rootGround = new THREE.Bone(); rootGround.name = 'root_ground';
    const shaftCore = new THREE.Bone(); shaftCore.name = 'shaft_core'; rootGround.add(shaftCore);
    const runnerCollar = new THREE.Bone(); runnerCollar.name = 'runner_collar'; shaftCore.add(runnerCollar);
    const canopyHub = new THREE.Bone(); canopyHub.name = 'canopy_hub'; shaftCore.add(canopyHub);
    const wingLeft = new THREE.Bone(); wingLeft.name = 'wing_left'; canopyHub.add(wingLeft);
    const wingRight = new THREE.Bone(); wingRight.name = 'wing_right'; canopyHub.add(wingRight);
    const handleLeft = new THREE.Bone(); handleLeft.name = 'handle_left'; shaftCore.add(handleLeft);
    const handleRight = new THREE.Bone(); handleRight.name = 'handle_right'; shaftCore.add(handleRight);

    this.bones = {
      root_ground: rootGround,
      shaft_core: shaftCore,
      runner_collar: runnerCollar,
      canopy_hub: canopyHub,
      wing_left: wingLeft,
      wing_right: wingRight,
      handle_left: handleLeft,
      handle_right: handleRight,
    };
    this.boneList = [rootGround, shaftCore, runnerCollar, canopyHub, wingLeft, wingRight, handleLeft, handleRight];

    const mkSocket = (name: UmbrellaSocketName, parent: THREE.Object3D): THREE.Object3D => {
      const o = new THREE.Object3D(); o.name = name; parent.add(o); return o;
    };
    this.sockets = {
      ground: mkSocket('ground', rootGround),
      gripCenter: mkSocket('gripCenter', shaftCore),
      gripL: mkSocket('gripL', handleLeft),
      gripR: mkSocket('gripR', handleRight),
      canopyApex: mkSocket('canopyApex', canopyHub),
      ferruleTip: mkSocket('ferruleTip', canopyHub),
      trailOrigin: mkSocket('trailOrigin', canopyHub),
    };

    this.surfaceMaterial = createUmbrellaMaterial('ripple-a064-umbrella-surface-v1', 0.91, this.feedbackUniforms);
    this.cutEdgeMaterial = createUmbrellaMaterial('ripple-a064-umbrella-cutedge-v1', 0.85, this.feedbackUniforms);

    this.surfaceMesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.surfaceMaterial);
    this.surfaceMesh.name = 'core_umbrella_surface';
    this.surfaceMesh.castShadow = true;
    this.surfaceMesh.receiveShadow = true;
    this.surfaceMesh.frustumCulled = false;

    this.cutEdgeMesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.cutEdgeMaterial);
    this.cutEdgeMesh.name = 'core_umbrella_cut_edge';
    this.cutEdgeMesh.receiveShadow = true;
    this.cutEdgeMesh.frustumCulled = false;

    this.surfaceMesh.add(rootGround);
    this.root.add(this.surfaceMesh, this.cutEdgeMesh);

    this.rebuildActiveGeometry();
  }

  private configureBonesAndSocketsForPosture(posture: UmbrellaPosture): void {
    const H = this.config.standingHeight;
    const gx = this.config.glideGripHalfSpan;
    for (const bone of this.boneList) {
      bone.position.set(0, 0, 0);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.root.position.set(0, 0, 0);

    if (posture === 'glide') {
      this.bones.runner_collar.position.set(0, 0.58, 0);
      this.bones.canopy_hub.position.set(0, 0.86, 0.02);
      this.bones.wing_left.position.set(-0.08, 0, 0);
      this.bones.wing_right.position.set(0.08, 0, 0);
      this.bones.handle_left.position.set(-gx, 0.14, 0.05);
      this.bones.handle_right.position.set(gx, 0.14, 0.05);

      this.sockets.ground.position.set(0, 0, 0);
      this.sockets.gripCenter.position.set(0, 0.52, 0.04);
      this.sockets.gripL.position.set(0, -0.04, 0);
      this.sockets.gripR.position.set(0, -0.04, 0);
      this.sockets.canopyApex.position.set(0, 0.02, 0);
      this.sockets.ferruleTip.position.set(0, 0.04, 0);
      this.sockets.trailOrigin.position.set(0, -0.26, -0.52);
    } else {
      const hubY = H - 0.068;
      this.bones.runner_collar.position.set(0, posture === 'folded' ? 0.52 : 0.56, 0);
      this.bones.canopy_hub.position.set(0, hubY, 0);
      this.bones.wing_left.position.set(-0.04, 0, 0);
      this.bones.wing_right.position.set(0.04, 0, 0);
      this.bones.handle_left.position.set(0, 0.12, 0);
      this.bones.handle_right.position.set(0, 0.12, 0);

      this.sockets.ground.position.set(0, 0, 0);
      this.sockets.gripCenter.position.set(0, 0.22, 0);
      this.sockets.gripL.position.set(-0.02, 0.04, 0);
      this.sockets.gripR.position.set(0.02, 0.04, 0);
      this.sockets.canopyApex.position.set(0, 0.008, 0);
      this.sockets.ferruleTip.position.set(0, H + 0.005 - hubY, 0);
      this.sockets.trailOrigin.position.set(0, -0.22, -0.35);
    }
  }

  private rebuildActiveGeometry(): void {
    if (this.disposed) return;
    this.configureBonesAndSocketsForPosture(this.posture);
    this.root.updateMatrixWorld(true);

    const builder = new UmbrellaBuilder();
    if (this.posture === 'folded') {
      buildFoldedUmbrella(builder, this.stage, this.config);
      this.activeClip = 'folded_idle';
    } else if (this.posture === 'open') {
      buildOpenUmbrella(builder, this.stage, this.config);
      this.activeClip = 'open_idle';
    } else {
      buildGlideUmbrella(builder, this.stage, this.config);
      this.activeClip = 'glide_soar';
    }

    const built = builder.build();
    this.currentTriangleCount = built.totalTriangles;

    const prevSurf = this.surfaceMesh.geometry;
    const prevEdge = this.cutEdgeMesh.geometry;
    if (this.skeleton) this.skeleton.dispose();

    this.surfaceMesh.geometry = built.surfaceGeometry;
    this.cutEdgeMesh.geometry = built.cutEdgeGeometry;
    prevSurf.dispose();
    prevEdge.dispose();

    this.skeleton = new THREE.Skeleton(this.boneList);
    this.surfaceMesh.bind(this.skeleton);
    this.cutEdgeMesh.bind(this.skeleton);
    this.skeleton.update();
  }

  public setStage(stage: UmbrellaStage): void {
    const next = clampStage(stage);
    if (next === this.stage) return;
    this.stage = next;
    this.rebuildActiveGeometry();
  }

  public getStage(): UmbrellaStage { return this.stage; }
  public getStageSpec(): UmbrellaStageSpec { return UMBRELLA_STAGES[this.stage - 1]; }

  public setPosture(posture: UmbrellaPosture): void {
    if (posture === this.posture) return;
    this.posture = posture;
    this.clipTime = 0;
    this.rebuildActiveGeometry();
  }

  public getPosture(): UmbrellaPosture { return this.posture; }

  public setStageAndPosture(stage: UmbrellaStage, posture: UmbrellaPosture): void {
    const nextStage = clampStage(stage);
    if (nextStage === this.stage && posture === this.posture) return;
    this.stage = nextStage;
    this.posture = posture;
    this.clipTime = 0;
    this.rebuildActiveGeometry();
  }

  public getTriangleCount(): number { return this.currentTriangleCount; }

  public playClip(clip: UmbrellaClipName): void {
    this.activeClip = clip;
    this.clipTime = 0;
  }

  public update(dtSec: number): void {
    if (this.disposed || !Number.isFinite(dtSec) || dtSec <= 0) return;
    const dt = Math.min(dtSec, 0.1);
    this.clipTime += dt;

    if (this.activeClip === 'glide_soar' || this.posture === 'glide') {
      const flap = Math.sin(this.clipTime * 2.8) * 0.025;
      this.bones.wing_left.rotation.set(0, 0, flap);
      this.bones.wing_right.rotation.set(0, 0, -flap);
      this.bones.canopy_hub.rotation.set(Math.cos(this.clipTime * 2.1) * 0.012, 0, Math.sin(this.clipTime * 1.4) * 0.015);
    } else if (this.activeClip === 'open_unfurl') {
      const s = Math.max(0.75, Math.min(1.06, 1 - Math.exp(-this.clipTime * 8) * Math.cos(this.clipTime * 16) * 0.18));
      this.bones.canopy_hub.scale.set(s, 1, s);
      if (this.clipTime > 0.65) {
        this.bones.canopy_hub.scale.set(1, 1, 1);
        this.activeClip = 'open_idle';
      }
    } else {
      const breeze = Math.sin(this.clipTime * 2.0) * 0.014;
      this.bones.canopy_hub.rotation.set(breeze, 0, breeze * 0.6);
      this.bones.wing_left.rotation.set(0, 0, breeze * 0.5);
      this.bones.wing_right.rotation.set(0, 0, -breeze * 0.5);
    }

    this.root.position.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
    this.skeleton.update();
  }

  public setSurfaceFeedback(fb: Partial<SurfaceFeedbackState>): void {
    if (fb.telegraph !== undefined) this.feedbackUniforms.uTelegraph.value = clamp01(fb.telegraph);
    if (fb.hitFlash !== undefined) this.feedbackUniforms.uHitFlash.value = clamp01(fb.hitFlash);
  }
  public setTelegraph(v: number): void { this.feedbackUniforms.uTelegraph.value = clamp01(v); }
  public setHitFlash(v: number): void { this.feedbackUniforms.uHitFlash.value = clamp01(v); }
  public getSurfaceFeedback(): SurfaceFeedbackState {
    return { telegraph: this.feedbackUniforms.uTelegraph.value, hitFlash: this.feedbackUniforms.uHitFlash.value };
  }

  public computeMinWorldY(): number {
    this.root.updateMatrixWorld(true);
    this.skeleton.update();
    const v = new THREE.Vector3();
    let minY = Infinity;
    for (const mesh of [this.surfaceMesh, this.cutEdgeMesh]) {
      const count = mesh.geometry.getAttribute('position').count;
      for (let i = 0; i < count; i++) {
        mesh.getVertexPosition(i, v);
        v.applyMatrix4(mesh.matrixWorld);
        if (v.y < minY) minY = v.y;
      }
    }
    return minY;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.surfaceMesh.geometry.dispose();
    this.cutEdgeMesh.geometry.dispose();
    this.skeleton.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createCoreUmbrellaRig(options?: DeepPartial<CoreUmbrellaConfig>): CoreUmbrellaRig {
  return new CoreUmbrellaRig(options);
}
