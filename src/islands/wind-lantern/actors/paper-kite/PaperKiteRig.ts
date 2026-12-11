import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type PaperKiteClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type PaperKiteSocketName =
  | 'ground'
  | 'shadowCenter'
  | 'noseTip'
  | 'chestHit'
  | 'centerMass'
  | 'wingTipUpper'
  | 'wingTipLower'
  | 'tailKnot'
  | 'tailTipUpper'
  | 'tailTipLower';

export type PaperKiteBoneName =
  | 'root_ground'
  | 'shadow_ground'
  | 'hover_pivot'
  | 'kite_spine'
  | 'nose_flex'
  | 'wing_upper'
  | 'wing_lower'
  | 'tail_knot'
  | 'tail_upper_1'
  | 'tail_upper_2'
  | 'tail_upper_3'
  | 'tail_lower_1'
  | 'tail_lower_2'
  | 'tail_lower_3';

export type DeepPartial<T> = T extends ReadonlyArray<unknown>
  ? T
  : T extends (...args: never[]) => unknown
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

export interface PaperKiteAssetSpec {
  schema: string;
  id: string;
  assetCode?: string;
  displayName: string;
  island: string;
  category: string;
  coordinateSystem?: { up: string; forward: string; right: string; groundY: number; unit: string };
  palette: Record<string, string>;
  proportions: {
    hoverCenterY: number;
    restTiltRad: number;
    noseTipX: number;
    crossOffsetX: number;
    tailTipX: number;
    verticalHalfSpan: number;
    wingCamberDepth: number;
    paperThickness: number;
    sparWidth: number;
    sparThickness: number;
    centerKnotSize: number;
    centerKnotThickness: number;
    eyeRadiusX: number;
    eyeRadiusY: number;
    eyeLeftOffsetX: number;
    eyeRightOffsetX: number;
    eyeOffsetY: number;
    tailCollarRadius: number;
    tailCollarLength: number;
    ribbonLength: number;
    ribbonWidth: number;
    ribbonThickness: number;
    ribbonForkDepth: number;
    groundShadowY: number;
    groundShadowRadiusX: number;
    groundShadowRadiusZ: number;
  };
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<
    PaperKiteSocketName,
    { bone: PaperKiteBoneName; offset: [number, number, number]; purpose: string }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      hoverBobAmp: number;
      pitchSwayRad: number;
      rollSwayRad: number;
      wingBreathRad: number;
      ribbonWaveRad: number;
      ribbonPhaseOffsetRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      hoverBobAmp: number;
      forwardLeanRad: number;
      pitchPulseRad: number;
      rollGlideRad: number;
      wingBillowRad: number;
      ribbonStreamLiftRad: number;
      ribbonWaveRad: number;
      suggestedForwardSpeedMps: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      liftArcY: number;
      bankRollRad: number;
      leadYawRad: number;
      wingAsymFlexRad: number;
      ribbonWhipYawRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      rearLiftY: number;
      drawBackX: number;
      rearBackPitchRad: number;
      wingBowBackRad: number;
      noseArchBackRad: number;
      ribbonCoilLiftRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      windupEnd: number;
      swoopApexEnd: number;
      swoopDropY: number;
      localLungeX: number;
      swoopDiveRollRad: number;
      wingSweepBackRad: number;
      noseKnifeFlexRad: number;
      ribbonBannerLiftRad: number;
      suggestedSwoopMeters: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      joltLiftY: number;
      recoilBackZ: number;
      recoilPitchRad: number;
      turbulentRollRad: number;
      turbulentYawRad: number;
      wingFlutterAsymRad: number;
      ribbonLashRad: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      initialPitchAmpRad: number;
      initialRollAmpRad: number;
      wingCatchFlapRad: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      settleTargetY: number;
      finalFlatTiltRad: number;
      sideslipRollAmpRad: number;
      restingTiltRollRad: number;
      wingRelaxDroopRad: number;
      shadowRestScale: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn, bank, or turbulent recoil direction sign (+1 left/CCW, -1 right/CW). Never alters world position. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical hover bob / swoop arc on local hover_pivot bone (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Game-controlled warm-orange telegraph outline intensity in [0, 1]. Defaults to 0; never auto-triggered by rig. */
  telegraph?: number;
  /** Game-controlled hit flash mix in [0, 1]. Defaults to 0; never auto-triggered by rig. */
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

const DEFAULT_SPEC = assetSpecJson as unknown as PaperKiteAssetSpec;

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function deepMergeSpec<T>(base: T, patch?: DeepPartial<T>): T {
  if (patch === undefined || patch === null) {
    if (Array.isArray(base)) {
      return base.map((item) => deepMergeSpec(item)) as unknown as T;
    }
    if (isPlainObject(base)) {
      const clone: Record<string, unknown> = {};
      for (const key of Object.keys(base)) {
        clone[key] = deepMergeSpec(base[key]);
      }
      return clone as T;
    }
    return base;
  }

  if (Array.isArray(patch)) {
    return patch.map((item) => deepMergeSpec(item)) as unknown as T;
  }

  if (isPlainObject(base) && isPlainObject(patch)) {
    const out: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(base), ...Object.keys(patch)]);
    for (const key of keys) {
      const bVal = base[key];
      const pVal = patch[key];
      if (pVal === undefined) {
        out[key] = deepMergeSpec(bVal);
      } else if (isPlainObject(bVal) && isPlainObject(pVal)) {
        out[key] = deepMergeSpec(bVal, pVal as DeepPartial<typeof bVal>);
      } else if (Array.isArray(pVal)) {
        out[key] = pVal.map((item) => deepMergeSpec(item));
      } else {
        out[key] = pVal;
      }
    }
    return out as T;
  }

  return patch as unknown as T;
}

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function attachFeedbackMask(geom: THREE.BufferGeometry, maskValue: number): void {
  const arr = new Float32Array(geom.getAttribute('position').count);
  arr.fill(maskValue);
  geom.setAttribute('aFeedbackMask', new THREE.BufferAttribute(arr, 1));
}

function pushOrientedTriangle(
  targetIndices: number[],
  positions: number[],
  a: number,
  b: number,
  c: number,
  expectedOutward: THREE.Vector3
): void {
  const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
  const abx = positions[b * 3] - ax, aby = positions[b * 3 + 1] - ay, abz = positions[b * 3 + 2] - az;
  const acx = positions[c * 3] - ax, acy = positions[c * 3 + 1] - ay, acz = positions[c * 3 + 2] - az;
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  if (nx * expectedOutward.x + ny * expectedOutward.y + nz * expectedOutward.z >= 0) {
    targetIndices.push(a, b, c);
  } else {
    targetIndices.push(a, c, b);
  }
}

function pushOrientedQuad(
  targetIndices: number[],
  positions: number[],
  a: number,
  b: number,
  c: number,
  d: number,
  expectedOutward: THREE.Vector3
): void {
  pushOrientedTriangle(targetIndices, positions, a, b, c, expectedOutward);
  pushOrientedTriangle(targetIndices, positions, a, c, d, expectedOutward);
}

function finalizeTwoGroupGeometry(
  positions: number[],
  colors: number[],
  surfaceIndices: number[],
  edgeIndices: number[],
  feedbackMask = 1.0
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex([...surfaceIndices, ...edgeIndices]);
  geom.clearGroups();
  geom.addGroup(0, surfaceIndices.length, 0);
  if (edgeIndices.length > 0) {
    geom.addGroup(surfaceIndices.length, edgeIndices.length, 1);
  }
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  attachFeedbackMask(geom, feedbackMask);
  return geom;
}

function createPaperKiteMaterial(
  uniforms: SurfaceUniforms,
  opts: { flatShading: boolean; roughness: number; isCutEdge: boolean }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.02,
    ...(opts.isCutEdge
      ? {
          emissive: new THREE.Color(0x241f1a),
          emissiveIntensity: 0.18
        }
      : {})
  });
  const edgeBoost = opts.isCutEdge ? '1.0' : '0.0';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;

    shader.vertexShader =
      `attribute float aFeedbackMask;\nvarying float vFeedbackMask;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvFeedbackMask = aFeedbackMask;`
      );

    let frag =
      `uniform float uTelegraph;\nuniform float uHitFlash;\nuniform vec3 uTelegraphColor;\nuniform vec3 uHitFlashColor;\nvarying float vFeedbackMask;\n` +
      shader.fragmentShader;

    if (frag.includes('#include <opaque_fragment>')) {
      frag = frag.replace(
        '#include <opaque_fragment>',
        `if (vFeedbackMask < 0.5) { outgoingLight = diffuseColor.rgb; }\n#include <opaque_fragment>`
      );
    }

    shader.fragmentShader = frag.replace(
      '#include <dithering_fragment>',
      `
      if (vFeedbackMask >= 0.5) {
        if (uTelegraph > 0.001) {
          vec3 viewDir = normalize(vViewPosition);
          float ndv = clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0);
          float rim = pow(1.0 - ndv, 1.65);
          float cutOutline = mix(rim, max(rim, 0.78), ${edgeBoost});
          float wTel = clamp(uTelegraph, 0.0, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uTelegraphColor, wTel * cutOutline * 0.55);
          gl_FragColor.rgb += uTelegraphColor * (0.12 + cutOutline * 1.35) * wTel;
        }
        if (uHitFlash > 0.001) {
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
        }
      }
      #include <dithering_fragment>
      `
    );
  };

  mat.customProgramCacheKey = () => (opts.isCutEdge ? 'paper_kite_cut_edge_v2' : 'paper_kite_surface_v2');
  return mat;
}

