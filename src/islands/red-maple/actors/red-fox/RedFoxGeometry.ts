import * as THREE from 'three';

export type RedFoxClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'attackTailCleave'
  | 'hit'
  | 'guardBreak'
  | 'recover'
  | 'defeat';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type RedFoxSocketName =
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

export type RedFoxBoneName =
  | 'root_ground'
  | 'body_pelvis'
  | 'spine_chest'
  | 'neck'
  | 'head'
  | 'jaw'
  | 'ear_l'
  | 'ear_r'
  | 'mantle_leaf_l'
  | 'mantle_leaf_r'
  | 'dorsal_bract'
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

export interface RedFoxAssetSpec {
  schema: string;
  id: string;
  displayName: string;
  island: string;
  category: string;
  coordinateSystem?: {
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
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    RedFoxSocketName,
    {
      bone: RedFoxBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathAmp: number;
      tailSwayRad: number;
      mantleFlutterRad: number;
      earTwitchRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      strideZ: number;
      stepHeight: number;
      bodyBobAmp: number;
      spinePitchRad: number;
      tailBounceRad: number;
      suggestedForwardStepMeters: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      hopHeight: number;
      bankRollRad: number;
      spineBendYawRad: number;
      tailDragYawRad: number;
      stepLiftHeight: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      chestDropY: number;
      pelvisLiftY: number;
      frontBraceWideX: number;
      frontBraceForwardZ: number;
      mantleFlareRad: number;
      tailCoilPitchRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      apexHeight: number;
      lungeLocalZ: number;
      airStart: number;
      airEnd: number;
      jawBiteRad: number;
      landCrouchY: number;
      suggestedLungeMeters: number;
    };
    attackTailCleave: {
      durationSec: number;
      loop: boolean;
      windupEnd: number;
      cleaveEnd: number;
      torsoTwistYawRad: number;
      tailSweepYawRad: number;
      tailFlattenPitchRad: number;
      forepawStompHeight: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilPitchRad: number;
      recoilYawRad: number;
      recoilBackZ: number;
      earPinRad: number;
      tailWhipRad: number;
    };
    guardBreak: {
      durationSec: number;
      loop: boolean;
      collapseChestY: number;
      collapsePelvisY: number;
      foreSplayX: number;
      mantleOpenRollRad: number;
      dorsalOpenPitchRad: number;
      weakCoreLiftY: number;
      weakCoreOpenScale: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      initialShakeAmp: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      pelvisDropY: number;
      chestDropY: number;
      sideRollRad: number;
      pawSplayX: number;
      tailDroopPitchRad: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn, cleave, or recoil direction sign (+1 left/CCW, -1 right/CW). Never moves world root. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical jump/hop arc on local body bones (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Game-controlled orange telegraph rim intensity in [0, 1]. Default 0. */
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


export interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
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
 * Emits a guaranteed non-degenerate, outward-facing CCW triangle into a non-indexed buffer.
 */
function pushOutwardTriangle(
  positions: number[],
  colors: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  ca: THREE.Color,
  cb: THREE.Color,
  cc: THREE.Color,
  outwardRefDir: THREE.Vector3
): void {
  const e1x = b.x - a.x;
  const e1y = b.y - a.y;
  const e1z = b.z - a.z;
  const e2x = c.x - a.x;
  const e2y = c.y - a.y;
  const e2z = c.z - a.z;

  const nx = e1y * e2z - e1z * e2y;
  const ny = e1z * e2x - e1x * e2z;
  const nz = e1x * e2y - e1y * e2x;
  const areaSq = nx * nx + ny * ny + nz * nz;
  if (areaSq < 1e-12) {
    return;
  }

  const dot = nx * outwardRefDir.x + ny * outwardRefDir.y + nz * outwardRefDir.z;
  if (dot >= 0) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  } else {
    positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    colors.push(ca.r, ca.g, ca.b, cc.r, cc.g, cc.b, cb.r, cb.g, cb.b);
  }
}

export interface HullSection {
  center: THREE.Vector3;
  points: THREE.Vector3[];
}

/**
 * Builds a closed, faceted origami lofted hull across ordered perimeter sections.
 * Every triangle is verified against the section interior axis so outward CCW winding is 100% guaranteed.
 */
export function buildOrigamiLoftedHull(
  sections: HullSection[],
  colorFn: (pos: THREE.Vector3, normalDir: THREE.Vector3, ringNorm: number) => THREE.Color,
  capStart = true,
  capEnd = true
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const segCount = sections[0].points.length;
  const ringCount = sections.length;

  const tmpCentroid = new THREE.Vector3();
  const tmpAxisCenter = new THREE.Vector3();
  const tmpOutDir = new THREE.Vector3();

  for (let r = 0; r < ringCount - 1; r++) {
    const secA = sections[r];
    const secB = sections[r + 1];
    const rNormA = r / Math.max(1, ringCount - 1);
    const rNormB = (r + 1) / Math.max(1, ringCount - 1);
    tmpAxisCenter.copy(secA.center).add(secB.center).multiplyScalar(0.5);

    for (let s = 0; s < segCount; s++) {
      const sn = (s + 1) % segCount;
      const a = secA.points[s];
      const b = secA.points[sn];
      const c = secB.points[sn];
      const d = secB.points[s];

      tmpCentroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      tmpOutDir.copy(tmpCentroid).sub(tmpAxisCenter);
      if (tmpOutDir.lengthSq() < 1e-10) tmpOutDir.set(0, 1, 0);
      tmpOutDir.normalize();
      pushOutwardTriangle(
        positions,
        colors,
        a,
        b,
        c,
        colorFn(a, tmpOutDir, rNormA),
        colorFn(b, tmpOutDir, rNormA),
        colorFn(c, tmpOutDir, rNormB),
        tmpOutDir
      );

      tmpCentroid.copy(a).add(c).add(d).multiplyScalar(1 / 3);
      tmpOutDir.copy(tmpCentroid).sub(tmpAxisCenter);
      if (tmpOutDir.lengthSq() < 1e-10) tmpOutDir.set(0, 1, 0);
      tmpOutDir.normalize();
      pushOutwardTriangle(
        positions,
        colors,
        a,
        c,
        d,
        colorFn(a, tmpOutDir, rNormA),
        colorFn(c, tmpOutDir, rNormB),
        colorFn(d, tmpOutDir, rNormB),
        tmpOutDir
      );
    }
  }

  if (capStart && ringCount >= 2) {
    const first = sections[0];
    const next = sections[1];
    const capOut = first.center.clone().sub(next.center);
    if (capOut.lengthSq() < 1e-10) capOut.set(0, -1, 0);
    capOut.normalize();
    const cCenter = colorFn(first.center, capOut, 0);
    for (let s = 0; s < segCount; s++) {
      const sn = (s + 1) % segCount;
      const pA = first.points[s];
      const pB = first.points[sn];
      pushOutwardTriangle(
        positions,
        colors,
        first.center,
        pB,
        pA,
        cCenter,
        colorFn(pB, capOut, 0),
        colorFn(pA, capOut, 0),
        capOut
      );
    }
  }

  if (capEnd && ringCount >= 2) {
    const last = sections[ringCount - 1];
    const prev = sections[ringCount - 2];
    const capOut = last.center.clone().sub(prev.center);
    if (capOut.lengthSq() < 1e-10) capOut.set(0, 1, 0);
    capOut.normalize();
    const cCenter = colorFn(last.center, capOut, 1);
    for (let s = 0; s < segCount; s++) {
      const sn = (s + 1) % segCount;
      const pA = last.points[s];
      const pB = last.points[sn];
      pushOutwardTriangle(
        positions,
        colors,
        last.center,
        pA,
        pB,
        cCenter,
        colorFn(pA, capOut, 1),
        colorFn(pB, capOut, 1),
        capOut
      );
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

export function makeOctaCrossSectionZ(
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ryTop: number,
  ryBot: number,
  shoulderWiden = 1.0
): HullSection {
  const pts: THREE.Vector3[] = [
    new THREE.Vector3(cx, cy + ryTop, cz),
    new THREE.Vector3(cx + rx * 0.76 * shoulderWiden, cy + ryTop * 0.62, cz),
    new THREE.Vector3(cx + rx, cy + ryTop * 0.04, cz),
    new THREE.Vector3(cx + rx * 0.68, cy - ryBot * 0.68, cz),
    new THREE.Vector3(cx, cy - ryBot, cz),
    new THREE.Vector3(cx - rx * 0.68, cy - ryBot * 0.68, cz),
    new THREE.Vector3(cx - rx, cy + ryTop * 0.04, cz),
    new THREE.Vector3(cx - rx * 0.76 * shoulderWiden, cy + ryTop * 0.62, cz)
  ];
  return {
    center: new THREE.Vector3(cx, cy + (ryTop - ryBot) * 0.15, cz),
    points: pts
  };
}

/**
 * Builds a two-material die-cut cardstock cutout with guaranteed CCW 2D contour, optional 3D fold/curvature warp,
 * colored front/back paper faces (Group 0 -> surfaceMaterial) and crisp warm paper-white cut edge (Group 1 -> cutEdgeMaterial).
 */
export function buildCardstockCutout3D(
  outlinePts: Array<[number, number]>,
  thickness: number,
  faceColorFn: (pos: THREE.Vector3) => THREE.Color,
  edgeColorHex: string,
  warpFn?: (v: THREE.Vector3) => void
): THREE.BufferGeometry {
  const vec2Pts = outlinePts.map(([x, y]) => new THREE.Vector2(x, y));
  if (THREE.ShapeUtils.isClockWise(vec2Pts)) {
    vec2Pts.reverse();
  }

  const shape = new THREE.Shape(vec2Pts);
  const extruded = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: thickness,
    bevelEnabled: false
  });
  extruded.translate(0, 0, -thickness * 0.5);

  const posAttr = extruded.getAttribute('position');
  const v = new THREE.Vector3();
  if (warpFn) {
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i);
      warpFn(v);
      posAttr.setXYZ(i, v.x, v.y, v.z);
    }
  }
  extruded.computeVertexNormals();

  const edgeCol = new THREE.Color(edgeColorHex);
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
    v.fromBufferAttribute(posAttr, i);
    const c = isEdgeVertex[i] ? edgeCol : faceColorFn(v);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  extruded.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return extruded;
}

/**
 * Generates an authentic 5-lobed Japanese/autumn origami maple leaf 2D silhouette (scaled by `radius`),
 * with central main lobe (+Y), two upper-lateral lobes, two lower-lateral lobes, sharp sinuses, and short petiole stem (-Y).
 */
function makeFiveLobeMapleOutline(radius: number, withStem = true): Array<[number, number]> {
  const raw: Array<[number, number]> = withStem
    ? [
        [-0.036, -0.44],
        [-0.028, -0.21],
        [-0.22, -0.21],
        [-0.68, -0.17],
        [-0.30, 0.02],
        [-0.85, 0.48],
        [-0.26, 0.36],
        [-0.35, 0.71],
        [0.0, 1.04],
        [0.35, 0.71],
        [0.26, 0.36],
        [0.85, 0.48],
        [0.30, 0.02],
        [0.68, -0.17],
        [0.22, -0.21],
        [0.028, -0.21],
        [0.036, -0.44]
      ]
    : [
        [0.0, -0.24],
        [-0.20, -0.20],
        [-0.66, -0.17],
        [-0.29, 0.01],
        [-0.84, 0.48],
        [-0.25, 0.35],
        [-0.34, 0.69],
        [0.0, 1.04],
        [0.34, 0.69],
        [0.25, 0.35],
        [0.84, 0.48],
        [0.29, 0.01],
        [0.66, -0.17],
        [0.20, -0.20]
      ];

  return raw.map(([x, y]) => [x * radius, y * radius]);
}

export function buildFiveLobeMapleGeometry(opts: {
  radius: number;
  thickness: number;
  creaseAmp: number;
  domeBendZ: number;
  cylWrapX?: number;
  withStem?: boolean;
  colBright: THREE.Color;
  colBase: THREE.Color;
  colShade: THREE.Color;
  edgeHex: string;
}): THREE.BufferGeometry {
  const outline = makeFiveLobeMapleOutline(opts.radius, opts.withStem ?? true);
  return buildCardstockCutout3D(
    outline,
    opts.thickness,
    (pos) => {
      const rNorm = THREE.MathUtils.clamp(Math.hypot(pos.x, pos.y) / Math.max(0.001, opts.radius), 0, 1);
      const angle = Math.atan2(pos.x, Math.max(-0.4 * opts.radius, pos.y));
      const ribWave = Math.cos(angle * 5.0) * 0.5 + 0.5;
      const c = opts.colBase.clone().lerp(opts.colBright, rNorm * 0.72);
      c.lerp(opts.colShade, (1 - ribWave) * 0.32);
      return c;
    },
    opts.edgeHex,
    (v) => {
      const rNorm = THREE.MathUtils.clamp(Math.hypot(v.x, v.y) / Math.max(0.001, opts.radius), 0, 1.15);
      const angle = Math.atan2(v.x, v.y + opts.radius * 0.14);
      const fiveRibCrease = Math.cos(angle * 4.2) * opts.creaseAmp * Math.sin(Math.min(1, rNorm) * Math.PI);
      const dome = -Math.pow(rNorm, 1.55) * opts.domeBendZ;
      const cylWrap = opts.cylWrapX ? -Math.pow(v.x / opts.radius, 2) * opts.cylWrapX : 0;
      v.z += fiveRibCrease + dome + cylWrap;
    }
  );
}

/**
 * Builds the rear pelvis & athletic waist origami hull in local `body_pelvis` space.
 */
export function buildPelvisTorsoGeometry(spec: RedFoxAssetSpec): THREE.BufferGeometry {
  const colTop = new THREE.Color(spec.palette.crimsonPrimary);
  const colBright = new THREE.Color(spec.palette.crimsonBright);
  const colShade = new THREE.Color(spec.palette.crimsonShade);

  const sections: HullSection[] = [
    makeOctaCrossSectionZ(0, 0.04, -0.22, 0.075, 0.085, 0.065, 0.9),
    makeOctaCrossSectionZ(0, 0.025, -0.12, 0.152, 0.138, 0.118, 1.02),
    makeOctaCrossSectionZ(0, 0.015, 0.02, 0.158, 0.146, 0.128, 1.04),
    makeOctaCrossSectionZ(0, 0.025, 0.18, 0.142, 0.136, 0.122, 0.98),
    makeOctaCrossSectionZ(0, 0.045, 0.34, 0.150, 0.142, 0.125, 1.0)
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm, rNorm) => {
    const up = THREE.MathUtils.clamp(norm.y * 0.5 + 0.5, 0, 1);
    const c = colShade.clone().lerp(colTop, THREE.MathUtils.clamp(up * 1.25, 0, 1));
    if (norm.y > 0.35) {
      c.lerp(colBright, (norm.y - 0.35) * 0.65 * rNorm);
    }
    return c;
  });
}

/**
 * Builds the broad, muscular origami front chest hull in local `spine_chest` space.
 * Terminates cleanly at z = 0.175 so the 5-pointed warm cream-white chest mane drapes smoothly in front with zero red bleed-through!
 */
export function buildChestTorsoGeometry(spec: RedFoxAssetSpec): THREE.BufferGeometry {
  const colTop = new THREE.Color(spec.palette.crimsonPrimary);
  const colBright = new THREE.Color(spec.palette.crimsonBright);
  const colShade = new THREE.Color(spec.palette.crimsonShade);

  const sections: HullSection[] = [
    makeOctaCrossSectionZ(0, -0.01, -0.14, 0.144, 0.134, 0.118, 0.98),
    makeOctaCrossSectionZ(0, 0.00, -0.02, 0.176, 0.158, 0.145, 1.08),
    makeOctaCrossSectionZ(0, 0.015, 0.08, 0.182, 0.162, 0.146, 1.10),
    makeOctaCrossSectionZ(0, 0.045, 0.155, 0.128, 0.124, 0.102, 1.0),
    makeOctaCrossSectionZ(0, 0.075, 0.182, 0.078, 0.078, 0.056, 0.92)
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm) => {
    const up = THREE.MathUtils.clamp(norm.y * 0.5 + 0.5, 0, 1);
    const c = colShade.clone().lerp(colTop, THREE.MathUtils.clamp(up * 1.2, 0, 1));
    if (norm.y > 0.25) {
      c.lerp(colBright, (norm.y - 0.25) * 0.68);
    }
    return c;
  });
}

