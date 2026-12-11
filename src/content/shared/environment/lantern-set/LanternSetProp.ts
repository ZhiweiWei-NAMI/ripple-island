import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type LanternSetState = 'lit' | 'unlit' | 'breeze';
export type LanternLightingState = 'lit' | 'unlit';
export type LanternSetClipName = 'lit' | 'unlit' | 'breeze';

export type LanternSetBoneName =
  | 'root_ground'
  | 'post_tall'
  | 'lantern_tall_cord'
  | 'lantern_tall_body'
  | 'lantern_tall_tassel'
  | 'post_mid'
  | 'lantern_mid_body'
  | 'lantern_mid_tassel'
  | 'lantern_low_base'
  | 'lantern_low_body';

export type LanternSetSocketName =
  | 'ground'
  | 'tallLightCore'
  | 'midLightCore'
  | 'lowLightCore'
  | 'tasselTip'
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
  kind: 'sign';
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

export interface LanternSetStateConfig {
  litMix: number;
  emissiveHex: string;
  emissiveIntensity: number;
  breezeStrength: number;
  staticPhaseRad: number;
  lightRadiusMeters: number;
  flickerAmp: number;
}

export interface LanternSetAssetSpec {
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
    tallPostHeight: number;
    midPostHeight: number;
    lowLanternTopY: number;
    overheadPassableClearanceY: number;
    paperCutThickness: number;
  };
  bones: Array<{
    name: LanternSetBoneName;
    parent: LanternSetBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    LanternSetSocketName,
    {
      bone: LanternSetBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  states: Record<LanternSetState, LanternSetStateConfig>;
  clips: {
    lit: {
      durationSec: number;
      loop: boolean;
      tallSwingRad: number;
      midSwingRad: number;
      tasselWhipRad: number;
    };
    unlit: {
      durationSec: number;
      loop: boolean;
      tallSwingRad: number;
      midSwingRad: number;
      tasselWhipRad: number;
    };
    breeze: {
      durationSec: number;
      loop: boolean;
      tallSwingRad: number;
      midSwingRad: number;
      tasselWhipRad: number;
      postFlexRad: number;
      windAzimuthRad: number;
    };
  };
  collisionProxy: {
    cylinders: CylinderColliderProxy[];
    boxes: BoxColliderProxy[];
  };
  navigationProxy: {
    agentRadiusMeters: number;
    overheadPassableClearanceY: number;
    obstaclePolygonsXZ: Array<Array<[number, number]>>;
    walkableCorridor: WalkableCorridorProxy;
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
  state: LanternSetState;
  passable: boolean;
  footColliders: CylinderColliderProxy[];
  walkableCorridor: WalkableCorridorProxy;
  agentRadiusMeters: number;
  overheadPassableClearanceY: number;
  obstaclePolygonsXZ: Array<Array<[number, number]>>;
  interactionMarker: NavigationMarkerProxy;
  isPointBlocked: (x: number, z: number, agentRadius?: number) => boolean;
}

interface LanternUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uLitMix: { value: number };
  uFlicker: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
  uUnlitShadeColor: { value: THREE.Color };
}

interface TaggedPart {
  geom: THREE.BufferGeometry;
  materialIndex: 0 | 1 | 2;
}

const DEFAULT_SPEC = assetSpecJson as unknown as LanternSetAssetSpec;

function createPaperMaterial(
  uniforms: LanternUniforms,
  opts: {
    flatShading: boolean;
    roughness: number;
    emissiveHex?: string;
    emissiveIntensity?: number;
    isLanternShade?: boolean;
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
    shader.uniforms.uLitMix = uniforms.uLitMix;
    shader.uniforms.uFlicker = uniforms.uFlicker;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;
    shader.uniforms.uUnlitShadeColor = uniforms.uUnlitShadeColor;

    shader.fragmentShader =
      `
      uniform float uTelegraph;
      uniform float uHitFlash;
      uniform float uLitMix;
      uniform float uFlicker;
      uniform vec3 uTelegraphColor;
      uniform vec3 uHitFlashColor;
      uniform vec3 uUnlitShadeColor;
      ` + shader.fragmentShader;

    const shadeBlock = opts.isLanternShade
      ? `
      float litK = clamp(uLitMix, 0.0, 1.0);
      gl_FragColor.rgb = mix(uUnlitShadeColor * 0.78, gl_FragColor.rgb * (1.0 + uFlicker), litK);
      `
      : '';

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      ${shadeBlock}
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
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
    ensureOutwardWinding(cg, center);
    paintGeometry(cg, (p) => faceColorFn(p));
    parts.push({ geom: cg, materialIndex: faceMaterialIndex });
  }
  if (edgePos.length > 0) {
    const ec = new THREE.Color(edgeColorHex);
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
    ensureOutwardWinding(eg, center);
    paintGeometry(eg, () => ec);
    parts.push({ geom: eg, materialIndex: 1 });
  }
  return parts;
}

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
  const rxMid = THREE.MathUtils.lerp(opts.rxBottom, opts.rxTop, tMid) + (lipH > 0 ? 0.007 : 0);
  const rzMid = THREE.MathUtils.lerp(opts.rzBottom, opts.rzTop, tMid) + (lipH > 0 ? 0.007 : 0);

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

/**
 * Builds an N-sided pitched pagoda lantern roof cap with a crisp #FAF6EE eave cut-edge band
 * and zero degenerate apex triangles (1 clean triangle per roof slope + 1 quad per eave rim).
 */
function buildPagodaCapParts(opts: {
  sides: number;
  radiusEave: number;
  yEaveBottom: number;
  yEaveTop: number;
  yApex: number;
  yawOffset?: number;
  includeBottomClosure?: boolean;
  roofColorFn: (pos: THREE.Vector3) => THREE.Color;
  edgeColorHex: string;
}): TaggedPart[] {
  const n = opts.sides;
  const yaw = opts.yawOffset ?? Math.PI / n;
  const rBot = Array.from({ length: n }, (_, i) => {
    const a = yaw + (i * Math.PI * 2) / n;
    return new THREE.Vector3(
      Math.cos(a) * opts.radiusEave,
      opts.yEaveBottom,
      Math.sin(a) * opts.radiusEave
    );
  });
  const rTop = Array.from({ length: n }, (_, i) => {
    const a = yaw + (i * Math.PI * 2) / n;
    return new THREE.Vector3(
      Math.cos(a) * (opts.radiusEave * 0.96),
      opts.yEaveTop,
      Math.sin(a) * (opts.radiusEave * 0.96)
    );
  });
  const apex = new THREE.Vector3(0, opts.yApex, 0);
  const center = new THREE.Vector3(0, (opts.yEaveBottom + opts.yApex) * 0.45, 0);

  const roofPos: number[] = [];
  const eaveEdgePos: number[] = [];

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pushNonDegenerateTri(roofPos, rTop[i], apex, rTop[j]);
    pushNonDegenerateTri(eaveEdgePos, rBot[i], rTop[i], rTop[j]);
    pushNonDegenerateTri(eaveEdgePos, rBot[i], rTop[j], rBot[j]);
  }
  if (opts.includeBottomClosure) {
    for (let i = 1; i < n - 1; i++) {
      pushNonDegenerateTri(roofPos, rBot[0], rBot[i], rBot[i + 1]);
    }
  }

  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(roofPos, 3));
  ensureOutwardWinding(rg, center);
  paintGeometry(rg, (p) => opts.roofColorFn(p));

  const ec = new THREE.Color(opts.edgeColorHex);
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.Float32BufferAttribute(eaveEdgePos, 3));
  ensureOutwardWinding(eg, center);
  paintGeometry(eg, () => ec);

  return [
    { geom: rg, materialIndex: 0 },
    { geom: eg, materialIndex: 1 }
  ];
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

