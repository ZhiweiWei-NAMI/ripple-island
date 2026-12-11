import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type CrabKingClipName =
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

export type CrabKingSocketName =
  | 'ground'
  | 'centerMass'
  | 'chestHit'
  | 'headTop'
  | 'weakPoint'
  | 'clawTipL'
  | 'clawTipR'
  | 'mouthFront'
  | 'soleFrontL'
  | 'soleFrontR'
  | 'soleBackL'
  | 'soleBackR';

export type CrabKingBoneName =
  | 'root_ground'
  | 'body_chassis'
  | 'thorax_core'
  | 'carapace_hinge'
  | 'mouth_plate'
  | 'weak_core'
  | 'shoulder_l'
  | 'elbow_l'
  | 'claw_palm_l'
  | 'claw_dactyl_l'
  | 'shoulder_r'
  | 'elbow_r'
  | 'claw_palm_r'
  | 'claw_dactyl_r'
  | 'leg1_thigh_l'
  | 'leg1_shin_l'
  | 'leg2_thigh_l'
  | 'leg2_shin_l'
  | 'leg3_thigh_l'
  | 'leg3_shin_l'
  | 'leg1_thigh_r'
  | 'leg1_shin_r'
  | 'leg2_thigh_r'
  | 'leg2_shin_r'
  | 'leg3_thigh_r'
  | 'leg3_shin_r';

export interface CrabKingAssetSpec {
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
    chassisRestY: number;
    carapaceHalfWidth: number;
    carapaceHalfDepth: number;
    carapaceDomeHeight: number;
    paperEdgeThickness: number;
    marginalTeethPerSide: number;
    leftClawScale: number;
    rightClawScale: number;
    legSpanHalfWidth: number;
  };
  bones: Array<{
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    CrabKingSocketName,
    {
      bone: CrabKingBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathAmp: number;
      clawSwayRad: number;
      pincerIdleRad: number;
      mouthPulseRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      bobAmp: number;
      rollAmpRad: number;
      legLiftRad: number;
      legSwingRad: number;
      suggestedSidestepMeters: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      liftHeight: number;
      bankTiltRad: number;
      legStepRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      rearBackPitchRad: number;
      chassisLiftY: number;
      clawRaisePitchRad: number;
      clawSpreadYawRad: number;
      pincerOpenRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      slamPhaseEnd: number;
      slamDropY: number;
      slamForwardPitchRad: number;
      clawSlamPitchRad: number;
      pincerSnapRad: number;
    };
    charge2: {
      durationSec: number;
      loop: boolean;
      crouchDropY: number;
      windupYawRad: number;
      clawWideYawRad: number;
      pincerOpenRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack2: {
      durationSec: number;
      loop: boolean;
      firstSlashEnd: number;
      secondSlashEnd: number;
      torsoTwistYawRad: number;
      clawSweepYawRad: number;
      pincerSnapRad: number;
    };
    guardBreak: {
      durationSec: number;
      loop: boolean;
      collapseDropY: number;
      shellOpenPitchRad: number;
      weakCoreLiftY: number;
      clawSplayYawRad: number;
      clawDroopPitchRad: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilPitchRad: number;
      recoilYawRad: number;
      recoilRollRad: number;
      recoilLiftY: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      initialShellOpenRad: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      collapseDropY: number;
      shellAjarPitchRad: number;
      clawFlatYawRad: number;
      legSplayRad: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn or recoil direction sign (+1 left/CCW, -1 right/CW). Never mutates world coordinates. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical chassis arc on local body_chassis bone (default true). */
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

const DEFAULT_SPEC = assetSpecJson as unknown as CrabKingAssetSpec;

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
    metalness: 0.03,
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
  transform?: THREE.Matrix4
): TaggedPart[] {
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

function buildTaperedFacetedLimb(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  r0x: number,
  r0y: number,
  r1x: number,
  r1y: number,
  sides: number,
  colStart: THREE.Color,
  colEnd: THREE.Color
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = Math.max(dir.length(), 1e-4);
  const axis = dir.clone().divideScalar(len);
  const upRef = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const right = new THREE.Vector3().crossVectors(upRef, axis).normalize();
  const up = new THREE.Vector3().crossVectors(axis, right).normalize();

  const rings = [
    { p: p0, rx: r0x, ry: r0y, t: 0 },
    {
      p: p0.clone().lerp(p1, 0.5),
      rx: (r0x + r1x) * 0.56,
      ry: (r0y + r1y) * 0.56,
      t: 0.5
    },
    { p: p1, rx: r1x, ry: r1y, t: 1 }
  ];

  const verts: THREE.Vector3[] = [];
  for (const ring of rings) {
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const v = ring.p
        .clone()
        .addScaledVector(right, Math.cos(a) * ring.rx)
        .addScaledVector(up, Math.sin(a) * ring.ry);
      verts.push(v);
    }
  }
  const capStart = p0.clone().addScaledVector(axis, -Math.min(r0x, r0y) * 0.25);
  const capEnd = p1.clone().addScaledVector(axis, Math.max(r1x, r1y) * 0.35);

  const positions: number[] = [];
  const pushTriV = (va: THREE.Vector3, vb: THREE.Vector3, vc: THREE.Vector3) => {
    positions.push(va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z);
  };

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      const a = verts[r * sides + s];
      const b = verts[r * sides + sn];
      const c = verts[(r + 1) * sides + sn];
      const d = verts[(r + 1) * sides + s];
      pushTriV(a, b, c);
      pushTriV(a, c, d);
    }
  }
  for (let s = 0; s < sides; s++) {
    const sn = (s + 1) % sides;
    pushTriV(capStart, verts[sn], verts[s]);
    const base = (rings.length - 1) * sides;
    pushTriV(capEnd, verts[base + s], verts[base + sn]);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const center = p0.clone().lerp(p1, 0.5);
  ensureOutwardWinding(geom, center);

  paintGeometry(geom, (pos) => {
    const proj = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(pos, p0).dot(axis) / len, 0, 1);
    return colStart.clone().lerp(colEnd, proj);
  });
  return geom;
}

