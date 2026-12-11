import * as THREE from 'three';
import assetSpecJson from './asset.json' with { type: 'json' };

export type MossDewBoneName = 'root_ground' | 'leaf_bed' | 'arch_stem' | 'arch_leaf_tip' | 'dew_cluster';
export type MossDewSocketName = 'ground' | 'dewCore' | 'dripTip' | 'promptAnchor';
export type MossDewClipName = 'idle' | 'harvest_pop';
export type HarvestState = 'intact' | 'depleted';
export type MossDewAssetSpec = typeof assetSpecJson;

export interface SurfaceFeedbackState {
  telegraph?: number;
  hitFlash?: number;
}

export interface ItemBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
}

export interface MossDewMeshOptions {
  low?: boolean;
}

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  cacheKey: string,
  opts: {
    roughness: number;
    metalness?: number;
    transparent?: boolean;
    opacity?: number;
    depthWrite?: boolean;
    emissiveHex?: string;
    emissiveIntensity?: number;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
    roughness: opts.roughness,
    metalness: opts.metalness ?? 0.04,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    depthWrite: opts.depthWrite ?? true,
    emissive: opts.emissiveHex ? new THREE.Color(opts.emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0.0,
  });
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;
    shader.fragmentShader =
      `
      uniform float uTelegraph;
      uniform float uHitFlash;
      uniform vec3 uTelegraphColor;
      uniform vec3 uHitFlashColor;
      ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      if (uTelegraph > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.0);
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.5;
      }
      if (uHitFlash > 0.001) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
      }
      #include <dithering_fragment>
      `
    );
  };
  return mat;
}


type Vec3 = [number, number, number];

function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

class ManifoldCollector {
  private pos: number[] = [];
  private col: number[] = [];

  public tri(a: Vec3, b: Vec3, c: Vec3, hexA: string, hexB = hexA, hexC = hexA): void {
    const ab = sub3(b, a);
    const ac = sub3(c, a);
    const n = cross3(ab, ac);
    if (dot3(n, n) <= 1e-14) return;
    const ca = new THREE.Color(hexA);
    const cb = new THREE.Color(hexB);
    const cc = new THREE.Color(hexC);
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }

