import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type OffkeyBellHatBoneName = 'root_head_mount' | 'bell_body' | 'clapper_pendulum' | 'rope_tassel_l' | 'rope_tassel_r';
export type OffkeyBellHatSocketName = 'headMount' | 'bellCrownLoop' | 'clapperTip' | 'crackFront';
export type OffkeyBellHatClipName = 'idle' | 'offkey_chime';
export type OffkeyBellHatAssetSpec = typeof assetSpecJson;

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


const BELL_PROFILE: Array<[number, number]> = [
  [0.172, 0.000],
  [0.140, 0.056],
  [0.118, 0.132],
  [0.094, 0.192],
  [0.050, 0.214],
];

function bellRadiusAtY(y: number): number {
  for (let i = 0; i < BELL_PROFILE.length - 1; i++) {
    const [r0, y0] = BELL_PROFILE[i];
    const [r1, y1] = BELL_PROFILE[i + 1];
    if (y >= y0 && y <= y1) {
      const u = (y - y0) / (y1 - y0 || 1);
      return r0 + (r1 - r0) * u;
    }
  }
  return y < 0 ? BELL_PROFILE[0][0] : BELL_PROFILE[BELL_PROFILE.length - 1][0];
}

/** Exact octagonal facet outer-wall projection so kintsugi crack & wave arches hug every 45 deg facet flush. */
function bellOctWallPoint(x: number, y: number, normalOffset: number): Vec3 {
  const r = bellRadiusAtY(y);
  const apothem = r * Math.cos(Math.PI / 8) + normalOffset;
  const halfEdge = apothem * Math.tan(Math.PI / 8);
  if (Math.abs(x) <= halfEdge) {
    return [x, y, apothem];
  }
  const s = Math.sign(x);
  const excess = Math.abs(x) - halfEdge;
  return [x, y, apothem - excess];
}

export class OffkeyBellHatMesh {
  public readonly root = new THREE.Group();
  public readonly spec: OffkeyBellHatAssetSpec = assetSpecJson;
  public readonly bones: Record<OffkeyBellHatBoneName, THREE.Bone>;
  public readonly sockets: Record<OffkeyBellHatSocketName, THREE.Object3D>;
  private readonly restPos: Record<OffkeyBellHatBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private activeClip: OffkeyBellHatClipName = 'idle';
  private clipTime = 0;

