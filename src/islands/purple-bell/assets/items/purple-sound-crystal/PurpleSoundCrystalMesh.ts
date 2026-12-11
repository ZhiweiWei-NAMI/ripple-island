import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type PurpleSoundCrystalBoneName =
  | 'root_ground'
  | 'rock_base'
  | 'crystal_spire_main'
  | 'crystal_clusters'
  | 'resonance_note';
export type PurpleSoundCrystalSocketName = 'ground' | 'crystalApex' | 'noteAnchor' | 'promptAnchor';
export type PurpleSoundCrystalClipName = 'idle' | 'resonate_pop';
export type HarvestState = 'intact' | 'depleted';
export type PurpleSoundCrystalAssetSpec = typeof assetSpecJson;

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


function buildHexCrystalSpire(radius: number, shaftH: number, tipH: number, tiltX: number, tiltZ: number, off: Vec3): THREE.BufferGeometry {
  const hex = (r: number, y: number): Vec3[] =>
    Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2) * r, y, Math.sin((i / 6) * Math.PI * 2) * r]);
  const g = buildClosedLoft(
    [hex(radius * 0.96, 0), hex(radius, shaftH * 0.58), hex(radius * 0.88, shaftH)],
    ['#6B4E7B', '#9B74B0', '#D7AEE0', '#FAF6EE'],
    [0, 0, 0],
    [0, shaftH + tipH, 0],
    '#563E63',
    '#F0D8F5'
  );
  g.rotateX(tiltX);
  g.rotateZ(tiltZ);
  g.translate(off[0], off[1], off[2]);
  return g;
}

function buildFlatStump(radius: number, h: number, tiltX: number, tiltZ: number, off: Vec3): THREE.BufferGeometry {
  const hex = (r: number, y: number): Vec3[] =>
    Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2) * r, y, Math.sin((i / 6) * Math.PI * 2) * r]);
  const g = buildClosedLoft([hex(radius, 0), hex(radius * 0.92, h)], ['#4A3E57', '#6C5B78'], [0, 0, 0], [0, h + 0.004, 0], '#42384D', '#5E506B');
  g.rotateX(tiltX);
  g.rotateZ(tiltZ);
  g.translate(off[0], off[1], off[2]);
  return g;
}

function buildRockBoulder(rx: number, rz: number, h: number, offX: number, offZ: number): THREE.BufferGeometry {
  const ring = (sx: number, sz: number, y: number): Vec3[] =>
    Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      return [offX + Math.cos(a) * sx, y, offZ + Math.sin(a) * sz];
    });
  // Flat base strictly at y = 0.000000m + flush #FAF6EE chamfer bevel strip integrated into polyhedron
  return buildClosedLoft(
    [ring(rx, rz, 0.0), ring(rx * 1.04, rz * 1.04, h * 0.62), ring(rx * 0.76, rz * 0.76, h)],
    ['#42384D', '#564B63', '#FAF6EE', '#6A5D78'],
    [offX, 0.0, offZ],
    [offX, h + 0.004, offZ],
    '#382F42',
    '#6A5D78'
  );
}

export class PurpleSoundCrystalMesh {
  public readonly root = new THREE.Group();
  public readonly spec: PurpleSoundCrystalAssetSpec = assetSpecJson;
  public readonly bones: Record<PurpleSoundCrystalBoneName, THREE.Bone>;
  public readonly sockets: Record<PurpleSoundCrystalSocketName, THREE.Object3D>;
  private readonly restPos: Record<PurpleSoundCrystalBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly intactMeshes: THREE.Mesh[] = [];
  private readonly depletedMeshes: THREE.Mesh[] = [];
  private harvestState: HarvestState = 'intact';
  private activeClip: PurpleSoundCrystalClipName = 'idle';
  private clipTime = 0;

