import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type CampfireState = 'unlit' | 'ember' | 'lit';

export type CampAndBenchVariant = 'combo' | 'bench-only' | 'campfire-only';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type CampAndBenchSocketName =
  | 'ground'
  | 'seatCenter'
  | 'seatLeft'
  | 'seatRight'
  | 'paperPlane'
  | 'fireCore'
  | 'smokeTop';

export type CampAndBenchBoneName =
  | 'root_ground'
  | 'bench_root'
  | 'paper_plane'
  | 'campfire_root'
  | 'flame_outer'
  | 'flame_core';

export interface CampAndBenchBoneDef {
  name: string;
  parent: string | null;
  position: [number, number, number];
}

export interface CampAndBenchSocketDef {
  bone: CampAndBenchBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface CampAndBenchAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  envCode: string;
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
  defaults: {
    variant: CampAndBenchVariant;
    campState: CampfireState;
    paperPlaneVisible: boolean;
  };
  palette: Record<string, string>;
  proportions: {
    benchWidth: number;
    benchSeatHeight: number;
    benchSeatDepth: number;
    benchBackHeight: number;
    benchBackReclineRad: number;
    benchLegSpanX: number;
    paperCutThickness: number;
    paperPlaneLength: number;
    paperPlaneSpan: number;
    campfireOuterRadius: number;
    campfireStoneHeight: number;
    campfireFlameHeight: number;
  };
  bones: CampAndBenchBoneDef[];
  sockets: Record<CampAndBenchSocketName, CampAndBenchSocketDef>;
  motion: {
    flameFlickerHz: number;
    flameSwayRad: number;
    flameBreathAmp: number;
    planeBreezeHz: number;
    planeRockRad: number;
    planeLiftAmp: number;
  };
  navigation: {
    benchBox: {
      center: [number, number, number];
      size: [number, number, number];
    };
    campfireCylinder: {
      center: [number, number, number];
      radius: number;
      height: number;
    };
  };
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<DeepPartial<U>>
    : T[K] extends ReadonlyArray<infer U>
      ? ReadonlyArray<DeepPartial<U>>
      : T[K] extends object
        ? DeepPartial<T[K]>
        : T[K];
};

export interface SurfaceFeedbackState {
  /** Game-controlled warm-orange telegraph rim intensity in [0, 1]. Defaults to 0. */
  telegraph?: number;
  /** Game-controlled hit flash mix in [0, 1]. Defaults to 0. */
  hitFlash?: number;
}

export interface PropBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
  drawCalls: number;
}

export interface CampNavigationCollider {
  readonly id: 'bench' | 'campfire';
  readonly shape: 'obb' | 'cylinder';
  readonly center: readonly [number, number, number];
  readonly size?: readonly [number, number, number];
  readonly radius?: number;
  readonly height?: number;
  readonly yawRad: number;
  readonly blocksMovement: boolean;
}

export interface CampNavigationProxy {
  readonly assetId: string;
  readonly variant: CampAndBenchVariant;
  readonly groundY: number;
  readonly colliders: readonly CampNavigationCollider[];
}

export const COMPASS_YAW_RAD: Record<CompassDirection8, number> = {
  S: 0,
  SE: Math.PI * 0.25,
  E: Math.PI * 0.5,
  NE: Math.PI * 0.75,
  N: Math.PI,
  NW: -Math.PI * 0.75,
  W: -Math.PI * 0.5,
  SW: -Math.PI * 0.25
};

const DEFAULT_SPEC = assetSpecJson as unknown as CampAndBenchAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

type GlowRole = 'static' | 'charcoal' | 'flameOuter' | 'flameCore' | 'flameEdge';

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isFiniteNum(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function deepMergeValue<T>(base: T, override: unknown): T {
  if (override === undefined || override === null) {
    if (Array.isArray(base)) {
      return base.map((item) => deepMergeValue(item, undefined)) as unknown as T;
    }
    if (isPlainRecord(base)) {
      const copy: Record<string, unknown> = {};
      for (const k of Object.keys(base)) {
        copy[k] = deepMergeValue(base[k], undefined);
      }
      return copy as T;
    }
    return base;
  }

  if (Array.isArray(base)) {
    if (!Array.isArray(override)) {
      return base.map((item) => deepMergeValue(item, undefined)) as unknown as T;
    }
    return base.map((baseElem, idx) =>
      idx < override.length ? deepMergeValue(baseElem, override[idx]) : deepMergeValue(baseElem, undefined)
    ) as unknown as T;
  }

  if (isPlainRecord(base)) {
    if (!isPlainRecord(override)) {
      return deepMergeValue(base, undefined);
    }
    const merged: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(base), ...Object.keys(override)]);
    for (const k of keys) {
      if (k in base) {
        merged[k] = deepMergeValue(base[k], override[k]);
      } else if (override[k] !== undefined) {
        merged[k] = override[k];
      }
    }
    return merged as T;
  }

  if (typeof base === 'number') {
    return isFiniteNum(override, base) as unknown as T;
  }
  return (typeof override === typeof base ? override : base) as T;
}

