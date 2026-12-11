import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ShellArchState = 'full-arch' | 'cutaway-open';

export type ShellArchBoneName =
  | 'root_ground'
  | 'pier_l'
  | 'pier_r'
  | 'coral_cluster_l'
  | 'coral_cluster_r'
  | 'arch_collar'
  | 'arch_haunch_l'
  | 'arch_haunch_r'
  | 'canopy_l2'
  | 'canopy_l1'
  | 'canopy_center'
  | 'canopy_r1'
  | 'canopy_r2'
  | 'pearl_cradle'
  | 'pearl_core';

export type ShellArchSocketName =
  | 'ground'
  | 'archPassageCenter'
  | 'crownApex'
  | 'pearlCore'
  | 'pierCoralL'
  | 'pierCoralR';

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

export interface ShellArchNavigationProxy {
  state: ShellArchState;
  passable: boolean;
  footColliders: FootColliderBox[];
  walkableCorridor: WalkableCorridorSpec;
}

export interface ShellArchAssetSpec {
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
    clearArchSpan: number;
    clearArchHeight: number;
    radialRibCount: number;
    archCenterY: number;
    innerSoffitRadius: number;
    outerCrownRadius: number;
    pierCenterOffsetX: number;
    pierHeight: number;
    pearlRadius: number;
    paperEdgeThickness: number;
  };
  navigation: {
    passable: boolean;
    corridorClearWidth: number;
    corridorLength: number;
    corridorClearHeight: number;
    pierColliderLeft: { id: string; center: [number, number, number]; size: [number, number, number] };
    pierColliderRight: { id: string; center: [number, number, number]; size: [number, number, number] };
  };
  bones: Array<{
    name: ShellArchBoneName;
    parent: ShellArchBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    ShellArchSocketName,
    {
      bone: ShellArchBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  states: {
    'full-arch': {
      progress: number;
      passable: boolean;
      canopyFoldBackPitchRad: number;
      canopyFanSplayRad: number;
      canopyFoldScale: number;
      breathPitchAmpRad: number;
      coralSwayAmpRad: number;
      emissiveIntensity: number;
    };
    'cutaway-open': {
      progress: number;
      passable: boolean;
      canopyFoldBackPitchRad: number;
      canopyFanSplayRad: number;
      canopyFoldScale: number;
      breathPitchAmpRad: number;
      coralSwayAmpRad: number;
      emissiveIntensity: number;
    };
  };
}

const DEFAULT_SPEC = assetSpecJson as unknown as ShellArchAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

interface TaggedPart {
  geom: THREE.BufferGeometry;
  materialIndex: 0 | 1 | 2;
  inWorldSpace?: boolean;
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

class OrientedTriBuilder {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];

  public triOutward(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    expectedOutward: THREE.Vector3,
    ca: THREE.Color,
    cb?: THREE.Color,
    cc?: THREE.Color
  ): void {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const cross = new THREE.Vector3().crossVectors(ab, ac);
    if (cross.lengthSq() < 1e-11) return;
    const c1 = cb ?? ca;
    const c2 = cc ?? ca;
    if (cross.dot(expectedOutward) >= 0) {
      this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      this.col.push(ca.r, ca.g, ca.b, c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
    } else {
      this.pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      this.col.push(ca.r, ca.g, ca.b, c2.r, c2.g, c2.b, c1.r, c1.g, c1.b);
    }
  }

  public quadOutward(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    expectedOutward: THREE.Vector3,
    ca: THREE.Color,
    cb?: THREE.Color,
    cc?: THREE.Color,
    cd?: THREE.Color
  ): void {
    const c1 = cb ?? ca;
    const c2 = cc ?? ca;
    const c3 = cd ?? ca;
    this.triOutward(a, b, c, expectedOutward, ca, c1, c2);
    this.triOutward(a, c, d, expectedOutward, ca, c2, c3);
  }

  public toGeometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }

  public get isEmpty(): boolean {
    return this.pos.length === 0;
  }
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
  let count = 0;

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
      count++;
    }
    ringVerts.push(row);
  }

  const centroid = new THREE.Vector3(sumX / count, sumY / count, sumZ / count);
  const positions: number[] = [];

  for (let ri = 0; ri < ringVerts.length - 1; ri++) {
    const low = ringVerts[ri];
    const high = ringVerts[ri + 1];
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      positions.push(
        low[s].x, low[s].y, low[s].z,
        low[sn].x, low[sn].y, low[sn].z,
        high[sn].x, high[sn].y, high[sn].z,
        low[s].x, low[s].y, low[s].z,
        high[sn].x, high[sn].y, high[sn].z,
        high[s].x, high[s].y, high[s].z
      );
    }
  }

  const bot = ringVerts[0];
  for (let s = 1; s < sides - 1; s++) {
    positions.push(
      bot[0].x, bot[0].y, bot[0].z,
      bot[s + 1].x, bot[s + 1].y, bot[s + 1].z,
      bot[s].x, bot[s].y, bot[s].z
    );
  }

  const top = ringVerts[ringVerts.length - 1];
  for (let s = 1; s < sides - 1; s++) {
    positions.push(
      top[0].x, top[0].y, top[0].z,
      top[s].x, top[s].y, top[s].z,
      top[s + 1].x, top[s + 1].y, top[s + 1].z
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ensureOutwardWinding(geom, centroid);
  paintGeometry(geom, colorFn);
  return geom;
}

function buildSandstonePierParts(spec: ShellArchAssetSpec, side: -1 | 1): TaggedPart[] {
  const colSun = new THREE.Color(spec.palette.sandstoneSun);
  const colMid = new THREE.Color(spec.palette.sandstoneMid);
  const colShade = new THREE.Color(spec.palette.sandstoneShadow);
  const colGrey = new THREE.Color(spec.palette.coastalGreyRock);
  const colGreyDark = new THREE.Color(spec.palette.coastalGreyDark);
  const parts: TaggedPart[] = [];

  // 1. Main stepped sandstone cave-mouth pier block (y = 0 -> 1.30m, inner clear span 2.04m >= 1.8m)
  const mainPier = buildClosedFacetedPrism(
    6,
    [
      { y: 0.0, rx: 0.42, rz: 0.46, twist: 0.16 * side },
      { y: 0.64, rx: 0.39, rz: 0.42, twist: 0.22 * side, ox: -0.02 * side },
      { y: 1.30, rx: 0.36, rz: 0.38, twist: 0.18 * side, ox: -0.05 * side }
    ],
    (pos) => {
      const t = THREE.MathUtils.clamp(pos.y / 1.3, 0, 1);
      const base = colShade.clone().lerp(colMid, 0.3 + 0.5 * t);
      if (pos.y > 1.05 || pos.z > 0.14) {
        base.lerp(colSun, 0.55);
      }
      return base;
    }
  );
  parts.push({ geom: mainPier, materialIndex: 0 });

  // Crisp #FAF6EE sandstone top capital slab
  const capPts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const a = 0.18 * side + (i / 6) * Math.PI * 2;
    capPts.push([Math.cos(a) * 0.42 - 0.08 * side, Math.sin(a) * 0.42]);
  }
  const capMat = new THREE.Matrix4()
    .makeTranslation(0, 1.31, 0)
    .multiply(new THREE.Matrix4().makeRotationZ(0.08 * side))
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
  parts.push(
    ...buildCardstockParts(
      capPts,
      0.036,
      () => colSun,
      spec.palette.cutPaperWhite,
      capMat
    )
  );

  // 2. Outer stepped coastal sandstone terrace ledge (4-sided faceted origami block for coral seating)
  const ledgeOx = side * 0.16;
  const ledgeOz = 0.36;
  const ledgeBlock = buildClosedFacetedPrism(
    4,
    [
      { y: 0.0, rx: 0.30, rz: 0.28, twist: 0.35 * side, ox: ledgeOx, oz: ledgeOz },
      { y: 0.55, rx: 0.26, rz: 0.24, twist: 0.40 * side, ox: ledgeOx, oz: ledgeOz }
    ],
    (pos) => colShade.clone().lerp(colSun, THREE.MathUtils.clamp(pos.y / 0.56, 0.2, 1))
  );
  parts.push({ geom: ledgeBlock, materialIndex: 0 });

  const ledgeTopPts: Array<[number, number]> = [];
  for (let i = 0; i < 4; i++) {
    const a = 0.40 * side + (i / 4) * Math.PI * 2;
    ledgeTopPts.push([Math.cos(a) * 0.275, Math.sin(a) * 0.255]);
  }
  const ledgeMat = new THREE.Matrix4()
    .makeTranslation(ledgeOx, 0.56, ledgeOz)
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
  parts.push(
    ...buildCardstockParts(
      ledgeTopPts,
      0.028,
      () => colSun,
      spec.palette.cutPaperWhite,
      ledgeMat
    )
  );

  // 3. Two faceted coastal grey-taupe beach boulders at outer pier toe
  const b1 = buildClosedFacetedPrism(
    4,
    [
      { y: 0.0, rx: 0.24, rz: 0.22, twist: 0.2, ox: side * 0.38, oz: -0.18 },
      { y: 0.42, rx: 0.14, rz: 0.13, twist: 0.55, ox: side * 0.37, oz: -0.16 }
    ],
    (pos) => colGreyDark.clone().lerp(colGrey, THREE.MathUtils.clamp(pos.y / 0.42, 0.15, 1))
  );
  parts.push({ geom: b1, materialIndex: 0 });

  const b2 = buildClosedFacetedPrism(
    4,
    [
      { y: 0.0, rx: 0.18, rz: 0.17, twist: 0.65, ox: side * 0.36, oz: 0.22 },
      { y: 0.26, rx: 0.13, rz: 0.12, twist: 0.85, ox: side * 0.37, oz: 0.22 }
    ],
    (pos) => colGreyDark.clone().lerp(colGrey, THREE.MathUtils.clamp(pos.y / 0.26, 0.25, 1))
  );
  parts.push({ geom: b2, materialIndex: 0 });

  return parts;
}

