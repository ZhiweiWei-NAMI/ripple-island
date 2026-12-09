import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type WaterfallCurtainState = 'closed' | 'parted';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type WaterfallEntrySocketName =
  | 'ground'
  | 'waterfallCrest'
  | 'splashFoam'
  | 'caveEntry'
  | 'hiddenAlcove';

export type WaterfallEntryBoneName =
  | 'root_ground'
  | 'cliff_arch'
  | 'alcove_secret'
  | 'curtain_crest'
  | 'curtain_knee_l'
  | 'curtain_knee_r'
  | 'curtain_foot_l'
  | 'curtain_foot_r'
  | 'foam_left'
  | 'foam_right';

export type DeepPartial<T> = T extends ReadonlyArray<unknown>
  ? T
  : T extends (...args: never[]) => unknown
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

export interface WaterfallEntryPalette {
  cliffRockLight: string;
  cliffRockPrimary: string;
  cliffRockMid: string;
  cliffRockShadow: string;
  mossSunlit: string;
  mossPrimary: string;
  mossDeep: string;
  leafLight: string;
  leafDark: string;
  caveVoid: string;
  caveInnerWall: string;
  alcoveFloor: string;
  alcovePedestal: string;
  cloverLeafLight: string;
  cloverLeafShade: string;
  cloverStem: string;
  waterCyanMid: string;
  waterCyanLight: string;
  waterTealDeep: string;
  paperWhiteEdge: string;
  foamWhite: string;
  foamShadow: string;
  poolTurquoise: string;
  poolDeep: string;
  shoreSand: string;
  shoreSide: string;
  telegraphRim: string;
  hitFlashTint: string;
}

export interface WaterfallEntryAssetSpec {
  schema: string;
  id: string;
  assetCode?: string;
  moduleCode?: string;
  taskNumber?: string;
  displayName: string;
  island: string;
  category: string;
  coordinateSystem?: { up: string; forward: string; right: string; groundY: number; unit: string };
  palette: WaterfallEntryPalette;
  proportions: {
    cliffWidth: number;
    cliffHeight: number;
    cliffDepth: number;
    archWidth: number;
    archApexY: number;
    alcoveDepth: number;
    curtainTopY: number;
    curtainFootY: number;
    curtainClosedWidth: number;
    curtainThickness: number;
    poolSurfaceY: number;
    minGroundClearanceY: number;
  };
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<
    WaterfallEntrySocketName,
    { bone: WaterfallEntryBoneName; offset: [number, number, number]; purpose: string }
  >;
  states: {
    closed: { defaultProgress: number; cavePassable: boolean };
    parted: { defaultProgress: number; cavePassable: boolean };
    passableThreshold: number;
    transitionSpeedPerSec: number;
    flowPulseHz: number;
    curtainShimmerAmp: number;
    foamBreathAmp: number;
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

export interface WaterfallEntryNavigationProxy {
  readonly state: WaterfallCurtainState;
  readonly partProgress: number;
  readonly cavePassable: boolean;
  readonly facingYawRad: number;
  readonly cliffBlockers: readonly NavigationBoxLocal[];
  readonly curtainBlocker: NavigationBoxLocal | null;
  readonly alcoveCorridor: NavigationBoxLocal | null;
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

const DEFAULT_SPEC = assetSpecJson as unknown as WaterfallEntryAssetSpec;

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
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  let hasSkinning = false;

  for (const g of geoms) {
    if (g.getAttribute('skinIndex') && g.getAttribute('skinWeight')) {
      hasSkinning = true;
    }
  }

  for (const g of geoms) {
    const vOffset = positions.length / 3;
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    const msk = g.getAttribute('aFeedbackMask');
    const skIdx = g.getAttribute('skinIndex');
    const skWgt = g.getAttribute('skinWeight');

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      colors.push(col.getX(i), col.getY(i), col.getZ(i));
      masks.push(msk ? msk.getX(i) : 1.0);
      if (hasSkinning) {
        if (skIdx && skWgt) {
          skinIndices.push(skIdx.getX(i), skIdx.getY(i), skIdx.getZ(i), skIdx.getW(i));
          skinWeights.push(skWgt.getX(i), skWgt.getY(i), skWgt.getZ(i), skWgt.getW(i));
        } else {
          skinIndices.push(0, 0, 0, 0);
          skinWeights.push(1, 0, 0, 0);
        }
      }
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
  if (hasSkinning) {
    merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  }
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

  mat.customProgramCacheKey = () => (opts.isCutEdge ? 'waterfall_entry_cut_edge_v1' : 'waterfall_entry_surface_v1');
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

function buildChiseledPrismXY(opts: {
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
  colEdge: THREE.Color;
  cutEdgeIndices?: number[];
  emitFrontEdges?: boolean;
  emitBackEdges?: boolean;
  feedbackMask?: number;
}): THREE.BufferGeometry {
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
  const crownF = opts.crownFrontZ ?? 0.028;
  const crownB = opts.crownBackZ ?? 0.024;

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
      const sunDot = nx2 * 0.32 + ny2 * 0.9;
      const fCol = sunDot > 0.35 ? (opts.colTopCap ?? opts.colPrimary) : sunDot > -0.25 ? opts.colPrimary : opts.colMid;
      const bCol = sunDot > 0.35 ? opts.colPrimary : opts.colShadow;

      pushOrientedTriangle(
        surfIdx,
        positions,
        addV(ax, ay, opts.zFront + crownF, fCol),
        addV(x0, y0, opts.zFront, fCol),
        addV(x1, y1, opts.zFront, fCol),
        fwdDir
      );

      pushOrientedTriangle(
        surfIdx,
        positions,
        addV(ax, ay, opts.zBack - crownB, bCol),
        addV(x1, y1, opts.zBack, bCol),
        addV(x0, y0, opts.zBack, bCol),
        backDir
      );
    }

    const sideCol = ny2 > 0.55 && opts.colTopCap ? opts.colTopCap : ny2 < -0.35 ? opts.colShadow : opts.colMid;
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

    const allowEdge = edgeSet ? edgeSet.has(i) : ny2 > -0.8;
    if (opts.emitFrontEdges !== false && allowEdge) {
      const wIn = 0.0085;
      const zEps = 0.0012;
      const eOut = new THREE.Vector3(nx2 * 0.3, ny2 * 0.3, 1).normalize();
      pushOrientedQuad(
        edgeIdx,
        positions,
        addV(x0, y0, opts.zFront + zEps, opts.colEdge),
        addV(x1, y1, opts.zFront + zEps, opts.colEdge),
        addV(x1 - nx2 * wIn, y1 - ny2 * wIn, opts.zFront + zEps + (opts.flatCaps ? 0 : crownF * 0.05), opts.colEdge),
        addV(x0 - nx2 * wIn, y0 - ny2 * wIn, opts.zFront + zEps + (opts.flatCaps ? 0 : crownF * 0.05), opts.colEdge),
        eOut
      );
    }

    if (opts.emitBackEdges && allowEdge) {
      const wIn = 0.0085;
      const zEps = 0.0012;
      const eOutB = new THREE.Vector3(nx2 * 0.3, ny2 * 0.3, -1).normalize();
      pushOrientedQuad(
        edgeIdx,
        positions,
        addV(x1, y1, opts.zBack - zEps, opts.colEdge),
        addV(x0, y0, opts.zBack - zEps, opts.colEdge),
        addV(x0 - nx2 * wIn, y0 - ny2 * wIn, opts.zBack - zEps - (opts.flatCaps ? 0 : crownB * 0.05), opts.colEdge),
        addV(x1 - nx2 * wIn, y1 - ny2 * wIn, opts.zBack - zEps - (opts.flatCaps ? 0 : crownB * 0.05), opts.colEdge),
        eOutB
      );
    }
  }

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx, opts.feedbackMask ?? 1.0);
}

function buildHorizontalSlabXZ(opts: {
  polyXZ: Pt2[];
  yBottom: number;
  yTop: number;
  crownY?: number;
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

  if (opts.crownY) {
    const topC = addV(cx, opts.yTop + opts.crownY, cz, opts.colTop);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      pushOrientedTriangle(
        surfIdx,
        positions,
        topC,
        addV(ring[i][0], opts.yTop, ring[i][1], opts.colTop),
        addV(ring[j][0], opts.yTop, ring[j][1], opts.colTop),
        upDir
      );
    }
  } else {
    const topVerts = ring.map(([x, z]) => addV(x, opts.yTop, z, opts.colTop));
    for (let i = 1; i < n - 1; i++) {
      pushOrientedTriangle(surfIdx, positions, topVerts[0], topVerts[i], topVerts[i + 1], upDir);
    }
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
        addV(x0, opts.yTop + 0.001, z0, opts.colEdge),
        addV(x1, opts.yTop + 0.001, z1, opts.colEdge),
        addV(THREE.MathUtils.lerp(x1, cx, 0.035), opts.yTop + 0.001, THREE.MathUtils.lerp(z1, cz, 0.035), opts.colEdge),
        addV(THREE.MathUtils.lerp(x0, cx, 0.035), opts.yTop + 0.001, THREE.MathUtils.lerp(z0, cz, 0.035), opts.colEdge),
        upDir
      );
    }
  }

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx, opts.feedbackMask ?? 1.0);
}

