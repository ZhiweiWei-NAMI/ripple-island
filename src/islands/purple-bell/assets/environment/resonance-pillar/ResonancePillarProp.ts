import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ResonancePillarStateName = 'dormant' | 'primed' | 'resonating';
export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type ResonancePillarBoneName =
  | 'root_ground'
  | 'shaft_body'
  | 'collar_ring'
  | 'capital_crown';

export type ResonancePillarSocketName =
  | 'ground'
  | 'pillarBase'
  | 'resonanceCore'
  | 'waveEmitFront'
  | 'capitalTop';

export interface ResonancePillarBoneDef {
  name: ResonancePillarBoneName;
  parent: ResonancePillarBoneName | null;
  position: [number, number, number];
}

export interface ResonancePillarSocketDef {
  bone: ResonancePillarBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface PillarNavigationProxy {
  shape: 'octagon-cylinder';
  passable: boolean;
  blocksLineOfSight: boolean;
  radius: number;
  height: number;
  activeState: ResonancePillarStateName;
  resonanceWeight: number;
}

export interface ResonancePillarAssetSpec {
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
    totalHeight: number;
    plinthOuterRadius: number;
    plinthLowerHeight: number;
    plinthUpperRadius: number;
    plinthUpperHeight: number;
    shaftRadius: number;
    shaftHeight: number;
    collarRadius: number;
    collarHeight: number;
    capitalLowerRadius: number;
    capitalUpperRadius: number;
    capitalHeight: number;
    paperEdgeThickness: number;
  };
  bones: ResonancePillarBoneDef[];
  sockets: Record<ResonancePillarSocketName, ResonancePillarSocketDef>;
  states: Record<
    ResonancePillarStateName,
    {
      resonance: number;
      vibrationAmp: number;
      vibrationHz: number;
    }
  >;
  navigationProxy: {
    shape: 'octagon-cylinder';
    passable: boolean;
    blocksLineOfSight: boolean;
    radius: number;
    height: number;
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

const DEFAULT_SPEC = assetSpecJson as unknown as ResonancePillarAssetSpec;

interface PillarUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uResonance: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
  uResonantGold: { value: THREE.Color };
  uResonantCyan: { value: THREE.Color };
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function deepMergeValue<T>(base: T, override: unknown): T {
  if (override === undefined || override === null) {
    if (Array.isArray(base)) {
      return base.map((el) => deepMergeValue(el, undefined)) as unknown as T;
    }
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

class PapercraftBuilder {
  private surfPos: number[] = [];
  private surfCol: number[] = [];
  private surfResMask: number[] = [];
  private edgePos: number[] = [];
  private edgeCol: number[] = [];
  private edgeResMask: number[] = [];

  public addTri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    hex: string,
    isCutEdge = false,
    resMask = 0,
    shade = 1
  ): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;

    const col = new THREE.Color(hex).multiplyScalar(shade);
    const pTarget = isCutEdge ? this.edgePos : this.surfPos;
    const cTarget = isCutEdge ? this.edgeCol : this.surfCol;
    const mTarget = isCutEdge ? this.edgeResMask : this.surfResMask;

    for (const pt of [a, b, c]) {
      pTarget.push(pt[0], pt[1], pt[2]);
      cTarget.push(col.r, col.g, col.b);
      mTarget.push(resMask);
    }
  }

  public addQuad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    hex: string,
    isCutEdge = false,
    resMask = 0,
    shade = 1
  ): void {
    this.addTri(a, b, c, hex, isCutEdge, resMask, shade);
    this.addTri(a, c, d, hex, isCutEdge, resMask, shade);
  }

  public addPrismFrustum(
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
    resMask = 0,
    scaleZ = 1
  ): void {
    const botRing: Array<[number, number, number]> = [];
    const topRing: Array<[number, number, number]> = [];
    for (let i = 0; i < sides; i++) {
      const ang = rotOffset + (i / sides) * Math.PI * 2;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      botRing.push([cs * r0, y0, sn * r0 * scaleZ]);
      topRing.push([cs * r1, y1, sn * r1 * scaleZ]);
    }
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      const col = wallColors[i % wallColors.length];
      this.addQuad(botRing[i], topRing[i], topRing[next], botRing[next], col, isCutEdge, resMask);
    }
    if (topColor) {
      const centerTop: [number, number, number] = [0, y1, 0];
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        this.addTri(centerTop, topRing[next], topRing[i], topColor, isCutEdge, resMask);
      }
    }
    if (bottomColor) {
      const centerBot: [number, number, number] = [0, y0, 0];
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        this.addTri(centerBot, botRing[i], botRing[next], bottomColor, isCutEdge, resMask);
      }
    }
  }

  public addOrientedBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    wallHex: string,
    topHex: string,
    edgeLipHex: string | null = null,
    resMask = 0
  ): void {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const x0 = cx - hx, x1 = cx + hx;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;

    this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], wallHex, false, resMask, 1.04);
    this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], wallHex, false, resMask, 0.90);
    this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], wallHex, false, resMask, 0.96);
    this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], wallHex, false, resMask, 0.94);
    this.addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], topHex, edgeLipHex !== null, resMask, 1.0);
    this.addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], edgeLipHex ?? wallHex, edgeLipHex !== null, resMask, 0.85);
  }

  public build(): THREE.BufferGeometry {
    const totalVerts = (this.surfPos.length + this.edgePos.length) / 3;
    const pos = new Float32Array(totalVerts * 3);
    const col = new Float32Array(totalVerts * 3);
    const res = new Float32Array(totalVerts);

    pos.set(this.surfPos, 0);
    pos.set(this.edgePos, this.surfPos.length);
    col.set(this.surfCol, 0);
    col.set(this.edgeCol, this.surfCol.length);
    res.set(this.surfResMask, 0);
    res.set(this.edgeResMask, this.surfResMask.length);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.setAttribute('aResonanceMask', new THREE.BufferAttribute(res, 1));

    geom.clearGroups();
    const surfCount = this.surfPos.length / 3;
    const edgeCount = this.edgePos.length / 3;
    if (surfCount > 0) geom.addGroup(0, surfCount, 0);
    if (edgeCount > 0) geom.addGroup(surfCount, edgeCount, 1);

    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    return geom;
  }
}

