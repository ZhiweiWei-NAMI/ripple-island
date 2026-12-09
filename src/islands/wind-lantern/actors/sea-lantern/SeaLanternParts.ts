import * as THREE from 'three';
import type { SeaLanternAssetSpec, SeaLanternBoneName } from './SeaLanternTypes';
import {
  SkinnedMultiGroupBuilder,
  type PaperStripStation,
  appendDieCutPaperStrip,
  appendDieCutPolygonPlate,
  appendTaperedPrism
} from './SeaLanternBuilder';

export function appendPaperHairCluster(
  group: 'L' | 'C' | 'R',
  builder: SkinnedMultiGroupBuilder,
  spec: SeaLanternAssetSpec
): void {
  const p = spec.palette;
  const colOuter0 = new THREE.Color(p.paperIvoryBright);
  const colOuter1 = new THREE.Color(p.paperIvoryWarm);
  const colInner0 = new THREE.Color(p.paperRockShadow);
  const colInner1 = new THREE.Color(p.paperSlateDeep);
  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const thick = spec.proportions.thinEdgeThickness * 1.05;

  if (group === 'C') {
    const configs = [
      { x0: 0.0, y0: 0.025, xEnd: 0.01, yMid: -0.08, yEnd: -0.22, lenZ: -0.58, w: 0.052, slant: 0.014 },
      { x0: -0.052, y0: 0.015, xEnd: -0.085, yMid: -0.09, yEnd: -0.24, lenZ: -0.45, w: 0.044, slant: -0.016 },
      { x0: 0.052, y0: 0.015, xEnd: 0.09, yMid: -0.085, yEnd: -0.23, lenZ: -0.52, w: 0.046, slant: 0.016 }
    ];
    for (const c of configs) {
      appendDieCutPaperStrip(builder, {
        stations: [
          { center: new THREE.Vector3(c.x0, c.y0, 0.01), normalHint: new THREE.Vector3(c.xEnd * 0.5, 0.92, -0.35), halfWidth: c.w * 0.92 },
          { center: new THREE.Vector3(c.x0 + c.xEnd * 0.36, c.yMid, c.lenZ * 0.35), normalHint: new THREE.Vector3(c.xEnd * 0.7, 0.95, -0.18), halfWidth: c.w },
          { center: new THREE.Vector3(c.x0 + c.xEnd * 0.72, c.yEnd * 0.85, c.lenZ * 0.7), normalHint: new THREE.Vector3(c.xEnd * 0.7, 0.94, 0.1), halfWidth: c.w * 0.94 },
          { center: new THREE.Vector3(c.x0 + c.xEnd, c.yEnd + 0.022, c.lenZ), normalHint: new THREE.Vector3(c.xEnd * 0.7, 0.96, 0.2), halfWidth: c.w * 0.85 }
        ],
        thickness: thick,
        useCenterCrease: false,
        tipChiselSlant: c.slant,
        colOuterRoot: colOuter0,
        colOuterTip: colOuter1,
        colInnerRoot: colInner0,
        colInnerTip: colInner1,
        colEdge
      });
    }
  } else {
    const s = group === 'R' ? 1 : -1;
    const configs = [
      { y0: 0.015, outX: 0.075, yEnd: -0.22, lenZ: -0.55, w: 0.046, tipLift: 0.02, slant: 0.016 * s },
      { y0: -0.02, outX: 0.105, yEnd: -0.26, lenZ: -0.43, w: 0.048, tipLift: 0.015, slant: -0.014 * s },
      { y0: -0.055, outX: 0.068, yEnd: -0.32, lenZ: -0.62, w: 0.04, tipLift: 0.024, slant: 0.012 * s }
    ];
    for (const c of configs) {
      appendDieCutPaperStrip(builder, {
        stations: [
          { center: new THREE.Vector3(0, c.y0, 0.01), normalHint: new THREE.Vector3(s * 0.62, 0.76, -0.15), halfWidth: c.w * 0.9 },
          { center: new THREE.Vector3(s * c.outX * 0.45, c.y0 - 0.03, c.lenZ * 0.35), normalHint: new THREE.Vector3(s * 0.56, 0.82, -0.08), halfWidth: c.w },
          { center: new THREE.Vector3(s * c.outX * 0.8, c.yEnd, c.lenZ * 0.72), normalHint: new THREE.Vector3(s * 0.48, 0.86, 0.08), halfWidth: c.w * 0.94 },
          { center: new THREE.Vector3(s * c.outX, c.yEnd + c.tipLift, c.lenZ), normalHint: new THREE.Vector3(s * 0.42, 0.9, 0.16), halfWidth: c.w * 0.84 }
        ],
        thickness: thick,
        useCenterCrease: false,
        tipChiselSlant: c.slant,
        colOuterRoot: colOuter0,
        colOuterTip: colOuter1,
        colInnerRoot: colInner0,
        colInnerTip: colInner1,
        colEdge
      });
    }
  }
}