function buildGroundShadowDiscGeometry(
  radiusX: number,
  radiusZ: number,
  shadowColorHex: string
): THREE.BufferGeometry {
  const segs = 24;
  const thickness = 0.0022;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const col = new THREE.Color(shadowColorHex);
  const addV = (x: number, y: number, z: number): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(col.r, col.g, col.b);
    return idx;
  };

  const topCenter = addV(0, 0, 0);
  const botCenter = addV(0, -thickness, 0);
  const topRing: number[] = [];
  const botRing: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    topRing.push(addV(Math.cos(a) * radiusX, 0, Math.sin(a) * radiusZ));
    botRing.push(addV(Math.cos(a) * radiusX, -thickness, Math.sin(a) * radiusZ));
  }

  const upDir = new THREE.Vector3(0, 1, 0);
  const downDir = new THREE.Vector3(0, -1, 0);
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    pushOrientedTriangle(indices, positions, topCenter, topRing[i], topRing[j], upDir);
    pushOrientedTriangle(indices, positions, botCenter, botRing[j], botRing[i], downDir);
    const midA = ((i + 0.5) / segs) * Math.PI * 2;
    pushOrientedQuad(
      indices,
      positions,
      topRing[i],
      botRing[i],
      botRing[j],
      topRing[j],
      new THREE.Vector3(Math.cos(midA), 0, Math.sin(midA))
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();
  nonIndexed.computeBoundingBox();
  nonIndexed.computeBoundingSphere();
  attachFeedbackMask(nonIndexed, 0.0);
  return nonIndexed;
}

/**
 * Evaluates gentle wind-billowed +Z camber across the horizontal diamond sheet in kite_spine local space:
 * - Painted front face looks toward +Z, layered kraft back faces -Z.
 * - Horizontal long bamboo spar runs along local X: [noseTipX (-0.355m) -> tailTipX (+0.45m)], cross at crossOffsetX (-0.02m).
 * - Vertical short bamboo spar runs along local Y: [-verticalHalfSpan (-0.255m) -> +verticalHalfSpan (+0.255m)].
 */
function evalKiteSheetCamberZ(x: number, y: number, prop: PaperKiteAssetSpec['proportions']): number {
  const dx = x - prop.crossOffsetX;
  const spanL = Math.max(0.01, prop.crossOffsetX - prop.noseTipX);
  const spanR = Math.max(0.01, prop.tailTipX - prop.crossOffsetX);
  const ux = dx >= 0 ? THREE.MathUtils.clamp(dx / spanR, 0, 1) : THREE.MathUtils.clamp(-dx / spanL, 0, 1);
  const uy = THREE.MathUtils.clamp(Math.abs(y) / Math.max(0.01, prop.verticalHalfSpan), 0, 1);
  return -prop.wingCamberDepth * Math.pow(uy, 1.35) - 0.014 * Math.pow(ux, 1.4);
}

/**
 * Builds either the upper half (wingHalf = +1, y >= 0: Top-Left & Top-Right quadrants)
 * or lower half (wingHalf = -1, y <= 0: Bottom-Left & Bottom-Right quadrants)
 * with exact 03b asymmetric pinwheel ochre/teal borders and layered kraft back.
 */
