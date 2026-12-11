import * as THREE from 'three';
import assetSpecJson from './asset.json';

export const ACTOR_ADAPTER_ABI = 'ripple.actor/v1' as const;

export type ShearCrabPawnPhase =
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

export interface ShearCrabAdapterPawn {
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: ShearCrabPawnPhase | string;
  progress?: number;
  phaseT?: number;
  phaseDuration?: number;
  speed?: number;
  hitFlash?: number;
  variant?: number;
}

export interface ShearCrabAdapterGameState {
  elapsed?: number;
  tick?: number;
  cue?: { progress?: number } | null;
}

export interface ActorAdapter {
  readonly world: THREE.Group;
  update(state: ShearCrabAdapterGameState, pawn: ShearCrabAdapterPawn): void;
  dispose(): void;
}

export interface AuthoredActor {
  readonly schema: typeof ACTOR_ADAPTER_ABI;
  readonly look: string;
  readonly originalSource: string;
  readonly rights: string;
  readonly create: (entityId: string) => ActorAdapter;
}

export type ShearCrabClipName = 'idle' | 'move' | 'turn' | 'charge' | 'attack' | 'hit' | 'recover' | 'defeat';
export type ShearCrabClipInput = ShearCrabClipName | 'telegraph';
export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type ShearCrabSocketName =
  | 'ground'
  | 'soleFL'
  | 'soleBL'
  | 'soleFR'
  | 'soleBR'
  | 'clawTipR'
  | 'clawTipL'
  | 'chestHit'
  | 'centerMass'
  | 'weakPoint'
  | 'coralTop';

export type ShearCrabBoneName =
  | 'root_ground'
  | 'body_lift'
  | 'carapace_core'
  | 'coral_main'
  | 'coral_sub'
  | 'arm_r'
  | 'claw_r'
  | 'pincer_upper_r'
  | 'arm_l'
  | 'claw_l'
  | 'pincer_upper_l'
  | 'leg_fr'
  | 'leg_br'
  | 'leg_fl'
  | 'leg_bl';

export interface ShearCrabAssetSpec {
  schema: string;
  id: string;
  displayName: string;
  island: string;
  category: string;
  palette: Record<string, string>;
  proportions: {
    carapaceHalfWidthX: number;
    carapaceHalfDepthZ: number;
    carapaceBottomY: number;
    carapaceApexY: number;
    paperEdgeThickness: number;
    coralMainHeight: number;
    coralSubHeight: number;
    primaryClawScale: number;
    secondaryClawLengthScale: number;
    secondaryClawHeightScale: number;
    secondaryClawWidthScale: number;
    legHipY: number;
  };
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<ShearCrabSocketName, { bone: ShearCrabBoneName; offset: [number, number, number]; purpose: string }>;
  clips: {
    idle: { durationSec: number; loop: boolean; breathAmp: number; coralSwayRad: number; pincerSnipRad: number };
    move: {
      durationSec: number;
      loop: boolean;
      bobHeight: number;
      rollAmpRad: number;
      stepLiftY: number;
      stepSwingRad: number;
      coralBounceRad: number;
      suggestedLateralStepMeters: number;
    };
    turn: { durationSec: number; loop: boolean; hopHeight: number; bankTiltRad: number; coralDragRad: number; stepLiftY: number };
    charge: {
      durationSec: number;
      loop: boolean;
      crouchDropY: number;
      squashScale: [number, number, number];
      coilYawRad: number;
      mainClawOpenRad: number;
      subClawOpenRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      snapPhaseEnd: number;
      holdPhaseEnd: number;
      lungeLocalZ: number;
      lungeLocalX: number;
      mainClawSweepYawRad: number;
      subClawSweepYawRad: number;
      suggestedLateralLungeMeters: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilPitchRad: number;
      recoilYawRad: number;
      recoilRollRad: number;
      recoilLiftY: number;
      skewScale: [number, number, number];
      coralWhipRad: number;
    };
    recover: { durationSec: number; loop: boolean; dampingHz: number; dampingDecay: number; initialAmp: number };
    defeat: {
      durationSec: number;
      loop: boolean;
      collapseDropY: number;
      flatScale: [number, number, number];
      coralDroopRad: number;
      pincerSlackRad: number;
    };
  };
}

