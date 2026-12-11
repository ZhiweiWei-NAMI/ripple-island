import * as THREE from 'three';
import assetSpecJson from './asset.json' with { type: 'json' };

export type AkeHermitClipName =
  | 'idle'
  | 'stitch'
  | 'peek'
  | 'present'
  | 'move'
  | 'turn'
  | 'wave';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type AkeHermitSocketName =
  | 'ground'
  | 'soleL'
  | 'soleR'
  | 'centerMass'
  | 'headTop'
  | 'clawTipL'
  | 'clawTipR'
  | 'needleEye'
  | 'needleTip'
  | 'shellApex'
  | 'umbrellaWorkSpot';

export type AkeHermitBoneName =
  | 'root_ground'
  | 'body_core'
  | 'shell_spiral'
  | 'head_peek'
  | 'eyestalk_l'
  | 'eyestalk_r'
  | 'apron_flap'
  | 'arm_l'
  | 'claw_l'
  | 'pincer_l'
  | 'needle_hold'
  | 'arm_r'
  | 'claw_r'
  | 'pincer_r'
  | 'legs_bank_l'
  | 'legs_bank_r';

export interface AkeHermitAssetSpec {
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
    overallHeight: number;
    overallWidth: number;
    thoraxRadiusX: number;
    thoraxRadiusY: number;
    thoraxRadiusZ: number;
    shellMouthRadius: number;
    shellLength: number;
    shellTiltPitchRad: number;
    clawPalmLength: number;
    clawPalmRadius: number;
    needleLength: number;
    needleRadius: number;
    paperEdgeThickness: number;
    legSpanHalfWidth: number;
  };
  bones: Array<{
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    AkeHermitSocketName,
    {
      bone: AkeHermitBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathLiftY: number;
      shellSwayRad: number;
      eyestalkTiltRad: number;
      clawMicroRad: number;
    };
    stitch: {
      durationSec: number;
      loop: boolean;
      prepSweepRad: number;
      liftArmPitchRad: number;
      liftArmRollRad: number;
      liftClawPitchRad: number;
      supportLiftRad: number;
      pullTensionTremorAmp: number;
      eyestalkTrackRad: number;
    };
    peek: {
      durationSec: number;
      loop: boolean;
      tuckDepthZ: number;
      tuckDropY: number;
      peekForwardZ: number;
      peekLiftY: number;
      lookYawRad: number;
      greetWaveRad: number;
    };
    present: {
      durationSec: number;
      loop: boolean;
      raisePitchRad: number;
      openYawRad: number;
      cheerBounceY: number;
      pincerOpenRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      stepLiftY: number;
      stepRollRad: number;
      strideSwayX: number;
      shellBobRad: number;
      suggestedSideStepMeters: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      stepLiftY: number;
      bankTiltRad: number;
      shellLagYawRad: number;
    };
    wave?: {
      durationSec: number;
      loop: boolean;
      raisePitchRad: number;
      waveRollRad: number;
      clawFollowRad: number;
      nodPitchRad: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn or lateral direction sign (+1 left/CCW, -1 right/CW). Does not translate world root. */
  turnSign?: 1 | -1;
  /** Start time offset in seconds within the clip. */
  startTimeSec?: number;
  /** Compatibility flag matching actor rig contract (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Friendly NPC defaults to 0; exposed for global renderer pipeline compatibility. */
  telegraph?: number;
  /** Hit or interaction flash mix in [0, 1]; defaults to 0. */
  hitFlash?: number;
}

export interface RigBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
}

export interface SkinnedPartSlice {
  name: string;
  boneName: AkeHermitBoneName;
  boneIndex: number;
  materialGroup: 0 | 1;
  vertexStart: number;
  vertexCount: number;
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

export const DEFAULT_SPEC = assetSpecJson as unknown as AkeHermitAssetSpec;
export const THREAD_REST_LENGTH = 0.16;
export const Z_FORWARD = new THREE.Vector3(0, 0, 1);

export interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

export interface TubeStation {
  center: THREE.Vector3;
  rx: number;
  ry: number;
  upHint?: THREE.Vector3;
  rollRad?: number;
  squashBottom?: number;
}

export interface SplitPartBuckets {
  surfaceGeom: THREE.BufferGeometry | null;
  cutEdgeGeom: THREE.BufferGeometry | null;
}

export function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: { flatShading: boolean; roughness: number; cacheKey: string }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.02
  });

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

    // Inject in linear lighting space right before tonemapping & sRGB encoding
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `
      if (uTelegraph > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.1);
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.55;
      }
      if (uHitFlash > 0.001) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
      }
      #include <tonemapping_fragment>
      `
    );
  };

  return mat;
}
