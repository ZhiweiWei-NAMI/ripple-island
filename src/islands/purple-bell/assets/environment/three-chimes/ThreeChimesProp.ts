import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ChimeId = 'small' | 'medium' | 'large';
export type ChimeThemeName = 'gilded-bronze' | 'purple-bronze';
export type ChimeStaticPose =
  | 'rest'
  | 'small-ringing'
  | 'medium-ringing'
  | 'large-ringing'
  | 'chord-all';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type ThreeChimesBoneName =
  | 'root_ground'
  | 'frame_beam'
  | 'chime_small_pivot'
  | 'clapper_small'
  | 'chime_medium_pivot'
  | 'clapper_medium'
  | 'chime_large_pivot'
  | 'clapper_large';

export type ThreeChimesSocketName =
  | 'ground'
  | 'beamCenter'
  | 'chimeSmallMouth'
  | 'chimeMediumMouth'
  | 'chimeLargeMouth'
  | 'malletRest';

export interface ThreeChimesBoneDef {
  name: ThreeChimesBoneName;
  parent: ThreeChimesBoneName | null;
  position: [number, number, number];
}

export interface ThreeChimesSocketDef {
  bone: ThreeChimesBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface ChimePhysicsDef {
  pitchRank: number;
  pitchLabel: string;
  swingHz: number;
  damping: number;
  maxSwingRad: number;
}

export interface ThreeChimesNavigationProxy {
  passableUnderBeam: boolean;
  footprintBox: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    height: number;
  };
  chimeOrderLeftToRight: readonly ['small', 'medium', 'large'];
  malletVisible: boolean;
}

export interface ThreeChimesAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  codeTag: string;
  displayName: string;
  island: string;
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
    frameSpanX: number;
    frameHeightY: number;
    pedestalRadius: number;
    pedestalHeight: number;
    postThickness: number;
    beamThicknessY: number;
    beamDepthZ: number;
    smallChimeX: number;
    smallChimeHeight: number;
    smallChimeRadius: number;
    mediumChimeX: number;
    mediumChimeHeight: number;
    mediumChimeRadius: number;
    largeChimeX: number;
    largeChimeHeight: number;
    largeChimeRadius: number;
    paperEdgeThickness: number;
  };
  bones: ThreeChimesBoneDef[];
  sockets: Record<ThreeChimesSocketName, ThreeChimesSocketDef>;
  chimePhysics: Record<ChimeId, ChimePhysicsDef>;
  navigationProxy: {
    passableUnderBeam: boolean;
    footprintBox: {
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      height: number;
    };
  };
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<DeepPartial<U>>
    : T[K] extends ReadonlyArray<infer U>
      ? ReadonlyArray<DeepPartial<U>>
      : T[K] extends object
        ? DeepPartial<T[K]>
        : T[K];
};

export interface SurfaceFeedbackState {
  telegraph?: number;
  hitFlash?: number;
}

export interface PropBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
  drawCalls: number;
}

export const COMPASS_YAW_RAD: Record<CompassDirection8, number> = {
  S: 0,
  SE: Math.PI * 0.25,
  E: Math.PI * 0.5,
  NE: Math.PI * 0.75,
  N: Math.PI,
  NW: -Math.PI * 0.75,
  W: -Math.PI * 0.5,
  SW: -Math.PI * 0.25
};

const DEFAULT_SPEC = assetSpecJson as unknown as ThreeChimesAssetSpec;

interface ChimeUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uBellGlow: { value: THREE.Vector3 }; // x=small, y=medium, z=large
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
  uHarmonicColor: { value: THREE.Color };
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function deepMergeValue<T>(base: T, override: unknown): T {
  if (override === undefined || override === null) {
    if (Array.isArray(base)) return base.map((el) => deepMergeValue(el, undefined)) as unknown as T;
    if (isPlainRecord(base)) {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(base)) out[k] = deepMergeValue(base[k], undefined);
      return out as T;
    }
    return base;
  }
  if (Array.isArray(base)) {
    if (!Array.isArray(override)) return base.map((el) => deepMergeValue(el, undefined)) as unknown as T;
    return base.map((el, i) => (i < override.length ? deepMergeValue(el, override[i]) : deepMergeValue(el, undefined))) as unknown as T;
  }
  if (isPlainRecord(base)) {
    if (!isPlainRecord(override)) return deepMergeValue(base, undefined);
    const out: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(base), ...Object.keys(override)])) {
      if (k in base) out[k] = deepMergeValue(base[k], override[k]);
      else if (override[k] !== undefined) out[k] = override[k];
    }
    return out as T;
  }
  return (typeof override === typeof base && !Number.isNaN(override) ? override : base) as T;
}

