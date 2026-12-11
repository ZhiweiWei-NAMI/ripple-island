import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FlattenedRedPinwheelBoneName = 'root_grip' | 'stick_shaft' | 'pinwheel_hub' | 'bent_blade';
export type FlattenedRedPinwheelSocketName = 'grip' | 'hubCenter' | 'bladeTip';
export type FlattenedRedPinwheelClipName = 'idle' | 'jammed_spin';
export type FlattenedRedPinwheelAssetSpec = typeof assetSpecJson;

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


function buildPinwheelBlade(angleRad: number, crushed: 'major' | 'minor' | 'none', creaseAmt: number): Array<{ name: string; geom: THREE.BufferGeometry; cut: boolean }> {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const rot = (x: number, y: number, z: number): Vec3 => [x * c - y * s, x * s + y * c, z];
  const bend = crushed === 'major' ? 0.022 + 0.022 * creaseAmt : crushed === 'minor' ? 0.012 + 0.012 * creaseAmt : 0.0;
  const droop = crushed === 'major' ? -0.018 * creaseAmt : crushed === 'minor' ? -0.009 * creaseAmt : 0.0;

  const wing2d: Array<[number, number]> = [
    [0.016, -0.006],
    [0.066, -0.015],
    [0.106, 0.022 + droop],
    [0.072, 0.062 + droop],
  ];
  const mcWing = new ManifoldCollector();
  const zB = -0.0024 - bend * 0.35;
  const zF = 0.0024 - bend * 0.35;
  const rB: Vec3[] = wing2d.map(([x, y], idx) => rot(x, y, idx >= 2 && idx <= 3 ? zB - bend : -0.0024));
  const rF: Vec3[] = wing2d.map(([x, y], idx) => rot(x, y, idx >= 2 && idx <= 3 ? zF - bend : 0.0024));
  const ctrB = rot(0.052, 0.018, -0.0024 - bend * 0.45);
  const ctrF = rot(0.052, 0.018, 0.0024 - bend * 0.45);
  const outerHex = crushed === 'none' ? '#C95B48' : '#B84A38';
  for (let i = 0; i < wing2d.length; i++) {
    const ni = (i + 1) % wing2d.length;
    mcWing.tri(ctrB, rB[ni], rB[i], '#9E3B2B');
    mcWing.quad(rB[i], rB[ni], rF[ni], rF[i], '#A34232', outerHex);
    mcWing.tri(ctrF, rF[i], rF[ni], i >= 2 ? '#9E3B2B' : outerHex);
  }

  // Curled coral inner pocket
  const curlPath: Vec3[] = [
    rot(0.018, 0.004, 0.003),
    rot(0.045, 0.022, crushed === 'none' ? 0.016 : 0.007 * (1 - 0.45 * creaseAmt)),
    rot(0.074, 0.048 + droop * 0.6, crushed === 'none' ? 0.010 : 0.004 - bend * 0.5),
  ];
  const curlGeom = buildSweptPrism(
    curlPath,
    [[0.012, 0.0022], [0.018, 0.0026], [0.010, 0.0018]],
    [0, 0, 1],
    '#DF7A63',
    '#E9937D',
    4
  );

  // Continuous #FAF6EE paper cut edge starting right from hub collar [0.018, -0.0066] to blade tip
  const edgePath: Vec3[] = [
    rot(0.018, -0.0066, 0.0005),
    rot(0.108, 0.0185 + droop, -bend),
  ];
  const edgeGeom = buildSweptPrism(
    edgePath,
    [[0.0023, 0.0019], [0.0018, 0.0016]],
    [0, 0, 1],
    '#FAF6EE',
    '#FAF6EE',
    4
  );

  const tag = crushed === 'major' ? 'bent' : crushed === 'minor' ? 'squashed' : `intact_${Math.round((angleRad * 180) / Math.PI)}`;
  return [
    { name: `blade_wing_${tag}`, geom: mcWing.build(), cut: false },
    { name: `blade_curl_${tag}`, geom: curlGeom, cut: false },
    { name: `blade_cut_edge_${tag}`, geom: edgeGeom, cut: true },
  ];
}

