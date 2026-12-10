import * as THREE from 'three';
import type { SeaLanternAssetSpec, SeaLanternBoneName } from './SeaLanternTypes';

export class SkinnedMultiGroupBuilder {
  private readonly buckets: Array<{
    pos: number[];
    col: number[];
    skinIdx: number[];
    skinWgt: number[];
    partTag: string[];
  }> = [
    { pos: [], col: [], skinIdx: [], skinWgt: [], partTag: [] }, // 0: surfaceMaterial
    { pos: [], col: [], skinIdx: [], skinWgt: [], partTag: [] }, // 1: cutEdgeMaterial
    { pos: [], col: [], skinIdx: [], skinWgt: [], partTag: [] } // 2: lanternGlowMaterial
  ];

  private activeBoneIndex = 0;
  private activeBindMatrix = new THREE.Matrix4();
  private activePartName = 'part_default';

  public setActivePart(boneIndex: number, boneBindWorldMatrix: THREE.Matrix4, partName: string): void {
    this.activeBoneIndex = boneIndex;
    this.activeBindMatrix.copy(boneBindWorldMatrix);
    this.activePartName = partName;
  }

  public addTri(
    matIndex: 0 | 1 | 2,
    aLocal: THREE.Vector3,
    bLocal: THREE.Vector3,
    cLocal: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
    outwardHintLocal?: THREE.Vector3
  ): void {
    const a = aLocal.clone().applyMatrix4(this.activeBindMatrix);
    const b = bLocal.clone().applyMatrix4(this.activeBindMatrix);
    const c = cLocal.clone().applyMatrix4(this.activeBindMatrix);

    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const acx = c.x - a.x;
    const acy = c.y - a.y;
    const acz = c.z - a.z;

    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const area2 = nx * nx + ny * ny + nz * nz;
    if (area2 < 1e-13) return;

    let flip = false;
    if (outwardHintLocal) {
      const outWorld = outwardHintLocal.clone().transformDirection(this.activeBindMatrix);
      const dot = nx * outWorld.x + ny * outWorld.y + nz * outWorld.z;
      if (dot < 0) flip = true;
    }

    const bucket = this.buckets[matIndex];
    if (!flip) {
      bucket.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      bucket.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    } else {
      bucket.pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      bucket.col.push(ca.r, ca.g, ca.b, cc.r, cc.g, cc.b, cb.r, cb.g, cb.b);
    }

    const bi = this.activeBoneIndex;
    bucket.skinIdx.push(bi, 0, 0, 0, bi, 0, 0, 0, bi, 0, 0, 0);
    bucket.skinWgt.push(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0);
    bucket.partTag.push(this.activePartName);
  }

  public addQuad(
    matIndex: 0 | 1 | 2,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
    cd: THREE.Color,
    outwardHint?: THREE.Vector3
  ): void {
    this.addTri(matIndex, a, b, c, ca, cb, cc, outwardHint);
    this.addTri(matIndex, a, c, d, ca, cc, cd, outwardHint);
  }

  public addFlatQuad(
    matIndex: 0 | 1 | 2,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    col: THREE.Color,
    outwardHint?: THREE.Vector3
  ): void {
    this.addQuad(matIndex, a, b, c, d, col, col, col, col, outwardHint);
  }

  public build(): { geometry: THREE.BufferGeometry; triPartTags: string[] } {
    const allPos: number[] = [];
    const allCol: number[] = [];
    const allSkinIdx: number[] = [];
    const allSkinWgt: number[] = [];
    const triPartTags: string[] = [];

    const geom = new THREE.BufferGeometry();
    geom.clearGroups();

    let vertOffset = 0;
    for (let m = 0; m < 3; m++) {
      const b = this.buckets[m];
      const vCount = b.pos.length / 3;
      if (vCount > 0) {
        for (let i = 0; i < b.pos.length; i++) {
          allPos.push(b.pos[i]);
          allCol.push(b.col[i]);
        }
        for (let i = 0; i < b.skinIdx.length; i++) {
          allSkinIdx.push(b.skinIdx[i]);
          allSkinWgt.push(b.skinWgt[i]);
        }
        for (let i = 0; i < b.partTag.length; i++) {
          triPartTags.push(b.partTag[i]);
        }
        geom.addGroup(vertOffset, vCount, m);
        vertOffset += vCount;
      }
    }

    geom.setAttribute('position', new THREE.Float32BufferAttribute(allPos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(allCol, 3));
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(allSkinIdx, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(allSkinWgt, 4));
    geom.computeVertexNormals();
    geom.boundingBox = new THREE.Box3(new THREE.Vector3(-1.8, -0.2, -2.0), new THREE.Vector3(1.8, 2.4, 1.8));
    geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.8);
    return { geometry: geom, triPartTags };
  }
}

export interface PaperStripStation {
  center: THREE.Vector3;
  normalHint: THREE.Vector3;
  halfWidth: number;
  crease?: number;
}

/**
 * Appends a thick 3D die-cut rectangular / gently-tapered cardstock strip with:
 * - Warm ivory/honey outer face (mat 0)
 * - Soft coastal paper-grey or golden-bounce inner face (mat 0)
 * - Explicit outward-normal warm paper-white (#FAF6EE) perimeter cut edges (mat 1)
 */
