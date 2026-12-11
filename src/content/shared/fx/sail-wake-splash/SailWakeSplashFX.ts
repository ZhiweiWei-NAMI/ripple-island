import * as THREE from 'three';
import type { Feedback, Runtime } from '../../../../game/contract';
import type { SkillInk } from '../../../../fx/skill-ink';
import { OCEAN_Y } from '../../../../islands/world';
import assetSpecJson from './asset.json';

export type SailWakeSplashAssetSpec = typeof assetSpecJson;

export interface SailWakeSplashStats {
  activeWakeNodes: number;
  activeSplashParticles: number;
  maxParticles: number;
  materials: number;
  wakeRibbonTriangles: number;
  particleInstanceTriangles: number;
}

interface WakeNode {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  tick: number;
}

interface SplashShard {
  live: boolean;
  bornTick: number;
  lifeSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  spin: number;
  roll: number;
  colorHex: string;
}

const TAU = Math.PI * 2;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth01 = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

function makeSeededRng(seed: number): () => number {
  let s = (seed | 0) || 17389;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Watertight 12-triangle folded-paper sea-spray octa-droplet (openEdges = 0, positive volume). */
function buildWatertightSprayDropletGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const top: [number, number, number] = [0, 0.16, 0];
  const bot: [number, number, number] = [0, -0.09, 0];
  const mid: Array<[number, number, number]> = [
    [0.10, 0.0, 0.0],
    [0.03, 0.0, 0.09],
    [-0.08, 0.0, 0.06],
    [-0.08, 0.0, -0.06],
    [0.03, 0.0, -0.09],
  ];
  const cTop = new THREE.Color('#FAF6EE');
  const cMid = new THREE.Color('#CBEBE6');
  const cBot = new THREE.Color('#66ABA8');
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
  ) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };
  for (let i = 0; i < mid.length; i++) {
    const ni = (i + 1) % mid.length;
    pushTri(top, mid[ni], mid[i], cTop, cMid, cMid);
    pushTri(bot, mid[i], mid[ni], cBot, cMid, cMid);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export class SailWakeSplashFX {
  public readonly root = new THREE.Group();
  public readonly spec: SailWakeSplashAssetSpec = assetSpecJson;
  private readonly ribbonGeom: THREE.BufferGeometry;
  private readonly ribbonPos: THREE.Float32BufferAttribute;
  private readonly ribbonCol: THREE.Float32BufferAttribute;
  private readonly ribbonMat: THREE.MeshBasicMaterial;
  private readonly ribbonMesh: THREE.Mesh;
  private readonly dropletGeom: THREE.BufferGeometry;
  private readonly dropletMat: THREE.MeshStandardMaterial;
  private readonly dropletPool: THREE.InstancedMesh;
  private readonly shards: SplashShard[];
  private readonly colorCache = new Map<string, THREE.Color>();
  private readonly dummy = new THREE.Object3D();

  private wakeHistory: WakeNode[] = [];
  private ringBursts: Array<{ x: number; y: number; z: number; tick: number; maxR: number }> = [];
  private lowQuality = false;
  private activeCap = 56;
  private shardCursor = 0;
  private lastEpoch = -999;
  private lastTick = -1;
  private lastEventId = -1;
  private prevBoatPos: { x: number; z: number } | null = null;
  private nextBowSprayTick = -1;
  private waterY = OCEAN_Y;
  private lastRibbonVerts = 0;

  public constructor(lowQuality = false, waterLevelY = OCEAN_Y) {
    this.root.name = 'fx.sail-wake-splash';
    this.waterY = waterLevelY;
    const maxVerts = 1200;
    this.ribbonGeom = new THREE.BufferGeometry();
    this.ribbonPos = new THREE.Float32BufferAttribute(new Float32Array(maxVerts * 3), 3);
    this.ribbonCol = new THREE.Float32BufferAttribute(new Float32Array(maxVerts * 4), 4);
    this.ribbonPos.setUsage(THREE.DynamicDrawUsage);
    this.ribbonCol.setUsage(THREE.DynamicDrawUsage);
    this.ribbonGeom.setAttribute('position', this.ribbonPos);
    this.ribbonGeom.setAttribute('color', this.ribbonCol);
    this.ribbonGeom.setDrawRange(0, 0);

    this.ribbonMat = new THREE.MeshBasicMaterial({
      name: 'ripple-f11-wake-ribbon',
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.ribbonMat.customProgramCacheKey = () => 'ripple-a105-wake-ribbon-v1';
    this.ribbonMesh = new THREE.Mesh(this.ribbonGeom, this.ribbonMat);
    this.ribbonMesh.name = 'sail_wake_ribbons';
    this.ribbonMesh.frustumCulled = false;
    this.ribbonMesh.renderOrder = 4;

    this.dropletGeom = buildWatertightSprayDropletGeometry();
    this.dropletMat = new THREE.MeshStandardMaterial({
      name: 'ripple-f11-spray-droplet',
      color: 0xffffff,
      vertexColors: true,
      flatShading: true,
      roughness: 0.78,
      metalness: 0.04,
    });
    this.dropletMat.customProgramCacheKey = () => 'ripple-a105-spray-droplet-v1';
    this.dropletPool = new THREE.InstancedMesh(this.dropletGeom, this.dropletMat, 56);
    this.dropletPool.name = 'sail_splash_shards';
    this.dropletPool.frustumCulled = false;
    this.dropletPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dropletPool.count = 0;

    this.shards = Array.from({ length: 56 }, () => ({
      live: false,
      bornTick: 0,
      lifeSec: 0.4,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.1,
      spin: 0,
      roll: 0,
      colorHex: '#FAF6EE',
    }));

    this.root.add(this.ribbonMesh, this.dropletPool);
    this.setQuality(lowQuality ? 'low' : 'high');
  }

  private tint(hex: string): THREE.Color {
    let c = this.colorCache.get(hex);
    if (!c) {
      c = new THREE.Color(hex);
      this.colorCache.set(hex, c);
    }
    return c;
  }

  public setQuality(q: 'high' | 'low'): void {
    this.lowQuality = q === 'low';
    const nextCap = this.lowQuality ? 28 : 56;
    if (nextCap !== this.activeCap) {
      this.activeCap = nextCap;
      for (let i = nextCap; i < this.shards.length; i++) {
        this.shards[i].live = false;
      }
    }
  }

  public setWaterLevel(y: number): void {
    this.waterY = y;
  }

  public clear(): void {
    this.wakeHistory = [];
    this.ringBursts = [];
    this.prevBoatPos = null;
    this.nextBowSprayTick = -1;
    this.lastRibbonVerts = 0;
    for (const s of this.shards) s.live = false;
    this.dropletPool.count = 0;
    this.dropletPool.visible = false;
    this.ribbonGeom.setDrawRange(0, 0);
    this.ribbonMesh.visible = false;
  }

  private emitSplashBurst(
    tick: number,
    seed: number,
    x: number,
    y: number,
    z: number,
    headingYaw: number,
    count: number,
    power: number,
  ): void {
    const rng = makeSeededRng(seed);
    const palette = [
      this.spec.palette.foamPaperWhite,
      this.spec.palette.seafoamBright,
      this.spec.palette.wakeTealMid,
    ];
    for (let i = 0; i < count; i++) {
      const slot = this.shards[this.shardCursor++ % this.activeCap];
      const side = i % 2 === 0 ? 1 : -1;
      const spread = headingYaw + Math.PI + side * (0.65 + rng() * 0.72);
      const spd = (0.55 + rng() * 1.15) * power;
      slot.live = true;
      slot.bornTick = tick;
      slot.lifeSec = 0.28 + rng() * 0.22;
      slot.x = x + Math.cos(headingYaw) * side * 0.24;
      slot.y = y + 0.03 + rng() * 0.04;
      slot.z = z - Math.sin(headingYaw) * side * 0.24;
      slot.vx = Math.sin(spread) * spd;
      slot.vy = (1.15 + rng() * 1.35) * power;
      slot.vz = Math.cos(spread) * spd;
      slot.size = (0.42 + rng() * 0.45) * Math.min(1.3, 0.75 + power * 0.35);
      slot.roll = rng() * TAU;
      slot.spin = (rng() - 0.5) * 9.5;
      slot.colorHex = palette[i % palette.length];
    }
  }

  private consumeEvents(events: readonly Feedback[], epoch: number, nowTick: number): void {
    for (const e of events) {
      if (e.epoch !== epoch || e.id <= this.lastEventId) continue;
      this.lastEventId = e.id;
      const age = nowTick - e.tick;
      if (age < 0 || age > 24) continue;
      if (e.kind === 'sail' || e.kind === 'landfall') {
        const y = Math.max(this.waterY + 0.025, e.y);
        this.ringBursts.push({
          x: e.x,
          y,
          z: e.z,
          tick: e.tick,
          maxR: e.kind === 'landfall' ? 1.45 : 1.18,
        });
        if (this.ringBursts.length > 8) this.ringBursts.shift();
        this.emitSplashBurst(
          e.tick,
          e.id * 977 + 31,
          e.x,
          y,
          e.z,
          Math.atan2(e.nx || 0, e.nz || 1),
          this.lowQuality ? 4 : 8,
          e.kind === 'landfall' ? 1.15 : 0.95,
        );
      }
    }
  }

  /** Read-only simulation update: parked / zero-velocity skiff emits strictly zero new wake or splash. */
  public update(runtime: Runtime): void {
    const s = runtime.state;
    const t = s.tick;
    this.setQuality(runtime.quality);

    if (s.epoch !== this.lastEpoch || t < this.lastTick) {
      this.lastEpoch = s.epoch;
      this.lastTick = -1;
      this.lastEventId = -1;
      this.clear();
    }
    this.root.visible = s.playing;
    if (!s.playing) return;

    const newTick = t !== this.lastTick;
    const j = s.journey;

    if (newTick) {
      this.consumeEvents(s.events, s.epoch, t);

      if (j && j.region === 'sea' && j.travel === 'boat') {
        const boat = j.boat;
        const prev = this.prevBoatPos;
        const disp = prev ? Math.hypot(boat.x - prev.x, boat.z - prev.z) : 0;
        if (disp > 3.2) {
          this.wakeHistory = [];
        }
        this.prevBoatPos = { x: boat.x, z: boat.z };
        const realSpeed = Math.max(boat.speed, disp * 60);

        // Strict read-only velocity gate: stationary boat emits 0 wake nodes and 0 splash droplets
        if (realSpeed > 0.05 && (!prev || disp > 0.0008 || boat.speed > 0.05)) {
          const lastNode = this.wakeHistory[this.wakeHistory.length - 1];
          if (!lastNode || Math.hypot(boat.x - lastNode.x, boat.z - lastNode.z) >= 0.14) {
            this.wakeHistory.push({
              x: boat.x,
              y: this.waterY + 0.026,
              z: boat.z,
              yaw: boat.yaw,
              speed: realSpeed,
              tick: t,
            });
            const capNodes = this.lowQuality ? 14 : 24;
            if (this.wakeHistory.length > capNodes) this.wakeHistory.shift();
          }
          if (t >= this.nextBowSprayTick && realSpeed > 0.85) {
            const interval = this.lowQuality ? 9 : 5;
            this.nextBowSprayTick = t + interval;
            const bowX = boat.x + Math.sin(boat.yaw) * 0.62;
            const bowZ = boat.z + Math.cos(boat.yaw) * 0.62;
            this.emitSplashBurst(
              t,
              t * 131 + 17,
              bowX,
              this.waterY + 0.03,
              bowZ,
              boat.yaw,
              this.lowQuality ? 1 : 2,
              clamp01(realSpeed / 4.2) * 0.9 + 0.35,
            );
          }
        }
      } else {
        this.prevBoatPos = null;
      }

      const maxWakeAge = this.lowQuality ? 30 : 44;
      this.wakeHistory = this.wakeHistory.filter((w) => t - w.tick <= maxWakeAge);
      this.ringBursts = this.ringBursts.filter((r) => t - r.tick <= 22);
      this.stepShards(t);
      this.rebuildWakeGeometry(t);
      this.lastTick = t;
    }
  }

  private stepShards(nowTick: number): void {
    let liveCount = 0;
    const gravity = 9.8;
    for (const b of this.shards) {
      if (!b.live) continue;
      const ageSec = (nowTick - b.bornTick) / 60;
      if (ageSec < 0) continue;
      if (ageSec >= b.lifeSec) {
        b.live = false;
        continue;
      }
      const py = b.y + b.vy * ageSec - 0.5 * gravity * ageSec * ageSec;
      if (py < this.waterY - 0.02 && ageSec > 0.06) {
        b.live = false;
        continue;
      }
      const fade = Math.sqrt(clamp01((b.lifeSec - ageSec) / (b.lifeSec * 0.45)));
      const s = b.size * fade;
      this.dummy.position.set(
        b.x + b.vx * ageSec * (1 - 0.25 * ageSec),
        Math.max(this.waterY + 0.012, py),
        b.z + b.vz * ageSec * (1 - 0.25 * ageSec),
      );
      this.dummy.rotation.set(ageSec * b.spin * 0.5, b.roll + ageSec * b.spin, ageSec * 2.1);
      this.dummy.scale.set(s, s * 0.85, s);
      this.dummy.updateMatrix();
      this.dropletPool.setMatrixAt(liveCount, this.dummy.matrix);
      this.dropletPool.setColorAt(liveCount, this.tint(b.colorHex));
      liveCount++;
    }
    this.dropletPool.count = liveCount;
    this.dropletPool.visible = liveCount > 0;
    if (liveCount > 0) {
      this.dropletPool.instanceMatrix.needsUpdate = true;
      if (this.dropletPool.instanceColor) {
        this.dropletPool.instanceColor.needsUpdate = true;
      }
    }
  }

  private rebuildWakeGeometry(nowTick: number): void {
    let cursor = 0;
    const maxVerts = this.ribbonPos.count;
    const putVert = (x: number, y: number, z: number, hex: string, alpha: number) => {
      if (cursor >= maxVerts) return;
      const c = this.tint(hex);
      this.ribbonPos.setXYZ(cursor, x, y, z);
      this.ribbonCol.setXYZW(cursor, c.r, c.g, c.b, clamp01(alpha));
      cursor++;
    };
    const putQuad = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number,
      dx: number, dy: number, dz: number,
      hex: string, a0: number, a1: number,
    ) => {
      if (cursor + 6 > maxVerts || Math.max(a0, a1) < 0.01) return;
      putVert(ax, ay, az, hex, a0);
      putVert(bx, by, bz, hex, a0);
      putVert(cx, cy, cz, hex, a1);
      putVert(cx, cy, cz, hex, a1);
      putVert(dx, dy, dz, hex, a1);
      putVert(ax, ay, az, hex, a0);
    };

    const maxWakeAge = this.lowQuality ? 30 : 44;
    if (this.wakeHistory.length >= 2) {
      for (let i = 1; i < this.wakeHistory.length; i++) {
        const a = this.wakeHistory[i - 1];
        const b = this.wakeHistory[i];
        const ageA = clamp01((nowTick - a.tick) / maxWakeAge);
        const ageB = clamp01((nowTick - b.tick) / maxWakeAge);
        const alphaA = (1 - smooth01(ageA)) * clamp01(a.speed / 2.6 + 0.22);
        const alphaB = (1 - smooth01(ageB)) * clamp01(b.speed / 2.6 + 0.22);

        for (const side of [-1, 1] as const) {
          const rxA = Math.cos(a.yaw) * side;
          const rzA = -Math.sin(a.yaw) * side;
          const rxB = Math.cos(b.yaw) * side;
          const rzB = -Math.sin(b.yaw) * side;
          const spreadA = 0.24 + ageA * 0.88;
          const spreadB = 0.24 + ageB * 0.88;
          const widthA = 0.08 + (1 - ageA) * 0.07;
          const widthB = 0.08 + (1 - ageB) * 0.07;

          // Outer seafoam papercraft ribbon
          putQuad(
            a.x + rxA * spreadA, a.y, a.z + rzA * spreadA,
            a.x + rxA * (spreadA + widthA), a.y, a.z + rzA * (spreadA + widthA),
            b.x + rxB * (spreadB + widthB), b.y, b.z + rzB * (spreadB + widthB),
            b.x + rxB * spreadB, b.y, b.z + rzB * spreadB,
            this.spec.palette.seafoamBright,
            alphaA * 0.68,
            alphaB * 0.68,
          );
          // Crisp #FAF6EE cut-paper foam leading crest
          const lipA = widthA * 0.36;
          const lipB = widthB * 0.36;
          putQuad(
            a.x + rxA * (spreadA + widthA - lipA), a.y + 0.004, a.z + rzA * (spreadA + widthA - lipA),
            a.x + rxA * (spreadA + widthA), a.y + 0.004, a.z + rzA * (spreadA + widthA),
            b.x + rxB * (spreadB + widthB), b.y + 0.004, b.z + rzB * (spreadB + widthB),
            b.x + rxB * (spreadB + widthB - lipB), b.y + 0.004, b.z + rzB * (spreadB + widthB - lipB),
            this.spec.palette.foamPaperWhite,
            alphaA * 0.92,
            alphaB * 0.92,
          );
        }
      }
    }

    // Concentric polygonal splash rings for sail / landfall
    const segs = this.lowQuality ? 10 : 16;
    for (const ring of this.ringBursts) {
      const u = clamp01((nowTick - ring.tick) / 22);
      const r = 0.22 + (ring.maxR - 0.22) * smooth01(u);
      const w = 0.09 * (1 - 0.55 * u);
      const alpha = (1 - smooth01(u)) * 0.88;
      for (let k = 0; k < segs; k++) {
        if (k % 4 === 2) continue;
        const a0 = (k / segs) * TAU;
        const a1 = ((k + 0.88) / segs) * TAU;
        putQuad(
          ring.x + Math.cos(a0) * (r - w), ring.y, ring.z + Math.sin(a0) * (r - w),
          ring.x + Math.cos(a0) * r, ring.y + 0.003, ring.z + Math.sin(a0) * r,
          ring.x + Math.cos(a1) * r, ring.y + 0.003, ring.z + Math.sin(a1) * r,
          ring.x + Math.cos(a1) * (r - w), ring.y, ring.z + Math.sin(a1) * (r - w),
          k % 2 === 0 ? this.spec.palette.foamPaperWhite : this.spec.palette.seafoamBright,
          alpha,
          alpha,
        );
      }
    }

    this.lastRibbonVerts = cursor;
    this.ribbonGeom.setDrawRange(0, cursor);
    this.ribbonMesh.visible = cursor > 0;
    if (cursor > 0) {
      this.ribbonPos.needsUpdate = true;
      this.ribbonCol.needsUpdate = true;
    }
  }

  /** Optional zero-draw-call bridge into shared SkillInk triangle stream. */
  public drawToSkillInk(ink: SkillInk, nowTick = this.lastTick): void {
    if (this.wakeHistory.length < 2) return;
    const maxWakeAge = this.lowQuality ? 30 : 44;
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    for (let i = 1; i < this.wakeHistory.length; i++) {
      const a = this.wakeHistory[i - 1];
      const b = this.wakeHistory[i];
      const ageA = clamp01((nowTick - a.tick) / maxWakeAge);
      const ageB = clamp01((nowTick - b.tick) / maxWakeAge);
      const alpha = (1 - smooth01((ageA + ageB) * 0.5)) * 0.78;
      for (const side of [-1, 1] as const) {
        const rxA = Math.cos(a.yaw) * side;
        const rzA = -Math.sin(a.yaw) * side;
        const rxB = Math.cos(b.yaw) * side;
        const rzB = -Math.sin(b.yaw) * side;
        const sA = 0.24 + ageA * 0.88;
        const sB = 0.24 + ageB * 0.88;
        ink.quad(
          v(a.x + rxA * sA, a.y, a.z + rzA * sA),
          v(a.x + rxA * (sA + 0.09), a.y, a.z + rzA * (sA + 0.09)),
          v(b.x + rxB * (sB + 0.09), b.y, b.z + rzB * (sB + 0.09)),
          v(b.x + rxB * sB, b.y, b.z + rzB * sB),
          this.spec.palette.foamPaperWhite,
          alpha,
        );
      }
    }
  }

  public getStats(): SailWakeSplashStats {
    const live = this.shards.filter((s) => s.live).length;
    return {
      activeWakeNodes: this.wakeHistory.length,
      activeSplashParticles: live,
      maxParticles: this.activeCap,
      materials: 2,
      wakeRibbonTriangles: Math.floor(this.lastRibbonVerts / 3),
      particleInstanceTriangles: 10,
    };
  }

  public dispose(): void {
    this.ribbonGeom.dispose();
    this.ribbonMat.dispose();
    this.dropletGeom.dispose();
    this.dropletMat.dispose();
    this.dropletPool.dispose();
    this.root.clear();
  }
}

export function createSailWakeSplashFX(lowQuality = false, waterLevelY = OCEAN_Y): SailWakeSplashFX {
  return new SailWakeSplashFX(lowQuality, waterLevelY);
}
