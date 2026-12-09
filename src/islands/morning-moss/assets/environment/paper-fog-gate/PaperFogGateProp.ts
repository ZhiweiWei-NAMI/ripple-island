import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type PaperFogGateStateName = 'dense' | 'thinning' | 'dispersed';

export type PaperFogGateSocketName =
  | 'ground'
  | 'fogCenter'
  | 'windTarget'
  | 'leafPileLeft'
  | 'leafPileRight'
  | 'pathEntry'
  | 'pathExit';

export type PaperFogGateBoneName =
  | 'root_ground'
  | 'wind_center'
  | 'fog_front_l'
  | 'fog_front_r'
  | 'fog_mid_l'
  | 'fog_back_r'
  | 'leaf_pile_l'
  | 'leaf_pile_r'
  | 'leaf_pile_c';

export interface PaperFogGateBoneDef {
  name: string;
  parent: string | null;
  position: [number, number, number];
}

export interface PaperFogGateSocketDef {
  bone: PaperFogGateBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface PaperFogGateAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  slotCode: string;
  displayName: string;
  island: string;
  category: string;
  room: string;
  coordinateSystem: {
    up: string;
    forward: string;
    right: string;
    groundY: number;
    unit: string;
  };
  palette: Record<string, string>;
  proportions: {
    corridorClearWidth: number;
    pillarCenterOffsetX: number;
    pillarHeightLeft: number;
    pillarHeightRight: number;
    fogSpanLength: number;
    fogLayerHeights: [number, number, number, number];
    fogLayerZOffsets: [number, number, number, number];
    fogPleatDepth: number;
    paperEdgeThickness: number;
    minGroundClearanceY: number;
    fogBaseOpacity: number;
    fogDispersedOpacity: number;
    passableDispersionThreshold: number;
  };
  bones: PaperFogGateBoneDef[];
  sockets: Record<PaperFogGateSocketName, PaperFogGateSocketDef>;
  states: Record<
    PaperFogGateStateName,
    {
      dispersion: number;
      swayAmpRad: number;
      swayHz: number;
    }
  >;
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

export interface FogGateNavigationBlocker {
  id: string;
  active: boolean;
  min: [number, number, number];
  max: [number, number, number];
}

export interface FogGateNavigationProxy {
  state: PaperFogGateStateName;
  dispersion: number;
  passable: boolean;
  centralBarrierActive: boolean;
  corridorWidth: number;
  corridorEffectiveClearWidth: number;
  corridor: {
    entry: [number, number, number];
    exit: [number, number, number];
    width: number;
  };
  blockers: ReadonlyArray<FogGateNavigationBlocker>;
}

export interface FogGateBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
  drawCalls: number;
}

const DEFAULT_SPEC = assetSpecJson as unknown as PaperFogGateAssetSpec;

interface FogShaderUniforms {
  uWindShimmer: { value: number };
  uShimmerColor: { value: THREE.Color };
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function deepMergeValue<T>(base: T, override: unknown): T {
  if (override === undefined || override === null) {
    if (Array.isArray(base)) {
      return base.map((item) => deepMergeValue(item, undefined)) as unknown as T;
    }
    if (isPlainRecord(base)) {
      const copy: Record<string, unknown> = {};
      for (const k of Object.keys(base)) {
        copy[k] = deepMergeValue(base[k], undefined);
      }
      return copy as T;
    }
    return base;
  }

  if (Array.isArray(base)) {
    if (!Array.isArray(override)) {
      return base.map((item) => deepMergeValue(item, undefined)) as unknown as T;
    }
    return base.map((elem, idx) =>
      idx < override.length ? deepMergeValue(elem, override[idx]) : deepMergeValue(elem, undefined)
    ) as unknown as T;
  }

  if (isPlainRecord(base)) {
    if (!isPlainRecord(override)) {
      return deepMergeValue(base, undefined);
    }
    const out: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(base), ...Object.keys(override)]);
    for (const k of keys) {
      if (k in base) {
        out[k] = deepMergeValue(base[k], override[k]);
      } else if (override[k] !== undefined) {
        out[k] = override[k];
      }
    }
    return out as T;
  }

  return (typeof override === typeof base && !Number.isNaN(override) ? override : base) as T;
}

function resolvePaperFogGateSpec(custom?: DeepPartial<PaperFogGateAssetSpec>): PaperFogGateAssetSpec {
  const merged = deepMergeValue(DEFAULT_SPEC, custom);

  const explicitBones = new Map<string, DeepPartial<PaperFogGateBoneDef>>();
  if (custom?.bones) {
    for (const b of custom.bones) {
      if (b && typeof b.name === 'string') {
        explicitBones.set(b.name, b);
      }
    }
  }

  merged.bones = DEFAULT_SPEC.bones.map((baseBone) => {
    const ov = explicitBones.get(baseBone.name);
    const pos: [number, number, number] = ov?.position
      ? [
          typeof ov.position[0] === 'number' && Number.isFinite(ov.position[0]) ? ov.position[0] : baseBone.position[0],
          typeof ov.position[1] === 'number' && Number.isFinite(ov.position[1]) ? ov.position[1] : baseBone.position[1],
          typeof ov.position[2] === 'number' && Number.isFinite(ov.position[2]) ? ov.position[2] : baseBone.position[2]
        ]
      : [baseBone.position[0], baseBone.position[1], baseBone.position[2]];

    return {
      name: baseBone.name,
      parent: ov && ov.parent !== undefined ? ov.parent : baseBone.parent,
      position: pos
    };
  });

  return merged;
}

