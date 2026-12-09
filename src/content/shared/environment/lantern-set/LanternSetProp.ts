import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type LanternLightState = 'unlit' | 'dim' | 'lit';

export type LanternSetVariant = 'trio-set' | 'step-lantern' | 'post-lantern' | 'guide-pair';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type LanternSetSocketName =
  | 'ground'
  | 'postLampWick'
  | 'postHook'
  | 'stepLampWick'
  | 'guideLampWick';

export type LanternSetBoneName =
  | 'root_ground'
  | 'post_root'
  | 'hanging_lantern'
  | 'step_lantern_root'
  | 'guide_pair_root';

export interface LanternSetBoneDef {
  name: string;
  parent: string | null;
  position: [number, number, number];
}

export interface LanternSetSocketDef {
  bone: LanternSetBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface LanternSetAssetSpec {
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
    variant: LanternSetVariant;
    lightState: LanternLightState;
    windSway: number;
  };
  palette: Record<string, string>;
  proportions: {
    postHeight: number;
    postArmReachZ: number;
    postStoneRadius: number;
    postStoneHeight: number;
    hangingLanternHeight: number;
    hangingLanternRadius: number;
    stepLanternHeight: number;
    stepLanternCapRadius: number;
    stepLanternBaseRadius: number;
    guideLeadHeight: number;
    guideSubHeight: number;
    paperCutThickness: number;
  };
  bones: LanternSetBoneDef[];
  sockets: Record<LanternSetSocketName, LanternSetSocketDef>;
  motion: {
    swayPrimaryHz: number;
    swaySecondaryHz: number;
    maxSwingPitchRad: number;
    maxSwingRollRad: number;
    maxTwistYawRad: number;
  };
  navigation: {
    postCylinder: {
      center: [number, number, number];
      radius: number;
      height: number;
    };
    stepCylinder: {
      center: [number, number, number];
      radius: number;
      height: number;
    };
    guideBox: {
      center: [number, number, number];
      size: [number, number, number];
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

export interface LanternNavigationCollider {
  readonly id: 'post-lantern' | 'step-lantern' | 'guide-pair';
  readonly shape: 'cylinder' | 'obb';
  readonly center: readonly [number, number, number];
  readonly radius?: number;
  readonly height?: number;
  readonly size?: readonly [number, number, number];
  readonly yawRad: number;
  readonly blocksMovement: boolean;
}

export interface LanternSetNavigationProxy {
  readonly assetId: string;
  readonly variant: LanternSetVariant;
  readonly groundY: number;
  readonly colliders: readonly LanternNavigationCollider[];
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

const DEFAULT_SPEC = assetSpecJson as unknown as LanternSetAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

type LampGlowRole = 'static' | 'wickCore' | 'wickGold' | 'paperShade' | 'wickCutEdge';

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

function resolveLanternSetSpec(custom?: DeepPartial<LanternSetAssetSpec>): LanternSetAssetSpec {
  const merged = deepMergeValue(DEFAULT_SPEC, custom);

  const explicitBones = new Map<string, DeepPartial<LanternSetBoneDef>>();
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
          vec3 warmPaperGlow = diffuseColor.rgb * (1.10 + 0.34 * vSelfIllum);
          outgoingLight = mix(outgoingLight, max(outgoingLight, warmPaperGlow), clamp(vSelfIllum, 0.0, 1.0));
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

interface RawLampPartData {
  surfPos: number[];
  surfCol: number[];
  surfRole: LampGlowRole[];
  edgePos: number[];
  edgeCol: number[];
  edgeRole: LampGlowRole[];
}

function createEmptyLampPart(): RawLampPartData {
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
  roleArr: LampGlowRole[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  col: THREE.Color,
  expectedOutward: THREE.Vector3,
  role: LampGlowRole = 'static'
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
  if (nx * nx + ny * ny + nz * nz <= 1e-14) return;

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
  roleArr: LampGlowRole[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  col: THREE.Color,
  expectedOutward: THREE.Vector3,
  role: LampGlowRole = 'static'
): void {
  pushOrientedTriTo(posArr, colArr, roleArr, a, b, c, col, expectedOutward, role);
  pushOrientedTriTo(posArr, colArr, roleArr, a, c, d, col, expectedOutward, role);
}

interface LampGeometryBinding {
  geom: THREE.BufferGeometry;
  roles: LampGlowRole[];
}

function mergeTwoGroupGeometries(
  parts: RawLampPartData[],
  feedbackMask = 1.0
): LampGeometryBinding {
  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const surfRole: LampGlowRole[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];
  const edgeRole: LampGlowRole[] = [];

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

  const roles: LampGlowRole[] = [...surfRole, ...edgeRole];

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

  return { geom, roles };
}

/**
 * Appends a closed N-gon prism/frustum (`4*segs - 4` triangles) with optional cut-edge side walls or glow role.
 */
function addPolygonFrustum(
  dst: RawLampPartData,
  opts: {
    segs: number;
    cx: number;
    cz: number;
    y0: number;
    y1: number;
    r0: number;
    r1: number;
    yawOffset?: number;
    colTop: THREE.Color;
    colSideA: THREE.Color;
    colSideB?: THREE.Color;
    colBottom: THREE.Color;
    sideAsCutEdge?: boolean;
    role?: LampGlowRole;
    altRole?: LampGlowRole;
  }
): void {
  const { segs, cx, cz, y0, y1, r0, r1 } = opts;
  const yaw0 = opts.yawOffset ?? 0;
  const role = opts.role ?? 'static';
  const altRole = opts.altRole ?? role;

  const botRing: THREE.Vector3[] = [];
  const topRing: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = yaw0 + (i / segs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    botRing.push(new THREE.Vector3(cx + ca * r0, y0, cz + sa * r0));
    topRing.push(new THREE.Vector3(cx + ca * r1, y1, cz + sa * r1));
  }

  const upDir = new THREE.Vector3(0, 1, 0);
  const downDir = new THREE.Vector3(0, -1, 0);

  for (let i = 1; i < segs - 1; i++) {
    if (r1 > 1e-4) {
      pushOrientedTriTo(dst.surfPos, dst.surfCol, dst.surfRole, topRing[0], topRing[i], topRing[i + 1], opts.colTop, upDir, role);
    }
    if (r0 > 1e-4) {
      pushOrientedTriTo(dst.surfPos, dst.surfCol, dst.surfRole, botRing[0], botRing[i + 1], botRing[i], opts.colBottom, downDir, role);
    }
  }

  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const midA = yaw0 + ((i + 0.5) / segs) * Math.PI * 2;
    const outDir = new THREE.Vector3(Math.cos(midA), (r0 - r1) * 0.35, Math.sin(midA));
    const sCol = i % 2 === 1 && opts.colSideB ? opts.colSideB : opts.colSideA;
    const sRole = i % 2 === 1 ? altRole : role;

    const pArr = opts.sideAsCutEdge ? dst.edgePos : dst.surfPos;
    const cArr = opts.sideAsCutEdge ? dst.edgeCol : dst.surfCol;
    const rArr = opts.sideAsCutEdge ? dst.edgeRole : dst.surfRole;

    if (r1 <= 1e-4) {
      pushOrientedTriTo(pArr, cArr, rArr, botRing[i], botRing[ni], topRing[0], sCol, outDir, sRole);
    } else if (r0 <= 1e-4) {
      pushOrientedTriTo(pArr, cArr, rArr, botRing[0], topRing[ni], topRing[i], sCol, outDir, sRole);
    } else {
      pushOrientedQuadTo(pArr, cArr, rArr, botRing[i], botRing[ni], topRing[ni], topRing[i], sCol, outDir, sRole);
    }
  }
}

function addTimberBox(
  dst: RawLampPartData,
  size: [number, number, number],
  matrix: THREE.Matrix4,
  opts: {
    colTop: THREE.Color;
    colSide: THREE.Color;
    colBottom: THREE.Color;
    colEdge: THREE.Color;
    cutFaces: Array<'+x' | '-x' | '+y' | '-y' | '+z' | '-z'>;
    taperTop?: number;
  }
): void {
  const [sx, sy, sz] = size;
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const tp = opts.taperTop ?? 1.0;

  const corners = [
    new THREE.Vector3(-hx, -hy, -hz),
    new THREE.Vector3(hx, -hy, -hz),
    new THREE.Vector3(hx, -hy, hz),
    new THREE.Vector3(-hx, -hy, hz),
    new THREE.Vector3(-hx * tp, hy, -hz * tp),
    new THREE.Vector3(hx * tp, hy, -hz * tp),
    new THREE.Vector3(hx * tp, hy, hz * tp),
    new THREE.Vector3(-hx * tp, hy, hz * tp)
  ].map((p) => p.applyMatrix4(matrix));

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
    if (cutSet.has(f.tag)) {
      pushOrientedQuadTo(dst.edgePos, dst.edgeCol, dst.edgeRole, a, b, c, d, opts.colEdge, outDir, 'static');
    } else {
      pushOrientedQuadTo(dst.surfPos, dst.surfCol, dst.surfRole, a, b, c, d, f.baseCol, outDir, 'static');
    }
  }
}

/**
 * Unit 1: Stone-Stair Hexagonal Standing Paper Lantern (石阶六角落地暖纸灯, 140 tris, y = 0 grounded)
 * - Stepped hexagonal deep-brown origami base with #FAF6EE cut-edge rim
 * - 6 slender vertical wooden ribs framing an inner folded cream-gold glowing origami wick
 * - Wide flared hexagonal umbrella roof cap with #FAF6EE cut-edge eaves & finial
 */
function buildStepHexLanternPart(spec: LanternSetAssetSpec): RawLampPartData {
  const part = createEmptyLampPart();
  const p = spec.palette;
  const prop = spec.proportions;

  const colCap = new THREE.Color(p.capDarkWalnut);
  const colCapHi = new THREE.Color(p.capDarkHighlight);
  const colCapShade = new THREE.Color(p.capDarkShadow);
  const colWood = new THREE.Color(p.woodPostMid);
  const colWick = new THREE.Color(p.wickLitCore);
  const colWickGold = new THREE.Color(p.wickLitGold);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const baseR = prop.stepLanternBaseRadius;
  const capR = prop.stepLanternCapRadius;
  const totalH = prop.stepLanternHeight;

  // 1. Hexagonal origami pedestal base flush on y = 0 (20 tris) + #FAF6EE cut-edge lip ring (20 tris)
  addPolygonFrustum(part, {
    segs: 6,
    cx: 0,
    cz: 0,
    y0: 0,
    y1: 0.115,
    r0: baseR,
    r1: baseR * 0.86,
    colTop: colCapHi,
    colSideA: colCap,
    colSideB: colCapShade,
    colBottom: colCapShade
  });
  addPolygonFrustum(part, {
    segs: 6,
    cx: 0,
    cz: 0,
    y0: 0.115,
    y1: 0.132,
    r0: baseR * 0.91,
    r1: baseR * 0.89,
    colTop: colCapHi,
    colSideA: colEdge,
    colBottom: colCapShade,
    sideAsCutEdge: true
  });

  // 2. Six slender vertical wooden frame ribs at hexagon corners (6 x 8 = 48 tris)
  const ribR = baseR * 0.79;
  const ribBotY = 0.128;
  const ribTopY = totalH * 0.76;
  const ribThick = 0.015;

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rx = Math.cos(a) * ribR;
    const rz = Math.sin(a) * ribR;
    const rOut = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const rTan = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));

    const bOut = new THREE.Vector3(rx, ribBotY, rz).addScaledVector(rOut, ribThick);
    const bL = new THREE.Vector3(rx, ribBotY, rz).addScaledVector(rOut, -ribThick * 0.6).addScaledVector(rTan, -ribThick);
    const bR = new THREE.Vector3(rx, ribBotY, rz).addScaledVector(rOut, -ribThick * 0.6).addScaledVector(rTan, ribThick);

    const tOut = bOut.clone().setY(ribTopY);
    const tL = bL.clone().setY(ribTopY);
    const tR = bR.clone().setY(ribTopY);

    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, bL, bOut, tOut, tL, colWood, rOut.clone().addScaledVector(rTan, -1));
    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, bOut, bR, tR, tOut, colCapHi, rOut.clone().addScaledVector(rTan, 1));
    pushOrientedQuadTo(part.surfPos, part.surfCol, part.surfRole, bR, bL, tL, tR, colCapShade, rOut.clone().negate());
    pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, tOut, tR, tL, colWood, new THREE.Vector3(0, 1, 0));
    pushOrientedTriTo(part.surfPos, part.surfCol, part.surfRole, bOut, bL, bR, colCapShade, new THREE.Vector3(0, -1, 0));
  }

  // 3. Inner warm cream-gold (#FFE2A3 / #FAF6EE) folded origami glowing wick core (20 tris)
  addPolygonFrustum(part, {
    segs: 6,
    cx: 0,
    cz: 0,
    y0: 0.132,
    y1: totalH * 0.74,
    r0: baseR * 0.56,
    r1: baseR * 0.61,
    yawOffset: Math.PI / 6,
    colTop: colWick,
    colSideA: colWick,
    colSideB: colWickGold,
    colBottom: colWickGold,
    role: 'wickCore',
    altRole: 'wickGold'
  });

  // 4. Flared hexagonal umbrella roof cap with #FAF6EE cut-edge eaves + pitched origami canopy (20 + 12 = 32 tris)
  const eavesY = totalH * 0.745;
  addPolygonFrustum(part, {
    segs: 6,
    cx: 0,
    cz: 0,
    y0: eavesY,
    y1: eavesY + 0.018,
    r0: capR,
    r1: capR * 0.98,
    colTop: colCapHi,
    colSideA: colEdge,
    colBottom: colCapShade,
    sideAsCutEdge: true
  });
  addPolygonFrustum(part, {
    segs: 6,
    cx: 0,
    cz: 0,
    y0: eavesY + 0.018,
    y1: totalH,
    r0: capR * 0.98,
    r1: 0.0,
    colTop: colCapHi,
    colSideA: colCapHi,
    colSideB: colCap,
    colBottom: colCapShade
  });

  return part;
}

