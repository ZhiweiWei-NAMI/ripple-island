import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type PaperFogGateState = 'dense-blocking' | 'wind-parting' | 'dispersed-open';

export type PaperFogGateBoneName =
  | 'root_ground'
  | 'threshold_base'
  | 'pillar_l'
  | 'moss_cap_l'
  | 'pillar_r'
  | 'moss_cap_r'
  | 'fog_l1_root'
  | 'fog_l1_tip'
  | 'fog_l2_root'
  | 'fog_l2_tip'
  | 'fog_l3_root'
  | 'fog_l3_tip'
  | 'fog_l4_root'
  | 'fog_l4_tip'
  | 'fog_l5_root'
  | 'fog_l5_tip'
  | 'fog_r1_root'
  | 'fog_r1_tip'
  | 'fog_r2_root'
  | 'fog_r2_tip'
  | 'fog_r3_root'
  | 'fog_r3_tip'
  | 'fog_r4_root'
  | 'fog_r4_tip'
  | 'fog_r5_root'
  | 'fog_r5_tip';

export type PaperFogGateSocketName =
  | 'ground'
  | 'corridorCenter'
  | 'pillarTopL'
  | 'pillarTopR'
  | 'windSealL'
  | 'windSealR'
  | 'fogCenterCrest';

export interface SurfaceFeedbackState {
  telegraph?: number;
  hitFlash?: number;
}

export interface PropBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
  drawCalls: number;
}

export interface FootColliderBox {
  id: string;
  shape: 'box';
  center: [number, number, number];
  size: [number, number, number];
  min: [number, number, number];
  max: [number, number, number];
  blocking: boolean;
}

export interface WalkableCorridorSpec {
  axis: 'z';
  center: [number, number, number];
  clearWidth: number;
  length: number;
  clearHeight: number;
  min: [number, number, number];
  max: [number, number, number];
  passable: boolean;
}

export interface PaperFogGateNavigationProxy {
  state: PaperFogGateState;
  passable: boolean;
  footColliders: FootColliderBox[];
  walkableCorridor: WalkableCorridorSpec;
}

