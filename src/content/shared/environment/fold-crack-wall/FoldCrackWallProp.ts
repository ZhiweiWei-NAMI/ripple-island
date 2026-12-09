import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FoldCrackWallState = 'intact' | 'cracked' | 'breached';

export type FoldCrackWallTheme = 'purple-stone' | 'origami-vellum' | 'moss-rock';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type FoldCrackWallSocketName =
  | 'ground'
  | 'crackCenter'
  | 'passageEntry'
  | 'passageExit'
  | 'archCrown';

export type FoldCrackWallBoneName =
  | 'root_ground'
  | 'wall_frame'
  | 'crack_glow_core'
  | 'shard_upper_l'
  | 'shard_upper_r'
  | 'shard_mid_r'
  | 'shard_lower_l'
  | 'shard_lower_r';

export type DeepPartial<T> = T extends ReadonlyArray<unknown>
  ? T
  : T extends (...args: never[]) => unknown
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

export interface FoldCrackWallThemePalette {
  rockPrimary: string;
  rockMid: string;
  rockShadow: string;
  topCapSunlit: string;
  topCapShade: string;
  paperWhiteEdge: string;
  tunnelVoid: string;
  tunnelJamb: string;
  crackChannel: string;
  crackGlowCore: string;
  crackGlowHot: string;
  apronEarth: string;
  apronTurf: string;
  grassLight: string;
  grassDark: string;
  pebbleLight: string;
  pebbleShade: string;
  telegraphRim: string;
  hitFlashTint: string;
}

export interface FoldCrackWallAssetSpec {
  schema: string;
  id: string;
  assetCode?: string;
  moduleCode?: string;
  taskNumber?: string;
  displayName: string;
  island: string;
  category: string;
  coordinateSystem?: { up: string; forward: string; right: string; groundY: number; unit: string };
  defaultTheme: FoldCrackWallTheme;
  themes: Record<FoldCrackWallTheme, FoldCrackWallThemePalette>;
  proportions: {
    wallWidth: number;
    wallHeight: number;
    wallDepth: number;
    archHalfWidth: number;
    archApexY: number;
    apronWidth: number;
    apronDepth: number;
    apronHeight: number;
    shardDepth: number;
    fissureGap: number;
    minGroundClearanceY: number;
  };
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<
    FoldCrackWallSocketName,
    { bone: FoldCrackWallBoneName; offset: [number, number, number]; purpose: string }
  >;
  states: {
    intact: { defaultProgress: number; passable: boolean };
    cracked: { defaultProgress: number; passable: boolean };
    breached: { defaultProgress: number; passable: boolean };
    passableThreshold: number;
    transitionSpeedPerSec: number;
  };
}

export interface SurfaceFeedbackState {
  /** Game-controlled warm-orange interaction/telegraph rim intensity in [0, 1]. Defaults to 0. */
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

export interface NavigationBoxLocal {
  readonly id: string;
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

export interface FoldCrackWallNavigationProxy {
  readonly state: FoldCrackWallState;
  readonly breachProgress: number;
  readonly passable: boolean;
  readonly facingYawRad: number;
  readonly blockers: readonly NavigationBoxLocal[];
  readonly corridor: NavigationBoxLocal | null;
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

const DEFAULT_SPEC = assetSpecJson as unknown as FoldCrackWallAssetSpec;

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function deepMergeSpec<T>(base: T, patch?: DeepPartial<T>): T {
  if (patch === undefined || patch === null) {
    if (Array.isArray(base)) {
      return base.map((item) => deepMergeSpec(item)) as unknown as T;
    }
    if (isPlainObject(base)) {
      const clone: Record<string, unknown> = {};
      for (const key of Object.keys(base)) {
        clone[key] = deepMergeSpec(base[key]);
      }
      return clone as T;
    }
    return base;
  }

  if (Array.isArray(patch)) {
    return patch.map((item) => deepMergeSpec(item)) as unknown as T;
  }

  if (isPlainObject(base) && isPlainObject(patch)) {
    const out: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(base), ...Object.keys(patch)]);
    for (const key of keys) {
      const bVal = base[key];
      const pVal = patch[key];
      if (pVal === undefined) {
        out[key] = deepMergeSpec(bVal);
      } else if (isPlainObject(bVal) && isPlainObject(pVal)) {
        out[key] = deepMergeSpec(bVal, pVal as DeepPartial<typeof bVal>);
      } else if (Array.isArray(pVal)) {
        out[key] = pVal.map((item) => deepMergeSpec(item));
      } else {
        out[key] = pVal;
      }
    }
    return out as T;
  }

  return patch as unknown as T;
}

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function attachFeedbackMask(geom: THREE.BufferGeometry, maskValue: number): void {
  const arr = new Float32Array(geom.getAttribute('position').count);
  arr.fill(maskValue);
  geom.setAttribute('aFeedbackMask', new THREE.BufferAttribute(arr, 1));
}

function pushOrientedTriangle(
  targetIndices: number[],
  positions: number[],
  a: number,
  b: number,
  c: number,
  expectedOutward: THREE.Vector3
): void {
  const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
  const abx = positions[b * 3] - ax, aby = positions[b * 3 + 1] - ay, abz = positions[b * 3 + 2] - az;
  const acx = positions[c * 3] - ax, acy = positions[c * 3 + 1] - ay, acz = positions[c * 3 + 2] - az;
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  if (Math.hypot(nx, ny, nz) <= 1e-9) return;
  if (nx * expectedOutward.x + ny * expectedOutward.y + nz * expectedOutward.z >= 0) {
    targetIndices.push(a, b, c);
  } else {
    targetIndices.push(a, c, b);
  }
}

function pushOrientedQuad(
  targetIndices: number[],
  positions: number[],
  a: number,
  b: number,
  c: number,
  d: number,
  expectedOutward: THREE.Vector3
): void {
  pushOrientedTriangle(targetIndices, positions, a, b, c, expectedOutward);
  pushOrientedTriangle(targetIndices, positions, a, c, d, expectedOutward);
}

function finalizeTwoGroupGeometry(
  positions: number[],
  colors: number[],
  surfaceIndices: number[],
  edgeIndices: number[],
  feedbackMask = 1.0
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex([...surfaceIndices, ...edgeIndices]);
  geom.clearGroups();
  if (surfaceIndices.length > 0) {
    geom.addGroup(0, surfaceIndices.length, 0);
  }
  if (edgeIndices.length > 0) {
    geom.addGroup(surfaceIndices.length, edgeIndices.length, 1);
  }
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  attachFeedbackMask(geom, feedbackMask);
  return geom;
}

function mergeTwoGroupGeometries(geoms: THREE.BufferGeometry[], disposeInputs = false): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const masks: number[] = [];
  const surfIdx: number[] = [];
  const edgeIdx: number[] = [];

