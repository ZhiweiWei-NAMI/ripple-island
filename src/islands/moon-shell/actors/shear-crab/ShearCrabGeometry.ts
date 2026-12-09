import * as THREE from 'three';
import type { DeepPartial, GeometryPart, ShearCrabAssetSpec, ShearCrabBoneName, SurfaceUniforms } from './ShearCrabTypes';
import { CLAW_REST_PITCH_DOWN, MAJOR_CLAW_INWARD_YAW, MINOR_CLAW_INWARD_YAW, SOLE_HALF_DEPTH, SOLE_HALF_WIDTH } from './ShearCrabTypes';

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function deepMergeRecord(
  base: Record<string, unknown>,
  override: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  for (const key of Object.keys(override)) {
    const ov = override[key];
    if (ov === undefined) continue;
    const bv = base[key];
    if (isPlainRecord(bv) && isPlainRecord(ov)) {
      result[key] = deepMergeRecord(bv, ov);
    } else if (Array.isArray(ov)) {
      result[key] = [...ov];
    } else {
      result[key] = ov;
    }
  }
  return result;
}

export function deepMergeSpec(
  base: ShearCrabAssetSpec,
  override?: DeepPartial<ShearCrabAssetSpec>
): ShearCrabAssetSpec {
  if (!override || !isPlainRecord(override)) return base;
  return deepMergeRecord(
    base as unknown as Record<string, unknown>,
    override as unknown as Record<string, unknown>
  ) as unknown as ShearCrabAssetSpec;
}

export function createPaperMaterial(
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

  mat.customProgramCacheKey = () =>
    opts.flatShading ? 'ripple-paper-surface-v1' : 'ripple-paper-edge-v1';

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
 * Merges static sub-geometries under a single bone into one non-indexed BufferGeometry
 * with up to two material groups (0 = surfaceMaterial, 1 = cutEdgeMaterial) and zero redundant UVs.
 */
function mergeBoneParts(parts: GeometryPart[]): {
  geometry: THREE.BufferGeometry;
  hasCutEdge: boolean;
} {
  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];

  const v = new THREE.Vector3();
  const c = new THREE.Color(1, 1, 1);

  const pushVertex = (
    posAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
    colAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined,
    vertIdx: number,
    mat: THREE.Matrix4 | undefined,
    targetGroup: 0 | 1
  ) => {
    v.fromBufferAttribute(posAttr, vertIdx);
    if (mat) v.applyMatrix4(mat);
    if (colAttr) {
      c.setRGB(colAttr.getX(vertIdx), colAttr.getY(vertIdx), colAttr.getZ(vertIdx));
    } else {
      c.setRGB(1, 1, 1);
    }
    if (targetGroup === 1) {
      edgePos.push(v.x, v.y, v.z);
      edgeCol.push(c.r, c.g, c.b);
    } else {
      surfPos.push(v.x, v.y, v.z);
      surfCol.push(c.r, c.g, c.b);
    }
  };

  for (const part of parts) {
    const g = part.geometry;
    g.deleteAttribute('uv');
    const posAttr = g.getAttribute('position');
    const colAttr = g.getAttribute('color');
    const idxAttr = g.getIndex();
    const totalCount = idxAttr ? idxAttr.count : posAttr.count;

    if (g.groups.length > 0) {
      for (const grp of g.groups) {
        const targetGrp: 0 | 1 = grp.materialIndex === 1 ? 1 : 0;
        const end = Math.min(totalCount, grp.start + grp.count);
        for (let i = grp.start; i < end; i++) {
          const vi = idxAttr ? idxAttr.getX(i) : i;
          pushVertex(posAttr, colAttr, vi, part.matrix, targetGrp);
        }
      }
    } else {
      const targetGrp: 0 | 1 = part.defaultGroup ?? 0;
      for (let i = 0; i < totalCount; i++) {
        const vi = idxAttr ? idxAttr.getX(i) : i;
        pushVertex(posAttr, colAttr, vi, part.matrix, targetGrp);
      }
    }
    g.dispose();
  }

  const surfVertCount = surfPos.length / 3;
  const edgeVertCount = edgePos.length / 3;

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute([...surfPos, ...edgePos], 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute([...surfCol, ...edgeCol], 3));
  merged.deleteAttribute('uv');
  merged.clearGroups();

  if (edgeVertCount > 0) {
    if (surfVertCount > 0) {
      merged.addGroup(0, surfVertCount, 0);
    }
    merged.addGroup(surfVertCount, edgeVertCount, 1);
  }

  merged.computeVertexNormals();
  return {
    geometry: merged,
    hasCutEdge: edgeVertCount > 0
  };
}

/**
 * Builds a two-material die-cut cardstock cutout (group 0 = face, group 1 = warm paper-white cut edge).
 */