/**
 * Builds the origami neck column in local `neck` space.
 */
export function buildNeckGeometry(spec: RedFoxAssetSpec): THREE.BufferGeometry {
  const colTop = new THREE.Color(spec.palette.crimsonBright);
  const colMid = new THREE.Color(spec.palette.crimsonPrimary);
  const colFront = new THREE.Color(spec.palette.creamRuff);

  const sections: HullSection[] = [
    makeOctaCrossSectionZ(0, -0.05, -0.05, 0.116, 0.104, 0.092, 1.0),
    makeOctaCrossSectionZ(0, 0.03, 0.03, 0.106, 0.096, 0.086, 1.0),
    makeOctaCrossSectionZ(0, 0.11, 0.10, 0.094, 0.086, 0.074, 0.96)
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm) => {
    if (norm.y < -0.15 && norm.z > 0.10) {
      return colFront.clone();
    }
    return colMid.clone().lerp(colTop, THREE.MathUtils.clamp(norm.y * 0.5 + 0.5, 0, 1));
  });
}

/**
 * Builds the angular origami crimson fox head & razor wedge snout in local `head` space.
 */
export function buildHeadSkullGeometry(spec: RedFoxAssetSpec): THREE.BufferGeometry {
  const colBright = new THREE.Color(spec.palette.crimsonBright);
  const colPrimary = new THREE.Color(spec.palette.crimsonPrimary);
  const colShade = new THREE.Color(spec.palette.crimsonShade);
  const colCream = new THREE.Color(spec.palette.creamCutout);

  const sections: HullSection[] = [
    makeOctaCrossSectionZ(0, 0.02, -0.11, 0.095, 0.095, 0.072, 0.95),
    makeOctaCrossSectionZ(0, 0.025, -0.03, 0.142, 0.122, 0.088, 1.08),
    makeOctaCrossSectionZ(0, 0.015, 0.05, 0.136, 0.106, 0.076, 1.05),
    makeOctaCrossSectionZ(0, -0.008, 0.13, 0.082, 0.068, 0.045, 0.96),
    makeOctaCrossSectionZ(0, -0.026, 0.205, 0.042, 0.038, 0.024, 0.90),
    makeOctaCrossSectionZ(0, -0.036, 0.252, 0.018, 0.018, 0.012, 0.85)
  ];

  return buildOrigamiLoftedHull(sections, (pos, norm) => {
    if (norm.y < -0.22 && pos.z > 0.01) {
      return colCream.clone();
    }
    const up = THREE.MathUtils.clamp(norm.y * 0.55 + 0.48, 0, 1);
    const c = colShade.clone().lerp(colPrimary, up);
    if (norm.y > 0.28) {
      c.lerp(colBright, (norm.y - 0.28) * 0.78);
    }
    return c;
  });
}