  for (const g of geoms) {
    const vOffset = positions.length / 3;
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    const msk = g.getAttribute('aFeedbackMask');

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      colors.push(col.getX(i), col.getY(i), col.getZ(i));
      masks.push(msk ? msk.getX(i) : 1.0);
    }

    const idx = g.getIndex();
    if (idx && g.groups.length > 0) {
      for (const grp of g.groups) {
        const target = grp.materialIndex === 1 ? edgeIdx : surfIdx;
        for (let k = grp.start; k < grp.start + grp.count; k++) {
          target.push(idx.getX(k) + vOffset);
        }
      }
    } else if (idx) {
      for (let k = 0; k < idx.count; k++) {
        surfIdx.push(idx.getX(k) + vOffset);
      }
    }
    if (disposeInputs) g.dispose();
  }

  const merged = finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx);
  merged.setAttribute('aFeedbackMask', new THREE.Float32BufferAttribute(masks, 1));
  return merged;
}

function createPapercraftMaterial(
  uniforms: SurfaceUniforms,
  opts: { flatShading: boolean; roughness: number; isCutEdge: boolean }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.02,
    ...(opts.isCutEdge
      ? {
          emissive: new THREE.Color(0x241f1a),
          emissiveIntensity: 0.18
        }
      : {})
  });
  const edgeBoost = opts.isCutEdge ? '1.0' : '0.0';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;

    shader.vertexShader =
      `attribute float aFeedbackMask;\nvarying float vFeedbackMask;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvFeedbackMask = aFeedbackMask;`
      );

    let frag =
      `uniform float uTelegraph;\nuniform float uHitFlash;\nuniform vec3 uTelegraphColor;\nuniform vec3 uHitFlashColor;\nvarying float vFeedbackMask;\n` +
      shader.fragmentShader;

    if (frag.includes('#include <opaque_fragment>')) {
      frag = frag.replace(
        '#include <opaque_fragment>',
        `if (vFeedbackMask < 0.5) { outgoingLight = diffuseColor.rgb; }\n#include <opaque_fragment>`
      );
    }

    shader.fragmentShader = frag.replace(
      '#include <dithering_fragment>',
      `
      if (vFeedbackMask >= 0.5) {
        if (uTelegraph > 0.001) {
          vec3 viewDir = normalize(vViewPosition);
          float ndv = clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0);
          float rim = pow(1.0 - ndv, 1.65);
          float cutOutline = mix(rim, max(rim, 0.78), ${edgeBoost});
          float wTel = clamp(uTelegraph, 0.0, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uTelegraphColor, wTel * cutOutline * 0.55);
          gl_FragColor.rgb += uTelegraphColor * (0.12 + cutOutline * 1.35) * wTel;
        }
        if (uHitFlash > 0.001) {
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
        }
      }
      #include <dithering_fragment>
      `
    );
  };

  mat.customProgramCacheKey = () => (opts.isCutEdge ? 'fold_crack_wall_cut_edge_v1' : 'fold_crack_wall_surface_v1');
  return mat;
}

type Pt2 = [number, number];

function ensureCcw2D(poly: Pt2[]): Pt2[] {
  let signedArea2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    signedArea2 += a[0] * b[1] - b[0] * a[1];
  }
  return signedArea2 >= 0 ? poly.slice() : poly.slice().reverse();
}

interface ChiseledPrismOptions {
  polyXY: Pt2[];
  zFront: number;
  zBack: number;
  apexOffsetXY?: Pt2;
  crownFrontZ?: number;
  crownBackZ?: number;
  flatCaps?: boolean;
  colPrimary: THREE.Color;
  colMid: THREE.Color;
  colShadow: THREE.Color;
  colTopCap?: THREE.Color;
  colSideOverride?: THREE.Color;
  colEdge: THREE.Color;
  cutEdgeIndices?: number[];
  cutBackEdges?: boolean;
  feedbackMask?: number;
}

/**
 * Builds an outward-CCW chiseled origami rock prism extruded along Z with faceted front/back ridge apexes,
 * directional facet shading, sunlit top caps, and crisp #FAF6EE cut-paper edge strips.
 */