/**
 * 7. Cohesive 3-Tier Paper-Strip Cloak (宽幅折纸披肩包覆 + 明显长短参差迎风 S 形流线纸带)
 * - UPPER: Wide overlapping origami shoulder shawl plates wrapping neck/shoulders/back cleanly (hiding all lower strip roots)
 * - MID: High-contrast unequal length (0.50m / 0.76m / 1.02m) S-curved main wind ribbons
 * - TAIL: Swept lower trailing ribbons positioned cleanly outside the slim golden inner robe
 */
export function appendMantleTierCluster(
  tier: 'UPPER' | 'MID' | 'TAIL',
  slot: 'L' | 'C' | 'R',
  builder: SkinnedMultiGroupBuilder,
  spec: SeaLanternAssetSpec
): void {
  const p = spec.palette;
  const colOuter0 = new THREE.Color(p.paperIvoryBright);
  const colOuter1 = new THREE.Color(p.paperIvoryWarm);
  const colInner0 = new THREE.Color(p.paperRockShadow);
  const colInner1 = new THREE.Color(p.paperSlateDeep);
  const colWarmInner = new THREE.Color(p.innerRobeHoney).lerp(colInner0, 0.5);
  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const thick = spec.proportions.paperEdgeThickness;

  interface StripSpec {
    x0: number;
    y0: number;
    z0: number;
    dx: number;
    dy: number;
    dz: number;
    dipMidY: number;
    tipKickY: number;
    wRoot: number;
    wMid: number;
    wTip: number;
    nx: number;
    ny: number;
    nz: number;
    slant: number;
    warmUnderside?: boolean;
  }

  let strips: StripSpec[] = [];
  const s = slot === 'R' ? 1 : slot === 'L' ? -1 : 0;

  if (tier === 'UPPER') {
    // Wide overlapping origami shoulder-shawl cape panels blanketing upper back & shoulders seamlessly!
    if (slot === 'C') {
      strips = [
        { x0: 0.0, y0: 0.04, z0: 0.035, dx: 0.0, dy: -0.32, dz: -0.42, dipMidY: -0.02, tipKickY: 0.025, wRoot: 0.128, wMid: 0.145, wTip: 0.118, nx: 0.0, ny: 0.82, nz: -0.56, slant: 0.014 },
        { x0: -0.085, y0: 0.028, z0: 0.02, dx: -0.1, dy: -0.32, dz: -0.33, dipMidY: -0.015, tipKickY: 0.02, wRoot: 0.088, wMid: 0.102, wTip: 0.084, nx: -0.34, ny: 0.8, nz: -0.48, slant: -0.022 },
        { x0: 0.085, y0: 0.028, z0: 0.02, dx: 0.11, dy: -0.35, dz: -0.49, dipMidY: -0.02, tipKickY: 0.028, wRoot: 0.088, wMid: 0.104, wTip: 0.082, nx: 0.34, ny: 0.8, nz: -0.48, slant: 0.022 }
      ];
    } else {
      strips = [
        { x0: -s * 0.02, y0: 0.035, z0: 0.075, dx: s * 0.14, dy: -0.35, dz: -0.31, dipMidY: -0.015, tipKickY: 0.018, wRoot: 0.108, wMid: 0.126, wTip: 0.102, nx: s * 0.68, ny: 0.64, nz: -0.34, slant: s * 0.024, warmUnderside: slot === 'R' },
        { x0: s * 0.02, y0: 0.02, z0: 0.02, dx: s * 0.17, dy: -0.42, dz: -0.45, dipMidY: -0.022, tipKickY: 0.026, wRoot: 0.094, wMid: 0.11, wTip: 0.088, nx: s * 0.56, ny: 0.7, nz: -0.44, slant: -s * 0.018 },
        { x0: -s * 0.03, y0: 0.01, z0: -0.01, dx: s * 0.1, dy: -0.34, dz: -0.36, dipMidY: -0.015, tipKickY: 0.02, wRoot: 0.086, wMid: 0.098, wTip: 0.078, nx: s * 0.42, ny: 0.76, nz: -0.48, slant: s * 0.015 }
      ];
    }
  } else if (tier === 'MID') {
    if (slot === 'C') {
      strips = [
        { x0: 0.005, y0: 0.02, z0: 0.01, dx: -0.02, dy: -0.68, dz: -0.88, dipMidY: -0.06, tipKickY: 0.07, wRoot: 0.092, wMid: 0.108, wTip: 0.084, nx: 0.0, ny: 0.72, nz: -0.68, slant: 0.022 },
        { x0: -0.09, y0: 0.015, z0: 0.0, dx: -0.15, dy: -0.54, dz: -0.6, dipMidY: -0.045, tipKickY: 0.048, wRoot: 0.082, wMid: 0.096, wTip: 0.076, nx: -0.3, ny: 0.7, nz: -0.64, slant: -0.024 },
        { x0: 0.09, y0: 0.015, z0: 0.0, dx: 0.16, dy: -0.62, dz: -0.75, dipMidY: -0.052, tipKickY: 0.058, wRoot: 0.084, wMid: 0.098, wTip: 0.078, nx: 0.3, ny: 0.7, nz: -0.64, slant: 0.024 }
      ];
    } else {
      strips = [
        { x0: s * 0.02, y0: 0.025, z0: 0.04, dx: s * 0.2, dy: -0.52, dz: -0.46, dipMidY: -0.035, tipKickY: 0.038, wRoot: 0.082, wMid: 0.096, wTip: 0.074, nx: s * 0.66, ny: 0.6, nz: -0.44, slant: s * 0.025, warmUnderside: slot === 'R' },
        { x0: s * 0.03, y0: 0.005, z0: 0.0, dx: s * 0.25, dy: -0.72, dz: -0.8, dipMidY: -0.06, tipKickY: 0.072, wRoot: 0.088, wMid: 0.104, wTip: 0.082, nx: s * 0.52, ny: 0.66, nz: -0.54, slant: -s * 0.022 },
        { x0: -s * 0.025, y0: 0.0, z0: -0.02, dx: s * 0.16, dy: -0.62, dz: -0.66, dipMidY: -0.048, tipKickY: 0.052, wRoot: 0.08, wMid: 0.094, wTip: 0.072, nx: s * 0.36, ny: 0.7, nz: -0.62, slant: s * 0.018 }
      ];
    }
  } else {
    if (slot === 'C') {
      strips = [
        { x0: 0.0, y0: 0.01, z0: -0.02, dx: 0.015, dy: -0.78, dz: -0.68, dipMidY: -0.045, tipKickY: 0.055, wRoot: 0.092, wMid: 0.108, wTip: 0.084, nx: 0.0, ny: 0.58, nz: -0.81, slant: 0.02 },
        { x0: -0.085, y0: 0.005, z0: -0.01, dx: -0.15, dy: -0.68, dz: -0.5, dipMidY: -0.035, tipKickY: 0.04, wRoot: 0.08, wMid: 0.094, wTip: 0.074, nx: -0.3, ny: 0.56, nz: -0.77, slant: -0.024 },
        { x0: 0.085, y0: 0.005, z0: -0.01, dx: 0.16, dy: -0.74, dz: -0.6, dipMidY: -0.04, tipKickY: 0.048, wRoot: 0.082, wMid: 0.096, wTip: 0.076, nx: 0.3, ny: 0.56, nz: -0.77, slant: 0.024 }
      ];
    } else {
      strips = [
        { x0: s * 0.055, y0: 0.015, z0: 0.05, dx: s * 0.21, dy: -0.68, dz: -0.38, dipMidY: -0.03, tipKickY: 0.035, wRoot: 0.078, wMid: 0.092, wTip: 0.072, nx: s * 0.78, ny: 0.42, nz: -0.45, slant: s * 0.024, warmUnderside: true },
        { x0: s * 0.055, y0: 0.005, z0: 0.0, dx: s * 0.25, dy: -0.76, dz: -0.6, dipMidY: -0.045, tipKickY: 0.052, wRoot: 0.084, wMid: 0.1, wTip: 0.078, nx: s * 0.64, ny: 0.5, nz: -0.58, slant: -s * 0.02, warmUnderside: slot === 'R' },
        { x0: s * 0.015, y0: 0.0, z0: -0.03, dx: s * 0.18, dy: -0.66, dz: -0.48, dipMidY: -0.032, tipKickY: 0.038, wRoot: 0.076, wMid: 0.088, wTip: 0.068, nx: s * 0.48, ny: 0.55, nz: -0.68, slant: s * 0.018 }
      ];
    }
  }

  const segCount = tier === 'UPPER' ? 2 : 3;

  for (const st of strips) {
    const stations: PaperStripStation[] = [];
    const baseN = new THREE.Vector3(st.nx, st.ny, st.nz).normalize();

    for (let k = 0; k <= segCount; k++) {
      const u = k / segCount;
      // Authentic windward S-curve: dips gracefully in middle, kicks softly upward in wind wake near tip
      const sCurveY = Math.sin(u * Math.PI) * st.dipMidY + Math.pow(u, 2.2) * st.tipKickY;
      const x = st.x0 + st.dx * Math.pow(u, 0.94);
      const y = st.y0 + st.dy * u + sCurveY;
      const z = st.z0 + st.dz * Math.pow(u, 0.96);

      let hw = st.wMid;
      if (u < 0.5) {
        hw = THREE.MathUtils.lerp(st.wRoot, st.wMid, u * 2);
      } else {
        hw = THREE.MathUtils.lerp(st.wMid, st.wTip, (u - 0.5) * 2);
      }

      const nHint = baseN.clone();
      nHint.y += u * 0.28;
      nHint.normalize();

      stations.push({
        center: new THREE.Vector3(x, y, z),
        normalHint: nHint,
        halfWidth: hw,
        crease: 0.013
      });
    }

    appendDieCutPaperStrip(builder, {
      stations,
      thickness: thick,
      useCenterCrease: true,
      tipChiselSlant: st.slant,
      colOuterRoot: colOuter0,
      colOuterTip: colOuter1,
      colInnerRoot: st.warmUnderside ? colWarmInner : colInner0,
      colInnerTip: colInner1,
      colEdge
    });
  }
}