function resolveCampAndBenchSpec(custom?: DeepPartial<CampAndBenchAssetSpec>): CampAndBenchAssetSpec {
  const merged = deepMergeValue(DEFAULT_SPEC, custom);

  const explicitBones = new Map<string, DeepPartial<CampAndBenchBoneDef>>();
  if (custom?.bones) {
    for (const b of custom.bones) {
      if (b && typeof b.name === 'string') {
        explicitBones.set(b.name, b);
      }
    }
  }

  merged.bones = DEFAULT_SPEC.bones.map((baseBone) => {
    const ov = explicitBones.get(baseBone.name);
    const pos: [number, number, number] = ov?.position
      ? [
          isFiniteNum(ov.position[0], baseBone.position[0]),
          isFiniteNum(ov.position[1], baseBone.position[1]),
          isFiniteNum(ov.position[2], baseBone.position[2])
        ]
      : [baseBone.position[0], baseBone.position[1], baseBone.position[2]];

    return {
      name: baseBone.name,
      parent: ov && ov.parent !== undefined ? (ov.parent ?? null) : baseBone.parent,
      position: pos
    };
  });

  return merged;
}

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: {
    flatShading: boolean;
    roughness: number;
    isCutEdge: boolean;
    cacheKey: string;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.02,
    emissive: opts.isCutEdge ? new THREE.Color(0x241f1a) : new THREE.Color(0x000000),
    emissiveIntensity: opts.isCutEdge ? 0.18 : 0.0
  });

  const edgeBoost = opts.isCutEdge ? '1.0' : '0.0';
  mat.userData.surfaceUniforms = uniforms;
  mat.customProgramCacheKey = () => opts.cacheKey;

  mat.onBeforeCompile = (shader) => {
    const u = (mat.userData.surfaceUniforms as SurfaceUniforms | undefined) ?? uniforms;
    shader.uniforms.uTelegraph = u.uTelegraph;
    shader.uniforms.uHitFlash = u.uHitFlash;
    shader.uniforms.uTelegraphColor = u.uTelegraphColor;
    shader.uniforms.uHitFlashColor = u.uHitFlashColor;

    shader.vertexShader =
      `attribute float aFeedbackMask;\nattribute float aSelfIllum;\nvarying float vFeedbackMask;\nvarying float vSelfIllum;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvFeedbackMask = aFeedbackMask;\nvSelfIllum = aSelfIllum;`
      );

    let frag =
      `uniform float uTelegraph;\nuniform float uHitFlash;\nuniform vec3 uTelegraphColor;\nuniform vec3 uHitFlashColor;\nvarying float vFeedbackMask;\nvarying float vSelfIllum;\n` +
      shader.fragmentShader;

    if (frag.includes('#include <opaque_fragment>')) {
      frag = frag.replace(
        '#include <opaque_fragment>',
        `
        if (vFeedbackMask < 0.5) {
          outgoingLight = diffuseColor.rgb;
        } else if (vSelfIllum > 0.001) {
          vec3 selfLit = diffuseColor.rgb * (1.08 + 0.32 * vSelfIllum);
          outgoingLight = mix(outgoingLight, max(outgoingLight, selfLit), clamp(vSelfIllum, 0.0, 1.0));
        }
        #include <opaque_fragment>
        `
      );
    }

    shader.fragmentShader = frag.replace(
      '#include <dithering_fragment>',
      `
      if (vFeedbackMask >= 0.5) {
        if (uTelegraph > 0.001) {
          vec3 viewDir = normalize(vViewPosition);
          float ndv = clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0);
          float rim = pow(1.0 - ndv, 1.85);
          float cutOutline = mix(rim, max(rim, 0.72), ${edgeBoost});
          float wTel = clamp(uTelegraph, 0.0, 1.0);
          gl_FragColor.rgb += uTelegraphColor * cutOutline * wTel * 1.45;
        }
        if (uHitFlash > 0.001) {
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
        }
      }
      #include <dithering_fragment>
      `
    );
  };

  return mat;
}

interface RawPartData {
  surfPos: number[];
  surfCol: number[];
  surfRole: GlowRole[];
  edgePos: number[];
  edgeCol: number[];
  edgeRole: GlowRole[];
}

function createEmptyPart(): RawPartData {
  return {
    surfPos: [],
    surfCol: [],
    surfRole: [],
    edgePos: [],
    edgeCol: [],
    edgeRole: []
  };
}