class TwoGroupGeometryBuilder {
  private readonly g0Pos: number[] = [];
  private readonly g0Col: number[] = [];
  private readonly g1Pos: number[] = [];
  private readonly g1Col: number[] = [];
  private readonly _ab = new THREE.Vector3();
  private readonly _ac = new THREE.Vector3();
  private readonly _n = new THREE.Vector3();

  public addTri(
    group: 0 | 1,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
    expectedOutward: THREE.Vector3
  ): void {
    this._ab.subVectors(b, a);
    this._ac.subVectors(c, a);
    this._n.crossVectors(this._ab, this._ac);
    if (this._n.lengthSq() <= 1e-12) {
      return;
    }
    const pArr = group === 0 ? this.g0Pos : this.g1Pos;
    const cArr = group === 0 ? this.g0Col : this.g1Col;

    if (this._n.dot(expectedOutward) >= 0) {
      pArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      cArr.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    } else {
      pArr.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      cArr.push(ca.r, ca.g, ca.b, cc.r, cc.g, cc.b, cb.r, cb.g, cb.b);
    }
  }

  public addQuad(
    group: 0 | 1,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    col: THREE.Color,
    expectedOutward: THREE.Vector3
  ): void {
    this.addTri(group, a, b, c, col, col, col, expectedOutward);
    this.addTri(group, a, c, d, col, col, col, expectedOutward);
  }

  public addGradQuad(
    group: 0 | 1,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    colBot: THREE.Color,
    colTop: THREE.Color,
    expectedOutward: THREE.Vector3
  ): void {
    this.addTri(group, a, b, c, colBot, colBot, colTop, expectedOutward);
    this.addTri(group, a, c, d, colBot, colTop, colTop, expectedOutward);
  }

  public build(): THREE.BufferGeometry {
    const g0Count = this.g0Pos.length / 3;
    const g1Count = this.g1Pos.length / 3;
    const pos = new Float32Array(this.g0Pos.length + this.g1Pos.length);
    pos.set(this.g0Pos, 0);
    pos.set(this.g1Pos, this.g0Pos.length);

    const col = new Float32Array(this.g0Col.length + this.g1Col.length);
    col.set(this.g0Col, 0);
    col.set(this.g1Col, this.g0Col.length);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.deleteAttribute('uv');
    geom.clearGroups();
    if (g1Count > 0) {
      if (g0Count > 0) {
        geom.addGroup(0, g0Count, 0);
      }
      geom.addGroup(g0Count, g1Count, 1);
    }
    geom.computeVertexNormals();
    return geom;
  }
}

/**
 * Merges multiple static geometries on the same bone into a single <=2-group BufferGeometry,
 * clearing legacy primitive sub-groups to minimize draw calls.
 */
function mergeTwoGroupGeometries(
  parts: Array<{ geom: THREE.BufferGeometry; matrix?: THREE.Matrix4 }>
): THREE.BufferGeometry {
  const g0Pos: number[] = [];
  const g0Col: number[] = [];
  const g1Pos: number[] = [];
  const g1Col: number[] = [];
  const v = new THREE.Vector3();

  for (const part of parts) {
    const g = part.geom.index ? part.geom.toNonIndexed() : part.geom;
    const posAttr = g.getAttribute('position');
    const colAttr = g.getAttribute('color');
    const groups =
      g.groups.length > 0 ? g.groups : [{ start: 0, count: posAttr.count, materialIndex: 0 }];

    for (const grp of groups) {
      const dstPos = grp.materialIndex === 1 ? g1Pos : g0Pos;
      const dstCol = grp.materialIndex === 1 ? g1Col : g0Col;
      const end = Math.min(posAttr.count, grp.start + grp.count);
      for (let i = grp.start; i < end; i++) {
        v.fromBufferAttribute(posAttr, i);
        if (part.matrix) {
          v.applyMatrix4(part.matrix);
        }
        dstPos.push(v.x, v.y, v.z);
        if (colAttr) {
          dstCol.push(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i));
        } else {
          dstCol.push(1, 1, 1);
        }
      }
    }
    if (g !== part.geom) g.dispose();
    part.geom.dispose();
  }

  const pos = new Float32Array(g0Pos.length + g1Pos.length);
  pos.set(g0Pos, 0);
  pos.set(g1Pos, g0Pos.length);

  const col = new Float32Array(g0Col.length + g1Col.length);
  col.set(g0Col, 0);
  col.set(g1Col, g0Col.length);

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.deleteAttribute('uv');
  out.clearGroups();
  const c0 = g0Pos.length / 3;
  const c1 = g1Pos.length / 3;
  if (c1 > 0) {
    if (c0 > 0) out.addGroup(0, c0, 0);
    out.addGroup(c0, c1, 1);
  }
  out.computeVertexNormals();
  return out;
}

function createFogGateMaterial(
  uniforms: FogShaderUniforms,
  opts: {
    cacheKey: string;
    transparent: boolean;
    opacity: number;
    roughness: number;
    emissiveHex: number;
    emissiveIntensity: number;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
    roughness: opts.roughness,
    metalness: 0.02,
    transparent: opts.transparent,
    opacity: opts.opacity,
    depthWrite: !opts.transparent,
    emissive: new THREE.Color(opts.emissiveHex),
    emissiveIntensity: opts.emissiveIntensity
  });

  mat.userData.fogUniforms = uniforms;
  mat.customProgramCacheKey = () => opts.cacheKey;

  mat.onBeforeCompile = (shader) => {
    const u = (mat.userData.fogUniforms as FogShaderUniforms | undefined) ?? uniforms;
    shader.uniforms.uWindShimmer = u.uWindShimmer;
    shader.uniforms.uShimmerColor = u.uShimmerColor;

    shader.fragmentShader =
      `
      uniform float uWindShimmer;
      uniform vec3 uShimmerColor;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      if (uWindShimmer > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 1.85);
        gl_FragColor.rgb += uShimmerColor * rim * clamp(uWindShimmer, 0.0, 1.0) * 0.45;
      }
      #include <dithering_fragment>
      `
    );
  };

  return mat;
}