function createPillarMaterial(uniforms: PillarUniforms, isCutEdge: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: isCutEdge ? 0.94 : 0.86,
    metalness: isCutEdge ? 0.0 : 0.06,
    flatShading: true,
    emissive: isCutEdge ? new THREE.Color(0x241f1a) : new THREE.Color(0x000000),
    emissiveIntensity: isCutEdge ? 0.18 : 1.0
  });

  mat.customProgramCacheKey = () => (isCutEdge ? 'ripple-res-pillar-edge-v1' : 'ripple-res-pillar-surf-v1');

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uResonance = uniforms.uResonance;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;
    shader.uniforms.uResonantGold = uniforms.uResonantGold;
    shader.uniforms.uResonantCyan = uniforms.uResonantCyan;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aResonanceMask;
varying float vResonanceMask;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vResonanceMask = aResonanceMask;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTelegraph;
uniform float uHitFlash;
uniform float uResonance;
uniform vec3 uTelegraphColor;
uniform vec3 uHitFlashColor;
uniform vec3 uResonantGold;
uniform vec3 uResonantCyan;
varying float vResonanceMask;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
vec3 viewDir = normalize(vViewPosition);
float fresnel = pow(1.0 - clamp( abs(dot(normalize(normal), viewDir)), 0.0, 1.0 ), 2.2);
if (vResonanceMask > 0.01 && uResonance > 0.001) {
  vec3 harmonicTint = mix(uResonantGold, uResonantCyan, clamp((vResonanceMask - 0.5) * 2.0, 0.0, 1.0));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, harmonicTint, clamp(uResonance * 0.78 * vResonanceMask, 0.0, 0.92));
  gl_FragColor.rgb += harmonicTint * (uResonance * 0.28 * vResonanceMask);
} else if (uResonance > 0.001) {
  gl_FragColor.rgb += uResonantGold * (fresnel * uResonance * 0.16);
}
if (uTelegraph > 0.001) {
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uTelegraphColor, clamp(uTelegraph * (0.25 + 0.65 * fresnel), 0.0, 0.88));
}
if (uHitFlash > 0.001) {
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash * 0.88, 0.0, 0.95));
}
#include <dithering_fragment>`
      );
  };

  return mat;
}

export class ResonancePillarProp {
  public readonly root: THREE.Group;
  public readonly spec: ResonancePillarAssetSpec;
  public readonly bones: Record<ResonancePillarBoneName, THREE.Bone>;
  public readonly sockets: Record<ResonancePillarSocketName, THREE.Object3D>;