function buildTubularCoralClusterParts(spec: ShellArchAssetSpec, side: -1 | 1): TaggedPart[] {
  const colWhite = new THREE.Color(spec.palette.coralTubeWhite);
  const colShade = new THREE.Color(spec.palette.coralTubeShade);
  const colMouth = new THREE.Color(spec.palette.coralMouthOchre);
  const colCut = new THREE.Color(spec.palette.cutPaperWhite);

  const surfaceBuilder = new OrientedTriBuilder();
  const edgeBuilder = new OrientedTriBuilder();

  const tubes: Array<{
    ox: number;
    oz: number;
    h: number;
    rBase: number;
    rTop: number;
    tiltX: number;
    tiltZ: number;
  }> = [
    { ox: 0.0, oz: 0.0, h: 0.29, rBase: 0.058, rTop: 0.074, tiltX: 0.10, tiltZ: -0.10 * side },
    { ox: 0.10 * side, oz: 0.07, h: 0.22, rBase: 0.050, rTop: 0.064, tiltX: 0.18, tiltZ: -0.22 * side },
    { ox: -0.08 * side, oz: 0.06, h: 0.20, rBase: 0.046, rTop: 0.060, tiltX: 0.16, tiltZ: 0.15 * side },
    { ox: 0.04 * side, oz: -0.09, h: 0.24, rBase: 0.052, rTop: 0.066, tiltX: -0.08, tiltZ: -0.16 * side }
  ];

  const sides = 5;
  for (const t of tubes) {
    const rot = new THREE.Matrix4()
      .makeTranslation(t.ox, 0, t.oz)
      .multiply(new THREE.Matrix4().makeRotationZ(t.tiltZ))
      .multiply(new THREE.Matrix4().makeRotationX(t.tiltX));
    const upAxis = new THREE.Vector3(0, 1, 0).transformDirection(rot);
    const downAxis = upAxis.clone().negate();
    const topCenter = new THREE.Vector3(0, t.h, 0).applyMatrix4(rot);
    const throatApex = new THREE.Vector3(0, t.h - 0.055, 0).applyMatrix4(rot);

    const botRing: THREE.Vector3[] = [];
    const outerTopRing: THREE.Vector3[] = [];
    const innerTopRing: THREE.Vector3[] = [];

    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      botRing.push(new THREE.Vector3(ca * t.rBase, 0, sa * t.rBase).applyMatrix4(rot));
      outerTopRing.push(new THREE.Vector3(ca * t.rTop, t.h, sa * t.rTop).applyMatrix4(rot));
      innerTopRing.push(new THREE.Vector3(ca * t.rTop * 0.56, t.h, sa * t.rTop * 0.56).applyMatrix4(rot));
    }

    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      const midOut = new THREE.Vector3()
        .addVectors(outerTopRing[s], outerTopRing[sn])
        .multiplyScalar(0.5)
        .sub(topCenter);

      surfaceBuilder.quadOutward(
        botRing[s],
        botRing[sn],
        outerTopRing[sn],
        outerTopRing[s],
        midOut,
        colShade,
        colShade,
        colWhite,
        colWhite
      );

      edgeBuilder.quadOutward(
        outerTopRing[s],
        outerTopRing[sn],
        innerTopRing[sn],
        innerTopRing[s],
        upAxis,
        colCut
      );

      const inwardUp = upAxis.clone().multiplyScalar(1.2).sub(midOut.clone().normalize().multiplyScalar(0.45));
      surfaceBuilder.triOutward(
        innerTopRing[s],
        innerTopRing[sn],
        throatApex,
        inwardUp,
        colWhite,
        colWhite,
        colMouth
      );
    }

    for (let s = 1; s < sides - 1; s++) {
      surfaceBuilder.triOutward(botRing[0], botRing[s + 1], botRing[s], downAxis, colShade);
    }
  }

  const parts: TaggedPart[] = [];
  if (!surfaceBuilder.isEmpty) {
    parts.push({ geom: surfaceBuilder.toGeometry(), materialIndex: 0 });
  }
  if (!edgeBuilder.isEmpty) {
    parts.push({ geom: edgeBuilder.toGeometry(), materialIndex: 1 });
  }
  return parts;
}