function appendChiseledReefBlock(
  builder: TwoGroupGeometryBuilder,
  center: THREE.Vector3,
  rx: number,
  rz: number,
  baseY: number,
  height: number,
  taper: number,
  yawOffset: number,
  colTop: THREE.Color,
  colMid: THREE.Color,
  colDark: THREE.Color
): void {
  const segs = 5;
  const ring0: THREE.Vector3[] = [];
  const ring1: THREE.Vector3[] = [];

  for (let i = 0; i < segs; i++) {
    const a = yawOffset + (i / segs) * Math.PI * 2;
    const asym = i % 2 === 0 ? 1.05 : 0.91;
    const sx = Math.sin(a) * asym;
    const cz = Math.cos(a) * asym;
    ring0.push(new THREE.Vector3(center.x + sx * rx, baseY, center.z + cz * rz));
    ring1.push(
      new THREE.Vector3(
        center.x + sx * rx * taper,
        baseY + height,
        center.z + cz * rz * taper
      )
    );
  }

  const botC = new THREE.Vector3(center.x, baseY, center.z);
  const topC = new THREE.Vector3(center.x, baseY + height + 0.014, center.z);
  const midC = new THREE.Vector3(center.x, baseY + height * 0.5, center.z);
  const down = new THREE.Vector3(0, -1, 0);
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const wallOut = new THREE.Vector3()
      .addVectors(ring1[i], ring1[ni])
      .multiplyScalar(0.5)
      .sub(midC)
      .setY(0.22)
      .normalize();
    const sun = THREE.MathUtils.clamp(0.5 + 0.45 * wallOut.z + 0.2 * wallOut.x, 0, 1);
    const sideCol = colDark.clone().lerp(colMid, 0.35 + 0.65 * sun);
    const topFacetCol = colMid.clone().lerp(colTop, 0.42 + 0.5 * sun);

    builder.addTri(0, botC, ring0[ni], ring0[i], colDark, colDark, colDark, down);
    builder.addQuad(0, ring0[i], ring0[ni], ring1[ni], ring1[i], sideCol, wallOut);
    builder.addTri(0, topC, ring1[i], ring1[ni], colTop, topFacetCol, topFacetCol, up);
  }
}

function appendOrigamiMossPad(
  builder: TwoGroupGeometryBuilder,
  center: THREE.Vector3,
  rx: number,
  rz: number,
  thickness: number,
  yawOffset: number,
  colBright: THREE.Color,
  colMid: THREE.Color,
  colDeep: THREE.Color,
  colCutEdge: THREE.Color
): void {
  const segs = 5;
  const botRing: THREE.Vector3[] = [];
  const topRing: THREE.Vector3[] = [];

  for (let i = 0; i < segs; i++) {
    const a = yawOffset + (i / segs) * Math.PI * 2;
    const lobe = i % 2 === 0 ? 1.06 : 0.88;
    const sx = Math.sin(a) * rx * lobe;
    const cz = Math.cos(a) * rz * lobe;
    const droop = i % 2 === 0 ? -0.012 : 0.004;
    botRing.push(new THREE.Vector3(center.x + sx, center.y + droop, center.z + cz));
    topRing.push(new THREE.Vector3(center.x + sx * 0.96, center.y + thickness + droop, center.z + cz * 0.96));
  }

  const apex = new THREE.Vector3(center.x, center.y + thickness + 0.036, center.z);
  const baseC = new THREE.Vector3(center.x, center.y, center.z);
  const down = new THREE.Vector3(0, -1, 0);
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const edgeOut = new THREE.Vector3()
      .addVectors(botRing[i], botRing[ni])
      .multiplyScalar(0.5)
      .sub(baseC)
      .setY(0.08)
      .normalize();
    const topCol = i % 2 === 0 ? colBright : colMid;

    builder.addTri(0, baseC, botRing[ni], botRing[i], colDeep, colDeep, colDeep, down);
    builder.addQuad(0, botRing[i], botRing[ni], topRing[ni], topRing[i], colCutEdge, edgeOut);
    builder.addTri(0, apex, topRing[i], topRing[ni], colBright, topCol, topCol, up);
  }
}

function appendFoldedOrigamiLeaf(
  builder: TwoGroupGeometryBuilder,
  pos: THREE.Vector3,
  length: number,
  width: number,
  yawRad: number,
  pitchRad: number,
  rollRad: number,
  colLeafA: THREE.Color,
  colLeafB: THREE.Color,
  colEdge: THREE.Color
): void {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitchRad, yawRad, rollRad, 'YXZ'));
  const xf = (x: number, y: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z).applyQuaternion(q).add(pos);

  const halfL = length * 0.5;
  const halfW = width * 0.5;
  const dihedralY = width * 0.16;
  const thick = 0.0055;

  const tailTop = xf(0, thick, -halfL);
  const tipTop = xf(0, thick * 1.1, halfL);
  const wingLTop = xf(-halfW, dihedralY + thick, -halfL * 0.06);
  const wingRTop = xf(halfW, dihedralY + thick, -halfL * 0.06);

  const tailBot = xf(0, 0, -halfL);
  const tipBot = xf(0, 0, halfL);
  const wingLBot = xf(-halfW, dihedralY, -halfL * 0.06);
  const wingRBot = xf(halfW, dihedralY, -halfL * 0.06);

  const upDir = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const downDir = upDir.clone().negate();
  const leftOut = new THREE.Vector3(-1, 0.2, 0).applyQuaternion(q).normalize();
  const rightOut = new THREE.Vector3(1, 0.2, 0).applyQuaternion(q).normalize();

  // Crisp dihedral V-folded upper facets
  builder.addTri(0, tailTop, tipTop, wingLTop, colLeafA, colLeafB, colLeafB, upDir);
  builder.addTri(0, tailTop, wingRTop, tipTop, colLeafB, colLeafA, colLeafA, upDir);

  // Under-leaf faces
  builder.addTri(0, tailBot, wingLBot, tipBot, colLeafB, colLeafB, colLeafB, downDir);
  builder.addTri(0, tailBot, tipBot, wingRBot, colLeafB, colLeafB, colLeafB, downDir);

  // Crisp #FAF6EE paper-white cut edges along leaf perimeter
  builder.addQuad(0, tailTop, wingLTop, wingLBot, tailBot, colEdge, leftOut);
  builder.addQuad(0, wingLTop, tipTop, tipBot, wingLBot, colEdge, leftOut);
  builder.addQuad(0, tipTop, wingRTop, wingRBot, tipBot, colEdge, rightOut);
  builder.addQuad(0, wingRTop, tailTop, tailBot, wingRBot, colEdge, rightOut);
}