function buildCardstockCutout(
  outlinePts: Array<[number, number]>,
  thickness: number,
  faceCol: THREE.Color,
  edgeCol: THREE.Color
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

  for (let i = 0; i < posAttr.count; i++) {
    const col = isEdgeVertex[i] ? edgeCol : faceCol;
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  extruded.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return extruded;
}

interface TubeStation {
  center: THREE.Vector3;
  rx: number;
  ry: number;
  upHint?: THREE.Vector3;
  twistRad?: number;
}

/**
 * Lofts a closed polygonal origami prism/limb along arbitrary 3D stations with exact outward CCW normals.
 * Profile points must be ordered counter-clockwise in the (U, V) plane where U x V = +T.
 */
function buildLoftedOrigamiPrism(
  stations: TubeStation[],
  ccwUnitProfile: Array<[number, number]>,
  faceColors: THREE.Color[],
  opts?: {
    capStart?: boolean;
    capEnd?: boolean;
    startCapColor?: THREE.Color;
    endCapColor?: THREE.Color;
    endTipPoint?: THREE.Vector3;
    edgeFaceIndices?: number[];
  }
): THREE.BufferGeometry {
  const nSides = ccwUnitProfile.length;
  const edgeFaceSet = new Set(opts?.edgeFaceIndices ?? []);
  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];

  const pushTri = (
    target: 'surf' | 'edge',
    a: THREE.Vector3,
    b: THREE.Vector3,
    d: THREE.Vector3,
    col: THREE.Color
  ) => {
    const pArr = target === 'edge' ? edgePos : surfPos;
    const cArr = target === 'edge' ? edgeCol : surfCol;
    pArr.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
    cArr.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  const rings: THREE.Vector3[][] = [];
  let prevV = new THREE.Vector3(0, 1, 0);

  for (let k = 0; k < stations.length; k++) {
    const st = stations[k];
    const pPrev = k > 0 ? stations[k - 1].center : st.center;
    const pNext =
      k < stations.length - 1
        ? stations[k + 1].center
        : opts?.endTipPoint
          ? opts.endTipPoint
          : st.center;
    const tangent = new THREE.Vector3().subVectors(pNext, pPrev);
    if (tangent.lengthSq() < 1e-8) {
      tangent.set(0, 1, 0);
    } else {
      tangent.normalize();
    }

    const hint = st.upHint ? st.upHint.clone() : prevV.clone();
    let vVec = hint.addScaledVector(tangent, -hint.dot(tangent));
    if (vVec.lengthSq() < 1e-6) {
      const alt = Math.abs(tangent.y) < 0.85 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
      vVec = alt.addScaledVector(tangent, -alt.dot(tangent));
    }
    vVec.normalize();
    prevV = vVec.clone();

    // U = V x T guarantees U x V = +T
    const uVec = new THREE.Vector3().crossVectors(vVec, tangent).normalize();

    const twist = st.twistRad ?? 0;
    const cosT = Math.cos(twist);
    const sinT = Math.sin(twist);

    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i < nSides; i++) {
      const [pu, pv] = ccwUnitProfile[i];
      const ru = (pu * cosT - pv * sinT) * st.rx;
      const rv = (pu * sinT + pv * cosT) * st.ry;
      const pt = st.center
        .clone()
        .addScaledVector(uVec, ru)
        .addScaledVector(vVec, rv);
      ringPts.push(pt);
    }
    rings.push(ringPts);
  }

  for (let k = 0; k < rings.length - 1; k++) {
    const r0 = rings[k];
    const r1 = rings[k + 1];
    for (let i = 0; i < nSides; i++) {
      const inxt = (i + 1) % nSides;
      const col = faceColors[i % faceColors.length];
      const tgt: 'surf' | 'edge' = edgeFaceSet.has(i) ? 'edge' : 'surf';
      pushTri(tgt, r0[i], r0[inxt], r1[inxt], col);
      pushTri(tgt, r0[i], r1[inxt], r1[i], col);
    }
  }

  if (opts?.capStart && rings.length > 0) {
    const c0 = stations[0].center;
    const r0 = rings[0];
    const capCol = opts.startCapColor ?? faceColors[0];
    for (let i = 0; i < nSides; i++) {
      const inxt = (i + 1) % nSides;
      pushTri('surf', c0, r0[inxt], r0[i], capCol);
    }
  }

  if (opts?.endTipPoint && rings.length > 0) {
    const rLast = rings[rings.length - 1];
    const tip = opts.endTipPoint;
    for (let i = 0; i < nSides; i++) {
      const inxt = (i + 1) % nSides;
      const col = faceColors[i % faceColors.length];
      const tgt: 'surf' | 'edge' = edgeFaceSet.has(i) ? 'edge' : 'surf';
      pushTri(tgt, rLast[i], rLast[inxt], tip, col);
    }
  } else if (opts?.capEnd && rings.length > 0) {
    const cLast = stations[stations.length - 1].center;
    const rLast = rings[rings.length - 1];
    const capCol = opts.endCapColor ?? faceColors[0];
    for (let i = 0; i < nSides; i++) {
      const inxt = (i + 1) % nSides;
      pushTri('surf', cLast, rLast[i], rLast[inxt], capCol);
    }
  }

  const geom = new THREE.BufferGeometry();
  const sCount = surfPos.length / 3;
  const eCount = edgePos.length / 3;
  geom.setAttribute('position', new THREE.Float32BufferAttribute([...surfPos, ...edgePos], 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute([...surfCol, ...edgeCol], 3));
  geom.deleteAttribute('uv');
  geom.clearGroups();
  if (eCount > 0) {
    if (sCount > 0) geom.addGroup(0, sCount, 0);
    geom.addGroup(sCount, eCount, 1);
  }
  geom.computeVertexNormals();
  return geom;
}

/** CCW 4-sided square profile in (U, V): Face 0 = Top(+V), Face 1 = -U, Face 2 = Bottom(-V), Face 3 = +U */
const SQUARE_PROFILE_CCW: Array<[number, number]> = [
  [0.78, 0.78],
  [-0.78, 0.78],
  [-0.78, -0.78],
  [0.78, -0.78]
];

/** CCW 4-sided origami leg profile with crisp ridge & flat-sole compatibility */
const WEDGE_LEG_PROFILE_CCW: Array<[number, number]> = [
  [0.0, 1.0],
  [-1.0, 0.0],
  [0.0, -1.0],
  [1.0, 0.0]
];

/** Wide flat-bottomed hexagonal plump olive-pit profile for pincer palms & shoulders (eliminates sharp -Y keel) */
const OLIVE_HEX_PROFILE_CCW: Array<[number, number]> = [
  [0.42, 0.94],
  [-0.42, 0.94],
  [-1.0, 0.02],
  [-0.58, -0.80],
  [0.58, -0.80],
  [1.0, 0.02]
];

/**
 * Builds the watertight low-slung wide origami coral-red carapace:
 * - Pure coral-red sharp V-brow overhang (zero white cut-edge on front visor brow)
 * - Slim 4.5mm warm paper-white cut-edge retained only on lateral wings & rear skirt
 * - Recessed dark brown-purple eye cavity (#3A2729) with flush slanted almond eye cutouts (clearance <= 1.2mm)
 * - Cupped ventral lower chin/belly tray & dorsal layered origami terrace
 */
export function buildCarapaceAndFaceGeometry(spec: ShearCrabAssetSpec): {
  geometry: THREE.BufferGeometry;
  hasCutEdge: boolean;
} {
  const p = spec.palette;
  const colBright = new THREE.Color(p.shellCoralBright);
  const colMid = new THREE.Color(p.shellCoralMid);
  const colDeep = new THREE.Color(p.shellCoralDeep);
  const colShadow = new THREE.Color(p.shellCoralShadow);
  const colBelly = new THREE.Color(p.underbellyShade);
  const colCavity = new THREE.Color(p.eyeCavityDark);
  const colEye = new THREE.Color(p.eyeAlmondCream);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const azDeg = [0, 26, 56, 92, 134, 162, 180, 198, 226, 268, 304, 334];
  const nAz = azDeg.length;
  const pt = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // Ring 1: Upper dorsal inner faceted crown (sharp central crease along X=0)
  const ring1 = azDeg.map((deg) => {
    const rad = THREE.MathUtils.degToRad(deg);
    const sx = Math.sin(rad);
    const cz = Math.cos(rad);
    const centerCreaseLift = Math.abs(sx) < 0.05 ? 0.015 : 0.0;
    return pt(sx * 0.120, 0.108 + centerCreaseLift, cz * 0.092 - 0.01);
  });

  // Ring 2: Mid-upper origami carapace plates
  const ring2 = azDeg.map((deg) => {
    const rad = THREE.MathUtils.degToRad(deg);
    const sx = Math.sin(rad);
    const cz = Math.cos(rad);
    let y = 0.064;
    let rx = 0.208;
    let rz = 0.158;
    if (deg === 0) {
      y = 0.056;
      rz = 0.175;
    } else if (deg === 26 || deg === 334) {
      y = 0.078;
      rz = 0.165;
    } else if (deg === 92 || deg === 268) {
      rx = 0.222;
      y = 0.048;
    }
    return pt(sx * rx, y, cz * rz - 0.006);
  });

  // Ring 3: Outer carapace overhang eave with sharp V-brow at front (deg=0) & broad lateral points (deg=92/268)
  const ring3 = azDeg.map((deg) => {
    if (deg === 0) return pt(0.0, 0.006, 0.210);
    if (deg === 26) return pt(0.098, 0.054, 0.184);
    if (deg === 334) return pt(-0.098, 0.054, 0.184);
    if (deg === 56) return pt(0.194, 0.004, 0.116);
    if (deg === 304) return pt(-0.194, 0.004, 0.116);
    if (deg === 92) return pt(0.258, -0.008, -0.006);
    if (deg === 268) return pt(-0.258, -0.008, -0.006);
    if (deg === 134) return pt(0.198, 0.004, -0.138);
    if (deg === 226) return pt(-0.198, 0.004, -0.138);
    if (deg === 162) return pt(0.082, 0.012, -0.180);
    if (deg === 198) return pt(-0.082, 0.012, -0.180);
    return pt(0.0, 0.016, -0.190);
  });

  // Ring 4: Upper tuck of recessed visor cavity (flat vertical plane in Z across eye sector for flush eye mount)
  const ring4 = azDeg.map((deg) => {
    if (deg === 0) return pt(0.0, 0.004, 0.150);
    if (deg === 26) return pt(0.091, 0.043, 0.146);
    if (deg === 334) return pt(-0.091, 0.043, 0.146);
    if (deg === 56) return pt(0.168, -0.006, 0.100);
    if (deg === 304) return pt(-0.168, -0.006, 0.100);
    if (deg === 92) return pt(0.220, -0.020, -0.006);
    if (deg === 268) return pt(-0.220, -0.020, -0.006);
    if (deg === 134) return pt(0.172, -0.015, -0.124);
    if (deg === 226) return pt(-0.172, -0.015, -0.124);
    if (deg === 162) return pt(0.074, -0.011, -0.162);
    if (deg === 198) return pt(-0.074, -0.011, -0.162);
    return pt(0.0, -0.009, -0.170);
  });

  // Ring 5: Lower floor of recessed dark eye cavity (#3A2729)
  const ring5 = azDeg.map((deg) => {
    if (deg === 0) return pt(0.0, -0.048, 0.150);
    if (deg === 26) return pt(0.091, -0.038, 0.146);
    if (deg === 334) return pt(-0.091, -0.038, 0.146);
    if (deg === 56) return pt(0.166, -0.020, 0.100);
    if (deg === 304) return pt(-0.166, -0.020, 0.100);
    if (deg === 92) return pt(0.208, -0.038, -0.008);
    if (deg === 268) return pt(-0.208, -0.038, -0.008);
    if (deg === 134) return pt(0.162, -0.036, -0.118);
    if (deg === 226) return pt(-0.162, -0.036, -0.118);
    if (deg === 162) return pt(0.070, -0.033, -0.156);
    if (deg === 198) return pt(-0.070, -0.033, -0.156);
    return pt(0.0, -0.033, -0.164);
  });

  // Ring 6: Cupped ventral chin tray forward lip
  const ring6 = azDeg.map((deg) => {
    if (deg === 0) return pt(0.0, -0.054, 0.176);
    if (deg === 26) return pt(0.098, -0.044, 0.162);
    if (deg === 334) return pt(-0.098, -0.044, 0.162);
    if (deg === 56) return pt(0.170, -0.030, 0.106);
    if (deg === 304) return pt(-0.170, -0.030, 0.106);
    if (deg === 92) return pt(0.194, -0.052, -0.008);
    if (deg === 268) return pt(-0.194, -0.052, -0.008);
    if (deg === 134) return pt(0.150, -0.052, -0.112);
    if (deg === 226) return pt(-0.150, -0.052, -0.112);
    if (deg === 162) return pt(0.065, -0.048, -0.148);
    if (deg === 198) return pt(-0.065, -0.048, -0.148);
    return pt(0.0, -0.048, -0.155);
  });

  // Ring 7: Compact lower ventral belly tray (sits cleanly above y=0 at low 0.152m body center)
  const ring7 = azDeg.map((deg) => {
    const rad = THREE.MathUtils.degToRad(deg);
    return pt(Math.sin(rad) * 0.128, -0.080, Math.cos(rad) * 0.100 - 0.006);
  });

  const topApex = pt(0.0, 0.138, -0.006);
  const bottomCenter = pt(0.0, -0.088, -0.006);

  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];

  const pushTri = (
    target: 'surf' | 'edge',
    a: THREE.Vector3,
    b: THREE.Vector3,
    d: THREE.Vector3,
    col: THREE.Color
  ) => {
    const pArr = target === 'edge' ? edgePos : surfPos;
    const cArr = target === 'edge' ? edgeCol : surfCol;
    pArr.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
    cArr.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  for (let s = 0; s < nAz; s++) {
    const sn = (s + 1) % nAz;
    const isFront = s === 0 || s === nAz - 1 || s === 1 || s === nAz - 2;
    const c = isFront ? colBright : colBright.clone().lerp(colMid, 0.3);
    pushTri('surf', topApex, ring1[s], ring1[sn], c);
  }

  const allRings = [ring1, ring2, ring3, ring4, ring5, ring6, ring7];
  const isVisorSector = (s: number) => s === 0 || s === 1 || s === 10 || s === 11;

  for (let r = 0; r < allRings.length - 1; r++) {
    const rA = allRings[r];
    const rB = allRings[r + 1];
    for (let s = 0; s < nAz; s++) {
      const sn = (s + 1) % nAz;
      let faceCol = colMid;

      if (r === 0) {
        faceCol = s <= 2 || s >= 9 ? colBright : colMid;
      } else if (r === 1) {
        if (s === 0 || s === 11) {
          faceCol = s === 11 ? colBright : colMid;
        } else if (s === 1 || s === 10) {
          faceCol = colMid;
        } else if (s >= 4 && s <= 7) {
          faceCol = colMid.clone().lerp(colDeep, 0.55);
        } else {
          faceCol = colMid.clone().lerp(colDeep, 0.35);
        }
      } else if (r === 2 || r === 3) {
        faceCol = isVisorSector(s) ? colCavity : colDeep;
      } else if (r === 4) {
        faceCol = isVisorSector(s) ? colMid : colDeep;
      } else {
        faceCol = s === 0 || s === 11 ? colDeep : colShadow;
      }

      pushTri('surf', rA[s], rB[s], rB[sn], faceCol);
      pushTri('surf', rA[s], rB[sn], rA[sn], faceCol);
    }
  }

  for (let s = 0; s < nAz; s++) {
    const sn = (s + 1) % nAz;
    pushTri('surf', bottomCenter, ring7[sn], ring7[s], colBelly);
  }

  // Slim 4.5mm warm paper-white cut-edge ONLY on lateral & rear carapace skirt wings (s = 2..9), omitted on front V-brow!
  const eaveHalfT = 0.00225; // total height = 4.5mm
  const eaveUpper = ring3.map((p3) => {
    const radial = new THREE.Vector3(p3.x, 0, p3.z).normalize().multiplyScalar(0.0018);
    return new THREE.Vector3(p3.x + radial.x, p3.y + eaveHalfT, p3.z + radial.z);
  });
  const eaveLower = ring3.map((p3) => {
    const radial = new THREE.Vector3(p3.x, 0, p3.z).normalize().multiplyScalar(0.0018);
    return new THREE.Vector3(p3.x + radial.x, p3.y - eaveHalfT, p3.z + radial.z);
  });
  for (let s = 2; s <= 9; s++) {
    const sn = (s + 1) % nAz;
    pushTri('edge', eaveUpper[s], eaveLower[s], eaveLower[sn], colEdge);
    pushTri('edge', eaveUpper[s], eaveLower[sn], eaveUpper[sn], colEdge);
  }

  const baseCarapaceGeom = new THREE.BufferGeometry();
  const sCnt = surfPos.length / 3;
  const eCnt = edgePos.length / 3;
  baseCarapaceGeom.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([...surfPos, ...edgePos], 3)
  );
  baseCarapaceGeom.setAttribute(
    'color',
    new THREE.Float32BufferAttribute([...surfCol, ...edgeCol], 3)
  );
  baseCarapaceGeom.deleteAttribute('uv');
  baseCarapaceGeom.clearGroups();
  baseCarapaceGeom.addGroup(0, sCnt, 0);
  baseCarapaceGeom.addGroup(sCnt, eCnt, 1);

  const parts: GeometryPart[] = [{ geometry: baseCarapaceGeom }];

  // Dorsal layered origami rear-upper terrace plate (-Z)
  const dorsalPlatePts: Array<[number, number]> = [
    [-0.145, 0.032],
    [-0.085, -0.026],
    [0.0, -0.042],
    [0.085, -0.026],
    [0.145, 0.032],
    [0.095, 0.056],
    [0.0, 0.064],
    [-0.095, 0.056]
  ];
  const dorsalPlateGeom = buildCardstockCutout(
    dorsalPlatePts,
    spec.proportions.paperEdgeThickness,
    colMid.clone().lerp(colDeep, 0.45),
    colEdge
  );
  const dorsalMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0.053, -0.136),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.98, Math.PI, 0, 'YXZ')),
    new THREE.Vector3(1, 1, 1)
  );
  parts.push({ geometry: dorsalPlateGeom, matrix: dorsalMat });

  // Flush slanted angry-almond eye cutouts (#F6ECC9 with #FAF6EE cut edge) mounted parallel to cavity wall (gap ~0.7mm <= 1.2mm)
  // Cavity wall plane from (0, y, 0.150) to (±0.091, y, 0.146) has z(±0.062) = 0.1473m and outward yaw = ±0.044 rad.
  const almondPts: Array<[number, number]> = [
    [-0.034, 0.0],
    [-0.019, 0.012],
    [0.0, 0.015],
    [0.020, 0.010],
    [0.035, 0.0],
    [0.019, -0.011],
    [0.0, -0.014],
    [-0.020, -0.010]
  ];
  const eyeThickness = 0.0024;

  for (const side of [-1, 1] as const) {
    const eyeGeom = buildCardstockCutout(almondPts, eyeThickness, colEye, colEdge);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(side * 0.062, -0.007, 0.1473 + eyeThickness * 0.5 + 0.0007),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.0, side * 0.044, -side * 0.43, 'YXZ')),
      new THREE.Vector3(1, 1, 1)
    );
    parts.push({ geometry: eyeGeom, matrix: m });
  }

  return mergeBoneParts(parts);
}

