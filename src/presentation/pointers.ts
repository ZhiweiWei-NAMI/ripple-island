import type { ActionName } from "./bindings.ts";
export type Modality = "keys" | "touch" | "pad";
export interface InputPort {
  press(action: ActionName, kind?: "keys" | "touch"): unknown;
  release(action: ActionName): unknown;
  abandonPointerAttack?(): boolean;
  abandonPointerGuard?(): boolean;
  stick(x: number, z: number): unknown;
  clear(): unknown;
  isHeld?(action: ActionName): boolean;
  modality?: Modality;
}
type Port = Pick<
  InputPort,
  "press" | "release" | "abandonPointerAttack" | "abandonPointerGuard" | "stick"
>;
export const GUARD_BUTTON_SLOP_PX = 14;
export function pointerLeftButtonBounds(
  point: { clientX: number; clientY: number },
  rect: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    width: number;
    height: number;
  },
  slopPx = GUARD_BUTTON_SLOP_PX,
): boolean {
  if (rect.width <= 0 || rect.height <= 0) return false;
  return (
    point.clientX < rect.left - slopPx ||
    point.clientX > rect.right + slopPx ||
    point.clientY < rect.top - slopPx ||
    point.clientY > rect.bottom + slopPx
  );
}
/** A finger belongs to its origin until release or cancel. Rotating or leaving game clears all owners. */
export class PointerSlots {
  private slots = new Map<number, ActionName | "stick">();
  constructor(
    private readonly port: Port,
    private readonly onAttackCancelled?: () => void,
    private readonly onGuardCancelled?: () => void,
  ) {}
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
      } else if (cancelled && s === "guard" && this.port.abandonPointerGuard) {
        if (this.port.abandonPointerGuard()) this.onGuardCancelled?.();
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
