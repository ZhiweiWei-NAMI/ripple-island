import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type SeaLanternClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'chargeSurge'
  | 'attackSurge'
  | 'hit'
  | 'guardBreak'
  | 'recover'
  | 'defeat';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type SeaLanternSocketName =
  | 'ground'
  | 'centerMass'
  | 'chestHit'
  | 'weakCore'
  | 'headTop'
  | 'handR'
  | 'handL'
  | 'lanternFlame'
  | 'lanternBottom'
  | 'ribbonTail';

export type SeaLanternBoneName =
  | 'root_ground'
  | 'body_hover'
  | 'spine_chest'
  | 'weak_core'
  | 'chest_gate_l'
  | 'chest_gate_r'
  | 'neck_head'
  | 'hair_stream_l'
  | 'hair_stream_c'
  | 'hair_stream_r'
  | 'shoulder_r'
  | 'forearm_r'
  | 'hand_r'
  | 'lantern_pivot'
  | 'lantern_tassel'
  | 'shoulder_l'
  | 'forearm_l'
  | 'hand_l'
  | 'mantle_upper_l'
  | 'mantle_upper_c'
  | 'mantle_upper_r'
  | 'ribbon_mid_l'
  | 'ribbon_mid_c'
  | 'ribbon_mid_r'
  | 'ribbon_tail_l'
  | 'ribbon_tail_c'
  | 'ribbon_tail_r';

export interface SeaLanternAssetSpec {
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
    totalHeight: number;
    hoverPelvisY: number;
    baseForwardLeanRad: number;
    paperEdgeThickness: number;
    thinEdgeThickness: number;
    torsoHeight: number;
    hoodApexOffsetY: number;
    lanternHeight: number;
    lanternRadiusTop: number;
    lanternRadiusBottom: number;
    lanternEaveRadius: number;
    tasselLength: number;
  };
  bones: Array<{
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    SeaLanternSocketName,
    {
      bone: SeaLanternBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      hoverAmpY: number;
      breathPitchRad: number;
      lanternSwayRad: number;
      tasselSwayRad: number;
      ribbonWaveRad: number;
      hairWaveRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      cruiseBobY: number;
      forwardPitchRad: number;
      armLeadPitchRad: number;
      lanternTrailRad: number;
      ribbonStreamBackRad: number;
      ribbonFlutterRad: number;
      hairStreamBackRad: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      liftArcY: number;
      bankRollRad: number;
      torsoTwistYawRad: number;
      wristCentrifugalRollRad: number;
      tasselWhipRollRad: number;
      ribbonDragYawRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      crouchDropY: number;
      windupYawRad: number;
      windupPitchRad: number;
      rightArmPullYawRad: number;
      rightArmLiftPitchRad: number;
      leftArmBackRad: number;
      wristLagRollRad: number;
      ribbonFlareRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      slashApexEnd: number;
      lungePitchRad: number;
      slashYawRad: number;
      rightArmSlashYawRad: number;
      rightArmSlashPitchRad: number;
      leftSleeveCounterRad: number;
      lanternWhipPitchRad: number;
      ribbonWhipRad: number;
    };
    chargeSurge: {
      durationSec: number;
      loop: boolean;
      ascendLiftY: number;
      backArchPitchRad: number;
      rightArmConvergeYawRad: number;
      leftArmFrameYawRad: number;
      armsRaisePitchRad: number;
      lanternSteadyPitchRad: number;
      ribbonBillowRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attackSurge: {
      durationSec: number;
      loop: boolean;
      slamImpactAt: number;
      slamDropY: number;
      slamForwardPitchRad: number;
      rightArmSlamPitchRad: number;
      leftArmBlastYawRad: number;
      lanternShockPitchRad: number;
      ribbonRadialBurstRad: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilLiftY: number;
      recoilPitchRad: number;
      recoilYawRad: number;
      recoilRollRad: number;
      lanternJoltPitchRad: number;
      wristJoltRollRad: number;
      tasselSnapRad: number;
      ribbonScatterRad: number;
    };
    guardBreak: {
      durationSec: number;
      loop: boolean;
      slumpDropY: number;
      headDroopPitchRad: number;
      armExhaustDropRad: number;
      armOutwardClearYawRad: number;
      gateOpenYawRad: number;
      weakCoreProtrudeZ: number;
      weakCoreScale: number;
      ribbonFanBackRad: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      gateCloseEnd: number;
      dampingHz: number;
      dampingDecay: number;
      initialBounceAmp: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      collapseDropY: number;
      forwardCollapsePitchRad: number;
      wristRestRollRad: number;
      lanternRestPitchRad: number;
      gateAjarYawRad: number;
      weakCoreDimScale: number;
      ribbonSpreadRad: number;
    };
  };
}

