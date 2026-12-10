/** Session-only, measured in simulation ticks: pausing cannot spend a hint and
 * just walking in/out of the same radius cannot continually restart it. */
export class HintLedger {
  private until = new Map<string, number>();
  private last = -1;
  active(key: string, tick: number, duration = 260) {
    if (tick < this.last) this.until.clear();
    this.last = tick;
    let end = this.until.get(key);
    if (end === undefined) {
      end = tick + duration;
      this.until.set(key, end);
    }
    return tick < end;
  }
}
