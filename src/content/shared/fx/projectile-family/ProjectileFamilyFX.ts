import * as THREE from 'three';
import type { SeaShot } from '../../../../game/campaign-types';
import type { Feedback, Runtime } from '../../../../game/contract';
import type { createSkillInk, SkillInk } from '../../../../fx/skill-ink';
import assetSpecJson from './asset.json';

export type ProjectileVariantKind = SeaShot['kind']; // 'bubble' | 'wave' | 'gust'
export type ProjectileAffiliation = 'hostile' | 'reflected';
export type ProjectileFamilyAssetSpec = typeof assetSpecJson;

export interface ProjectileFamilyStats {
  activeProjectiles: Record<ProjectileVariantKind, number>;
  reflectedCount: number;
  activeBurstShards: number;
  maxBurstShards: number;
  materials: number;
  variantTriangles: Record<ProjectileVariantKind, number>;
}

type Vec3 = [number, number, number];

function buildClosedRings(
  rings: Vec3[][],
  ringWeights: number[],
  botCenter: Vec3,
  topCenter: Vec3,
  botW: number,
  topW: number,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const pushTri = (a: Vec3, b: Vec3, c: Vec3, wa: number, wb: number, wc: number) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    col.push(wa, wa, wa, wb, wb, wb, wc, wc, wc);
  };
  const n = rings[0].length;
  for (let i = 0; i < n; i++) {
    const ni = (i + 1) % n;
    pushTri(botCenter, rings[0][ni], rings[0][i], botW, ringWeights[0], ringWeights[0]);
  }
  for (let r = 0; r < rings.length - 1; r++) {
    const w0 = ringWeights[r];
    const w1 = ringWeights[r + 1];
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      pushTri(rings[r][i], rings[r][ni], rings[r + 1][ni], w0, w0, w1);
      pushTri(rings[r][i], rings[r + 1][ni], rings[r + 1][i], w0, w1, w1);
    }
  }
  const last = rings[rings.length - 1];
  const wl = ringWeights[ringWeights.length - 1];
  for (let i = 0; i < n; i++) {
    const ni = (i + 1) % n;
    pushTri(topCenter, last[i], last[ni], topW, wl, wl);
  }
  // Ensure positive signed volume
  let vol6 = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i], ay = pos[i + 1], az = pos[i + 2];
    const bx = pos[i + 3], by = pos[i + 4], bz = pos[i + 5];
    const cx = pos[i + 6], cy = pos[i + 7], cz = pos[i + 8];
    vol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  if (vol6 < 0) {
    for (let i = 0; i < pos.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const tp = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = tp;
        const tc = col[i + 3 + k]; col[i + 3 + k] = col[i + 6 + k]; col[i + 6 + k] = tc;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Variant 1: Bubble ('bubble' 潮泡) — 32-tri faceted origami nacre sphere with paper highlight band (weight 1.18 -> gold/ivory crest). */
export function buildBubbleVariantGeometry(): THREE.BufferGeometry {
  const mk = (r: number, y: number): Vec3[] =>
    Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
  return buildClosedRings(
    [mk(0.74, -0.58), mk(1.0, 0.0), mk(0.76, 0.56)],
    [0.76, 1.0, 1.18],
    [0, -0.96, 0],
    [0, 0.98, 0],
    0.68,
    1.2,
  );
}

/** Variant 2: Wave ('wave' 音波) — 28-tri arched acoustic bell-crescent prism facing +Z with crisp crest lip. */
export function buildWaveVariantGeometry(): THREE.BufferGeometry {
  const ringProfile = (scale: number, y: number, zPush: number): Vec3[] => [
    [-1.05 * scale, y * 0.45, -0.25 * scale + zPush],
    [-0.56 * scale, y * 0.88, 0.46 * scale + zPush],
    [0.0, y, 0.78 * scale + zPush],
    [0.56 * scale, y * 0.88, 0.46 * scale + zPush],
    [1.05 * scale, y * 0.45, -0.25 * scale + zPush],
    [0.48 * scale, y * 0.25, 0.08 * scale + zPush],
    [-0.48 * scale, y * 0.25, 0.08 * scale + zPush],
  ];
  return buildClosedRings(
    [ringProfile(0.86, -0.22, -0.06), ringProfile(1.04, 0.04, 0.08), ringProfile(0.84, 0.34, 0.02)],
    [0.74, 1.18, 0.96],
    [0, -0.30, 0.14],
    [0, 0.44, 0.18],
    0.7,
    1.18,
  );
}

/** Variant 3: Gust ('gust' 风刃) — 24-tri sharp swept origami wind-blade crescent facing +Z with #FAF6EE leading edge. */
export function buildGustVariantGeometry(): THREE.BufferGeometry {
  const bladeRing = (s: number, y: number): Vec3[] => [
    [-1.18 * s, y, -0.44 * s],
    [-0.44 * s, y, 0.38 * s],
    [0.0, y, 0.94 * s],
    [0.44 * s, y, 0.38 * s],
    [1.18 * s, y, -0.44 * s],
    [0.0, y, -0.06 * s],
  ];
  return buildClosedRings(
    [bladeRing(0.88, -0.09), bladeRing(1.05, 0.0), bladeRing(0.88, 0.09)],
    [0.8, 1.2, 0.94],
    [0, -0.14, 0.12],
    [0, 0.14, 0.12],
    0.76,
    1.05,
  );
}

interface BurstShard {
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
  colorHex: string;
}

function createCrestPreservingProjectileMaterial(cacheKey: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
    roughness: 0.72,
    metalness: 0.05,
  });
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    // Vertex color > 1.13 marks crest rim: player-side ocean-blue reflected bubbles glow warm-gold (#FFC251) on the crest,
    // while hostile / neutral paper shots preserve #FAF6EE paper cut edges.
    shader.vertexShader =
      "varying float vCrestMask;\nvarying float vGoldCrest;\n" +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        vCrestMask = step(1.13, vColor.r);
        #ifdef USE_INSTANCING_COLOR
        vGoldCrest = step(0.18, instanceColor.b - instanceColor.r);
        #else
        vGoldCrest = 0.0;
        #endif`,
      );
    shader.fragmentShader =
      "varying float vCrestMask;\nvarying float vGoldCrest;\n" +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `vec3 crestTint = mix(vec3(0.980, 0.965, 0.933), vec3(1.000, 0.761, 0.318), vGoldCrest);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, crestTint, vCrestMask * 0.92);
        #include <dithering_fragment>`,
      );
  };
  return mat;
}