/**
 * Unit 2A: Harbor L-Shaped Timber Cantilever Lantern Post Frame (码头 L 形木悬臂挂灯柱架, 68 tris, y = 0 grounded)
 */
function buildHarborPostFramePart(spec: LanternSetAssetSpec): RawLampPartData {
  const part = createEmptyLampPart();
  const p = spec.palette;
  const prop = spec.proportions;

  const colStoneTop = new THREE.Color(p.reefStoneTop);
  const colStoneShade = new THREE.Color(p.reefStoneShadow);
  const colWoodTop = new THREE.Color(p.woodPostTop);
  const colWoodMid = new THREE.Color(p.woodPostMid);
  const colWoodShade = new THREE.Color(p.woodPostShadow);
  const colCap = new THREE.Color(p.capDarkWalnut);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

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

  // 1. Faceted 6-sided reef-stone pedestal base flush on y = 0 (20 tris)
  addPolygonFrustum(part, {
    segs: 6,
    cx: 0,
    cz: 0,
    y0: 0,
    y1: prop.postStoneHeight,
    r0: prop.postStoneRadius,
    r1: prop.postStoneRadius * 0.76,
    yawOffset: 0.28,
    colTop: colStoneTop,
    colSideA: colStoneTop,
    colSideB: colStoneShade,
    colBottom: colStoneShade
  });

  // 2. Tapered square timber vertical post with #FAF6EE top cut end (12 tris)
  const postH = prop.postHeight - 0.12;
  addTimberBox(
    part,
    [0.098, postH, 0.098],
    place(0, 0.12 + postH * 0.5, 0),
    {
      colTop: colWoodTop,
      colSide: colWoodMid,
      colBottom: colWoodShade,
      colEdge,
      cutFaces: ['+y'],
      taperTop: 0.8
    }
  );

  // 3. Horizontal L-cantilever cross-arm with protruding back tenon & #FAF6EE cut ends (12 tris)
  const armY = prop.postHeight - 0.11;
  const armLen = prop.postArmReachZ + 0.16;
  addTimberBox(
    part,
    [0.068, 0.068, armLen],
    place(0, armY, prop.postArmReachZ * 0.5 - 0.05),
    {
      colTop: colWoodTop,
      colSide: colWoodMid,
      colBottom: colWoodShade,
      colEdge,
      cutFaces: ['+z', '-z']
    }
  );

  // 4. Diagonal timber knee-brace strut supporting cantilever arm (12 tris)
  addTimberBox(
    part,
    [0.048, 0.34, 0.052],
    place(0, armY - 0.14, 0.13, 0.76, 0, 0),
    {
      colTop: colWoodTop,
      colSide: colWoodShade,
      colBottom: colWoodShade,
      colEdge,
      cutFaces: []
    }
  );

  // 5. Dark wood/iron suspension hook collar at z = 0.38m (12 tris)
  addTimberBox(
    part,
    [0.082, 0.086, 0.068],
    place(0, armY - 0.015, 0.38),
    {
      colTop: colCap,
      colSide: colCap,
      colBottom: colCap,
      colEdge,
      cutFaces: ['+y']
    }
  );

  return part;
}

