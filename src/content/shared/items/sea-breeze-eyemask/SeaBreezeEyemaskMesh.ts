import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type SeaBreezeEyemaskBoneName = 'root_head_mount' | 'mask_pad' | 'strap_band' | 'top_bow';
export type SeaBreezeEyemaskSocketName = 'headMount' | 'noseBridge' | 'bowTop';
export type SeaBreezeEyemaskClipName = 'idle' | 'breeze_flutter';
export type SeaBreezeEyemaskWearMode = 'covering_eyes' | 'pushed_up_forehead';
export type SeaBreezeEyemaskAssetSpec = typeof assetSpecJson;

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


function buildCurvedMaskPad(scaleXY: number, zBack: number, zFront: number, frontHex: string, backHex: string, sideHex: string): THREE.BufferGeometry {
  const n = 16;
  const ringB: Vec3[] = [];
  const ringF: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const pinch = 1 - 0.34 * Math.pow(Math.max(0, 1 - Math.abs(ca) * 1.45), 2) * (sa < 0 ? 1.25 : 0.72);
    const x = ca * 0.111 * scaleXY;
    const y = sa * 0.046 * pinch * scaleXY;
    const archZ = -0.022 * ca * ca;
    ringB.push([x, y, zBack + archZ]);
    ringF.push([x, y, zFront + archZ]);
  }
  return buildClosedLoft([ringB, ringF], [sideHex, frontHex], [0, 0.004, zBack - 0.004], [0, 0.004, zFront + 0.003], backHex, frontHex);
}

export class SeaBreezeEyemaskMesh {
  public readonly root = new THREE.Group();
  public readonly spec: SeaBreezeEyemaskAssetSpec = assetSpecJson;
  public readonly bones: Record<SeaBreezeEyemaskBoneName, THREE.Bone>;
  public readonly sockets: Record<SeaBreezeEyemaskSocketName, THREE.Object3D>;
  private readonly restPos: Record<SeaBreezeEyemaskBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private activeClip: SeaBreezeEyemaskClipName = 'idle';
  private wearMode: SeaBreezeEyemaskWearMode = 'covering_eyes';
  private clipTime = 0;

  public constructor() {
    this.root.name = 'sea-breeze-eyemask';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-a046-surface-v2', { roughness: 0.87 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 'ripple-a046-cutedge-v2', { roughness: 0.93 });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_head_mount'; bRoot.position.set(0, 0, 0);
    const bMask = new THREE.Bone(); bMask.name = 'mask_pad'; bMask.position.set(0, 0, 0.098);
    // strap_band parented directly to root_head_mount so back strap & top bow stay anchored on pushed_up_forehead
    const bStrap = new THREE.Bone(); bStrap.name = 'strap_band'; bStrap.position.set(0, 0.015, 0);
    const bBow = new THREE.Bone(); bBow.name = 'top_bow'; bBow.position.set(0, 0.088, 0.012);
    bRoot.add(bMask);
    bRoot.add(bStrap);
    bStrap.add(bBow);
    this.root.add(bRoot);

    this.bones = { root_head_mount: bRoot, mask_pad: bMask, strap_band: bStrap, top_bow: bBow };
    this.restPos = {
      root_head_mount: bRoot.position.clone(),
      mask_pad: bMask.position.clone(),
      strap_band: bStrap.position.clone(),
      top_bow: bBow.position.clone(),
    };

    this.sockets = {
      headMount: new THREE.Object3D(),
      noseBridge: new THREE.Object3D(),
      bowTop: new THREE.Object3D(),
    };
    this.sockets.headMount.name = 'socket_headMount'; bRoot.add(this.sockets.headMount);
    this.sockets.noseBridge.name = 'socket_noseBridge'; this.sockets.noseBridge.position.set(0, -0.022, -0.008); bMask.add(this.sockets.noseBridge);
    this.sockets.bowTop.name = 'socket_bowTop'; this.sockets.bowTop.position.set(0, 0.018, 0); bBow.add(this.sockets.bowTop);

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
    // Quilted mask outer paper cut rim, indigo piping body, soft sea-mist front pad, and rear nose-bridge cushion
    this.addMesh(this.bones.mask_pad, 'eyemask_indigo_body', buildCurvedMaskPad(0.99, -0.0085, 0.0115, '#51729C', '#263B59', '#FAF6EE'));
    this.addMesh(
      this.bones.mask_pad,
      'eyemask_nose_cushion',
      buildSweptPrism([[-0.024, -0.024, -0.011], [0, -0.015, -0.014], [0.024, -0.024, -0.011]], [[0.006, 0.005], [0.008, 0.006], [0.006, 0.005]], [0, 1, 0], '#263B59', '#2D4464', 3)
    );

    // Closed-eye crescent + 3 drooping eyelashes per eye (matching 08a concept)
    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'L' : 'R';
      const cx = side * 0.052;
      const arc: Vec3[] = [
        [cx - 0.024, 0.002, 0.014],
        [cx, -0.008, 0.0155],
        [cx + 0.024, 0.002, 0.014],
      ];
      this.addMesh(this.bones.mask_pad, `sleep_eye_arc_${tag}`, buildSweptPrism(arc, [[0.0032, 0.0022], [0.0038, 0.0024], [0.0032, 0.0022]], [0, 0, 1], '#F5ECD8', '#F5ECD8', 3), true);
      const lashOffsets = [-0.015, 0.0, 0.015];
      lashOffsets.forEach((dx, idx) => {
        const x0 = cx + dx;
        const y0 = idx === 1 ? -0.008 : -0.004;
        const lash: Vec3[] = [
          [x0, y0, 0.0142],
          [x0 + dx * 0.28, y0 - 0.013, 0.0138],
        ];
        this.addMesh(this.bones.mask_pad, `sleep_eyelash_${tag}_${idx}`, buildSweptPrism(lash, [[0.0024, 0.0018], [0.0015, 0.0014]], [0, 0, 1], '#F5ECD8', '#F5ECD8', 3), true);
      });
    }