function buildArticulatedWingHalfGeometry(
  spec: PaperKiteAssetSpec,
  wingHalf: 1 | -1,
  boneOrigin: [number, number, number]
): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;

  const colCream = new THREE.Color(p.faceCreamPaper);
  const colCreamShade = new THREE.Color(p.faceCreamShade ?? p.faceCreamPaper);
  const colTeal = new THREE.Color(p.wingTealBand);
  const colTealShade = new THREE.Color(p.wingTealShade ?? p.wingTealBand);
  const colGold = new THREE.Color(p.borderHoneyGold);
  const colOchre = new THREE.Color(p.borderOchreWarm ?? p.borderHoneyGold);
  const colKraftBase = new THREE.Color(p.backKraftLight);
  const colKraftStep = new THREE.Color(p.backKraftLayer);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const positions: number[] = [];
  const colors: number[] = [];
  const surfaceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const addV = (pt: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(pt.x, pt.y, pt.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const xCross = prop.crossOffsetX;
  const xNose = prop.noseTipX;
  const xTail = prop.tailTipX;
  const yTip = wingHalf * prop.verticalHalfSpan;
  const halfT = prop.paperThickness * 0.5;
  const trimFrontZ = halfT + 0.0006;

  const ptXY = (x: number, y: number, zOff: number): THREE.Vector3 =>
    new THREE.Vector3(
      x - boneOrigin[0],
      y - boneOrigin[1],
      evalKiteSheetCamberZ(x, y, prop) + zOff - boneOrigin[2]
    );

  const lerp2 = (a: [number, number], b: [number, number], t: number): [number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t
  ];

  const frontNormal = new THREE.Vector3(0, wingHalf * 0.08, 1).normalize();
  const backNormal = new THREE.Vector3(0, -wingHalf * 0.08, -1).normalize();

  const addFrontTri = (a: [number, number], b: [number, number], c: [number, number], zOff: number, col: THREE.Color) =>
    pushOrientedTriangle(
      surfaceIndices,
      positions,
      addV(ptXY(a[0], a[1], zOff), col),
      addV(ptXY(b[0], b[1], zOff), col),
      addV(ptXY(c[0], c[1], zOff), col),
      frontNormal
    );

  const addFrontQuad = (
    a: [number, number],
    b: [number, number],
    c: [number, number],
    d: [number, number],
    zOff: number,
    col: THREE.Color
  ) =>
    pushOrientedQuad(
      surfaceIndices,
      positions,
      addV(ptXY(a[0], a[1], zOff), col),
      addV(ptXY(b[0], b[1], zOff), col),
      addV(ptXY(c[0], c[1], zOff), col),
      addV(ptXY(d[0], d[1], zOff), col),
      frontNormal
    );

  const addBackTri = (a: [number, number], b: [number, number], c: [number, number], zOff: number, col: THREE.Color) =>
    pushOrientedTriangle(
      surfaceIndices,
      positions,
      addV(ptXY(a[0], a[1], zOff), col),
      addV(ptXY(b[0], b[1], zOff), col),
      addV(ptXY(c[0], c[1], zOff), col),
      backNormal
    );

  const addCutWall = (
    a: [number, number],
    b: [number, number],
    zFront: number,
    zBack: number,
    outDir: THREE.Vector3
  ) =>
    pushOrientedQuad(
      edgeIndices,
      positions,
      addV(ptXY(a[0], a[1], zFront), colEdge),
      addV(ptXY(a[0], a[1], zBack), colEdge),
      addV(ptXY(b[0], b[1], zBack), colEdge),
      addV(ptXY(b[0], b[1], zFront), colEdge),
      outDir
    );

  const C: [number, number] = [xCross, 0];
  const L: [number, number] = [xNose, 0];
  const R: [number, number] = [xTail, 0];
  const V: [number, number] = [xCross, yTip];

  // Shared inner diamond vertices along horizontal & vertical bamboo spars
  const IL = lerp2(C, L, 0.66);
  const IR = lerp2(C, R, 0.57);
  const IV = lerp2(C, V, 0.73);

  if (wingHalf === 1) {
    // === UPPER HALF (y >= 0): Top-Left (L -> T) + Top-Right (T -> R) ===
    // 1) Top-Left quadrant: near left nose is Teal (#4D8983), mid-to-top apex is Honey Gold (#E6B257), inner is Cream (#F5E6C5)
    const mTLOut = lerp2(L, V, 0.38);
    const mTLIn = lerp2(IL, IV, 0.14);

    addFrontTri(C, IV, IL, halfT, colCream);
    addFrontQuad(L, IL, mTLIn, mTLOut, trimFrontZ, colTeal);
    addFrontQuad(mTLOut, mTLIn, IV, V, trimFrontZ, colGold);

    // 2) Top-Right quadrant: near top apex to mid is Teal (#4D8983), right tail corner triangle is Honey Gold (#E6B257), inner is Cream
    const mTROut = lerp2(V, R, 0.67);
    const mTRIn = lerp2(IR, mTROut, 0.52);

    addFrontQuad(C, IR, mTRIn, IV, halfT, colCream);
    addFrontQuad(IV, mTRIn, mTROut, V, trimFrontZ, colTeal);
    addFrontTri(IR, R, mTRIn, trimFrontZ, colGold);
    addFrontTri(mTRIn, R, mTROut, trimFrontZ, colGold);

    // Outer warm-white cut-paper perimeter walls (L -> T -> R)
    const outTL = new THREE.Vector3(-(yTip - 0), xCross - xNose, 0.08).normalize();
    addCutWall(L, mTLOut, trimFrontZ, -halfT, outTL);
    addCutWall(mTLOut, V, trimFrontZ, -halfT, outTL);

    const outTR = new THREE.Vector3(yTip - 0, xTail - xCross, 0.08).normalize();
    addCutWall(V, mTROut, trimFrontZ, -halfT, outTR);
    addCutWall(mTROut, R, trimFrontZ, -halfT, outTR);
  } else {
    // === LOWER HALF (y <= 0): Bottom-Left (L -> B) + Bottom-Right (B -> R) ===
    // 3) Bottom-Left quadrant: entire outer border band is Teal (#4D8983), inner is shaded Cream (#EFE0BC)
    addFrontTri(C, IL, IV, halfT, colCreamShade);
    addFrontQuad(L, V, IV, IL, trimFrontZ, colTealShade);

    // 4) Bottom-Right quadrant: near bottom apex to mid is Honey Gold/Ochre (#E6B257),
    //    mid-right is Teal (#4D8983), and extreme right tip near collar tapers slightly into Gold/Ochre
    const mBROut = lerp2(V, R, 0.57);
    const mBRIn = lerp2(IR, mBROut, 0.48);
    const kBROut = lerp2(V, R, 0.91);
    const kR = lerp2(C, R, 0.89);

    addFrontQuad(C, IV, mBRIn, IR, halfT, colCreamShade);
    addFrontQuad(V, mBROut, mBRIn, IV, trimFrontZ, colOchre);
    addFrontTri(IR, mBRIn, kR, trimFrontZ, colTeal);
    addFrontQuad(mBRIn, mBROut, kBROut, kR, trimFrontZ, colTeal);
    addFrontTri(kR, kBROut, R, trimFrontZ, colGold);

    // Outer warm-white cut-paper perimeter walls (L -> B -> R)
    const outBL = new THREE.Vector3(yTip, -(xCross - xNose), 0.08).normalize();
    addCutWall(L, V, trimFrontZ, -halfT, outBL);

    const outBR = new THREE.Vector3(-yTip, -(xTail - xCross), 0.08).normalize();
    addCutWall(V, mBROut, trimFrontZ, -halfT, outBR);
    addCutWall(mBROut, kBROut, trimFrontZ, -halfT, outBR);
    addCutWall(kBROut, R, trimFrontZ, -halfT, outBR);
  }

  // === BACK (-Z): Two-layer kraft paper brown (strictly zero eyes on back!) ===
  addBackTri(C, L, V, -halfT, colKraftBase);
  addBackTri(C, V, R, -halfT, colKraftBase);

  const stepBackZ = -halfT - 0.0042;
  const kL = lerp2(C, L, 0.68);
  const kRBack = lerp2(C, R, 0.68);
  const kV = lerp2(C, V, 0.7);
  const cOff: [number, number] = [xCross, wingHalf * 0.015];
  const kLOff: [number, number] = [kL[0], wingHalf * 0.015];
  const kROff: [number, number] = [kRBack[0], wingHalf * 0.015];

  addBackTri(cOff, kLOff, kV, stepBackZ, colKraftStep);
  addBackTri(cOff, kV, kROff, stepBackZ, colKraftStep);

  addCutWall(kLOff, kV, -halfT, stepBackZ, new THREE.Vector3(-0.62, wingHalf * 0.65, -0.35).normalize());
  addCutWall(kV, kROff, -halfT, stepBackZ, new THREE.Vector3(0.62, wingHalf * 0.65, -0.35).normalize());

  return finalizeTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function buildBambooSparGeometry(
  startPt: THREE.Vector3,
  endPt: THREE.Vector3,
  widthStart: number,
  widthEnd: number,
  thickness: number,
  normalAxis: THREE.Vector3,
  colFront: THREE.Color,
  colSide: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], surfaceIndices: number[] = [], edgeIndices: number[] = [];
  const addV = (p: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const dir = endPt.clone().sub(startPt).normalize();
  const up = normalAxis.clone().normalize();
  const side = new THREE.Vector3().crossVectors(up, dir).normalize();
  const halfH = thickness * 0.5;
  const stations = [
    { t: 0, w: widthStart * 0.5 },
    { t: 0.5, w: (widthStart + widthEnd) * 0.26 },
    { t: 1, w: widthEnd * 0.5 }
  ];

  const rTL: THREE.Vector3[] = [], rTR: THREE.Vector3[] = [], rBL: THREE.Vector3[] = [], rBR: THREE.Vector3[] = [];
  for (const st of stations) {
    const c = startPt.clone().lerp(endPt, st.t);
    rTL.push(c.clone().addScaledVector(side, -st.w).addScaledVector(up, halfH));
    rTR.push(c.clone().addScaledVector(side, st.w).addScaledVector(up, halfH));
    rBL.push(c.clone().addScaledVector(side, -st.w).addScaledVector(up, -halfH));
    rBR.push(c.clone().addScaledVector(side, st.w).addScaledVector(up, -halfH));
  }

  for (let i = 0; i < stations.length - 1; i++) {
    pushOrientedQuad(surfaceIndices, positions, addV(rTL[i], colFront), addV(rTR[i], colFront), addV(rTR[i + 1], colFront), addV(rTL[i + 1], colFront), up);
    pushOrientedQuad(surfaceIndices, positions, addV(rBL[i], colSide), addV(rBR[i], colSide), addV(rBR[i + 1], colSide), addV(rBL[i + 1], colSide), up.clone().negate());
    pushOrientedQuad(edgeIndices, positions, addV(rTL[i], colEdge), addV(rBL[i], colEdge), addV(rBL[i + 1], colEdge), addV(rTL[i + 1], colEdge), side.clone().negate());
    pushOrientedQuad(edgeIndices, positions, addV(rTR[i], colEdge), addV(rBR[i], colEdge), addV(rBR[i + 1], colEdge), addV(rTR[i + 1], colEdge), side);
  }
  pushOrientedQuad(edgeIndices, positions, addV(rTL[0], colEdge), addV(rBL[0], colEdge), addV(rBR[0], colEdge), addV(rTR[0], colEdge), dir.clone().negate());
  pushOrientedQuad(edgeIndices, positions, addV(rTL[2], colEdge), addV(rBL[2], colEdge), addV(rBR[2], colEdge), addV(rTR[2], colEdge), dir);

  return finalizeTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

/**
 * Die-cut vertical oval purple eye in local (X, Y) plane facing +Z,
 * with major axis parallel to the vertical short bamboo spar (local Y) and warm-white cut edge.
 */
function buildCutPaperVerticalOvalEyeGeometry(
  radiusX: number,
  radiusY: number,
  thickness: number,
  faceHex: string,
  edgeHex: string
): THREE.BufferGeometry {
  const segs = 16;
  const halfT = thickness * 0.5;
  const positions: number[] = [], colors: number[] = [], surfaceIndices: number[] = [], edgeIndices: number[] = [];
  const colFace = new THREE.Color(faceHex), colEdge = new THREE.Color(edgeHex);
  const addV = (x: number, y: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const frontCenter = addV(0, 0, halfT, colFace);
  const backCenter = addV(0, 0, -halfT, colFace);
  const fRing: number[] = [], bRing: number[] = [], fEdge: number[] = [], bEdge: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const x = Math.cos(a) * radiusX;
    const y = Math.sin(a) * radiusY;
    fRing.push(addV(x, y, halfT, colFace));
    bRing.push(addV(x, y, -halfT, colFace));
    fEdge.push(addV(x, y, halfT, colEdge));
    bEdge.push(addV(x, y, -halfT, colEdge));
  }

  const fwdDir = new THREE.Vector3(0, 0, 1);
  const backDir = new THREE.Vector3(0, 0, -1);
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    pushOrientedTriangle(surfaceIndices, positions, frontCenter, fRing[i], fRing[j], fwdDir);
    pushOrientedTriangle(surfaceIndices, positions, backCenter, bRing[j], bRing[i], backDir);
    const midA = ((i + 0.5) / segs) * Math.PI * 2;
    pushOrientedQuad(
      edgeIndices,
      positions,
      fEdge[i],
      bEdge[i],
      bEdge[j],
      fEdge[j],
      new THREE.Vector3(Math.cos(midA) / radiusX, Math.sin(midA) / radiusY, 0).normalize()
    );
  }

  return finalizeTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

/**
 * 3D square brick-red folded binding knot in local (X, Y) plane facing +Z at the bamboo cross intersection.
 */
function buildSquareRedBindingKnotGeometry(
  size: number,
  thickness: number,
  redHex: string,
  shadeHex: string,
  edgeHex: string
): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], surfaceIndices: number[] = [], edgeIndices: number[] = [];
  const colRed = new THREE.Color(redHex), colShade = new THREE.Color(shadeHex), colEdge = new THREE.Color(edgeHex);
  const addV = (x: number, y: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const hs = size * 0.5, innerS = hs * 0.72, ht = thickness * 0.5, crownZ = ht + 0.0045;
  const outC: Array<[number, number]> = [[-hs, hs], [hs, hs], [hs, -hs], [-hs, -hs]];
  const inC: Array<[number, number]> = [[-innerS, innerS], [innerS, innerS], [innerS, -innerS], [-innerS, -innerS]];
  const fwdDir = new THREE.Vector3(0, 0, 1), backDir = new THREE.Vector3(0, 0, -1);

  pushOrientedQuad(
    surfaceIndices,
    positions,
    addV(inC[0][0], inC[0][1], crownZ, colRed),
    addV(inC[1][0], inC[1][1], crownZ, colRed),
    addV(inC[2][0], inC[2][1], crownZ, colRed),
    addV(inC[3][0], inC[3][1], crownZ, colRed),
    fwdDir
  );
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const cBev = i % 2 === 0 ? colRed : colShade;
    pushOrientedQuad(
      surfaceIndices,
      positions,
      addV(outC[i][0], outC[i][1], ht * 0.65, cBev),
      addV(outC[j][0], outC[j][1], ht * 0.65, cBev),
      addV(inC[j][0], inC[j][1], crownZ, cBev),
      addV(inC[i][0], inC[i][1], crownZ, cBev),
      fwdDir
    );
    const sideN = new THREE.Vector3(outC[i][0] + outC[j][0], outC[i][1] + outC[j][1], 0).normalize();
    pushOrientedQuad(
      surfaceIndices,
      positions,
      addV(outC[i][0], outC[i][1], ht * 0.65, colShade),
      addV(outC[i][0], outC[i][1], -ht, colShade),
      addV(outC[j][0], outC[j][1], -ht, colShade),
      addV(outC[j][0], outC[j][1], ht * 0.65, colShade),
      sideN
    );
    pushOrientedQuad(
      edgeIndices,
      positions,
      addV(outC[i][0] * 1.015, outC[i][1] * 1.015, ht * 0.68, colEdge),
      addV(outC[i][0] * 1.015, outC[i][1] * 1.015, ht * 0.44, colEdge),
      addV(outC[j][0] * 1.015, outC[j][1] * 1.015, ht * 0.44, colEdge),
      addV(outC[j][0] * 1.015, outC[j][1] * 1.015, ht * 0.68, colEdge),
      sideN
    );
  }
  pushOrientedQuad(
    surfaceIndices,
    positions,
    addV(outC[0][0], outC[0][1], -ht, colShade),
    addV(outC[1][0], outC[1][1], -ht, colShade),
    addV(outC[2][0], outC[2][1], -ht, colShade),
    addV(outC[3][0], outC[3][1], -ht, colShade),
    backDir
  );

  return finalizeTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

/**
 * Double-wrapped brick-red origami tail collar mounted on the RIGHT horizontal vertex (+X = +0.45m),
 * angled slightly right-downward along (+X, -Y) to transition smoothly into the twin swallowtail ribbons.
 */
function buildTailOrigamiCollarGeometry(
  radius: number,
  length: number,
  redHex: string,
  shadeHex: string,
  edgeHex: string
): THREE.BufferGeometry {
  const sides = 8;
  const positions: number[] = [], colors: number[] = [], surfaceIndices: number[] = [], edgeIndices: number[] = [];
  const colRed = new THREE.Color(redHex), colShade = new THREE.Color(shadeHex), colEdge = new THREE.Color(edgeHex);
  const addV = (p: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const tiltAngle = -0.32;
  const axisDir = new THREE.Vector3(Math.cos(tiltAngle), Math.sin(tiltAngle), 0).normalize();
  const radU = new THREE.Vector3(-Math.sin(tiltAngle), Math.cos(tiltAngle), 0).normalize();
  const radV = new THREE.Vector3(0, 0, 1);

  const wraps = [
    { s0: -0.026, s1: length * 0.46 - 0.024, r0: radius * 0.84, r1: radius * 1.06, col: colRed },
    { s0: length * 0.38 - 0.024, s1: length - 0.02, r0: radius * 1.02, r1: radius * 0.86, col: colShade }
  ];

  for (const w of wraps) {
    const cStartPt = axisDir.clone().multiplyScalar(w.s0);
    const cEndPt = axisDir.clone().multiplyScalar(w.s1);
    const ring0: THREE.Vector3[] = [], ring1: THREE.Vector3[] = [];
    for (let s = 0; s < sides; s++) {
      const a = ((s + 0.5) / sides) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a) * 0.88;
      ring0.push(cStartPt.clone().addScaledVector(radU, ca * w.r0).addScaledVector(radV, sa * w.r0));
      ring1.push(cEndPt.clone().addScaledVector(radU, ca * w.r1).addScaledVector(radV, sa * w.r1));
    }
    const cStartIdx = addV(cStartPt, w.col);
    const cEndIdx = addV(cEndPt, colShade);
    const negAxis = axisDir.clone().negate();

    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      const midA = ((s + 1) / sides) * Math.PI * 2;
      const outDir = radU.clone().multiplyScalar(Math.cos(midA)).addScaledVector(radV, Math.sin(midA)).normalize();
      const facetCol = s % 2 === 0 ? w.col : colShade;

      pushOrientedQuad(
        surfaceIndices,
        positions,
        addV(ring0[s], facetCol),
        addV(ring1[s], facetCol),
        addV(ring1[sn], facetCol),
        addV(ring0[sn], facetCol),
        outDir
      );
      pushOrientedTriangle(surfaceIndices, positions, cStartIdx, addV(ring0[s], w.col), addV(ring0[sn], w.col), negAxis);
      pushOrientedTriangle(surfaceIndices, positions, cEndIdx, addV(ring1[sn], colShade), addV(ring1[s], colShade), axisDir);

      const e0a = ring1[s].clone().addScaledVector(outDir, 0.0008).addScaledVector(axisDir, -0.0035);
      const e1a = ring1[s].clone().addScaledVector(outDir, 0.0008).addScaledVector(axisDir, 0.0012);
      const e1b = ring1[sn].clone().addScaledVector(outDir, 0.0008).addScaledVector(axisDir, 0.0012);
      const e0b = ring1[sn].clone().addScaledVector(outDir, 0.0008).addScaledVector(axisDir, -0.0035);
      pushOrientedQuad(edgeIndices, positions, addV(e0a, colEdge), addV(e1a, colEdge), addV(e1b, colEdge), addV(e0b, colEdge), outDir);
    }
  }

  return finalizeTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
}

function mergeTwoGroupGeometries(geoms: THREE.BufferGeometry[], disposeInputs = false): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], masks: number[] = [], surfIdx: number[] = [], edgeIdx: number[] = [];
  const skinIndices: number[] = [], skinWeights: number[] = [];
  let hasSkinning = false;

  for (const g of geoms) {
    if (g.getAttribute('skinIndex') && g.getAttribute('skinWeight')) {
      hasSkinning = true;
    }
  }

  for (const g of geoms) {
    const vOffset = positions.length / 3;
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    const msk = g.getAttribute('aFeedbackMask');
    const skIdx = g.getAttribute('skinIndex');
    const skWgt = g.getAttribute('skinWeight');

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      colors.push(col.getX(i), col.getY(i), col.getZ(i));
      masks.push(msk ? msk.getX(i) : 1.0);
      if (hasSkinning) {
        if (skIdx && skWgt) {
          skinIndices.push(skIdx.getX(i), skIdx.getY(i), skIdx.getZ(i), skIdx.getW(i));
          skinWeights.push(skWgt.getX(i), skWgt.getY(i), skWgt.getZ(i), skWgt.getW(i));
        } else {
          skinIndices.push(0, 0, 0, 0);
          skinWeights.push(1, 0, 0, 0);
        }
      }
    }

    const idx = g.getIndex();
    if (idx && g.groups.length > 0) {
      for (const grp of g.groups) {
        const target = grp.materialIndex === 1 ? edgeIdx : surfIdx;
        for (let k = grp.start; k < grp.start + grp.count; k++) target.push(idx.getX(k) + vOffset);
      }
    } else if (idx) {
      for (let k = 0; k < idx.count; k++) surfIdx.push(idx.getX(k) + vOffset);
    }
    if (disposeInputs) g.dispose();
  }

  const merged = finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx);
  merged.setAttribute('aFeedbackMask', new THREE.Float32BufferAttribute(masks, 1));
  if (hasSkinning) {
    merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  }
  return merged;
}

