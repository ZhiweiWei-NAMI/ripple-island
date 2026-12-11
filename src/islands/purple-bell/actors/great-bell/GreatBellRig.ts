import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type GreatBellClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'charge2'
  | 'attack2'
  | 'guardBreak'
  | 'hit'
  | 'recover'
  | 'defeat';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type GreatBellSocketName =
  | 'ground'
  | 'shadowCenter'
  | 'centerMass'
  | 'chestHit'
  | 'headTop'
  | 'crownLoop'
  | 'frontEmblem'
  | 'bellRimFront'
  | 'clapperTip'
  | 'weakPoint';

export type GreatBellBoneName =
  | 'root_ground'
  | 'bell_levitate'
  | 'bell_tilt'
  | 'upper_dome'
  | 'crown_handle'
  | 'handle_finial_l'
  | 'handle_finial_r'
  | 'shell_valve_fl'
  | 'shell_valve_fr'
  | 'shell_valve_bl'
  | 'shell_valve_br'
  | 'front_medallion'
  | 'back_tuning_seal'
  | 'fracture_shard_l'
  | 'fracture_shard_r'
  | 'clapper_mount'
  | 'clapper_rod'
  | 'clapper_striker'
  | 'weak_core'
  | 'weak_ring_inner'
  | 'weak_petal_l'
  | 'weak_petal_r';

