import * as THREE from 'three';
import assetSpecJson from './asset.json';

export const ACTOR_ADAPTER_ABI = 'ripple.actor/v1' as const;

export type LeafTanukiPawnPhase =
  | 'idle'
  | 'charge'
  | 'rest'
  | 'walk'
  | 'attack'
  | 'dodge'
  | 'guard'
  | 'hurt'
  | 'dead'
  | 'windup'
  | 'active'
  | 'recover';

export interface LeafTanukiAdapterPawn {
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: LeafTanukiPawnPhase | string;
  progress?: number;
  phaseT?: number;
  phaseDuration?: number;
  speed?: number;
  hitFlash?: number;
  variant?: number;
}

export interface LeafTanukiAdapterGameState {
  elapsed?: number;
  tick?: number;
  cue?: { progress?: number } | null;
}

export interface ActorAdapter {
  readonly world: THREE.Group;
  update(state: LeafTanukiAdapterGameState, pawn: LeafTanukiAdapterPawn): void;
  dispose(): void;
}

export interface AuthoredActor {
  readonly schema: typeof ACTOR_ADAPTER_ABI;
  readonly look: string;
  readonly originalSource: string;
  readonly rights: string;
  readonly create: (entityId: string) => ActorAdapter;
}

export type LeafTanukiClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export type LeafTanukiClipInput = LeafTanukiClipName | 'telegraph';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type LeafTanukiSocketName =
  | 'ground'
  | 'pawFL'
  | 'pawFR'
  | 'pawHL'
  | 'pawHR'
  | 'snoutTip'
  | 'chestHit'
  | 'centerMass'
  | 'headTop'
  | 'tailTip'
  | 'tailLeafEmblem';

export type LeafTanukiBoneName =
  | 'root_ground'
  | 'body_lift'
  | 'torso'
  | 'neck_head'
  | 'face_mask'
  | 'ear_l'
  | 'ear_r'
  | 'tail_base'
  | 'tail_mid'
  | 'tail_plume'
  | 'tail_leaf_emblem'
  | 'front_leg_l'
  | 'front_leg_r'
  | 'hind_leg_l'
  | 'hind_leg_r';