/**
 * Builds a crisp 5-vertex origami hanging moss drip lobe draping down a cliff face.
 */
function buildMossDripLobe(
  cx: number,
  topY: number,
  dropH: number,
  halfW: number,
  zFront: number,
  thickness: number,
  colTop: THREE.Color,
  colMid: THREE.Color,
  colDeep: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const poly: Pt2[] = [
    [cx - halfW, topY],
    [cx - halfW * 0.82, topY - dropH * 0.68],
    [cx, topY - dropH],
    [cx + halfW * 0.82, topY - dropH * 0.68],
    [cx + halfW, topY]
  ];
  return buildChiseledPrismXY({
    polyXY: poly,
    zFront,
    zBack: zFront - thickness,
    flatCaps: true,
    colPrimary: colMid,
    colMid: colDeep,
    colShadow: colDeep,
    colTopCap: colTop,
    colEdge,
    cutEdgeIndices: [2]
  });
}

/**
 * Builds a sleek 3-blade papercraft plant tuft on top of moss or beside coastal boulders.
 */
function buildLeafTuft(
  bx: number,
  by: number,
  bz: number,
  scale: number,
  colLight: THREE.Color,
  colDark: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const specs = [
    { lx: -0.14 * scale, h: 0.36 * scale, w: 0.068 * scale, col: colLight },
    { lx: 0.01 * scale, h: 0.45 * scale, w: 0.075 * scale, col: colLight },
    { lx: 0.15 * scale, h: 0.34 * scale, w: 0.065 * scale, col: colDark }
  ];
  return mergeTwoGroupGeometries(
    specs.map((s) =>
      buildChiseledPrismXY({
        polyXY: [
          [bx - s.w, by],
          [bx + s.w, by],
          [bx + s.lx * 1.25, by + s.h]
        ],
        zFront: bz + 0.015 * scale,
        zBack: bz - 0.015 * scale,
        flatCaps: true,
        colPrimary: s.col,
        colMid: colDark,
        colShadow: colDark,
        colEdge,
        cutEdgeIndices: [1]
      })
    ),
    true
  );
}

/**
 * Builds the iconic 4-leaf papercraft clover emblem inside the hidden waterfall alcove (matches 11-interaction-states.png).
 */
function buildFourLeafCloverGeometry(
  colLeafLight: THREE.Color,
  colLeafShade: THREE.Color,
  colStem: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const centerY = 0.52;

  parts.push(
    buildChiseledPrismXY({
      polyXY: [
        [-0.022, 0.0],
        [0.022, 0.0],
        [0.016, centerY],
        [-0.016, centerY]
      ],
      zFront: 0.016,
      zBack: -0.016,
      flatCaps: true,
      colPrimary: colStem,
      colMid: colStem,
      colShadow: colStem,
      colEdge,
      cutEdgeIndices: []
    })
  );

  const angles = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.75, -Math.PI * 0.25];
  for (const a of angles) {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rot = (u: number, v: number): Pt2 => [u * ca - v * sa, centerY + u * sa + v * ca];
    const r = 0.25;
    const petalPoly: Pt2[] = [
      rot(0.015, 0),
      rot(r * 0.86, -r * 0.42),
      rot(r * 1.05, -r * 0.10),
      rot(r * 0.88, 0),
      rot(r * 0.96, r * 0.36)
    ];
    const isUpper = sa > 0;
    parts.push(
      buildChiseledPrismXY({
        polyXY: petalPoly,
        zFront: 0.022,
        zBack: -0.018,
        flatCaps: true,
        colPrimary: isUpper ? colLeafLight : colLeafShade,
        colMid: colLeafShade,
        colShadow: colLeafShade,
        colTopCap: colLeafLight,
        colEdge,
        cutEdgeIndices: [1, 3]
      })
    );
  }

  return mergeTwoGroupGeometries(parts, true);
}

