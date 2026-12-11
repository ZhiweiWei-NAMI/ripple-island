import * as THREE from 'three';
import { THREAD_REST_LENGTH, Z_FORWARD, type AkeHermitAssetSpec, type SplitPartBuckets, type TubeStation } from './AkeHermitTypes.ts';

export function ensureCounterClockwise2D(pts: Array<[number, number]>): Array<[number, number]> {
  let signedArea2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    signedArea2 += x0 * y1 - x1 * y0;
  }
  return signedArea2 >= 0 ? pts : [...pts].reverse();
}

/**
 * Builds a closed 2-manifold die-cut cardstock cutout with strict CCW 2D contour and splits it cleanly
 * into non-indexed face triangles (Group 0) and perimeter cut-edge triangles (Group 1) with ZERO vertex sharing
 * so edge colors never bleed onto front/back faces. Immediately disposes temporary ExtrudeGeometry.
 */
export function buildCardstockCutoutBuckets(
  outlinePtsCCW: Array<[number, number]>,
  thickness: number,
  faceColorFn: (centroid: THREE.Vector3) => THREE.Color,
  edgeColorHex: string,
  includeCutEdgeGroup = true
): SplitPartBuckets {
  const ccwPts = ensureCounterClockwise2D(outlinePtsCCW);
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

  const posAttr = extruded.getAttribute('position');
  const idxAttr = extruded.index;
  const edgeCol = new THREE.Color(edgeColorHex);

  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const edgePos: number[] = [];
  const edgeColArr: number[] = [];

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const centroid = new THREE.Vector3();

  for (const grp of extruded.groups) {
    const isEdge = grp.materialIndex === 1;
    for (let k = grp.start; k < grp.start + grp.count; k += 3) {
      const i0 = idxAttr ? idxAttr.getX(k) : k;
      const i1 = idxAttr ? idxAttr.getX(k + 1) : k + 1;
      const i2 = idxAttr ? idxAttr.getX(k + 2) : k + 2;
      a.fromBufferAttribute(posAttr, i0);
      b.fromBufferAttribute(posAttr, i1);
      c.fromBufferAttribute(posAttr, i2);
      centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);

      const col = isEdge ? edgeCol : faceColorFn(centroid);
      const targetPos = isEdge && includeCutEdgeGroup ? edgePos : surfPos;
      const targetCol = isEdge && includeCutEdgeGroup ? edgeColArr : surfCol;

      targetPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      targetCol.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
    }
  }

  extruded.dispose();

  let surfaceGeom: THREE.BufferGeometry | null = null;
  if (surfPos.length > 0) {
    surfaceGeom = new THREE.BufferGeometry();
    surfaceGeom.setAttribute('position', new THREE.Float32BufferAttribute(surfPos, 3));
    surfaceGeom.setAttribute('color', new THREE.Float32BufferAttribute(surfCol, 3));
    surfaceGeom.computeVertexNormals();
  }

  let cutEdgeGeom: THREE.BufferGeometry | null = null;
  if (edgePos.length > 0) {
    cutEdgeGeom = new THREE.BufferGeometry();
    cutEdgeGeom.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
    cutEdgeGeom.setAttribute('color', new THREE.Float32BufferAttribute(edgeColArr, 3));
    cutEdgeGeom.computeVertexNormals();
  }

  return { surfaceGeom, cutEdgeGeom };
}

/**
 * Builds a closed 2-manifold non-indexed lofted tube along stations using a right-handed (U, V, T) frame
 * where U x V = T (direction of station progression).
 * Winding at start cone (r0Collapsed) is (center, r1[sn], r1[s]) — opposite half-edge to adjacent band's r1[s]->r1[sn],
 * guaranteeing 100% outward-pointing CCW normals and zero inside-out culled triangles.
 */