function buildThoraxParts(spec: CrabKingAssetSpec): TaggedPart[] {
  const p = spec.palette;
  const parts: TaggedPart[] = [];

  const colPlastron = new THREE.Color(p.underbellyPlastron);
  const colTan = new THREE.Color(p.carapaceWarmTan);
  const colShade = new THREE.Color(p.carapaceShade);
  const colEye = new THREE.Color(p.eyeObsidian);

  const segs = 12;
  const levels = [
    { y: -0.105, rx: 0.28, rz: 0.22, zOff: -0.01 },
    { y: -0.045, rx: 0.43, rz: 0.30, zOff: 0.01 },
    { y: 0.035, rx: 0.48, rz: 0.33, zOff: 0.015 },
    { y: 0.095, rx: 0.38, rz: 0.27, zOff: -0.01 }
  ];

  const ringVerts: THREE.Vector3[][] = [];
  for (const lv of levels) {
    const ring: THREE.Vector3[] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const hexFlatten = 1.0 + 0.06 * Math.cos(a * 2.0) - 0.04 * Math.cos(a * 4.0);
      ring.push(
        new THREE.Vector3(
          Math.sin(a) * lv.rx * hexFlatten,
          lv.y,
          Math.cos(a) * lv.rz * hexFlatten + lv.zOff
        )
      );
    }
    ringVerts.push(ring);
  }

  const positions: number[] = [];
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  const botCenter = new THREE.Vector3(0, -0.115, -0.01);
  const topCenter = new THREE.Vector3(0, 0.102, -0.01);

  for (let r = 0; r < levels.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      pushTri(ringVerts[r][s], ringVerts[r][sn], ringVerts[r + 1][sn]);
      pushTri(ringVerts[r][s], ringVerts[r + 1][sn], ringVerts[r + 1][s]);
    }
  }
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    pushTri(botCenter, ringVerts[0][sn], ringVerts[0][s]);
    const topR = levels.length - 1;
    pushTri(topCenter, ringVerts[topR][s], ringVerts[topR][sn]);
  }

  const thoraxGeom = new THREE.BufferGeometry();
  thoraxGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ensureOutwardWinding(thoraxGeom, new THREE.Vector3(0, 0, 0));
  paintGeometry(thoraxGeom, (pos) => {
    const h = THREE.MathUtils.clamp((pos.y + 0.11) / 0.21, 0, 1);
    return colShade.clone().lerp(colPlastron, h).lerp(colTan, Math.max(0, h - 0.55));
  });
  parts.push({ geom: thoraxGeom, materialIndex: 0 });

  for (const side of [-1, 1] as const) {
    const eyeGeom = new THREE.IcosahedronGeometry(0.036, 1).toNonIndexed();
    eyeGeom.scale(1.18, 0.92, 0.85);
    const m = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(-0.12, side * 0.28, -side * 0.34, 'YXZ')
    );
    m.setPosition(side * 0.145, 0.072, 0.338);
    eyeGeom.applyMatrix4(m);
    ensureOutwardWinding(eyeGeom, new THREE.Vector3(side * 0.145, 0.072, 0.338));
    paintGeometry(eyeGeom, () => colEye);
    parts.push({ geom: eyeGeom, materialIndex: 0 });

    const socketPts: Array<[number, number]> = [
      [-0.048, -0.012],
      [0.048, -0.022],
      [0.042, 0.010],
      [-0.042, 0.022]
    ];
    const sockMat = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(0.18, side * 0.28, -side * 0.24, 'YXZ')
    );
    sockMat.setPosition(side * 0.146, 0.048, 0.326);
    parts.push(
      ...buildCardstockParts(
        socketPts,
        0.012,
        () => colTan,
        p.paperWhiteEdge,
        sockMat
      )
    );
  }

  const telsonTiers = [
    { wTop: 0.24, wBot: 0.30, h: 0.09, y: 0.04, z: -0.305, pitch: 0.42 },
    { wTop: 0.18, wBot: 0.23, h: 0.085, y: -0.01, z: -0.325, pitch: 0.58 },
    { wTop: 0.11, wBot: 0.16, h: 0.075, y: -0.058, z: -0.315, pitch: 0.78 }
  ];
  for (const tier of telsonTiers) {
    const pts: Array<[number, number]> = [
      [-tier.wBot * 0.5, -tier.h * 0.5],
      [tier.wBot * 0.5, -tier.h * 0.5],
      [tier.wTop * 0.5, tier.h * 0.5],
      [-tier.wTop * 0.5, tier.h * 0.5]
    ];
    const tm = new THREE.Matrix4().makeRotationX(tier.pitch);
    tm.setPosition(0, tier.y, tier.z);
    parts.push(
      ...buildCardstockParts(
        pts,
        spec.proportions.paperEdgeThickness,
        () => colPlastron,
        p.paperWhiteEdge,
        tm
      )
    );
  }

  return parts;
}

function buildMouthPlateParts(spec: CrabKingAssetSpec): TaggedPart[] {
  const p = spec.palette;
  const colFace = new THREE.Color(p.carapaceMidSand);
  const colSeam = new THREE.Color(p.seamCreaseDark);
  const colMax = new THREE.Color(p.clawArmTan);
  const parts: TaggedPart[] = [];

  for (const side of [-1, 1] as const) {
    const platePts: Array<[number, number]> = [
      [side * 0.010, 0.052],
      [side * 0.135, 0.068],
      [side * 0.155, -0.012],
      [side * 0.075, -0.062],
      [side * 0.014, -0.026]
    ];
    const m = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(0.24, side * 0.18, 0, 'YXZ')
    );
    m.setPosition(0, 0, 0.016);
    parts.push(
      ...buildCardstockParts(platePts, 0.012, () => colFace, p.paperWhiteEdge, m)
    );

    const palpPts: Array<[number, number]> = [
      [side * 0.018, -0.032],
      [side * 0.082, -0.052],
      [side * 0.062, -0.086],
      [side * 0.010, -0.068]
    ];
    const pm = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(0.36, side * 0.12, 0, 'YXZ')
    );
    pm.setPosition(0, -0.004, 0.024);
    parts.push(
      ...buildCardstockParts(palpPts, 0.010, () => colMax, p.paperWhiteEdge, pm)
    );
  }

  const seamBackPts: Array<[number, number]> = [
    [-0.095, 0.056],
    [0.095, 0.056],
    [0.075, -0.076],
    [-0.075, -0.076]
  ];
  const sm = new THREE.Matrix4().makeRotationX(0.26);
  sm.setPosition(0, -0.002, 0.004);
  parts.push(...buildCardstockParts(seamBackPts, 0.008, () => colSeam, p.seamCreaseDark, sm));

  return parts;
}