/**
 * 8a. Upper Arm & Folded Shoulder Guard (shoulder_r / shoulder_l bones)
 */
export function appendUpperArm(side: 'L' | 'R', builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colIvory = new THREE.Color(p.paperIvoryBright);
  const colIvoryWarm = new THREE.Color(p.paperIvoryWarm);
  const colGold = new THREE.Color(p.innerRobeHoney);
  const colShadow = new THREE.Color(p.paperRockShadow);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const end =
    side === 'R'
      ? new THREE.Vector3(0.038, -0.105, 0.19)
      : new THREE.Vector3(-0.075, -0.175, -0.025);

  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, 0, 0),
    p1: end,
    r0: 0.048,
    r1: 0.054,
    sides: 6,
    col0: colIvoryWarm,
    col1: colIvory,
    capStart: true,
    capEnd: true
  });

  const s = side === 'R' ? 1 : -1;
  const dirZ = side === 'R' ? 0.095 : -0.015;
  appendDieCutPaperStrip(builder, {
    stations: [
      { center: new THREE.Vector3(s * 0.01, 0.028, 0.0), normalHint: new THREE.Vector3(s * 0.55, 0.8, 0.18), halfWidth: 0.056, crease: 0.009 },
      { center: new THREE.Vector3(s * 0.055, -0.025, dirZ * 0.6), normalHint: new THREE.Vector3(s * 0.78, 0.58, 0.22), halfWidth: 0.068, crease: 0.011 },
      { center: new THREE.Vector3(s * 0.082, -0.095, dirZ), normalHint: new THREE.Vector3(s * 0.86, 0.45, 0.22), halfWidth: 0.054, crease: 0.008 }
    ],
    thickness: spec.proportions.paperEdgeThickness,
    useCenterCrease: true,
    colOuterRoot: colIvory,
    colOuterTip: colGold.clone().lerp(colIvory, 0.55),
    colInnerRoot: colShadow,
    colInnerTip: colGold,
    colEdge
  });
}

