// Browser monotonic-time driver. The R3F renderer only samples the simulation: a skipped
// paint does not drop a move, reset an opponent timer, or re-time a parry on the display.
import { DT } from "./simulation.ts";
import type { GameState } from "./contract.ts";
import type { Machine } from "./GameView";
import { sampleHUD } from "./ui-store.ts";
import { DEFAULT_IMPACT_MS, ImpactGate } from "./impact-gate.ts";
import { gatherClaimBatch, gatheringLand } from "../fx/gather-claim.ts";
// Read-only post-commit signal for HUD text. It neither schedules another timer
// nor changes/consumes inputs. An empty subscriber set costs no allocation.
const batchListeners=new Set<()=>void>();
export function listenSimulationBatch(f:()=>void){batchListeners.add(f);return ()=>{batchListeners.delete(f)};}

type SubtickClock={
  tick:number;
  lastMs:number;
  accSec:number;
  running:boolean;
  paused:boolean;
};
const subtickClocks=new WeakMap<object,SubtickClock>();

/** Read-only sub-tick interpolation factor alpha in [0, 1] for continuous visual rendering.
 * Never mutates GameState or affects fixed-step simulation determinism. */
export function readSubtickAlpha(
  s:Pick<GameState,"tick"|"playing"|"paused">,
  nowMs?:number,
):number{
  if(!s.playing||s.paused)return 0;
  const c=subtickClocks.get(s);
  if(!c||c.paused||c.tick!==s.tick)return 0;
  const now=nowMs??(typeof performance==="object"?performance.now():c.lastMs);
  const elapsedSec=c.running?c.accSec+Math.max(0,(now-c.lastMs)*0.001):c.accSec;
  return Math.max(0,Math.min(1,elapsedSec/DT));
}

export function runFixedClock(m: Machine, impactMs=DEFAULT_IMPACT_MS) {
  const impact=impactMs>0?new ImpactGate(impactMs):null;
  let last = performance.now(),
    acc = 0,
    version = -1,
    wasLive = false;
  const publishSubtick=(s:GameState,now:number,live:boolean,held:boolean)=>{
    let entry=subtickClocks.get(s);
    if(!entry){
      entry={tick:s.tick,lastMs:now,accSec:acc,running:live&&!held,paused:!live};
      subtickClocks.set(s,entry);
    }else{
      entry.tick=s.tick;
      entry.lastMs=now;
      entry.accSec=acc;
      entry.running=live&&!held;
      entry.paused=!live;
    }
  };
  const step = () => {
    const now = performance.now(),
      s = m.game.state,
      live = s.playing && !s.paused && !document.hidden;
    // Existing scene epoch owns arena/sea/island transfers and save resets.
    // Keep a scalar mark before physics rather than retaining audio events.
    const firstTick=s.tick, firstEpoch=s.epoch, island=live?gatheringLand(s):undefined;
    if (!live || !wasLive) {
      acc = 0;
      last = now;
      impact?.disarm(s);
    } else impact?.align(s.epoch);
    let heldNow=false;
    if (live) {
      const available=impact?impact.liveMs(last,now):now-last;
      const held=impact?.blocks(now)??false;
      heldNow=held;
      acc += Math.max(0, Math.min(0.25, available * 0.001));
      let steps = 0;
      // Poll a pad just as often as the existing timer during the hold; do
      // not call frame() until a fixed step actually consumes the input.
      if(held||(available<now-last&&acc+1e-10<DT)){
        m.keys.pollPad();
        if(s.paused||!s.playing||document.hidden){
          impact?.disarm(s);acc=0;last=now;wasLive=false;publishSubtick(s,now,false,false);m.audio.sync(m.game);return;
        }
      }
      while (!held && acc + 1e-10 >= DT && steps++ < 15) {
        m.game.step(m.keys.frame());
        acc -= DT;
        if(impact?.afterCommittedStep(s,performance.now())){heldNow=true;break;}
      }
      if (steps && ((s.tick & 3) === 0 || m.game.uiVersion !== version)) {
        sampleHUD(m.game, m.keys.modality);
        version = m.game.uiVersion;
      }
      if(steps && batchListeners.size)for(const sample of batchListeners){
        try{sample();}catch(err){ console.error("Field display sample failed",err); }
      }
      m.save();
    }
    last = now;
    wasLive = live;
    publishSubtick(s,now,live,heldNow);
    const gather=island!==undefined&&!document.hidden
      ?gatherClaimBatch(s,firstTick,firstEpoch,island):undefined;
    m.audio.sync(m.game,gather);
  };
  const timer = window.setInterval(step, 8);
  return () => clearInterval(timer);
}