export function appendDieCutPaperStrip(
  builder: SkinnedMultiGroupBuilder,
  opts: {
    stations: PaperStripStation[];
    thickness: number;
    useCenterCrease: boolean;
    tipChiselSlant?: number;
    colOuterRoot: THREE.Color;
    colOuterTip: THREE.Color;
    colInnerRoot: THREE.Color;
    colInnerTip: THREE.Color;
    colEdge: THREE.Color;
  }
): void {
  const n = opts.stations.length;
  if (n < 2) return;

  const tangents: THREE.Vector3[] = [];
  const normals: THREE.Vector3[] = [];
  const rights: THREE.Vector3[] = [];

  for (let i = 0; i < n; i++) {
    const prev = opts.stations[Math.max(0, i - 1)].center;
    const next = opts.stations[Math.min(n - 1, i + 1)].center;
    const t = next.clone().sub(prev).normalize();

    const hint = opts.stations[i].normalHint.clone().normalize();
    const nVec = hint.clone().addScaledVector(t, -hint.dot(t));
    if (nVec.lengthSq() < 1e-6) {
      nVec.set(0, 1, 0);
    } else {
      nVec.normalize();
    }
    const rVec = new THREE.Vector3().crossVectors(t, nVec).normalize();

    tangents.push(t);
    normals.push(nVec);
    rights.push(rVec);
  }

  const halfT = opts.thickness * 0.5;
  const slant = opts.tipChiselSlant ?? 0;

  interface RingVerts {
    oL: THREE.Vector3;
    oC: THREE.Vector3;
    oR: THREE.Vector3;
    iL: THREE.Vector3;
    iC: THREE.Vector3;
    iR: THREE.Vector3;
    nVec: THREE.Vector3;
    rVec: THREE.Vector3;
    tVec: THREE.Vector3;
    cOut: THREE.Color;
    cOutMid: THREE.Color;
    cIn: THREE.Color;
  }

  const rings: RingVerts[] = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const st = opts.stations[i];
    const nVec = normals[i];
    const rVec = rights[i];
    const tVec = tangents[i];
    const crease = (st.crease ?? 0) * Math.sin(u * Math.PI * 0.92 + 0.12);
    const endSlant = i === n - 1 ? slant : 0;

    const pC = st.center.clone().addScaledVector(nVec, crease);
    const pL = st.center
      .clone()
      .addScaledVector(rVec, -st.halfWidth)
      .addScaledVector(tVec, -endSlant);
    const pR = st.center
      .clone()
      .addScaledVector(rVec, st.halfWidth)
      .addScaledVector(tVec, endSlant);

    const cOut = opts.colOuterRoot.clone().lerp(opts.colOuterTip, Math.pow(u, 0.9));
    const cOutMid = cOut.clone().offsetHSL(0, 0.0, 0.02);
    const cIn = opts.colInnerRoot.clone().lerp(opts.colInnerTip, Math.pow(u, 0.85));

    rings.push({
      oL: pL.clone().addScaledVector(nVec, halfT),
      oC: pC.clone().addScaledVector(nVec, halfT),
      oR: pR.clone().addScaledVector(nVec, halfT),
      iL: pL.clone().addScaledVector(nVec, -halfT),
      iC: pC.clone().addScaledVector(nVec, -halfT),
      iR: pR.clone().addScaledVector(nVec, -halfT),
      nVec,
      rVec,
      tVec,
      cOut,
      cOutMid,
      cIn
    });
  }

  for (let i = 0; i < n - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    const avgN = a.nVec.clone().add(b.nVec).normalize();
    const negN = avgN.clone().negate();
    const avgR = a.rVec.clone().add(b.rVec).normalize();
    const negR = avgR.clone().negate();

    if (opts.useCenterCrease) {
      const nLeftOut = avgN.clone().addScaledVector(avgR, -0.22).normalize();
      const nRightOut = avgN.clone().addScaledVector(avgR, 0.22).normalize();
      builder.addQuad(0, a.oL, a.oC, b.oC, b.oL, a.cOut, a.cOutMid, b.cOutMid, b.cOut, nLeftOut);
      builder.addQuad(0, a.oC, a.oR, b.oR, b.oC, a.cOutMid, a.cOut, b.cOut, b.cOutMid, nRightOut);

      builder.addQuad(0, a.iL, b.iL, b.iC, a.iC, a.cIn, b.cIn, b.cIn, a.cIn, negN);
      builder.addQuad(0, a.iC, b.iC, b.iR, a.iR, a.cIn, b.cIn, b.cIn, a.cIn, negN);
    } else {
      builder.addQuad(0, a.oL, a.oR, b.oR, b.oL, a.cOut, a.cOut, b.cOut, b.cOut, avgN);
      builder.addQuad(0, a.iL, b.iL, b.iR, a.iR, a.cIn, b.cIn, b.cIn, a.cIn, negN);
    }

    builder.addFlatQuad(1, a.oL, b.oL, b.iL, a.iL, opts.colEdge, negR);
    builder.addFlatQuad(1, a.oR, a.iR, b.iR, b.oR, opts.colEdge, avgR);
  }

  const first = rings[0];
  const rootDir = first.tVec.clone().negate();
  const last = rings[n - 1];
  const tipDir = last.tVec.clone();

  if (opts.useCenterCrease) {
    builder.addFlatQuad(1, first.oL, first.iL, first.iC, first.oC, opts.colEdge, rootDir);
    builder.addFlatQuad(1, first.oC, first.iC, first.iR, first.oR, opts.colEdge, rootDir);

    builder.addFlatQuad(1, last.oL, last.oC, last.iC, last.iL, opts.colEdge, tipDir);
    builder.addFlatQuad(1, last.oC, last.oR, last.iR, last.iC, opts.colEdge, tipDir);
  } else {
    builder.addFlatQuad(1, first.oL, first.iL, first.iR, first.oR, opts.colEdge, rootDir);
    builder.addFlatQuad(1, last.oL, last.oR, last.iR, last.iL, opts.colEdge, tipDir);
  }
}