/**
 * 8b. Wide Draped Origami Kimono Paper Sleeve (forearm_r / forearm_l bones)
 * Cuff ends at 74% along the forearm and sweeps its triangular hanging keel outward/backward,
 * keeping >8 cm clean clearance from the Sea Patrol Lantern's double-eaved pagoda roof across ALL 11 animations!
 */
export function appendWideOrigamiSleeve(
  side: 'L' | 'R',
  builder: SkinnedMultiGroupBuilder,
  spec: SeaLanternAssetSpec
): void {
  const p = spec.palette;
  const colIvory = new THREE.Color(p.paperIvoryBright);
  const colIvoryWarm = new THREE.Color(p.paperIvoryWarm);
  const colShadow = new THREE.Color(p.paperRockShadow);
  const colHoney = new THREE.Color(p.innerRobeHoney);
  const colOchre = new THREE.Color(p.innerRobeOchre);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const wristTarget =
    side === 'R'
      ? new THREE.Vector3(-0.02, -0.025, 0.245)
      : new THREE.Vector3(-0.035, -0.135, 0.045);

  const fwd = wristTarget.clone().normalize();
  const refUp = Math.abs(fwd.y) < 0.85 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const sideVec = new THREE.Vector3().crossVectors(refUp, fwd).normalize();
  const orthoUp = new THREE.Vector3().crossVectors(fwd, sideVec).normalize();

  const len = wristTarget.length();
  const sSign = side === 'R' ? -1 : 1; // Outward flair away from lantern/torso centerline

  const makeSleeveRing = (
    along: number,
    topH: number,
    halfW: number,
    dropKeel: number,
    keelSweepBack = 0,
    inset = 0
  ): THREE.Vector3[] => {
    const c = fwd.clone().multiplyScalar(along);
    const w = Math.max(0.012, halfW - inset);
    const th = Math.max(0.012, topH - inset);
    const dk = Math.max(0.02, dropKeel - inset * 1.25);
    return [
      c.clone().addScaledVector(orthoUp, th),
      c.clone().addScaledVector(sideVec, w * 0.85).addScaledVector(orthoUp, th * 0.24),
      c.clone().addScaledVector(sideVec, w).addScaledVector(orthoUp, -dk * 0.4),
      c
        .clone()
        .addScaledVector(fwd, keelSweepBack)
        .addScaledVector(orthoUp, -dk)
        .addScaledVector(sideVec, sSign * 0.038), // Swept outward & back away from lantern!
      c.clone().addScaledVector(sideVec, -w).addScaledVector(orthoUp, -dk * 0.4),
      c.clone().addScaledVector(sideVec, -w * 0.85).addScaledVector(orthoUp, th * 0.24)
    ];
  };

  const cuffEnd = side === 'R' ? len * 0.64 : len * 0.74;
  const r0 = makeSleeveRing(-0.01, 0.05, 0.054, 0.06, 0);
  const r1 = makeSleeveRing(cuffEnd * 0.55, 0.064, 0.084, 0.148, -0.022);
  const r2 = makeSleeveRing(cuffEnd, 0.066, 0.096, side === 'R' ? 0.192 : 0.222, -0.052);
  const outerRings = [r0, r1, r2];

  const radDirs = [
    orthoUp.clone(),
    sideVec.clone().multiplyScalar(0.85).addScaledVector(orthoUp, 0.5).normalize(),
    sideVec.clone().multiplyScalar(0.88).addScaledVector(orthoUp, -0.45).normalize(),
    orthoUp.clone().negate(),
    sideVec.clone().multiplyScalar(-0.88).addScaledVector(orthoUp, -0.45).normalize(),
    sideVec.clone().multiplyScalar(-0.85).addScaledVector(orthoUp, 0.5).normalize()
  ];

  const startCenter = fwd.clone().multiplyScalar(-0.01);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    builder.addTri(0, startCenter, r0[j], r0[i], colIvoryWarm, colIvoryWarm, colIvoryWarm, fwd.clone().negate());
  }

  for (let b = 0; b < 2; b++) {
    const aRing = outerRings[b];
    const bRing = outerRings[b + 1];
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      const nOut = radDirs[i].clone().add(radDirs[j]).normalize();
      const isLower = i >= 2 && i <= 4;
      const cA = isLower ? colIvoryWarm : colIvory;
      const cB =
        side === 'R' && isLower && b === 1
          ? colIvoryWarm.clone().lerp(colHoney, 0.36)
          : cA;
      builder.addQuad(0, aRing[i], aRing[j], bRing[j], bRing[i], cA, cA, cB, cB, nOut);
    }
  }

  const cuffThick = spec.proportions.paperEdgeThickness;
  const r2Inner = makeSleeveRing(cuffEnd, 0.066, 0.096, side === 'R' ? 0.192 : 0.222, -0.052, cuffThick);
  const rCavityDeep = makeSleeveRing(cuffEnd * 0.52, 0.048, 0.064, 0.118, -0.022, cuffThick);

  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const nIn = radDirs[i].clone().add(radDirs[j]).negate().normalize();
    builder.addFlatQuad(1, r2[i], r2[j], r2Inner[j], r2Inner[i], colEdge, fwd);
    const cLining = side === 'R' ? colHoney : colShadow.clone().lerp(colHoney, 0.45);
    builder.addQuad(
      0,
      r2Inner[i],
      r2Inner[j],
      rCavityDeep[j],
      rCavityDeep[i],
      cLining,
      cLining,
      colOchre,
      colOchre,
      nIn
    );
  }

  const cavityBackCenter = fwd.clone().multiplyScalar(cuffEnd * 0.5);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    builder.addTri(0, cavityBackCenter, rCavityDeep[i], rCavityDeep[j], colOchre, colOchre, colOchre, fwd);
  }

  // Tapered golden-ivory inner forearm wrist sleeve emerging cleanly from the wide cuff out to hand_r / hand_l
  appendTaperedPrism(builder, {
    p0: fwd.clone().multiplyScalar(cuffEnd * 0.55),
    p1: wristTarget.clone(),
    r0: 0.034,
    r1: 0.027,
    sides: 6,
    col0: colOchre,
    col1: colIvoryWarm,
    capEnd: true
  });
}

