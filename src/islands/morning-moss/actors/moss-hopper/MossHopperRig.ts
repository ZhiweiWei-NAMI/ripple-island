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

export interface MossHopperAssetSpec {
  schema: string;
  id: string;
  displayName: string;
  island: string;
  category: string;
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
  bones: Array<{
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    MossHopperSocketName,
    {
      bone: MossHopperBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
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

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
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

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;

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

  return mat;
}

/**
 * Evaluates the plump pear-mochi dark moss body surface in local belly_squash space (origin at y = 0.22m world).
 */
function getBoneRestY(spec: MossHopperAssetSpec, boneName: MossHopperBoneName, fallback: number): number {
  const found = spec.bones.find((b) => b.name === boneName);
  return found ? found.position[1] : fallback;
}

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
  const zBias = Math.sin(vNorm * Math.PI) * 0.012;

  return new THREE.Vector3(
    Math.sin(yawRad) * rx,
    yLocal + (vNorm >= 0.999 ? radialAdd : vNorm <= 0.001 ? -radialAdd * 0.25 : 0),
    Math.cos(yawRad) * rz + zBias
  );
}

function buildBellyGeometry(spec: MossHopperAssetSpec): THREE.BufferGeometry {
  const radialSegs = 14;
  const rings = 7;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const twist = (r % 2) * (Math.PI / (radialSegs * 3.4));
    for (let s = 0; s < radialSegs; s++) {
      const yaw = (s / radialSegs) * Math.PI * 2 + twist;
      const liftY = getBoneRestY(spec, 'body_lift', 0.22);
      const p = evalBellyPoint(yaw, v, spec.proportions, 0, true, liftY);
      positions.push(p.x, p.y, p.z);
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      const a = r * radialSegs + s;
      const b = r * radialSegs + sn;
      const c = (r + 1) * radialSegs + sn;
      const d = (r + 1) * radialSegs + s;
      if (r === 0) {
        indices.push(a, c, d);
      } else if (r === rings - 1) {
        indices.push(a, b, d);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    }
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

  setVertexColorBuffer(nonIndexed, (_i, pos) => {
    const hNorm = THREE.MathUtils.clamp((pos.y + 0.19) / 0.45, 0, 1);
    const backShade = THREE.MathUtils.clamp((-pos.z + 0.12) / 0.36, 0, 1) * 0.20;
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
 * Cohesive olive crown cap dome base sitting snugly over the upper head (yWorld ~ 0.35 to 0.49m)
 * so scalloped leaf lobes emerge seamlessly with zero gaps. (48 tris)
 */
function buildCrownDomeGeometry(spec: MossHopperAssetSpec): THREE.BufferGeometry {
  const radialSegs = 12;
  const vLevels = [0.72, 0.84, 0.94, 1.0];
  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < vLevels.length; r++) {
    const v = vLevels[r];
    for (let s = 0; s < radialSegs; s++) {
      const yaw = (s / radialSegs) * Math.PI * 2;
      const domePad = v >= 0.84 ? 0.020 : 0.013;
      const liftY = getBoneRestY(spec, 'body_lift', 0.22);
      const crownOffsetY = getBoneRestY(spec, 'crown_cap', 0.258);
      const pBelly = evalBellyPoint(yaw, v, spec.proportions, domePad, false, liftY);
      positions.push(pBelly.x, pBelly.y - crownOffsetY, pBelly.z);
    }
  }

  for (let r = 0; r < vLevels.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      const a = r * radialSegs + s;
      const b = r * radialSegs + sn;
      const c = (r + 1) * radialSegs + sn;
      const d = (r + 1) * radialSegs + s;
      if (r === vLevels.length - 2) {
        indices.push(a, b, d);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colBright = new THREE.Color(spec.palette.capLeafBright);
  const colMid = new THREE.Color(spec.palette.capLeafMid);
  setVertexColorBuffer(nonIndexed, (_i, pos) => {
    const t = THREE.MathUtils.clamp((pos.y + 0.14) / 0.16, 0, 1);
    return colMid.clone().lerp(colBright, t);
  });

  return nonIndexed;
}

/**
 * Builds a two-material die-cut cardstock shape:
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
 * Exact 32 triangles per lobe (16 surface + 16 warm paper-white cut edge).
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

  const widthProfile = [0.0, 0.80, 1.0, 0.66, 0.0];
  const sValues = [0.0, 0.25, 0.55, 0.80, 1.0];

  const outerRings: number[][] = [];
  const innerRings: number[][] = [];
  const edgeOuterRings: number[][] = [];
  const edgeInnerRings: number[][] = [];

  for (let i = 0; i < sValues.length; i++) {
    const s = sValues[i];
    const theta = s * opts.droopAngleRad;
    const r = opts.archRadius;
    const centerZ = Math.sin(theta) * r * 1.06 + s * opts.length * 0.34;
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
      edgeOuterRings.push([addV(pOut, colEdge)]);
      edgeInnerRings.push([addV(pIn, colEdge)]);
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

      const midShade = cOuter.clone().offsetHSL(0, 0.01, 0.025);
      outerRings.push([addV(pLOut, cOuter), addV(pCOut, midShade), addV(pROut, cOuter)]);
      innerRings.push([addV(pLIn, colInner), addV(pCIn, colInner), addV(pRIn, colInner)]);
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

  const leftChainOut = [edgeOuterRings[0][0], edgeOuterRings[1][0], edgeOuterRings[2][0], edgeOuterRings[3][0], edgeOuterRings[4][0]];
  const leftChainIn = [edgeInnerRings[0][0], edgeInnerRings[1][0], edgeInnerRings[2][0], edgeInnerRings[3][0], edgeInnerRings[4][0]];
  for (let i = 0; i < 4; i++) {
    edgeIndices.push(
      leftChainOut[i], leftChainIn[i], leftChainIn[i + 1],
      leftChainOut[i], leftChainIn[i + 1], leftChainOut[i + 1]
    );
  }

  const rightChainOut = [edgeOuterRings[0][0], edgeOuterRings[1][1], edgeOuterRings[2][1], edgeOuterRings[3][1], edgeOuterRings[4][0]];
  const rightChainIn = [edgeInnerRings[0][0], edgeInnerRings[1][1], edgeInnerRings[2][1], edgeInnerRings[3][1], edgeInnerRings[4][0]];
  for (let i = 0; i < 4; i++) {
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
 * Builds an upright V-folded asymmetric sprout leaf bud with petiole stem anchored deep into the knot,
 * distinct midrib valley crease, and warm paper-white die-cut edge border.
 */
function buildSproutLeafGeometry(
  length: number,
  maxWidth: number,
  thickness: number,
  foldDepth: number,
  colBase: THREE.Color,
  colMid: THREE.Color,
  colBright: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const stations = [
    { t: -0.06, w: 0.015, archZ: 0.002, fold: 0.0 },
    { t: 0.14, w: 0.024, archZ: -0.002, fold: 0.006 },
    { t: 0.36, w: maxWidth * 0.44, archZ: -0.010, fold: foldDepth * 0.78 },
    { t: 0.60, w: maxWidth * 0.52, archZ: -0.022, fold: foldDepth },
    { t: 0.82, w: maxWidth * 0.35, archZ: -0.036, fold: foldDepth * 0.68 },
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
    const leftBladeCol = colMid.clone().lerp(colBright, Math.pow(tPos, 0.85));
    const rightBladeCol = colBase.clone().lerp(colMid, Math.pow(tPos, 0.75));
    const veinCol = colBase.clone();

    if (i === stations.length - 1) {
      const f = addV(0, y, st.archZ + thickness * 0.5, leftBladeCol);
      const b = addV(0, y, st.archZ - thickness * 0.5, rightBladeCol);
      frontRings.push([f]);
      backRings.push([b]);
      edgeFront.push([addV(0, y, st.archZ + thickness * 0.5, colEdge)]);
      edgeBack.push([addV(0, y, st.archZ - thickness * 0.5, colEdge)]);
    } else {
      const fL = addV(-st.w, y, st.archZ + st.fold + thickness * 0.5, leftBladeCol);
      const fC = addV(0, y, st.archZ - st.fold * 0.42 + thickness * 0.5, veinCol);
      const fR = addV(st.w, y, st.archZ + st.fold + thickness * 0.5, rightBladeCol);

      const bL = addV(-st.w, y, st.archZ + st.fold - thickness * 0.5, rightBladeCol);
      const bC = addV(0, y, st.archZ - st.fold * 0.42 - thickness * 0.5, veinCol);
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
    for (let b = 0; b < stations.length - 2; b++) {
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

    const rf0 = edgeFront[i][1];
    const rb0 = edgeBack[i][1];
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
 * Builds a plump faceted papercraft foot with flat sole at y = 0 in local foot_l / foot_r bone space.
 */
function buildStubbyFootGeometry(spec: MossHopperAssetSpec): THREE.BufferGeometry {
  const { footRadiusX: rx, footRadiusY: ry, footRadiusZ: rz } = spec.proportions;
  const segs = 10;
  const rings = 4;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const y = v === 0 ? 0 : Math.pow(v, 0.76) * (ry * 2.05);
    const prof = v === 0 ? 0.001 : v === 1 ? 0.001 : Math.sin(Math.pow(v, 0.56) * Math.PI);
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const forwardBias = Math.cos(a) > 0 ? 1.10 : 0.88;
      positions.push(
        Math.sin(a) * rx * prof,
        y,
        Math.cos(a) * rz * prof * forwardBias + 0.012 * Math.sin(v * Math.PI)
      );
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      const a = r * segs + s;
      const b = r * segs + sn;
      const c = (r + 1) * segs + sn;
      const d = (r + 1) * segs + s;
      if (r === 0) {
        indices.push(a, c, d);
      } else if (r === rings - 1) {
        indices.push(a, b, d);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colLight = new THREE.Color(spec.palette.footMossLight);
  const colSole = new THREE.Color(spec.palette.footMossSole);
  setVertexColorBuffer(nonIndexed, (_i, pos) => {
    const t = THREE.MathUtils.clamp(pos.y / (ry * 1.9), 0, 1);
    return colSole.clone().lerp(colLight, Math.pow(t, 0.68));
  });

  return nonIndexed;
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

  private activeClip: MossHopperClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: Partial<MossHopperAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as MossHopperAssetSpec)
      : DEFAULT_SPEC;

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
      const bName = bDef.name as MossHopperBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as MossHopperBoneName].add(bone);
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

    // 1. Plump dark-moss faceted pear-mochi belly
    const bellyMesh = new THREE.Mesh(this.trackGeometry(buildBellyGeometry(this.spec)), this.surfaceMaterial);
    bellyMesh.name = 'part_belly_core';
    bellyMesh.castShadow = true;
    bellyMesh.receiveShadow = true;
    this.bones.belly_squash.add(bellyMesh);

    // 2. Front cut-paper cream oval eyes & continuous U-smile surface-projected cleanly onto belly front (+Z)
    const ovalEyePts: Array<[number, number]> = [];
    const eyeSegs = 12;
    for (let i = 0; i < eyeSegs; i++) {
      const a = (i / eyeSegs) * Math.PI * 2;
      ovalEyePts.push([Math.cos(a) * 0.023, Math.sin(a) * 0.038]);
    }
    const creamCol = new THREE.Color(p.faceCreamCutout);
    const eyeGeom = this.trackGeometry(
      buildCardstockCutout(ovalEyePts, 0.007, () => creamCol, p.paperWhiteEdge)
    );

    const faceOrigin = this.restBonePositions.face_panel;
    const liftY = this.restBonePositions.body_lift.y;
    const eyeSurfL = evalBellyPoint(-0.27, 0.525, prop, 0.005, true, liftY);
    const eyeSurfR = evalBellyPoint(0.27, 0.525, prop, 0.005, true, liftY);

    const eyeL = new THREE.Mesh(eyeGeom, twoMats);
    eyeL.name = 'part_front_eye_l';
    eyeL.position.copy(eyeSurfL).sub(faceOrigin);
    eyeL.rotation.set(-0.14, -0.27, 0.03);

    const eyeR = new THREE.Mesh(eyeGeom, twoMats);
    eyeR.name = 'part_front_eye_r';
    eyeR.position.copy(eyeSurfR).sub(faceOrigin);
    eyeR.rotation.set(-0.14, 0.27, -0.03);

    // Crisp continuous upward-curved U-smile cutout proud of the front lower-face surface
    const smilePts: Array<[number, number]> = [
      [-0.033, 0.013],
      [-0.020, -0.006],
      [0.0, -0.013],
      [0.020, -0.006],
      [0.033, 0.013],
      [0.023, 0.020],
      [0.011, 0.004],
      [0.0, -0.001],
      [-0.011, 0.004],
      [-0.023, 0.020]
    ];
    const smileGeom = this.trackGeometry(
      buildCardstockCutout(smilePts, 0.007, () => creamCol, p.paperWhiteEdge)
    );
    const smileSurf = evalBellyPoint(0.0, 0.462, prop, 0.0055, true, liftY);
    const smileMesh = new THREE.Mesh(smileGeom, twoMats);
    smileMesh.name = 'part_front_smile';
    smileMesh.position.copy(smileSurf).sub(faceOrigin);
    smileMesh.rotation.x = -0.10;

    this.bones.face_panel.add(eyeL, eyeR, smileMesh);

    // 3. Cohesive olive crown cap dome + 8 overlapping scalloped leaf lobes + dorsal overlap bract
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
          length: 0.162,
          halfWidth: 0.092,
          droopAngleRad: 0.90,
          archRadius: 0.145,
          creaseDepth: 0.009,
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
          length: 0.184,
          halfWidth: 0.104,
          droopAngleRad: 0.96,
          archRadius: 0.152,
          creaseDepth: 0.011,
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
          length: 0.212,
          halfWidth: 0.108,
          droopAngleRad: 1.02,
          archRadius: 0.156,
          creaseDepth: 0.011,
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
          length: 0.145,
          halfWidth: 0.088,
          droopAngleRad: 0.80,
          archRadius: 0.135,
          creaseDepth: 0.009,
          thickness: prop.paperEdgeThickness * 0.95
        },
        colCapBright,
        colCapMid,
        colCapShade,
        colEdge
      )
    );

    const attachLobe = (
      geom: THREE.BufferGeometry,
      parentBone: THREE.Bone,
      crownOffset: [number, number, number],
      yawRad: number,
      pitchAdjust = 0,
      name = 'part_cap_lobe'
    ) => {
      const m = new THREE.Mesh(geom, twoMats);
      m.name = name;
      const parentPos = parentBone === this.bones.crown_cap ? new THREE.Vector3() : parentBone.position;
      m.position.set(
        crownOffset[0] - parentPos.x,
        crownOffset[1] - parentPos.y,
        crownOffset[2] - parentPos.z
      );
      m.rotation.order = 'YXZ';
      m.rotation.y = yawRad;
      m.rotation.x = pitchAdjust;
      m.castShadow = true;
      m.receiveShadow = true;
      parentBone.add(m);
    };

    // Front V-parted bangs framing the forehead above the two eyes
    attachLobe(frontLobeGeom, this.bones.cap_flap_front, [-0.012, 0.006, 0.022], -0.42, 0.03, 'part_cap_front_l');
    attachLobe(frontLobeGeom, this.bones.cap_flap_front, [0.012, 0.006, 0.022], 0.42, 0.03, 'part_cap_front_r');

    // Outer cheek/side lobes (2 per side for rich overlapping scalloped silhouette)
    attachLobe(sideLobeGeom, this.bones.cap_flap_l, [-0.022, 0.004, 0.006], -1.16, 0.02, 'part_cap_side_front_l');
    attachLobe(sideLobeGeom, this.bones.cap_flap_l, [-0.020, 0.004, -0.010], -1.92, 0.02, 'part_cap_side_back_l');

    attachLobe(sideLobeGeom, this.bones.cap_flap_r, [0.022, 0.004, 0.006], 1.16, 0.02, 'part_cap_side_front_r');
    attachLobe(sideLobeGeom, this.bones.cap_flap_r, [0.020, 0.004, -0.010], 1.92, 0.02, 'part_cap_side_back_r');

    // Dorsal layered leaf cape (3 lower lobes + 2 upper staggered dorsal bracts -> distinct back silhouette)
    attachLobe(backLobeGeom, this.bones.cap_flap_back, [-0.016, 0.002, -0.018], -2.56, 0.03, 'part_cap_back_l');
    attachLobe(backLobeGeom, this.bones.cap_flap_back, [0.016, 0.002, -0.018], 2.56, 0.03, 'part_cap_back_r');
    attachLobe(backLobeGeom, this.bones.cap_flap_back, [0.0, 0.0, -0.024], Math.PI, 0.05, 'part_cap_back_center');

    attachLobe(backUpperBractGeom, this.bones.cap_flap_back, [-0.010, 0.014, -0.014], -2.85, -0.02, 'part_cap_upper_back_l');
    attachLobe(backUpperBractGeom, this.bones.cap_flap_back, [0.010, 0.014, -0.014], 2.85, -0.02, 'part_cap_upper_back_r');

    // Rolled stem collar at crown apex
    const stemCollarGeom = this.trackGeometry(new THREE.CylinderGeometry(0.024, 0.044, 0.032, 8, 1));
    const colStem = new THREE.Color(p.sproutStem);
    setVertexColorBuffer(stemCollarGeom, () => colStem);
    const stemCollar = new THREE.Mesh(stemCollarGeom, this.surfaceMaterial);
    stemCollar.name = 'part_crown_stem_knot';
    stemCollar.position.set(0, 0.014, 0);
    this.bones.crown_cap.add(stemCollar);

    // 4. Two asymmetric V-folded sprout leaf buds ("两枚不对称叶芽") angled open for full 3D readability
    const colSproutBase = new THREE.Color(p.sproutBladeBase);
    const colSproutMid = new THREE.Color(p.sproutBladeMid ?? p.capLeafMid);
    const colSproutBright = new THREE.Color(p.sproutBladeBright);

    const largeSproutGeom = this.trackGeometry(
      buildSproutLeafGeometry(
        prop.largeSproutLength,
        prop.largeSproutWidth,
        prop.paperEdgeThickness * 0.9,
        0.024,
        colSproutBase,
        colSproutMid,
        colSproutBright,
        colEdge
      )
    );
    const largeSproutMesh = new THREE.Mesh(largeSproutGeom, twoMats);
    largeSproutMesh.name = 'part_sprout_large_l';
    largeSproutMesh.rotation.order = 'YXZ';
    largeSproutMesh.rotation.set(0.14, 0.34, 0.62);
    largeSproutMesh.castShadow = true;
    this.bones.sprout_large_l.add(largeSproutMesh);

    const smallSproutGeom = this.trackGeometry(
      buildSproutLeafGeometry(
        prop.smallSproutLength,
        prop.smallSproutWidth,
        prop.paperEdgeThickness * 0.84,
        0.015,
        colSproutBase,
        colSproutMid,
        colSproutBright,
        colEdge
      )
    );
    const smallSproutMesh = new THREE.Mesh(smallSproutGeom, twoMats);
    smallSproutMesh.name = 'part_sprout_small_r';
    smallSproutMesh.rotation.order = 'YXZ';
    smallSproutMesh.rotation.set(0.08, -0.32, -0.54);
    smallSproutMesh.castShadow = true;
    this.bones.sprout_small_r.add(smallSproutMesh);

    // 5. Short articulated leg stems + plump stubby rounded olive feet (never floating/detached during hops)
    const legStemGeom = this.trackGeometry(new THREE.CylinderGeometry(0.035, 0.026, 0.056, 6, 1));
    const colLeg = new THREE.Color(p.legStemMoss ?? p.bellyMossShadow);
    setVertexColorBuffer(legStemGeom, () => colLeg);

    const legL = new THREE.Mesh(legStemGeom, this.surfaceMaterial);
    legL.name = 'part_leg_stem_l';
    legL.position.set(0, -0.014, 0.006);
    legL.rotation.x = 0.18;
    this.bones.hip_l.add(legL);

    const legR = new THREE.Mesh(legStemGeom, this.surfaceMaterial);
    legR.name = 'part_leg_stem_r';
    legR.position.set(0, -0.014, 0.006);
    legR.rotation.x = 0.18;
    this.bones.hip_r.add(legR);

    const footGeom = this.trackGeometry(buildStubbyFootGeometry(this.spec));
    const footMeshL = new THREE.Mesh(footGeom, this.surfaceMaterial);
    footMeshL.name = 'part_foot_l';
    footMeshL.rotation.y = -0.16;
    footMeshL.castShadow = true;
    footMeshL.receiveShadow = true;
    this.bones.foot_l.add(footMeshL);

    const footMeshR = new THREE.Mesh(footGeom, this.surfaceMaterial);
    footMeshR.name = 'part_foot_r';
    footMeshR.rotation.y = 0.16;
    footMeshR.castShadow = true;
    footMeshR.receiveShadow = true;
    this.bones.foot_r.add(footMeshR);
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[MossHopperBoneName, THREE.Bone]>) {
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

        b.body_lift.position.y = rest.body_lift.y + hopY;
        b.body_lift.rotation.x = Math.sin(u * Math.PI * 2) * cfg.pitchAmpRad;

        const squash = Math.cos(u * Math.PI * 2) * 0.065;
        b.belly_squash.scale.set(1 + squash * 0.65, 1 - squash, 1 + squash * 0.55);

        const stride = Math.sin(u * Math.PI * 2) * cfg.strideZ;
        b.hip_l.position.z = rest.hip_l.z + stride;
        b.hip_r.position.z = rest.hip_r.z - stride;
        b.foot_l.rotation.x = hopSin * 0.28;
        b.foot_r.rotation.x = hopSin * 0.28;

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

        b.body_lift.position.y = rest.body_lift.y + hopY;
        b.body_lift.rotation.z = -sign * arc * cfg.bankTiltRad;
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

        // Counter-compensate hip rotation & vertical offset so feet stay planted flush at y = 0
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

        if (u < cfg.airPhaseEnd) {
          const airU = u / cfg.airPhaseEnd;
          const arc = Math.sin(airU * Math.PI);
          const hopY = useVerticalArc ? arc * cfg.apexHeight : 0;

          b.body_lift.position.y = rest.body_lift.y + hopY;
          b.body_lift.rotation.x = THREE.MathUtils.lerp(-0.18, 0.28, airU);

          const [lx, ly, lz] = cfg.launchStretch;
          b.belly_squash.scale.set(
            THREE.MathUtils.lerp(1, lx, arc),
            THREE.MathUtils.lerp(1, ly, arc),
            THREE.MathUtils.lerp(1, lz, arc)
          );

          const tuck = Math.pow(arc, 1.55) * cfg.footTuckPitchRad;
          b.hip_l.rotation.x = tuck;
          b.hip_r.rotation.x = tuck;

          b.sprout_large_l.rotation.x = cfg.sproutStreamBackRad * arc;
          b.sprout_small_r.rotation.x = cfg.sproutStreamBackRad * 0.88 * arc;
          b.cap_flap_back.rotation.x = 0.20 * arc;
          b.cap_flap_l.rotation.z = 0.12 * arc;
          b.cap_flap_r.rotation.z = -0.12 * arc;
        } else {
          const landU = (u - cfg.airPhaseEnd) / (1 - cfg.airPhaseEnd);
          const settle = Math.sin(landU * Math.PI);
          const dropY = cfg.landDropY * settle;
          const landPitch = 0.12 * (1 - landU);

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
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec) *
          cfg.initialSquashAmp;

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
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createMossHopperRig(customSpec?: Partial<MossHopperAssetSpec>): MossHopperRig {
  return new MossHopperRig(customSpec);
}