function pushOrientedTriTo(
  posArr: number[],
  colArr: number[],
  roleArr: GlowRole[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  col: THREE.Color,
  expectedOutward: THREE.Vector3,
  role: GlowRole = 'static'
): void {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const acx = c.x - a.x;
  const acy = c.y - a.y;
  const acz = c.z - a.z;
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  const area2 = nx * nx + ny * ny + nz * nz;
  if (area2 <= 1e-14) return;

  if (nx * expectedOutward.x + ny * expectedOutward.y + nz * expectedOutward.z >= 0) {
    posArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  } else {
    posArr.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
  }
  for (let k = 0; k < 3; k++) {
    colArr.push(col.r, col.g, col.b);
    roleArr.push(role);
  }
}

function pushOrientedQuadTo(
  posArr: number[],
  colArr: number[],
  roleArr: GlowRole[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  col: THREE.Color,
  expectedOutward: THREE.Vector3,
  role: GlowRole = 'static'
): void {
  pushOrientedTriTo(posArr, colArr, roleArr, a, b, c, col, expectedOutward, role);
  pushOrientedTriTo(posArr, colArr, roleArr, a, c, d, col, expectedOutward, role);
}

interface DynamicGeometryBinding {
  geom: THREE.BufferGeometry;
  baseColors: Float32Array;
  roles: GlowRole[];
}

function mergeTwoGroupGeometries(
  parts: RawPartData[],
  feedbackMask = 1.0
): DynamicGeometryBinding {
  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const surfRole: GlowRole[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];
  const edgeRole: GlowRole[] = [];

  for (const p of parts) {
    for (let i = 0; i < p.surfPos.length; i++) surfPos.push(p.surfPos[i]);
    for (let i = 0; i < p.surfCol.length; i++) surfCol.push(p.surfCol[i]);
    for (let i = 0; i < p.surfRole.length; i++) surfRole.push(p.surfRole[i]);

    for (let i = 0; i < p.edgePos.length; i++) edgePos.push(p.edgePos[i]);
    for (let i = 0; i < p.edgeCol.length; i++) edgeCol.push(p.edgeCol[i]);
    for (let i = 0; i < p.edgeRole.length; i++) edgeRole.push(p.edgeRole[i]);
  }

  const totalVerts = (surfPos.length + edgePos.length) / 3;
  const posBuf = new Float32Array(surfPos.length + edgePos.length);
  posBuf.set(surfPos, 0);
  posBuf.set(edgePos, surfPos.length);

  const colBuf = new Float32Array(surfCol.length + edgeCol.length);
  colBuf.set(surfCol, 0);
  colBuf.set(edgeCol, surfCol.length);

  const baseColors = new Float32Array(colBuf);
  const roles: GlowRole[] = [...surfRole, ...edgeRole];

  const fbBuf = new Float32Array(totalVerts);
  fbBuf.fill(feedbackMask);

  const illumBuf = new Float32Array(totalVerts);
  illumBuf.fill(0);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(posBuf, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colBuf, 3));
  geom.setAttribute('aFeedbackMask', new THREE.BufferAttribute(fbBuf, 1));
  geom.setAttribute('aSelfIllum', new THREE.BufferAttribute(illumBuf, 1));

  geom.clearGroups();
  if (edgePos.length > 0) {
    geom.addGroup(0, surfPos.length / 3, 0);
    geom.addGroup(surfPos.length / 3, edgePos.length / 3, 1);
  } else {
    geom.addGroup(0, surfPos.length / 3, 0);
  }

  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  return { geom, baseColors, roles };
}

function addCardstockBox(
  dst: RawPartData,
  size: [number, number, number],
  matrix: THREE.Matrix4,
  opts: {
    colTop: THREE.Color;
    colSide: THREE.Color;
    colBottom: THREE.Color;
    colEdge: THREE.Color;
    cutFaces: Array<'+x' | '-x' | '+y' | '-y' | '+z' | '-z'>;
    clampBottomY0?: boolean;
  }
): void {
  const [sx, sy, sz] = size;
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;

  const corners = [
    new THREE.Vector3(-hx, -hy, -hz),
    new THREE.Vector3(hx, -hy, -hz),
    new THREE.Vector3(hx, -hy, hz),
    new THREE.Vector3(-hx, -hy, hz),
    new THREE.Vector3(-hx, hy, -hz),
    new THREE.Vector3(hx, hy, -hz),
    new THREE.Vector3(hx, hy, hz),
    new THREE.Vector3(-hx, hy, hz)
  ].map((p) => {
    p.applyMatrix4(matrix);
    if (opts.clampBottomY0 && p.y < 0) {
      p.y = 0;
    }
    return p;
  });

  if (opts.clampBottomY0) {
    for (let i = 0; i < 4; i++) {
      corners[i].y = 0;
    }
  }

  const center = new THREE.Vector3();
  for (const c of corners) center.add(c);
  center.multiplyScalar(1 / 8);

  const cutSet = new Set(opts.cutFaces);
  const faces: Array<{
    tag: '+x' | '-x' | '+y' | '-y' | '+z' | '-z';
    idx: [number, number, number, number];
    baseCol: THREE.Color;
  }> = [
    { tag: '+y', idx: [4, 7, 6, 5], baseCol: opts.colTop },
    { tag: '-y', idx: [0, 1, 2, 3], baseCol: opts.colBottom },
    { tag: '+z', idx: [3, 2, 6, 7], baseCol: opts.colSide },
    { tag: '-z', idx: [1, 0, 4, 5], baseCol: opts.colSide },
    { tag: '+x', idx: [2, 1, 5, 6], baseCol: opts.colSide },
    { tag: '-x', idx: [0, 3, 7, 4], baseCol: opts.colSide }
  ];

  for (const f of faces) {
    const a = corners[f.idx[0]];
    const b = corners[f.idx[1]];
    const c = corners[f.idx[2]];
    const d = corners[f.idx[3]];
    const fCenter = new THREE.Vector3().add(a).add(b).add(c).add(d).multiplyScalar(0.25);
    const outDir = fCenter.sub(center);
    if (outDir.lengthSq() < 1e-12) outDir.set(0, 1, 0);

    if (cutSet.has(f.tag)) {
      pushOrientedQuadTo(dst.edgePos, dst.edgeCol, dst.edgeRole, a, b, c, d, opts.colEdge, outDir, 'static');
    } else {
      pushOrientedQuadTo(dst.surfPos, dst.surfCol, dst.surfRole, a, b, c, d, f.baseCol, outDir, 'static');
    }
  }
}

/**
 * Sea-View Origami Timber Bench (148 triangles, closed watertight manifold, y = 0 grounded):
 * - 2 warm timber seat slats with #FAF6EE warm paper-white cut edges
 * - Slightly reclined dual-rail backrest with mortise-and-tenon protruding pegs
 * - Splayed front/rear timber legs, mortised seat bearers with proud tenons, triangular braces & tie stretcher
 */
function buildSeaViewBenchPart(spec: CampAndBenchAssetSpec): RawPartData {
  const part = createEmptyPart();
  const p = spec.palette;
  const prop = spec.proportions;

  const colTop = new THREE.Color(p.woodWarmTop);
  const colMid = new THREE.Color(p.woodWarmMid);
  const colShade = new THREE.Color(p.woodDeepShadow);
  const colTenon = new THREE.Color(p.woodTenonEnd);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const seatY = prop.benchSeatHeight;
  const legX = prop.benchLegSpanX * 0.5;
  const recline = prop.benchBackReclineRad;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3(1, 1, 1);

  const place = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 => {
    pos.set(x, y, z);
    e.set(rx, ry, rz, 'YXZ');
    q.setFromEuler(e);
    return m.compose(pos, q, scl).clone();
  };

  // 1. Two warm timber seat slats with crisp #FAF6EE die-cut long & end edges (2 x 12 = 24 tris)
  const slatDepth = prop.benchSeatDepth * 0.44;
  addCardstockBox(part, [prop.benchWidth, 0.028, slatDepth], place(0, seatY, 0.105), {
    colTop,
    colSide: colMid,
    colBottom: colShade,
    colEdge,
    cutFaces: ['+z', '+x', '-x']
  });
  addCardstockBox(part, [prop.benchWidth, 0.028, slatDepth], place(0, seatY, -0.095), {
    colTop,
    colSide: colMid,
    colBottom: colShade,
    colEdge,
    cutFaces: ['-z', '+x', '-x']
  });

  // 2. Reclined dual-rail backrest slats with #FAF6EE paper-white cut edges (2 x 12 = 24 tris)
  const railHeights = [seatY + 0.19, prop.benchBackHeight - 0.055];
  for (const ry of railHeights) {
    const dy = ry - seatY;
    const rz = -0.175 - Math.sin(recline) * dy;
    addCardstockBox(part, [prop.benchWidth * 0.96, 0.072, 0.024], place(0, ry, rz, -recline, 0, 0), {
      colTop,
      colSide: colTop,
      colBottom: colMid,
      colEdge,
      cutFaces: ['+y', '-y', '+x', '-x']
    });
  }

  // 3. Left & right trestle frames: rear leg/upright (12), front leg (12), tenon bearer (12), triangular brace (8) -> 2 x 44 = 88 tris
  for (const side of [-1, 1]) {
    const lx = side * legX;

    const rearMidY = prop.benchBackHeight * 0.5;
    addCardstockBox(
      part,
      [0.056, prop.benchBackHeight, 0.056],
      place(lx, rearMidY, -0.195 - Math.sin(recline * 0.55) * (rearMidY - seatY), -recline * 0.55, 0, -side * 0.045),
      {
        colTop: colTenon,
        colSide: colMid,
        colBottom: colShade,
        colEdge,
        cutFaces: ['+y'],
        clampBottomY0: true
      }
    );

    addCardstockBox(
      part,
      [0.056, seatY, 0.056],
      place(lx, seatY * 0.5, 0.155, 0.14, 0, -side * 0.05),
      {
        colTop: colMid,
        colSide: colMid,
        colBottom: colShade,
        colEdge,
        cutFaces: [],
        clampBottomY0: true
      }
    );

    addCardstockBox(
      part,
      [0.074, 0.052, prop.benchSeatDepth + 0.11],
      place(lx, seatY - 0.036, -0.015),
      {
        colTop: colTenon,
        colSide: colMid,
        colBottom: colShade,
        colEdge,
        cutFaces: ['+z', '-z']
      }
    );

    // Closed triangular-prism diagonal timber strut (8 tris)
    const hw = 0.02;
    const fTop = new THREE.Vector3(lx - hw, 0.27, 0.13);
    const fTopR = new THREE.Vector3(lx + hw, 0.27, 0.13);
    const fBot = new THREE.Vector3(lx, 0.22, 0.14);
    const bTop = new THREE.Vector3(lx - hw, 0.16, -0.18);
    const bTopR = new THREE.Vector3(lx + hw, 0.16, -0.18);
    const bBot = new THREE.Vector3(lx, 0.11, -0.17);

    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, fTop, fTopR, bTopR, bTop, colTenon, new THREE.Vector3(0, 1, 0));
    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, fBot, fTop, bTop, bBot, colShade, new THREE.Vector3(-1, -0.4, 0));
    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, fTopR, fBot, bBot, bTopR, colShade, new THREE.Vector3(1, -0.4, 0));
    pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, fTop, fBot, fTopR, colMid, new THREE.Vector3(0, 0, 1));
    pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, bTop, bTopR, bBot, colMid, new THREE.Vector3(0, 0, -1));
  }

  // 4. Long lower mortise-and-tenon tie stretcher protruding proud past both leg frames (12 tris)
  addCardstockBox(
    part,
    [prop.benchLegSpanX + 0.18, 0.046, 0.05],
    place(0, 0.155, -0.03),
    {
      colTop: colTenon,
      colSide: colMid,
      colBottom: colShade,
      colEdge,
      cutFaces: ['+x', '-x']
    }
  );

  return part;
}

