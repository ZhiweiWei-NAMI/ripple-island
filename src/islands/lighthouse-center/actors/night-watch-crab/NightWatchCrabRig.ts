import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type NightWatchCrabClipName =
  | 'idle'
  | 'drowsy'
  | 'yawn'
  | 'startle'
  | 'interact'
  | 'turn';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type NightWatchCrabSocketName =
  | 'ground'
  | 'centerMass'
  | 'headTop'
  | 'eyemaskFront'
  | 'lanternLight'
  | 'clawTipR'
  | 'clawTipL';

export type NightWatchCrabBoneName =
  | 'root_ground'
  | 'body_lift'
  | 'shell_body'
  | 'eyemask_pivot'
  | 'mouth_jaw'
  | 'cloak_back'
  | 'claw_r'
  | 'claw_l'
  | 'lantern_pole'
  | 'lantern_swing'
  | 'leg_fl'
  | 'leg_fr'
  | 'leg_bl'
  | 'leg_br';

export interface NightWatchCrabAssetSpec {
  schema: string;
  id: string;
  displayName: string;
  island: string;
  category: string;
  palette: Record<string, string>;
  proportions: {
    shellRadiusX: number;
    shellRadiusY: number;
    shellRadiusZ: number;
    bodyCenterY: number;
    paperEdgeThickness: number;
    clawLength: number;
    legLength: number;
    lanternPoleLength: number;
    lanternHeight: number;
    lanternRadius: number;
  };
  bones: Array<{
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    NightWatchCrabSocketName,
    {
      bone: NightWatchCrabBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathAmp: number;
      swayRad: number;
      lanternSwingRad: number;
      cloakSwayRad: number;
    };
    drowsy: {
      durationSec: number;
      loop: boolean;
      nodPitchRad: number;
      sinkDropY: number;
      eyemaskDropRad: number;
      lanternDroopRad: number;
    };
    yawn: {
      durationSec: number;
      loop: boolean;
      leanBackRad: number;
      mouthOpenScale: [number, number, number];
      rubRaiseRad: number;
      eyemaskTiltRad: number;
    };
    startle: {
      durationSec: number;
      loop: boolean;
      jumpHeight: number;
      eyemaskPopRad: number;
      lanternRaiseRad: number;
      lanternWhipRad: number;
      cloakFlareRad: number;
    };
    interact: {
      durationSec: number;
      loop: boolean;
      bowPitchRad: number;
      waveAmpRad: number;
      lanternOfferRad: number;
      eyemaskLiftRad: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      stepLiftY: number;
      bankTiltRad: number;
      lanternDragRad: number;
      cloakDragRad: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn or sway direction sign (+1 left/CCW, -1 right/CW). Does not move world position. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical hop arc on local body_lift bone (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Passive game-controlled telegraph rim intensity in [0, 1]. Defaults to 0 and never auto-triggered by rig. */
  telegraph?: number;
  /** Passive game-controlled hit flash mix in [0, 1]. Defaults to 0 and never auto-triggered by rig. */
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

const DEFAULT_SPEC = assetSpecJson as unknown as NightWatchCrabAssetSpec;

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
 * Evaluates a point on the plump rounded caramel crab shell in local shell_body space.
 * vNorm in [0, 1]: 0 = bottom pole, 0.5 = equator, 1 = crown apex.
 */
function evalShellPoint(
  yawRad: number,
  vNorm: number,
  prop: NightWatchCrabAssetSpec['proportions'],
  radialAdd = 0,
  facetRipple = true
): THREE.Vector3 {
  const phi = (vNorm - 0.5) * Math.PI;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const plump = 1.0 + 0.06 * Math.exp(-Math.pow((vNorm - 0.42) / 0.28, 2));
  const facet = facetRipple ? 1.0 + 0.014 * Math.cos(yawRad * 6.0) : 1.0;

  const rx = prop.shellRadiusX * cosPhi * plump * facet + (cosPhi > 0.05 ? radialAdd : 0);
  const rz = prop.shellRadiusZ * cosPhi * plump * facet + (cosPhi > 0.05 ? radialAdd : 0);
  const ry = prop.shellRadiusY * sinPhi + (vNorm >= 0.99 ? radialAdd : vNorm <= 0.01 ? -radialAdd * 0.3 : 0);

  const frontPuff = Math.max(0, Math.cos(yawRad)) * Math.sin(vNorm * Math.PI) * 0.012;

  return new THREE.Vector3(Math.sin(yawRad) * rx, ry, Math.cos(yawRad) * rz + frontPuff);
}

/**
 * Builds the rounded caramel-brown crab shell body. (120 tris: 12 segs x 6 rings)
 */
function buildCrabShellGeometry(spec: NightWatchCrabAssetSpec): THREE.BufferGeometry {
  const radialSegs = 12;
  const rings = 6;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const twist = (r % 2) * (Math.PI / (radialSegs * 3.0));
    for (let s = 0; s < radialSegs; s++) {
      const yaw = (s / radialSegs) * Math.PI * 2 + twist;
      const p = evalShellPoint(yaw, v, spec.proportions, 0, true);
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

  const colLight = new THREE.Color(spec.palette.shellCaramelLight);
  const colMid = new THREE.Color(spec.palette.shellCaramelMid);
  const colShadow = new THREE.Color(spec.palette.shellCaramelShadow);
  const colBelly = new THREE.Color(spec.palette.shellUnderbelly);

  setVertexColorBuffer(nonIndexed, (_i, pos) => {
    const hNorm = THREE.MathUtils.clamp((pos.y + 0.21) / 0.42, 0, 1);
    const frontFactor = THREE.MathUtils.clamp((pos.z + 0.05) / 0.26, 0, 1);
    const c = colShadow.clone().lerp(colMid, THREE.MathUtils.clamp(hNorm * 1.25, 0, 1));
    if (hNorm > 0.52) {
      c.lerp(colLight, (hNorm - 0.52) * 1.2);
    }
    if (frontFactor > 0.45 && hNorm > 0.25 && hNorm < 0.72) {
      c.lerp(colBelly, (frontFactor - 0.45) * 0.45);
    }
    return c;
  });

  return nonIndexed;
}

/**
 * Builds a curved two-material papercraft panel (Group 0: surfaceMaterial, Group 1: cutEdgeMaterial)
 * with automatic outward winding alignment so outerColor always faces evalNormal regardless of UV sign.
 */
function buildCurvedCardGrid(
  cols: number,
  rows: number,
  evalPos: (u: number, v: number) => THREE.Vector3,
  evalNormal: (u: number, v: number) => THREE.Vector3,
  thickness: number,
  outerColorFn: (u: number, v: number) => THREE.Color,
  innerColorFn: (u: number, v: number) => THREE.Color,
  edgeColor: THREE.Color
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

  const outGrid: number[][] = [];
  const inGrid: number[][] = [];
  const outPosGrid: THREE.Vector3[][] = [];
  const inPosGrid: THREE.Vector3[][] = [];
  const normGrid: THREE.Vector3[][] = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const oRow: number[] = [];
    const iRow: number[] = [];
    const opRow: THREE.Vector3[] = [];
    const ipRow: THREE.Vector3[] = [];
    const nRow: THREE.Vector3[] = [];
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const base = evalPos(u, v);
      const n = evalNormal(u, v).normalize();
      const pOut = base.clone().addScaledVector(n, thickness * 0.5);
      const pIn = base.clone().addScaledVector(n, -thickness * 0.5);
      oRow.push(addV(pOut, outerColorFn(u, v)));
      iRow.push(addV(pIn, innerColorFn(u, v)));
      opRow.push(pOut);
      ipRow.push(pIn);
      nRow.push(n);
    }
    outGrid.push(oRow);
    inGrid.push(iRow);
    outPosGrid.push(opRow);
    inPosGrid.push(ipRow);
    normGrid.push(nRow);
  }

  // Detect natural UV cross-product orientation against desired outward normal
  const p00 = outPosGrid[0][0];
  const p10 = outPosGrid[0][1];
  const p01 = outPosGrid[1][0];
  const triNorm = new THREE.Vector3()
    .subVectors(p10, p00)
    .cross(new THREE.Vector3().subVectors(p01, p00));
  const flipWinding = triNorm.dot(normGrid[0][0]) < 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = outGrid[r][c];
      const b = outGrid[r][c + 1];
      const d = outGrid[r + 1][c];
      const e = outGrid[r + 1][c + 1];

      const ia = inGrid[r][c];
      const ib = inGrid[r][c + 1];
      const id = inGrid[r + 1][c];
      const ie = inGrid[r + 1][c + 1];

      if (!flipWinding) {
        surfaceIndices.push(a, b, e, a, e, d);
        surfaceIndices.push(ia, ie, ib, ia, id, ie);
      } else {
        surfaceIndices.push(a, e, b, a, d, e);
        surfaceIndices.push(ia, ib, ie, ia, ie, id);
      }
    }
  }

  const addEdgeStrip = (ptsOut: THREE.Vector3[], ptsIn: THREE.Vector3[], reverse = false) => {
    const rev = flipWinding ? !reverse : reverse;
    const oIdx = ptsOut.map((p) => addV(p, edgeColor));
    const iIdx = ptsIn.map((p) => addV(p, edgeColor));
    for (let i = 0; i < oIdx.length - 1; i++) {
      if (!rev) {
        edgeIndices.push(oIdx[i], iIdx[i], iIdx[i + 1], oIdx[i], iIdx[i + 1], oIdx[i + 1]);
      } else {
        edgeIndices.push(oIdx[i], oIdx[i + 1], iIdx[i + 1], oIdx[i], iIdx[i + 1], iIdx[i]);
      }
    }
  };

  addEdgeStrip(outPosGrid[0], inPosGrid[0], false);
  addEdgeStrip(outPosGrid[rows], inPosGrid[rows], true);

  const leftOut: THREE.Vector3[] = [];
  const leftIn: THREE.Vector3[] = [];
  const rightOut: THREE.Vector3[] = [];
  const rightIn: THREE.Vector3[] = [];
  for (let r = 0; r <= rows; r++) {
    leftOut.push(outPosGrid[r][0]);
    leftIn.push(inPosGrid[r][0]);
    rightOut.push(outPosGrid[r][cols]);
    rightIn.push(inPosGrid[r][cols]);
  }
  addEdgeStrip(leftOut, leftIn, true);
  addEdgeStrip(rightOut, rightIn, false);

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
 * Builds a two-material die-cut cardstock cutout (ExtrudeGeometry) for crisp facial features & bow tails.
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
 * Builds a rounded blunt mitten-like crab claw (warm friendly NPC silhouette, zero sharp spikes).
 */
function buildBluntCrabClawGeometry(
  signX: 1 | -1,
  spec: NightWatchCrabAssetSpec
): THREE.BufferGeometry {
  const colMid = new THREE.Color(spec.palette.clawMid);
  const colLight = new THREE.Color(spec.palette.shellCaramelLight);
  const colTip = new THREE.Color(spec.palette.clawTip);

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const appendShape = (
    geom: THREE.BufferGeometry,
    offset: THREE.Vector3,
    rot: THREE.Euler,
    scale: THREE.Vector3,
    colorFn: (p: THREE.Vector3) => THREE.Color
  ) => {
    const ni = geom.index ? geom.toNonIndexed() : geom;
    const mat4 = new THREE.Matrix4().compose(offset, new THREE.Quaternion().setFromEuler(rot), scale);
    const pos = ni.getAttribute('position');
    const baseIdx = positions.length / 3;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat4);
      positions.push(v.x, v.y, v.z);
      const c = colorFn(v);
      colors.push(c.r, c.g, c.b);
      indices.push(baseIdx + i);
    }
    if (ni !== geom) ni.dispose();
    geom.dispose();
  };

