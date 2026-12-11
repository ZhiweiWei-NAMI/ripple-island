import * as THREE from 'three';

export type GoldFoxClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'attackFlankPounce'
  | 'hit'
  | 'guardBreak'
  | 'recover'
  | 'defeat';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type GoldFoxSocketName =
  | 'ground'
  | 'pawFL'
  | 'pawFR'
  | 'pawHL'
  | 'pawHR'
  | 'chestHit'
  | 'centerMass'
  | 'headTop'
  | 'muzzleTip'
  | 'weakPoint'
  | 'tailTip';

export type GoldFoxBoneName =
  | 'root_ground'
  | 'body_pelvis'
  | 'spine_chest'
  | 'neck'
  | 'head'
  | 'jaw'
  | 'ear_l'
  | 'ear_r'
  | 'nape_leaf_l'
  | 'nape_leaf_r'
  | 'collar_back'
  | 'weak_core'
  | 'tail_base'
  | 'tail_mid'
  | 'tail_tip'
  | 'leg_fl_upper'
  | 'leg_fl_lower'
  | 'paw_fl'
  | 'leg_fr_upper'
  | 'leg_fr_lower'
  | 'paw_fr'
  | 'leg_hl_upper'
  | 'leg_hl_lower'
  | 'paw_hl'
  | 'leg_hr_upper'
  | 'leg_hr_lower'
  | 'paw_hr';