  public quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, hex: string, hexTop = hex): void {
    this.tri(a, b, c, hex, hex, hexTop);
    this.tri(a, c, d, hex, hexTop, hexTop);
  }

  public build(): THREE.BufferGeometry {
    // Verify signed volume > 0; if negative, flip all triangles globally so manifold stays 100% consistent
    let vol6 = 0;
    for (let i = 0; i < this.pos.length; i += 9) {
      const ax = this.pos[i], ay = this.pos[i + 1], az = this.pos[i + 2];
      const bx = this.pos[i + 3], by = this.pos[i + 4], bz = this.pos[i + 5];
      const cx = this.pos[i + 6], cy = this.pos[i + 7], cz = this.pos[i + 8];
      vol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    if (vol6 < 0) {
      for (let i = 0; i < this.pos.length; i += 9) {
        for (let k = 0; k < 3; k++) {
          const tp = this.pos[i + 3 + k];
          this.pos[i + 3 + k] = this.pos[i + 6 + k];
          this.pos[i + 6 + k] = tp;
          const tc = this.col[i + 3 + k];
          this.col[i + 3 + k] = this.col[i + 6 + k];
          this.col[i + 6 + k] = tc;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

/** Watertight closed loft across M rings of N vertices (N >= 3), capped cleanly at bottom & top centers. */
function buildClosedLoft(
  rings: Vec3[][],
  bandColors: string[],
  bottomCenter: Vec3,
  topCenter: Vec3,
  bottomHex: string,
  topHex: string
): THREE.BufferGeometry {
  const mc = new ManifoldCollector();
  const n = rings[0].length;
  for (let i = 0; i < n; i++) {
    const ni = (i + 1) % n;
    mc.tri(bottomCenter, rings[0][ni], rings[0][i], bottomHex);
  }
  for (let r = 0; r < rings.length - 1; r++) {
    const c0 = bandColors[Math.min(r, bandColors.length - 1)];
    const c1 = bandColors[Math.min(r + 1, bandColors.length - 1)];
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      mc.quad(rings[r][i], rings[r][ni], rings[r + 1][ni], rings[r + 1][i], c0, c1);
    }
  }
  const last = rings[rings.length - 1];
  for (let i = 0; i < n; i++) {
    const ni = (i + 1) % n;
    mc.tri(topCenter, last[i], last[ni], topHex);
  }
  return mc.build();
}

/** Watertight star-convex 2D polygon extrusion along Z in [zBack, zFront] with optional edge color. */
function buildStarExtrusion(
  pts2d: Array<[number, number]>,
  zBack: number,
  zFront: number,
  frontHex: string,
  backHex: string,
  sideHex: string,
  center2d: [number, number] = [0, 0]
): THREE.BufferGeometry {
  const ringB: Vec3[] = pts2d.map(([x, y]) => [x, y, zBack]);
  const ringF: Vec3[] = pts2d.map(([x, y]) => [x, y, zFront]);
  const mc = new ManifoldCollector();
  const n = pts2d.length;
  const cB: Vec3 = [center2d[0], center2d[1], zBack];
  const cF: Vec3 = [center2d[0], center2d[1], zFront];
  for (let i = 0; i < n; i++) {
    const ni = (i + 1) % n;
    mc.tri(cB, ringB[ni], ringB[i], backHex);
    mc.quad(ringB[i], ringB[ni], ringF[ni], ringF[i], sideHex, sideHex);
    mc.tri(cF, ringF[i], ringF[ni], frontHex);
  }
  return mc.build();
}

/** Watertight 3D swept ribbon/tube along stations with K-sided cross-section rings and sealed end caps. */
function buildSweptPrism(
  path: Vec3[],
  radii: Array<[number, number]>,
  upHint: Vec3,
  bodyHex: string,
  edgeHex = bodyHex,
  sides = 3
): THREE.BufferGeometry {
  const rings: Vec3[][] = [];
  for (let i = 0; i < path.length; i++) {
    const prev = path[Math.max(0, i - 1)];
    const next = path[Math.min(path.length - 1, i + 1)];
    let tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    let rx = ty * upHint[2] - tz * upHint[1];
    let ry = tz * upHint[0] - tx * upHint[2];
    let rz = tx * upHint[1] - ty * upHint[0];
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    const ux = ry * tz - rz * ty;
    const uy = rz * tx - rx * tz;
    const uz = rx * ty - ry * tx;
    const [hw, hh] = radii[Math.min(i, radii.length - 1)];
    const ring: Vec3[] = [];
    for (let k = 0; k < sides; k++) {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      const ca = Math.cos(a) * hw;
      const sa = Math.sin(a) * hh;
      ring.push([
        path[i][0] + rx * ca + ux * sa,
        path[i][1] + ry * ca + uy * sa,
        path[i][2] + rz * ca + uz * sa,
      ]);
    }
    rings.push(ring);
  }
  const avg = (ring: Vec3[]): Vec3 => {
    let sx = 0, sy = 0, sz = 0;
    for (const p of ring) { sx += p[0]; sy += p[1]; sz += p[2]; }
    return [sx / ring.length, sy / ring.length, sz / ring.length];
  };
  const colors = rings.map((_, idx) => (idx === rings.length - 1 ? edgeHex : bodyHex));
  return buildClosedLoft(rings, colors, avg(rings[0]), avg(rings[rings.length - 1]), bodyHex, edgeHex);
}


function buildDewGem(rx: number, ry: number, teardrop = false): THREE.BufferGeometry {
  const oct = (r: number, y: number): Vec3[] =>
    Array.from({ length: 5 }, (_, i) => [Math.cos((i / 5) * Math.PI * 2) * r, y, Math.sin((i / 5) * Math.PI * 2) * r]);
  const rings = teardrop
    ? [oct(rx * 0.65, -ry * 0.55), oct(rx, -ry * 0.1), oct(rx * 0.55, ry * 0.55)]
    : [oct(rx * 0.72, -ry * 0.45), oct(rx, 0.0), oct(rx * 0.62, ry * 0.52)];
  return buildClosedLoft(rings, ['#3B9688', '#68D1C2', '#D6FAF2'], [0, -ry * 0.85, 0], [0, teardrop ? ry * 1.15 : ry * 0.85, 0], '#2A786B', '#FAF6EE');
}

export class MossDewMesh {
  public readonly root = new THREE.Group();
  public readonly spec: MossDewAssetSpec = assetSpecJson;
  public readonly bones: Record<MossDewBoneName, THREE.Bone>;
  public readonly sockets: Record<MossDewSocketName, THREE.Object3D>;
  private readonly restPos: Record<MossDewBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMeshes: THREE.Mesh[] = [];
  private readonly intactMeshes: THREE.Mesh[] = [];
  private readonly depletedMeshes: THREE.Mesh[] = [];
  private harvestState: HarvestState = 'intact';
  private activeClip: MossDewClipName = 'idle';
  private clipTime = 0;
  private lowQuality = false;

  public constructor(opts?: MossDewMeshOptions) {
    this.root.name = 'moss-dew';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-a051-surface-v2', { roughness: 0.86 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 'ripple-a051-cutedge-v2', {
      roughness: 0.22,
      metalness: 0.06,
      transparent: true,
      opacity: 0.84,
      emissiveHex: this.spec.palette.dewTurquoise,
      emissiveIntensity: 0.18,
    });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_ground';
    const bBed = new THREE.Bone(); bBed.name = 'leaf_bed'; bBed.position.set(0, 0.075, 0);
    const bStem = new THREE.Bone(); bStem.name = 'arch_stem'; bStem.position.set(-0.03, 0.02, -0.02);
    const bTip = new THREE.Bone(); bTip.name = 'arch_leaf_tip'; bTip.position.set(0.095, 0.175, 0.035);
    const bDew = new THREE.Bone(); bDew.name = 'dew_cluster'; bDew.position.set(0, 0.025, 0.015);
    bRoot.add(bBed);
    bBed.add(bStem);
    bStem.add(bTip);
    bBed.add(bDew);
    this.root.add(bRoot);

    this.bones = { root_ground: bRoot, leaf_bed: bBed, arch_stem: bStem, arch_leaf_tip: bTip, dew_cluster: bDew };
    this.restPos = {
      root_ground: bRoot.position.clone(),
      leaf_bed: bBed.position.clone(),
      arch_stem: bStem.position.clone(),
      arch_leaf_tip: bTip.position.clone(),
      dew_cluster: bDew.position.clone(),
    };

    this.sockets = {
      ground: new THREE.Object3D(),
      dewCore: new THREE.Object3D(),
      dripTip: new THREE.Object3D(),
      promptAnchor: new THREE.Object3D(),
    };
    this.sockets.ground.name = 'socket_ground'; bRoot.add(this.sockets.ground);
    this.sockets.dewCore.name = 'socket_dewCore'; this.sockets.dewCore.position.set(0, 0.03, 0); bDew.add(this.sockets.dewCore);
    this.sockets.dripTip.name = 'socket_dripTip'; this.sockets.dripTip.position.set(0.055, -0.045, 0.01); bTip.add(this.sockets.dripTip);
    this.sockets.promptAnchor.name = 'socket_promptAnchor'; this.sockets.promptAnchor.position.set(0, 0.36, 0); bRoot.add(this.sockets.promptAnchor);

    this.buildMeshes();
    this.setLowQuality(opts?.low ?? false);
    this.setHarvestState('intact');
  }

  private addMesh(parent: THREE.Object3D, name: string, geom: THREE.BufferGeometry, cut = false): THREE.Mesh {
    this.ownedGeometries.push(geom);
    const m = new THREE.Mesh(geom, cut ? this.cutEdgeMaterial : this.surfaceMaterial);
    m.name = name;
    m.castShadow = !this.lowQuality;
    m.receiveShadow = true;
    this.ownedMeshes.push(m);
    parent.add(m);
    return m;
  }

  private buildMeshes(): void {
    // 1) Flat-bottomed hexagonal purple-slate moss stone base strictly grounded at y = 0.000000 m
    const hex = (r: number, y: number): Vec3[] =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.2;
        return [Math.cos(a) * r, y, Math.sin(a) * r * 0.88];
      });
    this.addMesh(
      this.bones.root_ground,
      'moss_stone_pedestal',
      buildClosedLoft([hex(0.185, 0.0), hex(0.196, 0.045), hex(0.168, 0.078)], ['#534859', '#685C6E', '#FAF6EE'], [0, 0.0, 0], [0, 0.082, 0], '#433948', '#6F9A40')
    );

    // 2) Origami moss leaf cradle (intact bright green vs depleted dry olive-ochre, matching 11-interaction-states.png)
    const leafRing = (r: number, y: number): Vec3[] => [
      [-r, y + 0.012, 0.02], [-r * 0.4, y + 0.004, r * 0.78], [r * 0.5, y + 0.006, r * 0.72],
      [r * 1.08, y + 0.024, -0.01], [r * 0.45, y + 0.005, -r * 0.74], [-r * 0.45, y + 0.005, -r * 0.72],
    ];
    this.intactMeshes.push(
      this.addMesh(
        this.bones.leaf_bed,
        'moss_cradle_intact',
        buildClosedLoft([leafRing(0.165, 0.0), leafRing(0.182, 0.014), leafRing(0.172, 0.022)], ['#52772D', '#FAF6EE', '#8AB554'], [0, -0.002, 0], [0, 0.014, 0], '#456624', '#6F9A40')
      )
    );
    this.depletedMeshes.push(
      this.addMesh(
        this.bones.leaf_bed,
        'moss_cradle_depleted',
        buildClosedLoft([leafRing(0.162, 0.0), leafRing(0.178, 0.012), leafRing(0.168, 0.019)], ['#68663E', '#EAE2CE', '#9B9660'], [0, -0.002, 0], [0, 0.012, 0], '#575534', '#85814F')
      )
    );

    // 3) Arching tender stem + broad tip leaf (intact vibrant green + suspended teardrop vs depleted wilted ochre + tiny dry trace)
    const stemPts: Vec3[] = [[0, 0, 0], [-0.015, 0.075, 0.01], [0.032, 0.145, 0.025], [0.095, 0.175, 0.035]];
    this.addMesh(this.bones.arch_stem, 'arch_tender_stem', buildSweptPrism(stemPts, [[0.011, 0.009], [0.009, 0.008], [0.008, 0.007], [0.006, 0.006]], [0, 0, 1], '#6F9A40', '#8AB554', 3));

    const tipPath: Vec3[] = [[0, 0, 0], [0.035, 0.008, 0.006], [0.068, -0.022, 0.010]];
    this.intactMeshes.push(
      this.addMesh(this.bones.arch_leaf_tip, 'arch_tip_leaf_intact', buildSweptPrism(tipPath, [[0.014, 0.004], [0.032, 0.005], [0.004, 0.002]], [0, 1, 0], '#8AB554', '#FAF6EE', 3))
    );
    this.depletedMeshes.push(
      this.addMesh(this.bones.arch_leaf_tip, 'arch_tip_leaf_depleted', buildSweptPrism(tipPath, [[0.013, 0.003], [0.028, 0.004], [0.004, 0.002]], [0, 1, 0], '#8D8A56', '#DFD7C2', 3))
    );

    const drip = buildDewGem(0.019, 0.030, true);
    drip.translate(0.064, -0.052, 0.010);
    this.intactMeshes.push(this.addMesh(this.bones.arch_leaf_tip, 'suspended_teardrop_dew', drip, true));

    const dryTrace = buildSweptPrism([[0.064, -0.024, 0.01], [0.065, -0.042, 0.01]], [[0.0035, 0.003], [0.002, 0.002]], [0, 0, 1], '#B88A44', '#8F682D', 3);
    this.depletedMeshes.push(this.addMesh(this.bones.arch_leaf_tip, 'depleted_dry_amber_trace', dryTrace));

    // 4) 3 faceted turquoise dewdrops nestled in cradle (intact only)
    const d1 = buildDewGem(0.038, 0.032); d1.translate(-0.032, 0.022, 0.024);
    const d2 = buildDewGem(0.030, 0.026); d2.translate(0.036, 0.020, -0.012);
    const d3 = buildDewGem(0.021, 0.019); d3.translate(0.042, 0.018, 0.038);
    this.intactMeshes.push(this.addMesh(this.bones.dew_cluster, 'cradle_dew_large', d1, true));
    this.intactMeshes.push(this.addMesh(this.bones.dew_cluster, 'cradle_dew_medium', d2, true));
    this.intactMeshes.push(this.addMesh(this.bones.dew_cluster, 'cradle_dew_small', d3, true));
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[MossDewBoneName, THREE.Bone]>) {
      b.position.copy(this.restPos[k]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
    if (this.harvestState === 'depleted') {
      // Wilted droop on depleted state matching 11-interaction-states.png
      this.bones.arch_stem.rotation.z = -0.22;
      this.bones.arch_leaf_tip.rotation.z = -0.26;
    }
  }

  public setLowQuality(low: boolean): void {
    if (this.lowQuality === low && this.ownedMeshes.every((m) => m.castShadow === !low)) return;
    this.lowQuality = low;
    for (const m of this.ownedMeshes) {
      m.castShadow = !low;
      m.receiveShadow = true;
    }
  }

  public isLowQuality(): boolean {
    return this.lowQuality;
  }

  public setHarvestState(state: HarvestState): void {
    this.harvestState = state;
    this.root.visible = true;
    const intact = state === 'intact';
    for (const m of this.intactMeshes) m.visible = intact;
    for (const m of this.depletedMeshes) m.visible = !intact;
    this.resetAnimatedBones();
  }

  public getHarvestState(): HarvestState {
    return this.harvestState;
  }

  public isDepleted(): boolean {
    return this.harvestState === 'depleted';
  }

  public setDepleted(depleted: boolean): void {
    this.setHarvestState(depleted ? 'depleted' : 'intact');
  }

  public playClip(clip: MossDewClipName): void {
    this.activeClip = clip;
    this.clipTime = 0;
    this.resetAnimatedBones();
  }

  public update(dt: number): void {
    this.clipTime += Math.max(0, dt);
    if (this.activeClip === 'harvest_pop' && this.clipTime >= 0.42) {
      this.activeClip = 'idle';
      this.clipTime = 0;
    }
    this.resetAnimatedBones();
    const t = this.clipTime;
    if (this.activeClip === 'idle') {
      const w = this.harvestState === 'intact' ? 1.0 : 0.35;
      this.bones.arch_stem.rotation.z += Math.sin(t * 2.0) * 0.035 * w;
      this.bones.arch_leaf_tip.rotation.z += Math.sin(t * 2.6 + 0.6) * 0.05 * w;
    } else {
      const u = Math.min(1, t / 0.42);
      const pop = Math.sin(u * Math.PI) * (1 - u * 0.5);
      this.bones.leaf_bed.scale.set(1 + pop * 0.08, 1 - pop * 0.06, 1 + pop * 0.08);
      this.bones.arch_stem.rotation.z -= pop * 0.24;
    }
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: MossDewSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): ItemBudgetStats {
    let triangles = 0, bones = 0, meshes = 0;
    const mats = new Set<THREE.Material>();
    this.root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones++;
      if ((o as THREE.Mesh).isMesh) {
        meshes++;
        const m = o as THREE.Mesh;
        triangles += m.geometry.index ? m.geometry.index.count / 3 : m.geometry.getAttribute('position').count / 3;
        mats.add(m.material as THREE.Material);
      }
    });
    return { triangles: Math.round(triangles), bones, materials: mats.size, meshes };
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) g.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createMossDewMesh(opts?: MossDewMeshOptions): MossDewMesh {
  return new MossDewMesh(opts);
}