/**
 * Unit 2B: Swaying Hanging Hexagonal Paper Lantern on `hanging_lantern` bone (64 tris)
 */
function buildHangingHexLanternPart(spec: LanternSetAssetSpec): RawLampPartData {
  const part = createEmptyLampPart();
  const p = spec.palette;
  const prop = spec.proportions;

  const colCap = new THREE.Color(p.capDarkWalnut);
  const colCapHi = new THREE.Color(p.capDarkHighlight);
  const colCapShade = new THREE.Color(p.capDarkShadow);
  const colShadeA = new THREE.Color(p.wickLitGold);
  const colShadeB = new THREE.Color(p.shadeLitAmber);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const r = prop.hangingLanternRadius;
  const h = prop.hangingLanternHeight;

  // 1. Short vertical suspension bail stem from hook pivot y = 0 down to cap at y = -0.055m (12 tris)
  const m = new THREE.Matrix4().makeTranslation(0, -0.032, 0);
  addTimberBox(part, [0.022, 0.064, 0.022], m, {
    colTop: colCap,
    colSide: colCap,
    colBottom: colCapShade,
    colEdge,
    cutFaces: []
  });

  // 2. Hexagonal pitched top cap + #FAF6EE cut-edge rim (12 + 20 = 32 tris? Use cone + shade + tray = 12 + 20 + 20 = 52 tris!)
  addPolygonFrustum(part, {
    segs: 6,
    cx: 0,
    cz: 0,
    y0: -0.095,
    y1: -0.048,
    r0: r * 1.14,
    r1: 0.0,
    colTop: colCapHi,
    colSideA: colCapHi,
    colSideB: colCap,
    colBottom: colCapShade
  });

  // 3. Glowing hexagonal translucent washi paper lantern body (20 tris, role = 'paperShade' / 'wickGold')
  addPolygonFrustum(part, {
    segs: 6,
    cx: 0,
    cz: 0,
    y0: -h * 0.86,
    y1: -0.092,
    r0: r * 0.84,
    r1: r * 1.0,
    colTop: colShadeA,
    colSideA: colShadeA,
    colSideB: colShadeB,
    colBottom: colShadeB,
    role: 'wickGold',
    altRole: 'paperShade'
  });

  // 4. Bottom hexagonal dark-wood tray with #FAF6EE warm paper-white cut-edge rim (20 tris)
  addPolygonFrustum(part, {
    segs: 6,
    cx: 0,
    cz: 0,
    y0: -h,
    y1: -h * 0.86,
    r0: r * 0.72,
    r1: r * 0.92,
    colTop: colCapHi,
    colSideA: colEdge,
    colBottom: colCapShade,
    sideAsCutEdge: true
  });

  return part;
}