class ChimeGeometryBuilder {
  private surfPos: number[] = [];
  private surfCol: number[] = [];
  private surfChan: number[] = [];
  private edgePos: number[] = [];
  private edgeCol: number[] = [];
  private edgeChan: number[] = [];

  public addTri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    hex: string,
    isCutEdge = false,
    bellChannel = 0,
    shade = 1
  ): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;

    const col = new THREE.Color(hex).multiplyScalar(shade);
    const pArr = isCutEdge ? this.edgePos : this.surfPos;
    const cArr = isCutEdge ? this.edgeCol : this.surfCol;
    const chArr = isCutEdge ? this.edgeChan : this.surfChan;

    for (const pt of [a, b, c]) {
      pArr.push(pt[0], pt[1], pt[2]);
      cArr.push(col.r, col.g, col.b);
      chArr.push(bellChannel);
    }
  }

  public addQuad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    hex: string,
    isCutEdge = false,
    bellChannel = 0,
    shade = 1
  ): void {
    this.addTri(a, b, c, hex, isCutEdge, bellChannel, shade);
    this.addTri(a, c, d, hex, isCutEdge, bellChannel, shade);
  }

  public addTranslatedFrustum(
    cx: number,
    cz: number,
    sides: number,
    y0: number,
    y1: number,
    r0: number,
    r1: number,
    rotOffset: number,
    wallColors: string[],
    topColor: string | null,
    bottomColor: string | null,
    isCutEdge = false,
    bellChannel = 0,
    scaleZ = 1
  ): void {
    const bot: Array<[number, number, number]> = [];
    const top: Array<[number, number, number]> = [];
    for (let i = 0; i < sides; i++) {
      const ang = rotOffset + (i / sides) * Math.PI * 2;
      const cs = Math.cos(ang), sn = Math.sin(ang);
      bot.push([cx + cs * r0, y0, cz + sn * r0 * scaleZ]);
      top.push([cx + cs * r1, y1, cz + sn * r1 * scaleZ]);
    }
    const goingUp = y1 >= y0;
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      const col = wallColors[i % wallColors.length];
      if (goingUp) {
        this.addQuad(bot[i], top[i], top[next], bot[next], col, isCutEdge, bellChannel);
      } else {
        this.addQuad(top[i], bot[i], bot[next], top[next], col, isCutEdge, bellChannel);
      }
    }
    if (topColor) {
      const cTop: [number, number, number] = [cx, Math.max(y0, y1), cz];
      const ring = goingUp ? top : bot;
      for (let i = 0; i < sides; i++) {
        this.addTri(cTop, ring[(i + 1) % sides], ring[i], topColor, isCutEdge, bellChannel);
      }
    }
    if (bottomColor) {
      const cBot: [number, number, number] = [cx, Math.min(y0, y1), cz];
      const ring = goingUp ? bot : top;
      for (let i = 0; i < sides; i++) {
        this.addTri(cBot, ring[i], ring[(i + 1) % sides], bottomColor, isCutEdge, bellChannel);
      }
    }
  }

  public addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    wallHex: string,
    topHex: string,
    cutTop = false,
    bellChannel = 0
  ): void {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const x0 = cx - hx, x1 = cx + hx;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;
    this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], wallHex, false, bellChannel, 1.04);
    this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], wallHex, false, bellChannel, 0.89);
    this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], wallHex, false, bellChannel, 0.96);
    this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], wallHex, false, bellChannel, 0.94);
    this.addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], topHex, cutTop, bellChannel, 1.0);
    this.addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], wallHex, false, bellChannel, 0.84);
  }

  public addBeamSegment(
    a: [number, number, number],
    b: [number, number, number],
    rA: number,
    rB: number,
    sides: number,
    colors: string[],
    capColor: string | null = null,
    bellChannel = 0
  ): void {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const axis = vb.clone().sub(va);
    if (axis.lengthSq() < 1e-10) return;
    axis.normalize();
    const ref = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    // Choose tangent basis (u, w) such that u x w = axis (right-handed around axis)
    const u = new THREE.Vector3().crossVectors(ref, axis).normalize();
    const w = new THREE.Vector3().crossVectors(axis, u).normalize();

    const ringA: Array<[number, number, number]> = [];
    const ringB: Array<[number, number, number]> = [];
    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * Math.PI * 2;
      const cs = Math.cos(ang), sn = Math.sin(ang);
      const radial = u.clone().multiplyScalar(cs).addScaledVector(w, sn);
      const pa = va.clone().addScaledVector(radial, rA);
      const pb = vb.clone().addScaledVector(radial, rB);
      ringA.push([pa.x, pa.y, pa.z]);
      ringB.push([pb.x, pb.y, pb.z]);
    }
    // Check outward winding: along angle increase, tangent t = -sin*u + cos*w.
    // axis x t = axis x (-sin*u + cos*w) = -sin*(axis x u) + cos*(axis x w) = -sin*w - cos*u (INWARD!).
    // Therefore (ringA[i], ringA[next], ringB[next], ringB[i]) has (ringA[next]-ringA[i]) x (ringB[i]-ringA[i]) = t x axis = +(cos*u + sin*w) = OUTWARD!
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      this.addQuad(ringA[i], ringA[next], ringB[next], ringB[i], colors[i % colors.length], false, bellChannel);
    }
    if (capColor) {
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        // At B (+axis outward): u x w = +axis -> (B, ringB[i], ringB[next]): (u_i) x (u_next) = +axis!
        this.addTri(b, ringB[i], ringB[next], capColor, false, bellChannel);
        // At A (-axis outward): reverse -> (A, ringA[next], ringA[i])
        this.addTri(a, ringA[next], ringA[i], capColor, false, bellChannel);
      }
    }
  }

  public build(): THREE.BufferGeometry {
    const totalVerts = (this.surfPos.length + this.edgePos.length) / 3;
    const pos = new Float32Array(totalVerts * 3);
    const col = new Float32Array(totalVerts * 3);
    const ch = new Float32Array(totalVerts);

    pos.set(this.surfPos, 0);
    pos.set(this.edgePos, this.surfPos.length);
    col.set(this.surfCol, 0);
    col.set(this.edgeCol, this.surfCol.length);
    ch.set(this.surfChan, 0);
    ch.set(this.edgeChan, this.surfChan.length);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.setAttribute('aBellChannel', new THREE.BufferAttribute(ch, 1));

    geom.clearGroups();
    const sCount = this.surfPos.length / 3;
    const eCount = this.edgePos.length / 3;
    if (sCount > 0) geom.addGroup(0, sCount, 0);
    if (eCount > 0) geom.addGroup(sCount, eCount, 1);

    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    return geom;
  }
}