function buildPillarsAndThresholdGeometry(spec: PaperFogGateAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;
  const minY = Math.max(0.0025, prop.minGroundClearanceY);
  const builder = new TwoGroupGeometryBuilder();

  const colStoneL = new THREE.Color(p.reefStoneLight);
  const colStoneM = new THREE.Color(p.reefStoneMid);
  const colStoneD = new THREE.Color(p.reefStoneDark);
  const colMossB = new THREE.Color(p.mossBright);
  const colMossM = new THREE.Color(p.mossMid);
  const colMossD = new THREE.Color(p.mossDeep);
  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const colGold = new THREE.Color(p.leafDryGold);
  const colBrown = new THREE.Color(p.leafWarmBrown);
  const colRusset = new THREE.Color(p.leafRusset);
  const colLeafGreen = new THREE.Color(p.leafMossGreen);

  const px = prop.pillarCenterOffsetX;

  // Left reef boundary stones + double layered origami moss caps
  appendChiseledReefBlock(
    builder,
    new THREE.Vector3(-px, 0, 0.04),
    0.34,
    0.38,
    minY,
    prop.pillarHeightLeft * 0.88,
    0.82,
    0.22,
    colStoneL,
    colStoneM,
    colStoneD
  );
  appendChiseledReefBlock(
    builder,
    new THREE.Vector3(-px + 0.24, 0, -0.24),
    0.22,
    0.24,
    minY,
    prop.pillarHeightLeft * 0.46,
    0.86,
    0.75,
    colStoneL,
    colStoneM,
    colStoneD
  );
  appendOrigamiMossPad(
    builder,
    new THREE.Vector3(-px, prop.pillarHeightLeft * 0.88, 0.04),
    0.31,
    0.34,
    0.042,
    0.22,
    colMossB,
    colMossM,
    colMossD,
    colEdge
  );
  appendOrigamiMossPad(
    builder,
    new THREE.Vector3(-px + 0.24, prop.pillarHeightLeft * 0.46, -0.24),
    0.2,
    0.22,
    0.034,
    0.75,
    colMossB,
    colMossM,
    colMossD,
    colEdge
  );

  // Right reef boundary stones + double layered origami moss caps
  appendChiseledReefBlock(
    builder,
    new THREE.Vector3(px, 0, -0.04),
    0.35,
    0.36,
    minY,
    prop.pillarHeightRight * 0.88,
    0.82,
    -0.34,
    colStoneL,
    colStoneM,
    colStoneD
  );
  appendChiseledReefBlock(
    builder,
    new THREE.Vector3(px - 0.22, 0, 0.26),
    0.22,
    0.23,
    minY,
    prop.pillarHeightRight * 0.48,
    0.86,
    -0.8,
    colStoneL,
    colStoneM,
    colStoneD
  );
  appendOrigamiMossPad(
    builder,
    new THREE.Vector3(px, prop.pillarHeightRight * 0.88, -0.04),
    0.32,
    0.33,
    0.042,
    -0.34,
    colMossB,
    colMossM,
    colMossD,
    colEdge
  );
  appendOrigamiMossPad(
    builder,
    new THREE.Vector3(px - 0.22, prop.pillarHeightRight * 0.48, 0.26),
    0.2,
    0.21,
    0.034,
    -0.8,
    colMossB,
    colMossM,
    colMossD,
    colEdge
  );

  // Low trail stepping stones framing the path threshold
  appendChiseledReefBlock(
    builder,
    new THREE.Vector3(-0.62, 0, 0.42),
    0.18,
    0.13,
    minY,
    0.026,
    0.92,
    0.15,
    colStoneL,
    colStoneM,
    colStoneD
  );
  appendChiseledReefBlock(
    builder,
    new THREE.Vector3(0.58, 0, -0.4),
    0.19,
    0.14,
    minY,
    0.026,
    0.92,
    -0.25,
    colStoneL,
    colStoneM,
    colStoneD
  );

  // Permanent roadside leaf accents nestled against the mossy boundary stones
  appendFoldedOrigamiLeaf(
    builder,
    new THREE.Vector3(-px + 0.34, minY + 0.018, 0.26),
    0.22,
    0.13,
    0.55,
    0.08,
    -0.12,
    colGold,
    colBrown,
    colEdge
  );
  appendFoldedOrigamiLeaf(
    builder,
    new THREE.Vector3(-px + 0.28, minY + 0.032, 0.16),
    0.19,
    0.12,
    1.25,
    0.14,
    0.1,
    colLeafGreen,
    colMossM,
    colEdge
  );
  appendFoldedOrigamiLeaf(
    builder,
    new THREE.Vector3(px - 0.34, minY + 0.018, -0.22),
    0.22,
    0.13,
    -0.65,
    0.09,
    0.12,
    colRusset,
    colBrown,
    colEdge
  );
  appendFoldedOrigamiLeaf(
    builder,
    new THREE.Vector3(px - 0.28, minY + 0.034, -0.1),
    0.19,
    0.12,
    -1.35,
    0.14,
    -0.08,
    colGold,
    colLeafGreen,
    colEdge
  );

  return builder.build();
}

