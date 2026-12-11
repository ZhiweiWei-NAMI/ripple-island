export {
  ACTOR_ADAPTER_ABI,
  MOSS_ROLLER_CLIPS,
  MossRollerRig,
  createMossRollerActor,
  mossRollerActor,
  type AuthoredMossRollerActor,
  type MossRollerActorAdapter,
  type MossRollerClipName,
  type MossRollerFeedbackEvent,
  type MossRollerGameState,
  type MossRollerPawnState,
} from './MossRollerRig';
import mossRollerActor from './MossRollerRig';
import assetSpec from './asset.json';
import manifest from './manifest.json';

export { assetSpec, manifest };
export default mossRollerActor;