function createChimeMaterial(uniforms: ChimeUniforms, isCutEdge: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: isCutEdge ? 0.93 : 0.78,
    metalness: isCutEdge ? 0.0 : 0.12,
    flatShading: true,
    emissive: isCutEdge ? new THREE.Color(0x241f1a) : new THREE.Color(0x000000),
    emissiveIntensity: isCutEdge ? 0.18 : 1.0
  });

  mat.customProgramCacheKey = () => (isCutEdge ? 'ripple-three-chimes-edge-v1' : 'ripple-three-chimes-surf-v1');

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uBellGlow = uniforms.uBellGlow;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;
    shader.uniforms.uHarmonicColor = uniforms.uHarmonicColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aBellChannel;
varying float vBellChannel;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vBellChannel = aBellChannel;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTelegraph;
uniform float uHitFlash;
uniform vec3 uBellGlow;
uniform vec3 uTelegraphColor;
uniform vec3 uHitFlashColor;
uniform vec3 uHarmonicColor;
varying float vBellChannel;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
vec3 viewDir = normalize(vViewPosition);
float fresnel = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.1);
float chGlow = 0.0;
if (vBellChannel > 0.5 && vBellChannel < 1.5) chGlow = uBellGlow.x;
else if (vBellChannel >= 1.5 && vBellChannel < 2.5) chGlow = uBellGlow.y;
else if (vBellChannel >= 2.5) chGlow = uBellGlow.z;

if (chGlow > 0.001) {
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHarmonicColor, clamp(chGlow * (0.28 + 0.52 * fresnel), 0.0, 0.85));
  gl_FragColor.rgb += uHarmonicColor * (chGlow * 0.22);
}
if (uTelegraph > 0.001) {
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uTelegraphColor, clamp(uTelegraph * (0.24 + 0.66 * fresnel), 0.0, 0.88));
}
if (uHitFlash > 0.001) {
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash * 0.88, 0.0, 0.95));
}
#include <dithering_fragment>`
      );
  };

  return mat;
}

interface ActiveSwingState {
  ampRad: number;
  elapsedSec: number;
  glow: number;
  sign: 1 | -1;
}

