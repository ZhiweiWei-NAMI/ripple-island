import type { ActionName } from "./bindings.ts";
export type Modality = "keys" | "touch" | "pad";
export interface InputPort {
  press(action: ActionName, kind?: "keys" | "touch"): unknown;
  release(action: ActionName): unknown;
  stick(x: number, z: number): unknown;
  clear(): unknown;
  isHeld?(action: ActionName): boolean;
  modality?: Modality;
}
type Port = Pick<InputPort, "press" | "release" | "stick">;
/** A finger belongs to its origin until release or cancel. Rotating or leaving game clears all owners. */
export class PointerSlots {
  private slots = new Map<number, ActionName | "stick">();
  constructor(private readonly port: Port) {}
  startStick(id: number) {
    if (this.slots.has(id) || [...this.slots.values()].includes("stick"))
      return false;
    this.slots.set(id, "stick");
    return true;
  }
  moveStick(id: number, x: number, z: number) {
    if (this.slots.get(id) !== "stick") return false;
    const l = Math.max(1, Math.hypot(x, z));
    this.port.stick(x / l, z / l);
    return true;
  }
  startButton(id: number, cmd: ActionName, kind: "keys" | "touch") {
    if (this.slots.has(id)) return false;
    const old = [...this.slots.values()].includes(cmd);
    this.slots.set(id, cmd);
    if (!old) this.port.press(cmd, kind);
    return true;
  }
  end(id: number) {
    const s = this.slots.get(id);
    if (!s) return false;
    this.slots.delete(id);
    if (s === "stick") this.port.stick(0, 0);
    else if (![...this.slots.values()].includes(s)) this.port.release(s);
    return true;
  }
  clear() {
    for (const id of [...this.slots.keys()]) this.end(id);
  }
  wasStick(id: number) {
    return this.slots.get(id) === "stick";
  }
}
