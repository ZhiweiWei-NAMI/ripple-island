import type {Quay} from '../islands/harbour-planks.ts';
import R from "@dimforge/rapier3d-compat";
import { PURPLE_SHORTCUT, routeDistance } from "../islands/world.ts";
import { WORLD, FIELD, type WorldMode, type V2 } from "./contract.ts";
const EPS = 0.008,
  H = 0.43,
  HR = WORLD.metrics.heroRadius;
const SLIDE_RADS = [
  0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 0.98, 1.12, 1.26, 1.36,
] as const;
let init: Promise<void> | undefined;
export const readyPhysics = () => (init ??= R.init());
export const len = (a: V2, b: V2) => Math.hypot(a.x - b.x, a.z - b.z);
export const unit = (x: number, z: number) => {
  const d = Math.hypot(x, z) || 1;
  return { x: x / d, z: z / d };
};
export const clamp = (v: number, l: number, h: number) =>
  Math.min(h, Math.max(l, v));
function slideWalkableStep(
  rawCan: (x: number, z: number) => boolean,
  bx: number,
  bz: number,
  dx: number,
  dz: number,
) {
  const can = (x: number, z: number) =>
    rawCan(x, z) && rawCan(Math.fround(x), Math.fround(z));
  const L = Math.hypot(dx, dz);
  if (L <= 1e-8) return { dx: 0, dz: 0 };
  const ux = dx / L,
    uz = dz / L;
  let lo = 0,
    hi = 1;
  if (can(bx, bz)) {
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) * 0.5;
      if (can(bx + dx * mid, bz + dz * mid)) lo = mid;
      else hi = mid;
    }
  }
  const px = bx + dx * lo,
    pz = bz + dz * lo,
    rx = dx * (1 - lo),
    rz = dz * (1 - lo),
    rem = L * (1 - lo);
  let bestDx = px - bx,
    bestDz = pz - bz,
    bestProj = L * lo;
  if (rem > 1e-6) {
    const trySlide = (sx: number, sz: number) => {
      const tx = px + sx,
        tz = pz + sz;
      if (!can(tx, tz)) return;
      const ndx = tx - bx,
        ndz = tz - bz,
        proj = ndx * ux + ndz * uz;
      if (proj > bestProj) {
        bestProj = proj;
        bestDx = ndx;
        bestDz = ndz;
      }
    };
    trySlide(rx, 0);
    trySlide(0, rz);
    for (const th of SLIDE_RADS) {
      const c = Math.cos(th),
        s = Math.sin(th),
        step = rem * c;
      trySlide(step * (ux * c - uz * s), step * (ux * s + uz * c));
      trySlide(step * (ux * c + uz * s), step * (-ux * s + uz * c));
    }
  }
  if (!can(bx + bestDx, bz + bestDz)) return { dx: 0, dz: 0 };
  return { dx: bestDx, dz: bestDz };
}
function seg(p: V2, a: readonly number[], b: readonly number[]) {
  const x = b[0] - a[0],
    z = b[1] - a[1],
    l = x * x + z * z,
    k = clamp(((p.x - a[0]) * x + (p.z - a[1]) * z) / (l || 1), 0, 1);
  return Math.hypot(p.x - a[0] - x * k, p.z - a[1] - z * k);
}
function poly(p: V2, arr: readonly (readonly number[])[]) {
  let v = false;
  for (let i = 0, j = arr.length - 1; i < arr.length; j = i++) {
    const a = arr[i],
      b = arr[j];
    if (
      a[1] > p.z !== b[1] > p.z &&
      p.x < ((b[0] - a[0]) * (p.z - a[1])) / (b[1] - a[1]) + a[0]
    )
      v = !v;
  }
  return v;
}
export function floorLegal(mode: WorldMode, p: V2, r: number = HR) {
  if (!Number.isFinite(p.x + p.z)) return false;
  if (mode === "approach") {
    const a = WORLD.approach;
    return [
      [a.path, a.pathRadius],
      [a.spur, a.spurRadius],
    ].some(([path, w]) => {
      const ps = path as readonly (readonly number[])[];
      return ps
        .slice(1)
        .some((b, i) => seg(p, ps[i], b) <= (w as number) - r + 1e-6);
    });
  }
  const a = WORLD.arena.outline;
  return (
    poly(p, a) &&
    a.every((v, i) => seg(p, v, a[(i + 1) % a.length]) >= r - 0.003)
  );
}
export function wet(p: V2) {
  const a = WORLD.arena.shallows;
  return ((p.x - a.x) / a.rx) ** 2 + ((p.z - a.z) / a.rz) ** 2 < 1;
}
export function isSugar(p: V2) {
  const a = FIELD.sugar;
  return Math.abs(p.x - a.x) < a.hw + 0.04 && Math.abs(p.z - a.z) < a.hz + 0.03;
}
export function surfaceHeight(m: WorldMode, p: V2) {
  if (m !== "approach") return 0;
  let h = isSugar(p) ? FIELD.sugar.h : 0;
  for (const q of FIELD.steps)
    if (
      Math.abs(p.x - q.x) <= q.hw + 0.06 &&
      Math.abs(p.z - q.z) <= q.hz + 0.05
    )
      h = Math.max(h, q.h);
  return h;
}
export interface TerrainSpec {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  walk: (p: V2, r: number) => boolean;
  height: (p: V2) => number;
  surface: (p: V2) => string;
  colliders: readonly (V2 & { r: number; h: number })[];
  quay?:Quay;
  localCap?:{minX:number;maxX:number;minZ:number;maxZ:number;xyz:Float32Array};
  spawnHeight?:(p:V2)=>number;
  /** Optional flush, grid-aligned walkway. The dense ground does not overlap its single sole contact. */
  flatDeck?: {minX:number;maxX:number;minZ:number;maxZ:number;y:number;cheek:{x:number;z:number;w:number;h:number;d:number}};
  /** Optional non-axis-aligned level bridge span elevation so coplanar trimesh seams never consume horizontal stride. */
  flatSpan?: (p: V2) => number | undefined;
}
export class Surface {
  private pawnHandles = new Set<number>();
  private arenaCoverByHandle = new Map<number, string>();
  private flatFloor: {top:number;apron:number}|null=null;
  private groundHandle: number | null = null;
  terrain: TerrainSpec | null;
  world: R.World;
  controller: R.KinematicCharacterController;
  heroBody: R.RigidBody;
  heroCollider: R.Collider;
  // A named, physically independent KCC per actor. The boss never overrides the hero controller.
  foeBody: R.RigidBody | null = null;
  foeCollider: R.Collider | null = null;
  foeController: R.KinematicCharacterController | null = null;
  mode: WorldMode;
  foeCollapsed = false;
  grounded = true;
  steps = 0;
  lastFriction = 0.8;
  contacts = 0;
  constructor(
    mode: WorldMode,
    at: V2,
    foe: V2 | null = null,
    terrain: TerrainSpec | null = null,
  ) {
    this.terrain = terrain;
    this.mode = mode;
    this.world = new R.World({ x: 0, y: -12, z: 0 });
    this.world.timestep = 1 / 60;
    const box = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      f: number,
    ) =>
      this.world.createCollider(
        R.ColliderDesc.cuboid(w, h, d).setTranslation(x, y, z).setFriction(f),
      );
    // Analytic shoreline keeps actors on the visible land; Rapier supplies contact, step and support correction.
    if (terrain) {
      const a = terrain.bounds,
        x0 = Math.floor(a.minX) - 1,
        z0 = Math.floor(a.minZ) - 1,
        nx = Math.ceil((a.maxX - x0 + 1) * 2),
        nz = Math.ceil((a.maxZ - z0 + 1) * 2);
      const deck = terrain.flatDeck, patch=terrain.localCap;
      const verts: number[] = [],
        tri: number[] = [];
      for (let z = 0; z <= nz; z++)
        for (let x = 0; x <= nx; x++) {
          const xx = x0 + x * 0.5,
            zz = z0 + z * 0.5;
          verts.push(xx, terrain.height({ x: xx, z: zz }), zz);
          if (x < nx && z < nz && !(patch&&xx>=patch.minX&&xx+.5<=patch.maxX&&zz>=patch.minZ&&zz+.5<=patch.maxZ) && !(deck && xx >= deck.minX && xx+.5 <= deck.maxX &&
              zz >= deck.minZ && zz+.5 <= deck.maxZ)) {
            const i = z * (nx + 1) + x;
            tri.push(i, i + nx + 1, i + 1, i + 1, i + nx + 1, i + nx + 2);
          }
        }
      if(patch){const start=verts.length/3;for(const v of patch.xyz)verts.push(v);
        for(let i=0;i<patch.xyz.length/3;i++)tri.push(start+i);}
      const ground = this.world.createCollider(
        R.ColliderDesc.trimesh(
          new Float32Array(verts),
          new Uint32Array(tri),
        ).setFriction(0.8),
      );
      this.groundHandle = ground.handle;
      if(terrain.quay){
        // Separate oriented boards, with the same full extent and gaps as
        // the actual mesh. A capsule spans a 14mm seam; a point ray does not.
        const q=terrain.quay,y=(q.top+q.bottom)*.5,sy=(q.top-q.bottom)*.5;
        for(const p of q.panels)this.world.createCollider(R.ColliderDesc.cuboid(q.width/2,sy,q.depth/2)
          .setTranslation(p.x,y,p.z).setRotation({x:0,y:Math.sin(q.yaw/2),z:0,w:Math.cos(q.yaw/2)}).setFriction(.8));
      }
      if (deck) {
        const {minX,maxX,minZ,maxZ,y,cheek:q} = deck;
        const panel=box((minX+maxX)/2,y-.12,(minZ+maxZ)/2,(maxX-minX)/2,.12,(maxZ-minZ)/2,.8);
        this.flatFloor={top:panel.handle,apron:ground.handle};
        box(q.x,y+q.h/2,q.z,q.w/2,q.h/2,q.d/2,.8);
      }
      for (const c of terrain.colliders)
        this.world.createCollider(
          R.ColliderDesc.cylinder(c.h * 0.5, c.r).setTranslation(
            c.x,
            terrain.height(c) + c.h * 0.5,
            c.z,
          ),
        );
    } else box(0, -0.15, 0, 16, 0.15, 12, 0.8);
    if (!terrain && mode === "approach") {
      const a = FIELD.sugar;
      box(a.x, a.h / 2, a.z, a.hw, a.h / 2, a.hz, 0.05);
      for (const q of FIELD.steps)
        box(q.x, q.h / 2, q.z, q.hw, q.h / 2, q.hz, 0.9);
    }
    if (mode === "arena")
      for (const q of WORLD.arena.covers) {
        const co = this.world.createCollider(
          R.ColliderDesc.cylinder(q.h / 2, q.r)
            .setTranslation(q.x, q.h / 2, q.z)
            .setFriction(0.75),
        );
        this.arenaCoverByHandle.set(co.handle, q.id);
      }
    this.heroBody = this.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(
        at.x,
        H + HR + (terrain?.spawnHeight?.(at) ?? terrain?.height(at) ?? surfaceHeight(mode, at)) + 0.012,
        at.z,
      ),
    );
    this.heroCollider = this.world.createCollider(
      R.ColliderDesc.capsule(H, HR),
      this.heroBody,
    );
    this.pawnHandles.add(this.heroCollider.handle);
    this.controller = this.controllerFor();
    if (foe) {
      this.foeBody = this.world.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased().setTranslation(
          foe.x,
          0.6 + WORLD.metrics.bossRadius + 0.012,
          foe.z,
        ),
      );
      this.foeCollider = this.world.createCollider(
        R.ColliderDesc.capsule(0.6, WORLD.metrics.bossRadius),
        this.foeBody,
      );
      this.pawnHandles.add(this.foeCollider.handle);
      this.foeController = this.controllerFor();
    }
    this.world.step();
  }
  controllerFor() {
    const c = this.world.createCharacterController(EPS);
    c.setUp({ x: 0, y: 1, z: 0 });
    c.enableAutostep(0.25, 0.19, false);
    c.enableSnapToGround(0.25);
    c.setSlideEnabled(true);
    c.setMaxSlopeClimbAngle(Math.PI * 0.27);
    return c;
  }
  move(id: "hero" | "boss", dx: number, dz: number, dy: number) {
    const hero = id === "hero",
      body = hero ? this.heroBody : this.foeBody!,
      co = hero ? this.heroCollider : this.foeCollider!,
      k = hero ? this.controller : this.foeController!,
      r = hero ? HR : WORLD.metrics.bossRadius,
      b = body.translation(),
      l = hero ? H + HR : 0.6 + WORLD.metrics.bossRadius;
    const rawCan = (x: number, z: number) =>
      (this.terrain
        ? this.terrain.walk({ x, z }, r)
        : floorLegal(this.mode, { x, z }, r)) &&
      (hero || x > FIELD.arenaSafeX + 0.8);
    const f32Safe = hero && !!this.terrain && this.mode !== "arena";
    const can = (x: number, z: number) =>
      rawCan(x, z) && (!f32Safe || rawCan(Math.fround(x), Math.fround(z)));
    if (!can(b.x + dx, b.z + dz)) {
      if (hero && this.terrain && this.mode !== "arena") {
        const slid = slideWalkableStep(can, b.x, b.z, dx, dz);
        dx = slid.dx;
        dz = slid.dz;
      } else if (can(b.x + dx, b.z)) dz = 0;
      else if (can(b.x, b.z + dz)) dx = 0;
      else dx = dz = 0;
    }
    k.computeColliderMovement(
      co,
      { x: dx, y: dy, z: dz },
      undefined,
      undefined,
      (c) => !this.pawnHandles.has(c.handle),
    );
    let m = k.computedMovement();
    const grounded = k.computedGrounded(), contacts = k.numComputedCollisions();
    const deck=this.terrain?.flatDeck, floor=this.flatFloor;
    if (hero && deck && floor && contacts && dy<=0 && dy>-.035 && (dx!==0||dz!==0) &&
        Math.abs(b.y-l-EPS-deck.y)<.025) {
      const inside=(x:number,z:number)=>x>=deck.minX&&x<=deck.maxX&&z>=deck.minZ&&z<=deck.maxZ;
      const next={x:b.x+dx,z:b.z+dz};
      if ((inside(b.x,b.z)||inside(next.x,next.z)) && this.terrain!.height(b)===deck.y &&
          this.terrain!.height(next)===deck.y) {
        // Separately resolve tangential motion on the actual flat support. Mixing the
        // downward grounding bias with a near-up coplanar normal can terminate the
        // cast at first toe contact and consume the rest of the horizontal stride.
        // Check every witness first. A side hit, shoulder, prop or off-deck step is
        // never converted to a support; the second KCC sweep still includes obstacles.
        let onlyTop=true;
        for(let i=0;i<contacts;i++){
          const hit=k.computedCollision(i), id=hit?.collider?.handle;
          if (!hit || (id!==floor.top && id!==floor.apron) ||
              hit.normal1.y<.997 || Math.abs(hit.witness1.y-deck.y)>.003){onlyTop=false;break;}
        }
        if (onlyTop) {
          const normalY=m.y;
          k.computeColliderMovement(co,{x:dx,y:0,z:dz},undefined,undefined,c=>
            !this.pawnHandles.has(c.handle)&&c.handle!==floor.top&&c.handle!==floor.apron);
          const tangent=k.computedMovement();
          m={x:tangent.x,y:normalY,z:tangent.z};
        }
      }
    }
    const flatSpanAt = (p: V2) =>
      this.terrain?.flatSpan
        ? this.terrain.flatSpan(p)
        : this.terrain &&
            routeDistance(p, PURPLE_SHORTCUT) <= PURPLE_SHORTCUT.r &&
            this.terrain.height(p) === 0 &&
            can(p.x, p.z)
          ? 0
          : undefined;
    const spanY =
      hero && !deck && this.groundHandle !== null ? flatSpanAt(b) : undefined;
    if (
      spanY !== undefined &&
      contacts &&
      dy <= 0 &&
      dy > -0.035 &&
      (dx !== 0 || dz !== 0) &&
      Math.abs(b.y - l - EPS - spanY) < 0.025 &&
      flatSpanAt({ x: b.x + dx, z: b.z + dz }) === spanY
    ) {
      let onlyTop = true;
      for (let i = 0; i < contacts; i++) {
        const hit = k.computedCollision(i);
        if (
          !hit ||
          hit.collider?.handle !== this.groundHandle ||
          hit.normal1.y < 0.997 ||
          Math.abs(hit.witness1.y - spanY) > 0.003
        ) {
          onlyTop = false;
          break;
        }
      }
      if (onlyTop) {
        const normalY = m.y,
          gh = this.groundHandle!;
        k.computeColliderMovement(
          co,
          { x: dx, y: 0, z: dz },
          undefined,
          undefined,
          (c) => !this.pawnHandles.has(c.handle) && c.handle !== gh,
        );
        const tangent = k.computedMovement();
        m = { x: tangent.x, y: normalY, z: tangent.z };
      }
    }
    const x = b.x + m.x,
      z = b.z + m.z;
    if (!can(x, z)) m = { x: 0, y: m.y, z: 0 };
    const pos = { x: b.x + m.x, y: b.y + m.y, z: b.z + m.z };
    body.setNextKinematicTranslation(pos);
    if (hero) {
      this.grounded =
        grounded ||
        pos.y - l <
          (this.terrain?.height(pos) ?? surfaceHeight(this.mode, pos)) + 0.03;
      this.contacts += contacts;
      this.lastFriction = (
        this.terrain
          ? this.terrain.surface(pos) === "sugar"
          : this.mode === "approach" && isSugar(pos)
      )
        ? 0.05
        : 0.8;
    }
    return {
      x: pos.x,
      y: Math.max(0, pos.y - l - EPS),
      z: pos.z,
      grounded,
      dx: m.x,
      dz: m.z,
    };
  }
  /** Only for a collider that physically registered the prior KCC collision. */
  openArenaCover(id: string) {
    for (const [handle, n] of this.arenaCoverByHandle) {
      if (n !== id) continue;
      const co = this.world.getCollider(handle);
      if (!co) return false;
      this.world.removeCollider(co, true);
      this.arenaCoverByHandle.delete(handle);
      return true;
    }
    return false;
  }
  addExtra(p: V2, r: number, half: number) {
    const body = this.world.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased().setTranslation(
          p.x,
          r + half + 0.01,
          p.z,
        ),
      ),
      c = this.world.createCollider(R.ColliderDesc.capsule(half, r), body),
      k = this.controllerFor();
    this.pawnHandles.add(c.handle);
    return {
      move: (dx: number, dz: number, reportCover = false) => {
        const b = body.translation();
        const can = (x: number, z: number) =>
          floorLegal("arena", { x, z }, r) && x > FIELD.arenaSafeX + 0.7;
        if (!can(b.x + dx, b.z + dz)) {
          if (can(b.x + dx, b.z)) dz = 0;
          else if (can(b.x, b.z + dz)) dx = 0;
          else dx = dz = 0;
        }
        k.computeColliderMovement(
          c,
          { x: dx, y: -0.06, z: dz },
          undefined,
          undefined,
          (o) => !this.pawnHandles.has(o.handle),
        );
        const v = k.computedMovement(),
          q = { x: b.x + v.x, y: b.y + v.y, z: b.z + v.z };
        body.setNextKinematicTranslation(q);
        let cover: {
          id: string;
          x: number;
          y: number;
          z: number;
          nx: number;
          nz: number;
        } | null = null;
        if (reportCover) {
          for (let i = 0; i < k.numComputedCollisions(); i++) {
            const c = k.computedCollision(i),
              id =
                c?.collider && this.arenaCoverByHandle.get(c.collider.handle);
            if (!c || !id) continue;
            const n = c.normal1,
              p = c.witness1,
              m = Math.hypot(n.x, n.z);
            if (m > 0.55 && dx * n.x + dz * n.z < -0.001) {
              cover = { id, x: p.x, y: p.y, z: p.z, nx: n.x / m, nz: n.z / m };
              break;
            }
          }
        }
        return { x: q.x, z: q.z, y: Math.max(0, q.y - r - half - EPS), cover };
      },
    };
  }
  step() {
    this.world.step();
    this.steps++;
  }
  dispose() {
    this.world.free();
  }
}