export class ThreeChimesProp {
  public readonly root: THREE.Group;
  public readonly spec: ThreeChimesAssetSpec;
  public readonly bones: Record<ThreeChimesBoneName, THREE.Bone>;
  public readonly sockets: Record<ThreeChimesSocketName, THREE.Object3D>;

  private readonly uniforms: ChimeUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private malletMesh: THREE.Mesh | null = null;
  private theme: ChimeThemeName = 'gilded-bronze';
  private malletVisible = true;
  private facingYawRad = 0;

  private readonly swings: Record<ChimeId, ActiveSwingState> = {
    small: { ampRad: 0, elapsedSec: 0, glow: 0, sign: 1 },
    medium: { ampRad: 0, elapsedSec: 0, glow: 0, sign: 1 },
    large: { ampRad: 0, elapsedSec: 0, glow: 0, sign: 1 }
  };

  constructor(customSpec?: DeepPartial<ThreeChimesAssetSpec>) {
    this.spec = deepMergeValue(DEFAULT_SPEC, customSpec);
    this.root = new THREE.Group();
    this.root.name = `prop_${this.spec.id}`;

    const p = this.spec.palette;
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uBellGlow: { value: new THREE.Vector3(0, 0, 0) },
      uTelegraphColor: { value: new THREE.Color(p.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(p.hitFlashTint) },
      uHarmonicColor: { value: new THREE.Color(p.harmonicGlow) }
    };

    this.surfaceMaterial = createChimeMaterial(this.uniforms, false);
    this.cutEdgeMaterial = createChimeMaterial(this.uniforms, true);

    const boneMap = {} as Record<ThreeChimesBoneName, THREE.Bone>;
    for (const bDef of this.spec.bones) {
      const bone = new THREE.Bone();
      bone.name = bDef.name;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      boneMap[bDef.name] = bone;
    }
    for (const bDef of this.spec.bones) {
      if (bDef.parent && boneMap[bDef.parent]) {
        boneMap[bDef.parent].add(boneMap[bDef.name]);
      } else {
        this.root.add(boneMap[bDef.name]);
      }
    }
    this.bones = boneMap;

    const sockMap = {} as Record<ThreeChimesSocketName, THREE.Object3D>;
    for (const [sName, sDef] of Object.entries(this.spec.sockets) as Array<
      [ThreeChimesSocketName, ThreeChimesSocketDef]
    >) {
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      sockMap[sName] = anchor;
    }
    this.sockets = sockMap;

    this.rebuildAllMeshes();
  }

  private trackGeometry(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.ownedGeometries.push(g);
    return g;
  }

  private clearBuiltMeshes(): void {
    for (const bone of Object.values(this.bones)) {
      const toRemove = bone.children.filter((ch) => (ch as THREE.Mesh).isMesh);
      for (const m of toRemove) bone.remove(m);
    }
    for (const g of this.ownedGeometries) g.dispose();
    this.ownedGeometries.length = 0;
    this.malletMesh = null;
  }