export interface GreatBellAssetSpec {
  schema: string;
  id: string;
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
    hoverRestY: number;
    bellBodyHeight: number;
    topShoulderRadius: number;
    waistRadius: number;
    mouthOuterRadius: number;
    wallThickness: number;
    paperEdgeThickness: number;
    crownHandleHeight: number;
  };
  bones: Array<{
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    GreatBellSocketName,
    {
      bone: GreatBellBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      hoverAmpY: number;
      swayRollRad: number;
      swayPitchRad: number;
      clapperLagRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      hoverBobY: number;
      glidePitchRad: number;
      rollWaveRad: number;
      clapperTrailRad: number;
      suggestedGlideMeters: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      riseHeight: number;
      bankRollRad: number;
      clapperSwingRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      riseHeightY: number;
      rearTiltPitchRad: number;
      clapperCockRad: number;
      valveSeamCrackRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      slamPhaseEnd: number;
      slamDropY: number;
      impactForwardPitchRad: number;
      clapperStrikeRad: number;
      ringVibrationHz: number;
    };
    charge2: {
      durationSec: number;
      loop: boolean;
      riseHeightY: number;
      windupRollRad: number;
      clapperCounterRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack2: {
      durationSec: number;
      loop: boolean;
      firstSwingEnd: number;
      secondSwingEnd: number;
      pendulumRollRad: number;
      pendulumPitchRad: number;
      clapperWhipRad: number;
    };
    guardBreak: {
      durationSec: number;
      loop: boolean;
      sinkDropY: number;
      bellExposePitchRad: number;
      valveOpenAngleRad: number;
      medallionLiftY: number;
      weakCoreForwardZ: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilPitchRad: number;
      recoilRollRad: number;
      recoilLiftY: number;
      clapperRattleRad: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      initialValveAjarRad: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      groundDropY: number;
      restTiltRollRad: number;
      restTiltPitchRad: number;
      valveCrackRad: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn, pendulum, or recoil direction sign (+1 left/CCW, -1 right/CW). Never mutates world position. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical levitation modulation on local bell_levitate bone (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Game-controlled warm-orange telegraph rim intensity in [0, 1]. Default 0. */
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

const DEFAULT_SPEC = assetSpecJson as unknown as GreatBellAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

interface TaggedPart {
  geom: THREE.BufferGeometry;
  materialIndex: 0 | 1;
}

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: {
    flatShading: boolean;
    roughness: number;
    emissiveHex?: string;
    emissiveIntensity?: number;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.04,
    emissive: opts.emissiveHex ? new THREE.Color(opts.emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0.0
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
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.0);
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.65;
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

function paintGeometry(
  geom: THREE.BufferGeometry,
  colorFn: (pos: THREE.Vector3, index: number) => THREE.Color
): THREE.BufferGeometry {
  const pos = geom.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const c = colorFn(v, i);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geom;
}

function ensureOutwardWinding(
  nonIndexedGeom: THREE.BufferGeometry,
  center = new THREE.Vector3(0, 0, 0)
): THREE.BufferGeometry {
  const pos = nonIndexedGeom.getAttribute('position') as THREE.BufferAttribute;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();
  const mid = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    cross.crossVectors(ab, ac);
    mid.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(center);
    if (cross.dot(mid) < 0) {
      pos.setXYZ(i + 1, c.x, c.y, c.z);
      pos.setXYZ(i + 2, b.x, b.y, b.z);
    }
  }
  pos.needsUpdate = true;
  nonIndexedGeom.computeVertexNormals();
  return nonIndexedGeom;
}

function buildCardstockParts(
  outlinePts: Array<[number, number]>,
  thickness: number,
  faceColorFn: (pos: THREE.Vector3) => THREE.Color,
  edgeColorHex: string,
  transform?: THREE.Matrix4,
  holesPts?: Array<Array<[number, number]>>
): TaggedPart[] {
  const shape = new THREE.Shape();
  outlinePts.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  if (holesPts) {
    for (const hPts of holesPts) {
      const hole = new THREE.Path();
      hPts.forEach(([x, y], idx) => {
        if (idx === 0) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      });
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const extruded = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: thickness,
    bevelEnabled: false
  });
  extruded.translate(0, 0, -thickness * 0.5);
  if (transform) {
    extruded.applyMatrix4(transform);
  }

  const posAttr = extruded.getAttribute('position');
  const idxAttr = extruded.getIndex();
  const capPositions: number[] = [];
  const edgePositions: number[] = [];

  const pushTri = (target: number[], i0: number, i1: number, i2: number) => {
    const p0 = new THREE.Vector3().fromBufferAttribute(posAttr, i0);
    const p1 = new THREE.Vector3().fromBufferAttribute(posAttr, i1);
    const p2 = new THREE.Vector3().fromBufferAttribute(posAttr, i2);
    const area2 = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0)).lengthSq();
    if (area2 < 1e-12) return;
    target.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
  };

  for (const grp of extruded.groups) {
    const dest = grp.materialIndex === 1 ? edgePositions : capPositions;
    for (let i = grp.start; i < grp.start + grp.count; i += 3) {
      const i0 = idxAttr ? idxAttr.getX(i) : i;
      const i1 = idxAttr ? idxAttr.getX(i + 1) : i + 1;
      const i2 = idxAttr ? idxAttr.getX(i + 2) : i + 2;
      pushTri(dest, i0, i1, i2);
    }
  }
  extruded.dispose();

  const parts: TaggedPart[] = [];
  if (capPositions.length > 0) {
    const capGeom = new THREE.BufferGeometry();
    capGeom.setAttribute('position', new THREE.Float32BufferAttribute(capPositions, 3));
    capGeom.computeVertexNormals();
    paintGeometry(capGeom, (p) => faceColorFn(p));
    parts.push({ geom: capGeom, materialIndex: 0 });
  }
  if (edgePositions.length > 0) {
    const edgeCol = new THREE.Color(edgeColorHex);
    const edgeGeom = new THREE.BufferGeometry();
    edgeGeom.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
    edgeGeom.computeVertexNormals();
    paintGeometry(edgeGeom, () => edgeCol);
    parts.push({ geom: edgeGeom, materialIndex: 1 });
  }
  return parts;
}

function mergeBoneParts(parts: TaggedPart[]): { geom: THREE.BufferGeometry; hasEdgeGroup: boolean } {
  const mat0Pos: number[] = [];
  const mat0Norm: number[] = [];
  const mat0Col: number[] = [];
  const mat1Pos: number[] = [];
  const mat1Norm: number[] = [];
  const mat1Col: number[] = [];

  for (const part of parts) {
    const g = part.geom.index ? part.geom.toNonIndexed() : part.geom;
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const col = g.getAttribute('color');

    const tPos = part.materialIndex === 1 ? mat1Pos : mat0Pos;
    const tNorm = part.materialIndex === 1 ? mat1Norm : mat0Norm;
    const tCol = part.materialIndex === 1 ? mat1Col : mat0Col;

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();

    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      if (ab.cross(ac).lengthSq() < 1e-12) continue;

      for (let k = 0; k < 3; k++) {
        const idx = i + k;
        tPos.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
        tNorm.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
        if (col) {
          tCol.push(col.getX(idx), col.getY(idx), col.getZ(idx));
        } else {
          tCol.push(1, 1, 1);
        }
      }
    }

    if (g !== part.geom) g.dispose();
    part.geom.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute([...mat0Pos, ...mat1Pos], 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute([...mat0Norm, ...mat1Norm], 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute([...mat0Col, ...mat1Col], 3));

  merged.clearGroups();
  const count0 = mat0Pos.length / 3;
  const count1 = mat1Pos.length / 3;
  if (count1 > 0) {
    if (count0 > 0) merged.addGroup(0, count0, 0);
    merged.addGroup(count0, count1, 1);
  }
  return { geom: merged, hasEdgeGroup: count1 > 0 };
}

function evalBellOuterRadius(v: number, prop: GreatBellAssetSpec['proportions']): number {
  const u = THREE.MathUtils.clamp(v, 0, 1);
  const delta = prop.mouthOuterRadius - prop.topShoulderRadius;
  return prop.topShoulderRadius + delta * (0.48 * (1 - u) + 0.52 * Math.pow(1 - u, 3.2));
}

function evalBellYInTiltSpace(v: number, prop: GreatBellAssetSpec['proportions']): number {
  return 0.44 - (1 - v) * prop.bellBodyHeight;
}

function buildCurvedRibArcParts(
  theta0: number,
  theta1: number,
  arcSegs: number,
  vCenter: number,
  halfHeightV: number,
  radialLift: number,
  prop: GreatBellAssetSpec['proportions'],
  pivotOffset: THREE.Vector3,
  faceCol: THREE.Color,
  edgeColHex: string
): TaggedPart[] {
  const vBot = THREE.MathUtils.clamp(vCenter - halfHeightV, 0, 1);
  const vTop = THREE.MathUtils.clamp(vCenter + halfHeightV, 0, 1);
  const yBot = evalBellYInTiltSpace(vBot, prop);
  const yTop = evalBellYInTiltSpace(vTop, prop);
  const rBaseBot = evalBellOuterRadius(vBot, prop) + 0.001;
  const rBaseTop = evalBellOuterRadius(vTop, prop) + 0.001;
  const rOutBot = rBaseBot + radialLift;
  const rOutTop = rBaseTop + radialLift;

  const facePos: number[] = [];
  const edgePos: number[] = [];

  const pt = (r: number, y: number, th: number) =>
    new THREE.Vector3(Math.sin(th) * r - pivotOffset.x, y - pivotOffset.y, Math.cos(th) * r - pivotOffset.z);

  const pushTri = (arr: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let i = 0; i < arcSegs; i++) {
    const t0 = theta0 + (i / arcSegs) * (theta1 - theta0);
    const t1 = theta0 + ((i + 1) / arcSegs) * (theta1 - theta0);

    const ob0 = pt(rOutBot, yBot, t0);
    const ob1 = pt(rOutBot, yBot, t1);
    const ot1 = pt(rOutTop, yTop, t1);
    const ot0 = pt(rOutTop, yTop, t0);

    const ib0 = pt(rBaseBot, yBot, t0);
    const ib1 = pt(rBaseBot, yBot, t1);
    const it1 = pt(rBaseTop, yTop, t1);
    const it0 = pt(rBaseTop, yTop, t0);

    pushTri(facePos, ob0, ob1, ot1);
    pushTri(facePos, ob0, ot1, ot0);

    pushTri(edgePos, ot0, ot1, it1);
    pushTri(edgePos, ot0, it1, it0);

    pushTri(edgePos, ob0, ib1, ob1);
    pushTri(edgePos, ob0, ib0, ib1);
  }

  const endL_ob = pt(rOutBot, yBot, theta0);
  const endL_ot = pt(rOutTop, yTop, theta0);
  const endL_it = pt(rBaseTop, yTop, theta0);
  const endL_ib = pt(rBaseBot, yBot, theta0);
  pushTri(edgePos, endL_ob, endL_ot, endL_it);
  pushTri(edgePos, endL_ob, endL_it, endL_ib);

  const endR_ob = pt(rOutBot, yBot, theta1);
  const endR_ot = pt(rOutTop, yTop, theta1);
  const endR_it = pt(rBaseTop, yTop, theta1);
  const endR_ib = pt(rBaseBot, yBot, theta1);
  pushTri(edgePos, endR_ob, endR_it, endR_ot);
  pushTri(edgePos, endR_ob, endR_ib, endR_it);

  const fGeom = new THREE.BufferGeometry();
  fGeom.setAttribute('position', new THREE.Float32BufferAttribute(facePos, 3));
  fGeom.computeVertexNormals();
  paintGeometry(fGeom, () => faceCol);

  const eCol = new THREE.Color(edgeColHex);
  const eGeom = new THREE.BufferGeometry();
  eGeom.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
  eGeom.computeVertexNormals();
  paintGeometry(eGeom, () => eCol);

  return [
    { geom: fGeom, materialIndex: 0 },
    { geom: eGeom, materialIndex: 1 }
  ];
}

function placeBellSurfaceApplique(
  outlinePts: Array<[number, number]>,
  thickness: number,
  thetaCenter: number,
  vCenter: number,
  radialPad: number,
  prop: GreatBellAssetSpec['proportions'],
  pivotOffset: THREE.Vector3,
  faceCol: THREE.Color,
  edgeColHex: string,
  holesPts?: Array<Array<[number, number]>>
): TaggedPart[] {
  const rRef = evalBellOuterRadius(vCenter, prop);
  const rawParts = buildCardstockParts(outlinePts, thickness, () => faceCol, edgeColHex, undefined, holesPts);

  for (const part of rawParts) {
    const pos = part.geom.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const lz = pos.getZ(i);
      const v = THREE.MathUtils.clamp(vCenter + ly / prop.bellBodyHeight, 0.005, 0.995);
      const yBell = evalBellYInTiltSpace(v, prop);
      const rSurf = evalBellOuterRadius(v, prop) + radialPad + lz;
      const th = thetaCenter + lx / rRef;
      pos.setXYZ(
        i,
        Math.sin(th) * rSurf - pivotOffset.x,
        yBell - pivotOffset.y,
        Math.cos(th) * rSurf - pivotOffset.z
      );
    }
    pos.needsUpdate = true;
    part.geom.computeVertexNormals();
  }
  return rawParts;
}

function buildQuarterBellValveParts(
  spec: GreatBellAssetSpec,
  quadrant: 'fr' | 'br' | 'bl' | 'fl',
  boneLocalOriginInTilt: THREE.Vector3
): TaggedPart[] {
  const p = spec.palette;
  const prop = spec.proportions;
  const parts: TaggedPart[] = [];

  const thetaMap: Record<'fr' | 'br' | 'bl' | 'fl', [number, number]> = {
    fr: [0.004, Math.PI * 0.5 - 0.004],
    br: [Math.PI * 0.5 + 0.004, Math.PI - 0.004],
    bl: [Math.PI + 0.004, Math.PI * 1.5 - 0.004],
    fl: [Math.PI * 1.5 + 0.004, Math.PI * 2.0 - 0.004]
  };
  const [th0, th1] = thetaMap[quadrant];
  const thMid = (th0 + th1) * 0.5;

  const colLight = new THREE.Color(p.bellPurpleLight);
  const colMid = new THREE.Color(p.bellPurpleMid);
  const colDeep = new THREE.Color(p.bellPurpleDeep);
  const colInner = new THREE.Color(p.bellInteriorDark);
  const colGoldSeam = new THREE.Color(p.fractureGoldSeam);
  const colTealBright = new THREE.Color(p.patinaTealBright);
  const colTealMid = new THREE.Color(p.patinaTealMid);
  const colTealDeep = new THREE.Color(p.patinaTealDeep);

  const aSegs = 5;
  const vSegs = 5;

  const outerGrid: THREE.Vector3[][] = [];
  const innerGrid: THREE.Vector3[][] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    const y = evalBellYInTiltSpace(v, prop);
    const rOut = evalBellOuterRadius(v, prop);
    const rIn = Math.max(0.12, rOut - prop.wallThickness);
    const oRow: THREE.Vector3[] = [];
    const iRow: THREE.Vector3[] = [];

    for (let ia = 0; ia <= aSegs; ia++) {
      const u = ia / aSegs;
      const th = th0 + u * (th1 - th0);
      const seamJagged =
        (ia === 0 || ia === aSegs) && iv > 0 && iv < vSegs
          ? Math.sin(v * Math.PI * 4.0) * 0.008
          : 0;
      const thAdj = th + seamJagged;
      const facet = 1.0 + 0.008 * Math.cos(thAdj * 16.0 + iv * 0.9);

      oRow.push(
        new THREE.Vector3(
          Math.sin(thAdj) * rOut * facet - boneLocalOriginInTilt.x,
          y - boneLocalOriginInTilt.y,
          Math.cos(thAdj) * rOut * facet - boneLocalOriginInTilt.z
        )
      );
      iRow.push(
        new THREE.Vector3(
          Math.sin(thAdj) * rIn - boneLocalOriginInTilt.x,
          y - boneLocalOriginInTilt.y,
          Math.cos(thAdj) * rIn - boneLocalOriginInTilt.z
        )
      );
    }
    outerGrid.push(oRow);
    innerGrid.push(iRow);
  }

  const outerPos: number[] = [];
  const innerPos: number[] = [];
  const seamPos: number[] = [];
  const lipEdgePos: number[] = [];

  const pushT = (arr: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let iv = 0; iv < vSegs; iv++) {
    for (let ia = 0; ia < aSegs; ia++) {
      const o00 = outerGrid[iv][ia];
      const o10 = outerGrid[iv][ia + 1];
      const o11 = outerGrid[iv + 1][ia + 1];
      const o01 = outerGrid[iv + 1][ia];
      pushT(outerPos, o00, o10, o11);
      pushT(outerPos, o00, o11, o01);

      const i00 = innerGrid[iv][ia];
      const i10 = innerGrid[iv][ia + 1];
      const i11 = innerGrid[iv + 1][ia + 1];
      const i01 = innerGrid[iv + 1][ia];
      pushT(innerPos, i00, i11, i10);
      pushT(innerPos, i00, i01, i11);
    }
  }

  for (let ia = 0; ia < aSegs; ia++) {
    const ob0 = outerGrid[0][ia];
    const ob1 = outerGrid[0][ia + 1];
    const ib1 = innerGrid[0][ia + 1];
    const ib0 = innerGrid[0][ia];
    pushT(lipEdgePos, ob0, ib1, ob1);
    pushT(lipEdgePos, ob0, ib0, ib1);

    const ot0 = outerGrid[vSegs][ia];
    const ot1 = outerGrid[vSegs][ia + 1];
    const it1 = innerGrid[vSegs][ia + 1];
    const it0 = innerGrid[vSegs][ia];
    pushT(outerPos, ot0, ot1, it1);
    pushT(outerPos, ot0, it1, it0);
  }

  for (let iv = 0; iv < vSegs; iv++) {
    const lo0 = outerGrid[iv][0];
    const lo1 = outerGrid[iv + 1][0];
    const li1 = innerGrid[iv + 1][0];
    const li0 = innerGrid[iv][0];
    pushT(seamPos, lo0, lo1, li1);
    pushT(seamPos, lo0, li1, li0);

    const ro0 = outerGrid[iv][aSegs];
    const ro1 = outerGrid[iv + 1][aSegs];
    const ri1 = innerGrid[iv + 1][aSegs];
    const ri0 = innerGrid[iv][aSegs];
    pushT(seamPos, ro0, ri1, ro1);
    pushT(seamPos, ro0, ri0, ri1);
  }

  const outerGeom = new THREE.BufferGeometry();
  outerGeom.setAttribute('position', new THREE.Float32BufferAttribute(outerPos, 3));
  outerGeom.computeVertexNormals();
  paintGeometry(outerGeom, (pos) => {
    const hNorm = THREE.MathUtils.clamp((pos.y + boneLocalOriginInTilt.y + 0.68) / 1.12, 0, 1);
    return colDeep.clone().lerp(colMid, THREE.MathUtils.clamp(hNorm * 1.3, 0, 1)).lerp(colLight, Math.max(0, hNorm - 0.45));
  });
  parts.push({ geom: outerGeom, materialIndex: 0 });

  const innerGeom = new THREE.BufferGeometry();
  innerGeom.setAttribute('position', new THREE.Float32BufferAttribute(innerPos, 3));
  innerGeom.computeVertexNormals();
  paintGeometry(innerGeom, () => colInner);
  parts.push({ geom: innerGeom, materialIndex: 0 });

  const seamGeom = new THREE.BufferGeometry();
  seamGeom.setAttribute('position', new THREE.Float32BufferAttribute(seamPos, 3));
  seamGeom.computeVertexNormals();
  paintGeometry(seamGeom, () => colGoldSeam);
  parts.push({ geom: seamGeom, materialIndex: 0 });

  const lipCol = new THREE.Color(p.paperWhiteEdge);
  const lipGeom = new THREE.BufferGeometry();
  lipGeom.setAttribute('position', new THREE.Float32BufferAttribute(lipEdgePos, 3));
  lipGeom.computeVertexNormals();
  paintGeometry(lipGeom, () => lipCol);
  parts.push({ geom: lipGeom, materialIndex: 1 });

  for (const rib of [
    { v: 0.89, hv: 0.017, lift: 0.016, col: colTealBright },
    { v: 0.82, hv: 0.015, lift: 0.015, col: colTealMid },
    { v: 0.35, hv: 0.017, lift: 0.017, col: colTealBright },
    { v: 0.27, hv: 0.016, lift: 0.016, col: colTealMid },
    { v: 0.06, hv: 0.018, lift: 0.018, col: colTealBright }
  ]) {
    parts.push(
      ...buildCurvedRibArcParts(
        th0 + 0.015,
        th1 - 0.015,
        4,
        rib.v,
        rib.hv,
        rib.lift,
        prop,
        boneLocalOriginInTilt,
        rib.col,
        p.paperWhiteEdge
      )
    );
  }

  for (const thStile of [th0 + 0.11, th1 - 0.11]) {
    const stilePts: Array<[number, number]> = [
      [-0.018, -0.22],
      [0.018, -0.22],
      [0.015, 0.22],
      [-0.015, 0.22]
    ];
    parts.push(
      ...placeBellSurfaceApplique(
        stilePts,
        prop.paperEdgeThickness * 1.1,
        thStile,
        0.585,
        0.011,
        prop,
        boneLocalOriginInTilt,
        colTealMid,
        p.paperWhiteEdge
      )
    );
  }

  const isLeft = quadrant === 'fl' || quadrant === 'bl';
  const isFront = quadrant === 'fl' || quadrant === 'fr';
  const dirSign = (isLeft ? 1 : -1) * (isFront ? 1 : -1);

  const cloudPts: Array<[number, number]> = [
    [dirSign * -0.095, -0.135],
    [dirSign * 0.075, -0.145],
    [dirSign * 0.105, -0.055],
    [dirSign * 0.035, 0.015],
    [dirSign * 0.095, 0.085],
    [dirSign * 0.035, 0.155],
    [dirSign * -0.065, 0.125],
    [dirSign * -0.025, 0.045],
    [dirSign * -0.105, -0.025]
  ];
  parts.push(
    ...placeBellSurfaceApplique(
      cloudPts,
      prop.paperEdgeThickness,
      thMid,
      0.58,
      0.012,
      prop,
      boneLocalOriginInTilt,
      colTealDeep,
      p.paperWhiteEdge
    )
  );

  const curlPts: Array<[number, number]> = [
    [dirSign * -0.055, -0.025],
    [dirSign * 0.045, -0.035],
    [dirSign * 0.065, 0.025],
    [dirSign * -0.015, 0.045]
  ];
  parts.push(
    ...placeBellSurfaceApplique(
      curlPts,
      prop.paperEdgeThickness * 0.9,
      thMid - dirSign * 0.14,
      0.69,
      0.014,
      prop,
      boneLocalOriginInTilt,
      colTealBright,
      p.paperWhiteEdge
    )
  );

  const infOuter: Array<[number, number]> = [
    [-0.088, -0.026],
    [-0.042, -0.038],
    [0.0, -0.018],
    [0.042, -0.038],
    [0.088, -0.026],
    [0.098, 0.0],
    [0.088, 0.026],
    [0.042, 0.038],
    [0.0, 0.018],
    [-0.042, 0.038],
    [-0.088, 0.026],
    [-0.098, 0.0]
  ];
  const infHoleL: Array<[number, number]> = [
    [-0.066, -0.012],
    [-0.034, -0.016],
    [-0.020, 0.0],
    [-0.034, 0.016],
    [-0.066, 0.012]
  ];
  const infHoleR: Array<[number, number]> = [
    [0.020, 0.0],
    [0.034, -0.016],
    [0.066, -0.012],
    [0.066, 0.012],
    [0.034, 0.016]
  ];
  for (const subOffset of [-0.36, 0.36]) {
    parts.push(
      ...placeBellSurfaceApplique(
        infOuter,
        prop.paperEdgeThickness,
        thMid + subOffset,
        0.165,
        0.013,
        prop,
        boneLocalOriginInTilt,
        colTealMid,
        p.paperWhiteEdge,
        [infHoleL, infHoleR]
      )
    );
  }

  return parts;
}

function buildUpperDomeParts(spec: GreatBellAssetSpec): TaggedPart[] {
  const p = spec.palette;
  const prop = spec.proportions;
  const parts: TaggedPart[] = [];

  const colLavTop = new THREE.Color(p.domeLavenderTop);
  const colLavMid = new THREE.Color(p.domeLavenderMid);
  const colTeal = new THREE.Color(p.patinaTealBright);
  const colTealMid = new THREE.Color(p.patinaTealMid);

  const segs = 12;
  const rings = [
    { y: -0.005, r: prop.topShoulderRadius },
    { y: 0.055, r: prop.topShoulderRadius * 0.88 },
    { y: 0.115, r: prop.topShoulderRadius * 0.66 },
    { y: 0.162, r: prop.topShoulderRadius * 0.38 }
  ];
  const grid: THREE.Vector3[][] = [];
  for (const rg of rings) {
    const row: THREE.Vector3[] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      row.push(new THREE.Vector3(Math.sin(a) * rg.r, rg.y, Math.cos(a) * rg.r));
    }
    grid.push(row);
  }
  const topCap = new THREE.Vector3(0, 0.178, 0);
  const botCap = new THREE.Vector3(0, -0.012, 0);

  const pos: number[] = [];
  const pushT = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      pushT(grid[r][s], grid[r][sn], grid[r + 1][sn]);
      pushT(grid[r][s], grid[r + 1][sn], grid[r + 1][s]);
    }
  }
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const topR = rings.length - 1;
    pushT(topCap, grid[topR][s], grid[topR][sn]);
    pushT(botCap, grid[0][sn], grid[0][s]);
  }

  const domeGeom = new THREE.BufferGeometry();
  domeGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ensureOutwardWinding(domeGeom, new THREE.Vector3(0, 0.08, 0));
  paintGeometry(domeGeom, (v) => {
    const t = THREE.MathUtils.clamp(v.y / 0.17, 0, 1);
    return colLavMid.clone().lerp(colLavTop, t);
  });
  parts.push({ geom: domeGeom, materialIndex: 0 });

  const collarPts: Array<[number, number]> = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    collarPts.push([Math.cos(a) * 0.135, Math.sin(a) * 0.135]);
  }
  const cm = new THREE.Matrix4().makeRotationX(-Math.PI * 0.5);
  cm.setPosition(0, 0.168, 0);
  parts.push(
    ...buildCardstockParts(collarPts, prop.paperEdgeThickness * 1.2, () => colTealMid, p.paperWhiteEdge, cm)
  );

  const ruyiPts: Array<[number, number]> = [
    [-0.062, -0.022],
    [-0.025, -0.036],
    [0.0, -0.015],
    [0.025, -0.036],
    [0.062, -0.022],
    [0.072, 0.012],
    [0.034, 0.036],
    [0.0, 0.020],
    [-0.034, 0.036],
    [-0.072, 0.012]
  ];
  for (let k = 0; k < 8; k++) {
    const yaw = (k / 8) * Math.PI * 2;
    const r = prop.topShoulderRadius * 0.81;
    const rm = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(-0.72, yaw, 0, 'YXZ')
    );
    rm.setPosition(Math.sin(yaw) * r, 0.072, Math.cos(yaw) * r);
    parts.push(
      ...buildCardstockParts(ruyiPts, prop.paperEdgeThickness, () => colTeal, p.paperWhiteEdge, rm)
    );
  }

  return parts;
}

