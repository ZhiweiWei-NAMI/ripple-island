import type { IslandId } from "../islands/contract.ts";
import type { V2 } from "./contract.ts";
export const OUTER = [
  "morning-moss",
  "moon-shell",
  "purple-bell",
  "red-maple",
  "wind-lantern",
] as const;
export type OuterId = (typeof OUTER)[number];
export const SKILLS = ["wind", "tide", "break", "ember", "glide"] as const;
export type SkillId = (typeof SKILLS)[number];
export const NAMES: Record<IslandId, string> = {
  "morning-moss": "晨苔岛",
  "moon-shell": "月贝岛",
  "purple-bell": "紫钟岛",
  "red-maple": "赤枫岛",
  "wind-lantern": "风灯岛",
  "lighthouse-center": "中心灯塔",
};
export const BOSS_NAMES = [
  "苔跳王·大团子",
  "潮壳王·拍浪蟹",
  "紫钟守卫·大音钟",
  "双招守卫·枫叶双灵",
  "风灯守卫·巡海灯灵",
] as const;
export const SKILL_NAMES = [
  "回风斩",
  "潮盾",
  "破壳重击",
  "余烬回响",
  "滑翔",
] as const;
export const RESOURCES = [
  "晨苔露珠",
  "月贝母",
  "紫音晶",
  "赤枫琥珀",
  "风灯砂",
] as const;
export const TRADES = [
  "半干的青蛙泳圈",
  "走音的小海螺",
  "紫钟蜂糖罐",
  "踩扁的砖红纸风车",
  "海风午睡眼罩",
  "晴雨草挂坠·真",
] as const;
export const ITEMS = {
  weapon: [
    "木桨短刃",
    "潮汐折刃",
    "贝母轻锋",
    "紫钟音刃",
    "赤枫炽刃",
    "风灯流刃",
  ],
  armor: [
    "草编斗篷",
    "苔纹披风",
    "月贝护肩",
    "共振石甲",
    "枫漆轻甲",
    "风铃羽衣",
  ],
  charm: [
    "四叶草纸签",
    "退潮贝铃",
    "小音叉挂坠",
    "温热枫糖扣",
    "顺风小纸鸢",
    "晴雨草挂坠·真",
  ],
  hat: ["苔跳怪伪装帽", "反戴大贝壳帽", "走音小钟帽", "枫叶茶杯帽"],
} as const;
export const CLOVER_FORAGE_BONUS = 0.6;
export const CHARM_EFFECTS = [
  `特产采集距离 +${CLOVER_FORAGE_BONUS} 米。`,
  "潮盾反弹时额外回 4 点体力。",
  "落地重击对敌额外造成 3 点伤害。",
  "佩戴时饮茶多回 6 点生命；永久觉醒后茶壶上限为 3。",
  "滑翔耗力从每秒 8.3 降至 7.3。",
  "陆地行走与停船时体力回得更快。",
] as const;
export type ItemSlot = keyof typeof ITEMS;
export type SiteKind =
  | "dock"
  | "boss"
  | "rest"
  | "resource"
  | "trade"
  | "puzzle"
  | "chest"
  | "updraft"
  | "lighthouse"
  | "postcard"
  | "ring"
  | "skirmish"
  | "sign";
export interface Site extends V2 {
  id: string;
  kind: SiteKind;
  label: string;
  reach: number;
  order?: number;
}
export interface IslandSpace {
  id: IslandId;
  title: string;
  center: V2;
  dock: { land: V2; water: V2; yaw: number };
  sites: readonly Site[];
  colliders?: readonly (V2 & { r: number; h: number })[];
}
export interface SeaShot extends V2 {
  /** Actual reflected ring ray to the hanging clapper, including its vertical component. */
  resonator?: V2 & { y: number };
  vy?: number;
  /** Locked return target entity ID when reflected by Tide Shield. */
  targetId?: string;
  /** Player-side gold-blue palette flag assigned when a bubble is parried by Tide Shield. */
  tint?: "gold-blue";
  id: number;
  kind: "bubble" | "wave" | "gust";
  vx: number;
  vz: number;
  y: number;
  radius: number;
  reflected: boolean;
  ttl: number;
  source: string;
}
export type CampaignCommand =
  | "tone"
  | "assist"
  | "equip"
  | "craft"
  | "awaken"
  | "hat"
  | "postcard"
  | "volume";
