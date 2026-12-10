import type { Feedback, GameState } from "./contract.ts";

/** The enabled arm is independently verified before changing this default. */
export const ORDINARY_IMPACT_MS = 35;
export const DEFAULT_IMPACT_MS: number = ORDINARY_IMPACT_MS;

type Ledger = Pick<GameState,"epoch"|"tick"|"events"|"mode">;
export type ImpactReceipt = Readonly<{
  epoch: number; tick: number; eventId: number; actionId: number; startMs: number; endMs: number;
}>;

function ordinaryDamage(e: Feedback) {
  const h=e.health,a=e.bladeActionId;
  return (e.kind==="hit"||e.kind==="interrupt")&&e.source==="hero"&&e.target==="boss"&&
    a!==undefined&&Number.isSafeInteger(a)&&a>=0&&!!h&&h.owner!=="hero"&&(!e.targetId||h.owner===e.targetId)&&
    Number.isFinite(h.before)&&Number.isFinite(h.after)&&h.after<h.before;
}

/** Read-only view of real commits. No simulated tick, action, or input changes.
 * Call once after a successful fixed step, never from a draw or audio callback. */
export class ImpactGate {
  private epoch=-1;
  private cursor=-1;
  private action=-1;
  private from=-Infinity;
  private until=-Infinity;

  constructor(readonly durationMs:number) {}

  align(epoch:number){
    if(epoch===this.epoch)return;
    this.epoch=epoch;this.cursor=-1;this.action=-1;
    this.from=this.until=-Infinity;
  }

  /** Menu/background is a separate boundary; do not replay stale receipts on return. */
  disarm(s:Ledger){
    this.align(s.epoch);
    this.from=this.until=-Infinity;
    this.cursor=Math.max(this.cursor,s.events.at(-1)?.id??-1);
  }

  blocks(nowMs:number) {
    return this.durationMs>0&&nowMs>=this.from&&nowMs<this.until;
  }

  /** Only the overlapping interval is lost; settled pre-impact debt is untouched. */
  liveMs(lastMs:number,nowMs:number) {
    if(!(nowMs>lastMs))return 0;
    const held=Math.max(0,Math.min(nowMs,this.until)-Math.max(lastMs,this.from));
    return nowMs-lastMs-held;
  }

  afterCommittedStep(s:Ledger,nowMs:number):ImpactReceipt|null{
    if(!(this.durationMs>0)||!Number.isFinite(nowMs))return null;
    this.align(s.epoch);
    const last=s.events.at(-1);
    if(!last||last.id<=this.cursor)return null;
    const previous=this.cursor;
    this.cursor=last.id;
    if(s.mode!=="arena"||nowMs<this.until)return null;
    let first=s.events.length-1;
    for(;first>0&&s.events[first-1].id>previous;first--){}
    for(let i=first;i<s.events.length;i++){
      const e=s.events[i],a=e.bladeActionId;
      if(e.epoch!==s.epoch||e.tick!==s.tick||a===undefined||a<=this.action||!ordinaryDamage(e))continue;
      // Hero actionIds grow within an epoch. A second body or a later contact
      // by the same blade never extends or starts another hold.
      this.action=a;
      this.from=nowMs;
      this.until=nowMs+this.durationMs;
      return {epoch:s.epoch,tick:s.tick,eventId:e.id,actionId:a,startMs:this.from,endMs:this.until};
    }
    return null;
  }
}