function buildCrownHandleParts(spec: GreatBellAssetSpec): {
  arch: TaggedPart[];
  finialL: TaggedPart[];
  finialR: TaggedPart[];
} {
  const p = spec.palette;
  const colTealBright = new THREE.Color(p.patinaTealBright);
  const colTealMid = new THREE.Color(p.patinaTealMid);

  const archOuter: Array<[number, number]> = [
    [-0.145, -0.01],
    [-0.175, 0.075],
    [-0.155, 0.165],
    [-0.095, 0.225],
    [-0.045, 0.245],
    [0.0, 0.285],
    [0.045, 0.245],
    [0.095, 0.225],
    [0.155, 0.165],
    [0.175, 0.075],
    [0.145, -0.01],
    [0.082, -0.01],
    [0.082, 0.03],
    [-0.082, 0.03],
    [-0.082, -0.01]
  ];
  const archHole: Array<[number, number]> = [
    [-0.078, 0.048],
    [-0.095, 0.115],
    [-0.058, 0.172],
    [0.0, 0.205],
    [0.058, 0.172],
    [0.095, 0.115],
    [0.078, 0.048]
  ];

  const archParts: TaggedPart[] = [
    ...buildCardstockParts(
      archOuter,
      0.048,
      (pos) => (pos.y > 0.14 ? colTealBright : colTealMid),
      p.paperWhiteEdge,
      undefined,
      [archHole]
    )
  ];

  const buildFinial = (side: -1 | 1): TaggedPart[] => {
    const fPts: Array<[number, number]> = [
      [0, -0.045],
      [side * 0.055, -0.025],
      [side * 0.072, 0.035],
      [side * 0.038, 0.088],
      [-side * 0.012, 0.055]
    ];
    return buildCardstockParts(fPts, 0.034, () => colTealBright, p.paperWhiteEdge);
  };

  return {
    arch: archParts,
    finialL: buildFinial(-1),
    finialR: buildFinial(1)
  };
}

