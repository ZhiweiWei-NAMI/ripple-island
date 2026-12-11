import assetJson from './asset.json';
import manifestJson from './manifest.json';

export {
  DEFAULT_MAPLE_SEAL_CONFIG,
  MAPLE_SEAL_BONES,
  MAPLE_SEAL_SOCKETS,
  MapleSealMesh,
  createMapleSealMesh,
  type DeepPartial,
  type MapleSealBoneName,
  type MapleSealConfig,
  type MapleSealDimensions,
  type MapleSealPalette,
  type MapleSealSocketName,
  type SurfaceFeedbackState,
} from './MapleSealMesh';

export const MAPLE_SEAL_ASSET = assetJson;
export const MAPLE_SEAL_MANIFEST = manifestJson;