function buildRearArchCollarParts(spec: ShellArchAssetSpec): TaggedPart[] {
  const colWarm = new THREE.Color(spec.palette.nacreWarmWhite);
  const colPeach = new THREE.Color(spec.palette.nacrePeach);
  const colCut = new THREE.Color(spec.palette.cutPaperWhite);

  const surf = new OrientedTriBuilder();
  const edge = new OrientedTriBuilder();

  const segs = 5;
  const maxTheta = (74 * Math.PI) / 180;
  const R = 1.2;

  interface CollarFrame {
    inBot: THREE.Vector3;
    outTop: THREE.Vector3;
    front: THREE.Vector3;
    back: THREE.Vector3;
    radial: THREE.Vector3;
  }

  const frames: CollarFrame[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const th = -maxTheta + u * 2 * maxTheta;
    const sinT = Math.sin(th);
    const cosT = Math.cos(th);
    const radial = new THREE.Vector3(sinT, cosT, 0);
    const center = radial.clone().multiplyScalar(R);
    frames.push({
      inBot: center.clone().addScaledVector(radial, -0.065),
      outTop: center.clone().addScaledVector(radial, 0.075),
      front: center.clone().add(new THREE.Vector3(0, 0, 0.085)),
      back: center.clone().add(new THREE.Vector3(0, 0, -0.085)),
      radial
    });
  }

  const zFwd = new THREE.Vector3(0, 0, 1);
  const zBack = new THREE.Vector3(0, 0, -1);

  for (let i = 0; i < segs; i++) {
    const f0 = frames[i];
    const f1 = frames[i + 1];
    const midRad = f0.radial.clone().add(f1.radial).normalize();
    const inDir = midRad.clone().negate();

    surf.quadOutward(f0.front, f1.front, f1.outTop, f0.outTop, midRad.clone().add(zFwd), colWarm, colWarm, colPeach, colPeach);
    edge.quadOutward(f0.inBot, f1.inBot, f1.front, f0.front, inDir.clone().add(zFwd), colCut);
    surf.quadOutward(f0.outTop, f1.outTop, f1.back, f0.back, midRad.clone().add(zBack), colPeach);
    surf.quadOutward(f0.back, f1.back, f1.inBot, f0.inBot, inDir.clone().add(zBack), colWarm);
  }

  const leftDir = new THREE.Vector3(-1, -0.3, 0);
  const fL = frames[0];
  surf.triOutward(fL.inBot, fL.front, fL.outTop, leftDir, colPeach);
  surf.triOutward(fL.inBot, fL.outTop, fL.back, leftDir, colPeach);

  const rightDir = new THREE.Vector3(1, -0.3, 0);
  const fR = frames[segs];
  surf.triOutward(fR.inBot, fR.outTop, fR.front, rightDir, colPeach);
  surf.triOutward(fR.inBot, fR.back, fR.outTop, rightDir, colPeach);

  return [
    { geom: surf.toGeometry(), materialIndex: 0 },
    { geom: edge.toGeometry(), materialIndex: 1 }
  ];
}

