import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type DozyFrogClipName = 'idle' | 'nap' | 'wake' | 'interact' | 'float_idle';
export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';
export type DozyFrogSocketName =
  | 'ground'
  | 'centerMass'
  | 'headTop'
  | 'gogglesCenter'
  | 'handL'
  | 'handR'
  | 'interactBubble';
export type DozyFrogBoneName =
  | 'root_ground'
  | 'ring_base'
  | 'body_core'
  | 'belly_breath'
  | 'head_neck'
  | 'eyelid_l'
  | 'eyelid_r'
  | 'goggles_band'
  | 'arm_l'
  | 'arm_r'
  | 'leg_l'
  | 'leg_r';

export interface DozyFrogAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  displayName: string;
  displayNameZh: string;
  island: string;
  category: string;
  role: string;
  palette: Record<string, string>;
  proportions: {
    ringMajorRadius: number;
    ringTubeRadiusX: number;
    ringTubeRadiusY: number;
    torsoWidth: number;
    torsoHeight: number;
    torsoDepth: number;
    headWidth: number;
    headHeight: number;
    headDepth: number;
    paperEdgeThickness: number;
  };
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<
    DozyFrogSocketName,
    { bone: DozyFrogBoneName; offset: [number, number, number]; purpose: string }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathAmp: number;
      headBobRad: number;
      blinkStart: number;
      blinkEnd: number;
      footWiggleRad: number;
    };
    nap: {
      durationSec: number;
      loop: boolean;
      breathAmp: number;
      headDroopRad: number;
      headTiltRad: number;
      armSlumpRad: number;
    };
    wake: {
      durationSec: number;
      loop: boolean;
      liftY: number;
      headPitchUpRad: number;
      gogglePopY: number;
      armStartleRad: number;
    };
    interact: {
      durationSec: number;
      loop: boolean;
      nodRad: number;
      waveRaiseRad: number;
      waveSwingRad: number;
      breathPuff: number;
    };
    float_idle: {
      durationSec: number;
      loop: boolean;
      bobHeight: number;
      rollAmpRad: number;
      pitchAmpRad: number;
      yawDriftRad: number;
      legDriftRad: number;
    };
  };
}

export interface PlayClipOptions {
  turnSign?: 1 | -1;
  startTimeSec?: number;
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

const DEFAULT_SPEC = assetSpecJson as unknown as DozyFrogAssetSpec;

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