export interface PaperFogGateAssetSpec {
  schema: string;
  id: string;
  code: string;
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
    clearCorridorWidth: number;
    pillarCenterOffsetX: number;
    pillarTotalHeight: number;
    sideButtressWorldX: number;
    sideButtressWorldZ: number;
    ribbonRootLength: number;
    ribbonTipLength: number;
    ribbonThickness: number;
    paperEdgeThickness: number;
  };
  navigation: {
    corridorClearWidth: number;
    corridorLength: number;
    corridorClearHeight: number;
    pillarColliderLeft: { id: string; center: [number, number, number]; size: [number, number, number] };
    pillarColliderRight: { id: string; center: [number, number, number]; size: [number, number, number] };
    fogBarrierCollider: { id: string; center: [number, number, number]; size: [number, number, number] };
  };
  bones: Array<{
    name: PaperFogGateBoneName;
    parent: PaperFogGateBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    PaperFogGateSocketName,
    {
      bone: PaperFogGateBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  states: {
    'dense-blocking': {
      progress: number;
      passable: boolean;
      waveYawAmpRad: number;
      waveRollAmpRad: number;
      waveHz: number;
      emissiveIntensity: number;
    };
    'wind-parting': {
      progress: number;
      passable: boolean;
      waveYawAmpRad: number;
      waveRollAmpRad: number;
      waveHz: number;
      emissiveIntensity: number;
    };
    'dispersed-open': {
      progress: number;
      passable: boolean;
      rootCurlYawRad: number;
      tipCurlYawRad: number;
      scrollTightenScaleX: number;
      tipTightenScaleX: number;
      waveYawAmpRad: number;
      waveRollAmpRad: number;
      waveHz: number;
      emissiveIntensity: number;
    };
  };
}

const DEFAULT_SPEC = assetSpecJson as unknown as PaperFogGateAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

interface TaggedPart {
  geom: THREE.BufferGeometry;
  materialIndex: 0 | 1 | 2;
}

interface FogRibbonRigEntry {
  layerIndex: number;
  side: -1 | 1;
  curlSignZ: -1 | 1;
  phaseOffset: number;
  rootBone: THREE.Bone;
  tipBone: THREE.Bone;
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
    metalness: 0.02,
    side: THREE.FrontSide,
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
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.6;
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

function ensureCCW2D(pts: Array<[number, number]>): Array<[number, number]> {
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    area2 += x0 * y1 - x1 * y0;
  }
  return area2 >= 0 ? pts : [...pts].reverse();
}

function ensureOutwardWinding(
  nonIndexedGeom: THREE.BufferGeometry,
  center: THREE.Vector3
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
  const ccwPts = ensureCCW2D(outlinePts);
  const shape = new THREE.Shape();
  ccwPts.forEach(([x, y], idx) => {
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

  const detSign = transform && transform.determinant() < 0 ? -1 : 1;
  const posAttr = extruded.getAttribute('position');
  const idxAttr = extruded.getIndex();
  const capPositions: number[] = [];
  const edgePositions: number[] = [];

  const pushTri = (target: number[], i0: number, i1: number, i2: number) => {
    const p0 = new THREE.Vector3().fromBufferAttribute(posAttr, i0);
    const p1 = new THREE.Vector3().fromBufferAttribute(posAttr, detSign < 0 ? i2 : i1);
    const p2 = new THREE.Vector3().fromBufferAttribute(posAttr, detSign < 0 ? i1 : i2);
    const area2 = new THREE.Vector3()
      .subVectors(p1, p0)
      .cross(new THREE.Vector3().subVectors(p2, p0))
      .lengthSq();
    if (area2 < 1e-11) return;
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

interface PrismRingSpec {
  y: number;
  rx: number;
  rz: number;
  twist?: number;
  ox?: number;
  oz?: number;
}

function buildClosedFacetedPrism(
  sides: number,
  rings: PrismRingSpec[],
  colorFn: (pos: THREE.Vector3) => THREE.Color
): THREE.BufferGeometry {
  const ringVerts: THREE.Vector3[][] = [];
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let vCount = 0;

  for (const r of rings) {
    const row: THREE.Vector3[] = [];
    const tw = r.twist ?? 0;
    const ox = r.ox ?? 0;
    const oz = r.oz ?? 0;
    for (let s = 0; s < sides; s++) {
      const a = tw + (s / sides) * Math.PI * 2;
      const v = new THREE.Vector3(ox + Math.cos(a) * r.rx, r.y, oz + Math.sin(a) * r.rz);
      row.push(v);
      sumX += v.x;
      sumY += v.y;
      sumZ += v.z;
      vCount++;
    }
    ringVerts.push(row);
  }

  const positions: number[] = [];
  const pushTriOut = (va: THREE.Vector3, vb: THREE.Vector3, vc: THREE.Vector3, refCenter: THREE.Vector3) => {
    const ab = new THREE.Vector3().subVectors(vb, va);
    const ac = new THREE.Vector3().subVectors(vc, va);
    const cross = new THREE.Vector3().crossVectors(ab, ac);
    if (cross.lengthSq() < 1e-11) return;
    const mid = new THREE.Vector3().addVectors(va, vb).add(vc).multiplyScalar(1 / 3).sub(refCenter);
    if (cross.dot(mid) >= 0) {
      positions.push(va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z);
    } else {
      positions.push(va.x, va.y, va.z, vc.x, vc.y, vc.z, vb.x, vb.y, vb.z);
    }
  };

  const centroid = new THREE.Vector3(sumX / vCount, sumY / vCount, sumZ / vCount);

  for (let ri = 0; ri < ringVerts.length - 1; ri++) {
    const low = ringVerts[ri];
    const high = ringVerts[ri + 1];
    const bandCenter = new THREE.Vector3(
      ((rings[ri].ox ?? 0) + (rings[ri + 1].ox ?? 0)) * 0.5,
      (rings[ri].y + rings[ri + 1].y) * 0.5,
      ((rings[ri].oz ?? 0) + (rings[ri + 1].oz ?? 0)) * 0.5
    );
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      pushTriOut(low[s], low[sn], high[sn], bandCenter);
      pushTriOut(low[s], high[sn], high[s], bandCenter);
    }
  }

  const bot = ringVerts[0];
  const botRef = new THREE.Vector3(rings[0].ox ?? 0, rings[0].y + 0.05, rings[0].oz ?? 0);
  for (let s = 1; s < sides - 1; s++) {
    pushTriOut(bot[0], bot[s + 1], bot[s], botRef);
  }

  const topIdx = ringVerts.length - 1;
  const top = ringVerts[topIdx];
  const topRef = new THREE.Vector3(rings[topIdx].ox ?? 0, rings[topIdx].y - 0.05, rings[topIdx].oz ?? 0);
  for (let s = 1; s < sides - 1; s++) {
    pushTriOut(top[0], top[s], top[s + 1], topRef);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ensureOutwardWinding(geom, centroid);
  paintGeometry(geom, colorFn);
  return geom;
}

function buildThresholdParts(spec: PaperFogGateAssetSpec): TaggedPart[] {
  const colStone = new THREE.Color(spec.palette.thresholdStone);
  const colShade = new THREE.Color(spec.palette.pillarSlateLight).lerp(colStone, 0.72);
  const parts: TaggedPart[] = [];

  const slabs: Array<{ x: number; z: number; rx: number; rz: number; yaw: number }> = [
    { x: -0.56, z: 0.14, rx: 0.30, rz: 0.21, yaw: 0.16 },
    { x: 0.02, z: -0.18, rx: 0.34, rz: 0.22, yaw: -0.11 },
    { x: 0.58, z: 0.11, rx: 0.29, rz: 0.20, yaw: 0.24 }
  ];

  for (const s of slabs) {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const radMod = i % 2 === 0 ? 1.0 : 0.88;
      pts.push([Math.cos(a) * s.rx * radMod, Math.sin(a) * s.rz * radMod]);
    }
    const m = new THREE.Matrix4()
      .makeTranslation(s.x, 0.016, s.z)
      .multiply(new THREE.Matrix4().makeRotationY(s.yaw))
      .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
    parts.push(
      ...buildCardstockParts(
        pts,
        0.032,
        (pos) => (pos.y > 0.02 ? colStone : colShade),
        spec.palette.cutPaperWhite,
        m
      )
    );
  }
  return parts;
}

function buildBoundaryPillarParts(spec: PaperFogGateAssetSpec, side: -1 | 1): TaggedPart[] {
  const colBase = new THREE.Color(spec.palette.pillarSlate);
  const colMid = new THREE.Color(spec.palette.pillarSlateLight);
  const colLight = new THREE.Color(spec.palette.pillarSlateSun);
  const colSeal = new THREE.Color(spec.palette.windSealGlow);
  const parts: TaggedPart[] = [];

  // 1. Stepped 6-sided stone plinth grounded at y=0, capped below y=0.22m well clear of lowest ribbon y=0.34m
  const plinthGeom = buildClosedFacetedPrism(
    6,
    [
      { y: 0.0, rx: 0.29, rz: 0.26, twist: 0.22 * side },
      { y: 0.20, rx: 0.27, rz: 0.245, twist: 0.22 * side }
    ],
    (pos) => colBase.clone().lerp(colMid, THREE.MathUtils.clamp(pos.y / 0.20, 0, 1))
  );
  parts.push({ geom: plinthGeom, materialIndex: 0 });

  // Crisp #FAF6EE cut-paper plinth collar at y=0.205m (top at y=0.215m << lowest fog ribbon edge y=0.24m)
  const collarPts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const a = 0.22 * side + (i / 6) * Math.PI * 2;
    collarPts.push([Math.cos(a) * 0.28, Math.sin(a) * 0.255]);
  }
  const collarMat = new THREE.Matrix4()
    .makeTranslation(0, 0.205, 0)
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
  parts.push(
    ...buildCardstockParts(
      collarPts,
      0.02,
      () => colLight,
      spec.palette.cutPaperWhite,
      collarMat
    )
  );

  // 2. Faceted origami boundary obelisk shaft (y = 0.21 -> 1.52m)
  const shaftGeom = buildClosedFacetedPrism(
    6,
    [
      { y: 0.21, rx: 0.255, rz: 0.23, twist: 0.25 * side },
      { y: 0.88, rx: 0.225, rz: 0.21, twist: 0.34 * side, ox: -0.015 * side },
      { y: 1.52, rx: 0.27, rz: 0.245, twist: 0.20 * side, ox: 0.01 * side }
    ],
    (pos) => {
      const t = THREE.MathUtils.clamp((pos.y - 0.21) / 1.31, 0, 1);
      const c = colBase.clone().lerp(colMid, 0.45 + 0.35 * t);
      if (pos.z > 0.08 || pos.x * -side > 0.1) {
        c.lerp(colLight, 0.36);
      }
      return c;
    }
  );
  parts.push({ geom: shaftGeom, materialIndex: 0 });

  // Mid-shaft origami paper band collar (#FAF6EE cut edge)
  const bandPts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const a = 0.34 * side + (i / 6) * Math.PI * 2;
    bandPts.push([Math.cos(a) * 0.242 - 0.015 * side, Math.sin(a) * 0.224]);
  }
  const bandMat = new THREE.Matrix4()
    .makeTranslation(0, 0.92, 0)
    .multiply(new THREE.Matrix4().makeRotationZ(-0.06 * side))
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
  parts.push(
    ...buildCardstockParts(
      bandPts,
      0.02,
      () => colLight,
      spec.palette.cutPaperWhite,
      bandMat
    )
  );

  // 3. Outer flanking dwarf rock buttress shifted strictly outward to |world x| >= 1.72m (center |x| = 1.88m, rx = 0.16m) & z = -0.08m
  const buttressOx = side * (spec.proportions.sideButtressWorldX - spec.proportions.pillarCenterOffsetX); // side * 0.52m -> world +-1.88m
  const buttressOz = spec.proportions.sideButtressWorldZ; // -0.08m
  const buttressGeom = buildClosedFacetedPrism(
    5,
    [
      { y: 0.0, rx: 0.16, rz: 0.19, twist: 0.4 * side, ox: buttressOx, oz: buttressOz },
      { y: 0.42, rx: 0.145, rz: 0.165, twist: 0.52 * side, ox: buttressOx + side * 0.02, oz: buttressOz },
      { y: 0.62, rx: 0.11, rz: 0.12, twist: 0.6 * side, ox: buttressOx + side * 0.025, oz: buttressOz }
    ],
    (pos) => colBase.clone().lerp(colMid, THREE.MathUtils.clamp(pos.y / 0.62, 0.15, 0.95))
  );
  parts.push({ geom: buttressGeom, materialIndex: 0 });

  // 4. Wind-rune origami talisman inlay on inner-front pillar facet (material slot 2 emissive)
  const sealGeom = new THREE.OctahedronGeometry(0.068, 0);
  sealGeom.scale(0.55, 1.45, 0.55);
  sealGeom.rotateY(0.45 * -side);
  sealGeom.translate(-side * 0.18, 0.94, 0.18);
  ensureOutwardWinding(sealGeom, new THREE.Vector3(-side * 0.18, 0.94, 0.18));
  paintGeometry(sealGeom, () => colSeal);
  parts.push({ geom: sealGeom, materialIndex: 2 });

  return parts;
}

function buildMossCapParts(spec: PaperFogGateAssetSpec, side: -1 | 1): TaggedPart[] {
  const colMossDark = new THREE.Color(spec.palette.mossShadow);
  const colMoss = new THREE.Color(spec.palette.mossTop);
  const colMossLight = new THREE.Color(spec.palette.mossHighlight);
  const colGold = new THREE.Color(spec.palette.blossomGold);
  const colWhite = new THREE.Color(spec.palette.cutPaperWhite);
  const parts: TaggedPart[] = [];

  // 1. Scalloped overhanging origami moss skirt with crisp #FAF6EE die-cut border
  const skirtPts: Array<[number, number]> = [];
  const lobes = 8;
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2 + 0.18 * side;
    const rad = i % 2 === 0 ? 0.34 : 0.275;
    skirtPts.push([Math.cos(a) * rad, Math.sin(a) * rad * 0.92]);
  }
  const skirtMat = new THREE.Matrix4()
    .makeTranslation(0, 0.03, 0)
    .multiply(new THREE.Matrix4().makeRotationZ(-0.05 * side))
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
  parts.push(
    ...buildCardstockParts(
      skirtPts,
      0.038,
      (pos) => (pos.y > 0.03 ? colMoss : colMossDark),
      spec.palette.cutPaperWhite,
      skirtMat
    )
  );

  // 2. Second layered upper moss pad with #FAF6EE paper cut edge
  const upperPadPts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.45 * side;
    const rad = i % 2 === 0 ? 0.255 : 0.215;
    upperPadPts.push([Math.cos(a) * rad, Math.sin(a) * rad * 0.9]);
  }
  const upperPadMat = new THREE.Matrix4()
    .makeTranslation(0.015 * side, 0.09, 0.01)
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
  parts.push(
    ...buildCardstockParts(
      upperPadPts,
      0.034,
      () => colMossLight,
      spec.palette.cutPaperWhite,
      upperPadMat
    )
  );

  // 3. Domed origami moss crown peak
  const crownGeom = buildClosedFacetedPrism(
    6,
    [
      { y: 0.10, rx: 0.21, rz: 0.19, twist: 0.3 * side, ox: 0.015 * side },
      { y: 0.23, rx: 0.14, rz: 0.13, twist: 0.5 * side, ox: 0.02 * side },
      { y: 0.32, rx: 0.055, rz: 0.05, twist: 0.7 * side, ox: 0.02 * side }
    ],
    (pos) => colMoss.clone().lerp(colMossLight, THREE.MathUtils.clamp((pos.y - 0.1) / 0.22, 0, 1))
  );
  parts.push({ geom: crownGeom, materialIndex: 0 });

  // 4. Outer dwarf buttress moss tuft cap aligned directly atop the shifted buttress (|world x| >= 1.74m, z = -0.08m)
  const buttressOx = side * (spec.proportions.sideButtressWorldX - spec.proportions.pillarCenterOffsetX + 0.025);
  const buttressOz = spec.proportions.sideButtressWorldZ;
  const tuftPts: Array<[number, number]> = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.2 * side;
    tuftPts.push([Math.cos(a) * 0.145, Math.sin(a) * 0.145]);
  }
  const tuftMat = new THREE.Matrix4()
    .makeTranslation(buttressOx, -0.88, buttressOz)
    .multiply(new THREE.Matrix4().makeRotationZ(0.10 * side))
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
  parts.push(
    ...buildCardstockParts(
      tuftPts,
      0.032,
      () => colMossLight,
      spec.palette.cutPaperWhite,
      tuftMat
    )
  );

  // 5. Small cream-white morning moss blossom bud atop crown
  const blossomGeom = new THREE.OctahedronGeometry(0.052, 0);
  blossomGeom.scale(1.15, 0.65, 1.15);
  blossomGeom.translate(0.05 * side, 0.335, 0.05);
  ensureOutwardWinding(blossomGeom, new THREE.Vector3(0.05 * side, 0.335, 0.05));
  paintGeometry(blossomGeom, (pos) => (pos.y > 0.345 ? colGold : colWhite));
  parts.push({ geom: blossomGeom, materialIndex: 0 });

  return parts;
}