/**
 * Reusable folded white origami paper dart airplane (18 triangles) on the `paperPlane` socket.
 */
function buildPaperPlanePart(spec: CampAndBenchAssetSpec): RawPartData {
  const part = createEmptyPart();
  const p = spec.palette;
  const prop = spec.proportions;

  const colWing = new THREE.Color(p.paperPlaneTop);
  const colFold = new THREE.Color(p.paperPlaneFoldShade);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const len = prop.paperPlaneLength;
  const halfSpan = prop.paperPlaneSpan * 0.5;
  const thick = prop.paperCutThickness * 0.65;

  const noseT = new THREE.Vector3(0, 0.016 + thick, len * 0.55);
  const noseB = new THREE.Vector3(0, 0.016, len * 0.55);
  const noseKeel = new THREE.Vector3(0, 0.004, len * 0.44);

  const creaseLT = new THREE.Vector3(-0.011, 0.02 + thick, -len * 0.45);
  const creaseRT = new THREE.Vector3(0.011, 0.02 + thick, -len * 0.45);
  const creaseLB = new THREE.Vector3(-0.011, 0.02, -len * 0.45);
  const creaseRB = new THREE.Vector3(0.011, 0.02, -len * 0.45);
  const tailKeel = new THREE.Vector3(0, 0.002, -len * 0.42);

  const wingLT = new THREE.Vector3(-halfSpan, 0.036 + thick, -len * 0.48);
  const wingLB = new THREE.Vector3(-halfSpan, 0.036, -len * 0.48);
  const wingRT = new THREE.Vector3(halfSpan, 0.036 + thick, -len * 0.48);
  const wingRB = new THREE.Vector3(halfSpan, 0.036, -len * 0.48);

  const upL = new THREE.Vector3(-0.22, 1, 0.05).normalize();
  const upR = new THREE.Vector3(0.22, 1, 0.05).normalize();

  pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, noseT, creaseLT, wingLT, colWing, upL);
  pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, noseB, wingLB, creaseLB, colFold, upL.clone().negate());

  pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, noseT, wingRT, creaseRT, colWing, upR);
  pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, noseB, creaseRB, wingRB, colFold, upR.clone().negate());

  pushOrientedQuadTo(
    part.surfPos,
    part.surfCol,
    part.surfRole,
    noseB,
    noseKeel,
    tailKeel,
    creaseLB,
    colFold,
    new THREE.Vector3(-1, -0.2, 0)
  );
  pushOrientedQuadTo(
    part.surfPos,
    part.surfCol,
    part.surfRole,
    noseB,
    creaseRB,
    tailKeel,
    noseKeel,
    colFold,
    new THREE.Vector3(1, -0.2, 0)
  );
  pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, noseT, creaseRT, creaseLT, colFold, new THREE.Vector3(0, 1, 0));

  pushOrientedQuadTo(part.edgePos, part.edgeCol, part.edgeRole, noseT, wingLT, wingLB, noseB, colEdge, new THREE.Vector3(-1, 0, 0.5));
  pushOrientedQuadTo(part.edgePos, part.edgeCol, part.edgeRole, noseT, noseB, wingRB, wingRT, colEdge, new THREE.Vector3(1, 0, 0.5));
  pushOrientedQuadTo(part.edgePos, part.edgeCol, part.edgeRole, wingLT, creaseLT, creaseLB, wingLB, colEdge, new THREE.Vector3(0, 0, -1));
  pushOrientedQuadTo(part.edgePos, part.edgeCol, part.edgeRole, creaseRT, wingRT, wingRB, creaseRB, colEdge, new THREE.Vector3(0, 0, -1));
  pushOrientedTriTo(part.edgePos, part.edgeCol, part.edgeRole, creaseLB, tailKeel, creaseRB, colEdge, new THREE.Vector3(0, 0, -1));

  return part;
}