/**
 * Builds the articulated warm cream-white lower jaw in local `jaw` space.
 */
export function buildLowerJawGeometry(spec: RedFoxAssetSpec): THREE.BufferGeometry {
  const colCream = new THREE.Color(spec.palette.creamCutout);
  const colCreamShade = new THREE.Color(spec.palette.creamRuffShade);
  const colMouthInner = new THREE.Color(spec.palette.ankleBurgundy);

  const sections: HullSection[] = [
    makeOctaCrossSectionZ(0, 0.005, -0.03, 0.064, 0.022, 0.032, 0.95),
    makeOctaCrossSectionZ(0, 0.004, 0.05, 0.052, 0.018, 0.028, 0.94),
    makeOctaCrossSectionZ(0, 0.006, 0.125, 0.030, 0.014, 0.020, 0.90),
    makeOctaCrossSectionZ(0, 0.010, 0.168, 0.014, 0.010, 0.012, 0.85)
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm) => {
    if (norm.y > 0.45) {
      return colMouthInner.clone();
    }
    return norm.y < -0.2 ? colCreamShade.clone() : colCream.clone();
  });
}

/**
 * Builds a sharp 3D folded triangular pyramid ear shell in local `ear_l` / `ear_r` space.
 */
export function buildOrigamiEarShellGeometry(spec: RedFoxAssetSpec, sideSign: 1 | -1): THREE.BufferGeometry {
  const colBright = new THREE.Color(spec.palette.crimsonBright);
  const colPrimary = new THREE.Color(spec.palette.crimsonPrimary);
  const colShade = new THREE.Color(spec.palette.crimsonShade);

  const sections: HullSection[] = [
    {
      center: new THREE.Vector3(0, 0.0, 0),
      points: [
        new THREE.Vector3(-0.050 * sideSign, 0.0, 0.026),
        new THREE.Vector3(0.054 * sideSign, -0.012, 0.022),
        new THREE.Vector3(0.040 * sideSign, -0.008, -0.032),
        new THREE.Vector3(-0.038 * sideSign, 0.0, -0.028)
      ]
    },
    {
      center: new THREE.Vector3(0.012 * sideSign, 0.105, -0.005),
      points: [
        new THREE.Vector3(-0.032 * sideSign, 0.105, 0.018),
        new THREE.Vector3(0.044 * sideSign, 0.098, 0.014),
        new THREE.Vector3(0.030 * sideSign, 0.102, -0.026),
        new THREE.Vector3(-0.024 * sideSign, 0.105, -0.022)
      ]
    },
    {
      center: new THREE.Vector3(0.024 * sideSign, 0.206, -0.014),
      points: [
        new THREE.Vector3(0.016 * sideSign, 0.208, 0.005),
        new THREE.Vector3(0.032 * sideSign, 0.204, 0.003),
        new THREE.Vector3(0.027 * sideSign, 0.205, -0.019),
        new THREE.Vector3(0.017 * sideSign, 0.207, -0.017)
      ]
    }
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm, rNorm) => {
    if (norm.z < -0.2) {
      return colShade.clone().lerp(colPrimary, rNorm * 0.5);
    }
    return colPrimary.clone().lerp(colBright, rNorm * 0.75);
  });
}