function buildDorsalBridleTieGeometry(
  xCross: number,
  sparZBack: number,
  cordHex: string,
  kraftHex: string,
  edgeHex: string
): THREE.BufferGeometry {
  const colCord = new THREE.Color(cordHex), colKraft = new THREE.Color(kraftHex), colEdge = new THREE.Color(edgeHex);
  const apex = new THREE.Vector3(xCross - 0.025, 0.015, sparZBack - 0.056);
  const backOut = new THREE.Vector3(0, 0, -1);
  return mergeTwoGroupGeometries(
    [
      buildBambooSparGeometry(new THREE.Vector3(xCross - 0.13, 0, sparZBack), apex, 0.013, 0.011, 0.008, backOut, colCord, colKraft, colEdge),
      buildBambooSparGeometry(new THREE.Vector3(xCross + 0.09, 0.045, sparZBack), apex, 0.013, 0.011, 0.008, backOut, colCord, colKraft, colEdge),
      buildBambooSparGeometry(new THREE.Vector3(xCross + 0.09, -0.045, sparZBack), apex, 0.013, 0.011, 0.008, backOut, colCord, colKraft, colEdge)
    ],
    true
  );
}

/**
 * Builds a 4-bone skinned swallowtail ribbon trailing from tail_knot (+X) downward-right into a graceful S-curve.
 * Supports custom boneIndicesTuple so both upper & lower ribbons batch into a single 7-bone SkinnedMesh (2 draw calls total).
 */
