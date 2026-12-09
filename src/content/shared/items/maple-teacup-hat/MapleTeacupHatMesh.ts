import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type MapleTeacupHatBoneName =
  | 'root_head_mount'
  | 'saucer_base'
  | 'cup_wall_squash'
  | 'tea_surface'
  | 'steam_wisp_l'
  | 'steam_wisp_r';
export type MapleTeacupHatSocketName = 'headMount' | 'saucerRim' | 'handleGrip' | 'steamTop';
export type MapleTeacupHatClipName = 'idle' | 'sip_squash' | 'recover';
export type MapleTeacupHatAssetSpec = typeof assetSpecJson;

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


/** Star-convex 14-vertex serrated 5-lobed autumn maple leaf with short petiole around [0, 0.01]. */
function buildSerratedMapleLeaf(scale: number, frontHex: string): THREE.BufferGeometry {
  const pts: Array<[number, number]> = [
    [0.000, -0.046], [0.008, -0.018], [0.046, -0.010],
    [0.028, 0.008], [0.046, 0.028], [0.000, 0.055],
    [-0.046, 0.028], [-0.028, 0.008], [-0.046, -0.010],
    [-0.008, -0.018],
  ].map(([x, y]) => [x * scale, y * scale]);
  return buildStarExtrusion(pts, -0.0022, 0.0026, frontHex, '#FAF6EE', '#FAF6EE', [0, 0.008 * scale]);
}

export class MapleTeacupHatMesh {
  public readonly root = new THREE.Group();
  public readonly spec: MapleTeacupHatAssetSpec = assetSpecJson;
  public readonly bones: Record<MapleTeacupHatBoneName, THREE.Bone>;
  public readonly sockets: Record<MapleTeacupHatSocketName, THREE.Object3D>;
  private readonly restPos: Record<MapleTeacupHatBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private activeClip: MapleTeacupHatClipName = 'idle';
  private clipTime = 0;
  private sipSquash = 0;