export type DeepPartial<T> = T extends ReadonlyArray<unknown>
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export interface LeafTanukiAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  taskNumber: string;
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
    bodyLiftY: number;
    torsoRadiusX: number;
    torsoRadiusY: number;
    torsoRadiusZ: number;
    headWidthX: number;
    headHeightY: number;
    headDepthZ: number;
    earHeight: number;
    tailPlumeRadius: number;
    mapleLeafRadius: number;
    legRadius: number;
    paperEdgeThickness: number;
  };
  bones: Array<{
    name: LeafTanukiBoneName;
    parent: LeafTanukiBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    LeafTanukiSocketName,
    {
      bone: LeafTanukiBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathAmp: number;
      tailWagRad: number;
      headNodRad: number;
      earFlickRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      bounceHeight: number;
      legSwingRad: number;
      bodyPitchRad: number;
      tailBounceRad: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      hopHeight: number;
      bankRollRad: number;
      tailWhipRad: number;
      stepLiftY: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      crouchDropY: number;
      windupYawRad: number;
      tailCoilRad: number;
      headTuckRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      spinHopHeight: number;
      spinRevolutions: number;
      tailSweepPitchRad: number;
      spinEndPhase: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilPitchRad: number;
      recoilYawRad: number;
      recoilLiftY: number;
      tailFlinchRad: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      shakeAmpRad: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      collapseDropY: number;
      flatScale: [number, number, number];
      tailDroopPitchRad: number;
      legSplayRollRad: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn or spin direction sign (+1 left/CCW, -1 right/CW). Never mutates world position. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical hop arc on local body_lift bone (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Game-controlled warm-orange telegraph rim weight in [0, 1]. Default 0. */
  telegraph?: number;
  /** Game-controlled hit flash mix in [0, 1]. Default 0. */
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

const DEFAULT_SPEC = assetSpecJson as unknown as LeafTanukiAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function normalizeClipName(clip: LeafTanukiClipInput): LeafTanukiClipName {
  return clip === 'telegraph' ? 'charge' : clip;
}

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: { roughness: number; isCutEdge: boolean }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
    side: THREE.DoubleSide,
    roughness: opts.roughness,
    metalness: 0.02
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;

    shader.fragmentShader =
      `uniform float uTelegraph;\nuniform float uHitFlash;\nuniform vec3 uTelegraphColor;\nuniform vec3 uHitFlashColor;\n` +
      shader.fragmentShader;

    const cutEdgeGuard = opts.isCutEdge
      ? `outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.82);`
      : ``;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      ${cutEdgeGuard}
      if (uTelegraph > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 1.85);
        float tW = clamp(uTelegraph, 0.0, 1.0);
        outgoingLight += uTelegraphColor * (rim * 1.42 + 0.12) * tW;
      }
      if (uHitFlash > 0.001) {
        float hW = clamp(uHitFlash, 0.0, 1.0);
        float facetLuma = clamp(dot(outgoingLight, vec3(0.299, 0.587, 0.114)), 0.0, 1.2);
        float facetShade = mix(0.70, 1.06, clamp(facetLuma * 1.45, 0.0, 1.0));
        vec3 sculptedFlash = mix(outgoingLight * 1.18, uHitFlashColor * facetShade, 0.74);
        outgoingLight = mix(outgoingLight, sculptedFlash, hW);
      }
      #include <opaque_fragment>
      `
    );
  };
  return mat;
}

function sanitizeNonIndexedGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const posAttr = src.getAttribute('position');
  const colAttr = src.getAttribute('color');
  const groups = src.groups.length > 0 ? src.groups : [{ start: 0, count: posAttr.count, materialIndex: 0 }];

  const outPos: number[] = [];
  const outCol: number[] = [];
  const outGroups: Array<{ start: number; count: number; materialIndex: number }> = [];

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cr = new THREE.Vector3();

  for (const grp of groups) {
    const startVert = outPos.length / 3;
    for (let i = grp.start; i + 2 < grp.start + grp.count; i += 3) {
      vA.fromBufferAttribute(posAttr, i);
      vB.fromBufferAttribute(posAttr, i + 1);
      vC.fromBufferAttribute(posAttr, i + 2);
      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      if (cr.crossVectors(e1, e2).length() <= 1e-8) continue;

      outPos.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
      if (colAttr) {
        for (let k = 0; k < 3; k++) {
          outCol.push(colAttr.getX(i + k), colAttr.getY(i + k), colAttr.getZ(i + k));
        }
      }
    }
    const countVert = outPos.length / 3 - startVert;
    if (countVert > 0) {
      outGroups.push({ start: startVert, count: countVert, materialIndex: grp.materialIndex ?? 0 });
    }
  }

  src.dispose();
  const clean = new THREE.BufferGeometry();
  clean.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (outCol.length > 0) clean.setAttribute('color', new THREE.Float32BufferAttribute(outCol, 3));
  for (const g of outGroups) clean.addGroup(g.start, g.count, g.materialIndex);
  clean.computeVertexNormals();
  return clean;
}

function packTwoGroupGeometry(
  positions: number[],
  colors: number[],
  surfaceIndices: number[],
  edgeIndices: number[]
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex([...surfaceIndices, ...edgeIndices]);
  if (surfaceIndices.length > 0) geom.addGroup(0, surfaceIndices.length, 0);
  if (edgeIndices.length > 0) geom.addGroup(surfaceIndices.length, edgeIndices.length, 1);
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom;
  if (nonIndexed !== geom) geom.dispose();
  return sanitizeNonIndexedGeometry(nonIndexed);
}

function buildCardstockCutout(
  outlinePts: Array<[number, number]>,
  thickness: number,
  faceColorFn: ((pos: THREE.Vector3) => THREE.Color) | THREE.Color,
  edgeColorHex: string
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  outlinePts.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  const extruded = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: thickness,
    bevelEnabled: false
  });
  extruded.translate(0, 0, -thickness * 0.5);

  const edgeCol = new THREE.Color(edgeColorHex);
  const posAttr = extruded.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);
  const isEdge = new Uint8Array(posAttr.count);

  for (const grp of extruded.groups) {
    if (grp.materialIndex === 1) {
      for (let i = grp.start; i < grp.start + grp.count; i++) {
        const vi = extruded.index ? extruded.index.getX(i) : i;
        isEdge[vi] = 1;
      }
    }
  }
  const v = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const c = isEdge[i]
      ? edgeCol
      : typeof faceColorFn === 'function'
        ? faceColorFn(v)
        : faceColorFn;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  extruded.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const nonIdx = extruded.index ? extruded.toNonIndexed() : extruded;
  if (nonIdx !== extruded) extruded.dispose();
  return sanitizeNonIndexedGeometry(nonIdx);
}

function buildTanukiTorsoGeometry(spec: LeafTanukiAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const { torsoRadiusX: rx, torsoRadiusY: ry, torsoRadiusZ: rz } = spec.proportions;

  const colTop = new THREE.Color(p.furTanTop);
  const colMid = new THREE.Color(p.furTanMid);
  const colShadow = new THREE.Color(p.furTanShadow);
  const colBelly = new THREE.Color(p.bellyCreamTan);

  const segs = 10;
  const stations = [
    { z: -rz, sx: 0.01, sy: 0.01, yOff: 0.03 },
    { z: -rz * 0.78, sx: 0.78, sy: 0.80, yOff: 0.024 },
    { z: -rz * 0.30, sx: 1.04, sy: 1.02, yOff: 0.008 },
    { z: rz * 0.26, sx: 1.0, sy: 0.96, yOff: -0.006 },
    { z: rz * 0.76, sx: 0.82, sy: 0.82, yOff: 0.004 },
    { z: rz, sx: 0.01, sy: 0.01, yOff: 0.018 }
  ];

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];

  const addV = (x: number, y: number, z: number, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const grid: number[][] = [];
  for (let r = 0; r < stations.length; r++) {
    const st = stations[r];
    const row: number[] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const x = Math.sin(a) * rx * st.sx;
      const y = Math.cos(a) * ry * st.sy + st.yOff;
      let c = colMid;
      if (Math.cos(a) > 0.35) c = colTop;
      else if (Math.cos(a) < -0.38 && Math.abs(Math.sin(a)) < 0.75) c = colBelly;
      else if (Math.cos(a) < -0.2) c = colShadow;
      row.push(addV(x, y, st.z, c));
    }
    grid.push(row);
  }

  for (let r = 0; r < stations.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      const a = grid[r][s];
      const b = grid[r][sn];
      const c = grid[r + 1][sn];
      const d = grid[r + 1][s];
      if (r === 0) surfaceIndices.push(a, c, d);
      else if (r === stations.length - 2) surfaceIndices.push(a, b, d);
      else surfaceIndices.push(a, b, c, a, c, d);
    }
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

function buildTanukiHeadShellGeometry(spec: LeafTanukiAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const hw = spec.proportions.headWidthX * 0.5;
  const hh = spec.proportions.headHeightY * 0.5;
  const hd = spec.proportions.headDepthZ * 0.5;

  const colTan = new THREE.Color(p.furTanTop);
  const colTanShade = new THREE.Color(p.furTanMid);
  const colRusset = new THREE.Color(p.headRussetCrown);
  const colChin = new THREE.Color(p.bellyCreamTan);

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];

  const addV = (x: number, y: number, z: number, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const profile8: Array<[number, number]> = [
    [0.0, 1.0],
    [0.66, 0.78],
    [1.06, -0.08],
    [0.70, -0.74],
    [0.0, -0.92],
    [-0.70, -0.74],
    [-1.06, -0.08],
    [-0.66, 0.78]
  ];

  const zSlices = [
    { z: -hd * 0.96, sx: 0.02, sy: 0.02, yShift: 0.01 },
    { z: -hd * 0.62, sx: 0.78, sy: 0.84, yShift: 0.012 },
    { z: -hd * 0.04, sx: 1.0, sy: 1.0, yShift: 0.004 },
    { z: hd * 0.54, sx: 0.95, sy: 0.88, yShift: -0.008 },
    { z: hd * 0.88, sx: 0.46, sy: 0.46, yShift: -0.020 },
    { z: hd * 0.93, sx: 0.02, sy: 0.02, yShift: -0.024 }
  ];

  const grid: number[][] = [];
  for (let r = 0; r < zSlices.length; r++) {
    const sl = zSlices[r];
    const row: number[] = [];
    for (let s = 0; s < 8; s++) {
      const [px, py] = profile8[s];
      const x = px * hw * sl.sx;
      const y = py * hh * sl.sy + sl.yShift;
      let c = colTan;
      if (s === 0 && r >= 1 && r <= 4) c = colRusset;
      else if (s === 4) c = colChin;
      else if (s === 3 || s === 5 || r <= 1) c = colTanShade;
      row.push(addV(x, y, sl.z, c));
    }
    grid.push(row);
  }

  for (let r = 0; r < zSlices.length - 1; r++) {
    for (let s = 0; s < 8; s++) {
      const sn = (s + 1) % 8;
      const a = grid[r][s];
      const b = grid[r][sn];
      const c = grid[r + 1][sn];
      const d = grid[r + 1][s];
      if (r === 0) surfaceIndices.push(a, d, c);
      else if (r === zSlices.length - 2) surfaceIndices.push(a, d, b);
      else surfaceIndices.push(a, d, c, a, c, b);
    }
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

/**
 * Builds the snugly wrapped tanuki face assembly (cream brow arch, dark espresso bandit mask,
 * happy upward crescent eyes, plump tan muzzle, and dark button nose) with spherical X+Y wrap
 * so cheek tips sit 100% flush on the side profile with ZERO floating paper edges!
 */
function buildTanukiFaceMaskAssembly(spec: LeafTanukiAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const mergeCutout = (geom: THREE.BufferGeometry) => {
    const pos = geom.getAttribute('position');
    const col = geom.getAttribute('color');
    const groups = geom.groups.length > 0 ? geom.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
    for (const grp of groups) {
      const dst = grp.materialIndex === 1 ? edgeIndices : surfaceIndices;
      for (let i = grp.start; i < grp.start + grp.count; i++) {
        const idx = positions.length / 3;
        positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        colors.push(col.getX(i), col.getY(i), col.getZ(i));
        dst.push(idx);
      }
    }
    geom.dispose();
  };

  const bendWrapFace = (geom: THREE.BufferGeometry, bendX: number, bendY: number, pitchX = -0.10, zOffset = 0) => {
    const pos = geom.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, pos.getZ(i) - bendX * x * x - bendY * y * y);
    }
    geom.rotateX(pitchX);
    geom.translate(0, 0, zOffset);
    geom.computeVertexNormals();
    return geom;
  };

  // 1. Cream-buff brow arch & cheek-ruff plate wrapped tightly onto cheek contour
  const browPts: Array<[number, number]> = [
    [0.0, 0.020],
    [0.058, 0.064],
    [0.124, 0.056],
    [0.186, -0.010],
    [0.132, -0.050],
    [0.048, -0.036],
    [0.0, -0.020],
    [-0.048, -0.036],
    [-0.132, -0.050],
    [-0.186, -0.010],
    [-0.124, 0.056],
    [-0.058, 0.064]
  ];
  mergeCutout(
    bendWrapFace(
      buildCardstockCutout(browPts, 0.006, new THREE.Color(p.browCream), p.paperWhiteEdge),
      2.05,
      1.1,
      -0.11,
      0.002
    )
  );

  // 2. Dark espresso raccoon bandit mask plate nestled cleanly below cream brow arch
  const maskPts: Array<[number, number]> = [
    [0.0, 0.004],
    [0.056, 0.038],
    [0.118, 0.030],
    [0.164, -0.016],
    [0.124, -0.064],
    [0.050, -0.058],
    [0.0, -0.034],
    [-0.050, -0.058],
    [-0.124, -0.064],
    [-0.164, -0.016],
    [-0.118, 0.030],
    [-0.056, 0.038]
  ];
  const maskCol = new THREE.Color(p.maskEspresso);
  const maskDeep = new THREE.Color(p.maskDeep);
  mergeCutout(
    bendWrapFace(
      buildCardstockCutout(maskPts, 0.006, (v) => (v.y < -0.02 ? maskDeep : maskCol), p.paperWhiteEdge),
      2.05,
      1.1,
      -0.11,
      0.008
    )
  );

  // 3. Cheerful upward-arched squinting crescent eyes (◠ ◠) proud of bandit mask
  const crescentPts: Array<[number, number]> = [
    [-0.028, -0.008],
    [-0.024, 0.009],
    [-0.011, 0.021],
    [0.0, 0.024],
    [0.011, 0.021],
    [0.024, 0.009],
    [0.028, -0.008],
    [0.017, -0.011],
    [0.009, 0.005],
    [0.0, 0.010],
    [-0.009, 0.005],
    [-0.017, -0.011]
  ];
  const eyeCol = new THREE.Color(p.eyeCrescentCream);
  for (const sgn of [-1, 1] as const) {
    const ex = sgn * 0.076;
    const ey = -0.010;
    const ez = 0.015 - 2.05 * ex * ex;
    const eyeGeom = buildCardstockCutout(crescentPts, 0.004, eyeCol, p.paperWhiteEdge);
    eyeGeom.rotateY(sgn * 0.36);
    eyeGeom.rotateZ(-sgn * 0.05);
    eyeGeom.rotateX(-0.12);
    eyeGeom.translate(ex, ey, ez);
    mergeCutout(eyeGeom);
  }

  // 4. Plump rounded warm-tan 3D muzzle nestled between mask cheeks + dark chocolate button nose
  const muzzleGeom = new THREE.IcosahedronGeometry(0.044, 1);
  muzzleGeom.scale(1.38, 0.84, 0.94);
  muzzleGeom.translate(0, -0.038, 0.018);
  const mNonIdx = muzzleGeom.index ? muzzleGeom.toNonIndexed() : muzzleGeom;
  if (mNonIdx !== muzzleGeom) muzzleGeom.dispose();
  const mPos = mNonIdx.getAttribute('position');
  const mCols = new Float32Array(mPos.count * 3);
  const cMuz = new THREE.Color(p.muzzleTan);
  for (let i = 0; i < mPos.count; i++) {
    mCols[i * 3] = cMuz.r;
    mCols[i * 3 + 1] = cMuz.g;
    mCols[i * 3 + 2] = cMuz.b;
  }
  mNonIdx.setAttribute('color', new THREE.BufferAttribute(mCols, 3));
  mergeCutout(sanitizeNonIndexedGeometry(mNonIdx));

  const nosePts: Array<[number, number]> = [
    [-0.016, 0.009],
    [0.016, 0.009],
    [0.011, -0.006],
    [0.0, -0.013],
    [-0.011, -0.006]
  ];
  const noseGeom = buildCardstockCutout(nosePts, 0.007, new THREE.Color(p.noseDark), p.muzzleTan);
  noseGeom.rotateX(-0.14);
  noseGeom.translate(0, -0.026, 0.056);
  mergeCutout(noseGeom);

  return packTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function buildTanukiEarGeometry(sideSign: -1 | 1, spec: LeafTanukiAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const h = spec.proportions.earHeight;
  const w = h * 0.88;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const mergePart = (geom: THREE.BufferGeometry) => {
    const pos = geom.getAttribute('position');
    const col = geom.getAttribute('color');
    const groups = geom.groups.length > 0 ? geom.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
    for (const grp of groups) {
      const dst = grp.materialIndex === 1 ? edgeIndices : surfaceIndices;
      for (let i = grp.start; i < grp.start + grp.count; i++) {
        const idx = positions.length / 3;
        positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        colors.push(col.getX(i), col.getY(i), col.getZ(i));
        dst.push(idx);
      }
    }
    geom.dispose();
  };

  const outerPts: Array<[number, number]> = [
    [-w * 0.48, -0.012],
    [-w * 0.36, h * 0.56],
    [sideSign * w * 0.08, h],
    [w * 0.44, h * 0.52],
    [w * 0.48, -0.012]
  ];
  const backEar = buildCardstockCutout(outerPts, 0.009, new THREE.Color(p.earOuterRusset), p.paperWhiteEdge);
  backEar.translate(0, 0, -0.005);
  mergePart(backEar);

  const creamPts: Array<[number, number]> = [
    [-w * 0.40, -0.008],
    [-w * 0.30, h * 0.50],
    [sideSign * w * 0.07, h * 0.88],
    [w * 0.36, h * 0.46],
    [w * 0.40, -0.008]
  ];
  const creamEar = buildCardstockCutout(creamPts, 0.005, new THREE.Color(p.earFrameCream), p.paperWhiteEdge);
  creamEar.translate(0, 0, 0.003);
  mergePart(creamEar);

  const innerPts: Array<[number, number]> = [
    [-w * 0.23, 0.002],
    [-w * 0.16, h * 0.40],
    [sideSign * w * 0.06, h * 0.68],
    [w * 0.20, h * 0.36],
    [w * 0.23, 0.002]
  ];
  const innerEar = buildCardstockCutout(innerPts, 0.004, new THREE.Color(p.earInnerDark), p.earFrameCream);
  innerEar.translate(0, 0, 0.007);
  mergePart(innerEar);

  return packTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function buildTanukiLegGeometry(
  legDropY: number,
  isHind: boolean,
  spec: LeafTanukiAssetSpec
): THREE.BufferGeometry {
  const p = spec.palette;
  const r = spec.proportions.legRadius;
  const colHaunch = new THREE.Color(p.furTanMid);
  const colLimb = new THREE.Color(p.limbEspresso);
  const colSole = new THREE.Color(p.limbSoleDark);

  const segs = 7;
  const stations = [
    { y: 0.028, rx: r * (isHind ? 1.24 : 0.98), rz: r * (isHind ? 1.26 : 0.98), zOff: 0.0, col: isHind ? colHaunch : colLimb },
    { y: -legDropY * 0.42, rx: r * (isHind ? 1.08 : 0.95), rz: r * 1.02, zOff: isHind ? -0.006 : 0.004, col: colLimb },
    { y: -legDropY * 0.84, rx: r * 0.96, rz: r * 1.14, zOff: 0.014, col: colLimb },
    { y: -legDropY, rx: r * 0.90, rz: r * 1.10, zOff: 0.016, col: colSole }
  ];

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];

  const addV = (x: number, y: number, z: number, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const rings: number[][] = [];
  for (const st of stations) {
    const row: number[] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const pawBias = Math.cos(a) > 0 ? 1.12 : 0.88;
      row.push(addV(Math.sin(a) * st.rx, st.y, Math.cos(a) * st.rz * pawBias + st.zOff, st.col));
    }
    rings.push(row);
  }

  const cTop = addV(0, stations[0].y + 0.008, 0, isHind ? colHaunch : colLimb);
  for (let s = 0; s < segs; s++) {
    surfaceIndices.push(cTop, rings[0][s], rings[0][(s + 1) % segs]);
  }
  for (let k = 0; k < rings.length - 1; k++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      surfaceIndices.push(
        rings[k][s], rings[k + 1][s], rings[k + 1][sn],
        rings[k][s], rings[k + 1][sn], rings[k][sn]
      );
    }
  }
  const last = rings.length - 1;
  const cBot = addV(0, -legDropY, 0.016, colSole);
  for (let s = 0; s < segs; s++) {
    surfaceIndices.push(cBot, rings[last][(s + 1) % segs], rings[last][s]);
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

function buildTailCupGeometry(
  rBottom: number,
  rTop: number,
  height: number,
  zTilt: number,
  zigzagAmp: number,
  colMain: THREE.Color,
  colShade: THREE.Color
): THREE.BufferGeometry {
  const segs = 10;
  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];

  const addV = (x: number, y: number, z: number, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const botRing: number[] = [];
  const topRing: number[] = [];
  for (let s = 0; s < segs; s++) {
    const a = (s / segs) * Math.PI * 2;
    const zig = (s % 2 === 0 ? 1 : -1) * zigzagAmp;
    botRing.push(addV(Math.sin(a) * rBottom, 0, Math.cos(a) * rBottom, colShade));
    topRing.push(
      addV(
        Math.sin(a) * rTop,
        height + zig,
        Math.cos(a) * rTop + zTilt,
        s % 2 === 0 ? colMain : colMain.clone().lerp(colShade, 0.22)
      )
    );
  }

  const cBot = addV(0, -0.008, 0, colShade);
  const cTop = addV(0, height * 0.94, zTilt, colMain);
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    surfaceIndices.push(cBot, botRing[sn], botRing[s]);
    surfaceIndices.push(botRing[s], botRing[sn], topRing[sn], botRing[s], topRing[sn], topRing[s]);
    surfaceIndices.push(cTop, topRing[s], topRing[sn]);
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

/**
 * Evaluates a point on the sculpted serrated autumn-foliage tail plume (tail_plume space),
 * incorporating 4 distinct jagged leaf-bush notches in the upper crown and a visible zigzag
 * warm-tan lower band (#CB8958) matching crop_03_leaf_tanuki.png!
 */
function evalTailPlumePoint(yaw: number, v: number, R: number): THREE.Vector3 {
  const theta = v * Math.PI;
  const sinT = Math.sin(theta);
  const cosT = -Math.cos(theta);

  // Sawtooth foliage crown peaks in upper hemisphere (clean 3D notches, zero intersecting card slivers!)
  const saw = Math.sin(yaw * 4.0 - 0.45) + 0.35 * Math.sin(yaw * 8.0);
  const crownWeight = v > 0.42 ? Math.sin(((v - 0.42) / 0.58) * Math.PI) : 0;
  const radMod = 1.0 + 0.11 * saw * crownWeight;
  const yNotch = 0.018 * saw * crownWeight;

  const rx = R * 1.06 * sinT * radMod;
  const rz = R * 0.92 * sinT * radMod;
  const y = R * 0.10 + R * 1.02 * cosT + yNotch;
  return new THREE.Vector3(Math.sin(yaw) * rx, y, Math.cos(yaw) * rz);
}

function buildSerratedMapleTailPlumeGeometry(spec: LeafTanukiAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const R = spec.proportions.tailPlumeRadius;
  const colRedBright = new THREE.Color(p.tailMapleRedBright);
  const colRedMid = new THREE.Color(p.tailMapleRedMid);
  const colRedShade = new THREE.Color(p.tailMapleRedShade);
  const colCollarTan = new THREE.Color(p.tailCollarTan);
  const colBaseDark = new THREE.Color(p.tailBaseDark);

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];

  const addV = (pt: THREE.Vector3, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(pt.x, pt.y, pt.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const segs = 12;
  const rings = 7;
  const grid: number[][] = [];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const row: number[] = [];
    for (let s = 0; s < segs; s++) {
      const yaw = (s / segs) * Math.PI * 2;
      const pt = evalTailPlumePoint(yaw, v, R);

      // Zigzag V-band transition: dark base -> warm caramel-tan band (rising higher on left/side flanks!) -> maple red crown
      const zigWave = (s % 2 === 0 ? 0.06 : -0.05) + 0.07 * Math.max(0, -Math.sin(yaw));
      let c: THREE.Color;
      if (v < 0.17) {
        c = colBaseDark;
      } else if (v < 0.36 + zigWave) {
        c = colCollarTan;
      } else {
        const hNorm = THREE.MathUtils.clamp((v - 0.35) / 0.65, 0, 1);
        c = colRedShade.clone().lerp(colRedMid, THREE.MathUtils.clamp(hNorm * 1.4, 0, 1));
        if (hNorm > 0.5) c.lerp(colRedBright, (hNorm - 0.5) * 1.45);
      }
      row.push(addV(pt, c));
    }
    grid.push(row);
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      const a = grid[r][s];
      const b = grid[r][sn];
      const c = grid[r + 1][sn];
      const d = grid[r + 1][s];
      if (r === 0) surfaceIndices.push(a, c, d);
      else if (r === rings - 1) surfaceIndices.push(a, b, d);
      else surfaceIndices.push(a, b, c, a, c, d);
    }
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

/**
 * Builds the 5-lobed golden-orange autumn maple leaf cutout emblem curved to match 1/(2*R)
 * so its entire perimeter hugs the spherical red tail surface with ZERO floating air gap!
 */
function buildFiveLobedMapleLeafEmblem(
  radius: number,
  tailRadius: number,
  thickness: number,
  colBright: THREE.Color,
  colWarm: THREE.Color,
  edgeHex: string
): THREE.BufferGeometry {
  const r = radius;
  const pts: Array<[number, number]> = [
    [-0.010, -0.78 * r],
    [-0.010, -0.46 * r],
    [-0.50 * r, -0.60 * r],
    [-0.36 * r, -0.22 * r],
    [-0.96 * r, 0.06 * r],
    [-0.44 * r, 0.24 * r],
    [-0.58 * r, 0.68 * r],
    [-0.24 * r, 0.56 * r],
    [0.0, 1.02 * r],
    [0.24 * r, 0.56 * r],
    [0.58 * r, 0.68 * r],
    [0.44 * r, 0.24 * r],
    [0.96 * r, 0.06 * r],
    [0.36 * r, -0.22 * r],
    [0.50 * r, -0.60 * r],
    [0.010, -0.46 * r],
    [0.010, -0.78 * r]
  ];

  const geom = buildCardstockCutout(
    pts,
    thickness,
    (v) => (v.y > 0 ? colBright : colWarm),
    edgeHex
  );
  const curvature = 1.0 / (2.35 * tailRadius);
  const pos = geom.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, pos.getZ(i) - curvature * (x * x + y * y));
  }
  geom.computeVertexNormals();
  return geom;
}

export class LeafTanukiRig {
  public readonly spec: LeafTanukiAssetSpec;
  public readonly entityId: string;
  public readonly root: THREE.Group;
  public readonly bones: Record<LeafTanukiBoneName, THREE.Bone>;
  public readonly sockets: Record<LeafTanukiSocketName, THREE.Object3D>;
  public readonly foeAnchors: Record<'strike' | 'weak' | 'head' | 'ground', THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly skinnedMesh: THREE.SkinnedMesh;
  public readonly skeleton: THREE.Skeleton;

  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap: Record<LeafTanukiBoneName, number>;
  private readonly restBonePositions: Record<LeafTanukiBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;

  private activeClip: LeafTanukiClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: DeepPartial<LeafTanukiAssetSpec>, entityId = 'leaf-tanuki') {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as LeafTanukiAssetSpec)
      : DEFAULT_SPEC;
    this.entityId = entityId;

    this.root = new THREE.Group();
    this.root.name = this.entityId;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { roughness: 0.90, isCutEdge: false });
    this.surfaceMaterial.name = 'leaf_tanuki_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { roughness: 0.92, isCutEdge: true });
    this.cutEdgeMaterial.name = 'leaf_tanuki_paper_cut_edge';

    const boneMap = {} as Record<LeafTanukiBoneName, THREE.Bone>;
    const restMap = {} as Record<LeafTanukiBoneName, THREE.Vector3>;
    const idxMap = {} as Record<LeafTanukiBoneName, number>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;
      idxMap[bName] = this.boneList.length;
      this.boneList.push(bone);

      if (bDef.parent) {
        boneMap[bDef.parent].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;
    this.boneIndexMap = idxMap;

    const socketMap = {} as Record<LeafTanukiSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as LeafTanukiSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    const mountFoeAnchor = (
      key: 'strike' | 'weak' | 'head' | 'ground',
      parent: THREE.Bone,
      off: [number, number, number]
    ) => {
      const obj = new THREE.Object3D();
      obj.name = `moss.foe.${this.entityId}.${key}`;
      obj.position.set(off[0], off[1], off[2]);
      parent.add(obj);
      return obj;
    };
    this.foeAnchors = {
      strike: mountFoeAnchor('strike', this.bones.tail_plume, this.spec.sockets.tailTip.offset),
      weak: mountFoeAnchor('weak', this.bones.torso, this.spec.sockets.centerMass.offset),
      head: mountFoeAnchor('head', this.bones.neck_head, this.spec.sockets.headTop.offset),
      ground: mountFoeAnchor('ground', this.bones.root_ground, [0, 0, 0])
    };

    const { skinnedMesh, skeleton } = this.buildMergedSkinnedPapercraft();
    this.skinnedMesh = skinnedMesh;
    this.skeleton = skeleton;

    this.sampleClip('idle', 0);
  }

  private buildMergedSkinnedPapercraft(): { skinnedMesh: THREE.SkinnedMesh; skeleton: THREE.Skeleton } {
    const p = this.spec.palette;
    const prop = this.spec.proportions;

    this.resetBonesToRest();
    this.bones.root_ground.rotation.y = 0;
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.scale.set(1, 1, 1);
    this.root.updateMatrixWorld(true);

    const surfPos: number[] = [];
    const surfCol: number[] = [];
    const surfSkinIdx: number[] = [];
    const surfSkinWgt: number[] = [];

    const edgePos: number[] = [];
    const edgeCol: number[] = [];
    const edgeSkinIdx: number[] = [];
    const edgeSkinWgt: number[] = [];

    const tmpV = new THREE.Vector3();
    const partToRoot = new THREE.Matrix4();

    const appendBoundPart = (
      geom: THREE.BufferGeometry,
      boneName: LeafTanukiBoneName,
      localMatrix?: THREE.Matrix4
    ) => {
      const bone = this.bones[boneName];
      const boneIdx = this.boneIndexMap[boneName];
      partToRoot.copy(bone.matrixWorld);
      if (localMatrix) partToRoot.multiply(localMatrix);

      const posAttr = geom.getAttribute('position');
      const colAttr = geom.getAttribute('color');
      const groups = geom.groups.length > 0 ? geom.groups : [{ start: 0, count: posAttr.count, materialIndex: 0 }];

      for (const grp of groups) {
        const isEdge = grp.materialIndex === 1;
        const dstPos = isEdge ? edgePos : surfPos;
        const dstCol = isEdge ? edgeCol : surfCol;
        const dstIdx = isEdge ? edgeSkinIdx : surfSkinIdx;
        const dstWgt = isEdge ? edgeSkinWgt : surfSkinWgt;

        for (let i = grp.start; i < grp.start + grp.count; i++) {
          tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(partToRoot);
          dstPos.push(tmpV.x, tmpV.y, tmpV.z);
          if (colAttr) {
            dstCol.push(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i));
          } else {
            dstCol.push(1, 1, 1);
          }
          dstIdx.push(boneIdx, 0, 0, 0);
          dstWgt.push(1, 0, 0, 0);
        }
      }
      geom.dispose();
    };

    appendBoundPart(buildTanukiTorsoGeometry(this.spec), 'torso');
    appendBoundPart(buildTanukiHeadShellGeometry(this.spec), 'neck_head');
    appendBoundPart(buildTanukiFaceMaskAssembly(this.spec), 'face_mask');

    const earMatL = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.06, -0.14, 0.24, 'YXZ'));
    const earMatR = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.06, 0.14, -0.24, 'YXZ'));
    appendBoundPart(buildTanukiEarGeometry(-1, this.spec), 'ear_l', earMatL);
    appendBoundPart(buildTanukiEarGeometry(1, this.spec), 'ear_r', earMatR);

    const frontDropY = this.restBonePositions.body_lift.y + this.restBonePositions.front_leg_l.y;
    const hindDropY = this.restBonePositions.body_lift.y + this.restBonePositions.hind_leg_l.y;
    appendBoundPart(buildTanukiLegGeometry(frontDropY, false, this.spec), 'front_leg_l');
    appendBoundPart(buildTanukiLegGeometry(frontDropY, false, this.spec), 'front_leg_r');
    appendBoundPart(buildTanukiLegGeometry(hindDropY, true, this.spec), 'hind_leg_l');
    appendBoundPart(buildTanukiLegGeometry(hindDropY, true, this.spec), 'hind_leg_r');

    const colTailDark = new THREE.Color(p.tailBaseDark);
    appendBoundPart(
      buildTailCupGeometry(0.062, 0.116, 0.102, -0.052, 0.012, colTailDark, new THREE.Color(p.limbSoleDark)),
      'tail_base'
    );

    const colTailTan = new THREE.Color(p.tailCollarTan);
    appendBoundPart(
      buildTailCupGeometry(0.112, 0.165, 0.108, 0.012, 0.020, colTailTan, new THREE.Color(p.furTanShadow)),
      'tail_mid'
    );

    appendBoundPart(buildSerratedMapleTailPlumeGeometry(this.spec), 'tail_plume');

    // Surface-projected 5-lobed golden maple leaf cutouts seated flush (+4mm) onto tail_plume!
    const colGold = new THREE.Color(p.mapleEmblemGold);
    const colWarm = new THREE.Color(p.mapleEmblemWarm);

    const placeLeafFlushOnPlume = (yaw: number, vNorm: number, rollZ: number, scale: number, boneTarget: LeafTanukiBoneName) => {
      const surfPt = evalTailPlumePoint(yaw, vNorm, prop.tailPlumeRadius);
      const normal = surfPt.clone().sub(new THREE.Vector3(0, prop.tailPlumeRadius * 0.10, 0)).normalize();
      const targetWorldInPlume = surfPt.clone().addScaledVector(normal, 0.014);

      const zAxis = normal.clone();
      const upRef = new THREE.Vector3(0, 1, 0);
      const xAxis = new THREE.Vector3().crossVectors(upRef, zAxis).normalize();
      const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();

      const basisMat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
      const rollMat = new THREE.Matrix4().makeRotationZ(rollZ);
      basisMat.multiply(rollMat);

      if (boneTarget === 'tail_leaf_emblem') {
        const emOrigin = this.restBonePositions.tail_leaf_emblem;
        basisMat.setPosition(
          targetWorldInPlume.x - emOrigin.x,
          targetWorldInPlume.y - emOrigin.y,
          targetWorldInPlume.z - emOrigin.z
        );
      } else {
        basisMat.setPosition(targetWorldInPlume);
      }

      appendBoundPart(
        buildFiveLobedMapleLeafEmblem(prop.mapleLeafRadius * scale, prop.tailPlumeRadius, 0.006, colGold, colWarm, p.paperWhiteEdge),
        boneTarget,
        basisMat
      );
    };

    // Front-left-facing maple leaf emblem matching crop_03_leaf_tanuki.png + rear dorsal maple emblem
    placeLeafFlushOnPlume(0.18, 0.54, 0.22, 1.0, 'tail_leaf_emblem');
    placeLeafFlushOnPlume(Math.PI - 0.15, 0.53, -0.18, 0.88, 'tail_plume');

    const totalPos = [...surfPos, ...edgePos];
    const totalCol = [...surfCol, ...edgeCol];
    const totalIdx = [...surfSkinIdx, ...edgeSkinIdx];
    const totalWgt = [...surfSkinWgt, ...edgeSkinWgt];

    const mergedGeom = new THREE.BufferGeometry();
    mergedGeom.setAttribute('position', new THREE.Float32BufferAttribute(totalPos, 3));
    mergedGeom.setAttribute('color', new THREE.Float32BufferAttribute(totalCol, 3));
    mergedGeom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(totalIdx, 4));
    mergedGeom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(totalWgt, 4));

    const surfCount = surfPos.length / 3;
    const edgeCount = edgePos.length / 3;
    if (surfCount > 0) mergedGeom.addGroup(0, surfCount, 0);
    if (edgeCount > 0) mergedGeom.addGroup(surfCount, edgeCount, 1);

    mergedGeom.computeVertexNormals();
    mergedGeom.computeBoundingSphere();

    const skinnedMesh = new THREE.SkinnedMesh(mergedGeom, [this.surfaceMaterial, this.cutEdgeMaterial]);
    skinnedMesh.name = `${this.entityId}_skinned_papercraft`;
    skinnedMesh.castShadow = true;
    skinnedMesh.receiveShadow = true;
    skinnedMesh.frustumCulled = false;

    this.root.add(skinnedMesh);
    this.root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(this.boneList);
    skinnedMesh.bind(skeleton);

    return { skinnedMesh, skeleton };
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[LeafTanukiBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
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
    this.setSurfaceFeedback({ telegraph: weight });
  }

  public setHitFlash(weight: number): void {
    this.setSurfaceFeedback({ hitFlash: weight });
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(feedback.telegraph, 0, 1);
    }
    if (feedback.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(feedback.hitFlash, 0, 1);
    }
  }

  public getActiveClip(): LeafTanukiClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: LeafTanukiClipInput = this.activeClip): number {
    return this.spec.clips[normalizeClipName(clip)].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: LeafTanukiClipInput, options?: PlayClipOptions): void {
    const norm = normalizeClipName(clip);
    this.activeClip = norm;
    this.clipTimeSec = options?.startTimeSec ?? 0;
    if (options?.turnSign !== undefined) this.turnSign = options.turnSign;
    if (options?.applyVerticalArc !== undefined) this.applyVerticalArc = options.applyVerticalArc;
    this.sampleClip(norm, this.clipTimeSec, options);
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

  private compensateGroundedLegs(dropY: number, bodyPitchRad = 0, extraPadY = 0): void {
    const b = this.bones;
    const rest = this.restBonePositions;
    for (const legName of ['front_leg_l', 'front_leg_r', 'hind_leg_l', 'hind_leg_r'] as const) {
      const pitchCompY = Math.sin(bodyPitchRad) * rest[legName].z;
      b[legName].position.y = rest[legName].y - dropY + pitchCompY + extraPadY;
      b[legName].rotation.x = -bodyPitchRad;
    }
  }

  public sampleClip(clipInput: LeafTanukiClipInput, timeSec: number, options?: PlayClipOptions): void {
    const clip = normalizeClipName(clipInput);
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const sign = options?.turnSign ?? this.turnSign;
    const useVerticalArc = options?.applyVerticalArc ?? this.applyVerticalArc;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const s = Math.sin(phase) * cfg.breathAmp;

        const dropY = s * 0.25;
        b.body_lift.position.y = rest.body_lift.y + dropY;
        b.torso.scale.set(1 - s * 0.4, 1 + s * 0.85, 1 - s * 0.35);
        this.compensateGroundedLegs(dropY, 0);

        b.neck_head.rotation.x = Math.sin(phase - 0.5) * cfg.headNodRad;
        b.neck_head.rotation.z = Math.cos(phase * 0.5) * 0.04;
        b.ear_l.rotation.z = Math.sin(phase - 0.8) * cfg.earFlickRad;
        b.ear_r.rotation.z = -Math.sin(phase - 1.0) * cfg.earFlickRad;

        const wag = Math.sin(phase - 0.35) * cfg.tailWagRad;
        b.tail_base.rotation.z = wag * 0.55;
        b.tail_mid.rotation.z = wag * 0.75;
        b.tail_plume.rotation.y = wag * 0.65;
        b.tail_plume.rotation.x = Math.cos(phase) * 0.06;
        b.tail_leaf_emblem.rotation.z = wag * 0.25;
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const hopY = useVerticalArc ? Math.abs(Math.sin(phase)) * cfg.bounceHeight : 0;
        const pitch = Math.sin(phase * 2) * cfg.bodyPitchRad;

        b.body_lift.position.y = rest.body_lift.y + hopY;
        b.body_lift.rotation.x = pitch;

        const sA = Math.sin(phase);
        const sB = -sA;
        b.front_leg_l.rotation.x = sA * cfg.legSwingRad;
        b.hind_leg_r.rotation.x = sA * cfg.legSwingRad;
        b.front_leg_r.rotation.x = sB * cfg.legSwingRad;
        b.hind_leg_l.rotation.x = sB * cfg.legSwingRad;

        b.front_leg_l.position.y = rest.front_leg_l.y + Math.max(0, sA) * 0.024 + 0.008;
        b.hind_leg_r.position.y = rest.hind_leg_r.y + Math.max(0, sA) * 0.024 + 0.008;
        b.front_leg_r.position.y = rest.front_leg_r.y + Math.max(0, sB) * 0.024 + 0.008;
        b.hind_leg_l.position.y = rest.hind_leg_l.y + Math.max(0, sB) * 0.024 + 0.008;

        b.neck_head.rotation.x = -pitch * 0.65;
        b.tail_base.rotation.x = Math.sin(phase * 2 - 0.6) * cfg.tailBounceRad;
        b.tail_mid.rotation.z = Math.cos(phase) * 0.16;
        b.tail_plume.rotation.x = Math.sin(phase * 2 - 1.0) * (cfg.tailBounceRad * 0.65);
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const hopY = useVerticalArc ? arc * cfg.hopHeight : 0;

        b.body_lift.position.y = rest.body_lift.y + hopY;
        b.body_lift.rotation.z = -sign * arc * cfg.bankRollRad;

        const stepL = Math.max(0, Math.sin(u * Math.PI * 2)) * cfg.stepLiftY + 0.006 * arc;
        const stepR = Math.max(0, -Math.sin(u * Math.PI * 2)) * cfg.stepLiftY + 0.006 * arc;
        b.front_leg_l.position.y = rest.front_leg_l.y + stepL;
        b.hind_leg_r.position.y = rest.hind_leg_r.y + stepL;
        b.front_leg_r.position.y = rest.front_leg_r.y + stepR;
        b.hind_leg_l.position.y = rest.hind_leg_l.y + stepR;

        b.neck_head.rotation.y = sign * arc * 0.26;
        b.tail_base.rotation.y = -sign * arc * cfg.tailWhipRad;
        b.tail_mid.rotation.z = sign * arc * 0.28;
        b.tail_plume.rotation.y = -sign * arc * (cfg.tailWhipRad * 0.7);
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.3);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        const dropY = cfg.crouchDropY * ease;
        const fwdCrouch = 0.13 * ease;
        b.body_lift.position.set(tremor, rest.body_lift.y + dropY, -0.022 * ease);
        b.body_lift.rotation.x = fwdCrouch;
        b.body_lift.rotation.y = sign * cfg.windupYawRad * ease;
        this.compensateGroundedLegs(dropY, fwdCrouch, 0.015 * ease);

        for (const legName of ['front_leg_l', 'front_leg_r', 'hind_leg_l', 'hind_leg_r'] as const) {
          b[legName].rotation.y = -sign * cfg.windupYawRad * 0.42 * ease;
        }

        b.torso.scale.set(1 + 0.10 * ease, 1 - 0.12 * ease, 1 + 0.06 * ease);
        b.neck_head.rotation.x = -cfg.headTuckRad * ease;
        b.neck_head.rotation.y = -sign * cfg.windupYawRad * 0.55 * ease;
        b.ear_l.rotation.x = -0.24 * ease;
        b.ear_r.rotation.x = -0.24 * ease;

        b.tail_base.rotation.set(0.24 * ease, sign * cfg.tailCoilRad * ease, sign * 0.30 * ease);
        b.tail_mid.rotation.y = sign * (cfg.tailCoilRad * 0.75) * ease;
        b.tail_plume.rotation.z = sign * 0.24 * ease;
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < cfg.spinEndPhase) {
          const spinU = u / cfg.spinEndPhase;
          const easeSpin = spinU * spinU * (3 - 2 * spinU);
          const arc = Math.sin(spinU * Math.PI);
          const hopY = useVerticalArc ? arc * cfg.spinHopHeight : 0;

          const spinYaw = sign * (-0.56 * (1 - spinU)) + sign * easeSpin * Math.PI * 2 * cfg.spinRevolutions;
          b.body_lift.position.y = rest.body_lift.y + hopY;
          b.body_lift.rotation.y = spinYaw;
          b.body_lift.rotation.x = -0.06 * arc;

          b.tail_base.rotation.x = -cfg.tailSweepPitchRad * arc;
          b.tail_mid.rotation.x = -0.32 * arc;
          b.tail_plume.scale.set(1 + 0.10 * arc, 1 + 0.08 * arc, 1 + 0.10 * arc);

          b.front_leg_l.rotation.x = 0.34 * arc;
          b.front_leg_r.rotation.x = -0.34 * arc;
          b.hind_leg_l.rotation.x = -0.34 * arc;
          b.hind_leg_r.rotation.x = 0.34 * arc;
          this.compensateGroundedLegs(0, 0, 0.006 * arc);
        } else {
          const landU = (u - cfg.spinEndPhase) / (1 - cfg.spinEndPhase);
          const settle = Math.sin(landU * Math.PI);
          const dropY = -0.016 * settle;
          b.body_lift.position.y = rest.body_lift.y + dropY;
          this.compensateGroundedLegs(dropY, 0, 0.002 * settle);
          b.torso.scale.set(1 + 0.11 * settle, 1 - 0.12 * settle, 1 + 0.08 * settle);
          b.tail_base.rotation.z = sign * 0.24 * settle;
          b.tail_mid.rotation.x = 0.16 * settle;
        }
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.66) * Math.PI);
        const liftY = useVerticalArc ? cfg.recoilLiftY * impulse : 0;

        b.body_lift.position.set(0, rest.body_lift.y + liftY, -0.032 * impulse);
        b.body_lift.rotation.set(
          cfg.recoilPitchRad * impulse,
          cfg.recoilYawRad * sign * impulse,
          0.12 * sign * impulse
        );
        for (const legName of ['front_leg_l', 'front_leg_r', 'hind_leg_l', 'hind_leg_r'] as const) {
          b[legName].position.y = rest[legName].y + 0.014 * impulse;
        }
        b.torso.scale.set(1 + 0.11 * impulse, 1 - 0.10 * impulse, 1 - 0.08 * impulse);

        b.neck_head.rotation.x = -0.22 * impulse;
        b.ear_l.rotation.z = 0.34 * impulse;
        b.ear_r.rotation.z = -0.34 * impulse;

        b.tail_base.rotation.x = cfg.tailFlinchRad * impulse;
        b.tail_plume.scale.setScalar(1 + 0.08 * impulse);
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec) *
          cfg.shakeAmpRad;

        const dropY = -Math.abs(spring) * 0.04;
        b.body_lift.position.y = rest.body_lift.y + dropY;
        this.compensateGroundedLegs(dropY, 0, 0.002);

        b.neck_head.rotation.z = spring * 0.85;
        b.ear_l.rotation.z = spring * 0.9;
        b.ear_r.rotation.z = spring * 0.9;
        b.tail_base.rotation.z = -spring * 1.1;
        b.tail_mid.rotation.z = -spring * 0.8;
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.5);

        const dropY = cfg.collapseDropY * ease;
        b.body_lift.position.y = rest.body_lift.y + dropY;
        const [fx, fy, fz] = cfg.flatScale;
        b.torso.scale.set(
          THREE.MathUtils.lerp(1, fx, ease),
          THREE.MathUtils.lerp(1, fy, ease),
          THREE.MathUtils.lerp(1, fz, ease)
        );

        const splay = cfg.legSplayRollRad * ease;
        for (const legName of ['front_leg_l', 'front_leg_r', 'hind_leg_l', 'hind_leg_r'] as const) {
          b[legName].position.y = rest[legName].y - dropY + 0.011 * ease;
        }
        b.front_leg_l.rotation.z = -splay;
        b.front_leg_r.rotation.z = splay;
        b.hind_leg_l.rotation.z = -splay;
        b.hind_leg_r.rotation.z = splay;

        b.neck_head.rotation.x = 0.22 * ease;
        b.neck_head.rotation.z = 0.14 * sign * ease;
        b.ear_l.rotation.z = 0.44 * ease;
        b.ear_r.rotation.z = -0.44 * ease;

        b.tail_base.rotation.set(cfg.tailDroopPitchRad * 0.55 * ease, 0, sign * 0.36 * ease);
        b.tail_mid.rotation.x = cfg.tailDroopPitchRad * 0.35 * ease;
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: LeafTanukiSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): RigBudgetStats {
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
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => matSet.add(m));
        else if (mesh.material) matSet.add(mesh.material);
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
    this.skeleton.dispose();
    this.skinnedMesh.geometry.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createLeafTanukiRig(
  customSpec?: DeepPartial<LeafTanukiAssetSpec>,
  entityId = 'leaf-tanuki'
): LeafTanukiRig {
  return new LeafTanukiRig(customSpec, entityId);
}

export function createLeafTanukiAdapter(entityId = 'leaf-tanuki'): ActorAdapter {
  const rig = createLeafTanukiRig(undefined, entityId);
  return {
    world: rig.root,
    update(state: LeafTanukiAdapterGameState, pawn: LeafTanukiAdapterPawn): void {
      rig.root.position.set(pawn.x ?? 0, pawn.y ?? 0, pawn.z ?? 0);
      rig.root.rotation.set(0, pawn.yaw ?? 0, 0);
      rig.setFacingYaw(0);

      const elapsed = state.elapsed ?? (state.tick ?? 0) / 60;
      const prog = THREE.MathUtils.clamp(pawn.progress ?? 0, 0, 1);

      let clip: LeafTanukiClipName = 'idle';
      let tSec = 0;
      let telegraph = 0;

      switch (pawn.phase) {
        case 'walk': {
          clip = 'move';
          const dur = rig.getClipDurationSec('move');
          tSec = dur > 0 ? ((elapsed % dur) + dur) % dur : 0;
          break;
        }
        case 'windup':
        case 'charge': {
          clip = 'charge';
          tSec = prog * rig.getClipDurationSec('charge');
          telegraph = THREE.MathUtils.clamp(prog * 1.15, 0, 1);
          break;
        }
        case 'active':
        case 'attack': {
          clip = 'attack';
          tSec = prog * rig.getClipDurationSec('attack');
          telegraph = Math.max(0, 0.25 * (1 - prog * 2));
          break;
        }
        case 'recover':
        case 'rest': {
          clip = 'recover';
          tSec = prog * rig.getClipDurationSec('recover');
          break;
        }
        case 'hurt': {
          clip = 'hit';
          tSec = prog * rig.getClipDurationSec('hit');
          break;
        }
        case 'dead': {
          clip = 'defeat';
          const deadProg = pawn.progress !== undefined ? prog : 1;
          tSec = deadProg * rig.getClipDurationSec('defeat');
          break;
        }
        case 'idle':
        default: {
          clip = 'idle';
          const dur = rig.getClipDurationSec('idle');
          tSec = dur > 0 ? ((elapsed % dur) + dur) % dur : 0;
          break;
        }
      }

      rig.setSurfaceFeedback({
        telegraph,
        hitFlash: THREE.MathUtils.clamp(pawn.hitFlash ?? 0, 0, 1)
      });
      rig.sampleClip(clip, tSec);
      rig.root.updateMatrixWorld(true);
    },
    dispose(): void {
      rig.dispose();
    }
  };
}

export const leafTanukiActor: AuthoredActor = Object.freeze({
  schema: ACTOR_ADAPTER_ABI,
  look: 'leaf-tanuki',
  originalSource: 'src/islands/red-maple/actors/leaf-tanuki/LeafTanukiRig.ts',
  rights: 'Apache-2.0 — 100% original procedural Three.js papercraft rig',
  create: (entityId: string) => createLeafTanukiAdapter(entityId)
});