export interface GoldFoxAssetSpec {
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
    shoulderHeight: number;
    earTipHeight: number;
    tailApexHeight: number;
    bodyLength: number;
    chestHalfWidth: number;
    pelvisHalfWidth: number;
    paperEdgeThickness: number;
    foreUpperLength: number;
    foreLowerLength: number;
    hindUpperLength: number;
    hindLowerLength: number;
    pawAnkleHeight: number;
    pawHalfWidth: number;
    pawLength: number;
    stanceFrontX: number;
    stanceFrontZ: number;
    stanceHindX: number;
    stanceHindZ: number;
  };
  bones: Array<{
    name: GoldFoxBoneName;
    parent: GoldFoxBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    GoldFoxSocketName,
    {
      bone: GoldFoxBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathAmp: number;
      headTiltRad: number;
      leafFlutterRad: number;
      tailCrescentSwayRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      hopHeight: number;
      strideZ: number;
      pawLiftY: number;
      pitchAmpRad: number;
      tailWaveRad: number;
      suggestedForwardStepMeters: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      bankRollRad: number;
      spineArcYawRad: number;
      pawStepLiftY: number;
      tailArcDragRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      crouchDropY: number;
      crescentCoilYawRad: number;
      spineCurlYawRad: number;
      tailCoilRad: number;
      napeLeafPerkRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      spinHopApexY: number;
      tailFlattenPitchRad: number;
      tailArcCurveRad: number;
      pawSwipeRadius: number;
    };
    attackFlankPounce: {
      durationSec: number;
      loop: boolean;
      leapApexY: number;
      flankArcX: number;
      bankRollRad: number;
      pawClapReachZ: number;
      landCrouchY: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      twistYawRad: number;
      recoilRollRad: number;
      slideBackZ: number;
      collarFlareRad: number;
      earFoldRad: number;
    };
    guardBreak: {
      durationSec: number;
      loop: boolean;
      sprawlDropY: number;
      napeLeafOpenRad: number;
      collarPeelBackRad: number;
      weakCoreLiftY: number;
      weakCoreOpenScale: number;
      dizzySwayHz: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      springBounceY: number;
      shakeRollHz: number;
      shakeRollAmpRad: number;
      dampingDecay: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      curlDropY: number;
      curlSideRollRad: number;
      pawSplayX: number;
      tailRestDropRad: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn or recoil direction sign (+1 left/CCW, -1 right/CW). Does not move world position. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical hop arc on local pelvis bone (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Game-controlled orange telegraph rim intensity in [0, 1]. Never auto-triggered by rig. */
  telegraph?: number;
  /** Game-controlled hit flash mix in [0, 1]. Never auto-triggered by rig. */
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


export interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

export function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: { roughness: number; metalness?: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
    roughness: opts.roughness,
    metalness: opts.metalness ?? 0.02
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
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.05);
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
 * Guaranteed non-degenerate, outward-CCW non-indexed triangle collector.
 */
class TriCollector {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly e1 = new THREE.Vector3();
  private readonly e2 = new THREE.Vector3();
  private readonly cross = new THREE.Vector3();

  public get triangleCount(): number {
    return this.positions.length / 9;
  }

  public addTri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    colA: THREE.Color,
    colB: THREE.Color = colA,
    colC: THREE.Color = colA,
    outwardHint?: THREE.Vector3
  ): void {
    this.e1.subVectors(b, a);
    this.e2.subVectors(c, a);
    this.cross.crossVectors(this.e1, this.e2);
    if (this.cross.lengthSq() < 1e-12) {
      return;
    }

    let p1 = b;
    let p2 = c;
    let c1 = colB;
    let c2 = colC;

    if (outwardHint && this.cross.dot(outwardHint) < 0) {
      p1 = c;
      p2 = b;
      c1 = colC;
      c2 = colB;
    }

    this.positions.push(a.x, a.y, a.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    this.colors.push(colA.r, colA.g, colA.b, c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
  }

  public addQuad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    colA: THREE.Color,
    colB: THREE.Color = colA,
    colC: THREE.Color = colA,
    colD: THREE.Color = colA,
    outwardHint?: THREE.Vector3
  ): void {
    this.addTri(a, b, c, colA, colB, colC, outwardHint);
    this.addTri(a, c, d, colA, colC, colD, outwardHint);
  }

  public toGeometry(): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geom.computeVertexNormals();
    return geom;
  }
}

interface LoftSection {
  center: THREE.Vector3;
  rx: number;
  ry: number;
  up?: THREE.Vector3;
  right?: THREE.Vector3;
  topPinch?: number;
  bottomPinch?: number;
  cheekFlare?: number;
  facetSharpness?: number;
  colTop: THREE.Color;
  colMid: THREE.Color;
  colBottom: THREE.Color;
  colorAt?: (sinA: number, cosA: number) => THREE.Color;
}

function addOrigamiLoft(
  tc: TriCollector,
  sections: LoftSection[],
  sides: number,
  capStartOutward?: THREE.Vector3,
  capEndOutward?: THREE.Vector3,
  capDepth = 0.012
): void {
  const rings: THREE.Vector3[][] = [];
  const ringCols: THREE.Color[][] = [];
  const defRight = new THREE.Vector3(1, 0, 0);
  const defUp = new THREE.Vector3(0, 1, 0);

  for (const sec of sections) {
    const right = sec.right ?? defRight;
    const up = sec.up ?? defUp;
    const pts: THREE.Vector3[] = [];
    const cols: THREE.Color[] = [];
    const sharp = sec.facetSharpness ?? 0.035;

    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2;
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const pinch = cosA >= 0 ? 1 - (sec.topPinch ?? 0) * cosA : 1 - (sec.bottomPinch ?? 0) * -cosA;
      const cheek = sec.cheekFlare ? 1 + sec.cheekFlare * Math.pow(Math.abs(sinA), 1.4) * Math.max(0, -cosA + 0.35) : 1;
      const crease = 1 + sharp * Math.cos(ang * 4);
      const lx = sinA * sec.rx * pinch * cheek * crease;
      const ly = cosA * sec.ry * crease;
      const p = sec.center.clone().addScaledVector(right, lx).addScaledVector(up, ly);
      pts.push(p);

      if (sec.colorAt) {
        cols.push(sec.colorAt(sinA, cosA));
      } else {
        const c = new THREE.Color();
        if (cosA >= 0.15) {
          c.lerpColors(sec.colMid, sec.colTop, THREE.MathUtils.clamp((cosA - 0.15) / 0.85, 0, 1));
        } else if (cosA <= -0.2) {
          c.lerpColors(sec.colMid, sec.colBottom, THREE.MathUtils.clamp((-cosA - 0.2) / 0.8, 0, 1));
        } else {
          c.copy(sec.colMid);
        }
        cols.push(c);
      }
    }
    rings.push(pts);
    ringCols.push(cols);
  }

  const hint = new THREE.Vector3();
  const qCenter = new THREE.Vector3();
  const sCenter = new THREE.Vector3();

  for (let r = 0; r < sections.length - 1; r++) {
    const ringA = rings[r];
    const ringB = rings[r + 1];
    const colA = ringCols[r];
    const colB = ringCols[r + 1];
    sCenter.addVectors(sections[r].center, sections[r + 1].center).multiplyScalar(0.5);
    for (let k = 0; k < sides; k++) {
      const kn = (k + 1) % sides;
      qCenter.copy(ringA[k]).add(ringA[kn]).add(ringB[kn]).add(ringB[k]).multiplyScalar(0.25);
      hint.subVectors(qCenter, sCenter);
      tc.addQuad(ringA[k], ringA[kn], ringB[kn], ringB[k], colA[k], colA[kn], colB[kn], colB[k], hint);
    }
  }

  if (capStartOutward) {
    const first = sections[0];
    const apex = first.center.clone().addScaledVector(capStartOutward, capDepth);
    const r0 = rings[0];
    const c0 = ringCols[0];
    for (let k = 0; k < sides; k++) {
      const kn = (k + 1) % sides;
      hint.copy(r0[k]).add(r0[kn]).multiplyScalar(0.5).sub(first.center).addScaledVector(capStartOutward, 0.45);
      tc.addTri(apex, r0[kn], r0[k], first.colMid, c0[kn], c0[k], hint);
    }
  }

  if (capEndOutward) {
    const lastIdx = sections.length - 1;
    const last = sections[lastIdx];
    const apex = last.center.clone().addScaledVector(capEndOutward, capDepth);
    const rL = rings[lastIdx];
    const cL = ringCols[lastIdx];
    for (let k = 0; k < sides; k++) {
      const kn = (k + 1) % sides;
      hint.copy(rL[k]).add(rL[kn]).multiplyScalar(0.5).sub(last.center).addScaledVector(capEndOutward, 0.45);
      tc.addTri(apex, rL[k], rL[kn], last.colMid, cL[k], cL[kn], hint);
    }
  }
}

interface FoldedBladeOptions {
  length: number;
  maxHalfWidth: number;
  baseWidthRatio?: number;
  thickness: number;
  archHeight: number;
  foldRidge: number;
  tipRoundness: number;
  stations?: number;
  colLitBase: THREE.Color;
  colLitTip: THREE.Color;
  colShadeBase: THREE.Color;
  colShadeTip: THREE.Color;
  colUnderside: THREE.Color;
  colCutEdge: THREE.Color;
  colRidgeMid?: THREE.Color;
  transform?: THREE.Matrix4;
}

function addFoldedOrigamiBlade(
  surfTc: TriCollector,
  edgeTc: TriCollector,
  opts: FoldedBladeOptions
): void {
  const M = opts.stations ?? 4;
  const baseRatio = opts.baseWidthRatio ?? 0.36;
  const xform = opts.transform;
  const applyM = (v: THREE.Vector3): THREE.Vector3 => (xform ? v.applyMatrix4(xform) : v);
  const applyDir = (v: THREE.Vector3): THREE.Vector3 => (xform ? v.transformDirection(xform) : v);

  const topL: THREE.Vector3[] = [];
  const topMid: THREE.Vector3[] = [];
  const topR: THREE.Vector3[] = [];
  const botL: THREE.Vector3[] = [];
  const botMid: THREE.Vector3[] = [];
  const botR: THREE.Vector3[] = [];

  const cLit: THREE.Color[] = [];
  const cShade: THREE.Color[] = [];

  for (let i = 0; i <= M; i++) {
    const u = i / M;
    const z = u * opts.length;
    let wProfile: number;
    if (u <= 0.001) {
      wProfile = baseRatio;
    } else if (u >= 0.999) {
      wProfile = 0.10 + opts.tipRoundness * 0.22;
    } else {
      const sinCurve = Math.sin(Math.pow(u, 0.65) * Math.PI * 0.92 + 0.14);
      const roundBoost = opts.tipRoundness * Math.sin(u * Math.PI * 0.9) * 0.18;
      wProfile = Math.max(0.14, sinCurve + roundBoost);
    }

    const hw = opts.maxHalfWidth * wProfile;
    const archY = Math.sin(u * Math.PI * 0.85) * opts.archHeight - u * u * opts.archHeight * 0.48;
    const ridge = opts.foldRidge * Math.sin(Math.pow(u, 0.62) * Math.PI * 0.95 + 0.08);
    const halfT = opts.thickness * 0.5;

    topL.push(applyM(new THREE.Vector3(hw, archY + halfT * 0.85, z)));
    topMid.push(applyM(new THREE.Vector3(0, archY + ridge + halfT, z)));
    topR.push(applyM(new THREE.Vector3(-hw, archY + halfT * 0.85, z)));

    botL.push(applyM(new THREE.Vector3(hw * 0.96, archY - halfT * 0.85, z)));
    botMid.push(applyM(new THREE.Vector3(0, archY + ridge * 0.55 - halfT, z)));
    botR.push(applyM(new THREE.Vector3(-hw * 0.96, archY - halfT * 0.85, z)));

    cLit.push(new THREE.Color().lerpColors(opts.colLitBase, opts.colLitTip, u));
    cShade.push(new THREE.Color().lerpColors(opts.colShadeBase, opts.colShadeTip, u));
  }

  const upHintL = applyDir(new THREE.Vector3(0.32, 1.0, 0.0)).normalize();
  const upHintR = applyDir(new THREE.Vector3(-0.32, 1.0, 0.0)).normalize();
  const downHint = applyDir(new THREE.Vector3(0.0, -1.0, 0.0)).normalize();
  const edgeHintL = applyDir(new THREE.Vector3(1.0, 0.28, 0.0)).normalize();
  const edgeHintR = applyDir(new THREE.Vector3(-1.0, 0.28, 0.0)).normalize();
  const tipHint = applyDir(new THREE.Vector3(0.0, 0.25, 1.0)).normalize();
  const baseHint = applyDir(new THREE.Vector3(0.0, 0.15, -1.0)).normalize();

  for (let i = 0; i < M; i++) {
    const cMid0 = opts.colRidgeMid ?? cLit[i];
    const cMid1 = opts.colRidgeMid ?? cLit[i + 1];
    surfTc.addQuad(topMid[i], topL[i], topL[i + 1], topMid[i + 1], cMid0, cLit[i], cLit[i + 1], cMid1, upHintL);
    surfTc.addQuad(topR[i], topMid[i], topMid[i + 1], topR[i + 1], cShade[i], cMid0, cMid1, cShade[i + 1], upHintR);

    surfTc.addQuad(
      botL[i],
      botMid[i],
      botMid[i + 1],
      botL[i + 1],
      opts.colUnderside,
      opts.colUnderside,
      opts.colUnderside,
      opts.colUnderside,
      downHint
    );
    surfTc.addQuad(
      botMid[i],
      botR[i],
      botR[i + 1],
      botMid[i + 1],
      opts.colUnderside,
      opts.colUnderside,
      opts.colUnderside,
      opts.colUnderside,
      downHint
    );
    edgeTc.addQuad(topL[i], botL[i], botL[i + 1], topL[i + 1], opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, edgeHintL);
    edgeTc.addQuad(botR[i], topR[i], topR[i + 1], botR[i + 1], opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, edgeHintR);
  }

  const endY = Math.sin(0.85 * Math.PI) * opts.archHeight - opts.archHeight * 0.48;
  const tipExt = opts.maxHalfWidth * (0.24 + opts.tipRoundness * 0.18);
  const tipApexTop = applyM(new THREE.Vector3(0, endY + opts.thickness * 0.45, opts.length + tipExt));
  const tipApexBot = applyM(new THREE.Vector3(0, endY - opts.thickness * 0.45, opts.length + tipExt * 0.96));

  surfTc.addTri(topMid[M], topL[M], tipApexTop, cLit[M], cLit[M], cLit[M], upHintL);
  surfTc.addTri(topR[M], topMid[M], tipApexTop, cShade[M], cShade[M], cShade[M], upHintR);
  surfTc.addTri(botL[M], botMid[M], tipApexBot, opts.colUnderside, opts.colUnderside, opts.colUnderside, downHint);
  surfTc.addTri(botMid[M], botR[M], tipApexBot, opts.colUnderside, opts.colUnderside, opts.colUnderside, downHint);

  edgeTc.addQuad(topL[M], botL[M], tipApexBot, tipApexTop, opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, tipHint);
  edgeTc.addQuad(tipApexTop, tipApexBot, botR[M], topR[M], opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, tipHint);
  edgeTc.addQuad(botL[0], topL[0], topMid[0], botMid[0], opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, baseHint);
  edgeTc.addQuad(botMid[0], topMid[0], topR[0], botR[0], opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, opts.colCutEdge, baseHint);
}

export function buildPelvisGeometry(spec: GoldFoxAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const tc = new TriCollector();
  const cTop = new THREE.Color(p.honeyGoldPrimary);
  const cBright = new THREE.Color(p.honeyGoldBright);
  const cMid = new THREE.Color(p.honeyGoldMid);
  const cBot = new THREE.Color(p.amberShade);
  addOrigamiLoft(
    tc,
    [
      { center: new THREE.Vector3(0, 0.036, -0.14), rx: 0.072, ry: 0.068, topPinch: 0.12, colTop: cTop, colMid: cMid, colBottom: cBot },
      { center: new THREE.Vector3(0, 0.018, -0.07), rx: 0.12, ry: 0.106, topPinch: 0.08, colTop: cBright, colMid: cTop, colBottom: cBot },
      { center: new THREE.Vector3(0, 0.01, 0.015), rx: 0.124, ry: 0.11, topPinch: 0.08, colTop: cBright, colMid: cTop, colBottom: cBot },
      { center: new THREE.Vector3(0, 0.016, 0.11), rx: 0.114, ry: 0.098, topPinch: 0.1, colTop: cTop, colMid: cMid, colBottom: cBot },
      { center: new THREE.Vector3(0, 0.026, 0.19), rx: 0.106, ry: 0.092, topPinch: 0.12, colTop: cTop, colMid: cMid, colBottom: cBot }
    ],
    8,
    new THREE.Vector3(0, 0.1, -1).normalize(),
    new THREE.Vector3(0, 0, 1),
    0.018
  );
  return tc.toGeometry();
}

export function buildChestGeometry(spec: GoldFoxAssetSpec): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cBright = new THREE.Color(p.honeyGoldBright);
  const cTop = new THREE.Color(p.honeyGoldPrimary);
  const cMid = new THREE.Color(p.honeyGoldMid);
  const cBot = new THREE.Color(p.amberShade);

  addOrigamiLoft(
    surfTc,
    [
      { center: new THREE.Vector3(0, -0.012, -0.115), rx: 0.110, ry: 0.096, topPinch: 0.10, colTop: cTop, colMid: cMid, colBottom: cBot },
      { center: new THREE.Vector3(0, 0.004, -0.025), rx: 0.130, ry: 0.116, topPinch: 0.08, colTop: cBright, colMid: cTop, colBottom: cBot },
      { center: new THREE.Vector3(0, 0.016, 0.055), rx: 0.138, ry: 0.122, topPinch: 0.10, colTop: cBright, colMid: cTop, colBottom: cBot },
      { center: new THREE.Vector3(0, 0.036, 0.128), rx: 0.114, ry: 0.104, topPinch: 0.14, colTop: cTop, colMid: cMid, colBottom: cBot }
    ],
    8,
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(0, 0.25, 1).normalize(),
    0.018
  );

  const cPetalBright = new THREE.Color(p.creamPetalCollar);
  const cPetalTip = new THREE.Color('#FFFDF6');
  const cPetalShade = new THREE.Color(p.creamPetalShade);
  const cEdge = new THREE.Color(p.paperWhiteEdge);

  const addOrientedPetal = (
    origin: [number, number, number],
    dirZVec: [number, number, number],
    upVec: [number, number, number],
    len: number,
    hw: number,
    round: number
  ) => {
    const zAx = new THREE.Vector3(dirZVec[0], dirZVec[1], dirZVec[2]).normalize();
    const rawY = new THREE.Vector3(upVec[0], upVec[1], upVec[2]).normalize();
    const xAx = new THREE.Vector3().crossVectors(rawY, zAx).normalize();
    const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
    const m = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
    m.setPosition(origin[0], origin[1], origin[2]);

    addFoldedOrigamiBlade(surfTc, edgeTc, {
      length: len,
      maxHalfWidth: hw,
      baseWidthRatio: 0.56,
      thickness: spec.proportions.paperEdgeThickness,
      archHeight: 0.015,
      foldRidge: 0.018,
      tipRoundness: round,
      stations: 3,
      colLitBase: cPetalShade,
      colLitTip: cPetalTip,
      colShadeBase: cPetalShade,
      colShadeTip: cPetalBright,
      colUnderside: cPetalShade,
      colCutEdge: cEdge,
      transform: m
    });
  };

  addOrientedPetal([0.0, 0.056, 0.126], [0.0, -0.84, 0.54], [0.0, 0.54, 0.84], 0.175, 0.070, 0.18);
  addOrientedPetal([0.048, 0.068, 0.118], [0.34, -0.78, 0.52], [0.24, 0.58, 0.78], 0.158, 0.064, 0.22);
  addOrientedPetal([-0.048, 0.068, 0.118], [-0.34, -0.78, 0.52], [-0.24, 0.58, 0.78], 0.158, 0.064, 0.22);
  addOrientedPetal([0.082, 0.088, 0.095], [0.68, -0.58, 0.45], [0.52, 0.78, 0.34], 0.152, 0.062, 0.24);
  addOrientedPetal([-0.082, 0.088, 0.095], [-0.68, -0.58, 0.45], [-0.52, 0.78, 0.34], 0.152, 0.062, 0.24);
  addOrientedPetal([0.092, 0.094, 0.078], [0.62, -0.46, -0.64], [0.66, 0.74, -0.12], 0.168, 0.066, 0.24);
  addOrientedPetal([-0.092, 0.094, 0.078], [-0.62, -0.46, -0.64], [-0.66, 0.74, -0.12], 0.168, 0.066, 0.24);
  addOrientedPetal([0.094, 0.104, 0.068], [0.46, -0.26, -0.85], [0.58, 0.80, 0.14], 0.182, 0.068, 0.20);
  addOrientedPetal([-0.094, 0.104, 0.068], [-0.46, -0.26, -0.85], [-0.58, 0.80, 0.14], 0.182, 0.068, 0.20);
  addOrientedPetal([0.072, 0.122, 0.056], [0.32, -0.14, -0.94], [0.38, 0.91, 0.15], 0.168, 0.062, 0.22);
  addOrientedPetal([-0.072, 0.122, 0.056], [-0.32, -0.14, -0.94], [-0.38, 0.91, 0.15], 0.168, 0.062, 0.22);

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}