export class ProjectileFamilyFX {
  public readonly root = new THREE.Group();
  public readonly spec: ProjectileFamilyAssetSpec = assetSpecJson;
  private readonly projectileMat: THREE.MeshStandardMaterial;
  private readonly shardMat: THREE.MeshBasicMaterial;
  private readonly variantGeoms: Record<ProjectileVariantKind, THREE.BufferGeometry>;
  private readonly variantPools: Record<ProjectileVariantKind, THREE.InstancedMesh>;
  private readonly shardGeom: THREE.BufferGeometry;
  private readonly shardPool: THREE.InstancedMesh;
  private readonly shards: BurstShard[];
  private readonly dummy = new THREE.Object3D();
  private readonly colorCache = new Map<string, THREE.Color>();

  private lowQuality = false;
  private shardCap = 48;
  private shardCursor = 0;
  private lastEpoch = -999;
  private lastTick = -1;
  private lastEventId = -1;
  private lastCounts: Record<ProjectileVariantKind, number> = { bubble: 0, wave: 0, gust: 0 };
  private lastReflectedCount = 0;

  public constructor(lowQuality = false) {
    this.root.name = 'fx.projectile-family';
    this.projectileMat = createCrestPreservingProjectileMaterial('ripple-a106-projectile-crest-v2');
    this.shardMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    this.variantGeoms = {
      bubble: buildBubbleVariantGeometry(),
      wave: buildWaveVariantGeometry(),
      gust: buildGustVariantGeometry(),
    };

    const maxShotsPerKind = 24;
    this.variantPools = {
      bubble: new THREE.InstancedMesh(this.variantGeoms.bubble, this.projectileMat, maxShotsPerKind),
      wave: new THREE.InstancedMesh(this.variantGeoms.wave, this.projectileMat, maxShotsPerKind),
      gust: new THREE.InstancedMesh(this.variantGeoms.gust, this.projectileMat, maxShotsPerKind),
    };
    for (const [k, pool] of Object.entries(this.variantPools)) {
      pool.name = `fx.projectile.${k}`;
      pool.frustumCulled = false;
      pool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      pool.count = 0;
      pool.visible = false;
      pool.setColorAt(0, this.tint('#ffffff'));
      this.root.add(pool);
    }

    // 5-tri folded paper burst shard
    const sg = new THREE.BufferGeometry();
    const pts: Vec3[] = [
      [-0.065, -0.005, -0.025],
      [-0.015, 0.004, -0.055],
      [0.065, 0.006, -0.015],
      [0.048, -0.005, 0.030],
      [-0.038, -0.008, 0.046],
      [-0.004, 0.024, 0.002],
    ];
    const sp: number[] = [];
    const sc: number[] = [];
    const faces: [number, number, number, number][] = [
      [0, 1, 5, 1.0],
      [1, 2, 5, 0.96],
      [2, 3, 5, 0.78],
      [3, 4, 5, 0.68],
      [4, 0, 5, 0.85],
    ];
    for (const [a, b, c, t] of faces) {
      for (const idx of [a, b, c]) {
        sp.push(pts[idx][0], pts[idx][1], pts[idx][2]);
        sc.push(t, t, t);
      }
    }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
    sg.computeVertexNormals();
    this.shardGeom = sg;

    this.shardPool = new THREE.InstancedMesh(this.shardGeom, this.shardMat, 48);
    this.shardPool.name = 'fx.projectile.burst-shards';
    this.shardPool.frustumCulled = false;
    this.shardPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardPool.count = 0;
    this.shardPool.visible = false;
    this.shardPool.setColorAt(0, this.tint('#ffffff'));
    this.root.add(this.shardPool);

    this.shards = Array.from({ length: 48 }, (): BurstShard => ({
      live: false,
      bornTick: 0,
      lifeSec: 0.3,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 1,
      spin: 0,
      colorHex: '#FAF6EE',
    }));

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

  public setQuality(q: 'low' | 'high'): void {
    this.lowQuality = q === 'low';
    const next = this.lowQuality ? 24 : 48;
    if (next !== this.shardCap) {
      this.shardCap = next;
      for (let i = next; i < this.shards.length; i++) this.shards[i].live = false;
    }
  }

  public clear(): void {
    for (const pool of Object.values(this.variantPools)) {
      pool.count = 0;
      pool.visible = false;
    }
    for (const s of this.shards) s.live = false;
    this.shardPool.count = 0;
    this.shardPool.visible = false;
    this.lastCounts = { bubble: 0, wave: 0, gust: 0 };
    this.lastReflectedCount = 0;
  }

  public colorForShot(shot: SeaShot): string {
    const friendly = shot.reflected || shot.source === 'hero' || shot.tint === 'gold-blue';
    if (friendly) {
      return shot.kind === 'bubble'
        ? this.spec.palette.reflectedBubbleTeal
        : this.spec.palette.reflectedCrestJade;
    }
    if (shot.kind === 'bubble') return this.spec.palette.hostileBubbleIndigo;
    if (shot.kind === 'wave') return this.spec.palette.hostileWaveViolet;
    return this.spec.palette.hostileGustSage;
  }

  private emitBurst(e: Feedback, count: number, reflectedHit: boolean): void {
    let seed = ((e.id + 23) * 2654435761) | 0;
    const rnd = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };
    const pal = reflectedHit
      ? [
          this.spec.palette.reflectedBubbleGold,
          this.spec.palette.reflectedBubbleTeal,
          this.spec.palette.paperCutEdge,
          this.spec.palette.reflectedCrestJade,
        ]
      : [
          this.spec.palette.reflectedBubbleGold,
          '#FFF1A1',
          this.spec.palette.reflectedBubbleTeal,
          this.spec.palette.paperCutEdge,
        ];
    const baseYaw = Math.atan2(e.nx || 0, e.nz || 1);
    for (let i = 0; i < count; i++) {
      const slot = this.shards[this.shardCursor++ % this.shardCap];
      const ang = baseYaw + (rnd() - 0.5) * 2.2;
      const spd = 0.65 + rnd() * 1.45;
      slot.live = true;
      slot.bornTick = e.tick;
      slot.lifeSec = 0.24 + rnd() * 0.16;
      slot.x = e.x;
      slot.y = Math.max(0.08, e.y);
      slot.z = e.z;
      slot.vx = Math.sin(ang) * spd;
      slot.vy = 0.55 + rnd() * 1.1;
      slot.vz = Math.cos(ang) * spd;
      slot.size = 0.65 + rnd() * 0.65;
      slot.spin = (rnd() - 0.5) * 11;
      slot.colorHex = pal[i % pal.length];
    }
  }