function buildCarapaceParts(spec: CrabKingAssetSpec): TaggedPart[] {
  const p = spec.palette;
  const prop = spec.proportions;
  const parts: TaggedPart[] = [];

  const colLight = new THREE.Color(p.carapaceTopLight);
  const colMid = new THREE.Color(p.carapaceMidSand);
  const colTan = new THREE.Color(p.carapaceWarmTan);
  const colShade = new THREE.Color(p.carapaceShade);
  const colRidge = new THREE.Color(p.dorsalRidgeCream);

  const cZ = 0.285;
  const hw = prop.carapaceHalfWidth;
  const hd = prop.carapaceHalfDepth;

  const segs = 16;
  const evalShellOutline = (yaw: number): { rx: number; rz: number } => {
    const cosZ = Math.cos(yaw);
    const sinX = Math.abs(Math.sin(yaw));
    const lateralBoost = 1.0 + 0.14 * Math.pow(sinX, 1.4);
    const rearTaper = cosZ < 0 ? 1.0 + 0.20 * cosZ : 1.0 + 0.04 * cosZ;
    return {
      rx: hw * lateralBoost * rearTaper,
      rz: hd * (cosZ >= 0 ? 1.04 : 0.92)
    };
  };

  const rings = [
    { s: 1.0, y: 0.015 },
    { s: 0.84, y: prop.carapaceDomeHeight * 0.46 },
    { s: 0.56, y: prop.carapaceDomeHeight * 0.80 },
    { s: 0.24, y: prop.carapaceDomeHeight * 0.98 }
  ];

  const domeVerts: THREE.Vector3[][] = [];
  for (let r = 0; r < rings.length; r++) {
    const ring: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const yaw = (i / segs) * Math.PI * 2;
      const { rx, rz } = evalShellOutline(yaw);
      const facet = 1.0 + 0.022 * Math.cos(yaw * 6.0 + r * 0.7);
      ring.push(
        new THREE.Vector3(
          Math.sin(yaw) * rx * rings[r].s * facet,
          rings[r].y,
          cZ + Math.cos(yaw) * rz * rings[r].s * facet
        )
      );
    }
    domeVerts.push(ring);
  }
  const apex = new THREE.Vector3(0, prop.carapaceDomeHeight * 1.03, cZ - 0.02);
  const underCenter = new THREE.Vector3(0, -0.008, cZ - 0.02);
  const underRim: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const v = domeVerts[0][i];
    underRim.push(new THREE.Vector3(v.x * 0.96, -0.006, cZ + (v.z - cZ) * 0.96));
  }

  const domePos: number[] = [];
  const pushT = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    domePos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < segs; i++) {
      const inx = (i + 1) % segs;
      pushT(domeVerts[r][i], domeVerts[r][inx], domeVerts[r + 1][inx]);
      pushT(domeVerts[r][i], domeVerts[r + 1][inx], domeVerts[r + 1][i]);
    }
  }
  for (let i = 0; i < segs; i++) {
    const inx = (i + 1) % segs;
    const topIdx = rings.length - 1;
    pushT(apex, domeVerts[topIdx][i], domeVerts[topIdx][inx]);
    pushT(domeVerts[0][i], underRim[i], underRim[inx]);
    pushT(domeVerts[0][i], underRim[inx], domeVerts[0][inx]);
    pushT(underCenter, underRim[inx], underRim[i]);
  }

  const domeGeom = new THREE.BufferGeometry();
  domeGeom.setAttribute('position', new THREE.Float32BufferAttribute(domePos, 3));
  ensureOutwardWinding(domeGeom, new THREE.Vector3(0, 0.08, cZ));
  paintGeometry(domeGeom, (pos) => {
    if (pos.y < 0.002) return colShade;
    const h = THREE.MathUtils.clamp(pos.y / prop.carapaceDomeHeight, 0, 1);
    const frontBias = THREE.MathUtils.clamp((pos.z - cZ + hd) / (hd * 2), 0, 1) * 0.15;
    return colTan.clone().lerp(colMid, THREE.MathUtils.clamp(h * 1.25, 0, 1)).lerp(colLight, Math.max(0, h - 0.35 + frontBias));
  });
  parts.push({ geom: domeGeom, materialIndex: 0 });

  const marginPts2D: Array<[number, number]> = [];
  const marginSegs = 20;
  for (let i = 0; i < marginSegs; i++) {
    const yaw = (i / marginSegs) * Math.PI * 2;
    const { rx, rz } = evalShellOutline(yaw);
    marginPts2D.push([Math.sin(yaw) * (rx + 0.012), Math.cos(yaw) * (rz + 0.012)]);
  }
  const marginMat = new THREE.Matrix4().makeRotationX(-Math.PI * 0.5);
  marginMat.setPosition(0, 0.012, cZ);
  parts.push(
    ...buildCardstockParts(
      marginPts2D,
      prop.paperEdgeThickness * 1.05,
      () => colMid,
      p.paperWhiteEdge,
      marginMat
    )
  );

  const toothAngles = [0.36, 0.62, 0.90, 1.18, 1.48];
  for (const side of [-1, 1] as const) {
    toothAngles.forEach((ang, idx) => {
      const yaw = side * ang;
      const { rx, rz } = evalShellOutline(yaw);
      const baseX = Math.sin(yaw) * (rx - 0.005);
      const baseZ = cZ + Math.cos(yaw) * (rz - 0.005);
      const toothLen = 0.155 - idx * 0.009;
      const toothHalfW = 0.058 - idx * 0.003;

      const toothPts: Array<[number, number]> = [
        [-toothHalfW, -0.02],
        [toothHalfW, -0.02],
        [side * 0.014, toothLen]
      ];
      const rot = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(-Math.PI * 0.5 + 0.08, -yaw, 0, 'YXZ')
      );
      rot.setPosition(baseX, 0.020 + idx * 0.004, baseZ);
      parts.push(
        ...buildCardstockParts(
          toothPts,
          prop.paperEdgeThickness,
          (pos) => (pos.distanceTo(new THREE.Vector3(baseX, 0.02, baseZ)) > 0.06 ? colRidge : colLight),
          p.paperWhiteEdge,
          rot
        )
      );
    });
  }

  const browPts: Array<[number, number]> = [
    [-0.25, 0.02],
    [-0.13, -0.048],
    [0.0, -0.018],
    [0.13, -0.048],
    [0.25, 0.02],
    [0.19, 0.085],
    [0.0, 0.065],
    [-0.19, 0.085]
  ];
  const browMat = new THREE.Matrix4().makeRotationX(-Math.PI * 0.5 + 0.34);
  browMat.setPosition(0, 0.046, cZ + hd - 0.015);
  parts.push(
    ...buildCardstockParts(
      browPts,
      prop.paperEdgeThickness * 1.1,
      () => colLight,
      p.paperWhiteEdge,
      browMat
    )
  );

  const dorsalPlates: Array<{
    pts: Array<[number, number]>;
    pos: [number, number, number];
    euler: [number, number, number];
    col: THREE.Color;
  }> = [
    {
      pts: [
        [-0.22, -0.11],
        [0.22, -0.11],
        [0.30, 0.03],
        [0.16, 0.15],
        [-0.16, 0.15],
        [-0.30, 0.03]
      ],
      pos: [0, prop.carapaceDomeHeight * 0.89, cZ + 0.02],
      euler: [-Math.PI * 0.5 + 0.06, 0, 0],
      col: colLight
    },
    {
      pts: [
        [-0.14, -0.08],
        [0.14, -0.08],
        [0.19, 0.03],
        [0.0, 0.11],
        [-0.19, 0.03]
      ],
      pos: [0, prop.carapaceDomeHeight * 1.03, cZ - 0.01],
      euler: [-Math.PI * 0.5 + 0.03, 0, 0],
      col: colRidge
    },
    {
      pts: [
        [-0.18, -0.10],
        [0.15, -0.08],
        [0.18, 0.07],
        [-0.12, 0.12]
      ],
      pos: [-0.27, prop.carapaceDomeHeight * 0.63, cZ + 0.01],
      euler: [-Math.PI * 0.5 + 0.05, 0.18, 0.34],
      col: colMid
    },
    {
      pts: [
        [-0.15, -0.08],
        [0.18, -0.10],
        [0.12, 0.12],
        [-0.18, 0.07]
      ],
      pos: [0.27, prop.carapaceDomeHeight * 0.63, cZ + 0.01],
      euler: [-Math.PI * 0.5 + 0.05, -0.18, -0.34],
      col: colMid
    },
    {
      pts: [
        [-0.24, -0.09],
        [0.24, -0.09],
        [0.18, 0.08],
        [-0.18, 0.08]
      ],
      pos: [0, prop.carapaceDomeHeight * 0.56, cZ - 0.19],
      euler: [-Math.PI * 0.5 - 0.34, 0, 0],
      col: colTan
    }
  ];

  for (const dp of dorsalPlates) {
    const dm = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(dp.euler[0], dp.euler[1], dp.euler[2], 'YXZ')
    );
    dm.setPosition(dp.pos[0], dp.pos[1], dp.pos[2]);
    parts.push(
      ...buildCardstockParts(
        dp.pts,
        prop.paperEdgeThickness,
        () => dp.col,
        p.paperWhiteEdge,
        dm
      )
    );
  }

  for (const offset of [
    { x: -0.11, z: cZ + 0.04, rotZ: 0.25, h: 0.068 },
    { x: 0.0, z: cZ - 0.03, rotZ: 0.0, h: 0.082 },
    { x: 0.11, z: cZ + 0.04, rotZ: -0.25, h: 0.068 }
  ]) {
    const finPts: Array<[number, number]> = [
      [-0.036, 0.0],
      [0.036, 0.0],
      [0.0, offset.h]
    ];
    const fm = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(-0.18, Math.PI * 0.5, offset.rotZ, 'YXZ')
    );
    fm.setPosition(offset.x, prop.carapaceDomeHeight * 0.98, offset.z);
    parts.push(
      ...buildCardstockParts(finPts, prop.paperEdgeThickness * 0.9, () => colRidge, p.paperWhiteEdge, fm)
    );
  }

  return parts;
}