/**
 * Appends a thick planar 2D die-cut cardstock plate in local XY plane (extruded along +-Z)
 * transformed by an optional Matrix4.
 */
export function appendDieCutPolygonPlate(
  builder: SkinnedMultiGroupBuilder,
  opts: {
    outline: Array<[number, number]>;
    thickness: number;
    frontCol: THREE.Color;
    backCol: THREE.Color;
    edgeCol: THREE.Color;
    frontMat?: 0 | 1 | 2;
    backMat?: 0 | 1 | 2;
    edgeMat?: 0 | 1 | 2;
    transform?: THREE.Matrix4;
  }
): void {
  const pts = opts.outline;
  if (pts.length < 3) return;

  let cx = 0;
  let cy = 0;
  for (const [x, y] of pts) {
    cx += x;
    cy += y;
  }
  cx /= pts.length;
  cy /= pts.length;

  const hz = opts.thickness * 0.5;
  const xform = (x: number, y: number, z: number): THREE.Vector3 => {
    const v = new THREE.Vector3(x, y, z);
    if (opts.transform) v.applyMatrix4(opts.transform);
    return v;
  };
  const xformDir = (dx: number, dy: number, dz: number): THREE.Vector3 => {
    const v = new THREE.Vector3(dx, dy, dz);
    if (opts.transform) v.transformDirection(opts.transform);
    return v.normalize();
  };

  const fCenter = xform(cx, cy, hz);
  const bCenter = xform(cx, cy, -hz);
  const nFront = xformDir(0, 0, 1);
  const nBack = xformDir(0, 0, -1);

  const fMat = opts.frontMat ?? 0;
  const bMat = opts.backMat ?? 0;
  const eMat = opts.edgeMat ?? 1;

  let area2D = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    area2D += x0 * y1 - x1 * y0;
  }
  const ccwSign = area2D >= 0 ? 1 : -1;

  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];

    const f0 = xform(x0, y0, hz);
    const f1 = xform(x1, y1, hz);
    const b0 = xform(x0, y0, -hz);
    const b1 = xform(x1, y1, -hz);

    builder.addTri(fMat, fCenter, f0, f1, opts.frontCol, opts.frontCol, opts.frontCol, nFront);
    builder.addTri(bMat, bCenter, b1, b0, opts.backCol, opts.backCol, opts.backCol, nBack);

    const ex = (y1 - y0) * ccwSign;
    const ey = -(x1 - x0) * ccwSign;
    const nEdge = xformDir(ex, ey, 0);
    builder.addFlatQuad(eMat, f0, f1, b1, b0, opts.edgeCol, nEdge);
  }
}

/**
 * Appends a tapered prism / frustum tube along start->end with guaranteed outward normals.
 */