/**
 * Builds a bold 3D 4-faceted origami crimson crown crest horn-spike standing proudly between the two ears!
 */
export function buildCrownCrestHornGeometry(spec: RedFoxAssetSpec, sideSign: 1 | -1): THREE.BufferGeometry {
  const colBright = new THREE.Color('#E36C55');
  const colPrimary = new THREE.Color(spec.palette.crimsonPrimary);
  const colDeep = new THREE.Color(spec.palette.crimsonDeepBract);

  const sections: HullSection[] = [
    {
      center: new THREE.Vector3(0, 0, 0),
      points: [
        new THREE.Vector3(0, 0, 0.044),
        new THREE.Vector3(0.035 * sideSign, 0, 0.004),
        new THREE.Vector3(0, 0, -0.042),
        new THREE.Vector3(-0.028 * sideSign, 0, 0.004)
      ]
    },
    {
      center: new THREE.Vector3(0.005 * sideSign, 0.095, 0.006),
      points: [
        new THREE.Vector3(0.004 * sideSign, 0.095, 0.034),
        new THREE.Vector3(0.026 * sideSign, 0.095, 0.004),
        new THREE.Vector3(0.005 * sideSign, 0.095, -0.026),
        new THREE.Vector3(-0.016 * sideSign, 0.095, 0.004)
      ]
    },
    {
      center: new THREE.Vector3(0.010 * sideSign, 0.204, 0.010),
      points: [
        new THREE.Vector3(0.010 * sideSign, 0.205, 0.016),
        new THREE.Vector3(0.015 * sideSign, 0.204, 0.010),
        new THREE.Vector3(0.010 * sideSign, 0.204, 0.004),
        new THREE.Vector3(0.005 * sideSign, 0.204, 0.010)
      ]
    }
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm, rNorm) => {
    if (norm.z > 0.12) return colPrimary.clone().lerp(colBright, 0.55 + rNorm * 0.45);
    return colDeep.clone().lerp(colPrimary, 0.25 + rNorm * 0.55);
  });
}