  public constructor() {
    this.root.name = 'purple-sound-crystal';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-a053-surface-v2', {
      roughness: 0.78,
      emissiveHex: '#3B234A',
      emissiveIntensity: 0.14,
    });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_ground';
    const bRock = new THREE.Bone(); bRock.name = 'rock_base';
    const bMain = new THREE.Bone(); bMain.name = 'crystal_spire_main'; bMain.position.set(-0.01, 0.065, 0);
    const bClus = new THREE.Bone(); bClus.name = 'crystal_clusters'; bClus.position.set(0.02, 0.055, 0.01);
    const bNote = new THREE.Bone(); bNote.name = 'resonance_note'; bNote.position.set(0.11, 0.39, 0.02);
    bRoot.add(bRock);
    bRock.add(bMain);
    bRock.add(bClus);
    bRock.add(bNote);
    this.root.add(bRoot);

    this.bones = {
      root_ground: bRoot,
      rock_base: bRock,
      crystal_spire_main: bMain,
      crystal_clusters: bClus,
      resonance_note: bNote,
    };
    this.restPos = {
      root_ground: bRoot.position.clone(),
      rock_base: bRock.position.clone(),
      crystal_spire_main: bMain.position.clone(),
      crystal_clusters: bClus.position.clone(),
      resonance_note: bNote.position.clone(),
    };

    this.sockets = {
      ground: new THREE.Object3D(),
      crystalApex: new THREE.Object3D(),
      noteAnchor: new THREE.Object3D(),
      promptAnchor: new THREE.Object3D(),
    };
    this.sockets.ground.name = 'socket_ground'; bRoot.add(this.sockets.ground);
    this.sockets.crystalApex.name = 'socket_crystalApex'; this.sockets.crystalApex.position.set(0, 0.415, 0); bMain.add(this.sockets.crystalApex);
    this.sockets.noteAnchor.name = 'socket_noteAnchor'; bNote.add(this.sockets.noteAnchor);
    this.sockets.promptAnchor.name = 'socket_promptAnchor'; this.sockets.promptAnchor.position.set(0, 0.50, 0); bRoot.add(this.sockets.promptAnchor);

    this.buildMeshes();
    this.setHarvestState('intact');
  }

  private addMesh(parent: THREE.Object3D, name: string, geom: THREE.BufferGeometry): THREE.Mesh {
    this.ownedGeometries.push(geom);
    const m = new THREE.Mesh(geom, this.surfaceMaterial);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  private buildMeshes(): void {
    // 3 faceted slate-purple origami rock boulders strictly grounded at y = 0.000000 m
    this.addMesh(this.bones.rock_base, 'slate_rock_center', buildRockBoulder(0.165, 0.142, 0.088, 0.0, 0.0));
    this.addMesh(this.bones.rock_base, 'slate_rock_left', buildRockBoulder(0.095, 0.088, 0.072, -0.105, 0.032));
    this.addMesh(this.bones.rock_base, 'slate_rock_right', buildRockBoulder(0.102, 0.092, 0.076, 0.108, -0.018));

    // Intact: 4 angled hexagonal pyramid-tipped purple sound crystal spires (maxY ~ 0.48 m)
    this.intactMeshes.push(this.addMesh(this.bones.crystal_spire_main, 'sound_crystal_main', buildHexCrystalSpire(0.058, 0.305, 0.110, 0.03, 0.04, [0, 0, 0])));
    this.intactMeshes.push(this.addMesh(this.bones.crystal_clusters, 'sound_crystal_right', buildHexCrystalSpire(0.046, 0.215, 0.085, 0.08, -0.26, [0.058, 0, 0.012])));
    this.intactMeshes.push(this.addMesh(this.bones.crystal_clusters, 'sound_crystal_left', buildHexCrystalSpire(0.040, 0.175, 0.070, -0.06, 0.28, [-0.088, 0, -0.014])));
    this.intactMeshes.push(this.addMesh(this.bones.crystal_clusters, 'sound_crystal_front', buildHexCrystalSpire(0.032, 0.120, 0.052, 0.22, -0.10, [0.014, 0, 0.064])));

    // Depleted: 4 low dull flat-cut hexagonal crystal root stumps (maxY ~ 0.128 m)
    this.depletedMeshes.push(this.addMesh(this.bones.rock_base, 'depleted_stump_main', buildFlatStump(0.055, 0.058, 0.03, 0.04, [-0.01, 0.064, 0])));
    this.depletedMeshes.push(this.addMesh(this.bones.rock_base, 'depleted_stump_right', buildFlatStump(0.044, 0.048, 0.08, -0.24, [0.075, 0.056, 0.02])));
    this.depletedMeshes.push(this.addMesh(this.bones.rock_base, 'depleted_stump_left', buildFlatStump(0.038, 0.044, -0.06, 0.25, [-0.072, 0.054, -0.01])));
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[PurpleSoundCrystalBoneName, THREE.Bone]>) {
      b.position.copy(this.restPos[k]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
  }

  public setHarvestState(state: HarvestState): void {
    this.harvestState = state;
    const intact = state === 'intact';
    for (const m of this.intactMeshes) m.visible = intact;
    for (const m of this.depletedMeshes) m.visible = !intact;
    this.resetAnimatedBones();
  }

  public getHarvestState(): HarvestState {
    return this.harvestState;
  }

  public setDepleted(depleted: boolean): void {
    this.setHarvestState(depleted ? 'depleted' : 'intact');
  }

  public playClip(clip: PurpleSoundCrystalClipName): void {
    this.resetAnimatedBones();
    this.activeClip = clip;
    this.clipTime = 0;
  }

  public update(dt: number): void {
    this.clipTime += Math.max(0, dt);
    this.resetAnimatedBones();
    const t = this.clipTime;
    if (this.harvestState !== 'intact') return;
    if (this.activeClip === 'idle') {
      this.bones.crystal_spire_main.rotation.z = Math.sin(t * 7.5) * 0.008;
      this.bones.resonance_note.position.y = this.restPos.resonance_note.y + Math.sin(t * 2.8) * 0.012;
    } else {
      const u = Math.min(1, t / 0.45);
      const pulse = Math.sin(u * Math.PI) * (1 - u * 0.4);
      this.bones.crystal_spire_main.scale.set(1 + pulse * 0.09, 1 + pulse * 0.14, 1 + pulse * 0.09);
      this.bones.crystal_clusters.scale.setScalar(1 + pulse * 0.08);
    }
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: PurpleSoundCrystalSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
  }
}

export function createPurpleSoundCrystalMesh(): PurpleSoundCrystalMesh {
  return new PurpleSoundCrystalMesh();
}
