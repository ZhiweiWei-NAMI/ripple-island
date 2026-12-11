import * as THREE from 'three';
import assetSpecJson from './asset.json';

export const ACTOR_ADAPTER_ABI = 'ripple.actor/v1' as const;

export type EchoBatPawnPhase =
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

export interface EchoBatAdapterPawn {
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: EchoBatPawnPhase | string;
  progress?: number;
  phaseT?: number;
  phaseDuration?: number;
  speed?: number;
  hitFlash?: number;
  variant?: number;
}

export interface EchoBatAdapterGameState {
  elapsed?: number;
  tick?: number;
  cue?: { progress?: number } | null;
}

export interface ActorAdapter {
  readonly world: THREE.Group;
  update(state: EchoBatAdapterGameState, pawn: EchoBatAdapterPawn): void;
  dispose(): void;
}

export interface AuthoredActor {
  readonly schema: typeof ACTOR_ADAPTER_ABI;
  readonly look: string;
  readonly originalSource: string;
  readonly rights: string;
  readonly create: (entityId: string) => ActorAdapter;
}

export type EchoBatClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export type EchoBatClipInput = EchoBatClipName | 'telegraph';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type EchoBatSocketName =
  | 'ground'
  | 'shadowCenter'
  | 'sonicMouth'
  | 'chestHit'
  | 'centerMass'
  | 'headTop'
  | 'wingTipL'
  | 'wingTipR'
  | 'footL'
  | 'footR';

export type EchoBatBoneName =
  | 'root_ground'
  | 'ground_shadow'
  | 'body_hover'
  | 'body_core'
  | 'crown_cap'
  | 'face_panel'
  | 'ear_l'
  | 'ear_r'
  | 'wing_shoulder_l'
  | 'wing_outer_l'
  | 'wing_shoulder_r'
  | 'wing_outer_r'
  | 'foot_l'
  | 'foot_r';

export type DeepPartial<T> = T extends ReadonlyArray<unknown>
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export interface EchoBatAssetSpec {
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
    hoverCenterY: number;
    bodyRadiusX: number;
    bodyRadiusY: number;
    bodyRadiusZ: number;
    crownPetalCount: number;
    earHeight: number;
    earWidth: number;
    innerWingSpan: number;
    outerWingSpan: number;
    wingChordHeight: number;
    paperEdgeThickness: number;
    shadowRadiusX: number;
    shadowRadiusZ: number;
  };
  bones: Array<{
    name: EchoBatBoneName;
    parent: EchoBatBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    EchoBatSocketName,
    {
      bone: EchoBatBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      hoverBobAmp: number;
      flapShoulderRad: number;
      flapOuterRad: number;
      earTwitchRad: number;
      footSwingRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      hoverBobAmp: number;
      forwardPitchRad: number;
      flapShoulderRad: number;
      flapOuterRad: number;
      footTrailRad: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      bankRollRad: number;
      hoverLiftY: number;
      asymWingRad: number;
      earLeadRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      riseY: number;
      pullBackZ: number;
      tiltUpPitchRad: number;
      wingCupForwardRad: number;
      outerFoldRad: number;
      earAlertRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      swoopDropY: number;
      lungeLocalZ: number;
      divePitchRad: number;
      wingSweepBackRad: number;
      outerSnapRad: number;
      strikeEndPhase: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilPitchRad: number;
      recoilYawRad: number;
      recoilRollRad: number;
      recoilLiftY: number;
      wingFlinchRad: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      flapSettleAmp: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      dropToGroundY: number;
      flatScale: [number, number, number];
      wingSplayDropRad: number;
      earDroopRad: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn or recoil direction sign (+1 left/CCW, -1 right/CW). Never moves world position. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical hover oscillation on local body_hover bone (default true). */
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

const DEFAULT_SPEC = assetSpecJson as unknown as EchoBatAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function normalizeClipName(clip: EchoBatClipInput): EchoBatClipName {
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

    shader.vertexShader =
      `attribute float aFeedbackMask;\nvarying float vFeedbackMask;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvFeedbackMask = aFeedbackMask;`
      );

    shader.fragmentShader =
      `varying float vFeedbackMask;\nuniform float uTelegraph;\nuniform float uHitFlash;\nuniform vec3 uTelegraphColor;\nuniform vec3 uHitFlashColor;\n` +
      shader.fragmentShader;

    const cutEdgeGuard = opts.isCutEdge
      ? `outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.82);`
      : ``;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      ${cutEdgeGuard}
      float fbMask = clamp(vFeedbackMask, 0.0, 1.0);
      if (uTelegraph > 0.001 && fbMask > 0.01) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 1.85);
        float tW = clamp(uTelegraph, 0.0, 1.0) * fbMask;
        outgoingLight += uTelegraphColor * (rim * 1.42 + 0.12) * tW;
      }
      if (uHitFlash > 0.001 && fbMask > 0.01) {
        float hW = clamp(uHitFlash, 0.0, 1.0) * fbMask;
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
  faceColor: THREE.Color,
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
  for (let i = 0; i < posAttr.count; i++) {
    const c = isEdge[i] ? edgeCol : faceColor;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  extruded.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const nonIdx = extruded.index ? extruded.toNonIndexed() : extruded;
  if (nonIdx !== extruded) extruded.dispose();
  return sanitizeNonIndexedGeometry(nonIdx);
}

function evalBatBodyPoint(
  yawRad: number,
  vNorm: number,
  prop: EchoBatAssetSpec['proportions'],
  radialPad = 0
): THREE.Vector3 {
  const theta = vNorm * Math.PI;
  const sinT = Math.sin(theta);
  const cosT = -Math.cos(theta);

  const cheekFullness = 1.0 + 0.08 * Math.exp(-Math.pow((vNorm - 0.42) / 0.25, 2));
  const facet = 1.0 + 0.016 * Math.cos(yawRad * 6.0);

  const rx = prop.bodyRadiusX * sinT * cheekFullness * facet + (sinT > 0.04 ? radialPad : 0);
  const rz = prop.bodyRadiusZ * sinT * cheekFullness * facet + (sinT > 0.04 ? radialPad : 0);
  const y = prop.bodyRadiusY * cosT + (vNorm >= 0.999 ? radialPad : vNorm <= 0.001 ? -radialPad : 0);
  return new THREE.Vector3(Math.sin(yawRad) * rx, y, Math.cos(yawRad) * rz);
}

function buildGroundShadowDisc(spec: EchoBatAssetSpec): THREE.BufferGeometry {
  const { shadowRadiusX: rx, shadowRadiusZ: rz } = spec.proportions;
  const segs = 18;
  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];

  const cCore = new THREE.Color(spec.palette.groundShadowCore);
  const cRim = new THREE.Color(spec.palette.groundShadowRim);

  const addV = (x: number, y: number, z: number, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const center = addV(0, 0.001, 0, cCore);
  const midRing: number[] = [];
  const outRing: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    midRing.push(addV(Math.sin(a) * rx * 0.62, 0.0006, Math.cos(a) * rz * 0.62, cCore));
    outRing.push(addV(Math.sin(a) * rx, 0.0, Math.cos(a) * rz, cRim));
  }
  for (let i = 0; i < segs; i++) {
    const n = (i + 1) % segs;
    surfaceIndices.push(center, midRing[i], midRing[n]);
    surfaceIndices.push(midRing[i], outRing[i], outRing[n], midRing[i], outRing[n], midRing[n]);
  }
  return packTwoGroupGeometry(positions, colors, surfaceIndices, []);
}

