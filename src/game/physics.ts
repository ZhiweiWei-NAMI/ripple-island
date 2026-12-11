import type {Quay} from '../islands/harbour-planks.ts';
import R from "@dimforge/rapier3d-compat";
import { WORLD, FIELD, type WorldMode, type V2 } from "./contract.ts";
const EPS = 0.008,
  H = 0.43,
  HR = WORLD.metrics.heroRadius,
  SWEEP_SAMPLE = 0.035,
  MAX_SINGLE_STEP = 0.145,
  SUBSTEP_LEN = 0.08,
  SKIN = 0.0015,
  PROBE_R = 0.016,
  SECANT_BIAS = Math.asin(SKIN / PROBE_R),
  HEAD_ON_COS = 0.045;
let init: Promise<void> | undefined;
export const readyPhysics = () => (init ??= R.init());
export const len = (a: V2, b: V2) => Math.hypot(a.x - b.x, a.z - b.z);
export const unit = (x: number, z: number) => {
  const d = Math.hypot(x, z) || 1;
  return { x: x / d, z: z / d };
};
export const clamp = (v: number, l: number, h: number) =>
  Math.min(h, Math.max(l, v));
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
export interface MoveResult {
  x: number;
  y: number;
  z: number;
  grounded: boolean;
  dx: number;
  dz: number;
  blocked?: boolean;
  stalled?: boolean;
  wallNormals?: V2[];
}
function sweptCan(
  x0: number,
  z0: number,
  dx: number,
  dz: number,
  can: (x: number, z: number) => boolean,
) {
  const d = Math.hypot(dx, dz),
    n = Math.max(1, Math.ceil(d / SWEEP_SAMPLE));
  for (let i = 1; i <= n; i++) {
    if (!can(x0 + (dx * i) / n, z0 + (dz * i) / n)) return false;
  }
  return true;
}
function toiFraction(
  x0: number,
  z0: number,
  dx: number,
  dz: number,
  can: (x: number, z: number) => boolean,
) {
  const d = Math.hypot(dx, dz);
  if (d < 1e-8) return 0;
  const n = Math.max(1, Math.ceil(d / SWEEP_SAMPLE));
  let hit = n;
  for (let i = 1; i <= n; i++) {
    if (!can(x0 + (dx * i) / n, z0 + (dz * i) / n)) {
      hit = i;
      break;
    }
  }
  let lo = (hit - 1) / n,
    hi = hit / n;
  for (let it = 0; it < 10; it++) {
    const mid = (lo + hi) * 0.5;
    if (can(x0 + dx * mid, z0 + dz * mid)) lo = mid;
    else hi = mid;
  }
  return Math.max(0, lo - SKIN / d);
}
function resolveApproachSlide(
  x0: number,
  z0: number,
  dx: number,
  dz: number,
  can: (x: number, z: number) => boolean,
): { dx: number; dz: number; stalled: boolean; wallNormals: V2[] } {
  if (!can(x0, z0)) {
    return { dx: 0, dz: 0, stalled: true, wallNormals: [unit(dx, dz)] };
  }
  const t = toiFraction(x0, z0, dx, dz, can),
    p1x = x0 + dx * t,
    p1z = z0 + dz * t,
    rx = dx * (1 - t),
    rz = dz * (1 - t),
    remLen = Math.hypot(rx, rz);
  if (remLen < 1e-7) {
    return {
      dx: p1x - x0,
      dz: p1z - z0,
      stalled: true,
      wallNormals: [unit(dx, dz)],
    };
  }
  const baseAng = Math.atan2(rz, rx),
    probeR = PROBE_R,
    bins = 64,
    stepAng = (Math.PI * 2) / bins;
  const freeAt = (ang: number) =>
    can(p1x + Math.cos(ang) * probeR, p1z + Math.sin(ang) * probeR);
  const findRay = (sign: 1 | -1): number | null => {
    let prev = baseAng;
    for (let k = 1; k <= bins / 2; k++) {
      const cur = baseAng + sign * k * stepAng;
      if (freeAt(cur)) {
        let blocked = prev,
          free = cur;
        for (let it = 0; it < 6; it++) {
          const mid = (blocked + free) * 0.5;
          if (freeAt(mid)) free = mid;
          else blocked = mid;
        }
        return free + sign * SECANT_BIAS;
      }
      prev = cur;
    }
    return null;
  };
  const angL = findRay(1),
    angR = findRay(-1);
  const cosL =
      angL === null
        ? -1
        : (rx * Math.cos(angL) + rz * Math.sin(angL)) / remLen,
    cosR =
      angR === null
        ? -1
        : (rx * Math.cos(angR) + rz * Math.sin(angR)) / remLen;
  const bestCos = Math.max(cosL, cosR);
  if (bestCos <= HEAD_ON_COS) {
    const normals: V2[] = [];
    if (angL !== null) {
      const ux = Math.cos(angL),
        uz = Math.sin(angL),
        n1 = { x: uz, z: -ux };
      normals.push(
        n1.x * rx + n1.z * rz >= 0 ? n1 : { x: -n1.x, z: -n1.z },
      );
    }
    if (angR !== null) {
      const ux = Math.cos(angR),
        uz = Math.sin(angR),
        n2 = { x: uz, z: -ux };
      normals.push(
        n2.x * rx + n2.z * rz >= 0 ? n2 : { x: -n2.x, z: -n2.z },
      );
    }
    if (!normals.length) normals.push(unit(rx, rz));
    return { dx: p1x - x0, dz: p1z - z0, stalled: true, wallNormals: normals };
  }
  const sideSign: 1 | -1 = cosL >= cosR ? 1 : -1,
    winAng = sideSign === 1 ? angL! : angR!,
    sTarget = remLen * bestCos;
  let chosenAng = winAng,
    fullSlide = sweptCan(
      p1x,
      p1z,
      Math.cos(chosenAng) * sTarget,
      Math.sin(chosenAng) * sTarget,
      can,
    );
  if (!fullSlide) {
    for (const bend of [0.02, 0.045, 0.075]) {
      const cand = winAng + sideSign * bend;
      if (
        sweptCan(
          p1x,
          p1z,
          Math.cos(cand) * sTarget,
          Math.sin(cand) * sTarget,
          can,
        )
      ) {
        chosenAng = cand;
        fullSlide = true;
        break;
      }
    }
  }
  const ux = Math.cos(chosenAng),
    uz = Math.sin(chosenAng);
  let wn: V2 = { x: uz, z: -ux };
  if (wn.x * rx + wn.z * rz < 0) wn = { x: -wn.x, z: -wn.z };
  if (fullSlide) {
    return {
      dx: p1x + ux * sTarget - x0,
      dz: p1z + uz * sTarget - z0,
      stalled: false,
      wallNormals: [wn],
    };
  }
  const ts = toiFraction(p1x, p1z, ux * sTarget, uz * sTarget, can),
    p2x = p1x + ux * sTarget * ts,
    p2z = p1z + uz * sTarget * ts;
  return {
    dx: p2x - x0,
    dz: p2z - z0,
    stalled: true,
    wallNormals: [wn, unit(ux, uz)],
  };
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
}
export class Surface {
  private pawnHandles = new Set<number>();
  private arenaCoverByHandle = new Map<number, string>();
  private flatFloor: {top:number;apron:number}|null=null;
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
  private moveSingle(
    id: "hero" | "boss",
    dx: number,
    dz: number,
    dy: number,
    sugarSlide: boolean,
  ): MoveResult & { rawY: number } {
    const hero = id === "hero",
      body = hero ? this.heroBody : this.foeBody!,
      co = hero ? this.heroCollider : this.foeCollider!,
      k = hero ? this.controller : this.foeController!,
      r = hero ? HR : WORLD.metrics.bossRadius,
      b = body.translation(),
      l = hero ? H + HR : 0.6 + WORLD.metrics.bossRadius;
    const reqDx = dx,
      reqDz = dz;
    const rawCan = (x: number, z: number) =>
      (this.terrain
        ? this.terrain.walk({ x, z }, r)
        : floorLegal(this.mode, { x, z }, r)) &&
      (hero || x > FIELD.arenaSafeX + 0.8);
    const can =
      sugarSlide && hero && this.mode === "approach"
        ? (x: number, z: number) =>
            rawCan(x, z) && rawCan(Math.fround(x), Math.fround(z))
        : rawCan;
    let blocked = false,
      stalled = false;
    const wallNormals: V2[] = [];
    if (sugarSlide && hero && this.mode === "approach") {
      if ((dx !== 0 || dz !== 0) && !sweptCan(b.x, b.z, dx, dz, can)) {
        blocked = true;
        const slid = resolveApproachSlide(b.x, b.z, dx, dz, can);
        dx = slid.dx;
        dz = slid.dz;
        stalled = slid.stalled;
        wallNormals.push(...slid.wallNormals);
      }
    } else if (!can(b.x + dx, b.z + dz)) {
      blocked = true;
      if (can(b.x + dx, b.z)) {
        wallNormals.push({ x: 0, z: dz >= 0 ? 1 : -1 });
        dz = 0;
      } else if (can(b.x, b.z + dz)) {
        wallNormals.push({ x: dx >= 0 ? 1 : -1, z: 0 });
        dx = 0;
      } else {
        stalled = true;
        wallNormals.push(unit(dx, dz));
        dx = dz = 0;
      }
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
    if (sugarSlide && (reqDx !== 0 || reqDz !== 0)) {
      const postContacts = k.numComputedCollisions();
      for (let i = 0; i < postContacts; i++) {
        const hit = k.computedCollision(i);
        if (!hit) continue;
        const hn = hit.normal1,
          hm = Math.hypot(hn.x, hn.z);
        if (hm > 0.55 && reqDx * hn.x + reqDz * hn.z < -1e-5) {
          blocked = true;
          wallNormals.push({ x: -hn.x / hm, z: -hn.z / hm });
        }
      }
    }
    const x = b.x + m.x,
      z = b.z + m.z;
    if (!can(x, z)) {
      if (
        sugarSlide &&
        hero &&
        this.mode === "approach" &&
        (dx !== 0 || dz !== 0) &&
        can(b.x + dx, b.z + dz)
      ) {
        m = { x: dx, y: m.y, z: dz };
      } else {
        blocked = true;
        stalled = true;
        if (!wallNormals.length)
          wallNormals.push(unit(reqDx || m.x, reqDz || m.z));
        m = { x: 0, y: m.y, z: 0 };
      }
    }
    if (
      sugarSlide &&
      blocked &&
      Math.hypot(m.x, m.z) < 1e-5 &&
      Math.hypot(reqDx, reqDz) > 1e-5
    ) {
      stalled = true;
    }
    const pos =
      sugarSlide && hero && this.mode === "approach"
        ? {
            x: Math.fround(b.x + m.x),
            y: b.y + m.y,
            z: Math.fround(b.z + m.z),
          }
        : { x: b.x + m.x, y: b.y + m.y, z: b.z + m.z };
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
      rawY: pos.y,
      grounded,
      dx: m.x,
      dz: m.z,
      blocked,
      stalled,
      wallNormals,
    };
  }
  move(
    id: "hero" | "boss",
    dx: number,
    dz: number,
    dy: number,
    sugarSlide = false,
  ): MoveResult {
    if (!Number.isFinite(dx + dz + dy)) dx = dz = dy = 0;
    const stepLen = Math.hypot(dx, dz);
    if (stepLen <= MAX_SINGLE_STEP || id !== "hero" || this.mode !== "approach") {
      const r = this.moveSingle(id, dx, dz, dy, sugarSlide);
      return {
        x: r.x,
        y: r.y,
        z: r.z,
        grounded: r.grounded,
        dx: r.dx,
        dz: r.dz,
        blocked: r.blocked,
        stalled: r.stalled,
        wallNormals: r.wallNormals,
      };
    }
    const body = id === "hero" ? this.heroBody : this.foeBody!,
      origin = body.translation(),
      maxIters = Math.min(2048, Math.max(2, Math.ceil(stepLen / SUBSTEP_LEN))),
      sdy = dy / maxIters,
      subSlide = sugarSlide || (id === "hero" && this.mode === "approach");
    let remX = dx,
      remZ = dz,
      cur = { x: origin.x, y: origin.y, z: origin.z },
      outY = 0,
      grounded = this.grounded,
      blocked = false,
      stalled = false;
    const wallNormals: V2[] = [];
    for (let i = 0; i < maxIters; i++) {
      const remLen = Math.hypot(remX, remZ);
      if (remLen < 1e-6) break;
      const stepFrac = Math.min(1, SUBSTEP_LEN / remLen),
        sdx = remX * stepFrac,
        sdz = remZ * stepFrac;
      remX -= sdx;
      remZ -= sdz;
      const r = this.moveSingle(id, sdx, sdz, sdy, subSlide);
      cur = { x: r.x, y: r.rawY, z: r.z };
      outY = r.y;
      grounded = r.grounded;
      if (r.blocked) {
        blocked = true;
        if (r.wallNormals?.length) {
          wallNormals.push(...r.wallNormals);
          for (const wn of r.wallNormals) {
            const into = remX * wn.x + remZ * wn.z;
            if (into > 0) {
              remX -= into * wn.x;
              remZ -= into * wn.z;
            }
          }
        }
      }
      if (r.stalled || Math.hypot(remX, remZ) < 1e-5) {
        if (r.stalled) stalled = true;
        break;
      }
      if (i + 1 < maxIters) body.setTranslation(cur, false);
    }
    body.setTranslation(origin, false);
    body.setNextKinematicTranslation(cur);
    return {
      x: cur.x,
      y: outY,
      z: cur.z,
      grounded,
      dx: cur.x - origin.x,
      dz: cur.z - origin.z,
      blocked,
      stalled,
      wallNormals,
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