/**
 * Builds a crisp 5-vertex origami arc white foam cloud puff grounded at local y = 0.
 */
function buildFoamCloudPuff(
  cx: number,
  cz: number,
  radiusX: number,
  heightY: number,
  depthZ: number,
  colWhite: THREE.Color,
  colShadow: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const segs = 3;
  const poly: Pt2[] = [];
  for (let i = 0; i <= segs; i++) {
    const theta = Math.PI - (i / segs) * Math.PI;
    poly.push([cx + Math.cos(theta) * radiusX, Math.max(0.002, Math.sin(theta) * heightY)]);
  }
  return buildChiseledPrismXY({
    polyXY: poly,
    zFront: cz + depthZ * 0.5,
    zBack: cz - depthZ * 0.5,
    flatCaps: true,
    colPrimary: colWhite,
    colMid: colShadow,
    colShadow,
    colTopCap: colWhite,
    colEdge,
    cutEdgeIndices: [0, 1, 2]
  });
}

/**
 * Builds 4 overlapping layered cyan-blue & warm-white origami waterfall curtain strips skinned across
 * [0: curtain_crest, 1: curtain_knee_l, 2: curtain_knee_r, 3: curtain_foot_l, 4: curtain_foot_r].
 */
function buildSkinnedWaterfallCurtainGeometry(spec: WaterfallEntryAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;

  const colCyanMid = new THREE.Color(p.waterCyanMid);
  const colCyanLight = new THREE.Color(p.waterCyanLight);
  const colTealDeep = new THREE.Color(p.waterTealDeep);
  const colWhite = new THREE.Color(p.paperWhiteEdge);

  const strips: Array<{
    u0: number;
    u1: number;
    zLayerOffset: number;
    ridgeCreaseZ: number;
    colLeft: THREE.Color;
    colRight: THREE.Color;
    whiteStreakSide: 'left' | 'center' | 'right';
  }> = [
    { u0: 0.0, u1: 0.28, zLayerOffset: 0.018, ridgeCreaseZ: 0.015, colLeft: colCyanLight, colRight: colCyanMid, whiteStreakSide: 'left' },
    { u0: 0.24, u1: 0.53, zLayerOffset: 0.006, ridgeCreaseZ: 0.017, colLeft: colCyanMid, colRight: colCyanLight, whiteStreakSide: 'center' },
    { u0: 0.49, u1: 0.77, zLayerOffset: 0.015, ridgeCreaseZ: 0.015, colLeft: colCyanLight, colRight: colCyanMid, whiteStreakSide: 'left' },
    { u0: 0.73, u1: 1.0, zLayerOffset: 0.005, ridgeCreaseZ: 0.015, colLeft: colCyanMid, colRight: colTealDeep, whiteStreakSide: 'right' }
  ];

  const stationSs = [0.0, 0.46, 0.76, 1.0];
  const xLeftTop = -prop.curtainClosedWidth * 0.47;
  const xRightTop = prop.curtainClosedWidth * 0.41;
  const xLeftBot = -prop.curtainClosedWidth * 0.52;
  const xRightBot = prop.curtainClosedWidth * 0.48;
  const halfT = prop.curtainThickness * 0.5;

  const positions: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const surfIdx: number[] = [];
  const edgeIdx: number[] = [];

  const evalSkin = (uHoriz: number, sVert: number): { idx: [number, number, number, number]; wgt: [number, number, number, number] } => {
    const u = THREE.MathUtils.clamp(uHoriz, 0, 1);
    if (sVert <= 0.48) {
      const t = THREE.MathUtils.clamp(sVert / 0.48, 0, 1);
      const smooth = t * t * (3 - 2 * t);
      const wCrest = 1 - smooth * 0.92;
      const wMid = 1 - wCrest;
      return {
        idx: [0, 1, 2, 0],
        wgt: [wCrest, wMid * (1 - u), wMid * u, 0]
      };
    }
    const t = THREE.MathUtils.clamp((sVert - 0.48) / 0.52, 0, 1);
    const smooth = t * t * (3 - 2 * t);
    const wMid = (1 - smooth) * 0.92;
    const wBot = 1 - wMid;
    return {
      idx: [1, 2, 3, 4],
      wgt: [wMid * (1 - u), wMid * u, wBot * (1 - u), wBot * u]
    };
  };

  const addV = (pt: THREE.Vector3, c: THREE.Color, uHoriz: number, sVert: number): number => {
    const id = positions.length / 3;
    const sk = evalSkin(uHoriz, sVert);
    positions.push(pt.x, pt.y, pt.z);
    colors.push(c.r, c.g, c.b);
    skinIndices.push(sk.idx[0], sk.idx[1], sk.idx[2], sk.idx[3]);
    skinWeights.push(sk.wgt[0], sk.wgt[1], sk.wgt[2], sk.wgt[3]);
    return id;
  };

  const evalArchPos = (uHoriz: number, sVert: number, zOff: number): THREE.Vector3 => {
    const xL = THREE.MathUtils.lerp(xLeftTop, xLeftBot, sVert);
    const xR = THREE.MathUtils.lerp(xRightTop, xRightBot, sVert);
    const x = THREE.MathUtils.lerp(xL, xR, uHoriz);
    const y = THREE.MathUtils.lerp(prop.curtainTopY, prop.curtainFootY, Math.pow(sVert, 1.12));
    const zBase = THREE.MathUtils.lerp(0.14, 0.44, Math.pow(sVert, 0.72)) + Math.sin(sVert * Math.PI) * 0.045;
    return new THREE.Vector3(x, y, zBase + zOff);
  };

  const fwdUp = new THREE.Vector3(0, 0.25, 1).normalize();
  const backDown = new THREE.Vector3(0, -0.25, -1).normalize();
  const leftOut = new THREE.Vector3(-1, 0, 0);
  const rightOut = new THREE.Vector3(1, 0, 0);
  const upOut = new THREE.Vector3(0, 1, 0.3).normalize();
  const downOut = new THREE.Vector3(0, -1, 0.2).normalize();

  for (const st of strips) {
    const uMid = (st.u0 + st.u1) * 0.5;
    const rows: Array<{
      fL: THREE.Vector3;
      fC: THREE.Vector3;
      fR: THREE.Vector3;
      bL: THREE.Vector3;
      bR: THREE.Vector3;
      s: number;
    }> = [];

    for (const s of stationSs) {
      const zF = st.zLayerOffset + halfT;
      const zB = st.zLayerOffset - halfT;
      rows.push({
        fL: evalArchPos(st.u0, s, zF),
        fC: evalArchPos(uMid, s, zF + st.ridgeCreaseZ),
        fR: evalArchPos(st.u1, s, zF),
        bL: evalArchPos(st.u0, s, zB),
        bR: evalArchPos(st.u1, s, zB),
        s
      });
    }

    for (let r = 0; r < rows.length - 1; r++) {
      const r0 = rows[r];
      const r1 = rows[r + 1];
      const crestBright = r === 0 ? 0.24 : 0;
      const cL = st.colLeft.clone().lerp(colWhite, crestBright);
      const cR = st.colRight.clone().lerp(colWhite, crestBright * 0.65);

      pushOrientedQuad(
        surfIdx,
        positions,
        addV(r0.fL, cL, st.u0, r0.s),
        addV(r1.fL, cL, st.u0, r1.s),
        addV(r1.fC, cL, uMid, r1.s),
        addV(r0.fC, cL, uMid, r0.s),
        fwdUp
      );
      pushOrientedQuad(
        surfIdx,
        positions,
        addV(r0.fC, cR, uMid, r0.s),
        addV(r1.fC, cR, uMid, r1.s),
        addV(r1.fR, cR, st.u1, r1.s),
        addV(r0.fR, cR, st.u1, r0.s),
        fwdUp
      );

      pushOrientedQuad(
        surfIdx,
        positions,
        addV(r0.bR, colTealDeep, st.u1, r0.s),
        addV(r1.bR, colTealDeep, st.u1, r1.s),
        addV(r1.bL, colTealDeep, st.u0, r1.s),
        addV(r0.bL, colTealDeep, st.u0, r0.s),
        backDown
      );

      pushOrientedQuad(
        edgeIdx,
        positions,
        addV(r0.bL, colWhite, st.u0, r0.s),
        addV(r1.bL, colWhite, st.u0, r1.s),
        addV(r1.fL, colWhite, st.u0, r1.s),
        addV(r0.fL, colWhite, st.u0, r0.s),
        leftOut
      );
      pushOrientedQuad(
        edgeIdx,
        positions,
        addV(r0.fR, colWhite, st.u1, r0.s),
        addV(r1.fR, colWhite, st.u1, r1.s),
        addV(r1.bR, colWhite, st.u1, r1.s),
        addV(r0.bR, colWhite, st.u1, r0.s),
        rightOut
      );

      const uS0 =
        st.whiteStreakSide === 'left'
          ? st.u0 + 0.01
          : st.whiteStreakSide === 'right'
            ? st.u1 - 0.048
            : uMid - 0.02;
      const uS1 = uS0 + 0.036;
      const zStreak = st.zLayerOffset + halfT + st.ridgeCreaseZ + 0.0022;
      pushOrientedQuad(
        edgeIdx,
        positions,
        addV(evalArchPos(uS0, r0.s, zStreak), colWhite, uS0, r0.s),
        addV(evalArchPos(uS0, r1.s, zStreak), colWhite, uS0, r1.s),
        addV(evalArchPos(uS1, r1.s, zStreak), colWhite, uS1, r1.s),
        addV(evalArchPos(uS1, r0.s, zStreak), colWhite, uS1, r0.s),
        fwdUp
      );
    }

    const topR = rows[0];
    pushOrientedQuad(surfIdx, positions, addV(topR.bL, colWhite, st.u0, 0), addV(topR.fL, colWhite, st.u0, 0), addV(topR.fR, colWhite, st.u1, 0), addV(topR.bR, colWhite, st.u1, 0), upOut);

    const botR = rows[rows.length - 1];
    pushOrientedQuad(surfIdx, positions, addV(botR.fL, colCyanLight, st.u0, 1), addV(botR.bL, colCyanLight, st.u0, 1), addV(botR.bR, colCyanLight, st.u1, 1), addV(botR.fR, colCyanLight, st.u1, 1), downOut);
  }

  const geom = finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx, 1.0);
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  return geom;
}