export function buildBackCollarPetalsGeometry(spec: GoldFoxAssetSpec): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cPetalBright = new THREE.Color(p.creamPetalCollar);
  const cPetalTip = new THREE.Color('#FFFDF6');
  const cPetalShade = new THREE.Color(p.creamPetalShade);
  const cEdge = new THREE.Color(p.paperWhiteEdge);

  const dorsalSpecs: Array<{ pos: [number, number, number]; dirZ: [number, number, number]; up: [number, number, number]; len: number; hw: number }> = [
    { pos: [0.0, 0.008, 0.025], dirZ: [0.0, -0.18, -0.98], up: [0.0, 0.98, -0.18], len: 0.172, hw: 0.066 },
    { pos: [0.044, 0.005, 0.022], dirZ: [0.28, -0.20, -0.94], up: [0.25, 0.95, -0.16], len: 0.162, hw: 0.058 },
    { pos: [-0.044, 0.005, 0.022], dirZ: [-0.28, -0.20, -0.94], up: [-0.25, 0.95, -0.16], len: 0.162, hw: 0.058 }
  ];

  for (const dp of dorsalSpecs) {
    const zAx = new THREE.Vector3(...dp.dirZ).normalize();
    const rawY = new THREE.Vector3(...dp.up).normalize();
    const xAx = new THREE.Vector3().crossVectors(rawY, zAx).normalize();
    const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
    const m = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
    m.setPosition(...dp.pos);

    addFoldedOrigamiBlade(surfTc, edgeTc, {
      length: dp.len,
      maxHalfWidth: dp.hw,
      baseWidthRatio: 0.55,
      thickness: spec.proportions.paperEdgeThickness,
      archHeight: 0.016,
      foldRidge: 0.016,
      tipRoundness: 0.24,
      stations: 3,
      colLitBase: cPetalShade,
      colLitTip: cPetalTip,
      colShadeBase: cPetalShade,
      colShadeTip: cPetalBright,
      colUnderside: cPetalShade,
      colCutEdge: cEdge,
      transform: m
    });
  }

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}

