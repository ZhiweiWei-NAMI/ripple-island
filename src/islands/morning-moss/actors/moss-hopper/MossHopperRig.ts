import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type MossHopperClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type MossHopperSocketName =
  | 'ground'
  | 'soleL'
  | 'soleR'
  | 'chestHit'
  | 'centerMass'
  | 'headTop'
  | 'sproutTipL'
  | 'sproutTipR';

export type MossHopperBoneName =
  | 'root_ground'
  | 'body_lift'
  | 'belly_squash'
  | 'face_panel'
  | 'crown_cap'
  | 'cap_flap_front'
  | 'cap_flap_back'
  | 'cap_flap_l'
  | 'cap_flap_r'
  | 'sprout_large_l'
  | 'sprout_small_r'
  | 'hip_l'
  | 'foot_l'
  | 'hip_r'
  | 'foot_r';

export interface MossHopperCoordinateSystem {
  up: string;
  forward: string;
  right: string;
  groundY: number;
  unit: string;
}

export interface MossHopperBoneDef {
  name: MossHopperBoneName;
  parent: MossHopperBoneName | null;
  position: [number, number, number];
}

export interface MossHopperSocketDef {
  bone: MossHopperBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface MossHopperAssetSpec {
  schema: string;
  id: string;
  displayName: string;
  island: string;
  category: string;
  coordinateSystem: MossHopperCoordinateSystem;
  palette: Record<string, string>;
  proportions: {
    bellyHeight: number;
    bellyRadiusX: number;
    bellyRadiusZ: number;
    bellyBottomY: number;
    capApexY: number;
    largeSproutLength: number;
    largeSproutWidth: number;
    smallSproutLength: number;
    smallSproutWidth: number;
    paperEdgeThickness: number;
    footRadiusX: number;
    footRadiusY: number;
    footRadiusZ: number;
    footSpacingX: number;
    footForwardZ: number;
  };
  bones: MossHopperBoneDef[];
  sockets: Record<MossHopperSocketName, MossHopperSocketDef>;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathAmp: number;
      sproutSwayRad: number;
      capFlutterRad: number;
      footSettleAmp: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      hopHeight: number;
      pitchAmpRad: number;
      strideZ: number;
      sproutBounceRad: number;
      suggestedForwardStepMeters: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      hopHeight: number;
      bankTiltRad: number;
      sproutDragRad: number;
      footStepHeight: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      crouchDropY: number;
      squashScale: [number, number, number];
      forwardPitchRad: number;
      capFlareRad: number;
      sproutFoldBackRad: number;
      footBraceZ: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      apexHeight: number;
      airPhaseEnd: number;
      launchStretch: [number, number, number];
      landSquash: [number, number, number];
      landDropY: number;
      footTuckPitchRad: number;
      sproutStreamBackRad: number;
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
      sproutWhipRad: number;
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
      sproutDroopRad: number;
      footSplayX: number;
    };
  };
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<Partial<U>>
    : T[K] extends ReadonlyArray<infer U>
      ? ReadonlyArray<Partial<U>>
      : T[K] extends object
        ? DeepPartial<T[K]>
        : T[K];
};

