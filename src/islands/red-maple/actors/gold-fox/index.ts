export {
  COMPASS_YAW_RAD,
  GoldFoxRig,
  createGoldFoxRig,
  type CompassDirection8,
  type GoldFoxAssetSpec,
  type GoldFoxBoneName,
  type GoldFoxClipName,
  type GoldFoxSocketName,
  type PlayClipOptions,
  type RigBudgetStats,
  type SurfaceFeedbackState
} from './GoldFoxRig.ts';
import assetSpec from './asset.json' with { type: 'json' };
import manifest from './manifest.json' with { type: 'json' };

export { assetSpec, manifest };
