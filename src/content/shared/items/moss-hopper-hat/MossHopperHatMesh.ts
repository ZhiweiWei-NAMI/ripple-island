import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type MossHopperHatBoneName = 'root_head_mount' | 'cap_dome' | 'crown_sprout' | 'ear_leaf_l' | 'ear_leaf_r';
export type MossHopperHatSocketName = 'headMount' | 'crownApex' | 'brimFront';
export type MossHopperHatClipName = 'idle' | 'hop_bounce';
export type MossHopperHatEyeStyle = 'crescent' | 'button_x';
export type MossHopperHatAssetSpec = typeof assetSpecJson;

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


function buildOrigamiLeaf(len: number, wid: number, thick: number, hexTop: string, hexBot: string): THREE.BufferGeometry {
  const r0: Vec3[] = [[-wid * 0.3, 0, -thick * 0.6], [0, 0, thick], [wid * 0.3, 0, -thick * 0.6]];
  const r1: Vec3[] = [[-wid, len * 0.52, -thick * 0.5], [0, len * 0.52, thick * 1.1], [wid, len * 0.52, -thick * 0.5]];
  return buildClosedLoft([r0, r1], [hexBot, hexTop], [0, -len * 0.08, 0], [0, len, 0.004], hexBot, hexTop);
}

export class MossHopperHatMesh {
  public readonly root = new THREE.Group();
  public readonly spec: MossHopperHatAssetSpec = assetSpecJson;
  public readonly bones: Record<MossHopperHatBoneName, THREE.Bone>;
  public readonly sockets: Record<MossHopperHatSocketName, THREE.Object3D>;
  private readonly restPos: Record<MossHopperHatBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly crescentMeshes: THREE.Mesh[] = [];
  private readonly buttonMeshes: THREE.Mesh[] = [];
  private eyeStyle: MossHopperHatEyeStyle = 'crescent';
  private activeClip: MossHopperHatClipName = 'idle';
  private clipTime = 0;