function buildLeafPileClusterGeometry(
  spec: PaperFogGateAssetSpec,
  variant: 0 | 1 | 2
): THREE.BufferGeometry {
  const p = spec.palette;
  const builder = new TwoGroupGeometryBuilder();
  const colGold = new THREE.Color(p.leafDryGold);
  const colBrown = new THREE.Color(p.leafWarmBrown);
  const colRusset = new THREE.Color(p.leafRusset);
  const colGreen = new THREE.Color(p.leafMossGreen);
  const colMoss = new THREE.Color(p.mossMid);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const presets: Array<
    Array<{
      x: number;
      y: number;
      z: number;
      len: number;
      wid: number;
      yaw: number;
      pitch: number;
      roll: number;
      c1: THREE.Color;
      c2: THREE.Color;
    }>
  > = [
    [
      { x: -0.13, y: 0.018, z: 0.06, len: 0.38, wid: 0.23, yaw: 0.35, pitch: 0.05, roll: -0.08, c1: colBrown, c2: colRusset },
      { x: 0.12, y: 0.024, z: -0.07, len: 0.36, wid: 0.22, yaw: -0.75, pitch: 0.07, roll: 0.1, c1: colGold, c2: colBrown },
      { x: -0.02, y: 0.052, z: 0.02, len: 0.33, wid: 0.20, yaw: 1.32, pitch: 0.12, roll: -0.11, c1: colGreen, c2: colMoss },
      { x: 0.05, y: 0.078, z: 0.06, len: 0.28, wid: 0.17, yaw: -0.15, pitch: 0.15, roll: 0.13, c1: colGold, c2: colRusset }
    ],
    [
      { x: 0.13, y: 0.018, z: -0.05, len: 0.38, wid: 0.23, yaw: -0.42, pitch: 0.05, roll: 0.08, c1: colRusset, c2: colBrown },
      { x: -0.11, y: 0.024, z: 0.07, len: 0.35, wid: 0.21, yaw: 0.88, pitch: 0.08, roll: -0.1, c1: colGreen, c2: colMoss },
      { x: 0.03, y: 0.052, z: 0.0, len: 0.33, wid: 0.20, yaw: -1.42, pitch: 0.13, roll: 0.11, c1: colGold, c2: colBrown },
      { x: -0.04, y: 0.078, z: -0.05, len: 0.28, wid: 0.17, yaw: 0.28, pitch: 0.15, roll: -0.11, c1: colBrown, c2: colGold }
    ],
    [
      { x: -0.11, y: 0.018, z: 0.03, len: 0.36, wid: 0.22, yaw: 0.62, pitch: 0.06, roll: -0.07, c1: colGold, c2: colBrown },
      { x: 0.12, y: 0.022, z: -0.03, len: 0.34, wid: 0.20, yaw: -0.94, pitch: 0.07, roll: 0.09, c1: colRusset, c2: colBrown },
      { x: 0.0, y: 0.05, z: 0.02, len: 0.31, wid: 0.19, yaw: 0.1, pitch: 0.13, roll: -0.09, c1: colGreen, c2: colGold }
    ]
  ];

  for (const lf of presets[variant]) {
    appendFoldedOrigamiLeaf(
      builder,
      new THREE.Vector3(lf.x, lf.y, lf.z),
      lf.len,
      lf.wid,
      lf.yaw,
      lf.pitch,
      lf.roll,
      lf.c1,
      lf.c2,
      colEdge
    );
  }
  return builder.build();
}

/**
 * Builds one accordion-pleated wavy feathered paper-fog curtain rooted at its outer stone hinge (x = 0)
 * and extending inward toward the center corridor (spanSign = +1 from left stone, -1 from right stone).
 * Group 0: crisp #FAF6EE opaque die-cut paper wave crest & feathered outer deckle border.
 * Group 1: semi-transparent vellum mist screen (#EEF6F5 / #CFE4E4) with paper-fiber fold relief.
 */