export interface Mooring {
  island: IslandId;
  anchor: V2;
  side: -1 | 1;
  length: number;
  tension: number;
}
export type BellParcelSide = "main" | "trade" | "field" | "secret";
export type BellParcelGuide =
  | { side: "auto" | "main" | "trade" }
  | { side: "field" | "secret"; island: IslandId };
export interface Journey {
  /** Active real berth line, never saved or used to snap an approaching hull. */
  mooring?: Mooring;
  encounter?: "field" | "boss" | null;
  transition?: { progress: number; kind: "board" | "land"; moonQuay?:true };
  island: IslandId;
  region: "land" | "sea" | "arena";
  travel: "foot" | "boat" | "glide";
  room: string;
  keys: OuterId[];
  clears: OuterId[];
  skills: SkillId[];
  /** Accepted ordinary cuts since the last learned wind release; absent only in older v2 diaries. */
  windBeat?: 0 | 1 | 2;
  /** Ordinary blade timing only when it differs from the Wind skill beat. Old saves share the two. */
  ordinaryBeat?: 0 | 1 | 2;
  flags: string[];
  gathered: string[];
  visited: IslandId[];
  /** Accepted conversations, not landfalls or transactions. Absent on earlier v2 diaries. */
  keeperTalk?: { fromStart: boolean; spokenTo: OuterId[] };
  tradeStep: number;
  /** A choice for the currently held third gift only; absent in pre-guide v2 diaries. */
  bellParcelGuide?: BellParcelGuide;
  gliding: boolean;
  ending: "unlit" | "lit" | "postcard";
  postcard: "moss" | "boat" | null;
  crystals: number;
  materials: Record<OuterId, number>;
  equipment: Record<ItemSlot, number>;
  owned: Record<ItemSlot, number[]>;
  awakened: boolean;
  teaMax: number;
  tone: "wind" | "tide";
  assist: boolean;
  blessing: number;
  ember: number;
  /** Elapsed physical ticks of the lit Maple fuse; absent before ignition or after the permanent opening. */
  mapleFuse?:number;
  puzzles: Partial<Record<OuterId, number>>;
  attempts: Partial<Record<OuterId, number>>;
  boat: V2 & { yaw: number; speed: number };
  glideAltitude: number;
  wind: { x: number; z: number };
  projectiles: SeaShot[];
  volume: number;
}
export const freshJourney = (): Journey => ({
  island: "morning-moss",
  region: "land",
  travel: "foot",
  room: "码头营地",
  keys: [],
  clears: [],
  skills: [],
  windBeat: 0,
  flags: [],
  gathered: [],
  visited: ["morning-moss"],
  keeperTalk: { fromStart: true, spokenTo: [] },
  tradeStep: 0,
  gliding: false,
  ending: "unlit",
  postcard: null,
  crystals: 3,
  materials: {
    "morning-moss": 0,
    "moon-shell": 0,
    "purple-bell": 0,
    "red-maple": 0,
    "wind-lantern": 0,
  },
  equipment: { weapon: 0, armor: 0, charm: 0, hat: -1 },
  owned: { weapon: [0], armor: [0], charm: [0], hat: [] },
  awakened: false,
  teaMax: 2,
  tone: "wind",
  assist: false,
  blessing: 0,
  ember: 0,
  puzzles: {},
  attempts: {},
  boat: { x: 0, z: 0, yaw: 0, speed: 0 },
  glideAltitude: 0,
  wind: { x: 0.29, z: -0.13 },
  projectiles: [],
  volume: 0.75,
});
export const outer = (v: unknown): v is OuterId => OUTER.includes(v as OuterId);
