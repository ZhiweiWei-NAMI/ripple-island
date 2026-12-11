import {MOON_WADE_NOTE,moonWadeSpeed,trackMoonWade} from './moon-wade.ts';
import {activeWindRest} from "./wind-rest.ts";
import {WIND_REST} from "../islands/world-data/wind-rest.ts";
import {activeMapleRest,mapleSpringStepTarget} from "./maple-spring-rest.ts";
import {MAPLE_SPRING_REST} from "../islands/world-data/maple-spring-rest.ts";
import {
  LOOKOUT_REST,
  MIST_REST,
  benchBlocks,
  benchStepTarget,
  hasNearbyAggroFoe,
  resolveStandupYaw,
  type RoadBenchSpec,
} from "../islands/world-data/mist-rest.ts";
import {vaneAge,seatVane} from './wind-vane.ts';
import {fishingBeat,fishingMark,gatherTick} from '../islands/moon-shell/fishingStone.ts';
import { observeGroundSprint, SPRINT_CONTACT_SPEED } from "./sprint-observation.ts";
import { safeGroundFlinch } from "./ground-flinch.ts";
import { SLAM_STEP_LIMIT, slamFlinchPoint } from "./slam-flinch.ts";
import { stampHealth } from './health-receipt.ts';
import { heroTouchesSweepFootprint } from "./sweep-footprint.ts";
import {preMoveSkin,recordStoryDecision,rememberStoryCover} from './story-surfaces.ts';
import {advanceFixedFieldCast} from '../actors/fieldContactCast.ts';
import {postPoseOrdinary} from './practice-surfaces.ts';
import {lowShellCandidate} from './practice-shells.ts';
import {closePurplePitch,releaseFieldCast} from '../actors/fieldContactCast.ts';
import {isMossPractice,startMossCut,fieldBlade} from "./moss-field-cut.ts";
import { ordinaryContacts } from "./ordinary-cut.ts";
import { ORDINARY_CUT,ordinarySteel,steelPoint,closeShellPitch } from "./ordinary-geometry.ts";
import { MIN_STAMINA } from "./stamina.ts";
import { dodgePhaseReady,recoveryInputLife } from "./action-buffer.ts";
import { nextOrdinaryStep,normalCutStyle,type NormalCutStep } from "./ordinary-rhythm.ts";
import { savedJourney } from "./campaign-save.ts";
import type { CampaignCommand, Journey, ItemSlot } from "./campaign-types.ts";
import { World as ECS } from "miniplex";
import {
  WORLD,
  FIELD,
  RULE,
  type GameState,
  type Runtime,
  type Pawn,
  type Feedback,
  type V2,
  type Outcome,
  type HeroPhase,
  type FoePhase,
  type WorldMode,
  type CombatCue,
} from "./contract.ts";
import {
  Surface,
  clamp,
  len,
  unit,
  wet,
  isSugar,
  floorLegal,
  surfaceHeight,
} from "./physics.ts";
export const DT = 1 / 60;
// Learned Tide upkeep, separate from the existing cost of an actual block.
const TIDE_HOLD_PER_TICK = 0.12;
export type Cmd = "attack" | "dodge" | "guard" | "interact" | "tea" | "pause";
export interface Frame {
  x: number;
  z: number;
  run: boolean;
  heldAttack: boolean;
  heldGuard: boolean;
  heldDodge?: boolean;
  rollInPlace?: boolean;
  edges: ReadonlySet<Cmd>;
}
export const blank = (): Frame => ({
  x: 0,
  z: 0,
  run: false,
  heldAttack: false,
  heldGuard: false,
  edges: new Set(),
});
type Entity = {
  pawn?: Pawn;
  role?: "hero" | "boss";
  heat?: number;
  feedback?: Feedback;
};
export interface Diary {
  version: 1 | 2;
  island: "training-cove" | "archipelago";
  journey?: Journey;
  /** Top-level writer stamp: old clients clone journey fields but reconstruct this envelope. */
  keeperLogVersion?: 1;
  hero: { x: number; z: number; hp: number; stamina: number };
  tea: number;
  claimed: boolean;
  defeated: boolean;
  attempts: number;
  quality: "low" | "high";
  muted: boolean;
  lookout: boolean;
}
export function validDiary(v: unknown): v is Diary {
  if (!v || typeof v !== "object") return false;
  const d = v as Diary;
  return (
    ((d.version === 1 && d.island === "training-cove") ||
      (d.version === 2 &&
        d.island === "archipelago" &&
        savedJourney(d.journey) &&
        (d.keeperLogVersion === undefined || (d.keeperLogVersion === 1 && d.journey.keeperTalk !== undefined)))) &&
    d.hero != null &&
    Number.isFinite(d.hero.x) &&
    Number.isFinite(d.hero.z) &&
    (d.version === 2
      ? Math.abs(d.hero.x) < 10000 && Math.abs(d.hero.z) < 10000
      : floorLegal("approach", d.hero, 0.3) || benchBlocks(LOOKOUT_REST, d.hero, 0.34)) &&
    Number.isFinite(d.hero.hp) &&
    d.hero.hp >= 1 &&
    d.hero.hp <= 100 &&
    Number.isFinite(d.hero.stamina) &&
    d.hero.stamina >= 0 &&
    d.hero.stamina <= 100 &&
    Number.isInteger(d.tea) &&
    d.tea >= 0 &&
    d.tea <= (d.version === 2 ? d.journey!.teaMax : 2) &&
    typeof d.claimed === "boolean" &&
    typeof d.defeated === "boolean" &&
    (!d.claimed || d.defeated) &&
    Number.isInteger(d.attempts) &&
    d.attempts >= 0 &&
    d.attempts <= 999999 &&
    ["high", "low"].includes(d.quality) &&
    typeof d.muted === "boolean" &&
    typeof d.lookout === "boolean"
  );
}
export function pawn(p: V2, hp: number, yaw: number): Pawn {
  return {
    ...p,
    y: 0,
    yaw,
    vx: 0,
    vz: 0,
    speed: 0,
    drinkTick: -10000,
    phase: "idle",
    phaseT: 0,
    phaseDuration: 1,
    progress: 0,
    hp,
    maxHp: hp,
    stamina: 100,
    maxStamina: 100,
    variant: 0,
    actionId: 0,
    hitFlash: 0,
    poseHold: 0,
    grounded: true,
    attackYaw: yaw,
  };
}
export function phase(
  a: Pawn,
  s: HeroPhase | FoePhase,
  d: number,
  variant = a.variant,
) {
  a.phase = s;
  a.phaseT = 0;
  a.phaseDuration = d;
  a.progress = 0;
  a.variant = variant;
  if(a.normalCut!==undefined)a.normalCut=undefined;
  if(a.chimeLift!==undefined)a.chimeLift=undefined;
  a.actionId++;
}
const dir = (yaw: number) => ({ x: Math.sin(yaw), z: Math.cos(yaw) }),
  ang = (a: V2, b: V2) => Math.atan2(b.x - a.x, b.z - a.z),
  delta = (a: number, b: number) =>
    Math.atan2(Math.sin(a - b), Math.cos(a - b)),
  approach = (a: number, b: number, max: number) => a + clamp(b - a, -max, max);
const approachYaw = (a: number, b: number, n: number) =>
  a + clamp(delta(b, a), -n, n);
const once = (v: ReadonlySet<Cmd>, i: Cmd) => v.has(i);
const bodyGap = WORLD.metrics.heroRadius + WORLD.metrics.bossRadius + 0.035;
// Dynamic pawns are not stairs. The grounded footprint constraint is swept before each
// Rapier move, including the opponent's predicted descending footprint.
function clearDisc(from: V2, dx: number, dz: number, center: V2, fallback: V2, gap=bodyGap) {
  const x = from.x + dx - center.x,
    z = from.z + dz - center.z,
    l = Math.hypot(x, z);
  if (l >= gap) return { x: dx, z: dz };
  const n = l > 0.0001 ? { x: x / l, z: z / l } : fallback;
  return {
    x: center.x + n.x * gap - from.x,
    z: center.z + n.z * gap - from.z,
  };
}