export interface PlayClipOptions {
  /** Turn or recoil direction sign (+1 left/CCW, -1 right/CW). Does not move world position. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical hop arc on local body_lift bone (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Game-controlled orange telegraph rim intensity in [0, 1]. Never auto-triggered by rig. */
  telegraph?: number;
  /** Game-controlled hit flash mix in [0, 1]. Never auto-triggered by rig. */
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

const DEFAULT_SPEC = assetSpecJson as unknown as MossHopperAssetSpec;
const BASE_RX = DEFAULT_SPEC.proportions.bellyRadiusX;
const BASE_RY = DEFAULT_SPEC.proportions.bellyHeight;
const BASE_RZ = DEFAULT_SPEC.proportions.bellyRadiusZ;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

const _scratchLocal = new THREE.Vector3();
const _scratchWorld = new THREE.Vector3();
const _scratchRootInv = new THREE.Matrix4();

/**
 * Deeply merges any partial custom asset override without dropping sibling clips, sockets, or bones,
 * and couples proportions.footSpacingX / footForwardZ into leg bone rest coordinates unless explicitly overridden.
 */
function resolveMossHopperSpec(custom?: DeepPartial<MossHopperAssetSpec>): MossHopperAssetSpec {
  const proportions: MossHopperAssetSpec['proportions'] = {
    ...DEFAULT_SPEC.proportions,
    ...(custom?.proportions ?? {})
  };

  const explicitBoneOverrides = new Map<MossHopperBoneName, Partial<MossHopperBoneDef>>();
  if (custom?.bones) {
    for (const b of custom.bones) {
      if (b && b.name) {
        explicitBoneOverrides.set(b.name, b);
      }
    }
  }

  const hipZRatio = 0.066 / 0.082;
  const footZRatio = 0.016 / 0.082;

  const mergedBones: MossHopperBoneDef[] = DEFAULT_SPEC.bones.map((baseBone) => {
    const ov = explicitBoneOverrides.get(baseBone.name);
    const pos: [number, number, number] = ov?.position
      ? [
          ov.position[0] ?? baseBone.position[0],
          ov.position[1] ?? baseBone.position[1],
          ov.position[2] ?? baseBone.position[2]
        ]
      : [baseBone.position[0], baseBone.position[1], baseBone.position[2]];

    if (!ov?.position) {
      if (baseBone.name === 'hip_l') {
        pos[0] = -proportions.footSpacingX;
        pos[2] = proportions.footForwardZ * hipZRatio;
      } else if (baseBone.name === 'hip_r') {
        pos[0] = proportions.footSpacingX;
        pos[2] = proportions.footForwardZ * hipZRatio;
      } else if (baseBone.name === 'foot_l' || baseBone.name === 'foot_r') {
        pos[2] = proportions.footForwardZ * footZRatio;
      }
    }

    return {
      name: baseBone.name,
      parent: ov?.parent !== undefined ? ov.parent : baseBone.parent,
      position: pos
    };
  });

  const mergedSockets = {} as Record<MossHopperSocketName, MossHopperSocketDef>;
  for (const key of Object.keys(DEFAULT_SPEC.sockets) as MossHopperSocketName[]) {
    const baseSock = DEFAULT_SPEC.sockets[key];
    const ovSock = custom?.sockets?.[key];
    mergedSockets[key] = {
      bone: (ovSock?.bone as MossHopperBoneName | undefined) ?? baseSock.bone,
      offset: ovSock?.offset
        ? [
            ovSock.offset[0] ?? baseSock.offset[0],
            ovSock.offset[1] ?? baseSock.offset[1],
            ovSock.offset[2] ?? baseSock.offset[2]
          ]
        : [baseSock.offset[0], baseSock.offset[1], baseSock.offset[2]],
      purpose: ovSock?.purpose ?? baseSock.purpose
    };
  }

  const c = custom?.clips;
  const mergedClips: MossHopperAssetSpec['clips'] = {
    idle: { ...DEFAULT_SPEC.clips.idle, ...(c?.idle ?? {}) },
    move: { ...DEFAULT_SPEC.clips.move, ...(c?.move ?? {}) },
    turn: { ...DEFAULT_SPEC.clips.turn, ...(c?.turn ?? {}) },
    charge: {
      ...DEFAULT_SPEC.clips.charge,
      ...(c?.charge ?? {}),
      squashScale: (c?.charge?.squashScale as [number, number, number] | undefined) ?? [
        ...DEFAULT_SPEC.clips.charge.squashScale
      ]
    },
    attack: {
      ...DEFAULT_SPEC.clips.attack,
      ...(c?.attack ?? {}),
      launchStretch: (c?.attack?.launchStretch as [number, number, number] | undefined) ?? [
        ...DEFAULT_SPEC.clips.attack.launchStretch
      ],
      landSquash: (c?.attack?.landSquash as [number, number, number] | undefined) ?? [
        ...DEFAULT_SPEC.clips.attack.landSquash
      ]
    },
    hit: {
      ...DEFAULT_SPEC.clips.hit,
      ...(c?.hit ?? {}),
      skewScale: (c?.hit?.skewScale as [number, number, number] | undefined) ?? [
        ...DEFAULT_SPEC.clips.hit.skewScale
      ]
    },
    recover: { ...DEFAULT_SPEC.clips.recover, ...(c?.recover ?? {}) },
    defeat: {
      ...DEFAULT_SPEC.clips.defeat,
      ...(c?.defeat ?? {}),
      flatScale: (c?.defeat?.flatScale as [number, number, number] | undefined) ?? [
        ...DEFAULT_SPEC.clips.defeat.flatScale
      ]
    }
  };

  return {
    schema: custom?.schema ?? DEFAULT_SPEC.schema,
    id: custom?.id ?? DEFAULT_SPEC.id,
    displayName: custom?.displayName ?? DEFAULT_SPEC.displayName,
    island: custom?.island ?? DEFAULT_SPEC.island,
    category: custom?.category ?? DEFAULT_SPEC.category,
    coordinateSystem: {
      ...DEFAULT_SPEC.coordinateSystem,
      ...(custom?.coordinateSystem ?? {})
    },
    palette: Object.fromEntries(
      Object.entries({
        ...DEFAULT_SPEC.palette,
        ...(custom?.palette ?? {})
      }).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    ),
    proportions,
    bones: mergedBones,
    sockets: mergedSockets,
    clips: mergedClips
  };
}

function setVertexColorBuffer(
  geom: THREE.BufferGeometry,
  colorFn: (index: number, pos: THREE.Vector3) => THREE.Color
): void {
  const posAttr = geom.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const c = colorFn(i, v);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function attachPaperShaderHooks(
  mat: THREE.MeshStandardMaterial,
  uniforms: SurfaceUniforms,
  cacheKey: string
): void {
  mat.userData.surfaceUniforms = uniforms;
  mat.customProgramCacheKey = () => cacheKey;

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
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.1);
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.55;
      }
      if (uHitFlash > 0.001) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
      }
      #include <dithering_fragment>
      `
    );
  };

  const baseClone = mat.clone.bind(mat);
  mat.clone = () => {
    const cloned = baseClone();
    const srcU = (mat.userData.surfaceUniforms as SurfaceUniforms | undefined) ?? uniforms;
    const clonedUniforms: SurfaceUniforms = {
      uTelegraph: { value: srcU.uTelegraph.value },
      uHitFlash: { value: srcU.uHitFlash.value },
      uTelegraphColor: { value: srcU.uTelegraphColor.value.clone() },
      uHitFlashColor: { value: srcU.uHitFlashColor.value.clone() }
    };
    attachPaperShaderHooks(cloned, clonedUniforms, cacheKey);
    return cloned;
  };
}

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: { flatShading: boolean; roughness: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.02
  });

  const cacheKey = opts.flatShading
    ? 'moss-hopper-paper-surface-flat-v1'
    : 'moss-hopper-paper-edge-smooth-v1';
  attachPaperShaderHooks(mat, uniforms, cacheKey);
  return mat;
}

function getBoneRestVec(spec: MossHopperAssetSpec, boneName: MossHopperBoneName): THREE.Vector3 {
  const found = spec.bones.find((b) => b.name === boneName);
  return found
    ? new THREE.Vector3(found.position[0], found.position[1], found.position[2])
    : new THREE.Vector3();
}

/**
 * Evaluates the plump pear-mochi dark moss body surface in local belly_squash space.
 */
function evalBellyPoint(
  yawRad: number,
  vNorm: number,
  prop: MossHopperAssetSpec['proportions'],
  radialAdd = 0,
  facetRipple = true,
  bodyLiftY = 0.22
): THREE.Vector3 {
  const yWorld = prop.bellyBottomY + vNorm * prop.bellyHeight;
  const yLocal = yWorld - bodyLiftY;

  let profile = 0;
  if (vNorm <= 0.001 || vNorm >= 0.999) {
    profile = 0;
  } else {
    const baseRound = Math.sin(Math.pow(vNorm, 0.64) * Math.PI);
    const lowerPlump = 1.0 + 0.13 * Math.exp(-Math.pow((vNorm - 0.30) / 0.24, 2));
    profile = baseRound * lowerPlump * 0.92;
  }

  const facet = facetRipple ? 1.0 + 0.015 * Math.cos(yawRad * 7.0) : 1.0;
  const rx = prop.bellyRadiusX * profile * facet + (profile > 0.02 ? radialAdd : 0);
  const rz = prop.bellyRadiusZ * profile * facet + (profile > 0.02 ? radialAdd : 0);
  const zBias = Math.sin(vNorm * Math.PI) * 0.012 * (prop.bellyRadiusZ / BASE_RZ);

  return new THREE.Vector3(
    Math.sin(yawRad) * rx,
    yLocal + (vNorm >= 0.999 ? radialAdd : vNorm <= 0.001 ? -radialAdd * 0.25 : 0),
    Math.cos(yawRad) * rz + zBias
  );
}

/**
 * Plump faceted dark-moss belly mesh (168 triangles, watertight closed).
 */
function buildBellyGeometry(spec: MossHopperAssetSpec): THREE.BufferGeometry {
  const radialSegs = 14;
  const rings = 7;
  const positions: number[] = [];
  const indices: number[] = [];
  const liftY = getBoneRestVec(spec, 'body_lift').y;

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const twist = (r % 2) * (Math.PI / (radialSegs * 3.4));
    for (let s = 0; s < radialSegs; s++) {
      const yaw = (s / radialSegs) * Math.PI * 2 + twist;
      if (r === 0 || r === rings) {
        if (s === 0) {
          const pole = evalBellyPoint(0, v, spec.proportions, 0, false, liftY);
          positions.push(pole.x, pole.y, pole.z);
        }
      } else {
        const p = evalBellyPoint(yaw, v, spec.proportions, 0, true, liftY);
        positions.push(p.x, p.y, p.z);
      }
    }
  }

  // Vertex indexing: 0 = bottom pole; rings 1..(rings-1) start at 1 + (r-1)*radialSegs; last = top pole
  const bottomPole = 0;
  const ringStart = (r: number) => 1 + (r - 1) * radialSegs;
  const topPole = 1 + (rings - 1) * radialSegs;

  for (let s = 0; s < radialSegs; s++) {
    const sn = (s + 1) % radialSegs;
    indices.push(bottomPole, ringStart(1) + sn, ringStart(1) + s);
  }
  for (let r = 1; r < rings - 1; r++) {
    const rA = ringStart(r);
    const rB = ringStart(r + 1);
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      indices.push(rA + s, rA + sn, rB + sn, rA + s, rB + sn, rB + s);
    }
  }
  const lastRing = ringStart(rings - 1);
  for (let s = 0; s < radialSegs; s++) {
    const sn = (s + 1) % radialSegs;
    indices.push(lastRing + s, lastRing + sn, topPole);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);

  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colTop = new THREE.Color(spec.palette.bellyMossTop);
  const colMid = new THREE.Color(spec.palette.bellyMossMid);
  const colShadow = new THREE.Color(spec.palette.bellyMossShadow);
  const minLocalY = spec.proportions.bellyBottomY - liftY;
  const spanY = Math.max(0.05, spec.proportions.bellyHeight);
  const spanZ = Math.max(0.05, spec.proportions.bellyRadiusZ * 1.5);

  setVertexColorBuffer(nonIndexed, (_i, pos) => {
    const hNorm = THREE.MathUtils.clamp((pos.y - minLocalY) / spanY, 0, 1);
    const backShade = THREE.MathUtils.clamp((-pos.z + spanZ * 0.3) / spanZ, 0, 1) * 0.20;
    const c = colShadow.clone().lerp(colMid, THREE.MathUtils.clamp(hNorm * 1.45, 0, 1));
    if (hNorm > 0.5) {
      c.lerp(colTop, (hNorm - 0.5) * 1.35);
    }
    c.lerp(colShadow, backShade);
    return c;
  });

  return nonIndexed;
}

/**
 * Cohesive olive crown cap dome base anchored to proportions.capApexY (60 triangles).
 */
function buildCrownDomeGeometry(spec: MossHopperAssetSpec): THREE.BufferGeometry {
  const radialSegs = 12;
  const vLevels = [0.72, 0.84, 0.94];
  const positions: number[] = [];
  const indices: number[] = [];

  const liftY = getBoneRestVec(spec, 'body_lift').y;
  const crownVec = getBoneRestVec(spec, 'crown_cap');
  const bellyTopWorld = spec.proportions.bellyBottomY + spec.proportions.bellyHeight;
  const rimWorldY = spec.proportions.bellyBottomY + 0.72 * spec.proportions.bellyHeight;
  const heightSpan = Math.max(0.02, bellyTopWorld - rimWorldY);
  const targetSpan = Math.max(0.02, spec.proportions.capApexY - rimWorldY);
  const domeScaleY = targetSpan / heightSpan;

  for (let r = 0; r < vLevels.length; r++) {
    const v = vLevels[r];
    for (let s = 0; s < radialSegs; s++) {
      const yaw = (s / radialSegs) * Math.PI * 2;
      const domePad = v >= 0.84 ? 0.018 : 0.012;
      const pBelly = evalBellyPoint(yaw, v, spec.proportions, domePad, false, liftY);
      const worldY = rimWorldY + (pBelly.y + liftY - rimWorldY) * domeScaleY;
      positions.push(
        pBelly.x - crownVec.x,
        worldY - liftY - crownVec.y,
        pBelly.z - crownVec.z
      );
    }
  }

  // Single sealed apex vertex anchored directly at proportions.capApexY
  const apexIdx = vLevels.length * radialSegs;
  positions.push(0, spec.proportions.capApexY - liftY - crownVec.y, 0);

  for (let r = 0; r < vLevels.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      const a = r * radialSegs + s;
      const b = r * radialSegs + sn;
      const c = (r + 1) * radialSegs + sn;
      const d = (r + 1) * radialSegs + s;
      indices.push(a, b, c, a, c, d);
    }
  }
  const topRingBase = (vLevels.length - 1) * radialSegs;
  for (let s = 0; s < radialSegs; s++) {
    const sn = (s + 1) % radialSegs;
    indices.push(topRingBase + s, topRingBase + sn, apexIdx);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colBright = new THREE.Color(spec.palette.capLeafBright);
  const colMid = new THREE.Color(spec.palette.capLeafMid);
  const domeMinY = rimWorldY - liftY - crownVec.y;
  setVertexColorBuffer(nonIndexed, (_i, pos) => {
    const t = THREE.MathUtils.clamp((pos.y - domeMinY) / targetSpan, 0, 1);
    return colMid.clone().lerp(colBright, t);
  });

  return nonIndexed;
}

/**
 * Builds a two-material die-cut cardstock cutout without unused UV attributes:
 * Group 0 -> colored front/back paper face (surfaceMaterial)
 * Group 1 -> warm paper-white perimeter cut edge (cutEdgeMaterial)
 */
function buildCardstockCutout(
  outlinePts: Array<[number, number]>,
  thickness: number,
  faceColorFn: (pos: THREE.Vector3) => THREE.Color,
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
  extruded.deleteAttribute('uv');
  extruded.computeVertexNormals();

  const edgeCol = new THREE.Color(edgeColorHex);
  const posAttr = extruded.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);

  const isEdgeVertex = new Uint8Array(posAttr.count);
  for (const grp of extruded.groups) {
    if (grp.materialIndex === 1) {
      for (let i = grp.start; i < grp.start + grp.count; i++) {
        const vertIdx = extruded.index ? extruded.index.getX(i) : i;
        isEdgeVertex[vertIdx] = 1;
      }
    }
  }

  const v = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const c = isEdgeVertex[i] ? edgeCol : faceColorFn(v);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  extruded.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return extruded;
}

/**
 * Builds a single 3D curved & center-creased scalloped leaf lobe for the crown leaf-cap.
 * Upper root blends seamlessly into the crown dome; lower hanging scalloped margin exposes
 * crisp warm paper-white die-cut edges. Exact 40 triangles per lobe (28 surface + 12 cut edge), watertight closed.
 */
function buildCapLeafLobeGeometry(
  opts: {
    length: number;
    halfWidth: number;
    droopAngleRad: number;
    archRadius: number;
    creaseDepth: number;
    thickness: number;
  },
  colTop: THREE.Color,
  colTip: THREE.Color,
  colInner: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const addV = (p: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const widthProfile = [0.0, 0.80, 1.0, 0.68, 0.0];
  const sValues = [0.0, 0.28, 0.56, 0.80, 1.0];

  const outerRings: number[][] = [];
  const innerRings: number[][] = [];
  const rootWallOut: number[][] = [];
  const rootWallIn: number[][] = [];
  const edgeOuterRings: number[][] = [];
  const edgeInnerRings: number[][] = [];

  for (let i = 0; i < sValues.length; i++) {
    const s = sValues[i];
    const theta = s * opts.droopAngleRad;
    const r = opts.archRadius;
    const centerZ = Math.sin(theta) * r * 1.04 + s * opts.length * 0.34;
    const centerY = -(1 - Math.cos(theta)) * r - Math.pow(s, 1.32) * opts.length * 0.50;
    const outNormal = new THREE.Vector3(0, Math.cos(theta * 0.85), Math.sin(theta * 0.85) + 0.36).normalize();

    const cOuter = colTop.clone().lerp(colTip, Math.pow(s, 1.15));
    const hw = opts.halfWidth * widthProfile[i];
    const crease = Math.sin(s * Math.PI) * opts.creaseDepth;

    if (i === 0 || i === sValues.length - 1) {
      const pBase = new THREE.Vector3(0, centerY, centerZ);
      const pOut = pBase.clone().addScaledVector(outNormal, opts.thickness * 0.5);
      const pIn = pBase.clone().addScaledVector(outNormal, -opts.thickness * 0.5);
      outerRings.push([addV(pOut, cOuter)]);
      innerRings.push([addV(pIn, colInner)]);
      if (i === 0) {
        rootWallOut.push([addV(pOut, cOuter)]);
        rootWallIn.push([addV(pIn, colInner)]);
        edgeOuterRings.push([]);
        edgeInnerRings.push([]);
      } else {
        rootWallOut.push([]);
        rootWallIn.push([]);
        edgeOuterRings.push([addV(pOut, colEdge)]);
        edgeInnerRings.push([addV(pIn, colEdge)]);
      }
    } else {
      const pC = new THREE.Vector3(0, centerY, centerZ).addScaledVector(outNormal, crease);
      const pL = new THREE.Vector3(-hw, centerY - hw * 0.10, centerZ - hw * 0.14);
      const pR = new THREE.Vector3(hw, centerY - hw * 0.10, centerZ - hw * 0.14);

      const pLOut = pL.clone().addScaledVector(outNormal, opts.thickness * 0.5);
      const pCOut = pC.clone().addScaledVector(outNormal, opts.thickness * 0.5);
      const pROut = pR.clone().addScaledVector(outNormal, opts.thickness * 0.5);

      const pLIn = pL.clone().addScaledVector(outNormal, -opts.thickness * 0.5);
      const pCIn = pC.clone().addScaledVector(outNormal, -opts.thickness * 0.5);
      const pRIn = pR.clone().addScaledVector(outNormal, -opts.thickness * 0.5);

      const midShade = cOuter.clone().offsetHSL(0, 0.01, 0.03);
      outerRings.push([addV(pLOut, cOuter), addV(pCOut, midShade), addV(pROut, cOuter)]);
      innerRings.push([addV(pLIn, colInner), addV(pCIn, colInner), addV(pRIn, colInner)]);

      if (i === 1) {
        rootWallOut.push([addV(pLOut, cOuter), addV(pROut, cOuter)]);
        rootWallIn.push([addV(pLIn, colInner), addV(pRIn, colInner)]);
      } else {
        rootWallOut.push([]);
        rootWallIn.push([]);
      }
      edgeOuterRings.push([addV(pLOut, colEdge), addV(pROut, colEdge)]);
      edgeInnerRings.push([addV(pLIn, colEdge), addV(pRIn, colEdge)]);
    }
  }

  const stitchSurface = (rings: number[][], flip: boolean) => {
    const r0 = rings[0][0];
    const [r1L, r1C, r1R] = rings[1];
    if (!flip) {
      surfaceIndices.push(r0, r1L, r1C, r0, r1C, r1R);
    } else {
      surfaceIndices.push(r0, r1C, r1L, r0, r1R, r1C);
    }
    for (let b = 1; b <= 2; b++) {
      const [aL, aC, aR] = rings[b];
      const [bL, bC, bR] = rings[b + 1];
      if (!flip) {
        surfaceIndices.push(aL, bL, bC, aL, bC, aC);
        surfaceIndices.push(aC, bC, bR, aC, bR, aR);
      } else {
        surfaceIndices.push(aL, bC, bL, aL, aC, bC);
        surfaceIndices.push(aC, bR, bC, aC, aR, bR);
      }
    }
    const [r3L, r3C, r3R] = rings[3];
    const r4 = rings[4][0];
    if (!flip) {
      surfaceIndices.push(r3L, r4, r3C, r3C, r4, r3R);
    } else {
      surfaceIndices.push(r3L, r3C, r4, r3C, r3R, r4);
    }
  };

  stitchSurface(outerRings, false);
  stitchSurface(innerRings, true);

  // Upper root side seal (i = 0 -> 1) uses olive leaf surface color so top dome has zero stray white lines
  surfaceIndices.push(
    rootWallOut[0][0], rootWallIn[0][0], rootWallIn[1][0],
    rootWallOut[0][0], rootWallIn[1][0], rootWallOut[1][0],
    rootWallOut[0][0], rootWallOut[1][1], rootWallIn[1][1],
    rootWallOut[0][0], rootWallIn[1][1], rootWallIn[0][0]
  );

  // Lower overhanging scalloped margin (i = 1 -> 4) exposes crisp warm paper-white die-cut edges (12 tris)
  const leftChainOut = [edgeOuterRings[1][0], edgeOuterRings[2][0], edgeOuterRings[3][0], edgeOuterRings[4][0]];
  const leftChainIn = [edgeInnerRings[1][0], edgeInnerRings[2][0], edgeInnerRings[3][0], edgeInnerRings[4][0]];
  for (let i = 0; i < 3; i++) {
    edgeIndices.push(
      leftChainOut[i], leftChainIn[i], leftChainIn[i + 1],
      leftChainOut[i], leftChainIn[i + 1], leftChainOut[i + 1]
    );
  }

  const rightChainOut = [edgeOuterRings[1][1], edgeOuterRings[2][1], edgeOuterRings[3][1], edgeOuterRings[4][0]];
  const rightChainIn = [edgeInnerRings[1][1], edgeInnerRings[2][1], edgeInnerRings[3][1], edgeInnerRings[4][0]];
  for (let i = 0; i < 3; i++) {
    edgeIndices.push(
      rightChainOut[i], rightChainOut[i + 1], rightChainIn[i + 1],
      rightChainOut[i], rightChainIn[i + 1], rightChainIn[i]
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex([...surfaceIndices, ...edgeIndices]);
  geom.clearGroups();
  geom.addGroup(0, surfaceIndices.length, 0);
  geom.addGroup(surfaceIndices.length, edgeIndices.length, 1);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a watertight closed upright V-folded asymmetric sprout leaf bud with bright midrib vein
 * and warm paper-white die-cut edge border (52 triangles per sprout, 0 open edges).
 */
function buildSproutLeafGeometry(
  length: number,
  maxWidth: number,
  thickness: number,
  foldDepth: number,
  colBase: THREE.Color,
  colMid: THREE.Color,
  colBright: THREE.Color,
  colVein: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const stations = [
    { t: -0.05, w: 0.0, archZ: 0.002, fold: 0.0 },
    { t: 0.14, w: 0.024, archZ: -0.002, fold: 0.006 },
    { t: 0.36, w: maxWidth * 0.45, archZ: -0.010, fold: foldDepth * 0.78 },
    { t: 0.60, w: maxWidth * 0.53, archZ: -0.022, fold: foldDepth },
    { t: 0.82, w: maxWidth * 0.36, archZ: -0.036, fold: foldDepth * 0.68 },
    { t: 1.0, w: 0.0, archZ: -0.048, fold: 0.0 }
  ];

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const addV = (x: number, y: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const frontRings: number[][] = [];
  const backRings: number[][] = [];
  const edgeFront: number[][] = [];
  const edgeBack: number[][] = [];

  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const y = st.t * length;
    const tPos = THREE.MathUtils.clamp(st.t, 0, 1);
    const leftBladeCol = colMid.clone().lerp(colBright, Math.pow(tPos, 0.82));
    const rightBladeCol = colBase.clone().lerp(colMid, Math.pow(tPos, 0.75));
    const midVeinCol = colBase.clone().lerp(colVein, THREE.MathUtils.clamp(tPos * 1.35, 0, 1));

    if (i === 0 || i === stations.length - 1) {
      const f = addV(0, y, st.archZ + thickness * 0.5, i === 0 ? colBase : leftBladeCol);
      const b = addV(0, y, st.archZ - thickness * 0.5, i === 0 ? colBase : rightBladeCol);
      frontRings.push([f]);
      backRings.push([b]);
      edgeFront.push([addV(0, y, st.archZ + thickness * 0.5, colEdge)]);
      edgeBack.push([addV(0, y, st.archZ - thickness * 0.5, colEdge)]);
    } else {
      const fL = addV(-st.w, y, st.archZ + st.fold + thickness * 0.5, leftBladeCol);
      const fC = addV(0, y, st.archZ - st.fold * 0.42 + thickness * 0.5, midVeinCol);
      const fR = addV(st.w, y, st.archZ + st.fold + thickness * 0.5, rightBladeCol);

      const bL = addV(-st.w, y, st.archZ + st.fold - thickness * 0.5, rightBladeCol);
      const bC = addV(0, y, st.archZ - st.fold * 0.42 - thickness * 0.5, colBase);
      const bR = addV(st.w, y, st.archZ + st.fold - thickness * 0.5, rightBladeCol);

      frontRings.push([fL, fC, fR]);
      backRings.push([bL, bC, bR]);

      edgeFront.push([
        addV(-st.w, y, st.archZ + st.fold + thickness * 0.5, colEdge),
        addV(st.w, y, st.archZ + st.fold + thickness * 0.5, colEdge)
      ]);
      edgeBack.push([
        addV(-st.w, y, st.archZ + st.fold - thickness * 0.5, colEdge),
        addV(st.w, y, st.archZ + st.fold - thickness * 0.5, colEdge)
      ]);
    }
  }

  const stitchFace = (rings: number[][], flip: boolean) => {
    const rootTip = rings[0][0];
    const [firstL, firstC, firstR] = rings[1];
    if (!flip) {
      surfaceIndices.push(rootTip, firstC, firstL, rootTip, firstR, firstC);
    } else {
      surfaceIndices.push(rootTip, firstL, firstC, rootTip, firstC, firstR);
    }

    for (let b = 1; b < stations.length - 2; b++) {
      const [aL, aC, aR] = rings[b];
      const [bL, bC, bR] = rings[b + 1];
      if (!flip) {
        surfaceIndices.push(aL, aC, bC, aL, bC, bL);
        surfaceIndices.push(aC, aR, bR, aC, bR, bC);
      } else {
        surfaceIndices.push(aL, bC, aC, aL, bL, bC);
        surfaceIndices.push(aC, bR, aR, aC, bC, bR);
      }
    }

    const [lastL, lastC, lastR] = rings[stations.length - 2];
    const tip = rings[stations.length - 1][0];
    if (!flip) {
      surfaceIndices.push(lastL, lastC, tip, lastC, lastR, tip);
    } else {
      surfaceIndices.push(lastL, tip, lastC, lastC, tip, lastR);
    }
  };

  stitchFace(frontRings, false);
  stitchFace(backRings, true);

  for (let i = 0; i < stations.length - 1; i++) {
    const lf0 = edgeFront[i][0];
    const lb0 = edgeBack[i][0];
    const lf1 = edgeFront[i + 1][0];
    const lb1 = edgeBack[i + 1][0];
    edgeIndices.push(lf0, lf1, lb1, lf0, lb1, lb0);

    const rf0 = i === 0 ? edgeFront[0][0] : edgeFront[i][1];
    const rb0 = i === 0 ? edgeBack[0][0] : edgeBack[i][1];
    const rf1 = i + 1 === stations.length - 1 ? edgeFront[i + 1][0] : edgeFront[i + 1][1];
    const rb1 = i + 1 === stations.length - 1 ? edgeBack[i + 1][0] : edgeBack[i + 1][1];
    edgeIndices.push(rf0, rb1, rf1, rf0, rb0, rb1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex([...surfaceIndices, ...edgeIndices]);
  geom.clearGroups();
  geom.addGroup(0, surfaceIndices.length, 0);
  geom.addGroup(surfaceIndices.length, edgeIndices.length, 1);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a watertight plump flat-soled papercraft foot with true planar sole resting flush on y = 0
 * (60 triangles per foot, 0 open boundary edges).
 */
function buildStubbyFootGeometry(spec: MossHopperAssetSpec): THREE.BufferGeometry {
  const { footRadiusX: rx, footRadiusY: ry, footRadiusZ: rz } = spec.proportions;
  const segs = 10;
  const positions: number[] = [];
  const indices: number[] = [];

  // Vertex 0: bottom sole center pole at (0, 0, 0)
  positions.push(0, 0, 0);

  // 3 profile rings: flat sole outer rim (y=0), plump mid-foot bulge, upper ankle dome
  const ringSpecs = [
    { y: 0.0, prof: 0.76, zShift: 0.004 },
    { y: ry * 0.85, prof: 1.0, zShift: 0.012 },
    { y: ry * 1.65, prof: 0.68, zShift: 0.006 }
  ];

  for (const rs of ringSpecs) {
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const forwardBias = Math.cos(a) > 0 ? 1.10 : 0.88;
      positions.push(
        Math.sin(a) * rx * rs.prof,
        rs.y,
        Math.cos(a) * rz * rs.prof * forwardBias + rs.zShift
      );
    }
  }

  // Final vertex: top ankle center pole
  const topPole = 1 + ringSpecs.length * segs;
  positions.push(0, ry * 2.02, 0);

  const ringBase = (rIdx: number) => 1 + rIdx * segs;

  // Flat sole bottom fan (downward normal -Y)
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    indices.push(0, ringBase(0) + sn, ringBase(0) + s);
  }

  // Side bands
  for (let r = 0; r < ringSpecs.length - 1; r++) {
    const rA = ringBase(r);
    const rB = ringBase(r + 1);
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      indices.push(rA + s, rA + sn, rB + sn, rA + s, rB + sn, rB + s);
    }
  }

  // Top dome fan (upward normal +Y)
  const lastRing = ringBase(ringSpecs.length - 1);
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    indices.push(lastRing + s, lastRing + sn, topPole);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colLight = new THREE.Color(spec.palette.footMossLight);
  const colSole = new THREE.Color(spec.palette.footMossSole);
  const spanY = Math.max(0.01, ry * 1.9);
  setVertexColorBuffer(nonIndexed, (_i, pos) => {
    const t = THREE.MathUtils.clamp(pos.y / spanY, 0, 1);
    return colSole.clone().lerp(colLight, Math.pow(t, 0.65));
  });

  return nonIndexed;
}

interface ClearanceSample {
  mesh: THREE.Mesh;
  localPoints: THREE.Vector3[];
}

function extractLowestVertices(mesh: THREE.Mesh, maxKeep: number): THREE.Vector3[] {
  const posAttr = mesh.geometry.getAttribute('position');
  const uniqueMap = new Map<string, THREE.Vector3>();
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, new THREE.Vector3(x, y, z));
    }
  }
  return Array.from(uniqueMap.values())
    .sort((a, b) => a.y - b.y)
    .slice(0, maxKeep);
}

export class MossHopperRig {
  public readonly spec: MossHopperAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<MossHopperBoneName, THREE.Bone>;
  public readonly sockets: Record<MossHopperSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<MossHopperBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly clearanceSamples: ClearanceSample[] = [];

  private activeClip: MossHopperClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: DeepPartial<MossHopperAssetSpec>) {
    this.spec = resolveMossHopperSpec(customSpec);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { flatShading: true, roughness: 0.90 });
    this.surfaceMaterial.name = 'moss_hopper_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { flatShading: false, roughness: 0.94 });
    this.cutEdgeMaterial.name = 'moss_hopper_paper_cut_edge';

    const boneMap = {} as Record<MossHopperBoneName, THREE.Bone>;
    const restMap = {} as Record<MossHopperBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<MossHopperSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as MossHopperSocketName;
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

    const rxScale = prop.bellyRadiusX / BASE_RX;
    const ryScale = prop.bellyHeight / BASE_RY;
    const rzScale = prop.bellyRadiusZ / BASE_RZ;
    const avgHorizScale = (rxScale + rzScale) * 0.5;

    // 1. Plump dark-moss faceted pear-mochi belly
    const bellyMesh = new THREE.Mesh(this.trackGeometry(buildBellyGeometry(this.spec)), this.surfaceMaterial);
    bellyMesh.name = 'part_belly_core';
    bellyMesh.castShadow = true;
    bellyMesh.receiveShadow = true;
    this.bones.belly_squash.add(bellyMesh);

    // 2. Front cut-paper cream oval eyes & gentle crescent smile in local face_panel coordinates
    const ovalEyePts: Array<[number, number]> = [];
    const eyeSegs = 12;
    const eyeRx = 0.022 * avgHorizScale;
    const eyeRy = 0.037 * ryScale;
    for (let i = 0; i < eyeSegs; i++) {
      const a = (i / eyeSegs) * Math.PI * 2;
      ovalEyePts.push([Math.cos(a) * eyeRx, Math.sin(a) * eyeRy]);
    }
    const creamCol = new THREE.Color(p.faceCreamCutout);
    const faceCutThickness = prop.paperEdgeThickness * 0.62;
    const eyeGeom = this.trackGeometry(
      buildCardstockCutout(ovalEyePts, faceCutThickness, () => creamCol, p.paperWhiteEdge)
    );

    // Reference anchor relative to default face_panel so translating bones.face_panel moves the face
    const baseFaceRef = new THREE.Vector3(
      0,
      DEFAULT_SPEC.bones[3].position[1] * ryScale,
      DEFAULT_SPEC.bones[3].position[2] * rzScale
    );
    const liftY = this.restBonePositions.body_lift.y;
    const eyeSurfL = evalBellyPoint(-0.33, 0.515, prop, 0.0045, true, liftY).sub(baseFaceRef);
    const eyeSurfR = evalBellyPoint(0.33, 0.515, prop, 0.0045, true, liftY).sub(baseFaceRef);

    const eyeL = new THREE.Mesh(eyeGeom, twoMats);
    eyeL.name = 'part_front_eye_l';
    eyeL.position.copy(eyeSurfL);
    eyeL.rotation.set(-0.12, -0.33, 0.03);

    const eyeR = new THREE.Mesh(eyeGeom, twoMats);
    eyeR.name = 'part_front_eye_r';
    eyeR.position.copy(eyeSurfR);
    eyeR.rotation.set(-0.12, 0.33, -0.03);

    const sW = avgHorizScale;
    const sH = ryScale;
    const smilePts: Array<[number, number]> = [
      [-0.031 * sW, 0.008 * sH],
      [-0.018 * sW, -0.005 * sH],
      [0.0, -0.009 * sH],
      [0.018 * sW, -0.005 * sH],
      [0.031 * sW, 0.008 * sH],
      [0.023 * sW, 0.014 * sH],
      [0.011 * sW, 0.002 * sH],
      [0.0, -0.001 * sH],
      [-0.011 * sW, 0.002 * sH],
      [-0.023 * sW, 0.014 * sH]
    ];
    const smileGeom = this.trackGeometry(
      buildCardstockCutout(smilePts, faceCutThickness, () => creamCol, p.paperWhiteEdge)
    );
    const smileSurf = evalBellyPoint(0.0, 0.442, prop, 0.005, true, liftY).sub(baseFaceRef);
    const smileMesh = new THREE.Mesh(smileGeom, twoMats);
    smileMesh.name = 'part_front_smile';
    smileMesh.position.copy(smileSurf);
    smileMesh.rotation.x = -0.08;

    this.bones.face_panel.add(eyeL, eyeR, smileMesh);

    // 3. Cohesive olive crown cap dome + scalloped leaf lobes hinged directly on their flap bones
    const crownDomeMesh = new THREE.Mesh(
      this.trackGeometry(buildCrownDomeGeometry(this.spec)),
      this.surfaceMaterial
    );
    crownDomeMesh.name = 'part_cap_dome_base';
    crownDomeMesh.castShadow = true;
    crownDomeMesh.receiveShadow = true;
    this.bones.crown_cap.add(crownDomeMesh);

    const colCapBright = new THREE.Color(p.capLeafBright);
    const colCapMid = new THREE.Color(p.capLeafMid);
    const colCapShade = new THREE.Color(p.capLeafShade);
    const colEdge = new THREE.Color(p.paperWhiteEdge);

    const frontLobeGeom = this.trackGeometry(
      buildCapLeafLobeGeometry(
        {
          length: 0.142 * ryScale,
          halfWidth: 0.090 * avgHorizScale,
          droopAngleRad: 0.88,
          archRadius: 0.122 * avgHorizScale,
          creaseDepth: 0.009 * avgHorizScale,
          thickness: prop.paperEdgeThickness
        },
        colCapBright,
        colCapMid,
        colCapShade,
        colEdge
      )
    );

    const sideLobeGeom = this.trackGeometry(
      buildCapLeafLobeGeometry(
        {
          length: 0.164 * ryScale,
          halfWidth: 0.102 * avgHorizScale,
          droopAngleRad: 0.94,
          archRadius: 0.126 * avgHorizScale,
          creaseDepth: 0.011 * avgHorizScale,
          thickness: prop.paperEdgeThickness
        },
        colCapBright,
        colCapMid,
        colCapShade,
        colEdge
      )
    );

    const backLobeGeom = this.trackGeometry(
      buildCapLeafLobeGeometry(
        {
          length: 0.192 * ryScale,
          halfWidth: 0.106 * avgHorizScale,
          droopAngleRad: 1.00,
          archRadius: 0.130 * avgHorizScale,
          creaseDepth: 0.011 * avgHorizScale,
          thickness: prop.paperEdgeThickness
        },
        colCapMid,
        colCapShade,
        colCapShade,
        colEdge
      )
    );

    const backUpperBractGeom = this.trackGeometry(
      buildCapLeafLobeGeometry(
        {
          length: 0.132 * ryScale,
          halfWidth: 0.086 * avgHorizScale,
          droopAngleRad: 0.78,
          archRadius: 0.114 * avgHorizScale,
          creaseDepth: 0.009 * avgHorizScale,
          thickness: prop.paperEdgeThickness * 0.95
        },
        colCapBright,
        colCapMid,
        colCapShade,
        colEdge
      )
    );

    // Pure local attachment relative to parent hinge bone (no parent-offset cancellation!)
    const attachLocalLobe = (
      geom: THREE.BufferGeometry,
      parentBone: THREE.Bone,
      localOffset: [number, number, number],
      yawRad: number,
      pitchAdjust = 0,
      name = 'part_cap_lobe'
    ) => {
      const m = new THREE.Mesh(geom, twoMats);
      m.name = name;
      m.position.set(
        localOffset[0] * rxScale,
        localOffset[1] * ryScale,
        localOffset[2] * rzScale
      );
      m.rotation.order = 'YXZ';
      m.rotation.y = yawRad;
      m.rotation.x = pitchAdjust;
      m.castShadow = true;
      m.receiveShadow = true;
      parentBone.add(m);
    };

    // Front V-parted bangs hinged on cap_flap_front
    attachLocalLobe(frontLobeGeom, this.bones.cap_flap_front, [-0.020, 0.004, -0.006], -0.42, 0.02, 'part_cap_front_l');
    attachLocalLobe(frontLobeGeom, this.bones.cap_flap_front, [0.020, 0.004, -0.006], 0.42, 0.02, 'part_cap_front_r');

    // Left & right cheek lobes hinged on cap_flap_l / cap_flap_r
    attachLocalLobe(sideLobeGeom, this.bones.cap_flap_l, [0.004, 0.004, 0.018], -1.16, 0.02, 'part_cap_side_front_l');
    attachLocalLobe(sideLobeGeom, this.bones.cap_flap_l, [0.006, 0.004, -0.018], -1.92, 0.02, 'part_cap_side_back_l');

    attachLocalLobe(sideLobeGeom, this.bones.cap_flap_r, [-0.004, 0.004, 0.018], 1.16, 0.02, 'part_cap_side_front_r');
    attachLocalLobe(sideLobeGeom, this.bones.cap_flap_r, [-0.006, 0.004, -0.018], 1.92, 0.02, 'part_cap_side_back_r');

    // Dorsal layered leaf cape hinged on cap_flap_back
    attachLocalLobe(backLobeGeom, this.bones.cap_flap_back, [-0.022, 0.002, 0.006], -2.56, 0.03, 'part_cap_back_l');
    attachLocalLobe(backLobeGeom, this.bones.cap_flap_back, [0.022, 0.002, 0.006], 2.56, 0.03, 'part_cap_back_r');
    attachLocalLobe(backLobeGeom, this.bones.cap_flap_back, [0.0, 0.0, 0.002], Math.PI, 0.05, 'part_cap_back_center');

    attachLocalLobe(backUpperBractGeom, this.bones.cap_flap_back, [-0.014, 0.014, 0.010], -2.85, -0.02, 'part_cap_upper_back_l');
    attachLocalLobe(backUpperBractGeom, this.bones.cap_flap_back, [0.014, 0.014, 0.010], 2.85, -0.02, 'part_cap_upper_back_r');

    // Rolled stem collar anchored directly to proportions.capApexY
    const crownLocalApexY = prop.capApexY - liftY - this.restBonePositions.crown_cap.y;
    const stemCollarGeom = this.trackGeometry(
      new THREE.CylinderGeometry(0.024 * avgHorizScale, 0.044 * avgHorizScale, 0.030 * ryScale, 8, 1)
    );
    stemCollarGeom.deleteAttribute('uv');
    const colStem = new THREE.Color(p.sproutStem);
    setVertexColorBuffer(stemCollarGeom, () => colStem);
    const stemCollar = new THREE.Mesh(stemCollarGeom, this.surfaceMaterial);
    stemCollar.name = 'part_crown_stem_knot';
    stemCollar.position.set(0, crownLocalApexY - 0.004 * ryScale, 0);
    this.bones.crown_cap.add(stemCollar);

    // 4. Two wide-splayed asymmetric V-folded sprout leaf buds ("两枚不对称叶芽") with bright midrib vein
    const colSproutBase = new THREE.Color(p.sproutBladeBase);
    const colSproutMid = new THREE.Color(p.sproutBladeMid ?? p.capLeafMid);
    const colSproutBright = new THREE.Color(p.sproutBladeBright);
    const colSproutVein = new THREE.Color(p.sproutMidribVein ?? p.capLeafBright);

    const sproutAnchorDeltaY = crownLocalApexY - (DEFAULT_SPEC.proportions.capApexY - 0.22 - 0.258);

    const largeSproutGeom = this.trackGeometry(
      buildSproutLeafGeometry(
        prop.largeSproutLength,
        prop.largeSproutWidth,
        prop.paperEdgeThickness * 0.9,
        0.024 * avgHorizScale,
        colSproutBase,
        colSproutMid,
        colSproutBright,
        colSproutVein,
        colEdge
      )
    );
    const largeSproutMesh = new THREE.Mesh(largeSproutGeom, twoMats);
    largeSproutMesh.name = 'part_sprout_large_l';
    largeSproutMesh.position.y = sproutAnchorDeltaY;
    largeSproutMesh.rotation.order = 'YXZ';
    largeSproutMesh.rotation.set(0.08, -0.18, 0.72);
    largeSproutMesh.castShadow = true;
    this.bones.sprout_large_l.add(largeSproutMesh);

    const smallSproutGeom = this.trackGeometry(
      buildSproutLeafGeometry(
        prop.smallSproutLength,
        prop.smallSproutWidth,
        prop.paperEdgeThickness * 0.84,
        0.015 * avgHorizScale,
        colSproutBase,
        colSproutMid,
        colSproutBright,
        colSproutVein,
        colEdge
      )
    );
    const smallSproutMesh = new THREE.Mesh(smallSproutGeom, twoMats);
    smallSproutMesh.name = 'part_sprout_small_r';
    smallSproutMesh.position.y = sproutAnchorDeltaY;
    smallSproutMesh.rotation.order = 'YXZ';
    smallSproutMesh.rotation.set(0.06, 0.16, -0.58);
    smallSproutMesh.castShadow = true;
    this.bones.sprout_small_r.add(smallSproutMesh);

    // 5. Short articulated leg stems + watertight flat-soled rounded olive feet
    const legStemGeom = this.trackGeometry(
      new THREE.CylinderGeometry(
        prop.footRadiusX * 0.52,
        prop.footRadiusX * 0.38,
        0.056 * ryScale,
        6,
        1
      )
    );
    legStemGeom.deleteAttribute('uv');
    const colLeg = new THREE.Color(p.legStemMoss ?? p.bellyMossShadow);
    setVertexColorBuffer(legStemGeom, () => colLeg);

    const legL = new THREE.Mesh(legStemGeom, this.surfaceMaterial);
    legL.name = 'part_leg_stem_l';
    legL.position.set(0, -0.014 * ryScale, 0.006 * rzScale);
    legL.rotation.x = 0.18;
    this.bones.hip_l.add(legL);

    const legR = new THREE.Mesh(legStemGeom, this.surfaceMaterial);
    legR.name = 'part_leg_stem_r';
    legR.position.set(0, -0.014 * ryScale, 0.006 * rzScale);
    legR.rotation.x = 0.18;
    this.bones.hip_r.add(legR);

    const footGeom = this.trackGeometry(buildStubbyFootGeometry(this.spec));
    const footMeshL = new THREE.Mesh(footGeom, this.surfaceMaterial);
    footMeshL.name = 'part_foot_l';
    footMeshL.rotation.y = -0.15;
    footMeshL.castShadow = true;
    footMeshL.receiveShadow = true;
    this.bones.foot_l.add(footMeshL);

    const footMeshR = new THREE.Mesh(footGeom, this.surfaceMaterial);
    footMeshR.name = 'part_foot_r';
    footMeshR.rotation.y = 0.15;
    footMeshR.castShadow = true;
    footMeshR.receiveShadow = true;
    this.bones.foot_r.add(footMeshR);

    // Pre-cache lowest boundary vertices on belly & both feet for zero-allocation ground clearance clamping
    this.clearanceSamples.push(
      { mesh: bellyMesh, localPoints: extractLowestVertices(bellyMesh, 16) },
      { mesh: footMeshL, localPoints: extractLowestVertices(footMeshL, 12) },
      { mesh: footMeshR, localPoints: extractLowestVertices(footMeshR, 12) }
    );
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[MossHopperBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  /**
   * Ensures exact transformed lowest vertices never penetrate below coordinateSystem.groundY
   * in any pose or under applyVerticalArc: false, without mutating this.root.
   */
  private enforceGroundClearance(): void {
    const groundY = this.spec.coordinateSystem.groundY;
    this.bones.root_ground.updateWorldMatrix(true, true);
    _scratchRootInv.copy(this.bones.root_ground.matrixWorld).invert();

    let minLocalY = Infinity;
    for (const sample of this.clearanceSamples) {
      for (const pt of sample.localPoints) {
        _scratchWorld.copy(pt).applyMatrix4(sample.mesh.matrixWorld);
        _scratchLocal.copy(_scratchWorld).applyMatrix4(_scratchRootInv);
        if (_scratchLocal.y < minLocalY) {
          minLocalY = _scratchLocal.y;
        }
      }
    }

    if (minLocalY < groundY) {
      this.bones.body_lift.position.y += groundY - minLocalY;
      this.bones.body_lift.updateWorldMatrix(false, true);
    }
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

  /**
   * Game-controlled visual shader hooks for attack telegraph rim and hit flash.
   * Motion belongs to the asset; combat telegraph & damage timing belong to the game.
   */
  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(feedback.telegraph, 0, 1);
    }
    if (feedback.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(feedback.hitFlash, 0, 1);
    }
  }

  public getActiveClip(): MossHopperClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: MossHopperClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: MossHopperClipName, options?: PlayClipOptions): void {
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

  public sampleClip(clip: MossHopperClipName, timeSec: number, options?: PlayClipOptions): void {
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

        b.belly_squash.scale.set(1 - s * 0.55, 1 + s, 1 - s * 0.50);
        b.body_lift.position.y = rest.body_lift.y + s * 0.22;

        b.hip_l.position.y = rest.hip_l.y - s * 0.22;
        b.hip_r.position.y = rest.hip_r.y - s * 0.22;
        b.foot_l.position.y = rest.foot_l.y + Math.max(0, Math.sin(phase)) * cfg.footSettleAmp;
        b.foot_r.position.y = rest.foot_r.y + Math.max(0, -Math.sin(phase)) * cfg.footSettleAmp;

        b.crown_cap.rotation.z = Math.sin(phase - 0.55) * (cfg.sproutSwayRad * 0.35);
        b.crown_cap.rotation.x = Math.cos(phase - 0.45) * cfg.capFlutterRad;
        b.sprout_large_l.rotation.z = Math.sin(phase - 0.85) * cfg.sproutSwayRad;
        b.sprout_small_r.rotation.z = -Math.sin(phase - 1.05) * (cfg.sproutSwayRad * 1.15);
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const hopSin = Math.max(0, Math.sin(u * Math.PI));
        const hopY = useVerticalArc ? hopSin * cfg.hopHeight : 0;
        const pitch = Math.sin(u * Math.PI * 2) * cfg.pitchAmpRad;

        b.body_lift.position.y = rest.body_lift.y + hopY;
        b.body_lift.rotation.x = pitch;

        const squash = Math.cos(u * Math.PI * 2) * 0.065;
        b.belly_squash.scale.set(1 + squash * 0.65, 1 - squash, 1 + squash * 0.55);

        const stride = Math.sin(u * Math.PI * 2) * cfg.strideZ;
        b.hip_l.position.z = rest.hip_l.z + stride;
        b.hip_r.position.z = rest.hip_r.z - stride;

        if (useVerticalArc) {
          b.foot_l.rotation.x = -hopSin * 0.22;
          b.foot_r.rotation.x = -hopSin * 0.22;
        } else {
          b.hip_l.rotation.x = -pitch;
          b.hip_r.rotation.x = -pitch;
        }

        b.cap_flap_front.rotation.x = -hopSin * 0.10;
        b.cap_flap_back.rotation.x = hopSin * 0.14;
        b.sprout_large_l.rotation.x = -hopSin * cfg.sproutBounceRad;
        b.sprout_small_r.rotation.x = -hopSin * (cfg.sproutBounceRad * 0.85);
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const hopY = useVerticalArc ? arc * cfg.hopHeight : 0;
        const bank = -sign * arc * cfg.bankTiltRad;

        b.body_lift.position.y = rest.body_lift.y + hopY;
        b.body_lift.rotation.z = bank;
        b.belly_squash.scale.set(1 - arc * 0.045, 1 + arc * 0.065, 1 - arc * 0.045);

        const stepL = Math.max(0, Math.sin(u * Math.PI * 2)) * cfg.footStepHeight;
        const stepR = Math.max(0, -Math.sin(u * Math.PI * 2)) * cfg.footStepHeight;
        b.hip_l.position.y = rest.hip_l.y - hopY * 0.35 + stepL * 0.4;
        b.hip_r.position.y = rest.hip_r.y - hopY * 0.35 + stepR * 0.4;
        b.foot_l.position.y = rest.foot_l.y + stepL * 0.6;
        b.foot_r.position.y = rest.foot_r.y + stepR * 0.6;

        const drag = Math.sin(u * Math.PI) * cfg.sproutDragRad * sign;
        b.crown_cap.rotation.y = -drag * 0.45;
        b.sprout_large_l.rotation.z = -drag;
        b.sprout_small_r.rotation.z = -drag * 0.85;
        b.cap_flap_l.rotation.z = -arc * 0.10;
        b.cap_flap_r.rotation.z = arc * 0.10;
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.3);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        const dropY = cfg.crouchDropY * ease;
        b.body_lift.position.set(tremor, rest.body_lift.y + dropY, -0.020 * ease);
        b.body_lift.rotation.x = cfg.forwardPitchRad * ease;

        const [sx, sy, sz] = cfg.squashScale;
        b.belly_squash.scale.set(
          THREE.MathUtils.lerp(1, sx, ease),
          THREE.MathUtils.lerp(1, sy, ease),
          THREE.MathUtils.lerp(1, sz, ease)
        );

        const pitchCompY = Math.sin(cfg.forwardPitchRad * ease) * rest.hip_l.z;
        b.hip_l.position.y = rest.hip_l.y - dropY + pitchCompY;
        b.hip_r.position.y = rest.hip_r.y - dropY + pitchCompY;
        b.hip_l.position.z = rest.hip_l.z + cfg.footBraceZ * ease;
        b.hip_r.position.z = rest.hip_r.z + cfg.footBraceZ * ease;
        b.hip_l.rotation.x = -cfg.forwardPitchRad * ease;
        b.hip_r.rotation.x = -cfg.forwardPitchRad * ease;

        b.cap_flap_l.rotation.z = -cfg.capFlareRad * ease;
        b.cap_flap_r.rotation.z = cfg.capFlareRad * ease;
        b.cap_flap_back.rotation.x = cfg.capFlareRad * 0.85 * ease;
        b.cap_flap_front.rotation.x = -cfg.capFlareRad * 0.50 * ease;

        b.sprout_large_l.rotation.x = cfg.sproutFoldBackRad * ease;
        b.sprout_small_r.rotation.x = cfg.sproutFoldBackRad * 0.9 * ease;
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const landPitchPeak = 0.12;

        if (u < cfg.airPhaseEnd) {
          const airU = u / cfg.airPhaseEnd;
          const arc = Math.sin(airU * Math.PI);
          const hopY = useVerticalArc ? arc * cfg.apexHeight : 0;
          // C0-continuous pitch: 0 at u=0 -> upward launch tilt -> landPitchPeak at u=airPhaseEnd
          const airPitch = -0.16 * Math.sin(airU * Math.PI) + Math.pow(airU, 1.6) * landPitchPeak;

          b.body_lift.position.y = rest.body_lift.y + hopY;
          b.body_lift.rotation.x = airPitch;

          const [lx, ly, lz] = cfg.launchStretch;
          b.belly_squash.scale.set(
            THREE.MathUtils.lerp(1, lx, arc),
            THREE.MathUtils.lerp(1, ly, arc),
            THREE.MathUtils.lerp(1, lz, arc)
          );

          // Negative X rotation lifts forward (+Z) feet up cleanly in right-handed space
          const pitchCompY = Math.max(0, Math.sin(airPitch)) * rest.hip_l.z;
          b.hip_l.position.y = rest.hip_l.y + pitchCompY;
          b.hip_r.position.y = rest.hip_r.y + pitchCompY;
          const tuck = arc * cfg.footTuckPitchRad;
          b.hip_l.rotation.x = -airPitch - (useVerticalArc ? tuck : 0);
          b.hip_r.rotation.x = -airPitch - (useVerticalArc ? tuck : 0);

          b.sprout_large_l.rotation.x = cfg.sproutStreamBackRad * arc;
          b.sprout_small_r.rotation.x = cfg.sproutStreamBackRad * 0.88 * arc;
          b.cap_flap_back.rotation.x = 0.20 * arc;
          b.cap_flap_l.rotation.z = 0.12 * arc;
          b.cap_flap_r.rotation.z = -0.12 * arc;
        } else {
          const landU = (u - cfg.airPhaseEnd) / (1 - cfg.airPhaseEnd);
          const settle = Math.sin(landU * Math.PI);
          const dropY = cfg.landDropY * settle;
          const landPitch = landPitchPeak * (1 - landU);

          b.body_lift.position.y = rest.body_lift.y + dropY;
          b.body_lift.rotation.x = landPitch;

          const [ix, iy, iz] = cfg.landSquash;
          b.belly_squash.scale.set(
            THREE.MathUtils.lerp(1, ix, settle),
            THREE.MathUtils.lerp(1, iy, settle),
            THREE.MathUtils.lerp(1, iz, settle)
          );

          const pitchCompY = Math.sin(landPitch) * rest.hip_l.z;
          b.hip_l.position.y = rest.hip_l.y - dropY + pitchCompY;
          b.hip_r.position.y = rest.hip_r.y - dropY + pitchCompY;
          b.hip_l.rotation.x = -landPitch;
          b.hip_r.rotation.x = -landPitch;

          b.sprout_large_l.rotation.x = 0.34 * settle;
          b.sprout_small_r.rotation.x = 0.28 * settle;
          b.cap_flap_l.rotation.z = -0.18 * settle;
          b.cap_flap_r.rotation.z = 0.18 * settle;
        }
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.68) * Math.PI);

        b.body_lift.position.y = rest.body_lift.y + (useVerticalArc ? cfg.recoilLiftY * impulse : 0);
        b.body_lift.rotation.set(
          cfg.recoilPitchRad * impulse,
          cfg.recoilYawRad * sign * impulse,
          cfg.recoilRollRad * sign * impulse
        );

        const [kx, ky, kz] = cfg.skewScale;
        b.belly_squash.scale.set(
          THREE.MathUtils.lerp(1, kx, impulse),
          THREE.MathUtils.lerp(1, ky, impulse),
          THREE.MathUtils.lerp(1, kz, impulse)
        );

        b.face_panel.scale.set(1.04, 0.72 + 0.28 * (1 - impulse), 1);
        b.hip_l.rotation.x = -0.26 * impulse;
        b.hip_r.rotation.x = -0.14 * impulse;

        b.crown_cap.rotation.x = -0.20 * impulse;
        b.sprout_large_l.rotation.x = -cfg.sproutWhipRad * impulse;
        b.sprout_large_l.rotation.z = 0.24 * sign * impulse;
        b.sprout_small_r.rotation.x = -cfg.sproutWhipRad * 0.85 * impulse;
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const envelope = Math.pow(1 - u, 1.5);
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec) *
          cfg.initialSquashAmp *
          envelope;

        const dropY = -spring * 0.14;
        b.body_lift.position.y = rest.body_lift.y + dropY;
        b.belly_squash.scale.set(1 + spring, 1 - spring * 1.12, 1 + spring * 0.9);
        b.hip_l.position.y = rest.hip_l.y - dropY;
        b.hip_r.position.y = rest.hip_r.y - dropY;

        b.crown_cap.rotation.x = spring * 0.60;
        b.sprout_large_l.rotation.x = spring * 1.30;
        b.sprout_small_r.rotation.x = spring * 1.10;
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.6);

        const dropY = cfg.collapseDropY * ease;
        const fwdTilt = 0.12 * ease;
        const rollTilt = 0.06 * sign * ease;
        b.body_lift.position.y = rest.body_lift.y + dropY;
        b.body_lift.rotation.x = fwdTilt;
        b.body_lift.rotation.z = rollTilt;

        const [fx, fy, fz] = cfg.flatScale;
        b.belly_squash.scale.set(
          THREE.MathUtils.lerp(1, fx, ease),
          THREE.MathUtils.lerp(1, fy, ease),
          THREE.MathUtils.lerp(1, fz, ease)
        );

        const pitchCompY = Math.sin(fwdTilt) * (rest.hip_l.z + 0.02 * ease);
        const rollCompL = Math.sin(rollTilt) * (rest.hip_l.x - cfg.footSplayX * ease);
        const rollCompR = Math.sin(rollTilt) * (rest.hip_r.x + cfg.footSplayX * ease);

        b.hip_l.position.set(
          rest.hip_l.x - cfg.footSplayX * ease,
          rest.hip_l.y - dropY + pitchCompY - rollCompL,
          rest.hip_l.z + 0.02 * ease
        );
        b.hip_r.position.set(
          rest.hip_r.x + cfg.footSplayX * ease,
          rest.hip_r.y - dropY + pitchCompY - rollCompR,
          rest.hip_r.z + 0.02 * ease
        );
        b.hip_l.rotation.x = -fwdTilt;
        b.hip_r.rotation.x = -fwdTilt;
        const splayRoll = 0.22 * ease;
        b.foot_l.rotation.z = splayRoll;
        b.foot_r.rotation.z = -splayRoll;
        b.foot_l.position.y = rest.foot_l.y + 0.024 * ease;
        b.foot_r.position.y = rest.foot_r.y + 0.024 * ease;

        b.sprout_large_l.rotation.z = cfg.sproutDroopRad * ease;
        b.sprout_small_r.rotation.z = -cfg.sproutDroopRad * ease;
        b.cap_flap_l.rotation.z = -0.24 * ease;
        b.cap_flap_r.rotation.z = 0.24 * ease;
        break;
      }
    }

    this.enforceGroundClearance();
  }

  public getSocketWorldPosition(socket: MossHopperSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
    this.clearanceSamples.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createMossHopperRig(customSpec?: DeepPartial<MossHopperAssetSpec>): MossHopperRig {
  return new MossHopperRig(customSpec);
}
