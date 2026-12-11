import type { ActionName } from "./bindings.ts";
export type Modality = "keys" | "touch" | "pad";
export interface InputPort {
  press(action: ActionName, kind?: "keys" | "touch"): unknown;
  release(action: ActionName): unknown;
  abandonPointerAttack?(): boolean;
  stick(x: number, z: number): unknown;
  clear(): unknown;
  isHeld?(action: ActionName): boolean;
  modality?: Modality;
}
type Port = Pick<InputPort, "press" | "release" | "abandonPointerAttack" | "stick">;
/** A finger belongs to its origin until release or cancel. Rotating or leaving game clears all owners. */
export class PointerSlots {
  private slots = new Map<number, ActionName | "stick">();
  private suspended = false;
  private suspendListeners = new Set<() => void>();
  constructor(private readonly port: Port, private readonly onAttackCancelled?: () => void) {}
  isSuspended() {
    return this.suspended;
  }
  activeStickPointerId(): number | null {
    for (const [id, kind] of this.slots) if (kind === "stick") return id;
    return null;
  }
  onSuspend(listener: () => void) {
    this.suspendListeners.add(listener);
    return () => {
      this.suspendListeners.delete(listener);
    };
  }
  /** Suspend touch tracking when a modal (pack, pause, journal, etc.) opens:
   * immediately drops any bound pointerId, zeroes the movement vector, and
   * notifies mounted stick visuals so closing the modal never resumes stale motion. */
  setSuspended(next: boolean) {
    this.suspended = next;
    if (!next) return;
    this.clear();
    this.port.stick(0, 0);
    for (const listener of this.suspendListeners) listener();
  }
  startStick(id: number) {
    if (this.suspended || this.slots.has(id) || [...this.slots.values()].includes("stick"))
      return false;
    this.slots.set(id, "stick");
    return true;
  }
  moveStick(id: number, x: number, z: number) {
    if (this.suspended || this.slots.get(id) !== "stick") return false;
    const l = Math.max(1, Math.hypot(x, z));
    this.port.stick(x / l, z / l);
    return true;
  }
  startButton(id: number, cmd: ActionName, kind: "keys" | "touch") {
    if (this.suspended || this.slots.has(id)) return false;
    const old = [...this.slots.values()].includes(cmd);
    this.slots.set(id, cmd);
    if (!old) this.port.press(cmd, kind);
    return true;
  }
  end(id: number) { return this.finish(id, false); }
  cancel(id: number) { return this.finish(id, true); }
  private finish(id: number, cancelled: boolean) {
    const s = this.slots.get(id);
    if (!s) return false;
    this.slots.delete(id);
    if (s === "stick") this.port.stick(0, 0);
    else if (![...this.slots.values()].includes(s)) {
      if (cancelled && s === "attack" && this.port.abandonPointerAttack) {
        if (this.port.abandonPointerAttack()) this.onAttackCancelled?.();
      } else this.port.release(s);
    }
    return true;
  }
  clear() {
    for (const id of [...this.slots.keys()]) this.end(id);
  }
  wasStick(id: number) {
    return this.slots.get(id) === "stick";
  }
}
