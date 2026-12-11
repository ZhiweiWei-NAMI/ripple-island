import {purpleStoneCap,purpleStoneY,purpleLookoutRail} from "../islands/world-data/purple-stone-lookout.ts";
import {MOON_SLUICE_HIGH_NOTE,rejectMoonSluice} from './moon-sluice-reject.ts';
import {MOON_SLUICE_SOURCE,MOON_SLUICE_TARGET} from './moon-sluice.ts';
import {MOON_TERRACE,archPoint,terraceCap,terraceSupport} from '../islands/moon-shell/terrace.ts';
import {ECHO_BAT_ID,ECHO_DIVE,echoBatField} from './echo-bat.ts';
import {FOX_GUST,isMapleGoldGust,mapleGoldGustBladeContact} from './maple-gold-gust.ts';
import {FOLD_WALL_ID,foldBladeTouch} from './purple-wall-contact.ts';
import {activeWindRest} from './wind-rest.ts';
import {WIND_REST,windBenchBlocks} from '../islands/world-data/wind-rest.ts';
import {MAPLE_SPRING_REST} from '../islands/world-data/maple-spring-rest.ts';
import {activeMapleRest,canEnterMapleSpringRest,mapleRestReadyToCommit} from './maple-spring-rest.ts';
import {CAMP_FADE_IN_TICKS,CAMP_FADE_OUT_TICKS,CAMP_RESPAWN_GUARD_TICKS,advanceCampFadeIn,campFadeOutOpacity,selectCampRespawnTarget} from './camp-respawn.ts';
import {vaneAge,startVane,VANE_LATCH} from './wind-vane.ts';
import {MAPLE_BURN_TICKS,MAPLE_OPEN,MAPLE_WICK,mapleWickAt} from "./maple-fuse.ts";
import {MOON_QUAY,moonShoeStart,moonStepY,moonQuayTerrain} from "../islands/moon-berth.ts";
import {fishingApproach,gatherTick,overFishingStone} from '../islands/moon-shell/fishingStone.ts';
import { forageWalkway } from "./forage-reach.ts";
import {dealtDamage,receivedDamage} from "./equipment-stats.ts";
import { stampHealth } from './health-receipt.ts';
import { chipFoeArmor, newFoeArmor } from "./foe-armor.ts";
import {trackWorldInteraction,trackFieldAward} from './pickup-receipt.ts';
import {stampPostcardOpening} from "./postcard-opening.ts";
import {speakAtTrade,closeKeeperSpeech,keeperSpeech,consumeKeeperPage,advanceKeeperSpeech,protectKeeperInput,keeperApproach,type KeeperSpeech} from "./npc-dialogue.ts";
import {skillRange,skillHalf,skillIntersects,intactMask,clearReach,exposed} from './player-reach.ts';
import { WIND_VISUAL_TICKS,windStrokeContact } from "./wind-contract.ts";
import {bellSkirtField,bellSkirtReceipt} from "./bell-skirt.ts";
import {isMorningStory,preMoveSkin,storyDecision} from './story-surfaces.ts';
import {PRACTICE_CAST,postPoseOrdinary} from './practice-surfaces.ts';
import {advanceFieldCast,advanceFixedFieldCast,isPaperKiteField,releaseFieldCast} from '../actors/fieldContactCast.ts';
import {isMossPractice} from "./moss-field-cut.ts";
import {foldBreakTouch, foldTouch, PURPLE_FOLD_WALL} from "../islands/world-data/purple-fold-wall.ts";
import { chimeGripLift, sweepChime, type ChimeBladeContact } from "./chime-blade.ts";
import {WIND_SIGN} from "../islands/world-data/wind-sign.ts";
import { chimeContact, CHIME_BEATS, type ChimeResult } from "./chimes.ts";
import { originalDeckPose, withinOriginalDeck } from "./deck-return.ts";
import {skiffTarget,paySkiffTrim} from './skiff-drive.ts';
import { MIN_STAMINA } from "./stamina.ts";
import { dodgePhaseReady } from "./action-buffer.ts";
import {nextOrdinaryStep,type NormalCutStep} from "./ordinary-rhythm.ts";
import {
  MossGame,
  phase,
  pawn,
  DT,
  validDiary,
  type Diary,
  type Frame,
} from "./simulation.ts";
import {
  BELL,
  bellStart,
  bellWaveRadius,
  BELL_SONIC,
  bellSegmentContact,
  bellRimRejects,
} from "./bell.ts";
import { BERTH_RADIUS, boatCleat, grabMooring, payLine } from "./harbor.ts";
import { ROLL, previewRoll, touchesRollingBody } from "./roll-lane.ts";
import { heroTouchesSweepFootprint } from "./sweep-footprint.ts";
import { MAPLE_DECK } from "../islands/world-data/maple-footbridge.ts";
import { Surface, clamp, len, unit, type TerrainSpec } from "./physics.ts";
import {
  WORLD,
  FIELD,
  RULE,
  type V2,
  type WorldMode,
  type Pawn,
  type CombatCue,
  type BellMeasure,
  type Outcome,
  type Feedback,
} from "./contract.ts";
import {
  ARCHIPELAGO,
  PURPLE_SHORTCUT, routeDistance, signedLand,
  walkable,
  oldMapleSpringStandingPoint,
  sailable,
  groundHeight,
  surfaceAt,
  roomAt,
  siteOf,
  islandAt,
  GLIDE_RINGS,
  closedVaultAt,
  OCEAN_Y,
  SEA_BOUNDS,
  SEA_REEFS,
  ISLAND_ORDER,
  type WorldSite,
} from "../islands/world.ts";
import {
  OUTER,
  CLOVER_FORAGE_BONUS,
  SKILLS,
  BOSS_NAMES,
  SKILL_NAMES,
  NAMES,
  ITEMS,
  freshJourney,
  outer,
  type Journey,
  type CampaignCommand,
  type ItemSlot,
  type OuterId,
} from "./campaign-types.ts";
import {
  grantSeal,
  advanceWindBeat,
  mark,
  gather,
  exchange,
  craft,
  awaken,
} from "./progression.ts";
import type { IslandId } from "../islands/contract.ts";
const angle = (a: V2, b: V2) => Math.atan2(b.x - a.x, b.z - a.z),
  dir = (a: number) => ({ x: Math.sin(a), z: Math.cos(a) }),
  diff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const p2 = (a: V2) => ({ x: a.x, z: a.z }),
  near = (a: V2, b: V2, r: number) => len(a, b) <= r,
  approach = (a: number, b: number, v: number) => a + clamp(b - a, -v, v);
// Keep one real lift in reserve for each distinct thermal on a normal crossing.
const GLIDE_LAUNCH_HEIGHT = 2.25, THERMAL_RISE = 0.62;
const GLIDE_CEILING = GLIDE_LAUNCH_HEIGHT + GLIDE_RINGS.length * THERMAL_RISE;
const FIELD_FOES = PRACTICE_CAST;
const FIELD_NAMES = [
  "苔林试手",
  "贝岸试手",
  "钟廊试手",
  "枫谷试手",
  "风场试手",
];
const LOOKS = [
  "moss-king",
  "crab-king",
  "great-bell",
  "maple-red",
  "sea-lantern",
];
const FOX_GAP = 48;
const BossHP = [104, 120, 147, 82, 170],
  bossLabel = (id: IslandId) =>
    outer(id) ? BOSS_NAMES[OUTER.indexOf(id)] : "";
const awake = (b: Pawn) => b.hp > 0 && b.phase !== "dead";
const ordinaryBeat=(j:Journey):NormalCutStep=>j.ordinaryBeat??j.windBeat??0;
function keepOrdinaryBeat(j:Journey,beat:NormalCutStep) {
  if(beat===(j.windBeat??0))delete j.ordinaryBeat;
  else j.ordinaryBeat=beat;
}
type SwingHit = { at: number; x: number; z: number; yaw: number; id: number; foldFoot?: V2 };
type TwinBrain = {
  hit: boolean;
  yaw: number;
  turn: number;
  rest: number;
  leg: number;
};
const POSTCARD_SITE = siteOf("lighthouse-center", "postcard")!;
const POSTCARD_REARM_RADIUS = 1.30;
const HEAVY_READY_TICKS=23;
const CRACKED_CRAB_RECOVERY=150;