function buildChiseledOrigamiPrism(opts: ChiseledPrismOptions): THREE.BufferGeometry {
  const ring = ensureCcw2D(opts.polyXY);
  const n = ring.length;
  let cx = 0;
  let cy = 0;
  for (const [x, y] of ring) {
    cx += x;
    cy += y;
  }
  cx /= n;
  cy /= n;

  const ax = cx + (opts.apexOffsetXY?.[0] ?? 0);
  const ay = cy + (opts.apexOffsetXY?.[1] ?? 0);
  const crownF = opts.crownFrontZ ?? 0.032;
  const crownB = opts.crownBackZ ?? 0.028;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfIdx: number[] = [];
  const edgeIdx: number[] = [];

  const addV = (x: number, y: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const fwdDir = new THREE.Vector3(0, 0, 1);
  const backDir = new THREE.Vector3(0, 0, -1);
  const edgeSet = opts.cutEdgeIndices ? new Set(opts.cutEdgeIndices) : null;

  if (opts.flatCaps) {
    const fVerts = ring.map(([x, y]) => addV(x, y, opts.zFront, opts.colPrimary));
    const bVerts = ring.map(([x, y]) => addV(x, y, opts.zBack, opts.colMid));
    for (let i = 1; i < n - 1; i++) {
      pushOrientedTriangle(surfIdx, positions, fVerts[0], fVerts[i], fVerts[i + 1], fwdDir);
      pushOrientedTriangle(surfIdx, positions, bVerts[0], bVerts[i + 1], bVerts[i], backDir);
    }
  }

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[j];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx2 = dy / len;
    const ny2 = -dx / len;

    if (!opts.flatCaps) {
      const sunDot = nx2 * 0.36 + ny2 * 0.88;
      const frontFacetCol =
        sunDot > 0.35
          ? opts.colPrimary.clone().lerp(opts.colTopCap ?? opts.colPrimary, 0.22)
          : sunDot > -0.2
            ? opts.colPrimary
            : opts.colMid;
      const backFacetCol =
        sunDot > 0.25
          ? opts.colPrimary
          : sunDot > -0.25
            ? opts.colPrimary.clone().lerp(opts.colMid, 0.55)
            : opts.colMid;

      pushOrientedTriangle(
        surfIdx,
        positions,
        addV(ax, ay, opts.zFront + crownF, frontFacetCol),
        addV(x0, y0, opts.zFront, frontFacetCol),
        addV(x1, y1, opts.zFront, frontFacetCol),
        fwdDir
      );
      pushOrientedTriangle(
        surfIdx,
        positions,
        addV(ax, ay, opts.zBack - crownB, backFacetCol),
        addV(x1, y1, opts.zBack, backFacetCol),
        addV(x0, y0, opts.zBack, backFacetCol),
        backDir
      );
    }

    const isTopFace = ny2 > 0.58;
    const sideCol =
      opts.colSideOverride ??
      (isTopFace && opts.colTopCap
        ? opts.colTopCap
        : ny2 > 0.15
          ? opts.colPrimary
          : ny2 < -0.35
            ? opts.colShadow
            : opts.colMid);
    const sOut = new THREE.Vector3(nx2, ny2, 0);
    pushOrientedQuad(
      surfIdx,
      positions,
      addV(x0, y0, opts.zFront, sideCol),
      addV(x0, y0, opts.zBack, sideCol),
      addV(x1, y1, opts.zBack, sideCol),
      addV(x1, y1, opts.zFront, sideCol),
      sOut
    );

    const emitEdge = edgeSet ? edgeSet.has(i) : ny2 > -0.75;
    if (emitEdge) {
      const wIn = 0.009;
      const zEps = 0.0012;
      const eOutF = new THREE.Vector3(nx2 * 0.35, ny2 * 0.35, 1).normalize();
      pushOrientedQuad(
        edgeIdx,
        positions,
        addV(x0, y0, opts.zFront + zEps, opts.colEdge),
        addV(x1, y1, opts.zFront + zEps, opts.colEdge),
        addV(x1 - nx2 * wIn, y1 - ny2 * wIn, opts.zFront + zEps + crownF * 0.04, opts.colEdge),
        addV(x0 - nx2 * wIn, y0 - ny2 * wIn, opts.zFront + zEps + crownF * 0.04, opts.colEdge),
        eOutF
      );

      if (opts.cutBackEdges !== false) {
        const eOutB = new THREE.Vector3(nx2 * 0.35, ny2 * 0.35, -1).normalize();
        pushOrientedQuad(
          edgeIdx,
          positions,
          addV(x1, y1, opts.zBack - zEps, opts.colEdge),
          addV(x0, y0, opts.zBack - zEps, opts.colEdge),
          addV(x0 - nx2 * wIn, y0 - ny2 * wIn, opts.zBack - zEps - crownB * 0.04, opts.colEdge),
          addV(x1 - nx2 * wIn, y1 - ny2 * wIn, opts.zBack - zEps - crownB * 0.04, opts.colEdge),
          eOutB
        );
      }
    }
  }

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx, opts.feedbackMask ?? 1.0);
}

/**
 * Builds a ground-aligned extruded polygonal slab (XZ loop extruded from yBottom to yTop).
 */
function buildHorizontalSlab(opts: {
  polyXZ: Pt2[];
  yBottom: number;
  yTop: number;
  colTop: THREE.Color;
  colSide: THREE.Color;
  colBottom?: THREE.Color;
  colEdge?: THREE.Color;
  feedbackMask?: number;
}): THREE.BufferGeometry {
  let area2 = 0;
  for (let i = 0; i < opts.polyXZ.length; i++) {
    const a = opts.polyXZ[i];
    const b = opts.polyXZ[(i + 1) % opts.polyXZ.length];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  const ring = area2 <= 0 ? opts.polyXZ.slice() : opts.polyXZ.slice().reverse();
  const n = ring.length;
  let cx = 0;
  let cz = 0;
  for (const [x, z] of ring) {
    cx += x;
    cz += z;
  }
  cx /= n;
  cz /= n;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfIdx: number[] = [];
  const edgeIdx: number[] = [];
  const addV = (x: number, y: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const upDir = new THREE.Vector3(0, 1, 0);
  const downDir = new THREE.Vector3(0, -1, 0);
  const topVerts = ring.map(([x, z]) => addV(x, opts.yTop, z, opts.colTop));
  for (let i = 1; i < n - 1; i++) {
    pushOrientedTriangle(surfIdx, positions, topVerts[0], topVerts[i], topVerts[i + 1], upDir);
  }
  if (opts.colBottom) {
    const botVerts = ring.map(([x, z]) => addV(x, opts.yBottom, z, opts.colBottom!));
    for (let i = 1; i < n - 1; i++) {
      pushOrientedTriangle(surfIdx, positions, botVerts[0], botVerts[i + 1], botVerts[i], downDir);
    }
  }

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[j];
    const outXZ = new THREE.Vector3((x0 + x1) * 0.5 - cx, 0, (z0 + z1) * 0.5 - cz).normalize();
    pushOrientedQuad(
      surfIdx,
      positions,
      addV(x0, opts.yTop, z0, opts.colSide),
      addV(x0, opts.yBottom, z0, opts.colSide),
      addV(x1, opts.yBottom, z1, opts.colSide),
      addV(x1, opts.yTop, z1, opts.colSide),
      outXZ
    );

    if (opts.colEdge) {
      pushOrientedQuad(
        edgeIdx,
        positions,
        addV(x0, opts.yTop + 0.0008, z0, opts.colEdge),
        addV(x1, opts.yTop + 0.0008, z1, opts.colEdge),
        addV(THREE.MathUtils.lerp(x1, cx, 0.03), opts.yTop + 0.0008, THREE.MathUtils.lerp(z1, cz, 0.03), opts.colEdge),
        addV(THREE.MathUtils.lerp(x0, cx, 0.03), opts.yTop + 0.0008, THREE.MathUtils.lerp(z0, cz, 0.03), opts.colEdge),
        upDir
      );
    }
  }

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx, opts.feedbackMask ?? 1.0);
}

/**
 * Builds a sleek 3-blade origami grass tuft anchored at base (bx, by, bz).
 */
