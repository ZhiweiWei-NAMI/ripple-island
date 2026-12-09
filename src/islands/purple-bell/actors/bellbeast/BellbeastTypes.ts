import * as THREE from 'three';

export type BellbeastClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type BellbeastSocketName =
  | 'ground'
  | 'soleFL'
  | 'soleFR'
  | 'soleBL'
  | 'soleBR'
  | 'shockwaveOrigin'
  | 'faceFront'
  | 'chestHit'
  | 'centerMass'
  | 'shellApex'
  | 'weakPoint';

export type BellbeastBoneName =
  | 'root_ground'
  | 'body_core'
  | 'bell_shell'
  | 'crown_star'
  | 'head_neck'
  | 'eyes_panel'
  | 'tail_stone'
  | 'leg_fl'
  | 'foot_fl'
  | 'leg_fr'
  | 'foot_fr'
  | 'leg_bl'
  | 'foot_bl'
  | 'leg_br'
  | 'foot_br';

export type DeepPartial<T> = T extends ReadonlyArray<unknown>
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export interface BellbeastAssetSpec {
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
    shellDomeApexY: number;
    shellUpperBendY: number;
    shellUpperBendRadiusX: number;
    shellUpperBendRadiusZ: number;
    shellShoulderY: number;
    shellShoulderRadiusX: number;
    shellShoulderRadiusZ: number;
    shellWaistY: number;
    shellWaistFrontArchY: number;
    shellWaistRadiusX: number;
    shellWaistRadiusZ: number;
    skirtFrontArchY: number;
    skirtFrontCheekPeakY: number;
    skirtFrontLegArchY: number;
    skirtSidePeakY: number;
    skirtBackLegArchY: number;
    skirtBackTailGuardY: number;
    skirtOuterRadiusX: number;
    skirtOuterRadiusZ: number;
    paperEdgeThickness: number;
    crownApexY: number;
    crownTipRadius: number;
    crownValleyRadius: number;
    crownRimHeight: number;
    crackSurfaceOffset: number;
    crackFrontHalfWidth: number;
    crackSideHalfWidth: number;
    headRadiusX: number;
    headRadiusY: number;
    headRadiusZ: number;
    eyeHalfWidth: number;
    eyeHalfHeight: number;
    eyeSpacingX: number;
    tailLength: number;
    tailRadius: number;
    footBaseRadiusX: number;
    footBaseRadiusZ: number;
    footHeight: number;
    toeBlockDepth: number;
  };
  bones: Array<{
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    BellbeastSocketName,
    {
      bone: BellbeastBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathLiftY: number;
      shellBreathScale: number;
      headPeekZ: number;
      headLookYawRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      stepHeight: number;
      strideZ: number;
      bodyBobY: number;
      bodyRollRad: number;
      bodyPitchRad: number;
      headBobZ: number;
      suggestedForwardStepMeters: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      stepHeight: number;
      bankRollRad: number;
      shellLagYawRad: number;
      headLeadYawRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      bodyLiftY: number;
      shellRaiseY: number;
      shellTiltBackRad: number;
      headHalfTuckZ: number;
      footBraceSplayX: number;
      footBraceSplayZ: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      slamImpactPhase: number;
      recoveryHoldEnd: number;
      windupBodyLiftY: number;
      windupShellRaiseY: number;
      slamBodyDropY: number;
      slamShellDropY: number;
      slamSquashScale: [number, number, number];
      headTuckZ: number;
      ringHz: number;
      ringAmpRad: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      recoilPitchRad: number;
      recoilYawRad: number;
      recoilRollRad: number;
      recoilLiftY: number;
      headFullTuckZ: number;
      tailTuckZ: number;
      shellSkewScale: [number, number, number];
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      initialBellAmp: number;
      headStartTuckZ: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      collapseBodyDropY: number;
      collapseShellDropY: number;
      flatScale: [number, number, number];
      headHideZ: number;
      tailHideZ: number;
      footSplayX: number;
      footSplayZ: number;
    };
  };
}

export interface PlayClipOptions {
  /** Turn or recoil direction sign (+1 left/CCW, -1 right/CW). Does not move world position. */
  turnSign?: 1 | -1;
  /** Start offset in seconds within the clip. */
  startTimeSec?: number;
  /** Whether to apply vertical body arc on local bones (default true). */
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

/** Shared ankle socket center offset in local `foot_*` bone space for coaxial hip-to-ankle kinematics. */
export const ANKLE_SOCKET_HEIGHT = 0.104;

export interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}