function buildChelipedSegmentParts(
  spec: CrabKingAssetSpec,
  side: -1 | 1,
  scale: number
): {
  shoulder: TaggedPart[];
  elbow: TaggedPart[];
  palm: TaggedPart[];
  dactyl: TaggedPart[];
} {
  const p = spec.palette;
  const colArm = new THREE.Color(p.clawArmTan);
  const colCuff = new THREE.Color(p.clawCuffShade);
  const colPalm = new THREE.Color(p.clawPalmLight);
  const colIvory = new THREE.Color(p.clawBladeIvory);
  const thick = spec.proportions.paperEdgeThickness * scale;

  const shoulderParts: TaggedPart[] = [];
  const merusEnd = new THREE.Vector3(side * 0.185 * scale, -0.014 * scale, 0.16 * scale);
  shoulderParts.push({
    geom: buildTaperedFacetedLimb(
      new THREE.Vector3(0, 0, 0),
      merusEnd,
      0.068 * scale,
      0.056 * scale,
      0.082 * scale,
      0.068 * scale,
      7,
      colCuff,
      colArm
    ),
    materialIndex: 0
  });
  const merusCuffPts: Array<[number, number]> = [
    [-0.085 * scale, -0.04 * scale],
    [0.085 * scale, -0.04 * scale],
    [0.065 * scale, 0.05 * scale],
    [-0.065 * scale, 0.05 * scale]
  ];
  const mcm = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(-0.45, side * 0.65, 0, 'YXZ')
  );
  mcm.setPosition(side * 0.13 * scale, 0.038 * scale, 0.11 * scale);
  shoulderParts.push(
    ...buildCardstockParts(merusCuffPts, thick, () => colPalm, p.paperWhiteEdge, mcm)
  );

  const elbowParts: TaggedPart[] = [];
  const carpusEnd = new THREE.Vector3(side * 0.048 * scale, -0.028 * scale, 0.21 * scale);
  elbowParts.push({
    geom: buildTaperedFacetedLimb(
      new THREE.Vector3(0, 0, 0),
      carpusEnd,
      0.084 * scale,
      0.070 * scale,
      0.105 * scale,
      0.084 * scale,
      8,
      colArm,
      colPalm
    ),
    materialIndex: 0
  });
  const wristShieldPts: Array<[number, number]> = [
    [-0.095 * scale, -0.075 * scale],
    [0.095 * scale, -0.075 * scale],
    [0.115 * scale, 0.035 * scale],
    [0.0, 0.095 * scale],
    [-0.115 * scale, 0.035 * scale]
  ];
  const wsm = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(-Math.PI * 0.5 + 0.35, side * 0.28, -side * 0.42, 'YXZ')
  );
  wsm.setPosition(side * 0.055 * scale, 0.048 * scale, 0.115 * scale);
  elbowParts.push(
    ...buildCardstockParts(wristShieldPts, thick, () => colPalm, p.paperWhiteEdge, wsm)
  );

  const palmParts: TaggedPart[] = [];
  const palmBodyEnd = new THREE.Vector3(-side * 0.025 * scale, -0.01 * scale, 0.165 * scale);
  palmParts.push({
    geom: buildTaperedFacetedLimb(
      new THREE.Vector3(0, 0, -0.015 * scale),
      palmBodyEnd,
      0.106 * scale,
      0.082 * scale,
      0.122 * scale,
      0.078 * scale,
      8,
      colArm,
      colPalm
    ),
    materialIndex: 0
  });

  const dorsalPalmPts: Array<[number, number]> = [
    [-0.085 * scale, -0.02 * scale],
    [0.085 * scale, -0.02 * scale],
    [0.112 * scale, 0.095 * scale],
    [0.045 * scale, 0.185 * scale],
    [-0.065 * scale, 0.165 * scale],
    [-0.105 * scale, 0.075 * scale]
  ];
  const dpm = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(-Math.PI * 0.5 + 0.15, -side * 0.14, -side * 0.18, 'YXZ')
  );
  dpm.setPosition(-side * 0.01 * scale, 0.056 * scale, 0.02 * scale);
  palmParts.push(
    ...buildCardstockParts(dorsalPalmPts, thick * 1.15, () => colPalm, p.paperWhiteEdge, dpm)
  );

  const innerSign = -side;
  const outerSign = side;
  const fixedFingerPts: Array<[number, number]> = [
    [outerSign * 0.095 * scale, 0.095 * scale],
    [outerSign * 0.108 * scale, 0.165 * scale],
    [outerSign * 0.082 * scale, 0.245 * scale],
    [outerSign * 0.018 * scale, 0.308 * scale],
    [innerSign * 0.085 * scale, 0.335 * scale],
    [innerSign * 0.068 * scale, 0.285 * scale],
    [innerSign * 0.032 * scale, 0.272 * scale],
    [innerSign * 0.056 * scale, 0.246 * scale],
    [innerSign * 0.018 * scale, 0.232 * scale],
    [innerSign * 0.046 * scale, 0.205 * scale],
    [innerSign * 0.008 * scale, 0.190 * scale],
    [innerSign * 0.036 * scale, 0.162 * scale],
    [innerSign * 0.002 * scale, 0.145 * scale],
    [innerSign * 0.024 * scale, 0.118 * scale]
  ];
  const ffm = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(Math.PI * 0.5 - 0.10, 0, 0, 'YXZ')
  );
  ffm.setPosition(0, -0.005 * scale, 0);
  palmParts.push(
    ...buildCardstockParts(
      fixedFingerPts,
      0.048 * scale,
      () => colIvory,
      p.paperWhiteEdge,
      ffm
    )
  );

  const dactylParts: TaggedPart[] = [];
  const dactylPts: Array<[number, number]> = [
    [innerSign * 0.045 * scale, -0.012 * scale],
    [innerSign * 0.058 * scale, 0.068 * scale],
    [innerSign * 0.046 * scale, 0.145 * scale],
    [innerSign * 0.022 * scale, 0.212 * scale],
    [outerSign * 0.012 * scale, 0.175 * scale],
    [innerSign * 0.008 * scale, 0.156 * scale],
    [outerSign * 0.024 * scale, 0.132 * scale],
    [innerSign * 0.004 * scale, 0.112 * scale],
    [outerSign * 0.028 * scale, 0.086 * scale],
    [innerSign * 0.002 * scale, 0.066 * scale],
    [outerSign * 0.026 * scale, 0.038 * scale],
    [outerSign * 0.005 * scale, 0.006 * scale]
  ];
  const dm = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(Math.PI * 0.5 - 0.10, 0, 0, 'YXZ')
  );
  dactylParts.push(
    ...buildCardstockParts(
      dactylPts,
      0.040 * scale,
      () => colIvory,
      p.paperWhiteEdge,
      dm
    )
  );

  const dactylCapPts: Array<[number, number]> = [
    [innerSign * 0.042 * scale, -0.01 * scale],
    [innerSign * 0.052 * scale, 0.08 * scale],
    [innerSign * 0.024 * scale, 0.155 * scale],
    [0, 0.095 * scale],
    [0, -0.005 * scale]
  ];
  const dcm = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(Math.PI * 0.5 - 0.10, 0, 0, 'YXZ')
  );
  dcm.setPosition(0, 0.024 * scale, 0);
  dactylParts.push(
    ...buildCardstockParts(dactylCapPts, thick * 0.9, () => colPalm, p.paperWhiteEdge, dcm)
  );

  return {
    shoulder: shoulderParts,
    elbow: elbowParts,
    palm: palmParts,
    dactyl: dactylParts
  };
}