export function buildNapeLeafGeometry(
  spec: GoldFoxAssetSpec,
  sideSign: 1 | -1
): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cOliveBright = new THREE.Color(p.napeLeafOliveBright);
  const cOlive = new THREE.Color(p.napeLeafOlive);
  const cOliveShade = new THREE.Color(p.napeLeafOliveShade);
  const cEdge = new THREE.Color(p.paperWhiteEdge);

  const dirZ = new THREE.Vector3(sideSign * 0.42, 0.38, -0.82).normalize();
  const rawUp = new THREE.Vector3(sideSign * 0.28, 0.88, 0.38).normalize();
  const dirX = new THREE.Vector3().crossVectors(rawUp, dirZ).normalize();
  const dirY = new THREE.Vector3().crossVectors(dirZ, dirX).normalize();
  const xform = new THREE.Matrix4().makeBasis(dirX, dirY, dirZ);

  addFoldedOrigamiBlade(surfTc, edgeTc, {
    length: 0.194,
    maxHalfWidth: 0.078,
    baseWidthRatio: 0.44,
    thickness: spec.proportions.paperEdgeThickness * 0.95,
    archHeight: 0.020,
    foldRidge: 0.020,
    tipRoundness: 0.30,
    stations: 5,
    colLitBase: cOlive,
    colLitTip: cOliveBright,
    colShadeBase: cOliveShade,
    colShadeTip: cOlive,
    colUnderside: cOliveShade,
    colCutEdge: cEdge,
    colRidgeMid: new THREE.Color('#BDD08E'),
    transform: xform
  });

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}

export function buildWeakCoreGeometry(spec: GoldFoxAssetSpec): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cBright = new THREE.Color(p.weakCoreBright);
  const cHoney = new THREE.Color(p.weakCoreHoney);
  const cDeep = new THREE.Color(p.weakCoreDeepAmber);
  const cEdge = new THREE.Color(p.paperWhiteEdge);

  const sides = 8;
  const rBase = 0.028;
  const rEq = 0.048;
  const rCrown = 0.032;
  const botApex = new THREE.Vector3(0, -0.024, 0);
  const topApex = new THREE.Vector3(0, 0.062, 0);

  const ringBase: THREE.Vector3[] = [];
  const ringEq: THREE.Vector3[] = [];
  const ringCrown: THREE.Vector3[] = [];

  for (let k = 0; k < sides; k++) {
    const a = (k / sides) * Math.PI * 2;
    ringBase.push(new THREE.Vector3(Math.sin(a) * rBase, -0.006, Math.cos(a) * rBase));
    ringEq.push(new THREE.Vector3(Math.sin(a) * rEq, 0.020, Math.cos(a) * rEq));
    ringCrown.push(new THREE.Vector3(Math.sin(a + Math.PI / sides) * rCrown, 0.046, Math.cos(a + Math.PI / sides) * rCrown));
  }

  const hint = new THREE.Vector3();
  for (let k = 0; k < sides; k++) {
    const kn = (k + 1) % sides;
    hint.copy(ringBase[k]).add(ringBase[kn]).setY(-0.04);
    surfTc.addTri(botApex, ringBase[k], ringBase[kn], cDeep, cDeep, cDeep, hint);

    hint.copy(ringEq[k]).add(ringEq[kn]).setY(-0.01);
    surfTc.addQuad(ringBase[k], ringBase[kn], ringEq[kn], ringEq[k], cDeep, cDeep, cHoney, cHoney, hint);

    hint.copy(ringEq[kn]).add(ringCrown[k]).setY(0.03);
    surfTc.addTri(ringEq[k], ringEq[kn], ringCrown[k], cHoney, cHoney, cBright, hint);
    surfTc.addTri(ringEq[kn], ringCrown[kn], ringCrown[k], cHoney, cBright, cBright, hint);

    hint.copy(ringCrown[k]).add(ringCrown[kn]).setY(0.06);
    surfTc.addTri(ringCrown[k], ringCrown[kn], topApex, cBright, cBright, cEdge, hint);
  }

  for (let b = 0; b < 4; b++) {
    const yaw = (b * Math.PI) / 2 + Math.PI / 4;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.sin(yaw) * 0.028, -0.004, Math.cos(yaw) * 0.028),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.48, yaw, 0, 'YXZ')),
      new THREE.Vector3(1, 1, 1)
    );
    addFoldedOrigamiBlade(surfTc, edgeTc, {
      length: 0.058,
      maxHalfWidth: 0.022,
      thickness: 0.005,
      archHeight: 0.008,
      foldRidge: 0.006,
      tipRoundness: 0.25,
      stations: 2,
      colLitBase: cDeep,
      colLitTip: cBright,
      colShadeBase: cDeep,
      colShadeTip: cHoney,
      colUnderside: cDeep,
      colCutEdge: cEdge,
      transform: m
    });
  }

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}

export function buildNeckGeometry(spec: GoldFoxAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const tc = new TriCollector();
  const cTop = new THREE.Color(p.honeyGoldPrimary);
  const cMid = new THREE.Color(p.honeyGoldMid);
  const cBot = new THREE.Color(p.creamPetalShade);
  addOrigamiLoft(
    tc,
    [
      { center: new THREE.Vector3(0, -0.02, -0.015), rx: 0.082, ry: 0.078, colTop: cTop, colMid: cMid, colBottom: cBot },
      { center: new THREE.Vector3(0, 0.038, 0.036), rx: 0.078, ry: 0.074, colTop: cTop, colMid: cMid, colBottom: cBot },
      { center: new THREE.Vector3(0, 0.086, 0.076), rx: 0.074, ry: 0.070, colTop: cTop, colMid: cMid, colBottom: cBot }
    ],
    8,
    new THREE.Vector3(0, -0.7, -0.7).normalize(),
    new THREE.Vector3(0, 0.7, 0.7).normalize(),
    0.01
  );
  return tc.toGeometry();
}