  private readonly restBonePositions: Record<ResonancePillarBoneName, THREE.Vector3>;
  private readonly uniforms: PillarUniforms;
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private state: ResonancePillarStateName = 'dormant';
  private resonanceWeight = 0;
  private pulseEnvelope = 0;
  private elapsedSec = 0;
  private facingYawRad = 0;

  constructor(customSpec?: DeepPartial<ResonancePillarAssetSpec>) {
    this.spec = deepMergeValue(DEFAULT_SPEC, customSpec);
    this.root = new THREE.Group();
    this.root.name = `prop_${this.spec.id}`;

    const p = this.spec.palette;
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uResonance: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(p.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(p.hitFlashTint) },
      uResonantGold: { value: new THREE.Color(p.grooveResonantGold) },
      uResonantCyan: { value: new THREE.Color(p.grooveResonantCyan) }
    };

    this.surfaceMaterial = createPillarMaterial(this.uniforms, false);
    this.cutEdgeMaterial = createPillarMaterial(this.uniforms, true);

    const boneMap = {} as Record<ResonancePillarBoneName, THREE.Bone>;
    const restMap = {} as Record<ResonancePillarBoneName, THREE.Vector3>;
    for (const bDef of this.spec.bones) {
      const bone = new THREE.Bone();
      bone.name = bDef.name;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bDef.name] = bone.position.clone();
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
    this.restBonePositions = restMap;

    const sockMap = {} as Record<ResonancePillarSocketName, THREE.Object3D>;
    for (const [sName, sDef] of Object.entries(this.spec.sockets) as Array<
      [ResonancePillarSocketName, ResonancePillarSocketDef]
    >) {
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      sockMap[sName] = anchor;
    }
    this.sockets = sockMap;

