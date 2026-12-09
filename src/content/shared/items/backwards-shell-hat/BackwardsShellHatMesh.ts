import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type BackwardsShellHatBoneName = 'root_head_mount' | 'shell_canopy' | 'chin_ribbon_l' | 'chin_ribbon_r';
export type BackwardsShellHatSocketName = 'headMount' | 'brimFront' | 'spiralApexBack' | 'chinKnot';
export type BackwardsShellHatClipName = 'idle' | 'breeze_sway';
export type BackwardsShellHatAssetSpec = typeof assetSpecJson;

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


export class BackwardsShellHatMesh {
  public readonly root = new THREE.Group();
  public readonly spec: BackwardsShellHatAssetSpec = assetSpecJson;
  public readonly bones: Record<BackwardsShellHatBoneName, THREE.Bone>;
  public readonly sockets: Record<BackwardsShellHatSocketName, THREE.Object3D>;
  private readonly restPos: Record<BackwardsShellHatBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private activeClip: BackwardsShellHatClipName = 'idle';
  private clipTime = 0;

  public constructor() {
    this.root.name = 'backwards-shell-hat';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-a048-surface-v2', { roughness: 0.84 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 'ripple-a048-cutedge-v2', { roughness: 0.92 });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_head_mount';
    const bShell = new THREE.Bone(); bShell.name = 'shell_canopy'; bShell.position.set(0, 0.03, 0);
    // Pivots strictly anchored at inner brim attachment points so breeze_sway never detaches ribbons
    const bRibL = new THREE.Bone(); bRibL.name = 'chin_ribbon_l'; bRibL.position.set(-0.138, -0.018, 0.024);
    const bRibR = new THREE.Bone(); bRibR.name = 'chin_ribbon_r'; bRibR.position.set(0.138, -0.018, 0.024);
    bRoot.add(bShell);
    bShell.add(bRibL);
    bShell.add(bRibR);
    this.root.add(bRoot);

    this.bones = { root_head_mount: bRoot, shell_canopy: bShell, chin_ribbon_l: bRibL, chin_ribbon_r: bRibR };
    this.restPos = {
      root_head_mount: bRoot.position.clone(),
      shell_canopy: bShell.position.clone(),
      chin_ribbon_l: bRibL.position.clone(),
      chin_ribbon_r: bRibR.position.clone(),
    };

    this.sockets = {
      headMount: new THREE.Object3D(),
      brimFront: new THREE.Object3D(),
      spiralApexBack: new THREE.Object3D(),
      chinKnot: new THREE.Object3D(),
    };
    this.sockets.headMount.name = 'socket_headMount'; bRoot.add(this.sockets.headMount);
    this.sockets.brimFront.name = 'socket_brimFront'; this.sockets.brimFront.position.set(0, 0.048, 0.168); bShell.add(this.sockets.brimFront);
    this.sockets.spiralApexBack.name = 'socket_spiralApexBack'; this.sockets.spiralApexBack.position.set(0, 0.145, -0.178); bShell.add(this.sockets.spiralApexBack);
    this.sockets.chinKnot.name = 'socket_chinKnot'; this.sockets.chinKnot.position.set(-0.118, -0.148, 0.018); bRibR.add(this.sockets.chinKnot);

    this.buildMeshes();
  }

  private addMesh(parent: THREE.Object3D, name: string, geom: THREE.BufferGeometry, cut = false): void {
    this.ownedGeometries.push(geom);
    const m = new THREE.Mesh(geom, cut ? this.cutEdgeMaterial : this.surfaceMaterial);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
  }