export function buildHeadGeometry(spec: GoldFoxAssetSpec): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cGoldBright = new THREE.Color(p.honeyGoldBright);
  const cGold = new THREE.Color(p.honeyGoldPrimary);
  const cGoldMid = new THREE.Color(p.honeyGoldMid);
  const cCream = new THREE.Color(p.creamMuzzleCheek);
  const cCreamBright = new THREE.Color('#FFFDF7');
  const cCreamShade = new THREE.Color(p.creamPetalShade);
  const cNose = new THREE.Color(p.noseInkDark);
  const cEye = new THREE.Color(p.eyeWarmGoldIvory);
  const cEyeRim = new THREE.Color(p.eyeAmberRim);
  const cStar = new THREE.Color(p.foreheadStarOliveGold);
  const cStarDeep = new THREE.Color(p.foreheadStarDeep);
  const cEdge = new THREE.Color(p.paperWhiteEdge);

  const twoToneFaceColor = (creamThresholdCos: number) => (_sinA: number, cosA: number): THREE.Color => {
    if (cosA > creamThresholdCos + 0.08) {
      return cosA > 0.55 ? cGoldBright.clone() : cGold.clone();
    }
    if (cosA < creamThresholdCos - 0.08) {
      return cosA < -0.55 ? cCreamShade.clone() : cCreamBright.clone();
    }
    return cCream.clone();
  };

  addOrigamiLoft(
    surfTc,
    [
      {
        center: new THREE.Vector3(0, 0.018, -0.092),
        rx: 0.092,
        ry: 0.082,
        facetSharpness: 0.015,
        colTop: cGold,
        colMid: cGoldMid,
        colBottom: cCreamShade,
        colorAt: twoToneFaceColor(-0.35)
      },
      {
        center: new THREE.Vector3(0, 0.032, -0.028),
        rx: 0.132,
        ry: 0.106,
        cheekFlare: 0.22,
        facetSharpness: 0.018,
        colTop: cGoldBright,
        colMid: cGold,
        colBottom: cCream,
        colorAt: twoToneFaceColor(-0.12)
      },
      {
        center: new THREE.Vector3(0, 0.024, 0.036),
        rx: 0.136,
        ry: 0.102,
        cheekFlare: 0.26,
        facetSharpness: 0.02,
        colTop: cGoldBright,
        colMid: cGold,
        colBottom: cCream,
        colorAt: twoToneFaceColor(-0.04)
      },
      {
        center: new THREE.Vector3(0, 0.002, 0.096),
        rx: 0.088,
        ry: 0.068,
        topPinch: 0.12,
        cheekFlare: 0.14,
        facetSharpness: 0.02,
        colTop: cGoldBright,
        colMid: cGold,
        colBottom: cCream,
        colorAt: twoToneFaceColor(0.05)
      },
      {
        center: new THREE.Vector3(0, -0.020, 0.144),
        rx: 0.042,
        ry: 0.032,
        topPinch: 0.16,
        facetSharpness: 0.018,
        colTop: cGold,
        colMid: cCream,
        colBottom: cCream,
        colorAt: twoToneFaceColor(0.16)
      },
      {
        center: new THREE.Vector3(0, -0.030, 0.170),
        rx: 0.018,
        ry: 0.015,
        facetSharpness: 0.01,
        colTop: cGold,
        colMid: cCream,
        colBottom: cCream,
        colorAt: twoToneFaceColor(0.22)
      }
    ],
    12,
    new THREE.Vector3(0, 0.1, -1).normalize(),
    new THREE.Vector3(0, -0.1, 1).normalize(),
    0.01
  );

  for (const side of [1, -1] as const) {
    const dirZ = new THREE.Vector3(side * 0.82, 0.18, -0.54).normalize();
    const rawUp = new THREE.Vector3(-side * 0.14, 0.96, 0.22).normalize();
    const dirX = new THREE.Vector3().crossVectors(rawUp, dirZ).normalize();
    const dirY = new THREE.Vector3().crossVectors(dirZ, dirX).normalize();
    const mCheek = new THREE.Matrix4().makeBasis(dirX, dirY, dirZ);
    mCheek.setPosition(side * 0.092, -0.014, 0.042);

    addFoldedOrigamiBlade(surfTc, edgeTc, {
      length: 0.098,
      maxHalfWidth: 0.044,
      baseWidthRatio: 0.72,
      thickness: 0.012,
      archHeight: 0.01,
      foldRidge: 0.014,
      tipRoundness: 0.12,
      stations: 3,
      colLitBase: cCream,
      colLitTip: cCreamBright,
      colShadeBase: cCream,
      colShadeTip: cCreamBright,
      colUnderside: cCreamShade,
      colCutEdge: cEdge,
      transform: mCheek
    });
  }

  addOrigamiLoft(
    surfTc,
    [
      { center: new THREE.Vector3(0, -0.026, 0.165), rx: 0.018, ry: 0.014, facetSharpness: 0.02, colTop: cNose, colMid: cNose, colBottom: cNose },
      { center: new THREE.Vector3(0, -0.029, 0.180), rx: 0.012, ry: 0.010, facetSharpness: 0.02, colTop: cNose, colMid: cNose, colBottom: cNose }
    ],
    6,
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(0, -0.15, 1).normalize(),
    0.005
  );

  const projectOntoCranium = (pt: THREE.Vector3, extraLift: number, nDir: THREE.Vector3): THREE.Vector3 => {
    const t = THREE.MathUtils.clamp((pt.z - 0.036) / (0.144 - 0.036), 0, 1);
    const cy = THREE.MathUtils.lerp(0.024, -0.020, t);
    const rx = THREE.MathUtils.lerp(0.148, 0.045, t);
    const ry = THREE.MathUtils.lerp(0.104, 0.034, t);
    const dx = pt.x / rx;
    const dy = (pt.y - cy) / ry;
    const rNorm = Math.sqrt(dx * dx + dy * dy);
    const out = pt.clone();
    if (rNorm < 1.003 && rNorm > 1e-5) {
      const scale = 1.003 / rNorm;
      out.x = pt.x * scale;
      out.y = cy + (pt.y - cy) * scale;
    }
    return out.addScaledVector(nDir, extraLift);
  };

  for (const side of [1, -1] as const) {
    const eyeCenter = new THREE.Vector3(side * 0.066, 0.027, 0.095);
    const nOut = new THREE.Vector3(side * 0.68, 0.34, 0.65).normalize();
    const uAxis = new THREE.Vector3(side * 0.56, 0.44, -0.70).normalize();
    uAxis.addScaledVector(nOut, -uAxis.dot(nOut)).normalize();
    const vAxis = new THREE.Vector3().crossVectors(nOut, uAxis).normalize();
    if (vAxis.y < 0) vAxis.negate();

    const buildSleekAlmond = (
      tc: TriCollector,
      center: THREE.Vector3,
      halfLen: number,
      halfH: number,
      lift: number,
      colCenter: THREE.Color,
      colRim: THREE.Color
    ) => {
      const cPt = projectOntoCranium(center, lift + 0.0008, nOut);
      const segs = 8;
      const ring: THREE.Vector3[] = [];
      const baseRing: THREE.Vector3[] = [];
      for (let k = 0; k < segs; k++) {
        const th = (k / segs) * Math.PI * 2;
        const cosT = Math.cos(th);
        const sinT = Math.sin(th);
        const cornerPinch = Math.max(0.06, 1 - Math.pow(Math.abs(cosT), 1.45) * 0.88);
        const px = cosT * halfLen;
        const py = sinT * halfH * cornerPinch;
        const rawPt = center.clone().addScaledVector(uAxis, px).addScaledVector(vAxis, py);
        ring.push(projectOntoCranium(rawPt, lift, nOut));
        baseRing.push(projectOntoCranium(rawPt, Math.max(0.0002, lift - 0.0014), nOut));
      }
      for (let k = 0; k < segs; k++) {
        const kn = (k + 1) % segs;
        tc.addTri(cPt, ring[k], ring[kn], colCenter, colRim, colRim, nOut);
        const sideHint = ring[k].clone().add(ring[kn]).multiplyScalar(0.5).sub(cPt).addScaledVector(nOut, 0.30);
        tc.addQuad(baseRing[k], baseRing[kn], ring[kn], ring[k], colRim, colRim, colRim, colRim, sideHint);
      }
    };

    const browCenter = eyeCenter.clone().addScaledVector(vAxis, 0.0022);
    buildSleekAlmond(surfTc, browCenter, 0.0325, 0.0118, 0.0010, cEyeRim, cEyeRim);
    buildSleekAlmond(surfTc, eyeCenter, 0.0295, 0.0104, 0.0020, new THREE.Color('#FFFDF6'), cEye);
  }

  {
    const starOrigin = new THREE.Vector3(0, 0.074, 0.082);
    const nForehead = new THREE.Vector3(0, 0.58, 0.81).normalize();
    const xForehead = new THREE.Vector3(1, 0, 0);
    const yForehead = new THREE.Vector3().crossVectors(nForehead, xForehead).normalize();
    const liftTop = 0.010;
    const liftBot = 0.002;
    const centerTop = starOrigin.clone().addScaledVector(nForehead, liftTop + 0.004);
    const petalCount = 6;
    const innerR = 0.0135;
    const outerR = 0.039;

    for (let pIdx = 0; pIdx < petalCount; pIdx++) {
      const baseAng = (pIdx / petalCount) * Math.PI * 2;
      const valleyL = baseAng - Math.PI / petalCount;
      const valleyR = baseAng + Math.PI / petalCount;
      const contourAngles = [valleyL, baseAng - 0.32, baseAng - 0.14, baseAng, baseAng + 0.14, baseAng + 0.32, valleyR];
      const contourRadii = [innerR, outerR * 0.78, outerR * 0.95, outerR, outerR * 0.95, outerR * 0.78, innerR];
      const topPts: THREE.Vector3[] = [];
      const botPts: THREE.Vector3[] = [];

      for (let j = 0; j < contourAngles.length; j++) {
        const a = contourAngles[j];
        const rad = contourRadii[j];
        const lx = Math.sin(a) * rad;
        const ly = Math.cos(a) * rad;
        const curveDrop = -rad * rad * 2.1;
        topPts.push(
          starOrigin.clone().addScaledVector(xForehead, lx).addScaledVector(yForehead, ly).addScaledVector(nForehead, liftTop + curveDrop)
        );
        botPts.push(
          starOrigin.clone().addScaledVector(xForehead, lx).addScaledVector(yForehead, ly).addScaledVector(nForehead, liftBot + curveDrop)
        );
      }

      for (let j = 0; j < topPts.length - 1; j++) {
        const colA = j < 3 ? cStar : cStarDeep;
        const colB = j + 1 <= 3 ? cStar : cStarDeep;
        surfTc.addTri(centerTop, topPts[j], topPts[j + 1], new THREE.Color('#D5A742'), colA, colB, nForehead);
        const rimHint = topPts[j].clone().add(topPts[j + 1]).multiplyScalar(0.5).sub(starOrigin).addScaledVector(nForehead, 0.35);
        edgeTc.addQuad(botPts[j], botPts[j + 1], topPts[j + 1], topPts[j], cEdge, cEdge, cEdge, cEdge, rimHint);
      }
    }
  }

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}