  private rebuildAllMeshes(): void {
    this.clearBuiltMeshes();
    const p = this.spec.palette;
    const pr = this.spec.proportions;
    const mats = [this.surfaceMaterial, this.cutEdgeMaterial];
    const halfSpan = pr.frameSpanX * 0.5;
    const lip = pr.paperEdgeThickness;

    // 1. Stone Pedestals & Posts (attached to root_ground)
    const frameBase = new ChimeGeometryBuilder();
    for (const side of [-1, 1] as const) {
      const px = side * halfSpan;
      // Stepped trapezoid stone pedestal (y = 0 .. 0.28)
      frameBase.addTranslatedFrustum(
        px,
        0,
        4,
        0,
        pr.pedestalHeight - lip,
        pr.pedestalRadius * 1.15,
        pr.pedestalRadius * 0.86,
        Math.PI * 0.25,
        [p.pedestalMidPurple, p.pedestalDeepPurple],
        null,
        p.pedestalDeepPurple,
        false,
        0,
        0.88
      );
      frameBase.addTranslatedFrustum(
        px,
        0,
        4,
        pr.pedestalHeight - lip,
        pr.pedestalHeight,
        pr.pedestalRadius * 0.88,
        pr.pedestalRadius * 0.85,
        Math.PI * 0.25,
        [p.paperWhiteEdge],
        p.paperWhiteEdge,
        null,
        true,
        0,
        0.88
      );

      // Slightly inward-canted timber-purple upright post from pedestal up to beam
      const topX = side * (halfSpan - 0.11);
      frameBase.addBeamSegment(
        [px, pr.pedestalHeight - 0.01, 0],
        [topX, pr.frameHeightY - 0.04, 0],
        pr.postThickness * 0.62,
        pr.postThickness * 0.52,
        6,
        [p.frameBeamPurpleWood, p.frameBeamTop, p.frameBeamShade],
        p.frameBeamTop
      );

      // Diagonal corner brace under lintel
      frameBase.addBeamSegment(
        [topX + side * 0.02, pr.frameHeightY - 0.44, 0],
        [topX - side * 0.34, pr.frameHeightY - 0.09, 0],
        0.048,
        0.046,
        4,
        [p.frameBeamShade, p.frameBeamPurpleWood],
        null
      );
    }

    const baseMesh = new THREE.Mesh(this.trackGeometry(frameBase.build()), mats);
    baseMesh.name = 'part_pedestals_and_posts';
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.bones.root_ground.add(baseMesh);

    // 2. Heavy Lintel Crossbeam + 3 Suspension Clevis Loops (attached to frame_beam at y = 1.84)
    const beamBuilder = new ChimeGeometryBuilder();
    const beamW = pr.frameSpanX + 0.36;
    beamBuilder.addBox(
      0,
      0.04,
      0,
      beamW,
      pr.beamThicknessY,
      pr.beamDepthZ,
      p.frameBeamPurpleWood,
      p.frameBeamTop,
      false
    );
    // Warm paper-white upper crease strip & end caps
    beamBuilder.addBox(
      0,
      0.04 + pr.beamThicknessY * 0.5 + lip * 0.45,
      0,
      beamW * 0.98,
      lip * 0.9,
      pr.beamDepthZ * 0.94,
      p.paperWhiteEdge,
      p.paperWhiteEdge,
      true
    );
    // Front carved acoustic pitch notches (1 notch above small, 2 above medium, 3 above large; back has dorsal tie plates)
    const notchCounts: Array<[number, number]> = [
      [pr.smallChimeX, 1],
      [pr.mediumChimeX, 2],
      [pr.largeChimeX, 3]
    ];
    for (const [cx, count] of notchCounts) {
      // Clevis suspension strap wrapping around beam
      beamBuilder.addBox(cx, 0.02, 0, 0.088, pr.beamThicknessY + 0.04, pr.beamDepthZ + 0.028, p.clapperBronze, p.goldTrimBand);
      beamBuilder.addBox(cx, -0.075, 0, 0.042, 0.07, 0.056, p.goldTrimBand, p.goldTrimBand);
      // Front pitch relief pips (+Z)
      for (let k = 0; k < count; k++) {
        const ox = cx + (k - (count - 1) * 0.5) * 0.046;
        beamBuilder.addBox(ox, 0.04, pr.beamDepthZ * 0.5 + 0.016, 0.024, 0.054, 0.016, p.goldTrimBand, p.paperWhiteEdge, true);
      }
      // Back iron-purple bolt plate (-Z) for front/back visual distinction
      beamBuilder.addBox(cx, 0.04, -(pr.beamDepthZ * 0.5 + 0.014), 0.12, 0.06, 0.016, p.pedestalDeepPurple, p.paperWhiteEdge);
    }

    const beamMesh = new THREE.Mesh(this.trackGeometry(beamBuilder.build()), mats);
    beamMesh.name = 'part_lintel_beam';
    beamMesh.castShadow = true;
    beamMesh.receiveShadow = true;
    this.bones.frame_beam.add(beamMesh);

    // 3. Striped Padded Striker Mallet Prop on ground (attached to root_ground, matching 11-interaction-states.png!)
    const malletBuilder = new ChimeGeometryBuilder();
    const mx = -0.18, mz = 0.46;
    const headFlatY = 0.066 * Math.cos(Math.PI / 6); // 0.05716 m -> lowest facet rests flush at y = 0.000 m
    const tailFlatY = 0.022 * Math.cos(Math.PI / 6); // 0.01905 m -> handle tail rests flush at y = 0.000 m
    // Wooden handle pitched gently from ground up into mallet head center
    malletBuilder.addBeamSegment(
      [mx + 0.34, tailFlatY, mz - 0.05],
      [mx - 0.05, headFlatY - 0.002, mz + 0.03],
      0.022,
      0.026,
      6,
      [p.malletWoodHandle, p.frameBeamShade],
      p.paperWhiteEdge
    );
    // Banded cream-and-red 6-sided paper striker head resting flush on y = 0
    const headDir = new THREE.Vector3(-0.08, 0.0, 0.14).normalize();
    const hc = new THREE.Vector3(mx - 0.07, headFlatY, mz + 0.035);
    const segs: Array<[number, number, string, boolean]> = [
      [-0.075, -0.025, p.malletCreamHead, true],
      [-0.025, 0.025, p.malletRedStripe, false],
      [0.025, 0.075, p.malletCreamHead, true]
    ];
    for (const [t0, t1, col, cap] of segs) {
      const p0 = hc.clone().addScaledVector(headDir, t0);
      const p1 = hc.clone().addScaledVector(headDir, t1);
      malletBuilder.addBeamSegment(
        [p0.x, p0.y, p0.z],
        [p1.x, p1.y, p1.z],
        0.066,
        0.066,
        6,
        [col],
        cap ? p.paperWhiteEdge : null
      );
    }
    this.malletMesh = new THREE.Mesh(this.trackGeometry(malletBuilder.build()), mats);
    this.malletMesh.name = 'part_striker_mallet';
    this.malletMesh.visible = this.malletVisible;
    this.malletMesh.castShadow = true;
    this.malletMesh.receiveShadow = true;
    this.bones.root_ground.add(this.malletMesh);

    // 4. Three Distinct Origami Bells (Small=High 6-gon 1-band, Medium=Mid 8-gon 2-band, Large=Low 10-gon 3-band)
    const isGilded = this.theme === 'gilded-bronze';
    const bLight = isGilded ? p.gildedBellLight : p.purpleBellLight;
    const bMid = isGilded ? p.gildedBellMid : p.purpleBellMid;
    const bShade = isGilded ? p.gildedBellShade : p.purpleBellShade;

    const buildBellAndClapper = (
      pivotBone: THREE.Bone,
      clapperBone: THREE.Bone,
      sides: number,
      height: number,
      mouthR: number,
      bandCount: 1 | 2 | 3,
      channel: 1 | 2 | 3,
      label: string
    ) => {
      const bell = new ChimeGeometryBuilder();
      // Hanging loop from pivot (y = 0 .. -0.06)
      bell.addBox(0, -0.03, 0, 0.034, 0.068, 0.048, p.clapperBronze, p.goldTrimBand, false, channel);

      const yCrown = -0.06;
      const yShoulder = yCrown - height * 0.16;
      const yWaist = yCrown - height * 0.56;
      const ySkirt = yCrown - height * 0.84;
      const yMouth = yCrown - height;

      const rCrown = mouthR * 0.28;
      const rShoulder = mouthR * 0.56;
      const rWaist = mouthR * (bandCount === 1 ? 0.62 : bandCount === 2 ? 0.68 : 0.74);
      const rSkirt = mouthR * 0.86;
      const rot = Math.PI / sides;
      const bodyCols = [bLight, bMid, bShade, bMid];

      // Crown cap -> Shoulder -> Waist -> Flared Skirt -> Paper-white Mouth Rim
      bell.addTranslatedFrustum(0, 0, sides, yShoulder, yCrown, rShoulder, rCrown, rot, [p.goldTrimBand, bLight], p.goldTrimBand, null, false, channel);
      bell.addTranslatedFrustum(0, 0, sides, yWaist, yShoulder, rWaist, rShoulder, rot, bodyCols, null, null, false, channel);
      bell.addTranslatedFrustum(0, 0, sides, ySkirt, yWaist, rSkirt, rWaist, rot, bodyCols, null, null, false, channel);
      bell.addTranslatedFrustum(0, 0, sides, yMouth + lip, ySkirt, mouthR, rSkirt, rot, [bLight, bMid], null, null, false, channel);
      // Crisp warm paper-white cut lip at bell mouth + dark hollow interior ceiling so underside reads as real hollow bell
      bell.addTranslatedFrustum(
        0,
        0,
        sides,
        yMouth,
        yMouth + lip,
        mouthR * 1.01,
        mouthR,
        rot,
        [p.paperWhiteEdge],
        null,
        p.pedestalDeepPurple,
        true,
        channel
      );

      // Visual shape-coding relief bands (1 band = Small/High, 2 bands = Medium/Mid, 3 bands = Large/Low)
      const bandTs = bandCount === 1 ? [0.74] : bandCount === 2 ? [0.46, 0.78] : [0.34, 0.58, 0.82];
      for (const bt of bandTs) {
        const by = THREE.MathUtils.lerp(yCrown, yMouth, bt);
        const br = THREE.MathUtils.lerp(rShoulder, mouthR, bt) * 1.035;
        bell.addTranslatedFrustum(
          0,
          0,
          sides,
          by - 0.014,
          by + 0.014,
          br,
          br * 0.99,
          rot,
          [p.goldTrimBand],
          null,
          null,
          false,
          channel
        );
      }

      // Front (+Z) embossed acoustic crest diamond vs Back (-Z) folded paper seam
      const frontR = THREE.MathUtils.lerp(rShoulder, rSkirt, 0.45) * Math.cos(rot) + 0.010;
      bell.addBox(0, (yShoulder + ySkirt) * 0.5, frontR, 0.044 * (0.8 + channel * 0.2), 0.068 * (0.8 + channel * 0.2), 0.016, p.goldTrimBand, p.paperWhiteEdge, true, channel);
      bell.addBox(0, (yShoulder + ySkirt) * 0.5, -frontR, 0.024, height * 0.48, 0.014, bShade, p.paperWhiteEdge, true, channel);

      const bellMesh = new THREE.Mesh(this.trackGeometry(bell.build()), mats);
      bellMesh.name = `part_bell_${label}`;
      bellMesh.castShadow = true;
      bellMesh.receiveShadow = true;
      pivotBone.add(bellMesh);

      // Articulated Clapper attached to clapperBone
      const clap = new ChimeGeometryBuilder();
      const bobR = mouthR * 0.25;
      const drop = height * 0.45;
      clap.addBeamSegment([0, 0.04, 0], [0, -drop * 0.65, 0], 0.012, 0.014, 4, [p.clapperBronze], null, channel);
      clap.addTranslatedFrustum(
        0,
        0,
        6,
        -drop,
        -drop * 0.55,
        bobR * 0.72,
        bobR,
        0,
        [p.goldTrimBand, p.clapperBronze],
        p.goldTrimBand,
        p.paperWhiteEdge,
        false,
        channel
      );
      const clapperMesh = new THREE.Mesh(this.trackGeometry(clap.build()), mats);
      clapperMesh.name = `part_clapper_${label}`;
      clapperMesh.castShadow = true;
      clapperBone.add(clapperMesh);
    };

    buildBellAndClapper(
      this.bones.chime_small_pivot,
      this.bones.clapper_small,
      6,
      pr.smallChimeHeight,
      pr.smallChimeRadius,
      1,
      1,
      'small_high'
    );
    buildBellAndClapper(
      this.bones.chime_medium_pivot,
      this.bones.clapper_medium,
      7,
      pr.mediumChimeHeight,
      pr.mediumChimeRadius,
      2,
      2,
      'medium_mid'
    );
    buildBellAndClapper(
      this.bones.chime_large_pivot,
      this.bones.clapper_large,
      8,
      pr.largeChimeHeight,
      pr.largeChimeRadius,
      3,
      3,
      'large_low'
    );
  }