/**
 * Builds the layered origami rear carapace skirt apron & folded trapezoidal abdomen tail-flap (-Z)
 * with warm amber weak-seam detail, ensuring unmistakable front-vs-back topology.
 */
export function buildAbdomenTailGeometry(spec: ShearCrabAssetSpec): {
  geometry: THREE.BufferGeometry;
  hasCutEdge: boolean;
} {
  const p = spec.palette;
  const colMid = new THREE.Color(p.shellCoralMid);
  const colDeep = new THREE.Color(p.shellCoralDeep);
  const colAmber = new THREE.Color(p.weakSeamAmber);
  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const thick = spec.proportions.paperEdgeThickness;

  const skirtPts: Array<[number, number]> = [
    [-0.148, 0.026],
    [-0.112, -0.022],
    [0.0, -0.036],
    [0.112, -0.022],
    [0.148, 0.026],
    [0.095, 0.036],
    [0.0, 0.040],
    [-0.095, 0.036]
  ];
  const skirtGeom = buildCardstockCutout(skirtPts, thick, colMid, colEdge);
  const skirtMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0.016, -0.012),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.48, Math.PI, 0, 'YXZ')),
    new THREE.Vector3(1, 1, 1)
  );

  const tailPts: Array<[number, number]> = [
    [-0.088, 0.020],
    [-0.056, -0.034],
    [0.0, -0.046],
    [0.056, -0.034],
    [0.088, 0.020]
  ];
  const tailGeom = buildCardstockCutout(tailPts, thick, colDeep, colEdge);
  const tailMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, -0.014, -0.020),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.22, Math.PI, 0, 'YXZ')),
    new THREE.Vector3(1, 1, 1)
  );

  const seamPts: Array<[number, number]> = [
    [-0.052, 0.0],
    [0.0, 0.014],
    [0.052, 0.0],
    [0.0, -0.012]
  ];
  const seamGeom = buildCardstockCutout(
    seamPts,
    thick * 0.9,
    colAmber.clone().lerp(colMid, 0.18),
    colEdge
  );
  const seamMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0.002, -0.026),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, Math.PI, 0, 'YXZ')),
    new THREE.Vector3(1, 1, 1)
  );

  return mergeBoneParts([
    { geometry: skirtGeom, matrix: skirtMat },
    { geometry: tailGeom, matrix: tailMat },
    { geometry: seamGeom, matrix: seamMat }
  ]);
}