function buildSkinnedSwallowtailRibbonGeometry(
  chainPoints: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
  opts: {
    width: number;
    thickness: number;
    forkDepth: number;
    restTiltRad: number;
    twistSign: 1 | -1;
    boneIndices: [number, number, number, number];
    colUpper: THREE.Color;
    colLower: THREE.Color;
    colEdge: THREE.Color;
  }
): THREE.BufferGeometry {
  const [, p1, p2, p3, pTip] = chainPoints;
  const fallbackTan = pTip.clone().sub(p1).normalize();
  const curve = new THREE.CatmullRomCurve3([p1, p2, p3, pTip], false, 'centripetal', 0.45);
  const stationTs = [0, 0.16, 0.34, 0.52, 0.7, 0.86, 1];
  const widthFactors = [0.46, 0.76, 0.95, 1.03, 1.06, 1.08, 1.14];

  // Since kite_spine has rest rotation.x = -restTiltRad, world +Y maps into local (0, cos(tilt), +sin(tilt))
  const localWorldUp = new THREE.Vector3(0, Math.cos(opts.restTiltRad), Math.sin(opts.restTiltRad)).normalize();

  const positions: number[] = [], colors: number[] = [];
  const skinIndices: number[] = [], skinWeights: number[] = [];
  const surfaceIndices: number[] = [], edgeIndices: number[] = [];
  const [bi0, bi1, bi2, bi3] = opts.boneIndices;

  const addSkinnedV = (pt: THREE.Vector3, col: THREE.Color, sW: [number, number, number, number]): number => {
    const idx = positions.length / 3;
    positions.push(pt.x, pt.y, pt.z);
    colors.push(col.r, col.g, col.b);
    skinIndices.push(bi0, bi1, bi2, bi3);
    skinWeights.push(sW[0], sW[1], sW[2], sW[3]);
    return idx;
  };

  const frames: Array<{
    topL: THREE.Vector3;
    topC: THREE.Vector3;
    topR: THREE.Vector3;
    botL: THREE.Vector3;
    botC: THREE.Vector3;
    botR: THREE.Vector3;
    normal: THREE.Vector3;
    sideDir: THREE.Vector3;
    tangent: THREE.Vector3;
    skinW: [number, number, number, number];
  }> = [];
  const halfT = opts.thickness * 0.5;

  for (let i = 0; i < stationTs.length; i++) {
    const s = stationTs[i];
    const pos = curve.getPoint(s);
    const rawTan = curve.getTangent(s);
    const tangent = rawTan.lengthSq() > 1e-6 ? rawTan.normalize() : fallbackTan;

    let skinW: [number, number, number, number];
    if (s <= 0.34) {
      const u = s / 0.34;
      const w0 = Math.max(0, 1 - s * 4.5) * 0.35;
      const w2 = Math.max(0, (u - 0.5) / 0.5) * 0.45;
      skinW = [w0, 1 - w0 - w2, w2, 0];
    } else if (s <= 0.68) {
      const u = (s - 0.34) / 0.34;
      const w1 = Math.max(0, 1 - u * 1.9) * 0.45;
      const w3 = Math.max(0, (u - 0.5) / 0.5) * 0.45;
      skinW = [0, w1, 1 - w1 - w3, w3];
    } else {
      const u = (s - 0.68) / 0.32;
      const w2 = Math.max(0, 1 - u * 2.1) * 0.45;
      skinW = [0, 0, w2, 1 - w2];
    }

    // Orient ribbon face normal toward front-upward camera & key light: local (+0.2, +0.55, +0.80) => world (+0.2, +0.81, +0.53)
    const desiredFrontUp = new THREE.Vector3(0.16 * opts.twistSign, 0.56, 0.81).normalize();
    const pitchAngle = THREE.MathUtils.lerp(0.58, 0.36, s) + opts.twistSign * 0.1 * Math.sin(s * Math.PI);
    const refLateral = new THREE.Vector3(0.12 * opts.twistSign, Math.sin(pitchAngle), -Math.cos(pitchAngle)).normalize();
    let normal = new THREE.Vector3().crossVectors(tangent, refLateral).normalize();
    if (normal.dot(desiredFrontUp) < 0) normal.negate();
    const sideDir = new THREE.Vector3().crossVectors(normal, tangent).normalize();
    normal = new THREE.Vector3().crossVectors(tangent, sideDir).normalize();
    if (normal.dot(desiredFrontUp) < 0) normal.negate();

    const hw = opts.width * 0.5 * widthFactors[i];
    const crease = 0.0032 * Math.sin(s * Math.PI);
    const notchPull = i === stationTs.length - 1 ? -opts.forkDepth : 0;

    const pL = pos.clone().addScaledVector(sideDir, -hw);
    const pC = pos.clone().addScaledVector(tangent, notchPull).addScaledVector(normal, crease);
    const pR = pos.clone().addScaledVector(sideDir, hw);

    frames.push({
      topL: pL.clone().addScaledVector(normal, halfT),
      topC: pC.clone().addScaledVector(normal, halfT),
      topR: pR.clone().addScaledVector(normal, halfT),
      botL: pL.clone().addScaledVector(normal, -halfT),
      botC: pC.clone().addScaledVector(normal, -halfT),
      botR: pR.clone().addScaledVector(normal, -halfT),
      normal,
      sideDir,
      tangent,
      skinW
    });
  }

  for (let i = 0; i < frames.length - 1; i++) {
    const f0 = frames[i], f1 = frames[i + 1];
    const shadeT = i / (frames.length - 1);
    const topLCol = opts.colUpper.clone().lerp(opts.colLower, shadeT * 0.22);
    const topRCol = opts.colUpper.clone().lerp(opts.colLower, 0.14 + shadeT * 0.26);
    const botCol = opts.colLower;
    const negN = f0.normal.clone().negate();

    pushOrientedQuad(surfaceIndices, positions, addSkinnedV(f0.topL, topLCol, f0.skinW), addSkinnedV(f0.topC, topLCol, f0.skinW), addSkinnedV(f1.topC, topLCol, f1.skinW), addSkinnedV(f1.topL, topLCol, f1.skinW), f0.normal);
    pushOrientedQuad(surfaceIndices, positions, addSkinnedV(f0.topC, topRCol, f0.skinW), addSkinnedV(f0.topR, topRCol, f0.skinW), addSkinnedV(f1.topR, topRCol, f1.skinW), addSkinnedV(f1.topC, topRCol, f1.skinW), f0.normal);
    pushOrientedQuad(surfaceIndices, positions, addSkinnedV(f0.botL, botCol, f0.skinW), addSkinnedV(f0.botC, botCol, f0.skinW), addSkinnedV(f1.botC, botCol, f1.skinW), addSkinnedV(f1.botL, botCol, f1.skinW), negN);
    pushOrientedQuad(surfaceIndices, positions, addSkinnedV(f0.botC, botCol, f0.skinW), addSkinnedV(f0.botR, botCol, f0.skinW), addSkinnedV(f1.botR, botCol, f1.skinW), addSkinnedV(f1.botC, botCol, f1.skinW), negN);

    pushOrientedQuad(edgeIndices, positions, addSkinnedV(f0.topL, opts.colEdge, f0.skinW), addSkinnedV(f0.botL, opts.colEdge, f0.skinW), addSkinnedV(f1.botL, opts.colEdge, f1.skinW), addSkinnedV(f1.topL, opts.colEdge, f1.skinW), f0.sideDir.clone().negate());
    pushOrientedQuad(edgeIndices, positions, addSkinnedV(f0.topR, opts.colEdge, f0.skinW), addSkinnedV(f0.botR, opts.colEdge, f0.skinW), addSkinnedV(f1.botR, opts.colEdge, f1.skinW), addSkinnedV(f1.topR, opts.colEdge, f1.skinW), f0.sideDir);
  }

  const tipF = frames[frames.length - 1];
  pushOrientedQuad(edgeIndices, positions, addSkinnedV(tipF.topL, opts.colEdge, tipF.skinW), addSkinnedV(tipF.botL, opts.colEdge, tipF.skinW), addSkinnedV(tipF.botC, opts.colEdge, tipF.skinW), addSkinnedV(tipF.topC, opts.colEdge, tipF.skinW), tipF.tangent.clone().addScaledVector(tipF.sideDir, 0.55).normalize());
  pushOrientedQuad(edgeIndices, positions, addSkinnedV(tipF.topC, opts.colEdge, tipF.skinW), addSkinnedV(tipF.botC, opts.colEdge, tipF.skinW), addSkinnedV(tipF.botR, opts.colEdge, tipF.skinW), addSkinnedV(tipF.topR, opts.colEdge, tipF.skinW), tipF.tangent.clone().addScaledVector(tipF.sideDir, -0.55).normalize());

  const geom = finalizeTwoGroupGeometry(positions, colors, surfaceIndices, edgeIndices);
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  return geom;
}

export class PaperKiteRig {
  public readonly spec: PaperKiteAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<PaperKiteBoneName, THREE.Bone>;
  public readonly sockets: Record<PaperKiteSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<PaperKiteBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedSkeletons: THREE.Skeleton[] = [];
  private groundShadowMesh!: THREE.Mesh;

  private activeClip: PaperKiteClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;
  private groundShadowVisible = true;