export function buildUpperLimbGeometry(
  length: number,
  topRx: number,
  topRz: number,
  botRx: number,
  botRz: number,
  colBright: THREE.Color,
  colPrimary: THREE.Color,
  colShade: THREE.Color
): THREE.BufferGeometry {
  const makeHexRing = (y: number, rx: number, rz: number, zShift = 0): HullSection => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.sin(a) * rx, y, Math.cos(a) * rz + zShift));
    }
    return { center: new THREE.Vector3(0, y, zShift), points: pts };
  };

  const sections: HullSection[] = [
    makeHexRing(0.035, topRx * 0.82, topRz * 0.82, 0.005),
    makeHexRing(-length * 0.16, topRx, topRz, 0.010),
    makeHexRing(-length * 0.62, THREE.MathUtils.lerp(topRx, botRx, 0.62), THREE.MathUtils.lerp(topRz, botRz, 0.62), 0.003),
    makeHexRing(-length - 0.018, botRx, botRz, -0.004)
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm, rNorm) => {
    const light = THREE.MathUtils.clamp(norm.z * 0.35 + norm.y * 0.25 + 0.55, 0, 1);
    const c = colShade.clone().lerp(colPrimary, light);
    if (rNorm < 0.5 && norm.z > 0.2) {
      c.lerp(colBright, 0.35);
    }
    return c;
  });
}