    this.assembleGeometry();
    this.setPillarState('dormant');
  }

  private trackGeometry(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.ownedGeometries.push(g);
    return g;
  }

  private assembleGeometry(): void {
    const p = this.spec.palette;
    const pr = this.spec.proportions;
    const mats = [this.surfaceMaterial, this.cutEdgeMaterial];
    const octRot = Math.PI / 8;

    const plinth = new PapercraftBuilder();
    const yL = pr.plinthLowerHeight;
    const yU = yL + pr.plinthUpperHeight;
    const lip = pr.paperEdgeThickness;
    plinth.addPrismFrustum(
      8,
      0,
      yL - lip,
      pr.plinthOuterRadius,
      pr.plinthOuterRadius * 0.96,
      octRot,
      [p.plinthDeepPurple, p.plinthMidPurple],
      null,
      p.plinthDeepPurple
    );
    plinth.addPrismFrustum(
      8,
      yL - lip,
      yL,
      pr.plinthOuterRadius * 0.97,
      pr.plinthOuterRadius * 0.95,
      octRot,
      [p.paperWhiteEdge],
      p.paperWhiteEdge,
      null,
      true
    );
    plinth.addPrismFrustum(
      8,
      yL,
      yU - lip,
      pr.plinthUpperRadius,
      pr.plinthUpperRadius * 0.94,
      octRot,
      [p.plinthMidPurple, p.shaftShadePurple],
      null,
      null
    );
    plinth.addPrismFrustum(
      8,
      yU - lip,
      yU,
      pr.plinthUpperRadius * 0.95,
      pr.plinthUpperRadius * 0.93,
      octRot,
      [p.paperWhiteEdge],
      p.paperWhiteEdge,
      null,
      true
    );
    plinth.addOrientedBox(0, 0.055, pr.plinthOuterRadius * 0.88, 0.26, 0.11, 0.14, p.plinthMidPurple, p.paperWhiteEdge, p.paperWhiteEdge);

    const plinthMesh = new THREE.Mesh(this.trackGeometry(plinth.build()), mats);
    plinthMesh.name = 'part_plinth_base';
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    this.bones.root_ground.add(plinthMesh);

    const shaft = new PapercraftBuilder();
    const hS = pr.shaftHeight;
    const midY = hS * 0.52;
    shaft.addPrismFrustum(
      8,
      0,
      midY,
      pr.shaftRadius * 1.03,
      pr.shaftRadius * 0.96,
      octRot,
      [p.shaftLightPurple, p.shaftMidPurple, p.shaftShadePurple, p.shaftMidPurple],
      null,
      p.plinthDeepPurple
    );
    shaft.addPrismFrustum(
      8,
      midY,
      midY + lip,
      pr.shaftRadius * 0.97,
      pr.shaftRadius * 0.97,
      octRot,
      [p.paperWhiteEdge],
      null,
      null,
      true
    );
    shaft.addPrismFrustum(
      8,
      midY + lip,
      hS,
      pr.shaftRadius * 0.96,
      pr.shaftRadius * 1.01,
      octRot,
      [p.shaftMidPurple, p.shaftLightPurple, p.shaftMidPurple, p.shaftShadePurple],
      p.shaftMidPurple,
      null
    );

    const fz = pr.shaftRadius * Math.cos(octRot) + 0.014;
    shaft.addOrientedBox(-0.072, hS * 0.50, fz, 0.028, hS * 0.72, 0.026, p.shaftLightPurple, p.paperWhiteEdge, p.paperWhiteEdge);
    shaft.addOrientedBox(0.072, hS * 0.50, fz, 0.028, hS * 0.72, 0.026, p.shaftLightPurple, p.paperWhiteEdge, p.paperWhiteEdge);
    shaft.addOrientedBox(0, hS * 0.44, fz + 0.004, 0.088, hS * 0.56, 0.022, p.grooveDormant, p.paperWhiteEdge, null, 0.82);
    shaft.addOrientedBox(-0.032, hS * 0.81, fz + 0.008, 0.024, 0.18, 0.024, p.bronzeClaspBright, p.paperWhiteEdge, null, 1.0);
    shaft.addOrientedBox(0.032, hS * 0.81, fz + 0.008, 0.024, 0.18, 0.024, p.bronzeClaspBright, p.paperWhiteEdge, null, 1.0);
    shaft.addOrientedBox(0, hS * 0.71, fz + 0.010, 0.10, 0.034, 0.028, p.bronzeClaspDark, p.bronzeClaspBright, null, 0.45);

    const bz = -(pr.shaftRadius * Math.cos(octRot) + 0.014);
    shaft.addOrientedBox(0, hS * 0.50, bz, 0.064, hS * 0.84, 0.024, p.plinthDeepPurple, p.paperWhiteEdge, p.paperWhiteEdge);
    shaft.addOrientedBox(0, hS * 0.26, bz - 0.012, 0.14, 0.042, 0.020, p.bronzeClaspDark, p.paperWhiteEdge);
    shaft.addOrientedBox(0, hS * 0.76, bz - 0.012, 0.14, 0.042, 0.020, p.bronzeClaspDark, p.paperWhiteEdge);

    const sx = pr.shaftRadius * Math.cos(octRot) + 0.010;
    shaft.addOrientedBox(-sx, hS * 0.52, 0, 0.020, hS * 0.44, 0.056, p.grooveDormant, p.paperWhiteEdge, null, 0.75);
    shaft.addOrientedBox(sx, hS * 0.52, 0, 0.020, hS * 0.44, 0.056, p.grooveDormant, p.paperWhiteEdge, null, 0.75);

    const shaftMesh = new THREE.Mesh(this.trackGeometry(shaft.build()), mats);
    shaftMesh.name = 'part_fluted_shaft';
    shaftMesh.castShadow = true;
    shaftMesh.receiveShadow = true;
    this.bones.shaft_body.add(shaftMesh);

    const collar = new PapercraftBuilder();
    const ch = pr.collarHeight;
    collar.addPrismFrustum(
      8,
      -ch * 0.5,
      ch * 0.5 - lip * 0.7,
      pr.collarRadius * 0.96,
      pr.collarRadius,
      octRot,
      [p.bronzeClaspBright, p.bronzeClaspDark],
      null,
      p.bronzeClaspDark,
      false,
      0.55
    );
    collar.addPrismFrustum(
      8,
      ch * 0.5 - lip * 0.7,
      ch * 0.5,
      pr.collarRadius * 1.01,
      pr.collarRadius * 0.98,
      octRot,
      [p.paperWhiteEdge],
      p.paperWhiteEdge,
      null,
      true,
      0.35
    );

    const collarMesh = new THREE.Mesh(this.trackGeometry(collar.build()), mats);
    collarMesh.name = 'part_acoustic_collar';
    collarMesh.castShadow = true;
    collarMesh.receiveShadow = true;
    this.bones.collar_ring.add(collarMesh);

    const cap = new PapercraftBuilder();
    const cH = pr.capitalHeight;
    const cMid = cH * 0.46;
    cap.addPrismFrustum(
      8,
      0,
      cMid - lip,
      pr.shaftRadius * 1.02,
      pr.capitalLowerRadius,
      octRot,
      [p.shaftMidPurple, p.plinthMidPurple],
      null,
      p.plinthDeepPurple
    );
    cap.addPrismFrustum(
      8,
      cMid - lip,
      cMid,
      pr.capitalLowerRadius * 1.01,
      pr.capitalLowerRadius,
      octRot,
      [p.paperWhiteEdge],
      p.paperWhiteEdge,
      null,
      true
    );
    cap.addPrismFrustum(
      8,
      cMid,
      cH - lip,
      pr.capitalLowerRadius * 0.96,
      pr.capitalUpperRadius,
      octRot,
      [p.shaftLightPurple, p.shaftMidPurple],
      null,
      null
    );
    cap.addPrismFrustum(
      8,
      cH - lip,
      cH,
      pr.capitalUpperRadius * 1.01,
      pr.capitalUpperRadius * 0.99,
      octRot,
      [p.paperWhiteEdge],
      p.shaftLightPurple,
      null,
      true
    );
    cap.addPrismFrustum(
      8,
      cH,
      cH + 0.045,
      0.16,
      0.11,
      octRot,
      [p.bronzeClaspBright, p.bronzeClaspDark],
      p.grooveDormant,
      null,
      false,
      0.90
    );

    const capMesh = new THREE.Mesh(this.trackGeometry(cap.build()), mats);
    capMesh.name = 'part_capital_crown';
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    this.bones.capital_crown.add(capMesh);
  }

  private resetBones(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[ResonancePillarBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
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

  public setPillarState(state: ResonancePillarStateName): void {
    this.state = state;
    this.setResonance(this.spec.states[state].resonance);
    this.applyHarmonicPose();
  }

  public getPillarState(): ResonancePillarStateName {
    return this.state;
  }

  public setResonance(weight: number): void {
    this.resonanceWeight = THREE.MathUtils.clamp(weight, 0, 1);
    this.uniforms.uResonance.value = this.resonanceWeight;
    this.applyHarmonicPose();
  }

  public getResonance(): number {
    return this.resonanceWeight;
  }

  public triggerPulse(intensity = 1): void {
    this.pulseEnvelope = THREE.MathUtils.clamp(intensity, 0, 1);
    if (this.resonanceWeight < 0.5) {
      this.setResonance(Math.max(this.resonanceWeight, 0.75 * this.pulseEnvelope));
    }
    this.applyHarmonicPose();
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

  public update(dtSec: number): void {
    const dt = Math.max(0, dtSec);
    this.elapsedSec += dt;
    if (this.pulseEnvelope > 0.001) {
      this.pulseEnvelope *= Math.exp(-dt * 3.4);
      if (this.pulseEnvelope < 0.001) this.pulseEnvelope = 0;
    }
    this.applyHarmonicPose();
  }

  private applyHarmonicPose(): void {
    this.resetBones();
    const eff = Math.max(this.resonanceWeight, this.pulseEnvelope);
    if (eff <= 0.001) return;

    const cfg = this.spec.states[this.state];
    const hz = Math.max(4.5, cfg.vibrationHz || 8.0);
    const phase = this.elapsedSec * hz * Math.PI * 2;
    const amp = (cfg.vibrationAmp || 0.01) * eff + 0.012 * this.pulseEnvelope;

    this.bones.collar_ring.position.y = this.restBonePositions.collar_ring.y + 0.028 * eff + Math.sin(phase) * amp;
    this.bones.collar_ring.rotation.y = Math.sin(phase * 0.5) * 0.06 * eff;
    const radialPulse = 1 + 0.045 * eff + Math.cos(phase) * 0.018 * eff;
    this.bones.collar_ring.scale.set(radialPulse, 1, radialPulse);

    this.bones.capital_crown.position.y = this.restBonePositions.capital_crown.y + 0.016 * eff + Math.sin(phase - 0.8) * amp * 0.65;
    this.bones.shaft_body.scale.set(1 + Math.sin(phase) * 0.008 * eff, 1, 1 + Math.sin(phase) * 0.008 * eff);
  }

  public getNavigationProxy(): PillarNavigationProxy {
    return {
      ...this.spec.navigationProxy,
      activeState: this.state,
      resonanceWeight: this.resonanceWeight
    };
  }

  public getSocketWorldPosition(socket: ResonancePillarSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createResonancePillarProp(
  customSpec?: DeepPartial<ResonancePillarAssetSpec>
): ResonancePillarProp {
  return new ResonancePillarProp(customSpec);
}