function buildGrassTuftGeometry(
  bx: number,
  by: number,
  bz: number,
  scale: number,
  colLight: THREE.Color,
  colDark: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const blades: Array<{ leanX: number; h: number; w: number; col: THREE.Color }> = [
    { leanX: -0.11 * scale, h: 0.34 * scale, w: 0.055 * scale, col: colLight },
    { leanX: 0.01 * scale, h: 0.42 * scale, w: 0.062 * scale, col: colLight },
    { leanX: 0.12 * scale, h: 0.31 * scale, w: 0.052 * scale, col: colDark }
  ];
  const parts: THREE.BufferGeometry[] = [];
  for (const bl of blades) {
    const poly: Pt2[] = [
      [bx - bl.w, by],
      [bx + bl.w, by],
      [bx + bl.leanX * 1.35, by + bl.h],
      [bx + bl.leanX - bl.w * 0.6, by + bl.h * 0.56]
    ];
    parts.push(
      buildChiseledOrigamiPrism({
        polyXY: poly,
        zFront: bz + 0.012 * scale,
        zBack: bz - 0.012 * scale,
        flatCaps: true,
        colPrimary: bl.col,
        colMid: colDark,
        colShadow: colDark,
        colEdge,
        cutEdgeIndices: [1, 2],
        cutBackEdges: false
      })
    );
  }
  return mergeTwoGroupGeometries(parts, true);
}

interface ShardRestLanding {
  shardName: Exclude<FoldCrackWallBoneName, 'root_ground' | 'wall_frame' | 'crack_glow_core'>;
  polyWorldXY: Pt2[];
  apexOffsetXY: Pt2;
  cutEdges: number[];
  crackedOffset: [number, number, number];
  crackedRot: [number, number, number];
  breachedOffset: [number, number, number];
  breachedRot: [number, number, number];
  hopHeight: number;
}

const SHARD_CONFIGS: ShardRestLanding[] = [
  {
    shardName: 'shard_upper_l',
    polyWorldXY: [
      [-0.422, 1.142],
      [-0.255, 0.965],
      [-0.064, 1.205],
      [0.036, 1.562]
    ],
    apexOffsetXY: [-0.03, 0.02],
    cutEdges: [1, 2],
    crackedOffset: [-0.034, 0.024, 0.018],
    crackedRot: [-0.05, 0.04, 0.045],
    breachedOffset: [-0.82, -1.08, -0.46],
    breachedRot: [-1.46, 0.36, 0.52],
    hopHeight: 0.14
  },
  {
    shardName: 'shard_upper_r',
    polyWorldXY: [
      [-0.046, 1.205],
      [0.082, 0.895],
      [0.305, 0.972],
      [0.442, 1.104],
      [0.044, 1.562]
    ],
    apexOffsetXY: [0.02, 0.03],
    cutEdges: [0, 1, 2],
    crackedOffset: [0.034, 0.024, -0.014],
    crackedRot: [0.055, -0.04, -0.045],
    breachedOffset: [0.84, -1.06, -0.46],
    breachedRot: [-1.44, -0.34, -0.48],
    hopHeight: 0.15
  },
  {
    shardName: 'shard_mid_r',
    polyWorldXY: [
      [0.095, 0.875],
      [-0.036, 0.492],
      [0.245, 0.452],
      [0.512, 0.622],
      [0.436, 1.084],
      [0.302, 0.955]
    ],
    apexOffsetXY: [0.03, -0.01],
    cutEdges: [0, 1, 4, 5],
    crackedOffset: [0.042, 0.006, 0.018],
    crackedRot: [0.04, -0.06, -0.05],
    breachedOffset: [0.76, -0.64, 0.56],
    breachedRot: [-1.36, 0.28, -0.32],
    hopHeight: 0.12
  },
  {
    shardName: 'shard_lower_l',
    polyWorldXY: [
      [-0.496, 0.032],
      [-0.032, 0.032],
      [-0.062, 0.482],
      [0.068, 0.876],
      [-0.068, 1.186],
      [-0.262, 0.952],
      [-0.418, 1.122],
      [-0.516, 0.558]
    ],
    apexOffsetXY: [-0.04, -0.05],
    cutEdges: [1, 2, 3, 4],
    crackedOffset: [-0.038, -0.004, 0.020],
    crackedRot: [0.06, 0.05, 0.038],
    breachedOffset: [-0.80, -0.36, 0.48],
    breachedRot: [-1.28, -0.34, 0.26],
    hopHeight: 0.09
  },
  {
    shardName: 'shard_lower_r',
    polyWorldXY: [
      [-0.008, 0.032],
      [0.476, 0.032],
      [0.512, 0.606],
      [0.242, 0.436],
      [-0.038, 0.472]
    ],
    apexOffsetXY: [0.03, -0.02],
    cutEdges: [3, 4],
    crackedOffset: [0.036, -0.004, -0.014],
    crackedRot: [-0.05, -0.05, -0.035],
    breachedOffset: [0.88, -0.18, 0.38],
    breachedRot: [-1.26, 0.36, -0.24],
    hopHeight: 0.08
  }
];

export class FoldCrackWallProp {
  public readonly spec: FoldCrackWallAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<FoldCrackWallBoneName, THREE.Bone>;
  public readonly sockets: Record<FoldCrackWallSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<FoldCrackWallBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly shardLocalHullCorners: Map<FoldCrackWallBoneName, THREE.Vector3[]> = new Map();

  private frameMesh: THREE.Mesh | null = null;
  private crackGlowMesh: THREE.Mesh | null = null;
  private readonly shardMeshes: Map<FoldCrackWallBoneName, THREE.Mesh> = new Map();

  private theme: FoldCrackWallTheme;
  private wallState: FoldCrackWallState = 'intact';
  private breachProgress = 0;
  private targetBreachProgress = 0;
  private elapsedSec = 0;
  private facingYawRad = 0;

  constructor(customSpec?: DeepPartial<FoldCrackWallAssetSpec>) {
    this.spec = customSpec
      ? deepMergeSpec<FoldCrackWallAssetSpec>(DEFAULT_SPEC, customSpec)
      : deepMergeSpec<FoldCrackWallAssetSpec>(DEFAULT_SPEC);

    this.theme = this.spec.defaultTheme ?? 'purple-stone';

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    const pal = this.getActivePalette();
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(pal.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(pal.hitFlashTint) }
    };