  public constructor() {
    this.root.name = 'offkey-bell-hat';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-a049-surface-v2', { roughness: 0.86 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 'ripple-a049-cutedge-v2', { roughness: 0.92 });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_head_mount';
    const bBell = new THREE.Bone(); bBell.name = 'bell_body'; bBell.position.set(0, 0.02, 0);
    const bClap = new THREE.Bone(); bClap.name = 'clapper_pendulum'; bClap.position.set(0.048, 0.165, 0.036);
    const bRopeL = new THREE.Bone(); bRopeL.name = 'rope_tassel_l'; bRopeL.position.set(-0.028, 0.228, 0);
    const bRopeR = new THREE.Bone(); bRopeR.name = 'rope_tassel_r'; bRopeR.position.set(0.028, 0.228, 0);
    bRoot.add(bBell);
    bBell.add(bClap);
    bBell.add(bRopeL);
    bBell.add(bRopeR);
    this.root.add(bRoot);

    this.bones = { root_head_mount: bRoot, bell_body: bBell, clapper_pendulum: bClap, rope_tassel_l: bRopeL, rope_tassel_r: bRopeR };
    this.restPos = {
      root_head_mount: bRoot.position.clone(),
      bell_body: bBell.position.clone(),
      clapper_pendulum: bClap.position.clone(),
      rope_tassel_l: bRopeL.position.clone(),
      rope_tassel_r: bRopeR.position.clone(),
    };

    this.sockets = {
      headMount: new THREE.Object3D(),
      bellCrownLoop: new THREE.Object3D(),
      clapperTip: new THREE.Object3D(),
      crackFront: new THREE.Object3D(),
    };
    this.sockets.headMount.name = 'socket_headMount'; bRoot.add(this.sockets.headMount);
    this.sockets.bellCrownLoop.name = 'socket_bellCrownLoop'; this.sockets.bellCrownLoop.position.set(0, 0.245, 0); bBell.add(this.sockets.bellCrownLoop);
    this.sockets.clapperTip.name = 'socket_clapperTip'; this.sockets.clapperTip.position.set(0, -0.195, 0); bClap.add(this.sockets.clapperTip);
    this.sockets.crackFront.name = 'socket_crackFront'; this.sockets.crackFront.position.set(-0.045, 0.095, 0.132); bBell.add(this.sockets.crackFront);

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
    // 1) Double-walled watertight octagonal bell shell with front-left rim V-notch (station k=15)
    const mkOct16 = (r: number, y: number, notchLift = 0): Vec3[] => {
      const pts: Vec3[] = [];
      for (let k = 0; k < 8; k++) {
        const a0 = ((k + 0.5) / 8) * Math.PI * 2;
        pts.push([Math.sin(a0) * r, y, Math.cos(a0) * r]);
        if (k === 7) {
          const a1 = ((k + 1.5) / 8) * Math.PI * 2;
          pts.push([(Math.sin(a0) + Math.sin(a1)) * 0.5 * r, y + notchLift, (Math.cos(a0) + Math.cos(a1)) * 0.5 * r]);
        }
      }
      return pts;
    };

    const bellRings: Vec3[][] = [
      mkOct16(0.092, 0.155),
      mkOct16(0.150, 0.002, 0.040),
      mkOct16(0.172, 0.000, 0.042),
      mkOct16(0.136, 0.072, 0.010),
      mkOct16(0.104, 0.178),
      mkOct16(0.052, 0.214),
    ];
    this.addMesh(
      this.bones.bell_body,
      'bell_octagonal_double_wall',
      buildClosedLoft(
        bellRings,
        ['#382C42', '#FAF6EE', '#554660', '#6E5D7A', '#857393', '#857393'],
        [0, 0.184, 0],
        [0, 0.220, 0],
        '#382C42',
        '#857393'
      )
    );

    // 2) Continuous 16-station undulating wave-arch relief band (◠◠◠) around lower skirt
    const waveStations: Vec3[] = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      const a = -Math.PI * 0.82 + u * Math.PI * 1.64;
      const arch = Math.abs(Math.sin(u * Math.PI * 7)) * 0.024;
      const y = 0.058 + arch;
      const r = bellRadiusAtY(y) * 0.985 + 0.004;
      waveStations.push([Math.sin(a) * r, y, Math.cos(a) * r]);
    }
    this.addMesh(
      this.bones.bell_body,
      'bell_wave_relief_band',
      buildSweptPrism(waveStations, Array(11).fill([0.005, 0.0028]), [0, 1, 0], '#A896BA', '#FAF6EE', 3)
    );

    // 3) Wall-hugging golden kintsugi lightning crack + upper-right branch (terminates cleanly above V-notch at [-0.072, 0.052])
    const crackMain: Vec3[] = [
      bellOctWallPoint(-0.024, 0.182, 0.0024),
      bellOctWallPoint(-0.036, 0.142, 0.0025),
      bellOctWallPoint(-0.014, 0.112, 0.0025),
      bellOctWallPoint(-0.048, 0.082, 0.0025),
      bellOctWallPoint(-0.072, 0.052, 0.0024),
    ];
    this.addMesh(
      this.bones.bell_body,
      'bell_kintsugi_crack_main',
      buildSweptPrism(crackMain, [[0.0038, 0.0022], [0.0048, 0.0024], [0.0052, 0.0025], [0.0046, 0.0024], [0.0034, 0.0020]], [0, 0, 1], '#E5B95C', '#F7D884', 3),
      true
    );
    const crackBranch: Vec3[] = [
      bellOctWallPoint(-0.016, 0.114, 0.0024),
      bellOctWallPoint(0.018, 0.132, 0.0024),
      bellOctWallPoint(0.042, 0.152, 0.0022),
    ];
    this.addMesh(
      this.bones.bell_body,
      'bell_kintsugi_crack_branch',
      buildSweptPrism(crackBranch, [[0.0036, 0.002], [0.0032, 0.002], [0.0022, 0.0018]], [0, 0, 1], '#E5B95C', '#FAF6EE', 3),
      true
    );