/**
 * Builds the tall square-faceted main branching coral crown with genuine 3D fore-aft (±Z > 0.16m)
 * spatial depth, natural prism twist, brightened dorsal/back facets (#C85E4F), zero internal start caps
 * on sub-branches, and clean high-light coral flat-cut tops.
 */
export function buildMainCoralGeometry(spec: ShearCrabAssetSpec): {
  geometry: THREE.BufferGeometry;
  hasCutEdge: boolean;
} {
  const p = spec.palette;
  const colBright = new THREE.Color(p.coralBranchBright);
  const colMid = new THREE.Color(p.coralBranchMid);
  const colBack = new THREE.Color(p.coralBranchShadow); // brightened #C85E4F prevents dark back-lighting
  const faceCols = [
    colBright,
    colMid,
    colBack,
    colMid.clone().lerp(colBright, 0.48)
  ];
  const topCapCol = colBright.clone().offsetHSL(0, 0.02, 0.05);
  const fwdHint = new THREE.Vector3(0, 0, 1);

  const parts: GeometryPart[] = [];

  // 1. Sturdy main trunk rooted into carapace
  parts.push({
    geometry: buildLoftedOrigamiPrism(
      [
        { center: new THREE.Vector3(0, -0.018, 0.004), rx: 0.044, ry: 0.042, upHint: fwdHint, twistRad: 0.04 },
        { center: new THREE.Vector3(-0.004, 0.048, -0.006), rx: 0.037, ry: 0.036, upHint: fwdHint, twistRad: 0.10 },
        { center: new THREE.Vector3(-0.008, 0.104, -0.014), rx: 0.035, ry: 0.034, upHint: fwdHint, twistRad: 0.14 }
      ],
      SQUARE_PROFILE_CCW,
      faceCols,
      { capStart: true, capEnd: true, startCapColor: colBack, endCapColor: colMid }
    )
  });

  // 2. Central-left tallest apex prong sweeping slightly backward (-Z = -0.056) -> matches coralApex socket!
  parts.push({
    geometry: buildLoftedOrigamiPrism(
      [
        { center: new THREE.Vector3(-0.010, 0.094, -0.014), rx: 0.031, ry: 0.030, upHint: fwdHint, twistRad: 0.14 },
        { center: new THREE.Vector3(-0.034, 0.178, -0.036), rx: 0.028, ry: 0.027, upHint: fwdHint, twistRad: 0.22 },
        { center: new THREE.Vector3(-0.042, 0.268, -0.056), rx: 0.026, ry: 0.025, upHint: fwdHint, twistRad: 0.28 }
      ],
      SQUARE_PROFILE_CCW,
      faceCols,
      {
        capStart: false,
        capEnd: true,
        endCapColor: topCapCol
      }
    )
  });

  // 3. Outer-left Y-fork prong reaching FORWARD-LEFT (-X, +Z = +0.060) for strong side-view 3D depth
  parts.push({
    geometry: buildLoftedOrigamiPrism(
      [
        { center: new THREE.Vector3(-0.026, 0.146, -0.020), rx: 0.026, ry: 0.025, upHint: fwdHint, twistRad: -0.12 },
        { center: new THREE.Vector3(-0.086, 0.194, 0.022), rx: 0.024, ry: 0.023, upHint: fwdHint, twistRad: -0.22 },
        { center: new THREE.Vector3(-0.132, 0.236, 0.060), rx: 0.022, ry: 0.022, upHint: fwdHint, twistRad: -0.30 }
      ],
      SQUARE_PROFILE_CCW,
      faceCols,
      {
        capStart: false,
        capEnd: true,
        endCapColor: topCapCol
      }
    )
  });

  // 4. Right main Y-branch prong reaching FORWARD-RIGHT (+X, +Z = +0.048)
  parts.push({
    geometry: buildLoftedOrigamiPrism(
      [
        { center: new THREE.Vector3(-0.002, 0.092, -0.012), rx: 0.030, ry: 0.029, upHint: fwdHint, twistRad: 0.10 },
        { center: new THREE.Vector3(0.054, 0.168, 0.018), rx: 0.027, ry: 0.026, upHint: fwdHint, twistRad: 0.20 },
        { center: new THREE.Vector3(0.098, 0.244, 0.048), rx: 0.025, ry: 0.024, upHint: fwdHint, twistRad: 0.28 }
      ],
      SQUARE_PROFILE_CCW,
      faceCols,
      {
        capStart: false,
        capEnd: true,
        endCapColor: topCapCol
      }
    )
  });

  // 5. Right-side smaller angled sub-branch sweeping REAR-RIGHT (+X, -Z = -0.076) -> total Z span > 0.17m!
  parts.push({
    geometry: buildLoftedOrigamiPrism(
      [
        { center: new THREE.Vector3(0.038, 0.134, 0.004), rx: 0.023, ry: 0.023, upHint: fwdHint, twistRad: -0.10 },
        { center: new THREE.Vector3(0.108, 0.150, -0.038), rx: 0.021, ry: 0.021, upHint: fwdHint, twistRad: -0.20 },
        { center: new THREE.Vector3(0.158, 0.178, -0.076), rx: 0.020, ry: 0.020, upHint: fwdHint, twistRad: -0.26 }
      ],
      SQUARE_PROFILE_CCW,
      faceCols,
      {
        capStart: false,
        capEnd: true,
        endCapColor: topCapCol
      }
    )
  });

  return mergeBoneParts(parts);
}