export interface SeaLanternManifest {
  schema: string;
  id: string;
  displayName: string;
  island: string;
  category: string;
  owner: string;
  license: string;
  sourceUrl: string;
  designReferences: string[];
  verificationStatus: string;
  triangles: number;
  bones: number;
  materials: number;
  runtimeBytes: number;
  clips: SeaLanternClipName[];
  sockets: SeaLanternSocketName[];
  boundaryNotes: {
    motion: string;
    combatSeparation: string;
  };
}

export interface PlayClipOptions {
  /** Turn or recoil direction sign (+1 left/CCW, -1 right/CW). Does not move world position. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical hover/lunge arc on local body_hover bone (default true). */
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

export const assetSpec = assetSpecJson as unknown as SeaLanternAssetSpec;

export const DEFAULT_SPEC = assetSpec;

export interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

/**
 * Creates a papercraft MeshStandardMaterial with linear-space selfGlow / translucent paper floor,
 * uTelegraph (#FF8826 rim), and uHitFlash (#FFFDF7 mix) injected BEFORE <opaque_fragment> / <tonemapping_fragment>
 * so ACES tone mapping, sRGB output encoding, and scene fog remain 100% physically consistent.
 */
export function createSeaLanternMaterial(
  uniforms: SurfaceUniforms,
  opts: {
    flatShading: boolean;
    roughness: number;
    metalness?: number;
    selfGlow?: number;
    paperAmbientFloor?: number;
    cacheKey: string;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: opts.metalness ?? 0.03
  });

  const glowStrength = opts.selfGlow ?? 0;
  const ambientFloor = opts.paperAmbientFloor ?? 0;
  mat.customProgramCacheKey = () => opts.cacheKey;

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

    const floorSnippet =
      ambientFloor > 0.001
        ? `outgoingLight = max(outgoingLight, diffuseColor.rgb * ${ambientFloor.toFixed(3)});`
        : '';

    const glowSnippet =
      glowStrength > 0.001
        ? `outgoingLight = max(outgoingLight, diffuseColor.rgb * ${glowStrength.toFixed(3)}) + diffuseColor.rgb * ${(
            glowStrength * 0.36
          ).toFixed(3)};`
        : '';

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      ${floorSnippet}
      ${glowSnippet}
      if (uTelegraph > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 1.95);
        float teleRimW = rim * clamp(uTelegraph, 0.0, 1.0);
        outgoingLight = mix(outgoingLight, uTelegraphColor * 1.35, clamp(teleRimW * 1.4, 0.0, 0.92)) + uTelegraphColor * teleRimW * 0.55;
      }
      if (uHitFlash > 0.001) {
        outgoingLight = mix(outgoingLight, uHitFlashColor * 1.12, clamp(uHitFlash, 0.0, 1.0));
      }
      #include <opaque_fragment>
      `
    );
  };

  return mat;
}

/**
 * Single-SkinnedMesh Rigid-Skinning Geometry Accumulator.
 * Bakes each bone part's local geometry into model bind space while recording rigid skinIndex=[boneIdx,0,0,0]
 * and skinWeight=[1,0,0,0], merging the entire 27-bone boss into 1 THREE.SkinnedMesh with 3 material groups (3 Draw Calls!).
 */