function buildWalkingLegParts(
  spec: CrabKingAssetSpec,
  side: -1 | 1,
  shinOffset: [number, number, number],
  tipOffset: [number, number, number]
): { thigh: TaggedPart[]; shin: TaggedPart[] } {
  const p = spec.palette;
  const colUpper = new THREE.Color(p.legUpperTan);
  const colLower = new THREE.Color(p.legLowerShade);
  const colTip = new THREE.Color(p.legTipIvory);
  const thick = spec.proportions.paperEdgeThickness * 0.85;

  const thighEnd = new THREE.Vector3(shinOffset[0], shinOffset[1], shinOffset[2]);
  const thighParts: TaggedPart[] = [
    {
      geom: buildTaperedFacetedLimb(
        new THREE.Vector3(0, 0, 0),
        thighEnd,
        0.042,
        0.034,
        0.036,
        0.030,
        6,
        colLower,
        colUpper
      ),
      materialIndex: 0
    }
  ];

  const crestPts: Array<[number, number]> = [
    [-0.08, -0.015],
    [0.08, -0.015],
    [0.06, 0.026],
    [-0.06, 0.026]
  ];
  const cm = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(0, Math.atan2(shinOffset[2], Math.abs(shinOffset[0])) * -side, side * 0.12, 'YXZ')
  );
  cm.setPosition(shinOffset[0] * 0.52, shinOffset[1] * 0.5 + 0.022, shinOffset[2] * 0.52);
  thighParts.push(
    ...buildCardstockParts(crestPts, thick, () => colUpper, p.paperWhiteEdge, cm)
  );

  const shinEnd = new THREE.Vector3(tipOffset[0], tipOffset[1], tipOffset[2]);
  const shinParts: TaggedPart[] = [
    {
      geom: buildTaperedFacetedLimb(
        new THREE.Vector3(0, 0, 0),
        shinEnd,
        0.034,
        0.028,
        0.010,
        0.010,
        6,
        colUpper,
        colTip
      ),
      materialIndex: 0
    }
  ];

  return { thigh: thighParts, shin: shinParts };
}

function buildWeakCoreGeometry(spec: CrabKingAssetSpec): THREE.BufferGeometry {
  const colAmber = new THREE.Color(spec.palette.weakCoreAmber);
  const colNacre = new THREE.Color(spec.palette.weakCoreNacre);

  const core = new THREE.IcosahedronGeometry(0.125, 1).toNonIndexed();
  core.scale(1.35, 0.88, 1.15);
  ensureOutwardWinding(core, new THREE.Vector3(0, 0, 0));
  paintGeometry(core, (pos) => {
    const t = THREE.MathUtils.clamp((pos.y + 0.11) / 0.22, 0, 1);
    return colAmber.clone().lerp(colNacre, Math.pow(t, 0.8));
  });
  return core;
}