  constructor(customSpec?: DeepPartial<PaperKiteAssetSpec>) {
    this.spec = customSpec ? deepMergeSpec<PaperKiteAssetSpec>(DEFAULT_SPEC, customSpec) : deepMergeSpec<PaperKiteAssetSpec>(DEFAULT_SPEC);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperKiteMaterial(this.uniforms, { flatShading: true, roughness: 0.9, isCutEdge: false });
    this.surfaceMaterial.name = 'paper_kite_surface';
    this.cutEdgeMaterial = createPaperKiteMaterial(this.uniforms, { flatShading: false, roughness: 0.94, isCutEdge: true });
    this.cutEdgeMaterial.name = 'paper_kite_cut_edge';

    const boneMap = {} as Record<PaperKiteBoneName, THREE.Bone>;
    const restMap = {} as Record<PaperKiteBoneName, THREE.Vector3>;
    for (const bDef of this.spec.bones) {
      const bName = bDef.name as PaperKiteBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;
      if (bDef.parent) boneMap[bDef.parent as PaperKiteBoneName].add(bone);
      else this.root.add(bone);
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<PaperKiteSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as PaperKiteSocketName;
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

  private assemblePapercraftParts(): void {
    const p = this.spec.palette;
    const prop = this.spec.proportions;
    const twoMats = [this.surfaceMaterial, this.cutEdgeMaterial];

    const colBambooFront = new THREE.Color(p.bambooSparFace);
    const colBambooBack = new THREE.Color(p.bambooSparBack);
    const colEdge = new THREE.Color(p.paperWhiteEdge);
    const colRibbonUpper = new THREE.Color(p.ribbonRedUpper);
    const colRibbonLower = new THREE.Color(p.ribbonRedLower);

    // Mesh 1 (1 draw call): Fixed y = 0.003m ground shadow disc (aFeedbackMask = 0.0)
    this.groundShadowMesh = new THREE.Mesh(
      this.trackGeometry(buildGroundShadowDiscGeometry(prop.groundShadowRadiusX, prop.groundShadowRadiusZ, p.groundShadowSolid)),
      this.surfaceMaterial
    );
    this.groundShadowMesh.name = 'part_ground_shadow';
    this.groundShadowMesh.visible = this.groundShadowVisible;
    this.bones.shadow_ground.add(this.groundShadowMesh);

    const fwdZ = new THREE.Vector3(0, 0, 1);
    const backZ = new THREE.Vector3(0, 0, -1);
    const xCross = prop.crossOffsetX;
    const xNose = prop.noseTipX;
    const xTail = prop.tailTipX;
    const sparZFront = prop.paperThickness * 0.5 + prop.sparThickness * 0.46;
    const sparZBack = -prop.paperThickness * 0.5 - prop.sparThickness * 0.44;

    // Mesh 2 (2 draw calls): Upper wing half (TL + TR pinwheel border + cream face + kraft back) + 2 vertical purple eyes + upper front/back vertical bamboo spars
    {
      const originVec = this.restBonePositions.wing_upper;
      const origin: [number, number, number] = [originVec.x, originVec.y, originVec.z];
      const upperParts: THREE.BufferGeometry[] = [buildArticulatedWingHalfGeometry(this.spec, 1, origin)];

      // Left & right vertical purple oval eyes in y > 0 cream inner quadrants (above horizontal spar, flanking vertical spar)
      const eyePositions: Array<[number, number]> = [
        [xCross + prop.eyeLeftOffsetX, prop.eyeOffsetY],
        [xCross + prop.eyeRightOffsetX, prop.eyeOffsetY]
      ];
      const slopeTiltX = Math.atan2(prop.wingCamberDepth, prop.verticalHalfSpan) * 0.82;
      for (const [ex, ey] of eyePositions) {
        const ez = evalKiteSheetCamberZ(ex, ey, prop) + prop.paperThickness * 0.5 + 0.0038;
        const eyeG = buildCutPaperVerticalOvalEyeGeometry(prop.eyeRadiusX, prop.eyeRadiusY, 0.0056, p.eyePurpleInk, p.paperWhiteEdge);
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(ex - origin[0], ey - origin[1], ez - origin[2]),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(slopeTiltX, ex < xCross ? -0.04 : 0.04, 0)),
          new THREE.Vector3(1, 1, 1)
        );
        eyeG.applyMatrix4(m);
        upperParts.push(eyeG);
      }

      const tipCamberZ = evalKiteSheetCamberZ(xCross, prop.verticalHalfSpan, prop);
      // Front upper vertical short bamboo spar (clean rounded bamboo tip at top apex y = +0.262m, NO collar/ribbon!)
      upperParts.push(
        buildBambooSparGeometry(
          new THREE.Vector3(xCross - origin[0], -origin[1], sparZFront - origin[2]),
          new THREE.Vector3(xCross - origin[0], prop.verticalHalfSpan + 0.007 - origin[1], tipCamberZ + sparZFront - origin[2]),
          prop.sparWidth * 0.94,
          prop.sparWidth * 0.64,
          prop.sparThickness * 0.94,
          fwdZ,
          colBambooFront,
          colBambooBack,
          colEdge
        )
      );
      // Back upper dorsal bamboo spar
      upperParts.push(
        buildBambooSparGeometry(
          new THREE.Vector3(xCross - origin[0], -origin[1], sparZBack - origin[2]),
          new THREE.Vector3(xCross - origin[0], prop.verticalHalfSpan * 0.94 - origin[1], tipCamberZ * 0.92 + sparZBack - origin[2]),
          prop.sparWidth * 0.76,
          prop.sparWidth * 0.52,
          prop.sparThickness * 0.82,
          backZ,
          colBambooBack,
          colBambooFront,
          colEdge
        )
      );

      const upperMesh = new THREE.Mesh(this.trackGeometry(mergeTwoGroupGeometries(upperParts, true)), twoMats);
      upperMesh.name = 'part_wing_upper_assembly';
      upperMesh.castShadow = true;
      upperMesh.receiveShadow = true;
      this.bones.wing_upper.add(upperMesh);
    }

    // Mesh 3 (2 draw calls): Lower wing half (BL + BR pinwheel border + cream face + kraft back) + lower front/back vertical bamboo spars
    {
      const originVec = this.restBonePositions.wing_lower;
      const origin: [number, number, number] = [originVec.x, originVec.y, originVec.z];
      const lowerParts: THREE.BufferGeometry[] = [buildArticulatedWingHalfGeometry(this.spec, -1, origin)];

      const botCamberZ = evalKiteSheetCamberZ(xCross, -prop.verticalHalfSpan, prop);
      // Front lower vertical short bamboo spar (clean rounded bamboo tip at bottom apex y = -0.262m, NO collar/ribbon!)
      lowerParts.push(
        buildBambooSparGeometry(
          new THREE.Vector3(xCross - origin[0], -origin[1], sparZFront - origin[2]),
          new THREE.Vector3(xCross - origin[0], -prop.verticalHalfSpan - 0.007 - origin[1], botCamberZ + sparZFront - origin[2]),
          prop.sparWidth * 0.94,
          prop.sparWidth * 0.64,
          prop.sparThickness * 0.94,
          fwdZ,
          colBambooFront,
          colBambooBack,
          colEdge
        )
      );
      // Back lower dorsal bamboo spar
      lowerParts.push(
        buildBambooSparGeometry(
          new THREE.Vector3(xCross - origin[0], -origin[1], sparZBack - origin[2]),
          new THREE.Vector3(xCross - origin[0], -prop.verticalHalfSpan * 0.94 - origin[1], botCamberZ * 0.92 + sparZBack - origin[2]),
          prop.sparWidth * 0.76,
          prop.sparWidth * 0.52,
          prop.sparThickness * 0.82,
          backZ,
          colBambooBack,
          colBambooFront,
          colEdge
        )
      );

      const lowerMesh = new THREE.Mesh(this.trackGeometry(mergeTwoGroupGeometries(lowerParts, true)), twoMats);
      lowerMesh.name = 'part_wing_lower_assembly';
      lowerMesh.castShadow = true;
      lowerMesh.receiveShadow = true;
      this.bones.wing_lower.add(lowerMesh);
    }

    // Mesh 4 (2 draw calls): kite_spine assembly (horizontal main long bamboo spar + center square red binding knot + dorsal horizontal spar + bridle tie)
    {
      const noseOrigin = this.restBonePositions.nose_flex;
      const zAtNoseHinge = evalKiteSheetCamberZ(noseOrigin.x, 0, prop);
      const zAtTailTip = evalKiteSheetCamberZ(xTail, 0, prop);

      const knotGeom = buildSquareRedBindingKnotGeometry(
        prop.centerKnotSize,
        prop.centerKnotThickness,
        p.knotBrickRed,
        p.knotBrickShade,
        p.paperWhiteEdge
      );
      knotGeom.applyMatrix4(new THREE.Matrix4().makeTranslation(xCross, 0, sparZFront + 0.003));

      const spineAssemblyGeom = mergeTwoGroupGeometries(
        [
          // Front main horizontal long bamboo spar (from nose hinge x=-0.23m across center x=-0.02m to right tail vertex x=+0.456m)
          buildBambooSparGeometry(
            new THREE.Vector3(noseOrigin.x - 0.004, 0, zAtNoseHinge + sparZFront),
            new THREE.Vector3(xTail + 0.006, 0, zAtTailTip + sparZFront),
            prop.sparWidth * 0.96,
            prop.sparWidth * 0.7,
            prop.sparThickness,
            fwdZ,
            colBambooFront,
            colBambooBack,
            colEdge
          ),
          // Center square brick-red binding knot
          knotGeom,
          // Dorsal horizontal long bamboo spar
          buildBambooSparGeometry(
            new THREE.Vector3(noseOrigin.x - 0.002, 0, zAtNoseHinge + sparZBack),
            new THREE.Vector3(xTail - 0.012, 0, zAtTailTip + sparZBack),
            prop.sparWidth * 0.78,
            prop.sparWidth * 0.58,
            prop.sparThickness * 0.85,
            backZ,
            colBambooBack,
            colBambooFront,
            colEdge
          ),
          // Dorsal 3D bridle tie loop on back (-Z)
          buildDorsalBridleTieGeometry(xCross, sparZBack, p.bridleCordDark, p.backKraftLayer, p.paperWhiteEdge)
        ],
        true
      );

      const spineMesh = new THREE.Mesh(this.trackGeometry(spineAssemblyGeom), twoMats);
      spineMesh.name = 'part_kite_spine_assembly';
      spineMesh.castShadow = true;
      spineMesh.receiveShadow = true;
      this.bones.kite_spine.add(spineMesh);
    }

    // Mesh 5 (2 draw calls): nose_flex left-front horizontal bamboo spar tip (from x=-0.23m to left nose tip x=-0.365m)
    {
      const noseOrigin = this.restBonePositions.nose_flex;
      const zStart = evalKiteSheetCamberZ(noseOrigin.x, 0, prop) - noseOrigin.z;
      const zEnd = evalKiteSheetCamberZ(xNose, 0, prop) - noseOrigin.z;
      const noseAssemblyGeom = mergeTwoGroupGeometries(
        [
          buildBambooSparGeometry(
            new THREE.Vector3(0.003, 0, zStart + sparZFront),
            new THREE.Vector3(xNose - 0.01 - noseOrigin.x, 0, zEnd + sparZFront),
            prop.sparWidth * 0.96,
            prop.sparWidth * 0.66,
            prop.sparThickness * 0.94,
            fwdZ,
            colBambooFront,
            colBambooBack,
            colEdge
          ),
          buildBambooSparGeometry(
            new THREE.Vector3(0.002, 0, zStart + sparZBack),
            new THREE.Vector3(xNose + 0.012 - noseOrigin.x, 0, zEnd + sparZBack),
            prop.sparWidth * 0.76,
            prop.sparWidth * 0.52,
            prop.sparThickness * 0.8,
            backZ,
            colBambooBack,
            colBambooFront,
            colEdge
          )
        ],
        true
      );

      const noseMesh = new THREE.Mesh(this.trackGeometry(noseAssemblyGeom), twoMats);
      noseMesh.name = 'part_nose_spar_assembly';
      noseMesh.castShadow = true;
      noseMesh.receiveShadow = true;
      this.bones.nose_flex.add(noseMesh);
    }

    // Mesh 6 (2 draw calls): Double-wrapped brick-red origami collar on right tail vertex (tail_knot at x = +0.45m)
    {
      const tailCollarMesh = new THREE.Mesh(
        this.trackGeometry(
          buildTailOrigamiCollarGeometry(prop.tailCollarRadius, prop.tailCollarLength, p.knotBrickRed, p.knotBrickShade, p.paperWhiteEdge)
        ),
        twoMats
      );
      tailCollarMesh.name = 'part_tail_red_collar';
      tailCollarMesh.castShadow = true;
      this.bones.tail_knot.add(tailCollarMesh);
    }

    this.resetBonesToRest();
    this.root.updateMatrixWorld(true);

    // Mesh 7 (2 draw calls): Batched twin swallowtail ribbons SkinnedMesh bound to a single 7-bone Skeleton
    {
      const buildChain = (b1: THREE.Bone, b2: THREE.Bone, b3: THREE.Bone, tipOff: [number, number, number]): [
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3
      ] => {
        const p0 = new THREE.Vector3(0, 0, 0);
        const p1 = b1.position.clone();
        const p2 = p1.clone().add(b2.position);
        const p3 = p2.clone().add(b3.position);
        const pTip = p3.clone().add(new THREE.Vector3(tipOff[0], tipOff[1], tipOff[2]));
        return [p0, p1, p2, p3, pTip];
      };

      const upperChain = buildChain(
        this.bones.tail_upper_1,
        this.bones.tail_upper_2,
        this.bones.tail_upper_3,
        this.spec.sockets.tailTipUpper.offset
      );
      const lowerChain = buildChain(
        this.bones.tail_lower_1,
        this.bones.tail_lower_2,
        this.bones.tail_lower_3,
        this.spec.sockets.tailTipLower.offset
      );

      const upperGeom = buildSkinnedSwallowtailRibbonGeometry(upperChain, {
        width: prop.ribbonWidth,
        thickness: prop.ribbonThickness,
        forkDepth: prop.ribbonForkDepth,
        restTiltRad: prop.restTiltRad,
        twistSign: 1,
        boneIndices: [0, 1, 2, 3],
        colUpper: colRibbonUpper,
        colLower: colRibbonLower,
        colEdge
      });
      const lowerGeom = buildSkinnedSwallowtailRibbonGeometry(lowerChain, {
        width: prop.ribbonWidth * 0.94,
        thickness: prop.ribbonThickness,
        forkDepth: prop.ribbonForkDepth,
        restTiltRad: prop.restTiltRad,
        twistSign: -1,
        boneIndices: [0, 4, 5, 6],
        colUpper: colRibbonUpper,
        colLower: colRibbonLower,
        colEdge
      });

      const twinRibbonGeom = this.trackGeometry(mergeTwoGroupGeometries([upperGeom, lowerGeom], true));
      const skinned = new THREE.SkinnedMesh(twinRibbonGeom, twoMats);
      skinned.name = 'part_tail_swallowtail_ribbons';
      skinned.castShadow = true;
      skinned.receiveShadow = true;
      skinned.frustumCulled = false;

      this.bones.tail_knot.add(skinned);
      this.root.updateMatrixWorld(true);

      const skeleton = new THREE.Skeleton([
        this.bones.tail_knot,
        this.bones.tail_upper_1,
        this.bones.tail_upper_2,
        this.bones.tail_upper_3,
        this.bones.tail_lower_1,
        this.bones.tail_lower_2,
        this.bones.tail_lower_3
      ]);
      this.ownedSkeletons.push(skeleton);
      skinned.bind(skeleton);
      skinned.computeBoundingBox();
      skinned.computeBoundingSphere();
    }
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[PaperKiteBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.order = 'XYZ';
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
    // Negative X rotation tilts the +Y top apex backward (-Z) so the +Z painted face angles upward toward the 33° camera
    this.bones.kite_spine.rotation.x = -this.spec.proportions.restTiltRad;
    this.bones.shadow_ground.position.set(0, this.spec.proportions.groundShadowY, 0);
  }

  private syncGroundShadowToHover(overrideScale?: number): void {
    const b = this.bones;
    b.shadow_ground.position.set(0, this.spec.proportions.groundShadowY, 0);
    b.shadow_ground.rotation.set(0, 0, 0);
    const s =
      overrideScale !== undefined
        ? overrideScale
        : THREE.MathUtils.clamp(1.0 - (b.hover_pivot.position.y - this.restBonePositions.hover_pivot.y) * 0.34, 0.84, 1.15);
    b.shadow_ground.scale.set(s, 1, s);
  }

  /**
   * Drives the twin 3-bone right-trailing swallowtail ribbons in S-curve traveling waves
   * while applying automatic aerodynamic ground-clearance lift whenever the right tail dips or swoops low.
   */
  private applyTwinRibbonWave(
    phaseRad: number,
    ampRad: number,
    phaseOffsetRad: number,
    streamLiftZRad = 0,
    lateralYawYRad = 0
  ): void {
    const b = this.bones;
    const hoverDrop = Math.max(0, this.restBonePositions.hover_pivot.y - b.hover_pivot.position.y);
    const rightTailDip = Math.max(0, -b.kite_spine.rotation.z);
    const clearanceLiftZ = streamLiftZRad + hoverDrop * 1.35 + rightTailDip * 1.15;

    const driveChain = (
      b1: THREE.Bone,
      b2: THREE.Bone,
      b3: THREE.Bone,
      ph: number,
      ampScale: number,
      twistSign: number
    ) => {
      const s1 = Math.sin(ph), s2 = Math.sin(ph - 1.15), s3 = Math.sin(ph - 2.25);
      const a = ampRad * ampScale;
      // Positive Z rotation lifts the (+X, -Y) ribbon upward; Y rotation waves fore-aft in Z; X rotation adds gentle paper twist
      b1.rotation.set(
        twistSign * s1 * a * 0.24,
        lateralYawYRad + Math.cos(ph) * a * 0.32,
        clearanceLiftZ + (0.25 + 0.55 * Math.max(-0.45, s1)) * a
      );
      b2.rotation.set(
        twistSign * s2 * a * 0.3,
        lateralYawYRad * 0.65 + Math.cos(ph - 1.05) * a * 0.44,
        clearanceLiftZ * 0.42 + s2 * a * 0.62
      );
      b3.rotation.set(
        twistSign * s3 * a * 0.34,
        lateralYawYRad * 0.42 + Math.cos(ph - 2.1) * a * 0.52,
        Math.max(-0.08, s3 * a * 0.72) + clearanceLiftZ * 0.16
      );
    };

    driveChain(b.tail_upper_1, b.tail_upper_2, b.tail_upper_3, phaseRad, 1.0, 1);
    driveChain(b.tail_lower_1, b.tail_lower_2, b.tail_lower_3, phaseRad - phaseOffsetRad, 1.04, -1);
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

  public setGroundShadowVisible(visible: boolean): void {
    this.groundShadowVisible = Boolean(visible);
    if (this.groundShadowMesh) this.groundShadowMesh.visible = this.groundShadowVisible;
  }

  public isGroundShadowVisible(): boolean {
    return this.groundShadowVisible;
  }

  public setTelegraph(weight: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public setHitFlash(weight: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) this.setTelegraph(feedback.telegraph);
    if (feedback.hitFlash !== undefined) this.setHitFlash(feedback.hitFlash);
  }

  public getActiveClip(): PaperKiteClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: PaperKiteClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    return !clipCfg.loop && this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: PaperKiteClipName, options?: PlayClipOptions): void {
    this.activeClip = clip;
    this.clipTimeSec = options?.startTimeSec ?? 0;
    if (options?.turnSign !== undefined) this.turnSign = options.turnSign;
    if (options?.applyVerticalArc !== undefined) this.applyVerticalArc = options.applyVerticalArc;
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

  public sampleClip(clip: PaperKiteClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const baseRotX = -this.spec.proportions.restTiltRad;
    const sign = options?.turnSign ?? this.turnSign;
    const useVerticalArc = options?.applyVerticalArc ?? this.applyVerticalArc;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        b.hover_pivot.position.y = rest.hover_pivot.y + (useVerticalArc ? Math.sin(phase) * cfg.hoverBobAmp : 0);
        b.kite_spine.rotation.x = baseRotX + Math.cos(phase) * cfg.pitchSwayRad;
        b.kite_spine.rotation.z = Math.sin(phase) * cfg.rollSwayRad * 0.65;
        b.kite_spine.rotation.y = Math.cos(phase) * 0.03;

        // Upper and lower wing halves breathe symmetrically along the horizontal bamboo spar (local X axis)
        const wingFlex = Math.sin(phase - 0.45) * cfg.wingBreathRad;
        b.wing_upper.rotation.x = -wingFlex;
        b.wing_lower.rotation.x = wingFlex;
        b.nose_flex.rotation.z = Math.sin(phase) * 0.032;
        b.nose_flex.rotation.y = Math.cos(phase) * 0.025;
        b.tail_knot.rotation.y = Math.sin(phase - 0.3) * 0.045;
        b.tail_knot.rotation.z = Math.cos(phase - 0.2) * 0.035;

        this.applyTwinRibbonWave(phase, cfg.ribbonWaveRad, cfg.ribbonPhaseOffsetRad, 0.02, 0);
        this.syncGroundShadowToHover();
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        b.hover_pivot.position.y = rest.hover_pivot.y - 0.008 + (useVerticalArc ? Math.sin(phase) * cfg.hoverBobAmp : 0);
        b.kite_spine.rotation.x = baseRotX - cfg.forwardLeanRad * 0.4 + Math.sin(phase + 0.4) * cfg.pitchPulseRad;
        b.kite_spine.rotation.z = 0.04 + Math.cos(phase) * cfg.rollGlideRad;
        b.kite_spine.rotation.y = Math.sin(phase) * 0.045;

        const billow = Math.sin(phase - 0.35) * cfg.wingBillowRad;
        b.wing_upper.rotation.x = -(0.04 + billow);
        b.wing_lower.rotation.x = 0.04 + billow;
        b.nose_flex.rotation.y = -0.028 + Math.cos(phase) * 0.035;
        b.nose_flex.rotation.z = -0.02 + Math.sin(phase) * 0.03;

        this.applyTwinRibbonWave(phase, cfg.ribbonWaveRad, 1.12, cfg.ribbonStreamLiftRad, Math.cos(phase) * 0.07);
        this.syncGroundShadowToHover();
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);

        b.hover_pivot.position.y = rest.hover_pivot.y + (useVerticalArc ? arc * cfg.liftArcY : 0);
        b.kite_spine.rotation.order = 'YXZ';
        b.kite_spine.rotation.y = sign * arc * cfg.leadYawRad;
        b.kite_spine.rotation.x = baseRotX - arc * 0.04;
        b.kite_spine.rotation.z = sign * arc * cfg.bankRollRad * 0.65;

        b.wing_upper.rotation.x = sign > 0 ? -arc * cfg.wingAsymFlexRad : -arc * cfg.wingAsymFlexRad * 0.35;
        b.wing_lower.rotation.x = sign > 0 ? arc * cfg.wingAsymFlexRad * 0.35 : arc * cfg.wingAsymFlexRad;
        b.nose_flex.rotation.y = -sign * arc * 0.045;

        const dragYaw = -sign * Math.sin(Math.pow(u, 0.82) * Math.PI) * cfg.ribbonWhipYawRad;
        b.tail_knot.rotation.y = dragYaw * 0.32;
        this.applyTwinRibbonWave(u * Math.PI * 2, 0.11, 1.05, 0.18 * arc, dragYaw);
        this.syncGroundShadowToHover();
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.35);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        // Draw backward toward +X right tail while lifting & bowing both upper/lower wings taut against wind
        b.hover_pivot.position.set(
          cfg.drawBackX * ease + tremor,
          rest.hover_pivot.y + (useVerticalArc ? cfg.rearLiftY * ease : 0),
          -0.025 * ease
        );
        b.kite_spine.rotation.x = baseRotX - cfg.rearBackPitchRad * ease;
        b.kite_spine.rotation.z = -0.06 * ease + tremor * 2.5;

        const bow = cfg.wingBowBackRad * ease + tremor * 2.2;
        b.wing_upper.rotation.x = -bow;
        b.wing_lower.rotation.x = bow;
        b.nose_flex.rotation.z = -cfg.noseArchBackRad * ease;
        b.nose_flex.rotation.y = 0.035 * ease;

        this.applyTwinRibbonWave(timeSec * 14.0, 0.09 + 0.04 * u, 1.35, cfg.ribbonCoilLiftRad * ease, tremor * 3.2);
        this.syncGroundShadowToHover();
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < cfg.windupEnd) {
          const snap = Math.sin((u / cfg.windupEnd) * Math.PI * 0.5);
          b.hover_pivot.position.y = rest.hover_pivot.y + (useVerticalArc ? THREE.MathUtils.lerp(0.055, 0.015, snap) : 0);
          b.hover_pivot.position.x = THREE.MathUtils.lerp(0.042, 0, snap);
          b.kite_spine.rotation.x = baseRotX + THREE.MathUtils.lerp(-0.12, 0.04, snap);
          b.kite_spine.rotation.z = THREE.MathUtils.lerp(-0.06, 0.06, snap);
          const wf = THREE.MathUtils.lerp(0.2, 0.1, snap);
          b.wing_upper.rotation.x = -wf;
          b.wing_lower.rotation.x = wf;
          b.nose_flex.rotation.z = THREE.MathUtils.lerp(-0.04, 0.03, snap);
          this.applyTwinRibbonWave(u * 10.0, 0.11, 1.0, 0.22 * snap, 0);
        } else if (u < cfg.swoopApexEnd) {
          const su = (u - cfg.windupEnd) / (cfg.swoopApexEnd - cfg.windupEnd);
          const arc = Math.sin(su * Math.PI);
          // Swoop leftward-forward along left nose tip (-X, +Z), trailing right ribbons streaming high behind
          b.hover_pivot.position.y = rest.hover_pivot.y + (useVerticalArc ? cfg.swoopDropY * arc : 0);
          b.hover_pivot.position.x = cfg.localLungeX * Math.sin(Math.pow(su, 0.75) * Math.PI);
          b.hover_pivot.position.z = 0.055 * arc;
          b.kite_spine.rotation.x = baseRotX + 0.08 * arc;
          b.kite_spine.rotation.z = cfg.swoopDiveRollRad * arc;

          const sweep = cfg.wingSweepBackRad * arc;
          b.wing_upper.rotation.x = -sweep;
          b.wing_lower.rotation.x = sweep;
          b.nose_flex.rotation.z = cfg.noseKnifeFlexRad * arc;
          this.applyTwinRibbonWave(su * Math.PI * 2.2, 0.13, 0.95, cfg.ribbonBannerLiftRad * arc, 0);
        } else {
          const ru = (u - cfg.swoopApexEnd) / (1 - cfg.swoopApexEnd);
          const settle = 1 - Math.pow(ru, 1.8);
          b.hover_pivot.position.y = rest.hover_pivot.y + (useVerticalArc ? 0.022 * Math.sin(ru * Math.PI) : 0);
          b.kite_spine.rotation.x = baseRotX - 0.05 * Math.sin(ru * Math.PI);
          b.wing_upper.rotation.x = 0.06 * settle;
          b.wing_lower.rotation.x = -0.06 * settle;
          this.applyTwinRibbonWave(ru * Math.PI * 2, 0.1, 1.15, 0.14 * settle, 0);
        }