/**
 * Stone-Ring Campfire Base (82 triangles, closed watertight manifold, y = 0 grounded):
 * - 6 chunky polyhedral grey-purple / warm-brown hearth boulders
 * - Faceted charcoal & glowing ember mound (`GlowRole = 'charcoal'`)
 * - 3 crossed split firewood wedge logs with bark, cleaved heartwood, and #FAF6EE end-grain cut edges
 */
function buildCampfireBasePart(spec: CampAndBenchAssetSpec): RawPartData {
  const part = createEmptyPart();
  const p = spec.palette;
  const prop = spec.proportions;

  const colStonePTop = new THREE.Color(p.stonePurpleTop);
  const colStonePShade = new THREE.Color(p.stonePurpleShadow);
  const colStoneWTop = new THREE.Color(p.stoneWarmTop);
  const colStoneWShade = new THREE.Color(p.stoneWarmShadow);
  const colAsh = new THREE.Color(p.ashUnlit);
  const colBark = new THREE.Color(p.logBarkDark);
  const colHeart = new THREE.Color(p.logSplitHeart);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  // 1. 6 Chunky chiseled low-poly hearth boulders (6 x 8 = 48 tris, flat base on y = 0)
  const stoneCount = 6;
  const ringR = prop.campfireOuterRadius * 0.87;
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2 + 0.24;
    const isWarm = i % 2 === 1;
    const cTop = isWarm ? colStoneWTop : colStonePTop;
    const cSide = isWarm ? colStoneWShade : colStonePShade;

    const radJitter = ringR * (i % 2 === 0 ? 1.02 : 0.96);
    const h = prop.campfireStoneHeight * (0.86 + 0.2 * ((i * 19) % 3) * 0.5);
    const wTan = 0.146;
    const wRad = 0.092;

    const cx = Math.cos(a) * radJitter;
    const cz = Math.sin(a) * radJitter;
    const rDir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const tDir = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));

    const mkPt = (dr: number, dt: number, py: number): THREE.Vector3 =>
      new THREE.Vector3(cx, py, cz).addScaledVector(rDir, dr).addScaledVector(tDir, dt);

    const b0 = mkPt(-wRad, -wTan, 0);
    const b1 = mkPt(wRad, -wTan * 0.84, 0);
    const b2 = mkPt(wRad, wTan * 0.84, 0);
    const b3 = mkPt(-wRad, wTan, 0);
    const r0 = mkPt(-wRad * 0.12, -wTan * 0.5, h);
    const r1 = mkPt(wRad * 0.08, wTan * 0.5, h * 0.92);

    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, b0, b1, b2, b3, cSide, new THREE.Vector3(0, -1, 0));
    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, b3, r1, r0, b0, cTop, rDir.clone().negate().add(new THREE.Vector3(0, 0.7, 0)));
    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, b1, b2, r1, r0, cSide, rDir.clone().add(new THREE.Vector3(0, 0.6, 0)));
    pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, b0, r0, b1, cTop, tDir.clone().negate().add(new THREE.Vector3(0, 0.4, 0)));
    pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, b2, b3, r1, cSide, tDir.clone().add(new THREE.Vector3(0, 0.4, 0)));
  }

  // 2. Closed 5-sided charcoal & ember mound (10 tris, GlowRole = 'charcoal')
  const bedSegs = 5;
  const bedR = ringR * 0.76;
  const bedApex = new THREE.Vector3(0, 0.072, 0);
  const bedBaseCenter = new THREE.Vector3(0, 0.001, 0);
  const bedRing: THREE.Vector3[] = [];
  for (let i = 0; i < bedSegs; i++) {
    const a = (i / bedSegs) * Math.PI * 2 + 0.35;
    bedRing.push(new THREE.Vector3(Math.cos(a) * bedR, 0.002, Math.sin(a) * bedR));
  }
  for (let i = 0; i < bedSegs; i++) {
    const ni = (i + 1) % bedSegs;
    pushOrientedTriTo(
      part.surfPos,
      part.surfCol,
      part.surfRole,
      bedApex,
      bedRing[i],
      bedRing[ni],
      colAsh,
      new THREE.Vector3(0, 1, 0),
      'charcoal'
    );
    pushOrientedTriTo(
      part.surfPos,
      part.surfCol,
      part.surfRole,
      bedBaseCenter,
      bedRing[ni],
      bedRing[i],
      colAsh,
      new THREE.Vector3(0, -1, 0),
      'charcoal'
    );
  }

  // 3. 3 Crossed split firewood logs (3 x 8 = 24 tris)
  const logAngles = [0.2, 2.25, 4.32];
  for (let i = 0; i < 3; i++) {
    const yaw = logAngles[i];
    const dir = new THREE.Vector3(Math.cos(yaw), 0.36, Math.sin(yaw)).normalize();
    const side = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
    const up = new THREE.Vector3().crossVectors(side, dir).normalize();

    const pStart = new THREE.Vector3().addScaledVector(dir, -0.21).setY(0.032);
    const pEnd = new THREE.Vector3().addScaledVector(dir, 0.16).setY(0.175 + i * 0.014);

    const rLog = 0.042;
    const s0 = pStart.clone().addScaledVector(up, -rLog * 0.7);
    const s1 = pStart.clone().addScaledVector(side, -rLog).addScaledVector(up, rLog * 0.55);
    const s2 = pStart.clone().addScaledVector(side, rLog).addScaledVector(up, rLog * 0.55);

    const e0 = pEnd.clone().addScaledVector(up, -rLog * 0.65);
    const e1 = pEnd.clone().addScaledVector(side, -rLog * 0.92).addScaledVector(up, rLog * 0.5);
    const e2 = pEnd.clone().addScaledVector(side, rLog * 0.92).addScaledVector(up, rLog * 0.5);

    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, s1, s2, e2, e1, colHeart, up);
    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, s0, s1, e1, e0, colBark, side.clone().negate().addScaledVector(up, -0.5));
    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, s2, s0, e0, e2, colBark, side.clone().addScaledVector(up, -0.5));
    pushOrientedTriTo(part.edgePos, part.edgeCol, part.edgeRole, s0, s2, s1, colEdge, dir.clone().negate());
    pushOrientedTriTo(part.edgePos, part.edgeCol, part.edgeRole, e0, e1, e2, colEdge, dir);
  }

  return part;
}