export class FlattenedRedPinwheelMesh {
  public readonly root = new THREE.Group();
  public readonly spec: FlattenedRedPinwheelAssetSpec = assetSpecJson;
  public readonly bones: Record<FlattenedRedPinwheelBoneName, THREE.Bone>;
  public readonly sockets: Record<FlattenedRedPinwheelSocketName, THREE.Object3D>;
  private readonly restPos: Record<FlattenedRedPinwheelBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private squashedPivot = new THREE.Group();
  private activeClip: FlattenedRedPinwheelClipName = 'idle';
  private clipTime = 0;
  private flattenCrease = 0.65;

  public constructor() {
    this.root.name = 'flattened-red-pinwheel';
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) },
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 'ripple-a045-surface-v2', { roughness: 0.88 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 'ripple-a045-cutedge-v2', { roughness: 0.94 });

    const bRoot = new THREE.Bone(); bRoot.name = 'root_grip'; bRoot.position.set(0, 0, 0);
    const bStick = new THREE.Bone(); bStick.name = 'stick_shaft'; bStick.position.set(0, 0.02, 0);
    const bHub = new THREE.Bone(); bHub.name = 'pinwheel_hub'; bHub.position.set(0, 0.132, 0.0162);
    const bBent = new THREE.Bone(); bBent.name = 'bent_blade'; bBent.position.set(0.012, 0.012, 0.004);
    bRoot.add(bStick);
    bStick.add(bHub);
    bHub.add(bBent);
    this.root.add(bRoot);

    this.bones = { root_grip: bRoot, stick_shaft: bStick, pinwheel_hub: bHub, bent_blade: bBent };
    this.restPos = {
      root_grip: bRoot.position.clone(),
      stick_shaft: bStick.position.clone(),
      pinwheel_hub: bHub.position.clone(),
      bent_blade: bBent.position.clone(),
    };

    this.sockets = {
      grip: new THREE.Object3D(),
      hubCenter: new THREE.Object3D(),
      bladeTip: new THREE.Object3D(),
    };
    this.sockets.grip.name = 'socket_grip'; this.sockets.grip.position.set(0, 0.03, 0); bRoot.add(this.sockets.grip);
    this.sockets.hubCenter.name = 'socket_hubCenter'; this.sockets.hubCenter.position.set(0, 0, 0.01); bHub.add(this.sockets.hubCenter);
    this.sockets.bladeTip.name = 'socket_bladeTip'; this.sockets.bladeTip.position.set(0.088, 0.056, -0.012); bBent.add(this.sockets.bladeTip);

    this.buildMeshes();
    this.setFlattenCrease(this.flattenCrease);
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
    // Wooden stick body (z in [-0.0039, +0.0039], yTop = 0.134 so >= 2.84mm clear of hub_rear_washer at z=0.0068..0.0122)
    const stick2d: Array<[number, number]> = [
      [-0.0075, -0.016], [0.0075, -0.016], [0.0068, 0.128],
      [0.0, 0.134], [-0.0068, 0.128],
    ];
    this.addMesh(this.bones.stick_shaft, 'wood_stick_body', buildStarExtrusion(stick2d, -0.0039, 0.0039, '#C89B64', '#A87C48', '#B68952', [0, 0.06]));
    const stickEdge2d: Array<[number, number]> = stick2d.map(([x, y]) => [x * 1.13, y]);
    this.addMesh(this.bones.stick_shaft, 'wood_stick_paper_edge', buildStarExtrusion(stickEdge2d, -0.0019, 0.0019, '#FAF6EE', '#FAF6EE', '#FAF6EE', [0, 0.06]), true);

    // Hub rear washer, front paper collar, and honey-gold wooden pin button
    const oct = (r: number): Array<[number, number]> =>
      Array.from({ length: 5 }, (_, i) => [Math.cos((i / 5) * Math.PI * 2) * r, Math.sin((i / 5) * Math.PI * 2) * r]);
    this.addMesh(this.bones.pinwheel_hub, 'hub_rear_washer', buildStarExtrusion(oct(0.018), -0.0094, -0.004, '#A87C48', '#8C6234', '#B68952'));
    this.addMesh(this.bones.pinwheel_hub, 'hub_paper_collar', buildStarExtrusion(oct(0.019), -0.0036, -0.001, '#FAF6EE', '#EDE4D3', '#FAF6EE'), true);
    this.addMesh(this.bones.pinwheel_hub, 'hub_gold_pin_cap', buildStarExtrusion(oct(0.0145), 0.0045, 0.0125, '#E8BD62', '#C79338', '#D7A64B'));

    this.squashedPivot.name = 'squashed_pinwheel_blade_pivot';
    this.bones.pinwheel_hub.add(this.squashedPivot);

    // 4 blades: upper-right on bent_blade, lower-left on squashedPivot, upper-left & lower-right on pinwheel_hub
    for (const part of buildPinwheelBlade(0.22, 'major', 0.7)) {
      part.geom.translate(-0.012, -0.012, -0.004);
      this.addMesh(this.bones.bent_blade, part.name, part.geom, part.cut);
    }
    for (const part of buildPinwheelBlade(Math.PI + 0.28, 'minor', 0.7)) {
      this.addMesh(this.squashedPivot, part.name, part.geom, part.cut);
    }
    for (const ang of [Math.PI * 0.5 + 0.18, Math.PI * 1.5 + 0.2]) {
      for (const part of buildPinwheelBlade(ang, 'none', 0)) {
        this.addMesh(this.bones.pinwheel_hub, part.name, part.geom, part.cut);
      }
    }
  }

  private resetAnimatedBones(): void {
    for (const [k, b] of Object.entries(this.bones) as Array<[FlattenedRedPinwheelBoneName, THREE.Bone]>) {
      b.position.copy(this.restPos[k]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
    this.applyCreasePose();
  }

  private applyCreasePose(): void {
    const c = this.flattenCrease;
    this.bones.bent_blade.rotation.set(-0.22 * c, 0.18 * c, -0.16 * c);
    this.bones.bent_blade.scale.set(1 + 0.04 * c, 1 - 0.08 * c, 1 - 0.22 * c);
    this.squashedPivot.rotation.set(0.14 * c, -0.12 * c, 0.09 * c);
    this.squashedPivot.scale.set(1, 1 - 0.05 * c, 1 - 0.16 * c);
  }

  public setFlattenCrease(amount: number): void {
    this.flattenCrease = THREE.MathUtils.clamp(amount, 0, 1);
    this.applyCreasePose();
  }

  public getFlattenCrease(): number {
    return this.flattenCrease;
  }

  public playClip(clip: FlattenedRedPinwheelClipName): void {
    this.activeClip = clip;
    this.clipTime = 0;
    this.resetAnimatedBones();
  }

  public update(dt: number): void {
    this.clipTime += Math.max(0, dt);
    this.resetAnimatedBones();
    const t = this.clipTime;
    if (this.activeClip === 'idle') {
      this.bones.stick_shaft.rotation.z = Math.sin(t * 1.8) * 0.025;
      this.bones.pinwheel_hub.rotation.z = Math.sin(t * 2.3) * 0.06;
      this.bones.bent_blade.rotation.x += Math.sin(t * 3.6) * 0.035;
    } else {
      const cyc = (t * 0.85) % 1;
      let spin = 0;
      if (cyc < 0.42) spin = (cyc / 0.42) * 1.05;
      else if (cyc < 0.68) spin = 1.05 + Math.sin(((cyc - 0.42) / 0.26) * Math.PI * 5) * 0.09;
      else {
        const u = (cyc - 0.68) / 0.32;
        spin = 1.05 * (1 - u) * Math.cos(u * Math.PI * 1.4);
      }
      this.bones.pinwheel_hub.rotation.z = -spin;
      this.bones.bent_blade.rotation.y += Math.sin(cyc * Math.PI * 6) * 0.08;
    }
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public getSocketWorldPosition(socket: FlattenedRedPinwheelSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createFlattenedRedPinwheelMesh(): FlattenedRedPinwheelMesh {
  return new FlattenedRedPinwheelMesh();
}