export function buildJawGeometry(spec: GoldFoxAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const tc = new TriCollector();
  const cCream = new THREE.Color(p.creamMuzzleCheek);
  const cShade = new THREE.Color(p.creamPetalShade);
  addOrigamiLoft(
    tc,
    [
      { center: new THREE.Vector3(0, 0.004, -0.025), rx: 0.056, ry: 0.022, topPinch: 0.1, colTop: cCream, colMid: cCream, colBottom: cShade },
      { center: new THREE.Vector3(0, 0.008, 0.032), rx: 0.038, ry: 0.018, topPinch: 0.1, colTop: cCream, colMid: cCream, colBottom: cShade },
      { center: new THREE.Vector3(0, 0.013, 0.092), rx: 0.015, ry: 0.011, topPinch: 0.1, colTop: cCream, colMid: cCream, colBottom: cShade }
    ],
    6,
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(0, 0.1, 1).normalize(),
    0.006
  );
  return tc.toGeometry();
}

export function buildAlmondEarGeometry(
  spec: GoldFoxAssetSpec,
  sideSign: 1 | -1
): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cOuter = new THREE.Color(p.earAmberOuter);
  const cOuterBright = new THREE.Color(p.honeyGoldPrimary);
  const cOuterShade = new THREE.Color(p.earAmberDeep ?? p.amberShade);
  const cInner = new THREE.Color(p.earCreamInner);
  const cInnerShade = new THREE.Color(p.creamPetalShade);
  const cEdge = new THREE.Color(p.paperWhiteEdge);

  const H = 0.186;
  const M = 5;
  const frontOuterL: THREE.Vector3[] = [];
  const frontOuterR: THREE.Vector3[] = [];
  const cutoutRimL: THREE.Vector3[] = [];
  const cutoutRimR: THREE.Vector3[] = [];
  const innerRecessL: THREE.Vector3[] = [];
  const innerRecessR: THREE.Vector3[] = [];
  const innerCenter: THREE.Vector3[] = [];
  const backSpine: THREE.Vector3[] = [];
  const backL: THREE.Vector3[] = [];
  const backR: THREE.Vector3[] = [];

  for (let i = 0; i <= M; i++) {
    const u = i / M;
    const y = u * H;
    const almondW = i === M ? 0.008 : Math.sin(Math.pow(u, 0.6) * Math.PI * 0.93 + 0.2) * 0.056;
    const tiltX = sideSign * (u * 0.026 + Math.sin(u * Math.PI) * 0.006);
    const curveZ = -u * 0.012 + Math.sin(u * Math.PI) * 0.008;
    const depth = (1 - u * 0.7) * 0.034;

    frontOuterL.push(new THREE.Vector3(tiltX + almondW, y, curveZ + 0.01));
    frontOuterR.push(new THREE.Vector3(tiltX - almondW, y, curveZ + 0.01));

    const cw = almondW * 0.56 * Math.max(0, 1 - u * 0.18);
    const cy = y * 0.86 + 0.004;
    cutoutRimL.push(new THREE.Vector3(tiltX + cw, cy, curveZ + 0.011));
    cutoutRimR.push(new THREE.Vector3(tiltX - cw, cy, curveZ + 0.011));
    innerRecessL.push(new THREE.Vector3(tiltX + cw * 0.92, cy, curveZ + 0.005));
    innerRecessR.push(new THREE.Vector3(tiltX - cw * 0.92, cy, curveZ + 0.005));
    innerCenter.push(new THREE.Vector3(tiltX, cy * 0.98, curveZ - depth * 0.28));

    backL.push(new THREE.Vector3(tiltX + almondW * 0.94, y, curveZ + 0.001));
    backR.push(new THREE.Vector3(tiltX - almondW * 0.94, y, curveZ + 0.001));
    backSpine.push(new THREE.Vector3(tiltX, y, curveZ - depth));
  }

  const fwdHint = new THREE.Vector3(0, 0.15, 1).normalize();
  const backHintL = new THREE.Vector3(0.55, 0.15, -0.82).normalize();
  const backHintR = new THREE.Vector3(-0.55, 0.15, -0.82).normalize();
  const rimHintL = new THREE.Vector3(1, 0.25, 0.25).normalize();
  const rimHintR = new THREE.Vector3(-1, 0.25, 0.25).normalize();
  const inBevelHintL = new THREE.Vector3(-0.8, 0.15, 0.55).normalize();
  const inBevelHintR = new THREE.Vector3(0.8, 0.15, 0.55).normalize();

  for (let i = 0; i < M; i++) {
    const colO0 = new THREE.Color().lerpColors(cOuter, cOuterBright, i / M);
    const colO1 = new THREE.Color().lerpColors(cOuter, cOuterBright, (i + 1) / M);

    surfTc.addQuad(frontOuterL[i], cutoutRimL[i], cutoutRimL[i + 1], frontOuterL[i + 1], colO0, colO0, colO1, colO1, fwdHint);
    surfTc.addQuad(cutoutRimR[i], frontOuterR[i], frontOuterR[i + 1], cutoutRimR[i + 1], colO0, colO0, colO1, colO1, fwdHint);
    edgeTc.addQuad(cutoutRimL[i], innerRecessL[i], innerRecessL[i + 1], cutoutRimL[i + 1], cEdge, cEdge, cEdge, cEdge, inBevelHintL);
    edgeTc.addQuad(innerRecessR[i], cutoutRimR[i], cutoutRimR[i + 1], innerRecessR[i + 1], cEdge, cEdge, cEdge, cEdge, inBevelHintR);
    edgeTc.addQuad(backL[i], frontOuterL[i], frontOuterL[i + 1], backL[i + 1], cEdge, cEdge, cEdge, cEdge, rimHintL);
    edgeTc.addQuad(frontOuterR[i], backR[i], backR[i + 1], frontOuterR[i + 1], cEdge, cEdge, cEdge, cEdge, rimHintR);
    surfTc.addQuad(innerRecessL[i], innerCenter[i], innerCenter[i + 1], innerRecessL[i + 1], cInner, cInnerShade, cInnerShade, cInner, fwdHint);
    surfTc.addQuad(innerCenter[i], innerRecessR[i], innerRecessR[i + 1], innerCenter[i + 1], cInnerShade, cInner, cInner, cInnerShade, fwdHint);
    surfTc.addQuad(backSpine[i], backL[i], backL[i + 1], backSpine[i + 1], cOuterShade, colO0, colO1, cOuterShade, backHintL);
    surfTc.addQuad(backR[i], backSpine[i], backSpine[i + 1], backR[i + 1], colO0, cOuterShade, cOuterShade, colO1, backHintR);
  }

  const tipApex = new THREE.Vector3(sideSign * 0.028, H + 0.012, -0.012);
  surfTc.addTri(frontOuterR[M], frontOuterL[M], tipApex, cOuterBright, cOuterBright, cOuterBright, fwdHint);
  surfTc.addTri(backL[M], backSpine[M], tipApex, cOuterBright, cOuterShade, cOuterBright, backHintL);
  surfTc.addTri(backSpine[M], backR[M], tipApex, cOuterShade, cOuterBright, cOuterBright, backHintR);
  edgeTc.addTri(frontOuterL[M], backL[M], tipApex, cEdge, cEdge, cEdge, rimHintL);
  edgeTc.addTri(backR[M], frontOuterR[M], tipApex, cEdge, cEdge, cEdge, rimHintR);

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}

export function buildUpperLimbGeometry(spec: GoldFoxAssetSpec, length: number, isHind: boolean): THREE.BufferGeometry {
  const p = spec.palette;
  const tc = new TriCollector();
  const cTop = new THREE.Color(p.honeyGoldPrimary);
  const cMid = new THREE.Color(p.honeyGoldMid);
  const cBot = new THREE.Color(p.amberShade);
  const rTopX = isHind ? 0.058 : 0.050;
  const rTopZ = isHind ? 0.068 : 0.055;

  addOrigamiLoft(
    tc,
    [
      { center: new THREE.Vector3(0, 0.018, 0), rx: rTopX * 0.86, ry: rTopZ * 0.86, up: new THREE.Vector3(0, 0, 1), colTop: cTop, colMid: cMid, colBottom: cBot },
      { center: new THREE.Vector3(0, -length * 0.35, 0.004), rx: rTopX, ry: rTopZ, up: new THREE.Vector3(0, 0, 1), colTop: cTop, colMid: cMid, colBottom: cBot },
      { center: new THREE.Vector3(0, -length * 0.98, 0), rx: 0.036, ry: 0.038, up: new THREE.Vector3(0, 0, 1), colTop: cMid, colMid: cMid, colBottom: cBot }
    ],
    6,
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -1, 0),
    0.01
  );
  return tc.toGeometry();
}