export class CampaignGame extends MossGame {
  private transfer: {
    kind: "board" | "land";
    island: IslandId;
    from: V2;
    to: V2;
    sy: number;
    ey: number;
    age: number;
    yaw: number;
  } | null = null;
  // A local visit latch, never a diary field. null means this floor has not been sampled.
  private postApproachArmed: boolean | null = null;
  private attackHeld = 0;
  private dashHeld = 0;
  private charged = false;
  private chargePaused = false;
  private heavyNeedsRelease = false;
  private heavy: SwingHit | null = null;
  private windPending: { tick: number; yaw: number; id: number } | null = null;
  private actionCursor = 0;
  private specificSwing = -1;
  private confirmedSwing = -1;
  private airTap = false;
  private launchIntent = false;
  private unearnedCliffRoll = false;
  private departedFromDeck = false;
  private seaVX = 0;
  private helmWasDriven = false;
  private reefStop: (V2 & { releaseDot: number }) | null = null;
  private seaVZ = 0;
  private chimeEcho:{epoch:number,start:number,next:number}|null=null;
  private lastRing = "";
  private lastWave = -1;
  private projectileId = 0;
  private shieldArmor = 0;
  private moonRematchBeat?:Pick<Journey,"windBeat"|"ordinaryBeat">;
  private bellTouched = false;
  private bellPhrase = 0;
  private rollerCrash: {
    cover: string;
    nx: number;
    nz: number;
    at: number;
  } | null = null;
  private extraEnt: { pawn: Pawn; role: "boss" } | null = null;
  // The two Maple guardians reserve *danger* in simulation ticks, not just the start of their tells.
  private mapleTurn: { owner: Pawn; otherReleaseAt: number } | null = null;
  private pendingFoxLament: { survivor: Pawn; fallen: Pawn } | null = null;
  private mapleMayStart(b: Pawn, first: number, otherReleaseAt: number) {
    const t=this.state.tick, turn=this.mapleTurn;
    if(turn && turn.owner!==b && t+first < turn.otherReleaseAt) return false;
    this.mapleTurn={owner:b,otherReleaseAt:t+otherReleaseAt};
    return true;
  }
  private twin: TwinBrain = { hit: false, yaw: 0, turn: 0, rest: 55, leg: 0 };
  constructor(quality: "low" | "high" = "high") {
    super(quality);
    this.state.journey = freshJourney();
    const d = ARCHIPELAGO["morning-moss"].dock;
    this.state.journey.boat = { ...d.water, yaw: d.yaw, speed: 0 };
    this.safe = p2(d.land);
    this.ret = p2(d.land);
    this.clearLayer("approach", d.land);
    this.state.hero.yaw = d.yaw;
    this.syncCtx();
  }
  /** Read-only HUD view. The story shell and the optional rematch plates have different owners. */
  get bossShellLayers(): number | null {
    const s = this.state, j = s.journey;
    if (j?.region !== "arena" || j.encounter !== "boss" || j.island !== "moon-shell" || s.boss?.id !== "crab-king") return null;
    return s.moonRematch ? s.boss.foeArmor?.layers ?? null : this.shieldArmor;
  }
  /** A HUD may display this waiting state, but it never owns the attack clock. */
  get chargeStatus(): { heldTicks:number; readyTicks:number; ready:boolean } | null {
    const s=this.state,j=s.journey,h=s.hero;
    if (!j || s.paused || !j.skills.includes("break") || j.region==="sea" ||
        j.transition || !h.grounded || h.hp<=0 || !this.attackHeld ||
        !["idle","walk","attack","charge"].includes(h.phase)) return null;
    return {heldTicks:this.attackHeld,readyTicks:HEAVY_READY_TICKS,ready:this.charged&&h.phase==="charge"};
  }
  override pause(v = !this.state.paused) {
    if (v) closeKeeperSpeech(this.state); // A pause/resume between two paints cannot resurrect a reader.
    if (v && this.charged) this.chargePaused = true;
    super.pause(v);
  }
  /** Losing the last attack contact discards only the uncommitted attack.
   * Do not clear a scheduled impact, movement, guard or another command. */
  cancelAttackContactIntent() {
    this.edgeAT=this.attackHeld=0;
    this.charged=this.chargePaused=this.heavyNeedsRelease=false;
    this.state.chargeAim=null;
    if(this.state.hero.phase==="charge")phase(this.state.hero,"idle",1);
  }
  /** A physical surface disappeared. Discard pending intent before its
   * contacts are cleared; an already-committed heavy still owns its impact. */
  cancelContactIntents() {
    this.cancelAttackContactIntent();
    this.edgeDO=this.dashHeld=0;
    this.launchIntent=false;
  }
  private readyAim() {
    const h = this.state.hero,
      n = dir(h.attackYaw),
      j = this.journey,
      free=j.region==='arena'?clearReach(h,n.x,n.z,.68,intactMask(this.state.openedCovers)):.68,reach=free<.68?Math.max(0,free-.025):.68,
      p = { x: h.x + reach * n.x, z: h.z + reach * n.z };
    return {
      ...p,
      y: j.region === "land" ? groundHeight(j.island, p) : 0,
      yaw: h.attackYaw,
      radius: skillRange("heavy",j.region==="arena"),
    };
  }
  get journey() {
    return this.state.journey!;
  }
  protected makeSurface(mode: WorldMode, at: V2, foe: Pawn | null) {
    const j = this.state.journey;
    if (!j || mode === "arena" || j.region === "sea")
      return super.makeSurface(mode, at, foe);
    const id = j.island,
      a = ARCHIPELAGO[id],
      stoneTrail=id==="purple-bell"?a.routes.find(q=>q.id==="stairs--low-sign"):undefined,
      spec: TerrainSpec = {
        // Outdoor stone and parapets use the same measured spans as the paper scene.
        bounds: a.bounds,
        walk: (p, r) => walkable(id, p, r, j.flags),
        height: (p) => groundHeight(id, p),
        surface: (p) => surfaceAt(id, p, j.flags),
        colliders: a.colliders,
        ...(id==="moon-shell"?{
          quay:MOON_QUAY,localCap:moonQuayTerrain(),
          stairCap:terraceCap(p=>groundHeight(id,p)),
          spawnHeight:(p:V2)=>terraceSupport(q=>groundHeight(id,q),p)??moonShoeStart(p.x,p.z),
          colliders:[...a.colliders,...[-1,1].map(sign=>({...archPoint(0,MOON_TERRACE.pierSide*sign),r:.165,h:1.71}))],
        }:{}),
        ...(id==="purple-bell"?{purpleStoneCap,purpleStepHeight:purpleStoneY,purpleRail:purpleLookoutRail(p=>groundHeight(id,p)),
          purplePath:stoneTrail?(p:V2,r:number)=>
            routeDistance(p,stoneTrail)+r<=stoneTrail.r&&walkable(id,p,r,j.flags):undefined,
          spawnHeight:(p:V2)=>Math.max(purpleStoneY(p),groundHeight(id,p))}:{}),
        flatDeck: id === "red-maple" ? MAPLE_DECK : undefined,
        purpleSpanBelow: id === "purple-bell" ? (p,r) =>
          j.flags.includes('purple-wall-open') && signedLand(a,p)>.20 &&
          routeDistance(p,PURPLE_SHORTCUT)+r<=PURPLE_SHORTCUT.r && groundHeight(id,p)===0 &&
          walkable(id,p,r,j.flags) : undefined,
      };
    return new Surface(mode, at, foe, spec);
  }
  private resetMoves() {
    this.departedFromDeck = false;
    delete this.state.deckReturn;
    delete this.state.skiffTrim;
    this.postApproachArmed = null;
    this.chimeEcho=null;
    this.windPending = this.heavy = null;
    this.charged = this.chargePaused = this.heavyNeedsRelease = false;
    this.state.chargeAim = this.state.bell = null;
    this.bellPhrase = 0;
    this.rollerCrash = null;
    this.bellTouched = false;
    this.attackHeld = this.dashHeld = 0;
    this.airTap = this.launchIntent = this.unearnedCliffRoll = false;
    this.lastWave = -1;
    this.lastRing = "";
    this.specificSwing = this.confirmedSwing = -1;
    this.actionCursor = this.next;
    this.shieldArmor = 0;
    delete this.state.moonRematch;
    this.moonRematchBeat=undefined;
    delete this.state.moonCrackedUntil;
    this.journey.projectiles.length = 0;
    this.reefStop = null;
    delete this.journey.mooring;
    this.helmWasDriven = false;
    this.journey.ember = 0;
    if (this.extraEnt) {
      this.ecs.remove(this.extraEnt);
      this.extraEnt = null;
    }
    this.state.adds = [];
    this.state.addCues = [];
    this.extra = null;
    this.mapleTurn = this.pendingFoxLament = null;
    this.twin = { hit: false, yaw: 0, turn: 0, rest: 64, leg: 0 };
  }
  private visit(id: IslandId, p: V2, yaw: number, emit = false) {
    const s = this.state,
      j = this.journey;
    const from = j.island, via = j.travel, firstVisit = !j.visited.includes(id);
    this.resetMoves();
    this.transfer = null;
    delete j.transition;
    j.encounter = null;
    j.island = id;
    j.region = "land";
    j.travel = "foot";
    j.gliding = false;
    j.glideAltitude = 0;
    if (firstVisit) j.visited.push(id);
    s.defeated = outer(id) && j.clears.includes(id);
    s.claimed = outer(id) && j.keys.includes(id);
    s.attempts = outer(id) ? j.attempts[id] || 0 : 0;
    this.safe = p2(p);
    this.ret = p2(p);
    this.clearLayer("approach", p);
    s.hero.yaw = yaw;
    s.hero.locomotion = "ground";
    s.hero.y = id==="moon-shell"?moonShoeStart(p.x,p.z):groundHeight(id,p);
    if (emit) {
      const arrival = this.emit("landfall", "world", "hero", p, s.hero.y);
      if (via === "boat" || via === "glide") arrival.landfall = {from, to:id, via, firstVisit};
      this.say("靠岸 · " + NAMES[id] + "。小径和码头不需要钥印。");
    }
    this.syncCtx();
    this.saveRevision++;
  }
  private sail() {
    const s = this.state,
      j = this.journey,
      d = ARCHIPELAGO[j.island].dock;
    delete s.campReturn;
    const origin = p2(s.hero),
      sy = s.hero.y;
    this.ret = p2(d.land);
    this.resetMoves();
    j.encounter = null;
    j.region = "sea";
    j.travel = "boat";
    j.boat = { ...d.water, yaw: d.yaw, speed: 0 };
    j.glideAltitude = 0;
    j.gliding = false;
    this.seaVX = this.seaVZ = 0;
    this.clearLayer("approach", d.water);
    s.hero.y = OCEAN_Y + 0.31;
    s.hero.yaw = d.yaw;
    s.hero.locomotion = "ground";
    s.hero.x = origin.x;
    s.hero.z = origin.z;
    s.hero.y = sy;
    this.transfer = {
      kind: "board",
      island: j.island,
      from: origin,
      to: p2(d.water),
      sy,
      ey: OCEAN_Y + 0.31,
      age: 0,
      yaw: d.yaw,
    };
    j.transition = { kind: "board", progress: 0, ...(j.island==="moon-shell"?{moonQuay:true as const}:{}) };
    this.emit("sail", "world", "hero", s.hero, s.hero.y);
    this.say("握住船舵。用方向驶向海图上的码头，靠近后上岸。");
    this.syncCtx();
    this.saveRevision++;
  }
  private reachedDock(p: V2) {
    const m = this.journey.mooring;
    return m &&
      len(m.anchor, boatCleat(p, this.state.hero.yaw, m.side)) <= m.length + 0.055 &&
      len(ARCHIPELAGO[m.island].dock.water, p) <= BERTH_RADIUS + 1
      ? m.island
      : this.nearestDock(p);
  }
  private nearestDock(p: V2, r = BERTH_RADIUS) {
    let a: IslandId | null = null,
      bd = r;
    for (const k of ISLAND_ORDER) {
      const d = len(p, ARCHIPELAGO[k].dock.water);
      if (d < bd) {
        a = k;
        bd = d;
      }
    }
    return a;
  }
  private launchGlide(fromHold = false) {
    const s = this.state,
      j = this.journey,
      h = s.hero;
    if (
      !j.skills.includes("glide") ||
      j.keys.length < 5 ||
      h.stamina < MIN_STAMINA.glide ||
      j.region === "arena"
    )
      return false;
    this.departedFromDeck = j.region === "sea" && j.travel === "boat";
    const windCliffHold = fromHold && j.region === "land" && j.island === "wind-lantern";
    if (j.region === "land") {
      const u = siteOf(j.island, "updraft");
      if (!u || len(h, u) > u.reach + 0.28) return false;
      this.safe = p2(h);
      this.ret = p2(h);
      this.resetMoves();
      j.region = "sea";
    }
    delete j.mooring;
    this.helmWasDriven = false;
    delete s.skiffTrim;
    j.travel = "glide";
    j.gliding = true;
    j.glideAltitude = GLIDE_LAUNCH_HEIGHT;
    h.locomotion = "glide";
    h.y = OCEAN_Y + j.glideAltitude;
    h.stamina -= 4;
    this.reefStop = null;
    if(windCliffHold){
      // Start along the actual wind lane rather than the direction used to walk onto the pad.
      // Normal steering resumes on the next airborne step.
      const first=GLIDE_RINGS[0];
      h.yaw=Math.atan2(first.x-h.x,first.z-h.z);
      h.grounded=false;
    }
    this.seaVX = Math.sin(h.yaw) * 3.0;
    this.seaVZ = Math.cos(h.yaw) * 3.0;
    const sail=this.emit("glide-start", "hero", null, h, h.y, dir(h.yaw));
    if(windCliffHold)sail.sourceId="wind-cliff-held-launch";
    this.say("五色伞张开了。穿过气流环回力，按闪身键收伞。");
    this.saveRevision++;
    return true;
  }
  // Only a legitimate formerly walkable part of a now-closed vault is a recoverable legacy position.
  // Retrying the old floor with its single open flag is a pure check, never a progress grant.
  private coveredAt(id:IslandId|null,p:V2,r:number,flags:readonly string[]) {
    if(!id)return null;
    const gate=closedVaultAt(id,p,r,flags);
    return gate && walkable(id,p,r,[...flags,gate.unlockFlag]) && walkable(id,gate.safeReturn,.32,flags) ? gate : null;
  }
  private finishGlide(exhausted=false, voluntary=false) {
    const j = this.journey,
      h = this.state.hero;
    if (!j.gliding) return;
    if (j.region !== "sea") return;
    const id = islandAt(h),
      yaw = h.yaw,
      p = p2(h),
      vault=this.coveredAt(id,h,.32,j.flags);
    // The raised shell canopy is not a landing pad. A voluntary stow may be
    // retried outside it; if exhausted, settle on its adjacent real dry apron,
    // never behind the closed barrier or an unrelated distant dock.
    if (id && vault) {
      if (h.stamina > 0) {
        this.say(vault.label+"尚未打开。沿入口外侧落脚。", 1.8);
        return;
      }
      const q = vault.safeReturn;
      this.visit(id, q, yaw, false);
      this.emit(
        "glide-end",
        "hero",
        "world",
        q,
        groundHeight(id, q),
        dir(yaw),
      ).targetId = "shore";
      this.say("伞翼收起，落在"+vault.label+"外的干地上。");
      return;
    }
    if (id && walkable(id, h, 0.32, j.flags)) {
      this.visit(id, p, yaw, false);
      this.emit("glide-end", "hero", "world", p, groundHeight(id, p), dir(yaw));
      this.say("伞翼收起，双脚落在了" + NAMES[id] + "。");
      return;
    }
    if (voluntary && this.departedFromDeck && h.stamina > 0 &&
        withinOriginalDeck(p, j.boat) && sailable(j.boat, .42)) {
      // Only an intentional fold above the hull we actually left may use the
      // physical approach. Dry land, the world edge and exhaustion keep their paths.
      this.state.deckReturn = {...p, tick:this.state.tick, y:h.y, yaw};
      this.state.context = null;
      j.boat.speed = h.vx = h.vz = h.speed = this.seaVX = this.seaVZ = 0;
      this.say("收起伞翼，落回自己的小舟。", .8);
      return;
    }
    let q = p;
    if (!sailable(q, 0.42)) {
      let found: V2 | undefined;
      for (let r = 0.15; !found && r <= 3.1; r += 0.15)
        for (let k = 0; k < 16; k++) {
          const c = {
            x: p.x + r * Math.cos((k * Math.PI) / 8),
            z: p.z + r * Math.sin((k * Math.PI) / 8),
          };
          if (sailable(c, 0.42)) {
            found = c;
            break;
          }
        }
      if (!found && id) {
        this.visit(id, ARCHIPELAGO[id].dock.land, yaw, true);
        return;
      }
      q = found ?? p2(j.boat);
    }
    j.gliding = false;
    j.glideAltitude = 0;
    j.travel = "boat";
    const airY=h.y;
    j.boat = { ...q, yaw, speed: 0 };
    h.x = q.x;
    h.z = q.z;
    h.y = OCEAN_Y + 0.31;
    h.locomotion = "helm";
    this.seaVX = this.seaVZ = 0;
    const landing=this.emit("glide-end", "hero", "world", h, h.y, dir(yaw));
    landing.targetId="boat";
    if(exhausted)landing.skiffCatchFromY=airY;
    this.say("伞翼收起，小舟在原处接住了你；停船可以回力。");
    this.saveRevision++;
  }
  private sea(fr: Frame) {
    const s = this.state,
      j = this.journey,
      h = s.hero;
    s.tick++;
    s.elapsed = s.tick * DT;
    h.phaseT++;
    h.progress = Math.min(1, h.phaseT / Math.max(1, h.phaseDuration));
    if (s.campReturn?.phase === "fade-in") {
      s.campReturn = advanceCampFadeIn(s.campReturn);
      this.uiVersion++;
    }
    if (h.hp <= 0 && h.phase !== "dead") {
      h.hp = 0;
      phase(h, "dead", CAMP_FADE_OUT_TICKS);
    }
    if (h.phase === "dead") {
      this.onHeroDeadStep();
      if (h.phaseT >= h.phaseDuration) {
        this.exit(true);
      }
      return;
    }
    if (this.transfer) {
      const t = this.transfer,
        u = Math.min(1, ++t.age / 20),
        k = u * u * (3 - 2 * u);
      h.vx = (t.to.x - t.from.x) * 6 * u * (1 - u) * 3;
      h.vz = (t.to.z - t.from.z) * 6 * u * (1 - u) * 3;
      h.x = t.from.x + (t.to.x - t.from.x) * k;
      h.z = t.from.z + (t.to.z - t.from.z) * k;
      h.y = t.island==="moon-shell" ? (t.kind==="land"?moonStepY(t.sy,t.ey,u,.075):moonStepY(t.ey,t.sy,1-u,.075))
        : t.sy + (t.ey - t.sy) * k + 0.08 * Math.sin(Math.PI * u);
      h.yaw = t.yaw;
      h.locomotion = u > 0.6 && t.kind === "board" ? "helm" : "ground";
      h.speed = Math.hypot(h.vx, h.vz);
      j.transition = { kind: t.kind, progress: u, ...(t.island==="moon-shell"?{moonQuay:true as const}:{}) };
      s.context = null;
      if (u >= 1) {
        this.transfer = null;
        delete j.transition;
        if (t.kind === "land") {
          this.visit(t.island, t.to, t.yaw, true);
        } else {
          h.locomotion = "helm";
          this.syncCtx();
        }
      }
      return;
    }
    const deck = originalDeckPose(s);
    if (deck) {
      h.vx = (deck.x-h.x)/DT; h.vz = (deck.z-h.z)/DT;
      h.x = deck.x; h.y = deck.y; h.z = deck.z; h.yaw = deck.yaw;
      h.speed = Math.hypot(h.vx,h.vz);
      j.glideAltitude = h.y-OCEAN_Y;
      if (deck.t === 1) {
        delete s.deckReturn;
        j.gliding = false; j.glideAltitude = 0; j.travel = "boat"; j.room = "连续海域";
        h.grounded = true; h.locomotion = "helm"; h.vx = h.vz = h.speed = 0;
        // The same press which closed the sail must not reopen it on a long hold.
        this.dashHeld = fr.heldDodge ? 14 : 0;
        this.emit("glide-end", "hero", "world", h, h.y, dir(h.yaw)).targetId = "boat";
        this.syncCtx(); this.saveRevision++;
      }
      return;
    }
    if (fr.edges.has("interact")) {
      const was = s.epoch;
      this.interact();
      if (s.epoch !== was || this.transfer || j.region !== "sea") return;
    }
    if (fr.edges.has("tea")) this.drink();
    this.dashHeld = fr.heldDodge ? this.dashHeld + 1 : 0;
    if (j.gliding && fr.edges.has("dodge") && !this.airTap) {
      this.finishGlide(false, true);
      this.dashHeld = 0;
      if (s.deckReturn || !j.gliding || j.region !== "sea") return;
      // A refused stow over the closed canopy still advances motion/stamina.
    }
    if (!fr.heldDodge) this.airTap = false;
    if (!j.gliding && this.dashHeld === 14 && this.launchGlide())
      this.airTap = true;
    const mag = Math.min(1, Math.hypot(fr.x, fr.z)),
      d = unit(fr.x, fr.z),
      desired = mag > 0.1 ? Math.atan2(d.x, d.z) : h.yaw;
    h.yaw += clamp(
      diff(desired, h.yaw),
      j.gliding ? -0.08 : -0.082,
      j.gliding ? 0.08 : 0.082,
    );
    const u = dir(h.yaw);
    j.wind = {
      x: 0.32 * Math.sin(s.tick * 0.00092 + 0.8),
      z: -0.22 + 0.16 * Math.sin(s.tick * 0.00113),
    };
    if (!j.gliding) {
      const driven = mag > 0.1,
        target = skiffTarget(s,mag,fr.run);
      if (driven) delete j.mooring;
      else if (this.helmWasDriven && !j.mooring) {
        const id = this.nearestDock(h);
        if (id) j.mooring = grabMooring(id, h, h.yaw);
      }
      this.helmWasDriven = driven;
      j.boat.speed = approach(
        j.boat.speed,
        target,
        (driven ? 6.3 : j.mooring ? 38 : 3.3) * DT,
      );
      const vx = u.x * j.boat.speed,
        vz = u.z * j.boat.speed,
        want = { x: h.x + vx * DT, z: h.z + vz * DT },
        to = j.mooring ? payLine(j.mooring, want, h.yaw) : want,
        xx = to.x,
        zz = to.z;
      let nx = h.x,
        nz = h.z;
      const hull = 0.42, clearHullStep = sailable(to, hull);
      // Only a step that actually hits a reef can latch. Its inward normal
      // distinguishes a bow-on impact from a genuinely tangential slide.
      const reef = !clearHullStep && !j.mooring && SEA_REEFS.find(r => len(to, r) < r.r + hull);
      const normal = reef ? unit(reef.x - h.x, reef.z - h.z) : null;
      const into = normal ? normal.x * u.x + normal.z * u.z : 0;
      const stop = this.reefStop, bowOn = Math.SQRT1_2 + 1e-8;
      if (stop && stop.x * u.x + stop.z * u.z < stop.releaseDot)
        this.reefStop = null;
      if (!this.reefStop && into < bowOn) {
        if (clearHullStep) { nx = xx; nz = zz; }
        else if (sailable({ x: xx, z: h.z }, hull)) nx = xx;
        else if (sailable({ x: h.x, z: zz }, hull)) nz = zz;
      }
      // Do not creep across the last fraction of a step as thrust rebuilds.
      // A glancing but completely blocked hull may turn farther out immediately.
      if (!this.reefStop && normal && into > 0 && nx === h.x && nz === h.z)
        this.reefStop = { ...normal, releaseDot: Math.min(bowOn, into - 1e-8) };
      if (this.reefStop) j.boat.speed = 0;
      h.vx = (nx - h.x) / DT;
      h.vz = (nz - h.z) / DT;
      h.x = nx;
      h.z = nz;
      h.y = OCEAN_Y + 0.31 + 0.055 * Math.sin(s.tick * 0.055);
      h.speed = Math.hypot(h.vx, h.vz);
      // A blocked cardinal slide can legally choose the original position.
      // A stationary hull cannot bank full forward momentum against a reef.
      // Leave a genuine sliding/tangential step and ordinary coasting alone.
      if (j.mooring || (!clearHullStep && h.speed < 0.001))
        j.boat.speed = Math.min(j.boat.speed, h.speed);
      paySkiffTrim(s,driven,j.equipment.charm===5,DT);
      h.locomotion = "helm";
      j.boat = { x: h.x, z: h.z, yaw: h.yaw, speed: j.boat.speed };
    } else {
      const v = 6.1 + 1.65 * mag;
      this.seaVX = approach(this.seaVX, u.x * v + j.wind.x, 0.2);
      this.seaVZ = approach(this.seaVZ, u.z * v + j.wind.z, 0.2);
      const nx = h.x + this.seaVX * DT,
        nz = h.z + this.seaVZ * DT;
      if (
        nx <= SEA_BOUNDS.minX + 0.65 ||
        nx >= SEA_BOUNDS.maxX - 0.65 ||
        nz <= SEA_BOUNDS.minZ + 0.65 ||
        nz >= SEA_BOUNDS.maxZ - 0.65
      ) {
        this.finishGlide();
        return;
      }
      h.x = nx;
      h.z = nz;
      h.vx = this.seaVX;
      h.vz = this.seaVZ;
      h.speed = Math.hypot(h.vx, h.vz);
      h.stamina = Math.max(
        0,
        h.stamina - DT * (j.equipment.charm === 4 ? 7.3 : 8.3),
      );
      j.glideAltitude = Math.max(0.74, j.glideAltitude - 0.043 * DT);
      const ring = GLIDE_RINGS.find((r) => near(r, h, r.reach));
      if (ring && this.lastRing !== ring.id) {
        h.stamina = Math.min(100, h.stamina + 17);
        j.glideAltitude = Math.min(GLIDE_CEILING, j.glideAltitude + THERMAL_RISE);
        this.lastRing = ring.id;
        mark(j, "thermal:" + ring.id);
        this.emit("updraft", "world", "hero", h, OCEAN_Y + j.glideAltitude);
        this.say("借到一股上升风，伞翼又轻了。", 1.1);
      }
      h.y = OCEAN_Y + j.glideAltitude + 0.06 * Math.sin(s.tick * 0.047);
      h.locomotion = "glide";
      if (h.stamina <= 0) {
        this.finishGlide(true);
        return;
      }
    }
    h.grounded = !j.gliding;
    j.room = j.gliding ? "五色伞航线" : "连续海域";
    this.syncCtx();
    if (s.tick % 10 === 0) this.uiVersion++;
    if (s.tick % 90 === 0) this.saveRevision++;
  }
  private canPracticeMoon() {
    const j=this.journey;
    return j.island==="moon-shell"&&j.clears.includes("moon-shell")&&
      j.keys.includes("moon-shell")&&j.skills.includes("break");
  }
  protected enter() {
    const s = this.state,
      j = this.journey,
      id = j.island;
    if (!outer(id)) return;
    const idx = OUTER.indexOf(id);
    if (idx > j.keys.length) {
      this.say("石门需要上一枚钥印。码头和岛上的步道仍可自由通行。");
      return;
    }
    delete s.campReturn;
    this.ret = p2(s.hero);
    this.safe = p2(s.hero);
    this.resetMoves();
    const rematch=this.canPracticeMoon();
    if(rematch){s.moonRematch=true;this.moonRematchBeat={windBeat:j.windBeat,ordinaryBeat:j.ordinaryBeat};}
    j.region = "arena";
    j.encounter = "boss";
    j.travel = "foot";
    j.room = rematch?"拍浪蟹练习再战":bossLabel(id);
    if(!rematch)j.attempts[id] = (j.attempts[id] || 0) + 1;
    s.defeated = !rematch&&j.clears.includes(id);
    s.claimed = j.keys.includes(id);
    s.attempts = j.attempts[id]??0;
    this.clearLayer("arena", WORLD.arena.spawn);
    if (s.boss) {
      s.boss.maxHp = s.boss.hp = BossHP[idx];
      s.boss.id = id === "red-maple" ? "red-fox" : LOOKS[idx];
      s.boss.look = LOOKS[idx];
      if(rematch)s.boss.foeArmor=newFoeArmor("crab-shell");
      else this.shieldArmor = id === "moon-shell" ? 2 : 0;
      if (id === "red-maple") {
        const q = pawn({ x: 4.3, z: 1.88 }, 63, -Math.PI / 2);
        q.id = "gold-fox";
        q.look = "maple-gold";
        s.adds = [q];
        this.extraEnt = { pawn: q, role: "boss" };
        this.ecs.add(this.extraEnt);
      }
    }
    s.hero.locomotion = "ground";
    this.emit("enter", "world", "hero", s.hero, 0);
    this.say(
      rematch?"练习再战·无奖励。仍可从西侧双灯退出。":id === "purple-bell"
        ? "锤起时绕到钟后；钟声扑近时可闪避或举潮盾。西侧双灯可撤退。"
        : bossLabel(id) + " · 西侧双灯之间可随时撤退。",
    );
    this.saveRevision++;
    this.syncCtx();
  }
  private restoreMoonRhythm(j:Journey) {
    const saved=this.moonRematchBeat;
    if(!saved)return;
    for(const k of ["windBeat","ordinaryBeat"] as const){
      if(saved[k]===undefined)delete j[k];
      else j[k]=saved[k];
    }
  }
  private campReturnReference(): V2 {
    const s = this.state,
      j = this.journey,
      h = s.hero;
    if (j.region === "arena") return p2(this.ret);
    if (j.region === "land" && walkable(j.island, h, 0.32, j.flags)) return p2(h);
    if (walkable(j.island, this.safe, 0.32, j.flags)) return p2(this.safe);
    return p2(ARCHIPELAGO[j.island].dock.land);
  }
  protected onHeroDeadStep() {
    const s = this.state,
      j = s.journey;
    if (!j) return;
    const h = s.hero,
      duration = Math.max(1, h.phaseDuration || CAMP_FADE_OUT_TICKS),
      target =
        s.campReturn?.phase === "fade-out" && s.campReturn.target.island === j.island
          ? s.campReturn.target
          : selectCampRespawnTarget(j.island, this.campReturnReference(), j.flags),
      age = Math.min(duration, Math.max(0, h.phaseT));
    s.campReturn = {
      phase: "fade-out",
      age,
      duration,
      opacity: campFadeOutOpacity(age, duration),
      target,
    };
    this.uiVersion++;
  }
  protected exit(defeat = false) {
    if (!this.state.journey) return super.exit(defeat);
    const s = this.state,
      h = s.hero,
      j = this.journey;
    const rematch = s.moonRematch;
    if (rematch) this.restoreMoonRhythm(j);
    if (defeat) {
      if (j.assist && !rematch) j.blessing = Math.min(3, j.blessing + 1);
      const target =
        s.campReturn?.phase === "fade-out" && s.campReturn.target.island === j.island
          ? s.campReturn.target
          : selectCampRespawnTarget(j.island, this.campReturnReference(), j.flags);
      const campPos = { x: target.x, z: target.z };
      h.hp = h.maxHp;
      h.stamina = h.maxStamina;
      h.hitFlash = 0;
      h.poseHold = 0;
      this.tea = j.teaMax;
      j.ember = 0;
      j.projectiles = [];
      delete s.deckReturn;
      delete s.fishingApproach;
      delete s.moonRematch;
      this.visit(target.island, campPos, target.yaw, false);
      h.hp = h.maxHp;
      h.stamina = h.maxStamina;
      j.room = roomAt(target.island, campPos);
      this.harmTick = s.tick;
      this.respawnGuardUntil = s.tick + CAMP_RESPAWN_GUARD_TICKS;
      s.campReturn = {
        phase: "fade-in",
        age: 0,
        duration: CAMP_FADE_IN_TICKS,
        opacity: 1,
        target,
      };
      this.emit("retreat", "world", "hero", campPos, groundHeight(target.island, campPos));
      this.say(`已平安回到${target.label}。生命、体力与茶壶都已补满，素材与进度已保留。`, 3.2);
      this.uiVersion++;
      this.saveRevision++;
      return;
    }
    delete s.campReturn;
    const pos = p2(this.ret);
    this.visit(j.island, pos, -Math.PI / 2, false);
    this.emit("retreat", "world", "hero", pos, groundHeight(j.island, pos));
    this.say("已退回入场前的石门，试场的招式不会跟出来。");
  }
  private candidate(): WorldSite | null {
    const j = this.journey,
      h = this.state.hero;
    if (j.region !== "land") return null;
    const arr = ARCHIPELAGO[j.island].sites
      .filter((p) => p.kind !== "ring" && len(p, h) <= p.reach)
      .filter((p) => p.kind !== "trade" || outer(j.island) && keeperApproach(this.state,j.island,p))
      .filter(
        (p) =>
          !(p.kind === "puzzle" && j.island === "wind-lantern" &&
            (j.keys.length !== 5 || j.flags.includes("puzzle:wind-lantern"))) &&
          !(p.kind === "resource" && (j.gathered.includes(j.island) ||
            j.equipment.charm === 0 && !forageWalkway(j.island,h,p,j.flags))) &&
          !(p.kind === "rest" && j.island === "red-maple" && !canEnterMapleSpringRest(this.state)) &&
          !(p.kind === "chest" && j.flags.includes("chest:" + j.island)),
      );
    arr.sort((a, b) => len(a, h) / a.reach - len(b, h) / b.reach);
    if (arr.length) return arr[0];
    // Only fall back to the longer gather reach: never steal another site's
    // ordinary E/touch action or an active reader's page button.
    if (j.equipment.charm !== 0 || !outer(j.island) || j.gathered.includes(j.island) ||
        !h.grounded || j.transition || j.travel !== "foot") return null;
    const r = siteOf(j.island, "resource");
    if (!r) return null;
    const d = len(h,r);
    return d > r.reach && d <= r.reach+CLOVER_FORAGE_BONUS &&
      forageWalkway(j.island,h,r,j.flags) && !keeperSpeech(this.state) ? r : null;
  }
  syncCtx() {
    const s = this.state;
    if (!s?.journey) {
      if (s) super.syncCtx();
      return;
    }
    const j = s.journey,
      h = s.hero;
    const previous = s.context;
    s.context = null;
    const put = (id: string, label: string, detail: string, p: V2) =>
      (s.context = { id, label, detail, x: p.x, z: p.z });
    if (j.region === "arena") {
      if (near(h, WORLD.arena.exit, 1.05))
        put(
          "return",
          j.encounter === "field" ? "返回主路" : "离开试场",
          j.encounter === "field"
            ? "西侧双灯 · 返回练习旗"
            : "西岸双灯 · 返回石门",
          WORLD.arena.exit,
        );
      // The first seal must not wait for the Moss King's remaining fall animation.
      // Keep the authored grace period for every other encounter.
      const fallenMossKing =
        s.defeated && isMorningStory(s) && s.boss?.phase === "dead" && s.boss.hp === 0;
      if (
        !s.moonRematch &&
        j.encounter !== "field" &&
        j.clears.includes(j.island as OuterId) &&
        !j.keys.includes(j.island as OuterId) &&
        near(h, WORLD.arena.reward, 1.15) &&
        (!s.boss || s.boss.phase !== "dead" || s.boss.phaseT > 32 || fallenMossKing)
      )
        put(
          "reward",
          "拾取钥印",
          bossLabel(j.island) + " · 缝上伞布",
          WORLD.arena.reward,
        );
      return;
    }
    if (j.region === "sea") {
      if (this.transfer) return;
      if (j.gliding) {
        const land = islandAt(h);
        if (land && walkable(land, h, 0.32, j.flags))
          put("land-glide", "收伞落岸", NAMES[land], h);
      } else {
        const id = this.reachedDock(h);
        if (id === "lighthouse-center" && j.keys.length < 5) {
          put(
            "dock-sealed:" + id,
            "查看泊位印锁",
            "中心泊位尚未开放 · 还缺 " + (5 - j.keys.length) + " 枚钥印",
            ARCHIPELAGO[id].dock.water,
          );
        } else if (id)
          put(
            "dock-in:" + id,
            "靠岸下船",
            NAMES[id] + (j.mooring ? " · 已搭缆，再给舵可离开" : " · 松舵搭缆"),
            ARCHIPELAGO[id].dock.water,
          );
      }
      return;
    }
    j.room = roomAt(j.island, h);
    const p = this.candidate();
    if (!p || h.phase === "rest") return;
    const tag = j.island,
      idx = OUTER.indexOf(tag as OuterId);
    let label = p.label,
      detail = NAMES[tag] + " · " + j.room;
    switch (p.kind) {
      case "sign": {
        if(j.travel!=="foot"||j.transition) return;
        const before = previous?.id===p.id ? previous.paper : undefined;
        const fold = before && before!=="ready" ? before : len(h,p)<=WIND_SIGN.automatic ? "auto" : "ready";
        const reading = fold==="auto" || fold==="open";
        s.context={id:p.id,label:fold==="open"?WIND_SIGN.close:p.label,detail:reading?WIND_SIGN.line:detail,
          x:p.x,y:groundHeight(tag,p)+WIND_SIGN.headY,z:p.z,paper:fold};
        return;
      }
      case "dock":
        label = "扬帆出港";
        break;
      case "skirmish":
        label = j.flags.includes("field:" + tag)
          ? "查看练习旗"
          : "进入小怪试手";
        break;
      case "boss":
        label = this.canPracticeMoon()?"练习再战·无奖励":
          idx > j.keys.length
            ? "查看门上的钥槽"
            : j.keys.includes(tag as OuterId)
              ? "重访试场"
              : "进入首领试场";
        break;
      case "rest":
        label = "歇脚补茶";
        if(tag==="wind-lantern")detail=h.z<p.z-.045?"从长椅正面坐下":"守夜蟹歇脚台 · 坐下补给并存盘";
        else if(tag==="red-maple")detail="蒸汽枫泉 · 坐憩回满生命体力暖茶并存盘";
        break;
      case "resource":
        label = "采集" + p.label;
        break;
      case "trade":
        label = "与" + p.label + "交谈";
        break;
      case "chest":
        label = j.flags.includes("puzzle:" + tag) ? "开启纸匣" : "查看纸匣";
        break;
      case "updraft":
        label = j.keys.length === 5 ? "借风起飞" : "观察上升气流";
        break;
      case "lighthouse":
        label =
          j.ending === "unlit" && j.keys.length === 5 ? "点亮灯塔" : "查看灯座";
        break;
      case "postcard":
        label = j.ending === "unlit" ? "拾看漂流瓶" : "写张明信片";
        break;
      case "puzzle":
        label = tag === "wind-lantern" ? p.label : tag === "purple-bell" ? "敲" + p.label : "查看" + p.label;
        break;
    }
    put(p.id, label, detail, p);
  }
  interact() {
    trackWorldInteraction(this.state,()=>this.commitWorldInteraction());
  }
  private sayKeeper(l:KeeperSpeech){
    const q=l.speaker,h=this.state.hero;
    const e=this.emit("npc-talk","world","hero",q,groundHeight(l.island,q)+.86,unit(h.x-q.x,h.z-q.z),l.page);
    e.sourceId=l.asset;e.targetId="hero";
  }
  private commitWorldInteraction() {
    const s = this.state,
      j = s.journey;
    if (!j) {
      super.interact();
      return;
    }
    const spring = activeMapleRest(s);
    if (spring) {
      const h = s.hero, rise = h.phaseDuration - MAPLE_SPRING_REST.standTicks;
      if (h.phaseT >= 1 && h.phaseT < rise) {
        if (spring.seatedTick === undefined) {
          // An explicit early exit leaves both feet at their real dry approach point.
          phase(h,"idle",1);
          this.edgeAT=this.edgeDO=0;
        } else {
          h.phaseT = rise;
          h.progress = rise / h.phaseDuration;
        }
      }
      return;
    }
    this.syncCtx();
    const c = s.context,current=keeperSpeech(s),explicitPage=consumeKeeperPage(s);
    // An explicit pager always pages. An ordinary E belongs to the dialogue unless
    // the player has walked over to a different physical site (e.g. the next-door
    // Red Maple bench). In that case put the paper away and run only the chosen site.
    if(current){
      if(explicitPage||!c||c.id==="trade"){
        if(advanceKeeperSpeech(s)==="page")this.sayKeeper(current);
        return;
      }
      closeKeeperSpeech(s);
    }
    if (!c) return;
    if (j.region === "sea") {
      if (c.id === "land-glide") {
        this.finishGlide();
        return;
      }
      const id = this.reachedDock(s.hero);
      if (id) {
        if (id === "lighthouse-center" && j.keys.length < 5) {
          this.say(
            "中心泊位的五印锁还差 " +
              (5 - j.keys.length) +
              " 枚钥印。外岛码头都已开放，小舟可以绕岛航行。",
          );
          return;
        }
        const d = ARCHIPELAGO[id].dock;
        delete j.mooring;
        this.helmWasDriven = false;
        this.transfer = {
          kind: "land",
          island: id,
          from: p2(s.hero),
          to: p2(d.land),
          sy: s.hero.y,
          ey: id==="moon-shell"?moonShoeStart(d.land.x,d.land.z):groundHeight(id, d.land),
          age: 0,
          yaw: d.yaw + Math.PI,
        };
        j.transition = { kind: "land", progress: 0, ...(id==="moon-shell"?{moonQuay:true as const}:{}) };
        s.context = null;
      }
      return;
    }
    if (j.region === "arena") {
      if (c.id === "return") {
        this.exit();
        return;
      }
      if (!s.moonRematch&&c.id === "reward" && outer(j.island) && grantSeal(j, j.island)) {
        s.claimed = true;
        this.emit("claim", "world", "hero", WORLD.arena.reward, 0.45);
        this.say(
          "收好第" +
            j.keys.length +
            "枚钥印，伞上添了一片布。学会" +
            SKILL_NAMES[j.keys.length - 1] +
            "。",
          4,
        );
        this.saveRevision++;
        this.syncCtx();
      }
      return;
    }
    const p = this.candidate();
    if (!p) return;
    const id = j.island;
    if(p.kind!=="trade") closeKeeperSpeech(s);
    switch (p.kind) {
      case "sign":
        // First press also holds an automatically unfolded sheet; a second folds it away.
        // A dismissed sheet cannot pop back up until the hero leaves this physical site.
        c.paper=c.paper==="open" ? "dismissed" : "open";
        this.syncCtx();
        return;
      case "dock":
        this.sail();
        return;
      case "boss":
        this.enter();
        return;
      case "skirmish":
        if (outer(id)) this.enterField(id);
        return;
      case "rest":
        if(id==="wind-lantern"){
          const h=s.hero,d=len(h,p);
          if(j.travel!=="foot"||j.transition||!h.grounded||!["idle","walk"].includes(h.phase))return;
          // Only a genuinely clear approach from the front, never a pull
          // through the backboard. The fixed step still owns every foot move.
          const n=Math.ceil(d/.06);
          for(let k=0;k<=n;k++){
            const t=n?k/n:1;
            if(h.z<p.z-.045||!walkable(id,{x:h.x+(p.x-h.x)*t,z:h.z+(p.z-h.z)*t},.32,j.flags)){
              this.say("请从歇脚台正面坐下。");return;
            }
          }
          this.restSeat=p2(p);
          phase(h,"rest",WIND_REST.duration);
          s.windRest={epoch:s.epoch,actionId:h.actionId};
          this.syncCtx();
          return; // The refill and save belong to the physically seated tick.
        }
        if(id==="red-maple"){
          if(!canEnterMapleSpringRest(s))return;
          const h=s.hero;
          this.hxz={x:0,z:0};
          this.restSeat={...MAPLE_SPRING_REST.seatAnchor};
          phase(h,"rest",MAPLE_SPRING_REST.duration);
          s.mapleRest={epoch:s.epoch,actionId:h.actionId,startedTick:s.tick};
          this.syncCtx();
          return; // No refill or checkpoint until the actual grounded seat settles.
        }
        // Free exploration has no furniture KCC. Do not pull a pre-existing
        // overlapping avatar through a real slab to commit a seated reward.
        if(id==="moon-shell"&&overFishingStone(s.hero.x,s.hero.z)){
          this.say("先绕到石凳外侧，再歇脚。");return;
        }
        s.fishingApproach = id==="moon-shell" ? fishingApproach(s.hero) : undefined;
        this.restSeat = s.fishingApproach ?? p2(p);
        phase(s.hero, "rest", 80+(s.fishingApproach?Math.max(0,gatherTick(s.fishingApproach)-37):0));
        s.hero.hp = s.hero.maxHp;
        s.hero.stamina = 100;
        this.tea = j.teaMax;
        this.lookout = true;
        this.say("歇脚喝茶。生命、体力与茶壶都已补满。");
        break;
      case "resource":
        if (outer(id)) {
          const txt = gather(j, id);
          if (txt) {
            this.emit("pickup", "world", "hero", p, groundHeight(id, p) + 0.45);
            this.say(txt + "。这个节点采空后不会再长。");
          }
        }
        break;
      case "trade":
        if (outer(id) && ["idle","walk"].includes(s.hero.phase)) {
          const log = j.keeperTalk, heard = log?.spokenTo.includes(id);
          const contact = heard ? "repeat" : log?.fromStart ? "first" : "unknown";
          const t = exchange(j, id);
          this.sayKeeper(speakAtTrade(s,id,p,t,j.tradeStep,contact));
          // This branch actually opened speech. A mere landing, a blocked input
          // and a page advance do not count. Older diaries start a partial log.
          if (!heard) (j.keeperTalk ??= {fromStart:false,spokenTo:[]}).spokenTo.push(id);
          this.say(
            t
              ? "换到了「" + t + "」。"
              : j.tradeStep === 6
                ? "五岛换物已完成。"
                : "换物下一站：" +
                  NAMES[[...OUTER, "morning-moss"][j.tradeStep] as IslandId] +
                  "。",
          );
          if (id === "red-maple" && j.tradeStep >= 3)
            mark(j, "sugar:red-maple");
        }
        break;
      case "puzzle":
        if (outer(id)) this.solve(p, id);
        break;
      case "chest":
        if (!j.flags.includes("puzzle:" + id)) {
          this.say(id !== "morning-moss" ? "绳扣还锁着。附近的机关也许能打开它。"
            : j.skills.includes("wind") ? "绳头系在瀑帘上。朝那团纸雾挥出回风斩。"
              : "绳扣上是回风印。先去苔冠斗场取印，再来开匣。");
          break;
        }
        if (mark(j, "chest:" + id)) {
          j.crystals += 7;
          const picked=this.emit("pickup", "world", "hero", p, groundHeight(id, p) + 0.5);
          picked.sourceId="chest:"+id;picked.targetId="hero";
          this.say("掀开纸匣，涟漪晶 +7。");
        }
        break;
      case "updraft":
        if (!this.launchGlide()) {
          if (!j.skills.includes("glide") || j.keys.length < 5) {
            this.say("伞上还缺布。还差 " + (5 - j.keys.length) + " 枚钥印才能起飞，步道不受影响。");
          } else if (s.hero.stamina < MIN_STAMINA.glide) {
            this.say("伞布已经缝齐。先歇口气，体力回到 " + MIN_STAMINA.glide + " 再起飞。");
          } else {
            this.say("脚下还没对准风眼，靠近上升气流再展伞。");
          }
        }
        break;
      case "lighthouse":
        if (j.keys.length < 5) {
          this.say(
            "灯座亮着 " + j.keys.length + "/5 道纹。带齐五枚钥印就能点灯。",
          );
          break;
        }
        if (j.ending === "unlit") {
          j.ending = "lit";
          mark(j, "beacon-lit");
          this.emit("ending", "hero", "world", p, 1.25);
          this.say("灯芯亮起来，五艘纸船驶进港湾。海边还有一只漂流瓶。", 4);
        } else this.say("灯塔正为返航的纸船照路。");
        break;
      case "postcard":
        if (j.ending === "unlit")
          this.say("漂流瓶里有张空白明信片。等灯塔亮了再打开。");
        else if (j.ending === "lit") {
          this.postApproachArmed = false; // Cancel may reopen by hand, not by hovering on the rim.
          mark(j, "postcard-open");
          stampPostcardOpening(s);
          this.say("明信片已经摊开：在手记里选苔跳怪或折纸船。");
        } else this.say("写好的明信片已经寄出，仍可继续出海。");
        break;
    }
    this.saveRevision++;
    this.syncCtx();
  }
  dismissTrailNotice() {
    const c=this.state.context;
    if(c?.id!==WIND_SIGN.id || (c.paper!=="open" && c.paper!=="auto")) return;
    c.paper="dismissed";this.syncCtx();
  }
  protected override clearLayer(mode: WorldMode, at: V2) {
    if(this.state.context?.paper)this.state.context=null;
    // Release before changing epoch, including same-island re-entry and save import.
    releaseFieldCast(this.state);
    super.clearLayer(mode, at);
  }
  private enterField(id: OuterId) {
    const s = this.state,
      j = this.journey,
      i = OUTER.indexOf(id);
    if (j.flags.includes("field:" + id)) {
      this.say("练习旗已经收起，这里的涟漪晶不能重复领取。");
      return;
    }
    delete s.campReturn;
    this.ret = p2(s.hero);
    this.safe = p2(s.hero);
    this.resetMoves();
    j.region = "arena";
    j.encounter = "field";
    j.travel = "foot";
    j.room = FIELD_NAMES[i];
    s.defeated = false;
    s.claimed = false;
    this.clearLayer("arena", WORLD.arena.spawn);
    const first = s.boss!;
    first.look = first.id = FIELD_FOES[i][0];
    first.maxHp = first.hp = 24 + i * 4;
    if(id==="purple-bell")first.foeArmor=newFoeArmor("bell-skirt");
    const q = pawn({ x: 4.4, z: 2.2 }, 21 + i * 4, -Math.PI / 2);
    q.id = q.look = FIELD_FOES[i][1];
    if(id==="wind-lantern")q.foeArmor=newFoeArmor("wind-shield");
    s.adds = [q];
    this.extraEnt = { pawn: q, role: "boss" };
    this.ecs.add(this.extraEnt);
    if(isMossPractice(s))advanceFieldCast(s);
    else advanceFixedFieldCast(s);
    s.hero.locomotion = "ground";
    this.emit("enter", "world", "hero", s.hero, 0);
    this.say(
      "两面练习旗 · " + FIELD_NAMES[i] + "。原路可撤退，胜利不是通行条件。",
    );
    this.syncCtx();
  }
  protected override worldGripLift(h:Pawn){return chimeGripLift(this.state,h);}
  protected override worldSwordContact(h:Pawn,age:number){
    const s=this.state,j=s.journey,cut=sweepChime(s,h,age);
    if(cut){this.solve(cut.site,"purple-bell",cut);this.saveRevision++;return true;}
    if(j?.island!=="purple-bell"||j.region!=="land"||!h.normalCut||j.flags.includes("purple-wall-open"))return false;
    if(s.events.some(e=>e.targetId===FOLD_WALL_ID&&e.kind==="blade-cover"&&e.bladeActionId===h.actionId))return false;
    const site=siteOf(j.island,"puzzle"),touch=site&&foldBladeTouch(site,h,age,j.equipment.weapon===3);
    if(touch){
      const e=this.foldWallRebound(touch,touch.y,{x:touch.nx,z:touch.nz});
      e.bladeActionId=h.actionId;e.bladeContactAge=touch.t;
    }
    return false; // Preserve the three bells' own independent steel/phrase resolution.
  }
  private foldWallRebound(p:V2,y:number,normal:V2){
    const e=this.emit("blade-cover","hero","world",p,y,normal);
    e.sourceId="hero";e.targetId=FOLD_WALL_ID;return e;
  }
  private ringChime(p:WorldSite, direct:boolean,result?:ChimeResult,cut?:ChimeBladeContact){
    const n=p.order;
    if(n!==1&&n!==2&&n!==3)return;
    const h=this.state.hero, a=cut?.point??chimeContact(p,n,direct?h:undefined);
    const e=this.emit(direct?"chime-strike":"chime-recall",direct?"hero":"world","world",a,a.y,
      direct?unit(a.x-h.x,a.z-h.z):{x:0,z:1},n-1);
    if(cut){e.bladeActionId=h.actionId;e.bladeContactAge=cut.age;e.bladeHilt=cut.hilt;e.normalCut=h.normalCut;}
    e.targetId=p.id;e.sourceId=direct?"hero":"echo-chamber";if(result)e.chimeResult=result;
  }
  private tickChimes(){
    const s=this.state,j=this.journey,q=this.chimeEcho;if(!q)return;
    if(j.region!=="land"||j.island!=="purple-bell"||q.epoch!==s.epoch){this.chimeEcho=null;return;}
    while(q.next<3 && s.tick-q.start>=CHIME_BEATS[q.next]){
      const site=ARCHIPELAGO["purple-bell"].sites.find(p=>p.kind==="puzzle"&&p.order===q.next+1);
      if(site)this.ringChime(site,false);
      q.next++;
    }
    if(q.next===3)this.chimeEcho=null;
  }
  private loosenedChest(id:OuterId) {
    // The rope snap is at the shared chest, not at a remote lever or wind cast.
    // This observation is only emitted from the completed unlock branches.
    const at=siteOf(id,"chest");if(!at)return;
    const e=this.emit("chest-rope","world","world",at,groundHeight(id,at)+.42);
    e.sourceId="puzzle:"+id;e.targetId="chest:"+id;
  }
  private solve(p: WorldSite, id: OuterId,cut?:ChimeBladeContact) {
    const j = this.journey;
    if (id === "purple-bell") {
      const n=p.order;if(n!==1&&n!==2&&n!==3)return;
      const s=this.state,done=j.flags.includes("puzzle:"+id),want=(j.puzzles[id]||0)+1;
      this.chimeEcho=null; // Any real new strike takes immediate priority over the room echo.
      if(done){this.ringChime(p,true,"free",cut);this.say(p.label+"。钟门已开，仍可试音。",1.3);return;}
      if(n!==want){
        // A new low note can be the first note of the new phrase; no double-E tax.
        j.puzzles[id]=n===1?1:0;
        this.ringChime(p,true,"reset",cut);
        this.chimeEcho={epoch:s.epoch,start:s.tick,next:0};
        this.say(n===1?"上一句断了。这声低钟可作开头。":"这一声没接上。停一下，听回廊唱的那一句。",2.1);
      }else{
        j.puzzles[id]=n;
        this.ringChime(p,true,n===3?"complete":"progress",cut);
        if(n===3){if(mark(j,"puzzle:"+id))this.loosenedChest(id);this.say("第三声落下，纸匣的绳扣松开了。");}
        else this.say(n===1?"低钟先起，尾音正长。":"中钟接住了低音。",1.4);
      }
      return;
    }
    if (j.flags.includes("puzzle:" + id)) {
      this.say("机关已解开，纸匣不再上锁。");
      return;
    }
    if (id === "moon-shell") {
      if (this.state.tick % 220 < 118) {
        j.puzzles[id] = 1;
        if(mark(j, MOON_SLUICE_SOURCE)){
          const e=this.emit("moon-sluice","world","world",p,groundHeight(id,p)+.20);
          e.sourceId=MOON_SLUICE_SOURCE;e.targetId=MOON_SLUICE_TARGET;
          this.loosenedChest(id);
        }
        this.say("贝闸打开了，水正排出浅滩。回音贝洞的纸匣也解开了。");
      } else {
        rejectMoonSluice(this.state);
        this.say(MOON_SLUICE_HIGH_NOTE,2.7);
      }
      return;
    }
    if (id === "wind-lantern" && j.keys.length === 5 && j.skills.includes("glide")) {
      if(vaneAge(this.state)<0){startVane(this.state);this.say("撑稳五色伞，借风把木臂拨向塔镜。");}
      return;
    }
    this.say(
      id === "morning-moss"
        ? (j.skills.includes("wind") ? "纸雾挡着扣眼。这里用回风斩能把雾吹散。" : "瀑帘上的绳结要用回风斩解。先去苔冠斗场取印。")
        : id === "red-maple"
          ? (j.mapleFuse!==undefined?"火星已顺着引线跑向红叶亭。":"面向余烬灯盆挥刀。攒满三片枫叶，火环就能烧开红叶亭的纸藤。")
          : "风标缺了一张完整的伞翼，赢得五印后再试。",
    );
  }
  command(name: CampaignCommand, value?: string | number, slot?: ItemSlot) {
    const j = this.journey;
    let ok = false;
    if (name === "tone") {
      j.tone = j.tone === "wind" ? "tide" : "wind";
      ok = true;
    } else if (name === "assist") {
      j.assist = !j.assist;
      if (!j.assist) j.blessing = 0;
      ok = true;
    } else if (
      name === "volume" &&
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      j.volume = clamp(value, 0, 1);
      ok = true;
    } else if (name === "awaken" && awaken(j)) {
      this.tea = j.teaMax;
      ok = true;
    } else if (name === "craft" && slot && typeof value === "number")
      ok = craft(j, slot, value);
    else if (
      (name === "equip" || name === "hat") &&
      typeof value === "number"
    ) {
      const k = name === "hat" ? "hat" : slot;
      if (k && (j.owned[k].includes(value) || (k === "hat" && value === -1))) {
        const before=j.equipment[k];
        j.equipment[k] = value;
        if (before!==value) {
          const h=this.state.hero;
          this.emit("equip-change","hero","hero",h,h.y).equipment={slot:k,before,after:value};
        }
        ok = true;
      }
    } else if (
      name === "postcard" &&
      (value === "boat" || value === "moss") &&
      j.ending === "lit" &&
      j.flags.includes("postcard-open")
    ) {
      j.ending = "postcard";
      j.postcard = value;
      mark(j, "postcard-sent");
      ok = true;
    }
    if (ok) {
      this.uiVersion++;
      this.saveRevision++;
    }
    return ok;
  }
  private greatBell(b: Pawn) {
    const j = this.state.journey;
    return (
      b === this.state.boss &&
      b.look === "great-bell" &&
      j?.island === "purple-bell" &&
      j.encounter === "boss"
    );
  }
  protected dealt(d: number, b: Pawn, _p: V2) {
    if (this.greatBell(b) && bellRimRejects(this.state.bell, _p)) return 0;
    const j = this.journey,
      h = this.state.hero;
    const armor=this.state.moonRematch
      ? b===this.state.boss?b.foeArmor?.layers??0:0
      : this.shieldArmor;
    if (
      j.island === "moon-shell" &&
      armor > 0 &&
      b.phase === "windup" &&
      Math.abs(diff(b.yaw, angle(b, h))) < 0.95
    )
      return 0;
    return dealtDamage(d,j.equipment.weapon,j.tone);
  }
  protected tagOrdinaryReceipt(e:Feedback,b:Pawn){
    const s=this.state,j=this.journey;
    if(j.island!=="moon-shell"||j.encounter!=="boss"||b!==s.boss||b.id!=="crab-king")return;
    // Called by the steel path before recoil or a later pose can replace the evidence.
    const layers=s.moonRematch?b.foeArmor?.layers??0:this.shieldArmor;
    if(e.kind==="block"&&layers>0&&b.phase==="windup")e.moonShellCut="guarded";
    // An ordinary non-opening debit while plates remain is armored too.
    // A genuine pre-contact recovery opening keeps its existing gold label.
    if(layers>0&&e.health&&e.health.after<e.health.before&&!e.cutOpening)
      e.moonShellCut="guarded";
    if(e.health&&e.health.after<e.health.before&&s.moonRematch&&layers===0&&
       b.phase==="hurt"&&s.tick<(s.moonCrackedUntil??0))e.moonShellCut="exposed";
  }
  protected received(n: number) {
    const j = this.journey;
    return receivedDamage(n,j.equipment.armor,j.tone,j.assist,j.blessing);
  }
  protected defeat(b: Pawn) {
    const s = this.state,
      j = this.journey;
    if (b.phase === "dead") return;
    b.hp = 0;
    phase(b, "dead", 76);
    if (b === s.boss) {
      s.bell = null;
      s.cue = null;
      s.bossMove = null;
      this.jump = null;
    } else s.addCues = [];
    const survivor=[s.boss,...(s.adds??[])].find(a=>a&&awake(a));
    if(survivor){
      if(j.island==="red-maple" && j.encounter==="boss" && s.boss?.id==="red-fox" && s.adds?.[0]?.id==="gold-fox"){
        this.pendingFoxLament={survivor,fallen:b};
      }
      return;
    }
    if(s.moonRematch){
      delete s.moonCrackedUntil;
      s.defeated=true;
      j.projectiles=[];
      this.say("练习结束。不重复发印记或材料，可从西侧双灯返回。");
      return;
    }
    const id = j.island;
    if (!outer(id)) return;
    if (j.encounter === "field") {
      s.defeated = true;
      j.projectiles = [];
      if (mark(j, "field:" + id)) {
        const before=j.crystals;
        j.crystals += 3;
        trackFieldAward(s,before);
        this.emit("clear", "hero", "boss", b, 0.55);
        this.say("练习旗落下。涟漪晶 +3，西侧可返回主路。");
        this.saveRevision++;
      }
      return;
    }
    if (j.clears.includes(id)) return;
    s.defeated = true;
    if (!j.clears.includes(id)) j.clears.push(id);
    j.projectiles = [];
    this.emit("clear", "hero", "boss", b, 0.7);
    this.say(bossLabel(id) + "退下了。东坡的石座上落下一枚钥印。", 4);
    this.saveRevision++;
  }
  protected stagger(b: Pawn) {
    if (b === this.state.boss) {
      super.stagger(b);
      const remaining=(this.state.moonCrackedUntil??0)-this.state.tick;
      if(this.state.moonRematch&&remaining>0)b.phaseDuration=Math.max(b.phaseDuration,remaining);
      const m = this.state.bell;
      if (this.greatBell(b) && m) {
        b.phaseDuration = BELL.stunned;
        m.phase = "stunned";
        m.age = 0;
        m.duration = BELL.stunned;
        m.radius = 0;
        this.bellTouched = true;
      }
      return;
    }
    phase(b, "hurt", RULE.stun);
    this.state.addCues = [];
    this.twin.hit = true;
  }
  private plantBell(b: Pawn, h: Pawn) {
    const s = this.state,
      yaw = angle(b, h),
      side = (++this.bellPhrase % 2 ? 1 : -1) as 1 | -1;
    phase(b, "windup", BELL.tell, side === 1 ? 1 : 0);
    b.attackYaw = b.yaw = yaw;
    s.cue = null;
    s.bossMove = null;
    this.jump = null;
    this.bellTouched = false;
    s.bell = bellStart(b, yaw, side, b.actionId);
  }
  private meetBell(b: Pawn, h: Pawn, p: V2, u: V2) {
    const m = this.state.bell!;
    this.bellTouched = true;
    if (
      h.phase === "dodge" &&
      h.phaseT >= RULE.iframeFirst &&
      h.phaseT <= RULE.iframeLast
    ) {
      this.emit("whiff", "boss", "world", p, 0.085, u).sourceId = b.id;
      return;
    }
    // Guard the incoming ring, not the hull that a clapper hit may have moved.
    const faced = Math.abs(diff(h.yaw, angle(h, m.origin))) < 1.55,
      j = this.journey;
    if (
      h.phase === "guard" &&
      faced &&
      j.skills.includes("tide") &&
      h.phaseT < RULE.parry
    ) {
      const anchor = { ...m.clapper },
        rx = anchor.x - p.x,
        rz = anchor.z - p.z,
        ry = anchor.y - 0.32,
        rd = Math.hypot(rx, ry, rz) || 1,
        v = unit(rx, rz);
      this.emit("tide-parry", "hero", "boss", p, 0.32, {
        x: -u.x,
        z: -u.z,
      }).targetId = b.id;
      this.emit("reflect", "hero", "boss", p, 0.32, v).targetId = b.id;
      j.projectiles.push({
        id: ++this.projectileId,
        kind: "wave",
        source: b.id!,
        x: p.x,
        z: p.z,
        y: 0.32,
        vx: (rx / rd) * 5.7,
        vz: (rz / rd) * 5.7,
        vy: (ry / rd) * 5.7,
        resonator: anchor,
        radius: 0.17,
        ttl: 90,
        reflected: true,
      });
      h.stamina = Math.min(100, h.stamina + 7);
      return;
    }
    if (h.phase === "guard" && faced && h.stamina >= 10) {
      h.stamina -= j.tone === "tide" ? 7 : 10;
      this.regen = 32;
      this.emit("block", "hero", "boss", p, 0.32, {
        x: -u.x,
        z: -u.z,
      }).targetId = b.id;
      h.poseHold = 2;
      return;
    }
    this.hurtOrb(19, p, u, b.id!, 0.32);
  }
  private stepBellSonic(b: Pawn, h: Pawn, m: BellMeasure) {
    const o = m.origin, rad = BELL_SONIC.radius, covers = this.activeArenaCovers();
    const first = m.age === 1;
    if (first) m.sonic = BELL_SONIC.offsets.map(offset => ({ ...o, yaw: m.yaw + offset, alive: true }));
    if (!m.sonic) return;
    let hero: { p: V2; u: V2; within: number } | undefined;
    for (const lane of m.sonic) {
      if (!lane.alive) continue;
      const u = dir(lane.yaw), next = { x: o.x + u.x*m.radius, z: o.z + u.z*m.radius };
      const stepStart = { x: lane.x, z: lane.z };
      const muzzle = BELL.min - (BELL.max-BELL.min)/(BELL.wave-1);
      const from = first ? { x: o.x + u.x*muzzle, z: o.z + u.z*muzzle } : stepStart;
      // The very first stone sweep also covers the dead space before the muzzle.
      const skip = first ? muzzle / BELL.min : 0;
      let stoneT = Infinity, stone: (typeof covers)[number] | undefined;
      for (const cover of covers) {
        const t = bellSegmentContact(stepStart, next, cover, cover.r + rad);
        if (t !== null && t < stoneT) { stoneT = t; stone = cover; }
      }
      const touch = h.x >= FIELD.arenaSafeX && h.phase !== "dead"
        ? bellSegmentContact(from, next, h, WORLD.metrics.heroRadius + rad) : null;
      const heroT = touch === null ? Infinity : skip + (1-skip)*touch;
      const p = (t: number) => ({ x: stepStart.x + (next.x-stepStart.x)*t, z: stepStart.z + (next.z-stepStart.z)*t });
      if (stone && stoneT <= heroT) {
        const center = p(stoneT);
        const n = unit(center.x-stone.x, center.z-stone.z);
        const pt = { x: stone.x+n.x*stone.r, z: stone.z+n.z*stone.r };
        const ev = this.emit("cover-crash","boss","world",pt,0.32,n);
        ev.sourceId = b.id;
        ev.targetId = stone.id;
        lane.alive = false;
      } else if (touch !== null) {
        lane.alive = false;
        const impact = p(heroT);
        if (!hero || heroT < hero.within) hero = { p: impact, u, within: heroT };
      }
      lane.x = next.x;
      lane.z = next.z;
    }
    if (hero && !this.bellTouched) this.meetBell(b, h, hero.p, hero.u);
  }
  private moveBellGround(b: Pawn) {
    const moving=this.hasBellHullPulse(b);
    const p=this.moveFoe(b,0,0,(x,z)=>this.body.move("boss",x,z,-0.065));
    b.x=p.x;b.z=p.z;b.y=p.y;b.grounded=p.grounded;
    b.vx=moving?p.dx/DT:0;b.vz=moving?p.dz/DT:0;b.speed=Math.hypot(b.vx,b.vz);
  }
  protected override bossStep(b: Pawn, h: Pawn) {
    const s = this.state;
    if (!this.greatBell(b) || !awake(b)) {
      super.bossStep(b, h);
      return;
    }
    if (!s.bell) {
      if (
        (b.phase === "idle" || b.phase === "walk") &&
        this.wait <= 0 &&
        h.x > FIELD.arenaSafeX &&
        h.phase !== "dead" &&
        len(b, h) < 4.4
      )
        this.plantBell(b, h);
      else {
        super.bossStep(b, h);
        return;
      }
    }
    const m = s.bell!;
    if (b.phase === "windup" && b.phaseT >= BELL.tell) {
      phase(b, "active", BELL.wave);
      m.phase = "wave";
      m.age = 0;
      m.duration = BELL.wave;
      m.radius = 0;
    } else if (b.phase === "active" && b.phaseT > BELL.wave) {
      phase(b, "recover", BELL.open);
      m.phase = "open";
      m.age = 0;
      m.duration = BELL.open;
      m.radius = 0;
    } else if (
      (b.phase === "recover" || b.phase === "hurt") &&
      b.phaseT >= b.phaseDuration
    ) {
      s.bell = null;
      phase(b, "idle", 1);
      this.wait = 14;
      if(this.hasBellHullPulse(b)) this.moveBellGround(b);
      this.bellTouched = false;
      return;
    }
    m.age = b.phaseT;
    if (b.phase === "active" && b.phaseT >= 1) {
      m.radius = bellWaveRadius(b.phaseT);
      if (b.phaseT === 1) {
        const ev = this.emit(
          "bell-ring",
          "boss",
          "world",
          m.origin,
          0.07,
          dir(m.yaw),
          b.variant,
        );
        ev.sourceId = b.id;
        ev.radius = m.outerRadius;
      }
      this.stepBellSonic(b, h, m);
    }
    this.moveBellGround(b);
  }
  protected setCue(m: "slam" | "sweep", b: Pawn, h: Pawn) {
    if (this.greatBell(b)) {
      this.plantBell(b, h);
      return;
    }
    const id = this.journey.island;
    const me =
      id === "moon-shell" && this.aiTurn % 3 === 1
        ? "sweep"
        : id === "purple-bell" && this.aiTurn % 2
          ? "sweep"
          : m;
    if (b.id === "red-fox" && this.state.adds?.[0]?.id === "gold-fox") {
      const tell = Math.max(27,(me==="slam"?RULE.slamTell:RULE.sweepTell)-8);
      // Reserve the whole leaping/landing or sweeping motion, not only the hit counter.
      if (!this.mapleMayStart(b,tell+1,tell+(me==="slam"?RULE.slamActive:RULE.sweepLast)+FOX_GAP)) {
        this.setWalk(b,false);
        return;
      }
    }
    super.setCue(me, b, h);
    if (id === "purple-bell") b.phaseDuration += 10;
    if (id === "red-maple") b.phaseDuration = Math.max(27, b.phaseDuration - 8);
    if (id === "wind-lantern") b.phaseDuration += 3;
    if (id === "moon-shell" && me === "sweep"&&!this.state.moonRematch)
      this.shieldArmor = Math.min(2, this.shieldArmor + 1);
    if (this.journey.encounter === "field" && this.state.cue) {
      const c = this.state.cue,
        i = OUTER.indexOf(id as OuterId);
      b.phaseDuration = [34, 52, 57, 30, 37][i];
      if (c.kind === "slam") c.radius = [1.3, 1.2, 1.4, 1.18, 1.32][i];
      else c.radius = c.distance = [1.92, 2.24, 2.35, 2.03, 2.32][i];
    }
  }
  private fire(
    b: Pawn,
    kind: "bubble" | "wave" | "gust",
    offset: number,
    speed: number,
    radius: number,
  ) {
    const j = this.journey,base=this.cutBase(b),
      u = dir(b.attackYaw + offset);
    j.projectiles.push({
      id: ++this.projectileId,
      kind,
      x: base.x + u.x * 0.72,
      z: base.z + u.z * 0.72,
      y: kind === "wave" ? 0.32 : 0.62,
      vx: u.x * speed,
      vz: u.z * speed,
      radius,
      ttl: 112,
      reflected: false,
      source: b.id || "boss",
    });
  }
  private extra: ReturnType<Surface["addExtra"]> | null = null;
  private catchSecondary(b: Pawn, damage: number) {
    const s = this.state,
      h = s.hero,
      j = this.journey;
    if (h.x < FIELD.arenaSafeX || h.phase === "dead") return;
    const base=this.cutBase(b),u = unit(h.x - base.x, h.z - base.z),
      point = { x: h.x - u.x * 0.22, z: h.z - u.z * 0.22 },
      facing = Math.abs(diff(h.yaw, angle(h, base))) < 1.52;
    if (
      h.phase === "dodge" &&
      h.phaseT >= RULE.iframeFirst &&
      h.phaseT <= RULE.iframeLast
    ) {
      this.emit("whiff", "boss", "world", point, 0.1, u);
      return;
    }
    if (h.phase === "guard" && facing) {
      if (h.phaseT < RULE.parry) {
        this.emit("tide-parry", "hero", "boss", point, 0.85, u).targetId = b.id;
        this.stagger(b);
        return;
      }
      const n = j.tone === "tide" ? 8 : 12;
      if (h.stamina >= n) {
        h.stamina -= n;
        this.emit("block", "hero", "boss", point, 0.82, u).targetId = b.id;
        return;
      }
    }
    this.hurtOrb(damage, point, u, b.id || "field");
  }
  private twinStep() {
    const s = this.state,
      j = this.journey,
      b = s.adds?.[0],
      h = s.hero;
    if (!b) return;
    if (!this.extra) this.extra = this.body.addExtra(b, 0.65, 0.46);
    const br = this.twin;
    const role = b.look || "",
      roll = role === "moss-roller",
      pinch = role === "scissor-crab",
      pulse = echoBatField(s,b),
      lamp = role === "lantern-sprite",
      guard = role === "wind-guard";
    let vx = 0,
      vz = 0;
    const base=this.cutBase(b),yaw = angle(base, h),
      d = len(base, h);
    if (b.phase === "dead") return;
    if (b.phase === "hurt") {
      if (
        roll &&
        this.rollerCrash &&
        b.phaseT <= 6 &&
        s.tick - this.rollerCrash.at <= 6
      ) {
        const n = this.rollerCrash,
          v = (1 - b.phaseT / 7) * 1.65 * DT;
        vx = n.nx * v;
        vz = n.nz * v;
      }
      if (b.phaseT >= b.phaseDuration) {
        phase(b, "idle", 1);
        br.rest = 28;
      }
    } else if (b.phase === "windup") {
      const c = s.addCues?.[0];
      if (c) {
        c.progress = clamp(b.phaseT / b.phaseDuration, 0, 1);
        if (
          roll &&
          c.lane &&
          (len(c.lane.from, base) > 0.024 || b.phaseT >= b.phaseDuration)
        ) {
          c.lane = previewRoll(base, b.attackYaw, this.activeArenaCovers());
          c.origin = { ...c.lane.from };
          c.target = { ...c.lane.to };
          c.distance = c.radius = len(c.origin, c.target);
        }
      }
      if (b.phaseT >= b.phaseDuration) {
        phase(b, "active", roll ? 30 : guard ? 26 : 19);
        br.hit = false;
      }
    } else if (b.phase === "active") {
      const c = s.addCues?.[0],
        t = b.phaseT;
      if (roll && c?.lane) {
        const lane = c.lane,
          u = dir(b.attackYaw),
          left = Math.max(0, (lane.to.x - base.x) * u.x + (lane.to.z - base.z) * u.z);
        const step = Math.min(ROLL.speed * DT, left + (lane.near ? 0.04 : 0));
        vx = u.x * step;
        vz = u.z * step;
      } else if(pulse){
        if(t===ECHO_DIVE.fire)this.fire(b,"wave",0,4.15,.21);
        if(t>=ECHO_DIVE.first&&t<=ECHO_DIVE.last&&c?.lane){
          const u=dir(c.yaw),left=(c.lane.to.x-base.x)*u.x+(c.lane.to.z-base.z)*u.z;
          const stride=Math.min(Math.max(0,left),ECHO_DIVE.speed*DT);
          vx=u.x*stride;vz=u.z*stride;
        }
      } else if (pinch) {
        if (
          !br.hit &&
          t >= 5 &&
          t <= 13 &&
          c?.kind==="sweep" &&
          d < 2.04 + 0.32 &&
          Math.abs(diff(c.yaw, yaw)) <=
            0.66 + Math.asin(Math.min(0.6, 0.32 / d)) &&
          // The Crab can move off its locked warning; that does not move the fan.
          heroTouchesSweepFootprint(c,h)
        ) {
          br.hit = true;
          this.catchSecondary(b, 13);
        }
      } else if (guard) {
        if (!br.hit && t === 13 && c) {
          br.hit = true;
          this.emit("slam", "boss", "world", c.target, 0.03, dir(c.yaw));
          if (near(h, c.target, c.radius + 0.32)) this.catchSecondary(b, 16);
        }
      } else if (t === (b.id==="gold-fox"?FOX_GUST.release:4)) {
        if (lamp)
          for (const a of [-0.33, 0, 0.33]) this.fire(b, "gust", a, 2.38, 0.26);
        else {
          for (const a of FOX_GUST.offsets) this.fire(b, "gust", a, FOX_GUST.speed, FOX_GUST.radius);
        }
      }
      if (!roll && b.phase === "active" && t >= b.phaseDuration) {
        phase(b, "recover", pinch ? 36 : 42);
        s.addCues = [];
      }
    } else if (b.phase === "recover") {
      if (b.phaseT >= b.phaseDuration) {
        phase(b, "idle", 1);
        br.rest = 27;
      }
    } else if (h.x > FIELD.arenaSafeX) {
      b.yaw += clamp(diff(yaw, b.yaw), -0.105, 0.105);
      const distance = roll ? 4.7 : pinch ? 2.02 : guard ? 2.05 : 5.4;
      const last =
        roll && this.rollerCrash && s.tick - this.rollerCrash.at < 235
          ? this.rollerCrash
          : null;
      const seen = last ? previewRoll(b, yaw, this.activeArenaCovers()) : null;
      const detour = !!(
        last &&
        seen?.near?.id === last.cover &&
        len(seen.from, seen.to) < 1.1
      );
      const ready = --br.rest <= 0 && d < distance && !detour;
      const gold=b.id==="gold-fox", first=FOX_GUST.tell+FOX_GUST.release;
      // Gold's attack travels to the player's lane. Don't land a melee move in the
      // middle of their real roll/guard/walk-through window just because the muzzle is quiet.
      const laneTicks=gold ? Math.ceil(Math.max(0,d-.72+FOX_GUST.radius+WORLD.metrics.heroRadius)/FOX_GUST.speed/DT)+12 : 0;
      if (ready && (!gold || this.mapleMayStart(b,first,first+Math.max(FOX_GAP,laneTicks)))) {
        b.attackYaw = b.yaw = yaw;
        const dur = roll ? 36 : pinch ? 27 : guard ? 51 : lamp ? 52 : gold ? FOX_GUST.tell : 46;
        phase(b, "windup", dur, ++br.turn % 2);
        const c: CombatCue = {
          activeFirst: guard ? 13 : roll ? 1 : pinch ? 5 : 4,
          activeLast: guard ? 13 : roll ? 30 : pinch ? 13 : 4,
          kind: guard ? "slam" : "sweep",
          origin: p2(b),
          target: guard ? p2(b) : p2(h),
          yaw,
          radius: guard
            ? 1.66
            : roll
              ? 3.35
              : pinch
                ? 2.04
                : lamp
                  ? 5.15
                  : pulse
                    ? 8.5
                    : 7.81,
          distance: guard
            ? 0
            : roll
              ? 3.35
              : pinch
                ? 2.04
                : lamp
                  ? 5.15
                  : pulse
                    ? 8.5
                    : 7.81,
          halfAngle: guard
            ? Math.PI
            : pinch
              ? 0.66
              : roll
                ? 0.22
                : lamp
                  ? 0.42
                  : 0.2,
          progress: 0,
        };
        if(pulse)c.lane=previewRoll(base,yaw,this.activeArenaCovers());
        if (roll) {
          c.lane = previewRoll(b, yaw, this.activeArenaCovers());
          c.target = { ...c.lane.to };
          c.distance = c.radius = len(c.origin, c.target);
        }
        s.addCues = [c];
      } else if (ready) {
        // Already in casting range: wait neutrally, without closing the real gap between the blades.
        this.setWalk(b,false);
      } else if (detour && last) {
        // Once the player baits a real crash it steps around the same stump;
        // it must not repeatedly stagger/farm itself against an unchanged wall.
        const cover = WORLD.arena.covers.find((o) => o.id === last.cover)!;
        const n = unit(b.x - cover.x, b.z - cover.z),
          sg = Math.sign(diff(angle(cover, h), angle(cover, b))) || 1;
        vx = (sg * n.z + n.x * 0.07) * 1.99 * DT;
        vz = (-sg * n.x + n.z * 0.07) * 1.99 * DT;
        this.setWalk(b, true);
      } else if (d > (pinch || guard ? 1.55 : roll ? 2.0 : 3.45)) {
        const u = dir(
            yaw + (pinch ? 0.42 : lamp ? -0.35 : br.turn % 2 ? 0.3 : -0.3),
          ),
          speed = guard ? 1.52 : pinch ? 2.12 : 1.95;
        vx = u.x * speed * DT;
        vz = u.z * speed * DT;
        this.setWalk(b, true);
      } else this.setWalk(b, false);
    }
    const wasRolling = roll && b.phase === "active" && !!s.addCues?.[0]?.lane,
      from = p2(base),
      wanted = { x: base.x + vx+this.cutRecoil(b,"x"), z: base.z + vz+this.cutRecoil(b,"z") };
    const rollTouch =
      wasRolling &&
      !br.hit &&
      touchesRollingBody(from, wanted, h, this.activeArenaCovers()) &&
      (h.x - base.x) * Math.sin(b.attackYaw) +
        (h.z - base.z) * Math.cos(b.attackYaw) >=
        -0.025;
    const ghost =
      wasRolling &&
      h.phase === "dodge" &&
      h.phaseT >= RULE.iframeFirst &&
      h.phaseT <= RULE.iframeLast;
    const diving=pulse&&b.phase==="active"&&b.phaseT>=ECHO_DIVE.first&&b.phaseT<=ECHO_DIVE.last;
    let next = { ...wanted };
    for (const [other, r] of [
      [h, 1.025],
      [s.boss, 1.54],
    ] as const) {
      if (other && awake(other) && !(other === h && ghost)) {
        const dd = len(next, other);
        if (dd < r) {
          // A committed straight flight may stop at a solid body, not slide down
          // its side or push the player along a new course.
          if(diving){next={...from};break;}
          const n = unit(next.x - other.x || 0.01, next.z - other.z);
          next = { x: other.x + n.x * r, z: other.z + n.z * r };
        }
      }
    }
    const pos = this.moveFoe(b,next.x-base.x,next.z-base.z,(x,z)=>this.extra!.move(x,z,wasRolling));
    b.vx = (pos.x - b.x) * 60;
    b.vz = (pos.z - b.z) * 60;
    b.x = pos.x;
    b.z = pos.z;
    b.y = pos.y;
    b.speed = Math.hypot(b.vx, b.vz);
    b.grounded = pos.y < 0.09;
    if (wasRolling && b.phase === "active") {
      const c = s.addCues?.[0],
        lane = c?.lane;
      if (lane) lane.actor = { x: b.x, z: b.z };
      const hit = pos.cover;
      if (
        hit &&
        hit.nx * Math.sin(b.attackYaw) + hit.nz * Math.cos(b.attackYaw) < -0.12
      ) {
        this.rollerCrash = {
          cover: hit.id,
          nx: hit.nx,
          nz: hit.nz,
          at: s.tick,
        };
        phase(b, "hurt", ROLL.stun);
        s.addCues = [];
        br.hit = true;
        const e = this.emit("cover-crash", "world", "boss", hit, hit.y, {
          x: hit.nx,
          z: hit.nz,
        });
        e.sourceId = hit.id;
        e.targetId = b.id;
        if (
          j.island === "morning-moss" &&
          j.encounter === "field" &&
          hit.id === "stump-south" &&
          this.body.openArenaCover(hit.id)
        ) {
          (s.openedCovers ??= []).push(hit.id);
          const snap = this.emit("break", "boss", "world", hit, hit.y, {
            x: hit.nx,
            z: hit.nz,
          });
          snap.sourceId = b.id;
          snap.targetId = hit.id;
          this.say("枯桩被撞开了。南侧能穿行，北面的石板还在。", 2.1);
        }
      } else {
        if (rollTouch) {
          br.hit = true;
          this.catchSecondary(b, 12);
        }
        if (
          b.phase === "active" &&
          (b.phaseT >= ROLL.ticks ||
            (rollTouch && !ghost) ||
            (b.phaseT > 4 && len(this.cutBase(b),from)*60 < 0.28))
        ) {
          phase(b, "recover", 49);
          s.addCues = [];
        }
      }
    }
  }
  private hurtOrb(n: number, at: V2, u: V2, src: string, contactY?: number) {
    const s = this.state,
      h = s.hero;
    if (
      h.x < FIELD.arenaSafeX ||
      h.phase === "dead" ||
      h.hp <= 0 ||
      s.tick < this.respawnGuardUntil ||
      s.tick - this.harmTick < 28
    )
      return;
    this.harmTick = s.tick;
    const healthBefore=h.hp;
    h.hp = Math.max(0, h.hp - this.received(n));
    h.hitFlash = 0.19;
    if (h.phase === "attack" || h.phase === "charge")
      this.emit("interrupt", "boss", "hero", at, contactY ?? 0.88, u).sourceId =
        src;
    phase(h, h.hp ? "hurt" : "dead", h.hp ? 16 : CAMP_FADE_OUT_TICKS);
    if (h.hp === 0) this.onHeroDeadStep();
    const e = this.emit("hurt", "boss", "hero", at, contactY ?? 0.72, u);
    stampHealth(e,healthBefore,h.hp,"hero");
    e.sourceId = src;
    this.saveRevision++;
    return e;
  }
  private extraHit(b: Pawn, n: number, p: V2, kind: Outcome, y = 0.85) {
    const normal = unit(p.x - b.x, p.z - b.z),
      e = this.emit(kind, "hero", "boss", p, y, normal);
    e.targetId = b.id;
    const healthBefore=b.hp;
    b.hp = Math.max(0, b.hp - n);
    stampHealth(e,healthBefore,b.hp,b.id??"primary");
    b.hitFlash = 0.105;
    b.poseHold = 2;
    if (!b.hp) this.defeat(b);
    return e;
  }
  private shots() {
    const s = this.state,
      j = this.journey,
      h = s.hero,
      b = s.boss;
    if (!b || s.defeated) return;
    const id = j.island;
    if (
      awake(b) &&
      b.phase === "active" &&
      b.phaseT >= 1 &&
      this.lastWave !== b.actionId
    ) {
      this.lastWave = b.actionId;
      if (id === "moon-shell")
        for (const a of j.encounter === "field" ? [0] : [-0.35, 0, 0.35])
          this.fire(b, "bubble", a, 2.8, 0.28);
      if (id === "purple-bell" && j.encounter === "field")
        for (const a of [-0.13, 0.13]) this.fire(b, "wave", a, 3.2, 0.24);
      if (id === "wind-lantern")
        for (const a of j.encounter === "field"
          ? [-0.18, 0.18]
          : [-0.65, -0.29, 0, 0.29, 0.65])
          this.fire(b, "gust", a, 3.5, 0.24);
    }
    const all = [b, ...(s.adds || [])];
    for (const q of j.projectiles) {
      q.x += q.vx * DT;
      q.z += q.vz * DT;
      if (q.vy) q.y += q.vy * DT;
      q.ttl--;
      if (
        q.x < FIELD.arenaSafeX ||
        Math.abs(q.z) > 5.75 ||
        q.x > 8.2 ||
        this.activeArenaCovers().some((o) => isMapleGoldGust(q) ? !!mapleGoldGustBladeContact(q, o, o.r) : len(o, q) < o.r + q.radius)
      ) {
        q.ttl = 0;
        continue;
      }
      if (q.reflected && q.resonator) {
        const a = q.resonator,
          dx = q.x - a.x,
          dz = q.z - a.z,
          dy = q.y - a.y,
          d = Math.hypot(dx, dy, dz);
        if (d <= 0.19 + q.radius && awake(b)) {
          const p = {
            x: a.x + (dx / (d || 1)) * 0.19,
            z: a.z + (dz / (d || 1)) * 0.19,
          };
          this.extraHit(
            b,
            23,
            p,
            "reflect-contact",
            a.y + (dy / (d || 1)) * 0.19,
          );
          if (awake(b)) this.stagger(b);
          q.ttl = 0;
        }
        continue;
      }
      if (q.reflected) {
        const f = all.find((v) => awake(v) && len(v, q) < 0.79 + q.radius);
        if (f) {
          const impact=this.extraHit(f,23,q,"reflect-contact",q.y);
          if(q.source===ECHO_BAT_ID){impact.sourceId=q.source;impact.echoWaveId=q.id;}
          if(q.kind==="bubble"&&q.source==="crab-king"&&f.id==="crab-king")impact.crabBubbleReturnId=q.id;
          if (awake(f)) this.stagger(f);
          q.ttl = 0;
        }
        continue;
      }
      if (h.x < FIELD.arenaSafeX || h.phase === "dead") continue;
      const goldGust = isMapleGoldGust(q);
      const bladeHit = goldGust ? mapleGoldGustBladeContact(q, h, WORLD.metrics.heroRadius) : null;
      if (goldGust ? !bladeHit : !near(h, q, 0.32 + q.radius))
        continue;
      const hitAt = bladeHit ?? q;
      const u = unit(q.vx, q.vz),
        face = Math.abs(diff(h.yaw, Math.atan2(-u.x, -u.z))) < 1.55;
      if (
        h.phase === "dodge" &&
        h.phaseT >= RULE.iframeFirst &&
        h.phaseT <= RULE.iframeLast
      ) {
        q.ttl = 0;
        const evade=this.emit("whiff","boss","world",hitAt,q.y,u);
        if(q.source===ECHO_BAT_ID){evade.sourceId=q.source;evade.echoWaveId=q.id;}
        continue;
      }
      if (h.phase === "guard" && face) {
        if (h.phaseT < RULE.parry && j.skills.includes("tide")) {
          const foe = all.find((v) => v.id === q.source && awake(v)) || b,
            vel = unit(foe.x - q.x, foe.z - q.z);
          q.reflected = true;
          q.vx = vel.x * 5.7;
          q.vz = vel.z * 5.7;
          q.ttl = 90;
          h.stamina = Math.min(
            100,
            h.stamina + 7 + (j.equipment.charm === 1 ? 4 : 0),
          );
          const reflected=this.emit("reflect","hero","boss",q,q.y,vel);
          if(q.kind==="bubble"&&q.source==="crab-king"&&foe.id==="crab-king")reflected.crabBubbleReturnId=q.id;
          const parry=this.emit("tide-parry","hero","boss",q,q.y,{x:-u.x,z:-u.z});
          if(q.source===ECHO_BAT_ID){
            reflected.sourceId=parry.sourceId=q.source;
            reflected.targetId=parry.targetId=foe.id;
            reflected.echoWaveId=parry.echoWaveId=q.id;
          }
          continue;
        }
        if (h.stamina >= 10) {
          h.stamina -= j.tone === "tide" ? 7 : 10;
          this.emit("block", "hero", "boss", hitAt, q.y, u);
          q.ttl = 0;
          continue;
        }
      }
      const hurt=this.hurtOrb(q.kind==="wave"?14:goldGust?FOX_GUST.baseDamage:11,hitAt,u,q.source,q.source===ECHO_BAT_ID?q.y:undefined);
      if(hurt&&q.source===ECHO_BAT_ID)hurt.echoWaveId=q.id;
      q.ttl = 0;
    }
    j.projectiles = j.projectiles.filter((q) => q.ttl > 0);
  }
  private arc(a: SwingHit, heavy: boolean, ember = false, emberStamp?: Feedback["emberMark"]) {
    const s = this.state,
      j = this.journey,
      h = s.hero,
      kind=heavy?'heavy':ember?'ember':'wind', combat=j.region==='arena',
      rad=skillRange(kind,combat),half=skillHalf(kind,combat),mask=combat?intactMask(s.openedCovers):0;
    const hit=(p:V2,r=0)=>skillIntersects(a,a.yaw,p,r,rad,half);
    const y0 = j.region === "land" ? groundHeight(j.island, a) : 0;
    const shape = this.emit(
      heavy ? "heavy-impact" : ember ? "ember-start" : "wind-release",
      "hero",
      "world",
      a,
      y0 + 0.045,
      dir(a.yaw),
    );
    shape.radius = rad;
    if(ember){
      shape.emberMark=emberStamp;
      shape.originCutActionId=a.id;
    }
    if(!heavy&&!ember){
      shape.originCutActionId=a.id;
      shape.normalCut=s.hero.normalCut;
      shape.windVisualTicks=WIND_VISUAL_TICKS;
    }
    if(combat)shape.skillCoverMask=mask;
    shape.halfAngle = half;
    const foes = [s.boss, ...(s.adds || [])].filter(
      (b): b is Pawn => !!b && awake(b) && b.y < 0.86,
    );
    for (const b of foes) {
        const u=unit(a.x-b.x,a.z-b.z);
        let p:V2;
        if(kind==="wind"&&combat){
          // This follow-through belongs to the blade that met the actual
          // skirt, even if the beast has since lowered it. The other targets
          // (and a separately aimed Wind without a blocked blade) still test the paper arc.
          if(bellSkirtField(s,b)&&s.events.some(e=>e.epoch===s.epoch&&e.bladeActionId===a.id&&
            e.sourceId===b.id&&bellSkirtReceipt(e)))continue;
          const actual=windStrokeContact(a,a.yaw,b,rad,half,mask);
          if(!actual)continue;
          p=actual;
        }else{
          if(!hit(b,0.72))continue;
          p={x:b.x+u.x*.71,z:b.z+u.z*.71};
          if(combat&&!exposed(a,p,mask))continue;
          // The .72m hull can meet the outer rim a few mm before the old
          // .71m visual point. Keep the proven damage/cover test, but place
          // heavy feedback on the intersecting part of that same body.
          if (heavy) {
            const d = len(a, p);
            if (d > rad) p = { x: a.x + ((p.x - a.x) * rad) / d, z: a.z + ((p.z - a.z) * rad) / d };
          }
        }
        if (
          this.greatBell(b) &&
          bellRimRejects(s.bell, p) &&
          !heavy &&
          !ember
        ) {
          const last = s.events.some(
            (e) =>
              e.kind === "block" && e.sourceId === b.id && s.tick - e.tick < 9,
          );
          if (!last) {
            const g = this.emit("block", "boss", "hero", p, 0.87, u);
            g.sourceId = b.id;
            g.targetId = "hero";
          }
          continue;
        }
        // Keep damage and its regular reaction unchanged. Consume only a real
        // contacted plate on a living target; a lethal HP result is not itself
        // a reason to invent an armor event or to put a dead pawn into hurt.
        const cracked=heavy&&b.id?chipFoeArmor(b,p,a.id,shape.id):undefined;
        this.extraHit(
          b,
          Math.round(
            (heavy ? 31 + (j.equipment.charm === 2 ? 3 : 0) : ember ? 18 : 9) *
              (1 + 0.06 * j.equipment.weapon),
          ),
          p,
          ember ? "ember-contact" : heavy ? "hit" : "wind-contact",
        );
        if(cracked&&b.id){
          const e=this.emit("break","hero","boss",p,0.84,u);
          e.sourceId="hero";e.targetId=b.id;e.armorBreak=cracked;
          if(s.moonRematch&&b===s.boss&&cracked.after===0&&awake(b))
            s.moonCrackedUntil=s.tick+CRACKED_CRAB_RECOVERY;
        }
        if (heavy && awake(b)) {
          if (j.island === "moon-shell" && this.shieldArmor > 0) {
            this.shieldArmor = 0;
            this.emit("break", "hero", "boss", p, 0.84, u);
          }
          this.stagger(b);
        }
      }
    if (j.region === "land" && outer(j.island)) {
      const p = siteOf(j.island, "puzzle");
      // The fold is beside the first chime. A ground shock tests the existing
      // oriented slab, not the chime's E hotspot. Other island contacts stay unchanged.
      if(p&&j.island==="purple-bell"&&!heavy&&!ember&&!j.flags.includes("purple-wall-open")){
        const face=foldTouch(p,a,rad);
        // A nearest-face snap from inside the slab is an exit, not an incoming strike.
        const leaving=face?.distance===0&&face.normal.x*Math.sin(a.yaw)+face.normal.z*Math.cos(a.yaw)>0;
        if(face&&!leaving&&skillIntersects(a,a.yaw,face,0,rad,half))
          this.foldWallRebound(face,groundHeight(j.island,p)+PURPLE_FOLD_WALL.midY,face.normal).originCutActionId=a.id;
      }
      if (p && j.island === "purple-bell" && heavy && a.foldFoot && !j.flags.includes("purple-wall-open")) {
        const face = foldBreakTouch(p, a.foldFoot, a, rad);
        if (face && mark(j, "purple-wall-open")) {
          const e = this.emit("break", "hero", "world", face,
            groundHeight(j.island, p) + PURPLE_FOLD_WALL.midY, face.normal);
          e.targetId = FOLD_WALL_ID;
          this.say("紫墙的折层裂开了，露出回廊的小径。");
          this.saveRevision++;
        }
      }
      if (p && hit(p, 0.55)) {
        if (j.island === "red-maple" && ember && j.mapleFuse === undefined && !j.flags.includes(MAPLE_OPEN)) {
          j.mapleFuse=0;
          const e=this.emit("ember-contact","hero","world",mapleWickAt(p),groundHeight(j.island,p)+MAPLE_WICK.y,dir(a.yaw));
          e.targetId=MAPLE_OPEN;e.originCutActionId=a.id;
          this.say("灯盆亮了，火星正沿引线烧向红叶亭。");
          this.saveRevision++;
        } else if (j.island === "morning-moss" && !heavy && !ember && mark(j, "puzzle:" + j.island)) {
          j.puzzles[j.island] = 1;
          const e=this.emit("wind-contact","hero","world",p,groundHeight(j.island,p)+.45,dir(a.yaw));
          e.targetId="puzzle:"+j.island;
          this.loosenedChest(j.island);
          this.say("纸雾被吹散，瀑布边露出纸匣的绳扣。");
          this.saveRevision++;
        }
      }
    }
  }
  private tickMapleFuse() {
    const j=this.journey;
    if(j.mapleFuse===undefined || ++j.mapleFuse<MAPLE_BURN_TICKS)return;
    delete j.mapleFuse;
    if(!mark(j,MAPLE_OPEN))return;
    j.puzzles["red-maple"]=1;
    if(j.island==="red-maple" && j.region==="land"){
      this.loosenedChest("red-maple");
      this.say("纸藤化成了灰。红叶亭后的小储室已经敞开。");
    }
    this.saveRevision++;
  }
  private leaf(trigger:Feedback, via:"ordinary"|"brazier") {
    const j = this.journey, s = this.state, h=s.hero, id=trigger.bladeActionId!;
    const count:1|2|3=j.ember===0?1:j.ember===1?2:3;
    const mark=this.emit("ember-mark","hero","hero",h,h.y+.86,dir(h.attackYaw));
    mark.emberMark={count,via,targetId:trigger.targetId};
    mark.originCutActionId=id;
    j.ember=count===3?0:count;
    if (count===3) {
      this.arc({id,at:s.tick,x:h.x,z:h.z,yaw:h.attackYaw},false,true,mark.emberMark);
    }
  }
  private startWind(wind:{yaw:number;id:number},inArena:boolean) {
    const h=this.state.hero,fx=this.emit("wind-start","hero","world",h,h.y+.63,dir(wind.yaw));
    fx.radius=skillRange("wind",inArena);fx.halfAngle=skillHalf("wind",inArena);
    fx.originCutActionId=wind.id;fx.normalCut=h.normalCut;
  }
  private tickSkills() {
    const s = this.state,
      j = this.journey,
      h = s.hero;
    for (const e of s.events.slice()) {
      if (e.id <= this.actionCursor) continue;
      this.actionCursor = e.id;
      const inArena=j.region==="arena";
      const provedCut=inArena&&(e.kind==="hit"||e.kind==="interrupt")&&e.source==="hero"&&
        e.bladeActionId!==undefined&&!!e.health&&e.health.after<e.health.before&&e.bladeActionId!==this.confirmedSwing;
      if(provedCut){
        this.confirmedSwing=e.bladeActionId!;
        if(j.skills.includes("wind")){
          keepOrdinaryBeat(j,nextOrdinaryStep(ordinaryBeat(j)));
          this.saveRevision++;
        }
      }
      // Wind owns each committed ordinary swing, not its damage receipts.
      // The existing pose rhythm still counts land swings and arena hits.
      if (e.kind==="swing"&&e.source==="hero"&&e.bladeActionId!==undefined&&j.skills.includes("wind")) {
        const bladeStep=inArena?ordinaryBeat(j):nextOrdinaryStep(ordinaryBeat(j));
        const release=advanceWindBeat(j);
        keepOrdinaryBeat(j,bladeStep);
        this.saveRevision++;
        if (release) {
          // Land keeps its original seven-tick windup. An arena cut first
          // plays its true steel; -1 means the follow-through has not armed.
          const wind=this.windPending={id:e.bladeActionId,tick:inArena?-1:e.tick+RULE.activeStart+1,yaw:h.attackYaw};
          if(!inArena)this.startWind(wind,false);
        }
      }
      if (e.kind === "parry" && j.skills.includes("tide"))
        this.emit("tide-parry", "hero", "boss", e, e.y, { x: e.nx, z: e.nz });
      if (provedCut && j.skills.includes("ember")) {
        this.specificSwing=e.bladeActionId!;
        this.leaf(e,"ordinary");
      }
    }
    const wind=this.windPending;
    if(wind){
      if(h.phase!=="attack"||h.actionId!==wind.id)this.windPending=null;
      else if(wind.tick<0){
        // Keep the original one-tick anticipation and steel-before-wind on
        // late cuts. A miss, rock or block still arms at the active window's end.
        if(h.phaseT>=RULE.activeEnd||s.events.some(e=>e.tick===s.tick&&
          e.source==="hero"&&e.bladeActionId===wind.id&&(e.kind==="hit"||e.kind==="interrupt"))){
          this.startWind(wind,true);
          wind.tick=s.tick+1;
        }
      }else if(s.tick>=wind.tick){
        this.arc({at:s.tick,x:h.x,z:h.z,yaw:wind.yaw,id:wind.id},false);
        this.windPending=null;
      }
    }
    if (this.heavy && s.tick >= this.heavy.at) {
      if (h.phase === "attack" && h.actionId === this.heavy.id && h.grounded)
        this.arc(this.heavy, true);
      this.heavy = null;
    }
    if (
      j.region === "land" &&
      j.island === "red-maple" &&
      j.mapleFuse===undefined && !j.flags.includes(MAPLE_OPEN) &&
      j.skills.includes("ember") &&
      h.phase === "attack" &&
      h.phaseT === 8 &&
      h.actionId !== this.specificSwing
    ) {
      const lamp = siteOf(j.island, "puzzle");
      // A heavy also enters the generic attack phase on release. Only an
      // actual ordinary blade action can strike the authored brazier here.
      const swipe=s.events.find(e=>e.epoch===s.epoch&&e.kind==="swing"&&e.source==="hero"&&e.bladeActionId===h.actionId);
      if (
        swipe && lamp &&
        len(h, lamp) < 1.72 &&
        Math.abs(diff(h.attackYaw, angle(h, lamp))) < 1.1
      ) {
        this.specificSwing = h.actionId;
        const contact=this.emit(
          "hit", "hero", "world", mapleWickAt(lamp),
          groundHeight(j.island, lamp) + MAPLE_WICK.y, dir(h.attackYaw),
        );
        contact.targetId="puzzle:red-maple";
        contact.bladeActionId=swipe.bladeActionId;
        this.leaf(contact,"brazier");
      }
    }
  }
  /** Carry a cancellation across a continued physical press, without touching
   * a strike that was already committed by an earlier button release. */
  private interruptCharge(heldAttack:boolean) {
    this.charged=this.chargePaused=false;
    this.heavyNeedsRelease=heldAttack;
    this.attackHeld=0;this.edgeAT=0;this.state.chargeAim=null;
  }
  private cancelChargeForDodge(heldAttack:boolean) {
    this.interruptCharge(heldAttack);
    this.heavy=null;
  }
  step(fr: Frame) {
    const s = this.state,
      j = s.journey;
    if(!isMossPractice(s)&&!isPaperKiteField(s)&&!postPoseOrdinary(s)&&!preMoveSkin(s))releaseFieldCast(s);
    if (!j) return super.step(fr);
    if (!s.playing || s.paused) return;
    if (j.region === "sea") {
      this.sea(fr);
      this.tickMapleFuse();
      return;
    }
    const h = s.hero;
    let f = { ...fr, edges: new Set(fr.edges) };
    if(vaneAge(s)>=0){f.edges.clear();f.x=f.z=0;f.run=f.heldAttack=f.heldGuard=f.heldDodge=false;}
    const openingKeeper=j.region==="land"&&fr.edges.has("interact")&&
      (h.phase==="idle"||h.phase==="walk")&&this.candidate()?.kind==="trade";
    if(protectKeeperInput(s,f,openingKeeper)){
      // Simultaneous E/J and stale input holds are stopped before either action or a
      // charged release sees this frame. Movement, interaction and menus stay live.
      this.edgeAT=this.edgeDO=0;
      this.attackHeld=0;this.charged=false;s.chargeAim=null;
      this.launchIntent=false;this.dashHeld=0;
    }
    if (!j.skills.includes("tide")) {
      f.edges.delete("guard");
      f.heldGuard = false;
    }
    const unearnedWindPad=j.region==="land"&&j.island==="wind-lantern"&&j.keys.length<5;
    if (j.region === "land" && (j.skills.includes("glide")||unearnedWindPad)) {
      // On the marked launch only, distinguish one real press: tap-to-roll vs
      // 200-ms hold-to-open. An upfront roll used to fling the character off the pad.
      const pad = siteOf(j.island, "updraft");
      if (
        !this.launchIntent &&
        f.edges.has("dodge") &&
        fr.heldDodge &&
        pad &&
        len(h, pad) <= pad.reach + 0.12 &&
        (unearnedWindPad?Math.hypot(f.x,f.z)<=.07&&h.stamina>=MIN_STAMINA.dodge:h.stamina>=MIN_STAMINA.glide) &&
        ["idle", "walk", "rest"].includes(h.phase)
      ) {
        this.launchIntent = true;
        this.dashHeld = 0;
      }
      if (this.launchIntent) {
        f.edges.delete("dodge");
        if (!fr.heldDodge) {
          this.launchIntent = false;
          this.dashHeld = 0;
          f.edges.add("dodge");
        } else {
          f.x = f.z = 0;
          f.run = false;
          this.edgeDO = 0;
          if (++this.dashHeld >= 12) {
            this.launchIntent = false;
            this.dashHeld = 0;
            if (this.launchGlide(true)) {
              this.airTap = true;
              return;
            }
            // Unqualified stationary hold: do the real roll without pushing off the ledge.
            // A quick release above, or an ordinary directed dodge, keeps its full stride.
            if(unearnedWindPad)this.unearnedCliffRoll=true;
            f.edges.add("dodge");
          }
        }
      }
    }
    if(this.unearnedCliffRoll)f.rollInPlace=true;
    if(!fr.heldAttack)this.heavyNeedsRelease=false;
    if(h.phase==="charge"&&f.edges.has("dodge")&&dodgePhaseReady(h)&&
      this.staminaAfterRegen(h,this.regen-1)>=MIN_STAMINA.dodge) {
      // Includes a simultaneous J keyup or finger lift. No heavy-start, 18
      // point debit or impact is scheduled until this K decision is settled.
      this.cancelChargeForDodge(fr.heldAttack);
      f.edges.delete("attack");f.heldAttack=false;
    }
    if(this.heavyNeedsRelease){f.edges.delete("attack");f.heldAttack=false;}
    if (this.chargePaused) {
      this.chargePaused = false;
      if (!fr.heldAttack && this.charged) {
        this.charged = false;
        this.attackHeld = 0;
        s.chargeAim = null;
        if (h.phase === "charge") phase(h, "idle", 1);
      }
    }
    let releasing = false;
    if (j.skills.includes("break")) {
      if (f.heldAttack) {
        this.attackHeld++;
        if (
          this.attackHeld >= HEAVY_READY_TICKS &&
          h.stamina >= MIN_STAMINA.charge &&
          ["walk", "idle", "attack"].includes(h.phase) &&
          !this.charged
        ) {
          this.charged = true;
          phase(h, "charge", 250);
          h.attackYaw = h.yaw;
        }
        if (this.attackHeld > 1) f.heldAttack = false;
        if (this.charged) {
          f.edges.delete("attack");
          f.heldAttack = false;
          if (h.phase === "charge")
            h.phaseT = Math.min(h.phaseT, h.phaseDuration - 2);
        }
      } else {
        releasing = this.charged && h.phase === "charge";
        this.charged = false;
        this.attackHeld = 0;
      }
    }
    if (releasing) {
      const aim = s.chargeAim ?? this.readyAim();
      // The last visible mark owns the shock centre, not the player's feet.
      // This pre-movement sample belongs only to this committed fold-wall attempt.
      const foldFoot=j.island==="purple-bell"&&j.region==="land"&&j.travel==="foot"&&
        !j.transition&&h.grounded&&!j.flags.includes("purple-wall-open")?{x:h.x,z:h.z}:undefined;
      const impactAt=s.tick+13;
      h.attackYaw = h.yaw = aim.yaw;
      phase(h, "attack", 29);
      h.stamina -= 18;
      this.regen = 28;
      const n = dir(aim.yaw),
        p = { x: aim.x, z: aim.z };
      this.heavy = {
        at: impactAt,
        x: p.x,
        z: p.z,
        yaw: h.attackYaw,
        id: h.actionId,
        foldFoot,
      };
      const e = this.emit("heavy-start", "hero", "world", p, aim.y + 0.04, n);
      e.radius = aim.radius;
      if(foldFoot)e.foldWallRelease={foot:foldFoot,actionId:h.actionId,impactAt};
    }
    const ep = s.epoch, fromCharge=h.phase==="charge", preStepAction=h.actionId;
    const atPost = j.island === "lighthouse-center" && j.region === "land" && j.travel === "foot" &&
      !j.transition && j.keys.length === 5 && j.ending === "lit" && j.flags.includes("beacon-lit") &&
      !j.flags.includes("postcard-sent");
    // Compare the endpoints of this physics step, never two snapshots separated by a load or menu.
    const postFrom = atPost ? len(h, POSTCARD_SITE) : null;
    if (postFrom !== null) {
      if (postFrom >= POSTCARD_REARM_RADIUS) this.postApproachArmed = true;
      else if (this.postApproachArmed === null)
        this.postApproachArmed = postFrom > POSTCARD_SITE.reach && !j.flags.includes("postcard-open");
    }
    const hadFadeIn = s.campReturn?.phase === "fade-in";
    super.step(f);
    if (hadFadeIn && s.campReturn?.phase === "fade-in") {
      s.campReturn = advanceCampFadeIn(s.campReturn);
      this.uiVersion++;
    }
    this.tickMapleFuse();
    if(this.unearnedCliffRoll&&(h as Pawn).phase!=="dodge")this.unearnedCliffRoll=false;
    if (ep !== s.epoch) return;
    const camp=activeWindRest(s);
    if(camp&&camp.seatedTick===undefined&&h.phaseT>=WIND_REST.seatAge&&h.grounded&&
       this.restSeat&&len(h,this.restSeat)<.026&&h.speed<.12){
      camp.seatedTick=s.tick;
      h.hp=h.maxHp;
      h.stamina=h.maxStamina;
      this.tea=j.teaMax;
      this.lookout=true;
      this.say("坐稳啦。生命、体力与茶壶都已补满。");
      this.saveRevision++;
    }else if(!camp&&s.windRest&&
             (s.windRest.seatedTick===undefined||s.tick-s.windRest.seatedTick>=WIND_REST.nodTicks))delete s.windRest;
    const spring = mapleRestReadyToCommit(s);
    if (spring) {
      spring.seatedTick=s.tick;
      h.hp=h.maxHp;
      h.stamina=h.maxStamina;
      this.tea=j.teaMax;
      this.lookout=true;
      this.say("暖泉纸灯盆边歇脚。蒸汽温润，生命、体力与暖茶都已回满。");
      this.saveRevision++;
    }else if(!activeMapleRest(s)&&s.mapleRest)delete s.mapleRest;
    // A buffered K or L matters only if the base step committed the actual
    // roll or shield, including while J is still below the charge threshold.
    if(h.actionId!==preStepAction){
      const committed=(h as Pawn).phase;
      if(committed==="dodge"&&(fromCharge||this.attackHeld))
        this.cancelChargeForDodge(fr.heldAttack);
      else if(committed==="guard"&&this.attackHeld)
        this.interruptCharge(fr.heldAttack);
    }
    if (j.region === "land" && j.equipment.charm === 5 && h.phase === "walk")
      h.stamina = Math.min(100, h.stamina + 0.085);
    if (j.region === "land" && f.run && j.tone === "wind" && h.phase === "walk")
      h.stamina = Math.min(100, h.stamina + 0.02);
    if (j.region === "arena") {
      this.twinStep();
      // The small targets and hero are all at this tick's real KCC positions.
      if(isMossPractice(s)){advanceFieldCast(s);this.sword(h);}
      // Pose native practice targets after actual movement, before ordinary contact.
      // Display borrows this exact pose; recoil from a receipt starts next step.
      else if(postPoseOrdinary(s)){advanceFixedFieldCast(s);this.sword(h);}
      this.shots();
      if (j.tone === "tide" && h.phase !== "guard" && this.regen <= 0)
        h.stamina = Math.min(100, h.stamina + 0.085);
    }
    this.tickSkills();
    // A single wide hit can fell both in one step. Let all actual contacts settle first.
    if(this.pendingFoxLament){
      const {survivor,fallen}=this.pendingFoxLament;
      this.pendingFoxLament=null;
      if(awake(survivor)){
        const cry=this.emit("fox-lament","boss","boss",survivor,survivor.y+.68);
        cry.sourceId=survivor.id;cry.targetId=fallen.id;
      }
    }
    if(vaneAge(s)>=VANE_LATCH&&mark(j,"puzzle:wind-lantern")){
      j.puzzles["wind-lantern"]=1;this.loosenedChest("wind-lantern");this.saveRevision++;
      this.say("风灯照向中心灯塔，千灯梯的小储室开了。");
    }
    this.tickChimes();
    if(isPaperKiteField(s)||preMoveSkin(s)&&!storyDecision(s))advanceFixedFieldCast(s);
    // A real hit cancels a ready strike, or a hold whose 23rd tick would
    // occur while still hurt. Charge is checked before the base step can
    // stand the hero up, so a recovery on tick 23 already misses the latch.
    // An earlier hit that clears before that tick may still finish on time.
    if(this.attackHeld&&(h.phase==="hurt"||h.phase==="dead")&&
      (this.charged||this.attackHeld+h.phaseDuration-h.phaseT>=HEAVY_READY_TICKS)&&s.events.some(e=>
      e.epoch===s.epoch&&e.tick===s.tick&&e.kind==="hurt"&&e.target==="hero"&&
      e.health?.owner==="hero"&&e.health.after<e.health.before))
      this.interruptCharge(fr.heldAttack);
    // Expose the current hold only while its charge is still live.
    s.chargeAim =
      this.charged && h.phase === "charge" && h.grounded
        ? this.readyAim()
        : null;
    this.syncCtx();
    if (this.postApproachArmed && postFrom !== null && postFrom > POSTCARD_SITE.reach &&
        s.context?.id === POSTCARD_SITE.id && h.grounded && h.phase === "walk") {
      // Same site interaction as E/tap. Only the player's subsequent choice can send the card.
      this.interact();
    }
  }
  diary(): Diary {
    const s = this.state,
      j = s.journey;
    if (!j) return super.diary();
    const copy: Journey = structuredClone(j),
      h = s.hero;
    const dying = h.phase === "dead" || h.hp <= 0;
    let p: V2 = activeMapleRest(s)?.seatedTick !== undefined ? MAPLE_SPRING_REST.standAnchor : h;
    if (dying) {
      const target =
        s.campReturn?.target.island === j.island
          ? s.campReturn.target
          : selectCampRespawnTarget(j.island, this.campReturnReference(), j.flags);
      copy.region = "land";
      copy.travel = "foot";
      p = { x: target.x, z: target.z };
      copy.room = roomAt(j.island, p);
    } else if (j.region === "arena") {
      copy.region = "land";
      copy.travel = "foot";
      p = this.ret;
      copy.room = roomAt(j.island, p);
    }
    if (s.deckReturn) {
      // Saving mid-descent resumes safely on the original hull, not a second
      // boat materialized under the airborne pilot's interpolated coordinates.
      p = j.boat;
      copy.region = "sea"; copy.travel = "boat"; copy.room = "连续海域";
    } else if (j.travel === "glide") {
      const id = islandAt(h), vault=this.coveredAt(id,h,.32,j.flags);
      if (id && walkable(id, h, 0.32, j.flags)) {
        copy.island = id;
        copy.region = "land";
        copy.travel = "foot";
        copy.room = roomAt(id, h);
        if (!copy.visited.includes(id)) copy.visited.push(id);
      } else if (id && vault) {
        // Saving over a closed roof is a safe-land checkpoint, not an unlock.
        p = vault.safeReturn;
        copy.island = id;
        copy.region = "land";
        copy.travel = "foot";
        copy.room = roomAt(id, p);
        if (!copy.visited.includes(id)) copy.visited.push(id);
      } else {
        copy.region = "sea";
        copy.travel = "boat";
        if (!sailable(p, 0.42)) p = j.boat;
        copy.boat.x = p.x;
        copy.boat.z = p.z;
      }
    }
    if (this.transfer?.kind === "land") {
      // This is still a sea/boat journey. The last step commits the visit;
      // until then keep the original skiff as the safe cold checkpoint.
      p = this.transfer.from;
      copy.room = "连续海域";
      copy.boat.x = p.x;
      copy.boat.z = p.z;
    } else if (this.transfer) {
      const t = this.transfer,
        base = ARCHIPELAGO[t.island].dock;
      copy.island = t.island;
      copy.region = "land";
      copy.travel = "foot";
      copy.room = roomAt(t.island, base.land);
      p = base.land;
      if (!copy.visited.includes(t.island)) copy.visited.push(t.island);
    }
    delete copy.transition;
    delete copy.mooring;
    copy.encounter = null;
    copy.projectiles = [];
    copy.gliding = false;
    copy.glideAltitude = 0;
    copy.ember = 0;
    if(s.moonRematch)this.restoreMoonRhythm(copy);
    copy.boat.speed = 0;
    return {
      version: 2,
      island: "archipelago",
      journey: copy,
      ...(copy.keeperTalk ? {keeperLogVersion:1 as const} : {}),
      hero: {
        x: p.x,
        z: p.z,
        hp: dying ? h.maxHp : clamp(h.hp || h.maxHp, 1, 100),
        stamina: dying ? h.maxStamina : clamp(h.stamina, 0, 100),
      },
      tea: dying ? j.teaMax : this.tea,
      claimed: s.moonRematch||s.claimed,
      defeated: s.moonRematch||s.defeated,
      attempts: s.attempts,
      quality: this.quality,
      muted: this.muted,
      lookout: this.lookout,
    };
  }
  load(d: Diary) {
    if (!validDiary(d) || d.version !== 2 || !d.journey) return false;
    const j = structuredClone(d.journey);
    let p = p2(d.hero),
      recoveredFrom = "";
    if(j.region==="land"&&j.island==="wind-lantern"){
      const front=siteOf(j.island,"rest")!;
      // A legitimate older diary could stand in the formerly unregistered
      // planks. Resume in front of those same planks, preserving its vitals.
      if(windBenchBlocks(front,p,.32)&&walkable(j.island,front,.32,j.flags))p=p2(front);
    }
    if(j.region==="land"&&j.island==="red-maple"&&oldMapleSpringStandingPoint(p,j.flags)&&
       walkable(j.island,MAPLE_SPRING_REST.standAnchor,.32,j.flags))
      p=p2(MAPLE_SPRING_REST.standAnchor);
    if (j.region === "land" && !walkable(j.island, p, 0.28, j.flags)) {
      // Only the old physically legal vault footprint qualifies. Testing the
      // former terrain with a temporary flag does not mutate the diary or grant
      // its latch, chest, trade, crystals, seals, outfit, or future progress.
      const gate=this.coveredAt(j.island,p,.28,j.flags);
      if(gate){
        p=p2(gate.safeReturn);
        recoveredFrom=gate.label;
      } else return false;
    }
    if (j.region === "sea" && !sailable(p, 0.4)) return false;
    // Legacy v2 files did not record the learned rhythm. Start their next phrase at one.
    j.windBeat ??= 0;
    // Pre-tracking HTML preserves unknown nested data but drops top-level
    // fields when re-saving. Keep its confirmed positives; silence in that
    // interval cannot certify a first meeting, even for a once-complete log.
    if (j.keeperTalk && d.keeperLogVersion !== 1) j.keeperTalk.fromStart = false;
    this.state.journey = j;
    delete this.state.campReturn;
    this.respawnGuardUntil = 0;
    this.extra = null;
    this.resetMoves();
    const wanted = j.region;
    this.tea = d.tea;
    this.quality = d.quality;
    this.muted = d.muted;
    this.lookout = d.lookout;
    if (wanted === "land") {
      this.visit(j.island, p, j.boat.yaw, false);
    } else {
      this.ret = p2(ARCHIPELAGO[j.island].dock.land);
      this.safe = p2(this.ret);
      this.clearLayer("approach", p);
      this.state.hero.yaw = j.boat.yaw;
      this.state.hero.y = OCEAN_Y + 0.31;
      this.state.hero.locomotion = "helm";
      j.boat = { ...p, yaw: j.boat.yaw, speed: 0 };
    }
    this.state.hero.hp = d.hero.hp;
    this.state.hero.stamina = d.hero.stamina;
    this.syncCtx();
    if (recoveredFrom)
      this.say(recoveredFrom+"尚未打开，已落在入口外。游记和物资保留。", 3);
    this.uiVersion++;
    return true;
  }
}