  public setFacingYaw(yawRad: number): void {
    this.facingYawRad = yawRad;
    this.bones.root_ground.rotation.y = yawRad;
  }

  public getFacingYaw(): number {
    return this.facingYawRad;
  }

  public setCompassDirection(dir: CompassDirection8): void {
    this.setFacingYaw(COMPASS_YAW_RAD[dir]);
  }

  public setTheme(theme: ChimeThemeName): void {
    if (this.theme === theme) return;
    this.theme = theme;
    this.rebuildAllMeshes();
  }

  public getTheme(): ChimeThemeName {
    return this.theme;
  }

  public setMalletVisible(visible: boolean): void {
    this.malletVisible = Boolean(visible);
    if (this.malletMesh) this.malletMesh.visible = this.malletVisible;
  }

  public isMalletVisible(): boolean {
    return this.malletVisible;
  }

  public strikeChime(id: ChimeId, intensity = 1, directionSign: 1 | -1 = 1): void {
    const clamped = THREE.MathUtils.clamp(intensity, 0, 1);
    const phys = this.spec.chimePhysics[id];
    this.swings[id] = {
      ampRad: phys.maxSwingRad * clamped,
      elapsedSec: 0,
      glow: clamped,
      sign: directionSign
    };
    this.applySwingTransforms();
  }