export function buildLowerLimbGeometry(
  length: number,
  topRx: number,
  topRz: number,
  botRx: number,
  botRz: number,
  colUpper: THREE.Color,
  colBurgundy: THREE.Color,
  colBurgundyDeep: THREE.Color
): THREE.BufferGeometry {
  const makeHexRing = (y: number, rx: number, rz: number): HullSection => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.sin(a) * rx, y, Math.cos(a) * rz));
    }
    return { center: new THREE.Vector3(0, y, 0), points: pts };
  };

  const sections: HullSection[] = [
    makeHexRing(0.020, topRx * 0.88, topRz * 0.88),
    makeHexRing(-length * 0.34, THREE.MathUtils.lerp(topRx, botRx, 0.34), THREE.MathUtils.lerp(topRz, botRz, 0.34)),
    makeHexRing(-length * 0.48, THREE.MathUtils.lerp(topRx, botRx, 0.48), THREE.MathUtils.lerp(topRz, botRz, 0.48)),
    makeHexRing(-length * 0.76, THREE.MathUtils.lerp(topRx, botRx, 0.76), THREE.MathUtils.lerp(topRz, botRz, 0.76)),
    makeHexRing(-length - 0.012, botRx, botRz)
  ];

  return buildOrigamiLoftedHull(sections, (pos, norm) => {
    const chevronY = -length * 0.39 - Math.abs(pos.x) * 0.28;
    if (pos.y <= chevronY) {
      return norm.z > 0.15 ? colBurgundy.clone() : colBurgundyDeep.clone();
    }
    return colUpper.clone();
  });
}

export function buildOrigamiFoxPawGeometry(
  ankleHeight: number,
  halfWidth: number,
  pawLength: number,
  colMain: THREE.Color,
  colCleftShade: THREE.Color,
  colSole: THREE.Color
): THREE.BufferGeometry {
  const ySole = -ankleHeight;
  const zBack = -pawLength * 0.36;
  const zMid = pawLength * 0.18;
  const zFront = pawLength * 0.64;

  const makePawRing = (y: number, scaleXZ: number, cleftIndent: number, zBias = 0): HullSection => {
    const hw = halfWidth * scaleXZ;
    const zb = zBack * scaleXZ + zBias;
    const zm = zMid * scaleXZ + zBias;
    const zf = zFront * scaleXZ + zBias;
    const pts: THREE.Vector3[] = [
      new THREE.Vector3(0, y, zf * 1.04),
      new THREE.Vector3(hw * 0.33, y, zf - cleftIndent),
      new THREE.Vector3(hw * 0.68, y, zf * 0.94),
      new THREE.Vector3(hw * 1.0, y, zm),
      new THREE.Vector3(hw * 0.76, y, zb * 0.82),
      new THREE.Vector3(0, y, zb),
      new THREE.Vector3(-hw * 0.76, y, zb * 0.82),
      new THREE.Vector3(-hw * 1.0, y, zm),
      new THREE.Vector3(-hw * 0.68, y, zf * 0.94),
      new THREE.Vector3(-hw * 0.33, y, zf - cleftIndent)
    ];
    return { center: new THREE.Vector3(0, y, zBias + pawLength * 0.08 * scaleXZ), points: pts };
  };

  const sections: HullSection[] = [
    makePawRing(ySole, 1.0, 0.022, 0.008),
    makePawRing(ySole + ankleHeight * 0.45, 1.02, 0.026, 0.006),
    makePawRing(ySole + ankleHeight * 0.86, 0.80, 0.016, -0.004),
    makePawRing(0.010, 0.56, 0.004, -0.010)
  ];

  return buildOrigamiLoftedHull(sections, (pos, norm) => {
    if (norm.y < -0.75) {
      return colSole.clone();
    }
    const absX = Math.abs(pos.x);
    const inCleftBand = pos.z > pawLength * 0.22 && Math.abs(absX - halfWidth * 0.33) < halfWidth * 0.17;
    if (inCleftBand) {
      return colCleftShade.clone();
    }
    const topBlend = THREE.MathUtils.clamp(norm.y * 0.45 + 0.55, 0, 1);
    return colCleftShade.clone().lerp(colMain, THREE.MathUtils.clamp(topBlend * 1.25, 0.35, 1));
  });
}