function buildBodyAndDorsalCrestGeometry(spec: EchoBatAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;
  const radialSegs = 14;
  const rings = 7;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const colTop = new THREE.Color(p.bodyPlumTop);
  const colMid = new THREE.Color(p.bodyPlumMid);
  const colShadow = new THREE.Color(p.bodyPlumShadow);
  const colPetalMid = new THREE.Color(p.crownPetalMid);
  const colPetalShade = new THREE.Color(p.crownPetalShade);

  const addV = (pt: THREE.Vector3, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(pt.x, pt.y, pt.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const grid: number[][] = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const twist = (r % 2) * (Math.PI / (radialSegs * 3.0));
    const row: number[] = [];
    for (let s = 0; s < radialSegs; s++) {
      const yaw = (s / radialSegs) * Math.PI * 2 + twist;
      const pt = evalBatBodyPoint(yaw, v, prop);
      const hNorm = THREE.MathUtils.clamp((pt.y + prop.bodyRadiusY) / (prop.bodyRadiusY * 2), 0, 1);
      const dorsalShade = THREE.MathUtils.clamp((-pt.z + 0.06) / 0.28, 0, 1) * 0.16;
      const c = colShadow.clone().lerp(colMid, THREE.MathUtils.clamp(hNorm * 1.45, 0, 1));
      if (hNorm > 0.52) c.lerp(colTop, (hNorm - 0.52) * 1.4);
      c.lerp(colShadow, dorsalShade);
      row.push(addV(pt, c));
    }
    grid.push(row);
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      const a = grid[r][s];
      const b = grid[r][sn];
      const c = grid[r + 1][sn];
      const d = grid[r + 1][s];
      if (r === 0) surfaceIndices.push(a, c, d);
      else if (r === rings - 1) surfaceIndices.push(a, b, d);
      else surfaceIndices.push(a, b, c, a, c, d);
    }
  }

  // Hugged dorsal (-Z) swallowtail origami back-cape following body curvature cleanly
  const capePts: Array<[number, number]> = [
    [-0.082, 0.056],
    [0.082, 0.056],
    [0.064, -0.048],
    [0.028, -0.078],
    [0.0, -0.044],
    [-0.028, -0.078],
    [-0.064, -0.048]
  ];
  const cape = buildCardstockCutout(capePts, 0.007, colPetalShade.clone().lerp(colPetalMid, 0.4), p.paperWhiteEdge);
  const cPos = cape.getAttribute('position');
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    cPos.setZ(i, cPos.getZ(i) - 1.4 * x * x - 1.1 * y * y);
  }
  cape.rotateY(Math.PI);
  cape.rotateX(-0.18);
  cape.translate(0, -0.015, -prop.bodyRadiusZ - 0.004);
  cape.computeVertexNormals();

  const cCol = cape.getAttribute('color');
  for (const grp of cape.groups) {
    const target = grp.materialIndex === 1 ? edgeIndices : surfaceIndices;
    for (let i = grp.start; i < grp.start + grp.count; i++) {
      const idx = positions.length / 3;
      positions.push(cPos.getX(i), cPos.getY(i), cPos.getZ(i));
      colors.push(cCol.getX(i), cCol.getY(i), cCol.getZ(i));
      target.push(idx);
    }
  }
  cape.dispose();

  return packTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function buildCrownPetalCapGeometry(spec: EchoBatAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;
  const petalCount = Math.max(6, Math.round(prop.crownPetalCount));

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const colBright = new THREE.Color(p.crownPetalBright);
  const colMid = new THREE.Color(p.crownPetalMid);
  const colShade = new THREE.Color(p.crownPetalShade);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const crownRestY = 0.125;
  const crownRestZ = 0.004;

  const addV = (pt: THREE.Vector3, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(pt.x, pt.y, pt.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const toCrownLocal = (worldBodyPt: THREE.Vector3) =>
    new THREE.Vector3(worldBodyPt.x, worldBodyPt.y - crownRestY, worldBodyPt.z - crownRestZ);

  const apexOuter = toCrownLocal(new THREE.Vector3(0, prop.bodyRadiusY + 0.022, 0.004));
  const apexInner = toCrownLocal(new THREE.Vector3(0, prop.bodyRadiusY + 0.012, 0.004));
  const thick = prop.paperEdgeThickness;

  for (let k = 0; k < petalCount; k++) {
    const yawC = (k / petalCount) * Math.PI * 2;
    const halfSpan = (Math.PI / petalCount) * 1.06;
    const yawL = yawC - halfSpan;
    const yawR = yawC + halfSpan;

    const isFront = k === 0;
    const vTip = isFront ? 0.61 : k === petalCount / 2 ? 0.63 : 0.66;
    const vValley = 0.74;
    const vMid = 0.84;

    const pMidL = toCrownLocal(evalBatBodyPoint(yawL, vMid, prop, 0.015));
    const pMidC = toCrownLocal(evalBatBodyPoint(yawC, vMid, prop, 0.021));
    const pMidR = toCrownLocal(evalBatBodyPoint(yawR, vMid, prop, 0.015));

    const pValL = toCrownLocal(evalBatBodyPoint(yawL, vValley, prop, 0.016));
    const pTipC = toCrownLocal(evalBatBodyPoint(yawC, vTip, prop, isFront ? 0.025 : 0.022));
    const pValR = toCrownLocal(evalBatBodyPoint(yawR, vValley, prop, 0.016));

    const nOut = new THREE.Vector3(Math.sin(yawC) * 0.7, 0.55, Math.cos(yawC) * 0.7).normalize();
    const offIn = nOut.clone().multiplyScalar(-thick);

    const cL = k % 2 === 0 ? colBright : colMid;
    const cR = k % 2 === 0 ? colMid : colShade.clone().lerp(colMid, 0.45);

    const oApex = addV(apexOuter, colBright);
    const oML = addV(pMidL, cL);
    const oMC = addV(pMidC, colBright);
    const oMR = addV(pMidR, cR);
    const oVL = addV(pValL, cL);
    const oTC = addV(pTipC, isFront ? colBright : colMid);
    const oVR = addV(pValR, cR);

    surfaceIndices.push(
      oApex, oML, oMC,
      oApex, oMC, oMR,
      oML, oVL, oTC,
      oML, oTC, oMC,
      oMC, oTC, oVR,
      oMC, oVR, oMR
    );

    const iApex = addV(apexInner, colShade);
    const iVL = addV(pValL.clone().add(offIn), colShade);
    const iTC = addV(pTipC.clone().add(offIn), colShade);
    const iVR = addV(pValR.clone().add(offIn), colShade);
    surfaceIndices.push(iApex, iTC, iVL, iApex, iVR, iTC);

    const eVL0 = addV(pValL, colEdge);
    const eTC0 = addV(pTipC, colEdge);
    const eVR0 = addV(pValR, colEdge);
    const eVL1 = addV(pValL.clone().add(offIn), colEdge);
    const eTC1 = addV(pTipC.clone().add(offIn), colEdge);
    const eVR1 = addV(pValR.clone().add(offIn), colEdge);

    edgeIndices.push(
      eVL0, eVL1, eTC1,
      eVL0, eTC1, eTC0,
      eTC0, eTC1, eVR1,
      eTC0, eVR1, eVR0
    );
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function buildOrigamiEarGeometry(sideSign: -1 | 1, spec: EchoBatAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const h = spec.proportions.earHeight;
  const w = spec.proportions.earWidth;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const colOuter = new THREE.Color(p.earOuterPlum);
  const colShade = new THREE.Color(p.earOuterShade);
  const colPink = new THREE.Color(p.earInnerPink);
  const colPinkDeep = new THREE.Color(p.earInnerDeep);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const addV = (x: number, y: number, z: number, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const pBaseIn = [-sideSign * w * 0.36, -0.016, 0.008] as const;
  const pMidIn = [-sideSign * w * 0.32, h * 0.56, 0.010] as const;
  const pApex = [sideSign * w * 0.12, h, -0.004] as const;
  const pMidOut = [sideSign * w * 0.54, h * 0.44, 0.006] as const;
  const pBaseOut = [sideSign * w * 0.38, -0.020, -0.004] as const;

  const backDepth = -0.036;
  const pDorsalSpine = [sideSign * w * 0.06, h * 0.42, backDepth] as const;

  const pCavityCenter = [sideSign * w * 0.08, h * 0.38, -0.006] as const;
  const pPinnaBaseIn = [-sideSign * w * 0.20, 0.008, 0.003] as const;
  const pPinnaMidIn = [-sideSign * w * 0.18, h * 0.50, 0.004] as const;
  const pPinnaApex = [sideSign * w * 0.10, h * 0.80, -0.004] as const;
  const pPinnaMidOut = [sideSign * w * 0.36, h * 0.40, 0.002] as const;
  const pPinnaBaseOut = [sideSign * w * 0.22, 0.004, -0.002] as const;

  const ringOut: ReadonlyArray<readonly [number, number, number]> = [pBaseIn, pMidIn, pApex, pMidOut, pBaseOut];
  const ringIn: ReadonlyArray<readonly [number, number, number]> = [pPinnaBaseIn, pPinnaMidIn, pPinnaApex, pPinnaMidOut, pPinnaBaseOut];

  for (let i = 0; i < ringOut.length - 1; i++) {
    const a0 = addV(...ringOut[i], colOuter);
    const a1 = addV(...ringOut[i + 1], colOuter);
    const b1 = addV(...ringIn[i + 1], colShade);
    const b0 = addV(...ringIn[i], colShade);
    if (sideSign < 0) surfaceIndices.push(a0, b0, b1, a0, b1, a1);
    else surfaceIndices.push(a0, b1, b0, a0, a1, b1);
  }

  for (let i = 0; i < ringIn.length; i++) {
    const ni = (i + 1) % ringIn.length;
    const cFacet = i % 2 === 0 ? colPink : colPinkDeep;
    const vC = addV(...pCavityCenter, colPinkDeep);
    const vA = addV(...ringIn[i], cFacet);
    const vB = addV(...ringIn[ni], cFacet);
    if (sideSign < 0) surfaceIndices.push(vC, vB, vA);
    else surfaceIndices.push(vC, vA, vB);
  }

  for (let i = 0; i < ringOut.length; i++) {
    const ni = (i + 1) % ringOut.length;
    const cBack = i % 2 === 0 ? colOuter : colShade;
    const vSpine = addV(...pDorsalSpine, colShade);
    const vA = addV(ringOut[i][0], ringOut[i][1], ringOut[i][2] - 0.007, cBack);
    const vB = addV(ringOut[ni][0], ringOut[ni][1], ringOut[ni][2] - 0.007, cBack);
    if (sideSign < 0) surfaceIndices.push(vSpine, vA, vB);
    else surfaceIndices.push(vSpine, vB, vA);
  }

  for (let i = 0; i < ringOut.length - 1; i++) {
    const f0 = addV(...ringOut[i], colEdge);
    const f1 = addV(...ringOut[i + 1], colEdge);
    const b0 = addV(ringOut[i][0], ringOut[i][1], ringOut[i][2] - 0.007, colEdge);
    const b1 = addV(ringOut[i + 1][0], ringOut[i + 1][1], ringOut[i + 1][2] - 0.007, colEdge);
    if (sideSign < 0) edgeIndices.push(f0, f1, b1, f0, b1, b0);
    else edgeIndices.push(f0, b1, f1, f0, b0, b1);
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function buildInnerWingGeometry(sideSign: -1 | 1, spec: EchoBatAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const span = spec.proportions.innerWingSpan;
  const chord = spec.proportions.wingChordHeight;
  const thick = spec.proportions.paperEdgeThickness;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const colSparTop = new THREE.Color(p.wingSparTop);
  const colSparDark = new THREE.Color(p.wingSparDark);
  const colMemBright = new THREE.Color(p.wingMembraneBright);
  const colMemMid = new THREE.Color(p.wingMembraneMid);
  const colMemBack = new THREE.Color(p.wingMembraneBack);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const addV = (x: number, y: number, z: number, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const pushSidedTri = (a: number, b: number, c: number, arr: number[]) => {
    if (sideSign > 0) arr.push(a, b, c);
    else arr.push(a, c, b);
  };

  const shTop = [-sideSign * 0.015, 0.028, 0.012] as const;
  const shBot = [-sideSign * 0.020, -0.092, 0.006] as const;
  const wrPeak = [sideSign * span, 0.096, -0.010] as const;
  const wrUnder = [sideSign * span, 0.064, -0.008] as const;
  const innerArchMid = [sideSign * (span * 0.50), -0.068, -0.002] as const;
  const innerSpurTip = [sideSign * span, -chord * 0.54, -0.010] as const;

  const sparRidgeSh = [-sideSign * 0.015, 0.008, 0.028] as const;
  const sparRidgeWr = [sideSign * span, 0.078, 0.014] as const;
  const sparBackSh = [-sideSign * 0.015, 0.010, -0.016] as const;
  const sparBackWr = [sideSign * span, 0.080, -0.026] as const;

  pushSidedTri(addV(...shTop, colSparTop), addV(...sparRidgeSh, colSparTop), addV(...sparRidgeWr, colSparTop), surfaceIndices);
  pushSidedTri(addV(...shTop, colSparTop), addV(...sparRidgeWr, colSparTop), addV(...wrPeak, colSparTop), surfaceIndices);
  pushSidedTri(addV(...sparRidgeSh, colSparDark), addV(...([-sideSign * 0.015, -0.018, 0.008] as const), colSparDark), addV(...wrUnder, colSparDark), surfaceIndices);
  pushSidedTri(addV(...sparRidgeSh, colSparDark), addV(...wrUnder, colSparDark), addV(...sparRidgeWr, colSparDark), surfaceIndices);
  pushSidedTri(addV(...shTop, colSparDark), addV(...wrPeak, colSparDark), addV(...sparBackWr, colSparDark), surfaceIndices);
  pushSidedTri(addV(...shTop, colSparDark), addV(...sparBackWr, colSparDark), addV(...sparBackSh, colSparDark), surfaceIndices);

  const ribIn = [sideSign * (span - 0.016), 0.066, 0.006] as const;
  const ribCrestTop = [sideSign * span, 0.072, 0.018] as const;
  const ribOut = [sideSign * (span + 0.014), 0.064, 0.006] as const;
  const ribTip = [sideSign * span, -chord * 0.54, 0.006] as const;
  pushSidedTri(addV(...ribIn, colSparDark), addV(...ribTip, colSparDark), addV(...ribCrestTop, colSparTop), surfaceIndices);
  pushSidedTri(addV(...ribCrestTop, colSparTop), addV(...ribTip, colSparDark), addV(...ribOut, colSparTop), surfaceIndices);

  const fPts = [
    [-sideSign * 0.015, -0.012, thick * 0.5] as const,
    [shBot[0], shBot[1], shBot[2] + thick * 0.5] as const,
    [innerArchMid[0], innerArchMid[1], innerArchMid[2] + thick * 0.5] as const,
    [innerSpurTip[0], innerSpurTip[1], innerSpurTip[2] + thick * 0.5] as const,
    [wrUnder[0], wrUnder[1], wrUnder[2] + thick * 0.5] as const
  ];
  const bPts = fPts.map(([x, y, z]) => [x, y, z - thick] as const);

  pushSidedTri(addV(...fPts[0], colMemMid), addV(...fPts[1], colMemBright), addV(...fPts[2], colMemBright), surfaceIndices);
  pushSidedTri(addV(...fPts[0], colMemMid), addV(...fPts[2], colMemBright), addV(...fPts[4], colMemMid), surfaceIndices);
  pushSidedTri(addV(...fPts[4], colMemMid), addV(...fPts[2], colMemBright), addV(...fPts[3], colMemBright), surfaceIndices);

  pushSidedTri(addV(...bPts[0], colMemBack), addV(...bPts[2], colMemBack), addV(...bPts[1], colMemBack), surfaceIndices);
  pushSidedTri(addV(...bPts[0], colMemBack), addV(...bPts[4], colMemBack), addV(...bPts[2], colMemBack), surfaceIndices);
  pushSidedTri(addV(...bPts[4], colMemBack), addV(...bPts[3], colMemBack), addV(...bPts[2], colMemBack), surfaceIndices);

  for (const [i0, i1] of [[1, 2], [2, 3]] as const) {
    const ef0 = addV(...fPts[i0], colEdge);
    const ef1 = addV(...fPts[i1], colEdge);
    const eb0 = addV(...bPts[i0], colEdge);
    const eb1 = addV(...bPts[i1], colEdge);
    pushSidedTri(ef0, eb0, eb1, edgeIndices);
    pushSidedTri(ef0, eb1, ef1, edgeIndices);
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function buildOuterWingGeometry(sideSign: -1 | 1, spec: EchoBatAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const span = spec.proportions.outerWingSpan;
  const chord = spec.proportions.wingChordHeight;
  const thick = spec.proportions.paperEdgeThickness;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const colSparTop = new THREE.Color(p.wingSparTop);
  const colSparDark = new THREE.Color(p.wingSparDark);
  const colMemBright = new THREE.Color(p.wingMembraneBright);
  const colMemMid = new THREE.Color(p.wingMembraneMid);
  const colMemBack = new THREE.Color(p.wingMembraneBack);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const addV = (x: number, y: number, z: number, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const pushSidedTri = (a: number, b: number, c: number, arr: number[]) => {
    if (sideSign > 0) arr.push(a, b, c);
    else arr.push(a, c, b);
  };

  const wristTop = [-sideSign * 0.004, 0.002, 0.002] as const;
  const wristUnder = [-sideSign * 0.006, -0.032, 0.0] as const;
  const innerSpur = [-sideSign * 0.004, -0.096 - chord * 0.54, 0.0] as const;
  const midFingerTip = [sideSign * (span * 0.46), -0.096 - chord * 0.46, -0.006] as const;
  const outerSparKnee = [sideSign * (span * 0.62), -0.042, -0.010] as const;
  const outerWingTip = [sideSign * span, -0.096 - chord * 0.34, -0.018] as const;

  const arch1Mid = [sideSign * (span * 0.22), -0.096 - chord * 0.35, -0.002] as const;
  const arch2Mid = [sideSign * (span * 0.74), -0.096 - chord * 0.22, -0.012] as const;

  const kneeIn = [sideSign * (span * 0.54), -0.072, 0.004] as const;

  pushSidedTri(addV(...wristTop, colSparTop), addV(...wristUnder, colSparDark), addV(...kneeIn, colSparDark), surfaceIndices);
  pushSidedTri(addV(...wristTop, colSparTop), addV(...kneeIn, colSparDark), addV(...outerSparKnee, colSparTop), surfaceIndices);
  pushSidedTri(addV(...outerSparKnee, colSparTop), addV(...kneeIn, colSparDark), addV(...outerWingTip, colSparDark), surfaceIndices);

  const wristBack = [-sideSign * 0.004, 0.0, -0.018] as const;
  const kneeBack = [sideSign * (span * 0.60), -0.045, -0.024] as const;
  pushSidedTri(addV(...wristTop, colSparDark), addV(...outerSparKnee, colSparDark), addV(...kneeBack, colSparDark), surfaceIndices);
  pushSidedTri(addV(...wristTop, colSparDark), addV(...kneeBack, colSparDark), addV(...wristBack, colSparDark), surfaceIndices);
  pushSidedTri(addV(...outerSparKnee, colSparDark), addV(...outerWingTip, colSparDark), addV(...kneeBack, colSparDark), surfaceIndices);

  const ribL = [sideSign * (span * 0.18), -0.095, 0.014] as const;
  const ribR = [sideSign * (span * 0.27), -0.088, 0.012] as const;
  pushSidedTri(addV(...wristUnder, colSparTop), addV(...ribL, colSparDark), addV(...midFingerTip, colSparDark), surfaceIndices);
  pushSidedTri(addV(...wristUnder, colSparTop), addV(...midFingerTip, colSparDark), addV(...ribR, colSparTop), surfaceIndices);

  const pAf = [
    [wristUnder[0], wristUnder[1], thick * 0.45] as const,
    [innerSpur[0], innerSpur[1], innerSpur[2] + thick * 0.45] as const,
    [arch1Mid[0], arch1Mid[1], arch1Mid[2] + thick * 0.45] as const,
    [midFingerTip[0], midFingerTip[1], midFingerTip[2] + thick * 0.45] as const
  ];
  const pAb = pAf.map(([x, y, z]) => [x, y, z - thick * 0.9] as const);

  pushSidedTri(addV(...pAf[0], colMemMid), addV(...pAf[1], colMemBright), addV(...pAf[2], colMemBright), surfaceIndices);
  pushSidedTri(addV(...pAf[0], colMemMid), addV(...pAf[2], colMemBright), addV(...pAf[3], colMemMid), surfaceIndices);
  pushSidedTri(addV(...pAb[0], colMemBack), addV(...pAb[2], colMemBack), addV(...pAb[1], colMemBack), surfaceIndices);
  pushSidedTri(addV(...pAb[0], colMemBack), addV(...pAb[3], colMemBack), addV(...pAb[2], colMemBack), surfaceIndices);

  for (const [i0, i1] of [[1, 2], [2, 3]] as const) {
    const ef0 = addV(...pAf[i0], colEdge);
    const ef1 = addV(...pAf[i1], colEdge);
    const eb0 = addV(...pAb[i0], colEdge);
    const eb1 = addV(...pAb[i1], colEdge);
    pushSidedTri(ef0, eb0, eb1, edgeIndices);
    pushSidedTri(ef0, eb1, ef1, edgeIndices);
  }

  const pBf = [
    [wristUnder[0], wristUnder[1], thick * 0.45] as const,
    [midFingerTip[0], midFingerTip[1], midFingerTip[2] + thick * 0.45] as const,
    [arch2Mid[0], arch2Mid[1], arch2Mid[2] + thick * 0.45] as const,
    [outerWingTip[0], outerWingTip[1], outerWingTip[2] + thick * 0.45] as const,
    [kneeIn[0], kneeIn[1], kneeIn[2] + thick * 0.45] as const
  ];
  const pBb = pBf.map(([x, y, z]) => [x, y, z - thick * 0.9] as const);

  pushSidedTri(addV(...pBf[0], colMemMid), addV(...pBf[1], colMemBright), addV(...pBf[2], colMemBright), surfaceIndices);
  pushSidedTri(addV(...pBf[0], colMemMid), addV(...pBf[2], colMemBright), addV(...pBf[4], colMemMid), surfaceIndices);
  pushSidedTri(addV(...pBf[4], colMemMid), addV(...pBf[2], colMemBright), addV(...pBf[3], colMemBright), surfaceIndices);

  pushSidedTri(addV(...pBb[0], colMemBack), addV(...pBb[2], colMemBack), addV(...pBb[1], colMemBack), surfaceIndices);
  pushSidedTri(addV(...pBb[0], colMemBack), addV(...pBb[4], colMemBack), addV(...pBb[2], colMemBack), surfaceIndices);
  pushSidedTri(addV(...pBb[4], colMemBack), addV(...pBb[3], colMemBack), addV(...pBb[2], colMemBack), surfaceIndices);

  for (const [i0, i1] of [[1, 2], [2, 3]] as const) {
    const ef0 = addV(...pBf[i0], colEdge);
    const ef1 = addV(...pBf[i1], colEdge);
    const eb0 = addV(...pBb[i0], colEdge);
    const eb1 = addV(...pBb[i1], colEdge);
    pushSidedTri(ef0, eb0, eb1, edgeIndices);
    pushSidedTri(ef0, eb1, ef1, edgeIndices);
  }

  return packTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function buildTuckedClawFootGeometry(spec: EchoBatAssetSpec): THREE.BufferGeometry {
  const colPlum = new THREE.Color(spec.palette.footPlum);
  const colShade = new THREE.Color(spec.palette.footShade);
  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];

  const segs = 10;
  const rings = 4;
  const rx = 0.033;
  const rz = 0.030;

  const addV = (x: number, y: number, z: number, c: THREE.Color) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const grid: number[][] = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const y = -0.007 - 0.031 * Math.cos(theta);
    const row: number[] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const isCleft = Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) > 0.6 && v < 0.78;
      const cleftMul = isCleft ? 0.62 : 1.0;
      const x = Math.sin(a) * rx * sinT;
      const z = Math.cos(a) * rz * sinT * cleftMul;
      const c = isCleft ? colShade : Math.cos(a) > -0.1 ? colPlum : colShade;
      row.push(addV(x, y, z, c));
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

export class EchoBatRig {
  public readonly spec: EchoBatAssetSpec;
  public readonly entityId: string;
  public readonly root: THREE.Group;
  public readonly bones: Record<EchoBatBoneName, THREE.Bone>;
  public readonly sockets: Record<EchoBatSocketName, THREE.Object3D>;
  public readonly foeAnchors: Record<'strike' | 'weak' | 'head' | 'ground', THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly skinnedMesh: THREE.SkinnedMesh;
  public readonly skeleton: THREE.Skeleton;

  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap: Record<EchoBatBoneName, number>;
  private readonly restBonePositions: Record<EchoBatBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;

  private activeClip: EchoBatClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;
  private groundShadowVisible = true;

  constructor(customSpec?: DeepPartial<EchoBatAssetSpec>, entityId = 'echo-bat') {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as EchoBatAssetSpec)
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
    this.surfaceMaterial.name = 'echo_bat_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { roughness: 0.92, isCutEdge: true });
    this.cutEdgeMaterial.name = 'echo_bat_paper_cut_edge';

    const boneMap = {} as Record<EchoBatBoneName, THREE.Bone>;
    const restMap = {} as Record<EchoBatBoneName, THREE.Vector3>;
    const idxMap = {} as Record<EchoBatBoneName, number>;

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

    const socketMap = {} as Record<EchoBatSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as EchoBatSocketName;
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
      strike: mountFoeAnchor('strike', this.bones.face_panel, this.spec.sockets.sonicMouth.offset),
      weak: mountFoeAnchor('weak', this.bones.body_core, this.spec.sockets.centerMass.offset),
      head: mountFoeAnchor('head', this.bones.crown_cap, this.spec.sockets.headTop.offset),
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
    const surfFbMask: number[] = [];

    const edgePos: number[] = [];
    const edgeCol: number[] = [];
    const edgeSkinIdx: number[] = [];
    const edgeSkinWgt: number[] = [];
    const edgeFbMask: number[] = [];

    const tmpV = new THREE.Vector3();
    const partToRoot = new THREE.Matrix4();

    const appendBoundPart = (
      geom: THREE.BufferGeometry,
      boneName: EchoBatBoneName,
      localMatrix?: THREE.Matrix4,
      feedbackMask = 1.0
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
        const dstMask = isEdge ? edgeFbMask : surfFbMask;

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
          dstMask.push(feedbackMask);
        }
      }
      geom.dispose();
    };

    appendBoundPart(buildGroundShadowDisc(this.spec), 'ground_shadow', undefined, 0.0);
    appendBoundPart(buildBodyAndDorsalCrestGeometry(this.spec), 'body_core');
    appendBoundPart(buildCrownPetalCapGeometry(this.spec), 'crown_cap');

    const slantedEyePts: Array<[number, number]> = [
      [-0.036, 0.012],
      [0.036, 0.012],
      [0.031, -0.004],
      [0.014, -0.017],
      [-0.014, -0.017],
      [-0.031, -0.004]
    ];
    const creamCol = new THREE.Color(p.eyeCream);
    const faceOrigin = this.restBonePositions.face_panel;

    for (const side of ['L', 'R'] as const) {
      const sgn = side === 'L' ? -1 : 1;
      const surfPt = evalBatBodyPoint(sgn * 0.34, 0.525, prop, 0.006);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-0.08, sgn * 0.33, sgn * 0.38, 'YXZ')
      );
      m.compose(surfPt.clone().sub(faceOrigin), q, new THREE.Vector3(1, 1, 1));
      appendBoundPart(
        buildCardstockCutout(slantedEyePts, 0.005, creamCol, p.paperWhiteEdge),
        'face_panel',
        m
      );
    }

    const earMatL = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.08, -0.14, 0.26, 'YXZ'));
    const earMatR = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.08, 0.14, -0.26, 'YXZ'));
    appendBoundPart(buildOrigamiEarGeometry(-1, this.spec), 'ear_l', earMatL);
    appendBoundPart(buildOrigamiEarGeometry(1, this.spec), 'ear_r', earMatR);

    appendBoundPart(buildInnerWingGeometry(-1, this.spec), 'wing_shoulder_l');
    appendBoundPart(buildOuterWingGeometry(-1, this.spec), 'wing_outer_l');
    appendBoundPart(buildInnerWingGeometry(1, this.spec), 'wing_shoulder_r');
    appendBoundPart(buildOuterWingGeometry(1, this.spec), 'wing_outer_r');

    appendBoundPart(buildTuckedClawFootGeometry(this.spec), 'foot_l');
    appendBoundPart(buildTuckedClawFootGeometry(this.spec), 'foot_r');

    const totalPos = [...surfPos, ...edgePos];
    const totalCol = [...surfCol, ...edgeCol];
    const totalIdx = [...surfSkinIdx, ...edgeSkinIdx];
    const totalWgt = [...surfSkinWgt, ...edgeSkinWgt];
    const totalMask = [...surfFbMask, ...edgeFbMask];

    const mergedGeom = new THREE.BufferGeometry();
    mergedGeom.setAttribute('position', new THREE.Float32BufferAttribute(totalPos, 3));
    mergedGeom.setAttribute('color', new THREE.Float32BufferAttribute(totalCol, 3));
    mergedGeom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(totalIdx, 4));
    mergedGeom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(totalWgt, 4));
    mergedGeom.setAttribute('aFeedbackMask', new THREE.Float32BufferAttribute(totalMask, 1));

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
    for (const [bName, bone] of Object.entries(this.bones) as Array<[EchoBatBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
    if (!this.groundShadowVisible) {
      this.bones.ground_shadow.scale.set(0.0001, 0.0001, 0.0001);
    }
  }

  public setGroundShadowVisible(visible: boolean): void {
    this.groundShadowVisible = visible;
    this.bones.ground_shadow.scale.setScalar(visible ? 1 : 0.0001);
  }

  public isGroundShadowVisible(): boolean {
    return this.groundShadowVisible;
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

  public getActiveClip(): EchoBatClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: EchoBatClipInput = this.activeClip): number {
    return this.spec.clips[normalizeClipName(clip)].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: EchoBatClipInput, options?: PlayClipOptions): void {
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

  private syncGroundShadowScale(deltaHoverY: number, extraWide = 1.0): void {
    if (!this.groundShadowVisible) {
      this.bones.ground_shadow.scale.setScalar(0.0001);
      return;
    }
    const s = THREE.MathUtils.clamp(1.0 - deltaHoverY * 0.85, 0.72, 1.26) * extraWide;
    this.bones.ground_shadow.position.y = this.restBonePositions.ground_shadow.y;
    this.bones.ground_shadow.scale.set(s, 1.0, s);
  }

  public sampleClip(clipInput: EchoBatClipInput, timeSec: number, options?: PlayClipOptions): void {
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
        const flap = Math.sin(phase);
        const bobY = useVerticalArc ? -Math.cos(phase) * cfg.hoverBobAmp : 0;

        b.body_hover.position.y = rest.body_hover.y + bobY;
        b.body_core.rotation.x = Math.sin(phase - 0.5) * 0.06;

        const shRoll = flap * cfg.flapShoulderRad;
        const outRoll = Math.sin(phase - 0.65) * cfg.flapOuterRad;
        b.wing_shoulder_l.rotation.z = -shRoll;
        b.wing_shoulder_r.rotation.z = shRoll;
        b.wing_outer_l.rotation.z = -outRoll;
        b.wing_outer_r.rotation.z = outRoll;

        b.ear_l.rotation.z = Math.sin(phase + 0.4) * cfg.earTwitchRad;
        b.ear_r.rotation.z = -Math.sin(phase + 0.4) * cfg.earTwitchRad;
        b.crown_cap.rotation.x = -flap * 0.03;

        b.foot_l.rotation.x = Math.sin(phase - 0.4) * cfg.footSwingRad;
        b.foot_r.rotation.x = Math.sin(phase - 0.55) * cfg.footSwingRad;

        this.syncGroundShadowScale(bobY);
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const flap = Math.sin(phase);
        const bobY = useVerticalArc ? -Math.cos(phase) * cfg.hoverBobAmp : 0;

        b.body_hover.position.y = rest.body_hover.y + bobY;
        b.body_core.rotation.x = cfg.forwardPitchRad + Math.sin(phase - 0.4) * 0.08;

        const shRoll = flap * cfg.flapShoulderRad;
        const outRoll = Math.sin(phase - 0.6) * cfg.flapOuterRad;
        b.wing_shoulder_l.rotation.z = -shRoll;
        b.wing_shoulder_r.rotation.z = shRoll;
        b.wing_shoulder_l.rotation.y = -flap * 0.14;
        b.wing_shoulder_r.rotation.y = flap * 0.14;
        b.wing_outer_l.rotation.z = -outRoll;
        b.wing_outer_r.rotation.z = outRoll;

        b.ear_l.rotation.x = -0.14;
        b.ear_r.rotation.x = -0.14;
        b.foot_l.rotation.x = cfg.footTrailRad + flap * 0.10;
        b.foot_r.rotation.x = cfg.footTrailRad - flap * 0.10;

        this.syncGroundShadowScale(bobY);
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const liftY = useVerticalArc ? arc * cfg.hoverLiftY : 0;

        b.body_hover.position.y = rest.body_hover.y + liftY;
        b.body_core.rotation.z = -sign * arc * cfg.bankRollRad;
        b.body_core.rotation.y = sign * arc * 0.14;

        b.wing_shoulder_l.rotation.z = -sign * arc * cfg.asymWingRad;
        b.wing_shoulder_r.rotation.z = -sign * arc * cfg.asymWingRad;
        b.wing_outer_l.rotation.z = -sign * arc * (cfg.asymWingRad * 0.7);
        b.wing_outer_r.rotation.z = -sign * arc * (cfg.asymWingRad * 0.7);

        b.ear_l.rotation.z = -sign * arc * cfg.earLeadRad;
        b.ear_r.rotation.z = -sign * arc * cfg.earLeadRad;
        b.foot_l.rotation.z = sign * arc * 0.20;
        b.foot_r.rotation.z = sign * arc * 0.20;

        this.syncGroundShadowScale(liftY);
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.2);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;
        const riseY = useVerticalArc ? cfg.riseY * ease : 0;

        b.body_hover.position.set(tremor, rest.body_hover.y + riseY, cfg.pullBackZ * ease);
        b.body_core.rotation.x = cfg.tiltUpPitchRad * ease;
        b.body_core.scale.set(1 + 0.08 * ease, 1 - 0.05 * ease, 1 + 0.08 * ease);

        b.wing_shoulder_l.rotation.set(0.14 * ease, cfg.wingCupForwardRad * ease, -0.22 * ease);
        b.wing_shoulder_r.rotation.set(0.14 * ease, -cfg.wingCupForwardRad * ease, 0.22 * ease);
        b.wing_outer_l.rotation.y = cfg.outerFoldRad * ease;
        b.wing_outer_r.rotation.y = -cfg.outerFoldRad * ease;

        b.ear_l.rotation.x = cfg.earAlertRad * ease;
        b.ear_r.rotation.x = cfg.earAlertRad * ease;
        b.crown_cap.rotation.x = -0.10 * ease;
        b.foot_l.rotation.x = -0.28 * ease;
        b.foot_r.rotation.x = -0.28 * ease;

        this.syncGroundShadowScale(riseY);
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        let env = 0;
        if (u < cfg.strikeEndPhase) {
          env = Math.sin((u / cfg.strikeEndPhase) * Math.PI * 0.5);
        } else {
          const recU = (u - cfg.strikeEndPhase) / (1 - cfg.strikeEndPhase);
          env = Math.cos(recU * Math.PI * 0.5);
        }
        const dropY = useVerticalArc ? cfg.swoopDropY * env : 0;

        b.body_hover.position.set(0, rest.body_hover.y + dropY, cfg.lungeLocalZ * env);
        b.body_core.rotation.x = cfg.divePitchRad * env;
        b.body_core.scale.set(1 - 0.07 * env, 1 - 0.06 * env, 1 + 0.14 * env);

        b.wing_shoulder_l.rotation.set(-0.16 * env, cfg.wingSweepBackRad * env, 0.28 * env);
        b.wing_shoulder_r.rotation.set(-0.16 * env, -cfg.wingSweepBackRad * env, -0.28 * env);
        b.wing_outer_l.rotation.y = cfg.outerSnapRad * env;
        b.wing_outer_r.rotation.y = -cfg.outerSnapRad * env;

        b.ear_l.rotation.x = -0.26 * env;
        b.ear_r.rotation.x = -0.26 * env;
        b.foot_l.rotation.x = 0.40 * env;
        b.foot_r.rotation.x = 0.40 * env;

        this.syncGroundShadowScale(dropY, 1.0 + 0.08 * env);
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.66) * Math.PI);
        const liftY = useVerticalArc ? cfg.recoilLiftY * impulse : 0;

        b.body_hover.position.set(0, rest.body_hover.y + liftY, -0.042 * impulse);
        b.body_core.rotation.set(
          cfg.recoilPitchRad * impulse,
          cfg.recoilYawRad * sign * impulse,
          cfg.recoilRollRad * sign * impulse
        );
        b.body_core.scale.set(1 + 0.10 * impulse, 1 - 0.10 * impulse, 1 - 0.08 * impulse);

        b.wing_shoulder_l.rotation.set(0.22 * impulse, 0.30 * impulse, -cfg.wingFlinchRad * impulse);
        b.wing_shoulder_r.rotation.set(0.22 * impulse, -0.30 * impulse, cfg.wingFlinchRad * impulse);
        b.wing_outer_l.rotation.z = 0.42 * impulse;
        b.wing_outer_r.rotation.z = -0.42 * impulse;

        b.ear_l.rotation.x = -0.34 * impulse;
        b.ear_r.rotation.x = -0.34 * impulse;
        b.face_panel.scale.set(1.04, 0.68 + 0.32 * (1 - impulse), 1);

        this.syncGroundShadowScale(liftY);
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec) *
          cfg.flapSettleAmp;
        const bobY = useVerticalArc ? spring * 0.08 : 0;

        b.body_hover.position.y = rest.body_hover.y + bobY;
        b.body_core.rotation.x = -spring * 0.35;
        b.wing_shoulder_l.rotation.z = -spring;
        b.wing_shoulder_r.rotation.z = spring;
        b.wing_outer_l.rotation.z = -spring * 1.15;
        b.wing_outer_r.rotation.z = spring * 1.15;

        this.syncGroundShadowScale(bobY);
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.5);
        const dropY = cfg.dropToGroundY * ease;

        b.body_hover.position.y = rest.body_hover.y + dropY;
        b.body_core.rotation.set(0.14 * ease, 0, 0.05 * sign * ease);
        const [fx, fy, fz] = cfg.flatScale;
        b.body_core.scale.set(
          THREE.MathUtils.lerp(1, fx, ease),
          THREE.MathUtils.lerp(1, fy, ease),
          THREE.MathUtils.lerp(1, fz, ease)
        );

        b.wing_shoulder_l.rotation.set(0.32 * ease, -0.10 * ease, -cfg.wingSplayDropRad * ease);
        b.wing_shoulder_r.rotation.set(0.32 * ease, 0.10 * ease, cfg.wingSplayDropRad * ease);
        b.wing_outer_l.rotation.z = -0.18 * ease;
        b.wing_outer_r.rotation.z = 0.18 * ease;

        b.ear_l.rotation.z = cfg.earDroopRad * ease;
        b.ear_r.rotation.z = -cfg.earDroopRad * ease;
        b.foot_l.rotation.x = -0.78 * ease;
        b.foot_r.rotation.x = -0.78 * ease;

        this.syncGroundShadowScale(dropY * 0.35, 1.15);
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: EchoBatSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createEchoBatRig(
  customSpec?: DeepPartial<EchoBatAssetSpec>,
  entityId = 'echo-bat'
): EchoBatRig {
  return new EchoBatRig(customSpec, entityId);
}

export function createEchoBatAdapter(entityId = 'echo-bat'): ActorAdapter {
  const rig = createEchoBatRig(undefined, entityId);
  return {
    world: rig.root,
    update(state: EchoBatAdapterGameState, pawn: EchoBatAdapterPawn): void {
      rig.root.position.set(pawn.x ?? 0, pawn.y ?? 0, pawn.z ?? 0);
      rig.root.rotation.set(0, pawn.yaw ?? 0, 0);
      rig.setFacingYaw(0);

      const elapsed = state.elapsed ?? (state.tick ?? 0) / 60;
      const prog = THREE.MathUtils.clamp(pawn.progress ?? 0, 0, 1);

      let clip: EchoBatClipName = 'idle';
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

export const echoBatActor: AuthoredActor = Object.freeze({
  schema: ACTOR_ADAPTER_ABI,
  look: 'echo-bat',
  originalSource: 'src/islands/purple-bell/actors/echo-bat/EchoBatRig.ts',
  rights: 'Apache-2.0 — 100% original procedural Three.js papercraft rig',
  create: (entityId: string) => createEchoBatAdapter(entityId)
});
