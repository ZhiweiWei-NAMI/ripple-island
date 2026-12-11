import type { ItemSlot, Journey } from "./campaign-types.ts";
import type { IslandId } from "../islands/contract.ts";
// XZ floor; Three.js +Y up, metres. Model faces +Z. World yaw = atan2(dx,dz).
export interface V2 {
  x: number;
  z: number;
}
export type WorldMode = "approach" | "arena";
export type HeroPhase =
  | "idle"
  | "charge"
  | "rest"
  | "walk"
  | "attack"
  | "dodge"
  | "guard"
  | "hurt"
  | "dead";
export type FoePhase =
  | "idle"
  | "walk"
  | "windup"
  | "active"
  | "recover"
  | "hurt"
  | "dead";
export type Ability = "slam" | "sweep";
export type Outcome =
  | "drink"
  | "tea-empty"
  | "equip-change"
  | "swing"
  | "hit"
  | "whiff"
  | "parry"
  | "block"
  | "hurt"
  | "interrupt"
  | "fox-lament"
  | "slam"
  | "land"
  | "dodge"
  | "dodge-denied"
  | "enter"
  | "retreat"
  | "clear"
  | "claim"
  | "heavy-start"
  | "heavy-impact"
  | "wind-release"
  | "reflect-contact"
  | "wind-start"
  | "wind-contact"
  | "tide-parry"
  | "reflect"
  | "break"
  | "ember-mark"
  | "ember-start"
  | "ember-contact"
  | "glide-start"
  | "glide-end"
  | "updraft"
  | "pickup"
  | "moon-sluice"
  | "chest-rope"
  | "sail"
  | "landfall"
  | "cover-crash"
  | "blade-cover"
  | "bell-ring"
  | "chime-strike"
  | "chime-recall"
  | "npc-talk"
  | "ending";
/** Stable intent of the one ordinary attack. Shared active blade geometry is separate. */
export type NormalCutStyle = "flat" | "rising" | "cleave";
/** Per actual enemy, local to one encounter. No journey record owns armor. */
export type FoeArmor = {
  readonly material: "crab-shell" | "bell-skirt" | "wind-shield";
  readonly max: 1 | 2;
  layers: 0 | 1 | 2;
};
/** An actual, target-specific plate lost on a committed, unobstructed heavy. */
export type ArmorBreakReceipt = Readonly<{
  material: FoeArmor["material"];
  before: 1 | 2;
  after: 0 | 1;
  actionId: number;
  impactEventId: number;
  cause: "heavy";
}>;
export interface Pawn extends V2 {
  foeArmor?: FoeArmor;
  /** Set only for the currently committed ordinary attack (never held heavy). */
  normalCut?:NormalCutStyle;
  /** Small lifted grip (metres) for a committed foot-cut facing real suspended bronze; never adds reach. */
  chimeLift?:number;
  /** Locked ordinary-swing elevation (degrees) only in the two-foe Morning practice. */ cutPitch?: number;
  /** Native shell practice only: locked middle pitch of a flat cut at a close, low target. */
  flatShellPitch?:number;
  drinkTick?: number;
  id?: string;
  look?: string;
  locomotion?: "ground" | "helm" | "glide";
  y: number;
  yaw: number;
  vx: number;
  vz: number;
  speed: number;
  phase: HeroPhase | FoePhase;
  phaseT: number;
  phaseDuration: number;
  progress: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  variant: number;
  actionId: number;
  hitFlash: number;
  poseHold: number;
  grounded: boolean;
  attackYaw: number;
}
export interface RollLane {
  from: V2;
  to: V2;
  actor: V2;
  halfWidth: number;
  /** Predicted front of a named physical cover, not an impact event. */
  near?: V2 & { id: string; nx: number; nz: number };
}
export interface CombatCue {
  /** Original centered capsule sweeps the visible centerline, not a sector. */
  lane?: RollLane;
  /** Inclusive damaging/contact ticks on the actor active phase; projectile paths are then rendered live. */
  activeFirst?: number;
  activeLast?: number;
  sweepDirection?: 1 | -1;
  kind: Ability;
  origin: V2;
  target: V2;
  yaw: number;
  radius: number;
  distance: number;
  halfAngle: number;
  progress: number;
}
/** Signed, actual HP transaction. Do not infer an amount from move strength or a shared HUD total. */
export type HealthReceipt = { before:number; after:number; owner:string };
/** The third spark is real but is consumed in its commit tick; no save ever stores three. */
export type EmberMark = Readonly<{count:1|2|3; via:"ordinary"|"brazier"; targetId?:string}>;
export interface Feedback {
  /** Pre-catch world Y, only on the exhausted sea → skiff receipt; never saved. */
  skiffCatchFromY?:number;
  /** Foot at a real closed-fold heavy commit, not the aim, current foot or persisted progress. */
  foldWallRelease?: Readonly<{foot:Readonly<V2>;actionId:number;impactAt:number}>;
  /** Only an authored qualifying contact/discharge can provide this ledger. */
  emberMark?:EmberMark;
  health?:HealthReceipt;
  /** Destination, departure and visit status of a real landing, never a diary restore. */
  landfall?: Readonly<{ from:IslandId; to:IslandId; via:"boat"|"glide"; firstVisit:boolean }>;
  /** Only a real, distinct worn item changed; not a selection, craft, or no-op. */
  equipment?: { slot: ItemSlot; before: number; after: number };
  /** Only the ordinary steel stroke owns these. Heavy, wind, ember and parry damage are not ordinary replay. */
  bladeActionId?:number;
  bladeContactAge?:number;
  /** Actual visible triangle on the raised Wind practice guard's intact front shield; never a body hit. */
  windShieldFace?:number;
  echoWaveId?:number;
  /** Identity of the same physical Crab King bubble at true Tide turnaround and boss contact; presentation only. */
  crabBubbleReturnId?:number;
  bellSkirtFace?:number;
  /** Positive ordinary damage from the pre-contact 22-base recovery/stagger branch. */
  cutOpening?:"recover"|"hurt";
  /** Color treatment only, earned by a real ordinary contact on the trial crab. */
  moonShellCut?:"guarded"|"exposed";
  /** Ordinary style receipt; also labels its optional wind follow-up. */
  normalCut?:NormalCutStyle;
  /** Origin attribution for skill follow-ups only; not an ordinary damage ID. */
  originCutActionId?:number;
  /** Wind release wake in logical ticks. Damage is still on the release tick only. */
  windVisualTicks?:number;
  bladeHilt?:V2&{y:number};
  /** Real intact arena obstacles at the committed player cast; retained by its short-lived ink. */ skillCoverMask?:number;
  /** Actual health removed by a confirmed blade contact. Never emitted on a shield, cover or miss. */ fieldCutDamage?:number;
  chimeResult?: "progress" | "reset" | "complete" | "free";
  radius?: number;
  distance?: number;
  halfAngle?: number;
  sourceId?: string;
  targetId?: string;
  /** Only enemy armor. Legacy terrain events may still have kind "break". */
  armorBreak?: ArmorBreakReceipt;
  id: number;
  tick: number;
  epoch: number;
  kind: Outcome;
  source: "hero" | "boss" | "world";
  target: "hero" | "boss" | "world" | null;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  variant: number;
}
/** One physically committed Great Bell phrase. World XZ/+Y metres, radians, fixed 60 Hz.
 * Published only in the Purple main arena. No enemy strike exists during windup.
 * Windup forecasts the original band; only the four live sonic packets can strike.
 * When open/stunned the whole body is reachable; otherwise only clapper contact is open. */
