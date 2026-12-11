import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ShellApprenticeClipName = 'idle' | 'repair' | 'tumbled' | 'interact';
export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type ShellApprenticeSocketName =
  | 'ground'
  | 'centerMass'
  | 'headTop'
  | 'clawTipL'
  | 'clawTipR'
  | 'swimRingSocket';

export type ShellApprenticeBoneName =
  | 'root_ground'
  | 'body_pivot'
  | 'shell_back'
  | 'apron_sash'
  | 'head_face'
  | 'claw_l'
  | 'claw_r'
  | 'leg_fl'
  | 'leg_bl'
  | 'leg_fr'
  | 'leg_br'
  | 'swim_ring_mount';

export interface ShellApprenticeAssetSpec {
  schema: string;
  id: string;
  slug: string;
  displayName: string;
  island: string;
  category: string;
  role: string;
  palette: Record<string, string>;
  proportions: {
    shellLength: number;
    shellMouthRadius: number;
    shellApexRadius: number;
    torsoRadiusX: number;
    torsoRadiusY: number;
    torsoRadiusZ: number;
    headRadiusX: number;
    headRadiusY: number;
    headRadiusZ: number;
    paperEdgeThickness: number;
    swimRingMajorRadius: number;
    swimRingTubeRadius: number;
  };
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<
    ShellApprenticeSocketName,
    { bone: ShellApprenticeBoneName; offset: [number, number, number]; purpose: string }
  >;
  clips: {
    idle: { durationSec: number; loop: boolean; breathAmp: number; shellSwayRad: number; clawBobRad: number; headTiltRad: number };
    repair: { durationSec: number; loop: boolean; leanForwardRad: number; clawTapAmpRad: number; bodyBobAmp: number; shellRockRad: number };
    tumbled: { durationSec: number; loop: boolean; invertPitchRad: number; tumbledPivotY: number; rockRollRad: number; legFlailRad: number; clawFlailRad: number };
    interact: { durationSec: number; loop: boolean; hopHeight: number; waveAmpRad: number; headNodRad: number; shellBounceRad: number };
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

const DEFAULT_SPEC = assetSpecJson as unknown as ShellApprenticeAssetSpec;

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

function buildFacetedEllipsoid(
  rx: number,
  ry: number,
  rz: number,
  radialSegs: number,
  rings: number,
  colorFn: (pos: THREE.Vector3) => THREE.Color,
  squashBottom = 0
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const phi = (r / rings) * Math.PI;
    const sinPhi = Math.sin(phi);
    const yRaw = -Math.cos(phi) * ry;
    const y = yRaw < 0 ? yRaw * (1 - squashBottom) : yRaw;
    for (let s = 0; s < radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2;
      positions.push(Math.sin(a) * rx * sinPhi, y, Math.cos(a) * rz * sinPhi);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      const a = r * radialSegs + s;
      const b = r * radialSegs + sn;
      const c = (r + 1) * radialSegs + sn;
      const d = (r + 1) * radialSegs + s;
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
  setVertexColorBuffer(nonIndexed, (_i, pos) => colorFn(pos));
  return nonIndexed;
}

function buildFlatDiscPatch(
  rx: number,
  ry: number,
  segs: number,
  colorHex: string,
  halfBottomOnly = false
): THREE.BufferGeometry {
  const positions: number[] = [0, 0, 0];
  const indices: number[] = [];
  const startAngle = halfBottomOnly ? Math.PI : 0;
  const sweep = halfBottomOnly ? Math.PI : Math.PI * 2;
  const count = halfBottomOnly ? segs + 1 : segs;
  for (let i = 0; i < count; i++) {
    const a = startAngle + (i / segs) * sweep;
    positions.push(Math.cos(a) * rx, Math.sin(a) * ry, 0);
  }
  for (let i = 0; i < segs; i++) {
    const curr = i + 1;
    const next = halfBottomOnly ? i + 2 : ((i + 1) % segs) + 1;
    indices.push(0, curr, next);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const col = new THREE.Color(colorHex);
  setVertexColorBuffer(geom, () => col);
  return geom;
}

const SHELL_AXIS_UP = new THREE.Vector3(0, 0.80, -0.60).normalize();
const SHELL_AXIS_RIGHT = new THREE.Vector3(1, 0, 0);
const SHELL_AXIS_ORTHO = new THREE.Vector3().crossVectors(SHELL_AXIS_UP, SHELL_AXIS_RIGHT).normalize();

function evalSpiralShellCenter(v: number, length: number): THREE.Vector3 {
  const cx = Math.sin(v * Math.PI * 1.15) * 0.036;
  const cy = -0.075 + Math.pow(v, 0.90) * length * 0.86;
  const cz = 0.035 - Math.pow(v, 1.02) * length * 0.62;
  return new THREE.Vector3(cx, cy, cz);
}

/**
 * Plump cream/sand spiral shell with outward-facing normals, closed mouth plug, and warm striped banding.
 */
function buildSpiralShellGeometry(spec: ShellApprenticeAssetSpec): THREE.BufferGeometry {
  const prop = spec.proportions;
  const p = spec.palette;
  const radialSegs = 10;
  const rings = 8;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const colCream = new THREE.Color(p.shellCream);
  const colSand = new THREE.Color(p.shellSand);
  const colBand = new THREE.Color(p.shellBand);
  const colShadow = new THREE.Color(p.shellShadow);

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const center = evalSpiralShellCenter(v, prop.shellLength);

    let baseRadius: number;
    if (v >= 0.999) {
      baseRadius = 0.002;
    } else if (v <= 0.001) {
      baseRadius = prop.shellMouthRadius * 0.90;
    } else {
      const fullness = Math.sin(Math.pow(v, 0.68) * Math.PI * 0.88 + 0.22);
      const crownRound = Math.pow(1 - Math.pow(v, 2.2), 0.55);
      baseRadius = prop.shellMouthRadius * (0.34 + 0.72 * fullness) * crownRound;
    }

    for (let s = 0; s < radialSegs; s++) {
      const angle = (s / radialSegs) * Math.PI * 2;
      const whorlPhase = v * Math.PI * 4.6 + angle;
      const ridge = v > 0.08 && v < 0.94 ? 1.0 + 0.072 * Math.sin(whorlPhase) : 1.0;
      const radX = baseRadius * ridge * 1.06;
      const radY = baseRadius * ridge * 0.96;

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      positions.push(
        center.x + SHELL_AXIS_RIGHT.x * cosA * radX + SHELL_AXIS_ORTHO.x * sinA * radY,
        center.y + SHELL_AXIS_RIGHT.y * cosA * radX + SHELL_AXIS_ORTHO.y * sinA * radY,
        center.z + SHELL_AXIS_RIGHT.z * cosA * radX + SHELL_AXIS_ORTHO.z * sinA * radY
      );

      const stripe = Math.sin(v * Math.PI * 4.8 + angle);
      const c = colSand.clone();
      if (stripe > 0.15) {
        c.lerp(colCream, THREE.MathUtils.clamp((stripe - 0.15) * 1.12, 0, 0.95));
      } else if (stripe < -0.20) {
        c.lerp(colBand, THREE.MathUtils.clamp((-stripe - 0.20) * 1.15, 0, 0.90));
      }
      if (v < 0.12) {
        c.lerp(colShadow, (0.12 - v) * 2.5);
      }
      colors.push(c.r, c.g, c.b);
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      const a = r * radialSegs + s;
      const b = r * radialSegs + sn;
      const c = (r + 1) * radialSegs + sn;
      const d = (r + 1) * radialSegs + s;
      if (r === rings - 1) indices.push(a, b, d);
      else indices.push(a, b, c, a, c, d);
    }
  }

  const plugCenterIdx = positions.length / 3;
  const mouthCenter = evalSpiralShellCenter(0.0, prop.shellLength);
  positions.push(mouthCenter.x, mouthCenter.y, mouthCenter.z);
  colors.push(colShadow.r, colShadow.g, colShadow.b);
  for (let s = 0; s < radialSegs; s++) {
    const sn = (s + 1) % radialSegs;
    indices.push(plugCenterIdx, sn, s);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Die-cut warm paper-white cut-edge collar hugging the shell mouth rim (40 tris).
 */
function buildShellMouthRimGeometry(spec: ShellApprenticeAssetSpec): THREE.BufferGeometry {
  const segs = 10;
  const center = evalSpiralShellCenter(0.02, spec.proportions.shellLength);
  const rInner = spec.proportions.shellMouthRadius * 0.84;
  const rOuter = spec.proportions.shellMouthRadius * 0.99;
  const depth = spec.proportions.paperEdgeThickness * 2.0;

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];
  const colCream = new THREE.Color(spec.palette.shellCream);
  const colEdge = new THREE.Color(spec.palette.paperWhiteEdge);

  const addV = (p: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const frontOut: number[] = [];
  const frontIn: number[] = [];
  const edgeFront: number[] = [];
  const edgeBack: number[] = [];

  for (let s = 0; s < segs; s++) {
    const a = (s / segs) * Math.PI * 2;
    const dir = new THREE.Vector3()
      .addScaledVector(SHELL_AXIS_RIGHT, Math.cos(a) * 1.06)
      .addScaledVector(SHELL_AXIS_ORTHO, Math.sin(a) * 0.96);

    const pOutF = center.clone().addScaledVector(dir, rOuter).addScaledVector(SHELL_AXIS_UP, -depth * 0.5);
    const pInF = center.clone().addScaledVector(dir, rInner).addScaledVector(SHELL_AXIS_UP, -depth * 0.5);
    const pOutB = center.clone().addScaledVector(dir, rOuter).addScaledVector(SHELL_AXIS_UP, depth * 0.5);

    frontOut.push(addV(pOutF, colCream));
    frontIn.push(addV(pInF, colCream));
    edgeFront.push(addV(pOutF, colEdge));
    edgeBack.push(addV(pOutB, colEdge));
  }

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    surfaceIndices.push(frontIn[s], frontOut[sn], frontOut[s], frontIn[s], frontIn[sn], frontOut[sn]);
    edgeIndices.push(edgeFront[s], edgeFront[sn], edgeBack[sn], edgeFront[s], edgeBack[sn], edgeBack[s]);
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

function buildShellApexCapGeometry(spec: ShellApprenticeAssetSpec): THREE.BufferGeometry {
  const colCream = new THREE.Color(spec.palette.shellCream);
  const colBand = new THREE.Color(spec.palette.shellBand);
  return buildFacetedEllipsoid(0.088, 0.056, 0.084, 8, 3, (pos) => {
    const a = Math.atan2(pos.z, pos.x);
    return Math.sin(a * 2.0 + pos.y * 28.0) > 0 ? colCream : colBand;
  });
}

/**
 * Curved cream papercraft apron tucked cleanly inside the rear shell silhouette (zero rear white sliver).
 */
function buildApronGeometry(spec: ShellApprenticeAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const thickness = spec.proportions.paperEdgeThickness;
  const colFront = new THREE.Color(p.apronCream);
  const colShade = new THREE.Color(p.apronShade);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const cols = 4;
  const rows = 2;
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

  const outGrid: number[][] = [];
  const inGrid: number[][] = [];
  const eoGrid: number[][] = [];
  const eiGrid: number[][] = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const y = THREE.MathUtils.lerp(-0.115, 0.064, v);
    const arcHalf = THREE.MathUtils.lerp(1.02, 0.84, v);
    const radX = THREE.MathUtils.lerp(0.180, 0.168, v);
    const radZ = THREE.MathUtils.lerp(0.172, 0.160, v);

    const oRow: number[] = [];
    const iRow: number[] = [];
    const eoRow: number[] = [];
    const eiRow: number[] = [];

    for (let c = 0; c <= cols; c++) {
      const yaw = (c / cols - 0.5) * 2 * arcHalf;
      const nx = Math.sin(yaw);
      const nz = Math.cos(yaw);
      const px = nx * radX;
      const pz = nz * radZ;
      const shade = colShade.clone().lerp(colFront, 0.4 + 0.6 * v);

      oRow.push(addV(px + nx * thickness * 0.5, y, pz + nz * thickness * 0.5, shade));
      iRow.push(addV(px - nx * thickness * 0.5, y, pz - nz * thickness * 0.5, colShade));
      eoRow.push(addV(px + nx * thickness * 0.5, y, pz + nz * thickness * 0.5, colEdge));
      eiRow.push(addV(px - nx * thickness * 0.5, y, pz - nz * thickness * 0.5, colEdge));
    }
    outGrid.push(oRow);
    inGrid.push(iRow);
    eoGrid.push(eoRow);
    eiGrid.push(eiRow);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = outGrid[r][c], b = outGrid[r][c + 1], d = outGrid[r + 1][c + 1], e = outGrid[r + 1][c];
      surfaceIndices.push(a, b, d, a, d, e);
      const ia = inGrid[r][c], ib = inGrid[r][c + 1], id = inGrid[r + 1][c + 1], ie = inGrid[r + 1][c];
      surfaceIndices.push(ia, id, ib, ia, ie, id);
    }
  }
  for (let c = 0; c < cols; c++) {
    edgeIndices.push(eoGrid[0][c], eiGrid[0][c], eiGrid[0][c + 1], eoGrid[0][c], eiGrid[0][c + 1], eoGrid[0][c + 1]);
  }
  for (let r = 0; r < rows; r++) {
    edgeIndices.push(eoGrid[r][0], eoGrid[r + 1][0], eiGrid[r + 1][0], eoGrid[r][0], eiGrid[r + 1][0], eiGrid[r][0]);
    edgeIndices.push(eoGrid[r][cols], eiGrid[r + 1][cols], eoGrid[r + 1][cols], eoGrid[r][cols], eiGrid[r][cols], eiGrid[r + 1][cols]);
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
 * Smoky-plum waist sash belt tapered inward on the rear (-Z) arc so it never clips through the shell lower rim.
 */
function buildSashBeltGeometry(spec: ShellApprenticeAssetSpec): THREE.BufferGeometry {
  const segs = 10;
  const halfH = 0.027;
  const colLight = new THREE.Color(spec.palette.sashPlumLight);
  const colMid = new THREE.Color(spec.palette.sashPlumMid);
  const colDark = new THREE.Color(spec.palette.sashPlumDark);

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let s = 0; s < segs; s++) {
    const a = (s / segs) * Math.PI * 2;
    const cosA = Math.cos(a);
    const backTuck = cosA < 0 ? Math.abs(cosA) : 0;
    const rx = 0.188 - backTuck * 0.036;
    const rz = 0.178 - backTuck * 0.046;
    const x = Math.sin(a) * rx;
    const z = cosA * rz;
    const frontFactor = THREE.MathUtils.clamp((cosA + 1) * 0.5, 0, 1);
    const cTop = colDark.clone().lerp(colLight, frontFactor);
    const cBot = colDark.clone().lerp(colMid, frontFactor);
    positions.push(x, halfH, z, x, -halfH, z);
    colors.push(cTop.r, cTop.g, cTop.b, cBot.r, cBot.g, cBot.b);
  }
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const t0 = s * 2, b0 = s * 2 + 1, t1 = sn * 2, b1 = sn * 2 + 1;
    indices.push(t0, b0, b1, t0, b1, t1);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Die-cut papercraft ribbon bow loop/tail with strictly counter-clockwise 2D contour -> 100% outward normals & positive signed volume.
 */
function buildBowWingGeometry(
  length: number,
  width: number,
  thickness: number,
  colMain: THREE.Color,
  colShade: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const ht = thickness * 0.5;
  // Strictly CCW contour in XY so +Z front faces, -Z back faces, and perimeter cut edges all face outward
  const pts: Array<[number, number]> = [
    [0, 0],
    [length * 0.45, -hw * 0.92],
    [length, -hw * 0.68],
    [length, hw * 0.68],
    [length * 0.45, hw * 0.92]
  ];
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
  const f: number[] = [], b: number[] = [], ef: number[] = [], eb: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const c = i === 0 ? colShade : colMain;
    f.push(addV(x, y, ht, c));
    b.push(addV(x, y, -ht, colShade));
    ef.push(addV(x, y, ht, colEdge));
    eb.push(addV(x, y, -ht, colEdge));
  }
  for (let i = 1; i < pts.length - 1; i++) {
    surfIdx.push(f[0], f[i], f[i + 1]);
    surfIdx.push(b[0], b[i + 1], b[i]);
  }
  for (let i = 0; i < pts.length; i++) {
    const ni = (i + 1) % pts.length;
    edgeIdx.push(ef[i], eb[i], eb[ni], ef[i], eb[ni], ef[ni]);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex([...surfIdx, ...edgeIdx]);
  geom.clearGroups();
  geom.addGroup(0, surfIdx.length, 0);
  geom.addGroup(surfIdx.length, edgeIdx.length, 1);
  geom.computeVertexNormals();
  return geom;
}

function buildFriendlyClawGroup(
  spec: ShellApprenticeAssetSpec,
  side: -1 | 1,
  surfaceMat: THREE.MeshStandardMaterial,
  track: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const tag = side < 0 ? 'l' : 'r';
  const grp = new THREE.Group();
  grp.name = `part_claw_assembly_${tag}`;
  const colLight = new THREE.Color(spec.palette.crabCoralLight);
  const colMid = new THREE.Color(spec.palette.crabCoralMid);
  const colShadow = new THREE.Color(spec.palette.crabCoralShadow);

  const armGeom = track(new THREE.CylinderGeometry(0.026, 0.022, 0.068, 6, 1));
  setVertexColorBuffer(armGeom, (_i, pos) => (pos.y > 0 ? colMid : colShadow));
  const armMesh = new THREE.Mesh(armGeom, surfaceMat);
  armMesh.name = `part_claw_arm_${tag}`;
  armMesh.position.set(side * 0.02, -0.005, 0.025);
  armMesh.rotation.set(Math.PI * 0.45, 0, -side * 0.35);
  armMesh.castShadow = true;
  grp.add(armMesh);

  const mainPodGeom = track(
    buildFacetedEllipsoid(0.046, 0.056, 0.068, 6, 3, (pos) =>
      colShadow.clone().lerp(colLight, THREE.MathUtils.clamp((pos.y + 0.05) / 0.11, 0, 1))
    )
  );
  const mainPod = new THREE.Mesh(mainPodGeom, surfaceMat);
  mainPod.name = `part_claw_pod_${tag}`;
  mainPod.position.set(side * 0.048, -0.012, 0.095);
  mainPod.rotation.set(0.18, -side * 0.28, side * 0.18);
  mainPod.castShadow = true;
  grp.add(mainPod);

  const thumbGeom = track(
    buildFacetedEllipsoid(0.026, 0.026, 0.042, 6, 2, (pos) =>
      colMid.clone().lerp(colLight, THREE.MathUtils.clamp((pos.y + 0.03) / 0.06, 0, 1))
    )
  );
  const thumbMesh = new THREE.Mesh(thumbGeom, surfaceMat);
  thumbMesh.name = `part_claw_thumb_${tag}`;
  thumbMesh.position.set(side * 0.014, -0.026, 0.105);
  thumbMesh.rotation.set(0.25, side * 0.25, 0);
  thumbMesh.castShadow = true;
  grp.add(thumbMesh);

  return grp;
}

/**
 * Jointed two-segment walking leg with 100% outward-facing wall & cap normals and positive signed volume.
 */
function buildSegmentedLegGeometry(
  spec: ShellApprenticeAssetSpec,
  side: -1 | 1,
  zBias: number
): THREE.BufferGeometry {
  const segs = 5;
  const colLight = new THREE.Color(spec.palette.crabCoralLight);
  const colMid = new THREE.Color(spec.palette.crabCoralMid);
  const colShadow = new THREE.Color(spec.palette.crabCoralShadow);

  const stations: Array<{ p: THREE.Vector3; r: number; col: THREE.Color }> = [
    { p: new THREE.Vector3(0, 0.0, 0), r: 0.026, col: colShadow },
    { p: new THREE.Vector3(side * 0.082, -0.048, zBias * 0.65), r: 0.025, col: colMid },
    { p: new THREE.Vector3(side * 0.108, -0.132, zBias * 1.1), r: 0.020, col: colLight },
    { p: new THREE.Vector3(side * 0.108, -0.150, zBias * 1.12), r: 0.014, col: colShadow }
  ];

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const yOffset = i === stations.length - 1 ? 0 : Math.sin(a) * st.r * 0.28;
      positions.push(st.p.x + Math.cos(a) * st.r, st.p.y + yOffset, st.p.z + Math.sin(a) * st.r);
      colors.push(st.col.r, st.col.g, st.col.b);
    }
  }
  // Outward-facing tube walls: (a, b, c) and (a, c, d)
  for (let i = 0; i < stations.length - 1; i++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      const a = i * segs + s, b = i * segs + sn, c = (i + 1) * segs + sn, d = (i + 1) * segs + s;
      indices.push(a, b, c, a, c, d);
    }
  }
  // Top hip cap (+Y outward) so closed mesh has positive signed volume
  const hipCenterIdx = positions.length / 3;
  positions.push(stations[0].p.x, stations[0].p.y, stations[0].p.z);
  colors.push(colShadow.r, colShadow.g, colShadow.b);
  for (let s = 0; s < segs; s++) {
    indices.push(hipCenterIdx, (s + 1) % segs, s);
  }
  // Flat sole cap (-Y outward) at y = -0.150
  const soleCenterIdx = positions.length / 3;
  const soleSt = stations[stations.length - 1];
  positions.push(soleSt.p.x, soleSt.p.y, soleSt.p.z);
  colors.push(colShadow.r, colShadow.g, colShadow.b);
  const lastRingStart = (stations.length - 1) * segs;
  for (let s = 0; s < segs; s++) {
    indices.push(soleCenterIdx, lastRingStart + s, lastRingStart + ((s + 1) % segs));
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

function buildFrogSwimRingGroup(
  spec: ShellApprenticeAssetSpec,
  surfaceMat: THREE.MeshStandardMaterial,
  track: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'part_frog_swim_ring_variant';

  const p = spec.palette;
  const R = spec.proportions.swimRingMajorRadius;
  const r = spec.proportions.swimRingTubeRadius;
  const colBright = new THREE.Color(p.swimRingGreenBright);
  const colMid = new THREE.Color(p.swimRingGreenMid);
  const colDark = new THREE.Color(p.swimRingGreenDark);
  const colCream = new THREE.Color(p.swimRingBellyCream);

  const torusGeom = new THREE.TorusGeometry(R, r, 6, 12);
  torusGeom.rotateX(Math.PI * 0.5);
  const nonIndexedTorus = track(torusGeom.toNonIndexed());
  torusGeom.dispose();
  nonIndexedTorus.computeVertexNormals();

  setVertexColorBuffer(nonIndexedTorus, (_i, pos) => {
    const angle = Math.atan2(pos.x, pos.z);
    if ((Math.abs(angle - Math.PI) < 0.55 || Math.abs(angle + Math.PI) < 0.55) && pos.y < 0.025) {
      return colCream;
    }
    if (Math.abs(Math.abs(angle) - Math.PI * 0.52) < 0.34 && pos.y > -0.015) {
      return colDark;
    }
    const segBucket = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 12);
    return segBucket % 2 === 0 ? colBright : colMid;
  });

  const ringMesh = new THREE.Mesh(nonIndexedTorus, surfaceMat);
  ringMesh.name = 'part_swim_ring_torus';
  ringMesh.castShadow = true;
  ringMesh.receiveShadow = true;
  grp.add(ringMesh);

  const eyeSocketGeom = track(buildFacetedEllipsoid(0.036, 0.034, 0.034, 6, 2, (pos) => (pos.y > 0 ? colBright : colMid)));
  const eyeWhiteGeom = track(buildFlatDiscPatch(0.022, 0.022, 6, p.eyeWhite));
  const eyePupilGeom = track(buildFlatDiscPatch(0.011, 0.011, 6, p.eyePupil));

  for (const side of [-1, 1] as const) {
    const tag = side < 0 ? 'l' : 'r';
    const eyeAngle = side * 0.34;
    const frogEye = new THREE.Mesh(eyeSocketGeom, surfaceMat);
    frogEye.name = `part_swim_ring_frog_eye_${tag}`;
    frogEye.position.set(Math.sin(eyeAngle) * (R + 0.008), r * 0.85, Math.cos(eyeAngle) * (R + 0.008));
    frogEye.castShadow = true;

    const ew = new THREE.Mesh(eyeWhiteGeom, surfaceMat);
    ew.name = `part_swim_ring_eye_white_${tag}`;
    ew.position.set(0, 0.003, 0.034);
    ew.rotation.y = eyeAngle * 0.5;
    frogEye.add(ew);

    const ep = new THREE.Mesh(eyePupilGeom, surfaceMat);
    ep.name = `part_swim_ring_eye_pupil_${tag}`;
    ep.position.set(0, 0.003, 0.037);
    ep.rotation.y = eyeAngle * 0.5;
    frogEye.add(ep);
    grp.add(frogEye);
  }

  const frogMouthGeom = track(buildFlatDiscPatch(0.026, 0.018, 5, p.mouthTongue, true));
  const frogMouth = new THREE.Mesh(frogMouthGeom, surfaceMat);
  frogMouth.name = 'part_swim_ring_frog_mouth';
  frogMouth.position.set(0, 0.018, R + r + 0.003);
  grp.add(frogMouth);

  grp.rotation.x = -0.62;
  return grp;
}

export class ShellApprenticeRig {
  public readonly spec: ShellApprenticeAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<ShellApprenticeBoneName, THREE.Bone>;
  public readonly sockets: Record<ShellApprenticeSocketName, THREE.Object3D>;
  public readonly swimRingSocket: THREE.Object3D;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<ShellApprenticeBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private swimRingGroup!: THREE.Group;

  private activeClip: ShellApprenticeClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;
  private swimRingEquipped = false;

  constructor(customSpec?: Partial<ShellApprenticeAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as ShellApprenticeAssetSpec)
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
    this.surfaceMaterial.name = 'shell_apprentice_paper_surface';
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { flatShading: false, roughness: 0.94 });
    this.cutEdgeMaterial.name = 'shell_apprentice_paper_cut_edge';

    const boneMap = {} as Record<ShellApprenticeBoneName, THREE.Bone>;
    const restMap = {} as Record<ShellApprenticeBoneName, THREE.Vector3>;
    for (const bDef of this.spec.bones) {
      const bName = bDef.name as ShellApprenticeBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;
      if (bDef.parent) boneMap[bDef.parent as ShellApprenticeBoneName].add(bone);
      else this.root.add(bone);
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<ShellApprenticeSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as ShellApprenticeSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;
    this.swimRingSocket = socketMap.swimRingSocket;

    this.assemblePapercraftParts();
    this.setSwimRingEquipped(false);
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
    const track = <T extends THREE.BufferGeometry>(g: T): T => this.trackGeometry(g);

    // 1. Plump spiral conch shell + warm-white mouth collar + rounded spiral apex cap
    const shellMesh = new THREE.Mesh(track(buildSpiralShellGeometry(this.spec)), this.surfaceMaterial);
    shellMesh.name = 'part_spiral_shell';
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    this.bones.shell_back.add(shellMesh);

    const shellRimMesh = new THREE.Mesh(track(buildShellMouthRimGeometry(this.spec)), twoMats);
    shellRimMesh.name = 'part_shell_mouth_rim';
    shellRimMesh.castShadow = true;
    shellRimMesh.receiveShadow = true;
    this.bones.shell_back.add(shellRimMesh);

    const apexCapMesh = new THREE.Mesh(track(buildShellApexCapGeometry(this.spec)), this.surfaceMaterial);
    apexCapMesh.name = 'part_shell_apex_cap';
    apexCapMesh.position.copy(evalSpiralShellCenter(0.92, prop.shellLength));
    apexCapMesh.rotation.set(-0.62, 0.25, -0.18);
    apexCapMesh.castShadow = true;
    this.bones.shell_back.add(apexCapMesh);

    // 2. Coral-orange crab torso
    const colCoralLight = new THREE.Color(p.crabCoralLight);
    const colCoralMid = new THREE.Color(p.crabCoralMid);
    const colCoralShadow = new THREE.Color(p.crabCoralShadow);

    const torsoMesh = new THREE.Mesh(
      track(
        buildFacetedEllipsoid(prop.torsoRadiusX, prop.torsoRadiusY, prop.torsoRadiusZ, 10, 4, (pos) =>
          colCoralShadow.clone().lerp(colCoralLight, THREE.MathUtils.clamp((pos.y + prop.torsoRadiusY) / (prop.torsoRadiusY * 2), 0, 1) * 0.85)
        )
      ),
      this.surfaceMaterial
    );
    torsoMesh.name = 'part_crab_torso';
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.bones.body_pivot.add(torsoMesh);

    // 3. Cream apron + smoky-plum sash + front ribbon bow + tucked back sash knot
    const apronMesh = new THREE.Mesh(track(buildApronGeometry(this.spec)), twoMats);
    apronMesh.name = 'part_cream_apron';
    apronMesh.castShadow = true;
    apronMesh.receiveShadow = true;
    this.bones.apron_sash.add(apronMesh);

    const sashMesh = new THREE.Mesh(track(buildSashBeltGeometry(this.spec)), this.surfaceMaterial);
    sashMesh.name = 'part_plum_sash_belt';
    sashMesh.position.set(0, -0.015, 0);
    sashMesh.castShadow = true;
    this.bones.apron_sash.add(sashMesh);

    const colPlumLight = new THREE.Color(p.sashPlumLight);
    const colPlumMid = new THREE.Color(p.sashPlumMid);
    const colPlumDark = new THREE.Color(p.sashPlumDark);
    const colEdge = new THREE.Color(p.paperWhiteEdge);

    const bowGroup = new THREE.Group();
    bowGroup.name = 'part_front_plum_bow';
    bowGroup.position.set(0.072, -0.014, 0.178);
    bowGroup.rotation.y = 0.34;

    const bowLoopGeom = track(buildBowWingGeometry(0.068, 0.052, prop.paperEdgeThickness, colPlumLight, colPlumDark, colEdge));
    const bowLoopR = new THREE.Mesh(bowLoopGeom, twoMats);
    bowLoopR.name = 'part_bow_loop_r';
    bowLoopR.rotation.z = 0.16;
    bowGroup.add(bowLoopR);

    const bowLoopL = new THREE.Mesh(bowLoopGeom, twoMats);
    bowLoopL.name = 'part_bow_loop_l';
    bowLoopL.rotation.y = Math.PI;
    bowLoopL.rotation.z = 0.16;
    bowGroup.add(bowLoopL);

    const bowTailGeom = track(buildBowWingGeometry(0.062, 0.028, prop.paperEdgeThickness * 0.85, colPlumMid, colPlumDark, colEdge));
    const tailR = new THREE.Mesh(bowTailGeom, twoMats);
    tailR.name = 'part_bow_tail_r';
    tailR.rotation.z = -1.10;
    tailR.position.set(0.004, -0.010, -0.002);
    bowGroup.add(tailR);

    const tailL = new THREE.Mesh(bowTailGeom, twoMats);
    tailL.name = 'part_bow_tail_l';
    tailL.rotation.y = Math.PI;
    tailL.rotation.z = -1.18;
    tailL.position.set(-0.004, -0.010, -0.002);
    bowGroup.add(tailL);

    const knotGeom = track(buildFacetedEllipsoid(0.020, 0.018, 0.016, 6, 2, () => colPlumLight));
    const frontKnot = new THREE.Mesh(knotGeom, this.surfaceMaterial);
    frontKnot.name = 'part_bow_front_knot';
    frontKnot.position.set(0, 0, 0.006);
    bowGroup.add(frontKnot);
    this.bones.apron_sash.add(bowGroup);

    const backKnot = new THREE.Mesh(knotGeom, this.surfaceMaterial);
    backKnot.name = 'part_back_sash_knot';
    backKnot.position.set(0, -0.022, -0.138);
    backKnot.scale.set(1.15, 1.0, 0.9);
    this.bones.apron_sash.add(backKnot);

    // 4. Rounded friendly crab head + large eyes + cheek blush + cheerful smile
    const headMesh = new THREE.Mesh(
      track(
        buildFacetedEllipsoid(prop.headRadiusX, prop.headRadiusY, prop.headRadiusZ, 10, 5, (pos) =>
          colCoralMid.clone().lerp(colCoralLight, THREE.MathUtils.clamp((pos.y + prop.headRadiusY) / (prop.headRadiusY * 2), 0, 1))
        , 0.12)
      ),
      this.surfaceMaterial
    );
    headMesh.name = 'part_crab_head';
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.bones.head_face.add(headMesh);

    const eyeWhiteGeom = track(buildFlatDiscPatch(0.029, 0.032, 8, p.eyeWhite));
    const eyePupilGeom = track(buildFlatDiscPatch(0.016, 0.018, 8, p.eyePupil));
    const eyeSpecGeom = track(buildFlatDiscPatch(0.0055, 0.0055, 4, '#FFFFFF'));
    const cheekGeom = track(buildFlatDiscPatch(0.022, 0.013, 6, p.crabCheekBlush));

    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'l' : 'r';
      const eyeGroup = new THREE.Group();
      eyeGroup.name = `part_eye_${tag}`;
      eyeGroup.position.set(side * 0.044, 0.015, prop.headRadiusZ - 0.004);
      eyeGroup.rotation.set(-0.08, side * 0.34, 0);

      const ew = new THREE.Mesh(eyeWhiteGeom, this.surfaceMaterial);
      ew.name = `part_eye_white_${tag}`;
      eyeGroup.add(ew);

      const ep = new THREE.Mesh(eyePupilGeom, this.surfaceMaterial);
      ep.name = `part_eye_pupil_${tag}`;
      ep.position.set(0, -0.001, 0.003);
      eyeGroup.add(ep);

      const es = new THREE.Mesh(eyeSpecGeom, this.surfaceMaterial);
      es.name = `part_eye_spec_${tag}`;
      es.position.set(0.006, 0.007, 0.005);
      eyeGroup.add(es);
      this.bones.head_face.add(eyeGroup);

      const cheek = new THREE.Mesh(cheekGeom, this.surfaceMaterial);
      cheek.name = `part_cheek_blush_${tag}`;
      cheek.position.set(side * 0.074, -0.014, prop.headRadiusZ - 0.024);
      cheek.rotation.y = side * 0.62;
      this.bones.head_face.add(cheek);
    }

    const mouthBg = new THREE.Mesh(track(buildFlatDiscPatch(0.026, 0.024, 6, p.mouthDark, true)), this.surfaceMaterial);
    mouthBg.name = 'part_happy_mouth';
    mouthBg.position.set(0, -0.005, prop.headRadiusZ + 0.003);
    this.bones.head_face.add(mouthBg);

    const tongue = new THREE.Mesh(track(buildFlatDiscPatch(0.016, 0.013, 4, p.mouthTongue, true)), this.surfaceMaterial);
    tongue.name = 'part_happy_tongue';
    tongue.position.set(0, -0.012, prop.headRadiusZ + 0.005);
    this.bones.head_face.add(tongue);

    // 5. Two rounded friendly mitten claws
    this.bones.claw_l.add(buildFriendlyClawGroup(this.spec, -1, this.surfaceMaterial, track));
    this.bones.claw_r.add(buildFriendlyClawGroup(this.spec, 1, this.surfaceMaterial, track));

    // 6. Four segmented walking legs grounded cleanly at y = 0
    const legSpecs: Array<{ bone: ShellApprenticeBoneName; side: -1 | 1; zBias: number; name: string }> = [
      { bone: 'leg_fl', side: -1, zBias: 0.035, name: 'part_leg_fl' },
      { bone: 'leg_bl', side: -1, zBias: -0.042, name: 'part_leg_bl' },
      { bone: 'leg_fr', side: 1, zBias: 0.035, name: 'part_leg_fr' },
      { bone: 'leg_br', side: 1, zBias: -0.042, name: 'part_leg_br' }
    ];
    for (const ls of legSpecs) {
      const legMesh = new THREE.Mesh(track(buildSegmentedLegGeometry(this.spec, ls.side, ls.zBias)), this.surfaceMaterial);
      legMesh.name = ls.name;
      legMesh.castShadow = true;
      legMesh.receiveShadow = true;
      this.bones[ls.bone].add(legMesh);
    }

    // 7. Post-trade half-dry frog swim ring mounted on swimRingSocket
    this.swimRingGroup = buildFrogSwimRingGroup(this.spec, this.surfaceMaterial, track);
    this.swimRingSocket.add(this.swimRingGroup);
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[ShellApprenticeBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  public setSwimRingEquipped(equipped: boolean): void {
    this.swimRingEquipped = Boolean(equipped);
    if (this.swimRingGroup) this.swimRingGroup.visible = this.swimRingEquipped;
  }

  public isSwimRingEquipped(): boolean {
    return this.swimRingEquipped;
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

  public setTelegraph(intensity: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(intensity, 0, 1);
  }

  public setHitFlash(intensity: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(intensity, 0, 1);
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) this.setTelegraph(feedback.telegraph);
    if (feedback.hitFlash !== undefined) this.setHitFlash(feedback.hitFlash);
  }

  public getActiveClip(): ShellApprenticeClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: ShellApprenticeClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const cfg = this.spec.clips[this.activeClip];
    return !cfg.loop && this.clipTimeSec >= cfg.durationSec;
  }

  public playClip(clip: ShellApprenticeClipName, options?: PlayClipOptions): void {
    this.activeClip = clip;
    this.clipTimeSec = options?.startTimeSec ?? 0;
    if (options?.turnSign !== undefined) this.turnSign = options.turnSign;
    if (options?.applyVerticalArc !== undefined) this.applyVerticalArc = options.applyVerticalArc;
    this.sampleClip(clip, this.clipTimeSec, options);
  }

  public update(dtSec: number): void {
    const cfg = this.spec.clips[this.activeClip];
    this.clipTimeSec += Math.max(0, dtSec);
    this.clipTimeSec = cfg.loop && cfg.durationSec > 0
      ? this.clipTimeSec % cfg.durationSec
      : Math.min(this.clipTimeSec, cfg.durationSec);
    this.sampleClip(this.activeClip, this.clipTimeSec, {
      turnSign: this.turnSign,
      applyVerticalArc: this.applyVerticalArc
    });
  }

  public sampleClip(clip: ShellApprenticeClipName, timeSec: number, options?: PlayClipOptions): void {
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

        const sy = 1 + breath * 0.55;
        const pivotY = rest.body_pivot.y + breath * 0.28;
        b.body_pivot.position.y = pivotY;
        b.body_pivot.scale.set(1 - breath * 0.35, sy, 1 - breath * 0.35);

        // Exact inverse-scale foot compensation so soles remain flush at y = 0.000m across full breath cycle
        const exactLegY = 0.15 - pivotY / sy;
        b.leg_fl.position.y = exactLegY;
        b.leg_bl.position.y = exactLegY;
        b.leg_fr.position.y = exactLegY;
        b.leg_br.position.y = exactLegY;

        b.shell_back.rotation.set(Math.cos(phase - 0.3) * cfg.shellSwayRad * 0.55, 0, Math.sin(phase - 0.5) * cfg.shellSwayRad);
        b.head_face.rotation.set(Math.sin(phase * 2) * 0.03, 0, Math.sin(phase) * cfg.headTiltRad);
        b.claw_l.rotation.set(-0.10 + Math.sin(phase) * cfg.clawBobRad, 0.08 + Math.cos(phase) * 0.06, 0);
        b.claw_r.rotation.set(-0.10 + Math.sin(phase + Math.PI * 0.5) * cfg.clawBobRad, -0.08 - Math.cos(phase) * 0.06, 0);
        b.swim_ring_mount.rotation.z = Math.sin(phase - 0.6) * 0.04;
        break;
      }

      case 'repair': {
        const cfg = this.spec.clips.repair;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const tapL = Math.sin(phase);
        const tapR = Math.sin(phase + Math.PI);
        const bob = Math.abs(Math.sin(phase)) * cfg.bodyBobAmp;

        const pitch = cfg.leanForwardRad + Math.sin(phase * 2) * 0.05;
        b.body_pivot.rotation.set(pitch, Math.sin(phase) * 0.12 * sign, 0);
        b.body_pivot.position.y = rest.body_pivot.y - bob * 0.45;

        for (const lName of ['leg_fl', 'leg_bl', 'leg_fr', 'leg_br'] as const) {
          const rPos = rest[lName];
          b[lName].rotation.x = -pitch;
          b[lName].position.y = rPos.y + bob * 0.45 + Math.sin(pitch) * rPos.z + 0.008;
        }

        b.head_face.rotation.set(0.18 + Math.sin(phase * 2) * 0.08, Math.sin(phase) * 0.14, 0);
        b.claw_l.rotation.set(-0.32 + tapL * cfg.clawTapAmpRad, 0.36, -0.18 + tapL * 0.14);
        b.claw_r.rotation.set(-0.32 + tapR * cfg.clawTapAmpRad, -0.36, 0.18 - tapR * 0.14);
        b.shell_back.rotation.x = -0.06 + Math.sin(phase * 2 - 0.4) * cfg.shellRockRad;
        b.apron_sash.rotation.x = -0.06;
        break;
      }

      case 'tumbled': {
        const cfg = this.spec.clips.tumbled;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const rockZ = Math.sin(phase) * cfg.rockRollRad * sign;
        const rockX = Math.cos(phase * 2) * 0.04;

        b.body_pivot.position.set(0, cfg.tumbledPivotY, 0.02);
        b.body_pivot.rotation.order = 'YXZ';
        b.body_pivot.rotation.set(cfg.invertPitchRad + rockX, 0, Math.PI + rockZ);

        b.leg_fl.rotation.set(Math.sin(phase * 2) * cfg.legFlailRad, 0, -0.36 + Math.cos(phase * 2) * 0.24);
        b.leg_bl.rotation.set(Math.sin(phase * 2 + 1.4) * cfg.legFlailRad, 0, -0.30 - Math.cos(phase * 2) * 0.22);
        b.leg_fr.rotation.set(Math.sin(phase * 2 + Math.PI) * cfg.legFlailRad, 0, 0.36 - Math.cos(phase * 2) * 0.24);
        b.leg_br.rotation.set(Math.sin(phase * 2 + Math.PI + 1.4) * cfg.legFlailRad, 0, 0.30 + Math.cos(phase * 2) * 0.22);

        b.claw_l.rotation.set(-0.45 + Math.sin(phase * 2 + 0.5) * cfg.clawFlailRad, 0.22, -0.32);
        b.claw_r.rotation.set(-0.45 + Math.sin(phase * 2 + Math.PI + 0.5) * cfg.clawFlailRad, -0.22, 0.32);
        b.head_face.rotation.set(0.10, Math.sin(phase) * 0.16, Math.sin(phase * 2) * 0.08);
        break;
      }

      case 'interact': {
        const cfg = this.spec.clips.interact;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const hopArc = Math.sin(u * Math.PI);
        const hopY = useVerticalArc ? Math.pow(hopArc, 1.35) * cfg.hopHeight : 0;
        const wave = Math.sin(u * Math.PI * 5.0) * hopArc;

        b.body_pivot.position.y = rest.body_pivot.y + hopY;
        b.body_pivot.rotation.z = -0.06 * sign * hopArc;
        b.body_pivot.scale.set(1 - hopArc * 0.04, 1 + hopArc * 0.06, 1 - hopArc * 0.04);

        b.head_face.rotation.set(-cfg.headNodRad * Math.sin(u * Math.PI * 2), 0, 0.08 * sign * hopArc);
        b.claw_r.rotation.set(-0.85 * hopArc, -0.18, 0.45 * hopArc + wave * cfg.waveAmpRad);
        b.claw_l.rotation.set(-0.22 * hopArc, 0.25 * hopArc, -0.14 * hopArc);

        const tipTuck = hopArc * 0.22;
        b.leg_fl.rotation.z = -tipTuck;
        b.leg_bl.rotation.z = -tipTuck * 0.8;
        b.leg_fr.rotation.z = tipTuck;
        b.leg_br.rotation.z = tipTuck * 0.8;

        b.shell_back.rotation.x = -hopArc * cfg.shellBounceRad;
        b.swim_ring_mount.rotation.x = hopArc * 0.08;
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: ShellApprenticeSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createShellApprenticeRig(customSpec?: Partial<ShellApprenticeAssetSpec>): ShellApprenticeRig {
  return new ShellApprenticeRig(customSpec);
}