  const extruded = new THREE.ExtrudeGeometry(shape, { steps: 1, depth: thickness, bevelEnabled: false });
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
 * Builds a convex domed two-material cardstock panel with an explicit center vertex
 * so it conforms tightly to curved torso surfaces without center chord poke-through.
 * Group 0 -> colored front/back paper faces; Group 1 -> warm paper-white cut edge.
 */
function buildDomedCardstockPanel(
  outlinePts: Array<[number, number]>,
  zSurfaceFn: (x: number, y: number) => number,
  thickness: number,
  faceColorFn: (pos: THREE.Vector3) => THREE.Color,
  edgeColorHex: string
): THREE.BufferGeometry {
  const n = outlinePts.length;
  const edgeCol = new THREE.Color(edgeColorHex);
  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const edgePos: number[] = [];
  const edgeColArr: number[] = [];

  const pushTri = (
    pArr: number[],
    cArr: number[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color
  ) => {
    pArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    cArr.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };

  let cx = 0;
  let cy = 0;
  for (const [x, y] of outlinePts) {
    cx += x;
    cy += y;
  }
  cx /= n;
  cy /= n;
  const cz = zSurfaceFn(cx, cy);
  const cFront = new THREE.Vector3(cx, cy, cz + thickness * 0.5);
  const cBack = new THREE.Vector3(cx, cy, cz - thickness * 0.5);
  const colCenter = faceColorFn(cFront);

  const ringFront: THREE.Vector3[] = [];
  const ringBack: THREE.Vector3[] = [];
  const ringCols: THREE.Color[] = [];
  for (const [x, y] of outlinePts) {
    const z = zSurfaceFn(x, y);
    const pf = new THREE.Vector3(x, y, z + thickness * 0.5);
    ringFront.push(pf);
    ringBack.push(new THREE.Vector3(x, y, z - thickness * 0.5));
    ringCols.push(faceColorFn(pf));
  }

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    // Front face (+Z CCW for CCW outlinePts)
    pushTri(surfPos, surfCol, cFront, ringFront[i], ringFront[j], colCenter, ringCols[i], ringCols[j]);
    // Back face (-Z CCW)
    pushTri(surfPos, surfCol, cBack, ringBack[j], ringBack[i], colCenter, ringCols[j], ringCols[i]);
    // Perimeter cut-edge strip (outward CCW)
    pushTri(edgePos, edgeColArr, ringFront[i], ringBack[i], ringBack[j], edgeCol, edgeCol, edgeCol);
    pushTri(edgePos, edgeColArr, ringFront[i], ringBack[j], ringFront[j], edgeCol, edgeCol, edgeCol);
  }

  const surfVerts = surfPos.length / 3;
  const edgeVerts = edgePos.length / 3;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute([...surfPos, ...edgePos], 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute([...surfCol, ...edgeColArr], 3));
  geom.clearGroups();
  geom.addGroup(0, surfVerts, 0);
  geom.addGroup(surfVerts, edgeVerts, 1);
  geom.computeVertexNormals();
  return geom;
}

function evalTorsoRadiusProfile(v: number): { px: number; pz: number; zShift: number } {
  const profileX = [0.001, 0.90, 1.04, 0.96, 0.78, 0.001];
  const profileZ = [0.001, 0.88, 0.98, 0.90, 0.74, 0.001];
  const scaled = THREE.MathUtils.clamp(v, 0, 1) * 5;
  const idx = Math.min(4, Math.floor(scaled));
  const frac = scaled - idx;
  return {
    px: THREE.MathUtils.lerp(profileX[idx], profileX[idx + 1], frac),
    pz: THREE.MathUtils.lerp(profileZ[idx], profileZ[idx + 1], frac),
    zShift: -0.016 * v + 0.010 * Math.sin(v * Math.PI)
  };
}

function buildSwimRingGeometry(spec: DozyFrogAssetSpec): THREE.BufferGeometry {
  const R = spec.proportions.ringMajorRadius;
  const rX = spec.proportions.ringTubeRadiusX;
  const rY = spec.proportions.ringTubeRadiusY;
  const tubularSegs = 16;
  const radialSegs = 6;

  const colTealLight = new THREE.Color(spec.palette.ringTealLight);
  const colTealMid = new THREE.Color(spec.palette.ringTealMid);
  const colTealShadow = new THREE.Color(spec.palette.ringTealShadow);
  const colCreamLight = new THREE.Color(spec.palette.ringCreamLight);
  const colCreamMid = new THREE.Color(spec.palette.ringCreamMid);
  const colCreamShadow = new THREE.Color(spec.palette.ringCreamShadow);
  const yCenter = rY * Math.sin(Math.PI / 3);

  const evalRingPt = (i: number, j: number): THREE.Vector3 => {
    const u = (i / tubularSegs) * Math.PI * 2 + Math.PI / 16;
    const phi = ((j + 0.5) / radialSegs) * Math.PI * 2 - Math.PI * 0.5;
    const rad = R + rX * Math.cos(phi);
    return new THREE.Vector3(Math.sin(u) * rad, yCenter + rY * Math.sin(phi), Math.cos(u) * rad);
  };

  const positions: number[] = [];
  const colors: number[] = [];
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: THREE.Color) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  for (let i = 0; i < tubularSegs; i++) {
    const isTeal = Math.floor(i / 2) % 2 === 0;
    const cLight = isTeal ? colTealLight : colCreamLight;
    const cMid = isTeal ? colTealMid : colCreamMid;
    const cShadow = isTeal ? colTealShadow : colCreamShadow;

    for (let j = 0; j < radialSegs; j++) {
      const p00 = evalRingPt(i, j);
      const p10 = evalRingPt(i + 1, j);
      const p11 = evalRingPt(i + 1, j + 1);
      const p01 = evalRingPt(i, j + 1);
      const midY = (p00.y + p10.y + p11.y + p01.y) * 0.25;
      const hNorm = THREE.MathUtils.clamp(midY / (yCenter * 2), 0, 1);
      const col =
        hNorm < 0.45
          ? cShadow.clone().lerp(cMid, hNorm / 0.45)
          : cMid.clone().lerp(cLight, (hNorm - 0.45) / 0.55);
      pushTri(p00, p10, p11, col);
      pushTri(p00, p11, p01, col);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

function buildFrogTorsoGeometry(spec: DozyFrogAssetSpec): THREE.BufferGeometry {
  const { torsoWidth: rxMax, torsoHeight: height, torsoDepth: rzMax } = spec.proportions;
  const segs = 10;
  const rings = 5;
  const yBottom = -0.08;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const y = yBottom + v * height;
    const { px, pz, zShift } = evalTorsoRadiusProfile(v);

    for (let s = 0; s < segs; s++) {
      const yaw = (s / segs) * Math.PI * 2;
      const backScale = Math.cos(yaw) < 0 ? 0.96 : 1.04;
      positions.push(
        Math.sin(yaw) * rxMax * px,
        y,
        Math.cos(yaw) * rzMax * pz * backScale + zShift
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
      if (r === 0) indices.push(a, c, d);
      else if (r === rings - 1) indices.push(a, b, d);
      else indices.push(a, b, c, a, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colBright = new THREE.Color(spec.palette.frogMossBright);
  const colMid = new THREE.Color(spec.palette.frogMossMid);
  const colShadow = new THREE.Color(spec.palette.frogMossShadow);

  setVertexColorBuffer(nonIndexed, (_i, pos) => {
    const h = THREE.MathUtils.clamp((pos.y - yBottom) / height, 0, 1);
    const back = THREE.MathUtils.clamp((-pos.z + 0.04) / 0.18, 0, 1) * 0.34;
    const c = colShadow.clone().lerp(colMid, THREE.MathUtils.clamp(h * 1.4, 0, 1));
    if (h > 0.52) c.lerp(colBright, (h - 0.52) * 1.15);
    c.lerp(colShadow, back);
    return c;
  });

  return nonIndexed;
}

/**
 * Conformal domed cream-yellow belly panel hugging the torso front surface (+0.005m proud)
 * with explicit center vertex so the torso never pokes through the belly. (32 tris)
 */
function buildBellyPanelGeometry(spec: DozyFrogAssetSpec, bonePos: THREE.Vector3): THREE.BufferGeometry {
  const { torsoWidth: rxMax, torsoHeight: height, torsoDepth: rzMax } = spec.proportions;
  const yBottom = -0.08;
  // Counter-clockwise outline staying on the convex torso barrel (v in [0.16, 0.80])
  const pts: Array<[number, number]> = [
    [-0.046, -0.068],
    [0.046, -0.068],
    [0.084, -0.046],
    [0.092, 0.024],
    [0.068, 0.086],
    [-0.068, 0.086],
    [-0.092, 0.024],
    [-0.084, -0.046]
  ];
  const colCream = new THREE.Color(spec.palette.bellyCream);
  const colShadow = new THREE.Color(spec.palette.bellyCreamShadow);

  const zSurfaceFn = (lx: number, ly: number): number => {
    const bodyY = bonePos.y + ly;
    const v = THREE.MathUtils.clamp((bodyY - yBottom) / height, 0.18, 0.76);
    const { px, pz, zShift } = evalTorsoRadiusProfile(v);
    const rx = Math.max(0.05, rxMax * px);
    const rz = rzMax * pz * 1.04;
    const ratio = Math.min(0.86, Math.abs(lx) / rx);
    const torsoFrontZ = Math.sqrt(Math.max(0.12, 1 - ratio * ratio)) * rz + zShift;
    return torsoFrontZ - bonePos.z + 0.010;
  };

  return buildDomedCardstockPanel(
    pts,
    zSurfaceFn,
    spec.proportions.paperEdgeThickness * 1.1,
    (pos) => colShadow.clone().lerp(colCream, THREE.MathUtils.clamp((pos.y + 0.09) / 0.20, 0, 1)),
    spec.palette.paperWhiteEdge
  );
}

/**
 * Conformal domed dorsal plate hugging the frog's rounded back (+0.005m proud) with zero side-view floating. (20 tris)
 */
function buildDorsalPlateGeometry(
  spec: DozyFrogAssetSpec,
  yCenterBody: number,
  halfW: number,
  halfH: number,
  colTop: THREE.Color,
  colBottom: THREE.Color
): THREE.BufferGeometry {
  const { torsoWidth: rxMax, torsoHeight: height, torsoDepth: rzMax } = spec.proportions;
  const yBottom = -0.08;
  // Counter-clockwise outline in local plate space (rotated PI around Y when mounted on back)
  const pts: Array<[number, number]> = [
    [-halfW * 0.62, -halfH],
    [halfW * 0.62, -halfH],
    [halfW, halfH * 0.16],
    [0, halfH],
    [-halfW, halfH * 0.16]
  ];

  const zSurfaceFn = (lx: number, ly: number): number => {
    const bodyY = yCenterBody + ly;
    const v = THREE.MathUtils.clamp((bodyY - yBottom) / height, 0.12, 0.88);
    const { px, pz, zShift } = evalTorsoRadiusProfile(v);
    const rx = Math.max(0.04, rxMax * px);
    const rz = rzMax * pz * 0.96;
    const ratio = Math.min(0.92, Math.abs(lx) / rx);
    // Distance from torso centerline along -Z, converted into rotated (+Z local = -Z body) space
    const torsoBackDist = Math.sqrt(Math.max(0.04, 1 - ratio * ratio)) * rz - zShift;
    return torsoBackDist + 0.005;
  };

  return buildDomedCardstockPanel(
    pts,
    zSurfaceFn,
    spec.proportions.paperEdgeThickness * 0.95,
    (pos) => colBottom.clone().lerp(colTop, THREE.MathUtils.clamp((pos.y + halfH) / (halfH * 2), 0, 1)),
    spec.palette.paperWhiteEdge
  );
}

function buildFrogHeadGeometry(spec: DozyFrogAssetSpec): THREE.BufferGeometry {
  const { headWidth: rxMax, headHeight: h, headDepth: rzMax } = spec.proportions;
  const segs = 10;
  const rings = 5;
  const positions: number[] = [];
  const indices: number[] = [];

  const profXArr = [0.001, 0.86, 1.06, 0.94, 0.66, 0.001];
  const profZArr = [0.001, 0.86, 1.04, 0.94, 0.70, 0.001];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const y = -0.026 + v * h;
    for (let s = 0; s < segs; s++) {
      const yaw = (s / segs) * Math.PI * 2;
      const isFront = Math.cos(yaw) > 0;
      const snoutPush = isFront && v > 0.15 && v < 0.72 ? 1.08 : 0.96;
      const cheekSquare = 1.0 + 0.05 * Math.pow(Math.sin(yaw), 2);
      positions.push(
        Math.sin(yaw) * rxMax * profXArr[r] * cheekSquare,
        y,
        Math.cos(yaw) * rzMax * profZArr[r] * snoutPush + 0.008 * Math.sin(v * Math.PI)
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
      if (r === 0) indices.push(a, c, d);
      else if (r === rings - 1) indices.push(a, b, d);
      else indices.push(a, b, c, a, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colBright = new THREE.Color(spec.palette.frogMossBright);
  const colMid = new THREE.Color(spec.palette.frogMossMid);
  const colShadow = new THREE.Color(spec.palette.frogMossShadow);
  const colCream = new THREE.Color(spec.palette.bellyCream);

  const posAttr = nonIndexed.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);
  const triCenter = new THREE.Vector3();
  const vTmp = new THREE.Vector3();

  for (let t = 0; t < posAttr.count; t += 3) {
    triCenter.set(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      vTmp.fromBufferAttribute(posAttr, t + k);
      triCenter.add(vTmp);
    }
    triCenter.multiplyScalar(1 / 3);

    let c: THREE.Color;
    if (triCenter.y < 0.032 && triCenter.z > 0.01) {
      c = colCream.clone();
    } else {
      const hNorm = THREE.MathUtils.clamp((triCenter.y + 0.02) / h, 0, 1);
      const backShade = THREE.MathUtils.clamp((-triCenter.z + 0.02) / 0.16, 0, 1) * 0.34;
      c = colMid.clone().lerp(colBright, THREE.MathUtils.clamp(hNorm * 1.15, 0, 1));
      c.lerp(colShadow, backShade);
    }

    for (let k = 0; k < 3; k++) {
      colors[(t + k) * 3] = c.r;
      colors[(t + k) * 3 + 1] = c.g;
      colors[(t + k) * 3 + 2] = c.b;
    }
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

function buildFrogMouthGeometry(spec: DozyFrogAssetSpec): THREE.BufferGeometry {
  const segs = 4;
  const halfAngle = 0.68;
  const radiusX = 0.168;
  const radiusZ = 0.150;
  const yBase = 0.038;
  const halfThick = 0.0052;
  const depth = 0.005;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = THREE.MathUtils.lerp(-halfAngle, halfAngle, u);
    const archY = Math.cos((u - 0.5) * Math.PI) * 0.008;
    const x = Math.sin(a) * radiusX;
    const z = Math.cos(a) * radiusZ + 0.008;
    const nx = Math.sin(a);
    const nz = Math.cos(a);

    positions.push(
      x + nx * depth, yBase + archY + halfThick, z + nz * depth,
      x + nx * depth, yBase + archY - halfThick, z + nz * depth,
      x, yBase + archY + halfThick, z,
      x, yBase + archY - halfThick, z
    );
  }

  for (let i = 0; i < segs; i++) {
    const o0 = i * 4;
    const o1 = (i + 1) * 4;
    indices.push(o0 + 0, o0 + 1, o1 + 1, o0 + 0, o1 + 1, o1 + 0);
    indices.push(o0 + 2, o0 + 0, o1 + 0, o0 + 2, o1 + 0, o1 + 2);
    indices.push(o0 + 1, o0 + 3, o1 + 3, o0 + 1, o1 + 3, o1 + 1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colMouth = new THREE.Color(spec.palette.mouthDark);
  setVertexColorBuffer(nonIndexed, () => colMouth);
  return nonIndexed;
}

function buildEyeDomeGeometry(spec: DozyFrogAssetSpec): THREE.BufferGeometry {
  const geom = new THREE.SphereGeometry(0.043, 8, 3);
  geom.scale(1.10, 0.92, 0.88);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colSclera = new THREE.Color(spec.palette.scleraCream);
  const colMoss = new THREE.Color(spec.palette.frogMossMid);
  const posAttr = nonIndexed.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);
  const ctr = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  for (let t = 0; t < posAttr.count; t += 3) {
    ctr.set(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      tmp.fromBufferAttribute(posAttr, t + k);
      ctr.add(tmp);
    }
    ctr.multiplyScalar(1 / 3);
    const c = ctr.z > 0.004 ? colSclera : colMoss;
    for (let k = 0; k < 3; k++) {
      colors[(t + k) * 3] = c.r;
      colors[(t + k) * 3 + 1] = c.g;
      colors[(t + k) * 3 + 2] = c.b;
    }
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

function buildEyelidHoodGeometry(spec: DozyFrogAssetSpec): THREE.BufferGeometry {
  const rx = 0.053;
  const ry = 0.045;
  const rz = 0.049;
  const segs = 5;
  const thick = 0.0055;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfIndices: number[] = [];
  const edgeIndices: number[] = [];

  const colLid = new THREE.Color(spec.palette.eyelidMoss);
  const colRim = new THREE.Color(spec.palette.eyelidRim);
  const colEdge = new THREE.Color(spec.palette.paperWhiteEdge);

  const addV = (p: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const phiTop = 0.14 * Math.PI;
  const phiBot = 0.50 * Math.PI;
  const evalShell = (theta: number, phi: number, dr: number): THREE.Vector3 => {
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    return new THREE.Vector3(Math.sin(theta) * sp * (rx + dr), cp * (ry + dr), Math.cos(theta) * sp * (rz + dr));
  };

  const outTop: number[] = [];
  const outBot: number[] = [];
  const inTop: number[] = [];
  const inBot: number[] = [];
  const edgeOut: number[] = [];
  const edgeIn: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const theta = THREE.MathUtils.lerp(-Math.PI * 0.58, Math.PI * 0.58, i / segs);
    const pOT = evalShell(theta, phiTop, thick * 0.5);
    const pOB = evalShell(theta, phiBot, thick * 0.5);
    const pIT = evalShell(theta, phiTop, -thick * 0.5);
    const pIB = evalShell(theta, phiBot, -thick * 0.5);
    outTop.push(addV(pOT, colLid));
    outBot.push(addV(pOB, colRim));
    inTop.push(addV(pIT, colRim));
    inBot.push(addV(pIB, colRim));
    edgeOut.push(addV(pOB, colEdge));
    edgeIn.push(addV(pIB, colEdge));
  }

  const poleOut = addV(new THREE.Vector3(0, ry + thick * 0.5, 0), colLid);
  const poleIn = addV(new THREE.Vector3(0, ry - thick * 0.5, 0), colRim);

  for (let i = 0; i < segs; i++) {
    surfIndices.push(poleOut, outTop[i], outTop[i + 1]);
    surfIndices.push(outTop[i], outBot[i], outBot[i + 1], outTop[i], outBot[i + 1], outTop[i + 1]);
    surfIndices.push(poleIn, inTop[i + 1], inTop[i]);
    surfIndices.push(inTop[i], inBot[i + 1], inBot[i], inTop[i], inTop[i + 1], inBot[i + 1]);
    edgeIndices.push(edgeOut[i], edgeIn[i], edgeIn[i + 1], edgeOut[i], edgeIn[i + 1], edgeOut[i + 1]);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex([...surfIndices, ...edgeIndices]);
  geom.clearGroups();
  geom.addGroup(0, surfIndices.length, 0);
  geom.addGroup(surfIndices.length, edgeIndices.length, 1);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Hexagonal warm-white goggle bezel with dark charcoal rubber cushion AND solid -Z back closing rim
 * so back views never look hollow. (60 tris per bezel)
 */
function buildGoggleBezelGeometry(spec: DozyFrogAssetSpec): THREE.BufferGeometry {
  const outerW = 0.054;
  const outerH = 0.040;
  const innerW = 0.039;
  const innerH = 0.026;
  const depth = 0.021;
  const cushionDepth = 0.011;

  const hexPts = (w: number, h: number): Array<[number, number]> => [
    [-w * 0.62, h],
    [w * 0.62, h],
    [w, 0],
    [w * 0.62, -h],
    [-w * 0.62, -h],
    [-w, 0]
  ];

  const oPts = hexPts(outerW, outerH);
  const iPts = hexPts(innerW, innerH);
  const n = oPts.length;

  const colWhite = new THREE.Color(spec.palette.goggleFrameWhite);
  const colShade = new THREE.Color(spec.palette.goggleFrameShade);
  const colCushion = new THREE.Color(spec.palette.goggleCushionDark);
  const colEdge = new THREE.Color(spec.palette.paperWhiteEdge);

  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];

  const pushTriTo = (
    pArr: number[],
    cArr: number[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    col: THREE.Color
  ) => {
    pArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    cArr.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  const zFront = depth * 0.5;
  const zBack = -depth * 0.5;
  const zCush = zBack - cushionDepth;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const o0f = new THREE.Vector3(oPts[i][0], oPts[i][1], zFront);
    const o1f = new THREE.Vector3(oPts[j][0], oPts[j][1], zFront);
    const i0f = new THREE.Vector3(iPts[i][0], iPts[i][1], zFront);
    const i1f = new THREE.Vector3(iPts[j][0], iPts[j][1], zFront);
    const o0b = new THREE.Vector3(oPts[i][0], oPts[i][1], zBack);
    const o1b = new THREE.Vector3(oPts[j][0], oPts[j][1], zBack);
    const i0b = new THREE.Vector3(iPts[i][0], iPts[i][1], zBack);
    const i1b = new THREE.Vector3(iPts[j][0], iPts[j][1], zBack);
    const o0c = new THREE.Vector3(oPts[i][0] * 0.94, oPts[i][1] * 0.94, zCush);
    const o1c = new THREE.Vector3(oPts[j][0] * 0.94, oPts[j][1] * 0.94, zCush);
    const i0c = new THREE.Vector3(iPts[i][0] * 0.94, iPts[i][1] * 0.94, zCush);
    const i1c = new THREE.Vector3(iPts[j][0] * 0.94, iPts[j][1] * 0.94, zCush);

    // Front bevel face (+Z)
    pushTriTo(surfPos, surfCol, o0f, i0f, i1f, colWhite);
    pushTriTo(surfPos, surfCol, o0f, i1f, o1f, colWhite);
    // Inner lens recess wall
    pushTriTo(surfPos, surfCol, i0f, i0b, i1b, colShade);
    pushTriTo(surfPos, surfCol, i0f, i1b, i1f, colShade);
    // Outer perimeter cut edge (warm paper-white cutEdgeMaterial)
    pushTriTo(edgePos, edgeCol, o0f, o1f, o1b, colEdge);
    pushTriTo(edgePos, edgeCol, o0f, o1b, o0b, colEdge);
    // Dark charcoal rubber gasket outer wall
    pushTriTo(surfPos, surfCol, o0b, o1b, o1c, colCushion);
    pushTriTo(surfPos, surfCol, o0b, o1c, o0c, colCushion);
    // Solid -Z back closing rim (eliminates hollow back-view artifact)
    pushTriTo(surfPos, surfCol, o0c, o1c, i1c, colCushion);
    pushTriTo(surfPos, surfCol, o0c, i1c, i0c, colCushion);
  }

  const surfVerts = surfPos.length / 3;
  const edgeVerts = edgePos.length / 3;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute([...surfPos, ...edgePos], 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute([...surfCol, ...edgeCol], 3));
  geom.clearGroups();
  geom.addGroup(0, surfVerts, 0);
  geom.addGroup(surfVerts, edgeVerts, 1);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Two-sided goggle lens slab with strictly non-degenerate front diagonal-highlight triangulation
 * (+Z) and solid dark-charcoal backing plate (-Z) sealing the goggle interior. (8 tris)
 */
function buildGoggleLensGeometry(spec: DozyFrogAssetSpec): THREE.BufferGeometry {
  const w = 0.039;
  const h = 0.026;
  const zFront = 0.004;
  const zBack = -0.021;

  const colDeep = new THREE.Color(spec.palette.goggleLensDeep);
  const colMid = new THREE.Color(spec.palette.goggleLensMid);
  const colHi = new THREE.Color(spec.palette.goggleLensHighlight);
  const colBack = new THREE.Color(spec.palette.goggleCushionDark);

  const positions: number[] = [];
  const colors: number[] = [];

  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], col: THREE.Color) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  // Front face (+Z CCW): 6 strictly non-degenerate triangles with crisp diagonal highlight band
  pushTri([-w, -h, zFront], [-w * 0.25, -h, zFront], [-w, h * 0.28, zFront], colDeep);
  pushTri([-w, h * 0.28, zFront], [-w * 0.25, -h, zFront], [w * 0.24, -h, zFront], colHi);
  pushTri([-w, h * 0.28, zFront], [w * 0.24, -h, zFront], [-w * 0.24, h, zFront], colHi);
  pushTri([-w, h * 0.28, zFront], [-w * 0.24, h, zFront], [-w, h, zFront], colHi);
  pushTri([-w * 0.24, h, zFront], [w * 0.24, -h, zFront], [w, -h, zFront], colMid);
  pushTri([-w * 0.24, h, zFront], [w, -h, zFront], [w, h, zFront], colMid);

  // Back backing plate (-Z CCW): seals goggle interior from rear view
  pushTri([-w, -h, zBack], [-w, h, zBack], [w, h, zBack], colBack);
  pushTri([-w, -h, zBack], [w, h, zBack], [w, -h, zBack], colBack);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

function buildGoggleStrapGeometry(spec: DozyFrogAssetSpec): THREE.BufferGeometry {
  const segs = 6;
  const halfH = 0.016;
  const thick = 0.010;
  const pts: THREE.Vector3[] = [];

  for (let i = 0; i <= segs; i++) {
    const angle = THREE.MathUtils.lerp(-Math.PI * 0.68, Math.PI * 0.68, i / segs);
    const x = Math.sin(angle) * 0.130;
    const z = -Math.cos(angle) * 0.106 + 0.002;
    const y = -0.010 - Math.cos(angle) * 0.036;
    pts.push(new THREE.Vector3(x, y, z));
  }

  const positions: number[] = [];
  const colors: number[] = [];
  const colRed = new THREE.Color(spec.palette.goggleStrapRed);
  const colShade = new THREE.Color(spec.palette.goggleStrapShadow);

  const pushQuad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, col: THREE.Color) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    for (let k = 0; k < 6; k++) colors.push(col.r, col.g, col.b);
  };

  for (let i = 0; i < segs; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const n0 = new THREE.Vector3(p0.x, 0, p0.z).normalize();
    const n1 = new THREE.Vector3(p1.x, 0, p1.z).normalize();

    const o0t = p0.clone().addScaledVector(n0, thick).add(new THREE.Vector3(0, halfH, 0));
    const o0b = p0.clone().addScaledVector(n0, thick).add(new THREE.Vector3(0, -halfH, 0));
    const o1t = p1.clone().addScaledVector(n1, thick).add(new THREE.Vector3(0, halfH, 0));
    const o1b = p1.clone().addScaledVector(n1, thick).add(new THREE.Vector3(0, -halfH, 0));
    const i0t = p0.clone().add(new THREE.Vector3(0, halfH, 0));
    const i0b = p0.clone().add(new THREE.Vector3(0, -halfH, 0));
    const i1t = p1.clone().add(new THREE.Vector3(0, halfH, 0));
    const i1b = p1.clone().add(new THREE.Vector3(0, -halfH, 0));

    pushQuad(o0t, o1t, o1b, o0b, colRed);
    pushQuad(i0t, i1t, o1t, o0t, colRed);
    pushQuad(o0b, o1b, i1b, i0b, colShade);
    pushQuad(i0b, i1b, i1t, i0t, colShade);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

function buildBentLimbTube(
  stations: Array<{ pos: THREE.Vector3; radius: number }>,
  colBase: THREE.Color,
  colTip: THREE.Color
): THREE.BufferGeometry {
  const sides = 5;
  const rings: THREE.Vector3[][] = [];

  for (let i = 0; i < stations.length; i++) {
    const curr = stations[i].pos;
    const prev = stations[Math.max(0, i - 1)].pos;
    const next = stations[Math.min(stations.length - 1, i + 1)].pos;
    const tangent = next.clone().sub(prev).normalize();
    const refUp = Math.abs(tangent.y) > 0.92 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(refUp, tangent).normalize();
    const up = new THREE.Vector3().crossVectors(tangent, right).normalize();

    const r = stations[i].radius;
    const ring: THREE.Vector3[] = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      ring.push(curr.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r));
    }
    rings.push(ring);
  }

  const positions: number[] = [];
  const colors: number[] = [];
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: THREE.Color) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  for (let i = 0; i < stations.length - 1; i++) {
    const col = colBase.clone().lerp(colTip, i / (stations.length - 1));
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      pushTri(r0[s], r0[sn], r1[sn], col);
      pushTri(r0[s], r1[sn], r1[s], col);
    }
  }

  const tipRing = rings[rings.length - 1];
  const tipCenter = stations[stations.length - 1].pos;
  for (let s = 0; s < sides; s++) {
    const sn = (s + 1) % sides;
    pushTri(tipRing[s], tipRing[sn], tipCenter, colTip);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

function buildWebbedFootCutout(
  scaleX: number,
  scaleY: number,
  thickness: number,
  colMain: THREE.Color,
  colTip: THREE.Color,
  edgeHex: string
): THREE.BufferGeometry {
  const pts: Array<[number, number]> = [
    [-0.016 * scaleX, 0],
    [-0.046 * scaleX, 0.062 * scaleY],
    [-0.018 * scaleX, 0.040 * scaleY],
    [0, 0.084 * scaleY],
    [0.018 * scaleX, 0.040 * scaleY],
    [0.046 * scaleX, 0.062 * scaleY],
    [0.016 * scaleX, 0]
  ];
  return buildCardstockCutout(
    pts,
    thickness,
    (pos) => colMain.clone().lerp(colTip, THREE.MathUtils.clamp(pos.y / (0.084 * scaleY), 0, 1)),
    edgeHex
  );
}

export class DozyFrogRig {
  public readonly spec: DozyFrogAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<DozyFrogBoneName, THREE.Bone>;
  public readonly sockets: Record<DozyFrogSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<DozyFrogBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private activeClip: DozyFrogClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private swimRingVisible = true;

  constructor(customSpec?: Partial<DozyFrogAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as DozyFrogAssetSpec)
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
    this.surfaceMaterial.name = 'dozy_frog_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { flatShading: false, roughness: 0.94 });
    this.cutEdgeMaterial.name = 'dozy_frog_paper_cut_edge';

    const boneMap = {} as Record<DozyFrogBoneName, THREE.Bone>;
    const restMap = {} as Record<DozyFrogBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as DozyFrogBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;
      if (bDef.parent) boneMap[bDef.parent as DozyFrogBoneName].add(bone);
      else this.root.add(bone);
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<DozyFrogSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as DozyFrogSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assemblePapercraftParts();
    this.setSwimRingVisible(true);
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

    // 1. Striped swim ring + back air valve
    const ringMesh = new THREE.Mesh(this.trackGeometry(buildSwimRingGeometry(this.spec)), this.surfaceMaterial);
    ringMesh.name = 'part_swim_ring';
    ringMesh.castShadow = true;
    ringMesh.receiveShadow = true;
    this.bones.ring_base.add(ringMesh);

    const valveGeom = this.trackGeometry(new THREE.CylinderGeometry(0.013, 0.017, 0.020, 4, 1));
    const colValve = new THREE.Color(p.ringCreamLight);
    setVertexColorBuffer(valveGeom, () => colValve);
    const valveMesh = new THREE.Mesh(valveGeom, this.surfaceMaterial);
    valveMesh.name = 'part_ring_valve';
    valveMesh.position.set(0.11, 0.146, -0.232);
    valveMesh.rotation.set(-0.32, 0.25, -0.14);
    this.bones.ring_base.add(valveMesh);

    // 2. Torso + conformal back papercraft dorsal plates
    const torsoMesh = new THREE.Mesh(this.trackGeometry(buildFrogTorsoGeometry(this.spec)), this.surfaceMaterial);
    torsoMesh.name = 'part_frog_torso';
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.bones.body_core.add(torsoMesh);

    const colMossBright = new THREE.Color(p.frogMossBright);
    const colMossMid = new THREE.Color(p.frogMossMid);
    const colMossShadow = new THREE.Color(p.frogMossShadow);

    const dorsalUpper = new THREE.Mesh(
      this.trackGeometry(buildDorsalPlateGeometry(this.spec, 0.104, 0.086, 0.048, colMossBright, colMossMid)),
      twoMats
    );
    dorsalUpper.name = 'part_dorsal_plate_upper';
    dorsalUpper.position.set(0, 0.104, 0);
    dorsalUpper.rotation.y = Math.PI;
    dorsalUpper.castShadow = true;
    this.bones.body_core.add(dorsalUpper);

    const dorsalLower = new THREE.Mesh(
      this.trackGeometry(buildDorsalPlateGeometry(this.spec, 0.036, 0.094, 0.046, colMossMid, colMossShadow)),
      twoMats
    );
    dorsalLower.name = 'part_dorsal_plate_lower';
    dorsalLower.position.set(0, 0.036, 0);
    dorsalLower.rotation.y = Math.PI;
    dorsalLower.castShadow = true;
    this.bones.body_core.add(dorsalLower);

    // 3. Conformal domed warm cream-yellow belly panel (zero torso poke-through, flush in side view)
    const bellyMesh = new THREE.Mesh(
      this.trackGeometry(buildBellyPanelGeometry(this.spec, this.restBonePositions.belly_breath)),
      twoMats
    );
    bellyMesh.name = 'part_belly_panel';
    bellyMesh.castShadow = true;
    bellyMesh.receiveShadow = true;
    this.bones.belly_breath.add(bellyMesh);

    // 4. Wide frog head + mouth + flush nostrils
    const headMesh = new THREE.Mesh(this.trackGeometry(buildFrogHeadGeometry(this.spec)), this.surfaceMaterial);
    headMesh.name = 'part_frog_head';
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.bones.head_neck.add(headMesh);

    const mouthMesh = new THREE.Mesh(this.trackGeometry(buildFrogMouthGeometry(this.spec)), this.surfaceMaterial);
    mouthMesh.name = 'part_frog_mouth';
    this.bones.head_neck.add(mouthMesh);

    const nostrilGeom = this.trackGeometry(new THREE.OctahedronGeometry(0.007, 0));
    const colMouth = new THREE.Color(p.mouthDark);
    setVertexColorBuffer(nostrilGeom, () => colMouth);
    const nostrilL = new THREE.Mesh(nostrilGeom, this.surfaceMaterial);
    nostrilL.name = 'part_nostril_l';
    nostrilL.position.set(-0.022, 0.070, 0.132);
    nostrilL.scale.set(0.9, 0.7, 0.6);
    const nostrilR = new THREE.Mesh(nostrilGeom, this.surfaceMaterial);
    nostrilR.name = 'part_nostril_r';
    nostrilR.position.set(0.022, 0.070, 0.132);
    nostrilR.scale.set(0.9, 0.7, 0.6);
    this.bones.head_neck.add(nostrilL, nostrilR);

    // 5. Raised sleepy eyes + flat hexagonal pupils + articulated eyelids
    const eyeDomeGeom = this.trackGeometry(buildEyeDomeGeometry(this.spec));
    const eyePosL = this.restBonePositions.eyelid_l;
    const eyePosR = this.restBonePositions.eyelid_r;

    const eyeDomeL = new THREE.Mesh(eyeDomeGeom, this.surfaceMaterial);
    eyeDomeL.name = 'part_eye_dome_l';
    eyeDomeL.position.copy(eyePosL);
    eyeDomeL.rotation.y = -0.18;
    eyeDomeL.castShadow = true;

    const eyeDomeR = new THREE.Mesh(eyeDomeGeom, this.surfaceMaterial);
    eyeDomeR.name = 'part_eye_dome_r';
    eyeDomeR.position.copy(eyePosR);
    eyeDomeR.rotation.y = 0.18;
    eyeDomeR.castShadow = true;

    const pupilGeom = this.trackGeometry(new THREE.CircleGeometry(0.0155, 6));
    const colPupil = new THREE.Color(p.pupilDark);
    setVertexColorBuffer(pupilGeom, () => colPupil);

    const pupilL = new THREE.Mesh(pupilGeom, this.surfaceMaterial);
    pupilL.name = 'part_pupil_l';
    pupilL.position.set(eyePosL.x - 0.004, eyePosL.y - 0.004, eyePosL.z + 0.0365);
    pupilL.rotation.y = -0.18;

    const pupilR = new THREE.Mesh(pupilGeom, this.surfaceMaterial);
    pupilR.name = 'part_pupil_r';
    pupilR.position.set(eyePosR.x + 0.004, eyePosR.y - 0.004, eyePosR.z + 0.0365);
    pupilR.rotation.y = 0.18;

    this.bones.head_neck.add(eyeDomeL, eyeDomeR, pupilL, pupilR);

    const eyelidGeom = this.trackGeometry(buildEyelidHoodGeometry(this.spec));
    const eyelidL = new THREE.Mesh(eyelidGeom, twoMats);
    eyelidL.name = 'part_eyelid_l';
    eyelidL.rotation.set(0.04, -0.18, 0.08);
    eyelidL.castShadow = true;
    this.bones.eyelid_l.add(eyelidL);

    const eyelidR = new THREE.Mesh(eyelidGeom, twoMats);
    eyelidR.name = 'part_eyelid_r';
    eyelidR.rotation.set(0.04, 0.18, -0.08);
    eyelidR.castShadow = true;
    this.bones.eyelid_r.add(eyelidR);

    // 6. Solid-backed forehead swimming goggles + tightly fitted brick-red strap & back buckle
    const bezelGeom = this.trackGeometry(buildGoggleBezelGeometry(this.spec));
    const lensGeom = this.trackGeometry(buildGoggleLensGeometry(this.spec));

    const goggleGroupL = new THREE.Group();
    goggleGroupL.position.set(-0.062, 0.024, 0.082);
    goggleGroupL.rotation.set(-0.42, -0.22, 0.06);
    const bezelL = new THREE.Mesh(bezelGeom, twoMats);
    bezelL.name = 'part_goggle_bezel_l';
    bezelL.castShadow = true;
    const lensL = new THREE.Mesh(lensGeom, this.surfaceMaterial);
    lensL.name = 'part_goggle_lens_l';
    goggleGroupL.add(bezelL, lensL);

    const goggleGroupR = new THREE.Group();
    goggleGroupR.position.set(0.062, 0.024, 0.082);
    goggleGroupR.rotation.set(-0.42, 0.22, -0.06);
    const bezelR = new THREE.Mesh(bezelGeom, twoMats);
    bezelR.name = 'part_goggle_bezel_r';
    bezelR.castShadow = true;
    const lensR = new THREE.Mesh(lensGeom, this.surfaceMaterial);
    lensR.name = 'part_goggle_lens_r';
    goggleGroupR.add(bezelR, lensR);

    const bridgeGeom = this.trackGeometry(new THREE.BoxGeometry(0.034, 0.017, 0.017));
    const colFrameWhite = new THREE.Color(p.goggleFrameWhite);
    setVertexColorBuffer(bridgeGeom, () => colFrameWhite);
    const bridgeMesh = new THREE.Mesh(bridgeGeom, this.surfaceMaterial);
    bridgeMesh.name = 'part_goggle_bridge';
    bridgeMesh.position.set(0, 0.026, 0.092);
    bridgeMesh.rotation.x = -0.42;

    const strapMesh = new THREE.Mesh(this.trackGeometry(buildGoggleStrapGeometry(this.spec)), this.surfaceMaterial);
    strapMesh.name = 'part_goggle_strap';
    strapMesh.castShadow = true;

    const buckleGeom = this.trackGeometry(new THREE.BoxGeometry(0.042, 0.040, 0.016));
    const colBuckle = new THREE.Color(p.goggleBuckleCream);
    setVertexColorBuffer(buckleGeom, () => colBuckle);
    const buckleMesh = new THREE.Mesh(buckleGeom, this.surfaceMaterial);
    buckleMesh.name = 'part_goggle_buckle_back';
    buckleMesh.position.set(0, -0.046, -0.114);
    buckleMesh.castShadow = true;

    this.bones.goggles_band.add(goggleGroupL, goggleGroupR, bridgeMesh, strapMesh, buckleMesh);

    // 7. Draped frog arms resting cleanly OVER the top/outer rim of the swim ring + 3-toed hands
    const colLimbMid = new THREE.Color(p.frogLimbMid);
    const colLimbTip = new THREE.Color(p.frogLimbTip);

    const buildArmAssembly = (side: -1 | 1): THREE.Group => {
      const grp = new THREE.Group();
      const armGeom = this.trackGeometry(
        buildBentLimbTube(
          [
            { pos: new THREE.Vector3(-side * 0.012, 0, 0), radius: 0.032 },
            { pos: new THREE.Vector3(side * 0.128, -0.018, 0.018), radius: 0.025 },
            { pos: new THREE.Vector3(side * 0.214, -0.048, 0.056), radius: 0.021 },
            { pos: new THREE.Vector3(side * 0.246, -0.092, 0.072), radius: 0.017 }
          ],
          colLimbMid,
          colLimbTip
        )
      );
      const armMesh = new THREE.Mesh(armGeom, this.surfaceMaterial);
      armMesh.name = side < 0 ? 'part_arm_l' : 'part_arm_r';
      armMesh.castShadow = true;
      armMesh.receiveShadow = true;

      const handGeom = this.trackGeometry(
        buildWebbedFootCutout(0.84, 0.78, prop.paperEdgeThickness * 0.85, colLimbMid, colLimbTip, p.paperWhiteEdge)
      );
      const handMesh = new THREE.Mesh(handGeom, twoMats);
      handMesh.name = side < 0 ? 'part_hand_l' : 'part_hand_r';
      handMesh.position.set(side * 0.246, -0.090, 0.072);
      handMesh.rotation.set(Math.PI * 0.78, side * 0.25, side * 0.18);
      handMesh.castShadow = true;

      grp.add(armMesh, handMesh);
      return grp;
    };

    this.bones.arm_l.add(buildArmAssembly(-1));
    this.bones.arm_r.add(buildArmAssembly(1));

    // 8. Extended lounging frog legs arching cleanly ABOVE the front rim + wide 3-toed webbed feet
    const buildLegAssembly = (side: -1 | 1): THREE.Group => {
      const grp = new THREE.Group();
      const kneeX = side * 0.054;
      const ankleX = side * 0.014;
      const ankleY = side < 0 ? 0.008 : 0.016;
      const ankleZ = side < 0 ? 0.296 : 0.304;

      const legGeom = this.trackGeometry(
        buildBentLimbTube(
          [
            { pos: new THREE.Vector3(0, 0, -0.015), radius: 0.032 },
            { pos: new THREE.Vector3(kneeX, 0.114, 0.118), radius: 0.027 },
            { pos: new THREE.Vector3(ankleX * 0.45 + kneeX * 0.55, 0.076, 0.220), radius: 0.021 },
            { pos: new THREE.Vector3(ankleX, ankleY, ankleZ), radius: 0.018 }
          ],
          colLimbMid,
          colLimbTip
        )
      );
      const legMesh = new THREE.Mesh(legGeom, this.surfaceMaterial);
      legMesh.name = side < 0 ? 'part_leg_l' : 'part_leg_r';
      legMesh.castShadow = true;
      legMesh.receiveShadow = true;

      const footGeom = this.trackGeometry(
        buildWebbedFootCutout(1.20, 1.12, prop.paperEdgeThickness * 0.9, colLimbMid, colLimbTip, p.paperWhiteEdge)
      );
      const footMesh = new THREE.Mesh(footGeom, twoMats);
      footMesh.name = side < 0 ? 'part_foot_l' : 'part_foot_r';
      footMesh.position.set(ankleX, ankleY, ankleZ);
      footMesh.rotation.set(Math.PI * 0.54, side * 0.24, side * -0.10);
      footMesh.castShadow = true;

      grp.add(legMesh, footMesh);
      return grp;
    };

    this.bones.leg_l.add(buildLegAssembly(-1));
    this.bones.leg_r.add(buildLegAssembly(1));
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[DozyFrogBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
    this.bones.ring_base.visible = this.swimRingVisible;

    if (!this.swimRingVisible) {
      // Relaxed seated pose with slightly wider foot separation so webbed toes never brush
      this.bones.arm_l.rotation.set(0.06, 0.28, 0.08);
      this.bones.arm_r.rotation.set(0.06, -0.28, -0.08);
      this.bones.leg_l.rotation.set(0.06, -0.14, 0);
      this.bones.leg_r.rotation.set(0.06, 0.14, 0);
    }
  }

  public setSwimRingVisible(visible: boolean): void {
    this.swimRingVisible = visible;
    this.bones.ring_base.visible = visible;
    this.sampleClip(this.activeClip, this.clipTimeSec, { turnSign: this.turnSign });
  }

  public isSwimRingVisible(): boolean {
    return this.swimRingVisible;
  }

  public setYaw(yawRad: number): void {
    this.facingYawRad = yawRad;
    this.bones.root_ground.rotation.y = yawRad;
  }

  public setFacingYaw(yawRad: number): void {
    this.setYaw(yawRad);
  }

  public setFacing8(dir: CompassDirection8): void {
    this.setYaw(COMPASS_YAW_RAD[dir]);
  }

  public setCompassDirection(dir: CompassDirection8): void {
    this.setFacing8(dir);
  }

  public getFacingYaw(): number {
    return this.facingYawRad;
  }

  public setTelegraph(value: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(value, 0, 1);
  }

  public setHitFlash(value: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(value, 0, 1);
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) this.setTelegraph(feedback.telegraph);
    if (feedback.hitFlash !== undefined) this.setHitFlash(feedback.hitFlash);
  }

  public getActiveClip(): DozyFrogClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: DozyFrogClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    return clipCfg.loop ? false : this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: DozyFrogClipName, options?: PlayClipOptions): void {
    this.activeClip = clip;
    this.clipTimeSec = options?.startTimeSec ?? 0;
    if (options?.turnSign !== undefined) this.turnSign = options.turnSign;
    this.sampleClip(clip, this.clipTimeSec, options);
  }

  public update(dtSec: number): void {
    const clipCfg = this.spec.clips[this.activeClip];
    this.clipTimeSec += Math.max(0, dtSec);
    if (clipCfg.loop && clipCfg.durationSec > 0) this.clipTimeSec %= clipCfg.durationSec;
    else this.clipTimeSec = Math.min(this.clipTimeSec, clipCfg.durationSec);
    this.sampleClip(this.activeClip, this.clipTimeSec, { turnSign: this.turnSign });
  }

  public sampleClip(clip: DozyFrogClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const sign = options?.turnSign ?? this.turnSign;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const phase = u * Math.PI * 2;
        const breath = Math.sin(phase) * cfg.breathAmp;

        b.belly_breath.scale.set(1 + breath * 0.65, 1 + breath * 0.45, 1 + breath * 1.45);
        b.body_core.position.y = rest.body_core.y + Math.max(0, breath) * 0.08;
        b.head_neck.rotation.x = Math.sin(phase - 0.6) * cfg.headBobRad;
        b.head_neck.rotation.z = Math.cos(phase * 0.5) * 0.035;

        let blink = 0;
        if (u >= cfg.blinkStart && u <= cfg.blinkEnd) {
          blink = Math.sin(((u - cfg.blinkStart) / (cfg.blinkEnd - cfg.blinkStart)) * Math.PI);
        }
        b.eyelid_l.rotation.x = blink * 0.50;
        b.eyelid_r.rotation.x = blink * 0.50;
        b.leg_l.rotation.x += Math.sin(phase) * cfg.footWiggleRad;
        b.leg_r.rotation.x += Math.cos(phase - 0.5) * cfg.footWiggleRad;
        break;
      }

      case 'nap': {
        const cfg = this.spec.clips.nap;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const phase = u * Math.PI * 2;
        const breath = (0.5 + 0.5 * Math.sin(phase)) * cfg.breathAmp;

        // Vertical compensation keeps torso/feet strictly grounded (minY >= 0) during forward slump
        b.body_core.position.y = rest.body_core.y + 0.012;
        b.body_core.rotation.x = 0.06;
        b.belly_breath.scale.set(1 + breath * 0.85, 1 + breath * 0.55, 1 + breath * 1.9);
        b.belly_breath.position.z = rest.belly_breath.z + breath * 0.08;
        b.head_neck.rotation.x = cfg.headDroopRad + Math.sin(phase - 0.8) * 0.035;
        b.head_neck.rotation.z = cfg.headTiltRad * sign;
        b.eyelid_l.rotation.x = 0.56;
        b.eyelid_r.rotation.x = 0.56;
        b.goggles_band.rotation.x = 0.06;
        const slump = this.swimRingVisible ? cfg.armSlumpRad : cfg.armSlumpRad * 0.25;
        b.arm_l.rotation.z += slump;
        b.arm_r.rotation.z -= slump;
        break;
      }

      case 'wake': {
        const cfg = this.spec.clips.wake;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const pop = Math.sin(Math.min(1, u / 0.55) * Math.PI);
        const alertHold = 1 - Math.pow(1 - Math.min(1, u / 0.35), 2.5);
        const spring = Math.exp(-4.5 * u) * Math.sin(u * Math.PI * 5);

        // Compensate backward lean so rear torso base stays strictly >= 0
        b.body_core.position.y = rest.body_core.y + pop * cfg.liftY + 0.014 * alertHold;
        b.body_core.rotation.x = -0.09 * alertHold;
        b.head_neck.rotation.x = cfg.headPitchUpRad * alertHold - pop * 0.08;
        b.head_neck.rotation.y = 0.08 * sign * pop;
        b.eyelid_l.rotation.x = -0.52 * alertHold;
        b.eyelid_r.rotation.x = -0.52 * alertHold;
        b.goggles_band.position.y = rest.goggles_band.y + Math.max(0, pop * cfg.gogglePopY + spring * 0.012);
        b.goggles_band.rotation.x = -0.14 * pop;
        b.arm_l.rotation.z -= cfg.armStartleRad * pop;
        b.arm_r.rotation.z += cfg.armStartleRad * pop;
        b.arm_l.rotation.x -= 0.24 * pop;
        b.arm_r.rotation.x -= 0.24 * pop;
        b.leg_l.rotation.x -= 0.14 * pop;
        b.leg_r.rotation.x -= 0.10 * pop;
        break;
      }

      case 'interact': {
        const cfg = this.spec.clips.interact;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const env = Math.sin(u * Math.PI);
        const wave = Math.sin(u * Math.PI * 4) * env;
        const nod = Math.sin(u * Math.PI * 2) * cfg.nodRad;

        b.belly_breath.scale.set(1 + env * cfg.breathPuff, 1 + env * cfg.breathPuff * 0.5, 1 + env * cfg.breathPuff * 1.4);
        b.head_neck.rotation.x = nod;
        b.head_neck.rotation.z = -0.10 * sign * env;
        b.eyelid_l.rotation.x = -0.26 * env;
        b.eyelid_r.rotation.x = -0.26 * env;

        if (sign >= 0) {
          b.arm_r.rotation.z += cfg.waveRaiseRad * env + wave * cfg.waveSwingRad;
          b.arm_r.rotation.x -= 0.52 * env;
        } else {
          b.arm_l.rotation.z -= cfg.waveRaiseRad * env + wave * cfg.waveSwingRad;
          b.arm_l.rotation.x -= 0.52 * env;
        }
        break;
      }

      case 'float_idle': {
        const cfg = this.spec.clips.float_idle;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const phase = u * Math.PI * 2;
        const bob = (0.5 + 0.5 * Math.sin(phase)) * cfg.bobHeight;
        const roll = Math.sin(phase * 0.5 + 0.4) * cfg.rollAmpRad;
        const pitch = Math.cos(phase) * cfg.pitchAmpRad;
        const yawDrift = Math.sin(phase - 0.7) * cfg.yawDriftRad;

        // Exact tilt-radius lift compensation so outer ring rim never dips below y = 0
        const tiltLift = 0.345 * (Math.abs(Math.sin(pitch)) + Math.abs(Math.sin(roll)));

        b.ring_base.position.y = rest.ring_base.y + bob + tiltLift;
        b.ring_base.rotation.set(pitch, yawDrift, roll);
        b.body_core.position.y = rest.body_core.y + bob + tiltLift;
        b.body_core.rotation.set(pitch * 0.85, yawDrift * 0.85, roll * 0.85);
        b.head_neck.rotation.set(-pitch * 0.45, -yawDrift * 0.35, -roll * 0.55);
        b.belly_breath.scale.set(1 + Math.sin(phase) * 0.03, 1, 1 + Math.sin(phase) * 0.07);
        b.leg_l.rotation.x += Math.sin(phase + 0.6) * cfg.legDriftRad;
        b.leg_r.rotation.x += Math.cos(phase) * cfg.legDriftRad;
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: DozyFrogSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
    for (const g of this.ownedGeometries) g.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createDozyFrogRig(customSpec?: Partial<DozyFrogAssetSpec>): DozyFrogRig {
  return new DozyFrogRig(customSpec);
}
