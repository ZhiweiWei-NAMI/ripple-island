export {
  WIND_GUARD_BONE_NAMES,
  WIND_GUARD_CLIP_NAMES,
  WIND_GUARD_CLIP_SPECS,
  WIND_GUARD_SOCKET_NAMES,
  COMPASS_DIRECTIONS,
  COMPASS_YAW_RAD,
  WindGuardRig,
  createWindGuardRig,
  windGuardActor,
  type Vec3Tuple,
  type WindGuardBoneName,
  type WindGuardClipName,
  type WindGuardClipSpec,
  type WindGuardSocketName,
  type CompassDirection,
  type WindGuardPlayOptions,
  type WindGuardSurfaceFeedback,
  type WindGuardBudgetStats,
  type WindGuardRigOptions,
} from './WindGuardRig';

export { windGuardActor as default } from './WindGuardRig';

import assetSpec from './asset.json';
import manifest from './manifest.json';
export { assetSpec, manifest };
