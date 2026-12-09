/** Deterministic tester. Sends only normal move / button frames; the state snapshot
 * is never edited, actors are never placed, and every route travels the actual floor. */
import { blank, type Frame, type Cmd } from "../src/game/simulation.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import {
  ARCHIPELAGO,
  walkable,
  sailable,
  SEA_BOUNDS,
  surfaceAt,
} from "../src/islands/world.ts";
import { WORLD, type V2 } from "../src/game/contract.ts";
import { floorLegal, len } from "../src/game/physics.ts";
export const input = (f: Partial<Frame> = {}): Frame => ({ ...blank(), ...f });
export const button = (g: CampaignGame, k: Cmd) =>
  g.step(input({ edges: new Set([k]) }));
export function line(a: V2, b: V2, ok: (p: V2) => boolean) {
  const n = Math.max(1, Math.ceil(len(a, b) / 0.04));
  for (let i = 1; i <= n; i++)
    if (!ok({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }))
      return false;
  return true;
}
type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };
export function pathfind(
  start: V2,
  end: V2,
  ok: (p: V2) => boolean,
  b: Bounds,
  cell: number,
): V2[] {
  if (line(start, end, ok)) return [end];
  const x0 = Math.floor(b.minX) - 1,
    z0 = Math.floor(b.minZ) - 1,
    nx = Math.ceil((b.maxX - x0 + 1) / cell),
    nz = Math.ceil((b.maxZ - z0 + 1) / cell),
    N = nx * nz;
  const key = (p: V2) =>
    Math.min(nz - 1, Math.max(0, Math.round((p.z - z0) / cell))) * nx +
    Math.min(nx - 1, Math.max(0, Math.round((p.x - x0) / cell)));
  const pos = (i: number) => ({
    x: x0 + (i % nx) * cell,
    z: z0 + Math.floor(i / nx) * cell,
  });
  const legal = new Int8Array(N);
  const good = (i: number) => {
    if (i < 0 || i >= N) return false;
    if (!legal[i]) legal[i] = ok(pos(i)) ? 1 : -1;
    return legal[i] > 0;
  };
  const anchor = (p: V2) => {
    const q = key(p);
    let best = -1,
      bd = 20;
    for (let z = -4; z <= 4; z++)
      for (let x = -4; x <= 4; x++) {
        let i = q + nx * z + x;
        if (!good(i)) continue;
        let d = len(p, pos(i));
        if (d < bd && line(p, pos(i), ok)) {
          best = i;
          bd = d;
        }
      }
    return best;
  };
  const st = anchor(start),
    ed = anchor(end);
  if (st < 0 || ed < 0)
    throw Error(
      "invalid route anchor " + JSON.stringify({ start, end, st, ed }),
    );
  const prev = new Int32Array(N).fill(-1),
    dist = new Float32Array(N).fill(Infinity),
    closed = new Uint8Array(N),
    heap: [number, number][] = [];
  const push = (i: number, k: number) => {
    let j = heap.length;
    heap.push([i, k]);
    while (j) {
      const p = (j - 1) >> 1;
      if (heap[p][1] <= k) break;
      heap[j] = heap[p];
      j = p;
    }
    heap[j] = [i, k];
  };
  const pop = () => {
    const first = heap[0],
      last = heap.pop()!;
    if (heap.length) {
      let j = 0;
      while (j * 2 + 1 < heap.length) {
        let c = j * 2 + 1;
        if (c + 1 < heap.length && heap[c + 1][1] < heap[c][1]) c++;
        if (heap[c][1] >= last[1]) break;
        heap[j] = heap[c];
        j = c;
      }
      heap[j] = last;
    }
    return first[0];
  };
  dist[st] = 0;
  push(st, 0);
  const goal = pos(ed);
  while (heap.length) {
    const i = pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === ed) break;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const v = i + dx + dz * nx;
      if (
        !good(v) ||
        closed[v] ||
        (dx && dz && (!good(i + dx) || !good(i + dz * nx))) ||
        !line(pos(i), pos(v), ok)
      )
        continue;
      const d = dist[i] + Math.hypot(dx, dz) * cell;
      if (d < dist[v]) {
        dist[v] = d;
        prev[v] = i;
        push(v, d + len(pos(v), goal));
      }
    }
  }
  if (!closed[ed])
    throw Error("no connected path " + JSON.stringify({ start, end }));
  const rev: V2[] = [end];
  for (let i = ed; i !== st; i = prev[i]) rev.push(pos(i));
  rev.push(pos(st));
  const raw = rev.reverse(),
    result: V2[] = [];
  let last = start;
  for (let k = 0; k < raw.length; ) {
    let j = k;
    while (j + 1 < raw.length && line(last, raw[j + 1], ok)) j++;
    result.push(raw[j]);
    last = raw[j];
    k = j + 1;
  }
  return result;
}
export function route(g: CampaignGame, end: V2, epsilon = 0.22) {
  const h = g.state.hero,
    j = g.journey,
    id = j.island,
    sea = j.region === "sea",
    arena = j.region === "arena",
    a = ARCHIPELAGO[id];
  const legal = (p: V2) =>
    sea
      ? sailable(p, 0.44)
      : arena
        ? floorLegal("arena", p, 0.35) &&
          WORLD.arena.covers.every((c) => len(c, p) > c.r + 0.38)
        : walkable(id, p, 0.34, j.flags);
  const p2h = () => [h.x, h.z];
  const b = sea
    ? SEA_BOUNDS
    : arena
      ? { minX: -10, maxX: 10, minZ: -8, maxZ: 7 }
      : a.bounds;
  for (let tries = 0; tries < 4; tries++) {
    if (len(h, end) <= epsilon) return;
    const way = pathfind(h, end, legal, b, sea ? 0.54 : 0.32);
    for (const [index, w] of way.entries()) {
      const tolerance = index === way.length - 1 ? epsilon : sea ? 0.11 : 0.027;
      let best = 1e5,
        stalled = 0;
      for (let i = 0; i < 5500 && len(h, w) > tolerance; i++) {
        const dx = w.x - h.x,
          dz = w.z - h.z,
          d = Math.hypot(dx, dz);
        if (d < best - 0.018) {
          best = d;
          stalled = 0;
        } else stalled++;
        if (stalled > 85) {
          if (process.env.RIPPLE_ROUTE_DEBUG)
            console.log(
              "stuck",
              JSON.stringify({
                start: p2h(),
                want: w,
                hvel: [h.vx, h.vz],
                ground: h.grounded,
                y: h.y,
                phase: h.phase,
                mode: j.region,
                ctx: g.state.context?.id,
              }),
            );
          break;
        }
        const mag = sea
          ? Math.min(1, Math.max(0.15, d / 2.4))
          : Math.min(1, Math.max(0.16, d / 1.05));
        const wind = !sea && !arena && surfaceAt(id, h, j.flags) === "wind",
          speed = d > 1.4 ? 4.45 : 3.08;
        g.step(
          input({
            x: (dx / d) * mag - (wind ? 0.25 / speed : 0),
            z: (dz / d) * mag + (wind ? 0.54 / speed : 0),
            run: d > 1.4,
          }),
        );
      }
      if (len(h, w) > tolerance) break;
    }
  }
  if (len(h, end) > epsilon)
    throw Error(
      "physical route stalled " +
        JSON.stringify({
          id,
          region: j.region,
          from: [h.x, h.z],
          end,
          material: g.physics.friction,
        }),
    );
}
export function goSite(g: CampaignGame, kind: string, order?: number) {
  const p = ARCHIPELAGO[g.journey.island].sites.find(
    (s) => s.kind === kind && (order === undefined || s.order === order),
  );
  if (!p) throw Error("missing " + kind);
  route(g, p, 0.115);
  for (let i = 0; i < 3; i++) g.step(input());
  if (g.state.context?.id !== p.id)
    throw Error(
      "rendered site not currently selected " +
        JSON.stringify([g.journey.island, p.id, g.state.context]),
    );
  return p;
}
export function fight(g: CampaignGame) {
  const s = g.state,
    j = g.journey,
    log: { hp: number; boss: number; events: string[] }[] = [];
  let guardTo = -1,
    seen = -1,
    attackClock = 0;
  for (let n = 0; n < 5000 && j.region === "arena" && !s.defeated; n++) {
    const h = s.hero,
      foes = [s.boss, ...(s.adds || [])].filter((b) => b && b.hp > 0);
    const b = foes.sort((a, b) => len(h, a!) - len(h, b!))[0];
    if (!b) break;
    const dx = b.x - h.x,
      dz = b.z - h.z,
      d = Math.max(0.01, Math.hypot(dx, dz)),
      f = input({ x: dx / d, z: dz / d });
    const keys = new Set<Cmd>();
    f.edges = keys;
    if (h.hp < 55 && g.tea) keys.add("tea");
    const danger =
      s.cue &&
      s.boss &&
      s.boss.phase === "active" &&
      s.bossMove === "slam" &&
      s.boss.phaseT >= 11 &&
      s.boss.phaseT < 15;
    if (danger && s.boss!.actionId !== seen) {
      seen = s.boss!.actionId;
      if (j.skills.includes("tide")) {
        keys.add("guard");
        guardTo = s.tick + 12;
      } else if (h.stamina > 30) keys.add("dodge");
    }
    if (s.tick < guardTo) f.heldGuard = true;
    else if (d < 2.02 && h.stamina > 8 && attackClock++ % 9 === 0) {
      keys.add("attack");
      f.heldAttack = true;
    }
    g.step(f);
    if (n % 180 === 0)
      log.push({
        hp: h.hp,
        boss: b.hp,
        events: s.events.slice(-5).map((e) => e.kind),
      });
  }
  if (!s.defeated)
    throw Error("did not clear " + j.island + " " + JSON.stringify(log));
}