  private buildMeshes(): void {
    // 1) Main backwards fluted conch canopy (front wide corrugated visor -> rear stepped spiral conch spire + closed inner head cavity)
    const N = 10;
    const mkShellRing = (rx: number, rz: number, y: number, zOff: number, fluteAmp: number, frontLift: number): Vec3[] =>
      Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2;
        const ca = Math.cos(a);
        const flute = 1 + fluteAmp * (i % 2 === 0 ? 1 : -1) * Math.max(0.25, 0.6 + 0.4 * ca);
        const x = Math.sin(a) * rx * flute;
        const z = Math.cos(a) * rz * flute + zOff;
        const dy = ca > 0 ? ca * frontLift + (i % 2 === 0 ? 0.008 : -0.004) * ca : 0;
        return [x, y + dy, z];
      });

    const shellRings: Vec3[][] = [
      mkShellRing(0.106, 0.108, 0.088, 0.005, 0.0, 0.008),    // inner cavity dome
      mkShellRing(0.132, 0.138, -0.010, 0.014, 0.02, 0.032),  // inner brim lip
      mkShellRing(0.156, 0.168, -0.014, 0.018, 0.06, 0.044),  // outer fluted scallop brim
      mkShellRing(0.148, 0.154, 0.062, -0.018, 0.05, 0.024),  // coral-blush mid arch
      mkShellRing(0.108, 0.114, 0.108, -0.072, 0.04, 0.008),  // stepped conch whorl 1
      mkShellRing(0.045, 0.048, 0.138, -0.148, 0.03, 0.0),    // rear spiral collar
    ];
    this.addMesh(
      this.bones.shell_canopy,
      'shell_conch_canopy',
      buildClosedLoft(
        shellRings,
        ['#8F7167', '#F4BFA2', '#FDF7EC', '#F5CFAF', '#DCE8E4', '#C9DBD6'],
        [0, 0.098, 0.0],
        [0, 0.148, -0.184],
        '#8F7167',
        '#FDF7EC'
      )
    );

    // 2) Crisp #FAF6EE fluted front visor cut edge
    const brimPts: Vec3[] = Array.from({ length: 7 }, (_, i) => {
      const u = ((i - 3) / 3) * 1.18;
      const flute = i % 2 === 0 ? 1.04 : 0.97;
      return [Math.sin(u) * 0.160 * flute, -0.010 + Math.cos(u) * 0.042 + (i % 2 === 0 ? 0.007 : 0), Math.cos(u) * 0.172 * flute + 0.018];
    });
    this.addMesh(
      this.bones.shell_canopy,
      'shell_brim_cut_edge',
      buildSweptPrism(brimPts, Array(7).fill([0.0028, 0.0022]), [0, 1, 0], '#FAF6EE', '#FAF6EE', 3),
      true
    );

    // 3) Flush natural spiral lateral whorls on left/right cheeks (tilted to hug shell cheek slope)
    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'l' : 'r';
      const hex6 = (r: number, h: number): Vec3[] =>
        Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2) * r, h, Math.sin((i / 6) * Math.PI * 2) * r]);
      const whorl = buildClosedLoft(
        [hex6(0.040, 0.0), hex6(0.028, 0.016), hex6(0.013, 0.027)],
        ['#DCE8E4', '#F8E8D2', '#FDF7EC'],
        [0, -0.004, 0],
        [0, 0.032, 0],
        '#C9DBD6',
        '#FAF6EE'
      );
      whorl.rotateZ(-side * 1.18);
      whorl.rotateY(-side * 0.25);
      whorl.translate(side * 0.132, 0.042, -0.036);
      this.addMesh(this.bones.shell_canopy, `shell_lateral_whorl_${tag}`, whorl);
    }

    // 4) Pearl nacre brim clasp (08b signature detail)
    const oct8 = (r: number, y: number): Vec3[] =>
      Array.from({ length: 5 }, (_, i) => [Math.cos((i / 5) * Math.PI * 2) * r, y, Math.sin((i / 5) * Math.PI * 2) * r]);
    const pearl = buildClosedLoft([oct8(0.012, -0.004), oct8(0.015, 0.003), oct8(0.009, 0.010)], ['#E8D4B8', '#FAF6EE', '#FFFFFF'], [0, -0.006, 0], [0, 0.013, 0], '#D8C0A2', '#FFFFFF');
    pearl.rotateX(1.12);
    pearl.translate(0.068, 0.016, 0.160);
    this.addMesh(this.bones.shell_canopy, 'pearl_nacre_brim_clasp', pearl, true);

    // 5) Watertight chin ribbons anchored at brim roots + bow on chin_ribbon_r
    const ribLPath: Vec3[] = [[0, 0, 0], [0.024, -0.076, 0.012], [0.098, -0.142, 0.018], [0.114, -0.178, 0.022]];
    this.addMesh(
      this.bones.chin_ribbon_l,
      'chin_paper_ribbon_l',
      buildSweptPrism(ribLPath, [[0.0065, 0.0022], [0.006, 0.0022], [0.0055, 0.002], [0.0045, 0.0018]], [0, 0, 1], '#EDE2CC', '#FAF6EE', 3)
    );
    const ribRPath: Vec3[] = [[0, 0, 0], [-0.032, -0.078, 0.012], [-0.118, -0.145, 0.018], [-0.138, -0.182, 0.024]];
    this.addMesh(
      this.bones.chin_ribbon_r,
      'chin_paper_ribbon_r',
      buildSweptPrism(ribRPath, [[0.0065, 0.0022], [0.006, 0.0022], [0.0055, 0.002], [0.0045, 0.0018]], [0, 0, 1], '#E5D8BE', '#FAF6EE', 3)
    );
    const bowLoopPath: Vec3[] = [
      [-0.146, -0.140, 0.022], [-0.122, -0.134, 0.025], [-0.114, -0.134, 0.025], [-0.090, -0.142, 0.022],
    ];
    this.addMesh(
      this.bones.chin_ribbon_r,
      'chin_paper_ribbon_bow',
      buildSweptPrism(bowLoopPath, [[0.007, 0.0028], [0.0085, 0.003], [0.0085, 0.003], [0.007, 0.0028]], [0, 0, 1], '#FAF6EE', '#EDE2CC', 3),
      true
    );
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[BackwardsShellHatBoneName, THREE.Bone]>) {
      b.position.copy(this.restPos[k]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
  }

  public playClip(clip: BackwardsShellHatClipName): void {
    this.activeClip = clip;
    this.clipTime = 0;
    this.resetAnimatedBones();
  }

  public update(dt: number): void {
    this.clipTime += Math.max(0, dt);
    this.resetAnimatedBones();
    const t = this.clipTime;
    const amp = this.activeClip === 'breeze_sway' ? 1.0 : 0.25;
    // Strict pivot rotation only — zero root translation detach!
    const swayZ = Math.sin(t * 3.1) * 0.09 * amp;
    const swayX = Math.cos(t * 2.4) * 0.06 * amp;
    this.bones.chin_ribbon_l.rotation.set(swayX, 0, swayZ);
    this.bones.chin_ribbon_r.rotation.set(swayX, 0, swayZ);
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: BackwardsShellHatSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createBackwardsShellHatMesh(): BackwardsShellHatMesh {
  return new BackwardsShellHatMesh();
}