export function appendTaperedPrism(
  builder: SkinnedMultiGroupBuilder,
  opts: {
    p0: THREE.Vector3;
    p1: THREE.Vector3;
    r0: number;
    r1: number;
    sides: number;
    yawOffset?: number;
    scaleZ?: number;
    col0: THREE.Color;
    col1: THREE.Color;
    matIndex?: 0 | 1 | 2;
    capStart?: boolean;
    capEnd?: boolean;
    capMatIndex?: 0 | 1 | 2;
    capCol?: THREE.Color;
  }
): void {
  const axis = opts.p1.clone().sub(opts.p0);
  const len = axis.length();
  if (len < 1e-6) return;
  const up = axis.clone().divideScalar(len);

  const ref = Math.abs(up.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const uAxis = new THREE.Vector3().crossVectors(ref, up).normalize();
  const vAxis = new THREE.Vector3().crossVectors(up, uAxis).normalize();

  const sides = opts.sides;
  const yaw0 = opts.yawOffset ?? 0;
  const sz = opts.scaleZ ?? 1.0;
  const mat = opts.matIndex ?? 0;

  const ring0: THREE.Vector3[] = [];
  const ring1: THREE.Vector3[] = [];
  const radDirs: THREE.Vector3[] = [];

  for (let s = 0; s < sides; s++) {
    const a = yaw0 + (s / sides) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a) * sz;
    const dir = uAxis.clone().multiplyScalar(ca).addScaledVector(vAxis, sa);
    radDirs.push(dir.clone().normalize());
    ring0.push(opts.p0.clone().addScaledVector(dir, opts.r0));
    ring1.push(opts.p1.clone().addScaledVector(dir, opts.r1));
  }

  for (let s = 0; s < sides; s++) {
    const sn = (s + 1) % sides;
    const nSide = radDirs[s].clone().add(radDirs[sn]).normalize();
    if (opts.r0 < 1e-5) {
      builder.addTri(mat, opts.p0, ring1[s], ring1[sn], opts.col0, opts.col1, opts.col1, nSide);
    } else if (opts.r1 < 1e-5) {
      builder.addTri(mat, ring0[s], ring0[sn], opts.p1, opts.col0, opts.col0, opts.col1, nSide);
    } else {
      builder.addQuad(
        mat,
        ring0[s],
        ring0[sn],
        ring1[sn],
        ring1[s],
        opts.col0,
        opts.col0,
        opts.col1,
        opts.col1,
        nSide
      );
    }
  }

  const capMat = opts.capMatIndex ?? mat;
  const cCap0 = opts.capCol ?? opts.col0;
  const cCap1 = opts.capCol ?? opts.col1;

  if (opts.capStart && opts.r0 >= 1e-5) {
    const nStart = up.clone().negate();
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      builder.addTri(capMat, opts.p0, ring0[sn], ring0[s], cCap0, cCap0, cCap0, nStart);
    }
  }
  if (opts.capEnd && opts.r1 >= 1e-5) {
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      builder.addTri(capMat, opts.p1, ring1[s], ring1[sn], cCap1, cCap1, cCap1, up);
    }
  }
}

/**
 * 1. Streamlined Wind-Swept Honey-Gold Origami Inner Robe Panels (body_hover bone)
 * Replaces any upright flat-bottomed cone skirt with a legless wind-spirit core + 5 asymmetric,
 * diagonally wind-swept V-creased honey-gold cardstock robe panels with staggered cut hems.
 */
export function appendSweptInnerRobe(builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colHoney = new THREE.Color(p.innerRobeHoney);
  const colOchre = new THREE.Color(p.innerRobeOchre);
  const colShadow = new THREE.Color(p.innerRobeShadow);
  const colWarmGlow = new THREE.Color(p.lanternPaneGold).lerp(colHoney, 0.55);
  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const thick = spec.proportions.paperEdgeThickness;

  // Slim tapered upper-pelvis spirit core overlapping cleanly up into spine_chest (zero waist gap, disappears mid-robe)
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, 0.23, 0.045),
    p1: new THREE.Vector3(0, -0.05, -0.02),
    r0: 0.118,
    r1: 0.102,
    sides: 8,
    scaleZ: 0.84,
    col0: colOchre,
    col1: colOchre,
    capStart: true
  });
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, -0.05, -0.02),
    p1: new THREE.Vector3(0, -0.34, -0.15),
    r0: 0.102,
    r1: 0.018,
    sides: 8,
    scaleZ: 0.82,
    col0: colOchre,
    col1: colShadow,
    capEnd: true
  });

  // 1a. Front-center tapered honey-gold origami stole apron (sweeping back into the wind, catching lantern warmth)
  appendDieCutPaperStrip(builder, {
    stations: [
      { center: new THREE.Vector3(0.01, 0.14, 0.105), normalHint: new THREE.Vector3(0.05, 0.25, 0.96), halfWidth: 0.072, crease: 0.012 },
      { center: new THREE.Vector3(0.015, -0.08, 0.055), normalHint: new THREE.Vector3(0.08, 0.32, 0.94), halfWidth: 0.084, crease: 0.015 },
      { center: new THREE.Vector3(0.02, -0.3, -0.045), normalHint: new THREE.Vector3(0.1, 0.42, 0.9), halfWidth: 0.076, crease: 0.014 },
      { center: new THREE.Vector3(0.025, -0.5, -0.185), normalHint: new THREE.Vector3(0.12, 0.52, 0.84), halfWidth: 0.052, crease: 0.01 }
    ],
    thickness: thick,
    useCenterCrease: true,
    tipChiselSlant: 0.028,
    colOuterRoot: colWarmGlow,
    colOuterTip: colHoney,
    colInnerRoot: colOchre,
    colInnerTip: colShadow,
    colEdge
  });

  // 1b. Left & Right asymmetric wind-swept front-flank pleated robe panels (unequal lengths for organic papercraft flow)
  for (const s of [-1, 1] as const) {
    const isRight = s === 1;
    const yEnd = isRight ? -0.59 : -0.54;
    const zEnd = isRight ? -0.29 : -0.26;
    appendDieCutPaperStrip(builder, {
      stations: [
        { center: new THREE.Vector3(s * 0.085, 0.14, 0.055), normalHint: new THREE.Vector3(s * 0.76, 0.22, 0.61), halfWidth: 0.068, crease: 0.012 },
        { center: new THREE.Vector3(s * 0.122, -0.08, -0.015), normalHint: new THREE.Vector3(s * 0.8, 0.3, 0.52), halfWidth: 0.086, crease: 0.015 },
        { center: new THREE.Vector3(s * 0.145, -0.33, -0.125), normalHint: new THREE.Vector3(s * 0.78, 0.38, 0.48), halfWidth: 0.088, crease: 0.014 },
        { center: new THREE.Vector3(s * 0.152, yEnd, zEnd), normalHint: new THREE.Vector3(s * 0.74, 0.46, 0.48), halfWidth: 0.066, crease: 0.01 }
      ],
      thickness: thick,
      useCenterCrease: true,
      tipChiselSlant: s * 0.032,
      colOuterRoot: isRight ? colWarmGlow : colHoney,
      colOuterTip: isRight ? colHoney : colOchre,
      colInnerRoot: colOchre,
      colInnerTip: colShadow,
      colEdge
    });

    // 1c. Rear-flank trailing ochre-gold inner robe panels (tucked cleanly inside ribbon_tail_* envelope!)
    const yRear = isRight ? -0.62 : -0.58;
    appendDieCutPaperStrip(builder, {
      stations: [
        { center: new THREE.Vector3(s * 0.065, 0.1, -0.045), normalHint: new THREE.Vector3(s * 0.55, 0.35, -0.75), halfWidth: 0.064, crease: 0.01 },
        { center: new THREE.Vector3(s * 0.085, -0.14, -0.13), normalHint: new THREE.Vector3(s * 0.58, 0.42, -0.7), halfWidth: 0.078, crease: 0.012 },
        { center: new THREE.Vector3(s * 0.098, -0.39, -0.245), normalHint: new THREE.Vector3(s * 0.56, 0.48, -0.67), halfWidth: 0.076, crease: 0.012 },
        { center: new THREE.Vector3(s * 0.102, yRear, -0.375), normalHint: new THREE.Vector3(s * 0.52, 0.54, -0.66), halfWidth: 0.056, crease: 0.008 }
      ],
      thickness: thick * 0.95,
      useCenterCrease: true,
      tipChiselSlant: -s * 0.026,
      colOuterRoot: colOchre,
      colOuterTip: colShadow.clone().lerp(colOchre, 0.55),
      colInnerRoot: colShadow,
      colInnerTip: colShadow,
      colEdge
    });
  }
}

