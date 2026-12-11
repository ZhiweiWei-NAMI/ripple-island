import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type MapleAmberBoneName = 'root_ground' | 'bark_base' | 'amber_body' | 'maple_inclusion';
export type MapleAmberSocketName = 'ground' | 'amberCore' | 'amberApex' | 'promptAnchor';
export type MapleAmberClipName = 'idle' | 'harvest_pop';
export type HarvestState = 'intact' | 'depleted';
export type MapleAmberAssetSpec = typeof assetSpecJson;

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


function buildDoubleSidedMapleInclusion(): THREE.BufferGeometry {
  const pts: Array<[number, number]> = [
    [-0.006, -0.072], [0.006, -0.072], [0.008, -0.032],
    [0.068, -0.022], [0.046, 0.006], [0.076, 0.038],
    [0.034, 0.038], [0.000, 0.084], [-0.034, 0.038],
    [-0.076, 0.038], [-0.046, 0.006], [-0.068, -0.022],
    [-0.008, -0.032],
  ];
  return buildStarExtrusion(pts, -0.007, 0.007, '#CC4125', '#AD2E1A', '#E35838', [0, 0.012]);
}

function buildOctaBubble(r: number, pos: Vec3): THREE.BufferGeometry {
  const sq: Vec3[] = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]];
  const g = buildClosedLoft([sq], ['#FFE58F'], [0, -r, 0], [0, r, 0], '#F9C449', '#FAF6EE');
  g.translate(pos[0], pos[1], pos[2]);
  return g;
}

export class MapleAmberMesh {
  public readonly root = new THREE.Group();
  public readonly spec: MapleAmberAssetSpec = assetSpecJson;
  public readonly bones: Record<MapleAmberBoneName, THREE.Bone>;
  public readonly sockets: Record<MapleAmberSocketName, THREE.Object3D>;
  private readonly restPos: Record<MapleAmberBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly amberShellMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly intactMeshes: THREE.Mesh[] = [];
  private readonly depletedMeshes: THREE.Mesh[] = [];
  private harvestState: HarvestState = 'intact';
  private activeClip: MapleAmberClipName = 'idle';
  private clipTime = 0;

  public constructor() {
    this.root.name = 'maple-amber';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    // Material 1: opaque papercraft core (bark base, depleted socket, 3D double-sided crimson maple leaf + bubbles)
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-ma-paper-opaque-v2', { roughness: 0.86 });
    // Material 2: semi-transparent convex honey-amber gemstone shell encasing the 3D maple leaf at z=0
    this.amberShellMaterial = createPaperMaterial(this.uniforms, 'ripple-ma-amber-shell-v2', {
      roughness: 0.22,
      metalness: 0.06,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      emissiveHex: '#6E3205',
      emissiveIntensity: 0.16,
    });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_ground';
    const bBark = new THREE.Bone(); bBark.name = 'bark_base';
    const bAmber = new THREE.Bone(); bAmber.name = 'amber_body'; bAmber.position.set(0, 0.046, 0);
    const bLeaf = new THREE.Bone(); bLeaf.name = 'maple_inclusion'; bLeaf.position.set(0, 0.165, 0);
    bRoot.add(bBark);
    bBark.add(bAmber);
    bAmber.add(bLeaf);
    this.root.add(bRoot);

    this.bones = { root_ground: bRoot, bark_base: bBark, amber_body: bAmber, maple_inclusion: bLeaf };
    this.restPos = {
      root_ground: bRoot.position.clone(),
      bark_base: bBark.position.clone(),
      amber_body: bAmber.position.clone(),
      maple_inclusion: bLeaf.position.clone(),
    };

    this.sockets = {
      ground: new THREE.Object3D(),
      amberCore: new THREE.Object3D(),
      amberApex: new THREE.Object3D(),
      promptAnchor: new THREE.Object3D(),
    };
    this.sockets.ground.name = 'socket_ground'; bRoot.add(this.sockets.ground);
    this.sockets.amberCore.name = 'socket_amberCore'; bLeaf.add(this.sockets.amberCore);
    this.sockets.amberApex.name = 'socket_amberApex'; this.sockets.amberApex.position.set(0, 0.348, 0); bAmber.add(this.sockets.amberApex);
    this.sockets.promptAnchor.name = 'socket_promptAnchor'; this.sockets.promptAnchor.position.set(0, 0.44, 0); bRoot.add(this.sockets.promptAnchor);

    this.buildMeshes();
    this.setHarvestState('intact');
  }