function buildFrontMedallionParts(spec: GreatBellAssetSpec): TaggedPart[] {
  const p = spec.palette;
  const colTeal = new THREE.Color(p.patinaTealBright);
  const colTealDeep = new THREE.Color(p.patinaTealDeep);
  const colGemBright = new THREE.Color(p.frontCrystalBright);
  const colGemMid = new THREE.Color(p.frontCrystalMid);
  const parts: TaggedPart[] = [];

  const bezelPts: Array<[number, number]> = [
    [0.0, 0.145],
    [0.125, 0.0],
    [0.0, -0.145],
    [-0.125, 0.0]
  ];
  const bm = new THREE.Matrix4().makeRotationX(-0.19);
  parts.push(...buildCardstockParts(bezelPts, 0.022, () => colTealDeep, p.paperWhiteEdge, bm));

  const innerPts: Array<[number, number]> = [
    [0.0, 0.105],
    [0.090, 0.0],
    [0.0, -0.105],
    [-0.090, 0.0]
  ];
  const im = new THREE.Matrix4().makeRotationX(-0.19);
  im.setPosition(0, 0.004, 0.014);
  parts.push(...buildCardstockParts(innerPts, 0.018, () => colTeal, p.paperWhiteEdge, im));

  const gemApex = new THREE.Vector3(0, 0, 0.052);
  const gT = new THREE.Vector3(0, 0.068, 0.016);
  const gR = new THREE.Vector3(0.058, 0, 0.016);
  const gB = new THREE.Vector3(0, -0.068, 0.016);
  const gL = new THREE.Vector3(-0.058, 0, 0.016);
  const gemBack = new THREE.Vector3(0, 0, 0.005);

  const gPos: number[] = [];
  const pushT = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    gPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  pushT(gemApex, gL, gB);
  pushT(gemApex, gB, gR);
  pushT(gemApex, gR, gT);
  pushT(gemApex, gT, gL);
  pushT(gemBack, gB, gL);
  pushT(gemBack, gR, gB);
  pushT(gemBack, gT, gR);
  pushT(gemBack, gL, gT);

  const gemGeom = new THREE.BufferGeometry();
  gemGeom.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
  gemGeom.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.19));
  ensureOutwardWinding(gemGeom, new THREE.Vector3(0, 0.004, 0.025));
  paintGeometry(gemGeom, (pos) => (pos.y > 0 ? colGemBright : colGemMid));
  parts.push({ geom: gemGeom, materialIndex: 0 });

  return parts;
}