function buildScallopRibWorldParts(spec: ShellArchAssetSpec, ribIndex: number): TaggedPart[] {
  const total = spec.proportions.radialRibCount; // 11
  const centerIdx = (total - 1) * 0.5;
  const normOffset = (ribIndex - centerIdx) / centerIdx;
  const maxAngle = (73 * Math.PI) / 180;
  const stepAngle = (2 * maxAngle) / (total - 1);
  const theta = normOffset * maxAngle;
  const halfW = stepAngle * 0.495;

  const colCream = new THREE.Color(spec.palette.nacreWarmWhite);
  const colHighlight = new THREE.Color(spec.palette.nacreHighlight);
  const colPeach = new THREE.Color(spec.palette.nacrePeach);
  const colCyan = new THREE.Color(spec.palette.nacreSeafoamCyan);
  const colLav = new THREE.Color(spec.palette.nacrePaleLavender);
  const colCut = new THREE.Color(spec.palette.cutPaperWhite);

  // Direct alternating pink / lavender / seafoam-cyan nacre iridescence without secondary grey mixing
  const iridescenceCycle = [colPeach, colLav, colCyan];
  const leftIridescent = iridescenceCycle[ribIndex % 3];
  const rightIridescent = iridescenceCycle[(ribIndex + 1) % 3];
  const tipIridescent = iridescenceCycle[(ribIndex + 2) % 3];

  const cy = spec.proportions.archCenterY;
  const r0 = spec.proportions.innerSoffitRadius;
  const crownEnvelope = Math.cos(normOffset * Math.PI * 0.40);
  const r2 = 1.56 + 0.32 * crownEnvelope;
  const r1 = THREE.MathUtils.lerp(r0, r2, 0.52);
  const rRim = r2 + 0.048;

  const z0 = -0.26;
  const z1 = 0.08 + 0.14 * crownEnvelope;
  const z2 = 0.30 + 0.22 * crownEnvelope;

  const pt = (r: number, ang: number, z: number) =>
    new THREE.Vector3(Math.sin(ang) * r, cy + Math.cos(ang) * r, z);

  const v0L = pt(r0, theta - halfW * 0.88, z0);
  const v0R = pt(r0, theta + halfW * 0.88, z0);
  const v0FrontCrest = pt(r0 + 0.035, theta, z0 + 0.095);
  const v0BackKeel = pt(r0 - 0.02, theta, z0 - 0.065);

  const v1L = pt(r1, theta - halfW * 0.98, z1 - 0.02);
  const v1R = pt(r1, theta + halfW * 0.98, z1 - 0.02);
  const v1FrontCrest = pt(r1 + 0.045, theta, z1 + 0.13);
  const v1BackKeel = pt(r1 - 0.025, theta, z1 - 0.09);

  const v2L = pt(r2 - 0.055, theta - halfW * 0.92, z2 - 0.03);
  const v2MidL = pt(r2 + 0.015, theta - halfW * 0.45, z2 + 0.06);
  const v2Apex = pt(r2 + 0.045, theta, z2 + 0.11);
  const v2MidR = pt(r2 + 0.015, theta + halfW * 0.45, z2 + 0.06);
  const v2R = pt(r2 - 0.055, theta + halfW * 0.92, z2 - 0.03);
  const v2Back = pt(r2 - 0.02, theta, z2 - 0.075);

  // Forward-beveled Ring 3 (#FAF6EE rim) ensures strong +Z normal component even on +-73 deg lower lobes
  const v3L = pt(rRim - 0.055, theta - halfW * 0.85, z2 + 0.015);
  const v3MidL = pt(rRim + 0.014, theta - halfW * 0.42, z2 + 0.095);
  const v3Apex = pt(rRim + 0.048, theta, z2 + 0.14);
  const v3MidR = pt(rRim + 0.014, theta + halfW * 0.42, z2 + 0.095);
  const v3R = pt(rRim - 0.055, theta + halfW * 0.85, z2 + 0.015);
  const v3Back = pt(rRim - 0.018, theta, z2 - 0.035);

  const radialDir = new THREE.Vector3(Math.sin(theta), Math.cos(theta), 0.28).normalize();
  const tangentRight = new THREE.Vector3(Math.cos(theta), -Math.sin(theta), 0);
  const frontNormalL = new THREE.Vector3(0, 0.22, 1).addScaledVector(tangentRight, -0.5).normalize();
  const frontNormalR = new THREE.Vector3(0, 0.22, 1).addScaledVector(tangentRight, 0.5).normalize();
  const backNormalL = new THREE.Vector3(0, -0.1, -1).addScaledVector(tangentRight, -0.45).normalize();
  const backNormalR = new THREE.Vector3(0, -0.1, -1).addScaledVector(tangentRight, 0.45).normalize();
  const inwardDir = radialDir.clone().negate();

  const surf = new OrientedTriBuilder();
  const edge = new OrientedTriBuilder();

  surf.triOutward(v0L, v0FrontCrest, v0BackKeel, inwardDir, colCream);
  surf.triOutward(v0R, v0BackKeel, v0FrontCrest, inwardDir, colPeach);

  surf.quadOutward(v0L, v0FrontCrest, v1FrontCrest, v1L, frontNormalL, colCream, colHighlight, colHighlight, leftIridescent);
  surf.quadOutward(v0FrontCrest, v0R, v1R, v1FrontCrest, frontNormalR, colHighlight, colCream, rightIridescent, colHighlight);
  surf.quadOutward(v0BackKeel, v0L, v1L, v1BackKeel, backNormalL, colPeach, leftIridescent, leftIridescent, colCream);
  surf.quadOutward(v0R, v0BackKeel, v1BackKeel, v1R, backNormalR, rightIridescent, colPeach, colCream, rightIridescent);

  surf.triOutward(v1L, v1FrontCrest, v2MidL, frontNormalL, leftIridescent, colHighlight, leftIridescent);
  surf.triOutward(v1L, v2MidL, v2L, frontNormalL, leftIridescent, leftIridescent, tipIridescent);
  surf.triOutward(v1FrontCrest, v2Apex, v2MidL, frontNormalL, colHighlight, tipIridescent, leftIridescent);

  surf.triOutward(v1FrontCrest, v1R, v2MidR, frontNormalR, colHighlight, rightIridescent, rightIridescent);
  surf.triOutward(v1R, v2R, v2MidR, frontNormalR, rightIridescent, tipIridescent, rightIridescent);
  surf.triOutward(v1FrontCrest, v2MidR, v2Apex, frontNormalR, colHighlight, rightIridescent, tipIridescent);

  surf.quadOutward(v1BackKeel, v1L, v2L, v2Back, backNormalL, colCream, leftIridescent, tipIridescent, colPeach);
  surf.quadOutward(v1R, v1BackKeel, v2Back, v2R, backNormalR, rightIridescent, colCream, colPeach, tipIridescent);

  const rimFrontOut = radialDir.clone().add(new THREE.Vector3(0, 0.15, 0.95)).normalize();
  const rimBackOut = radialDir.clone().add(new THREE.Vector3(0, 0, -0.75)).normalize();

  edge.quadOutward(v2L, v2MidL, v3MidL, v3L, rimFrontOut, colCut);
  edge.quadOutward(v2MidL, v2Apex, v3Apex, v3MidL, rimFrontOut, colCut);
  edge.quadOutward(v2Apex, v2MidR, v3MidR, v3Apex, rimFrontOut, colCut);
  edge.quadOutward(v2MidR, v2R, v3R, v3MidR, rimFrontOut, colCut);

  edge.quadOutward(v2Back, v2L, v3L, v3Back, rimBackOut, colCut);
  edge.quadOutward(v2R, v2Back, v3Back, v3R, rimBackOut, colCut);

  edge.triOutward(v3Back, v3L, v3MidL, radialDir, colCut);
  edge.triOutward(v3Back, v3MidL, v3Apex, radialDir, colCut);
  edge.triOutward(v3Back, v3Apex, v3MidR, radialDir, colCut);
  edge.triOutward(v3Back, v3MidR, v3R, radialDir, colCut);

  return [
    { geom: surf.toGeometry(), materialIndex: 0, inWorldSpace: true },
    { geom: edge.toGeometry(), materialIndex: 1, inWorldSpace: true }
  ];
}