/**
 * Unit 3: Twin Low Timber-Bollard Path Guide Lanterns (双联矮木桩引路小纸灯, 92 tris, y = 0 grounded)
 */
function buildGuideBollardPairPart(spec: LanternSetAssetSpec): RawLampPartData {
  const part = createEmptyLampPart();
  const p = spec.palette;
  const prop = spec.proportions;

  const colWoodTop = new THREE.Color(p.woodPostTop);
  const colWoodMid = new THREE.Color(p.woodPostMid);
  const colWoodShade = new THREE.Color(p.woodPostShadow);
  const colCap = new THREE.Color(p.capDarkWalnut);
  const colCapHi = new THREE.Color(p.capDarkHighlight);
  const colWick = new THREE.Color(p.wickLitCore);
  const colShade = new THREE.Color(p.wickLitGold);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3(1, 1, 1);

  const place = (x: number, y: number, z: number, ry = 0): THREE.Matrix4 => {
    pos.set(x, y, z);
    e.set(0, ry, 0, 'YXZ');
    q.setFromEuler(e);
    return m.compose(pos, q, scl).clone();
  };

  // Low linking timber ground sleeper flush on y = 0 (12 tris)
  addTimberBox(part, [0.34, 0.044, 0.088], place(0.015, 0.022, 0.015, -0.62), {
    colTop: colWoodTop,
    colSide: colWoodMid,
    colBottom: colWoodShade,
    colEdge,
    cutFaces: ['+x', '-x']
  });

  const bollards = [
    { x: -0.085, z: -0.055, totalH: prop.guideLeadHeight, rScale: 1.0, yaw: 0.22 },
    { x: 0.115, z: 0.085, totalH: prop.guideSubHeight, rScale: 0.88, yaw: -0.35 }
  ];

  for (const b of bollards) {
    const postH = b.totalH * 0.56;
    const lampTopY = b.totalH * 0.83;
    const bw = 0.082 * b.rScale;

    // Square timber bollard post flush on y = 0 (12 tris)
    addTimberBox(part, [bw, postH, bw], place(b.x, postH * 0.5, b.z, b.yaw), {
      colTop: colWoodTop,
      colSide: colWoodMid,
      colBottom: colWoodShade,
      colEdge,
      cutFaces: []
    });

    // 4-sided diamond origami glowing paper lamp box (12 tris, role = 'wickCore' / 'paperShade')
    addPolygonFrustum(part, {
      segs: 4,
      cx: b.x,
      cz: b.z,
      y0: postH - 0.004,
      y1: lampTopY,
      r0: bw * 0.78,
      r1: bw * 0.88,
      yawOffset: b.yaw + Math.PI * 0.25,
      colTop: colWick,
      colSideA: colWick,
      colSideB: colShade,
      colBottom: colShade,
      role: 'wickCore',
      altRole: 'paperShade'
    });

    // Flared 4-sided origami umbrella cap with #FAF6EE cut-edge eaves + pyramidal roof (12 + 4 = 16 tris)
    const capR = bw * 1.42;
    addPolygonFrustum(part, {
      segs: 4,
      cx: b.x,
      cz: b.z,
      y0: lampTopY,
      y1: lampTopY + 0.015,
      r0: capR,
      r1: capR * 0.98,
      yawOffset: b.yaw + Math.PI * 0.25,
      colTop: colCapHi,
      colSideA: colEdge,
      colBottom: colCap,
      sideAsCutEdge: true
    });
    addPolygonFrustum(part, {
      segs: 4,
      cx: b.x,
      cz: b.z,
      y0: lampTopY + 0.015,
      y1: b.totalH,
      r0: capR * 0.98,
      r1: 0.0,
      yawOffset: b.yaw + Math.PI * 0.25,
      colTop: colCapHi,
      colSideA: colCapHi,
      colSideB: colCap,
      colBottom: colCap
    });
  }

  return part;
}