/**
 * Builds the shorter 3-pronged square-faceted secondary coral branch on the left-rear (-X, -Z)
 * with genuine 3D ±Z spread across its three prongs and clean flat-cut tops.
 */
export function buildSubCoralLeftGeometry(spec: ShearCrabAssetSpec): {
  geometry: THREE.BufferGeometry;
  hasCutEdge: boolean;
} {
  const p = spec.palette;
  const colBright = new THREE.Color(p.coralBranchBright);
  const colMid = new THREE.Color(p.coralBranchMid);
  const colBack = new THREE.Color(p.coralBranchShadow);
  const faceCols = [
    colBright,
    colMid,
    colBack,
    colMid.clone().lerp(colBright, 0.45)
  ];
  const topCapCol = colBright.clone().offsetHSL(0, 0.02, 0.04);
  const fwdHint = new THREE.Vector3(0, 0, 1);

  const parts: GeometryPart[] = [];

  // Trunk + central tall rear-left prong (-Z = -0.070)
  parts.push({
    geometry: buildLoftedOrigamiPrism(
      [
        { center: new THREE.Vector3(0.012, -0.016, 0.010), rx: 0.033, ry: 0.031, upHint: fwdHint, twistRad: 0.06 },
        { center: new THREE.Vector3(-0.032, 0.052, -0.018), rx: 0.028, ry: 0.027, upHint: fwdHint, twistRad: 0.14 },
        { center: new THREE.Vector3(-0.072, 0.122, -0.046), rx: 0.024, ry: 0.023, upHint: fwdHint, twistRad: 0.20 },
        { center: new THREE.Vector3(-0.098, 0.176, -0.070), rx: 0.022, ry: 0.021, upHint: fwdHint, twistRad: 0.26 }
      ],
      SQUARE_PROFILE_CCW,
      faceCols,
      {
        capStart: true,
        capEnd: true,
        startCapColor: colBack,
        endCapColor: topCapCol
      }
    )
  });

  // Outer-left lower prong reaching FORWARD-LEFT (+Z = +0.038)
  parts.push({
    geometry: buildLoftedOrigamiPrism(
      [
        { center: new THREE.Vector3(-0.032, 0.054, -0.016), rx: 0.023, ry: 0.022, upHint: fwdHint, twistRad: -0.12 },
        { center: new THREE.Vector3(-0.096, 0.080, 0.012), rx: 0.021, ry: 0.020, upHint: fwdHint, twistRad: -0.20 },
        { center: new THREE.Vector3(-0.148, 0.106, 0.038), rx: 0.019, ry: 0.019, upHint: fwdHint, twistRad: -0.28 }
      ],
      SQUARE_PROFILE_CCW,
      faceCols,
      {
        capStart: false,
        capEnd: true,
        endCapColor: topCapCol
      }
    )
  });

  // Inner-upper third prong angled slightly forward-up (+Z = +0.014)
  parts.push({
    geometry: buildLoftedOrigamiPrism(
      [
        { center: new THREE.Vector3(-0.038, 0.068, -0.020), rx: 0.022, ry: 0.021, upHint: fwdHint, twistRad: 0.10 },
        { center: new THREE.Vector3(-0.028, 0.124, -0.002), rx: 0.020, ry: 0.019, upHint: fwdHint, twistRad: 0.18 },
        { center: new THREE.Vector3(-0.020, 0.170, 0.014), rx: 0.018, ry: 0.018, upHint: fwdHint, twistRad: 0.24 }
      ],
      SQUARE_PROFILE_CCW,
      faceCols,
      {
        capStart: false,
        capEnd: true,
        endCapColor: topCapCol
      }
    )
  });

  return mergeBoneParts(parts);
}

