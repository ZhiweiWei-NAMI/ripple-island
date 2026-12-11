import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type LanternSpiritClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type LanternSpiritSocketName =
  | 'ground'
  | 'soleL'
  | 'soleR'
  | 'chestHit'
  | 'centerMass'
  | 'headTop'
  | 'ribbonTip';

export type LanternSpiritBoneName =
  | 'root_ground'
  | 'body_lift'
  | 'lantern_squash'
  | 'front_emblem'
  | 'top_cap'
  | 'hang_ring'
  | 'ribbon_1'
  | 'ribbon_2'
  | 'ribbon_3'
  | 'bottom_collar'
  | 'hip_l'
  | 'foot_l'
  | 'hip_r'
  | 'foot_r';

export interface LanternSpiritBoneDef {
  name: string;
  parent: string | null;
  position: [number, number, number];
}

export interface LanternSpiritSocketDef {
  bone: LanternSpiritBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface LanternSpiritAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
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
  palette: Record<string, string>;
  proportions: {
    lanternHeight: number;
    lanternRadiusX: number;
    lanternRadiusZ: number;
    radialSegments: number;
    pleatAmplitude: number;
    collarBandRatio: number;
    collarStepOut: number;
    emblemOuterRadius: number;
    emblemInnerRadius: number;
    emblemPetalHalfWidth: number;
    emblemHoverClearance: number;
    emblemThickness: number;
    paperEdgeThickness: number;
    topCapLowerRadius: number;
    topCapLowerHeight: number;
    topCapUpperRadius: number;
    topCapUpperHeight: number;
    hangRingMajorRadius: number;
    hangRingTubeRadius: number;
    bottomCollarRadius: number;
    bottomCollarHeight: number;
    bootWidthX: number;
    bootHeightY: number;
    bootLengthZ: number;
    footSpacingX: number;
  };
  bones: LanternSpiritBoneDef[];
  sockets: Record<LanternSpiritSocketName, LanternSpiritSocketDef>;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      accordionBreathAmp: number;
      bodyBobAmp: number;
      ringSwingRad: number;
      ribbonWaveRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      stepHeight: number;
      strideZ: number;
      bobHeight: number;
      waddleRollRad: number;
      waddleYawRad: number;
      pitchAmpRad: number;
      accordionBounceAmp: number;
      ringClinkRad: number;
      ribbonFlutterRad: number;
      suggestedForwardStepMeters: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      hopHeight: number;
      bankRollRad: number;
      twistYawRad: number;
      footStepHeight: number;
      ringLagRad: number;
      ribbonWhipRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      crouchDropY: number;
      squashScale: [number, number, number];
      forwardPitchRad: number;
      footBraceX: number;
      footStaggerZ: number;
      ringFoldBackRad: number;
      ribbonCoilRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      apexHeight: number;
      airPhaseEnd: number;
      launchStretch: [number, number, number];
      strikeSwell: [number, number, number];
      landSquash: [number, number, number];
      landDropY: number;
      footTuckPitchRad: number;
      ringFlipBackRad: number;
      ribbonStreamRad: number;
      suggestedLungeMeters: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilPitchRad: number;
      recoilYawRad: number;
      recoilRollRad: number;
      recoilLiftY: number;
      skewScale: [number, number, number];
      ringSnapFwdRad: number;
      ribbonWhipRad: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      initialSquashAmp: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      collapseDropY: number;
      flatScale: [number, number, number];
      ringFlopRad: number;
      ribbonDrapeRad: number;
      footSplayX: number;
      footSplayYawRad: number;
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

export interface PlayClipOptions {
  /** Turn or recoil direction sign (+1 left/CCW, -1 right/CW). Never mutates world translation. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical hop/pop arc on local body_lift bone (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Game-controlled orange telegraph rim intensity in [0, 1]. Defaults to 0; never auto-set by clips. */
  telegraph?: number;
  /** Game-controlled hit flash mix in [0, 1]. Defaults to 0; never auto-set by clips. */
  hitFlash?: number;
}

export interface RigBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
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

const DEFAULT_SPEC = assetSpecJson as unknown as LanternSpiritAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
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

  return (typeof override === typeof base ? override : base) as T;
}

/**
 * Recursively merges any partial custom spec override into DEFAULT_SPEC without dropping sibling
 * clips, sockets, bones, or tuple coordinates, preventing undefined/NaN propagation in sampleClip().
 */
function resolveLanternSpiritSpec(custom?: DeepPartial<LanternSpiritAssetSpec>): LanternSpiritAssetSpec {
  const merged = deepMergeValue(DEFAULT_SPEC, custom);

  const explicitBoneOverrides = new Map<string, DeepPartial<LanternSpiritBoneDef>>();
  if (custom?.bones) {
    for (const b of custom.bones) {
      if (b && typeof b.name === 'string') {
        explicitBoneOverrides.set(b.name, b);
      }
    }
  }

  const customSpacingDefined = custom?.proportions?.footSpacingX !== undefined;
  merged.bones = DEFAULT_SPEC.bones.map((baseBone) => {
    const ov = explicitBoneOverrides.get(baseBone.name);
    const pos: [number, number, number] = ov?.position
      ? [
          typeof ov.position[0] === 'number' ? ov.position[0] : baseBone.position[0],
          typeof ov.position[1] === 'number' ? ov.position[1] : baseBone.position[1],
          typeof ov.position[2] === 'number' ? ov.position[2] : baseBone.position[2]
        ]
      : [baseBone.position[0], baseBone.position[1], baseBone.position[2]];

    if (!ov?.position && customSpacingDefined) {
      if (baseBone.name === 'hip_l') {
        pos[0] = -merged.proportions.footSpacingX;
      } else if (baseBone.name === 'hip_r') {
        pos[0] = merged.proportions.footSpacingX;
      }
    }

    return {
      name: baseBone.name,
      parent: ov && ov.parent !== undefined ? ov.parent : baseBone.parent,
      position: pos
    };
  });

  return merged;
}

function setVertexColorBuffer(
  geom: THREE.BufferGeometry,
  colorFn: (index: number, pos: THREE.Vector3, normal: THREE.Vector3) => THREE.Color
): void {
  const posAttr = geom.getAttribute('position');
  const normAttr = geom.getAttribute('normal');
  const colors = new Float32Array(posAttr.count * 3);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    if (normAttr) {
      n.fromBufferAttribute(normAttr, i);
    }
    const c = colorFn(i, v, n);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function enforceOutwardWinding(
  geom: THREE.BufferGeometry,
  outwardDirFn: (centroid: THREE.Vector3) => THREE.Vector3
): void {
  const pos = geom.getAttribute('position');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const faceNormal = new THREE.Vector3();
  const centroid = new THREE.Vector3();

  if (geom.index) {
    const idx = geom.index;
    for (let i = 0; i < idx.count; i += 3) {
      const i0 = idx.getX(i);
      const i1 = idx.getX(i + 1);
      const i2 = idx.getX(i + 2);
      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);
      centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      faceNormal.crossVectors(ab, ac);
      if (faceNormal.lengthSq() > 1e-14 && faceNormal.dot(outwardDirFn(centroid)) < 0) {
        idx.setX(i + 1, i2);
        idx.setX(i + 2, i1);
      }
    }
    idx.needsUpdate = true;
  } else {
    const col = geom.getAttribute('color');
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      faceNormal.crossVectors(ab, ac);
      if (faceNormal.lengthSq() > 1e-14 && faceNormal.dot(outwardDirFn(centroid)) < 0) {
        pos.setXYZ(i + 1, c.x, c.y, c.z);
        pos.setXYZ(i + 2, b.x, b.y, b.z);
        if (col) {
          const c1r = col.getX(i + 1);
          const c1g = col.getY(i + 1);
          const c1b = col.getZ(i + 1);
          col.setXYZ(i + 1, col.getX(i + 2), col.getY(i + 2), col.getZ(i + 2));
          col.setXYZ(i + 2, c1r, c1g, c1b);
        }
      }
    }
    pos.needsUpdate = true;
    if (col) col.needsUpdate = true;
  }
}

/**
 * Merges static geometries attached to the same bone into a single non-indexed BufferGeometry
 * with at most 2 material groups (0: surfaceMaterial, 1: cutEdgeMaterial) to minimize meshes and draw calls.
 */