        this.syncGroundShadowToHover();
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.65) * Math.PI);

        b.hover_pivot.position.y = rest.hover_pivot.y + (useVerticalArc ? cfg.joltLiftY * impulse : 0);
        b.hover_pivot.position.z = cfg.recoilBackZ * impulse;

        b.kite_spine.rotation.order = 'YXZ';
        b.kite_spine.rotation.x = baseRotX - cfg.recoilPitchRad * impulse;
        b.kite_spine.rotation.y = sign * cfg.turbulentYawRad * impulse;
        b.kite_spine.rotation.z = sign * cfg.turbulentRollRad * 0.6 * impulse;

        const flutter = Math.sin(u * Math.PI * 4) * 0.06 * impulse;
        b.wing_upper.rotation.x = -(cfg.wingFlutterAsymRad * impulse + flutter);
        b.wing_lower.rotation.x = cfg.wingFlutterAsymRad * 0.55 * impulse - flutter;
        b.nose_flex.rotation.y = 0.045 * impulse;

        this.applyTwinRibbonWave(u * Math.PI * 3.0, cfg.ribbonLashRad * impulse + 0.06, 1.4, 0.28 * impulse, -sign * 0.22 * impulse);
        this.syncGroundShadowToHover();
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const decay = Math.exp(-cfg.dampingDecay * timeSec);
        const osc = Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec);
        const oscSin = Math.sin(cfg.dampingHz * Math.PI * 2 * timeSec);

        b.hover_pivot.position.y = rest.hover_pivot.y + (useVerticalArc ? decay * oscSin * 0.026 : 0);
        b.kite_spine.rotation.x = baseRotX - decay * osc * cfg.initialPitchAmpRad;
        b.kite_spine.rotation.z = sign * decay * osc * cfg.initialRollAmpRad * 0.65;
        b.kite_spine.rotation.y = sign * decay * oscSin * 0.07;

        const catchFlap = decay * osc * cfg.wingCatchFlapRad;
        b.wing_upper.rotation.x = -catchFlap;
        b.wing_lower.rotation.x = catchFlap;

        this.applyTwinRibbonWave(timeSec * 8.5, 0.09 + 0.08 * decay, 1.18, 0.14 * decay, sign * decay * osc * 0.12);
        this.syncGroundShadowToHover();
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const fallEase = 1 - Math.pow(1 - u, 2.3);

        // Settle smoothly from hoverCenterY (0.50m) down to y ≈ 0.082m while reclining painted face upward (-1.46 rad)
        const targetY = useVerticalArc ? cfg.settleTargetY : rest.hover_pivot.y;
        b.hover_pivot.position.y = THREE.MathUtils.lerp(rest.hover_pivot.y, targetY, fallEase);
        b.hover_pivot.position.x = sign * Math.sin(u * Math.PI * 1.5) * 0.035 * (1 - fallEase * 0.7);

        const slipSway = Math.sin(u * Math.PI * 2.0) * (1 - fallEase) * cfg.sideslipRollAmpRad;
        b.kite_spine.rotation.x = THREE.MathUtils.lerp(baseRotX, -cfg.finalFlatTiltRad, fallEase);
        b.kite_spine.rotation.z = Math.abs(slipSway) * 0.4 + cfg.restingTiltRollRad * fallEase;
        b.kite_spine.rotation.y = sign * 0.06 * fallEase;

        b.wing_upper.rotation.x = -cfg.wingRelaxDroopRad * fallEase;
        b.wing_lower.rotation.x = cfg.wingRelaxDroopRad * fallEase;
        b.nose_flex.rotation.z = 0.02 * fallEase;

        // Counter-rotate tail_knot on X against spine recline so local -Z stays horizontal backward (never pointing underground),
        // while lifting (+Z rotation) both ribbons so they float during descent and drape softly above ground at y ≈ 0.028–0.065m!
        const spineExtraRecline = (cfg.finalFlatTiltRad - this.spec.proportions.restTiltRad) * fallEase;
        const midAirFloat = Math.sin(u * Math.PI) * 0.22;
        const settleFlutter = (1 - fallEase) * 0.08;

        b.tail_knot.rotation.set(spineExtraRecline, 0, 0.68 * fallEase);

        b.tail_upper_1.rotation.set(
          0.02 * fallEase,
          0.14 * fallEase,
          midAirFloat + 1.08 * fallEase + settleFlutter * Math.sin(u * 8.0)
        );
        b.tail_upper_2.rotation.set(0, 0.22 * fallEase, -0.54 * fallEase);
        b.tail_upper_3.rotation.set(0, -0.14 * fallEase, -0.54 * fallEase);

        b.tail_lower_1.rotation.set(
          -0.02 * fallEase,
          -0.16 * fallEase,
          midAirFloat + 1.18 * fallEase - settleFlutter * Math.cos(u * 8.0)
        );
        b.tail_lower_2.rotation.set(0, -0.24 * fallEase, -0.6 * fallEase);
        b.tail_lower_3.rotation.set(0, 0.16 * fallEase, -0.54 * fallEase);

        this.syncGroundShadowToHover(THREE.MathUtils.lerp(1.0, cfg.shadowRestScale, fallEase));
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: PaperKiteSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): RigBudgetStats {
    let triangles = 0, bones = 0, meshes = 0;
    const matSet = new Set<THREE.Material>();

    this.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) bones += 1;
      if ((obj as THREE.Mesh).isMesh) {
        meshes += 1;
        const mesh = obj as THREE.Mesh;
        const geom = mesh.geometry;
        triangles += geom.index ? geom.index.count / 3 : geom.getAttribute('position').count / 3;
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => matSet.add(m));
        else if (mesh.material) matSet.add(mesh.material);
      }
    });

    return { triangles: Math.round(triangles), bones, materials: matSet.size, meshes };
  }

  public dispose(): void {
    for (const skel of this.ownedSkeletons) skel.dispose();
    this.ownedSkeletons.length = 0;
    for (const g of this.ownedGeometries) g.dispose();
    this.ownedGeometries.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createPaperKiteRig(customSpec?: DeepPartial<PaperKiteAssetSpec>): PaperKiteRig {
  return new PaperKiteRig(customSpec);
}