export function buildLowerLimbGeometry(spec: GoldFoxAssetSpec, length: number): THREE.BufferGeometry {
  const p = spec.palette;
  const tc = new TriCollector();
  const cUpper = new THREE.Color(p.honeyGoldMid);
  const cLower = new THREE.Color(p.lowerShinAmber);
  const cShade = new THREE.Color('#805418');

  addOrigamiLoft(
    tc,
    [
      { center: new THREE.Vector3(0, 0.012, 0), rx: 0.036, ry: 0.038, up: new THREE.Vector3(0, 0, 1), colTop: cUpper, colMid: cUpper, colBottom: cLower },
      { center: new THREE.Vector3(0, -length * 0.5, 0.003), rx: 0.032, ry: 0.034, up: new THREE.Vector3(0, 0, 1), colTop: cLower, colMid: cLower, colBottom: cShade },
      { center: new THREE.Vector3(0, -length * 0.98, 0.004), rx: 0.029, ry: 0.031, up: new THREE.Vector3(0, 0, 1), colTop: cLower, colMid: cShade, colBottom: cShade }
    ],
    6,
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -1, 0),
    0.008
  );
  return tc.toGeometry();
}

export function buildWhitePaperPawGeometry(spec: GoldFoxAssetSpec): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const prop = spec.proportions;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cWhite = new THREE.Color(p.whitePaperPaw);
  const cWhiteBright = new THREE.Color('#FFFDF6');
  const cWhiteSide = new THREE.Color(p.creamPetalShade);
  const cCrease = new THREE.Color(p.whitePawToeCrease);
  const cEdge = new THREE.Color(p.paperWhiteEdge);

  const soleY = -prop.pawAnkleHeight;
  const rimTopY = soleY + 0.007;
  const archY = -0.008;
  const cuffY = 0.010;
  const hw = prop.pawHalfWidth;
  const zBack = -0.036;
  const zFront = 0.068;

  const perim2D: Array<[number, number, boolean]> = [
    [0, zBack, false],
    [hw * 0.80, zBack * 0.65, false],
    [hw, 0.010, false],
    [hw * 0.86, zFront * 0.80, false],
    [hw * 0.36, zFront * 0.76, true],
    [0, zFront, false],
    [-hw * 0.36, zFront * 0.76, true],
    [-hw * 0.86, zFront * 0.80, false],
    [-hw, 0.010, false],
    [-hw * 0.80, zBack * 0.65, false]
  ];

  const N = perim2D.length;
  const soleRing: THREE.Vector3[] = [];
  const rimRing: THREE.Vector3[] = [];
  const midRing: THREE.Vector3[] = [];
  const cuffRing: THREE.Vector3[] = [];

  for (let k = 0; k < N; k++) {
    const [px, pz, isCleft] = perim2D[k];
    const cleftIn = isCleft ? 0.82 : 1.0;
    soleRing.push(new THREE.Vector3(px * cleftIn, soleY, pz * cleftIn));
    rimRing.push(new THREE.Vector3(px * cleftIn * 1.01, rimTopY, pz * cleftIn * 1.01));
    midRing.push(new THREE.Vector3(px * cleftIn * 0.82, isCleft ? archY - 0.007 : archY, pz * cleftIn * 0.76));
    cuffRing.push(new THREE.Vector3(px * 0.56, cuffY, pz * 0.42 - 0.006));
  }

  const soleCenter = new THREE.Vector3(0, soleY, 0.010);
  const topCenter = new THREE.Vector3(0, cuffY + 0.004, -0.004);
  const downHint = new THREE.Vector3(0, -1, 0);
  const upHint = new THREE.Vector3(0, 1, 0);
  const outHint = new THREE.Vector3();

  for (let k = 0; k < N; k++) {
    const kn = (k + 1) % N;
    const isCleftK = perim2D[k][2];
    const isCleftKn = perim2D[kn][2];

    surfTc.addTri(soleCenter, soleRing[kn], soleRing[k], cWhiteSide, cWhiteSide, cWhiteSide, downHint);
    outHint.copy(rimRing[k]).add(rimRing[kn]).multiplyScalar(0.5).setY(0.012);
    edgeTc.addQuad(soleRing[k], soleRing[kn], rimRing[kn], rimRing[k], cEdge, cEdge, cEdge, cEdge, outHint);

    const colA = isCleftK ? cCrease : cWhite;
    const colB = isCleftKn ? cCrease : cWhite;
    const colMidA = isCleftK ? cCrease : cWhiteBright;
    const colMidB = isCleftKn ? cCrease : cWhiteBright;

    outHint.copy(midRing[k]).add(midRing[kn]).multiplyScalar(0.5).setY(0.025);
    surfTc.addQuad(rimRing[k], rimRing[kn], midRing[kn], midRing[k], colA, colB, colMidB, colMidA, outHint);
    outHint.copy(cuffRing[k]).add(cuffRing[kn]).multiplyScalar(0.5).setY(0.035);
    surfTc.addQuad(midRing[k], midRing[kn], cuffRing[kn], cuffRing[k], colMidA, colMidB, cWhite, cWhite, outHint);
    surfTc.addTri(topCenter, cuffRing[k], cuffRing[kn], cWhiteSide, cWhite, cWhite, upHint);
  }

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}

export function buildTailBaseGeometry(spec: GoldFoxAssetSpec): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cBase = new THREE.Color(p.tailGoldBase);
  const cWave = new THREE.Color(p.tailGoldWave);
  const cShade = new THREE.Color(p.amberShade);
  const cGoldEdge = new THREE.Color('#F5DFB0');

  const up0 = new THREE.Vector3(0, 0.72, 0.69).normalize();
  const up1 = new THREE.Vector3(0, 0.52, 0.85).normalize();

  addOrigamiLoft(
    surfTc,
    [
      { center: new THREE.Vector3(0, -0.006, 0.010), rx: 0.044, ry: 0.048, up: up0, facetSharpness: 0.018, colTop: cWave, colMid: cBase, colBottom: cShade },
      { center: new THREE.Vector3(0, 0.054, -0.068), rx: 0.082, ry: 0.092, up: up0, facetSharpness: 0.018, colTop: cWave, colMid: cBase, colBottom: cShade },
      { center: new THREE.Vector3(0, 0.125, -0.135), rx: 0.108, ry: 0.122, up: up1, facetSharpness: 0.018, colTop: cWave, colMid: cBase, colBottom: cShade },
      { center: new THREE.Vector3(0, 0.180, -0.172), rx: 0.118, ry: 0.134, up: up1, facetSharpness: 0.018, colTop: cWave, colMid: cBase, colBottom: cShade }
    ],
    12,
    new THREE.Vector3(0, -0.6, 0.8).normalize(),
    new THREE.Vector3(0, 0.85, -0.52).normalize(),
    0.014
  );

  // Diagonal longitudinal golden paper wave-plume accents hugging left & right base flanks (NO horizontal bamboo seams!)
  for (const side of [1, -1] as const) {
    const zAx = new THREE.Vector3(side * 0.16, 0.78, -0.60).normalize();
    const rawY = new THREE.Vector3(side * 0.94, -0.08, 0.32).normalize();
    const xAx = new THREE.Vector3().crossVectors(rawY, zAx).normalize();
    const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
    const m = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
    m.setPosition(side * 0.068, 0.048, -0.082);
    addFoldedOrigamiBlade(surfTc, edgeTc, {
      length: 0.155,
      maxHalfWidth: 0.048,
      baseWidthRatio: 0.38,
      thickness: 0.005,
      archHeight: 0.012,
      foldRidge: 0.008,
      tipRoundness: 0.36,
      stations: 4,
      colLitBase: cBase,
      colLitTip: cWave,
      colShadeBase: cShade,
      colShadeTip: cBase,
      colUnderside: cShade,
      colCutEdge: cGoldEdge,
      transform: m
    });
  }

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}

/**
 * Segment 2 of Gold Fox's continuous sweeping C-crescent tail (`tail_mid` -> `tail_tip`):
 * Smoothly swells at mid-arc with diagonal longitudinal honey-gold wave tongues (matching `04-five-boss-encounters.png`,
 * zero horizontal white bamboo rings!).
 */