/**
 * Builds the plump segmented origami shoulder/merus-carpus armor lobe connecting carapace to wrist.
 */
export function buildClawShoulderGeometry(
  spec: ShearCrabAssetSpec,
  sideSign: 1 | -1,
  scaleFactor: number
): { geometry: THREE.BufferGeometry; hasCutEdge: boolean } {
  const p = spec.palette;
  const colBright = new THREE.Color(p.shellCoralBright);
  const colMid = new THREE.Color(p.shellCoralMid);
  const colDeep = new THREE.Color(p.shellCoralDeep);
  const colBellyTone = colDeep.clone().lerp(colMid, 0.28);

  const faceCols = [colBright, colMid, colDeep, colBellyTone, colDeep, colBright];
  const upHint = new THREE.Vector3(0, 1, 0);

  const dx = sideSign * 0.096 * scaleFactor;
  const dz = 0.086 * scaleFactor;

  const shoulderGeom = buildLoftedOrigamiPrism(
    [
      { center: new THREE.Vector3(-sideSign * 0.018, 0.004, -0.014), rx: 0.048 * scaleFactor, ry: 0.050 * scaleFactor, upHint },
      { center: new THREE.Vector3(dx * 0.36, 0.014, dz * 0.32), rx: 0.072 * scaleFactor, ry: 0.074 * scaleFactor, upHint },
      { center: new THREE.Vector3(dx * 0.74, 0.004, dz * 0.68), rx: 0.072 * scaleFactor, ry: 0.074 * scaleFactor, upHint },
      { center: new THREE.Vector3(dx * 1.04, -0.006, dz * 1.02), rx: 0.052 * scaleFactor, ry: 0.054 * scaleFactor, upHint }
    ],
    OLIVE_HEX_PROFILE_CCW,
    faceCols,
    { capStart: true, capEnd: true, startCapColor: colDeep, endCapColor: colMid }
  );

  return mergeBoneParts([{ geometry: shoulderGeom }]);
}

/**
 * Builds the plump wide flat-bottomed hexagonal olive-pit pincer palm + fixed lower jaw + lower half
 * of the unified warm-ivory 4-sided pyramidal beak (#F3E5C8 / #E5D2AE).
 * Jaw bite plane sits at exact v = 0.000 and converges to exact (0, 0, totalLen) for zero-gap closure.
 */