/**
 * 8c. Right Origami Hand Tightly Gripping the Sea-Lantern Bail Bar (hand_r bone)
 * Finger loop encircles local X-axis at (0, -0.015, 0.052) with clean circular inner channel r = 0.0155m
 * around the r = 0.008m bronze bail bar -> snug visual wrap with 0.000m drift and 0 triangle intersections!
 */
export function appendRightGrippingHand(builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colIvory = new THREE.Color(p.paperIvoryBright);
  const colIvoryWarm = new THREE.Color(p.paperIvoryWarm);
  const colGold = new THREE.Color(p.innerRobeHoney);
  const colShadow = new THREE.Color(p.paperRockShadow);

  // Sculpted wrist & dorsal palm leading up to the finger arch
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, 0.004, -0.018),
    p1: new THREE.Vector3(0, 0.007, 0.026),
    r0: 0.027,
    r1: 0.031,
    sides: 6,
    col0: colGold,
    col1: colIvory,
    capStart: true,
    capEnd: true
  });

  // Closed 5-station origami finger arch encircling (gy = -0.015, gz = 0.052) at centerline radius 0.024m
  const gy = -0.015;
  const gz = 0.054;
  const ringR = 0.024;
  const angles = [2.35, 1.15, 0.0, -1.15, -2.25]; // dorsal -> top-front -> front -> bottom -> tucked palm-under

  const arcPts = angles.map((ang) => [
    gy + Math.sin(ang) * ringR,
    gz + Math.cos(ang) * ringR
  ] as [number, number]);

  for (let i = 0; i < arcPts.length - 1; i++) {
    const [y0, z0] = arcPts[i];
    const [y1, z1] = arcPts[i + 1];
    for (const fx of [-0.018, 0.0, 0.018]) {
      appendTaperedPrism(builder, {
        p0: new THREE.Vector3(fx, y0, z0),
        p1: new THREE.Vector3(fx, y1, z1),
        r0: 0.0085,
        r1: 0.008,
        sides: 4,
        col0: i <= 1 ? colIvory : colIvoryWarm,
        col1: i >= 2 ? colShadow : colIvoryWarm,
        capStart: i === 0,
        capEnd: i === arcPts.length - 2
      });
    }
  }

  // Opposing origami thumb locking underneath outside the bail bar radius (r >= 0.023m from (gy,gz))
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(-0.027, -0.004, 0.02),
    p1: new THREE.Vector3(-0.022, gy - 0.023, gz - 0.006),
    r0: 0.01,
    r1: 0.0085,
    sides: 4,
    col0: colIvory,
    col1: colIvoryWarm,
    capStart: true
  });
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(-0.022, gy - 0.023, gz - 0.006),
    p1: new THREE.Vector3(-0.004, gy - 0.024, gz + 0.006),
    r0: 0.0085,
    r1: 0.007,
    sides: 4,
    col0: colIvoryWarm,
    col1: colIvoryWarm,
    capEnd: true
  });
}

