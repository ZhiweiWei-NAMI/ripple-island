import assetJson from './asset.json';
import manifestJson from './manifest.json';

export {
  DEFAULT_WIND_SEAL_CONFIG,
  WIND_SEAL_BONES,
  WIND_SEAL_SOCKETS,
  WindSealMesh,
  createWindSealMesh,
  type DeepPartial,
  type SurfaceFeedbackState,
  type WindSealBoneName,
  type WindSealConfig,
  type WindSealDimensions,
  type WindSealPalette,
  type WindSealSocketName,
} from './WindSealMesh';

export const WIND_SEAL_ASSET = assetJson;
export const WIND_SEAL_MANIFEST = manifestJson;