export function buildClawPalmAndLowerTipGeometry(
  spec: ShearCrabAssetSpec,
  isMajor: boolean
): { geometry: THREE.BufferGeometry; hasCutEdge: boolean } {
  const p = spec.palette;
  const prop = spec.proportions;

  const totalLen = isMajor ? prop.majorClawLength : prop.minorClawLength;
  const halfW = (isMajor ? prop.majorClawWidth : prop.minorClawWidth) * 0.5;
  const halfH = (isMajor ? prop.majorClawHeight : prop.minorClawHeight) * 0.5;
  const yaw = isMajor ? MAJOR_CLAW_INWARD_YAW : MINOR_CLAW_INWARD_YAW;

  const colBright = new THREE.Color(p.shellCoralBright);
  const colMid = new THREE.Color(p.shellCoralMid);
  const colDeep = new THREE.Color(p.shellCoralDeep);
  // Lifted warm coral underside tones eliminate burnt-black palm belly shadows
  const colPalmUnder = colDeep.clone().lerp(colMid, 0.32);
  const colPalmLowerSide = colDeep.clone().lerp(colMid, 0.52);

  const colIvoryBright = new THREE.Color(p.pincerIvoryBright);
  const colIvoryShade = new THREE.Color(p.pincerIvoryShade);
  const colIvoryUnder = colIvoryShade.clone().lerp(colIvoryBright, 0.28);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const upHint = new THREE.Vector3(0, 1, 0);

  // 1. Plump hexagonal olive-pit coral palm (zLocal from -0.018 to 0.45 * totalLen) wrapping smoothly over upper knuckle
  const palmSplitZ = totalLen * 0.45;
  const ivorySplitZ = totalLen * 0.55;

  const palmGeom = buildLoftedOrigamiPrism(
    [
      { center: new THREE.Vector3(0, 0.002, -0.018), rx: halfW * 0.60, ry: halfH * 0.60, upHint },
      { center: new THREE.Vector3(0, 0.004, totalLen * 0.16), rx: halfW * 0.98, ry: halfH * 0.96, upHint },
      { center: new THREE.Vector3(0, 0.002, totalLen * 0.32), rx: halfW * 1.04, ry: halfH * 1.02, upHint },
      { center: new THREE.Vector3(0, 0.0, palmSplitZ), rx: halfW * 0.95, ry: halfH * 0.93, upHint }
    ],
    OLIVE_HEX_PROFILE_CCW,
    [colBright, colBright, colMid, colPalmUnder, colPalmLowerSide, colBright],
    { capStart: true, capEnd: true, startCapColor: colDeep, endCapColor: colMid }
  );

  // 2. Lower half-pyramid CCW profile with exact v = 0.000 bite plane for zero-gap closure:
  // Face 0: flat inner shear plane [(+0.98, 0.0) -> (-0.98, 0.0)]
  // Face 1: lower-left facet [(-0.98, 0.0) -> (0.0, -0.82)]
  // Face 2: lower-right facet [(0.0, -0.82) -> (+0.98, 0.0)]
  const lowerHalfPyramidCCW: Array<[number, number]> = [
    [0.98, 0.0],
    [-0.98, 0.0],
    [0.0, -0.82]
  ];

  const lowerCoralBridgeGeom = buildLoftedOrigamiPrism(
    [
      { center: new THREE.Vector3(0, 0.0, totalLen * 0.38), rx: halfW * 0.96, ry: halfH * 0.94, upHint },
      { center: new THREE.Vector3(0, 0.0, ivorySplitZ), rx: halfW * 0.88, ry: halfH * 0.86, upHint }
    ],
    lowerHalfPyramidCCW,
    [colEdge, colPalmLowerSide, colMid],
    { capStart: false, capEnd: false, edgeFaceIndices: [0] }
  );

  // 3. Lower half of the seamless warm-ivory 4-sided pyramid converging to exact (0, 0, totalLen)
  const tipApex = new THREE.Vector3(0, 0.0, totalLen);
  const lowerIvoryTipGeom = buildLoftedOrigamiPrism(
    [
      { center: new THREE.Vector3(0, 0.0, ivorySplitZ), rx: halfW * 0.88, ry: halfH * 0.86, upHint },
      { center: new THREE.Vector3(0, 0.0, totalLen * 0.78), rx: halfW * 0.46, ry: halfH * 0.45, upHint }
    ],
    lowerHalfPyramidCCW,
    [colEdge, colIvoryUnder, colIvoryBright.clone().lerp(colIvoryShade, 0.25)],
    {
      capStart: true,
      startCapColor: colIvoryUnder,
      endTipPoint: tipApex,
      edgeFaceIndices: [0]
    }
  );

  const orientMat = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(CLAW_REST_PITCH_DOWN, yaw, 0, 'YXZ')
  );

  return mergeBoneParts([
    { geometry: palmGeom, matrix: orientMat },
    { geometry: lowerCoralBridgeGeom, matrix: orientMat },
    { geometry: lowerIvoryTipGeom, matrix: orientMat }
  ]);
}

/**
 * Builds the bone-driven articulated upper pincer finger with a curved knuckle hood recessed
 * deep inside the palm front socket (eliminating any step or notch even at 0.82 rad charge opening),
 * an exact v = 0.000 bite plane, and unified (0, 0, totalLen) ivory pyramid apex.
 */