export class CrabKingRig {
  public readonly spec: CrabKingAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<CrabKingBoneName, THREE.Bone>;
  public readonly sockets: Record<CrabKingSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly weakCoreMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<CrabKingBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private activeClip: CrabKingClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: Partial<CrabKingAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as CrabKingAssetSpec)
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
      roughness: 0.89
    });
    this.surfaceMaterial.name = 'crab_king_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.92,
      emissiveHex: this.spec.palette.paperWhiteEdge,
      emissiveIntensity: 0.22
    });
    this.cutEdgeMaterial.name = 'crab_king_paper_cut_edge';

    this.weakCoreMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.45,
      emissiveHex: this.spec.palette.weakCoreAmber,
      emissiveIntensity: 0.52
    });
    this.weakCoreMaterial.name = 'crab_king_weak_core';

    const boneMap = {} as Record<CrabKingBoneName, THREE.Bone>;
    const restMap = {} as Record<CrabKingBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as CrabKingBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as CrabKingBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<CrabKingSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as CrabKingSocketName;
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
    this.attachBoneBatch(this.bones.thorax_core, 'part_thorax_core', buildThoraxParts(this.spec));
    this.attachBoneBatch(this.bones.mouth_plate, 'part_mouth_plate', buildMouthPlateParts(this.spec));
    this.attachBoneBatch(this.bones.carapace_hinge, 'part_carapace_shell', buildCarapaceParts(this.spec));

    const coreMesh = new THREE.Mesh(
      this.trackGeometry(buildWeakCoreGeometry(this.spec)),
      this.weakCoreMaterial
    );
    coreMesh.name = 'part_weak_core';
    coreMesh.castShadow = false;
    this.bones.weak_core.add(coreMesh);

    const clawL = buildChelipedSegmentParts(this.spec, -1, this.spec.proportions.leftClawScale);
    this.attachBoneBatch(this.bones.shoulder_l, 'part_shoulder_l', clawL.shoulder);
    this.attachBoneBatch(this.bones.elbow_l, 'part_elbow_l', clawL.elbow);
    this.attachBoneBatch(this.bones.claw_palm_l, 'part_claw_palm_l', clawL.palm);
    this.attachBoneBatch(this.bones.claw_dactyl_l, 'part_claw_dactyl_l', clawL.dactyl);

    const clawR = buildChelipedSegmentParts(this.spec, 1, this.spec.proportions.rightClawScale);
    this.attachBoneBatch(this.bones.shoulder_r, 'part_shoulder_r', clawR.shoulder);
    this.attachBoneBatch(this.bones.elbow_r, 'part_elbow_r', clawR.elbow);
    this.attachBoneBatch(this.bones.claw_palm_r, 'part_claw_palm_r', clawR.palm);
    this.attachBoneBatch(this.bones.claw_dactyl_r, 'part_claw_dactyl_r', clawR.dactyl);

    const legSpecs: Array<{
      thighL: CrabKingBoneName;
      shinL: CrabKingBoneName;
      thighR: CrabKingBoneName;
      shinR: CrabKingBoneName;
      tipX: number;
      tipZ: number;
      idx: number;
    }> = [
      {
        thighL: 'leg1_thigh_l',
        shinL: 'leg1_shin_l',
        thighR: 'leg1_thigh_r',
        shinR: 'leg1_shin_r',
        tipX: 0.11,
        tipZ: 0.04,
        idx: 1
      },
      {
        thighL: 'leg2_thigh_l',
        shinL: 'leg2_shin_l',
        thighR: 'leg2_thigh_r',
        shinR: 'leg2_shin_r',
        tipX: 0.115,
        tipZ: -0.005,
        idx: 2
      },
      {
        thighL: 'leg3_thigh_l',
        shinL: 'leg3_shin_l',
        thighR: 'leg3_thigh_r',
        shinR: 'leg3_shin_r',
        tipX: 0.10,
        tipZ: -0.04,
        idx: 3
      }
    ];

    for (const ls of legSpecs) {
      const shinPosL = this.restBonePositions[ls.shinL];
      const legL = buildWalkingLegParts(
        this.spec,
        -1,
        [shinPosL.x, shinPosL.y, shinPosL.z],
        [-ls.tipX, -0.215, ls.tipZ]
      );
      this.attachBoneBatch(this.bones[ls.thighL], `part_leg${ls.idx}_thigh_l`, legL.thigh);
      this.attachBoneBatch(this.bones[ls.shinL], `part_leg${ls.idx}_shin_l`, legL.shin);

      const shinPosR = this.restBonePositions[ls.shinR];
      const legR = buildWalkingLegParts(
        this.spec,
        1,
        [shinPosR.x, shinPosR.y, shinPosR.z],
        [ls.tipX, -0.215, ls.tipZ]
      );
      this.attachBoneBatch(this.bones[ls.thighR], `part_leg${ls.idx}_thigh_r`, legR.thigh);
      this.attachBoneBatch(this.bones[ls.shinR], `part_leg${ls.idx}_shin_r`, legR.shin);
    }
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[CrabKingBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  private compensatePlantedLegsForChassisDelta(deltaY: number): void {
    if (Math.abs(deltaY) < 1e-4) return;
    const compRoll = THREE.MathUtils.clamp(-deltaY / 0.29, -0.52, 0.42);
    const b = this.bones;
    b.leg1_thigh_l.rotation.z -= compRoll;
    b.leg2_thigh_l.rotation.z -= compRoll;
    b.leg3_thigh_l.rotation.z -= compRoll;
    b.leg1_thigh_r.rotation.z += compRoll;
    b.leg2_thigh_r.rotation.z += compRoll;
    b.leg3_thigh_r.rotation.z += compRoll;

    b.leg1_shin_l.rotation.z += compRoll * 0.42;
    b.leg2_shin_l.rotation.z += compRoll * 0.42;
    b.leg3_shin_l.rotation.z += compRoll * 0.42;
    b.leg1_shin_r.rotation.z -= compRoll * 0.42;
    b.leg2_shin_r.rotation.z -= compRoll * 0.42;
    b.leg3_shin_r.rotation.z -= compRoll * 0.42;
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

  public getActiveClip(): CrabKingClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: CrabKingClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: CrabKingClipName, options?: PlayClipOptions): void {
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

  public sampleClip(clip: CrabKingClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const sign = options?.turnSign ?? this.turnSign;
    const useArc = options?.applyVerticalArc ?? this.applyVerticalArc;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const breath = Math.sin(phase) * cfg.breathAmp;

        b.body_chassis.position.y = rest.body_chassis.y + breath * 0.45;
        this.compensatePlantedLegsForChassisDelta(breath * 0.45);

        b.carapace_hinge.rotation.x = -Math.max(0, Math.sin(phase - 0.3)) * 0.035;
        b.mouth_plate.rotation.x = Math.sin(phase * 2) * cfg.mouthPulseRad;

        b.shoulder_l.rotation.y = 0.14 + Math.sin(phase - 0.4) * cfg.clawSwayRad;
        b.shoulder_r.rotation.y = -0.14 - Math.sin(phase - 0.7) * cfg.clawSwayRad;
        b.elbow_l.rotation.y = 0.24;
        b.elbow_r.rotation.y = -0.24;
        b.claw_palm_l.rotation.z = -0.22;
        b.claw_palm_r.rotation.z = 0.22;
        b.claw_dactyl_l.rotation.y = -(0.28 + Math.max(0, Math.sin(phase)) * cfg.pincerIdleRad);
        b.claw_dactyl_r.rotation.y = 0.30 + Math.max(0, Math.cos(phase)) * cfg.pincerIdleRad;
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const bob = Math.sin(phase * 2) * cfg.bobAmp;

        b.body_chassis.position.y = rest.body_chassis.y + bob;
        b.thorax_core.rotation.z = Math.sin(phase) * cfg.rollAmpRad * sign;
        this.compensatePlantedLegsForChassisDelta(bob);

        const tripodA = Math.sin(phase);
        const tripodB = Math.sin(phase + Math.PI);
        const liftA = Math.max(0, tripodA) * cfg.legLiftRad;
        const liftB = Math.max(0, tripodB) * cfg.legLiftRad;

        b.leg1_thigh_l.rotation.z -= liftA;
        b.leg1_thigh_l.rotation.y = Math.cos(phase) * cfg.legSwingRad;
        b.leg2_thigh_r.rotation.z += liftA;
        b.leg2_thigh_r.rotation.y = -Math.cos(phase) * cfg.legSwingRad;
        b.leg3_thigh_l.rotation.z -= liftA;
        b.leg3_thigh_l.rotation.y = Math.cos(phase) * cfg.legSwingRad;

        b.leg1_thigh_r.rotation.z += liftB;
        b.leg1_thigh_r.rotation.y = -Math.cos(phase + Math.PI) * cfg.legSwingRad;
        b.leg2_thigh_l.rotation.z -= liftB;
        b.leg2_thigh_l.rotation.y = Math.cos(phase + Math.PI) * cfg.legSwingRad;
        b.leg3_thigh_r.rotation.z += liftB;
        b.leg3_thigh_r.rotation.y = -Math.cos(phase + Math.PI) * cfg.legSwingRad;

        b.shoulder_l.rotation.y = 0.18 + Math.sin(phase) * 0.08;
        b.shoulder_r.rotation.y = -0.18 + Math.sin(phase) * 0.08;
        b.elbow_l.rotation.y = 0.26;
        b.elbow_r.rotation.y = -0.26;
        b.claw_dactyl_l.rotation.y = -0.24;
        b.claw_dactyl_r.rotation.y = 0.24;
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const lift = useArc ? arc * cfg.liftHeight : 0;

        b.body_chassis.position.y = rest.body_chassis.y + lift;
        b.thorax_core.rotation.z = -sign * arc * cfg.bankTiltRad;
        b.thorax_core.rotation.y = sign * Math.sin(u * Math.PI) * 0.14;
        this.compensatePlantedLegsForChassisDelta(lift);

        const stepWave = Math.sin(u * Math.PI * 2) * cfg.legStepRad;
        b.leg1_thigh_l.rotation.z -= Math.max(0, stepWave);
        b.leg3_thigh_l.rotation.z -= Math.max(0, stepWave);
        b.leg2_thigh_r.rotation.z += Math.max(0, stepWave);
        b.leg1_thigh_r.rotation.z += Math.max(0, -stepWave);
        b.leg3_thigh_r.rotation.z += Math.max(0, -stepWave);
        b.leg2_thigh_l.rotation.z -= Math.max(0, -stepWave);

        b.shoulder_l.rotation.y = 0.16 + sign * arc * 0.18;
        b.shoulder_r.rotation.y = -0.16 + sign * arc * 0.18;
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.4);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        const liftY = cfg.chassisLiftY * ease;
        b.body_chassis.position.set(tremor, rest.body_chassis.y + liftY, -0.025 * ease);
        b.thorax_core.rotation.x = cfg.rearBackPitchRad * ease;
        this.compensatePlantedLegsForChassisDelta(liftY);

        b.shoulder_l.rotation.set(
          cfg.clawRaisePitchRad * ease,
          -cfg.clawSpreadYawRad * ease,
          0.26 * ease
        );
        b.shoulder_r.rotation.set(
          cfg.clawRaisePitchRad * ease,
          cfg.clawSpreadYawRad * ease,
          -0.26 * ease
        );
        b.elbow_l.rotation.x = -0.28 * ease;
        b.elbow_r.rotation.x = -0.28 * ease;
        b.claw_palm_l.rotation.x = -0.18 * ease;
        b.claw_palm_r.rotation.x = -0.18 * ease;

        b.claw_dactyl_l.rotation.y = -cfg.pincerOpenRad * ease;
        b.claw_dactyl_r.rotation.y = cfg.pincerOpenRad * ease;
        b.mouth_plate.rotation.x = 0.18 * ease;
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < cfg.slamPhaseEnd) {
          const su = u / cfg.slamPhaseEnd;
          const slam = Math.pow(su, 1.8);
          const dropY = THREE.MathUtils.lerp(0.055, cfg.slamDropY, slam);
          b.body_chassis.position.y = rest.body_chassis.y + dropY;
          b.thorax_core.rotation.x = THREE.MathUtils.lerp(-0.22, cfg.slamForwardPitchRad, slam);
          this.compensatePlantedLegsForChassisDelta(dropY);

          b.shoulder_l.rotation.set(
            THREE.MathUtils.lerp(-0.76, cfg.clawSlamPitchRad, slam),
            THREE.MathUtils.lerp(-0.40, 0.24, slam),
            THREE.MathUtils.lerp(0.26, -0.12, slam)
          );
          b.shoulder_r.rotation.set(
            THREE.MathUtils.lerp(-0.76, cfg.clawSlamPitchRad, slam),
            THREE.MathUtils.lerp(0.40, -0.24, slam),
            THREE.MathUtils.lerp(-0.26, 0.12, slam)
          );
          b.claw_dactyl_l.rotation.y = THREE.MathUtils.lerp(-0.56, -cfg.pincerSnapRad, slam);
          b.claw_dactyl_r.rotation.y = THREE.MathUtils.lerp(0.56, cfg.pincerSnapRad, slam);
        } else {
          const ru = (u - cfg.slamPhaseEnd) / (1 - cfg.slamPhaseEnd);
          const hold = 1 - Math.pow(ru, 2.0);
          const dropY = cfg.slamDropY * hold;
          b.body_chassis.position.y = rest.body_chassis.y + dropY;
          b.thorax_core.rotation.x = cfg.slamForwardPitchRad * hold;
          this.compensatePlantedLegsForChassisDelta(dropY);

          b.shoulder_l.rotation.set(cfg.clawSlamPitchRad * hold, 0.24 * hold, -0.12 * hold);
          b.shoulder_r.rotation.set(cfg.clawSlamPitchRad * hold, -0.24 * hold, 0.12 * hold);
          b.claw_dactyl_l.rotation.y = -0.12;
          b.claw_dactyl_r.rotation.y = 0.12;
        }
        break;
      }

      case 'charge2': {
        const cfg = this.spec.clips.charge2;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.2);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        const dropY = cfg.crouchDropY * ease;
        b.body_chassis.position.set(tremor, rest.body_chassis.y + dropY, 0);
        b.thorax_core.rotation.y = cfg.windupYawRad * sign * ease;
        this.compensatePlantedLegsForChassisDelta(dropY);

        b.shoulder_l.rotation.set(-0.14 * ease, -cfg.clawWideYawRad * ease, 0.16 * ease);
        b.shoulder_r.rotation.set(-0.18 * ease, cfg.clawWideYawRad * ease, -0.16 * ease);
        b.elbow_l.rotation.y = -0.15 * ease;
        b.elbow_r.rotation.y = 0.15 * ease;
        b.claw_dactyl_l.rotation.y = -cfg.pincerOpenRad * ease;
        b.claw_dactyl_r.rotation.y = cfg.pincerOpenRad * ease;
        break;
      }

      case 'attack2': {
        const cfg = this.spec.clips.attack2;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < cfg.firstSlashEnd) {
          const s1 = Math.sin((u / cfg.firstSlashEnd) * Math.PI * 0.5);
          b.thorax_core.rotation.y = THREE.MathUtils.lerp(-0.28, cfg.torsoTwistYawRad, s1) * sign;
          b.shoulder_r.rotation.y = THREE.MathUtils.lerp(0.62, -cfg.clawSweepYawRad, s1);
          b.elbow_r.rotation.y = THREE.MathUtils.lerp(0.15, -0.45, s1);
          b.claw_dactyl_r.rotation.y = THREE.MathUtils.lerp(0.62, cfg.pincerSnapRad, s1);

          b.shoulder_l.rotation.y = -0.64;
          b.claw_dactyl_l.rotation.y = -0.62;
        } else if (u < cfg.secondSlashEnd) {
          const s2 = Math.sin(((u - cfg.firstSlashEnd) / (cfg.secondSlashEnd - cfg.firstSlashEnd)) * Math.PI * 0.5);
          b.thorax_core.rotation.y = THREE.MathUtils.lerp(cfg.torsoTwistYawRad, -cfg.torsoTwistYawRad, s2) * sign;
          b.shoulder_l.rotation.y = THREE.MathUtils.lerp(-0.64, cfg.clawSweepYawRad, s2);
          b.elbow_l.rotation.y = THREE.MathUtils.lerp(-0.15, 0.45, s2);
          b.claw_dactyl_l.rotation.y = THREE.MathUtils.lerp(-0.62, -cfg.pincerSnapRad, s2);

          b.shoulder_r.rotation.y = THREE.MathUtils.lerp(-cfg.clawSweepYawRad, 0.25, s2);
          b.claw_dactyl_r.rotation.y = 0.16;
        } else {
          const rec = (u - cfg.secondSlashEnd) / (1 - cfg.secondSlashEnd);
          const damp = 1 - rec;
          b.thorax_core.rotation.y = -cfg.torsoTwistYawRad * sign * damp;
          b.shoulder_l.rotation.y = cfg.clawSweepYawRad * damp;
          b.shoulder_r.rotation.y = 0.25 * damp;
        }
        break;
      }

      case 'guardBreak': {
        const cfg = this.spec.clips.guardBreak;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const openEase = u < 0.28 ? 1 - Math.pow(1 - u / 0.28, 2.5) : 1.0;
        const pulse = Math.sin(timeSec * 9.0) * 0.06 * openEase;

        const dropY = cfg.collapseDropY * openEase;
        b.body_chassis.position.y = rest.body_chassis.y + dropY;
        this.compensatePlantedLegsForChassisDelta(dropY);

        b.carapace_hinge.rotation.x = cfg.shellOpenPitchRad * openEase + pulse * 0.35;

        b.weak_core.position.y = rest.weak_core.y + cfg.weakCoreLiftY * openEase;
        b.weak_core.scale.setScalar(1.0 + 0.12 * openEase + pulse);

        b.shoulder_l.rotation.set(cfg.clawDroopPitchRad * openEase, -cfg.clawSplayYawRad * openEase, -0.14 * openEase);
        b.shoulder_r.rotation.set(cfg.clawDroopPitchRad * openEase, cfg.clawSplayYawRad * openEase, 0.14 * openEase);
        b.claw_dactyl_l.rotation.y = -0.38 * openEase;
        b.claw_dactyl_r.rotation.y = 0.38 * openEase;
        b.mouth_plate.rotation.x = 0.24 * openEase;
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const imp = Math.sin(Math.pow(u, 0.65) * Math.PI);

        const liftY = useArc ? cfg.recoilLiftY * imp : 0;
        b.body_chassis.position.y = rest.body_chassis.y + liftY;
        b.thorax_core.rotation.set(
          cfg.recoilPitchRad * imp,
          cfg.recoilYawRad * sign * imp,
          cfg.recoilRollRad * sign * imp
        );
        this.compensatePlantedLegsForChassisDelta(liftY);

        b.carapace_hinge.rotation.x = -0.16 * imp;
        b.shoulder_l.rotation.set(-0.32 * imp, -0.28 * imp, 0.15 * imp);
        b.shoulder_r.rotation.set(-0.32 * imp, 0.28 * imp, -0.15 * imp);
        b.claw_dactyl_l.rotation.y = -0.34 * imp;
        b.claw_dactyl_r.rotation.y = 0.34 * imp;
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec);

        const dropY = -0.024 * spring;
        b.body_chassis.position.y = rest.body_chassis.y + dropY;
        this.compensatePlantedLegsForChassisDelta(dropY);

        b.carapace_hinge.rotation.x = Math.min(0, cfg.initialShellOpenRad * Math.max(0, spring));
        b.weak_core.position.y = rest.weak_core.y + Math.max(0, spring) * 0.04;
        b.shoulder_l.rotation.y = 0.14 - spring * 0.22;
        b.shoulder_r.rotation.y = -0.14 + spring * 0.22;
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.5);

        const dropY = cfg.collapseDropY * ease;
        b.body_chassis.position.y = rest.body_chassis.y + dropY;
        b.thorax_core.rotation.x = 0.05 * ease;
        b.thorax_core.rotation.z = 0.04 * sign * ease;
        this.compensatePlantedLegsForChassisDelta(dropY);

        b.carapace_hinge.rotation.x = cfg.shellAjarPitchRad * ease;
        b.weak_core.scale.setScalar(1 - 0.35 * ease);

        b.shoulder_l.rotation.set(0.14 * ease, -cfg.clawFlatYawRad * ease, -0.14 * ease);
        b.shoulder_r.rotation.set(0.14 * ease, cfg.clawFlatYawRad * ease, 0.14 * ease);
        b.claw_dactyl_l.rotation.y = -0.28 * ease;
        b.claw_dactyl_r.rotation.y = 0.28 * ease;

        b.leg1_thigh_l.rotation.z -= cfg.legSplayRad * ease * 0.35;
        b.leg2_thigh_l.rotation.z -= cfg.legSplayRad * ease * 0.35;
        b.leg3_thigh_l.rotation.z -= cfg.legSplayRad * ease * 0.35;
        b.leg1_thigh_r.rotation.z += cfg.legSplayRad * ease * 0.35;
        b.leg2_thigh_r.rotation.z += cfg.legSplayRad * ease * 0.35;
        b.leg3_thigh_r.rotation.z += cfg.legSplayRad * ease * 0.35;
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: CrabKingSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
    this.weakCoreMaterial.dispose();
  }
}

export function createCrabKingRig(customSpec?: Partial<CrabKingAssetSpec>): CrabKingRig {
  return new CrabKingRig(customSpec);
}