/**
 * 2. Upper Torso & Recessed Spirit-Core Shrine Chamber (spine_chest bone)
 * Kept cleanly below neck_head (y_max = 0.245m) so hood rotations never collide with the torso collar.
 */
export function appendTorsoAndCoreChamber(builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colHoney = new THREE.Color(p.innerRobeHoney);
  const colOchre = new THREE.Color(p.innerRobeOchre);
  const colIvoryWarm = new THREE.Color(p.paperIvoryWarm);
  const colVaultDeep = new THREE.Color(p.faceShadowDeep);
  const colBronze = new THREE.Color(p.lanternBronzeDark);
  const colBrass = new THREE.Color(p.crownBronzeGold);

  const segs = 10;
  const rings = [
    { y: -0.07, rx: 0.132, rz: 0.108, zOff: -0.01 },
    { y: 0.075, rx: 0.174, rz: 0.134, zOff: 0.01 },
    { y: 0.195, rx: 0.188, rz: 0.138, zOff: 0.022 },
    { y: 0.242, rx: 0.115, rz: 0.095, zOff: 0.035 }
  ];

  const vRings: THREE.Vector3[][] = [];
  for (let r = 0; r < rings.length; r++) {
    const lv = rings[r];
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      let rz = lv.rz;
      if (Math.cos(a) > 0.42 && (r === 1 || r === 2)) {
        rz *= 0.82;
      }
      pts.push(new THREE.Vector3(Math.sin(a) * lv.rx, lv.y, Math.cos(a) * rz + lv.zOff));
    }
    vRings.push(pts);
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      const aMid = ((s + 0.5) / segs) * Math.PI * 2;
      const nOut = new THREE.Vector3(Math.sin(aMid), 0.12, Math.cos(aMid)).normalize();
      const isFront = Math.cos(aMid) > 0.35;
      const c0 = isFront && (r === 0 || r === 1) ? colVaultDeep : s % 2 === 0 ? colHoney : colOchre;
      const c1 = r === 2 ? colIvoryWarm : c0;
      builder.addQuad(0, vRings[r][s], vRings[r][sn], vRings[r + 1][sn], vRings[r + 1][s], c0, c0, c1, c1, nOut);
    }
  }

  const topC = new THREE.Vector3(0, 0.245, 0.035);
  const botC = new THREE.Vector3(0, -0.07, -0.01);
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    builder.addTri(0, topC, vRings[3][s], vRings[3][sn], colIvoryWarm, colIvoryWarm, colIvoryWarm, new THREE.Vector3(0, 1, 0));
    builder.addTri(0, botC, vRings[0][sn], vRings[0][s], colOchre, colOchre, colOchre, new THREE.Vector3(0, -1, 0));
  }

  // Recessed hexagonal bronze-framed Spirit-Core Chamber on front chest (+Z, center y = 0.08, z = 0.132)
  const chamberOuter: Array<[number, number]> = [
    [0, 0.105],
    [0.09, 0.052],
    [0.09, -0.052],
    [0, -0.105],
    [-0.09, -0.052],
    [-0.09, 0.052]
  ];
  const chamberInner: Array<[number, number]> = chamberOuter.map(([x, y]) => [x * 0.66, y * 0.66]);
  const zFront = 0.132;
  const zDeep = 0.074;
  const cy = 0.08;

  const backCenter = new THREE.Vector3(0, cy, zDeep);
  const fwd = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const o0 = new THREE.Vector3(chamberOuter[i][0], cy + chamberOuter[i][1], zFront);
    const o1 = new THREE.Vector3(chamberOuter[j][0], cy + chamberOuter[j][1], zFront);
    const b0 = new THREE.Vector3(chamberOuter[i][0] * 1.12, cy + chamberOuter[i][1] * 1.12, zFront - 0.005);
    const b1 = new THREE.Vector3(chamberOuter[j][0] * 1.12, cy + chamberOuter[j][1] * 1.12, zFront - 0.005);
    const n0 = new THREE.Vector3(chamberInner[i][0], cy + chamberInner[i][1], zDeep);
    const n1 = new THREE.Vector3(chamberInner[j][0], cy + chamberInner[j][1], zDeep);

    builder.addFlatQuad(0, b0, b1, o1, o0, i % 2 === 0 ? colBrass : colBronze, fwd);
    const wallInward = new THREE.Vector3(-(o0.x + o1.x) * 0.5, -(chamberOuter[i][1] + chamberOuter[j][1]) * 0.5, 0.85).normalize();
    builder.addQuad(0, o0, o1, n1, n0, colBronze, colBronze, colVaultDeep, colVaultDeep, wallInward);
    builder.addTri(0, backCenter, n0, n1, colVaultDeep, colVaultDeep, colVaultDeep, fwd);
  }
}