export class MossGame implements Runtime {
  readonly state: GameState;
  quality: "low" | "high";
  muted = false;
  readonly ecs = new ECS<Entity>();
  private entities = this.ecs.with("pawn", "role");
  private heat = this.ecs.with("feedback", "heat");
  protected body: Surface;
  private heroEnt: Entity;
  protected bossEnt: Entity | null = null;
  protected restSeat: V2 | null = null;
  protected restStandupLock: { bench: RoadBenchSpec; yaw: number; ticks: number } | null = null;
  tea = 2;
  private dryKettleEpoch = -1;
  private dryKettleTick = -Infinity;
  lookout = false;
  message = "";
  messageUntil = 0;
  uiVersion = 0;
  saveRevision = 1;
  protected safe: V2 = { ...WORLD.approach.spawn };
  protected ret: V2 = { ...WORLD.approach.spawn };
  protected next = 0;
  protected wait = 48;
  protected aiTurn = 0;
  protected strike = 0;
  protected guardCool = 0;
  protected regen = 0;
  protected vfall = 0;
  private cutAction = -1;
  private cutWorld=false;
  private cutConfirmed=false;
  private localCutStep:NormalCutStep=0;
  private cutSeen=new Set<Pawn>();
  private cutCovers=new Set<string>();
  private cutPush=new WeakMap<Pawn,V2&{start:number;flight?:{action:number;frames:number};mode?:"free"|"planted"|"bell-hull";bellId?:number;offset?:V2}>();
  private bz = 0;
  private groundedTicks = 0;
  private hy = 0;
  protected hxz = { x: 0, z: 0 };
  private slammed = false;
  protected bossHit = false;
  protected poise = 0;
  private poiseOn = new WeakMap<Pawn, { id: number; count: number }>();
  protected harmTick = -999;
  private dashV: V2 = { x: 1, z: 0 };
  protected jump: { from: V2; to: V2 } | null = null;
  protected edgeAT = 0;
  protected edgeDO = 0;
  private zWind = 0;
  constructor(quality: "low" | "high" = "high") {
    this.quality = quality;
    const hero = pawn(this.safe, 100, Math.PI / 2);
    this.heroEnt = { pawn: hero, role: "hero" };
    this.ecs.add(this.heroEnt);
    this.body = new Surface("approach", hero);
    this.state = {
      tick: 0,
      elapsed: 0,
      epoch: 1,
      mode: "approach",
      playing: false,
      paused: false,
      hero,
      boss: null,
      bossMove: null,
      cue: null,
      events: [],
      context: null,
      claimed: false,
      defeated: false,
      attempts: 0,
    };
    this.syncCtx();
  }
  get physics() {
    return {
      engine: "Rapier3D WASM",
      driver: "KinematicCharacterController",
      steps: this.body.steps,
      grounded: this.body.grounded,
      contacts: this.body.contacts,
      friction: this.body.lastFriction,
      entities: this.ecs.size,
      parryTicks: RULE.parry,
      iframeTicks: [RULE.iframeFirst, RULE.iframeLast],
    };
  }
  protected activeRoadBench(): RoadBenchSpec | null {
    const s = this.state, j = s.journey;
    if (s.mode !== "approach") return null;
    if (!j) return LOOKOUT_REST;
    if (j.region === "land" && j.travel === "foot" && j.island === "morning-moss") return MIST_REST;
    return null;
  }
  protected standUpFromBench(moveDir: V2 | null) {
    const s = this.state, h = s.hero;
    const bench = this.activeRoadBench();
    if (!bench) {
      phase(h, "idle", 1);
      return;
    }
    const yaw = resolveStandupYaw(bench, moveDir);
    const snapped = this.body.placeHero(bench.frontPad);
    h.x = snapped.x;
    h.y = snapped.y;
    h.z = snapped.z;
    h.vx = 0;
    h.vz = 0;
    h.speed = 0;
    h.grounded = true;
    h.yaw = yaw;
    h.attackYaw = yaw;
    this.hxz = { x: 0, z: 0 };
    this.edgeAT = 0;
    this.edgeDO = 0;
    this.restSeat = null;
    this.restStandupLock = { bench, yaw, ticks: 10 };
    phase(h, "idle", 1);
  }
  protected say(m: string, seconds = 2.9) {
    this.message = m;
    this.messageUntil = this.state.tick + seconds * 60;
    this.uiVersion++;
  }
  start() {
    this.state.playing = true;
    this.state.paused = false;
    this.uiVersion++;
  }
  pause(v = !this.state.paused) {
    if (!this.state.playing) return;
    this.state.paused = v;
    this.edgeAT = this.edgeDO = 0;
    this.uiVersion++;
  }
  setQuality(q: "low" | "high") {
    this.quality = q;
    this.saveRevision++;
    this.uiVersion++;
  }
  setMuted(v: boolean) {
    this.muted = v;
    this.saveRevision++;
    this.uiVersion++;
  }
  protected emit(
    kind: Outcome,
    source: Feedback["source"],
    target: Feedback["target"],
    p: V2,
    y: number,
    n: V2 = { x: 0, z: 1 },
    variant = 0,
  ) {
    const s = this.state;
    const e: Feedback = {
      id: ++this.next,
      tick: s.tick,
      epoch: s.epoch,
      kind,
      source,
      target,
      x: p.x,
      y,
      z: p.z,
      nx: n.x,
      nz: n.z,
      variant,
    };
    s.events.push(e);
    if (s.events.length > 96) s.events.shift();
    this.ecs.add({ feedback: e, heat: 64 });
    this.uiVersion++;
    return e;
  }
  protected activeArenaCovers() {
    const ids = this.state.openedCovers;
    return ids?.length
      ? WORLD.arena.covers.filter((o) => !ids.includes(o.id))
      : WORLD.arena.covers;
  }
  protected makeSurface(mode: WorldMode, at: V2, foe: Pawn | null) {
    return new Surface(mode, at, foe);
  }
  command(
    _name: CampaignCommand,
    _value?: string | number,
    _slot?: ItemSlot,
  ): boolean {
    return false;
  }
  protected clearLayer(mode: WorldMode, at: V2) {
    const s = this.state;
    delete s.windRest;
    delete s.mapleRest;
    this.restStandupLock = null;
    this.restSeat = null;
    this.body.dispose();
    s.epoch++;
    // A timed notice belongs to the world that issued it, not the next diary or layer.
    this.message = "";
    this.messageUntil = 0;
    this.cutAction=-1;
    this.cutConfirmed=false;this.localCutStep=0;
    this.cutSeen.clear();this.cutCovers.clear();this.cutPush=new WeakMap();
    s.events = [];
    s.cue = null;
    s.chargeAim = null;
    s.bell = null;
    s.openedCovers = [];
    s.bossMove = null;
    this.jump = null;
    this.slammed = false;
    this.bossHit = false;
    this.poise = 0;
    this.edgeAT = this.edgeDO = 0;
    this.hxz = { x: 0, z: 0 };
    this.vfall = 0;
    this.zWind = 0;
    this.harmTick = s.tick - 250;
    this.guardCool = 0;
    this.groundedTicks = 0;
    this.wait = 46;
    this.aiTurn = 0;
    const old = s.hero;
    const h = pawn(at, 100, mode === "arena" ? Math.PI / 2 : old.yaw);
    h.hp = old.hp;
    h.stamina = old.stamina;
    Object.assign(old, h);
    this.ecs.remove(this.heroEnt);
    this.heroEnt = { pawn: old, role: "hero" };
    this.ecs.add(this.heroEnt);
    if (this.bossEnt) this.ecs.remove(this.bossEnt);
    this.bossEnt = null;
    for (const e of [...this.heat]) this.ecs.remove(e);
    s.mode = mode;
    s.boss =
      mode === "arena" && !s.defeated
        ? pawn(WORLD.arena.boss, 138, -Math.PI / 2)
        : null;
    if (s.boss) {
      this.bossEnt = { pawn: s.boss, role: "boss" };
      this.ecs.add(this.bossEnt);
    }
    this.body = this.makeSurface(mode, at, s.boss);
    this.uiVersion++;
    this.syncCtx();
  }
  protected enter() {
    const s = this.state;
    this.ret = floorLegal("approach", s.hero)
      ? { x: s.hero.x, z: s.hero.z }
      : { ...this.safe };
    s.attempts++;
    this.clearLayer("arena", WORLD.arena.spawn);
    this.emit("enter", "world", "hero", s.hero, 0);
    this.say("潮石试场 · 两盏石灯之间，可原路撤离。");
    this.saveRevision++;
  }
  protected exit(defeat = false) {
    const s = this.state,
      was = { ...this.ret };
    if (defeat) s.hero.hp = 1;
    this.clearLayer("approach", was);
    this.safe = was;
    this.emit("retreat", "world", "hero", was, 0);
    this.say(
      defeat
        ? "你退回了路牌旁。歇脚或喝茶，再决定要不要回去。"
        : "潮音渐远。你回到了刚才的岔路。",
    );
    this.saveRevision++;
  }
  diary(): Diary {
    const s = this.state,
      h = s.hero;
    const p =
      s.mode === "arena"
        ? this.ret
        : h.phase === "rest"
          ? LOOKOUT_REST.frontPad
          : floorLegal("approach", h)
            ? h
            : this.safe;
    return {
      version: 1,
      island: "training-cove",
      hero: {
        x: p.x,
        z: p.z,
        hp: clamp(h.hp, 1, 100),
        stamina: clamp(h.stamina, 0, 100),
      },
      tea: this.tea,
      claimed: s.claimed,
      defeated: s.defeated,
      attempts: s.attempts,
      quality: this.quality,
      muted: this.muted,
      lookout: this.lookout,
    };
  }
  load(d: Diary) {
    if (!validDiary(d) || d.version !== 1) return false;
    const s = this.state;
    s.claimed = d.claimed;
    s.defeated = d.defeated;
    s.attempts = d.attempts;
    this.tea = d.tea;
    this.quality = d.quality;
    this.muted = d.muted;
    this.lookout = d.lookout;
    let p: V2 = { x: d.hero.x, z: d.hero.z };
    if (benchBlocks(LOOKOUT_REST, p, 0.32) || !floorLegal("approach", p, 0.32)) {
      p = { ...LOOKOUT_REST.frontPad };
    }
    this.safe = p;
    this.ret = { ...this.safe };
    this.clearLayer("approach", this.safe);
    s.hero.hp = d.hero.hp;
    s.hero.stamina = d.hero.stamina;
    this.syncCtx();
    this.uiVersion++;
    return true;
  }
  syncCtx() {
    const s = this.state,
      h = s.hero;
    s.context = null;
    const eq = (
      id: string,
      label: string,
      detail: string,
      p: V2,
      r: number,
    ) => {
      if (len(h, p) <= r) s.context = { id, label, detail, x: p.x, z: p.z };
    };
    if (s.mode === "approach") {
      eq(
        "trial",
        s.claimed ? "重访试场" : "进入试场",
        "岔路尽头 · 可随时撤离",
        WORLD.approach.gate,
        0.95,
      );
      if (h.phase !== "rest")
        eq(
          "rest",
          this.lookout ? "再歇一会" : "坐下歇脚",
          hasNearbyAggroFoe(s, WORLD.approach.lookout)
            ? "附近有追击的敌人 · 先脱战再歇脚"
            : "望潮台 · 补生命与两口茶",
          WORLD.approach.lookout,
          LOOKOUT_REST.reach,
        );
    } else {
      eq("return", "离开试场", "西岸双灯 · 返回原处", WORLD.arena.exit, 1.03);
      if (
        s.defeated &&
        !s.claimed &&
        (!s.boss || (s.boss.phase === "dead" && s.boss.phaseT > 32))
      )
        eq(
          "reward",
          "拾起潮纹石",
          "本地试场纪念 · 非正篇钥印",
          WORLD.arena.reward,
          1.15,
        );
    }
  }
  interact() {
    const s = this.state;
    if (s.hero.phase === "rest") {
      this.standUpFromBench(null);
      this.syncCtx();
      return;
    }
    this.syncCtx();
    switch (s.context?.id) {
      case "trial":
        this.enter();
        break;
      case "return":
        this.exit();
        break;
      case "rest":
        if (hasNearbyAggroFoe(s, WORLD.approach.lookout)) {
          this.say("附近还有追击的敌人，先脱战再歇脚。");
          break;
        }
        this.lookout = true;
        this.restStandupLock = null;
        this.restSeat = { ...LOOKOUT_REST.frontPad };
        phase(s.hero, "rest", 80);
        s.hero.attackYaw = LOOKOUT_REST.benchYaw;
        this.hxz = { x: 0, z: 0 };
        s.hero.hp = s.hero.maxHp;
        s.hero.stamina = 100;
        this.tea = 2;
        this.say("坐在望潮台歇脚。茶壶已满，沿岸游记添了一笔。");
        this.saveRevision++;
        break;
      case "reward":
        if (!s.claimed) {
          s.claimed = true;
          this.emit("claim", "world", "hero", WORLD.arena.reward, 0.45);
          this.say("拾起一枚潮纹石。试场打过一次就会记住。");
          this.saveRevision++;
          this.syncCtx();
        }
        break;
    }
  }
  drink() {
    const s = this.state, h = s.hero;
    if (!s.playing || s.paused || h.hp <= 0 || h.phase === "dead") return;
    if (!this.tea) {
      // A dry tap is feedback only: no drinkTick, phase, save, recovery or input lock.
      if (this.dryKettleEpoch !== s.epoch || s.tick - this.dryKettleTick >= 15) {
        this.dryKettleEpoch = s.epoch;
        this.dryKettleTick = s.tick;
        this.emit("tea-empty", "hero", null, h, h.y + .97);
      }
      return;
    }
    if (h.hp >= h.maxHp) return;
    this.tea--;
    const healthBefore=h.hp;
    h.hp = Math.min(
      100,
      h.hp + 37 + (this.state.journey?.equipment.charm === 3 ? 6 : 0),
    );
    h.drinkTick = this.state.tick;
    stampHealth(this.emit("drink", "hero", null, h, h.y + 0.97),healthBefore,h.hp,"hero");
    this.say("喝了口暖茶。生命恢复了。", 1.4);
    this.saveRevision++;
  }
  protected setCue(m: "slam" | "sweep", b: Pawn, h: Pawn) {
    const s = this.state,
      dy = ang(b, h),
      u = dir(dy),
      dist = len(b, h);
    b.attackYaw = dy;
    b.yaw = dy;
    s.bossMove = m;
    this.slammed = false;
    this.bossHit = false;
    this.poise = 0;
    let pts = { x: b.x, z: b.z };
    if (m === "slam") {
      const max = Math.min(2.65, Math.max(0, dist - bodyGap - 0.095)),
        N = Math.ceil(max / 0.11);
      for (let i = 1; i <= N; i++) {
        const q = {
          x: b.x + (u.x * max * i) / N,
          z: b.z + (u.z * max * i) / N,
        };
        if (
          !floorLegal("arena", q, WORLD.metrics.bossRadius) ||
          q.x < FIELD.arenaSafeX + 0.86 ||
          this.activeArenaCovers().some(
            (o) => len(q, o) < o.r + WORLD.metrics.bossRadius + 0.03,
          )
        )
          break;
        pts = q;
      }
    }
    this.jump = { from: { x: b.x, z: b.z }, to: pts };
    s.cue = {
      kind: m,
      activeFirst: m === "slam" ? RULE.slamImpact : RULE.sweepFirst,
      activeLast: m === "slam" ? RULE.slamImpact : RULE.sweepLast,
      sweepDirection: (this.aiTurn + 1) % 2 ? 1 : -1,
      origin: { x: b.x, z: b.z },
      target: pts,
      yaw: dy,
      radius: m === "slam" ? RULE.slamRadius : RULE.sweepReach,
      distance: m === "slam" ? len(b, pts) : RULE.sweepReach,
      halfAngle: m === "slam" ? Math.PI : RULE.sweepHalf,
      progress: 0,
    };
    phase(
      b,
      "windup",
      m === "slam" ? RULE.slamTell : RULE.sweepTell,
      ++this.aiTurn % 2,
    );
  }
  protected heroAction(a: Pawn, fr: Frame) {
    const s = this.state;
    const tide = s.journey?.skills.includes("tide") === true;
    const wish = Math.hypot(fr.x, fr.z) > 0.15 ? Math.atan2(fr.x, fr.z) : a.yaw;
    if (once(fr.edges, "attack")) this.edgeAT = recoveryInputLife(a,"attack");
    if (once(fr.edges, "dodge")) this.edgeDO = recoveryInputLife(a,"dodge");
    if (a.phase === "rest" && once(fr.edges, "dodge") && this.activeRoadBench() && !activeWindRest(s) && !activeMapleRest(s) && !s.fishingApproach) {
      this.standUpFromBench(Math.hypot(fr.x, fr.z) > 0.09 ? { x: fr.x, z: fr.z } : null);
      return;
    }
    if (
      once(fr.edges, "guard") &&
      (!tide || fr.heldGuard) &&
      this.guardCool <= 0 &&
      ["walk", "idle", "attack"].includes(a.phase) &&
      a.stamina >= MIN_STAMINA.guard
    ) {
      if (a.phase !== "attack" || a.phaseT > 14) {
        phase(a, "guard", 90);
        a.attackYaw = wish;
        a.yaw = wish;
        this.guardCool = 15;
        this.edgeAT = 0;
      }
    }
    if (a.phase === "guard" &&
        (tide ? !fr.heldGuard || a.stamina <= 0 : !fr.heldGuard && a.phaseT > 3))
      phase(a, "idle", 1);
    if(this.edgeDO>0&&dodgePhaseReady(a)) {
      // A low-stamina denial is consumed when the roll could have started. It
      // cannot silently go off a few frames later on passive stamina recovery.
      this.edgeDO=0;
      if(a.stamina<MIN_STAMINA.dodge) {
        this.emit("dodge-denied","hero",null,a,.08,dir(wish));
      } else {
        this.dashV=dir(wish);phase(a,"dodge",RULE.dodge);
        a.attackYaw=a.yaw=wish;
        a.stamina-=s.journey?.tone==="wind"?16:19;
        this.regen=28;this.edgeAT=0;
        this.emit("dodge","hero",null,a,.08,this.dashV);
      }
    }
    if (
      (this.edgeAT > 0 || fr.heldAttack) &&
      ["idle", "walk"].includes(a.phase) &&
      a.stamina >= (s.mode === "arena" ? MIN_STAMINA.arenaCut : MIN_STAMINA.fieldCut)
    ) {
      a.attackYaw = wish;
      if (
        s.boss &&
        len(a, s.boss) < 1.64 &&
        Math.abs(delta(ang(a, s.boss), wish)) < 0.56
      )
        a.attackYaw = ang(a, s.boss);
      if(isMossPractice(s))startMossCut(s,a,wish);else a.cutPitch=undefined;
      phase(a, "attack", RULE.heroAttack, ++this.strike % 2);
      // Keep the original physical cut order. Wind can build on an arena
      // miss while the ordinary blade still advances on confirmed contacts.
      const j=s.journey;
      a.normalCut=normalCutStyle(j?.skills.includes("wind")?(j.ordinaryBeat??j.windBeat??0):this.localCutStep);
      // Lock only the physical height of the existing forward cut, never its yaw or length.
      const low=a.normalCut==="flat"?lowShellCandidate(s):undefined;
      a.flatShellPitch=low?closeShellPitch(a,low):a.normalCut==='flat'?closePurplePitch(s,a):undefined;
      this.cutConfirmed=false;
      a.yaw = a.attackYaw;
      this.cutAction=a.actionId;this.cutWorld=false;
      a.chimeLift=this.worldGripLift(a);
      this.cutSeen.clear();this.cutCovers.clear();
      if (s.mode === "arena") {
        a.stamina -= 8;
        this.regen = 21;
      }
      this.edgeAT = 0;
      const e=this.emit("swing", "hero", null, a, 1.02, dir(a.yaw), a.variant);
      e.bladeActionId=a.actionId;e.radius=ORDINARY_CUT.radius;e.halfAngle=ORDINARY_CUT.halfAngle;
      e.normalCut=a.normalCut;
    }
    // Spend upkeep only if guard survived this tick's action decision. A
    // released shield or successful roll cannot spend another guard frame.
    if (tide && fr.heldGuard && a.phase === "guard") {
      a.stamina = Math.max(0, a.stamina - TIDE_HOLD_PER_TICK);
      if (a.stamina === 0) phase(a, "idle", 1);
    }
  }
  protected worldGripLift(_a:Pawn):number|undefined{return undefined;}
  protected worldSwordContact(_a:Pawn,_age:number):boolean{return false;}
  protected tagOrdinaryReceipt(_e:Feedback,_b:Pawn):void {}
  protected sword(a: Pawn) {
    const s=this.state,t=a.phaseT;
    if(a.phase!=="attack"||a.actionId!==this.cutAction||t<RULE.activeStart||t>RULE.activeEnd)return;
    const targets=[s.boss,...(s.adds??[])],activeCover=s.mode==="arena"?this.activeArenaCovers():[];
    const field=isMossPractice(s),contacts=ordinaryContacts(s,a,t,targets,activeCover,this.cutSeen);
    for(const q of contacts){
      const k=q.hit;
      if(q.type==="cover"){
        if(this.cutCovers.has(q.id))continue;
        this.cutCovers.add(q.id);a.poseHold=2;
        const e=this.emit("blade-cover","hero","world",k,k.y,{x:k.nx,z:k.nz},a.variant);
        e.sourceId="hero";e.targetId=q.id;e.bladeActionId=a.actionId;e.bladeContactAge=q.age;e.normalCut=a.normalCut;
        continue;
      }
      const b=q.who;
      this.cutSeen.add(b);
      if(k.windShieldFace!==undefined||k.bellSkirtFace!==undefined){
        const e=this.emit('block','boss','hero',k,k.y,{x:k.nx,z:k.nz});
        e.sourceId=b.id;e.targetId='hero';e.bladeActionId=a.actionId;e.bladeContactAge=q.age;e.normalCut=a.normalCut;
        if(k.bellSkirtFace!==undefined)e.bellSkirtFace=k.bellSkirtFace;else e.windShieldFace=k.windShieldFace;
        e.bladeHilt={x:q.l.x,y:q.l.y,z:q.l.z};
        // This blade has rebounded: no next active frame, whiff, poise, rhythm, or armor debit.
        this.cutAction=-1;return;
      }
      const opening=b.phase==="recover"||b.phase==="hurt"?b.phase:undefined;
      const hit=opening?22:b.phase==="active"?8:12;
      const damage=this.dealt(hit,b,k);
      if(damage<=0){
        const e=this.emit("block","boss","hero",k,k.y,{x:k.nx,z:k.nz});
        e.sourceId=b.id;e.targetId="hero";e.bladeActionId=a.actionId;e.bladeContactAge=q.age;e.normalCut=a.normalCut;
        this.tagOrdinaryReceipt(e,b);
        continue;
      }
      const hpBefore=b.hp;
      b.hp=Math.max(0,b.hp-damage);
      if(b.hp<hpBefore&&!this.cutConfirmed){
        // Two legitimate targets still belong to one successful ordinary cut.
        this.cutConfirmed=true;
        this.localCutStep=nextOrdinaryStep(this.localCutStep);
      }
      const p=this.poiseOn.get(b),count=b.phase==="windup"?(p?.id===b.actionId?p.count+1:1):0;
      this.poiseOn.set(b,{id:b.actionId,count});
      const stopped=count>=2;
      b.hitFlash=.115;b.poseHold=2;a.poseHold=2;
      const e=this.emit(stopped?"interrupt":"hit","hero","boss",k,k.y,{x:k.nx,z:k.nz},a.variant);
      e.targetId=b.id;e.bladeActionId=a.actionId;e.bladeContactAge=q.age;e.normalCut=a.normalCut;
      e.bladeHilt={x:q.l.x,y:q.l.y,z:q.l.z};
      stampHealth(e,hpBefore,b.hp,b.id??"primary");
      if(opening&&e.health&&e.health.before>e.health.after)e.cutOpening=opening;
      if(field)e.fieldCutDamage=hpBefore-b.hp;
      this.tagOrdinaryReceipt(e,b);
      if(b.hp<=0)this.defeat(b);
      else {
        const away=unit(b.x-a.x,b.z-a.z),strength=s.journey?.encounter==="field"?.23:.10;
        const frames=Math.min(5,RULE.slamImpact-b.phaseT);
        const flight=b===s.boss&&b.phase==="active"&&b.y>.10&&!!this.jump&&
          s.cue?.kind==="slam"&&frames>=2 ? {action:b.actionId,frames}:undefined;
        // One bounded physical pulse per authored leap, not a sum of hit displacements.
        if(this.cutPush.get(b)?.flight?.action!==b.actionId) {
          const m=b===s.boss?s.bell:null;
          const mode=m?"bell-hull":undefined;
          this.cutPush.set(b,{x:away.x*strength,z:away.z*strength,start:s.tick,flight,mode,bellId:m?.strikeId});
        }
        if(stopped)this.stagger(b);
        else if(b.phase==="recover"&&b.phaseT>9&&!s.bell)b.phaseT=Math.max(b.phaseT,b.phaseDuration-24);
      }
    }
    // Run on the same committed ordinary action and the same active-step position as the other steel contacts.
    if(!this.cutWorld)this.cutWorld=this.worldSwordContact(a,t);
    if(t===RULE.activeEnd&&!this.cutWorld&&!this.cutSeen.size&&!this.cutCovers.size){
      const l=field?fieldBlade(a,t):ordinarySteel(a,t),tip=steelPoint(l,ORDINARY_CUT.radius);
      const e=this.emit("whiff","hero",null,tip,tip.y,dir(a.attackYaw),a.variant);
      e.bladeActionId=a.actionId;e.bladeHilt={x:l.x,y:l.y,z:l.z};e.normalCut=a.normalCut;
    }
  }
  /** Displacement is part of existing ground KCC, never a teleport/air interruption. A bell phrase stays fixed independently of its receiving hull. */
  protected cutRecoil(b:Pawn,axis:"x"|"z") {
    const q=this.cutPush.get(b);
    if(!q||(q.mode&&q.mode!=="free")||b.phase==="dead"||b.phase==="active"||b.phase==="windup"||b.y>.10||this.state.bell&&b===this.state.boss)return 0;
    const age=this.state.tick-q.start;
    return age<5?q[axis]*(5-age)/15:0;
  }
  /** An already advertised attack continues on its authored track. The root in
   * the state and in Rapier is the actual displaced body, also used by player hits. */
  protected cutBase(b:Pawn):V2 {
    const q=this.cutPush.get(b),m=this.state.bell;
    if(q?.mode==="bell-hull"&&m?.strikeId===q.bellId&&m&&this.hasBellHullPulse(b))return m.origin;
    return q?.offset ? {x:b.x-q.offset.x,z:b.z-q.offset.z} : b;
  }
  protected hasBellHullPulse(b:Pawn) {
    const q=this.cutPush.get(b);
    return q?.mode==="bell-hull"&&(!!q.offset||this.state.tick-q.start<5);
  }
  protected moveFoe<T extends V2>(b:Pawn,dx:number,dz:number,move:(x:number,z:number)=>T) {
    const q=this.cutPush.get(b),s=this.state;
    if(!q) return move(dx,dz);
    const age=s.tick-q.start,planted=b.phase==="windup"||b.phase==="active";
    q.mode??=planted&&b.y<=.10&&!q.flight&&!(s.bell&&b===s.boss)?"planted":"free";
    if(q.mode==="free") return move(dx,dz);
    const bell=q.mode==="bell-hull";
    if(bell&&s.bell&&s.bell.strikeId!==q.bellId) {
      this.cutPush.delete(b);return move(dx,dz);
    }
    if(!q.offset&&age>=5) return move(dx,dz);
    const base=this.cutBase(b),home={x:base.x+dx,z:base.z+dz},primary=b===s.boss;
    const touchdown=primary&&s.cue?.kind==="slam"&&b.phase==="active"&&
      b.phaseT>=RULE.slamImpact-1&&b.phaseT<=RULE.slamImpact;
    const weight=[.4,.78,1,.66,.30][age]??0;
    const w=b.y>.10?0:(bell||planted&&!touchdown)?weight:0;
    const other=primary?s.adds?.[0]:s.boss;
    const covers=this.activeArenaCovers(),gap=isMossPractice(s)&&b.look==="moss-hopper"?.77:primary?bodyGap:1.025,
      neighbour=other&&other.hp>0?other:undefined;
    const bounded=w*(bell?.997:1);
    let goal=w?safeGroundFlinch(b,home,{x:q.x*bounded,z:q.z*bounded},primary,covers,s.hero,gap,neighbour):home;
    if(bell) {
      goal=safeGroundFlinch(b,b,{x:goal.x-b.x,z:goal.z-b.z},primary,covers,s.hero,gap,neighbour);
      const x=goal.x-b.x,z=goal.z-b.z,n=Math.hypot(x,z);
      if(n>.05)goal={x:b.x+.05*x/n,z:b.z+.05*z/n};
    }
    const p=move(goal.x-b.x,goal.z-b.z),x=goal.x-home.x,z=goal.z-home.z,l2=x*x+z*z;
    if(bell) {
      const rx=p.x-home.x,rz=p.z-home.z;
      q.offset=Math.hypot(rx,rz)>.0002?{x:rx,z:rz}:undefined;
    }else{
      const taken=l2?clamp(((p.x-home.x)*x+(p.z-home.z)*z)/l2,0,1):0;
      q.offset=taken>0?{x:x*taken,z:z*taken}:undefined;
    }
    return p;
  }
  protected defeat(b: Pawn) {
    const s = this.state;
    b.hp = 0;
    phase(b, "dead", 76);
    s.defeated = true;
    s.cue = null;
    s.bossMove = null;
    this.emit("clear", "hero", "boss", b, 0.68);
    this.say("潮苔守卫伏下了。东坡的暖石上有一枚潮纹石。");
    this.saveRevision++;
  }
  protected stagger(b: Pawn) {
    this.state.cue = null;
    this.jump = null;
    phase(b, "hurt", RULE.stun);
    this.bossHit = true;
  }
  protected dealt(hit: number, _target: Pawn, _point: V2) {
    return hit;
  }
  protected received(amount: number) {
    return amount;
  }
  protected wound(b: Pawn, c: CombatCue) {
    const s = this.state,
      h = s.hero;
    if (this.bossHit || h.x < FIELD.arenaSafeX || h.phase === "dead") return;
    this.bossHit = true;
    const base=this.cutBase(b),u = unit(h.x - base.x, h.z - base.z),
      point = { x: h.x - u.x * 0.25, z: h.z - u.z * 0.25 },
      facing = Math.abs(delta(h.yaw, ang(h, base))) < 1.5;
    if (
      h.phase === "dodge" &&
      h.phaseT >= RULE.iframeFirst &&
      h.phaseT <= RULE.iframeLast
    ) {
      this.emit("whiff", "boss", "world", point, 0.1, u, b.variant);
      return;
    }
    if (h.phase === "guard" && h.phaseT < RULE.parry && facing) {
      this.emit("parry", "hero", "boss", point, 0.98, u, h.variant);
      phase(b, "hurt", RULE.stun);
      b.hitFlash = 0.13;
      b.poseHold = 3;
      s.cue = null;
      this.jump = null;
      h.stamina = Math.min(100, h.stamina + 8);
      this.say("架开了。现在可以反击。", 1.15);
      return;
    }
    if (h.phase === "guard" && facing && h.stamina >= 13) {
      h.stamina -= 13;
      this.regen = 35;
      this.emit("block", "hero", "boss", point, 0.98, u);
      h.poseHold = 2;
      return;
    }
    if (s.tick - this.harmTick < 28) return;
    this.harmTick = s.tick;
    const healthBefore=h.hp;
    h.hp = Math.max(
      0,
      h.hp - this.received(c.kind === "slam" ? (wet(h) ? 14 : 24) : 17),
    );
    h.hitFlash = 0.2;
    h.poseHold = 2;
    if (h.phase === "attack")
      this.emit("interrupt", "boss", "hero", point, 0.86, u);
    phase(h, h.hp ? "hurt" : "dead", h.hp ? 17 : 54);
    this.hxz.x = u.x * 3.5;
    this.hxz.z = u.z * 3.5;
    stampHealth(this.emit("hurt", "boss", "hero", point, 0.95, u, b.variant),healthBefore,h.hp,"hero");
    this.saveRevision++;
  }
  protected bossStep(b: Pawn, h: Pawn) {
    const s = this.state;
    let dx = 0,
      dz = 0,
      dy = -0.065;
    const base=this.cutBase(b),d = len(base, h),
      yaw = ang(base, h);
    if (b.phase === "dead") {
      dy = -0.065;
    } else if (b.phase === "hurt") {
      if (b.phaseT >= b.phaseDuration) {
        phase(b, "idle", 1);
        this.wait = 22;
      }
    } else if (b.phase === "recover") {
      if (b.phaseT >= b.phaseDuration) {
        phase(b, "idle", 1);
        this.wait = 21;
      }
    } else if (b.phase === "windup") {
      if (s.cue) s.cue.progress = clamp(b.phaseT / b.phaseDuration, 0, 1);
      if (b.phaseT >= b.phaseDuration) {
        phase(
          b,
          "active",
          s.bossMove === "slam" ? RULE.slamActive : RULE.sweepActive,
        );
        if (s.cue) s.cue.progress = 1;
      }
    } else if (b.phase === "active") {
      const c = s.cue;
      if (c && c.kind === "slam" && this.jump) {
        const u = clamp((b.phaseT + 1) / RULE.slamImpact, 0, 1),
          k = u * u * (3 - 2 * u),
          y = Math.sin(Math.PI * u) * 1.8,
          xx = this.jump.from.x + (this.jump.to.x - this.jump.from.x) * k,
          zz = this.jump.from.z + (this.jump.to.z - this.jump.from.z) * k;
        let p={x:xx,z:zz};
        const cut=this.cutPush.get(b),age=cut?s.tick-cut.start:0;
        if(cut?.flight?.action===b.actionId&&age>0&&age<cut.flight.frames&&b.phaseT<RULE.slamImpact) {
          const ahead=clamp((b.phaseT+2)/RULE.slamImpact,0,1),e=ahead*ahead*(3-2*ahead);
          const rejoin={x:this.jump.from.x+(this.jump.to.x-this.jump.from.x)*e,
            z:this.jump.from.z+(this.jump.to.z-this.jump.from.z)*e};
          const fade=(cut.flight.frames-age)/(cut.flight.frames-1);
          p=slamFlinchPoint(b,p,rejoin,h,isMossPractice(s)&&b.look==="moss-hopper"?.77:bodyGap,
            {x:cut.x*fade,z:cut.z*fade},this.activeArenaCovers());
        }
        dx = clamp(p.x - base.x, -SLAM_STEP_LIMIT, SLAM_STEP_LIMIT);
        dz = clamp(p.z - base.z, -SLAM_STEP_LIMIT, SLAM_STEP_LIMIT);
        dy = y - b.y - 0.005;
      } else if (
        c?.kind==="sweep" &&
        b.phaseT >= RULE.sweepFirst &&
        b.phaseT <= RULE.sweepLast
      ) {
        const pos =
            (b.phaseT - RULE.sweepFirst) / (RULE.sweepLast - RULE.sweepFirst),
          a = c.yaw + (b.variant ? 1 : -1) * (pos * 2 - 1) * c.halfAngle;
        const margin = Math.asin(
          Math.min(0.8, WORLD.metrics.heroRadius / Math.max(d, 0.45)),
        );
        if (
          d <= c.distance + WORLD.metrics.heroRadius &&
          Math.abs(delta(c.yaw, yaw)) <= c.halfAngle + margin &&
          Math.abs(delta(a, yaw)) < 0.28 + margin &&
          heroTouchesSweepFootprint(c,h)
        )
          this.wound(b, c);
      }
      if (b.phase === "active" && b.phaseT >= b.phaseDuration) {
        phase(
          b,
          "recover",
          s.bossMove === "slam" ? RULE.slamRecover : RULE.sweepRecover,
        );
        s.cue = null;
        this.jump = null;
        this.slammed = false;
        this.bossHit = false;
      }
    } else {
      this.wait--;
      b.yaw = approachYaw(b.yaw, yaw, 0.12);
      if (h.x > FIELD.arenaSafeX && h.phase !== "dead") {
        if (this.wait <= 0 && (d < 2.35 || (d < 3.9 && this.aiTurn % 2 === 0)))
          this.setCue(this.aiTurn % 2 === 0 ? "slam" : "sweep", b, h);
        else if (d > 1.63) {
          let v = dir(yaw);
          for (const o of this.activeArenaCovers()) {
            const ax = o.x - b.x,
              az = o.z - b.z,
              pr = ax * v.x + az * v.z,
              side = ax * v.z - az * v.x;
            if (
              pr > -0.05 &&
              pr < 2.3 &&
              Math.abs(side) < o.r + WORLD.metrics.bossRadius + 0.18 &&
              Math.hypot(ax, az) < o.r + WORLD.metrics.bossRadius + 0.86
            ) {
              const sg = side >= 0 ? 1 : -1;
              v = unit(v.x * 0.25 - v.z * sg, v.z * 0.25 + v.x * sg);
              break;
            }
          }
          dx = v.x * (b.hp < 68 ? 2.25 : 1.85) * DT;
          dz = v.z * (b.hp < 68 ? 2.25 : 1.85) * DT;
          this.setWalk(b, true);
        } else this.setWalk(b, false);
      } else this.setWalk(b, false);
    }
    if (b.hp > 0) {
      const safe = clearDisc(base, dx, dz, h, dir(b.yaw + Math.PI),isMossPractice(s)&&b.look==="moss-hopper"?.77:bodyGap);
      dx = safe.x;
      dz = safe.z;
    }
    const pos = this.moveFoe(b,dx+this.cutRecoil(b,"x"),dz+this.cutRecoil(b,"z"),(x,z)=>this.body.move("boss",x,z,dy));
    b.vx = pos.dx / DT;
    b.vz = pos.dz / DT;
    b.speed = Math.hypot(b.vx, b.vz);
    b.x = pos.x;
    b.z = pos.z;
    b.y = pos.y;
    b.grounded = pos.grounded;
    if (
      !this.slammed &&
      b.phase === "active" &&
      s.cue?.kind === "slam" &&
      b.phaseT >= RULE.slamImpact &&
      b.y < 0.07 &&
      b.grounded
    ) {
      this.slammed = true;
      const c = s.cue;
      if (len(b, c.target) < 0.19) {
        this.emit("slam", "boss", "world", c.target, 0.04, dir(c.yaw));
        if (len(c.target, h) <= c.radius + WORLD.metrics.heroRadius)
          this.wound(b, c);
      } else this.emit("whiff", "boss", "world", b, 0.04, dir(c.yaw));
    }
  }
  protected setWalk(a: Pawn, m: boolean) {
    if (a.phase !== "idle" && a.phase !== "walk") return;
    if ((m ? "walk" : "idle") !== a.phase) phase(a, m ? "walk" : "idle", 60);
  }
  /** Effective stamina before heroAction, after the fixed step's cooldown
   * decrement. The campaign asks the same rule before committing a charge cast. */
  protected staminaAfterRegen(a:Pawn,nextCooldown:number) {
    return nextCooldown>0||["guard","attack","dodge"].includes(a.phase)
      ?a.stamina:Math.min(100,a.stamina+DT*24);
  }
  step(fr: Frame) {
    const s = this.state;
    if (!s.playing || s.paused) return;
    const h = s.hero;
    s.tick++;
    s.elapsed = s.tick * DT;
    for (const e of this.entities) {
      const a = e.pawn;
      a.phaseT++;
      a.progress = clamp(a.phaseT / Math.max(1, a.phaseDuration), 0, 1);
      a.hitFlash = Math.max(0, a.hitFlash - DT);
      a.poseHold = Math.max(0, a.poseHold - 1);
    }
    for (const e of [...this.heat]) {
      e.heat!--;
      if (e.heat! <= 0) this.ecs.remove(e);
    }
    if (h.phase === "dead") {
      if (h.phaseT >= h.phaseDuration) {
        this.exit(true);
        return;
      }
      this.body.step();
      return;
    }
    if (once(fr.edges, "interact")) {
      const epoch = s.epoch;
      this.interact();
      if (s.epoch !== epoch) return;
    }
    if (once(fr.edges, "tea")) this.drink();
    const rawMoveDir = Math.hypot(fr.x, fr.z) > 0.09 ? { x: fr.x, z: fr.z } : null;
    if (
      h.phase === "rest" &&
      h.phaseT >= h.phaseDuration &&
      this.activeRoadBench() &&
      !activeWindRest(s) &&
      !activeMapleRest(s) &&
      !s.fishingApproach
    ) {
      this.standUpFromBench(rawMoveDir);
    } else if (
      !["idle", "walk", "guard"].includes(h.phase) &&
      h.phaseT >= h.phaseDuration
    )
      phase(h, "idle", 1);
    this.edgeAT = Math.max(0, this.edgeAT - 1);
    this.edgeDO = Math.max(0, this.edgeDO - 1);
    this.regen = Math.max(0, this.regen - 1);
    this.guardCool = Math.max(0, this.guardCool - 1);
    h.stamina=this.staminaAfterRegen(h,this.regen);
    this.heroAction(h, fr);rememberStoryCover(s);
    if(!isMossPractice(s)&&!postPoseOrdinary(s)){
      if(preMoveSkin(s)&&h.phase==='attack'&&h.actionId===this.cutAction&&h.phaseT>=RULE.activeStart&&h.phaseT<=RULE.activeEnd){recordStoryDecision(s);advanceFixedFieldCast(s);}
      this.sword(h);
    }
    const i = unit(fr.x, fr.z),
      mag = clamp(Math.hypot(fr.x, fr.z), 0, 1);
    let walk = s.mode === "arena" ? 3.12 : fr.run ? 4.45 : 3.08;
    if (s.mode === "arena" && wet(h)) walk *= 0.72;
    let dx = 0,
      dz = 0;
    if (h.phase === "rest") {
      const maple = activeMapleRest(s);
      if (maple) {
        this.hxz.x = this.hxz.z = 0;
        const rise = h.phaseDuration - MAPLE_SPRING_REST.standTicks;
        const cancelApproach = h.phaseT < rise && this.edgeDO > 0 && maple.seatedTick === undefined;
        if (cancelApproach) {
          this.edgeAT=this.edgeDO=0;
          phase(h,"idle",1);
        } else {
          if (h.phaseT < rise && maple.seatedTick !== undefined &&
              (this.edgeDO > 0 || (mag > 0.09 && h.phaseT >= MAPLE_SPRING_REST.minSitTicks))) {
            this.edgeDO = 0;
            h.phaseT = rise;
            h.progress = rise / h.phaseDuration;
          }
          const rising = h.phaseT >= rise;
          const goal = rising ? MAPLE_SPRING_REST.standAnchor : MAPLE_SPRING_REST.seatAnchor;
          const wp = mapleSpringStepTarget(h, goal);
          const d = len(wp, h),
            u = unit(wp.x - h.x, wp.z - h.z),
            v = d < 1e-5 ? 0 : Math.min(rising ? 4.5 : 3.6, d / DT);
          dx = u.x * v;
          dz = u.z * v;
          const facing = MAPLE_SPRING_REST.standYaw;
          h.yaw = approachYaw(h.yaw, facing, rising ? 0.34 : 0.20);
          h.attackYaw = facing;
        }
      } else {
        const wind=activeWindRest(s);
        if(wind)this.hxz.x=this.hxz.z=0;
        const stone=s.journey?.island==="moon-shell"?s.fishingApproach:undefined;
        const roadBench = !wind && !stone ? this.activeRoadBench() : null;
        if (roadBench) {
          this.hxz.x = this.hxz.z = 0;
          const rise = h.phaseDuration - 16;
          if (mag > 0.09 && h.phaseT >= 30 && h.phaseT < rise) {
            h.phaseT = rise;
            h.progress = rise / h.phaseDuration;
          }
          const wp = benchStepTarget(roadBench, h);
          const d = len(wp, h),
            u = unit(wp.x - h.x, wp.z - h.z),
            v = d < 1e-5 ? 0 : Math.min(h.phaseT >= rise ? 4.6 : 4.1, d / DT);
          dx = u.x * v;
          dz = u.z * v;
          const targetYaw =
            h.phaseT >= rise && mag > 0.09
              ? resolveStandupYaw(roadBench, { x: fr.x, z: fr.z })
              : d > 0.08
                ? Math.atan2(u.x, u.z)
                : roadBench.benchYaw;
          h.yaw = approachYaw(h.yaw, targetYaw, h.phaseT >= rise ? 0.35 : 0.24);
          h.attackYaw = h.phaseT >= rise ? targetYaw : roadBench.benchYaw;
        } else {
          const mark = stone?fishingMark(stone,h.phaseT/fishingBeat):undefined,
            bench = mark ?? this.restSeat ?? WORLD.approach.lookout,
            d = len(bench, h),
            u = unit(bench.x - h.x, bench.z - h.z),
            v = Math.min(3.6, d / DT);
          dx = u.x * v;
          dz = u.z * v;
          const facing = mark?.yaw ?? 0;
          h.yaw = approachYaw(h.yaw, facing, 0.18);
          h.attackYaw = facing;
          const rise=h.phaseDuration-(wind?WIND_REST.standTicks:16);
          if (mag > 0.09 && (wind?wind.seatedTick!==undefined:h.phaseT >= (stone?Math.max(30,gatherTick(stone)+14):30)) && h.phaseT < rise) {
            h.phaseT = rise;
            h.progress = rise/h.phaseDuration;
          }
          if (!stone && !wind && mag > 0.09 && h.phaseT >= 72) {
            dx = (i.x * mag * walk * (h.phaseT - 72)) / 8;
            dz = (i.z * mag * walk * (h.phaseT - 72)) / 8;
          }
        }
      }
    } else if (h.phase === "dodge") {
      const v = fr.rollInPlace ? 0 : 8.4 - (h.phaseT / RULE.dodge) * 3.3;
      dx = this.dashV.x * v;
      dz = this.dashV.z * v;
    } else {
      let effX = i.x,
        effZ = i.z,
        effMag = mag;
      if (this.restStandupLock) {
        const lock = this.restStandupLock;
        lock.ticks--;
        if (lock.ticks <= 0) this.restStandupLock = null;
        if (effMag > 0.07) {
          const along = effX * lock.bench.roadNormal.x + effZ * lock.bench.roadNormal.z;
          if (along <= -0.05) {
            // Suppress immediate rear-wall turn-back right after rising from a bench.
            effMag = 0;
            effX = 0;
            effZ = 0;
            h.yaw = lock.yaw;
            h.attackYaw = lock.yaw;
          } else {
            const clampedYaw = resolveStandupYaw(lock.bench, { x: effX, z: effZ });
            effX = Math.sin(clampedYaw);
            effZ = Math.cos(clampedYaw);
          }
        } else {
          h.yaw = lock.yaw;
          h.attackYaw = lock.yaw;
        }
      }
      const moving = effMag > 0.07 && h.phase !== "hurt";
      const follow = isMossPractice(s) && h.phase==="attack" && h.phaseDuration===RULE.heroAttack && effMag>.07 && (effX*Math.sin(h.attackYaw)+effZ*Math.cos(h.attackYaw))>.78;
      const speed =
        h.phase === "charge"
          ? walk * 0.18
          : h.phase === "attack"
            ? walk * (follow ? .74 + (h.phaseT>=3&&h.phaseT<=9 ? .21*Math.sin(Math.PI*(h.phaseT-2)/8):0) : .43)
            : h.phase === "guard"
              ? walk * 0.35
              : walk;
      const sugar =
        s.mode === "approach" &&
        (this.body.terrain
          ? this.body.terrain.surface(h) === "sugar"
          : isSugar(h));
      let wx = moving ? effX * effMag * speed : 0,
        wz = moving ? effZ * effMag * speed : 0;
      if (
        s.mode === "approach" &&
        (this.body.terrain
          ? this.body.terrain.surface(h) === "wind"
          : len(h, FIELD.wind) < FIELD.wind.r)
      ) {
        wx += FIELD.wind.vx;
        wz += FIELD.wind.vz;
      }
      if (!sugar && (h.phase === "idle" || h.phase === "walk")) {
        const vx = this.hxz.x,
          vz = this.hxz.z,
          v = Math.hypot(vx, vz),
          w = Math.hypot(wx, wz);
        const alignment =
          v > 0.05 && w > 0.05 ? (vx * wx + vz * wz) / (v * w) : 1;
        const rate = !moving
          ? 78
          : alignment < -0.12
            ? 90
            : alignment < 0.55
              ? 66
              : 44;
        const dxv = wx - vx,
          dzv = wz - vz,
          d = Math.hypot(dxv, dzv),
          k = d < 1e-7 ? 1 : Math.min(1, (rate * DT) / d);
        this.hxz.x = vx + dxv * k;
        this.hxz.z = vz + dzv * k;
      } else {
        const gain = (sugar ? (moving ? 9.2 : 2.15) : moving ? 33 : 41) * DT;
        this.hxz.x = approach(this.hxz.x, wx, gain);
        this.hxz.z = approach(this.hxz.z, wz, gain);
      }
      dx = this.hxz.x;
      dz = this.hxz.z;
      if (moving && h.phase === "charge") {
        h.yaw = approachYaw(h.yaw, Math.atan2(effX, effZ), 0.075);
        h.attackYaw = h.yaw;
      } else if (moving && !["attack", "guard"].includes(h.phase))
        h.yaw = approachYaw(h.yaw, Math.atan2(effX, effZ), 0.28);
      this.setWalk(h, effMag > 0.075);
    }
    const up =
      !s.journey &&
      s.mode === "approach" &&
      len(h, FIELD.updraft) < FIELD.updraft.r;
    if (up && h.y < 1.35) {
      this.vfall = approach(this.vfall, 1.55, 0.24);
      this.zWind = 18;
    } else {
      this.zWind = Math.max(0, this.zWind - 1);
      this.vfall = Math.max(-8, this.vfall - (this.zWind ? 3.6 : 11.5) * DT);
    }
    const wading=h.grounded?moonWadeSpeed(s,h):1;
    let hdx = dx * DT * wading,
      hdz = dz * DT * wading;
    if(vaneAge(s)>=0){
      const x=seatVane.x-h.x,z=seatVane.z-h.z,k=Math.min(1,.061/(Math.hypot(x,z)||1));
      hdx=x*k;hdz=z*k;h.yaw=approachYaw(h.yaw,seatVane.yaw,.20);this.hxz.x=this.hxz.z=0;
    }
    const enemy = s.boss;
    if (enemy && enemy.hp > 0) {
      let next: V2 = enemy;
      if (enemy.phase === "active" && s.bossMove === "slam" && this.jump) {
        const u = clamp((enemy.phaseT + 1) / RULE.slamImpact, 0, 1),
          k = u * u * (3 - 2 * u);
        next = {
          x: this.jump.from.x + (this.jump.to.x - this.jump.from.x) * k,
          z: this.jump.from.z + (this.jump.to.z - this.jump.from.z) * k,
        };
      }
      if(this.hasBellHullPulse(enemy)) {
        const stayClear=clearDisc(h,hdx,hdz,this.cutBase(enemy),dir(enemy.attackYaw));
        hdx=stayClear.x;hdz=stayClear.z;
      }
      const safe = clearDisc(h, hdx, hdz, next, dir(enemy.attackYaw),isMossPractice(s)&&enemy.look==="moss-hopper"?.77:bodyGap);
      hdx = safe.x;
      hdz = safe.z;
    }
    const mapleCoast=s.mode==="approach"&&h.grounded&&s.journey?.island==="red-maple"&&
      s.journey.region==="land"&&s.journey.travel==="foot"&&this.body.terrain?.surface(h)==="sugar";
    const pos = this.body.move("hero", hdx, hdz, this.vfall * DT - 0.002, mapleCoast);
    if(pos.mapleNormals)for(const n of pos.mapleNormals){
      const into=this.hxz.x*n.x+this.hxz.z*n.z;
      if(into>0){this.hxz.x-=into*n.x;this.hxz.z-=into*n.z;}
    }
    h.vx = pos.dx / DT;
    h.vz = pos.dz / DT;
    h.speed = Math.hypot(h.vx, h.vz);
    h.x = pos.x;
    h.z = pos.z;
    h.y = pos.y;
    h.grounded = this.body.grounded;
    if(trackMoonWade(s,pos.dx,pos.dz))this.say(MOON_WADE_NOTE,3.25);
    if (s.mode === "approach" && h.grounded && h.phase === "walk" && fr.run &&
        mag > .76 && h.speed >= SPRINT_CONTACT_SPEED) observeGroundSprint(s);
    if (h.grounded && !up) {
      if (this.groundedTicks === 0 && this.hy > 0.28)
        this.emit("land", "hero", "world", h, 0.03, i);
      this.groundedTicks++;
      this.vfall = 0;
      this.hy = 0;
    } else {
      this.groundedTicks = 0;
      this.hy = Math.max(this.hy, h.y);
    }
    if (s.boss) {
      this.body.foeCollapsed = s.boss.phase === "dead" && s.boss.phaseT > 32;
      this.bossStep(s.boss, h);
    }
    this.body.step();
    if (
      !s.journey &&
      s.mode === "approach" &&
      len(h, WORLD.approach.gate) > 1.2 &&
      floorLegal("approach", h)
    )
      this.safe = { x: h.x, z: h.z };
    this.syncCtx();
    if (s.tick % 15 === 0) this.uiVersion++;
    if (s.tick % 120 === 0) this.saveRevision++;
  }
  dispose() {
    releaseFieldCast(this.state);
    this.body.dispose();
  }
}