  /** Strictly read-only consumption of `journey.projectiles` and `reflect`/`reflect-contact` events. */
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

    if (t !== this.lastTick) {
      for (const e of s.events) {
        if (e.epoch !== s.epoch || e.id <= this.lastEventId) continue;
        this.lastEventId = e.id;
        if (t - e.tick < 0 || t - e.tick > 20) continue;
        if (e.kind === 'reflect' || e.kind === 'reflect-contact') {
          this.emitBurst(e, this.lowQuality ? 3 : 5, e.kind === 'reflect-contact');
        }
      }
      this.stepShards(t);
      this.lastTick = t;
    }

    const shots = s.journey?.projectiles ?? [];
    this.syncProjectiles(shots, t);
  }

  /** Direct preview/sync helper for rendering any read-only `SeaShot[]` snapshot. */
  public syncProjectiles(shots: readonly SeaShot[], tick = 0): void {
    const counts: Record<ProjectileVariantKind, number> = { bubble: 0, wave: 0, gust: 0 };
    let reflected = 0;

    for (const q of shots) {
      if (q.ttl <= 0) continue;
      const kind = q.kind;
      const pool = this.variantPools[kind];
      const idx = counts[kind];
      if (idx >= pool.instanceMatrix.count) continue;
      const r = Math.max(0.06, q.radius);
      const yaw = Math.atan2(q.vx, q.vz);
      const isFriend = q.reflected || q.source === 'hero' || q.tint === 'gold-blue';
      if (isFriend) reflected++;

      const pulse = kind === 'bubble' ? 1 + Math.sin(tick * 0.22 + q.id) * 0.06 : 1;
      const scaleBoost = isFriend ? 1.08 : 1.0;
      this.dummy.position.set(q.x, q.y, q.z);
      this.dummy.rotation.set(
        kind === 'gust' ? 0.08 * Math.sin(tick * 0.3 + q.id) : 0,
        yaw,
        kind === 'gust' ? (isFriend ? -0.18 : 0.18) : 0,
      );
      this.dummy.scale.set(r * pulse * scaleBoost, r * (1 / pulse) * scaleBoost, r * scaleBoost);
      this.dummy.updateMatrix();
      pool.setMatrixAt(idx, this.dummy.matrix);
      pool.setColorAt(idx, this.tint(this.colorForShot(q)));
      counts[kind]++;
    }

    for (const kind of ['bubble', 'wave', 'gust'] as const) {
      const pool = this.variantPools[kind];
      const c = counts[kind];
      pool.count = c;
      pool.visible = c > 0;
      if (c > 0) {
        pool.instanceMatrix.needsUpdate = true;
        if (pool.instanceColor) pool.instanceColor.needsUpdate = true;
      }
    }
    this.lastCounts = counts;
    this.lastReflectedCount = reflected;
  }

  private stepShards(nowTick: number): void {
    let live = 0;
    for (const b of this.shards) {
      if (!b.live) continue;
      const age = (nowTick - b.bornTick) / 60;
      if (age < 0) continue;
      if (age >= b.lifeSec) {
        b.live = false;
        continue;
      }
      const fade = Math.max(0.05, 1 - age / b.lifeSec);
      this.dummy.position.set(
        b.x + b.vx * age,
        Math.max(0.02, b.y + b.vy * age - 4.6 * age * age),
        b.z + b.vz * age,
      );
      this.dummy.rotation.set(age * b.spin, age * b.spin * 0.7, age * 3.2);
      this.dummy.scale.setScalar(b.size * fade);
      this.dummy.updateMatrix();
      this.shardPool.setMatrixAt(live, this.dummy.matrix);
      this.shardPool.setColorAt(live, this.tint(b.colorHex));
      live++;
    }
    this.shardPool.count = live;
    this.shardPool.visible = live > 0;
    if (live > 0) {
      this.shardPool.instanceMatrix.needsUpdate = true;
      if (this.shardPool.instanceColor) this.shardPool.instanceColor.needsUpdate = true;
    }
  }

  /** Zero-draw-call adapter using the scene-owned `createSkillInk(stroke).liveShot`. */
  public drawShotsToSkillInk(
    ink: SkillInk,
    shots: readonly SeaShot[],
    camera: THREE.Camera,
    liveShot: ReturnType<typeof createSkillInk>['liveShot'],
  ): void {
    const camX = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const camY = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const camN = new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion);
    const crowded = shots.length > 9;
    for (const q of shots) {
      if (q.ttl > 0) liveShot(ink, q, camX, camY, camN, this.lowQuality, crowded);
    }
  }

  public getVariantGeometries(): Record<ProjectileVariantKind, THREE.BufferGeometry> {
    return this.variantGeoms;
  }

  public getStats(): ProjectileFamilyStats {
    const triOf = (g: THREE.BufferGeometry) => Math.round(g.getAttribute('position').count / 3);
    return {
      activeProjectiles: { ...this.lastCounts },
      reflectedCount: this.lastReflectedCount,
      activeBurstShards: this.shards.filter((s) => s.live).length,
      maxBurstShards: this.shardCap,
      materials: 2,
      variantTriangles: {
        bubble: triOf(this.variantGeoms.bubble),
        wave: triOf(this.variantGeoms.wave),
        gust: triOf(this.variantGeoms.gust),
      },
    };
  }

  public dispose(): void {
    for (const g of Object.values(this.variantGeoms)) g.dispose();
    for (const m of Object.values(this.variantPools)) m.dispose();
    this.shardGeom.dispose();
    this.shardPool.dispose();
    this.projectileMat.dispose();
    this.shardMat.dispose();
    this.root.clear();
  }
}

export function createProjectileFamilyFX(lowQuality = false): ProjectileFamilyFX {
  return new ProjectileFamilyFX(lowQuality);
}
