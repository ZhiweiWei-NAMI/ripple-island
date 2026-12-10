export {
  ACTOR_ADAPTER_ABI,
  BUBBLE_CLAM_CLIPS,
  BubbleClamRig,
  bubbleClamActor,
  bubbleShellActor,
  createBubbleClamActor,
  createBubbleClamHatShellGeometry,
  type AuthoredBubbleClamActor,
  type BubbleClamActorAdapter,
  type BubbleClamClipName,
  type BubbleClamFeedbackEvent,
  type BubbleClamGameState,
  type BubbleClamPawnState,
} from './BubbleClamRig';
import bubbleShellActor from './BubbleClamRig';
import assetSpec from './asset.json';
import manifest from './manifest.json';

export { assetSpec, manifest };
export default bubbleShellActor;