export class LanternSetProp {
  public readonly spec: LanternSetAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<LanternSetBoneName, THREE.Bone>;
  public readonly sockets: Record<LanternSetSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly glowMaterial: THREE.MeshStandardMaterial;

  public skinnedMesh!: THREE.SkinnedMesh;
  public skeleton!: THREE.Skeleton;

  private readonly restBonePositions: Record<LanternSetBoneName, THREE.Vector3>;
  private readonly uniforms: LanternUniforms;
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
  private state: LanternSetState = 'lit';
  private transitionProgress = 1.0;
  private lightingOverride: LanternLightingState | null = null;
  private breezeOverride: number | null = null;
  private elapsedSec = 0;

  constructor(customSpec?: Partial<LanternSetAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) }
        } as LanternSetAssetSpec)
      : DEFAULT_SPEC;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uLitMix: { value: 1.0 },
      uFlicker: { value: 0.0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim ?? '#FF8826') },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint ?? '#FFFDF7') },
      uUnlitShadeColor: { value: new THREE.Color(this.spec.palette.lanternUnlitShade ?? '#76716A') }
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
      roughness: 0.58,
      emissiveHex: this.spec.states.lit.emissiveHex,
      emissiveIntensity: this.spec.states.lit.emissiveIntensity,
      isLanternShade: true
    });
    this.glowMaterial.name = `${this.spec.id}_lantern_shade`;

    const boneMap = {} as Record<LanternSetBoneName, THREE.Bone>;
    const restMap = {} as Record<LanternSetBoneName, THREE.Vector3>;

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

    const socketMap = {} as Record<LanternSetSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as LanternSetSocketName;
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
    const cWalnut = new THREE.Color(p.capWalnut);
    const cBronze = new THREE.Color(p.capBronze);
    const cStoneLight = new THREE.Color(p.stoneLight);
    const cStoneMid = new THREE.Color(p.stoneMid);
    const cStoneDeep = new THREE.Color(p.stoneDeep);
    const cCord = new THREE.Color(p.cordTwine);
    const cRedTag = new THREE.Color(p.tasselBrickRed);
    const cGoldTag = new THREE.Color(p.tasselHoneyGold);
    const cLitCore = new THREE.Color(p.lanternLitCore);
    const cLitGold = new THREE.Color(p.lanternLitGold);
    const cLitAmber = new THREE.Color(p.lanternLitAmber);

    // Ground-anchored stone plinths for tall & mid posts (`root_ground` bone: 18 + 18 = 36 tris)
    const groundPlinthParts: TaggedPart[] = [];
    groundPlinthParts.push(
      ...buildTaperedPrismParts({
        sides: 4,
        rxBottom: 0.145,
        rzBottom: 0.145,
        rxTop: 0.115,
        rzTop: 0.115,
        y0: 0.0,
        y1: 0.13,
        yawOffset: Math.PI * 0.25,
        includeBottomCap: false,
        includeTopCap: true,
        cutLipHeight: 0.022,
        edgeColorHex: edgeHex,
        sideColorFn: () => cStoneDeep,
        topColorFn: () => cStoneLight,
        transform: new THREE.Matrix4().makeTranslation(-0.28, 0.0, -0.14)
      })
    );
    groundPlinthParts.push(
      ...buildTaperedPrismParts({
        sides: 4,
        rxBottom: 0.12,
        rzBottom: 0.12,
        rxTop: 0.094,
        rzTop: 0.094,
        y0: 0.0,
        y1: 0.11,
        yawOffset: Math.PI * 0.25,
        includeBottomCap: false,
        includeTopCap: true,
        cutLipHeight: 0.018,
        edgeColorHex: edgeHex,
        sideColorFn: () => cStoneMid,
        topColorFn: () => cStoneLight,
        transform: new THREE.Matrix4().makeTranslation(0.38, 0.0, -0.06)
      })
    );
    this.attachBoneBatch(this.bones.root_ground, groundPlinthParts);

    // === TIER 1: Tall L-Arm Timber Signpost & Hexagonal Hanging Paper Lantern ===
    const tallPostParts: TaggedPart[] = [];
    // Upright squared timber post pivoted at top of stone plinth (10 tris)
    tallPostParts.push(
      ...buildTaperedPrismParts({
        sides: 4,
        rxBottom: 0.062,
        rzBottom: 0.062,
        rxTop: 0.052,
        rzTop: 0.052,
        y0: 0.0,
        y1: 1.31,
        yawOffset: Math.PI * 0.25,
        includeBottomCap: false,
        includeTopCap: true,
        edgeColorHex: edgeHex,
        sideColorFn: (pos) => (pos.x > 0 ? cTimberMid : cTimberDeep),
        topColorFn: () => cTimberLight
      })
    );
    // Horizontal cantilever top beam with #FAF6EE cut edges (12 tris)
    const tallArmOutline: Array<[number, number]> = [
      [-0.08, -0.032],
      [0.38, -0.028],
      [0.38, 0.028],
      [-0.08, 0.032]
    ];
    tallPostParts.push(
      ...buildConvexCardPlate(
        tallArmOutline,
        0.048,
        () => cTimberLight,
        edgeHex,
        new THREE.Matrix4().makeTranslation(0.0, 1.235, 0.0),
        0
      )
    );
    // Triangular papercraft knee-brace gusset with #FAF6EE cut edges (8 tris)
    const braceOutline: Array<[number, number]> = [
      [0.035, 0.99],
      [0.24, 1.205],
      [0.035, 1.205]
    ];
    tallPostParts.push(
      ...buildConvexCardPlate(braceOutline, 0.026, () => cTimberMid, edgeHex, undefined, 0)
    );
    this.attachBoneBatch(this.bones.post_tall, tallPostParts);

    // Tall lantern hanging hemp cord (`lantern_tall_cord` bone: 6 tris)
    this.attachBoneBatch(
      this.bones.lantern_tall_cord,
      buildTaperedPrismParts({
        sides: 3,
        rxBottom: 0.014,
        rzBottom: 0.014,
        rxTop: 0.014,
        rzTop: 0.014,
        y0: -0.135,
        y1: 0.005,
        includeBottomCap: false,
        includeTopCap: false,
        edgeColorHex: edgeHex,
        sideColorFn: () => cCord
      })
    );

    // Tall hexagonal hanging paper lantern (`lantern_tall_body` bone: 18 + 12 + 28 = 58 tris)
    const tallLanternParts: TaggedPart[] = [];
    tallLanternParts.push(
      ...buildPagodaCapParts({
        sides: 6,
        radiusEave: 0.168,
        yEaveBottom: -0.045,
        yEaveTop: -0.022,
        yApex: 0.048,
        roofColorFn: (pos) => (pos.y > 0.01 ? cBronze : cWalnut),
        edgeColorHex: edgeHex
      })
    );
    tallLanternParts.push(
      ...buildTaperedPrismParts({
        sides: 6,
        rxBottom: 0.118,
        rzBottom: 0.118,
        rxTop: 0.142,
        rzTop: 0.142,
        y0: -0.265,
        y1: -0.042,
        includeBottomCap: false,
        includeTopCap: false,
        edgeColorHex: edgeHex,
        faceMaterialIndex: 2,
        sideColorFn: (pos) =>
          pos.y > -0.13 ? cLitCore : pos.y > -0.21 ? cLitGold : cLitAmber
      })
    );
    tallLanternParts.push(
      ...buildTaperedPrismParts({
        sides: 6,
        rxBottom: 0.105,
        rzBottom: 0.105,
        rxTop: 0.132,
        rzTop: 0.132,
        y0: -0.308,
        y1: -0.262,
        includeBottomCap: true,
        includeTopCap: false,
        cutLipHeight: 0.016,
        edgeColorHex: edgeHex,
        sideColorFn: () => cWalnut
      })
    );
    this.attachBoneBatch(this.bones.lantern_tall_body, tallLanternParts);

    // Tall lantern brick-red wind-tag charm (`lantern_tall_tassel` bone: 12 tris)
    const redTagOutline: Array<[number, number]> = [
      [-0.028, 0.0],
      [0.028, 0.0],
      [0.036, -0.14],
      [-0.022, -0.155]
    ];
    this.attachBoneBatch(
      this.bones.lantern_tall_tassel,
      buildConvexCardPlate(redTagOutline, 0.012, () => cRedTag, edgeHex, undefined, 0)
    );

    // === TIER 2: Mid-Height Angled Side Post & Pentagonal Hanging Paper Lantern ===
    const midPostParts: TaggedPart[] = [];
    midPostParts.push(
      ...buildTaperedPrismParts({
        sides: 4,
        rxBottom: 0.052,
        rzBottom: 0.052,
        rxTop: 0.042,
        rzTop: 0.042,
        y0: 0.0,
        y1: 0.87,
        yawOffset: Math.PI * 0.25,
        includeBottomCap: false,
        includeTopCap: true,
        edgeColorHex: edgeHex,
        sideColorFn: () => cTimberMid,
        topColorFn: () => cTimberLight,
        transform: new THREE.Matrix4().makeRotationZ(0.055)
      })
    );
    const midArmOutline: Array<[number, number]> = [
      [-0.26, -0.024],
      [0.06, -0.026],
      [0.06, 0.026],
      [-0.26, 0.024]
    ];
    const mMidArm = new THREE.Matrix4()
      .makeTranslation(0.0, 0.82, 0.0)
      .multiply(new THREE.Matrix4().makeRotationY(1.18));
    midPostParts.push(
      ...buildConvexCardPlate(midArmOutline, 0.038, () => cTimberLight, edgeHex, mMidArm, 0)
    );
    this.attachBoneBatch(this.bones.post_mid, midPostParts);

    // Mid pentagonal hanging lantern (`lantern_mid_body` bone: 6 + 15 + 10 + 23 = 54 tris)
    const midLanternParts: TaggedPart[] = [];
    midLanternParts.push(
      ...buildTaperedPrismParts({
        sides: 3,
        rxBottom: 0.012,
        rzBottom: 0.012,
        rxTop: 0.012,
        rzTop: 0.012,
        y0: -0.055,
        y1: 0.015,
        includeBottomCap: false,
        includeTopCap: false,
        edgeColorHex: edgeHex,
        sideColorFn: () => cCord
      })
    );
    midLanternParts.push(
      ...buildPagodaCapParts({
        sides: 5,
        radiusEave: 0.132,
        yEaveBottom: -0.075,
        yEaveTop: -0.055,
        yApex: -0.008,
        roofColorFn: () => cWalnut,
        edgeColorHex: edgeHex
      })
    );
    midLanternParts.push(
      ...buildTaperedPrismParts({
        sides: 5,
        rxBottom: 0.094,
        rzBottom: 0.094,
        rxTop: 0.114,
        rzTop: 0.114,
        y0: -0.23,
        y1: -0.072,
        includeBottomCap: false,
        includeTopCap: false,
        edgeColorHex: edgeHex,
        faceMaterialIndex: 2,
        sideColorFn: (pos) => (pos.y > -0.14 ? cLitCore : cLitGold)
      })
    );
    midLanternParts.push(
      ...buildTaperedPrismParts({
        sides: 5,
        rxBottom: 0.082,
        rzBottom: 0.082,
        rxTop: 0.104,
        rzTop: 0.104,
        y0: -0.262,
        y1: -0.228,
        includeBottomCap: true,
        includeTopCap: false,
        cutLipHeight: 0.013,
        edgeColorHex: edgeHex,
        sideColorFn: () => cBronze
      })
    );
    this.attachBoneBatch(this.bones.lantern_mid_body, midLanternParts);

    // Mid lantern honey-gold wind streamer (`lantern_mid_tassel` bone: 8 tris)
    const goldTagOutline: Array<[number, number]> = [
      [-0.024, 0.0],
      [0.024, 0.0],
      [0.006, -0.125]
    ];
    this.attachBoneBatch(
      this.bones.lantern_mid_tassel,
      buildConvexCardPlate(goldTagOutline, 0.01, () => cGoldTag, edgeHex, undefined, 0)
    );

    // === TIER 3: Low Stone-Plinth Path Guide Lantern ===
    this.attachBoneBatch(
      this.bones.lantern_low_base,
      buildTaperedPrismParts({
        sides: 4,
        rxBottom: 0.155,
        rzBottom: 0.155,
        rxTop: 0.128,
        rzTop: 0.128,
        y0: 0.0,
        y1: 0.12,
        yawOffset: Math.PI * 0.25,
        includeBottomCap: false,
        includeTopCap: true,
        cutLipHeight: 0.02,
        edgeColorHex: edgeHex,
        sideColorFn: () => cStoneDeep,
        topColorFn: () => cStoneLight
      })
    );

    const lowBodyParts: TaggedPart[] = [];
    lowBodyParts.push(
      ...buildTaperedPrismParts({
        sides: 4,
        rxBottom: 0.095,
        rzBottom: 0.095,
        rxTop: 0.104,
        rzTop: 0.104,
        y0: 0.0,
        y1: 0.185,
        yawOffset: Math.PI * 0.25,
        includeBottomCap: false,
        includeTopCap: false,
        edgeColorHex: edgeHex,
        faceMaterialIndex: 2,
        sideColorFn: (pos) => (pos.y > 0.09 ? cLitCore : cLitAmber)
      })
    );
    lowBodyParts.push(
      ...buildPagodaCapParts({
        sides: 4,
        radiusEave: 0.148,
        yEaveBottom: 0.182,
        yEaveTop: 0.204,
        yApex: 0.295,
        yawOffset: Math.PI * 0.25,
        includeBottomClosure: true,
        roofColorFn: () => cWalnut,
        edgeColorHex: edgeHex
      })
    );
    this.attachBoneBatch(this.bones.lantern_low_body, lowBodyParts);
  }

  private resetPoseToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<
      [LanternSetBoneName, THREE.Bone]
    >) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
  }

  private applyPoseAndLighting(timeSec: number, explicitBreeze?: number): void {
    this.resetPoseToRest();

    const stateCfg = this.spec.states[this.state];
    const litFactor =
      this.lightingOverride !== null
        ? this.lightingOverride === 'lit'
          ? 1.0
          : 0.0
        : THREE.MathUtils.clamp(this.transitionProgress, 0, 1);

    const defaultStateWind =
      this.state === 'breeze'
        ? this.spec.states.breeze.breezeStrength
        : THREE.MathUtils.lerp(
            this.spec.states.unlit.breezeStrength,
            this.spec.states.lit.breezeStrength,
            litFactor
          );

    const windStrength = THREE.MathUtils.clamp(
      explicitBreeze ?? this.breezeOverride ?? defaultStateWind,
      0,
      2.5
    );
    const breezeClip = this.spec.clips.breeze;
    const phase0 = stateCfg.staticPhaseRad;
    const az = breezeClip.windAzimuthRad;
    const cosAz = Math.cos(az);
    const sinAz = Math.sin(az);

    // Natural multi-pendulum sea-breeze swing across the two hanging tiers + delayed paper wind-tags
    const tallOmega = (Math.PI * 2) / breezeClip.durationSec;
    const midOmega = tallOmega * 1.24;

    const tallAngle =
      (Math.sin(timeSec * tallOmega + phase0) * 0.78 +
        Math.sin(timeSec * tallOmega * 2.1 + phase0 * 0.6) * 0.22) *
      breezeClip.tallSwingRad *
      windStrength;

    const midAngle =
      (Math.sin(timeSec * midOmega + phase0 + 0.65) * 0.76 +
        Math.cos(timeSec * midOmega * 1.9 + 0.3) * 0.24) *
      breezeClip.midSwingRad *
      windStrength;

    const tallWhip =
      Math.sin(timeSec * tallOmega + phase0 - 0.55) * breezeClip.tasselWhipRad * windStrength;
    const midWhip =
      Math.sin(timeSec * midOmega + phase0 + 0.12) *
      breezeClip.tasselWhipRad *
      1.08 *
      windStrength;

    // Subtle timber post wind flex above fixed stone plinths
    const postFlex = Math.sin(timeSec * tallOmega + phase0) * breezeClip.postFlexRad * windStrength;
    this.bones.post_tall.rotation.z = -postFlex * cosAz;
    this.bones.post_tall.rotation.x = postFlex * sinAz;

    // Tall hanging lantern cord -> lantern drum -> trailing wind-tag
    this.bones.lantern_tall_cord.rotation.z = tallAngle * 0.55 * cosAz;
    this.bones.lantern_tall_cord.rotation.x = -tallAngle * 0.55 * sinAz;
    this.bones.lantern_tall_body.rotation.z = tallAngle * 0.45 * cosAz;
    this.bones.lantern_tall_body.rotation.x = -tallAngle * 0.45 * sinAz;
    this.bones.lantern_tall_body.rotation.y = Math.sin(timeSec * 1.7 + phase0) * 0.08 * windStrength;
    this.bones.lantern_tall_tassel.rotation.z = tallWhip * cosAz;
    this.bones.lantern_tall_tassel.rotation.x = -tallWhip * sinAz;

    // Mid hanging lantern -> trailing streamer
    this.bones.lantern_mid_body.rotation.z = midAngle * cosAz;
    this.bones.lantern_mid_body.rotation.x = -midAngle * sinAz;
    this.bones.lantern_mid_body.rotation.y = -Math.sin(timeSec * 2.1 + phase0) * 0.1 * windStrength;
    this.bones.lantern_mid_tassel.rotation.z = midWhip * cosAz;
    this.bones.lantern_mid_tassel.rotation.x = -midWhip * sinAz;

    // Smoothly interpolate lantern paper diffuse & emissive glow across [0, 1] litFactor
    const cUnlit = new THREE.Color(this.spec.palette.lanternUnlitShade ?? '#76716A');
    this.glowMaterial.color.copy(cUnlit).lerp(new THREE.Color('#FFFFFF'), litFactor);

    const flickAmp =
      this.state === 'breeze'
        ? this.spec.states.breeze.flickerAmp
        : this.spec.states.lit.flickerAmp;
    const candleWave = Math.sin(timeSec * 6.2) * 0.55 + Math.cos(timeSec * 10.7) * 0.45;

    if (litFactor > 0.001) {
      this.glowMaterial.emissive
        .set(0x000000)
        .lerp(new THREE.Color(this.spec.states.lit.emissiveHex), litFactor);
      this.glowMaterial.emissiveIntensity =
        Math.max(0.35, this.spec.states.lit.emissiveIntensity + candleWave * flickAmp) * litFactor;
      this.uniforms.uLitMix.value = litFactor;
      this.uniforms.uFlicker.value = candleWave * flickAmp * 0.5 * litFactor;
    } else {
      this.glowMaterial.emissive.set(0x000000);
      this.glowMaterial.emissiveIntensity = 0.0;
      this.uniforms.uLitMix.value = 0.0;
      this.uniforms.uFlicker.value = 0.0;
    }

    this.root.updateMatrixWorld(true);
  }

  public setState(state: LanternSetState): void {
    this.state = state;
    this.lightingOverride = null;
    this.breezeOverride = null;
    this.transitionProgress = state === 'unlit' ? 0.0 : 1.0;
    this.applyPoseAndLighting(this.elapsedSec);
  }

  public getState(): LanternSetState {
    return this.state;
  }

  public setTransitionProgress(progress: number): void {
    const clamped = THREE.MathUtils.clamp(progress, 0, 1);
    this.transitionProgress = clamped;
    this.lightingOverride = null;
    if (clamped < 0.5) {
      this.state = 'unlit';
    } else if (this.state === 'unlit') {
      this.state = 'lit';
    }
    this.applyPoseAndLighting(this.elapsedSec);
  }

  public getTransitionProgress(): number {
    return this.transitionProgress;
  }

  public setLightingState(lighting: LanternLightingState): void {
    this.lightingOverride = lighting;
    this.transitionProgress = lighting === 'lit' ? 1.0 : 0.0;
    if (lighting === 'unlit' && this.state === 'lit') {
      this.state = 'unlit';
    } else if (lighting === 'lit' && this.state === 'unlit') {
      this.state = 'lit';
    }
    this.applyPoseAndLighting(this.elapsedSec);
  }

  public isLit(): boolean {
    if (this.lightingOverride !== null) return this.lightingOverride === 'lit';
    return this.transitionProgress >= 0.5;
  }

  public setBreezeStrength(strength: number | null): void {
    this.breezeOverride = strength === null ? null : THREE.MathUtils.clamp(strength, 0, 2.5);
    this.applyPoseAndLighting(this.elapsedSec);
  }

  public sampleAnimation(timeSec: number): void {
    this.sampleState(timeSec);
  }

  public sampleState(timeSec: number, explicitBreeze?: number): void {
    this.elapsedSec = timeSec;
    this.applyPoseAndLighting(timeSec, explicitBreeze);
  }

  public sampleClip(clipName: LanternSetClipName, timeSec: number, explicitBreeze?: number): void {
    this.state = clipName;
    this.lightingOverride = null;
    this.transitionProgress = clipName === 'unlit' ? 0.0 : 1.0;
    this.elapsedSec = timeSec;
    this.applyPoseAndLighting(timeSec, explicitBreeze);
  }

  public update(dtSec: number, explicitBreeze?: number): void {
    this.elapsedSec += Math.max(0, dtSec);
    this.applyPoseAndLighting(this.elapsedSec, explicitBreeze);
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
    socket: LanternSetSocketName,
    target = new THREE.Vector3()
  ): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getLightSamples(): Array<{
    socket: 'tallLightCore' | 'midLightCore' | 'lowLightCore';
    lit: boolean;
    position: THREE.Vector3;
    colorHex: string;
    intensity: number;
    radiusMeters: number;
  }> {
    const lit = this.isLit();
    const litFactor =
      this.lightingOverride !== null
        ? this.lightingOverride === 'lit'
          ? 1.0
          : 0.0
        : THREE.MathUtils.clamp(this.transitionProgress, 0, 1);
    const colorHex = litFactor > 0.001 ? this.spec.states.lit.emissiveHex : '#000000';
    const baseInt = litFactor > 0.001 ? this.glowMaterial.emissiveIntensity : 0;
    const baseRad = this.spec.states.lit.lightRadiusMeters * litFactor;
    return [
      {
        socket: 'tallLightCore',
        lit,
        position: this.getSocketWorldPosition('tallLightCore'),
        colorHex,
        intensity: baseInt,
        radiusMeters: baseRad
      },
      {
        socket: 'midLightCore',
        lit,
        position: this.getSocketWorldPosition('midLightCore'),
        colorHex,
        intensity: baseInt * 0.82,
        radiusMeters: baseRad * 0.78
      },
      {
        socket: 'lowLightCore',
        lit,
        position: this.getSocketWorldPosition('lowLightCore'),
        colorHex,
        intensity: baseInt * 0.65,
        radiusMeters: baseRad * 0.56
      }
    ];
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

    const [mx, mz] = rotateXZ(nav.interactionMarker.at[0], nav.interactionMarker.at[1], worldYawRad);

    return {
      state: this.state,
      passable: true,
      footColliders: cols,
      walkableCorridor,
      agentRadiusMeters: nav.agentRadiusMeters,
      overheadPassableClearanceY: nav.overheadPassableClearanceY,
      obstaclePolygonsXZ,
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

export function createLanternSetProp(
  customSpec?: Partial<LanternSetAssetSpec>
): LanternSetProp {
  return new LanternSetProp(customSpec);
}
