import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type MoonNacreBoneName = 'root_ground' | 'lower_shell_bed' | 'upper_shell_hood' | 'nacre_core';
export type MoonNacreSocketName = 'ground' | 'nacreCore' | 'shellRim' | 'promptAnchor';
export type MoonNacreClipName = 'idle' | 'harvest_pop';
export type HarvestState = 'intact' | 'depleted';
export type MoonNacreAssetSpec = typeof assetSpecJson;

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


export class MoonNacreMesh {
  public readonly root = new THREE.Group();
  public readonly spec: MoonNacreAssetSpec = assetSpecJson;
  public readonly bones: Record<MoonNacreBoneName, THREE.Bone>;
  public readonly sockets: Record<MoonNacreSocketName, THREE.Object3D>;
  private readonly restPos: Record<MoonNacreBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly intactMeshes: THREE.Mesh[] = [];
  private readonly depletedMeshes: THREE.Mesh[] = [];
  private harvestState: HarvestState = 'intact';
  private activeClip: MoonNacreClipName = 'idle';
  private clipTime = 0;

  public constructor() {
    this.root.name = 'moon-nacre';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-a052-surface-v2', { roughness: 0.85 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 'ripple-a052-cutedge-v2', { roughness: 0.7 });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_ground';
    const bLower = new THREE.Bone(); bLower.name = 'lower_shell_bed'; bLower.position.set(0, 0.028, 0);
    const bUpper = new THREE.Bone(); bUpper.name = 'upper_shell_hood'; bUpper.position.set(0, 0.036, -0.095);
    const bCore = new THREE.Bone(); bCore.name = 'nacre_core'; bCore.position.set(0, 0.062, 0.012);
    bRoot.add(bLower);
    bLower.add(bUpper);
    bLower.add(bCore);
    this.root.add(bRoot);

    this.bones = { root_ground: bRoot, lower_shell_bed: bLower, upper_shell_hood: bUpper, nacre_core: bCore };
    this.restPos = {
      root_ground: bRoot.position.clone(),
      lower_shell_bed: bLower.position.clone(),
      upper_shell_hood: bUpper.position.clone(),
      nacre_core: bCore.position.clone(),
    };

    this.sockets = {
      ground: new THREE.Object3D(),
      nacreCore: new THREE.Object3D(),
      shellRim: new THREE.Object3D(),
      promptAnchor: new THREE.Object3D(),
    };
    this.sockets.ground.name = 'socket_ground'; bRoot.add(this.sockets.ground);
    this.sockets.nacreCore.name = 'socket_nacreCore'; this.sockets.nacreCore.position.set(0, 0.03, 0); bCore.add(this.sockets.nacreCore);
    this.sockets.shellRim.name = 'socket_shellRim'; this.sockets.shellRim.position.set(0, 0.11, 0.12); bUpper.add(this.sockets.shellRim);
    this.sockets.promptAnchor.name = 'socket_promptAnchor'; this.sockets.promptAnchor.position.set(0, 0.34, 0); bRoot.add(this.sockets.promptAnchor);

    this.buildMeshes();
    this.setHarvestState('intact');
  }

  private addMesh(parent: THREE.Object3D, name: string, geom: THREE.BufferGeometry, cut = false): THREE.Mesh {
    this.ownedGeometries.push(geom);
    const m = new THREE.Mesh(geom, cut ? this.cutEdgeMaterial : this.surfaceMaterial);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  private buildMeshes(): void {
    // 1) Flat-bottomed sandy shoal pedestal strictly grounded at y = 0.000000 m
    const oct = (rx: number, rz: number, y: number, flute = 0): Vec3[] =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const f = 1 + (i % 2 === 0 ? flute : -flute);
        return [Math.cos(a) * rx * f, y, Math.sin(a) * rz * f];
      });
    this.addMesh(
      this.bones.root_ground,
      'shoal_sand_base',
      buildClosedLoft([oct(0.185, 0.155, 0.0), oct(0.195, 0.162, 0.022), oct(0.162, 0.135, 0.034)], ['#B38D74', '#CCA990', '#E5CDB8'], [0, 0.0, 0], [0, 0.036, 0], '#9C7A62', '#CCA990')
    );

    // 2) Fluted lower shell cradle with #FAF6EE serrated paper cut rim
    this.addMesh(
      this.bones.lower_shell_bed,
      'lower_fluted_shell_bed',
      buildClosedLoft([oct(0.145, 0.118, 0.0, 0.04), oct(0.192, 0.158, 0.042, 0.08), oct(0.175, 0.142, 0.052, 0.06)], ['#B38D74', '#FAF6EE', '#E5CDB8'], [0, -0.002, 0], [0, 0.026, 0], '#9C7A62', '#9C7A62')
    );