function buildBackTuningSealParts(spec: GreatBellAssetSpec): TaggedPart[] {
  const p = spec.palette;
  const colSeal = new THREE.Color(p.backBronzeSeal);
  const colTeal = new THREE.Color(p.patinaTealMid);
  const parts: TaggedPart[] = [];

  const spinePts: Array<[number, number]> = [
    [-0.036, -0.26],
    [0.036, -0.26],
    [0.048, -0.10],
    [0.028, 0.0],
    [0.048, 0.10],
    [0.032, 0.26],
    [-0.032, 0.26],
    [-0.048, 0.10],
    [-0.028, 0.0],
    [-0.048, -0.10]
  ];
  const sm = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.17, Math.PI, 0, 'YXZ'));
  parts.push(...buildCardstockParts(spinePts, 0.026, () => colTeal, p.paperWhiteEdge, sm));

  const octOuter: Array<[number, number]> = [];
  const octHole: Array<[number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    octOuter.push([Math.cos(a) * 0.115, Math.sin(a) * 0.115]);
    octHole.push([Math.cos(a) * 0.055, Math.sin(a) * 0.055]);
  }
  const om = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.17, Math.PI, 0, 'YXZ'));
  om.setPosition(0, 0, -0.016);
  parts.push(
    ...buildCardstockParts(octOuter, 0.022, () => colSeal, p.paperWhiteEdge, om, [octHole])
  );

  return parts;
}