/**
 * 3. Faceted Amber-Gold Wind-Lantern Weak-Core Crystal & Origami Petals (weak_core bone)
 */
export function appendWeakCore(builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colCoreBright = new THREE.Color(p.weakCoreBright);
  const colCoreMid = new THREE.Color(p.lanternPaneGold);
  const colCoreAmber = new THREE.Color(p.weakCoreAmber);
  const colBrass = new THREE.Color(p.crownBronzeGold);
  const colBronze = new THREE.Color(p.lanternBronzeDark);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const apexFront = new THREE.Vector3(0, 0, 0.026);
  const apexBack = new THREE.Vector3(0, 0, -0.032);
  const segs = 8;
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const star = i % 2 === 0 ? 1.0 : 0.74;
    ring.push(new THREE.Vector3(Math.cos(a) * 0.064 * star, Math.sin(a) * 0.084 * star, -0.004));
  }

  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    const midDir = ring[i].clone().add(ring[j]).normalize();
    const nFront = midDir.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, 0, 0.85)).normalize();
    const nBack = midDir.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, 0, -0.85)).normalize();
    const cEdge0 = i % 2 === 0 ? colCoreMid : colCoreAmber;
    const cEdge1 = j % 2 === 0 ? colCoreMid : colCoreAmber;
    builder.addTri(2, apexFront, ring[i], ring[j], colCoreBright, cEdge0, cEdge1, nFront);
    builder.addTri(2, apexBack, ring[j], ring[i], colCoreAmber, cEdge1, cEdge0, nBack);
  }

  for (let k = 0; k < 4; k++) {
    const angle = (k + 0.5) * Math.PI * 0.5;
    const mtx = new THREE.Matrix4().makeRotationZ(angle);
    mtx.multiply(new THREE.Matrix4().makeTranslation(0.064, 0, -0.008));
    mtx.multiply(new THREE.Matrix4().makeRotationY(-0.36));
    appendDieCutPolygonPlate(builder, {
      outline: [
        [-0.016, -0.016],
        [0.024, -0.01],
        [0.036, 0.0],
        [0.024, 0.01],
        [-0.016, 0.016]
      ],
      thickness: spec.proportions.thinEdgeThickness * 0.9,
      frontCol: colBrass,
      backCol: colBronze,
      edgeCol: colEdge,
      transform: mtx
    });
  }
}

/**
 * 4. Parallel Cross-Lapel Honey-Gold Origami Chest Gates (chest_gate_l / chest_gate_r bones)
 * Parallel non-intersecting Z planes (zL = +0.004m, zR = +0.020m) form a natural kimono/stole cross-lapel
 * with 0 static intersections when closed, and swing open cleanly (~79 deg) in guardBreak with 0 arm collisions.
 */
