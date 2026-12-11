import type { VoyageEdge } from './voyage-surfaces';
import type { NpcSyllableHint, PackMenuVoice, QuestDoneSound, UiSfxOptions, UiTactileVoice } from '../fx/audio';
import type { KeeperSpeech } from '../game/npc-dialogue';
import type { Diary } from "../game/simulation";
import type { HUD } from "../game/ui-store";
import type { GameState } from "../game/contract";
import type {
  CampaignCommand,
  ItemSlot,
  Journey,
} from "../game/campaign-types";
import type { InputPort } from "./pointers";
export type ChargePresentation = { heldTicks:number; readyTicks:number; ready:boolean };
export interface PresentationMachine {
  game: {
    state: GameState;
    readonly bossShellLayers?: number | null;
    readonly chargeStatus?: ChargePresentation | null;
    diary(): Diary;
    command?(
      op: CampaignCommand,
      id?: string | number,
      slot?: ItemSlot,
    ): boolean;
    setQuality(v: "high" | "low"): unknown;
    setMuted(v: boolean): unknown;
    pause(v: boolean): unknown;
    dismissTrailNotice?(): void;
    cancelContactIntents?(): void;
    cancelAttackContactIntent?(): void;
    muted: boolean;
    quality: "high" | "low";
    tea: number;
    message?: string;
    messageUntil?: number;
  };
  keys: InputPort;
  audio: { unlock(): unknown; setMuted(v: boolean): unknown; playUiSfx?(k:UiTactileVoice,options?:UiSfxOptions):boolean; playNpcSyllable?(hint?:string|NpcSyllableHint,options?:Readonly<{tick?:number;pan?:number;now?:number}>):boolean; playPackMenu(k:PackMenuVoice,tick:number):void; playUiDeny(s:GameState):void; playVoyagePaper(edge:VoyageEdge,live:GameState):void; playQuestDone(receipt:QuestDoneSound,live:GameState):void; playQuestPing(s:GameState,kind:"on"|"off"|"route"):void; playNpcInk(s:GameState,line:KeeperSpeech,visible:number):void };
  start(): unknown;
  pause(): unknown;
  store(): Promise<unknown>;
  restore(d: Diary): Promise<unknown>;
}
export type PresentationHUD = HUD;
export const tuneName = (t: Journey["tone"]) =>
  t === "wind" ? "疾风调" : "沉潮调";