export interface PlayClipOptions {
  turnSign?: 1 | -1;
  startTimeSec?: number;
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  telegraph?: number;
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

const DEFAULT_SPEC = assetSpecJson as unknown as ShearCrabAssetSpec;
const CANONICAL_CLAW_BASE_LEN = 0.252;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function normalizeClipName(clip: ShearCrabClipInput): ShearCrabClipName {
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
      ? `outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.80);`
      : ``;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      ${cutEdgeGuard}
      if (uTelegraph > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 1.9);
        float tW = clamp(uTelegraph, 0.0, 1.0);
        outgoingLight += uTelegraphColor * (rim * 1.35 + 0.12) * tW;
      }
      if (uHitFlash > 0.001) {
        float hW = clamp(uHitFlash, 0.0, 1.0);
        float facetLuma = clamp(dot(outgoingLight, vec3(0.299, 0.587, 0.114)), 0.0, 1.2);
        float facetShade = mix(0.68, 1.06, clamp(facetLuma * 1.45, 0.0, 1.0));
        vec3 sculptedFlash = mix(outgoingLight * 1.18, uHitFlashColor * facetShade, 0.72);
        outgoingLight = mix(outgoingLight, sculptedFlash, hW);
      }
      #include <opaque_fragment>
      `
    );
  };
  return mat;
}

/**
 * Strips any zero-area degenerate triangles from a non-indexed BufferGeometry while preserving material groups,
 * then computes exact per-face normals so zeroNormalVertices === 0 and degenerateTriangles === 0.
 */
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
  faceCol: THREE.Color,
  edgeColorHex: string
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  outlinePts.forEach(([x, y], idx) => (idx === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();

  const extruded = new THREE.ExtrudeGeometry(shape, { steps: 1, depth: thickness, bevelEnabled: false });
  extruded.translate(0, 0, -thickness * 0.5);
  const nonIndexed = extruded.index ? extruded.toNonIndexed() : extruded;
  if (nonIndexed !== extruded) extruded.dispose();

  const edgeCol = new THREE.Color(edgeColorHex);
  const posAttr = nonIndexed.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);
  const isEdgeVert = new Uint8Array(posAttr.count);
  for (const grp of nonIndexed.groups) {
    if (grp.materialIndex === 1) {
      for (let i = grp.start; i < grp.start + grp.count; i++) isEdgeVert[i] = 1;
    }
  }
  for (let i = 0; i < posAttr.count; i++) {
    const c = isEdgeVert[i] ? edgeCol : faceCol;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return sanitizeNonIndexedGeometry(nonIndexed);
}

interface MaskPlaneBasis {
  originWorld: THREE.Vector3;
  eU: THREE.Vector3;
  eV: THREE.Vector3;
  normal: THREE.Vector3;
}

function computeMaskPlaneBasis(side: 'R' | 'L'): MaskPlaneBasis {
  const sgn = side === 'R' ? -1 : 1;
  // Shallow 13mm visor recess so the brow casts a crisp fold shadow while keeping 100% of both eyes open at 33° elevation
  const originWorld = new THREE.Vector3(0.0, 0.186, 0.175);
  const eV = new THREE.Vector3(0.0, 0.996, 0.088).normalize();
  const rawOut = new THREE.Vector3(sgn * 0.172, 0.062, -0.029);
  rawOut.addScaledVector(eV, -rawOut.dot(eV));
  const eU = rawOut.normalize();
  const normal =
    side === 'R'
      ? new THREE.Vector3().crossVectors(eV, eU).normalize()
      : new THREE.Vector3().crossVectors(eU, eV).normalize();
  return { originWorld, eU, eV, normal };
}

interface TubeStation {
  center: THREE.Vector3;
  rx: number;
  ry: number;
  upHint?: THREE.Vector3;
  twistRad?: number;
  colTop: THREE.Color;
  colMid: THREE.Color;
  colBot: THREE.Color;
}

function makeStation(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  colTop: THREE.Color,
  colMid: THREE.Color,
  colBot: THREE.Color,
  upHint?: THREE.Vector3,
  twistRad?: number
): TubeStation {
  return { center: new THREE.Vector3(x, y, z), rx, ry, colTop, colMid, colBot, upHint, twistRad };
}

function computeRightHandedFrame(dir: THREE.Vector3, upHint = new THREE.Vector3(0, 1, 0)): {
  T: THREE.Vector3;
  N: THREE.Vector3;
  B: THREE.Vector3;
} {
  const T = dir.clone().normalize();
  const up = upHint.clone();
  if (Math.abs(T.dot(up)) > 0.94) {
    up.set(0, 0, 1);
    if (Math.abs(T.dot(up)) > 0.94) up.set(1, 0, 0);
  }
  const N = new THREE.Vector3().crossVectors(up, T).normalize();
  const B = new THREE.Vector3().crossVectors(T, N).normalize();
  return { T, N, B };
}

function appendFacetedPrismLimb(
  stations: TubeStation[],
  segs: number,
  opts: { capBase: boolean; tipCapColor?: THREE.Color },
  positions: number[],
  colors: number[],
  surfaceIndices: number[]
): void {
  const addV = (p: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const frames = stations.map((st, r) => {
    const d = new THREE.Vector3().subVectors(
      stations[Math.min(stations.length - 1, r + 1)].center,
      stations[Math.max(0, r - 1)].center
    );
    if (d.lengthSq() < 1e-10) d.set(0, 1, 0);
    return computeRightHandedFrame(d, st.upHint);
  });

  const rings = stations.map((st, r) => {
    const ring: number[] = [];
    const twist = st.twistRad ?? 0;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2 + twist;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const col =
        sa >= 0.14
          ? st.colMid.clone().lerp(st.colTop, THREE.MathUtils.clamp((sa - 0.14) / 0.86, 0, 1))
          : st.colMid.clone().lerp(st.colBot, THREE.MathUtils.clamp(-sa / 0.88, 0, 1));
      ring.push(
        addV(st.center.clone().addScaledVector(frames[r].N, ca * st.rx).addScaledVector(frames[r].B, sa * st.ry), col)
      );
    }
    return ring;
  });

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      surfaceIndices.push(rings[r][s], rings[r][sn], rings[r + 1][sn], rings[r][s], rings[r + 1][sn], rings[r + 1][s]);
    }
  }

  if (opts.capBase) {
    const c0 = addV(stations[0].center, stations[0].colBot);
    for (let s = 0; s < segs; s++) surfaceIndices.push(c0, rings[0][(s + 1) % segs], rings[0][s]);
  }

  const last = stations.length - 1;
  const tipC = addV(stations[last].center, opts.tipCapColor ?? stations[last].colTop);
  for (let s = 0; s < segs; s++) surfaceIndices.push(tipC, rings[last][s], rings[last][(s + 1) % segs]);
}

function buildCarapaceAndMaskGeometry(spec: ShearCrabAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;
  const liftY = 0.165;

  const colTop = new THREE.Color(p.carapaceTop);
  const colMid = new THREE.Color(p.carapaceMid);
  const colShadow = new THREE.Color(p.carapaceShadow);
  const colDeep = new THREE.Color(p.carapaceDeep);
  const colMask = new THREE.Color(p.maskCavity);
  const colMaskShade = colMask.clone().lerp(new THREE.Color('#241A1D'), 0.28);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const maskR = computeMaskPlaneBasis('R');
  const maskL = computeMaskPlaneBasis('L');
  const maskPt = (basis: MaskPlaneBasis, u: number, v: number): [number, number, number] => {
    const pt = basis.originWorld.clone().addScaledVector(basis.eU, u).addScaledVector(basis.eV, v);
    return [pt.x, pt.y, pt.z];
  };

  const mBotC = maskPt(maskR, 0.0, -0.042);
  const mTopC = maskPt(maskR, 0.0, 0.046);
  const mBotR = maskPt(maskR, 0.122, -0.026);
  const mTopR = maskPt(maskR, 0.136, 0.066);
  const mOuterR = maskPt(maskR, 0.184, 0.016);
  const mBotL = maskPt(maskL, 0.122, -0.026);
  const mTopL = maskPt(maskL, 0.136, 0.066);
  const mOuterL = maskPt(maskL, 0.184, 0.016);

  const radialSegs = 12;
  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const addV = (x: number, yWorld: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, yWorld - liftY, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const evalPt = (r: number, s: number): { x: number; y: number; z: number; col: THREE.Color } => {
    const yaw = (s / radialSegs) * Math.PI * 2;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    if (r === 0) {
      return { x: sinY * prop.carapaceHalfWidthX * 0.56, y: 0.094, z: cosY * prop.carapaceHalfDepthZ * 0.64 - 0.01, col: colDeep };
    }
    if (r === 1) {
      if (s === 0) return { x: 0, y: 0.132, z: 0.182, col: colShadow };
      if (s === 11) return { x: -0.134, y: 0.148, z: 0.172, col: colShadow };
      if (s === 1) return { x: 0.134, y: 0.148, z: 0.172, col: colShadow };
      if (s === 10) return { x: -0.206, y: 0.194, z: 0.136, col: colMid };
      if (s === 2) return { x: 0.206, y: 0.194, z: 0.136, col: colMid };
      return { x: sinY * prop.carapaceHalfWidthX * 0.90, y: 0.136, z: cosY * prop.carapaceHalfDepthZ * 0.94 - 0.008, col: colShadow };
    }
    if (r === 2) {
      if (s === 0) return { x: mBotC[0], y: mBotC[1], z: mBotC[2], col: colMask };
      if (s === 11) return { x: mBotR[0], y: mBotR[1], z: mBotR[2], col: colMask };
      if (s === 1) return { x: mBotL[0], y: mBotL[1], z: mBotL[2], col: colMask };
      if (s === 10) return { x: mOuterR[0], y: mOuterR[1], z: mOuterR[2], col: colMask };
      if (s === 2) return { x: mOuterL[0], y: mOuterL[1], z: mOuterL[2], col: colMask };
      return {
        x: sinY * prop.carapaceHalfWidthX * 1.02,
        y: 0.188,
        z: cosY * prop.carapaceHalfDepthZ * 1.02 - 0.01,
        col: colMid.clone().lerp(colShadow, 0.30)
      };
    }
    if (r === 3) {
      if (s === 0) return { x: mTopC[0], y: mTopC[1], z: mTopC[2], col: colMask };
      if (s === 11) return { x: mTopR[0], y: mTopR[1], z: mTopR[2], col: colMask };
      if (s === 1) return { x: mTopL[0], y: mTopL[1], z: mTopL[2], col: colMask };
      if (s === 10) return { x: mOuterR[0], y: mOuterR[1] + 0.012, z: mOuterR[2] + 0.001, col: colMask };
      if (s === 2) return { x: mOuterL[0], y: mOuterL[1] + 0.012, z: mOuterL[2] + 0.001, col: colMask };
      return { x: sinY * prop.carapaceHalfWidthX * 0.95, y: 0.238, z: cosY * prop.carapaceHalfDepthZ * 0.94 - 0.012, col: colMid };
    }
    if (r === 4) {
      if (s === 0) return { x: 0, y: 0.242, z: 0.188, col: colMid.clone().lerp(colTop, 0.40) };
      if (s === 11) return { x: -0.156, y: 0.278, z: 0.174, col: colTop };
      if (s === 1) return { x: 0.156, y: 0.278, z: 0.174, col: colTop };
      if (s === 10) return { x: -0.210, y: 0.224, z: 0.140, col: colMid };
      if (s === 2) return { x: 0.210, y: 0.224, z: 0.140, col: colMid };
      return {
        x: sinY * prop.carapaceHalfWidthX * 0.80,
        y: 0.282,
        z: cosY * prop.carapaceHalfDepthZ * 0.80 - 0.014,
        col: colMid.clone().lerp(colTop, 0.62)
      };
    }
    const ridgeZ = s === 0 ? 0.024 : s === 6 ? -0.012 : 0.0;
    const ridgeY = s === 0 ? 0.008 : 0.0;
    return {
      x: sinY * prop.carapaceHalfWidthX * 0.44,
      y: 0.315 + ridgeY,
      z: cosY * prop.carapaceHalfDepthZ * 0.46 + ridgeZ - 0.014,
      col: colTop
    };
  };

  const ringCount = 6;
  const grid: number[][] = [];
  for (let r = 0; r < ringCount; r++) {
    const row: number[] = [];
    for (let s = 0; s < radialSegs; s++) {
      const v = evalPt(r, s);
      row.push(addV(v.x, v.y, v.z, v.col));
    }
    grid.push(row);
  }

  const botCenter = addV(0, prop.carapaceBottomY, -0.012, colDeep);
  for (let s = 0; s < radialSegs; s++) surfaceIndices.push(botCenter, grid[0][(s + 1) % radialSegs], grid[0][s]);

  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      const isFrontMaskZone = (r === 1 || r === 2 || r === 3) && (s === 10 || s === 11 || s === 0 || s === 1);
      if (isFrontMaskZone) {
        const pA = evalPt(r, s);
        const pB = evalPt(r, sn);
        const pC = evalPt(r + 1, sn);
        const pD = evalPt(r + 1, s);
        const shade = r === 2 ? colMask : colMaskShade;
        const a = addV(pA.x, pA.y, pA.z, shade);
        const b = addV(pB.x, pB.y, pB.z, shade);
        const c = addV(pC.x, pC.y, pC.z, shade);
        const d = addV(pD.x, pD.y, pD.z, shade);
        if (s === 0 || s === 1) surfaceIndices.push(a, b, c, a, c, d);
        else surfaceIndices.push(a, b, d, b, c, d);
      } else {
        const a = grid[r][s];
        const b = grid[r][sn];
        const c = grid[r + 1][sn];
        const d = grid[r + 1][s];
        if (s >= 6) surfaceIndices.push(a, b, d, b, c, d);
        else surfaceIndices.push(a, b, c, a, c, d);
      }
    }
  }

  const crownFront = addV(0, prop.carapaceApexY, 0.022, colTop);
  const crownBack = addV(0, prop.carapaceApexY - 0.004, -0.044, colTop);
  for (const s of [0, 1, 2]) surfaceIndices.push(grid[5][s], grid[5][s + 1], crownFront);
  surfaceIndices.push(grid[5][3], crownBack, crownFront);
  for (const s of [3, 4, 5, 6, 7, 8]) surfaceIndices.push(grid[5][s], grid[5][s + 1], crownBack);
  surfaceIndices.push(grid[5][9], crownFront, crownBack);
  for (const s of [9, 10, 11]) surfaceIndices.push(grid[5][s], grid[5][(s + 1) % radialSegs], crownFront);

  // Subtle crisp 3D bevelled paper-white cut edge on overhanging M-brow visor, normal angled outward-and-upward (+Z, +Y)
  const browPts = [10, 11, 0, 1, 2].map((s) => evalPt(4, s));
  for (let i = 0; i < browPts.length - 1; i++) {
    const p0 = browPts[i];
    const p1 = browPts[i + 1];
    const u0 = addV(p0.x, p0.y + 0.0024, p0.z - 0.0008, colEdge);
    const u1 = addV(p1.x, p1.y + 0.0024, p1.z - 0.0008, colEdge);
    const f1 = addV(p1.x, p1.y - 0.0008, p1.z + 0.0018, colEdge);
    const f0 = addV(p0.x, p0.y - 0.0008, p0.z + 0.0018, colEdge);
    const b1 = addV(p1.x, p1.y - 0.0018, p1.z - 0.0018, colEdge);
    const b0 = addV(p0.x, p0.y - 0.0018, p0.z - 0.0018, colEdge);
    edgeIndices.push(u0, f0, f1, u0, f1, u1);
    edgeIndices.push(f0, b0, b1, f0, b1, f1);
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function buildRearSkirtAndPleonGeometry(spec: ShearCrabAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const liftY = 0.165;
  const colTop = new THREE.Color(p.carapaceMid).lerp(new THREE.Color(p.carapaceTop), 0.38);
  const colMid = new THREE.Color(p.carapaceMid);
  const colShadow = new THREE.Color(p.carapaceShadow);
  const colDeep = new THREE.Color(p.carapaceDeep);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const addV = (x: number, yWorld: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, yWorld - liftY, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  // Completely closed watertight 6-sided dorsal origami skirt plate with outward-upward bevelled paper cut rim
  const addClosedDorsalPlate = (
    yTop: number,
    yBot: number,
    zRTop: number,
    zRBot: number,
    xHTop: number,
    xHBot: number,
    thick: number,
    cU: THREE.Color,
    cL: THREE.Color
  ) => {
    const uSteps = [-1.0, -0.5, 0.0, 0.5, 1.0];
    const oT: number[] = [];
    const oB: number[] = [];
    const iT: number[] = [];
    const iB: number[] = [];
    const eOuterUp: number[] = [];
    const eInnerLow: number[] = [];

    for (const u of uSteps) {
      const arch = Math.cos(u * Math.PI * 0.42);
      const ridge = u === 0 ? 0.011 : Math.abs(u) < 0.6 ? 0.003 : -0.004;
      const xt = u * xHTop;
      const xb = u * xHBot;
      const zt = -(zRTop * arch + ridge);
      const zb = -(zRBot * arch + ridge * 1.2);
      const yt = yTop - (1 - arch) * 0.018;
      const yb = yBot - (1 - arch) * 0.014 + (u === 0 ? -0.007 : 0);

      oT.push(addV(xt, yt, zt - thick * 0.5, cU));
      oB.push(addV(xb, yb + 0.0025, zb - thick * 0.62, cL));
      iT.push(addV(xt * 0.96, yt, zt + thick * 0.5, colDeep));
      iB.push(addV(xb * 0.96, yb - 0.0015, zb + thick * 0.42, colDeep));

      eOuterUp.push(addV(xb, yb + 0.0025, zb - thick * 0.62, colEdge));
      eInnerLow.push(addV(xb * 0.96, yb - 0.0015, zb + thick * 0.42, colEdge));
    }

    const last = uSteps.length - 1;
    for (let i = 0; i < last; i++) {
      surfaceIndices.push(oT[i], oT[i + 1], oB[i + 1], oT[i], oB[i + 1], oB[i]);
      surfaceIndices.push(iT[i], iB[i + 1], iT[i + 1], iT[i], iB[i], iB[i + 1]);
      surfaceIndices.push(iT[i], iT[i + 1], oT[i + 1], iT[i], oT[i + 1], oT[i]);
      edgeIndices.push(eOuterUp[i], eOuterUp[i + 1], eInnerLow[i + 1], eOuterUp[i], eInnerLow[i + 1], eInnerLow[i]);
    }

    surfaceIndices.push(iT[0], oT[0], oB[0], iT[0], oB[0], iB[0]);
    surfaceIndices.push(oT[last], iT[last], iB[last], oT[last], iB[last], oB[last]);
  };

  addClosedDorsalPlate(0.242, 0.164, 0.184, 0.218, 0.188, 0.210, 0.010, colTop, colMid);
  addClosedDorsalPlate(0.168, 0.110, 0.194, 0.202, 0.158, 0.134, 0.009, colShadow, colDeep);
  return packTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

interface CoralBranchLimbSpec {
  pts: Array<[number, number, number]>;
  radii: Array<[number, number]>;
  twistBase?: number;
}

function buildCoralTreeGeometry(limbs: CoralBranchLimbSpec[], spec: ShearCrabAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const colTop = new THREE.Color(p.carapaceTop);
  const colTip = new THREE.Color(p.coralTipBright);
  const colMid = new THREE.Color(p.carapaceMid);
  const colShadow = new THREE.Color(p.carapaceShadow);

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const upHint = new THREE.Vector3(0, 0, 1);

  for (const limb of limbs) {
    const twist0 = limb.twistBase ?? 0.38;
    const stations = limb.pts.map(([x, y, z], idx) => {
      const t = idx / Math.max(1, limb.pts.length - 1);
      const [rx, ry] = limb.radii[idx];
      return makeStation(
        x,
        y,
        z,
        rx,
        ry,
        colTop.clone().lerp(colTip, t * 0.58),
        colMid.clone().lerp(colTop, t * 0.42),
        colShadow.clone().lerp(colMid, t * 0.28),
        upHint,
        twist0 + idx * 0.08
      );
    });
    appendFacetedPrismLimb(
      stations,
      6,
      { capBase: true, tipCapColor: colTip },
      positions,
      colors,
      surfaceIndices
    );
  }
  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

function buildArmShoulderGeometry(
  endOffset: [number, number, number],
  palmTipOffset: [number, number, number],
  scale: number,
  spec: ShearCrabAssetSpec
): THREE.BufferGeometry {
  const p = spec.palette;
  const colTop = new THREE.Color(p.carapaceTop);
  const colMid = new THREE.Color(p.carapaceMid);
  const colShadow = new THREE.Color(p.carapaceShadow);
  const [ex, ey, ez] = endOffset;
  const palmDir = new THREE.Vector3(palmTipOffset[0], palmTipOffset[1], palmTipOffset[2]).normalize();

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];

  appendFacetedPrismLimb(
    [
      makeStation(-ex * 0.40, 0.012, -ez * 0.36, 0.044 * scale, 0.048 * scale, colMid, colMid, colShadow),
      makeStation(ex * 0.34, ey * 0.34 + 0.014 * scale, ez * 0.34, 0.064 * scale, 0.068 * scale, colTop, colMid, colShadow),
      makeStation(ex * 0.80, ey * 0.80 + 0.005 * scale, ez * 0.80, 0.056 * scale, 0.060 * scale, colTop, colMid, colShadow),
      makeStation(
        ex + palmDir.x * 0.018 * scale,
        ey + palmDir.y * 0.018 * scale,
        ez + palmDir.z * 0.018 * scale,
        0.035 * scale,
        0.038 * scale,
        colMid,
        colShadow,
        colShadow
      )
    ],
    6,
    { capBase: true, tipCapColor: colShadow },
    positions,
    colors,
    surfaceIndices
  );
  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

function computeClawHingeOffset(
  tipOffset: [number, number, number],
  hScale: number
): [number, number, number] {
  const tip = new THREE.Vector3(tipOffset[0], tipOffset[1], tipOffset[2]);
  const totalLen = tip.length();
  const { T, B } = computeRightHandedFrame(tip, new THREE.Vector3(0, 1, 0));
  const seamH = 0.060 * hScale;
  const hinge = T.clone().multiplyScalar(totalLen * 0.53).addScaledVector(B, seamH * 0.32);
  return [hinge.x, hinge.y, hinge.z];
}

function buildClawPalmAndLowerFingerGeometry(
  tipOffset: [number, number, number],
  hScale: number,
  wScale: number,
  spec: ShearCrabAssetSpec
): THREE.BufferGeometry {
  const p = spec.palette;
  const colTop = new THREE.Color(p.carapaceTop);
  const colMid = new THREE.Color(p.carapaceMid);
  const colShadow = new THREE.Color(p.carapaceShadow);
  const colIvoryBright = new THREE.Color(p.pincerIvoryBright);
  const colIvoryMid = new THREE.Color(p.pincerIvoryMid);
  const colIvoryShade = new THREE.Color(p.pincerIvoryShade);

  const tip = new THREE.Vector3(tipOffset[0], tipOffset[1], tipOffset[2]);
  const totalLen = tip.length();
  const { T, N, B } = computeRightHandedFrame(tip, new THREE.Vector3(0, 1, 0));

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const addV = (pt: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(pt.x, pt.y, pt.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const hexUnit: Array<[number, number]> = [
    [1.0, 0.0],
    [0.46, 1.0],
    [-0.46, 1.0],
    [-1.0, 0.0],
    [-0.46, -1.0],
    [0.46, -1.0]
  ];

  const seamW = 0.056 * wScale;
  const seamH = 0.060 * hScale;

  const palmBasicStations = [
    { d: -0.028 * hScale, w: 0.044 * wScale, h: 0.048 * hScale, dy: 0.0 },
    { d: totalLen * 0.20, w: 0.072 * wScale, h: 0.078 * hScale, dy: 0.004 * hScale },
    { d: totalLen * 0.40, w: 0.068 * wScale, h: 0.074 * hScale, dy: 0.003 * hScale }
  ];

  const palmRings = palmBasicStations.map((st) => {
    const c = T.clone().multiplyScalar(st.d).addScaledVector(B, st.dy);
    return hexUnit.map(([nx, by], s) =>
      addV(
        c.clone().addScaledVector(N, nx * st.w).addScaledVector(B, by * st.h),
        s === 1 || s === 2 ? colTop : s === 0 || s === 3 ? colMid : colShadow
      )
    );
  });

  const dCleft = totalLen * 0.50;
  const dHoodTop = totalLen * 0.555;
  const dHoodBot = totalLen * 0.545;
  const vChevronRing = hexUnit.map(([nx, by], s) => {
    const d = s === 0 || s === 3 ? dCleft : s === 1 || s === 2 ? dHoodTop : dHoodBot;
    const col = s === 1 || s === 2 ? colTop : s === 0 || s === 3 ? colMid : colShadow;
    return addV(T.clone().multiplyScalar(d).addScaledVector(N, nx * seamW).addScaledVector(B, by * seamH), col);
  });
  palmRings.push(vChevronRing);

  for (let r = 0; r < palmRings.length - 1; r++) {
    for (let s = 0; s < 6; s++) {
      const sn = (s + 1) % 6;
      surfaceIndices.push(
        palmRings[r][s], palmRings[r][sn], palmRings[r + 1][sn],
        palmRings[r][s], palmRings[r + 1][sn], palmRings[r + 1][s]
      );
    }
  }

  const baseC = addV(T.clone().multiplyScalar(palmBasicStations[0].d), colShadow);
  for (let s = 0; s < 6; s++) surfaceIndices.push(baseC, palmRings[0][(s + 1) % 6], palmRings[0][s]);

  const sockCenter = addV(T.clone().multiplyScalar(totalLen * 0.50).addScaledVector(B, seamH * 0.30), colShadow);
  const sockPts = [0, 1, 2, 3].map((idx) => {
    const d = idx === 0 || idx === 3 ? dCleft : dHoodTop;
    return addV(
      T.clone().multiplyScalar(d).addScaledVector(N, hexUnit[idx][0] * seamW).addScaledVector(B, hexUnit[idx][1] * seamH),
      colShadow
    );
  });
  surfaceIndices.push(
    sockCenter, sockPts[0], sockPts[1],
    sockCenter, sockPts[1], sockPts[2],
    sockCenter, sockPts[2], sockPts[3],
    sockCenter, sockPts[3], sockPts[0]
  );

  const lowUnit: Array<[number, number, number]> = [
    [-1.0, 0.0, dCleft],
    [-0.46, -1.0, dHoodBot],
    [0.46, -1.0, dHoodBot],
    [1.0, 0.0, dCleft]
  ];
  const lowBaseRing = lowUnit.map(([nx, by, d], idx) =>
    addV(
      T.clone().multiplyScalar(d).addScaledVector(N, nx * seamW).addScaledVector(B, by * seamH),
      idx === 0 || idx === 3 ? colIvoryMid : colIvoryShade
    )
  );
  const dMid = totalLen * 0.77;
  const lowMidRing = lowUnit.map(([nx, by], idx) =>
    addV(
      T.clone().multiplyScalar(dMid).addScaledVector(N, nx * seamW * 0.54).addScaledVector(B, by * seamH * 0.52),
      idx === 0 || idx === 3 ? colIvoryMid : colIvoryShade
    )
  );
  const lowTipPt = tip.clone().addScaledVector(B, -0.0005 * hScale);

  for (let s = 0; s < 4; s++) {
    const sn = (s + 1) % 4;
    if (s === 3) {
      const a = addV(T.clone().multiplyScalar(dCleft).addScaledVector(N, seamW), colIvoryBright);
      const b = addV(T.clone().multiplyScalar(dCleft).addScaledVector(N, -seamW), colIvoryBright);
      const c = addV(T.clone().multiplyScalar(dMid).addScaledVector(N, -seamW * 0.54), colIvoryBright);
      const d = addV(T.clone().multiplyScalar(dMid).addScaledVector(N, seamW * 0.54), colIvoryBright);
      const tDeck = addV(lowTipPt, colIvoryBright);
      surfaceIndices.push(a, b, c, a, c, d, d, c, tDeck);
    } else {
      const tBelly = addV(lowTipPt, s === 1 ? colIvoryShade : colIvoryMid);
      surfaceIndices.push(
        lowBaseRing[s], lowBaseRing[sn], lowMidRing[sn],
        lowBaseRing[s], lowMidRing[sn], lowMidRing[s],
        lowMidRing[s], lowMidRing[sn], tBelly
      );
    }
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

function buildUpperMovablePincerGeometry(
  hingeFromPalm: [number, number, number],
  clawTipFromPalm: [number, number, number],
  hScale: number,
  wScale: number,
  spec: ShearCrabAssetSpec
): THREE.BufferGeometry {
  const p = spec.palette;
  const colIvoryBright = new THREE.Color(p.pincerIvoryBright);
  const colIvoryMid = new THREE.Color(p.pincerIvoryMid);
  const colIvoryShade = new THREE.Color(p.pincerIvoryShade);

  const fullTip = new THREE.Vector3(clawTipFromPalm[0], clawTipFromPalm[1], clawTipFromPalm[2]);
  const hinge = new THREE.Vector3(hingeFromPalm[0], hingeFromPalm[1], hingeFromPalm[2]);
  const totalLen = fullTip.length();
  const { T, N, B } = computeRightHandedFrame(fullTip, new THREE.Vector3(0, 1, 0));
  const toLocal = (pt: THREE.Vector3): THREE.Vector3 => pt.clone().sub(hinge);

  const seamW = 0.056 * wScale;
  const seamH = 0.060 * hScale;
  const dRoot = totalLen * 0.475;
  const dCleft = totalLen * 0.50;
  const dHoodTop = totalLen * 0.555;
  const dMid = totalLen * 0.77;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const addV = (pt: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(pt.x, pt.y, pt.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const rootCenter = toLocal(T.clone().multiplyScalar(dRoot).addScaledVector(B, seamH * 0.28));
  const rootSpec: Array<[number, number]> = [
    [0.62, 0.10],
    [0.32, 0.56],
    [-0.32, 0.56],
    [-0.62, 0.10]
  ];
  const rRoot = rootSpec.map(([nx, by], idx) =>
    addV(
      toLocal(T.clone().multiplyScalar(dRoot).addScaledVector(N, nx * seamW).addScaledVector(B, by * seamH)),
      idx === 1 || idx === 2 ? colIvoryBright : colIvoryMid
    )
  );

  const upChevronSpec: Array<[number, number, number]> = [
    [1.0, 0.008, dCleft],
    [0.46, 1.0, dHoodTop],
    [-0.46, 1.0, dHoodTop],
    [-1.0, 0.008, dCleft]
  ];
  const rSeam = upChevronSpec.map(([nx, by, d], idx) =>
    addV(
      toLocal(T.clone().multiplyScalar(d).addScaledVector(N, nx * seamW).addScaledVector(B, by * seamH)),
      idx === 1 || idx === 2 ? colIvoryBright : colIvoryMid
    )
  );

  const rMid = upChevronSpec.map(([nx, by], idx) =>
    addV(
      toLocal(T.clone().multiplyScalar(dMid).addScaledVector(N, nx * seamW * 0.54).addScaledVector(B, by * seamH * 0.52)),
      idx === 1 || idx === 2 ? colIvoryBright : colIvoryMid
    )
  );

  const tipLocal = toLocal(fullTip.clone().addScaledVector(B, 0.0005 * hScale));

  const c0 = addV(rootCenter, colIvoryShade);
  for (let s = 0; s < 4; s++) surfaceIndices.push(c0, rRoot[(s + 1) % 4], rRoot[s]);

  for (let s = 0; s < 4; s++) {
    const sn = (s + 1) % 4;
    surfaceIndices.push(rRoot[s], rRoot[sn], rSeam[sn], rRoot[s], rSeam[sn], rSeam[s]);
    if (s === 3) {
      const a = addV(toLocal(T.clone().multiplyScalar(dCleft).addScaledVector(N, -seamW).addScaledVector(B, 0.0005 * hScale)), colIvoryShade);
      const b = addV(toLocal(T.clone().multiplyScalar(dCleft).addScaledVector(N, seamW).addScaledVector(B, 0.0005 * hScale)), colIvoryShade);
      const c = addV(toLocal(T.clone().multiplyScalar(dMid).addScaledVector(N, seamW * 0.54).addScaledVector(B, 0.0005 * hScale)), colIvoryShade);
      const d = addV(toLocal(T.clone().multiplyScalar(dMid).addScaledVector(N, -seamW * 0.54).addScaledVector(B, 0.0005 * hScale)), colIvoryShade);
      const tCut = addV(tipLocal, colIvoryShade);
      surfaceIndices.push(a, b, c, a, c, d, d, c, tCut);
    } else {
      const tTop = addV(tipLocal, s === 1 ? colIvoryBright : colIvoryMid);
      surfaceIndices.push(
        rSeam[s], rSeam[sn], rMid[sn],
        rSeam[s], rMid[sn], rMid[s],
        rMid[s], rMid[sn], tTop
      );
    }
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

function buildWalkingLegGeometry(tipOffset: [number, number, number], spec: ShearCrabAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const colTop = new THREE.Color(p.carapaceTop);
  const colMid = new THREE.Color(p.carapaceMid);
  const colShadow = new THREE.Color(p.carapaceShadow);
  const colDeep = new THREE.Color(p.carapaceDeep);

  const [tx, ty, tz] = tipOffset;
  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const addV = (pt: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(pt.x, pt.y, pt.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const horizOut = new THREE.Vector3(tx, 0, tz).normalize();
  const horizPerp = new THREE.Vector3(-horizOut.z, 0, horizOut.x);
  const stations = [
    { c: new THREE.Vector3(-tx * 0.20, 0.016, -tz * 0.20), rO: 0.032, rP: 0.034, rU: 0.030, cU: colMid, cD: colDeep },
    { c: new THREE.Vector3(tx * 0.46, 0.024, tz * 0.44), rO: 0.042, rP: 0.044, rU: 0.040, cU: colTop, cD: colShadow },
    { c: new THREE.Vector3(tx * 0.83, ty * 0.36, tz * 0.81), rO: 0.036, rP: 0.038, rU: 0.032, cU: colTop, cD: colShadow },
    { c: new THREE.Vector3(tx * 0.97, ty * 0.84, tz * 0.97), rO: 0.023, rP: 0.025, rU: 0.012, cU: colMid, cD: colShadow },
    { c: new THREE.Vector3(tx, ty, tz), rO: 0.015, rP: 0.016, rU: 0.0, cU: colShadow, cD: colDeep }
  ];

  const rings = stations.map((st, idx) => {
    const isSole = idx === stations.length - 1;
    return [
      addV(st.c.clone().addScaledVector(horizOut, st.rO).add(new THREE.Vector3(0, isSole ? 0 : st.rU * 0.48, 0)), st.cU),
      addV(st.c.clone().addScaledVector(horizPerp, st.rP).add(new THREE.Vector3(0, isSole ? 0 : st.rU * 0.16, 0)), colMid),
      addV(st.c.clone().addScaledVector(horizOut, -st.rO).add(new THREE.Vector3(0, isSole ? 0 : -st.rU * 0.48, 0)), st.cD),
      addV(st.c.clone().addScaledVector(horizPerp, -st.rP).add(new THREE.Vector3(0, isSole ? 0 : st.rU * 0.16, 0)), colMid)
    ];
  });

  const cBase = addV(stations[0].c, colDeep);
  for (let s = 0; s < 4; s++) surfaceIndices.push(cBase, rings[0][(s + 1) % 4], rings[0][s]);
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < 4; s++) {
      const sn = (s + 1) % 4;
      surfaceIndices.push(rings[r][s], rings[r][sn], rings[r + 1][sn], rings[r][s], rings[r + 1][sn], rings[r + 1][s]);
    }
  }
  const last = rings.length - 1;
  const cSole = addV(stations[last].c, colDeep);
  for (let s = 0; s < 4; s++) surfaceIndices.push(cSole, rings[last][s], rings[last][(s + 1) % 4]);

  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

export class ShearCrabRig {
  public readonly spec: ShearCrabAssetSpec;
  public readonly entityId: string;
  public readonly root: THREE.Group;
  public readonly bones: Record<ShearCrabBoneName, THREE.Bone>;
  public readonly sockets: Record<ShearCrabSocketName, THREE.Object3D>;
  public readonly foeAnchors: Record<'strike' | 'weak' | 'head' | 'ground', THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly skinnedMesh: THREE.SkinnedMesh;
  public readonly skeleton: THREE.Skeleton;

  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap: Record<ShearCrabBoneName, number>;
  private readonly restBonePositions: Record<ShearCrabBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly hingeAxisR: THREE.Vector3;
  private readonly hingeAxisL: THREE.Vector3;
  private readonly effectiveTipR: [number, number, number];
  private readonly effectiveTipL: [number, number, number];

  private activeClip: ShearCrabClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: Partial<ShearCrabAssetSpec>, entityId = 'shear-crab') {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as ShearCrabAssetSpec)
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
    this.surfaceMaterial.name = 'shear_crab_paper_surface';
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { roughness: 0.92, isCutEdge: true });
    this.cutEdgeMaterial.name = 'shear_crab_paper_cut_edge';

    const prop = this.spec.proportions;
    const rawTipR = new THREE.Vector3(...this.spec.sockets.clawTipR.offset).normalize();
    const scaledTipR = rawTipR.multiplyScalar(CANONICAL_CLAW_BASE_LEN * prop.primaryClawScale);
    this.effectiveTipR = [scaledTipR.x, scaledTipR.y, scaledTipR.z];

    const rawTipL = new THREE.Vector3(...this.spec.sockets.clawTipL.offset).normalize();
    const scaledTipL = rawTipL.multiplyScalar(CANONICAL_CLAW_BASE_LEN * prop.secondaryClawLengthScale);
    this.effectiveTipL = [scaledTipL.x, scaledTipL.y, scaledTipL.z];

    const hingeOffR = computeClawHingeOffset(this.effectiveTipR, prop.primaryClawScale);
    const hingeOffL = computeClawHingeOffset(this.effectiveTipL, prop.secondaryClawHeightScale);

    const boneMap = {} as Record<ShearCrabBoneName, THREE.Bone>;
    const restMap = {} as Record<ShearCrabBoneName, THREE.Vector3>;
    const idxMap = {} as Record<ShearCrabBoneName, number>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as ShearCrabBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      const pos: [number, number, number] =
        bName === 'pincer_upper_r'
          ? hingeOffR
          : bName === 'pincer_upper_l'
            ? hingeOffL
            : bDef.position;
      bone.position.set(pos[0], pos[1], pos[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;
      idxMap[bName] = this.boneList.length;
      this.boneList.push(bone);
      if (bDef.parent) boneMap[bDef.parent as ShearCrabBoneName].add(bone);
      else this.root.add(bone);
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;
    this.boneIndexMap = idxMap;

    const socketMap = {} as Record<ShearCrabSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as ShearCrabSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      const off =
        sName === 'clawTipR'
          ? this.effectiveTipR
          : sName === 'clawTipL'
            ? this.effectiveTipL
            : sDef.offset;
      anchor.position.set(off[0], off[1], off[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    const mountFoeAnchor = (key: 'strike' | 'weak' | 'head' | 'ground', parent: THREE.Bone, off: [number, number, number]) => {
      const obj = new THREE.Object3D();
      obj.name = `moss.foe.${this.entityId}.${key}`;
      obj.position.set(off[0], off[1], off[2]);
      parent.add(obj);
      return obj;
    };
    this.foeAnchors = {
      strike: mountFoeAnchor('strike', this.bones.claw_r, this.effectiveTipR),
      weak: mountFoeAnchor('weak', this.bones.carapace_core, this.spec.sockets.weakPoint.offset),
      head: mountFoeAnchor('head', this.bones.carapace_core, this.spec.sockets.chestHit.offset),
      ground: mountFoeAnchor('ground', this.bones.root_ground, [0, 0, 0])
    };

    const frameR = computeRightHandedFrame(new THREE.Vector3(...this.effectiveTipR), new THREE.Vector3(0, 1, 0));
    this.hingeAxisR = frameR.N.clone().negate();

    const frameL = computeRightHandedFrame(new THREE.Vector3(...this.effectiveTipL), new THREE.Vector3(0, 1, 0));
    this.hingeAxisL = frameL.N.clone().negate();

    const { skinnedMesh, skeleton } = this.buildMergedSkinnedPapercraft();
    this.skinnedMesh = skinnedMesh;
    this.skeleton = skeleton;

    this.sampleClip('idle', 0);
  }

  private buildEyeLocalMatrix(side: 'R' | 'L'): THREE.Matrix4 {
    const liftY = 0.165;
    const basis = computeMaskPlaneBasis(side);
    const slantRad = side === 'R' ? -0.47 : 0.47;
    const cosA = Math.cos(slantRad);
    const sinA = Math.sin(slantRad);

    const rawHorizontal = side === 'R' ? basis.eU.clone().negate() : basis.eU.clone();
    const xAxis = rawHorizontal.clone().multiplyScalar(cosA).addScaledVector(basis.eV, sinA).normalize();
    const yAxis = new THREE.Vector3().crossVectors(basis.normal, xAxis).normalize();
    const zAxis = basis.normal.clone();

    // Centered comfortably inside the generous dark #3A2B2F mask window with uniform +1.5mm normal hover
    const centerWorld = basis.originWorld
      .clone()
      .addScaledVector(basis.eU, 0.070)
      .addScaledVector(basis.eV, 0.008)
      .addScaledVector(basis.normal, 0.0015);

    const mat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    mat.setPosition(centerWorld.x, centerWorld.y - liftY, centerWorld.z);
    return mat;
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
      boneName: ShearCrabBoneName,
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

    appendBoundPart(buildCarapaceAndMaskGeometry(this.spec), 'carapace_core');
    appendBoundPart(buildRearSkirtAndPleonGeometry(this.spec), 'carapace_core');

    const almondEyePts: Array<[number, number]> = [
      [-0.032, 0.0],
      [-0.020, 0.0098],
      [-0.004, 0.0132],
      [0.015, 0.0094],
      [0.032, 0.0],
      [0.016, -0.0108],
      [-0.002, -0.0136],
      [-0.020, -0.0100]
    ];
    appendBoundPart(
      buildCardstockCutout(almondEyePts, 0.0016, new THREE.Color(p.eyeCream), p.paperWhiteEdge),
      'carapace_core',
      this.buildEyeLocalMatrix('R')
    );
    appendBoundPart(
      buildCardstockCutout(almondEyePts, 0.0016, new THREE.Color(p.eyeCream), p.paperWhiteEdge),
      'carapace_core',
      this.buildEyeLocalMatrix('L')
    );

    appendBoundPart(
      buildCoralTreeGeometry(
        [
          {
            twistBase: 0.28,
            pts: [[0, -0.024, 0.004], [-0.004, 0.082, -0.024], [-0.072, 0.182, -0.068], [-0.132, 0.252, -0.104]],
            radii: [[0.044, 0.042], [0.038, 0.036], [0.031, 0.030], [0.026, 0.025]]
          },
          {
            twistBase: 0.52,
            pts: [[-0.028, 0.124, -0.038], [-0.034, 0.214, -0.026], [-0.036, 0.288, -0.018]],
            radii: [[0.031, 0.030], [0.028, 0.027], [0.025, 0.024]]
          },
          {
            twistBase: 0.18,
            pts: [[0.006, 0.072, -0.020], [0.056, 0.174, -0.062], [0.102, 0.270, -0.102]],
            radii: [[0.035, 0.034], [0.030, 0.029], [0.026, 0.025]]
          },
          {
            twistBase: 0.40,
            pts: [[0.038, 0.122, -0.042], [0.114, 0.156, -0.012], [0.174, 0.204, 0.018]],
            radii: [[0.029, 0.028], [0.026, 0.025], [0.024, 0.023]]
          }
        ],
        this.spec
      ),
      'coral_main'
    );

    appendBoundPart(
      buildCoralTreeGeometry(
        [
          {
            twistBase: 0.34,
            pts: [[0, -0.024, 0.004], [-0.054, 0.068, -0.036], [-0.098, 0.138, -0.078], [-0.134, 0.202, -0.118]],
            radii: [[0.038, 0.036], [0.032, 0.031], [0.028, 0.027], [0.024, 0.023]]
          },
          {
            twistBase: 0.62,
            pts: [[-0.046, 0.058, -0.028], [-0.118, 0.094, -0.004], [-0.174, 0.128, 0.022]],
            radii: [[0.028, 0.027], [0.025, 0.024], [0.023, 0.022]]
          },
          {
            twistBase: 0.14,
            pts: [[-0.038, 0.068, -0.032], [-0.024, 0.124, -0.078], [-0.012, 0.170, -0.124]],
            radii: [[0.027, 0.026], [0.024, 0.023], [0.022, 0.021]]
          }
        ],
        this.spec
      ),
      'coral_sub'
    );

    const clawPosR = this.spec.bones.find((b) => b.name === 'claw_r')!.position;
    const hingeOffR: [number, number, number] = [
      this.restBonePositions.pincer_upper_r.x,
      this.restBonePositions.pincer_upper_r.y,
      this.restBonePositions.pincer_upper_r.z
    ];
    appendBoundPart(
      buildArmShoulderGeometry(clawPosR, this.effectiveTipR, prop.primaryClawScale, this.spec),
      'arm_r'
    );
    appendBoundPart(
      buildClawPalmAndLowerFingerGeometry(this.effectiveTipR, prop.primaryClawScale, prop.primaryClawScale, this.spec),
      'claw_r'
    );
    appendBoundPart(
      buildUpperMovablePincerGeometry(hingeOffR, this.effectiveTipR, prop.primaryClawScale, prop.primaryClawScale, this.spec),
      'pincer_upper_r'
    );

    const clawPosL = this.spec.bones.find((b) => b.name === 'claw_l')!.position;
    const hingeOffL: [number, number, number] = [
      this.restBonePositions.pincer_upper_l.x,
      this.restBonePositions.pincer_upper_l.y,
      this.restBonePositions.pincer_upper_l.z
    ];
    appendBoundPart(
      buildArmShoulderGeometry(clawPosL, this.effectiveTipL, prop.secondaryClawHeightScale * 0.96, this.spec),
      'arm_l'
    );
    appendBoundPart(
      buildClawPalmAndLowerFingerGeometry(this.effectiveTipL, prop.secondaryClawHeightScale, prop.secondaryClawWidthScale, this.spec),
      'claw_l'
    );
    appendBoundPart(
      buildUpperMovablePincerGeometry(hingeOffL, this.effectiveTipL, prop.secondaryClawHeightScale, prop.secondaryClawWidthScale, this.spec),
      'pincer_upper_l'
    );

    appendBoundPart(buildWalkingLegGeometry(this.spec.sockets.soleFR.offset, this.spec), 'leg_fr');
    appendBoundPart(buildWalkingLegGeometry(this.spec.sockets.soleBR.offset, this.spec), 'leg_br');
    appendBoundPart(buildWalkingLegGeometry(this.spec.sockets.soleFL.offset, this.spec), 'leg_fl');
    appendBoundPart(buildWalkingLegGeometry(this.spec.sockets.soleBL.offset, this.spec), 'leg_bl');

    const surfVertCount = surfPos.length / 3;
    const edgeVertCount = edgePos.length / 3;
    const mergedGeom = new THREE.BufferGeometry();
    mergedGeom.setAttribute('position', new THREE.Float32BufferAttribute([...surfPos, ...edgePos], 3));
    mergedGeom.setAttribute('color', new THREE.Float32BufferAttribute([...surfCol, ...edgeCol], 3));
    mergedGeom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([...surfSkinIdx, ...edgeSkinIdx], 4));
    mergedGeom.setAttribute('skinWeight', new THREE.Float32BufferAttribute([...surfSkinWgt, ...edgeSkinWgt], 4));

    if (surfVertCount > 0) mergedGeom.addGroup(0, surfVertCount, 0);
    if (edgeVertCount > 0) mergedGeom.addGroup(surfVertCount, edgeVertCount, 1);

    mergedGeom.computeVertexNormals();
    mergedGeom.computeBoundingBox();
    mergedGeom.computeBoundingSphere();

    const skinnedMesh = new THREE.SkinnedMesh(mergedGeom, [this.surfaceMaterial, this.cutEdgeMaterial]);
    skinnedMesh.name = 'shear_crab_skinned_papercraft';
    skinnedMesh.frustumCulled = false;
    skinnedMesh.castShadow = true;
    skinnedMesh.receiveShadow = true;

    this.root.add(skinnedMesh);
    this.root.updateMatrixWorld(true);

    const skeleton = new THREE.Skeleton(this.boneList);
    skinnedMesh.bind(skeleton);

    return { skinnedMesh, skeleton };
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[ShearCrabBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  private setPincerOpen(side: 'R' | 'L', openRad: number): void {
    const clamped = Math.max(0, openRad);
    if (side === 'R') this.bones.pincer_upper_r.setRotationFromAxisAngle(this.hingeAxisR, clamped);
    else this.bones.pincer_upper_l.setRotationFromAxisAngle(this.hingeAxisL, clamped);
  }

  private solveLegGroundContact(
    legName: 'leg_fr' | 'leg_br' | 'leg_fl' | 'leg_bl',
    soleSocket: 'soleFR' | 'soleBR' | 'soleFL' | 'soleBL',
    targetWorldY: number,
    extraYawY = 0,
    extraSplayOut = 0
  ): void {
    const leg = this.bones[legName];
    const restHip = this.restBonePositions[legName];
    const tipOff = this.spec.sockets[soleSocket].offset;
    const splaySign = tipOff[0] < 0 ? -1 : 1;
    const bodyEuler = this.bones.body_lift.rotation;

    leg.position.copy(restHip);
    leg.rotation.order = 'YXZ';
    leg.rotation.y = -bodyEuler.y * 0.45 + extraYawY;
    leg.rotation.x = -bodyEuler.x;
    leg.rotation.z = -bodyEuler.z + splaySign * extraSplayOut;

    const tiltPad = 0.015 * Math.abs(Math.sin(splaySign * extraSplayOut));
    this.bones.root_ground.updateWorldMatrix(true, true);
    const soleWorld = new THREE.Vector3();
    this.sockets[soleSocket].getWorldPosition(soleWorld);
    const rootWorldY = this.root.position.y;
    const desiredWorldY = rootWorldY + targetWorldY + tiltPad;
    const cosParentUp = Math.max(0.85, Math.cos(bodyEuler.x) * Math.cos(bodyEuler.z));
    leg.position.y += (desiredWorldY - soleWorld.y) / cosParentUp;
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
    if (feedback.telegraph !== undefined) this.setTelegraph(feedback.telegraph);
    if (feedback.hitFlash !== undefined) this.setHitFlash(feedback.hitFlash);
  }

  public getActiveClip(): ShearCrabClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: ShearCrabClipInput = this.activeClip): number {
    return this.spec.clips[normalizeClipName(clip)].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    return clipCfg.loop ? false : this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: ShearCrabClipInput, options?: PlayClipOptions): void {
    const resolved = normalizeClipName(clip);
    this.activeClip = resolved;
    this.clipTimeSec = options?.startTimeSec ?? 0;
    if (options?.turnSign !== undefined) this.turnSign = options.turnSign;
    if (options?.applyVerticalArc !== undefined) this.applyVerticalArc = options.applyVerticalArc;
    this.sampleClip(resolved, this.clipTimeSec, options);
  }

  public update(dtSec: number): void {
    const clipCfg = this.spec.clips[this.activeClip];
    this.clipTimeSec += Math.max(0, dtSec);
    this.clipTimeSec =
      clipCfg.loop && clipCfg.durationSec > 0
        ? this.clipTimeSec % clipCfg.durationSec
        : Math.min(this.clipTimeSec, clipCfg.durationSec);
    this.sampleClip(this.activeClip, this.clipTimeSec, {
      turnSign: this.turnSign,
      applyVerticalArc: this.applyVerticalArc
    });
  }

  public sampleClip(clipInput: ShearCrabClipInput, timeSec: number, options?: PlayClipOptions): void {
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
        const breath = Math.sin(phase) * cfg.breathAmp;

        b.body_lift.position.y = rest.body_lift.y + breath * 0.28;
        b.carapace_core.scale.set(1 - breath * 0.32, 1 + breath * 0.72, 1 - breath * 0.28);
        b.carapace_core.rotation.x = Math.sin(phase - 0.4) * 0.020;

        const snipPulse = Math.pow(Math.max(0, Math.sin(phase - 0.5)), 3.0);
        this.setPincerOpen('R', snipPulse * cfg.pincerSnipRad);
        this.setPincerOpen('L', Math.max(0, Math.sin(phase + 0.9)) * cfg.pincerSnipRad * 0.45);

        b.arm_r.rotation.y = Math.sin(phase) * 0.026;
        b.arm_l.rotation.y = -Math.sin(phase - 0.5) * 0.024;
        b.coral_main.rotation.z = Math.sin(phase - 0.7) * cfg.coralSwayRad;
        b.coral_main.rotation.x = Math.cos(phase - 0.5) * cfg.coralSwayRad * 0.50;
        b.coral_sub.rotation.z = -Math.sin(phase - 1.1) * cfg.coralSwayRad * 1.12;

        this.solveLegGroundContact('leg_fr', 'soleFR', 0.0);
        this.solveLegGroundContact('leg_br', 'soleBR', 0.0);
        this.solveLegGroundContact('leg_fl', 'soleFL', 0.0);
        this.solveLegGroundContact('leg_bl', 'soleBL', 0.0);
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const phase = u * Math.PI * 2;
        const bob = useVerticalArc ? Math.abs(Math.sin(phase)) * cfg.bobHeight : 0;
        const roll = Math.sin(phase) * cfg.rollAmpRad;

        b.body_lift.position.set(Math.cos(phase) * 0.040, rest.body_lift.y + bob, 0);
        b.body_lift.rotation.z = roll;
        b.carapace_core.rotation.y = Math.sin(phase) * 0.06;

        const strideA = Math.sin(phase);
        const strideB = -Math.sin(phase);
        const liftA = Math.max(0, strideA) * cfg.stepLiftY;
        const liftB = Math.max(0, strideB) * cfg.stepLiftY;
        const swingA = Math.cos(phase) * cfg.stepSwingRad;
        const swingB = -Math.cos(phase) * cfg.stepSwingRad;
        const splayA = strideA * 0.24 + (liftA > 0 ? 0.14 : -0.04);
        const splayB = strideB * 0.24 + (liftB > 0 ? 0.14 : -0.04);

        this.solveLegGroundContact('leg_fr', 'soleFR', liftA, swingA, splayA);
        this.solveLegGroundContact('leg_bl', 'soleBL', liftA, -swingA, splayA);
        this.solveLegGroundContact('leg_fl', 'soleFL', liftB, -swingB, splayB);
        this.solveLegGroundContact('leg_br', 'soleBR', liftB, swingB, splayB);

        b.arm_r.rotation.y = Math.sin(phase) * 0.10;
        b.arm_l.rotation.y = Math.sin(phase) * 0.09;
        this.setPincerOpen('R', 0.05 + Math.max(0, strideA) * 0.13);
        this.setPincerOpen('L', 0.04 + Math.max(0, strideB) * 0.10);

        b.coral_main.rotation.z = -roll * 1.35 + Math.sin(phase * 2) * cfg.coralBounceRad * 0.45;
        b.coral_sub.rotation.z = -roll * 1.45 - Math.cos(phase * 2) * cfg.coralBounceRad * 0.50;
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const liftY = useVerticalArc ? arc * cfg.hopHeight : 0;
        const bankZ = -sign * arc * cfg.bankTiltRad;

        b.body_lift.position.y = rest.body_lift.y + liftY;
        b.body_lift.rotation.z = bankZ;
        b.carapace_core.rotation.y = sign * arc * 0.15;

        const stepA = Math.max(0, Math.sin(u * Math.PI * 2)) * cfg.stepLiftY;
        const stepB = Math.max(0, -Math.sin(u * Math.PI * 2)) * cfg.stepLiftY;
        this.solveLegGroundContact('leg_fr', 'soleFR', stepA, sign * arc * 0.16, stepA * 2.0);
        this.solveLegGroundContact('leg_bl', 'soleBL', stepA, sign * arc * 0.16, stepA * 2.0);
        this.solveLegGroundContact('leg_fl', 'soleFL', stepB, -sign * arc * 0.14, stepB * 2.0);
        this.solveLegGroundContact('leg_br', 'soleBR', stepB, -sign * arc * 0.14, stepB * 2.0);

        b.arm_r.rotation.y = sign * arc * 0.18;
        b.arm_l.rotation.y = sign * arc * 0.16;
        this.setPincerOpen('R', arc * 0.20);

        const drag = arc * cfg.coralDragRad * sign;
        b.coral_main.rotation.z = -drag;
        b.coral_sub.rotation.z = -drag * 1.1;
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.3);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        b.body_lift.position.set(tremor, rest.body_lift.y + cfg.crouchDropY * ease, -0.024 * ease);
        b.body_lift.rotation.set(0.03 * ease, cfg.coilYawRad * ease, 0.04 * ease);

        const [sx, sy, sz] = cfg.squashScale;
        b.carapace_core.scale.set(
          THREE.MathUtils.lerp(1, sx, ease),
          THREE.MathUtils.lerp(1, sy, ease),
          THREE.MathUtils.lerp(1, sz, ease)
        );

        // Spread both arms outward (arm_r: -Y yaw toward -X; arm_l: +Y yaw toward +X) while opening wide V-scissor jaws
        b.arm_r.rotation.order = 'YXZ';
        b.arm_r.rotation.set(0.02 * ease, -0.22 * ease, -0.04 * ease);
        b.claw_r.rotation.order = 'YXZ';
        b.claw_r.rotation.set(0.0, -0.06 * ease, 0.04 * ease);
        this.setPincerOpen('R', cfg.mainClawOpenRad * ease);

        b.arm_l.rotation.order = 'YXZ';
        b.arm_l.rotation.set(0.02 * ease, 0.24 * ease, 0.04 * ease);
        this.setPincerOpen('L', cfg.subClawOpenRad * ease);

        b.coral_main.rotation.x = -0.20 * ease;
        b.coral_sub.rotation.x = -0.16 * ease;

        this.solveLegGroundContact('leg_fr', 'soleFR', 0.0, 0.10 * ease, 0.20 * ease);
        this.solveLegGroundContact('leg_br', 'soleBR', 0.0, -0.10 * ease, 0.20 * ease);
        this.solveLegGroundContact('leg_fl', 'soleFL', 0.0, -0.10 * ease, 0.20 * ease);
        this.solveLegGroundContact('leg_bl', 'soleBL', 0.0, 0.10 * ease, 0.20 * ease);
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < cfg.snapPhaseEnd) {
          const t = u / cfg.snapPhaseEnd;
          const snapEase = 1 - Math.pow(1 - t, 3.0);
          const liftY = Math.sin(t * Math.PI) * 0.016;

          b.body_lift.position.set(
            THREE.MathUtils.lerp(0, cfg.lungeLocalX, snapEase),
            rest.body_lift.y + liftY,
            THREE.MathUtils.lerp(-0.02, cfg.lungeLocalZ, snapEase)
          );
          b.body_lift.rotation.set(
            THREE.MathUtils.lerp(0.03, 0.08, snapEase),
            THREE.MathUtils.lerp(this.spec.clips.charge.coilYawRad, 0.14, snapEase),
            THREE.MathUtils.lerp(0.04, -0.05, snapEase)
          );

          // Powerful inward horizontal scissor slash from wide-open (-0.22) across low front (+0.38), well below eyes
          b.arm_r.rotation.order = 'YXZ';
          b.arm_r.rotation.set(
            THREE.MathUtils.lerp(0.02, 0.10, snapEase),
            THREE.MathUtils.lerp(-0.22, cfg.mainClawSweepYawRad, snapEase),
            THREE.MathUtils.lerp(-0.04, 0.05, snapEase)
          );
          b.claw_r.rotation.y = THREE.MathUtils.lerp(-0.06, 0.14, snapEase);
          this.setPincerOpen('R', (1 - Math.pow(t, 1.7)) * this.spec.clips.charge.mainClawOpenRad);

          b.arm_l.rotation.y = THREE.MathUtils.lerp(0.24, cfg.subClawSweepYawRad, snapEase);
          this.setPincerOpen('L', (1 - snapEase) * this.spec.clips.charge.subClawOpenRad);

          b.coral_main.rotation.x = THREE.MathUtils.lerp(-0.20, 0.22, snapEase);
          b.coral_sub.rotation.x = THREE.MathUtils.lerp(-0.16, 0.18, snapEase);

          const stepLift = Math.sin(t * Math.PI) * 0.032;
          this.solveLegGroundContact('leg_fr', 'soleFR', stepLift);
          this.solveLegGroundContact('leg_br', 'soleBR', 0.0);
          this.solveLegGroundContact('leg_fl', 'soleFL', 0.0);
          this.solveLegGroundContact('leg_bl', 'soleBL', stepLift * 0.7);
        } else if (u < cfg.holdPhaseEnd) {
          const h = (u - cfg.snapPhaseEnd) / (cfg.holdPhaseEnd - cfg.snapPhaseEnd);
          const settle = Math.exp(-4.0 * h) * Math.sin(h * Math.PI * 2.5) * 0.035;
          const dropY = -0.012 * (1 - h * 0.35);

          b.body_lift.position.set(cfg.lungeLocalX, rest.body_lift.y + dropY, cfg.lungeLocalZ);
          b.body_lift.rotation.set(0.07 + settle, 0.14, -0.05);
          b.carapace_core.scale.set(1.04, 0.94, 1.03);

          b.arm_r.rotation.order = 'YXZ';
          b.arm_r.rotation.set(0.10, cfg.mainClawSweepYawRad + settle, 0.05);
          b.claw_r.rotation.y = 0.14;
          this.setPincerOpen('R', 0);
          b.arm_l.rotation.y = cfg.subClawSweepYawRad;
          this.setPincerOpen('L', 0);

          b.coral_main.rotation.x = 0.14 + settle * 2.0;
          b.coral_sub.rotation.x = 0.12 + settle * 1.6;

          this.solveLegGroundContact('leg_fr', 'soleFR', 0.0, 0, 0.08);
          this.solveLegGroundContact('leg_br', 'soleBR', 0.0, 0, 0.08);
          this.solveLegGroundContact('leg_fl', 'soleFL', 0.0, 0, 0.08);
          this.solveLegGroundContact('leg_bl', 'soleBL', 0.0, 0, 0.08);
        } else {
          const r = (u - cfg.holdPhaseEnd) / (1 - cfg.holdPhaseEnd);
          const k = 1 - (3 * r * r - 2 * r * r * r);
          b.body_lift.position.set(cfg.lungeLocalX * k, rest.body_lift.y - 0.008 * k, cfg.lungeLocalZ * k);
          b.body_lift.rotation.set(0.07 * k, 0.14 * k, -0.05 * k);

          b.arm_r.rotation.order = 'YXZ';
          b.arm_r.rotation.set(0.10 * k, cfg.mainClawSweepYawRad * k, 0.05 * k);
          b.claw_r.rotation.y = 0.14 * k;
          b.arm_l.rotation.y = cfg.subClawSweepYawRad * k;

          this.solveLegGroundContact('leg_fr', 'soleFR', 0.0, 0, 0.08 * k);
          this.solveLegGroundContact('leg_br', 'soleBR', 0.0, 0, 0.08 * k);
          this.solveLegGroundContact('leg_fl', 'soleFL', 0.0, 0, 0.08 * k);
          this.solveLegGroundContact('leg_bl', 'soleBL', 0.0, 0, 0.08 * k);
        }
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.65) * Math.PI);
        const liftY = useVerticalArc ? cfg.recoilLiftY * impulse : 0;

        b.body_lift.position.set(-0.014 * sign * impulse, rest.body_lift.y + liftY, -0.022 * impulse);
        b.body_lift.rotation.set(cfg.recoilPitchRad * impulse, cfg.recoilYawRad * sign * impulse, cfg.recoilRollRad * sign * impulse);

        const [kx, ky, kz] = cfg.skewScale;
        b.carapace_core.scale.set(
          THREE.MathUtils.lerp(1, kx, impulse),
          THREE.MathUtils.lerp(1, ky, impulse),
          THREE.MathUtils.lerp(1, kz, impulse)
        );

        b.arm_r.rotation.set(-0.10 * impulse, -0.24 * impulse, -0.10 * impulse);
        b.arm_l.rotation.set(-0.10 * impulse, 0.24 * impulse, 0.10 * impulse);
        this.setPincerOpen('R', 0.36 * impulse);
        this.setPincerOpen('L', 0.28 * impulse);

        b.coral_main.rotation.x = -cfg.coralWhipRad * impulse;
        b.coral_main.rotation.z = 0.18 * sign * impulse;
        b.coral_sub.rotation.x = -cfg.coralWhipRad * 0.9 * impulse;

        this.solveLegGroundContact('leg_fr', 'soleFR', 0.026 * impulse);
        this.solveLegGroundContact('leg_fl', 'soleFL', 0.020 * impulse);
        this.solveLegGroundContact('leg_br', 'soleBR', 0.0);
        this.solveLegGroundContact('leg_bl', 'soleBL', 0.0);
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const spring = Math.exp(-cfg.dampingDecay * timeSec) * Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec) * cfg.initialAmp;

        b.body_lift.position.y = rest.body_lift.y - spring * 0.15;
        b.body_lift.rotation.x = spring * 0.45;
        b.carapace_core.scale.set(1 + spring * 0.65, 1 - spring * 0.80, 1 + spring * 0.60);

        const click = Math.max(0, Math.sin(u * Math.PI * 4)) * (1 - u) * 0.26;
        this.setPincerOpen('R', click);
        this.setPincerOpen('L', click * 0.5);

        b.coral_main.rotation.x = spring * 1.25;
        b.coral_sub.rotation.x = spring * 1.05;

        this.solveLegGroundContact('leg_fr', 'soleFR', 0.0);
        this.solveLegGroundContact('leg_br', 'soleBR', 0.0);
        this.solveLegGroundContact('leg_fl', 'soleFL', 0.0);
        this.solveLegGroundContact('leg_bl', 'soleBL', 0.0);
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.4);

        // Full carapace collapse onto sand, both claws splayed wide OUTWARD (-Y for arm_r, +Y for arm_l) flat on ground
        b.body_lift.position.y = rest.body_lift.y + cfg.collapseDropY * ease;
        b.body_lift.rotation.set(0.08 * ease, 0.06 * sign * ease, -0.05 * sign * ease);

        const [fx, fy, fz] = cfg.flatScale;
        b.carapace_core.scale.set(
          THREE.MathUtils.lerp(1, fx, ease),
          THREE.MathUtils.lerp(1, fy, ease),
          THREE.MathUtils.lerp(1, fz, ease)
        );

        b.arm_r.position.y = rest.arm_r.y + 0.054 * ease;
        b.arm_r.rotation.order = 'YXZ';
        b.arm_r.rotation.set(-0.04 * ease, -0.48 * ease, 0.14 * ease);
        b.claw_r.rotation.order = 'YXZ';
        b.claw_r.rotation.set(0.04 * ease, -0.18 * ease, 0.28 * ease);
        this.setPincerOpen('R', cfg.pincerSlackRad * ease);

        b.arm_l.position.y = rest.arm_l.y + 0.030 * ease;
        b.arm_l.rotation.order = 'YXZ';
        b.arm_l.rotation.set(-0.04 * ease, 0.48 * ease, -0.12 * ease);
        b.claw_l.rotation.order = 'YXZ';
        b.claw_l.rotation.set(0.04 * ease, 0.18 * ease, -0.24 * ease);
        this.setPincerOpen('L', cfg.pincerSlackRad * 0.85 * ease);

        b.coral_main.rotation.z = -cfg.coralDroopRad * ease;
        b.coral_main.rotation.x = -0.24 * ease;
        b.coral_sub.rotation.z = cfg.coralDroopRad * 0.85 * ease;
        b.coral_sub.rotation.x = -0.28 * ease;

        this.solveLegGroundContact('leg_fr', 'soleFR', 0.0, 0.22 * ease, 0.54 * ease);
        this.solveLegGroundContact('leg_br', 'soleBR', 0.0, -0.22 * ease, 0.54 * ease);
        this.solveLegGroundContact('leg_fl', 'soleFL', 0.0, -0.22 * ease, 0.54 * ease);
        this.solveLegGroundContact('leg_bl', 'soleBL', 0.0, 0.22 * ease, 0.54 * ease);
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: ShearCrabSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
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
    return { triangles: Math.round(triangles), bones, materials: matSet.size, meshes };
  }

  public dispose(): void {
    this.skeleton.dispose();
    this.skinnedMesh.geometry.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createShearCrabRig(
  customSpec?: Partial<ShearCrabAssetSpec>,
  entityId = 'shear-crab'
): ShearCrabRig {
  return new ShearCrabRig(customSpec, entityId);
}

export function createShearCrabAdapter(entityId = 'shear-crab'): ActorAdapter {
  const rig = createShearCrabRig(undefined, entityId);
  return {
    world: rig.root,
    update(state: ShearCrabAdapterGameState, pawn: ShearCrabAdapterPawn): void {
      rig.root.position.set(pawn.x ?? 0, pawn.y ?? 0, pawn.z ?? 0);
      rig.root.rotation.set(0, pawn.yaw ?? 0, 0);
      rig.setFacingYaw(0);

      const elapsed = state.elapsed ?? (state.tick ?? 0) / 60;
      const prog = THREE.MathUtils.clamp(pawn.progress ?? 0, 0, 1);

      let clip: ShearCrabClipName = 'idle';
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

export const shearCrabActor: AuthoredActor = Object.freeze({
  schema: ACTOR_ADAPTER_ABI,
  look: 'scissor-crab',
  originalSource: 'src/islands/moon-shell/actors/shear-crab/ShearCrabRig.ts',
  rights: 'Apache-2.0 — 100% original procedural Three.js papercraft rig',
  create: (entityId: string) => createShearCrabAdapter(entityId)
});