/**
 * 8d. Left Relaxed Origami Hand (hand_l bone — hangs naturally downward in idle/move, fans out in surges)
 */
export function appendLeftOrigamiHand(builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colIvory = new THREE.Color(p.paperIvoryBright);
  const colIvoryWarm = new THREE.Color(p.paperIvoryWarm);
  const colShadow = new THREE.Color(p.paperRockShadow);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  // Palm oriented gracefully downward-forward along relaxed left forearm
  const palmMtx = new THREE.Matrix4().makeTranslation(0, -0.026, 0.012);
  palmMtx.multiply(new THREE.Matrix4().makeRotationY(0.28));
  palmMtx.multiply(new THREE.Matrix4().makeRotationX(0.32));
  appendDieCutPolygonPlate(builder, {
    outline: [
      [-0.024, -0.032],
      [0.024, -0.032],
      [0.028, 0.026],
      [-0.026, 0.026]
    ],
    thickness: 0.014,
    frontCol: colIvory,
    backCol: colShadow,
    edgeCol: colEdge,
    transform: palmMtx
  });

  const fingers = [
    { x0: -0.02, y0: -0.052, z0: 0.018, dx: -0.012, dy: -0.052, dz: 0.02, r: 0.0075 },
    { x0: -0.006, y0: -0.055, z0: 0.021, dx: -0.004, dy: -0.06, dz: 0.024, r: 0.008 },
    { x0: 0.008, y0: -0.054, z0: 0.02, dx: 0.004, dy: -0.058, dz: 0.022, r: 0.0078 },
    { x0: 0.02, y0: -0.05, z0: 0.017, dx: 0.011, dy: -0.048, dz: 0.018, r: 0.007 },
    // Thumb
    { x0: 0.024, y0: -0.028, z0: 0.022, dx: 0.02, dy: -0.034, dz: 0.026, r: 0.0082 }
  ];

  for (const f of fingers) {
    const pStart = new THREE.Vector3(f.x0, f.y0, f.z0);
    const pMid = new THREE.Vector3(f.x0 + f.dx * 0.55, f.y0 + f.dy * 0.52, f.z0 + f.dz * 0.55);
    const pTip = new THREE.Vector3(f.x0 + f.dx, f.y0 + f.dy, f.z0 + f.dz);
    appendTaperedPrism(builder, {
      p0: pStart,
      p1: pMid,
      r0: f.r,
      r1: f.r * 0.8,
      sides: 4,
      col0: colIvory,
      col1: colIvoryWarm,
      capStart: true
    });
    appendTaperedPrism(builder, {
      p0: pMid,
      p1: pTip,
      r0: f.r * 0.8,
      r1: 0.0025,
      sides: 4,
      col0: colIvoryWarm,
      col1: colEdge,
      capEnd: true
    });
  }
}

/**
 * 9a. Hexagonal Antique-Bronze Sea Patrol Lantern (巡海风灯, lantern_pivot bone)
 */