function buildFogRibbonSegmentParts(
  spec: PaperFogGateAssetSpec,
  opts: {
    side: -1 | 1;
    layerIdx: number;
    isTip: boolean;
    length: number;
    halfHeight: number;
    thickness: number;
    useCreamPrimary: boolean;
  }
): TaggedPart[] {
  const dirX = -opts.side;
  const L = opts.length;
  const H = opts.halfHeight;
  const waveSign = opts.layerIdx % 2 === 0 ? 1 : -1;

  const colCream = new THREE.Color(spec.palette.fogCream);
  const colCreamBright = new THREE.Color(spec.palette.fogCreamBright);
  const colCeladon = new THREE.Color(spec.palette.fogCeladon);
  const colCeladonDeep = new THREE.Color(spec.palette.fogCeladonDeep);

  const primary = opts.useCreamPrimary ? colCreamBright : colCeladon;
  const secondary = opts.useCreamPrimary ? colCream : colCeladonDeep;
  const accent = opts.useCreamPrimary ? colCeladon : colCreamBright;

  let outline: Array<[number, number]>;
  if (!opts.isTip) {
    outline = [
      [0, -H * 0.86],
      [dirX * L * 0.48, -H * (0.98 + 0.08 * waveSign)],
      [dirX * L, -H * 0.88],
      [dirX * L, H * 0.90],
      [dirX * L * 0.52, H * (1.02 - 0.08 * waveSign)],
      [0, H * 0.84]
    ];
  } else {
    outline = [
      [0, -H * 0.88],
      [dirX * L * 0.52, -H * (0.94 - 0.08 * waveSign)],
      [dirX * L * 0.98, -H * 0.56],
      [dirX * L * 0.84, 0.02 * H * waveSign],
      [dirX * L * 1.0, H * 0.60],
      [dirX * L * 0.48, H * (1.00 + 0.08 * waveSign)],
      [0, H * 0.90]
    ];
  }

  return buildCardstockParts(
    outline,
    opts.thickness,
    (pos) => {
      const u = THREE.MathUtils.clamp(Math.abs(pos.x) / Math.max(L, 0.01), 0, 1);
      const v = THREE.MathUtils.clamp((pos.y + H) / (2 * H), 0, 1);
      const base = secondary.clone().lerp(primary, 0.35 + 0.65 * v);
      return base.lerp(accent, u * 0.26);
    },
    spec.palette.cutPaperWhite
  );
}