    this.surfaceMaterial = createPapercraftMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.9,
      isCutEdge: false
    });
    this.surfaceMaterial.name = 'fold_crack_wall_surface';

    this.cutEdgeMaterial = createPapercraftMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.94,
      isCutEdge: true
    });
    this.cutEdgeMaterial.name = 'fold_crack_wall_cut_edge';

    const boneMap = {} as Record<FoldCrackWallBoneName, THREE.Bone>;
    const restMap = {} as Record<FoldCrackWallBoneName, THREE.Vector3>;
    for (const bDef of this.spec.bones) {
      const bName = bDef.name as FoldCrackWallBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;
      if (bDef.parent) {
        boneMap[bDef.parent as FoldCrackWallBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<FoldCrackWallSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as FoldCrackWallSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.rebuildThemedMeshes();
    this.setWallState('intact');
  }

  private getActivePalette(): FoldCrackWallThemePalette {
    return this.spec.themes[this.theme] ?? this.spec.themes['purple-stone'];
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    this.ownedGeometries.push(geom);
    return geom;
  }

  private clearOwnedMeshes(): void {
    if (this.frameMesh) {
      this.frameMesh.removeFromParent();
      this.frameMesh = null;
    }
    if (this.crackGlowMesh) {
      this.crackGlowMesh.removeFromParent();
      this.crackGlowMesh = null;
    }
    for (const m of this.shardMeshes.values()) {
      m.removeFromParent();
    }
    this.shardMeshes.clear();
    this.shardLocalHullCorners.clear();
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    this.ownedGeometries.length = 0;
  }

  private rebuildThemedMeshes(): void {
    this.clearOwnedMeshes();

    const p = this.getActivePalette();
    const prop = this.spec.proportions;
    const twoMats = [this.surfaceMaterial, this.cutEdgeMaterial];

    this.uniforms.uTelegraphColor.value.set(p.telegraphRim);
    this.uniforms.uHitFlashColor.value.set(p.hitFlashTint);

    const colRock1 = new THREE.Color(p.rockPrimary);
    const colRock2 = new THREE.Color(p.rockMid);
    const colRock3 = new THREE.Color(p.rockShadow);
    const colCap1 = new THREE.Color(p.topCapSunlit);
    const colCap2 = new THREE.Color(p.topCapShade);
    const colEdge = new THREE.Color(p.paperWhiteEdge);
    const colVoid = new THREE.Color(p.tunnelVoid);
    const colJamb = new THREE.Color(p.tunnelJamb);
    const colCrack = new THREE.Color(p.crackChannel);
    const colGlow = new THREE.Color(p.crackGlowCore);
    const colGlowHot = new THREE.Color(p.crackGlowHot);
    const colEarth = new THREE.Color(p.apronEarth);
    const colTurf = new THREE.Color(p.apronTurf);
    const colGrass1 = new THREE.Color(p.grassLight);
    const colGrass2 = new THREE.Color(p.grassDark);
    const colPeb1 = new THREE.Color(p.pebbleLight);
    const colPeb2 = new THREE.Color(p.pebbleShade);

    const sx = prop.wallWidth / 2.56;
    const sy = prop.wallHeight / 2.34;
    const halfD = prop.wallDepth * 0.5;
    const apronY0 = Math.max(0.002, prop.minGroundClearanceY * 0.5);
    const apronY1 = Math.max(apronY0 + 0.018, prop.apronHeight);

    const scalePoly = (pts: Pt2[]): Pt2[] => pts.map(([x, y]) => [x * sx, Math.max(apronY1, y * sy)]);

    const frameParts: THREE.BufferGeometry[] = [];

    // 1. Ground stone & mossy turf threshold apron (y >= 0.002m)
    const hwA = prop.apronWidth * 0.5;
    const hdA = prop.apronDepth * 0.5;
    frameParts.push(
      buildHorizontalSlab({
        polyXZ: [
          [-hwA, -hdA * 0.8],
          [-hwA * 0.85, -hdA],
          [hwA * 0.85, -hdA],
          [hwA, -hdA * 0.8],
          [hwA, hdA * 0.8],
          [hwA * 0.84, hdA],
          [-hwA * 0.84, hdA],
          [-hwA, hdA * 0.8]
        ],
        yBottom: apronY0,
        yTop: apronY1,
        colTop: colTurf,
        colSide: colEarth
      }),
      buildHorizontalSlab({
        polyXZ: [
          [-0.56 * sx, -hdA * 0.96],
          [0.56 * sx, -hdA * 0.96],
          [0.62 * sx, hdA * 0.98],
          [-0.62 * sx, hdA * 0.98]
        ],
        yBottom: apronY1,
        yTop: apronY1 + 0.005,
        colTop: colEarth,
        colSide: colEarth
      }),
      buildHorizontalSlab({
        polyXZ: [
          [-0.52 * sx, -halfD * 0.96],
          [0.52 * sx, -halfD * 0.96],
          [0.52 * sx, halfD * 0.96],
          [-0.52 * sx, halfD * 0.96]
        ],
        yBottom: apronY1 + 0.005,
        yTop: apronY1 + 0.011,
        colTop: colVoid,
        colSide: colVoid,
        feedbackMask: 0.0
      })
    );

    // 2. Stepped far-left cliff buttress block
    frameParts.push(
      buildChiseledOrigamiPrism({
        polyXY: scalePoly([
          [-1.28, 0.024],
          [-0.90, 0.024],
          [-0.90, 1.56],
          [-1.28, 1.38]
        ]),
        zFront: halfD * 0.88,
        zBack: -halfD * 0.88,
        apexOffsetXY: [-0.04 * sx, 0.05 * sy],
        crownFrontZ: 0.028,
        crownBackZ: 0.028,
        colPrimary: colRock2,
        colMid: colRock3,
        colShadow: colRock3,
        colTopCap: colCap2,
        colEdge,
        cutEdgeIndices: [2]
      })
    );

    // 3. Main left rock pillar with sunlit parchment crown & dark arch jamb
    frameParts.push(
      buildChiseledOrigamiPrism({
        polyXY: scalePoly([
          [-0.92, 0.024],
          [-0.495, 0.024],
          [-0.515, 0.56],
          [-0.415, 1.14],
          [-0.56, 2.12],
          [-0.98, 1.94],
          [-0.98, 1.46]
        ]),
        zFront: halfD,
        zBack: -halfD,
        apexOffsetXY: [-0.05 * sx, 0.06 * sy],
        crownFrontZ: 0.036,
        crownBackZ: 0.034,
        colPrimary: colRock1,
        colMid: colRock2,
        colShadow: colRock3,
        colTopCap: colCap1,
        colEdge,
        cutEdgeIndices: [4, 5]
      })
    );

    // 4. Central-left lintel & stepped notch crown above arch apex
    frameParts.push(
      buildChiseledOrigamiPrism({
        polyXY: scalePoly([
          [-0.415, 1.14],
          [0.04, 1.56],
          [0.01, 2.22],
          [-0.56, 2.12]
        ]),
        zFront: halfD * 0.99,
        zBack: -halfD * 0.99,
        apexOffsetXY: [-0.03 * sx, 0.04 * sy],
        crownFrontZ: 0.032,
        crownBackZ: 0.03,
        colPrimary: colRock1,
        colMid: colRock2,
        colShadow: colRock3,
        colTopCap: colCap1,
        colEdge,
        cutEdgeIndices: [2]
      }),
      buildChiseledOrigamiPrism({
        polyXY: scalePoly([
          [0.01, 1.55],
          [0.44, 1.10],
          [0.48, 2.20],
          [0.24, 2.28],
          [0.01, 2.20]
        ]),
        zFront: halfD * 0.97,
        zBack: -halfD * 0.97,
        apexOffsetXY: [0.02 * sx, 0.04 * sy],
        crownFrontZ: 0.03,
        crownBackZ: 0.028,
        colPrimary: colRock1,
        colMid: colRock2,
        colShadow: colRock3,
        colTopCap: colCap2,
        colEdge,
        cutEdgeIndices: [2, 3]
      })
    );

    // 5. Tall right cliff pillar with sunlit parchment crown
    frameParts.push(
      buildChiseledOrigamiPrism({
        polyXY: scalePoly([
          [0.475, 0.024],
          [1.26, 0.024],
          [1.26, 2.26],
          [0.86, 2.34],
          [0.48, 2.20],
          [0.44, 1.10],
          [0.515, 0.62]
        ]),
        zFront: halfD,
        zBack: -halfD,
        apexOffsetXY: [0.06 * sx, 0.08 * sy],
        crownFrontZ: 0.038,
        crownBackZ: 0.034,
        colPrimary: colRock1,
        colMid: colRock2,
        colShadow: colRock3,
        colTopCap: colCap1,
        colEdge,
        cutEdgeIndices: [2, 3]
      })
    );

    // 6. Recessed dark inner arch cave lining & overhanging jagged left-brow tooth (aFeedbackMask = 0.0)
    frameParts.push(
      buildChiseledOrigamiPrism({
        polyXY: scalePoly([
          [-0.62, 0.024],
          [-0.46, 0.024],
          [-0.48, 0.56],
          [-0.38, 1.12],
          [-0.54, 1.24]
        ]),
        zFront: halfD * 0.42,
        zBack: -halfD * 0.42,
        flatCaps: true,
        colPrimary: colVoid,
        colMid: colVoid,
        colShadow: colVoid,
        colSideOverride: colVoid,
        colEdge: colJamb,
        cutEdgeIndices: [],
        feedbackMask: 0.0
      }),
      buildChiseledOrigamiPrism({
        polyXY: scalePoly([
          [0.44, 0.024],
          [0.60, 0.024],
          [0.58, 1.18],
          [0.40, 1.08],
          [0.48, 0.62]
        ]),
        zFront: halfD * 0.42,
        zBack: -halfD * 0.42,
        flatCaps: true,
        colPrimary: colVoid,
        colMid: colVoid,
        colShadow: colVoid,
        colSideOverride: colVoid,
        colEdge: colJamb,
        cutEdgeIndices: [],
        feedbackMask: 0.0
      }),
      buildChiseledOrigamiPrism({
        polyXY: scalePoly([
          [-0.43, 1.06],
          [-0.22, 1.18],
          [-0.14, 1.38],
          [-0.40, 1.22]
        ]),
        zFront: halfD * 0.38,
        zBack: -halfD * 0.38,
        flatCaps: true,
        colPrimary: colJamb,
        colMid: colVoid,
        colShadow: colVoid,
        colEdge,
        cutEdgeIndices: [0],
        feedbackMask: 0.0
      }),
      buildChiseledOrigamiPrism({
        polyXY: scalePoly([
          [-0.44, 1.12],
          [0.04, 1.52],
          [0.44, 1.08],
          [0.48, 1.64],
          [-0.46, 1.64]
        ]),
        zFront: halfD * 0.40,
        zBack: -halfD * 0.40,
        flatCaps: true,
        colPrimary: colVoid,
        colMid: colVoid,
        colShadow: colVoid,
        colSideOverride: colVoid,
        colEdge: colVoid,
        cutEdgeIndices: [],
        feedbackMask: 0.0
      })
    );

    // 7. Flanking papercraft grass tufts & threshold pebbles
    frameParts.push(
      buildGrassTuftGeometry(-1.12 * sx, apronY1, 0.36, 1.0, colGrass1, colGrass2, colEdge),
      buildGrassTuftGeometry(1.12 * sx, apronY1, 0.34, 0.92, colGrass1, colGrass2, colEdge),
      buildHorizontalSlab({
        polyXZ: [
          [-0.86 * sx, 0.42],
          [-0.64 * sx, 0.40],
          [-0.60 * sx, 0.56],
          [-0.84 * sx, 0.58]
        ],
        yBottom: apronY1,
        yTop: apronY1 + 0.11,
        colTop: colPeb1,
        colSide: colPeb2,
        colEdge
      }),
      buildHorizontalSlab({
        polyXZ: [
          [0.72 * sx, 0.38],
          [0.92 * sx, 0.36],
          [0.95 * sx, 0.50],
          [0.74 * sx, 0.52]
        ],
        yBottom: apronY1,
        yTop: apronY1 + 0.095,
        colTop: colPeb1,
        colSide: colPeb2,
        colEdge
      })
    );

    const frameGeom = this.trackGeometry(mergeTwoGroupGeometries(frameParts, true));
    this.frameMesh = new THREE.Mesh(frameGeom, twoMats);
    this.frameMesh.name = 'part_wall_arch_frame';
    this.frameMesh.castShadow = true;
    this.frameMesh.receiveShadow = true;
    this.bones.wall_frame.add(this.frameMesh);

    // 8. Inner fissure core plate on crack_glow_core (1 draw call, surfaceMaterial only, visible during cracked state)
    const glowOrigin = this.restBonePositions.crack_glow_core;
    const rawGlowGeom = buildChiseledOrigamiPrism({
      polyXY: [
        [-0.45 * sx - glowOrigin.x, 0.04 * sy - glowOrigin.y],
        [0.44 * sx - glowOrigin.x, 0.04 * sy - glowOrigin.y],
        [0.42 * sx - glowOrigin.x, 1.08 * sy - glowOrigin.y],
        [0.04 * sx - glowOrigin.x, 1.52 * sy - glowOrigin.y],
        [-0.40 * sx - glowOrigin.x, 1.12 * sy - glowOrigin.y]
      ],
      zFront: prop.shardDepth * 0.28,
      zBack: -prop.shardDepth * 0.28,
      flatCaps: true,
      colPrimary: colGlowHot,
      colMid: colGlow,
      colShadow: colGlow,
      colSideOverride: colGlowHot,
      colEdge: colGlowHot,
      cutEdgeIndices: [],
      feedbackMask: 0.0
    });
    rawGlowGeom.clearGroups();
    const glowGeom = this.trackGeometry(rawGlowGeom);
    this.crackGlowMesh = new THREE.Mesh(glowGeom, this.surfaceMaterial);
    this.crackGlowMesh.name = 'part_crack_fissure_core';
    this.bones.crack_glow_core.add(this.crackGlowMesh);

    // 9. Build the 5 articulated polygonal origami rock shards sealing the central arch
    const halfShardD = prop.shardDepth * 0.5;
    const gapScale = THREE.MathUtils.clamp(0.985 - (prop.fissureGap - 0.015) * 1.2, 0.9, 1.02);

    for (const sc of SHARD_CONFIGS) {
      const boneName = sc.shardName;
      const bOrigin = this.restBonePositions[boneName];

      let cx = 0;
      let cy = 0;
      for (const [wx, wy] of sc.polyWorldXY) {
        cx += wx * sx;
        cy += wy * sy;
      }
      cx /= sc.polyWorldXY.length;
      cy /= sc.polyWorldXY.length;

      const localPoly: Pt2[] = sc.polyWorldXY.map(([wx, wy]) => {
        const px = cx + (wx * sx - cx) * gapScale - bOrigin.x;
        const py = Math.max(apronY1 + 0.004, cy + (wy * sy - cy) * gapScale) - bOrigin.y;
        return [px, py];
      });

      const shardGeom = this.trackGeometry(
        buildChiseledOrigamiPrism({
          polyXY: localPoly,
          zFront: halfShardD - bOrigin.z,
          zBack: -halfShardD - bOrigin.z,
          apexOffsetXY: [sc.apexOffsetXY[0] * sx, sc.apexOffsetXY[1] * sy],
          crownFrontZ: 0.036,
          crownBackZ: 0.034,
          colPrimary: colRock1,
          colMid: colRock2,
          colShadow: colRock3,
          colSideOverride: colRock3.clone().lerp(colCrack, 0.22),
          colEdge,
          cutEdgeIndices: sc.cutEdges
        })
      );

      const posAttr = shardGeom.getAttribute('position');
      const corners: THREE.Vector3[] = [];
      const seen = new Set<string>();
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const key = `${vx.toFixed(3)}_${vy.toFixed(3)}_${vz.toFixed(3)}`;
        if (!seen.has(key)) {
          seen.add(key);
          corners.push(new THREE.Vector3(vx, vy, vz));
        }
      }
      this.shardLocalHullCorners.set(boneName, corners);

      const mesh = new THREE.Mesh(shardGeom, twoMats);
      mesh.name = `part_${boneName}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.bones[boneName].add(mesh);
      this.shardMeshes.set(boneName, mesh);
    }
  }

  private applyBreachKinematics(progress: number): void {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    this.breachProgress = p;

    const prop = this.spec.proportions;
    const minY = Math.max(0.003, prop.minGroundClearanceY);
    const sx = prop.wallWidth / 2.56;
    const sy = prop.wallHeight / 2.34;
    const crackedPivot = this.spec.states.cracked.defaultProgress || 0.24;

    this.bones.root_ground.position.set(0, 0, 0);
    this.bones.root_ground.rotation.set(0, this.facingYawRad, 0);
    this.bones.wall_frame.position.copy(this.restBonePositions.wall_frame);
    this.bones.wall_frame.rotation.set(0, 0, 0);

    const glowRest = this.restBonePositions.crack_glow_core;
    if (this.crackGlowMesh) {
      if (p <= 0.03 || p >= 0.68) {
        this.crackGlowMesh.visible = false;
        this.bones.crack_glow_core.position.copy(glowRest);
        this.bones.crack_glow_core.scale.set(0.01, 0.01, 0.01);
      } else {
        this.crackGlowMesh.visible = true;
        const glowBand = p <= crackedPivot
          ? p / Math.max(0.01, crackedPivot)
          : Math.max(0, 1 - (p - crackedPivot) / Math.max(0.01, 0.68 - crackedPivot));
        const pulse = 1 + Math.sin(this.elapsedSec * 4.2) * 0.04 * glowBand;
        this.bones.crack_glow_core.position.set(glowRest.x, glowRest.y, glowRest.z);
        this.bones.crack_glow_core.scale.set(
          THREE.MathUtils.lerp(0.92, 1.03, glowBand),
          THREE.MathUtils.lerp(0.94, 1.02, glowBand),
          THREE.MathUtils.lerp(0.72, 1.12 * pulse, glowBand)
        );
      }
    }

    const tmpQuat = new THREE.Quaternion();
    const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
    const tmpVec = new THREE.Vector3();

    for (const sc of SHARD_CONFIGS) {
      const bName = sc.shardName;
      const bone = this.bones[bName];
      const rest = this.restBonePositions[bName];

      let ox: number, oy: number, oz: number;
      let rx: number, ry: number, rz: number;
      let shardScale = 1.0;

      if (p <= crackedPivot) {
        const u = crackedPivot > 1e-4 ? p / crackedPivot : 0;
        const ease = 1 - Math.pow(1 - u, 1.8);
        ox = sc.crackedOffset[0] * sx * ease;
        oy = sc.crackedOffset[1] * sy * ease;
        oz = sc.crackedOffset[2] * ease;
        rx = sc.crackedRot[0] * ease;
        ry = sc.crackedRot[1] * ease;
        rz = sc.crackedRot[2] * ease;
      } else {
        const u = (p - crackedPivot) / Math.max(1e-4, 1 - crackedPivot);
        const horizontalEase = 1 - Math.pow(1 - u, 2.1);
        const dropEase = u * u * (3 - 2 * u);
        const hop = Math.sin(u * Math.PI) * sc.hopHeight;
        shardScale = THREE.MathUtils.lerp(1.0, 0.48, dropEase);

        ox = THREE.MathUtils.lerp(sc.crackedOffset[0] * sx, sc.breachedOffset[0] * sx, horizontalEase);
        oy = THREE.MathUtils.lerp(sc.crackedOffset[1] * sy, sc.breachedOffset[1] * sy, dropEase) + hop;
        oz = THREE.MathUtils.lerp(sc.crackedOffset[2], sc.breachedOffset[2], horizontalEase);

        rx = THREE.MathUtils.lerp(sc.crackedRot[0], sc.breachedRot[0], dropEase);
        ry = THREE.MathUtils.lerp(sc.crackedRot[1], sc.breachedRot[1], horizontalEase);
        rz = THREE.MathUtils.lerp(sc.crackedRot[2], sc.breachedRot[2], dropEase);
      }

      tmpEuler.set(rx, ry, rz);
      tmpQuat.setFromEuler(tmpEuler);

      let posY = rest.y + oy;
      const corners = this.shardLocalHullCorners.get(bName);
      if (corners && corners.length > 0) {
        let lowestLocalRotY = Infinity;
        for (const c of corners) {
          tmpVec.copy(c).multiplyScalar(shardScale).applyQuaternion(tmpQuat);
          if (tmpVec.y < lowestLocalRotY) lowestLocalRotY = tmpVec.y;
        }
        if (posY + lowestLocalRotY < minY) {
          posY = minY - lowestLocalRotY;
        } else if (p > 0.96) {
          const snapT = (p - 0.96) / 0.04;
          posY = THREE.MathUtils.lerp(posY, minY - lowestLocalRotY, snapT);
        }
      }

      bone.position.set(rest.x + ox, posY, rest.z + oz);
      bone.rotation.copy(tmpEuler);
      bone.scale.set(shardScale, shardScale, shardScale);
    }

    if (p >= this.spec.states.passableThreshold) {
      this.wallState = 'breached';
    } else if (p > 0.05) {
      this.wallState = 'cracked';
    } else {
      this.wallState = 'intact';
    }

    this.root.updateMatrixWorld(true);
  }

  public setWallState(state: FoldCrackWallState): void {
    const progress = this.spec.states[state].defaultProgress;
    this.targetBreachProgress = progress;
    this.applyBreachKinematics(progress);
    this.wallState = state;
  }

  public getWallState(): FoldCrackWallState {
    return this.wallState;
  }

  public setBreachProgress(progress: number): void {
    const clamped = THREE.MathUtils.clamp(progress, 0, 1);
    this.targetBreachProgress = clamped;
    this.applyBreachKinematics(clamped);
  }

  public getBreachProgress(): number {
    return this.breachProgress;
  }

  public transitionToState(state: FoldCrackWallState): void {
    this.targetBreachProgress = this.spec.states[state].defaultProgress;
  }

  public setTheme(theme: FoldCrackWallTheme): void {
    if (!this.spec.themes[theme]) return;
    if (this.theme === theme) return;
    this.theme = theme;
    const savedProgress = this.breachProgress;
    this.rebuildThemedMeshes();
    this.applyBreachKinematics(savedProgress);
  }

  public getTheme(): FoldCrackWallTheme {
    return this.theme;
  }

  public update(dtSec: number): void {
    const dt = Math.max(0, dtSec);
    this.elapsedSec += dt;

    const diff = this.targetBreachProgress - this.breachProgress;
    if (Math.abs(diff) > 1e-5) {
      const step = this.spec.states.transitionSpeedPerSec * dt;
      const next = Math.abs(diff) <= step ? this.targetBreachProgress : this.breachProgress + Math.sign(diff) * step;
      this.applyBreachKinematics(next);
    } else if (this.wallState === 'cracked') {
      this.applyBreachKinematics(this.breachProgress);
    }
  }

  public setFacingYaw(yawRad: number): void {
    this.facingYawRad = yawRad;
    this.bones.root_ground.rotation.y = yawRad;
    this.root.updateMatrixWorld(true);
  }

  public setCompassDirection(dir: CompassDirection8): void {
    this.setFacingYaw(COMPASS_YAW_RAD[dir]);
  }

  public getFacingYaw(): number {
    return this.facingYawRad;
  }

  public setTelegraph(weight: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public setHitFlash(weight: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) this.setTelegraph(feedback.telegraph);
    if (feedback.hitFlash !== undefined) this.setHitFlash(feedback.hitFlash);
  }

  public getNavigationProxy(): FoldCrackWallNavigationProxy {
    const prop = this.spec.proportions;
    const halfW = prop.wallWidth * 0.5;
    const halfD = prop.wallDepth * 0.5;
    const corridorHalfW = Math.max(0.32, prop.archHalfWidth * 0.9);
    const passable = this.breachProgress >= this.spec.states.passableThreshold;

    if (!passable) {
      return {
        state: this.wallState,
        breachProgress: this.breachProgress,
        passable: false,
        facingYawRad: this.facingYawRad,
        blockers: [
          {
            id: 'wall-sealed-barrier',
            min: [-halfW, 0, -halfD] as const,
            max: [halfW, prop.wallHeight, halfD] as const
          }
        ],
        corridor: null
      };
    }

    return {
      state: this.wallState,
      breachProgress: this.breachProgress,
      passable: true,
      facingYawRad: this.facingYawRad,
      blockers: [
        {
          id: 'pillar-and-rubble-left',
          min: [-halfW, 0, -halfD - 0.24] as const,
          max: [-corridorHalfW, prop.wallHeight, halfD + 0.28] as const
        },
        {
          id: 'pillar-and-rubble-right',
          min: [corridorHalfW, 0, -halfD - 0.24] as const,
          max: [halfW, prop.wallHeight, halfD + 0.28] as const
        }
      ],
      corridor: {
        id: 'breached-arch-corridor',
        min: [-corridorHalfW, 0, -prop.apronDepth * 0.5] as const,
        max: [corridorHalfW, prop.archApexY, prop.apronDepth * 0.5] as const
      }
    };
  }

  public getSocketWorldPosition(socket: FoldCrackWallSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): PropBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    let drawCalls = 0;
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
          drawCalls += geom.groups.length > 0 ? geom.groups.length : 1;
        } else if (mesh.material) {
          matSet.add(mesh.material);
          drawCalls += 1;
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
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    this.ownedGeometries.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createFoldCrackWallProp(customSpec?: DeepPartial<FoldCrackWallAssetSpec>): FoldCrackWallProp {
  return new FoldCrackWallProp(customSpec);
}