export function buildWeakCoreCrystalGeometry(spec: RedFoxAssetSpec): THREE.BufferGeometry {
  const colBright = new THREE.Color(spec.palette.weakCoreGoldBright);
  const colAmber = new THREE.Color(spec.palette.weakCoreAmber);
  const colEmber = new THREE.Color(spec.palette.weakCoreEmber);

  const makeOctaY = (y: number, r: number): HullSection => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const star = i % 2 === 0 ? 1.12 : 0.86;
      pts.push(new THREE.Vector3(Math.sin(a) * r * star, y, Math.cos(a) * r * star));
    }
    return { center: new THREE.Vector3(0, y, 0), points: pts };
  };

  const sections: HullSection[] = [
    makeOctaY(-0.035, 0.018),
    makeOctaY(0.00, 0.068),
    makeOctaY(0.055, 0.082),
    makeOctaY(0.112, 0.042),
    makeOctaY(0.142, 0.008)
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm, rNorm) => {
    if (rNorm > 0.55 || norm.y > 0.35) {
      return colAmber.clone().lerp(colBright, 0.75);
    }
    return colEmber.clone().lerp(colAmber, THREE.MathUtils.clamp(norm.y * 0.5 + 0.65, 0, 1));
  });
}

export function buildTailBaseGeometry(spec: RedFoxAssetSpec): THREE.BufferGeometry {
  const colBright = new THREE.Color(spec.palette.crimsonBright);
  const colPrimary = new THREE.Color(spec.palette.crimsonPrimary);
  const colDeep = new THREE.Color(spec.palette.crimsonDeepBract);

  const makeTailRing = (cy: number, cz: number, rx: number, rz: number): HullSection => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const keel = i === 0 || i === 4 ? 1.14 : 1.0;
      pts.push(new THREE.Vector3(Math.sin(a) * rx, cy + Math.cos(a) * rz * 0.22, cz + Math.cos(a) * rz * keel));
    }
    return { center: new THREE.Vector3(0, cy, cz), points: pts };
  };

  const sections: HullSection[] = [
    makeTailRing(-0.02, 0.02, 0.068, 0.072),
    makeTailRing(0.09, -0.07, 0.128, 0.138),
    makeTailRing(0.21, -0.15, 0.172, 0.192),
    makeTailRing(0.325, -0.20, 0.186, 0.212)
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm, rNorm) => {
    const c = colDeep.clone().lerp(colPrimary, THREE.MathUtils.clamp(rNorm * 0.8 + norm.y * 0.35 + 0.25, 0, 1));
    if (norm.y > 0.25) c.lerp(colBright, 0.28);
    return c;
  });
}

/**
 * Builds the broad crimson mid-tail segment (`tail_mid` local space) PLUS a cohesive 3D sawtooth zigzag
 * crimson origami crown at the upper rim so the cream leaf tip emerges seamlessly from sharp red sawtooth points!
 */