  public constructor() {
    this.root.name = 'maple-teacup-hat';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-a050-surface-v2', { roughness: 0.86 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 'ripple-a050-cutedge-v2', { roughness: 0.92 });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_head_mount';
    const bSaucer = new THREE.Bone(); bSaucer.name = 'saucer_base'; bSaucer.position.set(0, 0.012, 0);
    const bCup = new THREE.Bone(); bCup.name = 'cup_wall_squash'; bCup.position.set(0, 0.024, 0);
    const bTea = new THREE.Bone(); bTea.name = 'tea_surface'; bTea.position.set(0, 0.168, 0);
    const bSteamL = new THREE.Bone(); bSteamL.name = 'steam_wisp_l'; bSteamL.position.set(-0.036, 0.012, 0);
    const bSteamR = new THREE.Bone(); bSteamR.name = 'steam_wisp_r'; bSteamR.position.set(0.034, 0.012, -0.01);
    bRoot.add(bSaucer);
    bSaucer.add(bCup);
    bSaucer.add(bTea);
    bTea.add(bSteamL);
    bTea.add(bSteamR);
    this.root.add(bRoot);

    this.bones = {
      root_head_mount: bRoot,
      saucer_base: bSaucer,
      cup_wall_squash: bCup,
      tea_surface: bTea,
      steam_wisp_l: bSteamL,
      steam_wisp_r: bSteamR,
    };
    this.restPos = {
      root_head_mount: bRoot.position.clone(),
      saucer_base: bSaucer.position.clone(),
      cup_wall_squash: bCup.position.clone(),
      tea_surface: bTea.position.clone(),
      steam_wisp_l: bSteamL.position.clone(),
      steam_wisp_r: bSteamR.position.clone(),
    };

    this.sockets = {
      headMount: new THREE.Object3D(),
      saucerRim: new THREE.Object3D(),
      handleGrip: new THREE.Object3D(),
      steamTop: new THREE.Object3D(),
    };
    this.sockets.headMount.name = 'socket_headMount'; bRoot.add(this.sockets.headMount);
    this.sockets.saucerRim.name = 'socket_saucerRim'; this.sockets.saucerRim.position.set(0, 0.016, 0.215); bSaucer.add(this.sockets.saucerRim);
    this.sockets.handleGrip.name = 'socket_handleGrip'; this.sockets.handleGrip.position.set(0.215, 0.095, 0); bCup.add(this.sockets.handleGrip);
    this.sockets.steamTop.name = 'socket_steamTop'; this.sockets.steamTop.position.set(0, 0.115, 0); bSteamR.add(this.sockets.steamTop);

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
    const oct = (r: number, y: number): Vec3[] =>
      Array.from({ length: 7 }, (_, i) => {
        const a = ((i + 0.5) / 7) * Math.PI * 2;
        return [Math.sin(a) * r, y, Math.cos(a) * r];
      });

    // 1) Octagonal origami saucer brim with underside cavity & #FAF6EE rim cut edge
    this.addMesh(
      this.bones.saucer_base,
      'teacup_octagonal_saucer',
      buildClosedLoft(
        [oct(0.145, -0.010), oct(0.220, 0.018), oct(0.138, 0.024)],
        ['#8D3725', '#A64430', '#FAF6EE', '#DF7358'],
        [0, -0.002, 0],
        [0, 0.020, 0],
        '#5E2216',
        '#C85A42'
      )
    );

    // 2) Double-walled wide-mouth brick-red teacup with cream inner porcelain & #FAF6EE lip
    this.addMesh(
      this.bones.cup_wall_squash,
      'teacup_double_wall_body',
      buildClosedLoft(
        [oct(0.118, 0.024), oct(0.176, 0.164), oct(0.190, 0.162), oct(0.132, 0.000)],
        ['#F2E5CE', '#F2E5CE', '#FAF6EE', '#DF7358', '#C85A42'],
        [0, 0.020, 0],
        [0, -0.002, 0],
        '#EAD9BC',
        '#A64430'
      )
    );

    // 3) Orthogonal XY-plane folded angular C-handle extruded cleanly along Z in [-0.013, +0.013] (pure brick-red outer spine)
    const handleLoop: Vec3[][] = [];
    const cOuter: Array<[number, number]> = [[0.148, 0.140], [0.224, 0.144], [0.236, 0.095], [0.204, 0.044], [0.136, 0.042]];
    const cInner: Array<[number, number]> = [[0.146, 0.120], [0.202, 0.122], [0.212, 0.092], [0.188, 0.062], [0.135, 0.060]];
    for (let i = 0; i < cOuter.length; i++) {
      const [ox, oy] = cOuter[i];
      const [ix, iy] = cInner[i];
      handleLoop.push([
        [ox, oy, 0.013],
        [ox, oy, -0.013],
        [ix, iy, -0.013],
        [ix, iy, 0.013],
      ]);
    }
    this.addMesh(
      this.bones.cup_wall_squash,
      'teacup_folded_c_handle',
      buildClosedLoft(handleLoop, ['#C85A42', '#DF7358', '#C85A42', '#A64430', '#C85A42'], [0.147, 0.130, 0], [0.135, 0.051, 0], '#A64430', '#A64430')
    );

    // 4) Tightened amber tea disc (r <= 0.154 <= inner apothem so recovery tilt never clips inner wall)
    this.addMesh(
      this.bones.tea_surface,
      'teacup_amber_tea_disc',
      buildClosedLoft([oct(0.140, -0.012), oct(0.154, 0.0), oct(0.088, 0.004)], ['#7D411E', '#9E562A', '#C47B3B'], [0, -0.014, 0], [0, 0.005, 0], '#7D411E', '#C47B3B')
    );

    // 5) 3 serrated 5-lobed autumn maple leaves: front honey-gold, back-left crimson, upper-left rim-leaning crimson
    const leafFront = buildSerratedMapleLeaf(1.0, '#E69D45');
    leafFront.rotateX(-0.24);
    leafFront.translate(0.018, 0.088, 0.156);
    this.addMesh(this.bones.cup_wall_squash, 'maple_leaf_front_gold', leafFront);

    const leafBack = buildSerratedMapleLeaf(0.92, '#D95B38');
    leafBack.rotateX(0.24);
    leafBack.rotateY(Math.PI * 0.78);
    leafBack.translate(-0.105, 0.086, -0.118);
    this.addMesh(this.bones.cup_wall_squash, 'maple_leaf_back_crimson', leafBack);

    const leafRim = buildSerratedMapleLeaf(0.95, '#D95B38');
    leafRim.rotateX(0.32);
    leafRim.rotateZ(0.26);
    leafRim.translate(-0.086, 0.168, 0.095);
    this.addMesh(this.bones.cup_wall_squash, 'maple_leaf_rim_crimson', leafRim);

    // 6) Twin curled warm-white origami steam wisps
    const steamL: Vec3[] = [[0, 0, 0], [-0.014, 0.036, 0.006], [0.010, 0.072, -0.004], [-0.008, 0.106, 0.004]];
    this.addMesh(this.bones.steam_wisp_l, 'origami_steam_wisp_l', buildSweptPrism(steamL, [[0.004, 0.002], [0.009, 0.003], [0.007, 0.0025], [0.003, 0.0018]], [0, 0, 1], '#FAF6EE', '#FAF6EE', 3), true);
    const steamR: Vec3[] = [[0, 0, 0], [0.014, 0.042, -0.005], [-0.010, 0.082, 0.005], [0.008, 0.118, -0.004]];
    this.addMesh(this.bones.steam_wisp_r, 'origami_steam_wisp_r', buildSweptPrism(steamR, [[0.004, 0.002], [0.009, 0.003], [0.007, 0.0025], [0.003, 0.0018]], [0, 0, 1], '#FAF6EE', '#FAF6EE', 3), true);
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[MapleTeacupHatBoneName, THREE.Bone]>) {
      b.position.copy(this.restPos[k]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
    this.applySquashDeformation(this.sipSquash);
  }

  private applySquashDeformation(q: number): void {
    const sy = THREE.MathUtils.lerp(1.0, 0.46, q);
    const sxz = THREE.MathUtils.lerp(1.0, 1.09, q);
    this.bones.cup_wall_squash.scale.set(sxz, Math.max(0.35, sy), sxz);
    this.bones.cup_wall_squash.rotation.z = q * 0.08;
    // Tea disc sinks with squashed cup wall and dynamically narrows radius inside inner wall taper
    const teaY = THREE.MathUtils.lerp(0.168, 0.072, q);
    const teaRScale = THREE.MathUtils.lerp(1.0, 0.76, q);
    this.bones.tea_surface.position.y = teaY;
    this.bones.tea_surface.scale.set(teaRScale, 1, teaRScale);
    const steamScale = Math.max(0.08, 1 - q * 0.92);
    this.bones.steam_wisp_l.scale.set(steamScale, steamScale, steamScale);
    this.bones.steam_wisp_r.scale.set(steamScale, steamScale, steamScale);
  }

  public setSipSquash(amount: number): void {
    this.sipSquash = THREE.MathUtils.clamp(amount, 0, 1);
    this.applySquashDeformation(this.sipSquash);
  }

  public getSipSquash(): number {
    return this.sipSquash;
  }

  public playClip(clip: MapleTeacupHatClipName): void {
    this.activeClip = clip;
    this.clipTime = 0;
    this.resetAnimatedBones();
  }

  public update(dt: number): void {
    this.clipTime += Math.max(0, dt);
    this.resetAnimatedBones();
    const t = this.clipTime;
    if (this.activeClip === 'idle') {
      this.applySquashDeformation(this.sipSquash);
      this.bones.steam_wisp_l.rotation.z = Math.sin(t * 2.6) * 0.08;
      this.bones.steam_wisp_r.rotation.z = -Math.sin(t * 2.4 + 0.7) * 0.08;
    } else if (this.activeClip === 'sip_squash') {
      const u = Math.min(1, t / 0.45);
      const ease = u * u * (3 - 2 * u);
      this.applySquashDeformation(ease);
    } else {
      // Underdamped papercraft spring recovery from squashed cup back to full steaming cup
      const u = Math.min(1, t / 0.65);
      const spring = 1 - Math.exp(-5.4 * u) * Math.cos(u * Math.PI * 2.6);
      const sy = THREE.MathUtils.lerp(0.46, 1.0, spring);
      const q = THREE.MathUtils.clamp((1.0 - sy) / 0.54, -0.22, 1);
      this.bones.cup_wall_squash.scale.set(1 - q * 0.08, sy, 1 - q * 0.08);
      const teaQ = Math.max(0, q);
      this.bones.tea_surface.position.y = THREE.MathUtils.lerp(0.168, 0.072, teaQ);
      const rSc = THREE.MathUtils.lerp(1.0, 0.76, teaQ);
      this.bones.tea_surface.scale.set(rSc, 1, rSc);
      const st = THREE.MathUtils.clamp(spring, 0.08, 1.12);
      this.bones.steam_wisp_l.scale.set(st, st, st);
      this.bones.steam_wisp_r.scale.set(st, st, st);
    }
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: MapleTeacupHatSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createMapleTeacupHatMesh(): MapleTeacupHatMesh {
  return new MapleTeacupHatMesh();
}