function buildPearlCradleParts(spec: ShellArchAssetSpec): TaggedPart[] {
  const colRose = new THREE.Color(spec.palette.pearlCradleRose);
  const colDeep = new THREE.Color(spec.palette.pearlCradleDeep);

  const pts: Array<[number, number]> = [];
  const lobes = 6;
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.35 : 0.295;
    pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.86]);
  }
  const m = new THREE.Matrix4().makeRotationX(0.48 - Math.PI * 0.5);
  return buildCardstockParts(
    pts,
    0.044,
    (pos) => (pos.y > 0.02 ? colRose : colDeep),
    spec.palette.cutPaperWhite,
    m
  );
}

function buildPearlCoreGeometry(spec: ShellArchAssetSpec): THREE.BufferGeometry {
  const colGlow = new THREE.Color(spec.palette.pearlCoreGlow);
  const colHighlight = new THREE.Color(spec.palette.nacreHighlight);
  const colRose = new THREE.Color(spec.palette.nacrePeach);

  const r = spec.proportions.pearlRadius; // 0.23m
  const pearl = new THREE.IcosahedronGeometry(r, 1);
  ensureOutwardWinding(pearl, new THREE.Vector3(0, 0, 0));
  paintGeometry(pearl, (pos) => {
    const u = THREE.MathUtils.clamp((pos.y + r) / (2 * r), 0, 1);
    const c = colRose.clone().lerp(colGlow, 0.42 + 0.58 * u);
    if (u > 0.68) {
      c.lerp(colHighlight, (u - 0.68) * 1.6);
    }
    return c;
  });
  return pearl;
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

export class ShellArchProp {
  public readonly spec: ShellArchAssetSpec;
  public readonly states = ['full-arch', 'cutaway-open'] as const;
  public readonly root: THREE.Group;
  public readonly bones: Record<ShellArchBoneName, THREE.Bone>;
  public readonly sockets: Record<ShellArchSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly emissiveMaterial: THREE.MeshStandardMaterial;

  public skinnedMesh!: THREE.SkinnedMesh;
  public skeleton!: THREE.Skeleton;

  private readonly uniforms: SurfaceUniforms;
  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap = new Map<THREE.Bone, number>();
  private readonly skinBuckets: [
    { pos: number[]; norm: number[]; col: number[]; si: number[]; sw: number[] },
    { pos: number[]; norm: number[]; col: number[]; si: number[]; sw: number[] },
    { pos: number[]; norm: number[]; col: number[]; si: number[]; sw: number[] }
  ] = [
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] }
  ];

  private currentState: ShellArchState = 'full-arch';
  private transitionProgress = 0;
  private animTimeSec = 0;
  private totalTriangles = 0;
  private activeMaterialSlots = 3;

  constructor(customSpec?: Partial<ShellArchAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) }
        } as ShellArchAssetSpec)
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
      roughness: 0.70,
      emissiveHex: '#FFF6EC',
      emissiveIntensity: 0.11
    });
    this.surfaceMaterial.name = `${this.spec.id}_surface`;

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.88,
      emissiveHex: this.spec.palette.cutPaperWhite,
      emissiveIntensity: 0.18
    });
    this.cutEdgeMaterial.name = `${this.spec.id}_cut_edge`;

    this.emissiveMaterial = createPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.28,
      emissiveHex: this.spec.palette.pearlCoreGlow,
      emissiveIntensity: this.spec.states['full-arch'].emissiveIntensity
    });
    this.emissiveMaterial.name = `${this.spec.id}_pearl_emissive`;

    const boneMap = {} as Record<ShellArchBoneName, THREE.Bone>;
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

    const socketMap = {} as Record<ShellArchSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as ShellArchSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.root.updateMatrixWorld(true);
    this.assemblePapercraftGeometry();
    this.finalizeSkinnedMesh();
    this.setState('full-arch');
  }

  private pushSkinnedGeometry(
    bone: THREE.Bone,
    geom: THREE.BufferGeometry,
    matSlot: 0 | 1 | 2,
    alreadyInWorldSpace = false
  ): void {
    const g = geom.index ? geom.toNonIndexed() : geom;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const col = g.getAttribute('color');
    const boneIdx = this.boneIndexMap.get(bone) ?? 0;

    const worldMat = alreadyInWorldSpace ? new THREE.Matrix4() : bone.matrixWorld;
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
      this.pushSkinnedGeometry(bone, part.geom, part.materialIndex, Boolean(part.inWorldSpace));
    }
  }

  private assemblePapercraftGeometry(): void {
    this.attachParts(this.bones.pier_l, buildSandstonePierParts(this.spec, -1));
    this.attachParts(this.bones.pier_r, buildSandstonePierParts(this.spec, 1));

    this.attachParts(this.bones.coral_cluster_l, buildTubularCoralClusterParts(this.spec, -1));
    this.attachParts(this.bones.coral_cluster_r, buildTubularCoralClusterParts(this.spec, 1));

    this.attachParts(this.bones.arch_collar, buildRearArchCollarParts(this.spec));

    const ribToBone: ShellArchBoneName[] = [
      'arch_haunch_l',
      'arch_haunch_l',
      'canopy_l2',
      'canopy_l1',
      'canopy_l1',
      'canopy_center',
      'canopy_r1',
      'canopy_r1',
      'canopy_r2',
      'arch_haunch_r',
      'arch_haunch_r'
    ];

    for (let k = 0; k < this.spec.proportions.radialRibCount; k++) {
      const targetBone = this.bones[ribToBone[k] ?? 'canopy_center'];
      this.attachParts(targetBone, buildScallopRibWorldParts(this.spec, k));
    }

    this.attachParts(this.bones.pearl_cradle, buildPearlCradleParts(this.spec));
    this.pushSkinnedGeometry(this.bones.pearl_core, buildPearlCoreGeometry(this.spec), 2, false);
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
    const smoothP = p * p * (3 - 2 * p);

    const fullCfg = this.spec.states['full-arch'];
    const cutCfg = this.spec.states['cutaway-open'];

    const foldPitch = cutCfg.canopyFoldBackPitchRad * smoothP;
    const fanSplay = cutCfg.canopyFanSplayRad * smoothP;
    const foldScale = THREE.MathUtils.lerp(fullCfg.canopyFoldScale, cutCfg.canopyFoldScale, smoothP);
    const breathAmp = THREE.MathUtils.lerp(fullCfg.breathPitchAmpRad, cutCfg.breathPitchAmpRad, smoothP);
    const breath = Math.sin(this.animTimeSec * 1.15) * breathAmp;

    this.bones.canopy_center.rotation.set(foldPitch + breath, 0, 0);
    this.bones.canopy_center.scale.setScalar(foldScale);
    this.bones.canopy_l1.scale.setScalar(THREE.MathUtils.lerp(1, foldScale, 0.92));
    this.bones.canopy_r1.scale.setScalar(THREE.MathUtils.lerp(1, foldScale, 0.92));
    this.bones.canopy_l2.scale.setScalar(THREE.MathUtils.lerp(1, foldScale, 0.80));
    this.bones.canopy_r2.scale.setScalar(THREE.MathUtils.lerp(1, foldScale, 0.80));

    this.bones.canopy_l1.rotation.set(
      foldPitch * 0.92 + breath * 0.9,
      fanSplay * 0.55,
      fanSplay * 0.48
    );
    this.bones.canopy_r1.rotation.set(
      foldPitch * 0.92 + breath * 0.9,
      -fanSplay * 0.55,
      -fanSplay * 0.48
    );

    this.bones.canopy_l2.rotation.set(
      foldPitch * 0.72 + breath * 0.7,
      fanSplay * 0.95,
      fanSplay * 0.82
    );
    this.bones.canopy_r2.rotation.set(
      foldPitch * 0.72 + breath * 0.7,
      -fanSplay * 0.95,
      -fanSplay * 0.82
    );

    const haunchSettle = Math.sin(this.animTimeSec * 1.15 - 0.6) * 0.005;
    this.bones.arch_haunch_l.rotation.set(haunchSettle, 0, 0);
    this.bones.arch_haunch_r.rotation.set(haunchSettle, 0, 0);

    const coralAmp = THREE.MathUtils.lerp(fullCfg.coralSwayAmpRad, cutCfg.coralSwayAmpRad, smoothP);
    const swayL = Math.sin(this.animTimeSec * 1.65) * coralAmp;
    const swayR = Math.sin(this.animTimeSec * 1.65 + 1.1) * coralAmp;
    this.bones.coral_cluster_l.rotation.set(swayL * 0.6, 0, swayL);
    this.bones.coral_cluster_r.rotation.set(swayR * 0.6, 0, -swayR);

    this.bones.pearl_core.rotation.set(0, this.animTimeSec * 0.45, 0);
    const pearlScale = 1 + 0.03 * Math.sin(this.animTimeSec * 2.2) + 0.05 * smoothP;
    this.bones.pearl_core.scale.setScalar(pearlScale);

    const baseEmissive = THREE.MathUtils.lerp(fullCfg.emissiveIntensity, cutCfg.emissiveIntensity, smoothP);
    this.emissiveMaterial.emissiveIntensity =
      baseEmissive + 0.06 * Math.sin(this.animTimeSec * 2.2);

    this.root.updateMatrixWorld(true);
  }

  public setState(state: ShellArchState): void {
    this.currentState = state;
    this.transitionProgress = state === 'cutaway-open' ? 1 : 0;
    this.applyPose();
  }

  public getState(): ShellArchState {
    return this.currentState;
  }

  public setTransitionProgress(progress: number): void {
    const clamped = THREE.MathUtils.clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    this.transitionProgress = clamped;
    this.currentState = clamped >= 0.5 ? 'cutaway-open' : 'full-arch';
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

  public getNavigationProxy(): ShellArchNavigationProxy {
    const nav = this.spec.navigation;
    const hw = nav.corridorClearWidth * 0.5;
    const hl = nav.corridorLength * 0.5;

    return {
      state: this.currentState,
      passable: true,
      footColliders: [
        makeColliderBox(
          nav.pierColliderLeft.id,
          nav.pierColliderLeft.center,
          nav.pierColliderLeft.size,
          true
        ),
        makeColliderBox(
          nav.pierColliderRight.id,
          nav.pierColliderRight.center,
          nav.pierColliderRight.size,
          true
        )
      ],
      walkableCorridor: {
        axis: 'z',
        center: [0, 0, 0],
        clearWidth: nav.corridorClearWidth,
        length: nav.corridorLength,
        clearHeight: nav.corridorClearHeight,
        min: [-hw, 0, -hl],
        max: [hw, nav.corridorClearHeight, hl],
        passable: true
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
    socketName: ShellArchSocketName,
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

export function createShellArchProp(customSpec?: Partial<ShellArchAssetSpec>): ShellArchProp {
  return new ShellArchProp(customSpec);
}