function buildWavyPaperFogCurtainGeometry(
  spec: PaperFogGateAssetSpec,
  spanSign: 1 | -1,
  spanLen: number,
  peakHeight: number,
  wavePhase: number
): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;
  const builder = new TwoGroupGeometryBuilder();

  const colIce = new THREE.Color(p.fogIceWhite);
  const colMist = new THREE.Color(p.fogMistCyan);
  const colAqua = new THREE.Color(p.fogDeepAqua);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const nStations = 5; // 4 accordion wave panels
  const halfT = Math.max(0.004, prop.paperEdgeThickness * 0.65);
  const deckleBandH = 0.034;

  const botF: THREE.Vector3[] = [];
  const botB: THREE.Vector3[] = [];
  const midF: THREE.Vector3[] = [];
  const midB: THREE.Vector3[] = [];
  const topF: THREE.Vector3[] = [];
  const topB: THREE.Vector3[] = [];

  for (let i = 0; i < nStations; i++) {
    const u = i / (nStations - 1);
    const x = spanSign * u * spanLen;
    // Accordion fiber fold along Z + gentle organic sweep
    const pleatZ = (i % 2 === 0 ? 1 : -1) * prop.fogPleatDepth + Math.sin(u * Math.PI + wavePhase) * 0.022;

    // Billowing wave-feathered paper-cut silhouette (higher rounded center crests, gentle tapered ends)
    const archEnvelope = 0.74 + 0.26 * Math.sin(u * Math.PI * 0.88 + 0.12);
    const waveRipple = 1.0 + 0.11 * Math.sin(u * Math.PI * 2.1 + wavePhase);
    const hTop = Math.max(0.28, peakHeight * archEnvelope * waveRipple);
    const hBot = 0.012 + 0.036 * Math.pow(Math.sin(u * Math.PI), 0.8) + (i % 2 === 0 ? 0.008 : 0.0);
    const hMid = Math.max(hBot + 0.06, hTop - deckleBandH);

    botF.push(new THREE.Vector3(x, hBot, pleatZ + halfT));
    botB.push(new THREE.Vector3(x, hBot, pleatZ - halfT));
    midF.push(new THREE.Vector3(x, hMid, pleatZ + halfT));
    midB.push(new THREE.Vector3(x, hMid, pleatZ - halfT));
    topF.push(new THREE.Vector3(x, hTop, pleatZ + halfT * 1.15));
    topB.push(new THREE.Vector3(x, hTop, pleatZ - halfT * 1.15));
  }

  const fwd = new THREE.Vector3(0, 0, 1);
  const back = new THREE.Vector3(0, 0, -1);
  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);

  for (let i = 0; i < nStations - 1; i++) {
    const pleatShade = i % 2 === 0 ? 0.0 : 0.28;
    const cLow = colAqua.clone().lerp(colMist, 0.5 - pleatShade * 0.4);
    const cHigh = colMist.clone().lerp(colIce, 0.82 - pleatShade * 0.35);

    // Group 1: Translucent vellum tracing-paper mist body (front, back & lower feather edge)
    builder.addGradQuad(1, botF[i], botF[i + 1], midF[i + 1], midF[i], cLow, cHigh, fwd);
    builder.addGradQuad(1, botB[i + 1], botB[i], midB[i], midB[i + 1], cLow, cHigh, back);
    builder.addQuad(1, botB[i], botF[i], botF[i + 1], botB[i + 1], cLow, down);

    // Group 0: Crisp opaque #FAF6EE warm paper-white die-cut wave crest border
    const crestCol = i % 2 === 0 ? colEdge : colEdge.clone().lerp(colIce, 0.25);
    builder.addQuad(0, midF[i], midF[i + 1], topF[i + 1], topF[i], crestCol, fwd);
    builder.addQuad(0, midB[i + 1], midB[i], topB[i], topB[i + 1], crestCol, back);
    builder.addQuad(0, topF[i], topF[i + 1], topB[i + 1], topB[i], colEdge, up);
  }

  // Start & feathered outer tip paper cut edges (Group 0)
  const startOut = new THREE.Vector3(-spanSign, 0, 0);
  const endOut = new THREE.Vector3(spanSign, 0, 0);
  const last = nStations - 1;
  builder.addQuad(0, botB[0], topB[0], topF[0], botF[0], colEdge, startOut);
  builder.addQuad(0, botF[last], topF[last], topB[last], botB[last], colEdge, endOut);

  return builder.build();
}

export class PaperFogGateProp {
  public readonly spec: PaperFogGateAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<PaperFogGateBoneName, THREE.Bone>;
  public readonly sockets: Record<PaperFogGateSocketName, THREE.Object3D>;
  public readonly opaquePaperMaterial: THREE.MeshStandardMaterial;
  public readonly vellumFogMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<PaperFogGateBoneName, THREE.Vector3>;
  private readonly uniforms: FogShaderUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private fogState: PaperFogGateStateName = 'dense';
  private dispersion = 0;
  private elapsedSec = 0;

  constructor(customSpec?: DeepPartial<PaperFogGateAssetSpec>) {
    this.spec = resolvePaperFogGateSpec(customSpec);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uWindShimmer: { value: 0 },
      uShimmerColor: { value: new THREE.Color(this.spec.palette.windShimmer) }
    };

    this.opaquePaperMaterial = createFogGateMaterial(this.uniforms, {
      cacheKey: 'morning-moss-paper-fog-opaque-v1',
      transparent: false,
      opacity: 1.0,
      roughness: 0.89,
      emissiveHex: 0x241f1a,
      emissiveIntensity: 0.16
    });
    this.opaquePaperMaterial.name = 'paper_fog_gate_opaque';

    this.vellumFogMaterial = createFogGateMaterial(this.uniforms, {
      cacheKey: 'morning-moss-paper-fog-vellum-v1',
      transparent: true,
      opacity: this.spec.proportions.fogBaseOpacity,
      roughness: 0.82,
      emissiveHex: 0x9ec4c4,
      emissiveIntensity: 0.34
    });
    this.vellumFogMaterial.name = 'paper_fog_gate_vellum';