function buildFractureShardParts(spec: GreatBellAssetSpec, side: -1 | 1): TaggedPart[] {
  const colGold = new THREE.Color(spec.palette.fractureGoldSeam);
  const pts: Array<[number, number]> = [
    [0, -0.08],
    [side * 0.042, -0.02],
    [side * 0.024, 0.05],
    [side * 0.046, 0.11],
    [0, 0.14]
  ];
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.18, side * 1.45, 0, 'YXZ'));
  return buildCardstockParts(pts, 0.014, () => colGold, spec.palette.paperWhiteEdge, m);
}

function buildClapperParts(spec: GreatBellAssetSpec): {
  rod: TaggedPart[];
  striker: TaggedPart[];
} {
  const p = spec.palette;
  const colBronze = new THREE.Color(p.clapperBronze);
  const colTeal = new THREE.Color(p.patinaTealBright);
  const colGold = new THREE.Color(p.fractureGoldSeam);

  const rodGeom = new THREE.CylinderGeometry(0.026, 0.032, 0.48, 6, 1).toNonIndexed();
  rodGeom.translate(0, -0.24, 0);
  ensureOutwardWinding(rodGeom, new THREE.Vector3(0, -0.24, 0));
  paintGeometry(rodGeom, () => colBronze);

  const strikerBody = new THREE.CylinderGeometry(0.065, 0.115, 0.22, 6, 1).toNonIndexed();
  strikerBody.translate(0, -0.08, 0);
  ensureOutwardWinding(strikerBody, new THREE.Vector3(0, -0.08, 0));
  paintGeometry(strikerBody, (pos) => (pos.y < -0.10 ? colGold : colTeal));

  const strikerTip = new THREE.IcosahedronGeometry(0.075, 0).toNonIndexed();
  strikerTip.translate(0, -0.18, 0);
  ensureOutwardWinding(strikerTip, new THREE.Vector3(0, -0.18, 0));
  paintGeometry(strikerTip, () => colGold);

  const finPts: Array<[number, number]> = [
    [-0.135, -0.14],
    [0.135, -0.14],
    [0.095, -0.02],
    [-0.095, -0.02]
  ];

  return {
    rod: [{ geom: rodGeom, materialIndex: 0 }],
    striker: [
      { geom: strikerBody, materialIndex: 0 },
      { geom: strikerTip, materialIndex: 0 },
      ...buildCardstockParts(finPts, 0.014, () => colTeal, p.paperWhiteEdge)
    ]
  };
}