    // 4) Top square bell crown loop
    const loopPts: Vec3[] = [[-0.024, 0.214, 0], [-0.026, 0.248, 0], [0, 0.254, 0], [0.026, 0.248, 0], [0.024, 0.214, 0]];
    this.addMesh(
      this.bones.bell_body,
      'bell_crown_square_loop',
      buildSweptPrism(loopPts, Array(5).fill([0.006, 0.0055]), [0, 0, 1], '#6E5D7A', '#857393', 3)
    );

    // 5) Off-center tilted clapper stem + faceted smoky-purple clapper peeking below front-right rim
    const hexClap = (r: number, y: number): Vec3[] =>
      Array.from({ length: 4 }, (_, i) => [Math.cos((i / 4) * Math.PI * 2) * r, y, Math.sin((i / 4) * Math.PI * 2) * r]);
    this.addMesh(
      this.bones.clapper_pendulum,
      'bell_offkey_clapper',
      buildClosedLoft(
        [hexClap(0.006, 0.0), hexClap(0.007, -0.148), hexClap(0.026, -0.172), hexClap(0.022, -0.194)],
        ['#554660', '#6E5D7A', '#857393', '#6E5D7A'],
        [0, 0.004, 0],
        [0, -0.204, 0],
        '#554660',
        '#FAF6EE'
      )
    );

    // 6) Twin braided hemp rope tassels with cinched collar & flared brush tips
    for (const side of [-1, 1] as const) {
      const bone = side < 0 ? this.bones.rope_tassel_l : this.bones.rope_tassel_r;
      const tag = side < 0 ? 'l' : 'r';
      const ropePath: Vec3[] = [
        [0, 0, 0],
        [side * 0.088, -0.042, 0.010],
        [side * 0.138, -0.092, 0.015],
        [side * 0.168, -0.134, 0.018],
      ];
      this.addMesh(
        bone,
        `bell_hemp_rope_tassel_${tag}`,
        buildSweptPrism(
          ropePath,
          [[0.007, 0.006], [0.008, 0.007], [0.006, 0.006], [0.016, 0.010]],
          [0, 0, 1],
          '#C9A46A',
          '#E2C28B',
          4
        )
      );
    }
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[OffkeyBellHatBoneName, THREE.Bone]>) {
      b.position.copy(this.restPos[k]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
    this.bones.clapper_pendulum.rotation.z = 0.08;
  }

  public playClip(clip: OffkeyBellHatClipName): void {
    this.activeClip = clip;
    this.clipTime = 0;
    this.resetAnimatedBones();
  }

  public update(dt: number): void {
    this.clipTime += Math.max(0, dt);
    this.resetAnimatedBones();
    const t = this.clipTime;
    if (this.activeClip === 'idle') {
      this.bones.clapper_pendulum.rotation.z = 0.08 + Math.sin(t * 2.4) * 0.04;
      this.bones.rope_tassel_l.rotation.z = Math.sin(t * 2.0) * 0.04;
      this.bones.rope_tassel_r.rotation.z = -Math.sin(t * 2.0 + 0.5) * 0.04;
    } else {
      const jolt = Math.sin(t * 9.5) * 0.11 + Math.sin(t * 15.2) * 0.05;
      this.bones.bell_body.rotation.z = jolt * 0.45;
      this.bones.clapper_pendulum.rotation.z = 0.08 - jolt * 1.65;
      this.bones.clapper_pendulum.rotation.x = Math.cos(t * 11.0) * 0.12;
      this.bones.rope_tassel_l.rotation.z = -jolt * 0.75;
      this.bones.rope_tassel_r.rotation.z = -jolt * 0.75;
    }
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: OffkeyBellHatSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createOffkeyBellHatMesh(): OffkeyBellHatMesh {
  return new OffkeyBellHatMesh();
}
