import { RULE, type BellMeasure, type CombatCue, type GameState, type Pawn } from "../game/contract.ts";

// Same window as the paired warning rim's two pulses. Use the real release
// tick, not cue.progress (already 1 while some actors are still airborne).
export const LATE_WARNING_START = .85;
export const lateWarningHz = (p:number) => 468 + 320*Math.max(0,Math.min(1,(p-LATE_WARNING_START)/(1-LATE_WARNING_START)));

type Identity = CombatCue | BellMeasure;
type Slot = {
  actor: Pawn | null; clip: Identity | null; id: number;
  span: number; wind: number; start: number; progress: number; left: number;
  armed: boolean; taken: boolean;
};
const slot = ():Slot => ({actor:null,clip:null,id:-1,span:0,wind:0,start:-1,progress:-1,left:-1,armed:false,taken:false});
const invalidate = (q:Slot) => { q.progress = -1; q.left = -1; q.armed = false; };

type EndReason = "release" | "cancel" | "silence" | "epoch" | "audio-end";
type Tone = { tune: (hz:number) => boolean; stop: () => void };
export type WarningStart = {id:number; epoch:number; tick:number; owner:string; progress:number; hz:number; remaining:number; };

function track(q:Slot, own:Pawn|null, cue:CombatCue|null, bell:BellMeasure|null, tick:number, permit:boolean) {
  const clip = bell ?? cue;
  if (!own || own.hp<=0 || !clip || cue?.lane) { invalidate(q); return; }
  const windup = own.phase==="windup" && (!bell || bell.phase==="windup");
  const active = own.phase==="active" && (!bell || bell.phase==="wave");
  const age = bell?.age ?? own.phaseT;
  if (!Number.isSafeInteger(age) || age<0) { invalidate(q); return; }
  const first = bell ? 1 : cue!.activeFirst ?? (cue!.kind==="slam" ? RULE.slamImpact : RULE.sweepFirst);
  const id = bell?.strikeId ?? own.actionId;
  let elapsed: number;
  if (windup) {
    const wind = bell?.duration ?? own.phaseDuration, span = wind + first;
    if (!(wind>0 && span>0 && age<wind)) { invalidate(q); return; }
    if (q.actor!==own || q.id!==id) {
      q.actor=own; q.id=id; q.clip=clip; q.start=tick-age;
      q.wind=wind; q.span=span; q.progress=-1; q.taken=false;
      // Joining/unmuting/resuming a window already underway is not a new tell.
      q.armed=permit && age/span<LATE_WARNING_START;
    } else if (q.clip!==clip || wind!==q.wind || span!==q.span) { invalidate(q); return; }
    elapsed=age;
  } else if (active && q.actor===own && q.clip===clip &&
             own.actionId===q.id+1 && (!bell || bell.strikeId===q.id) && age<=first) {
    elapsed=q.wind+age;
  } else { invalidate(q); return; }
  // This is the same advancing attack, not a held/recycled cue or backfilled
  // tick. A skipped rendering frame is irrelevant: the fixed state owns age.
  if (tick-elapsed!==q.start || (q.progress>=0 && elapsed/q.span<q.progress)) {
    invalidate(q); return;
  }
  q.progress=Math.min(1,elapsed/q.span);
  q.left=q.span-elapsed;
  if (!permit) q.armed=false;
}

/** Pure release observer. Only the live audio bus may start a tone. One global
 * voice prevents a main foe and add from turning overlapping rings into a siren. */
