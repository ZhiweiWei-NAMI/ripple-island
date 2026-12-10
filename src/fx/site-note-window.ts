/** Dedicated puzzle-note freshness. runFixedClock may legally process up to 15 real
 * physics ticks before delivering its first audio update. The initiating strike
 * can therefore be 14 ticks old, although audio never had a chance to play it.
 * No clock, retry, synthetic note, or permission to replay journal history here. */
export class SiteNoteWindow {
 private previousEpoch=-1; private previousTick=-1; private priorLive=false;
 private current=-1; private minimum=Infinity;
 advance(epoch:number,tick:number,live:boolean) {
  const continuous=live&&this.priorLive&&epoch===this.previousEpoch&&tick>=this.previousTick;
  this.current=tick;
  this.minimum=!live?Infinity:continuous?Math.max(this.previousTick,tick-15):tick;
  this.previousEpoch=epoch;this.previousTick=tick;this.priorLive=live;
 }
 contains(tick:number){return tick>=this.minimum&&tick<=this.current}
}