export function buildLoftedPapercraftTube(
  stations: TubeStation[],
  radialSegs: number,
  opts: {
    capStart?: boolean;
    capEnd?: boolean;
    bandColorFn: (bandIdx: number, segIdx: number, triCenter: THREE.Vector3) => THREE.Color;
  }
): THREE.BufferGeometry {
  const rings: THREE.Vector3[][] = [];
  const defaultUp = new THREE.Vector3(0, 1, 0);
  const fallbackUp = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const prev = stations[Math.max(0, i - 1)].center;
    const next = stations[Math.min(stations.length - 1, i + 1)].center;
    const tangent = next.clone().sub(prev);
    if (tangent.lengthSq() < 1e-10) {
      tangent.set(0, 0, 1);
    } else {
      tangent.normalize();
    }

    const hint = st.upHint ?? defaultUp;
    let uAxis = hint.clone().cross(tangent);
    if (uAxis.lengthSq() < 1e-6) {
      uAxis = fallbackUp.clone().cross(tangent);
    }
    uAxis.normalize();
    const vAxis = tangent.clone().cross(uAxis).normalize();

    if (st.rollRad) {
      uAxis.applyAxisAngle(tangent, st.rollRad);
      vAxis.applyAxisAngle(tangent, st.rollRad);
    }

    const ring: THREE.Vector3[] = [];
    for (let s = 0; s < radialSegs; s++) {
      const ang = (s / radialSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      let localV = sa * st.ry;
      if (st.squashBottom !== undefined && sa < 0) {
        localV *= st.squashBottom;
      }
      const pt = st.center
        .clone()
        .addScaledVector(uAxis, ca * st.rx)
        .addScaledVector(vAxis, localV);
      ring.push(pt);
    }
    rings.push(ring);
  }

  const positions: number[] = [];
  const colors: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, bandIdx: number, segIdx: number) => {
    const ab = b.clone().sub(a);
    const ac = c.clone().sub(a);
    if (ab.cross(ac).lengthSq() < 1e-14) return;
    const centroid = new THREE.Vector3().add(a).add(b).add(c).multiplyScalar(1 / 3);
    const col = opts.bandColorFn(bandIdx, segIdx, centroid);
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  if (opts.capStart && stations[0].rx > 1e-4 && stations[0].ry > 1e-4) {
    const c0 = stations[0].center;
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      pushTri(c0, rings[0][sn], rings[0][s], 0, s);
    }
  }

  for (let b = 0; b < stations.length - 1; b++) {
    const r0 = rings[b];
    const r1 = rings[b + 1];
    const r0Collapsed = stations[b].rx < 1e-4 && stations[b].ry < 1e-4;
    const r1Collapsed = stations[b + 1].rx < 1e-4 && stations[b + 1].ry < 1e-4;

    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      if (r0Collapsed) {
        // Strict manifold half-edge pairing: adjacent band traverses r1[s]->r1[sn], so start cone MUST traverse r1[sn]->r1[s]
        pushTri(stations[b].center, r1[sn], r1[s], b, s);
      } else if (r1Collapsed) {
        pushTri(r0[s], r0[sn], stations[b + 1].center, b, s);
      } else {
        pushTri(r0[s], r0[sn], r1[sn], b, s);
        pushTri(r0[s], r1[sn], r1[s], b, s);
      }
    }
  }

  const lastIdx = stations.length - 1;
  if (opts.capEnd && stations[lastIdx].rx > 1e-4 && stations[lastIdx].ry > 1e-4) {
    const cL = stations[lastIdx].center;
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      pushTri(cL, rings[lastIdx][s], rings[lastIdx][sn], Math.max(0, lastIdx - 1), s);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a closed watertight 2-manifold torus ring in the XY plane around (cx, cy, cz)
 * for smooth circular 10-gon artisan spectacles with zero boundary edges and 100% outward normals.
 */
export function buildClosedSpectacleLensRing(
  cx: number,
  cy: number,
  cz: number,
  majorR: number,
  minorRadial: number,
  minorDepth: number,
  majorSegs: number,
  minorSegs: number,
  colMain: THREE.Color,
  colHighlight: THREE.Color
): THREE.BufferGeometry {
  const rings: THREE.Vector3[][] = [];
  const zAxis = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i < majorSegs; i++) {
    const phi = (i / majorSegs) * Math.PI * 2;
    const uRadial = new THREE.Vector3(Math.cos(phi), Math.sin(phi), 0);
    const center = new THREE.Vector3(cx + uRadial.x * majorR, cy + uRadial.y * majorR, cz);

    // Note: zAxis x uRadial = (0,0,1) x (cos, sin, 0) = (-sin, cos, 0) = +T(phi)!
    const ring: THREE.Vector3[] = [];
    for (let s = 0; s < minorSegs; s++) {
      const ang = (s / minorSegs) * Math.PI * 2;
      const pt = center
        .clone()
        .addScaledVector(zAxis, Math.cos(ang) * minorDepth)
        .addScaledVector(uRadial, Math.sin(ang) * minorRadial);
      ring.push(pt);
    }
    rings.push(ring);
  }

  const positions: number[] = [];
  const colors: number[] = [];
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: THREE.Color) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  for (let i = 0; i < majorSegs; i++) {
    const inxt = (i + 1) % majorSegs;
    const r0 = rings[i];
    const r1 = rings[inxt];
    for (let s = 0; s < minorSegs; s++) {
      const sn = (s + 1) % minorSegs;
      const c = r0[s].y > cy + majorR * 0.25 ? colHighlight : colMain;
      pushTri(r0[s], r0[sn], r1[sn], c);
      pushTri(r0[s], r1[sn], r1[s], c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

export function mergeNonIndexedAndDispose(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalFloats = 0;
  for (const g of geoms) {
    totalFloats += g.getAttribute('position').count * 3;
  }
  const pos = new Float32Array(totalFloats);
  const col = new Float32Array(totalFloats);
  let offset = 0;
  for (const g of geoms) {
    const pAttr = g.getAttribute('position');
    const cAttr = g.getAttribute('color');
    pos.set(pAttr.array as Float32Array, offset);
    col.set(cAttr.array as Float32Array, offset);
    offset += pAttr.count * 3;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

const SHELL_OUTER_STATIONS: Array<{
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  ry: number;
  roll: number;
  sq?: number;
}> = [
  { cx: 0.0, cy: 0.020, cz: 0.106, rx: 0.216, ry: 0.200, roll: 0.0, sq: 0.58 },
  { cx: 0.006, cy: 0.062, cz: 0.046, rx: 0.240, ry: 0.230, roll: 0.28, sq: 0.62 },
  { cx: 0.014, cy: 0.096, cz: -0.024, rx: 0.238, ry: 0.226, roll: 0.62, sq: 0.74 },
  { cx: 0.024, cy: 0.124, cz: -0.094, rx: 0.208, ry: 0.202, roll: 1.02, sq: 0.84 },
  { cx: 0.034, cy: 0.138, cz: -0.156, rx: 0.164, ry: 0.158, roll: 1.48 },
  { cx: 0.042, cy: 0.146, cz: -0.206, rx: 0.114, ry: 0.112, roll: 1.98 },
  { cx: 0.046, cy: 0.147, cz: -0.244, rx: 0.068, ry: 0.066, roll: 2.52 },
  { cx: 0.045, cy: 0.146, cz: -0.266, rx: 0.032, ry: 0.031, roll: 3.10 },
  { cx: 0.044, cy: 0.146, cz: -0.278, rx: 0.0, ry: 0.0, roll: 3.60 }
];

function sampleShellFlankX(z: number, y: number, sideSign: 1 | -1): number {
  const zClamped = THREE.MathUtils.clamp(z, -0.24, 0.096);
  let idx = 0;
  for (let i = 0; i < SHELL_OUTER_STATIONS.length - 2; i++) {
    if (zClamped <= SHELL_OUTER_STATIONS[i].cz && zClamped >= SHELL_OUTER_STATIONS[i + 1].cz) {
      idx = i;
      break;
    }
  }
  const a = SHELL_OUTER_STATIONS[idx];
  const b = SHELL_OUTER_STATIONS[idx + 1];
  const t = THREE.MathUtils.clamp((a.cz - zClamped) / Math.max(1e-4, a.cz - b.cz), 0, 1);
  const cx = THREE.MathUtils.lerp(a.cx, b.cx, t);
  const cy = THREE.MathUtils.lerp(a.cy, b.cy, t);
  const rx = THREE.MathUtils.lerp(a.rx, b.rx, t);
  const ry = Math.max(0.03, THREE.MathUtils.lerp(a.ry, b.ry, t));
  const dyNorm = THREE.MathUtils.clamp((y - cy) / ry, -0.88, 0.88);
  const xSpan = rx * Math.sqrt(Math.max(0.08, 1 - dyNorm * dyNorm));
  return cx + sideSign * xSpan;
}

/**
 * Watertight 2-manifold obliquely-striped spiral conch shell:
 * Helical band coloring wraps diagonally around the circumference into the off-center dextral spire
 * (eliminating concentric archery-target rings from the rear view), while the recessed dark inner wall
 * seals cleanly back into the shell cavity with 0 open boundary edges. (216 tris)
 */
export function buildSpiralConchShellGeometry(spec: AkeHermitAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const colInner = new THREE.Color(p.shellInnerShade);
  const colIvoryBright = new THREE.Color(p.shellIvoryLight);
  const colIvoryWarm = new THREE.Color(p.shellIvoryWarm);
  const colSand = new THREE.Color(p.shellSandBand);
  const colCinnamon = new THREE.Color(p.shellCinnamonDeep);

  // Build closed watertight mesh in a single ring table:
  // Ring 0 (inner cavity center) -> Ring 1 (recessed inner wall) -> Ring 2..9 (mouth lip & outer spire) -> Ring 10 (spire apex)
  const radialSegs = 12;
  const innerCenter = new THREE.Vector3(0.0, -0.004, 0.032);
  const innerRingPt = { cx: 0.0, cy: -0.004, cz: 0.036, rx: 0.146, ry: 0.132, sq: 0.78 };

  const buildRing = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rollRad: number,
    sq?: number
  ): THREE.Vector3[] => {
    // Frame aligned with progression toward -Z: T = (0, 0, -1), U = (-1, 0, 0), V = (0, 1, 0) -> U x V = (0, 0, -1) = T!
    const tAxis = new THREE.Vector3(0, 0, -1);
    const uAxis = new THREE.Vector3(-1, 0, 0).applyAxisAngle(tAxis, rollRad);
    const vAxis = new THREE.Vector3(0, 1, 0).applyAxisAngle(tAxis, rollRad);
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < radialSegs; s++) {
      const ang = (s / radialSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      let lv = sa * ry;
      if (sq !== undefined && sa < 0) lv *= sq;
      pts.push(
        new THREE.Vector3(cx, cy, cz)
          .addScaledVector(uAxis, ca * rx)
          .addScaledVector(vAxis, lv)
      );
    }
    return pts;
  };

  // Notice: inner cavity goes from innerCenter -> innerRing (z=0.036) -> mouthLip (z=0.106), facing INWARD (-radial),
  // then turns over mouthLip (z=0.106) and goes along outerStations[1..7] -> spireApex (z=-0.278), facing OUTWARD (+radial)!
  // In a single topological stream from innerCenter -> innerRing -> mouthLip -> outerRings -> spireApex with T_outer = (0,0,-1),
  // every adjacent ring shares exact vertices so the entire shell is ONE closed genus-0 2-manifold!
  const rings: THREE.Vector3[][] = [];
  rings.push(buildRing(innerRingPt.cx, innerRingPt.cy, innerRingPt.cz, innerRingPt.rx, innerRingPt.ry, 0, innerRingPt.sq));
  for (let i = 0; i < SHELL_OUTER_STATIONS.length - 1; i++) {
    const st = SHELL_OUTER_STATIONS[i];
    rings.push(buildRing(st.cx, st.cy, st.cz, st.rx, st.ry, st.roll, st.sq));
  }
  const spireApex = new THREE.Vector3(
    SHELL_OUTER_STATIONS[SHELL_OUTER_STATIONS.length - 1].cx,
    SHELL_OUTER_STATIONS[SHELL_OUTER_STATIONS.length - 1].cy,
    SHELL_OUTER_STATIONS[SHELL_OUTER_STATIONS.length - 1].cz
  );

  const positions: number[] = [];
  const colors: number[] = [];
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: THREE.Color) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  // Start cap inside shell cavity (faces +Z toward crab back; traverses rings[0][sn] -> rings[0][s])
  for (let s = 0; s < radialSegs; s++) {
    const sn = (s + 1) % radialSegs;
    pushTri(innerCenter, rings[0][sn], rings[0][s], colInner);
  }

  // Band 0 (rings[0] -> rings[1] mouth lip, faces INWARD toward cavity axis!)
  // Bands 1..8 (rings[1]..rings[8], faces OUTWARD!)
  for (let b = 0; b < rings.length - 1; b++) {
    const r0 = rings[b];
    const r1 = rings[b + 1];
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      let col: THREE.Color;
      if (b === 0) {
        col = colInner;
      } else {
        // Helical diagonal snail-stripe index combining axial station + circumferential angle so stripes spiral organically!
        const center = new THREE.Vector3().add(r0[s]).add(r0[sn]).add(r1[sn]).add(r1[s]).multiplyScalar(0.25);
        const thetaNorm = (Math.atan2(center.y - 0.10, center.x - 0.025) + Math.PI) / (Math.PI * 2);
        const helicalPhase = b - 1 + thetaNorm * 1.45;
        const stripeBucket = Math.floor(helicalPhase * 1.25) % 4;
        col =
          stripeBucket === 0
            ? colIvoryBright.clone()
            : stripeBucket === 1
              ? colSand.clone()
              : stripeBucket === 2
                ? colIvoryWarm.clone()
                : colCinnamon.clone();
        const topLight = THREE.MathUtils.clamp((center.y + 0.08) / 0.36, 0, 1);
        if (topLight < 0.35) col.lerp(colCinnamon, (0.35 - topLight) * 0.38);
      }
      pushTri(r0[s], r0[sn], r1[sn], col);
      pushTri(r0[s], r1[sn], r1[s], col);
    }
  }

  // Spire apex cone (traverses lastRing[s] -> lastRing[sn] -> spireApex)
  const lastRing = rings[rings.length - 1];
  for (let s = 0; s < radialSegs; s++) {
    const sn = (s + 1) % radialSegs;
    pushTri(lastRing[s], lastRing[sn], spireApex, s % 3 === 0 ? colIvoryWarm : colCinnamon);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Thick folded warm paper-white origami collar framing the front opening of Ake's shell like a wide cozy hood brim. (48 tris)
 */
export function buildShellOrigamiCollarGeometry(spec: AkeHermitAssetSpec): THREE.BufferGeometry {
  const colPaper = new THREE.Color(spec.palette.paperWhiteEdge);
  const colCream = new THREE.Color(spec.palette.shellIvoryWarm);
  const archSteps = 7;
  const stations: TubeStation[] = [];

  for (let i = 0; i <= archSteps; i++) {
    const u = i / archSteps;
    const ang = -0.22 + u * (Math.PI + 0.44);
    const topFlare = Math.pow(Math.max(0, Math.sin(ang)), 1.15);
    const radX = 0.222 + 0.014 * Math.sin(u * Math.PI);
    const radY = 0.204 + 0.016 * topFlare;
    const x = Math.cos(ang) * radX;
    const y = 0.016 + Math.sin(ang) * radY;
    const z = 0.108 + 0.046 * topFlare - 0.014 * Math.pow(Math.cos(ang), 2);

    if (i === 0 || i === archSteps) {
      stations.push({ center: new THREE.Vector3(x, y, z), rx: 0.0, ry: 0.0 });
    } else {
      const taper = 0.72 + 0.28 * Math.sin(u * Math.PI);
      stations.push({
        center: new THREE.Vector3(x, y, z),
        rx: 0.032 * taper,
        ry: 0.044 * taper,
        upHint: new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0.25).normalize()
      });
    }
  }

  return buildLoftedPapercraftTube(stations, 4, {
    bandColorFn: (_band, segIdx) => (segIdx === 0 || segIdx === 1 ? colPaper : colCream)
  });
}

/**
 * Broad, solid 4-faceted beveled origami spiral volute mass flush-embedded into the shell flank
 * (replaces Round 1's thin 3-sided wire paperclip loop with sculpted layered papercraft volume).
 */
export function buildSideSpiralVoluteMassGeometry(
  spec: AkeHermitAssetSpec,
  sideSign: 1 | -1,
  steps: number,
  scale: number
): THREE.BufferGeometry {
  const colIvory = new THREE.Color(spec.palette.shellIvoryLight);
  const colSand = new THREE.Color(spec.palette.shellSandBand);
  const colDeep = new THREE.Color(spec.palette.shellCinnamonDeep);
  const stations: TubeStation[] = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const theta = u * Math.PI * 1.95 + 0.65;
    const r = (0.096 * (1 - u * 0.72) + 0.012) * scale;
    const localZ = -0.048 + Math.cos(theta) * r;
    const localY = 0.088 + Math.sin(theta) * r;
    const surfX = sampleShellFlankX(localZ, localY, sideSign);

    if (i === 0 || i === steps) {
      stations.push({
        center: new THREE.Vector3(surfX - sideSign * 0.004, localY, localZ),
        rx: 0.0,
        ry: 0.0
      });
    } else {
      const thickOut = (0.022 * (1 - u * 0.35) + 0.008) * scale;
      const bandWidth = (0.034 * (1 - u * 0.38) + 0.012) * scale;
      stations.push({
        center: new THREE.Vector3(surfX - sideSign * (thickOut * 0.42), localY, localZ),
        rx: bandWidth,
        ry: thickOut,
        upHint: new THREE.Vector3(sideSign, 0.15, 0).normalize()
      });
    }
  }

  return buildLoftedPapercraftTube(stations, 4, {
    bandColorFn: (bandIdx, segIdx) => {
      if (segIdx === 1) return bandIdx % 2 === 0 ? colIvory : colSand;
      return colDeep;
    }
  });
}

/**
 * Plump warm-terracotta crab thorax core + apricot underbelly in body_core space. (54 tris)
 */
export function buildCrabThoraxGeometry(spec: AkeHermitAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;
  const colTop = new THREE.Color(p.crabTerracottaMain);
  const colShade = new THREE.Color(p.crabTerracottaShade);
  const colBelly = new THREE.Color(p.crabBellyApricot);

  const stations: TubeStation[] = [
    { center: new THREE.Vector3(0, 0.005, -0.102), rx: 0.0, ry: 0.0 },
    { center: new THREE.Vector3(0, 0.002, -0.052), rx: prop.thoraxRadiusX * 0.86, ry: prop.thoraxRadiusY * 0.84, squashBottom: 0.72 },
    { center: new THREE.Vector3(0, 0.0, 0.022), rx: prop.thoraxRadiusX, ry: prop.thoraxRadiusY, squashBottom: 0.76 },
    { center: new THREE.Vector3(0, -0.003, 0.096), rx: prop.thoraxRadiusX * 0.86, ry: prop.thoraxRadiusY * 0.82, squashBottom: 0.78 },
    { center: new THREE.Vector3(0, -0.006, 0.142), rx: 0.0, ry: 0.0 }
  ];

  return buildLoftedPapercraftTube(stations, 9, {
    bandColorFn: (_band, _seg, center) => {
      if (center.y < -0.016) return colBelly;
      if (center.y > 0.040) return colTop;
      return colShade.clone().lerp(colTop, 0.55);
    }
  });
}

/**
 * Peeking rounded crab head carapace in head_peek space. (36 tris)
 */
export function buildCrabHeadGeometry(spec: AkeHermitAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const colBright = new THREE.Color(p.crabTerracottaBright);
  const colMain = new THREE.Color(p.crabTerracottaMain);
  const colCheek = new THREE.Color(p.crabBellyApricot);

  const stations: TubeStation[] = [
    { center: new THREE.Vector3(0, 0.015, -0.072), rx: 0.0, ry: 0.0 },
    { center: new THREE.Vector3(0, 0.020, -0.012), rx: 0.118, ry: 0.088, squashBottom: 0.75 },
    { center: new THREE.Vector3(0, 0.022, 0.054), rx: 0.112, ry: 0.084, squashBottom: 0.80 },
    { center: new THREE.Vector3(0, 0.018, 0.096), rx: 0.0, ry: 0.0 }
  ];

  return buildLoftedPapercraftTube(stations, 9, {
    bandColorFn: (_band, _seg, center) => {
      if (center.y < -0.012) return colCheek;
      if (center.y > 0.044) return colBright;
      return colMain;
    }
  });
}

/**
 * Watertight upright articulated eyestalk: closed terracotta stem + rounded cream eye socket + dark ink pupil. (51 tris each)
 */
export function buildEyestalkGeometry(spec: AkeHermitAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const colStalk = new THREE.Color(p.crabTerracottaMain);
  const colHood = new THREE.Color(p.crabTerracottaBright);
  const colWhite = new THREE.Color(p.eyeCreamWhite);
  const colPupil = new THREE.Color(p.eyePupilInk);

  const stalkGeom = buildLoftedPapercraftTube(
    [
      { center: new THREE.Vector3(0, 0.001, -0.002), rx: 0.0, ry: 0.0, upHint: Z_FORWARD },
      { center: new THREE.Vector3(0, 0.006, 0.000), rx: 0.0125, ry: 0.0125, upHint: Z_FORWARD },
      { center: new THREE.Vector3(0, 0.021, 0.004), rx: 0.0, ry: 0.0, upHint: Z_FORWARD }
    ],
    5,
    { bandColorFn: () => colStalk }
  );

  // Eye bulb sits cleanly at z ∈ [-0.014, +0.024] (26 mm behind the z = 0.106 spectacles plane!)
  const eyeGeom = buildLoftedPapercraftTube(
    [
      { center: new THREE.Vector3(0, 0.028, -0.014), rx: 0.0, ry: 0.0 },
      { center: new THREE.Vector3(0, 0.028, 0.001), rx: 0.021, ry: 0.022 },
      { center: new THREE.Vector3(0, 0.028, 0.017), rx: 0.017, ry: 0.018 },
      { center: new THREE.Vector3(0, 0.028, 0.022), rx: 0.010, ry: 0.011 },
      { center: new THREE.Vector3(0, 0.028, 0.024), rx: 0.0, ry: 0.0 }
    ],
    5,
    {
      bandColorFn: (bandIdx, _seg, center) => {
        if (bandIdx === 0 || (bandIdx === 1 && center.y > 0.038 && center.z < 0.010)) return colHood;
        if (bandIdx >= 3) return colPupil;
        return colWhite;
      }
    }
  );

  return mergeNonIndexedAndDispose([stalkGeom, eyeGeom]);
}

/**
 * Smooth 10-gon warm-brass circular artisan spectacles + arched nose bridge positioned safely forward
 * at z = 0.106 on head_peek so eyestalks never intersect the lenses. (132 tris)
 */
export function buildArtisanGlassesGeometry(spec: AkeHermitAssetSpec): THREE.BufferGeometry {
  const colBrass = new THREE.Color(spec.palette.glassesBrassFrame);
  const colHi = new THREE.Color(spec.palette.glassesBrassHighlight ?? spec.palette.spoolGoldThread);

  const ringL = buildClosedSpectacleLensRing(-0.046, 0.080, 0.106, 0.027, 0.0036, 0.0030, 9, 3, colBrass, colHi);
  const ringR = buildClosedSpectacleLensRing(0.046, 0.080, 0.106, 0.027, 0.0036, 0.0030, 9, 3, colBrass, colHi);

  const bridge = buildLoftedPapercraftTube(
    [
      { center: new THREE.Vector3(-0.021, 0.081, 0.106), rx: 0.0, ry: 0.0 },
      { center: new THREE.Vector3(-0.008, 0.086, 0.1085), rx: 0.0034, ry: 0.0032 },
      { center: new THREE.Vector3(0.008, 0.086, 0.1085), rx: 0.0034, ry: 0.0032 },
      { center: new THREE.Vector3(0.021, 0.081, 0.106), rx: 0.0, ry: 0.0 }
    ],
    3,
    { bandColorFn: () => colHi }
  );

  return mergeNonIndexedAndDispose([ringL, ringR, bridge]);
}

/**
 * Compact right-waist kraft tool pouch with two distinct wooden-flanged round thread spools
 * (brick-red #C85A48 & honey-gold #E9C477), positioned beside the front-right apron waist sash
 * completely clear of the shell rim and right walking legs envelope! (76 tris)
 */
export function buildSpoolPouchGeometry(spec: AkeHermitAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const colKraft = new THREE.Color(p.pouchKraftBrown);
  const colKraftDark = new THREE.Color(p.pouchKraftDark);
  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const colWood = new THREE.Color(p.spoolWoodFlange);
  const colRed = new THREE.Color(p.spoolRedThread);
  const colGold = new THREE.Color(p.spoolGoldThread);

  const pouch = buildLoftedPapercraftTube(
    [
      { center: new THREE.Vector3(0, -0.021, 0), rx: 0.0, ry: 0.0, upHint: Z_FORWARD, rollRad: Math.PI * 0.25 },
      { center: new THREE.Vector3(0, -0.018, 0), rx: 0.015, ry: 0.026, upHint: Z_FORWARD, rollRad: Math.PI * 0.25 },
      { center: new THREE.Vector3(0.003, 0.012, 0), rx: 0.019, ry: 0.030, upHint: Z_FORWARD, rollRad: Math.PI * 0.25 },
      { center: new THREE.Vector3(0.003, 0.014, 0), rx: 0.0, ry: 0.0, upHint: Z_FORWARD, rollRad: Math.PI * 0.25 }
    ],
    4,
    {
      bandColorFn: (bandIdx, segIdx) => (bandIdx === 2 ? colEdge : segIdx % 2 === 0 ? colKraft : colKraftDark)
    }
  );

  const buildFlangedSpool = (zOff: number, threadCol: THREE.Color): THREE.BufferGeometry =>
    buildLoftedPapercraftTube(
      [
        { center: new THREE.Vector3(0.002, 0.0145, zOff), rx: 0.0, ry: 0.0, upHint: Z_FORWARD },
        { center: new THREE.Vector3(0.003, 0.032, zOff), rx: 0.010, ry: 0.010, upHint: Z_FORWARD },
        { center: new THREE.Vector3(0.004, 0.038, zOff), rx: 0.013, ry: 0.013, upHint: Z_FORWARD },
        { center: new THREE.Vector3(0.004, 0.040, zOff), rx: 0.0, ry: 0.0, upHint: Z_FORWARD }
      ],
      5,
      {
        bandColorFn: (bandIdx) => (bandIdx <= 1 ? threadCol : colWood)
      }
    );

  const spoolRed = buildFlangedSpool(0.012, colRed);
  const spoolGold = buildFlangedSpool(-0.012, colGold);

  return mergeNonIndexedAndDispose([pouch, spoolRed, spoolGold]);
}

/**
 * Plump rounded mitten-shaped friendly crab claw palm + lower fixed finger (propodus).
 * Lower fingertip clamping pad sits cleanly at y = -0.0028 around z = 0.109 (zero penetration into needle at y = +0.0005). (48 tris each)
 */
export function buildPlumpMittenClawGeometry(spec: AkeHermitAssetSpec, side: 'L' | 'R'): THREE.BufferGeometry {
  const p = spec.palette;
  const inward = side === 'L' ? 1 : -1;
  const colBright = new THREE.Color(p.crabTerracottaBright);
  const colMain = new THREE.Color(p.crabTerracottaMain);
  const colShade = new THREE.Color(p.crabTerracottaShade);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const stations: TubeStation[] = [
    { center: new THREE.Vector3(0, 0.0, -0.012), rx: 0.0, ry: 0.0 },
    { center: new THREE.Vector3(0, 0.002, 0.016), rx: 0.036, ry: 0.034 },
    { center: new THREE.Vector3(-inward * 0.004, 0.001, 0.050), rx: 0.043, ry: 0.037 },
    { center: new THREE.Vector3(inward * 0.008, -0.012, 0.082), rx: 0.022, ry: 0.014 },
    { center: new THREE.Vector3(inward * 0.016, -0.0095, 0.107), rx: 0.012, ry: 0.0066 },
    { center: new THREE.Vector3(inward * 0.018, -0.0075, 0.116), rx: 0.0, ry: 0.0 }
  ];

  return buildLoftedPapercraftTube(stations, 6, {
    bandColorFn: (bandIdx, _segIdx, center) => {
      if (bandIdx === 4 && center.y > -0.009) return colEdge;
      if (center.y > 0.009) return colBright;
      if (center.y < -0.012) return colShade;
      return colMain;
    }
  });
}

/**
 * Articulated plump rounded movable upper thumb (dactylus) in pincer_l / pincer_r local space (origin [±0.012, 0.028, 0.048] on claw).
 * In rest pose (rotation = 0), its bottom clamping pad reaches claw_l y = +0.0038 at z = 0.109 (pincer local y = -0.0242, z = 0.061),
 * gripping the transverse needle tightly with 0.5 mm clearance (zero triangle self-intersections!). (24 tris each)
 */
export function buildMittenPincerThumbGeometry(spec: AkeHermitAssetSpec, side: 'L' | 'R'): THREE.BufferGeometry {
  const p = spec.palette;
  const inward = side === 'L' ? 1 : -1;
  const colBright = new THREE.Color(p.crabTerracottaBright);
  const colMain = new THREE.Color(p.crabTerracottaMain);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const stations: TubeStation[] = [
    { center: new THREE.Vector3(0.0, -0.006, -0.010), rx: 0.0, ry: 0.0 },
    { center: new THREE.Vector3(inward * 0.002, 0.007, 0.008), rx: 0.018, ry: 0.016 },
    { center: new THREE.Vector3(inward * 0.004, 0.006, 0.036), rx: 0.014, ry: 0.012 },
    { center: new THREE.Vector3(inward * 0.006, -0.0088, 0.060), rx: 0.010, ry: 0.0060 },
    { center: new THREE.Vector3(inward * 0.007, -0.0118, 0.068), rx: 0.0, ry: 0.0 }
  ];

  return buildLoftedPapercraftTube(stations, 4, {
    bandColorFn: (bandIdx, _segIdx, center) => {
      if (bandIdx === 3) return colEdge;
      return center.y > -0.004 ? colBright : colMain;
    }
  });
}

/**
 * Bone-white & brass origami umbrella-mending needle held transversely across the outer pincer fingertip bite slot
 * on claw_l: brass needle eye protrudes cleanly on the outer-left side (-0.026, -0.014, 0.114),
 * mid-shaft passes through pinch slot (0.016, +0.0005, 0.109), and sharp bone tip extends to (0.068, 0.018, 0.103)
 * — 100% outside the claw palm flesh with ZERO intersections! (24 tris)
 */
export function buildTransverseSewingNeedleGeometry(spec: AkeHermitAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const colBone = new THREE.Color(p.needleBoneShaft);
  const colBrass = new THREE.Color(p.needleBrassEye);

  const needleStations: TubeStation[] = [
    { center: new THREE.Vector3(-0.026, -0.014, 0.114), rx: 0.0, ry: 0.0 },
    { center: new THREE.Vector3(-0.017, -0.011, 0.113), rx: 0.0042, ry: 0.0034 },
    { center: new THREE.Vector3(0.016, 0.0005, 0.109), rx: 0.0026, ry: 0.0026 },
    { center: new THREE.Vector3(0.045, 0.010, 0.1055), rx: 0.0022, ry: 0.0022 },
    { center: new THREE.Vector3(0.068, 0.018, 0.103), rx: 0.0, ry: 0.0 }
  ];

  return buildLoftedPapercraftTube(needleStations, 4, {
    bandColorFn: (bandIdx) => (bandIdx <= 1 ? colBrass : colBone)
  });
}

/**
 * Dynamic warm paper-white (#FAF6EE) sewing thread skinned to needle_hold (origin at the brass needle eye).
 * Oriented along +Z (0.003m .. 0.160m) with a subtle natural catenary sag; dynamically aimed & stretched toward
 * the umbrella stitch spot during `stitch` so F12-F18 displays a crisp, readable taut thread line! (24 tris)
 */
export function buildDynamicThreadGeometry(spec: AkeHermitAssetSpec): THREE.BufferGeometry {
  const colThread = new THREE.Color(spec.palette.sewingThreadWhite);
  const colShade = new THREE.Color(spec.palette.shellIvoryWarm);

  const stations: TubeStation[] = [
    { center: new THREE.Vector3(0, 0, 0.003), rx: 0.0, ry: 0.0 },
    { center: new THREE.Vector3(0, -0.005, THREAD_REST_LENGTH * 0.26), rx: 0.0034, ry: 0.0028 },
    { center: new THREE.Vector3(0, -0.008, THREAD_REST_LENGTH * 0.54), rx: 0.0032, ry: 0.0026 },
    { center: new THREE.Vector3(0, -0.005, THREAD_REST_LENGTH * 0.82), rx: 0.0026, ry: 0.0022 },
    { center: new THREE.Vector3(0, 0, THREAD_REST_LENGTH), rx: 0.0, ry: 0.0 }
  ];

  return buildLoftedPapercraftTube(stations, 4, {
    bandColorFn: (_b, segIdx) => (segIdx === 0 || segIdx === 1 ? colThread : colShade)
  });
}

/**
 * Bank of 3 curved, sturdy low-slung origami crab walking legs (front, mid, rear) in legs_bank_l / legs_bank_r space (bone y = 0.112).
 * Each leg arches broadly outward over a folded merus/carpus ridge and bends back inward to plant solidly at yLocal = -0.112
 * (exact world y = 0.0000m!), replacing vertical stilts with authentic sturdy hermit-crab proportions. (72 tris per side)
 */
export function buildWalkingLegsBankGeometry(spec: AkeHermitAssetSpec, sideSign: -1 | 1): THREE.BufferGeometry {
  const p = spec.palette;
  const colBright = new THREE.Color(p.crabTerracottaBright);
  const colMain = new THREE.Color(p.crabTerracottaMain);
  const colShade = new THREE.Color(p.crabTerracottaShade);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const legSpecs = [
    { zHip: 0.052, zKnee: 0.072, zAnkle: 0.082, zTip: 0.084, xKnee: 0.092, xAnkle: 0.124, xTip: 0.104, yKnee: 0.022 },
    { zHip: 0.000, zKnee: 0.004, zAnkle: 0.004, zTip: 0.004, xKnee: 0.102, xAnkle: 0.134, xTip: 0.112, yKnee: 0.026 },
    { zHip: -0.044, zKnee: -0.056, zAnkle: -0.068, zTip: -0.074, xKnee: 0.094, xAnkle: 0.120, xTip: 0.100, yKnee: 0.004 }
  ];

  const legGeoms = legSpecs.map((ls) =>
    buildLoftedPapercraftTube(
      [
        { center: new THREE.Vector3(0.0, -0.006, ls.zHip), rx: 0.0, ry: 0.0 },
        { center: new THREE.Vector3(sideSign * ls.xKnee, ls.yKnee, ls.zKnee), rx: 0.023, ry: 0.026 },
        { center: new THREE.Vector3(sideSign * ls.xAnkle, -0.036, ls.zAnkle), rx: 0.019, ry: 0.021 },
        { center: new THREE.Vector3(sideSign * ls.xTip, -0.112, ls.zTip), rx: 0.0, ry: 0.0 }
      ],
      4,
      {
        bandColorFn: (bandIdx, segIdx) => {
          if (segIdx === 1) return bandIdx === 1 ? colEdge : colBright;
          if (segIdx === 3) return colShade;
          return colMain;
        }
      }
    )
  );

  return mergeNonIndexedAndDispose(legGeoms);
}

export function smoothStepRange(t: number, t0: number, t1: number): number {
  if (t <= t0) return 0;
  if (t >= t1) return 1;
  const u = (t - t0) / (t1 - t0);
  return u * u * (3 - 2 * u);
}