export interface BellMeasure {
  phase: "windup" | "wave" | "open" | "stunned";
  age: number;
  duration: number;
  strikeId: number;
  side: 1 | -1;
  origin: V2;
  yaw: number;
  quietYaw: number;
  quietHalf: number;
  innerRadius: number;
  outerRadius: number;
  radius: number;
  halfWidth: number;
  clapper: V2 & { y: number };
  weakRadius: number;
  sonic?: Array<V2 & { yaw: number; alive: boolean }>;
}
export interface ChargeAim extends V2 {
  /** Actual ground top in world metres, no decorative bias. */ y: number;
  yaw: number;
  radius: number;
}
export interface GameState {
  /** Temporary standing side of the Moon fishing stone; not a diary field. */
  fishingApproach?: import('../islands/moon-shell/fishingStone.ts').FishingApproach;
  /** One fixed-tick rest transaction. Only its ordinary vitals are serialized. */
  windRest?: {epoch:number;actionId:number;seatedTick?:number};
  /** Red Maple warm-spring paper-lantern brazier rest transaction; transient runtime state. */
  mapleRest?: {epoch:number;actionId:number;startedTick:number;seatedTick?:number};
  /** Held fast helm or exhausted hold. No save field; easing to ordinary trim releases it. */
  skiffTrim?: "pull" | "spent";
  /** Voluntary approach to the original hull. Transient; mid-approach diaries use the anchored hull. */
  deckReturn?: V2 & {tick:number; y:number; yaw:number};
  /** Optional repeat of the Moon boss, not a new journey encounter or save flag. */
  moonRematch?: true;
  /** Arena-only live recovery clock from the final real plate; never in a Diary. */
  moonCrackedUntil?:number;
  /** Only exists while a controllable, grounded heavy is charged. The exact center and
   * radius are reused at release; never itself an event or damaging shape. */
  chargeAim?: ChargeAim | null;
  bell?: BellMeasure | null;
  /** Local to this arena occurrence. Openings are not persistent story rewards. */
  openedCovers?: string[];
  journey?: Journey;
  adds?: Pawn[];
  addCues?: CombatCue[];
  tick: number;
  elapsed: number;
  epoch: number;
  mode: WorldMode;
  playing: boolean;
  paused: boolean;
  hero: Pawn;
  boss: Pawn | null;
  bossMove: Ability | null;
  cue: CombatCue | null;
  events: Feedback[];
  context: null | {
    /** Ephemeral fold of a physical trail notice, never serialized into the diary. */
    paper?: "ready" | "auto" | "open" | "dismissed";
    y?: number;
    id: string;
    label: string;
    detail: string;
    x: number;
    z: number;
  };
  claimed: boolean;
  defeated: boolean;
  attempts: number;
}
export interface Runtime {
  readonly state: GameState;
  readonly quality: "high" | "low";
}
export type SceneProps = { runtime: Runtime };
export const WORLD = {
  approach: {
    spawn: { x: -5.2, z: 1.65 },
    path: [
      [-7.8, 0.8],
      [-5.2, 1.65],
      [-2.5, 1.15],
      [0.15, 1.05],
      [3.1, 1.65],
      [6.2, 1.25],
    ] as readonly (readonly [number, number])[],
    pathRadius: 1.53,
    spur: [
      [-2.5, 1.15],
      [-1.92, -0.15],
      [-1.55, -1.15],
      [-1.65, -2.22],
    ] as readonly (readonly [number, number])[],
    spurRadius: 1.03,
    gate: { x: -1.65, z: -2.22 },
    sign: { x: -2.3, z: -0.32 },
    lookout: { x: 6.28, z: 0.16 },
  },
  arena: {
    outline: [
      [-9.1, -1.9],
      [-7.65, -4.55],
      [-4.5, -6.05],
      [-1.05, -5.75],
      [1.55, -6.45],
      [5.35, -5.75],
      [8.22, -3.7],
      [8.48, -0.7],
      [8.08, 2.55],
      [6.72, 4.75],
      [3.65, 5.65],
      [0.65, 5.32],
      [-2.2, 5.75],
      [-5.25, 4.7],
      [-7.5, 3.1],
      [-9.1, 1.5],
    ] as readonly (readonly [number, number])[],
    spawn: { x: -5.5, z: -0.15 },
    boss: { x: 3.25, z: -0.1 },
    exit: { x: -8.25, z: -0.05 },
    reward: { x: 4.38, z: 1.88 },
    covers: [
      { id: "slate-north", x: -1.24, z: -2.5, r: 0.64, h: 1.12 },
      { id: "stump-south", x: 1.43, z: 2.74, r: 0.71, h: 1.03 },
    ] as const,
    shallows: { x: -2.05, z: 2.95, rx: 2.3, rz: 1.08 },
  },
  metrics: {
    heroRadius: 0.32,
    bossRadius: 0.86,
    heroHeight: 1.55,
    bossHeight: 2.88,
  },
} as const;
export const FIELD = {
  steps: [
    { x: -1.64, z: -1.64, h: 0.105, hw: 0.74, hz: 0.3 },
    { x: -1.64, z: -2.14, h: 0.205, hw: 0.73, hz: 0.27 },
  ],
  sugar: { x: 1.9, z: 1.54, h: 0.12, hw: 1.06, hz: 0.66 },
  wind: { x: -0.2, z: 1.1, r: 0.88, vx: 0.25, vz: -0.54 },
  updraft: { x: 4.69, z: 1.41, r: 0.82 },
  arenaSafeX: -7.17,
} as const;
export const RULE = {
  hz: 60,
  heroAttack: 24,
  activeStart: 6,
  activeEnd: 11,
  dodge: 20,
  cutInputTail: 6,
  rollInputTail: 5,
  iframeFirst: 0,
  iframeLast: 12,
  parry: 9,
  slamTell: 46,
  slamActive: 26,
  slamImpact: 18,
  slamRecover: 57,
  sweepTell: 36,
  sweepActive: 18,
  sweepFirst: 4,
  sweepLast: 12,
  sweepRecover: 40,
  stun: 50,
  slamRadius: 1.68,
  sweepReach: 2.45,
  sweepHalf: 1.03,
} as const;

export function heroDodgeInvulnerable(
  h: Pick<Pawn, "phase" | "phaseT" | "hp">,
): boolean {
  return (
    h.hp > 0 &&
    h.phase === "dodge" &&
    h.phaseT >= RULE.iframeFirst &&
    h.phaseT <= RULE.iframeLast
  );
}
