export {
  ISLAND_IDS,
  RAIL_AND_SIGN_ANCHORS,
  RAIL_AND_SIGN_STATES,
  RAIL_AND_SIGN_THEMES,
  RAIL_AND_SIGN_VARIANTS,
  RailAndSignModule,
  WAYFINDING_SEMANTICS,
  WAYFINDING_SIGN_COLORS,
  buildRailAndSignGeometry,
  createGuardrailLineBatch,
  createRailAndSign,
  createRailAndSignMaterials,
  generateGuardrailPolylineSegments,
  type GuardrailLineBatch,
  type GuardrailLineBatchBudgetStats,
  type GuardrailLineBatchOptions,
  type GuardrailSegmentPlacement,
  type IslandId,
  type PointXZTuple,
  type RailAndSignAnchorName,
  type RailAndSignBudgetStats,
  type RailAndSignNavCollisionProxy,
  type RailAndSignObstacleBox,
  type RailAndSignOptions,
  type RailAndSignState,
  type RailAndSignThemePalette,
  type RailAndSignVariant,
  type RailSignBuildResult,
  type Vec3Tuple,
  type WayfindingSemantic,
} from './RailAndSignModule';

import assetSpec from './asset.json';
import manifest from './manifest.json';

export { assetSpec, manifest };
