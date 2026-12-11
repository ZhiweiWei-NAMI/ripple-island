import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type CampAndBenchState = 'lit' | 'ember';
export type CampAndBenchClipName = 'lit' | 'ember' | 'ignite' | 'bank';

export type CampAndBenchBoneName =
  | 'root_ground'
  | 'bench_frame'
  | 'bench_cloth'
  | 'bench_token'
  | 'hearth_ring'
  | 'ember_bed'
  | 'fire_logs'
  | 'flame_outer'
  | 'flame_inner'
  | 'flame_spark';

export type CampAndBenchSocketName =
  | 'ground'
  | 'benchSeat'
  | 'paperPlaneAnchor'
  | 'fireCore'
  | 'emberCore'
  | 'promptAnchor';

export interface CylinderColliderProxy {
  id: string;
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface BoxColliderProxy {
  id: string;
  center: [number, number, number];
  halfExtents: [number, number, number];
  yawRad?: number;
  passableOverhead: boolean;
}

export interface NavigationMarkerProxy {
  id: string;
  kind: 'rest';
  at: [number, number];
  reach: number;
  label: string;
}

export interface WalkableCorridorProxy {
  id: string;
  passable: boolean;
  widthMeters: number;
  minClearanceY: number;
  centerlineXZ: Array<[number, number]>;
  polygonXZ: Array<[number, number]>;
}

export interface CampAndBenchStateConfig {
  flameScale: [number, number, number];
  flameOffsetY: number;
  logSettleY: number;
  emissiveHex: string;
  emissiveIntensity: number;
  glowMix: number;
  lightRadiusMeters: number;
  flickerAmp: number;
}

export interface CampAndBenchAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  slotCode: string;
  displayName: string;
  category: string;
  coordinateSystem: {
    up: string;
    forward: string;
    right: string;
    groundY: number;
    unit: string;
  };
  palette: Record<string, string>;
  proportions: {
    benchWidth: number;
    benchSeatHeight: number;
    benchBackTopY: number;
    benchCenterZ: number;
    hearthCenterX: number;
    hearthCenterZ: number;
    hearthRingRadius: number;
    litFlamePeakY: number;
    paperCutThickness: number;
  };
  bones: Array<{
    name: CampAndBenchBoneName;
    parent: CampAndBenchBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    CampAndBenchSocketName,
    {
      bone: CampAndBenchBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  states: Record<CampAndBenchState, CampAndBenchStateConfig>;
  clips: {
    lit: {
      durationSec: number;
      loop: boolean;
      flameSwayRad: number;
      flamePulseScale: number;
      sparkBobY: number;
      clothFlutterRad: number;
    };
    ember: {
      durationSec: number;
      loop: true;
      coalBreathScale: number;
      clothFlutterRad: number;
    };
    ignite: {
      durationSec: number;
      loop: false;
      flarePeakScale: number;
    };
    bank: {
      durationSec: number;
      loop: boolean;
    };
  };
  collisionProxy: {
    cylinders: CylinderColliderProxy[];
    boxes: BoxColliderProxy[];
  };
  navigationProxy: {
    agentRadiusMeters: number;
    obstaclePolygonsXZ: Array<Array<[number, number]>>;
    walkableCorridor: WalkableCorridorProxy;
    sitApproachXZ: [number, number];
    sitFacingYawRad: number;
    interactionMarker: NavigationMarkerProxy;
  };
}

export interface SurfaceFeedbackState {
  /** Game-controlled warm-orange telegraph rim intensity in [0, 1]. Default 0. */
  telegraph?: number;
  /** Game-controlled hit flash mix in [0, 1]. Default 0. */
  hitFlash?: number;
}

export interface PropBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
}

export interface ResolvedCollisionProxies {
  cylinders: CylinderColliderProxy[];
  boxes: BoxColliderProxy[];
}

export interface ResolvedNavigationProxy {
  state: CampAndBenchState;
  passable: boolean;
  footColliders: CylinderColliderProxy[];
  walkableCorridor: WalkableCorridorProxy;
  agentRadiusMeters: number;
  obstaclePolygonsXZ: Array<Array<[number, number]>>;
  sitApproachXZ: [number, number];
  sitSeatWorld: [number, number, number];
  sitFacingYawRad: number;
  interactionMarker: NavigationMarkerProxy;
  isPointBlocked: (x: number, z: number, agentRadius?: number) => boolean;
}

interface PropUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uGlowMix: { value: number };
  uFlicker: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
  uEmberTint: { value: THREE.Color };
}

interface TaggedPart {
  geom: THREE.BufferGeometry;
  materialIndex: 0 | 1 | 2;
}

const DEFAULT_SPEC = assetSpecJson as unknown as CampAndBenchAssetSpec;