function mergeStaticBoneGeometries(
  parts: Array<{ geom: THREE.BufferGeometry; matrix?: THREE.Matrix4 }>,
  forceSingleSurfaceGroup = false
): THREE.BufferGeometry {
  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];
  const v = new THREE.Vector3();

  for (const part of parts) {
    const g = part.geom.index ? part.geom.toNonIndexed() : part.geom;
    const posAttr = g.getAttribute('position');
    const colAttr = g.getAttribute('color');
    const groups =
      g.groups.length > 0
        ? g.groups
        : [{ start: 0, count: posAttr.count, materialIndex: 0 }];

    for (const grp of groups) {
      const isCutEdge = !forceSingleSurfaceGroup && grp.materialIndex === 1;
      const dstPos = isCutEdge ? edgePos : surfPos;
      const dstCol = isCutEdge ? edgeCol : surfCol;
      const end = Math.min(posAttr.count, grp.start + grp.count);
      for (let i = grp.start; i < end; i++) {
        v.fromBufferAttribute(posAttr, i);
        if (part.matrix) {
          v.applyMatrix4(part.matrix);
        }
        dstPos.push(v.x, v.y, v.z);
        if (colAttr) {
          dstCol.push(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i));
        } else {
          dstCol.push(1, 1, 1);
        }
      }
    }

    if (g !== part.geom) {
      g.dispose();
    }
    part.geom.dispose();
  }

  const totalPos = new Float32Array(surfPos.length + edgePos.length);
  totalPos.set(surfPos, 0);
  totalPos.set(edgePos, surfPos.length);

  const totalCol = new Float32Array(surfCol.length + edgeCol.length);
  totalCol.set(surfCol, 0);
  totalCol.set(edgeCol, surfCol.length);

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(totalPos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(totalCol, 3));
  out.clearGroups();
  if (!forceSingleSurfaceGroup && edgePos.length > 0) {
    out.addGroup(0, surfPos.length / 3, 0);
    out.addGroup(surfPos.length / 3, edgePos.length / 3, 1);
  }
  out.computeVertexNormals();
  return out;
}

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: {
    flatShading: boolean;
    roughness: number;
    cacheKey: string;
    emissive?: number;
    emissiveIntensity?: number;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.02,
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0.0
  });

  mat.userData.surfaceUniforms = uniforms;
  mat.customProgramCacheKey = () => opts.cacheKey;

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
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.05);
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.6;
      }
      if (uHitFlash > 0.001) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
      }
      #include <dithering_fragment>
      `
    );
  };

  return mat;
}

interface LanternRingStation {
  v: number;
  radialFactor: number;
  zone: 'bottomCollar' | 'pleat' | 'topCollar';
  isRidge: boolean;
}

/**
 * Exact ring boundaries at v = 0.235 (bottom honey-gold collar top edge) and v = 0.775
 * (top honey-gold collar bottom edge), eliminating transition-ring color dropouts so both
 * upper and lower honey-gold bands read clearly at 2.5D Elev 26° camera angles.
 */
const LANTERN_RING_STATIONS: LanternRingStation[] = [
  { v: 0.0, radialFactor: 0.0, zone: 'bottomCollar', isRidge: false },
  { v: 0.085, radialFactor: 0.84, zone: 'bottomCollar', isRidge: false },
  { v: 0.165, radialFactor: 0.96, zone: 'bottomCollar', isRidge: false },
  { v: 0.245, radialFactor: 1.06, zone: 'bottomCollar', isRidge: true },
  { v: 0.296, radialFactor: -0.68, zone: 'pleat', isRidge: false },
  { v: 0.345, radialFactor: 0.96, zone: 'pleat', isRidge: true },
  { v: 0.398, radialFactor: -0.65, zone: 'pleat', isRidge: false },
  { v: 0.452, radialFactor: 0.98, zone: 'pleat', isRidge: true },
  { v: 0.505, radialFactor: -0.62, zone: 'pleat', isRidge: false },
  { v: 0.558, radialFactor: 1.0, zone: 'pleat', isRidge: true },
  { v: 0.612, radialFactor: -0.65, zone: 'pleat', isRidge: false },
  { v: 0.666, radialFactor: 0.96, zone: 'pleat', isRidge: true },
  { v: 0.72, radialFactor: -0.68, zone: 'pleat', isRidge: false },
  { v: 0.775, radialFactor: 1.05, zone: 'topCollar', isRidge: true },
  { v: 0.85, radialFactor: 0.95, zone: 'topCollar', isRidge: false },
  { v: 0.93, radialFactor: 0.82, zone: 'topCollar', isRidge: false },
  { v: 1.0, radialFactor: 0.0, zone: 'topCollar', isRidge: false }
];

function evalLanternProfile(vNorm: number): number {
  const v = THREE.MathUtils.clamp(vNorm, 0, 1);
  if (v <= 0.0005 || v >= 0.9995) return 0.001;
  return Math.pow(Math.sin(v * Math.PI), 0.62);
}

function evalLanternFacetedSurfacePoint(
  yawRad: number,
  vNorm: number,
  prop: LanternSpiritAssetSpec['proportions'],
  normalClearance = 0
): { point: THREE.Vector3; normal: THREE.Vector3 } {
  const y = (vNorm - 0.5) * prop.lanternHeight;
  const prof = evalLanternProfile(vNorm);
  const pleatMax = Math.max(prop.pleatAmplitude, prop.collarStepOut) * 1.16;

  const segs = prop.radialSegments;
  const step = (Math.PI * 2) / segs;
  const sectorIdx = Math.round(yawRad / step);
  const sectorCenterYaw = sectorIdx * step;
  const localDelta = yawRad - sectorCenterYaw;
  const chordScale = Math.cos(step * 0.5) / Math.max(0.85, Math.cos(localDelta));

  const baseRx = (prop.lanternRadiusX * prof + pleatMax) * chordScale;
  const baseRz = (prop.lanternRadiusZ * prof + pleatMax) * chordScale;

  const p = new THREE.Vector3(Math.sin(yawRad) * baseRx, y, Math.cos(yawRad) * baseRz);

  const dySlope = -Math.cos(vNorm * Math.PI) * 0.46;
  const n = new THREE.Vector3(
    Math.sin(sectorCenterYaw),
    dySlope,
    Math.cos(sectorCenterYaw)
  ).normalize();

  p.addScaledVector(n, normalClearance);
  return { point: p, normal: n };
}

function buildLanternBodyGeometry(spec: LanternSpiritAssetSpec): THREE.BufferGeometry {
  const prop = spec.proportions;
  const p = spec.palette;
  const segs = prop.radialSegments;
  const step = (Math.PI * 2) / segs;
  const ringCount = LANTERN_RING_STATIONS.length;

  const bottomGoldLimit = THREE.MathUtils.clamp(prop.collarBandRatio, 0.14, 0.3);
  const topGoldLimit = 0.775;

  const grid: THREE.Vector3[][] = [];
  for (let r = 0; r < ringCount; r++) {
    const st = LANTERN_RING_STATIONS[r];
    const y = (st.v - 0.5) * prop.lanternHeight;
    const prof = evalLanternProfile(st.v);
    const amp = st.zone === 'pleat' ? prop.pleatAmplitude : prop.collarStepOut;
    const radialAdd = st.radialFactor * amp;
    const ringPts: THREE.Vector3[] = [];

    for (let s = 0; s < segs; s++) {
      const yaw = (s + 0.5) * step;
      const isPole = r === 0 || r === ringCount - 1;
      const rx = isPole ? 0.0 : prop.lanternRadiusX * prof + radialAdd;
      const rz = isPole ? 0.0 : prop.lanternRadiusZ * prof + radialAdd;
      ringPts.push(new THREE.Vector3(Math.sin(yaw) * rx, y, Math.cos(yaw) * rz));
    }
    grid.push(ringPts);
  }

  const colBrick = new THREE.Color(p.brickRed);
  const colVermilion = new THREE.Color(p.vermilionWarm);
  const colGlow = new THREE.Color(p.lanternInnerGlow);
  const colBrickShade = new THREE.Color(p.brickShade);
  const colGold = new THREE.Color(p.honeyGoldCollar);
  const colGoldHi = new THREE.Color(p.honeyGoldHighlight);
  const colGoldShade = new THREE.Color(p.honeyGoldShade);

  const positions: number[] = [];
  const colors: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: THREE.Color) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  for (let r = 0; r < ringCount - 1; r++) {
    const st0 = LANTERN_RING_STATIONS[r];
    const st1 = LANTERN_RING_STATIONS[r + 1];
    const vMid = 0.5 * (st0.v + st1.v);

    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      const p00 = grid[r][s];
      const p10 = grid[r][sn];
      const p11 = grid[r + 1][sn];
      const p01 = grid[r + 1][s];

      const panelCenterYaw = ((s + 1) % segs) * step;
      const frontWarmth = 0.5 + 0.5 * Math.cos(panelCenterYaw);
      const sideFacetVar = s % 2 === 0 ? 0.02 : -0.016;

      let bandCol: THREE.Color;
      if (vMid < bottomGoldLimit) {
        bandCol =
          r === 0
            ? colGoldShade.clone().lerp(colGold, 0.35)
            : colGold.clone().lerp(colGoldHi, 0.42 + frontWarmth * 0.46);
        bandCol.offsetHSL(0, 0, sideFacetVar * 0.55);
      } else if (vMid > topGoldLimit) {
        bandCol =
          r === ringCount - 2
            ? colGoldHi.clone()
            : colGold.clone().lerp(colGoldHi, 0.34 + frontWarmth * 0.28);
        bandCol.offsetHSL(0, 0, sideFacetVar * 0.55);
      } else {
        const pleatBandIdx = r - 3;
        const evenBand = pleatBandIdx % 2 === 0;
        const isValleySlope = !st1.isRidge;

        const baseHue = evenBand
          ? colBrick.clone().lerp(colVermilion, 0.16)
          : colVermilion.clone().lerp(colBrick, 0.1);

        const equatorGlow = Math.exp(-Math.pow((vMid - 0.5) / 0.24, 2));
        baseHue.lerp(colGlow, equatorGlow * (0.3 + 0.16 * frontWarmth));

        if (isValleySlope) {
          baseHue.lerp(colBrickShade, 0.18);
        }
        baseHue.lerp(colBrickShade, (1 - frontWarmth) * 0.15);
        baseHue.offsetHSL(0, 0, sideFacetVar);
        bandCol = baseHue;
      }

      if (r === 0) {
        pushTri(p00, p11, p01, bandCol);
      } else if (r === ringCount - 2) {
        pushTri(p00, p10, p01, bandCol);
      } else {
        pushTri(p00, p10, p11, bandCol);
        pushTri(p00, p11, p01, bandCol);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.clearGroups();
  enforceOutwardWinding(geom, (c) => c.clone().normalize());
  geom.computeVertexNormals();
  return geom;
}

/**
 * Plump water-drop quatrefoil ('+' 4-petal) front paper-cut emblem (~60% of lantern height),
 * projected geodesically onto the faceted front shell with positive hover clearance.
 */
function buildFrontQuatrefoilEmblemGeometry(spec: LanternSpiritAssetSpec): THREE.BufferGeometry {
  const prop = spec.proportions;
  const p = spec.palette;

  const colCreamCenter = new THREE.Color(p.paperWhiteEdge);
  const colCreamGold = new THREE.Color(p.emblemCreamGold);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const surfacePos: number[] = [];
  const surfaceCol: number[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];

  const pushTri = (
    posArr: number[],
    colArr: number[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
    expectedOutward: THREE.Vector3
  ) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac);
    if (n.dot(expectedOutward) >= 0) {
      posArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      colArr.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    } else {
      posArr.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      colArr.push(ca.r, ca.g, ca.b, cc.r, cc.g, cc.b, cb.r, cb.g, cb.b);
    }
  };

  const projectFrontPoint = (px: number, py: number, clearance: number): THREE.Vector3 => {
    const lat = THREE.MathUtils.clamp(py / (prop.lanternHeight * 0.56), -0.82, 0.82);
    const vNorm = THREE.MathUtils.clamp(0.508 + 0.455 * Math.sin(lat), 0.264, 0.758);
    const prof = Math.max(0.32, evalLanternProfile(vNorm));
    const approxRx = prop.lanternRadiusX * prof * 1.03;
    const yaw = Math.asin(THREE.MathUtils.clamp(px / approxRx, -0.78, 0.78));
    return evalLanternFacetedSurfacePoint(yaw, vNorm, prop, clearance).point;
  };

  // Plump teardrop silhouette stations (with t = 0.42 aligned near the 15° 12-gon ridge)
  const petalStations: Array<[number, number]> = [
    [0.0, 0.0],
    [0.18, 0.58],
    [0.42, 0.96],
    [0.62, 1.0],
    [0.82, 0.68],
    [1.0, 0.0]
  ];

  const rIn = prop.emblemInnerRadius;
  const rSpan = prop.emblemOuterRadius - rIn;
  const hwMax = prop.emblemPetalHalfWidth;
  const backClear = prop.emblemHoverClearance;
  const frontClear = prop.emblemHoverClearance + prop.emblemThickness;

  const armAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];

  for (const angle of armAngles) {
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const to2D = (rDist: number, wOff: number): [number, number] => [
      -sinA * rDist + cosA * wOff,
      cosA * rDist + sinA * wOff
    ];

    const outline2D: Array<{ x: number; y: number; t: number }> = [];
    outline2D.push({ x: to2D(rIn, 0)[0], y: to2D(rIn, 0)[1], t: 0 });
    for (let i = 1; i < petalStations.length - 1; i++) {
      const [t, wf] = petalStations[i];
      const [x, y] = to2D(rIn + t * rSpan, wf * hwMax);
      outline2D.push({ x, y, t });
    }
    outline2D.push({ x: to2D(rIn + rSpan, 0)[0], y: to2D(rIn + rSpan, 0)[1], t: 1 });
    for (let i = petalStations.length - 2; i >= 1; i--) {
      const [t, wf] = petalStations[i];
      const [x, y] = to2D(rIn + t * rSpan, -wf * hwMax);
      outline2D.push({ x, y, t });
    }

    const center2D = to2D(rIn + 0.46 * rSpan, 0);
    const frontCenter = projectFrontPoint(center2D[0], center2D[1], frontClear + 0.0006);
    const backCenter = projectFrontPoint(center2D[0], center2D[1], backClear + 0.0004);

    const frontRing = outline2D.map((pt) => projectFrontPoint(pt.x, pt.y, frontClear));
    const backRing = outline2D.map((pt) => projectFrontPoint(pt.x, pt.y, backClear));
    const ringColors = outline2D.map((pt) =>
      colCreamCenter.clone().lerp(colCreamGold, THREE.MathUtils.clamp(0.18 + pt.t * 0.82, 0.18, 1))
    );

    const fwdOut = new THREE.Vector3(center2D[0] * 1.4, center2D[1] * 1.4, 1.0).normalize();
    const backOut = fwdOut.clone().negate();

    const nPts = outline2D.length;
    for (let i = 0; i < nPts; i++) {
      const ni = (i + 1) % nPts;
      pushTri(
        surfacePos,
        surfaceCol,
        frontCenter,
        frontRing[i],
        frontRing[ni],
        colCreamCenter,
        ringColors[i],
        ringColors[ni],
        fwdOut
      );
      pushTri(
        surfacePos,
        surfaceCol,
        backCenter,
        backRing[ni],
        backRing[i],
        colCreamGold,
        colCreamGold,
        colCreamGold,
        backOut
      );

      const dx = outline2D[ni].x - outline2D[i].x;
      const dy = outline2D[ni].y - outline2D[i].y;
      const edgeOut = new THREE.Vector3(dy, -dx, 0.08 * Math.hypot(dx, dy)).normalize();

      pushTri(
        edgePos,
        edgeCol,
        frontRing[i],
        backRing[i],
        backRing[ni],
        colEdge,
        colEdge,
        colEdge,
        edgeOut
      );
      pushTri(
        edgePos,
        edgeCol,
        frontRing[i],
        backRing[ni],
        frontRing[ni],
        colEdge,
        colEdge,
        colEdge,
        edgeOut
      );
    }
  }

  const allPos = new Float32Array(surfacePos.length + edgePos.length);
  allPos.set(surfacePos, 0);
  allPos.set(edgePos, surfacePos.length);

  const allCol = new Float32Array(surfaceCol.length + edgeCol.length);
  allCol.set(surfaceCol, 0);
  allCol.set(edgeCol, surfaceCol.length);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(allCol, 3));
  geom.clearGroups();
  geom.addGroup(0, surfacePos.length / 3, 0);
  geom.addGroup(surfacePos.length / 3, edgePos.length / 3, 1);
  geom.computeVertexNormals();
  return geom;
}

function buildBackPaperSeamGeometry(spec: LanternSpiritAssetSpec): THREE.BufferGeometry {
  const prop = spec.proportions;
  const p = spec.palette;

  const colSeamFace = new THREE.Color(p.brickRed).lerp(new THREE.Color(p.brickShade), 0.24);
  const colClasp = new THREE.Color(p.honeyGoldCollar);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const surfacePos: number[] = [];
  const surfaceCol: number[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];

  const pushQuad = (
    posArr: number[],
    colArr: number[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    col: THREE.Color,
    outDir: THREE.Vector3
  ) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    if (new THREE.Vector3().crossVectors(ab, ac).dot(outDir) >= 0) {
      posArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      posArr.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    } else {
      posArr.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      posArr.push(a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
    for (let k = 0; k < 6; k++) {
      colArr.push(col.r, col.g, col.b);
    }
  };

  const projectBackPoint = (px: number, vNorm: number, clearance: number): THREE.Vector3 => {
    const prof = Math.max(0.25, evalLanternProfile(vNorm));
    const approxRx = prop.lanternRadiusX * prof;
    const yaw = Math.PI - Math.asin(THREE.MathUtils.clamp(px / approxRx, -0.65, 0.65));
    return evalLanternFacetedSurfacePoint(yaw, vNorm, prop, clearance).point;
  };

  const vSteps = [0.16, 0.28, 0.43, 0.57, 0.72, 0.84];
  const halfW = 0.015;
  const baseClear = 0.0018;
  const topClear = 0.0058;

  const outerL: THREE.Vector3[] = [];
  const outerR: THREE.Vector3[] = [];
  const innerL: THREE.Vector3[] = [];
  const innerR: THREE.Vector3[] = [];

  for (const v of vSteps) {
    outerL.push(projectBackPoint(-halfW, v, topClear - 0.0008));
    outerR.push(projectBackPoint(halfW, v, topClear + 0.0008));
    innerL.push(projectBackPoint(-halfW, v, baseClear));
    innerR.push(projectBackPoint(halfW, v, baseClear));
  }

  for (let i = 0; i < vSteps.length - 1; i++) {
    const outBack = new THREE.Vector3(0, 0, -1);
    pushQuad(surfacePos, surfaceCol, outerL[i], outerR[i], outerR[i + 1], outerL[i + 1], colSeamFace, outBack);
    pushQuad(edgePos, edgeCol, outerR[i], innerR[i], innerR[i + 1], outerR[i + 1], colEdge, new THREE.Vector3(1, 0, -0.2));
    pushQuad(edgePos, edgeCol, innerL[i], outerL[i], outerL[i + 1], innerL[i + 1], colEdge, new THREE.Vector3(-1, 0, -0.2));
  }
  pushQuad(edgePos, edgeCol, innerL[0], innerR[0], outerR[0], outerL[0], colEdge, new THREE.Vector3(0, -1, -0.3));
  const last = vSteps.length - 1;
  pushQuad(edgePos, edgeCol, outerL[last], outerR[last], innerR[last], innerL[last], colEdge, new THREE.Vector3(0, 1, -0.3));

  for (const vc of [0.235, 0.775]) {
    const cw = 0.026;
    const dv = 0.023;
    const cIn = topClear + 0.0009;
    const cOut = topClear + 0.0046;

    const fBL = projectBackPoint(-cw, vc - dv, cOut);
    const fBR = projectBackPoint(cw, vc - dv, cOut);
    const fTR = projectBackPoint(cw, vc + dv, cOut);
    const fTL = projectBackPoint(-cw, vc + dv, cOut);

    const bBL = projectBackPoint(-cw, vc - dv, cIn);
    const bBR = projectBackPoint(cw, vc - dv, cIn);
    const bTR = projectBackPoint(cw, vc + dv, cIn);
    const bTL = projectBackPoint(-cw, vc + dv, cIn);

    pushQuad(surfacePos, surfaceCol, fBL, fBR, fTR, fTL, colClasp, new THREE.Vector3(0, 0, -1));
    pushQuad(edgePos, edgeCol, fTL, fTR, bTR, bTL, colEdge, new THREE.Vector3(0, 1, 0));
    pushQuad(edgePos, edgeCol, bBL, bBR, fBR, fBL, colEdge, new THREE.Vector3(0, -1, 0));
    pushQuad(edgePos, edgeCol, bBL, fBL, fTL, bTL, colEdge, new THREE.Vector3(-1, 0, 0));
    pushQuad(edgePos, edgeCol, fBR, bBR, bTR, fTR, colEdge, new THREE.Vector3(1, 0, 0));
  }

  const allPos = new Float32Array(surfacePos.length + edgePos.length);
  allPos.set(surfacePos, 0);
  allPos.set(edgePos, surfacePos.length);

  const allCol = new Float32Array(surfaceCol.length + edgeCol.length);
  allCol.set(surfaceCol, 0);
  allCol.set(edgeCol, surfaceCol.length);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(allCol, 3));
  geom.clearGroups();
  geom.addGroup(0, surfacePos.length / 3, 0);
  geom.addGroup(surfacePos.length / 3, edgePos.length / 3, 1);
  geom.computeVertexNormals();
  return geom;
}

function buildFacetedCapCylinder(
  rBottom: number,
  rTop: number,
  height: number,
  radialSegs: number,
  colTop: THREE.Color,
  colSide: THREE.Color,
  colBottom: THREE.Color
): THREE.BufferGeometry {
  const cyl = new THREE.CylinderGeometry(rTop, rBottom, height, radialSegs, 1, false);
  const nonIndexed = cyl.index ? cyl.toNonIndexed() : cyl;
  if (nonIndexed !== cyl) cyl.dispose();
  nonIndexed.clearGroups();
  enforceOutwardWinding(nonIndexed, (c) => c.clone().normalize());
  nonIndexed.computeVertexNormals();

  setVertexColorBuffer(nonIndexed, (_i, _pos, norm) => {
    if (norm.y > 0.55) return colTop;
    if (norm.y < -0.55) return colBottom;
    const frontLight = 0.5 + 0.5 * norm.z;
    return colBottom.clone().lerp(colSide, 0.55 + 0.45 * frontLight);
  });
  return nonIndexed;
}

/**
 * Wide, low-profile single-tier micro-chamfered jujube-wood top cap matching concept art.
 */
function buildSingleTierTopCapGeometry(spec: LanternSpiritAssetSpec): THREE.BufferGeometry {
  const prop = spec.proportions;
  const p = spec.palette;
  const segs = prop.radialSegments;
  const step = (Math.PI * 2) / segs;

  const rBase = prop.topCapLowerRadius;
  const rShoulder = prop.topCapLowerRadius * 0.965;
  const rDeck = Math.min(rShoulder * 0.92, prop.topCapUpperRadius);
  const y0 = -0.004;
  const y1 = prop.topCapLowerHeight * 0.82;
  const y2 = prop.topCapLowerHeight * 0.82 + Math.max(0.006, prop.topCapUpperHeight);

  const ring0: THREE.Vector3[] = [];
  const ring1: THREE.Vector3[] = [];
  const ring2: THREE.Vector3[] = [];

  for (let s = 0; s < segs; s++) {
    const yaw = (s + 0.5) * step;
    const sx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    ring0.push(new THREE.Vector3(sx * rBase, y0, cz * rBase));
    ring1.push(new THREE.Vector3(sx * rShoulder, y1, cz * rShoulder));
    ring2.push(new THREE.Vector3(sx * rDeck, y2, cz * rDeck));
  }

  const botCenter = new THREE.Vector3(0, y0, 0);
  const topCenter = new THREE.Vector3(0, y2, 0);
  const positions: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    pushTri(botCenter, ring0[sn], ring0[s]);
    pushTri(ring0[s], ring0[sn], ring1[sn]);
    pushTri(ring0[s], ring1[sn], ring1[s]);
    pushTri(ring1[s], ring1[sn], ring2[sn]);
    pushTri(ring1[s], ring2[sn], ring2[s]);
    pushTri(topCenter, ring2[s], ring2[sn]);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.clearGroups();
  const capCentroid = new THREE.Vector3(0, (y0 + y2) * 0.5, 0);
  enforceOutwardWinding(geom, (c) => new THREE.Vector3().subVectors(c, capCentroid).normalize());
  geom.computeVertexNormals();

  const colWood = new THREE.Color(p.topCapWood);
  const colWoodHi = new THREE.Color(p.topCapHighlight);
  const colWoodShade = new THREE.Color(p.topCapShadow);

  setVertexColorBuffer(geom, (_i, _pos, norm) => {
    if (norm.y > 0.85) return colWood.clone().lerp(colWoodHi, 0.72);
    if (norm.y > 0.25) return colWoodHi;
    if (norm.y < -0.6) return colWoodShade;
    const frontLight = 0.5 + 0.5 * norm.z;
    return colWoodShade.clone().lerp(colWood, 0.52 + 0.48 * frontLight);
  });

  return geom;
}

function buildHangRingGeometry(spec: LanternSpiritAssetSpec): THREE.BufferGeometry {
  const { hangRingMajorRadius: majorR, hangRingTubeRadius: tubeR } = spec.proportions;
  const p = spec.palette;
  const torus = new THREE.TorusGeometry(majorR, tubeR, 4, 10);
  torus.translate(0, majorR * 0.88, 0);
  const nonIndexed = torus.index ? torus.toNonIndexed() : torus;
  if (nonIndexed !== torus) torus.dispose();
  nonIndexed.clearGroups();

  const ringCenter = new THREE.Vector3(0, majorR * 0.88, 0);
  enforceOutwardWinding(nonIndexed, (c) => {
    const rel = new THREE.Vector3().subVectors(c, ringCenter);
    const onCircle = new THREE.Vector3(rel.x, rel.y, 0);
    if (onCircle.lengthSq() < 1e-10) return new THREE.Vector3(0, 1, 0);
    onCircle.setLength(majorR);
    return rel.sub(onCircle).normalize();
  });
  nonIndexed.computeVertexNormals();

  const colMain = new THREE.Color(p.topCapWood);
  const colHi = new THREE.Color(p.topCapHighlight);
  const colShade = new THREE.Color(p.topCapShadow);

  setVertexColorBuffer(nonIndexed, (_i, _pos, norm) => {
    if (norm.y > 0.35) return colMain.clone().lerp(colHi, norm.y * 0.85);
    if (norm.y < -0.35) return colMain.clone().lerp(colShade, -norm.y * 0.7);
    return colMain.clone().lerp(colHi, Math.max(0, norm.z) * 0.35);
  });
  return nonIndexed;
}

/**
 * Builds one crisp planar origami miter-folded Z-step ribbon segment with warm paper-white (#FAF6EE)
 * side & tip cut edges, reproducing the bold 3-plane Z-lightning paper talisman silhouette.
 */
function buildMiterOrigamiRibbonSegmentGeometry(
  endVec: [number, number, number],
  startHalfEdge: [number, number, number],
  endHalfEdge: [number, number, number],
  startOverlapVec: [number, number, number],
  thickness: number,
  includeEndCapCutEdge: boolean,
  colFront: THREE.Color,
  colBack: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const p0Center = new THREE.Vector3(startOverlapVec[0], startOverlapVec[1], startOverlapVec[2]);
  const p1Center = new THREE.Vector3(endVec[0], endVec[1], endVec[2]);
  const e0 = new THREE.Vector3(startHalfEdge[0], startHalfEdge[1], startHalfEdge[2]);
  const e1 = new THREE.Vector3(endHalfEdge[0], endHalfEdge[1], endHalfEdge[2]);

  const s0A = p0Center.clone().sub(e0);
  const s0B = p0Center.clone().add(e0);
  const s1A = p1Center.clone().sub(e1);
  const s1B = p1Center.clone().add(e1);

  const spanVec = new THREE.Vector3().subVectors(p1Center, p0Center);
  const avgEdge = new THREE.Vector3().addVectors(e0, e1).multiplyScalar(0.5);
  const faceNormal = new THREE.Vector3().crossVectors(spanVec, avgEdge);
  if (faceNormal.lengthSq() < 1e-10) {
    faceNormal.set(0, 0, 1);
  } else {
    faceNormal.normalize();
  }
  if (faceNormal.z < 0) {
    faceNormal.negate();
  }

  const halfT = thickness * 0.5;
  const f0A = s0A.clone().addScaledVector(faceNormal, halfT);
  const f0B = s0B.clone().addScaledVector(faceNormal, halfT);
  const f1A = s1A.clone().addScaledVector(faceNormal, halfT);
  const f1B = s1B.clone().addScaledVector(faceNormal, halfT);

  const b0A = s0A.clone().addScaledVector(faceNormal, -halfT);
  const b0B = s0B.clone().addScaledVector(faceNormal, -halfT);
  const b1A = s1A.clone().addScaledVector(faceNormal, -halfT);
  const b1B = s1B.clone().addScaledVector(faceNormal, -halfT);

  const positions: number[] = [];
  const colors: number[] = [];

  const pushQuad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    col: THREE.Color,
    outDir: THREE.Vector3
  ) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    if (new THREE.Vector3().crossVectors(ab, ac).dot(outDir) >= 0) {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      positions.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    } else {
      positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      positions.push(a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
    for (let k = 0; k < 6; k++) {
      colors.push(col.r, col.g, col.b);
    }
  };

  const backNormal = faceNormal.clone().negate();
  const sideDirA = new THREE.Vector3().crossVectors(faceNormal, new THREE.Vector3().subVectors(s1A, s0A)).normalize();
  if (sideDirA.dot(avgEdge) > 0) sideDirA.negate();
  const sideDirB = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(s1B, s0B), faceNormal).normalize();
  if (sideDirB.dot(avgEdge) < 0) sideDirB.negate();

  pushQuad(f0A, f0B, f1B, f1A, colFront, faceNormal);
  pushQuad(b0A, b1A, b1B, b0B, colBack, backNormal);
  pushQuad(f0A, f1A, b1A, b0A, colEdge, sideDirA);
  pushQuad(f0B, b0B, b1B, f1B, colEdge, sideDirB);
  pushQuad(f0A, b0A, b0B, f0B, colEdge, spanVec.clone().negate().normalize());
  pushQuad(
    f1A,
    f1B,
    b1B,
    b1A,
    includeEndCapCutEdge ? colEdge : colFront,
    spanVec.clone().normalize()
  );

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.clearGroups();
  geom.computeVertexNormals();
  return geom;
}

function buildBackTailKnotGeometry(spec: LanternSpiritAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const colKnot = new THREE.Color(p.bootStoneTop).lerp(new THREE.Color(p.bottomCollarDark), 0.35);
  const colTab = new THREE.Color(p.topCapWood);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const knotOct = new THREE.OctahedronGeometry(0.02, 0);
  knotOct.scale(1.15, 0.82, 0.92);
  const knotNI = knotOct.index ? knotOct.toNonIndexed() : knotOct;
  if (knotNI !== knotOct) knotOct.dispose();
  knotNI.clearGroups();
  enforceOutwardWinding(knotNI, (c) => c.clone().normalize());
  knotNI.computeVertexNormals();
  setVertexColorBuffer(knotNI, () => colKnot);

  const surfPos: number[] = Array.from(knotNI.getAttribute('position').array as Float32Array);
  const surfCol: number[] = Array.from(knotNI.getAttribute('color').array as Float32Array);
  knotNI.dispose();

  const edgePos: number[] = [];
  const edgeCol: number[] = [];

  const pushQuad = (
    pArr: number[],
    cArr: number[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    col: THREE.Color,
    outDir: THREE.Vector3
  ) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    if (new THREE.Vector3().crossVectors(ab, ac).dot(outDir) >= 0) {
      pArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      pArr.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    } else {
      pArr.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      pArr.push(a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
    for (let k = 0; k < 6; k++) cArr.push(col.r, col.g, col.b);
  };

  // Small crisp folded tail tab with group-1 cutEdgeMaterial borders
  const t0L = new THREE.Vector3(-0.011, -0.004, -0.004);
  const t0R = new THREE.Vector3(0.011, -0.004, -0.004);
  const t1L = new THREE.Vector3(-0.016, -0.032, -0.022);
  const t1R = new THREE.Vector3(0.016, -0.032, -0.022);
  const nTab = new THREE.Vector3(0, 0.54, -0.84).normalize();
  const ht = 0.0024;

  const f0L = t0L.clone().addScaledVector(nTab, ht);
  const f0R = t0R.clone().addScaledVector(nTab, ht);
  const f1L = t1L.clone().addScaledVector(nTab, ht);
  const f1R = t1R.clone().addScaledVector(nTab, ht);
  const b0L = t0L.clone().addScaledVector(nTab, -ht);
  const b0R = t0R.clone().addScaledVector(nTab, -ht);
  const b1L = t1L.clone().addScaledVector(nTab, -ht);
  const b1R = t1R.clone().addScaledVector(nTab, -ht);

  pushQuad(surfPos, surfCol, f0L, f0R, f1R, f1L, colTab, nTab);
  pushQuad(surfPos, surfCol, b0L, b1L, b1R, b0R, colKnot, nTab.clone().negate());
  pushQuad(edgePos, edgeCol, f0L, f1L, b1L, b0L, colEdge, new THREE.Vector3(-1, 0, 0));
  pushQuad(edgePos, edgeCol, f0R, b0R, b1R, f1R, colEdge, new THREE.Vector3(1, 0, 0));
  pushQuad(edgePos, edgeCol, f1L, f1R, b1R, b1L, colEdge, new THREE.Vector3(0, -0.8, -0.6));

  const allPos = new Float32Array(surfPos.length + edgePos.length);
  allPos.set(surfPos, 0);
  allPos.set(edgePos, surfPos.length);

  const allCol = new Float32Array(surfCol.length + edgeCol.length);
  allCol.set(surfCol, 0);
  allCol.set(edgeCol, surfCol.length);

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(allCol, 3));
  out.clearGroups();
  out.addGroup(0, surfPos.length / 3, 0);
  out.addGroup(surfPos.length / 3, edgePos.length / 3, 1);
  out.computeVertexNormals();
  return out;
}

/**
 * Wide bell-shaped stone-purple origami boot with sculpted 3-faceted front toe division creases,
 * scalloped cuff fold rim, #FAF6EE paper-white die-cut sole edge (group 1), and short stout
 * dark-purple ankle column socketed into the bottom collar — merged into a single 2-group BufferGeometry.
 */
function buildPapercraftBootWithAnkleGeometry(
  spec: LanternSpiritAssetSpec,
  side: 'L' | 'R'
): THREE.BufferGeometry {
  const { bootWidthX, bootHeightY, bootLengthZ, paperEdgeThickness } = spec.proportions;
  const p = spec.palette;

  const colHi = new THREE.Color(p.bootStoneHighlight); // #8D7790
  const colMid = new THREE.Color(p.bootStoneTop); // #746079
  const colShade = new THREE.Color(p.bootSoleShadow); // #55445E
  const colAnkleDark = colShade.clone().lerp(new THREE.Color(p.bottomCollarDark), 0.42);
  const colEdge = new THREE.Color(p.paperWhiteEdge); // #FAF6EE

  const hw = bootWidthX * 0.5;
  const heelZ = -bootLengthZ * 0.37;
  const toeZ = bootLengthZ * 0.63;
  const soleCutH = Math.max(0.0052, paperEdgeThickness * 0.92);

  // 10-vertex clockwise/CCW perimeter shaping clear Left / Center / Right 3-plane front toe facets:
  // Sector 0 (0->1): Left front toe facet
  // Sector 1 (1->2): Center front toe facet (broad, slightly proud, flanked by hard crease ridges at v1 & v2)
  // Sector 2 (2->3): Right front toe facet
  const basePerimeter: Array<{ x: number; z: number; ridgeY: number; radialBulge: number }> = [
    { x: -hw * 0.96, z: toeZ * 0.34, ridgeY: 0.94, radialBulge: 1.0 }, // 0: front-left outer corner
    { x: -hw * 0.36, z: toeZ * 0.94, ridgeY: 1.04, radialBulge: 0.95 }, // 1: left-center toe crease Valley/Ridge!
    { x: hw * 0.36, z: toeZ * 0.94, ridgeY: 1.04, radialBulge: 0.95 }, // 2: right-center toe crease Valley/Ridge!
    { x: hw * 0.96, z: toeZ * 0.34, ridgeY: 0.94, radialBulge: 1.0 }, // 3: front-right outer corner
    { x: hw * 1.0, z: -bootLengthZ * 0.04, ridgeY: 0.9, radialBulge: 1.02 }, // 4: right mid-bell
    { x: hw * 0.84, z: heelZ * 0.78, ridgeY: 0.86, radialBulge: 0.98 }, // 5: back-right heel
    { x: 0.0, z: heelZ, ridgeY: 0.85, radialBulge: 0.98 }, // 6: back heel center
    { x: -hw * 0.84, z: heelZ * 0.78, ridgeY: 0.86, radialBulge: 0.98 }, // 7: back-left heel
    { x: -hw * 1.0, z: -bootLengthZ * 0.04, ridgeY: 0.9, radialBulge: 1.02 } // 8: left mid-bell
  ];
  // Add front center apex sub-ridge or keep crisp 3 flat front facets (0-1 = Left Toe, 1-2 = Center Toe, 2-3 = Right Toe)!
  // Having 0->1 (Left Toe), 1->2 (Center Toe), 2->3 (Right Toe) as THREE wide flat trapezoidal planes
  // gives razor-sharp origami 3-toe flat facets without sub-splitting the center facet!
  const nSegs = basePerimeter.length;

  // Ring 0: exact y = 0 ground contact sole
  const ringSole = basePerimeter.map((pt) => new THREE.Vector3(pt.x, 0.0, pt.z));
  // Ring 1: top of #FAF6EE die-cut sole edge
  const ringCutTop = basePerimeter.map(
    (pt) => new THREE.Vector3(pt.x * 1.015, soleCutH, pt.z * 1.015)
  );
  // Ring 2: wide bell lower wall knuckle line (with 3-toe scalloped origami height & crease relief)
  const ringKnuckle = basePerimeter.map((pt, idx) => {
    const isFrontCrease = idx === 1 || idx === 2;
    const creaseInset = isFrontCrease ? 0.92 : pt.radialBulge * 0.95;
    return new THREE.Vector3(
      pt.x * creaseInset,
      bootHeightY * 0.68 * pt.ridgeY,
      pt.z * (isFrontCrease ? 0.99 : 0.91) - 0.004
    );
  });
  // Ring 3: chamfered origami crown & boot cuff fold lip (y up to bootHeightY)
  const ringCuffOuter = basePerimeter.map((pt, idx) => {
    const isFront = idx <= 3;
    const yCuff = bootHeightY * (isFront ? 0.96 * Math.min(1.04, pt.ridgeY) : 0.88);
    return new THREE.Vector3(pt.x * 0.68, yCuff, pt.z * 0.62 - 0.016);
  });
  // Ring 4: tucked cuff inner fold lip into ankle socket
  const inwardX = side === 'L' ? 0.008 : -0.008;
  const ringCuffInner = basePerimeter.map(
    (pt) => new THREE.Vector3(pt.x * 0.52 + inwardX, bootHeightY * 0.84, pt.z * 0.48 - 0.018)
  );

  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];

  const pushTri = (
    pArr: number[],
    cArr: number[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    col: THREE.Color,
    outDir: THREE.Vector3
  ) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    if (new THREE.Vector3().crossVectors(ab, ac).dot(outDir) >= 0) {
      pArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    } else {
      pArr.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    }
    cArr.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  const pushQuad = (
    pArr: number[],
    cArr: number[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    col: THREE.Color,
    outDir: THREE.Vector3
  ) => {
    pushTri(pArr, cArr, a, b, c, col, outDir);
    pushTri(pArr, cArr, a, c, d, col, outDir);
  };

  const bootCenter = new THREE.Vector3(0, bootHeightY * 0.45, -0.006);
  const soleCenter = new THREE.Vector3(0, 0.0, 0.006);

  // 1. Flat ground-flush sole at y = 0 (#55445E)
  const downDir = new THREE.Vector3(0, -1, 0);
  for (let s = 0; s < nSegs; s++) {
    const sn = (s + 1) % nSegs;
    pushTri(surfPos, surfCol, soleCenter, ringSole[sn], ringSole[s], colShade, downDir);
  }

  // 2. Crisp #FAF6EE warm paper-white die-cut sole trim (Group 1: cutEdgeMaterial)
  for (let s = 0; s < nSegs; s++) {
    const sn = (s + 1) % nSegs;
    const midOut = new THREE.Vector3()
      .addVectors(ringSole[s], ringSole[sn])
      .multiplyScalar(0.5)
      .sub(soleCenter)
      .setY(0.05)
      .normalize();
    pushQuad(edgePos, edgeCol, ringSole[s], ringSole[sn], ringCutTop[sn], ringCutTop[s], colEdge, midOut);
  }

  // 3. Bell wall + 3-faceted front toe panels (Left=0, Center=1, Right=2) & chamfered cuff fold
  for (let s = 0; s < nSegs; s++) {
    const sn = (s + 1) % nSegs;
    const midWall = new THREE.Vector3()
      .addVectors(ringKnuckle[s], ringKnuckle[sn])
      .multiplyScalar(0.5)
      .sub(bootCenter)
      .normalize();

    let lowerPanelCol: THREE.Color;
    let upperChamferCol: THREE.Color;
    let cuffRimCol: THREE.Color;

    if (s === 1) {
      // Center front toe facet: bright warm grey-purple center face + crisp highlight top bevel
      lowerPanelCol = colMid.clone().lerp(colHi, 0.42);
      upperChamferCol = colHi;
      cuffRimCol = colHi.clone().lerp(colMid, 0.25);
    } else if (s === 0 || s === 2) {
      // Flanking left & right front-quarter toe facets: distinct tonal step for hard 3-toe crease readout
      const sunSide = (side === 'R' && s === 0) || (side === 'L' && s === 0) ? 0.16 : -0.08;
      lowerPanelCol = sunSide > 0 ? colMid.clone().lerp(colHi, 0.12) : colMid.clone().lerp(colShade, 0.34);
      upperChamferCol = colHi.clone().lerp(colMid, sunSide > 0 ? 0.18 : 0.42);
      cuffRimCol = colMid;
    } else if (s === 3 || s === 8) {
      lowerPanelCol = colMid.clone().lerp(colShade, 0.48);
      upperChamferCol = colMid;
      cuffRimCol = colMid.clone().lerp(colShade, 0.3);
    } else {
      lowerPanelCol = colShade;
      upperChamferCol = colShade.clone().lerp(colMid, 0.35);
      cuffRimCol = colShade;
    }

    pushQuad(
      surfPos,
      surfCol,
      ringCutTop[s],
      ringCutTop[sn],
      ringKnuckle[sn],
      ringKnuckle[s],
      lowerPanelCol,
      midWall
    );

    const midChamfer = midWall.clone().setY(0.75).normalize();
    pushQuad(
      surfPos,
      surfCol,
      ringKnuckle[s],
      ringKnuckle[sn],
      ringCuffOuter[sn],
      ringCuffOuter[s],
      upperChamferCol,
      midChamfer
    );

    const upInward = new THREE.Vector3(0, 1, 0);
    pushQuad(
      surfPos,
      surfCol,
      ringCuffOuter[s],
      ringCuffOuter[sn],
      ringCuffInner[sn],
      ringCuffInner[s],
      cuffRimCol,
      upInward
    );
  }

  // 4. Short, thick, tapered dark-purple octagonal ankle column rising into bottom_collar
  const ankleSegs = 8;
  const ankleBaseY = bootHeightY * 0.78;
  const ankleTopY = bootHeightY * 1.24; // ~0.141m: sockets cleanly inside bottom_collar (lower rim ~0.118m)
  const ankleBaseX = side === 'L' ? 0.008 : -0.008;
  const ankleTopX = side === 'L' ? 0.026 : -0.026;
  const ankleZ = -0.018;
  const rAnkleBot = bootWidthX * 0.31; // ~0.054m thick sturdy ankle
  const rAnkleTop = bootWidthX * 0.205; // ~0.036m tapered top inside collar

  const ankleRing0: THREE.Vector3[] = [];
  const ankleRing1: THREE.Vector3[] = [];
  for (let k = 0; k < ankleSegs; k++) {
    const a = ((k + 0.5) / ankleSegs) * Math.PI * 2;
    const sx = Math.sin(a);
    const cz = Math.cos(a);
    ankleRing0.push(new THREE.Vector3(ankleBaseX + sx * rAnkleBot, ankleBaseY, ankleZ + cz * rAnkleBot * 0.92));
    ankleRing1.push(new THREE.Vector3(ankleTopX + sx * rAnkleTop, ankleTopY, ankleZ + cz * rAnkleTop * 0.92));
  }
  const ankleTopCenter = new THREE.Vector3(ankleTopX, ankleTopY, ankleZ);
  const ankleAxisCenter = new THREE.Vector3((ankleBaseX + ankleTopX) * 0.5, (ankleBaseY + ankleTopY) * 0.5, ankleZ);

  for (let k = 0; k < ankleSegs; k++) {
    const kn = (k + 1) % ankleSegs;
    const outDir = new THREE.Vector3()
      .addVectors(ankleRing0[k], ankleRing0[kn])
      .multiplyScalar(0.5)
      .sub(ankleAxisCenter)
      .setY(0.1)
      .normalize();
    const frontFactor = 0.5 + 0.5 * outDir.z;
    const facetCol = colAnkleDark.clone().lerp(colShade, 0.35 + 0.65 * frontFactor);
    pushQuad(surfPos, surfCol, ankleRing0[k], ankleRing0[kn], ankleRing1[kn], ankleRing1[k], facetCol, outDir);
    pushTri(surfPos, surfCol, ankleTopCenter, ankleRing1[k], ankleRing1[kn], colAnkleDark, new THREE.Vector3(0, 1, 0));
  }

  const allPos = new Float32Array(surfPos.length + edgePos.length);
  allPos.set(surfPos, 0);
  allPos.set(edgePos, surfPos.length);

  const allCol = new Float32Array(surfCol.length + edgeCol.length);
  allCol.set(surfCol, 0);
  allCol.set(edgeCol, surfCol.length);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(allCol, 3));
  geom.clearGroups();
  geom.addGroup(0, surfPos.length / 3, 0);
  geom.addGroup(surfPos.length / 3, edgePos.length / 3, 1);
  geom.computeVertexNormals();
  return geom;
}

export class LanternSpiritRig {
  public readonly spec: LanternSpiritAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<LanternSpiritBoneName, THREE.Bone>;
  public readonly sockets: Record<LanternSpiritSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<LanternSpiritBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private activeClip: LanternSpiritClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  private readonly _qLift = new THREE.Quaternion();
  private readonly _qLiftInv = new THREE.Quaternion();
  private readonly _qHipDesired = new THREE.Quaternion();
  private readonly _qHipLocal = new THREE.Quaternion();
  private readonly _qHipWorldInv = new THREE.Quaternion();
  private readonly _qFootDesired = new THREE.Quaternion();
  private readonly _eScratch = new THREE.Euler();
  private readonly _vHipWorld = new THREE.Vector3();
  private readonly _vFootDelta = new THREE.Vector3();
  private readonly _vSafeFoot = new THREE.Vector3();

  constructor(customSpec?: DeepPartial<LanternSpiritAssetSpec>) {
    this.spec = resolveLanternSpiritSpec(customSpec);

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
      cacheKey: 'lantern-spirit-paper-surface-v2'
    });
    this.surfaceMaterial.name = 'lantern_spirit_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.93,
      cacheKey: 'lantern-spirit-paper-cut-edge-v2',
      emissive: 0x241f1a,
      emissiveIntensity: 0.18
    });
    this.cutEdgeMaterial.name = 'lantern_spirit_paper_cut_edge';

    const boneMap = {} as Record<LanternSpiritBoneName, THREE.Bone>;
    const restMap = {} as Record<LanternSpiritBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as LanternSpiritBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as LanternSpiritBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<LanternSpiritSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as LanternSpiritSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assemblePapercraftParts();
    this.sampleClip('idle', 0);
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    this.ownedGeometries.push(geom);
    return geom;
  }

  private assemblePapercraftParts(): void {
    const p = this.spec.palette;
    const prop = this.spec.proportions;
    const twoMats = [this.surfaceMaterial, this.cutEdgeMaterial];

    // 1. Merged lantern_squash static dual-material geometry (lantern body + dorsal seam + front 4-petal cutout)
    const mergedLanternGeom = this.trackGeometry(
      mergeStaticBoneGeometries([
        { geom: buildLanternBodyGeometry(this.spec) },
        { geom: buildBackPaperSeamGeometry(this.spec) },
        { geom: buildFrontQuatrefoilEmblemGeometry(this.spec) }
      ])
    );
    const lanternMesh = new THREE.Mesh(mergedLanternGeom, twoMats);
    lanternMesh.name = 'part_lantern_body';
    lanternMesh.castShadow = true;
    lanternMesh.receiveShadow = true;
    this.bones.lantern_squash.add(lanternMesh);

    // 2. Single-layer wide, low-profile micro-chamfered jujube-wood top cap on top_cap (1 group)
    const topCapGeom = this.trackGeometry(buildSingleTierTopCapGeometry(this.spec));
    const topCapMesh = new THREE.Mesh(topCapGeom, this.surfaceMaterial);
    topCapMesh.name = 'part_top_cap';
    topCapMesh.castShadow = true;
    topCapMesh.receiveShadow = true;
    this.bones.top_cap.add(topCapMesh);

    // 3. Faceted arch hang ring on hang_ring (1 group)
    const ringMesh = new THREE.Mesh(
      this.trackGeometry(buildHangRingGeometry(this.spec)),
      this.surfaceMaterial
    );
    ringMesh.name = 'part_hang_ring_arch';
    ringMesh.castShadow = true;
    this.bones.hang_ring.add(ringMesh);

    // 4-6. Bold 3-plane origami Z-lightning miter-folded brick-red talisman ribbon on ribbon_1..3
    const colRibbonWarm = new THREE.Color(p.vermilionWarm);
    const colRibbonBrick = new THREE.Color(p.brickRed);
    const colRibbonShade = new THREE.Color(p.brickRed).lerp(new THREE.Color(p.brickShade), 0.28);
    const colEdge = new THREE.Color(p.paperWhiteEdge);

    const r2Pos = this.restBonePositions.ribbon_2;
    const r3Pos = this.restBonePositions.ribbon_3;
    const tipOff = this.spec.sockets.ribbonTip.offset;

    const rootHalfEdge: [number, number, number] = [0.002, 0.002, -0.015];
    const crease1HalfEdge: [number, number, number] = [0.014, -0.022, -0.017];
    const crease2HalfEdge: [number, number, number] = [0.024, -0.016, -0.017];
    const tipHalfEdge: [number, number, number] = [0.016, -0.034, -0.017];

    const seg1Mesh = new THREE.Mesh(
      this.trackGeometry(
        buildMiterOrigamiRibbonSegmentGeometry(
          [r2Pos.x, r2Pos.y, r2Pos.z],
          rootHalfEdge,
          crease1HalfEdge,
          [0, 0, 0],
          prop.paperEdgeThickness,
          false,
          colRibbonWarm,
          colRibbonBrick,
          colEdge
        )
      ),
      this.surfaceMaterial
    );
    seg1Mesh.name = 'part_ribbon_seg_1';
    seg1Mesh.castShadow = true;
    this.bones.ribbon_1.add(seg1Mesh);

    const seg2Mesh = new THREE.Mesh(
      this.trackGeometry(
        buildMiterOrigamiRibbonSegmentGeometry(
          [r3Pos.x, r3Pos.y, r3Pos.z],
          crease1HalfEdge,
          crease2HalfEdge,
          [0.004, 0.007, 0.0],
          prop.paperEdgeThickness,
          false,
          colRibbonShade,
          colRibbonBrick,
          colEdge
        )
      ),
      this.surfaceMaterial
    );
    seg2Mesh.name = 'part_ribbon_seg_2';
    seg2Mesh.castShadow = true;
    this.bones.ribbon_2.add(seg2Mesh);

    const seg3Mesh = new THREE.Mesh(
      this.trackGeometry(
        buildMiterOrigamiRibbonSegmentGeometry(
          [tipOff[0], tipOff[1], tipOff[2]],
          crease2HalfEdge,
          tipHalfEdge,
          [0.006, 0.004, 0.0],
          prop.paperEdgeThickness,
          true,
          colRibbonWarm,
          colRibbonBrick,
          colEdge
        )
      ),
      this.surfaceMaterial
    );
    seg3Mesh.name = 'part_ribbon_seg_3';
    seg3Mesh.castShadow = true;
    this.bones.ribbon_3.add(seg3Mesh);

    // 7. Merged bottom_collar static dual-material geometry (wooden base collar + dorsal tail knot)
    const colWood = new THREE.Color(p.topCapWood);
    const colWoodShade = new THREE.Color(p.topCapShadow);
    const colBottom = new THREE.Color(p.bottomCollarDark);
    const collarMat = new THREE.Matrix4().makeTranslation(0, -prop.bottomCollarHeight * 0.08, 0);
    const knotMat = new THREE.Matrix4().makeTranslation(
      0,
      -prop.bottomCollarHeight * 0.14,
      -prop.bottomCollarRadius * 0.96
    );
    const mergedBottomCollarGeom = this.trackGeometry(
      mergeStaticBoneGeometries([
        {
          geom: buildFacetedCapCylinder(
            prop.bottomCollarRadius * 0.93,
            prop.bottomCollarRadius,
            prop.bottomCollarHeight,
            prop.radialSegments,
            colWood,
            colBottom,
            colWoodShade
          ),
          matrix: collarMat
        },
        {
          geom: buildBackTailKnotGeometry(this.spec),
          matrix: knotMat
        }
      ])
    );
    const bottomCollarMesh = new THREE.Mesh(mergedBottomCollarGeom, twoMats);
    bottomCollarMesh.name = 'part_bottom_collar';
    bottomCollarMesh.castShadow = true;
    bottomCollarMesh.receiveShadow = true;
    this.bones.bottom_collar.add(bottomCollarMesh);

    // 8-9. Merged 2-group wide bell origami boots + stout dark-purple ankle cuffs on foot_l / foot_r
    const rotBootL = new THREE.Matrix4().makeRotationY(-0.08);
    const bootGeomL = this.trackGeometry(
      mergeStaticBoneGeometries([
        { geom: buildPapercraftBootWithAnkleGeometry(this.spec, 'L'), matrix: rotBootL }
      ])
    );
    const footMeshL = new THREE.Mesh(bootGeomL, twoMats);
    footMeshL.name = 'part_boot_l';
    footMeshL.castShadow = true;
    footMeshL.receiveShadow = true;
    this.bones.foot_l.add(footMeshL);

    const rotBootR = new THREE.Matrix4().makeRotationY(0.08);
    const bootGeomR = this.trackGeometry(
      mergeStaticBoneGeometries([
        { geom: buildPapercraftBootWithAnkleGeometry(this.spec, 'R'), matrix: rotBootR }
      ])
    );
    const footMeshR = new THREE.Mesh(bootGeomR, twoMats);
    footMeshR.name = 'part_boot_r';
    footMeshR.castShadow = true;
    footMeshR.receiveShadow = true;
    this.bones.foot_r.add(footMeshR);
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[LanternSpiritBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  private syncCapsToAccordion(): void {
    const sx = this.bones.lantern_squash.scale.x;
    const sy = this.bones.lantern_squash.scale.y;
    const sz = this.bones.lantern_squash.scale.z;
    const radialAvg = (sx + sz) * 0.5;
    const rest = this.restBonePositions;

    this.bones.top_cap.position.y = rest.top_cap.y * sy;
    this.bones.bottom_collar.position.y = rest.bottom_collar.y * sy;

    // Synchronize ribbon root radial offset with accordion shoulder expansion/contraction
    this.bones.ribbon_1.position.x = rest.ribbon_1.x * radialAvg;
    this.bones.ribbon_1.position.z = rest.ribbon_1.z * radialAvg;

    this.bones.hip_l.position.set(
      rest.hip_l.x * THREE.MathUtils.lerp(1, radialAvg, 0.35),
      rest.hip_l.y * sy,
      rest.hip_l.z
    );
    this.bones.hip_r.position.set(
      rest.hip_r.x * THREE.MathUtils.lerp(1, radialAvg, 0.35),
      rest.hip_r.y * sy,
      rest.hip_r.z
    );
  }

  /**
   * Clamps ribbon bone rotations so the 3-segment origami Z-fold always flares outward (-X)
   * and can never swing inward (+X) into the lantern sphere under any clip or custom override.
   */
  private clampRibbonOutwardClearance(): void {
    const b = this.bones;
    const sx = b.lantern_squash.scale.x;
    const sy = b.lantern_squash.scale.y;
    const sz = b.lantern_squash.scale.z;
    const radialExpand = Math.max(0, Math.max(sx, (sx + sz) * 0.5) - 1.0);
    const squashFlareBias = -radialExpand * 0.65 - Math.max(0, 1.0 - sy) * 0.32;

    // Note: around +Z, negative rotation lifts/flares (-X, -Y) segments outward away from the lantern wall;
    // positive rotation swings (-Y) segments inward toward +X, so upper bounds are strictly clamped.
    const maxR1Z = Math.min(0.02, squashFlareBias + 0.04);
    b.ribbon_1.rotation.z = THREE.MathUtils.clamp(b.ribbon_1.rotation.z, -0.58, maxR1Z);
    b.ribbon_2.rotation.z = THREE.MathUtils.clamp(b.ribbon_2.rotation.z, -0.22, 0.05);
    b.ribbon_3.rotation.z = THREE.MathUtils.clamp(b.ribbon_3.rotation.z, -0.26, 0.08);

    b.ribbon_1.rotation.y = THREE.MathUtils.clamp(b.ribbon_1.rotation.y, -0.24, 0.28);
    b.ribbon_2.rotation.y = THREE.MathUtils.clamp(b.ribbon_2.rotation.y, -0.28, 0.32);
    b.ribbon_3.rotation.y = THREE.MathUtils.clamp(b.ribbon_3.rotation.y, -0.32, 0.34);
  }

  private solveLegToFootTarget(
    side: 'L' | 'R',
    targetFootPos: THREE.Vector3,
    footPitchRad = 0,
    footYawRad = 0,
    footRollRad = 0
  ): void {
    const b = this.bones;
    const hip = side === 'L' ? b.hip_l : b.hip_r;
    const foot = side === 'L' ? b.foot_l : b.foot_r;
    const prop = this.spec.proportions;

    const pitchRadius = footPitchRad >= 0 ? prop.bootLengthZ * 0.66 : prop.bootLengthZ * 0.42;
    const rollRadius = prop.bootWidthX * 0.54;
    const minPitchClearY =
      Math.abs(Math.sin(footPitchRad)) * pitchRadius + Math.abs(Math.sin(footRollRad)) * rollRadius;

    this._vSafeFoot.set(
      targetFootPos.x,
      Math.max(0, targetFootPos.y, minPitchClearY),
      targetFootPos.z
    );

    this._qLift.setFromEuler(b.body_lift.rotation);
    this._qLiftInv.copy(this._qLift).invert();

    this._vHipWorld.copy(hip.position).applyQuaternion(this._qLift).add(b.body_lift.position);

    this._vFootDelta.subVectors(this._vSafeFoot, this._vHipWorld);
    const legDrop = Math.max(0.055, -this._vFootDelta.y);
    const aimPitch = THREE.MathUtils.clamp(Math.atan2(this._vFootDelta.z - 0.012, legDrop), -0.75, 0.75);
    const aimRoll = THREE.MathUtils.clamp(-Math.atan2(this._vFootDelta.x, legDrop), -0.55, 0.55);

    this._eScratch.set(aimPitch * 0.85, footYawRad * 0.45, aimRoll * 0.85, 'YXZ');
    this._qHipDesired.setFromEuler(this._eScratch);
    this._qHipLocal.multiplyQuaternions(this._qLiftInv, this._qHipDesired);
    hip.quaternion.copy(this._qHipLocal);

    this._qHipWorldInv.copy(this._qHipDesired).invert();
    foot.position.copy(this._vFootDelta).applyQuaternion(this._qHipWorldInv);

    this._eScratch.set(footPitchRad, footYawRad, footRollRad, 'YXZ');
    this._qFootDesired.setFromEuler(this._eScratch);
    foot.quaternion.multiplyQuaternions(this._qHipWorldInv, this._qFootDesired);
  }

  public setFacingYaw(yawRad: number): void {
    this.facingYawRad = yawRad;
    this.bones.root_ground.rotation.y = yawRad;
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
    if (feedback.telegraph !== undefined) {
      this.setTelegraph(feedback.telegraph);
    }
    if (feedback.hitFlash !== undefined) {
      this.setHitFlash(feedback.hitFlash);
    }
  }

  public getActiveClip(): LanternSpiritClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: LanternSpiritClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: LanternSpiritClipName, options?: PlayClipOptions): void {
    this.activeClip = clip;
    this.clipTimeSec = options?.startTimeSec ?? 0;
    if (options?.turnSign !== undefined) {
      this.turnSign = options.turnSign;
    }
    if (options?.applyVerticalArc !== undefined) {
      this.applyVerticalArc = options.applyVerticalArc;
    }
    this.sampleClip(clip, this.clipTimeSec, options);
  }

  public update(dtSec: number): void {
    const clipCfg = this.spec.clips[this.activeClip];
    this.clipTimeSec += Math.max(0, dtSec);
    if (clipCfg.loop && clipCfg.durationSec > 0) {
      this.clipTimeSec = this.clipTimeSec % clipCfg.durationSec;
    } else {
      this.clipTimeSec = Math.min(this.clipTimeSec, clipCfg.durationSec);
    }
    this.sampleClip(this.activeClip, this.clipTimeSec, {
      turnSign: this.turnSign,
      applyVerticalArc: this.applyVerticalArc
    });
  }

  public sampleClip(clip: LanternSpiritClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const sign = options?.turnSign ?? this.turnSign;
    const useVerticalArc = options?.applyVerticalArc ?? this.applyVerticalArc;

    const restFootLX = rest.hip_l.x;
    const restFootRX = rest.hip_r.x;
    const restFootZ = rest.hip_l.z + rest.foot_l.z;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const dur = Math.max(1e-4, cfg.durationSec);
        const phase = (timeSec / dur) * Math.PI * 2;
        const breath = Math.sin(phase) * cfg.accordionBreathAmp;

        b.lantern_squash.scale.set(1 - breath * 0.52, 1 + breath, 1 - breath * 0.48);
        b.body_lift.position.y = rest.body_lift.y + Math.sin(phase) * cfg.bodyBobAmp;
        b.body_lift.rotation.z = Math.sin(phase * 0.5) * 0.016;
        this.syncCapsToAccordion();

        this.solveLegToFootTarget('L', new THREE.Vector3(restFootLX, 0, restFootZ));
        this.solveLegToFootTarget('R', new THREE.Vector3(restFootRX, 0, restFootZ));

        b.hang_ring.rotation.x = Math.sin(phase - 0.55) * cfg.ringSwingRad;
        b.hang_ring.rotation.z = Math.cos(phase - 0.4) * (cfg.ringSwingRad * 0.45);

        const wave1 = 0.5 + 0.5 * Math.sin(phase - 0.45);
        const wave2 = 0.5 + 0.5 * Math.sin(phase - 1.05);
        const wave3 = 0.5 + 0.5 * Math.sin(phase - 1.65);
        b.ribbon_1.rotation.z = -wave1 * cfg.ribbonWaveRad * 0.85;
        b.ribbon_2.rotation.z = -wave2 * cfg.ribbonWaveRad * 0.75;
        b.ribbon_3.rotation.z = -wave3 * cfg.ribbonWaveRad * 0.95;
        b.ribbon_2.rotation.y = Math.cos(phase - 0.85) * (cfg.ribbonWaveRad * 0.45);
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const dur = Math.max(1e-4, cfg.durationSec);
        const u = (((timeSec % dur) + dur) % dur) / dur;
        const cycle = u * Math.PI * 2;

        const swingL = Math.max(0, Math.sin(cycle));
        const swingR = Math.max(0, -Math.sin(cycle));
        const strideL = -Math.cos(cycle) * cfg.strideZ;
        const strideR = Math.cos(cycle) * cfg.strideZ;

        const doubleSin = Math.abs(Math.sin(cycle));
        const bobY = useVerticalArc ? (doubleSin - 0.35) * cfg.bobHeight : 0;
        b.body_lift.position.y = rest.body_lift.y + bobY;
        b.body_lift.position.x = Math.sin(cycle) * 0.015;
        b.body_lift.rotation.z = -Math.sin(cycle) * cfg.waddleRollRad;
        b.body_lift.rotation.y = -Math.cos(cycle) * cfg.waddleYawRad;
        b.body_lift.rotation.x = 0.05 + Math.sin(cycle * 2) * cfg.pitchAmpRad * 0.45;

        const acc = Math.cos(cycle * 2) * cfg.accordionBounceAmp;
        b.lantern_squash.scale.set(1 + acc * 0.55, 1 - acc, 1 + acc * 0.5);
        this.syncCapsToAccordion();

        const footPitchL = swingL > 0 ? Math.sin(u * Math.PI * 4) * 0.22 * swingL : 0;
        const footPitchR = swingR > 0 ? Math.sin((u - 0.5) * Math.PI * 4) * 0.22 * swingR : 0;

        this.solveLegToFootTarget(
          'L',
          new THREE.Vector3(restFootLX, swingL * cfg.stepHeight, restFootZ + strideL),
          footPitchL
        );
        this.solveLegToFootTarget(
          'R',
          new THREE.Vector3(restFootRX, swingR * cfg.stepHeight, restFootZ + strideR),
          footPitchR
        );

        b.hang_ring.rotation.x = -0.08 - doubleSin * cfg.ringClinkRad;
        b.hang_ring.rotation.z = Math.sin(cycle - 0.5) * (cfg.ringClinkRad * 0.7);

        const f1 = 0.5 + 0.5 * Math.sin(cycle * 2 - 0.5);
        const f2 = 0.5 + 0.5 * Math.sin(cycle * 2 - 1.1);
        const f3 = 0.5 + 0.5 * Math.sin(cycle * 2 - 1.7);
        b.ribbon_1.rotation.y = 0.08 + Math.sin(cycle - 0.4) * (cfg.ribbonFlutterRad * 0.4);
        b.ribbon_1.rotation.z = -0.06 - f1 * (cfg.ribbonFlutterRad * 0.75);
        b.ribbon_2.rotation.z = -f2 * (cfg.ribbonFlutterRad * 0.65);
        b.ribbon_3.rotation.z = -f3 * (cfg.ribbonFlutterRad * 0.85);
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const dur = Math.max(1e-4, cfg.durationSec);
        const u = THREE.MathUtils.clamp(timeSec / dur, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const hopY = useVerticalArc ? arc * cfg.hopHeight : 0;

        b.body_lift.position.y = rest.body_lift.y + hopY;
        b.body_lift.rotation.z = -sign * arc * cfg.bankRollRad;
        b.body_lift.rotation.y = sign * arc * cfg.twistYawRad;
        b.lantern_squash.scale.set(1 - arc * 0.05, 1 + arc * 0.08, 1 - arc * 0.05);
        this.syncCapsToAccordion();

        const stepFirst = Math.max(0, Math.sin(u * Math.PI * 2)) * cfg.footStepHeight;
        const stepSecond = Math.max(0, -Math.sin(u * Math.PI * 2)) * cfg.footStepHeight;
        const liftL = sign > 0 ? stepFirst : stepSecond;
        const liftR = sign > 0 ? stepSecond : stepFirst;

        this.solveLegToFootTarget(
          'L',
          new THREE.Vector3(restFootLX, liftL, restFootZ + sign * arc * 0.02),
          liftL * 2.1,
          sign * arc * 0.15
        );
        this.solveLegToFootTarget(
          'R',
          new THREE.Vector3(restFootRX, liftR, restFootZ - sign * arc * 0.02),
          liftR * 2.1,
          sign * arc * 0.15
        );

        b.hang_ring.rotation.z = sign * arc * cfg.ringLagRad;
        const whip = arc * cfg.ribbonWhipRad;
        b.ribbon_1.rotation.z = -whip * 0.65;
        b.ribbon_2.rotation.z = -whip * 0.45;
        b.ribbon_3.rotation.z = -whip * 0.6;
        b.ribbon_1.rotation.y = -sign * whip * 0.55;
        b.ribbon_2.rotation.y = -sign * whip * 0.7;
        b.ribbon_3.rotation.y = -sign * whip * 0.85;
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const dur = Math.max(1e-4, cfg.durationSec);
        const u = THREE.MathUtils.clamp(timeSec / dur, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.3);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        b.body_lift.position.set(tremor, rest.body_lift.y + cfg.crouchDropY * ease, -0.02 * ease);
        b.body_lift.rotation.x = cfg.forwardPitchRad * ease;

        const [sx, sy, sz] = cfg.squashScale;
        b.lantern_squash.scale.set(
          THREE.MathUtils.lerp(1, sx, ease),
          THREE.MathUtils.lerp(1, sy, ease),
          THREE.MathUtils.lerp(1, sz, ease)
        );
        this.syncCapsToAccordion();

        this.solveLegToFootTarget(
          'L',
          new THREE.Vector3(restFootLX - cfg.footBraceX * ease, 0, restFootZ + cfg.footStaggerZ * ease)
        );
        this.solveLegToFootTarget(
          'R',
          new THREE.Vector3(restFootRX + cfg.footBraceX * ease, 0, restFootZ - cfg.footStaggerZ * ease)
        );

        b.hang_ring.rotation.x = cfg.ringFoldBackRad * ease;
        // Outward Z-fold tension coil (strictly negative Z flare as belly widens)
        b.ribbon_1.rotation.z = -Math.abs(cfg.ribbonCoilRad) * 0.85 * ease;
        b.ribbon_2.rotation.z = -Math.abs(cfg.ribbonCoilRad) * 0.35 * ease;
        b.ribbon_3.rotation.z = -Math.abs(cfg.ribbonCoilRad) * 0.7 * ease;
        b.ribbon_1.rotation.y = -0.14 * ease;
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const dur = Math.max(1e-4, cfg.durationSec);
        const u = THREE.MathUtils.clamp(timeSec / dur, 0, 1);
        const airEnd = THREE.MathUtils.clamp(cfg.airPhaseEnd, 0.2, 0.92);

        if (u < airEnd) {
          const airU = u / airEnd;
          const arc = Math.sin(airU * Math.PI);
          const hopY = useVerticalArc ? arc * cfg.apexHeight : 0;

          b.body_lift.position.y = rest.body_lift.y + hopY;
          b.body_lift.position.z = arc * 0.042;
          b.body_lift.rotation.x = THREE.MathUtils.lerp(-0.14, 0.26, airU);

          const swellBlend = THREE.MathUtils.smoothstep(airU, 0.32, 0.72);
          const [lx, ly, lz] = cfg.launchStretch;
          const [wx, wy, wz] = cfg.strikeSwell;
          const tx = THREE.MathUtils.lerp(lx, wx, swellBlend);
          const ty = THREE.MathUtils.lerp(ly, wy, swellBlend);
          const tz = THREE.MathUtils.lerp(lz, wz, swellBlend);
          b.lantern_squash.scale.set(
            THREE.MathUtils.lerp(1, tx, arc),
            THREE.MathUtils.lerp(1, ty, arc),
            THREE.MathUtils.lerp(1, tz, arc)
          );
          this.syncCapsToAccordion();

          const footAirY = hopY * 0.86;
          const tuckPitch = arc * cfg.footTuckPitchRad;
          this.solveLegToFootTarget(
            'L',
            new THREE.Vector3(restFootLX, footAirY, restFootZ - arc * 0.024),
            tuckPitch
          );
          this.solveLegToFootTarget(
            'R',
            new THREE.Vector3(restFootRX, footAirY, restFootZ + arc * 0.014),
            tuckPitch * 0.85
          );

          b.hang_ring.rotation.x = cfg.ringFlipBackRad * arc;
          b.ribbon_1.rotation.z = -Math.abs(cfg.ribbonStreamRad) * 0.85 * arc;
          b.ribbon_2.rotation.z = -Math.abs(cfg.ribbonStreamRad) * 0.45 * arc;
          b.ribbon_3.rotation.z = -Math.abs(cfg.ribbonStreamRad) * 0.65 * arc;
          b.ribbon_1.rotation.y = 0.16 * arc;
          b.ribbon_2.rotation.y = 0.2 * arc;
        } else {
          const landU = (u - airEnd) / (1 - airEnd);
          const settle = Math.sin(landU * Math.PI);

          b.body_lift.position.y = rest.body_lift.y + cfg.landDropY * settle;
          b.body_lift.rotation.x = 0.12 * (1 - landU);

          const [ix, iy, iz] = cfg.landSquash;
          b.lantern_squash.scale.set(
            THREE.MathUtils.lerp(1, ix, settle),
            THREE.MathUtils.lerp(1, iy, settle),
            THREE.MathUtils.lerp(1, iz, settle)
          );
          this.syncCapsToAccordion();

          this.solveLegToFootTarget('L', new THREE.Vector3(restFootLX - 0.01 * settle, 0, restFootZ));
          this.solveLegToFootTarget('R', new THREE.Vector3(restFootRX + 0.01 * settle, 0, restFootZ));

          b.hang_ring.rotation.x = 0.32 * settle;
          // Outward settle bounce away from squashed belly
          b.ribbon_1.rotation.z = -0.34 * settle;
          b.ribbon_2.rotation.z = -0.22 * settle;
          b.ribbon_3.rotation.z = -0.3 * settle;
        }
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const dur = Math.max(1e-4, cfg.durationSec);
        const u = THREE.MathUtils.clamp(timeSec / dur, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.66) * Math.PI);

        const liftY = useVerticalArc ? cfg.recoilLiftY * impulse : 0;
        b.body_lift.position.set(-0.014 * sign * impulse, rest.body_lift.y + liftY, -0.02 * impulse);
        b.body_lift.rotation.set(
          cfg.recoilPitchRad * impulse,
          cfg.recoilYawRad * sign * impulse,
          cfg.recoilRollRad * sign * impulse
        );

        const [kx, ky, kz] = cfg.skewScale;
        b.lantern_squash.scale.set(
          THREE.MathUtils.lerp(1, kx, impulse),
          THREE.MathUtils.lerp(1, ky, impulse),
          THREE.MathUtils.lerp(1, kz, impulse)
        );
        this.syncCapsToAccordion();

        const kickL = sign > 0 ? impulse * 0.028 : 0;
        const kickR = sign < 0 ? impulse * 0.028 : 0;
        this.solveLegToFootTarget(
          'L',
          new THREE.Vector3(restFootLX, kickL, restFootZ + (kickL > 0 ? 0.018 * impulse : -0.01 * impulse)),
          kickL > 0 ? -0.2 * impulse : 0
        );
        this.solveLegToFootTarget(
          'R',
          new THREE.Vector3(restFootRX, kickR, restFootZ + (kickR > 0 ? 0.018 * impulse : -0.01 * impulse)),
          kickR > 0 ? -0.2 * impulse : 0
        );

        b.hang_ring.rotation.x = cfg.ringSnapFwdRad * impulse;
        // Outward recoil whip (-Z flare, never swinging inward into +X lantern wall)
        const whip = Math.abs(cfg.ribbonWhipRad) * impulse;
        b.ribbon_1.rotation.z = -whip * 0.95;
        b.ribbon_2.rotation.z = -whip * 0.65;
        b.ribbon_3.rotation.z = -whip * 0.85;
        b.ribbon_1.rotation.y = 0.14 * impulse;
        b.ribbon_2.rotation.y = 0.18 * impulse;
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec) *
          cfg.initialSquashAmp;

        b.body_lift.position.y = rest.body_lift.y - spring * 0.15;
        b.body_lift.rotation.x = spring * 0.32;
        b.lantern_squash.scale.set(1 + spring * 0.88, 1 - spring * 1.12, 1 + spring * 0.84);
        this.syncCapsToAccordion();

        this.solveLegToFootTarget('L', new THREE.Vector3(restFootLX, 0, restFootZ));
        this.solveLegToFootTarget('R', new THREE.Vector3(restFootRX, 0, restFootZ));

        b.hang_ring.rotation.x = spring * 1.3;
        const env = Math.exp(-cfg.dampingDecay * timeSec) * cfg.initialSquashAmp;
        const osc = 0.5 + 0.5 * Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec);
        b.ribbon_1.rotation.z = -(0.6 + 1.4 * osc) * env;
        b.ribbon_2.rotation.z = -(0.4 + 1.1 * osc) * env;
        b.ribbon_3.rotation.z = -(0.5 + 1.3 * osc) * env;
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const dur = Math.max(1e-4, cfg.durationSec);
        const u = THREE.MathUtils.clamp(timeSec / dur, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.5);

        b.body_lift.position.y = rest.body_lift.y + cfg.collapseDropY * ease;
        b.body_lift.rotation.x = 0.1 * ease;
        b.body_lift.rotation.z = 0.055 * sign * ease;

        const [fx, fy, fz] = cfg.flatScale;
        b.lantern_squash.scale.set(
          THREE.MathUtils.lerp(1, fx, ease),
          THREE.MathUtils.lerp(1, fy, ease),
          THREE.MathUtils.lerp(1, fz, ease)
        );
        this.syncCapsToAccordion();

        this.solveLegToFootTarget(
          'L',
          new THREE.Vector3(restFootLX - cfg.footSplayX * ease, 0, restFootZ + 0.02 * ease),
          0,
          -cfg.footSplayYawRad * ease
        );
        this.solveLegToFootTarget(
          'R',
          new THREE.Vector3(restFootRX + cfg.footSplayX * ease, 0, restFootZ + 0.02 * ease),
          0,
          cfg.footSplayYawRad * ease
        );

        // Clamp hang_ring forward flop <= 0.76 rad to prevent ring root clipping into top_cap
        b.hang_ring.rotation.x = THREE.MathUtils.clamp(cfg.ringFlopRad * ease, -0.76, 0.76);
        const drape = -Math.abs(cfg.ribbonDrapeRad) * ease;
        b.ribbon_1.rotation.z = drape * 0.95;
        b.ribbon_2.rotation.z = drape * 0.55;
        b.ribbon_3.rotation.z = drape * 0.35;
        break;
      }
    }

    this.clampRibbonOutwardClearance();
  }

  public getSocketWorldPosition(socket: LanternSpiritSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): RigBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    const matSet = new Set<THREE.Material>();

    this.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        bones += 1;
      }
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
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    this.ownedGeometries.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createLanternSpiritRig(customSpec?: DeepPartial<LanternSpiritAssetSpec>): LanternSpiritRig {
  return new LanternSpiritRig(customSpec);
}