  // Short rounded forearm connecting shell to claw palm
  const armGeom = new THREE.CylinderGeometry(0.031, 0.036, 0.09, 6, 1);
  appendShape(
    armGeom,
    new THREE.Vector3(signX * 0.022, -0.008, 0.032),
    new THREE.Euler(Math.PI * 0.42, 0, -signX * 0.35),
    new THREE.Vector3(1, 1, 1),
    () => colTip
  );

  // Plump rounded blunt palm
  const palmGeom = new THREE.SphereGeometry(0.066, 6, 4);
  appendShape(
    palmGeom,
    new THREE.Vector3(signX * 0.052, -0.014, 0.102),
    new THREE.Euler(0.12, signX * 0.25, -signX * 0.18),
    new THREE.Vector3(0.92, 0.88, 1.18),
    (p) => (p.y > -0.01 ? colLight : colMid)
  );

  // Rounded upper blunt pincer lobe
  const upperLobe = new THREE.SphereGeometry(0.033, 5, 3);
  appendShape(
    upperLobe,
    new THREE.Vector3(signX * 0.035, 0.014, 0.16),
    new THREE.Euler(-0.18, -signX * 0.28, 0),
    new THREE.Vector3(0.95, 0.78, 1.32),
    () => colLight
  );

  // Rounded lower blunt thumb lobe
  const lowerLobe = new THREE.SphereGeometry(0.027, 5, 3);
  appendShape(
    lowerLobe,
    new THREE.Vector3(signX * 0.024, -0.030, 0.15),
    new THREE.Euler(0.28, -signX * 0.32, 0),
    new THREE.Vector3(0.9, 0.75, 1.24),
    () => colMid
  );

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.setIndex(indices);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Builds a short stubby curved crab leg whose tip lands flush at local y = -0.155 (world y = 0.000).
 * 35 triangles per leg.
 */
function buildShortCrabLegGeometry(
  signX: 1 | -1,
  signZ: 1 | -1,
  spec: NightWatchCrabAssetSpec
): THREE.BufferGeometry {
  const segs = 5;
  const rings = 3;
  const positions: number[] = [];
  const indices: number[] = [];

  const ringDefs = [
    { y: 0.02, rx: 0.035, rz: 0.035, cx: 0.0, cz: 0.0 },
    { y: -0.052, rx: 0.032, rz: 0.032, cx: signX * 0.028, cz: signZ * 0.018 },
    { y: -0.118, rx: 0.023, rz: 0.023, cx: signX * 0.038, cz: signZ * 0.026 },
    { y: -0.155, rx: 0.014, rz: 0.014, cx: signX * 0.028, cz: signZ * 0.026 }
  ];

  for (let r = 0; r <= rings; r++) {
    const rd = ringDefs[r];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      positions.push(rd.cx + Math.cos(a) * rd.rx, rd.y, rd.cz + Math.sin(a) * rd.rz);
    }
  }
  const bottomCenterIdx = positions.length / 3;
  const last = ringDefs[rings];
  positions.push(last.cx, last.y, last.cz);

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      const a = r * segs + s;
      const b = r * segs + sn;
      const c = (r + 1) * segs + sn;
      const d = (r + 1) * segs + s;
      indices.push(a, d, c, a, c, b);
    }
  }
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const a = rings * segs + s;
    const b = rings * segs + sn;
    indices.push(bottomCenterIdx, a, b);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();

  const colMid = new THREE.Color(spec.palette.legMid);
  const colTip = new THREE.Color(spec.palette.legTip);
  setVertexColorBuffer(nonIndexed, (_i, pos) => {
    const t = THREE.MathUtils.clamp((pos.y + 0.155) / 0.175, 0, 1);
    return colTip.clone().lerp(colMid, Math.pow(t, 0.72));
  });

  return nonIndexed;
}