/**
 * Closed 3D folded origami flame pyramid blade (6 triangles: 4 creased flame facets + 2 #FAF6EE cut-edge facets,
 * or 6 pure flame facets when withEdgeFin = false).
 */
function appendOrigamiFlameBlade(
  dst: RawPartData,
  yawRad: number,
  tiltOutRad: number,
  radialOffset: number,
  height: number,
  halfWidth: number,
  colOuter: THREE.Color,
  colInner: THREE.Color,
  colEdge: THREE.Color,
  role: GlowRole,
  withCutEdgeRim: boolean
): void {
  const rDir = new THREE.Vector3(Math.cos(yawRad), 0, Math.sin(yawRad));
  const tDir = new THREE.Vector3(-Math.sin(yawRad), 0, Math.cos(yawRad));
  const axis = new THREE.Vector3(
    Math.cos(yawRad) * Math.sin(tiltOutRad),
    Math.cos(tiltOutRad),
    Math.sin(yawRad) * Math.sin(tiltOutRad)
  ).normalize();

  const root = rDir.clone().multiplyScalar(radialOffset);
  const waist = root.clone().addScaledVector(axis, height * 0.36);
  const tip = root.clone().addScaledVector(axis, height);

  // 4-point diamond waist + root + tip = 8-tri closed octahedron, or 3-point creased triangular spire + root = 6 tris!
  const wOut = waist.clone().addScaledVector(rDir, 0.032);
  const wL = waist.clone().addScaledVector(tDir, -halfWidth).addScaledVector(rDir, -0.012);
  const wR = waist.clone().addScaledVector(tDir, halfWidth).addScaledVector(rDir, -0.012);

  // Upper 3 spire faces + lower 3 base faces = 6 watertight triangles per origami flame tongue!
  pushOrientedTriTo(dst.surfPos, dst.surfCol, dst.surfRole, wL, wOut, tip, colOuter, rDir.clone().addScaledVector(tDir, -0.6), role);
  pushOrientedTriTo(dst.surfPos, dst.surfCol, dst.surfRole, wOut, wR, tip, colOuter, rDir.clone().addScaledVector(tDir, 0.6), role);
  if (withCutEdgeRim) {
    pushOrientedTriTo(dst.edgePos, dst.edgeCol, dst.edgeRole, wR, wL, tip, colEdge, rDir.clone().negate(), 'flameEdge');
  } else {
    pushOrientedTriTo(dst.surfPos, dst.surfCol, dst.surfRole, wR, wL, tip, colInner, rDir.clone().negate(), role);
  }

  pushOrientedTriTo(dst.surfPos, dst.surfCol, dst.surfRole, root, wOut, wL, colOuter, rDir.clone().addScaledVector(tDir, -0.6).add(new THREE.Vector3(0, -0.4, 0)), role);
  pushOrientedTriTo(dst.surfPos, dst.surfCol, dst.surfRole, root, wR, wOut, colOuter, rDir.clone().addScaledVector(tDir, 0.6).add(new THREE.Vector3(0, -0.4, 0)), role);
  pushOrientedTriTo(dst.surfPos, dst.surfCol, dst.surfRole, root, wL, wR, colInner, rDir.clone().negate().add(new THREE.Vector3(0, -0.4, 0)), role);
}

function buildOuterFlamesPart(spec: CampAndBenchAssetSpec): RawPartData {
  const part = createEmptyPart();
  const p = spec.palette;
  const h = spec.proportions.campfireFlameHeight;

  const colCoral = new THREE.Color(p.flameCoralOuter);
  const colOrange = new THREE.Color(p.flameOrangeMid);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  // 4 surrounding folded coral/warm-orange origami flame tongues (4 x 6 = 24 tris)
  appendOrigamiFlameBlade(part, 0.25, 0.24, 0.048, h * 0.78, 0.068, colCoral, colOrange, colEdge, 'flameOuter', true);
  appendOrigamiFlameBlade(part, 1.82, 0.21, 0.046, h * 0.72, 0.064, colOrange, colCoral, colEdge, 'flameOuter', true);
  appendOrigamiFlameBlade(part, 3.39, 0.23, 0.048, h * 0.76, 0.066, colCoral, colOrange, colEdge, 'flameOuter', true);
  appendOrigamiFlameBlade(part, 4.96, 0.2, 0.045, h * 0.7, 0.062, colOrange, colCoral, colEdge, 'flameOuter', true);
  return part;
}

function buildCoreFlamePart(spec: CampAndBenchAssetSpec): RawPartData {
  const part = createEmptyPart();
  const p = spec.palette;
  const h = spec.proportions.campfireFlameHeight;

  const colOrange = new THREE.Color(p.flameOrangeMid);
  const colHoney = new THREE.Color(p.flameHoneyCore);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  // 2 inner bright honey-gold/orange core flame spires (2 x 6 = 12 tris, single surface group -> saves 1 draw call!)
  appendOrigamiFlameBlade(part, 0.95, 0.07, 0.01, h * 1.0, 0.062, colHoney, colOrange, colEdge, 'flameCore', false);
  appendOrigamiFlameBlade(part, 4.05, 0.09, 0.014, h * 0.86, 0.056, colHoney, colOrange, colEdge, 'flameCore', false);
  return part;
}

export class CampAndBenchProp {
  public readonly spec: CampAndBenchAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<CampAndBenchBoneName, THREE.Bone>;
  public readonly sockets: Record<CampAndBenchSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<CampAndBenchBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly dynamicBindings: DynamicGeometryBinding[] = [];

  private benchMesh!: THREE.Mesh;
  private paperPlaneMesh!: THREE.Mesh;
  private campfireBaseMesh!: THREE.Mesh;
  private flameOuterMesh!: THREE.Mesh;
  private flameCoreMesh!: THREE.Mesh;

  private campState: CampfireState;
  private variant: CampAndBenchVariant;
  private paperPlaneVisible: boolean;
  private facingYawRad = 0;
  private elapsedSec = 0;
  private disposed = false;