  public setStaticPose(pose: ChimeStaticPose): void {
    for (const k of ['small', 'medium', 'large'] as const) {
      this.swings[k] = { ampRad: 0, elapsedSec: 0, glow: 0, sign: 1 };
    }
    if (pose === 'small-ringing') {
      this.strikeChime('small', 1, 1);
      this.swings.small.elapsedSec = 0.045;
    } else if (pose === 'medium-ringing') {
      this.strikeChime('medium', 1, -1);
      this.swings.medium.elapsedSec = 0.065;
    } else if (pose === 'large-ringing') {
      this.strikeChime('large', 1, 1);
      this.swings.large.elapsedSec = 0.095;
    } else if (pose === 'chord-all') {
      this.strikeChime('small', 0.95, 1);
      this.strikeChime('medium', 0.95, -1);
      this.strikeChime('large', 0.95, 1);
      this.swings.small.elapsedSec = 0.04;
      this.swings.medium.elapsedSec = 0.07;
      this.swings.large.elapsedSec = 0.10;
    }
    this.applySwingTransforms();
  }

  public update(dtSec: number): void {
    const dt = Math.max(0, dtSec);
    for (const id of ['small', 'medium', 'large'] as const) {
      const st = this.swings[id];
      if (st.ampRad > 0.0005 || st.glow > 0.001) {
        st.elapsedSec += dt;
        st.glow *= Math.exp(-dt * 2.2);
        if (st.ampRad * Math.exp(-this.spec.chimePhysics[id].damping * st.elapsedSec) < 0.0005) {
          st.ampRad = 0;
        }
        if (st.glow < 0.001) st.glow = 0;
      }
    }
    this.applySwingTransforms();
  }