  private addMesh(parent: THREE.Object3D, name: string, geom: THREE.BufferGeometry, shell = false): THREE.Mesh {
    this.ownedGeometries.push(geom);
    const m = new THREE.Mesh(geom, shell ? this.amberShellMaterial : this.surfaceMaterial);
    m.name = name;
    m.castShadow = !shell;
    m.receiveShadow = true;
    if (shell) m.renderOrder = 2;
    parent.add(m);
    return m;
  }

  private buildMeshes(): void {
    // 1) Flat-bottomed warm brown bark-rock pedestal strictly grounded at y = 0.000000 m with integrated #FAF6EE bevel
    const barkRing = (rx: number, rz: number, y: number): Vec3[] =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.15;
        const j = i % 2 === 0 ? 1.04 : 0.94;
        return [Math.cos(a) * rx * j, y, Math.sin(a) * rz * j];
      });
    this.addMesh(
      this.bones.bark_base,
      'bark_rock_pedestal',
      buildClosedLoft([barkRing(0.178, 0.132, 0.0), barkRing(0.186, 0.138, 0.036), barkRing(0.156, 0.114, 0.056), barkRing(0.146, 0.106, 0.062)], ['#52331C', '#6A4428', '#FAF6EE', '#805434'], [0, 0.0, 0], [0, 0.064, 0], '#402613', '#6A4428')
    );

    // 2) Intact: 3D double-sided 5-lobed crimson maple leaf + 3 golden micro-bubbles suspended at z = 0
    this.intactMeshes.push(this.addMesh(this.bones.maple_inclusion, 'maple_leaf_3d_inclusion', buildDoubleSidedMapleInclusion()));
    this.intactMeshes.push(this.addMesh(this.bones.maple_inclusion, 'amber_micro_bubble_0', buildOctaBubble(0.011, [-0.058, -0.042, 0.018])));
    this.intactMeshes.push(this.addMesh(this.bones.maple_inclusion, 'amber_micro_bubble_1', buildOctaBubble(0.009, [0.064, 0.048, -0.014])));
    this.intactMeshes.push(this.addMesh(this.bones.maple_inclusion, 'amber_micro_bubble_2', buildOctaBubble(0.007, [0.048, -0.052, 0.015])));

    // 3) Intact: convex watertight faceted honey-amber gemstone shell (z in [-0.078, +0.074], maxY ~ 0.394m)
    const gemRing = (rx: number, rz: number, y: number, skewX = 0): Vec3[] =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return [Math.cos(a) * rx + skewX, y, Math.sin(a) * rz];
      });
    this.intactMeshes.push(
      this.addMesh(
        this.bones.amber_body,
        'honey_amber_gemstone_shell',
        buildClosedLoft(
          [
            gemRing(0.125, 0.062, 0.008),
            gemRing(0.162, 0.076, 0.115, -0.006),
            gemRing(0.148, 0.070, 0.245, 0.010),
            gemRing(0.096, 0.048, 0.322, 0.018),
            gemRing(0.084, 0.042, 0.334, 0.018),
          ],
          ['#B84E10', '#E88D1A', '#F9C449', '#FAF6EE', '#FFE58F'],
          [0, 0.002, 0],
          [0.018, 0.348, 0],
          '#9C3E08',
          '#FFE58F'
        ),
        true
      )
    );

    // 4) Depleted: low dark-brown empty resin hollow + 2 tiny resin crumbs (maxY ~ 0.089m)
    this.depletedMeshes.push(
      this.addMesh(
        this.bones.bark_base,
        'depleted_resin_hollow',
        buildClosedLoft([barkRing(0.112, 0.078, 0.058), barkRing(0.124, 0.086, 0.082)], ['#593113', '#75431C'], [0, 0.056, 0], [0, 0.068, 0], '#4A280E', '#4A280E')
      )
    );
    this.depletedMeshes.push(this.addMesh(this.bones.bark_base, 'depleted_resin_crumb_0', buildOctaBubble(0.012, [-0.042, 0.074, 0.018])));
    this.depletedMeshes.push(this.addMesh(this.bones.bark_base, 'depleted_resin_crumb_1', buildOctaBubble(0.010, [0.048, 0.072, -0.014])));
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[MapleAmberBoneName, THREE.Bone]>) {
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

  public playClip(clip: MapleAmberClipName): void {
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
      this.bones.maple_inclusion.rotation.z = Math.sin(t * 1.8) * 0.025;
    } else {
      const u = Math.min(1, t / 0.45);
      const pop = Math.sin(u * Math.PI);
      this.bones.amber_body.position.y = this.restPos.amber_body.y + pop * 0.022;
      this.bones.amber_body.scale.setScalar(1 + pop * 0.09);
    }
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: MapleAmberSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
    this.amberShellMaterial.dispose();
  }
}

export function createMapleAmberMesh(): MapleAmberMesh {
  return new MapleAmberMesh();
}