  constructor(customSpec?: DeepPartial<CampAndBenchAssetSpec>) {
    this.spec = resolveCampAndBenchSpec(customSpec);
    this.campState = this.spec.defaults.campState;
    this.variant = this.spec.defaults.variant;
    this.paperPlaneVisible = this.spec.defaults.paperPlaneVisible;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.89,
      isCutEdge: false,
      cacheKey: 'camp_and_bench_surface_v1'
    });
    this.surfaceMaterial.name = 'camp_and_bench_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.93,
      isCutEdge: true,
      cacheKey: 'camp_and_bench_cut_edge_v1'
    });
    this.cutEdgeMaterial.name = 'camp_and_bench_paper_cut_edge';

    const boneMap = {} as Record<CampAndBenchBoneName, THREE.Bone>;
    const restMap = {} as Record<CampAndBenchBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as CampAndBenchBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent && boneMap[bDef.parent as CampAndBenchBoneName]) {
        boneMap[bDef.parent as CampAndBenchBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<CampAndBenchSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as CampAndBenchSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assembleMeshes();
    this.applyVariantVisibility();
    this.applyCampStateVisuals();
    this.update(0);
  }

  private registerBinding(binding: DynamicGeometryBinding): THREE.BufferGeometry {
    this.ownedGeometries.push(binding.geom);
    this.dynamicBindings.push(binding);
    return binding.geom;
  }

  private makeTwoMatMesh(name: string, binding: DynamicGeometryBinding): THREE.Mesh {
    const geom = this.registerBinding(binding);
    const mat = geom.groups.length > 1 ? [this.surfaceMaterial, this.cutEdgeMaterial] : this.surfaceMaterial;
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private assembleMeshes(): void {
    this.benchMesh = this.makeTwoMatMesh(
      'part_bench_body',
      mergeTwoGroupGeometries([buildSeaViewBenchPart(this.spec)])
    );
    this.bones.bench_root.add(this.benchMesh);

    this.paperPlaneMesh = this.makeTwoMatMesh(
      'part_paper_plane',
      mergeTwoGroupGeometries([buildPaperPlanePart(this.spec)])
    );
    this.bones.paper_plane.add(this.paperPlaneMesh);

    this.campfireBaseMesh = this.makeTwoMatMesh(
      'part_campfire_base',
      mergeTwoGroupGeometries([buildCampfireBasePart(this.spec)])
    );
    this.bones.campfire_root.add(this.campfireBaseMesh);

    this.flameOuterMesh = this.makeTwoMatMesh(
      'part_flame_outer',
      mergeTwoGroupGeometries([buildOuterFlamesPart(this.spec)])
    );
    this.bones.flame_outer.add(this.flameOuterMesh);

    this.flameCoreMesh = this.makeTwoMatMesh(
      'part_flame_core',
      mergeTwoGroupGeometries([buildCoreFlamePart(this.spec)])
    );
    this.bones.flame_core.add(this.flameCoreMesh);
  }

  private applyVariantVisibility(): void {
    const showBench = this.variant === 'combo' || this.variant === 'bench-only';
    const showFire = this.variant === 'combo' || this.variant === 'campfire-only';

    this.benchMesh.visible = showBench;
    this.paperPlaneMesh.visible = showBench && this.paperPlaneVisible;
    this.campfireBaseMesh.visible = showFire;
    this.applyFlameMeshVisibility(showFire);
  }

  private applyFlameMeshVisibility(showFireGroup: boolean): void {
    if (!showFireGroup || this.campState === 'unlit') {
      this.flameOuterMesh.visible = false;
      this.flameCoreMesh.visible = false;
    } else if (this.campState === 'ember') {
      this.flameOuterMesh.visible = false;
      this.flameCoreMesh.visible = true;
    } else {
      this.flameOuterMesh.visible = true;
      this.flameCoreMesh.visible = true;
    }
  }

  private applyCampStateVisuals(): void {
    const p = this.spec.palette;
    const colAsh = new THREE.Color(p.ashUnlit);
    const colEmberMid = new THREE.Color(p.emberGlowMid);
    const colEmberBright = new THREE.Color(p.emberGlowBright);

    for (const binding of this.dynamicBindings) {
      const colAttr = binding.geom.getAttribute('color') as THREE.BufferAttribute;
      const illumAttr = binding.geom.getAttribute('aSelfIllum') as THREE.BufferAttribute;
      let dirty = false;

      for (let i = 0; i < binding.roles.length; i++) {
        const role = binding.roles[i];
        if (role === 'static') continue;
        dirty = true;

        if (role === 'charcoal') {
          if (this.campState === 'unlit') {
            colAttr.setXYZ(i, colAsh.r, colAsh.g, colAsh.b);
            illumAttr.setX(i, 0.0);
          } else if (this.campState === 'ember') {
            const c = colEmberMid.clone().lerp(colEmberBright, (i % 3) * 0.35);
            colAttr.setXYZ(i, c.r, c.g, c.b);
            illumAttr.setX(i, 0.78);
          } else {
            const c = colEmberMid.clone().lerp(colEmberBright, 0.55 + (i % 2) * 0.3);
            colAttr.setXYZ(i, c.r, c.g, c.b);
            illumAttr.setX(i, 0.92);
          }
        } else if (role === 'flameOuter') {
          illumAttr.setX(i, this.campState === 'lit' ? 0.94 : 0.0);
        } else if (role === 'flameCore') {
          if (this.campState === 'ember') {
            colAttr.setXYZ(i, colEmberBright.r, colEmberBright.g, colEmberBright.b);
            illumAttr.setX(i, 0.86);
          } else {
            colAttr.setXYZ(
              i,
              binding.baseColors[i * 3],
              binding.baseColors[i * 3 + 1],
              binding.baseColors[i * 3 + 2]
            );
            illumAttr.setX(i, this.campState === 'lit' ? 1.0 : 0.0);
          }
        } else if (role === 'flameEdge') {
          illumAttr.setX(i, this.campState === 'unlit' ? 0.0 : 0.85);
        }
      }

      if (dirty) {
        colAttr.needsUpdate = true;
        illumAttr.needsUpdate = true;
      }
    }

    const showFire = this.variant === 'combo' || this.variant === 'campfire-only';
    this.applyFlameMeshVisibility(showFire);
  }

  public setCampState(state: CampfireState): void {
    this.campState = state;
    this.applyCampStateVisuals();
    this.applyAnimatedBones();
  }

  public getCampState(): CampfireState {
    return this.campState;
  }

  public setVariant(variant: CampAndBenchVariant): void {
    this.variant = variant;
    this.applyVariantVisibility();
  }

  public getVariant(): CampAndBenchVariant {
    return this.variant;
  }

  public setPaperPlaneVisible(visible: boolean): void {
    this.paperPlaneVisible = Boolean(visible);
    this.applyVariantVisibility();
  }

  public isPaperPlaneVisible(): boolean {
    return this.paperPlaneVisible;
  }

  public setFacingYaw(yawRad: number): void {
    this.facingYawRad = isFiniteNum(yawRad, 0);
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  public setCompassDirection(dir: CompassDirection8): void {
    this.setFacingYaw(COMPASS_YAW_RAD[dir]);
  }

  public getFacingYaw(): number {
    return this.facingYawRad;
  }

  public setTelegraph(weight: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(isFiniteNum(weight, 0), 0, 1);
  }

  public setHitFlash(weight: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(isFiniteNum(weight, 0), 0, 1);
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.setTelegraph(feedback.telegraph);
    }
    if (feedback.hitFlash !== undefined) {
      this.setHitFlash(feedback.hitFlash);
    }
  }

  private applyAnimatedBones(): void {
    const m = this.spec.motion;
    const t = this.elapsedSec;
    const b = this.bones;
    const rest = this.restBonePositions;

    b.root_ground.rotation.y = this.facingYawRad;

    const pPhase = t * m.planeBreezeHz * Math.PI * 2;
    b.paper_plane.position.set(
      rest.paper_plane.x,
      rest.paper_plane.y + Math.max(0, Math.sin(pPhase)) * m.planeLiftAmp,
      rest.paper_plane.z
    );
    b.paper_plane.rotation.set(
      -0.08 + Math.sin(pPhase * 0.7) * (m.planeRockRad * 0.4),
      0.46 + Math.cos(pPhase * 0.5) * (m.planeRockRad * 0.35),
      Math.sin(pPhase) * m.planeRockRad
    );

    const fPhase = t * m.flameFlickerHz * Math.PI * 2;
    if (this.campState === 'unlit') {
      b.flame_outer.position.copy(rest.flame_outer);
      b.flame_outer.rotation.set(0, 0, 0);
      b.flame_outer.scale.set(0.2, 0.1, 0.2);

      b.flame_core.position.copy(rest.flame_core);
      b.flame_core.rotation.set(0, 0, 0);
      b.flame_core.scale.set(0.2, 0.1, 0.2);
    } else if (this.campState === 'ember') {
      const emberPulse = 1 + Math.sin(fPhase * 1.1) * (m.flameBreathAmp * 0.8);
      b.flame_outer.scale.set(0.5, 0.2, 0.5);
      b.flame_core.position.copy(rest.flame_core);
      b.flame_core.rotation.set(
        Math.sin(fPhase) * (m.flameSwayRad * 0.5),
        Math.sin(fPhase * 0.4) * 0.12,
        Math.cos(fPhase * 0.85) * (m.flameSwayRad * 0.5)
      );
      b.flame_core.scale.set(0.76, 0.42 * emberPulse, 0.76);
    } else {
      const breathOuter = 1 + Math.sin(fPhase) * m.flameBreathAmp;
      const breathCore = 1 + Math.sin(fPhase * 1.35 + 0.7) * (m.flameBreathAmp * 1.15);

      b.flame_outer.position.copy(rest.flame_outer);
      b.flame_outer.rotation.set(
        Math.sin(fPhase * 0.9) * m.flameSwayRad,
        Math.sin(fPhase * 0.45) * 0.14,
        Math.cos(fPhase * 0.75) * m.flameSwayRad
      );
      b.flame_outer.scale.set(1 - (breathOuter - 1) * 0.35, breathOuter, 1 - (breathOuter - 1) * 0.35);

      b.flame_core.position.copy(rest.flame_core);
      b.flame_core.rotation.set(
        Math.cos(fPhase * 1.15) * (m.flameSwayRad * 0.85),
        -Math.sin(fPhase * 0.6) * 0.18,
        Math.sin(fPhase * 1.05) * (m.flameSwayRad * 0.85)
      );
      b.flame_core.scale.set(1 - (breathCore - 1) * 0.3, breathCore, 1 - (breathCore - 1) * 0.3);
    }
  }

  public update(dtSec: number): void {
    const dt = Math.max(0, isFiniteNum(dtSec, 0));
    this.elapsedSec += dt;
    this.applyAnimatedBones();
  }

  public getSocketWorldPosition(socket: CampAndBenchSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getNavigationProxy(): Readonly<CampNavigationProxy> {
    const nav = this.spec.navigation;
    const cosY = Math.cos(this.facingYawRad);
    const sinY = Math.sin(this.facingYawRad);
    const rotXZ = (pt: [number, number, number]): readonly [number, number, number] =>
      Object.freeze([
        pt[0] * cosY + pt[2] * sinY,
        pt[1],
        -pt[0] * sinY + pt[2] * cosY
      ] as const);

    const colliders: CampNavigationCollider[] = [];
    if (this.variant === 'combo' || this.variant === 'bench-only') {
      colliders.push(
        Object.freeze({
          id: 'bench',
          shape: 'obb',
          center: rotXZ(nav.benchBox.center),
          size: Object.freeze([...nav.benchBox.size] as const),
          yawRad: this.facingYawRad,
          blocksMovement: true
        })
      );
    }
    if (this.variant === 'combo' || this.variant === 'campfire-only') {
      colliders.push(
        Object.freeze({
          id: 'campfire',
          shape: 'cylinder',
          center: rotXZ(nav.campfireCylinder.center),
          radius: nav.campfireCylinder.radius,
          height: nav.campfireCylinder.height,
          yawRad: this.facingYawRad,
          blocksMovement: true
        })
      );
    }

    return Object.freeze({
      assetId: this.spec.id,
      variant: this.variant,
      groundY: 0,
      colliders: Object.freeze(colliders)
    });
  }

  public getBudgetStats(): PropBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    let drawCalls = 0;
    const matSet = new Set<THREE.Material>();

    this.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        bones += 1;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        meshes += 1;
        const geom = mesh.geometry;
        triangles += geom.index ? geom.index.count / 3 : geom.getAttribute('position').count / 3;
        drawCalls += Math.max(1, geom.groups.length);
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
      meshes,
      drawCalls
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    this.ownedGeometries.length = 0;
    this.dynamicBindings.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createCampAndBenchProp(customSpec?: DeepPartial<CampAndBenchAssetSpec>): CampAndBenchProp {
  return new CampAndBenchProp(customSpec);
}
