import type { Cmd, Frame } from "./simulation.ts";
import {
  PAPER_BINDINGS,
  PAD_BINDINGS,
  bindOf,
  heldBind,
  type ActionName,
} from "../presentation/bindings.ts";
const actions = new Set<ActionName>([
  "attack",
  "dodge",
  "guard",
  "interact",
  "tea",
  "pause",
]);
const COMBAT_ACTIONS = new Set<Cmd>(["attack", "guard", "dodge"]);
export class Controls {
  private keys = new Set<string>();
  private edges = new Set<Cmd>();
  private touchHeld = new Set<Cmd>();
  private padLast = new Set<Cmd>();
  private padEdges = new Set<Cmd>();
  private joy = { x: 0, z: 0 };
  public modality: "keys" | "touch" | "pad" = "keys";
  public gamepadName = "";
  private off: (() => void)[] = [];
  constructor(
    private active: () => boolean,
    private gesture: () => void,
    private menu: () => void,
    private cancelReading?: () => boolean,
    private combatLocked?: () => boolean,
  ) {
    const down = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.defaultPrevented ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (
        (e.code === "Space" || e.code === "Enter") &&
        e.target instanceof HTMLButtonElement
      )
        return;
      const bound = bindOf(e.code);
      if (bound === "pause") {
        if (this.active()) {
          e.preventDefault();
          if (!e.repeat) {
            if (this.cancelReading?.()) {
              // A page edge or combat tap queued before cancel must not reopen the trade or swing on the next fixed step.
              this.edges.delete("interact");
              this.padEdges.delete("interact");
              this.clearCombatBuffer();
            } else this.menu();
          }
        }
        return;
      }
      if (!this.active() || !bound) return;
      e.preventDefault();
      if (e.repeat) return;
      this.gesture();
      this.modality = "keys";
      this.keys.add(e.code);
      if (actions.has(bound as ActionName)) {
        const cmd = bound as Cmd;
        if (!(this.combatLocked?.() && COMBAT_ACTIONS.has(cmd))) {
          this.edges.add(cmd);
        }
      }
    };
    const up = (e: KeyboardEvent) => this.keys.delete(e.code);
    const lost = () => this.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", lost);
    this.off.push(
      () => window.removeEventListener("keydown", down),
      () => window.removeEventListener("keyup", up),
      () => window.removeEventListener("blur", lost),
    );
  }
  press(c: Cmd, kind: "keys" | "touch" = "touch") {
    this.gesture();
    this.modality = kind;
    if (!this.active()) return;
    this.touchHeld.add(c);
    if (!(this.combatLocked?.() && COMBAT_ACTIONS.has(c))) {
      this.edges.add(c);
    }
  }
  /** Non-consuming HUD projection of the same live inputs used by frame(). */
  isHeld(action: ActionName): boolean {
    if (!this.active()) return false;
    if (heldBind(this.keys, action) || this.touchHeld.has(action as Cmd))
      return true;
    try {
      const p = Array.from(navigator.getGamepads?.() || []).find(
        (q) => q?.connected,
      );
      return !!p?.buttons[PAD_BINDINGS[action]]?.pressed;
    } catch {
      return this.padLast.has(action as Cmd);
    }
  }
  release(c: Cmd) {
    this.touchHeld.delete(c);
  }
  /** A cancelled contact is not a release command. Keep an independent
   * hardware hold, and discard only an unconsumed attack edge. */
  abandonPointerAttack(): boolean {
    if (!this.touchHeld.delete("attack") || this.isHeld("attack")) return false;
    this.edges.delete("attack");
    return true;
  }
  stick(x: number, z: number) {
    this.modality = "touch";
    this.joy = { x, z };
  }
  clearCombatBuffer() {
    for (const action of COMBAT_ACTIONS) {
      this.edges.delete(action);
      this.padEdges.delete(action);
    }
  }
  clear() {
    this.keys.clear();
    this.edges.clear();
    this.touchHeld.clear();
    this.padEdges.clear();
    this.joy = { x: 0, z: 0 };
  }
  dispose() {
    this.clear();
    this.off.forEach((f) => f());
  }
  private connectedPad():Gamepad|undefined {
    try {
      return Array.from(navigator.getGamepads?.() || []).find(v=>!!v&&v.connected) as Gamepad|undefined;
    } catch {return undefined;}
  }
  private capturePad(p:Gamepad|undefined){
    const held=new Set<Cmd>();
    this.gamepadName=p?.id??"";
    if(p){
      const mapping=Object.entries(PAD_BINDINGS).filter(([c])=>c!=="run").map(([c,i])=>[i,c as Cmd] as const);
      for(const [i,c] of mapping)if(p.buttons[i]?.pressed)held.add(c);
      for(const c of held)if(!this.padLast.has(c)){
        this.gesture();
        this.modality="pad";
        if(c==="pause")this.menu();
        else if(!(this.combatLocked?.() && COMBAT_ACTIONS.has(c)))this.padEdges.add(c);
      }
    }
    this.padLast=held;
    return held;
  }
  /** Catch a short hardware edge without producing or draining a game frame. */
  pollPad(){if(this.active())this.capturePad(this.connectedPad());}
  frame(): Frame {
    const k = this.keys,
      j = this.joy;
    let x = j.x + Number(heldBind(k, "right")) - Number(heldBind(k, "left")),
      z = j.z + Number(heldBind(k, "down")) - Number(heldBind(k, "up"));
    const p=this.connectedPad();
    if (p) {
      let ax = p.axes[0] || 0,
        az = p.axes[1] || 0,
        m = Math.hypot(ax, az);
      if (m > 0.18) {
        let g = Math.min(1, (m - 0.18) / 0.82);
        x += (ax / m) * g;
        z += (az / m) * g;
        this.modality = "pad";
      }
    }
    const gameHeld=this.capturePad(p),padRun=!!p?.buttons[PAD_BINDINGS.run]?.pressed;
    const m = Math.hypot(x, z);
    if (m > 1) {
      x /= m;
      z /= m;
    }
    const edges = new Set([...this.edges, ...this.padEdges]);
    if (this.combatLocked?.()) {
      for (const action of COMBAT_ACTIONS) edges.delete(action);
    }
    this.edges.clear();
    this.padEdges.clear();
    return {
      x,
      z,
      run: heldBind(k, "run") || Math.hypot(j.x, j.z) > 0.86 || padRun,
      heldAttack:
        heldBind(k, "attack") ||
        this.touchHeld.has("attack") ||
        gameHeld.has("attack"),
      heldDodge:
        heldBind(k, "dodge") ||
        this.touchHeld.has("dodge") ||
        gameHeld.has("dodge"),
      heldGuard:
        heldBind(k, "guard") ||
        this.touchHeld.has("guard") ||
        gameHeld.has("guard"),
      edges,
    };
  }
}