/**
 * Builds the hanging warm-yellow glowing paper watch-lantern with dark wood cap & base.
 * Pivot at top hook (0, 0, 0), hanging down to y = -0.175.
 */
function buildWatchLanternGeometry(spec: NightWatchCrabAssetSpec): THREE.BufferGeometry {
  const colWood = new THREE.Color(spec.palette.lanternWood);
  const colWoodDark = new THREE.Color(spec.palette.lanternWoodDark);
  const colCore = new THREE.Color(spec.palette.lanternGlowCore);
  const colGold = new THREE.Color(spec.palette.lanternPaperGold);
  const colWarm = new THREE.Color(spec.palette.lanternPaperWarm);

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const appendPart = (
    geom: THREE.BufferGeometry,
    offsetY: number,
    colorFn: (p: THREE.Vector3) => THREE.Color
  ) => {
    const ni = geom.index ? geom.toNonIndexed() : geom;
    const pos = ni.getAttribute('position');
    const base = positions.length / 3;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      v.y += offsetY;
      positions.push(v.x, v.y, v.z);
      const c = colorFn(v);
      colors.push(c.r, c.g, c.b);
      indices.push(base + i);
    }
    if (ni !== geom) ni.dispose();
    geom.dispose();
  };

  // Hanging cord stem
  appendPart(new THREE.CylinderGeometry(0.007, 0.007, 0.032, 4, 1), -0.016, () => colWoodDark);

  // Top dark-wood lantern roof cap
  appendPart(new THREE.CylinderGeometry(0.020, 0.064, 0.032, 6, 1), -0.044, (p) =>
    p.y > -0.042 ? colWood : colWoodDark
  );

  // Hexagonal warm glowing paper lantern body
  const rMid = spec.proportions.lanternRadius;
  const rEnd = rMid * 0.80;
  const topY = -0.060;
  const midY = -0.108;
  const botY = -0.156;
  const bodySegs = 6;
  const bPos: number[] = [];
  const bIdx: number[] = [];
  const levels = [
    { y: topY, r: rEnd },
    { y: midY, r: rMid },
    { y: botY, r: rEnd }
  ];
  for (const lv of levels) {
    for (let s = 0; s < bodySegs; s++) {
      const a = (s / bodySegs) * Math.PI * 2;
      bPos.push(Math.cos(a) * lv.r, lv.y, Math.sin(a) * lv.r);
    }
  }
  for (let r = 0; r < 2; r++) {
    for (let s = 0; s < bodySegs; s++) {
      const sn = (s + 1) % bodySegs;
      const a = r * bodySegs + s;
      const b = r * bodySegs + sn;
      const c = (r + 1) * bodySegs + sn;
      const d = (r + 1) * bodySegs + s;
      bIdx.push(a, d, c, a, c, b);
    }
  }
  const bodyGeom = new THREE.BufferGeometry();
  bodyGeom.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
  bodyGeom.setIndex(bIdx);
  appendPart(bodyGeom, 0, (p) => {
    const distMid = Math.abs(p.y - midY) / 0.048;
    if (distMid < 0.35) return colCore.clone();
    return colGold.clone().lerp(colWarm, THREE.MathUtils.clamp((distMid - 0.35) * 1.15, 0, 1));
  });

  // Bottom dark-wood lantern tray
  appendPart(new THREE.CylinderGeometry(0.052, 0.034, 0.020, 6, 1), -0.165, () => colWoodDark);

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.setIndex(indices);
  merged.computeVertexNormals();
  return merged;
}

