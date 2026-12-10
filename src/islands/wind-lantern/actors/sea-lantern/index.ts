export {
  COMPASS_YAW_RAD,
  SeaLanternRig,
  assetSpec,
  createSeaLanternRig,
  type CompassDirection8,
  type PlayClipOptions,
  type RigBudgetStats,
  type SeaLanternAssetSpec,
  type SeaLanternBoneName,
  type SeaLanternClipName,
  type SeaLanternManifest,
  type SeaLanternSocketName,
  type SurfaceFeedbackState
} from './SeaLanternRig';
import manifestJson from './manifest.json';
import type { SeaLanternManifest } from './SeaLanternRig';

export const manifest = manifestJson as unknown as SeaLanternManifest;