export function appendChestGate(side: 'L' | 'R', builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colIvory = new THREE.Color(p.paperIvoryBright);
  const colHoney = new THREE.Color(p.innerRobeHoney);
  const colOchre = new THREE.Color(p.innerRobeOchre);
  const colInnerBronze = new THREE.Color(p.lanternBronzeDark);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const dir = side === 'L' ? 1 : -1;
  // Parallel Z separation guarantees 0 triangle intersections across the overlapping cross-collar seam!
  const zPlane = side === 'R' ? 0.022 : 0.006;

  // Honey-gold cross-lapel main stole fold
  const mainMtx = new THREE.Matrix4().makeTranslation(0, 0, zPlane);
  appendDieCutPolygonPlate(builder, {
    outline: [
      [0.0, 0.132],
      [dir * 0.122, 0.088],
      [dir * 0.128, -0.07],
      [dir * 0.064, -0.148],
      [0.0, -0.105]
    ],
    thickness: 0.0085,
    frontCol: side === 'R' ? colHoney : colOchre,
    backCol: colInnerBronze,
    edgeCol: colEdge,
    transform: mainMtx
  });

  // Outer ivory-white origami collar trim strip framing the honey-gold stole
  const trimMtx = new THREE.Matrix4().makeTranslation(0, 0, zPlane + 0.0078);
  appendDieCutPolygonPlate(builder, {
    outline: [
      [0.0, 0.136],
      [dir * 0.042, 0.12],
      [dir * 0.036, -0.122],
      [0.0, -0.106]
    ],
    thickness: 0.0055,
    frontCol: colIvory,
    backCol: colOchre,
    edgeCol: colEdge,
    transform: trimMtx
  });
}

/**
 * 5. Layered Origami Hood Cowl, Concave Dark Spirit Face, Glowing Gold Eyes & Bronze Wind-Crest Diadem (neck_head bone)
 * Inner nape core is ivory-shaded and hood hem stays >= +0.045m local Y so zero dark neck pillar or collar collision occurs.
 */