export function buildClawUpperFingerGeometry(
  spec: ShearCrabAssetSpec,
  isMajor: boolean
): { geometry: THREE.BufferGeometry; hasCutEdge: boolean } {
  const p = spec.palette;
  const prop = spec.proportions;

  const totalLen = isMajor ? prop.majorClawLength : prop.minorClawLength;
  const halfW = (isMajor ? prop.majorClawWidth : prop.minorClawWidth) * 0.5;
  const halfH = (isMajor ? prop.majorClawHeight : prop.minorClawHeight) * 0.5;
  const yaw = isMajor ? MAJOR_CLAW_INWARD_YAW : MINOR_CLAW_INWARD_YAW;

  const colBright = new THREE.Color(p.shellCoralBright);
  const colMid = new THREE.Color(p.shellCoralMid);
  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const colIvoryBright = new THREE.Color(p.pincerIvoryBright);
  const colIvoryShade = new THREE.Color(p.pincerIvoryShade);

  const targetBoneName: ShearCrabBoneName = isMajor ? 'claw_upper_r' : 'claw_upper_l';
  const foundBone = spec.bones.find((b) => b.name === targetBoneName);
  const boneOffset = foundBone
    ? new THREE.Vector3(foundBone.position[0], foundBone.position[1], foundBone.position[2])
    : isMajor
      ? new THREE.Vector3(-0.057, 0.0042, 0.1094)
      : new THREE.Vector3(0.0412, 0.0028, 0.0852);

  const orientMat = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(CLAW_REST_PITCH_DOWN, yaw, 0, 'YXZ')
  );
  const toUpperLocal = new THREE.Matrix4()
    .makeTranslation(-boneOffset.x, -boneOffset.y, -boneOffset.z)
    .multiply(orientMat);

  const upHint = new THREE.Vector3(0, 1, 0);

  // Upper half-pyramid CCW profile with exact v = 0.000 bite plane:
  // Face 0: upper-left facet [(0.0, 0.92) -> (-0.98, 0.0)]
  // Face 1: flat inner shear plane [(-0.98, 0.0) -> (+0.98, 0.0)]
  // Face 2: upper-right facet [(+0.98, 0.0) -> (0.0, 0.92)]
  const upperHalfPyramidCCW: Array<[number, number]> = [
    [0.0, 0.92],
    [-0.98, 0.0],
    [0.98, 0.0]
  ];

  const ivorySplitZ = totalLen * 0.55;

  // Rounded 3-station knuckle drum tucked inside the palm socket so wide 0.82 rad opening stays continuous
  const upperCoralBaseGeom = buildLoftedOrigamiPrism(
    [
      { center: new THREE.Vector3(0, -halfH * 0.12, totalLen * 0.32), rx: halfW * 0.72, ry: halfH * 0.62, upHint },
      { center: new THREE.Vector3(0, -halfH * 0.01, totalLen * 0.43), rx: halfW * 0.92, ry: halfH * 0.90, upHint },
      { center: new THREE.Vector3(0, 0.0, ivorySplitZ), rx: halfW * 0.88, ry: halfH * 0.86, upHint }
    ],
    upperHalfPyramidCCW,
    [colBright, colEdge, colMid.clone().lerp(colBright, 0.5)],
    { capStart: true, capEnd: false, startCapColor: colMid, edgeFaceIndices: [1] }
  );

  // Upper half of the seamless warm-ivory 4-sided pyramid converging to exact (0, 0, totalLen)
  const tipApex = new THREE.Vector3(0, 0.0, totalLen);
  const upperIvoryTipGeom = buildLoftedOrigamiPrism(
    [
      { center: new THREE.Vector3(0, 0.0, ivorySplitZ), rx: halfW * 0.88, ry: halfH * 0.86, upHint },
      { center: new THREE.Vector3(0, 0.0, totalLen * 0.78), rx: halfW * 0.46, ry: halfH * 0.45, upHint }
    ],
    upperHalfPyramidCCW,
    [colIvoryBright, colEdge, colIvoryBright.clone().lerp(colIvoryShade, 0.22)],
    {
      capStart: true,
      startCapColor: colIvoryBright,
      endTipPoint: tipApex,
      edgeFaceIndices: [1]
    }
  );

  return mergeBoneParts([
    { geometry: upperCoralBaseGeom, matrix: toUpperLocal },
    { geometry: upperIvoryTipGeom, matrix: toUpperLocal }
  ]);
}

/**
 * Builds a sturdy arched origami crab walking leg with thickened thigh/knee prism facets
 * and a flat-bottomed horizontal wedge foot sole (flush at local y = ty = -0.112 -> world y = 0.000).
 */
export function buildWalkingLegGeometry(
  spec: ShearCrabAssetSpec,
  toeOffset: [number, number, number]
): { geometry: THREE.BufferGeometry; hasCutEdge: boolean } {
  const p = spec.palette;
  const colBright = new THREE.Color(p.shellCoralBright);
  const colMid = new THREE.Color(p.shellCoralMid);
  const colDeep = new THREE.Color(p.shellCoralDeep);
  const colSole = new THREE.Color(p.shellCoralShadow);
  const faceCols = [colBright, colMid, colDeep, colMid.clone().lerp(colBright, 0.35)];

  const [tx, ty, tz] = toeOffset;
  const sideSign = tx >= 0 ? 1 : -1;
  const upY = new THREE.Vector3(0, 1, 0);

  const hipCenter = new THREE.Vector3(-sideSign * 0.016, -0.002, 0);
  const kneeCenter = new THREE.Vector3(tx * 0.56, 0.034, tz * 0.56);
  const shinCenter = new THREE.Vector3(tx * 0.86, ty * 0.54, tz * 0.86);
  const soleCenter = new THREE.Vector3(tx, ty, tz);

  const stations = [
    { center: hipCenter, rx: 0.036, ry: 0.042 },
    { center: kneeCenter, rx: 0.044, ry: 0.050 },
    { center: shinCenter, rx: 0.028, ry: 0.032 }
  ];

  const rings: THREE.Vector3[][] = [];
  for (let k = 0; k < stations.length; k++) {
    const st = stations[k];
    const pPrev = k > 0 ? stations[k - 1].center : st.center;
    const pNext = k < stations.length - 1 ? stations[k + 1].center : soleCenter;
    const tangent = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
    const vVec = upY.clone().addScaledVector(tangent, -upY.dot(tangent)).normalize();
    const uVec = new THREE.Vector3().crossVectors(vVec, tangent).normalize();
    rings.push(
      WEDGE_LEG_PROFILE_CCW.map(([pu, pv]) =>
        st.center.clone().addScaledVector(uVec, pu * st.rx).addScaledVector(vVec, pv * st.ry)
      )
    );
  }

  // Twist-free horizontal flat wedge sole ring aligned directly with (vVec, uVec) at exact y = ty!
  const flatSoleRing: THREE.Vector3[] = [
    new THREE.Vector3(tx + sideSign * SOLE_HALF_WIDTH, ty, tz),
    new THREE.Vector3(tx, ty, tz + sideSign * SOLE_HALF_DEPTH),
    new THREE.Vector3(tx - sideSign * SOLE_HALF_WIDTH, ty, tz),
    new THREE.Vector3(tx, ty, tz - sideSign * SOLE_HALF_DEPTH)
  ];
  rings.push(flatSoleRing);

  const pos: number[] = [];
  const col: number[] = [];
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, c: THREE.Color) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
  };

  for (let k = 0; k < rings.length - 1; k++) {
    const r0 = rings[k];
    const r1 = rings[k + 1];
    for (let i = 0; i < 4; i++) {
      const inxt = (i + 1) % 4;
      pushTri(r0[i], r0[inxt], r1[inxt], faceCols[i]);
      pushTri(r0[i], r1[inxt], r1[i], faceCols[i]);
    }
  }
  // Hip start cap (-T) & flat horizontal wedge sole cap (-Y)
  for (let i = 0; i < 4; i++) {
    const inxt = (i + 1) % 4;
    pushTri(hipCenter, rings[0][inxt], rings[0][i], colDeep);
    pushTri(soleCenter, flatSoleRing[i], flatSoleRing[inxt], colSole);
  }

  const legGeom = new THREE.BufferGeometry();
  legGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  legGeom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  legGeom.computeVertexNormals();

  return mergeBoneParts([{ geometry: legGeom }]);
}
