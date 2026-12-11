export {
  CoreUmbrellaRig,
  DEFAULT_CORE_UMBRELLA_CONFIG,
  UMBRELLA_STAGES,
  createCoreUmbrellaRig,
  type CoreUmbrellaConfig,
  type CoreUmbrellaPalette,
  type DeepPartial,
  type SurfaceFeedbackState,
  type UmbrellaBoneName,
  type UmbrellaClipName,
  type UmbrellaPosture,
  type UmbrellaSocketName,
  type UmbrellaStage,
  type UmbrellaStageSpec,
} from './CoreUmbrellaRig';
import assetMeta from './asset.json';
import manifestMeta from './manifest.json';

export const CORE_UMBRELLA_ASSET = assetMeta;
export const CORE_UMBRELLA_MANIFEST = manifestMeta;