function createPaperMaterial(
  uniforms: PropUniforms,
  opts: {
    flatShading: boolean;
    roughness: number;
    emissiveHex?: string;
    emissiveIntensity?: number;
    isGlowChannel?: boolean;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.04,
    emissive: opts.emissiveHex ? new THREE.Color(opts.emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0.0
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uGlowMix = uniforms.uGlowMix;
    shader.uniforms.uFlicker = uniforms.uFlicker;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;
    shader.uniforms.uEmberTint = uniforms.uEmberTint;

    shader.fragmentShader =
      `
      uniform float uTelegraph;
      uniform float uHitFlash;
      uniform float uGlowMix;
      uniform float uFlicker;
      uniform vec3 uTelegraphColor;
      uniform vec3 uHitFlashColor;
      uniform vec3 uEmberTint;
      ` + shader.fragmentShader;

    const glowBlock = opts.isGlowChannel
      ? `
      float gMix = clamp(uGlowMix, 0.0, 1.0);
      gl_FragColor.rgb = mix(uEmberTint, gl_FragColor.rgb, gMix);
      gl_FragColor.rgb *= (0.72 + 0.34 * gMix + uFlicker);
      `
      : '';

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      ${glowBlock}
      if (uTelegraph > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.0);
        gl_FragColor.rgb += uTelegraphColor * rim * clamp(uTelegraph, 0.0, 1.0) * 1.55;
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

function paintGeometry(
  geom: THREE.BufferGeometry,
  colorFn: (pos: THREE.Vector3, index: number) => THREE.Color
): THREE.BufferGeometry {
  const pos = geom.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const c = colorFn(v, i);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geom;
}

function ensureOutwardWinding(
  nonIndexedGeom: THREE.BufferGeometry,
  center: THREE.Vector3
): THREE.BufferGeometry {
  const pos = nonIndexedGeom.getAttribute('position') as THREE.BufferAttribute;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();
  const mid = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    cross.crossVectors(ab, ac);
    mid.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(center);
    if (cross.dot(mid) < 0) {
      pos.setXYZ(i + 1, c.x, c.y, c.z);
      pos.setXYZ(i + 2, b.x, b.y, b.z);
    }
  }
  pos.needsUpdate = true;
  nonIndexedGeom.computeVertexNormals();
  return nonIndexedGeom;
}

function pushNonDegenerateTri(
  out: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3
): void {
  const e1 = new THREE.Vector3().subVectors(b, a);
  const e2 = new THREE.Vector3().subVectors(c, a);
  if (e1.cross(e2).lengthSq() < 1e-11) return;
  out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
}

/**
 * Builds a convex 2D cardstock plate extruded across [-thickness/2, +thickness/2] along local Z:
 * - Front & back faces use `faceMaterialIndex` (0 for opaque paper, 2 for luminous flame/ember)
 * - Perimeter cut-edge thickness uses `materialIndex = 1` (#FAF6EE warm-white paper edge)
 */
function buildConvexCardPlate(
  outlineCCW: Array<[number, number]>,
  thickness: number,
  faceColorFn: (pos: THREE.Vector3) => THREE.Color,
  edgeColorHex: string,
  transform?: THREE.Matrix4,
  faceMaterialIndex: 0 | 2 = 0
): TaggedPart[] {
  const k = outlineCCW.length;
  const hz = thickness * 0.5;
  const frontPts = outlineCCW.map(([x, y]) => new THREE.Vector3(x, y, hz));
  const backPts = outlineCCW.map(([x, y]) => new THREE.Vector3(x, y, -hz));

  let cx = 0;
  let cy = 0;
  for (const [x, y] of outlineCCW) {
    cx += x;
    cy += y;
  }
  const center = new THREE.Vector3(cx / k, cy / k, 0);

  if (transform) {
    for (const p of frontPts) p.applyMatrix4(transform);
    for (const p of backPts) p.applyMatrix4(transform);
    center.applyMatrix4(transform);
  }

  const capPos: number[] = [];
  const edgePos: number[] = [];

  for (let i = 1; i < k - 1; i++) {
    pushNonDegenerateTri(capPos, frontPts[0], frontPts[i], frontPts[i + 1]);
    pushNonDegenerateTri(capPos, backPts[0], backPts[i + 1], backPts[i]);
  }

  for (let i = 0; i < k; i++) {
    const j = (i + 1) % k;
    pushNonDegenerateTri(edgePos, frontPts[i], backPts[i], backPts[j]);
    pushNonDegenerateTri(edgePos, frontPts[i], backPts[j], frontPts[j]);
  }

  const parts: TaggedPart[] = [];
  if (capPos.length > 0) {
    const capGeom = new THREE.BufferGeometry();
    capGeom.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
    ensureOutwardWinding(capGeom, center);
    paintGeometry(capGeom, (p) => faceColorFn(p));
    parts.push({ geom: capGeom, materialIndex: faceMaterialIndex });
  }
  if (edgePos.length > 0) {
    const edgeCol = new THREE.Color(edgeColorHex);
    const edgeGeom = new THREE.BufferGeometry();
    edgeGeom.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
    ensureOutwardWinding(edgeGeom, center);
    paintGeometry(edgeGeom, () => edgeCol);
    parts.push({ geom: edgeGeom, materialIndex: 1 });
  }
  return parts;
}

/**
 * Builds an N-sided upright frustum from y0 to y1 around (0, y, 0), optionally omitting
 * hidden caps (e.g. bottom cap resting on ground y=0) and optionally adding a #FAF6EE top cut-bevel lip.
 */
function buildTaperedPrismParts(opts: {
  sides: number;
  rxBottom: number;
  rzBottom: number;
  rxTop: number;
  rzTop: number;
  y0: number;
  y1: number;
  yawOffset?: number;
  includeBottomCap?: boolean;
  includeTopCap?: boolean;
  cutLipHeight?: number;
  edgeColorHex: string;
  faceMaterialIndex?: 0 | 2;
  sideColorFn: (pos: THREE.Vector3) => THREE.Color;
  topColorFn?: (pos: THREE.Vector3) => THREE.Color;
  transform?: THREE.Matrix4;
}): TaggedPart[] {
  const n = opts.sides;
  const yaw = opts.yawOffset ?? Math.PI / n;
  const lipH = opts.cutLipHeight ?? 0;
  const yMid = lipH > 0 ? opts.y1 - lipH : opts.y1;
  const tMid = opts.y1 > opts.y0 ? (yMid - opts.y0) / (opts.y1 - opts.y0) : 1;
  const rxMid = THREE.MathUtils.lerp(opts.rxBottom, opts.rxTop, tMid) + (lipH > 0 ? 0.008 : 0);
  const rzMid = THREE.MathUtils.lerp(opts.rzBottom, opts.rzTop, tMid) + (lipH > 0 ? 0.008 : 0);

  const ring = (rx: number, rz: number, y: number): THREE.Vector3[] =>
    Array.from({ length: n }, (_, i) => {
      const a = yaw + (i * Math.PI * 2) / n;
      const p = new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz);
      if (opts.transform) p.applyMatrix4(opts.transform);
      return p;
    });

  const bot = ring(opts.rxBottom, opts.rzBottom, opts.y0);
  const mid = ring(rxMid, rzMid, yMid);
  const top = ring(opts.rxTop, opts.rzTop, opts.y1);
  const center = new THREE.Vector3(0, (opts.y0 + opts.y1) * 0.5, 0);
  if (opts.transform) center.applyMatrix4(opts.transform);

  const sidePos: number[] = [];
  const topPos: number[] = [];
  const lipPos: number[] = [];

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pushNonDegenerateTri(sidePos, bot[i], mid[i], mid[j]);
    pushNonDegenerateTri(sidePos, bot[i], mid[j], bot[j]);
    if (lipH > 0) {
      pushNonDegenerateTri(lipPos, mid[i], top[i], top[j]);
      pushNonDegenerateTri(lipPos, mid[i], top[j], mid[j]);
    }
  }

  const capRing = lipH > 0 ? top : mid;
  if (opts.includeTopCap !== false) {
    for (let i = 1; i < n - 1; i++) {
      pushNonDegenerateTri(topPos, capRing[0], capRing[i + 1], capRing[i]);
    }
  }
  if (opts.includeBottomCap) {
    for (let i = 1; i < n - 1; i++) {
      pushNonDegenerateTri(sidePos, bot[0], bot[i], bot[i + 1]);
    }
  }

  const matIdx = opts.faceMaterialIndex ?? 0;
  const parts: TaggedPart[] = [];
  if (sidePos.length > 0) {
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
    ensureOutwardWinding(sg, center);
    paintGeometry(sg, (p) => opts.sideColorFn(p));
    parts.push({ geom: sg, materialIndex: matIdx });
  }
  if (topPos.length > 0) {
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    ensureOutwardWinding(tg, center);
    const fn = opts.topColorFn ?? opts.sideColorFn;
    paintGeometry(tg, (p) => fn(p));
    parts.push({ geom: tg, materialIndex: matIdx });
  }
  if (lipPos.length > 0) {
    const ec = new THREE.Color(opts.edgeColorHex);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lipPos, 3));
    ensureOutwardWinding(lg, center);
    paintGeometry(lg, () => ec);
    parts.push({ geom: lg, materialIndex: 1 });
  }
  return parts;
}