    // 9-station smooth elliptical circular-arc headband strap (max |x| <= 0.105m embedded cleanly into mask temples)
    const strapPts: Vec3[] = [];
    for (let i = 0; i < 7; i++) {
      const u = i / 6;
      const ang = -0.15 * Math.PI + u * 1.3 * Math.PI;
      const x = -Math.cos(ang) * 0.104;
      const y = Math.sin(ang) * 0.088;
      const z = 0.082 - Math.sin(u * Math.PI) * 0.145;
      strapPts.push([x, y, z]);
    }
    this.addMesh(
      this.bones.strap_band,
      'elastic_headband_strap',
      buildSweptPrism(strapPts, Array(7).fill([0.0072, 0.0032]), [0, 0, 1], '#3E5B82', '#3E5B82', 3)
    );

    // Top origami indigo bow: center knot + left/right sculpted ribbon wings + twin tails rooted inside knot
    this.addMesh(
      this.bones.top_bow,
      'bow_center_knot',
      buildStarExtrusion([[-0.011, -0.009], [0.011, -0.009], [0.012, 0.009], [-0.012, 0.009]], -0.008, 0.008, '#6386B3', '#2D4464', '#FAF6EE')
    );
    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'L' : 'R';
      const loopPts: Vec3[] = [
        [side * 0.006, 0.002, 0.0],
        [side * 0.036, 0.015, 0.004],
        [side * 0.038, -0.004, 0.001],
        [side * 0.006, -0.002, 0.0],
      ];
      this.addMesh(
        this.bones.top_bow,
        `bow_ribbon_loop_${tag}`,
        buildSweptPrism(loopPts, [[0.005, 0.003], [0.010, 0.004], [0.009, 0.0035], [0.005, 0.0025]], [0, 0, 1], '#51729C', '#3E5B82', 3)
      );
      const tailPts: Vec3[] = [
        [side * 0.005, -0.003, 0.0],
        [side * 0.028, -0.033, 0.007],
      ];
      this.addMesh(
        this.bones.top_bow,
        `bow_ribbon_tail_${tag}`,
        buildSweptPrism(tailPts, [[0.0052, 0.0022], [0.0062, 0.0020]], [0, 0, 1], '#3E5B82', '#FAF6EE', 3)
      );
    }
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[SeaBreezeEyemaskBoneName, THREE.Bone]>) {
      b.position.copy(this.restPos[k]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
    if (this.wearMode === 'pushed_up_forehead') {
      // Mask pad lifts onto forehead while strap_band & top_bow stay anchored to head crown
      this.bones.mask_pad.position.set(0, 0.056, 0.088);
      this.bones.mask_pad.rotation.x = -0.36;
    }
  }

  public setWearMode(mode: SeaBreezeEyemaskWearMode): void {
    this.wearMode = mode;
    this.resetAnimatedBones();
  }

  public getWearMode(): SeaBreezeEyemaskWearMode {
    return this.wearMode;
  }

  public playClip(clip: SeaBreezeEyemaskClipName): void {
    this.activeClip = clip;
    this.clipTime = 0;
    this.resetAnimatedBones();
  }

  public update(dt: number): void {
    this.clipTime += Math.max(0, dt);
    this.resetAnimatedBones();
    const t = this.clipTime;
    const amp = this.activeClip === 'breeze_flutter' ? 1.0 : 0.28;
    this.bones.top_bow.rotation.z = Math.sin(t * 5.2) * 0.11 * amp;
    this.bones.top_bow.rotation.x = Math.cos(t * 3.9) * 0.07 * amp;
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: SeaBreezeEyemaskSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createSeaBreezeEyemaskMesh(): SeaBreezeEyemaskMesh {
  return new SeaBreezeEyemaskMesh();
}
