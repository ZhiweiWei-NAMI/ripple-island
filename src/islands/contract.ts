/** Paper archipelago contributor ABI v1. Pure local data; no shared engine imports.
 * Coordinates: metres, +Y up, +Z = model forward. Local floor tuples are [x,z].
 * A layout/example is not a launchable island; only the central integration can promote one. */
export const ISLAND_ABI = "ripple.island/v1" as const;
export const ISLAND_IDS = [
  "morning-moss",
  "moon-shell",
  "purple-bell",
  "red-maple",
  "wind-lantern",
  "lighthouse-center",
] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
export type PointXZ = readonly [x: number, z: number];
export interface Floor {
  readonly id: string;
  readonly outline: readonly PointXZ[];
  readonly y: number;
  readonly material: "earth" | "stone" | "timber" | "sugar" | "shallows";
}
export interface Marker {
  readonly id: string;
  readonly kind: "arrival" | "sign" | "rest" | "trialGate" | "exit" | "reward";
  readonly at: PointXZ;
  readonly label: string;
  readonly reach: number;
}
export interface IslandRoom {
  readonly id: string;
  readonly label: string;
  readonly floors: readonly Floor[];
  readonly markers: readonly Marker[];
}
export interface IslandModuleV1 {
  readonly schema: typeof ISLAND_ABI;
  readonly id: IslandId;
  readonly title: string;
  readonly status: "layout" | "candidate";
  readonly entry: {
    readonly room: string;
    readonly marker: string;
    readonly yaw: number;
  };
  readonly rooms: readonly IslandRoom[];
}
const goodId = (s: string) => /^[a-z][a-z0-9-]{0,47}$/.test(s);
const point = (p: PointXZ) =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every((n) => Number.isFinite(n) && Math.abs(n) < 10000);
function unique(ids: string[], scope: string) {
  if (ids.some((s) => !goodId(s)) || new Set(ids).size !== ids.length)
    throw Error(scope + ": invalid or duplicate IDs");
}
function area(a: readonly PointXZ[]) {
  return (
    a.reduce((s, p, i) => {
      const q = a[(i + 1) % a.length];
      return s + p[0] * q[1] - q[0] * p[1];
    }, 0) * 0.5
  );
}
function contains(p: PointXZ, a: readonly PointXZ[]) {
  let inside = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    const k = a[i],
      l = a[j];
    if (
      k[1] > p[1] !== l[1] > p[1] &&
      p[0] < ((l[0] - k[0]) * (p[1] - k[1])) / (l[1] - k[1]) + k[0]
    )
      inside = !inside;
  }
  return inside;
}
/** Readable content-only validation; callers cannot add simulation code, controls, assets URLs,
 * or game progress/event functions through this format. Artist-owned local resources stay inside
 * their own module until reviewed and embedded by the one-file build. */
export function defineIsland<const T extends IslandModuleV1>(spec: T): T {
  if (
    spec.schema !== ISLAND_ABI ||
    !ISLAND_IDS.includes(spec.id) ||
    !spec.title.trim() ||
    !spec.rooms.length ||
    !["layout", "candidate"].includes(spec.status)
  )
    throw Error("Unsupported island header");
  unique(
    spec.rooms.map((r) => r.id),
    spec.id + "/rooms",
  );
  for (const room of spec.rooms) {
    if (!room.label.trim() || !room.floors.length)
      throw Error("Room has no named floor");
    unique(
      room.floors.map((f) => f.id),
      room.id + "/floors",
    );
    unique(
      room.markers.map((m) => m.id),
      room.id + "/markers",
    );
    for (const f of room.floors)
      if (
        !f.outline.every(point) ||
        f.outline.length < 3 ||
        Math.abs(area(f.outline)) < 0.01 ||
        !Number.isFinite(f.y)
      )
        throw Error("Invalid floor " + f.id);
    for (const m of room.markers)
      if (
        !point(m.at) ||
        !m.label.trim() ||
        m.reach <= 0 ||
        m.reach > 5 ||
        !Number.isFinite(m.reach) ||
        !room.floors.some((f) => contains(m.at, f.outline))
      )
        throw Error("Invalid or unreachable marker " + m.id);
  }
  const spawn = spec.rooms
    .find((r) => r.id === spec.entry.room)
    ?.markers.find((m) => m.id === spec.entry.marker);
  if (!spawn || spawn.kind !== "arrival" || !Number.isFinite(spec.entry.yaw))
    throw Error("Invalid arrival reference");
  return spec;
}