export class WaterfallEntryProp {
  public readonly spec: WaterfallEntryAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<WaterfallEntryBoneName, THREE.Bone>;
  public readonly sockets: Record<WaterfallEntrySocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<WaterfallEntryBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedSkeletons: THREE.Skeleton[] = [];

  private alcoveEmblemMesh!: THREE.Mesh;
  private curtainSkinnedMesh!: THREE.SkinnedMesh;

  private curtainState: WaterfallCurtainState = 'closed';
  private partProgress = 0;
  private targetPartProgress = 0;
  private elapsedSec = 0;
  private facingYawRad = 0;
  private alcoveEmblemVisible = true;

  constructor(customSpec?: DeepPartial<WaterfallEntryAssetSpec>) {
    this.spec = customSpec
      ? deepMergeSpec<WaterfallEntryAssetSpec>(DEFAULT_SPEC, customSpec)
      : deepMergeSpec<WaterfallEntryAssetSpec>(DEFAULT_SPEC);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPapercraftMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.88,
      isCutEdge: false
    });
    this.surfaceMaterial.name = 'waterfall_entry_surface';

    this.cutEdgeMaterial = createPapercraftMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.94,
      isCutEdge: true
    });
    this.cutEdgeMaterial.name = 'waterfall_entry_cut_edge';

    const boneMap = {} as Record<WaterfallEntryBoneName, THREE.Bone>;
    const restMap = {} as Record<WaterfallEntryBoneName, THREE.Vector3>;
    for (const bDef of this.spec.bones) {
      const bName = bDef.name as WaterfallEntryBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;
      if (bDef.parent) {
        boneMap[bDef.parent as WaterfallEntryBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<WaterfallEntrySocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as WaterfallEntrySocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assemblePapercraftParts();
    this.setCurtainState('closed');
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    this.ownedGeometries.push(geom);
    return geom;
  }

  private assemblePapercraftParts(): void {
    const p = this.spec.palette;
    const prop = this.spec.proportions;
    const twoMats = [this.surfaceMaterial, this.cutEdgeMaterial];

    const colRockLight = new THREE.Color(p.cliffRockLight);
    const colRock1 = new THREE.Color(p.cliffRockPrimary);
    const colRock2 = new THREE.Color(p.cliffRockMid);
    const colRock3 = new THREE.Color(p.cliffRockShadow);
    const colMossSun = new THREE.Color(p.mossSunlit);
    const colMoss1 = new THREE.Color(p.mossPrimary);
    const colMoss2 = new THREE.Color(p.mossDeep);
    const colLeaf1 = new THREE.Color(p.leafLight);
    const colLeaf2 = new THREE.Color(p.leafDark);
    const colVoid = new THREE.Color(p.caveVoid);
    const colCaveWall = new THREE.Color(p.caveInnerWall);
    const colAlcove1 = new THREE.Color(p.alcoveFloor);
    const colAlcove2 = new THREE.Color(p.alcovePedestal);
    const colClover1 = new THREE.Color(p.cloverLeafLight);
    const colClover2 = new THREE.Color(p.cloverLeafShade);
    const colStem = new THREE.Color(p.cloverStem);
    const colCyan1 = new THREE.Color(p.waterCyanLight);
    const colCyan2 = new THREE.Color(p.waterCyanMid);
    const colEdge = new THREE.Color(p.paperWhiteEdge);
    const colFoam1 = new THREE.Color(p.foamWhite);
    const colFoam2 = new THREE.Color(p.foamShadow);
    const colPool1 = new THREE.Color(p.poolTurquoise);
    const colPool2 = new THREE.Color(p.poolDeep);
    const colShore1 = new THREE.Color(p.shoreSand);
    const colShore2 = new THREE.Color(p.shoreSide);

    const minY = Math.max(0.002, prop.minGroundClearanceY);
    const poolY = Math.max(minY + 0.038, prop.poolSurfaceY);
    const sx = prop.cliffWidth / 2.58;
    const sy = prop.cliffHeight / 2.22;
    const sz = prop.cliffDepth / 1.82;

    const cliffParts: THREE.BufferGeometry[] = [];

    // 1A. Shallow plunge pool base + cut-paper diagonal white ripples + right shore bank
    cliffParts.push(
      buildHorizontalSlabXZ({
        polyXZ: [
          [-1.30 * sx, -0.10 * sz],
          [0.72 * sx, -0.10 * sz],
          [0.42 * sx, 0.96 * sz],
          [-1.30 * sx, 0.96 * sz]
        ],
        yBottom: minY,
        yTop: poolY,
        colTop: colPool1,
        colSide: colPool2
      }),
      buildHorizontalSlabXZ({
        polyXZ: [
          [-0.56 * sx, 0.72 * sz],
          [-0.08 * sx, 0.56 * sz],
          [-0.14 * sx, 0.63 * sz],
          [-0.64 * sx, 0.80 * sz]
        ],
        yBottom: poolY + 0.001,
        yTop: poolY + 0.005,
        colTop: colEdge,
        colSide: colEdge
      }),
      buildHorizontalSlabXZ({
        polyXZ: [
          [0.26 * sx, 0.62 * sz],
          [0.44 * sx, 0.62 * sz],
          [-0.12 * sx, 0.95 * sz],
          [-0.28 * sx, 0.95 * sz]
        ],
        yBottom: poolY + 0.001,
        yTop: poolY + 0.005,
        colTop: colEdge,
        colSide: colEdge
      }),
      buildHorizontalSlabXZ({
        polyXZ: [
          [-0.68 * sx, -0.88 * sz],
          [1.30 * sx, -0.88 * sz],
          [1.30 * sx, 0.96 * sz],
          [0.36 * sx, 0.96 * sz]
        ],
        yBottom: minY + 0.001,
        yTop: poolY + 0.012,
        colTop: colShore1,
        colSide: colShore2
      })
    );

    // 1B. Deep recessed dark secret cave alcove lining + raised inner collectible pedestal (aFeedbackMask = 0.0 on void)
    cliffParts.push(
      buildChiseledPrismXY({
        polyXY: [
          [-0.78 * sx, poolY],
          [0.84 * sx, poolY],
          [0.82 * sx, 1.72 * sy],
          [-0.76 * sx, 1.72 * sy]
        ],
        zFront: -0.58 * sz,
        zBack: -0.86 * sz,
        flatCaps: true,
        colPrimary: colVoid,
        colMid: colVoid,
        colShadow: colVoid,
        colEdge: colCaveWall,
        emitFrontEdges: false,
        feedbackMask: 0.0
      }),
      buildHorizontalSlabXZ({
        polyXZ: [
          [-0.84 * sx, -0.78 * sz],
          [-0.46 * sx, -0.78 * sz],
          [-0.44 * sx, 0.16 * sz],
          [-0.84 * sx, 0.16 * sz]
        ],
        yBottom: poolY,
        yTop: 1.62 * sy,
        colTop: colVoid,
        colSide: colVoid,
        feedbackMask: 0.0
      }),
      buildHorizontalSlabXZ({
        polyXZ: [
          [0.48 * sx, -0.78 * sz],
          [0.92 * sx, -0.78 * sz],
          [0.92 * sx, 0.28 * sz],
          [0.33 * sx, 0.26 * sz]
        ],
        yBottom: poolY,
        yTop: 1.66 * sy,
        colTop: colVoid,
        colSide: colVoid,
        feedbackMask: 0.0
      }),
      buildHorizontalSlabXZ({
        polyXZ: [
          [-0.68 * sx, -0.78 * sz],
          [0.74 * sx, -0.78 * sz],
          [0.72 * sx, 0.20 * sz],
          [-0.66 * sx, 0.20 * sz]
        ],
        yBottom: 1.59 * sy,
        yTop: 1.78 * sy,
        colTop: colVoid,
        colSide: colVoid,
        colBottom: colVoid,
        feedbackMask: 0.0
      }),
      buildHorizontalSlabXZ({
        polyXZ: [
          [-0.32 * sx, -0.56 * sz],
          [0.54 * sx, -0.56 * sz],
          [0.50 * sx, 0.18 * sz],
          [-0.26 * sx, 0.18 * sz]
        ],
        yBottom: poolY + 0.01,
        yTop: poolY + 0.056,
        colTop: colAlcove1,
        colSide: colAlcove2
      })
    );

    // 1C. Faceted coastal cliff rock masses
    cliffParts.push(
      buildChiseledPrismXY({
        polyXY: [
          [-1.28 * sx, poolY],
          [-0.45 * sx, poolY],
          [-0.44 * sx, 1.38 * sy],
          [-1.28 * sx, 1.38 * sy]
        ],
        zFront: 0.36 * sz,
        zBack: -0.84 * sz,
        apexOffsetXY: [-0.06 * sx, -0.05 * sy],
        crownFrontZ: 0.036,
        crownBackZ: 0.032,
        colPrimary: colRock1,
        colMid: colRock2,
        colShadow: colRock3,
        colTopCap: colRockLight,
        colEdge,
        cutEdgeIndices: [1, 3]
      }),
      buildChiseledPrismXY({
        polyXY: [
          [-1.08 * sx, poolY],
          [-0.56 * sx, poolY],
          [-0.64 * sx, 0.62 * sy],
          [-0.96 * sx, 0.54 * sy]
        ],
        zFront: 0.48 * sz,
        zBack: 0.18 * sz,
        crownFrontZ: 0.028,
        crownBackZ: 0.01,
        colPrimary: colRockLight,
        colMid: colRock1,
        colShadow: colRock2,
        colTopCap: colRockLight,
        colEdge,
        cutEdgeIndices: [1, 2]
      }),
      buildChiseledPrismXY({
        polyXY: [
          [-1.06 * sx, 1.34 * sy],
          [-0.32 * sx, 1.34 * sy],
          [-0.38 * sx, 2.02 * sy],
          [-0.72 * sx, 2.18 * sy],
          [-1.02 * sx, 1.84 * sy]
        ],
        zFront: 0.06 * sz,
        zBack: -0.86 * sz,
        apexOffsetXY: [-0.04 * sx, 0.08 * sy],
        crownFrontZ: 0.034,
        crownBackZ: 0.03,
        colPrimary: colRock1,
        colMid: colRock2,
        colShadow: colRock3,
        colTopCap: colRockLight,
        colEdge,
        cutEdgeIndices: [2, 3]
      }),
      buildChiseledPrismXY({
        polyXY: [
          [0.54 * sx, poolY + 0.01],
          [1.28 * sx, poolY + 0.01],
          [1.28 * sx, 1.88 * sy],
          [0.42 * sx, 1.88 * sy],
          [0.34 * sx, 1.48 * sy],
          [0.52 * sx, 0.96 * sy]
        ],
        zFront: 0.36 * sz,
        zBack: -0.86 * sz,
        apexOffsetXY: [0.06 * sx, 0.04 * sy],
        crownFrontZ: 0.038,
        crownBackZ: 0.034,
        colPrimary: colRock1,
        colMid: colRock2,
        colShadow: colRock3,
        colTopCap: colRockLight,
        colEdge,
        cutEdgeIndices: [1, 4, 5]
      }),
      buildChiseledPrismXY({
        polyXY: [
          [-0.48 * sx, 1.36 * sy],
          [-0.08 * sx, 1.56 * sy],
          [0.36 * sx, 1.46 * sy],
          [0.46 * sx, 1.88 * sy],
          [-0.50 * sx, 1.88 * sy]
        ],
        zFront: 0.24 * sz,
        zBack: -0.86 * sz,
        flatCaps: true,
        colPrimary: colVoid,
        colMid: colVoid,
        colShadow: colVoid,
        colEdge: colVoid,
        emitFrontEdges: false,
        cutEdgeIndices: [],
        feedbackMask: 0.0
      }),
      buildChiseledPrismXY({
        polyXY: [
          [-1.22 * sx, poolY + 0.01],
          [1.22 * sx, poolY + 0.01],
          [1.16 * sx, 1.84 * sy],
          [0.24 * sx, 1.88 * sy],
          [-0.72 * sx, 2.12 * sy],
          [-1.18 * sx, 1.38 * sy]
        ],
        zFront: -0.64 * sz,
        zBack: -0.88 * sz,
        apexOffsetXY: [-0.08 * sx, 0.14 * sy],
        crownFrontZ: 0.01,
        crownBackZ: 0.11,
        colPrimary: colRockLight,
        colMid: colRock1,
        colShadow: colRock2,
        colTopCap: colRockLight,
        colEdge,
        emitFrontEdges: false,
        emitBackEdges: true,
        cutEdgeIndices: [2, 3, 4]
      }),
      buildHorizontalSlabXZ({
        polyXZ: [
          [0.52 * sx, 0.42 * sz],
          [1.24 * sx, 0.38 * sz],
          [1.28 * sx, 0.84 * sz],
          [0.86 * sx, 0.92 * sz],
          [0.46 * sx, 0.78 * sz]
        ],
        yBottom: poolY + 0.01,
        yTop: 0.52 * sy,
        crownY: 0.045,
        colTop: colRockLight,
        colSide: colRock1
      })
    );

    // 1D. Lush multi-layered green moss turf caps & hanging drip skirts + leaf tufts
    cliffParts.push(
      buildHorizontalSlabXZ({
        polyXZ: [
          [-0.56 * sx, -0.93 * sz],
          [1.35 * sx, -0.93 * sz],
          [1.35 * sx, 0.42 * sz],
          [0.36 * sx, 0.44 * sz],
          [-0.08 * sx, 0.24 * sz],
          [-0.58 * sx, 0.36 * sz]
        ],
        yBottom: 1.84 * sy,
        yTop: 2.05 * sy,
        colTop: colMossSun,
        colSide: colMoss1
      }),
      buildMossDripLobe(-0.44 * sx, 1.92 * sy, 0.38 * sy, 0.16 * sx, 0.38 * sz, 0.08 * sz, colMossSun, colMoss1, colMoss2, colEdge),
      buildMossDripLobe(0.42 * sx, 1.92 * sy, 0.52 * sy, 0.18 * sx, 0.43 * sz, 0.09 * sz, colMossSun, colMoss1, colMoss2, colEdge),
      buildMossDripLobe(0.84 * sx, 1.92 * sy, 0.28 * sy, 0.18 * sx, 0.42 * sz, 0.08 * sz, colMossSun, colMoss1, colMoss2, colEdge),
      buildMossDripLobe(1.16 * sx, 1.92 * sy, 0.36 * sy, 0.14 * sx, 0.42 * sz, 0.08 * sz, colMossSun, colMoss1, colMoss2, colEdge),
      buildHorizontalSlabXZ({
        polyXZ: [
          [-1.31 * sx, -0.86 * sz],
          [-0.44 * sx, -0.86 * sz],
          [-0.44 * sx, 0.40 * sz],
          [-1.31 * sx, 0.40 * sz]
        ],
        yBottom: 1.36 * sy,
        yTop: 1.54 * sy,
        colTop: colMossSun,
        colSide: colMoss1
      }),
      buildMossDripLobe(-1.14 * sx, 1.44 * sy, 0.56 * sy, 0.15 * sx, 0.42 * sz, 0.08 * sz, colMossSun, colMoss1, colMoss2, colEdge),
      buildMossDripLobe(-0.84 * sx, 1.44 * sy, 0.42 * sy, 0.16 * sx, 0.42 * sz, 0.08 * sz, colMossSun, colMoss1, colMoss2, colEdge),
      buildMossDripLobe(-0.56 * sx, 1.44 * sy, 0.26 * sy, 0.14 * sx, 0.42 * sz, 0.08 * sz, colMossSun, colMoss1, colMoss2, colEdge),
      buildLeafTuft(0.46 * sx, 2.04 * sy, 0.02 * sz, 1.05, colLeaf1, colLeaf2, colEdge),
      buildLeafTuft(0.88 * sx, 0.48 * sy, 0.38 * sz, 0.96, colLeaf1, colLeaf2, colEdge)
    );

    const cliffMesh = new THREE.Mesh(this.trackGeometry(mergeTwoGroupGeometries(cliffParts, true)), twoMats);
    cliffMesh.name = 'part_moss_cliff_arch_and_pool';
    cliffMesh.castShadow = true;
    cliffMesh.receiveShadow = true;
    this.bones.cliff_arch.add(cliffMesh);

    // Mesh 2 (2 draw calls): Secret alcove four-leaf clover emblem
    this.alcoveEmblemMesh = new THREE.Mesh(
      this.trackGeometry(buildFourLeafCloverGeometry(colClover1, colClover2, colStem, colEdge)),
      twoMats
    );
    this.alcoveEmblemMesh.name = 'part_alcove_clover_emblem';
    this.alcoveEmblemMesh.visible = this.alcoveEmblemVisible;
    this.bones.alcove_secret.add(this.alcoveEmblemMesh);

    // Mesh 3 (2 draw calls): 4-strip layered cyan & white origami waterfall curtain SkinnedMesh
    this.resetBonesToRest();
    this.root.updateMatrixWorld(true);

    const curtainGeom = this.trackGeometry(buildSkinnedWaterfallCurtainGeometry(this.spec));
    const curtainSkinned = new THREE.SkinnedMesh(curtainGeom, twoMats);
    curtainSkinned.name = 'part_waterfall_curtain_strips';
    curtainSkinned.castShadow = true;
    curtainSkinned.receiveShadow = true;
    curtainSkinned.frustumCulled = false;
    this.bones.cliff_arch.add(curtainSkinned);
    this.root.updateMatrixWorld(true);

    const curtainSkeleton = new THREE.Skeleton([
      this.bones.curtain_crest,
      this.bones.curtain_knee_l,
      this.bones.curtain_knee_r,
      this.bones.curtain_foot_l,
      this.bones.curtain_foot_r
    ]);
    this.ownedSkeletons.push(curtainSkeleton);
    curtainSkinned.bind(curtainSkeleton);
    curtainSkinned.computeBoundingBox();
    curtainSkinned.computeBoundingSphere();
    this.curtainSkinnedMesh = curtainSkinned;

    // Mesh 4 (2 draw calls): Left layered white cut-paper splash foam clouds + leaping splash arc
    const foamLeftParts: THREE.BufferGeometry[] = [
      buildFoamCloudPuff(-0.46, -0.02, 0.24, 0.19, 0.14, colFoam1, colFoam2, colEdge),
      buildFoamCloudPuff(-0.18, 0.04, 0.28, 0.25, 0.16, colFoam1, colFoam2, colEdge),
      buildFoamCloudPuff(0.10, 0.08, 0.22, 0.18, 0.15, colFoam1, colFoam2, colEdge),
      buildChiseledPrismXY({
        polyXY: [
          [-0.42, 0.14],
          [-0.34, 0.14],
          [-0.24, 0.30],
          [-0.36, 0.36],
          [-0.48, 0.26]
        ],
        zFront: 0.02,
        zBack: -0.02,
        flatCaps: true,
        colPrimary: colCyan1,
        colMid: colCyan2,
        colShadow: colCyan2,
        colTopCap: colFoam1,
        colEdge,
        cutEdgeIndices: [1, 2, 3]
      })
    ];
    const foamLeftMesh = new THREE.Mesh(this.trackGeometry(mergeTwoGroupGeometries(foamLeftParts, true)), twoMats);
    foamLeftMesh.name = 'part_splash_foam_left';
    foamLeftMesh.castShadow = true;
    foamLeftMesh.receiveShadow = true;
    this.bones.foam_left.add(foamLeftMesh);

    // Mesh 5 (2 draw calls): Right-center white cut-paper splash foam cloud + cyan cascade crest
    const foamRightParts: THREE.BufferGeometry[] = [
      buildFoamCloudPuff(-0.04, 0.06, 0.27, 0.21, 0.16, colFoam1, colFoam2, colEdge),
      buildFoamCloudPuff(0.24, 0.0, 0.22, 0.18, 0.14, colFoam1, colFoam2, colEdge),
      buildFoamCloudPuff(0.12, -0.06, 0.20, 0.34, 0.12, colCyan1, colCyan2, colEdge)
    ];
    const foamRightMesh = new THREE.Mesh(this.trackGeometry(mergeTwoGroupGeometries(foamRightParts, true)), twoMats);
    foamRightMesh.name = 'part_splash_foam_right';
    foamRightMesh.castShadow = true;
    foamRightMesh.receiveShadow = true;
    this.bones.foam_right.add(foamRightMesh);
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[WaterfallEntryBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.order = 'XYZ';
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  private applyCurtainKinematics(progress: number): void {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    this.partProgress = p;

    const ease = p * p * (3 - 2 * p);
    const cfg = this.spec.states;
    const phase = this.elapsedSec * cfg.flowPulseHz * Math.PI * 2;
    const shimmerA = Math.sin(phase) * cfg.curtainShimmerAmp;
    const shimmerB = Math.cos(phase * 1.25 + 0.8) * cfg.curtainShimmerAmp;
    const foamBobA = 1 + Math.sin(phase * 1.4) * cfg.foamBreathAmp;
    const foamBobB = 1 + Math.cos(phase * 1.4 + 1.1) * cfg.foamBreathAmp;

    const b = this.bones;
    const rest = this.restBonePositions;
    const sx = this.spec.proportions.cliffWidth / 2.58;

    b.root_ground.position.set(0, 0, 0);
    b.root_ground.rotation.set(0, this.facingYawRad, 0);
    b.cliff_arch.position.copy(rest.cliff_arch);
    b.cliff_arch.rotation.set(0, 0, 0);

    b.alcove_secret.position.copy(rest.alcove_secret);
    b.alcove_secret.rotation.set(0, 0, Math.sin(phase * 0.7) * 0.035);

    b.curtain_crest.position.set(
      rest.curtain_crest.x - 0.06 * sx * ease + shimmerA * 0.25,
      rest.curtain_crest.y,
      rest.curtain_crest.z + 0.01 * ease
    );

    b.curtain_knee_l.position.set(
      rest.curtain_knee_l.x - 0.16 * sx * ease + shimmerA,
      rest.curtain_knee_l.y,
      rest.curtain_knee_l.z + 0.03 * ease + shimmerB * 0.7
    );

    b.curtain_knee_r.position.set(
      rest.curtain_knee_r.x - 0.78 * sx * ease + shimmerB,
      rest.curtain_knee_r.y + 0.02 * ease,
      rest.curtain_knee_r.z + 0.05 * ease + shimmerA * 0.7
    );

    b.curtain_foot_l.position.set(
      rest.curtain_foot_l.x - 0.18 * sx * ease + shimmerB * 0.6,
      rest.curtain_foot_l.y,
      rest.curtain_foot_l.z + 0.03 * ease
    );

    b.curtain_foot_r.position.set(
      rest.curtain_foot_r.x - 0.85 * sx * ease + shimmerA * 0.6,
      rest.curtain_foot_r.y,
      rest.curtain_foot_r.z + 0.04 * ease
    );

    b.foam_left.position.set(
      rest.foam_left.x - 0.10 * sx * ease,
      rest.foam_left.y,
      rest.foam_left.z + 0.02 * ease
    );
    b.foam_left.scale.set(1 + 0.06 * ease, foamBobA * (1 + 0.05 * ease), 1 + 0.04 * ease);

    b.foam_right.position.set(
      rest.foam_right.x - 0.54 * sx * ease,
      rest.foam_right.y,
      rest.foam_right.z - 0.03 * ease
    );
    const rightScaleXZ = THREE.MathUtils.lerp(1.0, 0.58, ease);
    b.foam_right.scale.set(rightScaleXZ, foamBobB * THREE.MathUtils.lerp(1.0, 0.74, ease), rightScaleXZ);

    this.curtainState = p >= cfg.passableThreshold ? 'parted' : 'closed';
    this.root.updateMatrixWorld(true);
    if (this.curtainSkinnedMesh) {
      this.curtainSkinnedMesh.skeleton.update();
    }
  }

  public setCurtainState(state: WaterfallCurtainState): void {
    const progress = this.spec.states[state].defaultProgress;
    this.targetPartProgress = progress;
    this.applyCurtainKinematics(progress);
    this.curtainState = state;
  }

  public getCurtainState(): WaterfallCurtainState {
    return this.curtainState;
  }

  public setPartProgress(progress: number): void {
    const clamped = THREE.MathUtils.clamp(progress, 0, 1);
    this.targetPartProgress = clamped;
    this.applyCurtainKinematics(clamped);
  }

  public getPartProgress(): number {
    return this.partProgress;
  }

  public transitionToState(state: WaterfallCurtainState): void {
    this.targetPartProgress = this.spec.states[state].defaultProgress;
  }

  public setAlcoveEmblemVisible(visible: boolean): void {
    this.alcoveEmblemVisible = Boolean(visible);
    if (this.alcoveEmblemMesh) {
      this.alcoveEmblemMesh.visible = this.alcoveEmblemVisible;
    }
  }

  public isAlcoveEmblemVisible(): boolean {
    return this.alcoveEmblemVisible;
  }

  public update(dtSec: number): void {
    const dt = Math.max(0, dtSec);
    this.elapsedSec += dt;

    const diff = this.targetPartProgress - this.partProgress;
    let nextProgress = this.partProgress;
    if (Math.abs(diff) > 1e-5) {
      const step = this.spec.states.transitionSpeedPerSec * dt;
      nextProgress = Math.abs(diff) <= step ? this.targetPartProgress : this.partProgress + Math.sign(diff) * step;
    }
    this.applyCurtainKinematics(nextProgress);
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

  public getNavigationProxy(): WaterfallEntryNavigationProxy {
    const prop = this.spec.proportions;
    const halfW = prop.cliffWidth * 0.5;
    const halfD = prop.cliffDepth * 0.5;
    const cavePassable = this.partProgress >= this.spec.states.passableThreshold;

    const cliffBlockers: NavigationBoxLocal[] = [
      {
        id: 'cliff-wall-left',
        min: [-halfW, 0, -halfD] as const,
        max: [-0.44, prop.cliffHeight, 0.48] as const
      },
      {
        id: 'cliff-wall-right-and-boulder',
        min: [0.52, 0, -halfD] as const,
        max: [halfW, prop.cliffHeight, halfD] as const
      },
      {
        id: 'cliff-cave-backwall',
        min: [-0.52, 0, -halfD] as const,
        max: [0.56, prop.cliffHeight, -0.58] as const
      }
    ];

    if (!cavePassable) {
      return {
        state: this.curtainState,
        partProgress: this.partProgress,
        cavePassable: false,
        facingYawRad: this.facingYawRad,
        cliffBlockers,
        curtainBlocker: {
          id: 'waterfall-curtain-closed',
          min: [-0.52, 0, 0.14] as const,
          max: [0.52, prop.curtainTopY, 0.58] as const
        },
        alcoveCorridor: null
      };
    }

    return {
      state: this.curtainState,
      partProgress: this.partProgress,
      cavePassable: true,
      facingYawRad: this.facingYawRad,
      cliffBlockers,
      curtainBlocker: {
        id: 'waterfall-stream-diverted-left',
        min: [-0.72, 0, 0.16] as const,
        max: [-0.20, prop.curtainTopY, 0.62] as const
      },
      alcoveCorridor: {
        id: 'secret-cave-alcove-entry',
        min: [-0.18, 0, -0.56] as const,
        max: [0.50, prop.archApexY, 0.72] as const
      }
    };
  }

  public getSocketWorldPosition(socket: WaterfallEntrySocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
    for (const skel of this.ownedSkeletons) {
      skel.dispose();
    }
    this.ownedSkeletons.length = 0;
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    this.ownedGeometries.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createWaterfallEntryProp(customSpec?: DeepPartial<WaterfallEntryAssetSpec>): WaterfallEntryProp {
  return new WaterfallEntryProp(customSpec);
}
