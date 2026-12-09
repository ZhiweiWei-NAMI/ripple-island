import * as THREE from 'three';

export type ShearCrabClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type ShearCrabSocketName =
  | 'ground'
  | 'soleL0'
  | 'soleL1'
  | 'soleL2'
  | 'soleR0'
  | 'soleR1'
  | 'soleR2'
  | 'clawMajorTip'
  | 'clawMinorTip'
  | 'chestHit'
  | 'centerMass'
  | 'headTop'
  | 'coralApex'
  | 'weakPoint';

export type ShearCrabBoneName =
  | 'root_ground'
  | 'body_carapace'
  | 'abdomen_tail'
  | 'coral_main'
  | 'coral_sub_l'
  | 'claw_arm_r'
  | 'claw_palm_r'
  | 'claw_upper_r'
  | 'claw_arm_l'
  | 'claw_palm_l'
  | 'claw_upper_l'
  | 'leg_l_0'
  | 'leg_l_1'
  | 'leg_l_2'
  | 'leg_r_0'
  | 'leg_r_1'
  | 'leg_r_2';

export type DeepPartial<T> = T extends ReadonlyArray<unknown>
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export interface ShearCrabAssetSpec {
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
    carapaceWidth: number;
    carapaceHeight: number;
    carapaceDepth: number;
    bodyCenterY: number;
    mainCoralHeight: number;
    subCoralHeight: number;
    majorClawLength: number;
    majorClawWidth: number;
    majorClawHeight: number;
    minorClawLength: number;
    minorClawWidth: number;
    minorClawHeight: number;
    legHipDropY: number;
    legLateralSpan: number;
    paperEdgeThickness: number;
  };
  bones: Array<{
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    ShearCrabSocketName,
    {
      bone: ShearCrabBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathLiftAmp: number;
      coralSwayRad: number;
      pincerTwitchRad: number;
      tailBreathRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      lateralSwayX: number;
      bodyBobY: number;
      bankRollRad: number;
      stepLiftHeight: number;
      legSwingYawRad: number;
      coralLagRad: number;
      suggestedLateralSpeedMetersPerSec: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      stepLiftHeight: number;
      bankTiltRad: number;
      bodyTwistYawRad: number;
      coralDragRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      crouchDropY: number;
      coilShiftX: number;
      coilBackZ: number;
      forwardPitchRad: number;
      majorOpenRad: number;
      minorOpenRad: number;
      armSpreadYawRad: number;
      coralFoldBackRad: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      strikeEndNorm: number;
      whiffHoldEndNorm: number;
      lungeForwardZ: number;
      shearShiftX: number;
      strikeDropY: number;
      majorSweepYawRad: number;
      minorSweepYawRad: number;
      coralWhipForwardRad: number;
      suggestedShearStepMeters: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilPitchRad: number;
      recoilYawRad: number;
      recoilRollRad: number;
      recoilLiftY: number;
      recoilBackZ: number;
      coralWhipBackRad: number;
      guardFoldYawRad: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      initialLiftAmp: number;
      initialPitchAmpRad: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      collapseDropY: number;
      forwardDroopRad: number;
      sideListRollRad: number;
      coralDroopRad: number;
      clawDropPitchRad: number;
      pincerAjarRad: number;
    };
  };
}

export interface PlayClipOptions {
  /** Lateral scuttle, turn, or recoil sign (+1 left/CCW, -1 right/CW). Never translates world root. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical body arc on local body_carapace bone (default true). */
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  /** Game-controlled warm-orange telegraph rim intensity in [0, 1]. Never auto-triggered by rig. */
  telegraph?: number;
  /** Game-controlled warm-white hit flash mix in [0, 1]. Never auto-triggered by rig. */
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

export interface GeometryPart {
  geometry: THREE.BufferGeometry;
  defaultGroup?: 0 | 1;
  matrix?: THREE.Matrix4;
}

/** Inward yaw & slight downward pitch for rest pincer orientation. */
export const MAJOR_CLAW_INWARD_YAW = -0.48; // +X claw points toward -X, +Z
export const MINOR_CLAW_INWARD_YAW = 0.45; // -X claw points toward +X, +Z
export const CLAW_REST_PITCH_DOWN = 0.08; // positive X rotation tilts +Z slightly downward (-Y)

/** Flat-bottomed wedge sole dimensions for ground roll-tilt compensation. */
export const SOLE_HALF_WIDTH = 0.016;
export const SOLE_HALF_DEPTH = 0.015;

export const MAJOR_HINGE_AXIS = new THREE.Vector3(1, 0, 0)
  .applyEuler(new THREE.Euler(CLAW_REST_PITCH_DOWN, MAJOR_CLAW_INWARD_YAW, 0, 'YXZ'))
  .normalize();

export const MINOR_HINGE_AXIS = new THREE.Vector3(1, 0, 0)
  .applyEuler(new THREE.Euler(CLAW_REST_PITCH_DOWN, MINOR_CLAW_INWARD_YAW, 0, 'YXZ'))
  .normalize();