function makeColliderBox(
  id: string,
  center: [number, number, number],
  size: [number, number, number],
  blocking: boolean
): FootColliderBox {
  const hx = size[0] * 0.5;
  const hy = size[1] * 0.5;
  const hz = size[2] * 0.5;
  return {
    id,
    shape: 'box',
    center: [...center],
    size: [...size],
    min: [
      Number((center[0] - hx).toFixed(4)),
      Number((center[1] - hy).toFixed(4)),
      Number((center[2] - hz).toFixed(4))
    ],
    max: [
      Number((center[0] + hx).toFixed(4)),
      Number((center[1] + hy).toFixed(4)),
      Number((center[2] + hz).toFixed(4))
    ],
    blocking
  };
}

export class PaperFogGateProp {
  public readonly spec: PaperFogGateAssetSpec;
  public readonly states = ['dense-blocking', 'wind-parting', 'dispersed-open'] as const;
  public readonly root: THREE.Group;
  public readonly bones: Record<PaperFogGateBoneName, THREE.Bone>;
  public readonly sockets: Record<PaperFogGateSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly emissiveMaterial: THREE.MeshStandardMaterial;

  public skinnedMesh!: THREE.SkinnedMesh;
  public skeleton!: THREE.Skeleton;

  private readonly uniforms: SurfaceUniforms;
  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap = new Map<THREE.Bone, number>();
  private readonly fogRibbons: FogRibbonRigEntry[] = [];
  private readonly skinBuckets: [
    { pos: number[]; norm: number[]; col: number[]; si: number[]; sw: number[] },
    { pos: number[]; norm: number[]; col: number[]; si: number[]; sw: number[] },
    { pos: number[]; norm: number[]; col: number[]; si: number[]; sw: number[] }
  ] = [
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] }
  ];

  private currentState: PaperFogGateState = 'dense-blocking';
  private transitionProgress = 0;
  private animTimeSec = 0;
  private totalTriangles = 0;
  private activeMaterialSlots = 3;

  constructor(customSpec?: Partial<PaperFogGateAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) }
        } as PaperFogGateAssetSpec)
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
      roughness: 0.86
    });
    this.surfaceMaterial.name = `${this.spec.id}_surface`;

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.92,
      emissiveHex: this.spec.palette.cutPaperWhite,
      emissiveIntensity: 0.14
    });
    this.cutEdgeMaterial.name = `${this.spec.id}_cut_edge`;

    this.emissiveMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.58,
      emissiveHex: this.spec.palette.windSealGlow,
      emissiveIntensity: this.spec.states['dense-blocking'].emissiveIntensity
    });
    this.emissiveMaterial.name = `${this.spec.id}_emissive`;

    const boneMap = {} as Record<PaperFogGateBoneName, THREE.Bone>;
    for (const bDef of this.spec.bones) {
      const bone = new THREE.Bone();
      bone.name = bDef.name;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      this.boneIndexMap.set(bone, this.boneList.length);
      this.boneList.push(bone);
      boneMap[bDef.name] = bone;
      if (bDef.parent) {
        boneMap[bDef.parent].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;

    const socketMap = {} as Record<PaperFogGateSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as PaperFogGateSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.registerFogRibbonChains();
    this.root.updateMatrixWorld(true);
    this.assemblePapercraftGeometry();
    this.finalizeSkinnedMesh();
    this.setState('dense-blocking');
  }

  private registerFogRibbonChains(): void {
    const layers: Array<{
      idx: number;
      lRoot: PaperFogGateBoneName;
      lTip: PaperFogGateBoneName;
      rRoot: PaperFogGateBoneName;
      rTip: PaperFogGateBoneName;
    }> = [
      { idx: 0, lRoot: 'fog_l1_root', lTip: 'fog_l1_tip', rRoot: 'fog_r1_root', rTip: 'fog_r1_tip' },
      { idx: 1, lRoot: 'fog_l2_root', lTip: 'fog_l2_tip', rRoot: 'fog_r2_root', rTip: 'fog_r2_tip' },
      { idx: 2, lRoot: 'fog_l3_root', lTip: 'fog_l3_tip', rRoot: 'fog_r3_root', rTip: 'fog_r3_tip' },
      { idx: 3, lRoot: 'fog_l4_root', lTip: 'fog_l4_tip', rRoot: 'fog_r4_root', rTip: 'fog_r4_tip' },
      { idx: 4, lRoot: 'fog_l5_root', lTip: 'fog_l5_tip', rRoot: 'fog_r5_root', rTip: 'fog_r5_tip' }
    ];

    for (const l of layers) {
      this.fogRibbons.push({
        layerIndex: l.idx,
        side: -1,
        curlSignZ: 1,
        phaseOffset: l.idx * 0.92,
        rootBone: this.bones[l.lRoot],
        tipBone: this.bones[l.lTip]
      });
      this.fogRibbons.push({
        layerIndex: l.idx,
        side: 1,
        curlSignZ: 1,
        phaseOffset: l.idx * 0.92 + 0.55,
        rootBone: this.bones[l.rRoot],
        tipBone: this.bones[l.rTip]
      });
    }
  }

  private pushSkinnedGeometry(bone: THREE.Bone, geom: THREE.BufferGeometry, matSlot: 0 | 1 | 2): void {
    const g = geom.index ? geom.toNonIndexed() : geom;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const col = g.getAttribute('color');
    const boneIdx = this.boneIndexMap.get(bone) ?? 0;
    const worldMat = bone.matrixWorld;
    const det = worldMat.determinant();
    const normalMat = new THREE.Matrix3().getNormalMatrix(worldMat);
    const bucket = this.skinBuckets[matSlot];

    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const n0 = new THREE.Vector3();
    const n1 = new THREE.Vector3();
    const n2 = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const faceN = new THREE.Vector3();

    for (let i = 0; i < pos.count; i += 3) {
      const i1 = det < 0 ? i + 2 : i + 1;
      const i2 = det < 0 ? i + 1 : i + 2;

      v0.fromBufferAttribute(pos, i).applyMatrix4(worldMat);
      v1.fromBufferAttribute(pos, i1).applyMatrix4(worldMat);
      v2.fromBufferAttribute(pos, i2).applyMatrix4(worldMat);

      ab.subVectors(v1, v0);
      ac.subVectors(v2, v0);
      faceN.crossVectors(ab, ac);
      if (faceN.lengthSq() < 1e-12) continue;
      faceN.normalize();

      n0.fromBufferAttribute(norm, i).applyMatrix3(normalMat).normalize();
      n1.fromBufferAttribute(norm, i1).applyMatrix3(normalMat).normalize();
      n2.fromBufferAttribute(norm, i2).applyMatrix3(normalMat).normalize();

      const avgDot = (n0.dot(faceN) + n1.dot(faceN) + n2.dot(faceN)) / 3;
      const flip = avgDot < 0;
      const triIndices = flip ? [i, i2, i1] : [i, i1, i2];
      const triPositions = flip ? [v0, v2, v1] : [v0, v1, v2];
      const geometricN = flip ? faceN.clone().negate() : faceN;

      for (let k = 0; k < 3; k++) {
        const srcIdx = triIndices[k];
        const pv = triPositions[k];
        bucket.pos.push(pv.x, pv.y, pv.z);
        bucket.norm.push(geometricN.x, geometricN.y, geometricN.z);
        if (col) {
          bucket.col.push(col.getX(srcIdx), col.getY(srcIdx), col.getZ(srcIdx));
        } else {
          bucket.col.push(1, 1, 1);
        }
        bucket.si.push(boneIdx, 0, 0, 0);
        bucket.sw.push(1, 0, 0, 0);
      }
    }

    if (g !== geom) g.dispose();
    geom.dispose();
  }

  private attachParts(bone: THREE.Bone, parts: TaggedPart[]): void {
    for (const part of parts) {
      this.pushSkinnedGeometry(bone, part.geom, part.materialIndex);
    }
  }

  private assemblePapercraftGeometry(): void {
    this.attachParts(this.bones.threshold_base, buildThresholdParts(this.spec));

    this.attachParts(this.bones.pillar_l, buildBoundaryPillarParts(this.spec, -1));
    this.attachParts(this.bones.moss_cap_l, buildMossCapParts(this.spec, -1));

    this.attachParts(this.bones.pillar_r, buildBoundaryPillarParts(this.spec, 1));
    this.attachParts(this.bones.moss_cap_r, buildMossCapParts(this.spec, 1));

    // 5 interleaved undulating deckle-edged fog ribbons spaced across y = 0.34..1.40m (well above plinth collar y=0.215m)
    const halfHeights = [0.105, 0.118, 0.126, 0.118, 0.112];
    const creamPrimaryByLayer = [false, true, true, false, true];

    for (const entry of this.fogRibbons) {
      const hh = halfHeights[entry.layerIndex];
      const useCream =
        entry.layerIndex === 2
          ? entry.side === -1
          : creamPrimaryByLayer[entry.layerIndex];

      this.attachParts(
        entry.rootBone,
        buildFogRibbonSegmentParts(this.spec, {
          side: entry.side,
          layerIdx: entry.layerIndex,
          isTip: false,
          length: this.spec.proportions.ribbonRootLength,
          halfHeight: hh,
          thickness: this.spec.proportions.ribbonThickness,
          useCreamPrimary: useCream
        })
      );

      this.attachParts(
        entry.tipBone,
        buildFogRibbonSegmentParts(this.spec, {
          side: entry.side,
          layerIdx: entry.layerIndex,
          isTip: true,
          length: this.spec.proportions.ribbonTipLength,
          halfHeight: hh * 0.94,
          thickness: this.spec.proportions.ribbonThickness * 0.92,
          useCreamPrimary: useCream
        })
      );
    }
  }

  private finalizeSkinnedMesh(): void {
    const allPos: number[] = [];
    const allNorm: number[] = [];
    const allCol: number[] = [];
    const allSi: number[] = [];
    const allSw: number[] = [];

    const geom = new THREE.BufferGeometry();
    geom.clearGroups();
    let vertOffset = 0;
    let nonEmptyGroups = 0;

    for (let slot = 0; slot < 3; slot++) {
      const b = this.skinBuckets[slot];
      const count = b.pos.length / 3;
      if (count > 0) {
        nonEmptyGroups++;
        for (let i = 0; i < b.pos.length; i++) {
          allPos.push(b.pos[i]);
          allNorm.push(b.norm[i]);
          allCol.push(b.col[i]);
        }
        for (let i = 0; i < b.si.length; i++) {
          allSi.push(b.si[i]);
          allSw.push(b.sw[i]);
        }
        geom.addGroup(vertOffset, count, slot);
        vertOffset += count;
      }
      b.pos.length = 0;
      b.norm.length = 0;
      b.col.length = 0;
      b.si.length = 0;
      b.sw.length = 0;
    }

    this.totalTriangles = Math.round(vertOffset / 3);
    this.activeMaterialSlots = nonEmptyGroups;

    geom.setAttribute('position', new THREE.Float32BufferAttribute(allPos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(allNorm, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(allCol, 3));
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(allSi, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(allSw, 4));
    geom.computeBoundingSphere();

    this.skeleton = new THREE.Skeleton(this.boneList);
    this.skinnedMesh = new THREE.SkinnedMesh(geom, [
      this.surfaceMaterial,
      this.cutEdgeMaterial,
      this.emissiveMaterial
    ]);
    this.skinnedMesh.name = `${this.spec.id}_skinned_mesh`;
    this.skinnedMesh.castShadow = true;
    this.skinnedMesh.receiveShadow = true;
    this.skinnedMesh.frustumCulled = false;

    this.root.add(this.skinnedMesh);
    this.root.updateMatrixWorld(true);
    this.skinnedMesh.bind(this.skeleton, new THREE.Matrix4());
  }

  private applyPose(): void {
    this.bones.root_ground.position.set(0, 0, 0);
    this.bones.root_ground.rotation.set(0, 0, 0);

    const p = THREE.MathUtils.clamp(this.transitionProgress, 0, 1);
    const openCfg = this.spec.states['dispersed-open'];

    const smoothP = p * p * (3 - 2 * p);
    const windTurbulence = Math.sin(p * Math.PI);

    const baseGlow = THREE.MathUtils.lerp(
      this.spec.states['dense-blocking'].emissiveIntensity,
      openCfg.emissiveIntensity,
      smoothP
    );
    this.emissiveMaterial.emissiveIntensity =
      baseGlow + windTurbulence * 0.22 + 0.04 * Math.sin(this.animTimeSec * 2.1);

    const mossBreath = Math.sin(this.animTimeSec * 1.4) * (0.008 + 0.016 * windTurbulence);
    this.bones.moss_cap_l.rotation.set(0, 0, mossBreath);
    this.bones.moss_cap_r.rotation.set(0, 0, -mossBreath);

    const waveHz = THREE.MathUtils.lerp(0.45, 0.52, smoothP) + windTurbulence * 0.85;
    const waveYawAmp =
      THREE.MathUtils.lerp(
        this.spec.states['dense-blocking'].waveYawAmpRad,
        openCfg.waveYawAmpRad,
        smoothP
      ) +
      windTurbulence * 0.09;
    const waveRollAmp =
      THREE.MathUtils.lerp(
        this.spec.states['dense-blocking'].waveRollAmpRad,
        openCfg.waveRollAmpRad,
        smoothP
      ) +
      windTurbulence * 0.04;

    for (const r of this.fogRibbons) {
      const distFromHeart = Math.abs(r.layerIndex - 2) * 0.055;
      const layerP = THREE.MathUtils.clamp(
        (smoothP - distFromHeart * 0.5) / (1 - distFromHeart * 0.5),
        0,
        1
      );

      const yawDir = r.side * r.curlSignZ;
      const phase = this.animTimeSec * waveHz * Math.PI * 2 + r.phaseOffset;

      const waveRootYaw = Math.sin(phase) * waveYawAmp;
      const waveTipYaw = Math.sin(phase - 0.95) * waveYawAmp * 1.3;
      const waveRoll = Math.cos(phase * 0.85) * waveRollAmp * -r.side;

      const rootCurl = yawDir * openCfg.rootCurlYawRad * layerP;
      const tipCurl = yawDir * openCfg.tipCurlYawRad * Math.pow(layerP, 0.92);

      const windLiftZ = -r.side * windTurbulence * (0.07 + (r.layerIndex - 2) * 0.022);

      r.rootBone.rotation.set(
        Math.sin(phase * 0.7) * 0.018 * r.curlSignZ,
        rootCurl + waveRootYaw,
        windLiftZ + waveRoll * 0.6
      );

      const tightenRoot = THREE.MathUtils.lerp(1.0, openCfg.scrollTightenScaleX, layerP);
      r.rootBone.scale.set(tightenRoot, 1.0, 1.0);

      r.tipBone.rotation.set(
        Math.cos(phase * 0.9) * 0.022 * r.curlSignZ,
        tipCurl + waveTipYaw,
        waveRoll
      );
      const tightenTip = THREE.MathUtils.lerp(1.0, openCfg.tipTightenScaleX, layerP);
      r.tipBone.scale.set(tightenTip, 1.0, 1.0);
    }

    this.root.updateMatrixWorld(true);
  }

  public setState(state: PaperFogGateState): void {
    this.currentState = state;
    if (state === 'dense-blocking') {
      this.transitionProgress = 0;
    } else if (state === 'wind-parting') {
      this.transitionProgress = this.spec.states['wind-parting'].progress;
    } else {
      this.transitionProgress = 1;
    }
    this.applyPose();
  }

  public getState(): PaperFogGateState {
    return this.currentState;
  }

  public setTransitionProgress(progress: number): void {
    const clamped = THREE.MathUtils.clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    this.transitionProgress = clamped;
    if (clamped <= 0.12) {
      this.currentState = 'dense-blocking';
    } else if (clamped >= 0.85) {
      this.currentState = 'dispersed-open';
    } else {
      this.currentState = 'wind-parting';
    }
    this.applyPose();
  }

  public getTransitionProgress(): number {
    return this.transitionProgress;
  }

  public sampleAnimation(timeSec: number): void {
    this.animTimeSec = Number.isFinite(timeSec) ? timeSec : 0;
    this.applyPose();
  }

  public update(_dtSec: number, timeSec: number): void {
    this.sampleAnimation(timeSec);
  }

  public getNavigationProxy(): PaperFogGateNavigationProxy {
    const passable = this.currentState === 'dispersed-open' && this.transitionProgress >= 0.85;
    const nav = this.spec.navigation;

    const footColliders: FootColliderBox[] = [
      makeColliderBox(
        nav.pillarColliderLeft.id,
        nav.pillarColliderLeft.center,
        nav.pillarColliderLeft.size,
        true
      ),
      makeColliderBox(
        nav.pillarColliderRight.id,
        nav.pillarColliderRight.center,
        nav.pillarColliderRight.size,
        true
      )
    ];

    if (!passable) {
      footColliders.push(
        makeColliderBox(
          nav.fogBarrierCollider.id,
          nav.fogBarrierCollider.center,
          nav.fogBarrierCollider.size,
          true
        )
      );
    }

    const hw = nav.corridorClearWidth * 0.5;
    const hl = nav.corridorLength * 0.5;
    return {
      state: this.currentState,
      passable,
      footColliders,
      walkableCorridor: {
        axis: 'z',
        center: [0, 0, 0],
        clearWidth: nav.corridorClearWidth,
        length: nav.corridorLength,
        clearHeight: nav.corridorClearHeight,
        min: [-hw, 0, -hl],
        max: [hw, nav.corridorClearHeight, hl],
        passable
      }
    };
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.setTelegraph(feedback.telegraph);
    }
    if (feedback.hitFlash !== undefined) {
      this.setHitFlash(feedback.hitFlash);
    }
  }

  public setTelegraph(value: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(Number.isFinite(value) ? value : 0, 0, 1);
  }

  public setHitFlash(value: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(Number.isFinite(value) ? value : 0, 0, 1);
  }

  public getSocketWorldPosition(
    socketName: PaperFogGateSocketName,
    target = new THREE.Vector3()
  ): THREE.Vector3 {
    const sock = this.sockets[socketName];
    if (!sock) {
      return target.set(0, 0, 0);
    }
    this.root.updateMatrixWorld(true);
    return sock.getWorldPosition(target);
  }

  public getBudgetStats(): PropBudgetStats {
    return {
      triangles: this.totalTriangles,
      bones: this.boneList.length,
      materials: this.activeMaterialSlots,
      meshes: 1,
      drawCalls: this.activeMaterialSlots
    };
  }

  public dispose(): void {
    if (this.skinnedMesh?.geometry) {
      this.skinnedMesh.geometry.dispose();
    }
    this.skeleton?.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
    this.emissiveMaterial.dispose();
  }
}

export function createPaperFogGateProp(
  customSpec?: Partial<PaperFogGateAssetSpec>
): PaperFogGateProp {
  return new PaperFogGateProp(customSpec);
}