export function appendHeadAndHood(builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colIvory = new THREE.Color(p.paperIvoryBright);
  const colIvoryWarm = new THREE.Color(p.paperIvoryWarm);
  const colShadow = new THREE.Color(p.paperRockShadow);
  const colMask = new THREE.Color(p.faceShadowMask);
  const colMaskDeep = new THREE.Color(p.faceShadowDeep);
  const colEye = new THREE.Color(p.eyeOrigamiGlow);
  const colEyeCore = new THREE.Color(p.lanternFlameCore);
  const colCrown = new THREE.Color(p.crownBronzeGold);
  const colBronze = new THREE.Color(p.lanternBronzeDark);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  // Recessed dark slate-violet faceted spirit mask under hood shadow
  const faceCenter = new THREE.Vector3(0, 0.112, 0.088);
  const faceRing: Array<{ p: THREE.Vector3; c: THREE.Color }> = [
    { p: new THREE.Vector3(0, 0.202, 0.09), c: colMaskDeep },
    { p: new THREE.Vector3(0.078, 0.162, 0.068), c: colMask },
    { p: new THREE.Vector3(0.072, 0.078, 0.072), c: colMask },
    { p: new THREE.Vector3(0, 0.032, 0.086), c: colMaskDeep },
    { p: new THREE.Vector3(-0.072, 0.078, 0.072), c: colMask },
    { p: new THREE.Vector3(-0.078, 0.162, 0.068), c: colMask }
  ];
  const fwd = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < faceRing.length; i++) {
    const j = (i + 1) % faceRing.length;
    builder.addTri(0, faceCenter, faceRing[i].p, faceRing[j].p, colMask, faceRing[i].c, faceRing[j].c, fwd);
  }

  // Warm ivory-lined inner head core (never black from behind!)
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, 0.038, 0.005),
    p1: new THREE.Vector3(0, 0.205, -0.005),
    r0: 0.068,
    r1: 0.084,
    sides: 8,
    col0: colIvoryWarm,
    col1: colIvory,
    capStart: true,
    capEnd: true
  });

  // Two sharp upward-angled glowing warm-gold origami eyes (lanternGlowMaterial = 2)
  for (const sign of [-1, 1] as const) {
    const ex = sign * 0.04;
    const ey = 0.116;
    const ez = 0.094;
    const c = new THREE.Vector3(ex, ey, ez + 0.008);
    const inner = new THREE.Vector3(ex - sign * 0.024, ey - 0.008, ez);
    const top = new THREE.Vector3(ex + sign * 0.004, ey + 0.013, ez + 0.002);
    const outer = new THREE.Vector3(ex + sign * 0.028, ey + 0.015, ez - 0.008);
    const bot = new THREE.Vector3(ex + sign * 0.003, ey - 0.01, ez + 0.002);
    const eyeNorm = new THREE.Vector3(sign * 0.22, 0.05, 0.96).normalize();

    builder.addTri(2, c, inner, top, colEyeCore, colEye, colEye, eyeNorm);
    builder.addTri(2, c, top, outer, colEyeCore, colEye, colEye, eyeNorm);
    builder.addTri(2, c, outer, bot, colEyeCore, colEye, colEye, eyeNorm);
    builder.addTri(2, c, bot, inner, colEyeCore, colEye, colEye, eyeNorm);
  }

  // Forehead Folded Bronze Wind-Crest Diadem (#E3B258)
  const crestCenterMtx = new THREE.Matrix4().makeTranslation(0, 0.178, 0.134);
  crestCenterMtx.multiply(new THREE.Matrix4().makeRotationX(-0.18));
  appendDieCutPolygonPlate(builder, {
    outline: [
      [0, 0.034],
      [0.025, 0.004],
      [0, -0.026],
      [-0.025, 0.004]
    ],
    thickness: spec.proportions.thinEdgeThickness,
    frontCol: colCrown,
    backCol: colBronze,
    edgeCol: colEdge,
    transform: crestCenterMtx
  });

  for (const sign of [-1, 1] as const) {
    const wingMtx = new THREE.Matrix4().makeTranslation(sign * 0.021, 0.176, 0.128);
    wingMtx.multiply(new THREE.Matrix4().makeRotationY(-sign * 0.36));
    wingMtx.multiply(new THREE.Matrix4().makeRotationZ(sign * 0.18));
    appendDieCutPolygonPlate(builder, {
      outline: [
        [0, 0.013],
        [sign * 0.052, 0.026],
        [sign * 0.084, 0.011],
        [sign * 0.046, -0.009],
        [0, -0.011]
      ],
      thickness: spec.proportions.thinEdgeThickness * 0.9,
      frontCol: colCrown,
      backCol: colBronze,
      edgeCol: colEdge,
      transform: wingMtx
    });
  }

  // Layered Ivory-White Origami Hood Cowl (sweeps sleekly backward into hair & shoulder shawl, y >= 0.052m)
  for (const sign of [-1, 1] as const) {
    appendDieCutPaperStrip(builder, {
      stations: [
        {
          center: new THREE.Vector3(sign * 0.054, 0.212, 0.14),
          normalHint: new THREE.Vector3(sign * 0.42, 0.72, 0.55),
          halfWidth: 0.068,
          crease: 0.008
        },
        {
          center: new THREE.Vector3(sign * 0.086, 0.25, 0.032),
          normalHint: new THREE.Vector3(sign * 0.58, 0.76, 0.15),
          halfWidth: 0.096,
          crease: 0.012
        },
        {
          center: new THREE.Vector3(sign * 0.088, 0.205, -0.095),
          normalHint: new THREE.Vector3(sign * 0.54, 0.58, -0.6),
          halfWidth: 0.098,
          crease: 0.012
        },
        {
          center: new THREE.Vector3(sign * 0.072, 0.082, -0.175),
          normalHint: new THREE.Vector3(sign * 0.44, 0.26, -0.85),
          halfWidth: 0.084,
          crease: 0.008
        }
      ],
      thickness: spec.proportions.paperEdgeThickness,
      useCenterCrease: true,
      colOuterRoot: colIvory,
      colOuterTip: colIvoryWarm,
      colInnerRoot: colShadow,
      colInnerTip: colShadow,
      colEdge
    });

    // Sleek side-cheek cowl flap stopping cleanly above shoulder line (y >= 0.052m)
    appendDieCutPaperStrip(builder, {
      stations: [
        {
          center: new THREE.Vector3(sign * 0.098, 0.192, 0.09),
          normalHint: new THREE.Vector3(sign * 0.88, 0.22, 0.38),
          halfWidth: 0.046
        },
        {
          center: new THREE.Vector3(sign * 0.122, 0.118, 0.035),
          normalHint: new THREE.Vector3(sign * 0.92, 0.08, 0.3),
          halfWidth: 0.054
        },
        {
          center: new THREE.Vector3(sign * 0.116, 0.055, -0.035),
          normalHint: new THREE.Vector3(sign * 0.88, -0.04, 0.22),
          halfWidth: 0.044
        }
      ],
      thickness: spec.proportions.paperEdgeThickness * 0.92,
      useCenterCrease: false,
      tipChiselSlant: sign * 0.014,
      colOuterRoot: colIvory,
      colOuterTip: colIvoryWarm,
      colInnerRoot: colShadow,
      colInnerTip: colShadow,
      colEdge
    });
  }

  // Central peaked crown ridge origami hood crest
  appendDieCutPaperStrip(builder, {
    stations: [
      {
        center: new THREE.Vector3(0, 0.228, 0.16),
        normalHint: new THREE.Vector3(0, 0.84, 0.54),
        halfWidth: 0.056,
        crease: 0.016
      },
      {
        center: new THREE.Vector3(0, 0.292, 0.03),
        normalHint: new THREE.Vector3(0, 0.98, 0.18),
        halfWidth: 0.084,
        crease: 0.02
      },
      {
        center: new THREE.Vector3(0, 0.262, -0.108),
        normalHint: new THREE.Vector3(0, 0.82, -0.57),
        halfWidth: 0.082,
        crease: 0.018
      },
      {
        center: new THREE.Vector3(0, 0.125, -0.2),
        normalHint: new THREE.Vector3(0, 0.42, -0.9),
        halfWidth: 0.072,
        crease: 0.012
      }
    ],
    thickness: spec.proportions.paperEdgeThickness * 1.05,
    useCenterCrease: true,
    colOuterRoot: colEdge,
    colOuterTip: colIvory,
    colInnerRoot: colShadow,
    colInnerTip: colShadow,
    colEdge
  });
}

/**
 * 6. Sleek Wind-Swept Rectangular Die-Cut Paper Hair Clusters (hair_stream_l, hair_stream_c, hair_stream_r bones)
 * Flows backward along the slipstream with S-curve wave and unequal lengths (no front sunburst spikes).
 */