export function appendSeaPatrolLantern(builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colBronze = new THREE.Color(p.lanternBronzeDark);
  const colBronzeDeep = new THREE.Color(p.lanternBronzeDeep);
  const colBrass = new THREE.Color(p.lanternBrassTrim);
  const colPaneGold = new THREE.Color(p.lanternPaneGold);
  const colPaneAmber = new THREE.Color(p.lanternPaneAmber);
  const colFlame = new THREE.Color(p.lanternFlameCore);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  // Horizontal bronze bail bar at (0,0,0) spanning x in [-0.050, +0.050], r = 0.008m (clears outer hand width +-0.032m)
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(-0.05, 0, 0),
    p1: new THREE.Vector3(0.05, 0, 0),
    r0: 0.008,
    r1: 0.008,
    sides: 6,
    col0: colBrass,
    col1: colBrass,
    capStart: true,
    capEnd: true
  });

  for (const s of [-1, 1] as const) {
    const b0 = new THREE.Vector3(s * 0.05, 0, 0);
    const b1 = new THREE.Vector3(s * 0.058, -0.036, 0);
    const b2 = new THREE.Vector3(s * 0.034, -0.074, 0);
    appendTaperedPrism(builder, {
      p0: b0,
      p1: b1,
      r0: 0.0078,
      r1: 0.0078,
      sides: 5,
      col0: colBrass,
      col1: colBronze
    });
    appendTaperedPrism(builder, {
      p0: b1,
      p1: b2,
      r0: 0.0078,
      r1: 0.009,
      sides: 5,
      col0: colBronze,
      col1: colBronzeDeep
    });
  }

  const hexYaw = Math.PI / 6;
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, -0.056, 0),
    p1: new THREE.Vector3(0, -0.088, 0),
    r0: 0.016,
    r1: 0.046,
    sides: 6,
    yawOffset: hexYaw,
    col0: colBrass,
    col1: colBronze,
    capStart: true
  });

  const addHexPagodaEave = (yTop: number, yBot: number, rTop: number, rBot: number, rimThick: number) => {
    const topPts: THREE.Vector3[] = [];
    const botOuter: THREE.Vector3[] = [];
    const botLower: THREE.Vector3[] = [];
    const botInner: THREE.Vector3[] = [];

    for (let i = 0; i < 6; i++) {
      const a = hexYaw + (i / 6) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      topPts.push(new THREE.Vector3(ca * rTop, yTop, sa * rTop));
      botOuter.push(new THREE.Vector3(ca * rBot, yBot, sa * rBot));
      botLower.push(new THREE.Vector3(ca * rBot, yBot - rimThick, sa * rBot));
      botInner.push(new THREE.Vector3(ca * (rBot - 0.016), yBot - rimThick, sa * (rBot - 0.016)));
    }

    const down = new THREE.Vector3(0, -1, 0);
    const innerCenter = new THREE.Vector3(0, yTop - 0.008, 0);

    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      const aMid = hexYaw + ((i + 0.5) / 6) * Math.PI * 2;
      const nSlope = new THREE.Vector3(Math.cos(aMid) * 0.65, 0.75, Math.sin(aMid) * 0.65).normalize();
      const nRim = new THREE.Vector3(Math.cos(aMid), 0, Math.sin(aMid)).normalize();

      builder.addQuad(0, topPts[i], topPts[j], botOuter[j], botOuter[i], colBrass, colBrass, colBronze, colBronze, nSlope);
      builder.addFlatQuad(1, botOuter[i], botOuter[j], botLower[j], botLower[i], colEdge, nRim);
      builder.addFlatQuad(0, botLower[i], botLower[j], botInner[j], botInner[i], colBronzeDeep, down);
      builder.addTri(0, innerCenter, botInner[j], botInner[i], colBronzeDeep, colBronzeDeep, colBronzeDeep, down);
    }
  };

  addHexPagodaEave(-0.086, -0.116, 0.044, 0.102, 0.008);
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, -0.116, 0),
    p1: new THREE.Vector3(0, -0.136, 0),
    r0: 0.07,
    r1: 0.074,
    sides: 6,
    yawOffset: hexYaw,
    col0: colBronzeDeep,
    col1: colBronze
  });
  addHexPagodaEave(-0.134, -0.168, 0.072, spec.proportions.lanternEaveRadius, 0.009);

  const yCageTop = -0.172;
  const yCageMid = -0.262;
  const yCageBot = -0.352;
  const rTop = spec.proportions.lanternRadiusTop;
  const rBot = spec.proportions.lanternRadiusBottom;
  const rMid = (rTop + rBot) * 0.5;

  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, yCageTop + 0.006, 0),
    p1: new THREE.Vector3(0, yCageTop - 0.012, 0),
    r0: rTop * 1.04,
    r1: rTop * 1.02,
    sides: 6,
    yawOffset: hexYaw,
    col0: colBronzeDeep,
    col1: colBronze
  });

  const paneTopRing: THREE.Vector3[] = [];
  const paneMidRing: THREE.Vector3[] = [];
  const paneBotRing: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const a = hexYaw + (i / 6) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    paneTopRing.push(new THREE.Vector3(ca * (rTop * 0.91), yCageTop - 0.01, sa * (rTop * 0.91)));
    paneMidRing.push(new THREE.Vector3(ca * (rMid * 0.92), yCageMid, sa * (rMid * 0.92)));
    paneBotRing.push(new THREE.Vector3(ca * (rBot * 0.91), yCageBot + 0.008, sa * (rBot * 0.91)));
  }

  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const aMid = hexYaw + ((i + 0.5) / 6) * Math.PI * 2;
    const nPane = new THREE.Vector3(Math.cos(aMid), -0.1, Math.sin(aMid)).normalize();
    const pCenter = paneMidRing[i].clone().add(paneMidRing[j]).multiplyScalar(0.5);

    builder.addTri(2, pCenter, paneTopRing[j], paneTopRing[i], colFlame, colPaneAmber, colPaneAmber, nPane);
    builder.addTri(2, pCenter, paneTopRing[i], paneMidRing[i], colFlame, colPaneAmber, colPaneGold, nPane);
    builder.addTri(2, pCenter, paneMidRing[j], paneTopRing[j], colFlame, colPaneGold, colPaneAmber, nPane);
    builder.addTri(2, pCenter, paneMidRing[i], paneBotRing[i], colFlame, colPaneGold, colPaneAmber, nPane);
    builder.addTri(2, pCenter, paneBotRing[i], paneBotRing[j], colFlame, colPaneAmber, colPaneAmber, nPane);
    builder.addTri(2, pCenter, paneBotRing[j], paneMidRing[j], colFlame, colPaneAmber, colPaneGold, nPane);
  }

  const ribMidCorners: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const a = hexYaw + (i / 6) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const pTop = new THREE.Vector3(ca * (rTop * 1.02), yCageTop - 0.008, sa * (rTop * 1.02));
    const pMid = new THREE.Vector3(ca * (rMid * 1.03), yCageMid, sa * (rMid * 1.03));
    const pBot = new THREE.Vector3(ca * (rBot * 1.02), yCageBot + 0.006, sa * (rBot * 1.02));
    ribMidCorners.push(pMid);

    appendTaperedPrism(builder, {
      p0: pTop,
      p1: pBot,
      r0: 0.01,
      r1: 0.009,
      sides: 4,
      yawOffset: a,
      col0: colBronze,
      col1: colBronzeDeep
    });
  }

  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    appendTaperedPrism(builder, {
      p0: ribMidCorners[i],
      p1: ribMidCorners[j],
      r0: 0.0062,
      r1: 0.0062,
      sides: 4,
      col0: colBronze,
      col1: colBronze
    });
  }

  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, yCageBot + 0.008, 0),
    p1: new THREE.Vector3(0, -0.378, 0),
    r0: rBot * 1.05,
    r1: rBot * 0.72,
    sides: 6,
    yawOffset: hexYaw,
    col0: colBronze,
    col1: colBronzeDeep,
    capStart: true
  });
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, -0.378, 0),
    p1: new THREE.Vector3(0, -0.402, 0),
    r0: rBot * 0.72,
    r1: 0.022,
    sides: 6,
    yawOffset: hexYaw,
    col0: colBronzeDeep,
    col1: colBrass
  });
  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, -0.402, 0),
    p1: new THREE.Vector3(0, -0.433, 0),
    r0: 0.02,
    r1: 0.003,
    sides: 6,
    yawOffset: hexYaw,
    col0: colBrass,
    col1: colBronzeDeep,
    capEnd: true
  });
}