export function createLateWarning(onStart:(s:WarningStart)=>Tone|null) {
  const main=slot(), add=slot();
  let epoch=-1, previous=-1, current:Slot|null=null, tone:Tone|null=null;
  let last: (WarningStart & { lastHz:number; lastProgress:number; lastTick:number; endTick?:number; reason?:EndReason })|null=null;

  function cut(reason:EndReason, tick:number) {
    if (!tone) return;
    tone.stop(); tone=null; current=null;
    if (last) { last.reason=reason; last.endTick=tick; }
  }
  const silence=() => {
    main.armed=add.armed=false;
    cut("silence",previous);
  };
  function sample(s:GameState, permit:boolean) {
    const tick=s.tick;
    if (s.epoch!==epoch || tick<previous) {
      cut("epoch",tick); Object.assign(main,slot()); Object.assign(add,slot());
      epoch=s.epoch; previous=-1;
    }
    const live=permit && s.playing && !s.paused && s.mode==="arena" && s.hero.hp>0;
    if (!live) {
      // Observe the identity without arming it so a resume cannot reissue it.
      track(main,s.boss,s.cue,s.boss?.id==="great-bell"?s.bell??null:null,tick,false);
      track(add,s.adds?.[0]??null,s.addCues?.[0]??null,null,tick,false);
      silence(); previous=tick; return;
    }
    if (tick===previous) return;
    previous=tick;
    const activeId=current?.id, activeOwner=current?.actor;
    track(main,s.boss,s.cue,s.boss?.id==="great-bell"?s.bell??null:null,tick,true);
    track(add,s.adds?.[0]??null,s.addCues?.[0]??null,null,tick,true);
    if (current && tone) {
      if (current.id!==activeId || current.actor!==activeOwner || current.progress<0) cut("cancel",tick);
      else if (current.progress>=1 || current.left<=0) cut("release",tick);
      else if (!current.armed) cut("cancel",tick);
      else {
        const hz=lateWarningHz(current.progress);
        if (!tone.tune(hz)) cut("audio-end",tick);
        else if (last) { last.lastHz=hz; last.lastProgress=current.progress; last.lastTick=tick; }
      }
    }
    // Do not catch up a completely skipped/past warning. A voice needs
    // two real ticks of runway to be a readable cue, rather than a late click.
    const m=main.armed&&!main.taken&&main.progress>=LATE_WARNING_START&&main.left>=2;
    const a= add.armed&&!add.taken&& add.progress>=LATE_WARNING_START&& add.left>=2;
    if (!m&&!a) return;
    const chosen = m && (!a || main.left<=add.left) ? main : add;
    if(m)main.taken=true;
    if(a)add.taken=true;
    if (tone || !chosen.actor) return;
    const start:WarningStart={id:chosen.id,epoch,tick,owner:chosen.actor.id??"warden",
      progress:chosen.progress,hz:lateWarningHz(chosen.progress),remaining:chosen.left};
    const voice=onStart(start);
    if (!voice) return;
    tone=voice; current=chosen;
    last={...start,lastHz:start.hz,lastProgress:start.progress,lastTick:tick};
  }
  return {sample,silence,inspect:() => last ? {...last,active:!!tone} : null};
}

/** One quiet triangle/reed-like glide on the existing Howler master bus. No
 * new context, HTML5 autoplay fallback, sample decode, timer or draw call.
 * A scheduled hard end also prevents a stall from leaving a held tone. */
export function startWarningTone(ctx:AudioContext, bus:GainNode, note:WarningStart):Tone|null {
  const at=ctx.currentTime;
  if (ctx.state!=="running" || !Number.isFinite(at) || !Number.isFinite(note.hz) || !(note.remaining>0)) return null;
  const osc=ctx.createOscillator(), gain=ctx.createGain();
  const dur=Math.max(.028,Math.min(.195,note.remaining/60+.012)), end=at+dur;
  const peak=.066, attackEnd=Math.min(at+.011,end-.016), holdEnd=Math.max(attackEnd+.001,end-.016);
  let closed=false, stopping=false;
  const cleanup=()=>{
    if(closed)return;
    closed=true;
    osc.onended=null;
    try{osc.disconnect();}catch{/* detached */}
    try{gain.disconnect();}catch{/* detached */}
  };
  osc.type="triangle";
  osc.frequency.setValueAtTime(note.hz,at);
  osc.connect(gain); gain.connect(bus);
  gain.gain.setValueAtTime(0,at);
  gain.gain.linearRampToValueAtTime(peak,attackEnd);
  gain.gain.setValueAtTime(peak,holdEnd);
  gain.gain.linearRampToValueAtTime(0,end);
  osc.onended=cleanup;
  osc.start(at);osc.stop(end);
  return {
    tune(hz){
      const t=ctx.currentTime;
      if (closed || stopping || !Number.isFinite(hz) || !Number.isFinite(t) || t>=end || ctx.state!=="running") return false;
      osc.frequency.setTargetAtTime(hz,t,.004);
      return true;
    },
    stop(){
      if (closed || stopping) return;
      stopping=true;
      const t=ctx.currentTime;
      if (ctx.state!=="running" || !Number.isFinite(t)) {
        try{osc.stop();}catch{/* already stopped */}
        cleanup();
        return;
      }
      if(t>=end){cleanup();return;}
      if (typeof gain.gain.cancelAndHoldAtTime==="function") gain.gain.cancelAndHoldAtTime(t);
      else {
        const held=t<=attackEnd?peak*Math.max(0,(t-at)/Math.max(1e-4,attackEnd-at))
          :t<=holdEnd?peak:peak*Math.max(0,(end-t)/Math.max(1e-4,end-holdEnd));
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(Math.max(0,Math.min(peak,held)),t);
      }
      const stopAt=Math.min(end,t+.006);
      gain.gain.linearRampToValueAtTime(0,stopAt);
      osc.stop(stopAt);
    },
  };
}
