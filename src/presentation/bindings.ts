/** Physical codes are the source of truth for both Controls and visible glyph labels. */
export const PAPER_BINDINGS = Object.freeze({
  up: Object.freeze(["KeyW", "ArrowUp"]),
  left: Object.freeze(["KeyA", "ArrowLeft"]),
  down: Object.freeze(["KeyS", "ArrowDown"]),
  right: Object.freeze(["KeyD", "ArrowRight"]),
  run: Object.freeze(["ShiftLeft", "ShiftRight"]),
  attack: Object.freeze(["KeyJ"]),
  dodge: Object.freeze(["KeyK", "Space"]),
  guard: Object.freeze(["KeyL"]),
  interact: Object.freeze(["KeyE"]),
  tea: Object.freeze(["KeyH"]),
  pause: Object.freeze(["Escape"]),
});
export type BindName = keyof typeof PAPER_BINDINGS;
export type FaceName = "attack" | "dodge" | "guard" | "interact";
export type ActionName = FaceName | "tea" | "pause";
export const FACE_SLOTS: readonly FaceName[] = Object.freeze([
  "attack",
  "dodge",
  "guard",
  "interact",
]);
export const PAD_BINDINGS = Object.freeze({
  attack: 2,
  dodge: 1,
  guard: 4,
  interact: 0,
  tea: 3,
  pause: 9,
  run: 10,
});
const symbols: Readonly<Record<string, string>> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Space: "空格",
  Escape: "Esc",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
};
const codes: Record<string, BindName> = Object.create(null);
for (const [k, list] of Object.entries(PAPER_BINDINGS))
  for (const c of list) {
    if (codes[c]) throw Error("Duplicate physical key: " + c);
    codes[c] = k as BindName;
  }
Object.freeze(codes);
export const bindOf = (code: string): BindName | undefined => codes[code];
export const heldBind = (set: ReadonlySet<string>, name: BindName) =>
  PAPER_BINDINGS[name].some((code) => set.has(code));
export const displayCode = (code: string) =>
  symbols[code] || (code.startsWith("Key") ? code.slice(3) : code);
export const keycap = (id: BindName) =>
  [...new Set(PAPER_BINDINGS[id].map(displayCode))].join(" / ");
export const moveCaps = () =>
  [0, 1]
    .map((i) =>
      (["up", "left", "down", "right"] as const)
        .map((k) => displayCode(PAPER_BINDINGS[k][i]))
        .join(""),
    )
    .join(" / ");
export const shortcut = (id: BindName) =>
  [
    ...new Set(
      PAPER_BINDINGS[id].map((k) =>
        k.startsWith("Key") ? k.slice(3) : k.startsWith("Shift") ? "Shift" : k,
      ),
    ),
  ].join(" ");
const padLabels: Readonly<Record<number, string>> = {
  0: "A",
  1: "B",
  2: "X",
  3: "Y",
  4: "LB",
  9: "Menu",
  10: "L3",
};
export const padcap = (id: keyof typeof PAD_BINDINGS) =>
  padLabels[PAD_BINDINGS[id]];