export class LanternSetProp {
  public readonly spec: LanternSetAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<LanternSetBoneName, THREE.Bone>;
  public readonly sockets: Record<LanternSetSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<LanternSetBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly lampBindings: LampGeometryBinding[] = [];

  private postFrameMesh!: THREE.Mesh;
  private hangingLanternMesh!: THREE.Mesh;
  private stepLanternMesh!: THREE.Mesh;
  private guidePairMesh!: THREE.Mesh;

  private lightState: LanternLightState;
  private variant: LanternSetVariant;
  private windSway: number;
  private facingYawRad = 0;
  private elapsedSec = 0;
  private disposed = false;

  constructor(customSpec?: DeepPartial<LanternSetAssetSpec>) {
    this.spec = resolveLanternSetSpec(customSpec);
    this.lightState = this.spec.defaults.lightState;
    this.variant = this.spec.defaults.variant;
    this.windSway = THREE.MathUtils.clamp(isFiniteNum(this.spec.defaults.windSway, 0.45), 0, 1);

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
      roughness: 0.88,
      isCutEdge: false,
      cacheKey: 'lantern_set_surface_v1'
    });
    this.surfaceMaterial.name = 'lantern_set_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.93,
      isCutEdge: true,
      cacheKey: 'lantern_set_cut_edge_v1'
    });
    this.cutEdgeMaterial.name = 'lantern_set_paper_cut_edge';

    const boneMap = {} as Record<LanternSetBoneName, THREE.Bone>;
    const restMap = {} as Record<LanternSetBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as LanternSetBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent && boneMap[bDef.parent as LanternSetBoneName]) {
        boneMap[bDef.parent as LanternSetBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<LanternSetSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as LanternSetSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assembleMeshes();
    this.applyVariantVisibility();
    this.applyLightStateVisuals();
    this.update(0);
  }

  private makeTwoMatMesh(name: string, binding: LampGeometryBinding): THREE.Mesh {
    this.ownedGeometries.push(binding.geom);
    this.lampBindings.push(binding);
    const mat =
      binding.geom.groups.length > 1
        ? [this.surfaceMaterial, this.cutEdgeMaterial]
        : this.surfaceMaterial;
    const mesh = new THREE.Mesh(binding.geom, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private assembleMeshes(): void {
    this.postFrameMesh = this.makeTwoMatMesh(
      'part_post_frame',
      mergeTwoGroupGeometries([buildHarborPostFramePart(this.spec)])
    );
    this.bones.post_root.add(this.postFrameMesh);

    this.hangingLanternMesh = this.makeTwoMatMesh(
      'part_hanging_lantern',
      mergeTwoGroupGeometries([buildHangingHexLanternPart(this.spec)])
    );
    this.bones.hanging_lantern.add(this.hangingLanternMesh);

    this.stepLanternMesh = this.makeTwoMatMesh(
      'part_step_lantern',
      mergeTwoGroupGeometries([buildStepHexLanternPart(this.spec)])
    );
    this.bones.step_lantern_root.add(this.stepLanternMesh);

    this.guidePairMesh = this.makeTwoMatMesh(
      'part_guide_pair',
      mergeTwoGroupGeometries([buildGuideBollardPairPart(this.spec)])
    );
    this.bones.guide_pair_root.add(this.guidePairMesh);
  }

  private applyVariantVisibility(): void {
    const showPost = this.variant === 'trio-set' || this.variant === 'post-lantern';
    const showStep = this.variant === 'trio-set' || this.variant === 'step-lantern';
    const showGuide = this.variant === 'trio-set' || this.variant === 'guide-pair';

    this.postFrameMesh.visible = showPost;
    this.hangingLanternMesh.visible = showPost;
    this.stepLanternMesh.visible = showStep;
    this.guidePairMesh.visible = showGuide;
  }

  private applyLightStateVisuals(): void {
    const p = this.spec.palette;

    const cWickCoreLit = new THREE.Color(p.wickLitCore);
    const cWickGoldLit = new THREE.Color(p.wickLitGold);
    const cShadeLit = new THREE.Color(p.shadeLitAmber).lerp(new THREE.Color(p.shadeLitWarm), 0.35);

    const cWickDim = new THREE.Color(p.wickDimAmber);
    const cShadeDim = new THREE.Color(p.shadeDimOchre);

    const cWickUnlit = new THREE.Color(p.wickUnlitParchment);
    const cShadeUnlit = new THREE.Color(p.shadeUnlitPaper);
    const cEdge = new THREE.Color(p.paperWhiteEdge);

    for (const binding of this.lampBindings) {
      const colAttr = binding.geom.getAttribute('color') as THREE.BufferAttribute;
      const illumAttr = binding.geom.getAttribute('aSelfIllum') as THREE.BufferAttribute;
      let dirty = false;

      for (let i = 0; i < binding.roles.length; i++) {
        const role = binding.roles[i];
        if (role === 'static') continue;
        dirty = true;

        if (this.lightState === 'unlit') {
          const c = role === 'wickCutEdge' ? cEdge : role === 'paperShade' ? cShadeUnlit : cWickUnlit;
          colAttr.setXYZ(i, c.r, c.g, c.b);
          illumAttr.setX(i, 0.0);
        } else if (this.lightState === 'dim') {
          const c =
            role === 'wickCutEdge'
              ? cEdge
              : role === 'wickCore'
                ? cWickDim
                : role === 'wickGold'
                  ? cWickDim.clone().lerp(cShadeDim, 0.4)
                  : cShadeDim;
          colAttr.setXYZ(i, c.r, c.g, c.b);
          illumAttr.setX(i, role === 'wickCore' ? 0.56 : 0.44);
        } else {
          const c =
            role === 'wickCutEdge'
              ? cEdge
              : role === 'wickCore'
                ? cWickCoreLit
                : role === 'wickGold'
                  ? cWickGoldLit
                  : cShadeLit;
          colAttr.setXYZ(i, c.r, c.g, c.b);
          illumAttr.setX(i, role === 'wickCore' ? 1.0 : 0.92);
        }
      }

      if (dirty) {
        colAttr.needsUpdate = true;
        illumAttr.needsUpdate = true;
      }
    }
  }

  public setLightState(state: LanternLightState): void {
    this.lightState = state;
    this.applyLightStateVisuals();
  }

  public getLightState(): LanternLightState {
    return this.lightState;
  }

  public setVariant(variant: LanternSetVariant): void {
    this.variant = variant;
    this.applyVariantVisibility();
  }

  public getVariant(): LanternSetVariant {
    return this.variant;
  }

  public setWindSway(weight: number): void {
    this.windSway = THREE.MathUtils.clamp(isFiniteNum(weight, 0), 0, 1);
    this.applyAnimatedBones();
  }

  public getWindSway(): number {
    return this.windSway;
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
    const w = this.windSway;

    this.bones.root_ground.rotation.y = this.facingYawRad;
    this.bones.hanging_lantern.position.copy(this.restBonePositions.hanging_lantern);

    // Dual-harmonic damped sea-breeze pendulum motion on the hanging harbor post lantern
    const p1 = t * m.swayPrimaryHz * Math.PI * 2;
    const p2 = t * m.swaySecondaryHz * Math.PI * 2;

    const pitch = (Math.sin(p1) * 0.72 + Math.sin(p2 + 0.9) * 0.28) * m.maxSwingPitchRad * w;
    const roll = (Math.cos(p1 * 0.88 + 0.4) * 0.68 + Math.sin(p2 * 0.95) * 0.32) * m.maxSwingRollRad * w;
    const yaw = Math.sin(p1 * 0.65 + 1.1) * m.maxTwistYawRad * w;

    this.bones.hanging_lantern.rotation.set(pitch, yaw, roll);
  }

  public update(dtSec: number): void {
    const dt = Math.max(0, isFiniteNum(dtSec, 0));
    this.elapsedSec += dt;
    this.applyAnimatedBones();
  }

  public getSocketWorldPosition(socket: LanternSetSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  /**
   * Returns read-only navigation & collision proxies matching the active modular variant.
   */
  public getNavigationProxy(): Readonly<LanternSetNavigationProxy> {
    const nav = this.spec.navigation;
    const cosY = Math.cos(this.facingYawRad);
    const sinY = Math.sin(this.facingYawRad);
    const rotXZ = (pt: [number, number, number]): readonly [number, number, number] =>
      Object.freeze([
        pt[0] * cosY + pt[2] * sinY,
        pt[1],
        -pt[0] * sinY + pt[2] * cosY
      ] as const);

    const colliders: LanternNavigationCollider[] = [];
    if (this.variant === 'trio-set' || this.variant === 'post-lantern') {
      colliders.push(
        Object.freeze({
          id: 'post-lantern',
          shape: 'cylinder',
          center: rotXZ(nav.postCylinder.center),
          radius: nav.postCylinder.radius,
          height: nav.postCylinder.height,
          yawRad: this.facingYawRad,
          blocksMovement: true
        })
      );
    }
    if (this.variant === 'trio-set' || this.variant === 'step-lantern') {
      colliders.push(
        Object.freeze({
          id: 'step-lantern',
          shape: 'cylinder',
          center: rotXZ(nav.stepCylinder.center),
          radius: nav.stepCylinder.radius,
          height: nav.stepCylinder.height,
          yawRad: this.facingYawRad,
          blocksMovement: true
        })
      );
    }
    if (this.variant === 'trio-set' || this.variant === 'guide-pair') {
      colliders.push(
        Object.freeze({
          id: 'guide-pair',
          shape: 'obb',
          center: rotXZ(nav.guideBox.center),
          size: Object.freeze([...nav.guideBox.size] as const),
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
    this.lampBindings.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createLanternSetProp(customSpec?: DeepPartial<LanternSetAssetSpec>): LanternSetProp {
  return new LanternSetProp(customSpec);
}