export class NightWatchCrabRig {
  public readonly spec: NightWatchCrabAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<NightWatchCrabBoneName, THREE.Bone>;
  public readonly sockets: Record<NightWatchCrabSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<NightWatchCrabBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private activeClip: NightWatchCrabClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: Partial<NightWatchCrabAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as NightWatchCrabAssetSpec)
      : DEFAULT_SPEC;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { flatShading: true, roughness: 0.88 });
    this.surfaceMaterial.name = 'night_watch_crab_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { flatShading: false, roughness: 0.94 });
    this.cutEdgeMaterial.name = 'night_watch_crab_paper_cut_edge';

    const boneMap = {} as Record<NightWatchCrabBoneName, THREE.Bone>;
    const restMap = {} as Record<NightWatchCrabBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as NightWatchCrabBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as NightWatchCrabBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<NightWatchCrabSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as NightWatchCrabSocketName;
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
    const colEdge = new THREE.Color(p.paperWhiteEdge);

    // 1. Rounded warm caramel-brown crab shell core
    const shellMesh = new THREE.Mesh(
      this.trackGeometry(buildCrabShellGeometry(this.spec)),
      this.surfaceMaterial
    );
    shellMesh.name = 'part_crab_shell_core';
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    this.bones.shell_body.add(shellMesh);

    // 1b. Dorsal layered papercraft shell ridge plate with warm-white cut edges
    const colShellLight = new THREE.Color(p.shellCaramelLight);
    const colShellMid = new THREE.Color(p.shellCaramelMid);
    const colShellDark = new THREE.Color(p.shellCaramelShadow);

    const dorsalPlateGeom = this.trackGeometry(
      buildCurvedCardGrid(
        3,
        2,
        (u, v) => {
          const yaw = Math.PI + (u - 0.5) * 1.55;
          const vNorm = 0.56 + v * 0.34;
          return evalShellPoint(yaw, vNorm, prop, 0.007 + v * 0.003, false);
        },
        (u, v) => {
          const yaw = Math.PI + (u - 0.5) * 1.55;
          const phi = (0.56 + v * 0.34 - 0.5) * Math.PI;
          return new THREE.Vector3(Math.sin(yaw) * Math.cos(phi), Math.sin(phi), Math.cos(yaw) * Math.cos(phi));
        },
        prop.paperEdgeThickness * 0.8,
        (_u, v) => colShellMid.clone().lerp(colShellLight, v),
        () => colShellDark,
        colEdge
      )
    );
    const dorsalPlate = new THREE.Mesh(dorsalPlateGeom, twoMats);
    dorsalPlate.name = 'part_shell_dorsal_plate';
    dorsalPlate.castShadow = true;
    this.bones.shell_body.add(dorsalPlate);

    // 2. Drowsy facial features (left half-open lazy eye, right closed crescent eye, wide yawning mouth)
    const colEyeWhite = new THREE.Color(p.eyeWhite);
    const colPupil = new THREE.Color(p.eyePupil);
    const colLid = new THREE.Color(p.eyelidWarm);
    const colMouth = new THREE.Color(p.mouthDeepRed);
    const colTongue = new THREE.Color(p.mouthTongue);

    // Left eye (-X): half-open sleepy eye (white sclera + dark pupil + heavy drooping eyelid)
    const leftEyePos = evalShellPoint(-0.34, 0.545, prop, 0.008, false);
    const scleraPts: Array<[number, number]> = [
      [-0.034, 0.008],
      [-0.030, -0.015],
      [-0.010, -0.025],
      [0.012, -0.025],
      [0.030, -0.013],
      [0.034, 0.008]
    ];
    const scleraGeom = this.trackGeometry(
      buildCardstockCutout(scleraPts, 0.005, () => colEyeWhite, p.paperWhiteEdge)
    );
    const scleraMesh = new THREE.Mesh(scleraGeom, twoMats);
    scleraMesh.name = 'part_eye_left_sclera';
    scleraMesh.position.copy(leftEyePos);
    scleraMesh.rotation.set(-0.08, -0.34, 0.06);
    this.bones.shell_body.add(scleraMesh);

    const pupilPts: Array<[number, number]> = [
      [-0.014, 0.004],
      [-0.013, -0.011],
      [0.0, -0.016],
      [0.013, -0.011],
      [0.014, 0.004]
    ];
    const pupilGeom = this.trackGeometry(
      buildCardstockCutout(pupilPts, 0.004, () => colPupil, p.eyePupil)
    );
    const pupilMesh = new THREE.Mesh(pupilGeom, this.surfaceMaterial);
    pupilMesh.name = 'part_eye_left_pupil';
    pupilMesh.position.copy(evalShellPoint(-0.34, 0.542, prop, 0.012, false));
    pupilMesh.rotation.set(-0.08, -0.34, 0.06);
    this.bones.shell_body.add(pupilMesh);

    const lidPts: Array<[number, number]> = [
      [-0.038, 0.019],
      [-0.038, 0.003],
      [0.038, 0.001],
      [0.038, 0.017]
    ];
    const lidGeom = this.trackGeometry(
      buildCardstockCutout(lidPts, 0.006, () => colLid, p.eyelidWarm)
    );
    const lidMesh = new THREE.Mesh(lidGeom, this.surfaceMaterial);
    lidMesh.name = 'part_eye_left_lid';
    lidMesh.position.copy(evalShellPoint(-0.34, 0.553, prop, 0.014, false));
    lidMesh.rotation.set(-0.08, -0.34, 0.06);
    this.bones.shell_body.add(lidMesh);

    // Right eye (+X): gently squinting closed crescent line
    const closedEyePts: Array<[number, number]> = [
      [-0.030, 0.004],
      [-0.010, -0.007],
      [0.010, -0.007],
      [0.030, 0.004],
      [0.026, 0.013],
      [0.008, 0.002],
      [-0.008, 0.002],
      [-0.026, 0.013]
    ];
    const closedEyeGeom = this.trackGeometry(
      buildCardstockCutout(closedEyePts, 0.006, () => colPupil, p.eyelidWarm)
    );
    const closedEyeMesh = new THREE.Mesh(closedEyeGeom, this.surfaceMaterial);
    closedEyeMesh.name = 'part_eye_right_closed';
    closedEyeMesh.position.copy(evalShellPoint(0.34, 0.550, prop, 0.010, false));
    closedEyeMesh.rotation.set(-0.08, 0.34, -0.05);
    this.bones.shell_body.add(closedEyeMesh);

    // Wide yawning oval mouth (#7A3434) + soft warm tongue mounted proud of shell front on mouth_jaw
    const mouthPts: Array<[number, number]> = [];
    const mSegs = 8;
    for (let i = 0; i < mSegs; i++) {
      const a = (i / mSegs) * Math.PI * 2;
      mouthPts.push([Math.cos(a) * 0.042, Math.sin(a) * 0.050]);
    }
    const mouthGeom = this.trackGeometry(
      buildCardstockCutout(
        mouthPts,
        0.008,
        (pos) => (pos.y < -0.016 ? colTongue : colMouth),
        p.mouthDeepRed
      )
    );
    const mouthMesh = new THREE.Mesh(mouthGeom, this.surfaceMaterial);
    mouthMesh.name = 'part_yawn_mouth';
    mouthMesh.position.set(0, 0, 0.008);
    mouthMesh.rotation.x = 0.14;
    this.bones.mouth_jaw.add(mouthMesh);

    // 3. Sea-breeze nap sleep mask (#6F99B0 with crisp cream trim #E5D8C0 & warm-white wave pattern #EFE8D8)
    const maskOrigin = this.restBonePositions.eyemask_pivot;
    const colMaskBlue = new THREE.Color(p.eyemaskBlue);
    const colMaskShade = new THREE.Color(p.eyemaskBlueShade);
    const colMaskTrim = new THREE.Color(p.eyemaskTrim);
    const colMaskWave = new THREE.Color(p.eyemaskWave);

    // Outer cream trim cushion backing (#E5D8C0) framing the sea-blue face cleanly
    const maskTrimGeom = this.trackGeometry(
      buildCurvedCardGrid(
        4,
        2,
        (u, v) => {
          const yaw = (u - 0.5) * 1.48;
          const edgePinch = Math.sin(u * Math.PI);
          const vSpan = 0.23 * (0.58 + 0.42 * edgePinch);
          const vNorm = 0.75 + (v - 0.5) * vSpan;
          return evalShellPoint(yaw, vNorm, prop, 0.014, false).sub(maskOrigin);
        },
        (u, v) => {
          const yaw = (u - 0.5) * 1.48;
          const phi = (0.75 + (v - 0.5) * 0.21 - 0.5) * Math.PI;
          return new THREE.Vector3(Math.sin(yaw) * Math.cos(phi), Math.sin(phi), Math.cos(yaw) * Math.cos(phi));
        },
        0.014,
        () => colMaskTrim,
        () => colMaskShade,
        colMaskTrim
      )
    );
    const maskTrimMesh = new THREE.Mesh(maskTrimGeom, twoMats);
    maskTrimMesh.name = 'part_eyemask_trim';
    maskTrimMesh.castShadow = true;
    this.bones.eyemask_pivot.add(maskTrimMesh);

    // Rich sea-blue sleep mask center face (#6F99B0) nested cleanly inside the cream trim
    const maskFaceGeom = this.trackGeometry(
      buildCurvedCardGrid(
        4,
        2,
        (u, v) => {
          const yaw = (u - 0.5) * 1.28;
          const edgePinch = Math.sin(u * Math.PI);
          const vSpan = 0.175 * (0.60 + 0.40 * edgePinch);
          const vNorm = 0.75 + (v - 0.5) * vSpan;
          return evalShellPoint(yaw, vNorm, prop, 0.023, false).sub(maskOrigin);
        },
        (u, v) => {
          const yaw = (u - 0.5) * 1.28;
          const phi = (0.75 + (v - 0.5) * 0.16 - 0.5) * Math.PI;
          return new THREE.Vector3(Math.sin(yaw) * Math.cos(phi), Math.sin(phi), Math.cos(yaw) * Math.cos(phi));
        },
        0.008,
        (u) => colMaskBlue.clone().lerp(colMaskShade, Math.abs(u - 0.5) * 0.42),
        () => colMaskShade,
        colMaskTrim
      )
    );
    const maskFaceMesh = new THREE.Mesh(maskFaceGeom, twoMats);
    maskFaceMesh.name = 'part_eyemask_blue_pad';
    this.bones.eyemask_pivot.add(maskFaceMesh);

    // Delicate warm-white sea-wave motif (#EFE8D8) across the sea-blue sleep mask
    const waveGeom = this.trackGeometry(
      buildCurvedCardGrid(
        5,
        1,
        (u, v) => {
          const yaw = (u - 0.5) * 1.02;
          const waveRipple = Math.sin(u * Math.PI * 3.0) * 0.026;
          const vNorm = 0.75 + waveRipple + (v - 0.5) * 0.032;
          return evalShellPoint(yaw, vNorm, prop, 0.030, false).sub(maskOrigin);
        },
        (u) => {
          const yaw = (u - 0.5) * 1.02;
          const phi = (0.75 - 0.5) * Math.PI;
          return new THREE.Vector3(Math.sin(yaw) * Math.cos(phi), Math.sin(phi), Math.cos(yaw) * Math.cos(phi));
        },
        0.006,
        () => colMaskWave,
        () => colMaskWave,
        colEdge
      )
    );
    const waveMesh = new THREE.Mesh(waveGeom, twoMats);
    waveMesh.name = 'part_eyemask_wave_motif';
    this.bones.eyemask_pivot.add(waveMesh);

    // Elastic side straps hugging shell temples
    for (const sideSign of [-1, 1] as const) {
      const strapGeom = this.trackGeometry(
        buildCurvedCardGrid(
          2,
          1,
          (u, v) => {
            const yaw = sideSign * (0.70 + u * 0.90);
            const vNorm = 0.71 - u * 0.14 + (v - 0.5) * 0.055;
            return evalShellPoint(yaw, vNorm, prop, 0.008, false).sub(maskOrigin);
          },
          (u) => {
            const yaw = sideSign * (0.70 + u * 0.90);
            const phi = (0.67 - 0.5) * Math.PI;
            return new THREE.Vector3(Math.sin(yaw) * Math.cos(phi), Math.sin(phi), Math.cos(yaw) * Math.cos(phi));
          },
          0.006,
          () => colMaskShade,
          () => colMaskShade,
          colMaskTrim
        )
      );
      const strapMesh = new THREE.Mesh(strapGeom, twoMats);
      strapMesh.name = sideSign < 0 ? 'part_eyemask_strap_l' : 'part_eyemask_strap_r';
      this.bones.eyemask_pivot.add(strapMesh);
    }

    // 4. Smoky-plum watchman cloak (#6D5270 / #583F5B), cream lining (#F2E5CE), warm-gold bow cord (#E8D2A6)
    const colPlum = new THREE.Color(p.cloakSmokePlum);
    const colPlumDark = new THREE.Color(p.cloakDeepPlum);
    const colCream = new THREE.Color(p.cloakInnerCream);
    const colGold = new THREE.Color(p.cordWarmGold);
    const colGoldShade = new THREE.Color(p.cordWarmGoldShade);

    // 4a. Warm cream inner tunic hem peeking cleanly beneath the cloak (leaving legs clearly visible)
    const liningGeom = this.trackGeometry(new THREE.CylinderGeometry(0.188, 0.222, 0.102, 10, 1, true));
    setVertexColorBuffer(liningGeom, (_i, pos) =>
      pos.y < -0.02 ? colCream.clone().lerp(colGold, 0.16) : colCream
    );
    const liningMesh = new THREE.Mesh(liningGeom, this.surfaceMaterial);
    liningMesh.name = 'part_cloak_cream_lining';
    liningMesh.position.set(0, -0.142, 0.005);
    liningMesh.castShadow = true;
    this.bones.shell_body.add(liningMesh);

    // 4b. Front-left and front-right draped smoky-plum cloak lapels (auto-oriented outward!)
    for (const sideSign of [-1, 1] as const) {
      const lapelGeom = this.trackGeometry(
        buildCurvedCardGrid(
          2,
          2,
          (u, v) => {
            const yaw = sideSign * (0.24 + u * 1.15 + v * 0.24);
            const r = 0.212 + v * 0.065;
            const y = -0.072 - v * 0.132;
            return new THREE.Vector3(Math.sin(yaw) * r, y, Math.cos(yaw) * r * 0.94);
          },
          (u, v) => {
            const yaw = sideSign * (0.24 + u * 1.15 + v * 0.24);
            return new THREE.Vector3(Math.sin(yaw), 0.18, Math.cos(yaw));
          },
          prop.paperEdgeThickness,
          (_u, v) => colPlum.clone().lerp(colPlumDark, v * 0.65),
          () => colCream,
          colEdge
        )
      );
      const lapelMesh = new THREE.Mesh(lapelGeom, twoMats);
      lapelMesh.name = sideSign < 0 ? 'part_cloak_lapel_l' : 'part_cloak_lapel_r';
      lapelMesh.castShadow = true;
      this.bones.shell_body.add(lapelMesh);
    }

    // 4c. Warm-gold collar cord & tied bow (#E8D2A6) right at front neckline
    const knotGeom = this.trackGeometry(new THREE.OctahedronGeometry(0.024, 0));
    setVertexColorBuffer(knotGeom, () => colGold);
    const knotMesh = new THREE.Mesh(knotGeom, this.surfaceMaterial);
    knotMesh.name = 'part_cloak_bow_knot';
    knotMesh.position.set(0, -0.104, 0.215);
    knotMesh.scale.set(1.25, 0.88, 0.85);
    this.bones.shell_body.add(knotMesh);

    const ribbonPts: Array<[number, number]> = [
      [-0.014, 0.0],
      [-0.022, -0.066],
      [0.0, -0.076],
      [0.018, -0.062],
      [0.012, 0.0]
    ];
    const ribbonGeom = this.trackGeometry(
      buildCardstockCutout(
        ribbonPts,
        0.008,
        (pos) => (pos.y < -0.04 ? colGoldShade : colGold),
        p.paperWhiteEdge
      )
    );
    for (const sideSign of [-1, 1] as const) {
      const rib = new THREE.Mesh(ribbonGeom, twoMats);
      rib.name = sideSign < 0 ? 'part_cloak_bow_tail_l' : 'part_cloak_bow_tail_r';
      rib.position.set(sideSign * 0.014, -0.106, 0.219);
      rib.rotation.set(-0.22, sideSign * 0.14, sideSign * 0.26);
      this.bones.shell_body.add(rib);
    }

    // 4d. Flowing smoky-plum back cloak cape mounted on cloak_back bone (outer plum, inner cream!)
    const cloakOrigin = this.restBonePositions.cloak_back;
    const backCapeGeom = this.trackGeometry(
      buildCurvedCardGrid(
        4,
        2,
        (u, v) => {
          const yaw = Math.PI + (u - 0.5) * 2.48;
          const flare = 0.232 + v * 0.115;
          const y = -0.032 - v * 0.182;
          return new THREE.Vector3(
            Math.sin(yaw) * flare - cloakOrigin.x,
            y - cloakOrigin.y,
            Math.cos(yaw) * flare * 0.92 - cloakOrigin.z
          );
        },
        (u) => {
          const yaw = Math.PI + (u - 0.5) * 2.48;
          return new THREE.Vector3(Math.sin(yaw), 0.24, Math.cos(yaw));
        },
        prop.paperEdgeThickness * 1.05,
        (u, v) => {
          const ridge = Math.abs(u - 0.5) < 0.28 ? 0.0 : 0.18;
          return colPlum.clone().lerp(colPlumDark, THREE.MathUtils.clamp(v * 0.72 + ridge, 0, 1));
        },
        () => colCream,
        colEdge
      )
    );
    const backCapeMesh = new THREE.Mesh(backCapeGeom, twoMats);
    backCapeMesh.name = 'part_cloak_back_cape';
    backCapeMesh.castShadow = true;
    backCapeMesh.receiveShadow = true;
    this.bones.cloak_back.add(backCapeMesh);

    // 5. Rounded blunt warm-brown claws (claw_r on +X for rubbing eyes, claw_l on -X holding lantern pole)
    const clawRMesh = new THREE.Mesh(
      this.trackGeometry(buildBluntCrabClawGeometry(1, this.spec)),
      this.surfaceMaterial
    );
    clawRMesh.name = 'part_claw_r';
    clawRMesh.castShadow = true;
    this.bones.claw_r.add(clawRMesh);

    const clawLMesh = new THREE.Mesh(
      this.trackGeometry(buildBluntCrabClawGeometry(-1, this.spec)),
      this.surfaceMaterial
    );
    clawLMesh.name = 'part_claw_l';
    clawLMesh.castShadow = true;
    this.bones.claw_l.add(clawLMesh);

    // 6. Short wooden pole (lantern_pole) + swinging warm-yellow paper lantern (lantern_swing)
    const colWood = new THREE.Color(p.lanternWood);
    const colWoodDark = new THREE.Color(p.lanternWoodDark);
    const poleGeom = this.trackGeometry(new THREE.CylinderGeometry(0.010, 0.013, prop.lanternPoleLength, 5, 1));
    setVertexColorBuffer(poleGeom, (_i, pos) => (pos.y > 0 ? colWood : colWoodDark));
    const poleMesh = new THREE.Mesh(poleGeom, this.surfaceMaterial);
    poleMesh.name = 'part_lantern_pole';
    poleMesh.position.set(-0.072, 0.028, 0.018);
    poleMesh.rotation.set(0.16, 0.0, 1.18);
    poleMesh.castShadow = true;
    this.bones.lantern_pole.add(poleMesh);

    const lanternMesh = new THREE.Mesh(
      this.trackGeometry(buildWatchLanternGeometry(this.spec)),
      this.surfaceMaterial
    );
    lanternMesh.name = 'part_watch_lantern';
    lanternMesh.castShadow = true;
    this.bones.lantern_swing.add(lanternMesh);

    // 7. Four short rounded crab legs planted flush at y = 0
    const legConfigs: Array<{
      bone: NightWatchCrabBoneName;
      signX: 1 | -1;
      signZ: 1 | -1;
      name: string;
    }> = [
      { bone: 'leg_fl', signX: -1, signZ: 1, name: 'part_leg_fl' },
      { bone: 'leg_fr', signX: 1, signZ: 1, name: 'part_leg_fr' },
      { bone: 'leg_bl', signX: -1, signZ: -1, name: 'part_leg_bl' },
      { bone: 'leg_br', signX: 1, signZ: -1, name: 'part_leg_br' }
    ];

    for (const lc of legConfigs) {
      const legGeom = this.trackGeometry(buildShortCrabLegGeometry(lc.signX, lc.signZ, this.spec));
      const legMesh = new THREE.Mesh(legGeom, this.surfaceMaterial);
      legMesh.name = lc.name;
      legMesh.castShadow = true;
      legMesh.receiveShadow = true;
      this.bones[lc.bone].add(legMesh);
    }
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[NightWatchCrabBoneName, THREE.Bone]>) {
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
   * Passive visual shader hooks exposed for game engine parity.
   * Always defaults to 0; NPC never triggers combat telegraph glow on its own.
   */
  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(feedback.telegraph, 0, 1);
    }
    if (feedback.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(feedback.hitFlash, 0, 1);
    }
  }

  public setTelegraph(weight: number): void {
    this.setSurfaceFeedback({ telegraph: weight });
  }

  public setHitFlash(weight: number): void {
    this.setSurfaceFeedback({ hitFlash: weight });
  }

  public getActiveClip(): NightWatchCrabClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: NightWatchCrabClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: NightWatchCrabClipName, options?: PlayClipOptions): void {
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

  public sampleClip(clip: NightWatchCrabClipName, timeSec: number, options?: PlayClipOptions): void {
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

        b.body_lift.position.y = rest.body_lift.y + breath * 0.24;
        b.shell_body.scale.set(1 - breath * 0.45, 1 + breath, 1 - breath * 0.4);
        b.shell_body.rotation.z = Math.sin(phase * 0.5) * cfg.swayRad;

        b.eyemask_pivot.rotation.x = Math.sin(phase - 0.5) * 0.03;
        b.mouth_jaw.scale.set(0.90, 0.80 + Math.sin(phase) * 0.08, 1);

        b.claw_r.rotation.set(0.18 + Math.sin(phase - 0.4) * 0.07, -0.18, -0.14);
        b.claw_l.rotation.set(-0.08 + Math.sin(phase) * 0.05, 0.14, 0.10);
        b.lantern_swing.rotation.z = Math.sin(phase - 0.9) * cfg.lanternSwingRad;
        b.lantern_swing.rotation.x = Math.cos(phase - 0.7) * (cfg.lanternSwingRad * 0.45);
        b.cloak_back.rotation.x = Math.sin(phase - 0.6) * cfg.cloakSwayRad;
        break;
      }

      case 'drowsy': {
        const cfg = this.spec.clips.drowsy;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const phase = u * Math.PI * 2;
        const nod = 0.55 + 0.45 * Math.sin(phase - Math.PI * 0.35);

        b.body_lift.position.y = rest.body_lift.y + cfg.sinkDropY * (0.65 + 0.35 * nod);
        b.shell_body.rotation.x = cfg.nodPitchRad * nod;
        b.shell_body.rotation.z = Math.sin(phase) * 0.065;
        b.shell_body.scale.set(1.03, 0.96, 1.03);

        // Pull sea-breeze sleep mask down cleanly over the eyes (offset +Z to clear cheek puff)
        b.eyemask_pivot.position.set(
          rest.eyemask_pivot.x,
          rest.eyemask_pivot.y - 0.012,
          rest.eyemask_pivot.z + 0.044
        );
        b.eyemask_pivot.rotation.x = cfg.eyemaskDropRad;
        b.eyemask_pivot.rotation.z = Math.sin(phase) * 0.03;

        // Soft sleepy snooze mouth
        b.mouth_jaw.scale.set(0.70, 0.62 + 0.12 * Math.sin(phase), 1);

        // Claws & lantern droop softly while staying cleanly above y = 0
        b.claw_r.rotation.set(0.32 + nod * 0.12, -0.22, -0.24);
        b.claw_l.rotation.set(0.08 + nod * 0.08, 0.12, -0.04);
        b.lantern_pole.rotation.z = cfg.lanternDroopRad * 0.45;
        b.lantern_swing.rotation.z = -cfg.lanternDroopRad * 0.45 + Math.sin(phase - 0.8) * 0.08;
        b.lantern_swing.rotation.x = -cfg.nodPitchRad * nod * 0.75;
        b.cloak_back.rotation.x = -0.05 + nod * 0.07;
        break;
      }

      case 'yawn': {
        const cfg = this.spec.clips.yawn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const env = Math.sin(u * Math.PI);
        const holdEnv = Math.pow(env, 0.72);

        b.body_lift.position.y = rest.body_lift.y + 0.016 * holdEnv;
        b.shell_body.rotation.x = cfg.leanBackRad * holdEnv;
        b.shell_body.scale.set(1 - 0.04 * holdEnv, 1 + 0.07 * holdEnv, 1 - 0.03 * holdEnv);

        // Wide signature yawn mouth!
        const [mx, my, mz] = cfg.mouthOpenScale;
        b.mouth_jaw.scale.set(
          THREE.MathUtils.lerp(0.90, mx, holdEnv),
          THREE.MathUtils.lerp(0.80, my, holdEnv),
          mz
        );

        // Right claw lifts up to rub right eye / nudge sleep mask rim
        const rubOsc = Math.sin(u * Math.PI * 5.0) * 0.10 * holdEnv;
        b.claw_r.rotation.set(
          -cfg.rubRaiseRad * holdEnv + rubOsc,
          -0.46 * holdEnv,
          0.42 * holdEnv
        );
        b.claw_r.position.set(
          rest.claw_r.x - 0.045 * holdEnv,
          rest.claw_r.y + 0.095 * holdEnv,
          rest.claw_r.z + 0.045 * holdEnv
        );

        // Sleep mask nudged slightly higher and playfully tilted
        b.eyemask_pivot.rotation.x = cfg.eyemaskTiltRad * holdEnv;
        b.eyemask_pivot.rotation.z = 0.09 * holdEnv + rubOsc * 0.35;

        b.claw_l.rotation.set(-0.10 * holdEnv, 0.16, 0.14 * holdEnv);
        b.lantern_swing.rotation.z = Math.sin(u * Math.PI * 3.0) * 0.16;
        b.cloak_back.rotation.x = 0.08 * holdEnv;
        break;
      }

      case 'startle': {
        const cfg = this.spec.clips.startle;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        let hopY = 0;
        let alertEnv = 0;
        let squashX = 1;
        let squashY = 1;
        if (u < 0.16) {
          const cU = u / 0.16;
          hopY = -0.022 * Math.sin(cU * Math.PI);
          alertEnv = cU * 0.35;
          squashX = 1 + 0.07 * cU;
          squashY = 1 - 0.09 * cU;
        } else if (u < 0.68) {
          const aU = (u - 0.16) / 0.52;
          const arc = Math.sin(aU * Math.PI);
          hopY = useVerticalArc ? arc * cfg.jumpHeight : 0;
          alertEnv = Math.min(1, 0.35 + aU * 1.4);
          squashX = 1 - 0.07 * arc;
          squashY = 1 + 0.10 * arc;
        } else {
          const sU = (u - 0.68) / 0.32;
          const settle = Math.sin(sU * Math.PI);
          hopY = -0.010 * settle;
          alertEnv = 1 - sU * 0.35;
          squashX = 1 + 0.05 * settle;
          squashY = 1 - 0.06 * settle;
        }

        b.body_lift.position.y = rest.body_lift.y + hopY;
        b.shell_body.scale.set(squashX, squashY, squashX);
        b.shell_body.rotation.x = -0.10 * alertEnv;

        // Pop sleep mask high onto forehead!
        b.eyemask_pivot.position.set(
          rest.eyemask_pivot.x,
          rest.eyemask_pivot.y + 0.018 * alertEnv,
          rest.eyemask_pivot.z - 0.010 * alertEnv
        );
        b.eyemask_pivot.rotation.x = cfg.eyemaskPopRad * alertEnv;
        b.mouth_jaw.scale.set(0.72, 1.05 * alertEnv + 0.45 * (1 - alertEnv), 1);

        // Hoist lantern high and forward to inspect the noise!
        b.claw_l.rotation.set(-cfg.lanternRaiseRad * alertEnv, 0.28 * alertEnv, -0.25 * alertEnv);
        b.claw_l.position.y = rest.claw_l.y + 0.065 * alertEnv;
        b.lantern_pole.rotation.z = -0.22 * alertEnv;
        b.lantern_swing.rotation.z = Math.sin(u * Math.PI * 5.0) * cfg.lanternWhipRad * (1 - u * 0.35);
        b.lantern_swing.rotation.x = 0.32 * alertEnv;

        b.claw_r.rotation.set(-0.42 * alertEnv, 0.25 * alertEnv, 0.52 * alertEnv);
        b.cloak_back.rotation.x = cfg.cloakFlareRad * alertEnv;

        const legAir = hopY > 0.01 ? Math.min(1, hopY / cfg.jumpHeight) : 0;
        b.leg_fl.position.y = rest.leg_fl.y + legAir * 0.058;
        b.leg_fr.position.y = rest.leg_fr.y + legAir * 0.058;
        b.leg_bl.position.y = rest.leg_bl.y + legAir * 0.048;
        b.leg_br.position.y = rest.leg_br.y + legAir * 0.048;
        break;
      }

      case 'interact': {
        const cfg = this.spec.clips.interact;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const env = Math.sin(u * Math.PI);

        b.body_lift.position.y = rest.body_lift.y + 0.01 * env;
        b.shell_body.rotation.x = cfg.bowPitchRad * env;
        b.shell_body.rotation.y = 0.08 * sign * env;

        b.eyemask_pivot.rotation.x = cfg.eyemaskLiftRad * env;
        b.mouth_jaw.scale.set(0.94, 0.85 + 0.24 * Math.abs(Math.sin(u * Math.PI * 4.0)) * env, 1);

        b.claw_l.rotation.set(-cfg.lanternOfferRad * env, 0.34 * env, 0.12 * env);
        b.lantern_swing.rotation.x = cfg.lanternOfferRad * 0.65 * env;
        b.lantern_swing.rotation.z = Math.sin(u * Math.PI * 3.0) * 0.14 * env;

        const wave = Math.sin(u * Math.PI * 4.0) * cfg.waveAmpRad * env;
        b.claw_r.rotation.set(-0.78 * env, -0.15 * env, 0.35 * env + wave);
        b.claw_r.position.y = rest.claw_r.y + 0.04 * env;

        b.cloak_back.rotation.x = 0.10 * env;
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);

        b.body_lift.position.y = rest.body_lift.y + (useVerticalArc ? arc * 0.022 : 0);
        b.shell_body.rotation.z = -sign * arc * cfg.bankTiltRad;
        b.shell_body.rotation.y = sign * arc * 0.10;

        const stepA = Math.max(0, Math.sin(u * Math.PI * 2.0)) * cfg.stepLiftY;
        const stepB = Math.max(0, -Math.sin(u * Math.PI * 2.0)) * cfg.stepLiftY;
        b.leg_fl.position.y = rest.leg_fl.y + stepA;
        b.leg_br.position.y = rest.leg_br.y + stepA;
        b.leg_fr.position.y = rest.leg_fr.y + stepB;
        b.leg_bl.position.y = rest.leg_bl.y + stepB;

        b.lantern_swing.rotation.z = -sign * arc * cfg.lanternDragRad;
        b.cloak_back.rotation.y = -sign * arc * cfg.cloakDragRad;
        b.eyemask_pivot.rotation.z = -sign * arc * 0.05;
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: NightWatchCrabSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createNightWatchCrabRig(
  customSpec?: Partial<NightWatchCrabAssetSpec>
): NightWatchCrabRig {
  return new NightWatchCrabRig(customSpec);
}