export class GreatBellRig {
  public readonly spec: GreatBellAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<GreatBellBoneName, THREE.Bone>;
  public readonly sockets: Record<GreatBellSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly coreGlowMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<GreatBellBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private activeClip: GreatBellClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: Partial<GreatBellAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as GreatBellAssetSpec)
      : DEFAULT_SPEC;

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
      roughness: 0.88
    });
    this.surfaceMaterial.name = 'great_bell_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.91,
      emissiveHex: this.spec.palette.paperWhiteEdge,
      emissiveIntensity: 0.22
    });
    this.cutEdgeMaterial.name = 'great_bell_paper_cut_edge';

    this.coreGlowMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.42,
      emissiveHex: this.spec.palette.weakCoreAmber,
      emissiveIntensity: 0.58
    });
    this.coreGlowMaterial.name = 'great_bell_weak_core_glow';

    const boneMap = {} as Record<GreatBellBoneName, THREE.Bone>;
    const restMap = {} as Record<GreatBellBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as GreatBellBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as GreatBellBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<GreatBellSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as GreatBellSocketName;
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

  private attachBoneBatch(bone: THREE.Bone, meshName: string, parts: TaggedPart[]): THREE.Mesh {
    const { geom, hasEdgeGroup } = mergeBoneParts(parts);
    this.trackGeometry(geom);
    const mat = hasEdgeGroup ? [this.surfaceMaterial, this.cutEdgeMaterial] : this.surfaceMaterial;
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = meshName;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bone.add(mesh);
    return mesh;
  }

  private assemblePapercraftParts(): void {
    const p = this.spec.palette;

    this.attachBoneBatch(this.bones.upper_dome, 'part_upper_dome', buildUpperDomeParts(this.spec));

    const crown = buildCrownHandleParts(this.spec);
    this.attachBoneBatch(this.bones.crown_handle, 'part_crown_handle', crown.arch);
    this.attachBoneBatch(this.bones.handle_finial_l, 'part_handle_finial_l', crown.finialL);
    this.attachBoneBatch(this.bones.handle_finial_r, 'part_handle_finial_r', crown.finialR);

    const valveConfigs: Array<{ bone: GreatBellBoneName; quad: 'fl' | 'fr' | 'bl' | 'br' }> = [
      { bone: 'shell_valve_fl', quad: 'fl' },
      { bone: 'shell_valve_fr', quad: 'fr' },
      { bone: 'shell_valve_bl', quad: 'bl' },
      { bone: 'shell_valve_br', quad: 'br' }
    ];
    for (const vc of valveConfigs) {
      this.attachBoneBatch(
        this.bones[vc.bone],
        `part_${vc.bone}`,
        buildQuarterBellValveParts(this.spec, vc.quad, this.restBonePositions[vc.bone])
      );
    }

    this.attachBoneBatch(
      this.bones.front_medallion,
      'part_front_medallion',
      buildFrontMedallionParts(this.spec)
    );

    this.attachBoneBatch(
      this.bones.back_tuning_seal,
      'part_back_tuning_seal',
      buildBackTuningSealParts(this.spec)
    );

    this.attachBoneBatch(
      this.bones.fracture_shard_l,
      'part_fracture_shard_l',
      buildFractureShardParts(this.spec, -1)
    );
    this.attachBoneBatch(
      this.bones.fracture_shard_r,
      'part_fracture_shard_r',
      buildFractureShardParts(this.spec, 1)
    );

    const clapper = buildClapperParts(this.spec);
    this.attachBoneBatch(this.bones.clapper_rod, 'part_clapper_rod', clapper.rod);
    this.attachBoneBatch(this.bones.clapper_striker, 'part_clapper_striker', clapper.striker);

    const colAmber = new THREE.Color(p.weakCoreAmber);
    const colBright = new THREE.Color(p.weakCoreBright);

    const coreGeom = this.trackGeometry(new THREE.OctahedronGeometry(0.16, 1).toNonIndexed());
    coreGeom.scale(1.0, 1.25, 1.0);
    ensureOutwardWinding(coreGeom, new THREE.Vector3(0, 0, 0));
    paintGeometry(coreGeom, (pos) =>
      colAmber.clone().lerp(colBright, THREE.MathUtils.clamp((pos.y + 0.2) / 0.4, 0, 1))
    );
    const coreMesh = new THREE.Mesh(coreGeom, this.coreGlowMaterial);
    coreMesh.name = 'part_weak_core_gem';
    this.bones.weak_core.add(coreMesh);

    const haloGeom = this.trackGeometry(new THREE.TorusGeometry(0.21, 0.022, 6, 12).toNonIndexed());
    haloGeom.computeVertexNormals();
    paintGeometry(haloGeom, () => colBright);
    const haloMesh = new THREE.Mesh(haloGeom, this.coreGlowMaterial);
    haloMesh.name = 'part_weak_ring_halo';
    this.bones.weak_ring_inner.add(haloMesh);

    const buildWeakPetal = (side: -1 | 1): THREE.Mesh => {
      const petalGeom = this.trackGeometry(new THREE.ConeGeometry(0.075, 0.22, 5, 1).toNonIndexed());
      petalGeom.rotateZ(-side * 0.55);
      ensureOutwardWinding(petalGeom, new THREE.Vector3(0, 0, 0));
      paintGeometry(petalGeom, () => colAmber);
      const m = new THREE.Mesh(petalGeom, this.coreGlowMaterial);
      m.name = side < 0 ? 'part_weak_petal_l' : 'part_weak_petal_r';
      return m;
    };
    this.bones.weak_petal_l.add(buildWeakPetal(-1));
    this.bones.weak_petal_r.add(buildWeakPetal(1));
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[GreatBellBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  private applyShellValveSplit(openAngleRad: number): void {
    if (Math.abs(openAngleRad) < 1e-4) return;
    const b = this.bones;
    const diag = openAngleRad * 0.78;

    b.shell_valve_fl.rotation.set(-diag, -openAngleRad * 0.14, -diag);
    b.shell_valve_fr.rotation.set(-diag, openAngleRad * 0.14, diag);
    b.shell_valve_bl.rotation.set(diag * 0.72, openAngleRad * 0.10, -diag * 0.72);
    b.shell_valve_br.rotation.set(diag * 0.72, -openAngleRad * 0.10, diag * 0.72);

    b.fracture_shard_l.rotation.y = -openAngleRad * 1.15;
    b.fracture_shard_r.rotation.y = openAngleRad * 1.15;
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

  public getSurfaceFeedback(): { telegraph: number; hitFlash: number } {
    return {
      telegraph: this.uniforms.uTelegraph.value,
      hitFlash: this.uniforms.uHitFlash.value
    };
  }

  public getActiveClip(): GreatBellClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: GreatBellClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: GreatBellClipName, options?: PlayClipOptions): void {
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

  public sampleClip(clip: GreatBellClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const sign = options?.turnSign ?? this.turnSign;
    const useArc = options?.applyVerticalArc ?? this.applyVerticalArc;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const floatY = useArc ? Math.sin(phase) * cfg.hoverAmpY : 0;

        b.bell_levitate.position.y = rest.bell_levitate.y + floatY;
        b.bell_tilt.rotation.z = Math.sin(phase - 0.35) * cfg.swayRollRad;
        b.bell_tilt.rotation.x = Math.cos(phase - 0.5) * cfg.swayPitchRad;

        b.clapper_rod.rotation.z = -Math.sin(phase - 1.05) * cfg.clapperLagRad;
        b.clapper_rod.rotation.x = -Math.cos(phase - 1.15) * (cfg.clapperLagRad * 0.7);
        b.clapper_striker.rotation.z = -Math.sin(phase - 1.45) * (cfg.clapperLagRad * 0.6);

        b.handle_finial_l.rotation.z = Math.sin(phase) * 0.04;
        b.handle_finial_r.rotation.z = -Math.sin(phase) * 0.04;
        b.weak_ring_inner.rotation.y = phase;
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const bob = useArc ? Math.sin(phase * 2) * cfg.hoverBobY : 0;

        b.bell_levitate.position.y = rest.bell_levitate.y + bob;
        b.bell_tilt.rotation.x = cfg.glidePitchRad + Math.sin(phase) * 0.04;
        b.bell_tilt.rotation.z = Math.sin(phase) * cfg.rollWaveRad * sign;

        b.clapper_rod.rotation.x = -cfg.clapperTrailRad + Math.sin(phase - 0.8) * 0.12;
        b.clapper_striker.rotation.x = -0.10 + Math.sin(phase - 1.1) * 0.10;
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const rise = useArc ? arc * cfg.riseHeight : 0;

        b.bell_levitate.position.y = rest.bell_levitate.y + rise;
        b.bell_tilt.rotation.z = -sign * arc * cfg.bankRollRad;
        b.bell_tilt.rotation.y = sign * arc * 0.15;

        b.clapper_rod.rotation.z = sign * arc * cfg.clapperSwingRad;
        b.clapper_striker.rotation.z = sign * arc * (cfg.clapperSwingRad * 0.55);
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.3);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        b.bell_levitate.position.set(
          tremor,
          rest.bell_levitate.y + (useArc ? cfg.riseHeightY * ease : 0),
          0
        );
        b.bell_tilt.rotation.x = cfg.rearTiltPitchRad * ease;
        b.clapper_rod.rotation.x = cfg.clapperCockRad * ease;
        b.clapper_striker.rotation.x = 0.22 * ease;

        this.applyShellValveSplit(cfg.valveSeamCrackRad * ease);
        b.weak_ring_inner.rotation.y = timeSec * 8.0;
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < cfg.slamPhaseEnd) {
          const su = u / cfg.slamPhaseEnd;
          const slam = Math.pow(su, 1.9);
          b.bell_levitate.position.y =
            rest.bell_levitate.y + (useArc ? THREE.MathUtils.lerp(0.22, cfg.slamDropY, slam) : 0);
          b.bell_tilt.rotation.x = THREE.MathUtils.lerp(-0.24, cfg.impactForwardPitchRad, slam);
          b.clapper_rod.rotation.x = THREE.MathUtils.lerp(0.46, cfg.clapperStrikeRad, slam);
          b.clapper_striker.rotation.x = THREE.MathUtils.lerp(0.22, -0.24, slam);
        } else {
          const ru = (u - cfg.slamPhaseEnd) / (1 - cfg.slamPhaseEnd);
          const decay = Math.exp(-3.6 * ru);
          const ring = Math.sin(ru * cfg.ringVibrationHz * Math.PI * 2) * decay;

          b.bell_levitate.position.y =
            rest.bell_levitate.y + (useArc ? cfg.slamDropY * (1 - ru) : 0);
          b.bell_tilt.rotation.x = cfg.impactForwardPitchRad * (1 - ru) + ring * 0.06;
          b.bell_tilt.rotation.z = ring * 0.05;
          b.bell_tilt.scale.set(1 + ring * 0.025, 1 - ring * 0.02, 1 + ring * 0.025);

          b.clapper_rod.rotation.x = ring * 0.36;
          b.clapper_striker.rotation.x = ring * 0.28;
        }
        break;
      }

      case 'charge2': {
        const cfg = this.spec.clips.charge2;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.2);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        b.bell_levitate.position.set(
          tremor,
          rest.bell_levitate.y + (useArc ? cfg.riseHeightY * ease : 0),
          0
        );
        b.bell_tilt.rotation.z = sign * cfg.windupRollRad * ease;
        b.bell_tilt.rotation.x = -0.10 * ease;
        b.clapper_rod.rotation.z = sign * cfg.clapperCounterRad * ease;
        break;
      }

      case 'attack2': {
        const cfg = this.spec.clips.attack2;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < cfg.firstSwingEnd) {
          const s1 = Math.sin((u / cfg.firstSwingEnd) * Math.PI * 0.5);
          b.bell_tilt.rotation.z = sign * THREE.MathUtils.lerp(0.36, -cfg.pendulumRollRad, s1);
          b.bell_tilt.rotation.x = Math.sin(s1 * Math.PI) * cfg.pendulumPitchRad;
          b.clapper_rod.rotation.z = sign * THREE.MathUtils.lerp(-0.42, cfg.clapperWhipRad, s1);
        } else if (u < cfg.secondSwingEnd) {
          const s2 = Math.sin(((u - cfg.firstSwingEnd) / (cfg.secondSwingEnd - cfg.firstSwingEnd)) * Math.PI * 0.5);
          b.bell_tilt.rotation.z = sign * THREE.MathUtils.lerp(-cfg.pendulumRollRad, cfg.pendulumRollRad * 0.85, s2);
          b.bell_tilt.rotation.x = Math.sin(s2 * Math.PI) * cfg.pendulumPitchRad;
          b.clapper_rod.rotation.z = sign * THREE.MathUtils.lerp(cfg.clapperWhipRad, -cfg.clapperWhipRad, s2);
        } else {
          const rec = (u - cfg.secondSwingEnd) / (1 - cfg.secondSwingEnd);
          const damp = 1 - rec;
          b.bell_tilt.rotation.z = sign * cfg.pendulumRollRad * 0.85 * damp;
          b.clapper_rod.rotation.z = -sign * cfg.clapperWhipRad * damp;
        }
        break;
      }

      case 'guardBreak': {
        const cfg = this.spec.clips.guardBreak;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const openEase = u < 0.26 ? 1 - Math.pow(1 - u / 0.26, 2.5) : 1.0;
        const pulse = Math.sin(timeSec * 10.0) * 0.08 * openEase;

        b.bell_levitate.position.y =
          rest.bell_levitate.y + (useArc ? cfg.sinkDropY * openEase : 0);
        b.bell_tilt.rotation.x = cfg.bellExposePitchRad * openEase;

        this.applyShellValveSplit(cfg.valveOpenAngleRad * openEase + pulse * 0.12);

        b.front_medallion.position.y = rest.front_medallion.y + cfg.medallionLiftY * openEase;
        b.front_medallion.position.z = rest.front_medallion.z + 0.08 * openEase;
        b.front_medallion.rotation.x = -0.52 * openEase;

        b.weak_core.position.z = rest.weak_core.z + cfg.weakCoreForwardZ * openEase;
        b.weak_core.position.y = rest.weak_core.y - 0.12 * openEase;
        b.weak_core.scale.setScalar(1.0 + 0.18 * openEase + pulse);
        b.weak_ring_inner.rotation.y = timeSec * 5.5;
        b.weak_ring_inner.rotation.x = 0.45 * openEase;
        b.weak_petal_l.rotation.z = 0.48 * openEase + pulse;
        b.weak_petal_r.rotation.z = -0.48 * openEase - pulse;

        b.clapper_rod.rotation.x = -0.18 * openEase;
        b.clapper_rod.rotation.z = Math.sin(timeSec * 6.0) * 0.14 * openEase;
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const imp = Math.sin(Math.pow(u, 0.65) * Math.PI);

        b.bell_levitate.position.y =
          rest.bell_levitate.y + (useArc ? cfg.recoilLiftY * imp : 0);
        b.bell_tilt.rotation.set(
          cfg.recoilPitchRad * imp,
          0.10 * sign * imp,
          cfg.recoilRollRad * sign * imp
        );

        this.applyShellValveSplit(0.08 * imp);
        b.clapper_rod.rotation.x = cfg.clapperRattleRad * imp;
        b.clapper_rod.rotation.z = -cfg.clapperRattleRad * 0.7 * sign * imp;
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec);

        b.bell_levitate.position.y = rest.bell_levitate.y - 0.035 * spring;
        b.bell_tilt.rotation.x = -0.10 * spring;

        const ajar = Math.max(0, spring) * cfg.initialValveAjarRad;
        this.applyShellValveSplit(ajar);
        b.front_medallion.position.y = rest.front_medallion.y + Math.max(0, spring) * 0.10;
        b.clapper_rod.rotation.z = spring * 0.25;
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.6);

        b.bell_levitate.position.y = rest.bell_levitate.y + cfg.groundDropY * ease;
        b.bell_tilt.rotation.set(
          cfg.restTiltPitchRad * ease,
          0.08 * sign * ease,
          cfg.restTiltRollRad * sign * ease
        );

        this.applyShellValveSplit(cfg.valveCrackRad * ease);
        b.weak_core.scale.setScalar(1.0 - 0.45 * ease);
        b.clapper_rod.rotation.z = -cfg.restTiltRollRad * 0.85 * sign * ease;
        b.clapper_rod.rotation.x = -cfg.restTiltPitchRad * 0.85 * ease;
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: GreatBellSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
        const instMult = (mesh as unknown as THREE.InstancedMesh).isInstancedMesh
          ? (mesh as unknown as THREE.InstancedMesh).count
          : 1;
        const triCount = geom.index ? geom.index.count / 3 : geom.getAttribute('position').count / 3;
        triangles += triCount * instMult;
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
    this.coreGlowMaterial.dispose();
  }
}

export function createGreatBellRig(customSpec?: Partial<GreatBellAssetSpec>): GreatBellRig {
  return new GreatBellRig(customSpec);
}