export function buildTailMidGeometry(spec: RedFoxAssetSpec): THREE.BufferGeometry {
  const colBright = new THREE.Color(spec.palette.crimsonBright);
  const colPrimary = new THREE.Color(spec.palette.crimsonPrimary);
  const colShade = new THREE.Color(spec.palette.crimsonShade);

  // Use a normal axis strictly orthogonal to the tail_mid spine tangent (T ~ normalize(0, 0.88, 0.47))
  const makeTailRing = (
    cy: number,
    cz: number,
    rx: number,
    rz: number,
    tanY: number,
    tanZ: number,
    sawtoothAmp = 0,
    pinchAtTeeth = 1.0
  ): HullSection => {
    const tLen = Math.hypot(tanY, tanZ) || 1;
    const ty = tanY / tLen;
    const tz = tanZ / tLen;
    // Normal in YZ plane orthogonal to spine tangent, pointing toward +Z/-Y (inner tail curve)
    const ny = -tz;
    const nz = ty;

    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const keel = i === 0 || i === 6 ? 1.12 : 1.0;
      const isPeak = i % 2 === 0;
      const toothAlongTangent = sawtoothAmp * (isPeak ? 1.0 : -0.35);
      const radialScale = isPeak ? pinchAtTeeth : 1.02;
      const rSin = Math.sin(a) * rx * radialScale;
      const rCos = Math.cos(a) * rz * keel * radialScale;

      pts.push(
        new THREE.Vector3(
          rSin,
          cy + rCos * ny + toothAlongTangent * ty,
          cz + rCos * nz + toothAlongTangent * tz
        )
      );
    }
    return { center: new THREE.Vector3(0, cy, cz), points: pts };
  };

  const sections: HullSection[] = [
    makeTailRing(-0.03, 0.00, 0.176, 0.196, 0.96, 0.08, 0, 1.0),
    makeTailRing(0.085, 0.00, 0.194, 0.218, 0.94, 0.24, 0, 1.0),
    makeTailRing(0.185, 0.038, 0.180, 0.202, 0.88, 0.46, 0, 1.0),
    // Bold 6-tooth V-shaped crimson crown hugging flush onto the emerging white leaf tail tip!
    makeTailRing(0.268, 0.082, 0.156, 0.172, 0.80, 0.60, 0.095, 0.84)
  ];

  return buildOrigamiLoftedHull(sections, (_pos, norm, rNorm) => {
    const c = colShade.clone().lerp(colPrimary, THREE.MathUtils.clamp(norm.y * 0.4 + 0.65, 0, 1));
    if (Math.abs(norm.x) > 0.55 || rNorm > 0.75) {
      c.lerp(colBright, 0.28);
    }
    return c;
  });
}

/**
 * Builds the lush, full-bodied, sweeping RAZOR-SHARP LEAF-SHAPED WARM CREAM-WHITE TAIL TIP (`tail_tip` local space).
 * Cross-sections expand along the true normal orthogonal to the spine tangent (zero colinear flattening!),
 * anchored deep inside `tail_mid`'s crimson sawtooth crown so rotation never exposes a gap!
 */
export function buildLeafTailTipGeometry(spec: RedFoxAssetSpec): THREE.BufferGeometry {
  const colCream = new THREE.Color(spec.palette.creamCutout);
  const colCreamBright = new THREE.Color(spec.palette.paperWhiteEdge);
  const colCreamShade = new THREE.Color(spec.palette.creamRuffShade);

  const spineStations: Array<{ cy: number; cz: number; rx: number; rBlade: number }> = [
    { cy: -0.085, cz: -0.052, rx: 0.146, rBlade: 0.156 }, // Embedded deep inside tail_mid sawtooth collar
    { cy: -0.005, cz: 0.006, rx: 0.156, rBlade: 0.170 },  // Full-width base emerging from red sawtooth points
    { cy: 0.064, cz: 0.088, rx: 0.128, rBlade: 0.142 },
    { cy: 0.104, cz: 0.176, rx: 0.082, rBlade: 0.094 },
    { cy: 0.114, cz: 0.252, rx: 0.036, rBlade: 0.042 },
    { cy: 0.106, cz: 0.304, rx: 0.005, rBlade: 0.006 }   // Crisp pointed leaf spear tip (~1.32m world height)
  ];

  const sections: HullSection[] = spineStations.map((st, idx) => {
    const prev = spineStations[Math.max(0, idx - 1)];
    const next = spineStations[Math.min(spineStations.length - 1, idx + 1)];
    const dy = next.cy - prev.cy;
    const dz = next.cz - prev.cz;
    const len = Math.hypot(dy, dz) || 1;
    const ty = dy / len;
    const tz = dz / len;
    // Orthogonal normal in YZ plane: N dot T === 0!
    // Points toward +Z/-Y (ventral/inner curve), while -N points toward -Z/+Y (dorsal/upper ridge)
    const ny = -tz;
    const nz = ty;

    const { cy, cz, rx, rBlade } = st;
    const localPts: Array<[number, number]> = [
      [0, rBlade * 1.14],        // Ventral/inner leaf keel (+N)
      [rx * 0.70, rBlade * 0.54],
      [rx, 0],                   // Right lateral leaf fold
      [rx * 0.70, -rBlade * 0.54],
      [0, -rBlade * 1.16],       // Dorsal/outer leaf ridge (-N)
      [-rx * 0.70, -rBlade * 0.54],
      [-rx, 0],                  // Left lateral leaf fold
      [-rx * 0.70, rBlade * 0.54]
    ];
    const pts = localPts.map(([lx, lb]) => new THREE.Vector3(lx, cy + lb * ny, cz + lb * nz));
    return { center: new THREE.Vector3(0, cy, cz), points: pts };
  });

  return buildOrigamiLoftedHull(sections, (_pos, norm, rNorm) => {
    if (norm.y > 0.25) {
      return colCream.clone().lerp(colCreamBright, 0.55 + rNorm * 0.38);
    }
    if (norm.y < -0.25) {
      return colCreamShade.clone();
    }
    return colCream.clone();
  });
}