  private applySwingTransforms(): void {
    const pairs: Array<[ChimeId, THREE.Bone, THREE.Bone]> = [
      ['small', this.bones.chime_small_pivot, this.bones.clapper_small],
      ['medium', this.bones.chime_medium_pivot, this.bones.clapper_medium],
      ['large', this.bones.chime_large_pivot, this.bones.clapper_large]
    ];

    const glowVec = this.uniforms.uBellGlow.value;
    let frameTorqueZ = 0;

    for (const [id, pivot, clapper] of pairs) {
      const st = this.swings[id];
      const phys = this.spec.chimePhysics[id];
      if (st.ampRad <= 0.0001) {
        pivot.rotation.set(0, 0, 0);
        clapper.rotation.set(0, 0, 0);
      } else {
        const env = st.ampRad * Math.exp(-phys.damping * st.elapsedSec);
        const omega = phys.swingHz * Math.PI * 2;
        const pitchSwing = st.sign * env * Math.cos(omega * st.elapsedSec);
        const rollSwing = st.sign * env * 0.24 * Math.sin(omega * st.elapsedSec);
        // Clapper exhibits phase-lagged inertial whip inside the bell cavity
        const clapperPitch = st.sign * env * 0.62 * Math.cos(omega * st.elapsedSec - 0.85);
        pivot.rotation.set(pitchSwing, 0, rollSwing);
        clapper.rotation.set(clapperPitch, 0, -rollSwing * 0.5);
        frameTorqueZ += rollSwing * 0.04;
      }
    }

    this.bones.frame_beam.rotation.z = frameTorqueZ;
    glowVec.set(this.swings.small.glow, this.swings.medium.glow, this.swings.large.glow);
  }

  public setTelegraph(weight: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public setHitFlash(weight: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) this.setTelegraph(feedback.telegraph);
    if (feedback.hitFlash !== undefined) this.setHitFlash(feedback.hitFlash);
  }

  public getNavigationProxy(): ThreeChimesNavigationProxy {
    return {
      ...this.spec.navigationProxy,
      chimeOrderLeftToRight: ['small', 'medium', 'large'],
      malletVisible: this.malletVisible
    };
  }

  public getSocketWorldPosition(socket: ThreeChimesSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): PropBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    const mats = new Set<THREE.Material>();
    this.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) bones += 1;
      if ((obj as THREE.Mesh).isMesh) {
        meshes += 1;
        const m = obj as THREE.Mesh;
        const g = m.geometry;
        triangles += g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
        if (Array.isArray(m.material)) m.material.forEach((mt) => mats.add(mt));
        else if (m.material) mats.add(m.material);
      }
    });
    let drawCalls = 0;
    this.root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        const g = m.geometry;
        drawCalls += Array.isArray(m.material) ? Math.max(1, g.groups.length) : 1;
      }
    });
    return {
      triangles: Math.round(triangles),
      bones,
      materials: mats.size,
      meshes,
      drawCalls
    };
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) g.dispose();
    this.ownedGeometries.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createThreeChimesProp(
  customSpec?: DeepPartial<ThreeChimesAssetSpec>
): ThreeChimesProp {
  return new ThreeChimesProp(customSpec);
}