function rotateXZ(x: number, z: number, yawRad: number): [number, number] {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  return [x * c + z * s, -x * s + z * c];
}

function pointInPolygonXZ(px: number, pz: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export class CampAndBenchProp {
  public readonly spec: CampAndBenchAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<CampAndBenchBoneName, THREE.Bone>;
  public readonly sockets: Record<CampAndBenchSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly glowMaterial: THREE.MeshStandardMaterial;

  public skinnedMesh!: THREE.SkinnedMesh;
  public skeleton!: THREE.Skeleton;

  private readonly restBonePositions: Record<CampAndBenchBoneName, THREE.Vector3>;
  private readonly uniforms: PropUniforms;
  private readonly boneList: THREE.Bone[] = [];
  private readonly boneIndexMap = new Map<THREE.Bone, number>();
  private readonly skinBuckets: [
    { pos: number[]; norm: number[]; col: number[]; si: number[]; sw: number[] },
    { pos: number[]; norm: number[]; col: number[]; si: number[]; sw: number[] },
    { pos: number[]; norm: number[]; col: number[]; si: number[]; sw: number[] }
  ] = [
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] },
    { pos: [], norm: [], col: [], si: [], sw: [] }
  ];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private state: CampAndBenchState = 'lit';
  private transitionProgress = 1.0;
  private elapsedSec = 0;

  constructor(customSpec?: Partial<CampAndBenchAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) }
        } as CampAndBenchAssetSpec)
      : DEFAULT_SPEC;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uGlowMix: { value: 1.0 },
      uFlicker: { value: 0.0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim ?? '#FF8826') },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint ?? '#FFFDF7') },
      uEmberTint: { value: new THREE.Color(this.spec.palette.emberCoalRed ?? '#C9462C') }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.88
    });
    this.surfaceMaterial.name = `${this.spec.id}_paper_surface`;

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.92,
      emissiveHex: this.spec.palette.paperWhiteEdge ?? '#FAF6EE',
      emissiveIntensity: 0.22
    });
    this.cutEdgeMaterial.name = `${this.spec.id}_paper_cut_edge`;

    this.glowMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.56,
      emissiveHex: this.spec.states.lit.emissiveHex,
      emissiveIntensity: this.spec.states.lit.emissiveIntensity,
      isGlowChannel: true
    });
    this.glowMaterial.name = `${this.spec.id}_fire_glow`;

    const boneMap = {} as Record<CampAndBenchBoneName, THREE.Bone>;
    const restMap = {} as Record<CampAndBenchBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bone = new THREE.Bone();
      bone.name = bDef.name;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bDef.name] = bone.position.clone();
      this.boneIndexMap.set(bone, this.boneList.length);
      this.boneList.push(bone);
      boneMap[bDef.name] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<CampAndBenchSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as CampAndBenchSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.root.updateMatrixWorld(true);
    this.assembleParts();
    this.finalizeSkinnedMesh();
    this.setState('lit');
  }

  private attachBoneBatch(bone: THREE.Bone, parts: TaggedPart[]): void {
    const boneIdx = this.boneIndexMap.get(bone) ?? 0;
    const worldMat = bone.matrixWorld;
    const normalMat = new THREE.Matrix3().getNormalMatrix(worldMat);
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();

    for (const part of parts) {
      const g = part.geom.index ? part.geom.toNonIndexed() : part.geom;
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      const pos = g.getAttribute('position');
      const norm = g.getAttribute('normal');
      const col = g.getAttribute('color');
      const bucket = this.skinBuckets[part.materialIndex];

      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(worldMat);
        n.fromBufferAttribute(norm, i).applyMatrix3(normalMat).normalize();
        bucket.pos.push(v.x, v.y, v.z);
        bucket.norm.push(n.x, n.y, n.z);
        if (col) bucket.col.push(col.getX(i), col.getY(i), col.getZ(i));
        else bucket.col.push(1, 1, 1);
        bucket.si.push(boneIdx, 0, 0, 0);
        bucket.sw.push(1, 0, 0, 0);
      }

      if (g !== part.geom) g.dispose();
      part.geom.dispose();
    }
  }

  private finalizeSkinnedMesh(): void {
    const [b0, b1, b2] = this.skinBuckets;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([...b0.pos, ...b1.pos, ...b2.pos], 3)
    );
    geom.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute([...b0.norm, ...b1.norm, ...b2.norm], 3)
    );
    geom.setAttribute(
      'color',
      new THREE.Float32BufferAttribute([...b0.col, ...b1.col, ...b2.col], 3)
    );
    geom.setAttribute(
      'skinIndex',
      new THREE.Uint16BufferAttribute([...b0.si, ...b1.si, ...b2.si], 4)
    );
    geom.setAttribute(
      'skinWeight',
      new THREE.Float32BufferAttribute([...b0.sw, ...b1.sw, ...b2.sw], 4)
    );

    const c0 = b0.pos.length / 3;
    const c1 = b1.pos.length / 3;
    const c2 = b2.pos.length / 3;
    geom.clearGroups();
    if (c0 > 0) geom.addGroup(0, c0, 0);
    if (c1 > 0) geom.addGroup(c0, c1, 1);
    if (c2 > 0) geom.addGroup(c0 + c1, c2, 2);

    for (const b of this.skinBuckets) {
      b.pos.length = b.norm.length = b.col.length = b.si.length = b.sw.length = 0;
    }

    geom.computeBoundingSphere();
    this.ownedGeometries.push(geom);

    this.skeleton = new THREE.Skeleton(this.boneList);
    const materials = [this.surfaceMaterial, this.cutEdgeMaterial, this.glowMaterial];
    this.skinnedMesh = new THREE.SkinnedMesh(geom, materials);
    this.skinnedMesh.name = `${this.spec.id}_skinned_mesh`;
    this.skinnedMesh.castShadow = true;
    this.skinnedMesh.receiveShadow = true;
    this.skinnedMesh.frustumCulled = false;
    this.root.add(this.skinnedMesh);
    this.root.updateMatrixWorld(true);
    this.skinnedMesh.bind(this.skeleton, new THREE.Matrix4());
  }

  private assembleParts(): void {
    const p = this.spec.palette;
    const edgeHex = p.paperWhiteEdge;
    const cTimberLight = new THREE.Color(p.timberLight);
    const cTimberMid = new THREE.Color(p.timberMid);
    const cTimberDeep = new THREE.Color(p.timberDeep);
    const cLogDark = new THREE.Color(p.charredLogDark);
    const cLogWarm = new THREE.Color(p.charredLogWarm);
    const cStoneLight = new THREE.Color(p.stoneLight);
    const cStoneMid = new THREE.Color(p.stoneMid);
    const cStoneDeep = new THREE.Color(p.stoneDeep);
    const cAsh = new THREE.Color(p.ashBed);
    const cCloth = new THREE.Color(p.clothBrickRed);
    const cClothShade = new THREE.Color(p.clothBrickShade);
    const cToken = new THREE.Color(p.paperTokenCream);
    const cCoalRed = new THREE.Color(p.emberCoalRed);
    const cCoalBright = new THREE.Color(p.emberCoalBright);
    const cFlameOrange = new THREE.Color(p.flameOuterOrange);
    const cFlameGold = new THREE.Color(p.flameMidGold);
    const cFlameCream = new THREE.Color(p.flameCoreCream);

    // 1. Papercraft Rest Bench (`bench_frame` bone)
    const benchParts: TaggedPart[] = [];
    for (const side of [-1, 1] as const) {
      const lx = side * 0.38;
      // Sled timber leg base (10 tris each = 20 tris)
      benchParts.push(
        ...buildTaperedPrismParts({
          sides: 4,
          rxBottom: 0.065,
          rzBottom: 0.16,
          rxTop: 0.058,
          rzTop: 0.15,
          y0: 0.0,
          y1: 0.312,
          yawOffset: Math.PI * 0.25,
          includeBottomCap: false,
          includeTopCap: true,
          edgeColorHex: edgeHex,
          sideColorFn: () => cTimberDeep,
          topColorFn: () => cTimberMid,
          transform: new THREE.Matrix4().makeTranslation(lx, 0, 0)
        })
      );

      // Rear backrest upright post (10 tris each = 20 tris)
      benchParts.push(
        ...buildTaperedPrismParts({
          sides: 4,
          rxBottom: 0.044,
          rzBottom: 0.038,
          rxTop: 0.038,
          rzTop: 0.034,
          y0: 0.31,
          y1: 0.625,
          yawOffset: Math.PI * 0.25,
          includeBottomCap: false,
          includeTopCap: true,
          edgeColorHex: edgeHex,
          sideColorFn: () => cTimberDeep,
          topColorFn: () => cTimberLight,
          transform: new THREE.Matrix4().makeTranslation(lx, 0, -0.135)
        })
      );
    }

    // Two layered cardstock seat planks with #FAF6EE warm-white perimeter cut edges (12 * 2 = 24 tris)
    const plankOutline: Array<[number, number]> = [
      [-0.53, -0.062],
      [0.53, -0.062],
      [0.53, 0.062],
      [-0.53, 0.062]
    ];
    for (const [pz, shade] of [
      [0.068, cTimberLight],
      [-0.066, cTimberMid]
    ] as const) {
      const mPlank = new THREE.Matrix4()
        .makeTranslation(0, 0.334, pz)
        .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
      benchParts.push(
        ...buildConvexCardPlate(plankOutline, 0.042, () => shade, edgeHex, mPlank, 0)
      );
    }

    // Chamfered 5-gon warm-teak backrest board with #FAF6EE cut edge (16 tris)
    const backOutline: Array<[number, number]> = [
      [-0.51, -0.075],
      [0.51, -0.075],
      [0.52, 0.052],
      [0.0, 0.088],
      [-0.52, 0.052]
    ];
    const mBack = new THREE.Matrix4()
      .makeTranslation(0, 0.53, -0.15)
      .multiply(new THREE.Matrix4().makeRotationX(-0.08));
    benchParts.push(
      ...buildConvexCardPlate(
        backOutline,
        0.034,
        (pos) => (pos.y > 0.53 ? cTimberLight : cTimberMid),
        edgeHex,
        mBack,
        0
      )
    );
    this.attachBoneBatch(this.bones.bench_frame, benchParts);

    // 2. Folded Brick-Red Rest Mat & Front Draped Flap (`bench_cloth` bone: 12 + 12 = 24 tris)
    const clothParts: TaggedPart[] = [];
    const seatMatOutline: Array<[number, number]> = [
      [-0.125, -0.072],
      [0.125, -0.072],
      [0.125, 0.072],
      [-0.125, 0.072]
    ];
    const mSeatCloth = new THREE.Matrix4()
      .makeTranslation(0, 0.008, 0.035)
      .multiply(new THREE.Matrix4().makeRotationX(-Math.PI * 0.5));
    clothParts.push(
      ...buildConvexCardPlate(seatMatOutline, 0.014, () => cCloth, edgeHex, mSeatCloth, 0)
    );

    const flapOutline: Array<[number, number]> = [
      [-0.115, -0.068],
      [0.115, -0.068],
      [0.122, 0.055],
      [-0.122, 0.055]
    ];
    const mFlap = new THREE.Matrix4()
      .makeTranslation(0, -0.048, 0.112)
      .multiply(new THREE.Matrix4().makeRotationX(0.14));
    clothParts.push(
      ...buildConvexCardPlate(flapOutline, 0.013, () => cClothShade, edgeHex, mFlap, 0)
    );
    this.attachBoneBatch(this.bones.bench_cloth, clothParts);

    // 3. Folded Origami Paper-Plane Rest Token (`bench_token` bone: 8 + 8 = 16 tris)
    const tokenParts: TaggedPart[] = [];
    const wingOutline: Array<[number, number]> = [
      [-0.048, -0.025],
      [0.062, 0.0],
      [-0.038, 0.036]
    ];
    for (const side of [-1, 1] as const) {
      const mWing = new THREE.Matrix4()
        .makeRotationY(0.38)
        .multiply(new THREE.Matrix4().makeTranslation(0, 0.018, side * 0.012))
        .multiply(new THREE.Matrix4().makeRotationX(side * 1.12));
      tokenParts.push(
        ...buildConvexCardPlate(wingOutline, 0.008, () => cToken, edgeHex, mWing, 0)
      );
    }
    this.attachBoneBatch(this.bones.bench_token, tokenParts);

    // 4. Five-Stone Chamfered Hearth Ring (`hearth_ring` bone: 5 * 18 = 90 tris)
    const stoneParts: TaggedPart[] = [];
    const stoneSpecs = [
      { ang: 0.18, r: 0.255, rx: 0.105, rz: 0.088, h: 0.135, shade: cStoneMid },
      { ang: 1.42, r: 0.25, rx: 0.112, rz: 0.086, h: 0.118, shade: cStoneDeep },
      { ang: 2.66, r: 0.26, rx: 0.102, rz: 0.092, h: 0.142, shade: cStoneMid },
      { ang: 3.92, r: 0.252, rx: 0.115, rz: 0.085, h: 0.125, shade: cStoneDeep },
      { ang: 5.18, r: 0.258, rx: 0.108, rz: 0.09, h: 0.132, shade: cStoneMid }
    ];
    for (const st of stoneSpecs) {
      const sx = Math.cos(st.ang) * st.r;
      const sz = Math.sin(st.ang) * st.r;
      const mStone = new THREE.Matrix4()
        .makeTranslation(sx, 0, sz)
        .multiply(new THREE.Matrix4().makeRotationY(-st.ang + 0.35));
      stoneParts.push(
        ...buildTaperedPrismParts({
          sides: 4,
          rxBottom: st.rx,
          rzBottom: st.rz,
          rxTop: st.rx * 0.78,
          rzTop: st.rz * 0.78,
          y0: 0.0,
          y1: st.h,
          yawOffset: Math.PI * 0.25,
          includeBottomCap: false,
          includeTopCap: true,
          cutLipHeight: 0.02,
          edgeColorHex: edgeHex,
          sideColorFn: () => st.shade,
          topColorFn: () => cStoneLight,
          transform: mStone
        })
      );
    }
    this.attachBoneBatch(this.bones.hearth_ring, stoneParts);

    // 5. Charcoal Ash Disc & Glowing Ember Coal Bed (`ember_bed` bone: 13 + 13 = 26 tris)
    const emberParts: TaggedPart[] = [];
    emberParts.push(
      ...buildTaperedPrismParts({
        sides: 5,
        rxBottom: 0.205,
        rzBottom: 0.205,
        rxTop: 0.175,
        rzTop: 0.175,
        y0: 0.0,
        y1: 0.036,
        includeBottomCap: false,
        includeTopCap: true,
        edgeColorHex: edgeHex,
        faceMaterialIndex: 0,
        sideColorFn: () => cAsh,
        topColorFn: () => cAsh
      })
    );
    emberParts.push(
      ...buildTaperedPrismParts({
        sides: 5,
        rxBottom: 0.135,
        rzBottom: 0.135,
        rxTop: 0.068,
        rzTop: 0.068,
        y0: 0.028,
        y1: 0.088,
        yawOffset: 0.42,
        includeBottomCap: false,
        includeTopCap: true,
        edgeColorHex: edgeHex,
        faceMaterialIndex: 2,
        sideColorFn: () => cCoalRed,
        topColorFn: () => cCoalBright
      })
    );
    this.attachBoneBatch(this.bones.ember_bed, emberParts);

    // 6. Crossed Split Charred Firewood Logs (`fire_logs` bone: 2 * 12 = 24 tris)
    const logParts: TaggedPart[] = [];
    for (const [yaw, pitchZ, dy, shade] of [
      [0.52, Math.PI * 0.5 - 0.19, 0.024, cLogDark],
      [-0.68, -Math.PI * 0.5 + 0.21, 0.04, cLogWarm]
    ] as const) {
      const mLog = new THREE.Matrix4()
        .makeTranslation(0, dy, 0)
        .multiply(new THREE.Matrix4().makeRotationY(yaw))
        .multiply(new THREE.Matrix4().makeRotationZ(pitchZ));
      logParts.push(
        ...buildTaperedPrismParts({
          sides: 4,
          rxBottom: 0.033,
          rzBottom: 0.033,
          rxTop: 0.028,
          rzTop: 0.028,
          y0: -0.17,
          y1: 0.17,
          yawOffset: Math.PI * 0.25,
          includeBottomCap: true,
          includeTopCap: true,
          edgeColorHex: edgeHex,
          sideColorFn: () => shade,
          topColorFn: () => cTimberLight,
          transform: mLog
        })
      );
    }
    this.attachBoneBatch(this.bones.fire_logs, logParts);

    // 7. Articulated Origami Folded Paper Flames (`flame_outer`, `flame_inner`, `flame_spark`: 20 + 8 + 8 = 36 tris)
    const outerFlameParts: TaggedPart[] = [];
    const mainFlameOutline: Array<[number, number]> = [
      [0.0, 0.0],
      [0.105, 0.11],
      [-0.012, 0.38],
      [-0.098, 0.125]
    ];
    const sideFlameOutline: Array<[number, number]> = [
      [-0.065, 0.02],
      [0.088, 0.06],
      [0.035, 0.295]
    ];
    outerFlameParts.push(
      ...buildConvexCardPlate(
        mainFlameOutline,
        0.018,
        (pos) => (pos.y > 0.22 ? cFlameGold : cFlameOrange),
        edgeHex,
        new THREE.Matrix4().makeRotationY(0.24),
        2
      )
    );
    outerFlameParts.push(
      ...buildConvexCardPlate(
        sideFlameOutline,
        0.016,
        (pos) => (pos.y > 0.18 ? cFlameGold : cFlameOrange),
        edgeHex,
        new THREE.Matrix4().makeRotationY(-1.05),
        2
      )
    );
    this.attachBoneBatch(this.bones.flame_outer, outerFlameParts);

    const innerCoreOutline: Array<[number, number]> = [
      [-0.052, 0.01],
      [0.052, 0.015],
      [0.0, 0.235]
    ];
    this.attachBoneBatch(
      this.bones.flame_inner,
      buildConvexCardPlate(
        innerCoreOutline,
        0.014,
        (pos) => (pos.y > 0.12 ? cFlameCream : cFlameGold),
        edgeHex,
        new THREE.Matrix4().makeRotationY(-0.32),
        2
      )
    );

    const sparkOutline: Array<[number, number]> = [
      [-0.024, 0.0],
      [0.024, 0.012],
      [0.0, 0.072]
    ];
    this.attachBoneBatch(
      this.bones.flame_spark,
      buildConvexCardPlate(
        sparkOutline,
        0.011,
        () => cFlameCream,
        edgeHex,
        new THREE.Matrix4().makeRotationY(0.45),
        2
      )
    );
  }

  private resetPoseToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[CampAndBenchBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
  }

  private applyBlendedStatePose(litFactor: number, timeSec: number, breezeStrength: number): void {
    const k = THREE.MathUtils.clamp(litFactor, 0, 1.25);
    const k01 = THREE.MathUtils.clamp(litFactor, 0, 1);
    const w = THREE.MathUtils.clamp(breezeStrength, 0, 2.5);
    const litCfg = this.spec.states.lit;
    const embCfg = this.spec.states.ember;
    const litClip = this.spec.clips.lit;
    const embClip = this.spec.clips.ember;

    this.resetPoseToRest();

    // Logs settle gently downward in ember state while staying strictly above y = 0
    const settleY = THREE.MathUtils.lerp(embCfg.logSettleY, litCfg.logSettleY, k01);
    this.bones.fire_logs.position.y = this.restBonePositions.fire_logs.y + settleY;

    // Ember bed slow coal breathing
    const coalPulse =
      1 + Math.sin(timeSec * 2.1) * THREE.MathUtils.lerp(embClip.coalBreathScale, 0.028, k01);
    this.bones.ember_bed.scale.set(coalPulse, 1, coalPulse);

    // Origami flames fold down into the hearth when banked (`ember`) and dance upright when `lit`
    const sx = THREE.MathUtils.lerp(embCfg.flameScale[0], litCfg.flameScale[0], k);
    const sy = THREE.MathUtils.lerp(embCfg.flameScale[1], litCfg.flameScale[1], k);
    const sz = THREE.MathUtils.lerp(embCfg.flameScale[2], litCfg.flameScale[2], k);
    const pulse = 1 + Math.sin(timeSec * 6.4) * litClip.flamePulseScale * k01;

    this.bones.flame_outer.position.y =
      this.restBonePositions.flame_outer.y +
      THREE.MathUtils.lerp(embCfg.flameOffsetY, litCfg.flameOffsetY, k01);
    this.bones.flame_outer.scale.set(sx, sy * pulse, sz);
    this.bones.flame_outer.rotation.z =
      Math.sin(timeSec * 4.2) * litClip.flameSwayRad * k01 * (0.65 + 0.35 * w);
    this.bones.flame_outer.rotation.x =
      Math.cos(timeSec * 3.5 + 0.7) * litClip.flameSwayRad * 0.72 * k01;

    this.bones.flame_inner.rotation.z = -Math.sin(timeSec * 5.8 + 0.5) * 0.11 * k01;
    this.bones.flame_inner.scale.y = 1 + Math.cos(timeSec * 8.2) * 0.09 * k01;

    this.bones.flame_spark.position.y =
      this.restBonePositions.flame_spark.y +
      (Math.sin(timeSec * 5.1) * 0.5 + 0.5) * litClip.sparkBobY * k01;
    this.bones.flame_spark.rotation.y = timeSec * 1.6 * k01;

    // Bench draped cloth & folded paper plane gently respond to breeze + warm updraft
    const flutterAmp =
      THREE.MathUtils.lerp(embClip.clothFlutterRad, litClip.clothFlutterRad, k01) * w;
    this.bones.bench_cloth.rotation.x = Math.sin(timeSec * 2.4) * flutterAmp;
    this.bones.bench_token.rotation.z = Math.sin(timeSec * 2.0 + 1.1) * 0.032 * w;

    // Emissive material & shader glow transition
    const cEmb = new THREE.Color(embCfg.emissiveHex);
    const cLit = new THREE.Color(litCfg.emissiveHex);
    this.glowMaterial.color.set('#B5422C').lerp(new THREE.Color('#FFFFFF'), k01);
    this.glowMaterial.emissive.copy(cEmb).lerp(cLit, k01);
    const baseInt = THREE.MathUtils.lerp(embCfg.emissiveIntensity, litCfg.emissiveIntensity, k01);
    const flickAmp = THREE.MathUtils.lerp(embCfg.flickerAmp, litCfg.flickerAmp, k01);
    const flickWave = Math.sin(timeSec * 7.8) * 0.6 + Math.cos(timeSec * 13.1) * 0.4;
    this.glowMaterial.emissiveIntensity = Math.max(0.08, baseInt + flickWave * flickAmp);
    this.uniforms.uGlowMix.value = k01;
    this.uniforms.uFlicker.value = flickWave * flickAmp * 0.45;

    this.root.updateMatrixWorld(true);
  }

  public setState(state: CampAndBenchState): void {
    this.state = state;
    this.transitionProgress = state === 'lit' ? 1.0 : 0.0;
    this.applyBlendedStatePose(this.transitionProgress, this.elapsedSec, 1.0);
  }

  public getState(): CampAndBenchState {
    return this.state;
  }

  public setTransitionProgress(progress: number): void {
    const clamped = THREE.MathUtils.clamp(progress, 0, 1);
    this.transitionProgress = clamped;
    this.state = clamped >= 0.5 ? 'lit' : 'ember';
    this.applyBlendedStatePose(clamped, this.elapsedSec, 1.0);
  }

  public getTransitionProgress(): number {
    return this.transitionProgress;
  }

  public sampleAnimation(timeSec: number): void {
    this.elapsedSec = timeSec;
    this.applyBlendedStatePose(this.transitionProgress, timeSec, 1.0);
  }

  public sampleState(timeSec: number, breezeStrength = 1.0): void {
    this.elapsedSec = timeSec;
    this.applyBlendedStatePose(this.transitionProgress, timeSec, breezeStrength);
  }

  public sampleClip(clipName: CampAndBenchClipName, timeSec: number, breezeStrength = 1.0): void {
    this.elapsedSec = timeSec;
    if (clipName === 'lit') {
      this.state = 'lit';
      this.transitionProgress = 1.0;
      this.applyBlendedStatePose(1.0, timeSec, breezeStrength);
      return;
    }
    if (clipName === 'ember') {
      this.state = 'ember';
      this.transitionProgress = 0.0;
      this.applyBlendedStatePose(0.0, timeSec, breezeStrength);
      return;
    }
    if (clipName === 'ignite') {
      const dur = Math.max(0.05, this.spec.clips.ignite.durationSec);
      const u = THREE.MathUtils.clamp(timeSec / dur, 0, 1);
      const flare =
        u < 0.68
          ? THREE.MathUtils.smoothstep(u / 0.68, 0, 1) * this.spec.clips.ignite.flarePeakScale
          : THREE.MathUtils.lerp(this.spec.clips.ignite.flarePeakScale, 1.0, (u - 0.68) / 0.32);
      this.transitionProgress = u;
      this.state = u >= 0.5 ? 'lit' : 'ember';
      this.applyBlendedStatePose(flare, timeSec, breezeStrength);
      return;
    }
    const dur = Math.max(0.05, this.spec.clips.bank.durationSec);
    const u = THREE.MathUtils.clamp(timeSec / dur, 0, 1);
    const factor = 1 - THREE.MathUtils.smoothstep(u, 0, 1);
    this.transitionProgress = factor;
    this.state = u >= 0.5 ? 'ember' : 'lit';
    this.applyBlendedStatePose(factor, timeSec, breezeStrength);
  }

  public update(dtSec: number, breezeStrength = 1.0): void {
    this.elapsedSec += Math.max(0, dtSec);
    this.sampleState(this.elapsedSec, breezeStrength);
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(feedback.telegraph, 0, 1);
    }
    if (feedback.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(feedback.hitFlash, 0, 1);
    }
  }

  public setTelegraph(weight: number): void {
    this.setSurfaceFeedback({ telegraph: weight });
  }

  public setHitFlash(weight: number): void {
    this.setSurfaceFeedback({ hitFlash: weight });
  }

  public getSocketWorldPosition(
    socket: CampAndBenchSocketName,
    target = new THREE.Vector3()
  ): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getLightSample(): {
    state: CampAndBenchState;
    position: THREE.Vector3;
    colorHex: string;
    intensity: number;
    radiusMeters: number;
  } {
    const cfg = this.spec.states[this.state];
    const sock: CampAndBenchSocketName = this.state === 'lit' ? 'fireCore' : 'emberCore';
    return {
      state: this.state,
      position: this.getSocketWorldPosition(sock),
      colorHex: cfg.emissiveHex,
      intensity: this.glowMaterial.emissiveIntensity,
      radiusMeters: cfg.lightRadiusMeters
    };
  }

  public getCollisionProxies(
    worldOrigin: { x: number; y?: number; z: number } = { x: 0, y: 0, z: 0 },
    worldYawRad = 0
  ): ResolvedCollisionProxies {
    const oy = worldOrigin.y ?? 0;
    const cylinders = this.spec.collisionProxy.cylinders.map((c) => {
      const [rx, rz] = rotateXZ(c.x, c.z, worldYawRad);
      return {
        id: c.id,
        x: Number((worldOrigin.x + rx).toFixed(4)),
        z: Number((worldOrigin.z + rz).toFixed(4)),
        r: c.r,
        h: c.h
      };
    });

    const boxes = this.spec.collisionProxy.boxes.map((b) => {
      const [rx, rz] = rotateXZ(b.center[0], b.center[2], worldYawRad);
      return {
        id: b.id,
        center: [
          Number((worldOrigin.x + rx).toFixed(4)),
          Number((oy + b.center[1]).toFixed(4)),
          Number((worldOrigin.z + rz).toFixed(4))
        ] as [number, number, number],
        halfExtents: [...b.halfExtents] as [number, number, number],
        yawRad: worldYawRad,
        passableOverhead: b.passableOverhead
      };
    });

    return { cylinders, boxes };
  }

  public getNavigationProxy(
    worldOrigin = { x: 0, z: 0 },
    worldYawRad = 0
  ): ResolvedNavigationProxy {
    const nav = this.spec.navigationProxy;
    const cols = this.getCollisionProxies(worldOrigin, worldYawRad).cylinders;

    const obstaclePolygonsXZ = nav.obstaclePolygonsXZ.map((poly) =>
      poly.map(([px, pz]): [number, number] => {
        const [rx, rz] = rotateXZ(px, pz, worldYawRad);
        return [
          Number((worldOrigin.x + rx).toFixed(4)),
          Number((worldOrigin.z + rz).toFixed(4))
        ];
      })
    );

    const walkableCorridor: WalkableCorridorProxy = {
      ...nav.walkableCorridor,
      centerlineXZ: nav.walkableCorridor.centerlineXZ.map(([px, pz]): [number, number] => {
        const [rx, rz] = rotateXZ(px, pz, worldYawRad);
        return [
          Number((worldOrigin.x + rx).toFixed(4)),
          Number((worldOrigin.z + rz).toFixed(4))
        ];
      }),
      polygonXZ: nav.walkableCorridor.polygonXZ.map(([px, pz]): [number, number] => {
        const [rx, rz] = rotateXZ(px, pz, worldYawRad);
        return [
          Number((worldOrigin.x + rx).toFixed(4)),
          Number((worldOrigin.z + rz).toFixed(4))
        ];
      })
    };

    const [ax, az] = rotateXZ(nav.sitApproachXZ[0], nav.sitApproachXZ[1], worldYawRad);
    const [mx, mz] = rotateXZ(nav.interactionMarker.at[0], nav.interactionMarker.at[1], worldYawRad);
    const seatLocal = this.spec.sockets.benchSeat.offset;
    const frameLocal = this.spec.bones.find((b) => b.name === 'bench_frame')!.position;
    const [sx, sz] = rotateXZ(
      frameLocal[0] + seatLocal[0],
      frameLocal[2] + seatLocal[2],
      worldYawRad
    );

    return {
      state: this.state,
      passable: false,
      footColliders: cols,
      walkableCorridor,
      agentRadiusMeters: nav.agentRadiusMeters,
      obstaclePolygonsXZ,
      sitApproachXZ: [
        Number((worldOrigin.x + ax).toFixed(4)),
        Number((worldOrigin.z + az).toFixed(4))
      ],
      sitSeatWorld: [
        Number((worldOrigin.x + sx).toFixed(4)),
        Number((frameLocal[1] + seatLocal[1]).toFixed(4)),
        Number((worldOrigin.z + sz).toFixed(4))
      ],
      sitFacingYawRad: worldYawRad + nav.sitFacingYawRad,
      interactionMarker: {
        ...nav.interactionMarker,
        at: [
          Number((worldOrigin.x + mx).toFixed(4)),
          Number((worldOrigin.z + mz).toFixed(4))
        ]
      },
      isPointBlocked: (x: number, z: number, agentRadius = nav.agentRadiusMeters): boolean => {
        if (cols.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + Math.max(0, agentRadius))) {
          return true;
        }
        return obstaclePolygonsXZ.some((poly) => pointInPolygonXZ(x, z, poly));
      }
    };
  }

  public getBudgetStats(): PropBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    const matSet = new Set<THREE.Material>();

    this.root.traverse((obj: THREE.Object3D) => {
      if ((obj as THREE.Bone).isBone) bones += 1;
      if ((obj as THREE.Mesh).isMesh) {
        meshes += 1;
        const mesh = obj as THREE.Mesh;
        const geom = mesh.geometry;
        triangles += geom.index ? geom.index.count / 3 : geom.getAttribute('position').count / 3;
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => matSet.add(m));
        else if (mesh.material) matSet.add(mesh.material);
      }
    });

    return {
      triangles: Math.round(triangles),
      bones,
      materials: matSet.size,
      meshes
    };
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) g.dispose();
    this.skeleton?.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
    this.glowMaterial.dispose();
  }
}

export function createCampAndBenchProp(
  customSpec?: Partial<CampAndBenchAssetSpec>
): CampAndBenchProp {
  return new CampAndBenchProp(customSpec);
}