    const boneMap = {} as Record<PaperFogGateBoneName, THREE.Bone>;
    const restMap = {} as Record<PaperFogGateBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as PaperFogGateBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as PaperFogGateBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<PaperFogGateSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as PaperFogGateSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assembleParts();
    this.setFogState('dense');
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    this.ownedGeometries.push(geom);
    return geom;
  }

  private assembleParts(): void {
    const prop = this.spec.proportions;
    const twoMats = [this.opaquePaperMaterial, this.vellumFogMaterial];

    // 1. Merged mossy reef boundary pillars + threshold stones + roadside leaf banks (1 group)
    const pillarsGeom = this.trackGeometry(
      mergeTwoGroupGeometries([{ geom: buildPillarsAndThresholdGeometry(this.spec) }])
    );
    const pillarsMesh = new THREE.Mesh(pillarsGeom, this.opaquePaperMaterial);
    pillarsMesh.name = 'part_moss_pillars_and_banks';
    pillarsMesh.castShadow = true;
    pillarsMesh.receiveShadow = true;
    this.bones.root_ground.add(pillarsMesh);

    // 2-5. Four staggered overlapping wavy feathered paper-fog screens (2 groups each)
    const curtainSpecs: Array<{
      bone: PaperFogGateBoneName;
      name: string;
      sign: 1 | -1;
      spanScale: number;
      heightIdx: 0 | 1 | 2 | 3;
      phase: number;
    }> = [
      { bone: 'fog_front_l', name: 'part_fog_curtain_front_l', sign: 1, spanScale: 0.96, heightIdx: 0, phase: 0.2 },
      { bone: 'fog_front_r', name: 'part_fog_curtain_front_r', sign: -1, spanScale: 0.98, heightIdx: 1, phase: 1.4 },
      { bone: 'fog_mid_l', name: 'part_fog_curtain_mid_l', sign: 1, spanScale: 1.03, heightIdx: 2, phase: 2.5 },
      { bone: 'fog_back_r', name: 'part_fog_curtain_back_r', sign: -1, spanScale: 1.01, heightIdx: 3, phase: 3.7 }
    ];

    for (let idx = 0; idx < curtainSpecs.length; idx++) {
      const cs = curtainSpecs[idx];
      const geom = this.trackGeometry(
        buildWavyPaperFogCurtainGeometry(
          this.spec,
          cs.sign,
          prop.fogSpanLength * cs.spanScale,
          prop.fogLayerHeights[cs.heightIdx],
          cs.phase
        )
      );
      const mesh = new THREE.Mesh(geom, twoMats);
      mesh.name = cs.name;
      mesh.renderOrder = 2 + idx;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.bones[cs.bone].add(mesh);
    }

    // 6-8. Three wind-swept layered origami leaf piles on leaf_pile_l / r / c (1 group each)
    const leafConfigs: Array<{ bone: PaperFogGateBoneName; name: string; variant: 0 | 1 | 2 }> = [
      { bone: 'leaf_pile_l', name: 'part_leaf_pile_l', variant: 0 },
      { bone: 'leaf_pile_r', name: 'part_leaf_pile_r', variant: 1 },
      { bone: 'leaf_pile_c', name: 'part_leaf_pile_c', variant: 2 }
    ];

    for (const lc of leafConfigs) {
      const geom = this.trackGeometry(buildLeafPileClusterGeometry(this.spec, lc.variant));
      const mesh = new THREE.Mesh(geom, this.opaquePaperMaterial);
      mesh.name = lc.name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.bones[lc.bone].add(mesh);
    }
  }

  public setFogState(state: PaperFogGateStateName): void {
    this.fogState = state;
    this.dispersion = THREE.MathUtils.clamp(this.spec.states[state].dispersion, 0, 1);
    this.applyPose();
  }

  public getFogState(): PaperFogGateStateName {
    return this.fogState;
  }

  public setDispersion(amount: number): void {
    this.dispersion = THREE.MathUtils.clamp(Number.isFinite(amount) ? amount : 0, 0, 1);
    if (this.dispersion < 0.22) {
      this.fogState = 'dense';
    } else if (this.dispersion < this.spec.proportions.passableDispersionThreshold) {
      this.fogState = 'thinning';
    } else {
      this.fogState = 'dispersed';
    }
    this.applyPose();
  }

  public getDispersion(): number {
    return this.dispersion;
  }

  public update(dtSec: number): void {
    if (Number.isFinite(dtSec) && dtSec > 0) {
      this.elapsedSec += dtSec;
    }
    this.applyPose();
  }

  private applyPose(): void {
    const b = this.bones;
    const rest = this.restBonePositions;
    const prop = this.spec.proportions;
    const d = this.dispersion;
    const ease = d * d * (3 - 2 * d);
    const midWindGust = Math.sin(d * Math.PI);

    const stCfg = this.spec.states[this.fogState];
    const phase = this.elapsedSec * stCfg.swayHz * Math.PI * 2;
    const sway = stCfg.swayAmpRad;

    // Update vellum tracing-paper mist opacity & wind shimmer feedback smoothly
    this.vellumFogMaterial.opacity = THREE.MathUtils.lerp(
      prop.fogBaseOpacity,
      prop.fogDispersedOpacity,
      ease
    );
    this.uniforms.uWindShimmer.value = midWindGust * 0.85;

    // Counter-phase idle drift + outward wind-parting curl on all 4 staggered mist curtains:
    // Left-hinged curtains swing & furl outward-left; right-hinged curtains swing & furl outward-right.
    const curlX = THREE.MathUtils.lerp(1.0, 0.24, ease);
    const curlY = THREE.MathUtils.lerp(1.0, 0.62, ease);

    b.fog_front_l.position.set(
      rest.fog_front_l.x - 0.08 * ease + Math.sin(phase) * 0.018 * (1 - ease * 0.6),
      rest.fog_front_l.y + 0.014 * midWindGust,
      rest.fog_front_l.z + 0.12 * ease
    );
    b.fog_front_l.rotation.set(0, -1.08 * ease + Math.sin(phase) * sway, 0.05 * midWindGust);
    b.fog_front_l.scale.set(curlX, curlY, 1 + 0.25 * ease);

    b.fog_front_r.position.set(
      rest.fog_front_r.x + 0.08 * ease - Math.sin(phase + 0.8) * 0.018 * (1 - ease * 0.6),
      rest.fog_front_r.y + 0.018 * midWindGust,
      rest.fog_front_r.z + 0.08 * ease
    );
    b.fog_front_r.rotation.set(0, 1.05 * ease - Math.sin(phase + 0.8) * sway, -0.05 * midWindGust);
    b.fog_front_r.scale.set(curlX, curlY * 0.96, 1 + 0.25 * ease);

    b.fog_mid_l.position.set(
      rest.fog_mid_l.x - 0.1 * ease - Math.cos(phase + 0.4) * 0.02 * (1 - ease * 0.6),
      rest.fog_mid_l.y + 0.022 * midWindGust,
      rest.fog_mid_l.z - 0.06 * ease
    );
    b.fog_mid_l.rotation.set(0, 1.02 * ease + Math.cos(phase + 0.4) * sway, 0.04 * midWindGust);
    b.fog_mid_l.scale.set(curlX * 0.94, curlY, 1 + 0.22 * ease);

    b.fog_back_r.position.set(
      rest.fog_back_r.x + 0.1 * ease + Math.cos(phase + 1.3) * 0.02 * (1 - ease * 0.6),
      rest.fog_back_r.y + 0.016 * midWindGust,
      rest.fog_back_r.z - 0.1 * ease
    );
    b.fog_back_r.rotation.set(0, -1.06 * ease - Math.cos(phase + 1.3) * sway, -0.04 * midWindGust);
    b.fog_back_r.scale.set(curlX * 0.95, curlY * 0.98, 1 + 0.22 * ease);

    // Wind-swept leaf piles slide outward to the mossy roadside stones as fog disperses, keeping worldY >= 0.003m
    const leafHopY = midWindGust * 0.036;
    b.leaf_pile_l.position.set(
      THREE.MathUtils.lerp(rest.leaf_pile_l.x, -0.84, ease),
      rest.leaf_pile_l.y + leafHopY,
      THREE.MathUtils.lerp(rest.leaf_pile_l.z, 0.34, ease)
    );
    b.leaf_pile_l.rotation.set(0, 0.72 * ease + Math.sin(phase) * 0.03 * midWindGust, 0.08 * midWindGust);

    b.leaf_pile_r.position.set(
      THREE.MathUtils.lerp(rest.leaf_pile_r.x, 0.84, ease),
      rest.leaf_pile_r.y + leafHopY * 0.9,
      THREE.MathUtils.lerp(rest.leaf_pile_r.z, -0.28, ease)
    );
    b.leaf_pile_r.rotation.set(0, -0.78 * ease - Math.cos(phase) * 0.03 * midWindGust, -0.08 * midWindGust);

    b.leaf_pile_c.position.set(
      THREE.MathUtils.lerp(rest.leaf_pile_c.x, 0.82, ease),
      rest.leaf_pile_c.y + leafHopY * 1.15,
      THREE.MathUtils.lerp(rest.leaf_pile_c.z, 0.38, ease)
    );
    b.leaf_pile_c.rotation.set(0, -1.15 * ease + Math.sin(phase * 1.5) * 0.04 * midWindGust, -0.1 * midWindGust);

    b.wind_center.position.set(0, rest.wind_center.y + 0.08 * ease, 0);
  }

  public getSocketWorldPosition(socket: PaperFogGateSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  /**
   * Read-only navigation & blocker descriptor for the external world/physics controller.
   * Contains zero internal wind-slash hit detection or combat side effects.
   */
  public getNavigationProxy(): FogGateNavigationProxy {
    const prop = this.spec.proportions;
    const passable = this.dispersion >= prop.passableDispersionThreshold;
    const halfClear = prop.corridorClearWidth * 0.5;
    const px = prop.pillarCenterOffsetX;

    return {
      state: this.fogState,
      dispersion: this.dispersion,
      passable,
      centralBarrierActive: !passable,
      corridorWidth: prop.corridorClearWidth,
      corridorEffectiveClearWidth: passable
        ? prop.corridorClearWidth
        : Number((prop.corridorClearWidth * this.dispersion * 0.45).toFixed(3)),
      corridor: {
        entry: [...this.spec.sockets.pathEntry.offset],
        exit: [...this.spec.sockets.pathExit.offset],
        width: prop.corridorClearWidth
      },
      blockers: [
        {
          id: 'pillar_left',
          active: true,
          min: [-(px + 0.36), 0.0, -0.44],
          max: [-halfClear, prop.pillarHeightLeft + 0.08, 0.44]
        },
        {
          id: 'pillar_right',
          active: true,
          min: [halfClear, 0.0, -0.44],
          max: [px + 0.36, prop.pillarHeightRight + 0.08, 0.44]
        },
        {
          id: 'fog_curtain_barrier',
          active: !passable,
          min: [-halfClear, 0.0, -0.34],
          max: [halfClear, prop.fogLayerHeights[2], 0.34]
        }
      ]
    };
  }

  public getBudgetStats(): FogGateBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    let drawCalls = 0;
    const matSet = new Set<THREE.Material>();

    this.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        bones += 1;
      }
      if ((obj as THREE.Mesh).isMesh) {
        meshes += 1;
        const mesh = obj as THREE.Mesh;
        const geom = mesh.geometry;
        triangles += geom.index ? geom.index.count / 3 : geom.getAttribute('position').count / 3;
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => matSet.add(m));
          drawCalls += Math.max(1, geom.groups.length);
        } else if (mesh.material) {
          matSet.add(mesh.material);
          drawCalls += 1;
        }
      }
    });

    return {
      triangles: Math.round(triangles),
      bones,
      materials: matSet.size,
      meshes,
      drawCalls
    };
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    this.ownedGeometries.length = 0;
    this.opaquePaperMaterial.dispose();
    this.vellumFogMaterial.dispose();
  }
}

export function createPaperFogGateProp(customSpec?: DeepPartial<PaperFogGateAssetSpec>): PaperFogGateProp {
  return new PaperFogGateProp(customSpec);
}