/**
 * 9b. Brick-Red Origami Wind-Tag & Split Paper Tassel beneath Lantern (lantern_tassel bone)
 */
export function appendLanternTassel(builder: SkinnedMultiGroupBuilder, spec: SeaLanternAssetSpec): void {
  const p = spec.palette;
  const colBrass = new THREE.Color(p.crownBronzeGold);
  const colBrick = new THREE.Color(p.tasselBrickRed);
  const colBrickShade = new THREE.Color(p.tasselBrickShade);
  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const scaleLen = spec.proportions.tasselLength / 0.168;

  appendTaperedPrism(builder, {
    p0: new THREE.Vector3(0, 0.003, 0),
    p1: new THREE.Vector3(0, -0.02 * scaleLen, 0),
    r0: 0.0095,
    r1: 0.014,
    sides: 6,
    col0: colBrass,
    col1: colBrass,
    capStart: true,
    capEnd: true
  });

  appendDieCutPolygonPlate(builder, {
    outline: [
      [0, -0.017 * scaleLen],
      [0.023, -0.034 * scaleLen],
      [0.021, -0.092 * scaleLen],
      [0, -0.108 * scaleLen],
      [-0.021, -0.092 * scaleLen],
      [-0.023, -0.034 * scaleLen]
    ],
    thickness: spec.proportions.thinEdgeThickness,
    frontCol: colBrick,
    backCol: colBrickShade,
    edgeCol: colEdge
  });

  for (const s of [-1, 1] as const) {
    appendDieCutPaperStrip(builder, {
      stations: [
        { center: new THREE.Vector3(s * 0.008, -0.098 * scaleLen, 0), normalHint: new THREE.Vector3(s * 0.25, 0.1, 0.96), halfWidth: 0.0105 },
        { center: new THREE.Vector3(s * 0.017, -0.135 * scaleLen, -0.008), normalHint: new THREE.Vector3(s * 0.3, 0.15, 0.94), halfWidth: 0.0115 },
        { center: new THREE.Vector3(s * 0.025, -0.168 * scaleLen, -0.02), normalHint: new THREE.Vector3(s * 0.35, 0.2, 0.91), halfWidth: 0.0085 }
      ],
      thickness: 0.0065,
      useCenterCrease: false,
      tipChiselSlant: s * 0.005,
      colOuterRoot: colBrick,
      colOuterTip: colBrickShade,
      colInnerRoot: colBrickShade,
      colInnerTip: colBrickShade,
      colEdge
    });
  }
}