    // 3) Hinged upper fluted shell hood
    const hoodGeom = buildClosedLoft(
      [oct(0.140, 0.095, 0.0, 0.04), oct(0.185, 0.135, 0.032, 0.08), oct(0.158, 0.112, 0.046, 0.05)],
      ['#9C7A62', '#FAF6EE', '#E5CDB8'],
      [0, -0.002, 0],
      [0, 0.050, 0],
      '#9C7A62',
      '#F2DEC9'
    );
    hoodGeom.rotateX(-0.78);
    hoodGeom.translate(0, 0.065, 0.072);
    this.addMesh(this.bones.upper_shell_hood, 'upper_fluted_shell_hood', hoodGeom);

    // 4) Intact: multi-faceted iridescent moon-nacre crystal core + 2 side nacre prisms
    const gemRing = (rx: number, rz: number, y: number): Vec3[] => [
      [-rx, y, 0], [-rx * 0.62, y, rz * 0.88], [rx * 0.62, y, rz * 0.88],
      [rx, y, 0], [rx * 0.62, y, -rz * 0.88], [-rx * 0.62, y, -rz * 0.88],
    ];
    this.intactMeshes.push(
      this.addMesh(
        this.bones.nacre_core,
        'moon_nacre_gem_core',
        buildClosedLoft(
          [gemRing(0.088, 0.058, -0.015), gemRing(0.122, 0.078, 0.026), gemRing(0.078, 0.048, 0.072)],
          ['#F2D6E0', '#DCD0EC', '#C4E2E6'],
          [0, -0.024, 0],
          [0, 0.092, 0],
          '#DCD0EC',
          '#FAF6EE'
        ),
        true
      )
    );
    for (const side of [-1, 1] as const) {
      const sub = buildClosedLoft(
        [gemRing(0.028, 0.022, 0), gemRing(0.034, 0.026, 0.028), gemRing(0.018, 0.015, 0.052)],
        ['#C4E2E6', '#F2D6E0', '#FAF6EE'],
        [0, -0.004, 0],
        [0, 0.062, 0],
        '#C4E2E6',
        '#FFFFFF'
      );
      sub.rotateZ(-side * 0.35);
      sub.translate(side * 0.085, -0.008, 0.022);
      this.intactMeshes.push(this.addMesh(this.bones.nacre_core, `moon_nacre_side_prism_${side < 0 ? 'l' : 'r'}`, sub, true));
    }

    // 5) Depleted: dark empty socket imprint + 2 tiny nacre shell crumbs
    this.depletedMeshes.push(
      this.addMesh(
        this.bones.lower_shell_bed,
        'depleted_empty_socket_imprint',
        buildClosedLoft([gemRing(0.075, 0.048, 0.026), gemRing(0.086, 0.055, 0.033)], ['#7D5E49', '#8F6D56'], [0, 0.025, 0], [0, 0.034, 0], '#7D5E49', '#7D5E49')
      )
    );
    for (const [idx, [ox, oz]] of ([[-0.035, 0.018], [0.042, -0.012]] as Array<[number, number]>).entries()) {
      const crumb = buildClosedLoft([gemRing(0.012, 0.010, 0), gemRing(0.008, 0.007, 0.010)], ['#DCD0EC', '#FAF6EE'], [0, -0.002, 0], [0, 0.013, 0], '#C4E2E6', '#FAF6EE');
      crumb.translate(ox, 0.034, oz);
      this.depletedMeshes.push(this.addMesh(this.bones.lower_shell_bed, `depleted_nacre_crumb_${idx}`, crumb));
    }
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[MoonNacreBoneName, THREE.Bone]>) {
      b.position.copy(this.restPos[k]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
    if (this.harvestState === 'depleted') {
      // Upper shell hood splays open slackly when nacre crystal is harvested
      this.bones.upper_shell_hood.rotation.x = -0.34;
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

  public playClip(clip: MoonNacreClipName): void {
    this.activeClip = clip;
    this.clipTime = 0;
    this.resetAnimatedBones();
  }

  public update(dt: number): void {
    this.clipTime += Math.max(0, dt);
    this.resetAnimatedBones();
    const t = this.clipTime;
    if (this.activeClip === 'idle') {
      if (this.harvestState === 'intact') {
        this.bones.nacre_core.position.y = this.restPos.nacre_core.y + Math.sin(t * 2.1) * 0.006;
        this.bones.upper_shell_hood.rotation.x = Math.sin(t * 1.6) * 0.03;
      }
    } else {
      const u = Math.min(1, t / 0.45);
      const pop = Math.sin(u * Math.PI);
      this.bones.upper_shell_hood.rotation.x -= pop * 0.28;
      this.bones.nacre_core.scale.setScalar(1 + pop * 0.12);
    }
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: MoonNacreSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createMoonNacreMesh(): MoonNacreMesh {
  return new MoonNacreMesh();
}