export function buildTailMidGeometry(spec: GoldFoxAssetSpec): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cBase = new THREE.Color(p.tailGoldBase);
  const cWave = new THREE.Color(p.tailGoldWave);
  const cHigh = new THREE.Color(p.tailGoldHighlight);
  const cCream = new THREE.Color(p.tailCreamCrescent);
  const cEdge = new THREE.Color(p.paperWhiteEdge);

  const up0 = new THREE.Vector3(0, 0.26, 0.96).normalize();
  const up1 = new THREE.Vector3(0, -0.08, 1.00).normalize();

  // Diagonal S-wave color split starting cleanly along the inner (+Z) curve of upper tail_mid!
  const midColorAt = (creamThreshold: number) => (sinA: number, cosA: number): THREE.Color => {
    const wave = cosA + 0.18 * Math.cos(sinA * Math.PI);
    if (wave > creamThreshold) return cCream.clone();
    return cosA < -0.25 ? cBase.clone() : cosA > 0.25 ? cHigh.clone() : cWave.clone();
  };

  addOrigamiLoft(
    surfTc,
    [
      { center: new THREE.Vector3(0, -0.016, 0.004), rx: 0.118, ry: 0.134, up: up0, facetSharpness: 0.014, colTop: cHigh, colMid: cWave, colBottom: cBase },
      { center: new THREE.Vector3(0, 0.075, -0.014), rx: 0.132, ry: 0.148, up: up0, facetSharpness: 0.014, colTop: cHigh, colMid: cWave, colBottom: cBase, colorAt: midColorAt(0.76) },
      { center: new THREE.Vector3(0, 0.158, -0.016), rx: 0.126, ry: 0.142, up: up1, facetSharpness: 0.014, colTop: cHigh, colMid: cWave, colBottom: cBase, colorAt: midColorAt(0.42) },
      { center: new THREE.Vector3(0, 0.224, -0.008), rx: 0.116, ry: 0.130, up: up1, facetSharpness: 0.014, colTop: cCream, colMid: cHigh, colBottom: cWave, colorAt: midColorAt(0.08) }
    ],
    14,
    new THREE.Vector3(0, -0.95, 0.3).normalize(),
    new THREE.Vector3(0, 0.98, 0.18).normalize(),
    0.016
  );

  // Sweeping diagonal golden wave-tongue petals hugging the left & right flanks of the crescent curve!
  for (const side of [1, -1] as const) {
    const zAx = new THREE.Vector3(-side * 0.06, 0.94, 0.33).normalize();
    const rawY = new THREE.Vector3(side * 0.97, 0.08, -0.22).normalize();
    const xAx = new THREE.Vector3().crossVectors(rawY, zAx).normalize();
    const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
    const m = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
    m.setPosition(side * 0.106, 0.055, -0.025);
    addFoldedOrigamiBlade(surfTc, edgeTc, {
      length: 0.195,
      maxHalfWidth: 0.054,
      baseWidthRatio: 0.42,
      thickness: 0.0055,
      archHeight: 0.016,
      foldRidge: 0.009,
      tipRoundness: 0.38,
      stations: 5,
      colLitBase: cBase,
      colLitTip: cHigh,
      colShadeBase: cBase,
      colShadeTip: cWave,
      colUnderside: cBase,
      colCutEdge: cEdge,
      transform: m
    });
  }

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}

/**
 * Segment 3 of Gold Fox's giant crescent tail (`tail_tip`):
 * Strictly MONOTONIC crescent-moon taper curving gracefully forward & slightly downward (`新月圆弧圆尾尖`),
 * completely eliminating any bulbous cotton-swab ball while keeping a soft rounded crescent dome tip (`r ~ 0.018m`,
 * visually distinct from Red Fox's jagged spear-leaf tail)!
 */
export function buildTailTipCrescentGeometry(spec: GoldFoxAssetSpec): { surf: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const p = spec.palette;
  const surfTc = new TriCollector();
  const edgeTc = new TriCollector();

  const cGoldWave = new THREE.Color(p.tailGoldWave);
  const cGoldHigh = new THREE.Color(p.tailGoldHighlight);
  const cGoldBase = new THREE.Color(p.tailGoldBase);
  const cCream = new THREE.Color(p.tailCreamCrescent);
  const cCreamBright = new THREE.Color('#FFFDF7');
  const cCreamShade = new THREE.Color(p.tailCreamShade);
  const cEdge = new THREE.Color(p.paperWhiteEdge);

  const right = new THREE.Vector3(1, 0, 0);
  const fwd0 = new THREE.Vector3(0, 0.94, 0.34).normalize();
  const fwd1 = new THREE.Vector3(0, 0.72, 0.69).normalize();
  const fwd2 = new THREE.Vector3(0, 0.40, 0.92).normalize();
  const fwd3 = new THREE.Vector3(0, 0.06, 1.00).normalize();
  const fwd4 = new THREE.Vector3(0, -0.22, 0.98).normalize();

  const upFromFwd = (f: THREE.Vector3) => new THREE.Vector3().crossVectors(f, right).normalize();

  // Diagonal sweeping golden wave tongue climbing along the outer dorsal spine (-cosA) while inner belly (+cosA) is cream!
  const waveTransitionColor = (goldOuterThresholdCos: number) => (sinA: number, cosA: number): THREE.Color => {
    const wave = cosA + 0.16 * Math.cos(sinA * Math.PI);
    if (wave < goldOuterThresholdCos) {
      return wave < goldOuterThresholdCos - 0.25 ? cGoldBase.clone() : cGoldWave.clone();
    }
    return cosA > 0.35 ? cCreamShade.clone() : cCreamBright.clone();
  };

  addOrigamiLoft(
    surfTc,
    [
      {
        center: new THREE.Vector3(0, -0.016, -0.006),
        rx: 0.116,
        ry: 0.130,
        up: upFromFwd(fwd0),
        facetSharpness: 0.010,
        colTop: cCreamBright,
        colMid: cGoldWave,
        colBottom: cGoldBase,
        colorAt: waveTransitionColor(0.05)
      },
      {
        center: new THREE.Vector3(0, 0.062, 0.036),
        rx: 0.098,
        ry: 0.112,
        up: upFromFwd(fwd1),
        facetSharpness: 0.010,
        colTop: cCreamBright,
        colMid: cCream,
        colBottom: cGoldWave,
        colorAt: waveTransitionColor(-0.32)
      },
      {
        center: new THREE.Vector3(0, 0.125, 0.104),
        rx: 0.072,
        ry: 0.084,
        up: upFromFwd(fwd2),
        facetSharpness: 0.008,
        colTop: cCreamBright,
        colMid: cCream,
        colBottom: cCreamShade,
        colorAt: waveTransitionColor(-0.72)
      },
      {
        center: new THREE.Vector3(0, 0.158, 0.178),
        rx: 0.045,
        ry: 0.052,
        up: upFromFwd(fwd3),
        facetSharpness: 0.006,
        colTop: cCreamBright,
        colMid: cCream,
        colBottom: cCreamShade
      },
      {
        center: new THREE.Vector3(0, 0.158, 0.236),
        rx: 0.020,
        ry: 0.023,
        up: upFromFwd(fwd4),
        facetSharpness: 0.004,
        colTop: cCreamBright,
        colMid: cCream,
        colBottom: cCreamShade
      }
    ],
    14,
    new THREE.Vector3(0, -0.94, -0.34).normalize(),
    fwd4,
    0.016 // Graceful rounded crescent tip (sleek curved crescent, NOT a cotton-swab ball and NOT a sharp thorn!)
  );

  // Outer dorsal golden crescent wave-crest tongue overlapping the base of the cream crescent tip!
  {
    const zAx = new THREE.Vector3(0, 0.76, 0.65).normalize();
    const rawY = new THREE.Vector3(0, 0.65, -0.76).normalize();
    const xAx = new THREE.Vector3().crossVectors(rawY, zAx).normalize();
    const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
    const m = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
    m.setPosition(0, -0.005, -0.095);
    addFoldedOrigamiBlade(surfTc, edgeTc, {
      length: 0.165,
      maxHalfWidth: 0.072,
      baseWidthRatio: 0.65,
      thickness: 0.006,
      archHeight: 0.018,
      foldRidge: 0.010,
      tipRoundness: 0.42,
      stations: 5,
      colLitBase: cGoldBase,
      colLitTip: cGoldHigh,
      colShadeBase: cGoldBase,
      colShadeTip: cGoldWave,
      colUnderside: cGoldBase,
      colCutEdge: cEdge,
      transform: m
    });
  }

  return { surf: surfTc.toGeometry(), edge: edgeTc.toGeometry() };
}