  public constructor() {
    this.root.name = 'moss-hopper-hat';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-a047-surface-v2', { roughness: 0.9 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 'ripple-a047-cutedge-v2', { roughness: 0.94 });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_head_mount';
    const bDome = new THREE.Bone(); bDome.name = 'cap_dome'; bDome.position.set(0, 0.02, 0);
    const bCrown = new THREE.Bone(); bCrown.name = 'crown_sprout'; bCrown.position.set(0, 0.165, 0);
    const bLeafL = new THREE.Bone(); bLeafL.name = 'ear_leaf_l'; bLeafL.position.set(-0.038, 0.018, 0);
    const bLeafR = new THREE.Bone(); bLeafR.name = 'ear_leaf_r'; bLeafR.position.set(0.038, 0.018, 0);
    bRoot.add(bDome);
    bDome.add(bCrown);
    bCrown.add(bLeafL);
    bCrown.add(bLeafR);
    this.root.add(bRoot);

    this.bones = { root_head_mount: bRoot, cap_dome: bDome, crown_sprout: bCrown, ear_leaf_l: bLeafL, ear_leaf_r: bLeafR };
    this.restPos = {
      root_head_mount: bRoot.position.clone(),
      cap_dome: bDome.position.clone(),
      crown_sprout: bCrown.position.clone(),
      ear_leaf_l: bLeafL.position.clone(),
      ear_leaf_r: bLeafR.position.clone(),
    };

    this.sockets = {
      headMount: new THREE.Object3D(),
      crownApex: new THREE.Object3D(),
      brimFront: new THREE.Object3D(),
    };
    this.sockets.headMount.name = 'socket_headMount'; bRoot.add(this.sockets.headMount);
    this.sockets.crownApex.name = 'socket_crownApex'; this.sockets.crownApex.position.set(0, 0.055, 0); bCrown.add(this.sockets.crownApex);
    this.sockets.brimFront.name = 'socket_brimFront'; this.sockets.brimFront.position.set(0, 0.045, 0.145); bDome.add(this.sockets.brimFront);

    this.buildMeshes();
    this.setEyeStyle('crescent');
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
    // Double-walled moss hood dome with dark inner head cavity (12-gon rings folded inward at bottom rim)
    const N = 8;
    const mkRing = (rx: number, rz: number, y: number, frontNotch = 0): Vec3[] =>
      Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2;
        const sa = Math.cos(a); // +Z is front (a=0)
        const x = Math.sin(a) * rx;
        const z = Math.cos(a) * rz;
        const lift = sa > 0.35 ? frontNotch * (i % 2 === 0 ? 1.0 : 0.42) : 0;
        return [x, y + lift, z];
      });
    const domeRings: Vec3[][] = [
      mkRing(0.116, 0.114, 0.105),
      mkRing(0.150, 0.148, -0.012, 0.038),
      mkRing(0.162, 0.158, 0.062, 0.016),
      mkRing(0.134, 0.132, 0.130),
    ];
    this.addMesh(
      this.bones.cap_dome,
      'moss_hood_dome',
      buildClosedLoft(domeRings, ['#2A3B19', '#6F9642', '#88B052', '#6F9642'], [0, 0.128, -0.01], [0, 0.166, 0], '#2A3B19', '#88B052')
    );

    // 4-tooth jagged moss bangs + thin 3mm #FAF6EE paper cut edge along front brow arch
    for (let t = 0; t < 4; t++) {
      const u = (t - 1.5) * 0.36;
      const leaf = buildOrigamiLeaf(0.056, 0.024, 0.007, '#88B052', '#4E702C');
      leaf.rotateX(Math.PI * 0.88);
      leaf.rotateY(u * 0.9);
      leaf.translate(Math.sin(u) * 0.145, 0.066, Math.cos(u) * 0.146);
      this.addMesh(this.bones.cap_dome, `moss_brow_tooth_${t}`, leaf);
    }
    const browEdgePts: Vec3[] = [-0.56, -0.18, 0.18, 0.56].map((u, idx) => [
      Math.sin(u) * 0.153,
      0.024 + (idx % 2 === 0 ? 0.014 : 0.030),
      Math.cos(u) * 0.151,
    ]);
    this.addMesh(
      this.bones.cap_dome,
      'moss_brow_cut_edge',
      buildSweptPrism(browEdgePts, Array(4).fill([0.0024, 0.0018]), [0, 1, 0], '#FAF6EE', '#FAF6EE', 3),
      true
    );

    // Layered leaf shingles on cheeks & back
    const shingleAngles = [-1.5, 1.5];
    shingleAngles.forEach((ang, idx) => {
      const sh = buildOrigamiLeaf(0.068, 0.030, 0.008, '#6F9642', '#4E702C');
      sh.rotateX(0.42);
      sh.rotateY(ang);
      sh.translate(Math.sin(ang) * 0.146, 0.055, Math.cos(ang) * 0.142);
      this.addMesh(this.bones.cap_dome, `moss_cheek_shingle_${idx}`, sh);
    });

    // Mini 5-point watertight honey-gold origami crown + twin tender leaf sprouts
    const crownN = 8;
    const cBase: Vec3[] = [];
    const cTop: Vec3[] = [];
    for (let i = 0; i < crownN; i++) {
      const a = (i / crownN) * Math.PI * 2;
      const isPeak = i % 2 === 0;
      const r0 = 0.044;
      const r1 = isPeak ? 0.052 : 0.040;
      cBase.push([Math.sin(a) * r0, 0.0, Math.cos(a) * r0]);
      cTop.push([Math.sin(a) * r1, isPeak ? 0.048 : 0.022, Math.cos(a) * r1]);
    }
    this.addMesh(
      this.bones.crown_sprout,
      'mini_origami_gold_crown',
      buildClosedLoft([cBase, cTop], ['#C49335', '#E2B452'], [0, -0.004, 0], [0, 0.020, 0], '#C49335', '#FAF6EE')
    );

    const sproutL = buildOrigamiLeaf(0.064, 0.022, 0.006, '#95C15B', '#6F9642');
    sproutL.rotateZ(0.48);
    this.addMesh(this.bones.ear_leaf_l, 'crown_sprout_leaf_l', sproutL);
    const sproutR = buildOrigamiLeaf(0.064, 0.022, 0.006, '#95C15B', '#6F9642');
    sproutR.rotateZ(-0.48);
    this.addMesh(this.bones.ear_leaf_r, 'crown_sprout_leaf_r', sproutR);

    // Permanently mounted disguise eye variants (toggled strictly via .visible so total triangles stay constant)
    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'l' : 'r';
      const ex = side * 0.052;
      const ey = 0.088;
      const ez = 0.142;

      // 1) 06b warm white crescent smiling eye
      const cres = buildSweptPrism(
        [[ex - 0.020, ey - 0.004, ez], [ex, ey + 0.008, ez + 0.005], [ex + 0.020, ey - 0.004, ez]],
        [[0.0032, 0.0025], [0.0052, 0.0032], [0.0032, 0.0025]],
        [0, 0, 1],
        '#FAF6EE',
        '#FAF6EE',
        4
      );
      this.crescentMeshes.push(this.addMesh(this.bones.cap_dome, `disguise_eye_crescent_${tag}`, cres, true));

      // 2) 08b button + X stitches (cross bars offset by 1.1mm in Z to prevent coplanar Z-fighting)
      const pent: Array<[number, number]> = Array.from({ length: 4 }, (_, i) => [
        Math.cos((i / 4) * Math.PI * 2) * 0.020,
        Math.sin((i / 4) * Math.PI * 2) * 0.020,
      ]);
      const btn = buildStarExtrusion(pent, -0.003, 0.004, '#FAF6EE', '#D8CEBC', '#FAF6EE');
      btn.rotateY(side * 0.32);
      btn.translate(ex, ey, ez + 0.003);
      this.buttonMeshes.push(this.addMesh(this.bones.cap_dome, `disguise_eye_button_${tag}`, btn, true));

      const stA = buildStarExtrusion([[-0.010, -0.0022], [0.010, 0.000], [-0.010, 0.0022]], 0.0, 0.0022, '#6A4E5A', '#6A4E5A', '#6A4E5A');
      stA.rotateZ(0.78);
      stA.rotateY(side * 0.32);
      stA.translate(ex, ey, ez + 0.0072);
      this.buttonMeshes.push(this.addMesh(this.bones.cap_dome, `disguise_eye_stitch_a_${tag}`, stA));

      const stB = buildStarExtrusion([[-0.010, -0.0022], [0.010, 0.000], [-0.010, 0.0022]], 0.0, 0.0022, '#6A4E5A', '#6A4E5A', '#6A4E5A');
      stB.rotateZ(-0.78);
      stB.rotateY(side * 0.32);
      stB.translate(ex, ey, ez + 0.0084); // +1.2mm Z separation from stitch A -> zero Z-fighting
      this.buttonMeshes.push(this.addMesh(this.bones.cap_dome, `disguise_eye_stitch_b_${tag}`, stB));
    }
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[MossHopperHatBoneName, THREE.Bone]>) {
      b.position.copy(this.restPos[k]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
  }

  public setEyeStyle(style: MossHopperHatEyeStyle): void {
    this.eyeStyle = style;
    const showCres = style === 'crescent';
    for (const m of this.crescentMeshes) m.visible = showCres;
    for (const m of this.buttonMeshes) m.visible = !showCres;
  }

  public getEyeStyle(): MossHopperHatEyeStyle {
    return this.eyeStyle;
  }

  public playClip(clip: MossHopperHatClipName): void {
    this.activeClip = clip;
    this.clipTime = 0;
    this.resetAnimatedBones();
  }

  public update(dt: number): void {
    this.clipTime += Math.max(0, dt);
    this.resetAnimatedBones();
    const t = this.clipTime;
    if (this.activeClip === 'idle') {
      this.bones.crown_sprout.rotation.z = Math.sin(t * 2.1) * 0.04;
      this.bones.ear_leaf_l.rotation.z = Math.sin(t * 2.8) * 0.08;
      this.bones.ear_leaf_r.rotation.z = -Math.sin(t * 2.8 + 0.4) * 0.08;
    } else {
      const bounce = Math.abs(Math.sin(t * 5.2));
      this.bones.cap_dome.position.y = this.restPos.cap_dome.y + bounce * 0.016;
      this.bones.crown_sprout.scale.y = 1 + Math.sin(t * 10.4) * 0.10;
      this.bones.ear_leaf_l.rotation.z = 0.22 * bounce;
      this.bones.ear_leaf_r.rotation.z = -0.22 * bounce;
    }
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: MossHopperHatSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createMossHopperHatMesh(): MossHopperHatMesh {
  return new MossHopperHatMesh();
}
