import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ShellArchStateName = 'calm' | 'resonant';

export type ShellArchSocketName =
  | 'ground'
  | 'archApex'
  | 'pearlFocus'
  | 'passageEntry'
  | 'passageExit'
  | 'stairMountLeft';

export type ShellArchBoneName =
  | 'root_ground'
  | 'shell_crown'
  | 'shell_wing_l'
  | 'shell_wing_r'
  | 'pearl_cradle'
  | 'pearl_core';

export interface ShellArchBoneDef {
  name: string;
  parent: string | null;
  position: [number, number, number];
}

export interface ShellArchSocketDef {
  bone: ShellArchBoneName;
  offset: [number, number, number];
  purpose: string;
}

export interface ShellArchAssetSpec {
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
    archClearWidth: number;
    archClearHeight: number;
    archPierOuterX: number;
    sandbarOuterX: number;
    thresholdStepHeight: number;
    thresholdDepthZ: number;
    scallopRibCount: number;
    scallopInnerRadius: number;
    scallopApexRadius: number;
    scallopWingRadius: number;
    scallopCorrugationDepth: number;
    scallopShellThickness: number;
    paperEdgeThickness: number;
    echoPearlRadius: number;
  };
  bones: ShellArchBoneDef[];
  sockets: Record<ShellArchSocketName, ShellArchSocketDef>;
  states: {
    calm: {
      resonance: number;
      breathAmp: number;
      breathHz: number;
    };
    resonant: {
      resonance: number;
      breathAmp: number;
      breathHz: number;
      crownOpenPitchRad: number;
      wingSpreadRollRad: number;
      pearlLiftY: number;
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

export interface ShellArchNavigationBlocker {
  id: string;
  active: boolean;
  min: [number, number, number];
  max: [number, number, number];
}

export interface ShellArchNavigationProxy {
  state: ShellArchStateName;
  resonance: number;
  passable: boolean;
  clearOpeningWidth: number;
  clearOpeningHeight: number;
  passage: {
    entry: [number, number, number];
    exit: [number, number, number];
    min: [number, number, number];
    max: [number, number, number];
  };
  stairMountLeft: [number, number, number];
  blockers: ReadonlyArray<ShellArchNavigationBlocker>;
}

export interface ShellArchBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
  drawCalls: number;
}

const DEFAULT_SPEC = assetSpecJson as unknown as ShellArchAssetSpec;

interface ResonanceUniforms {
  uResonance: { value: number };
  uResonanceAqua: { value: THREE.Color };
  uResonancePearl: { value: THREE.Color };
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

function resolveShellArchSpec(custom?: DeepPartial<ShellArchAssetSpec>): ShellArchAssetSpec {
  const merged = deepMergeValue(DEFAULT_SPEC, custom);

  const explicitBones = new Map<string, DeepPartial<ShellArchBoneDef>>();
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
  private readonly surfPos: number[] = [];
  private readonly surfCol: number[] = [];
  private readonly edgePos: number[] = [];
  private readonly edgeCol: number[] = [];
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
    const pArr = group === 0 ? this.surfPos : this.edgePos;
    const cArr = group === 0 ? this.surfCol : this.edgeCol;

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
    colAB: THREE.Color,
    colCD: THREE.Color,
    expectedOutward: THREE.Vector3
  ): void {
    this.addTri(group, a, b, c, colAB, colAB, colCD, expectedOutward);
    this.addTri(group, a, c, d, colAB, colCD, colCD, expectedOutward);
  }

  public build(): THREE.BufferGeometry {
    const c0 = this.surfPos.length / 3;
    const c1 = this.edgePos.length / 3;
    const pos = new Float32Array(this.surfPos.length + this.edgePos.length);
    pos.set(this.surfPos, 0);
    pos.set(this.edgePos, this.surfPos.length);

    const col = new Float32Array(this.surfCol.length + this.edgeCol.length);
    col.set(this.surfCol, 0);
    col.set(this.edgeCol, this.surfCol.length);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.deleteAttribute('uv');
    geom.clearGroups();
    if (c1 > 0) {
      if (c0 > 0) geom.addGroup(0, c0, 0);
      geom.addGroup(c0, c1, 1);
    }
    geom.computeVertexNormals();
    return geom;
  }
}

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

function createShellPaperMaterial(
  uniforms: ResonanceUniforms,
  opts: {
    flatShading: boolean;
    roughness: number;
    cacheKey: string;
    emissiveHex: number;
    emissiveIntensity: number;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.04,
    emissive: new THREE.Color(opts.emissiveHex),
    emissiveIntensity: opts.emissiveIntensity
  });

  mat.userData.resonanceUniforms = uniforms;
  mat.customProgramCacheKey = () => opts.cacheKey;

  mat.onBeforeCompile = (shader) => {
    const u = (mat.userData.resonanceUniforms as ResonanceUniforms | undefined) ?? uniforms;
    shader.uniforms.uResonance = u.uResonance;
    shader.uniforms.uResonanceAqua = u.uResonanceAqua;
    shader.uniforms.uResonancePearl = u.uResonancePearl;

    shader.fragmentShader =
      `
      uniform float uResonance;
      uniform vec3 uResonanceAqua;
      uniform vec3 uResonancePearl;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      if (uResonance > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float ndv = clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 1.9);
        float pearlWarm = smoothstep(0.62, 0.96, max(gl_FragColor.r, gl_FragColor.g));
        vec3 harmonicTint = mix(uResonanceAqua, uResonancePearl, 0.38 + 0.42 * pearlWarm);
        gl_FragColor.rgb += harmonicTint * (0.24 * pearlWarm + 0.68 * fresnel) * clamp(uResonance, 0.0, 1.0);
      }
      #include <dithering_fragment>
      `
    );
  };

  return mat;
}

function appendSteppedSandbarBlock(
  builder: TwoGroupGeometryBuilder,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  baseY: number,
  topY: number,
  taperInward: number,
  colTop: THREE.Color,
  colSide: THREE.Color,
  colShade: THREE.Color,
  colCutEdge: THREE.Color
): void {
  const cutH = 0.022;
  const midY = Math.max(baseY + 0.02, topY - cutH);
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const hw0 = (maxX - minX) * 0.5;
  const hd0 = (maxZ - minZ) * 0.5;
  const hw1 = hw0 * taperInward;
  const hd1 = hd0 * taperInward;

  const b0 = new THREE.Vector3(cx - hw0, baseY, cz + hd0);
  const b1 = new THREE.Vector3(cx + hw0, baseY, cz + hd0);
  const b2 = new THREE.Vector3(cx + hw0, baseY, cz - hd0);
  const b3 = new THREE.Vector3(cx - hw0, baseY, cz - hd0);

  const m0 = new THREE.Vector3(cx - hw1, midY, cz + hd1);
  const m1 = new THREE.Vector3(cx + hw1, midY, cz + hd1);
  const m2 = new THREE.Vector3(cx + hw1, midY, cz - hd1);
  const m3 = new THREE.Vector3(cx - hw1, midY, cz - hd1);

  const t0 = new THREE.Vector3(cx - hw1 * 0.98, topY, cz + hd1 * 0.98);
  const t1 = new THREE.Vector3(cx + hw1 * 0.98, topY, cz + hd1 * 0.98);
  const t2 = new THREE.Vector3(cx + hw1 * 0.98, topY, cz - hd1 * 0.98);
  const t3 = new THREE.Vector3(cx - hw1 * 0.98, topY, cz - hd1 * 0.98);

  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);
  const fwd = new THREE.Vector3(0, 0, 1);
  const back = new THREE.Vector3(0, 0, -1);
  const right = new THREE.Vector3(1, 0, 0);
  const left = new THREE.Vector3(-1, 0, 0);

  builder.addQuad(0, b3, b2, b1, b0, colShade, down);
  builder.addQuad(0, b0, b1, m1, m0, colSide, fwd);
  builder.addQuad(0, b1, b2, m2, m1, colShade.clone().lerp(colSide, 0.5), right);
  builder.addQuad(0, b2, b3, m3, m2, colShade, back);
  builder.addQuad(0, b3, b0, m0, m3, colShade.clone().lerp(colSide, 0.5), left);

  // Crisp #FAF6EE paper-white terrace rim cut-edge (Group 1)
  builder.addQuad(1, m0, m1, t1, t0, colCutEdge, fwd);
  builder.addQuad(1, m1, m2, t2, t1, colCutEdge, right);
  builder.addQuad(1, m2, m3, t3, t2, colCutEdge, back);
  builder.addQuad(1, m3, m0, t0, t3, colCutEdge, left);

  builder.addQuad(0, t0, t1, t2, t3, colTop, up);
}

function appendBarnacleTube(
  builder: TwoGroupGeometryBuilder,
  center: THREE.Vector3,
  radius: number,
  height: number,
  colIvory: THREE.Color,
  colShade: THREE.Color
): void {
  const segs = 5;
  const r0: THREE.Vector3[] = [];
  const r1: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const sx = Math.sin(a);
    const cz = Math.cos(a);
    r0.push(new THREE.Vector3(center.x + sx * radius, center.y, center.z + cz * radius));
    r1.push(new THREE.Vector3(center.x + sx * radius * 0.76, center.y + height, center.z + cz * radius * 0.76));
  }
  const topC = new THREE.Vector3(center.x, center.y + height - 0.012, center.z);
  const botC = new THREE.Vector3(center.x, center.y, center.z);
  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);

  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const out = new THREE.Vector3()
      .addVectors(r0[i], r0[ni])
      .multiplyScalar(0.5)
      .sub(botC)
      .setY(0.15)
      .normalize();
    const c = i % 2 === 0 ? colIvory : colIvory.clone().lerp(colShade, 0.35);
    builder.addTri(0, botC, r0[ni], r0[i], colShade, colShade, colShade, down);
    builder.addQuad(0, r0[i], r0[ni], r1[ni], r1[i], c, out);
    builder.addTri(0, topC, r1[i], r1[ni], colShade, colIvory, colIvory, up);
  }
}

/**
 * Builds the honey-gold sandbar stepped terraces, sea-eroded grey-purple coastal reef arch piers
 * & vaulted lintel (leaving a >=1.76m wide x >=2.10m high walk-through portal), and the curved
 * lower-shell nacre welcome threshold step at y = 0.
 */
function buildArchPiersSandbarAndThresholdGeometry(spec: ShellArchAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;
  const builder = new TwoGroupGeometryBuilder();

  const colSandTop = new THREE.Color(p.sandbarBright);
  const colSandMid = new THREE.Color(p.sandbarMid);
  const colSandShade = new THREE.Color(p.sandbarShadow);
  const colRockL = new THREE.Color(p.reefArchLight);
  const colRockM = new THREE.Color(p.reefArchMid);
  const colRockD = new THREE.Color(p.reefArchDark);
  const colNacreW = new THREE.Color(p.nacrePearlWhite);
  const colNacreR = new THREE.Color(p.nacreSoftRose);
  const colNacreA = new THREE.Color(p.nacreSeafoamAqua);
  const colBarnacle = new THREE.Color(p.barnacleIvory);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const halfClearW = prop.archClearWidth * 0.5; // 0.88 m
  const clearH = prop.archClearHeight + prop.thresholdStepHeight; // 2.156 m soffit apex
  const pierOutX = prop.archPierOuterX; // 1.48 m

  // 1. Left 3-stepped honey-gold sandbar terrace (anchors stairMountLeft at [-1.58, 0.72, -0.18])
  appendSteppedSandbarBlock(
    builder,
    -prop.sandbarOuterX,
    -halfClearW + 0.02,
    -0.58,
    0.58,
    0.0,
    0.24,
    0.95,
    colSandTop,
    colSandMid,
    colSandShade,
    colEdge
  );
  appendSteppedSandbarBlock(
    builder,
    -prop.sandbarOuterX + 0.06,
    -halfClearW - 0.14,
    -0.52,
    0.36,
    0.24,
    0.48,
    0.94,
    colSandTop,
    colSandMid,
    colSandShade,
    colEdge
  );
  appendSteppedSandbarBlock(
    builder,
    -prop.sandbarOuterX + 0.12,
    -halfClearW - 0.34,
    -0.46,
    0.12,
    0.48,
    0.72,
    0.93,
    colSandTop,
    colSandMid,
    colSandShade,
    colEdge
  );

  // 2. Right 2-stepped honey-gold sandbar terrace + coastal barnacle accents
  appendSteppedSandbarBlock(
    builder,
    halfClearW - 0.02,
    prop.sandbarOuterX,
    -0.56,
    0.58,
    0.0,
    0.24,
    0.95,
    colSandTop,
    colSandMid,
    colSandShade,
    colEdge
  );
  appendSteppedSandbarBlock(
    builder,
    halfClearW + 0.2,
    prop.sandbarOuterX - 0.1,
    -0.44,
    0.38,
    0.24,
    0.5,
    0.93,
    colSandTop,
    colSandMid,
    colSandShade,
    colEdge
  );

  appendBarnacleTube(builder, new THREE.Vector3(-1.58, 0.24, 0.38), 0.08, 0.16, colBarnacle, colSandShade);
  appendBarnacleTube(builder, new THREE.Vector3(-1.45, 0.24, 0.44), 0.06, 0.11, colBarnacle, colSandShade);
  appendBarnacleTube(builder, new THREE.Vector3(1.56, 0.5, 0.12), 0.085, 0.17, colBarnacle, colSandShade);
  appendBarnacleTube(builder, new THREE.Vector3(1.68, 0.5, -0.02), 0.06, 0.12, colBarnacle, colSandShade);

  // 3. Sea-eroded polygonal grey-purple coastal rock arch ring (7 voussoir stations from Left Pier -> Arch Keystone -> Right Pier)
  // Guaranteed central opening: inner wall stays strictly at |x| >= halfClearW up to y = 1.78m, arching to y = clearH at x = 0!
  interface ArchSection {
    inPt: [number, number];
    outPt: [number, number];
    halfDepthZ: number;
  }
  const archSections: ArchSection[] = [
    { inPt: [-halfClearW, 0.0], outPt: [-pierOutX, 0.0], halfDepthZ: 0.38 },
    { inPt: [-halfClearW, 1.05], outPt: [-pierOutX + 0.05, 1.08], halfDepthZ: 0.36 },
    { inPt: [-halfClearW, 1.78], outPt: [-pierOutX + 0.16, 1.92], halfDepthZ: 0.34 },
    { inPt: [-halfClearW * 0.54, clearH - 0.1], outPt: [-halfClearW * 0.72, clearH + 0.26], halfDepthZ: 0.32 },
    { inPt: [0.0, clearH], outPt: [0.0, clearH + 0.34], halfDepthZ: 0.32 },
    { inPt: [halfClearW * 0.54, clearH - 0.1], outPt: [halfClearW * 0.72, clearH + 0.26], halfDepthZ: 0.32 },
    { inPt: [halfClearW, 1.78], outPt: [pierOutX - 0.16, 1.92], halfDepthZ: 0.34 },
    { inPt: [halfClearW, 1.05], outPt: [pierOutX - 0.05, 1.08], halfDepthZ: 0.36 },
    { inPt: [halfClearW, 0.0], outPt: [pierOutX, 0.0], halfDepthZ: 0.38 }
  ];

  // Each arch cross-section is a 6-point beveled rock ring:
  // 0: inner-front, 1: mid-front chamfer crest, 2: outer-front, 3: outer-back, 4: mid-back chamfer crest, 5: inner-back
  const secRings: THREE.Vector3[][] = archSections.map((sec) => {
    const [ix, iy] = sec.inPt;
    const [ox, oy] = sec.outPt;
    const mx = (ix + ox) * 0.5;
    const my = (iy + oy) * 0.5 + 0.03;
    const dz = sec.halfDepthZ;
    return [
      new THREE.Vector3(ix, iy, dz * 0.86),
      new THREE.Vector3(mx, my, dz * 1.05),
      new THREE.Vector3(ox, oy, dz * 0.88),
      new THREE.Vector3(ox, oy, -dz * 0.88),
      new THREE.Vector3(mx, my, -dz * 1.05),
      new THREE.Vector3(ix, iy, -dz * 0.86)
    ];
  });

  const archVoidCenter = new THREE.Vector3(0, 1.05, 0);
  for (let i = 0; i < secRings.length - 1; i++) {
    const rA = secRings[i];
    const rB = secRings[i + 1];
    const segCenter = new THREE.Vector3();
    for (let k = 0; k < 6; k++) {
      segCenter.add(rA[k]).add(rB[k]);
    }
    segCenter.multiplyScalar(1 / 12);

    const facetShade = i % 2 === 0 ? 0.0 : 0.12;
    for (let k = 0; k < 6; k++) {
      const nk = (k + 1) % 6;
      const quadMid = new THREE.Vector3()
        .addVectors(rA[k], rA[nk])
        .add(rB[k])
        .add(rB[nk])
        .multiplyScalar(0.25);
      const outDir = new THREE.Vector3().subVectors(quadMid, segCenter).normalize();

      let rockCol: THREE.Color;
      if (k === 0 || k === 1) {
        rockCol = colRockM.clone().lerp(colRockL, 0.55 - facetShade);
      } else if (k === 5) {
        // Inner arch soffit facing the portal
        const isSoffit = quadMid.sub(archVoidCenter).y > 0.3;
        rockCol = isSoffit ? colRockD : colRockM.clone().lerp(colRockD, 0.5);
      } else if (k === 2) {
        rockCol = colRockM.clone().lerp(colRockL, 0.28 - facetShade);
      } else {
        rockCol = colRockD.clone().lerp(colRockM, 0.32 - facetShade);
      }

      builder.addQuad(0, rA[k], rA[nk], rB[nk], rB[k], rockCol, outDir);
    }
  }

  // Cap the two ground-flush pier bases at y = 0
  const down = new THREE.Vector3(0, -1, 0);
  for (const baseRing of [secRings[0], secRings[secRings.length - 1]]) {
    const bc = new THREE.Vector3();
    baseRing.forEach((pt) => bc.add(pt));
    bc.multiplyScalar(1 / 6);
    bc.y = 0;
    for (let k = 0; k < 6; k++) {
      const nk = (k + 1) % 6;
      builder.addTri(0, bc, baseRing[nk], baseRing[k], colRockD, colRockD, colRockD, down);
    }
  }

  // 4. Curved lower-shell nacre welcome threshold step at y = 0..thresholdStepHeight (walkable apron)
  const nFlutes = 6;
  const stepH = prop.thresholdStepHeight;
  const stepHalfW = halfClearW + 0.08;
  const frontArcZ = prop.thresholdDepthZ * 0.58;
  const backArcZ = -prop.thresholdDepthZ * 0.44;

  const frontBot: THREE.Vector3[] = [];
  const frontTop: THREE.Vector3[] = [];
  const backBot: THREE.Vector3[] = [];
  const backTop: THREE.Vector3[] = [];

  for (let i = 0; i <= nFlutes; i++) {
    const u = i / nFlutes;
    const x = THREE.MathUtils.lerp(-stepHalfW, stepHalfW, u);
    const archCurve = Math.sin(u * Math.PI);
    const zF = frontArcZ * (0.72 + 0.28 * archCurve) + (i % 2 === 0 ? 0.018 : -0.01);
    const zB = backArcZ * (0.78 + 0.22 * archCurve);
    const fluteH = stepH * (0.86 + 0.14 * (i % 2 === 0 ? 1 : 0.4));

    frontBot.push(new THREE.Vector3(x, 0.0, zF));
    frontTop.push(new THREE.Vector3(x * 0.98, fluteH, zF - 0.024));
    backBot.push(new THREE.Vector3(x, 0.0, zB));
    backTop.push(new THREE.Vector3(x * 0.98, fluteH * 0.85, zB + 0.024));
  }

  const up = new THREE.Vector3(0, 1, 0);
  const fwd = new THREE.Vector3(0, 0.2, 1).normalize();
  const back = new THREE.Vector3(0, 0.2, -1).normalize();

  for (let i = 0; i < nFlutes; i++) {
    const nacrePalette = [colNacreW, colNacreR, colNacreA];
    const treadCol = nacrePalette[i % 3].clone().lerp(colNacreW, 0.35);

    builder.addQuad(0, backBot[i], frontBot[i], frontBot[i + 1], backBot[i + 1], colRockD, down);
    builder.addQuad(0, frontTop[i], frontTop[i + 1], backTop[i + 1], backTop[i], treadCol, up);
    // Scalloped #FAF6EE paper-white front welcome lip (Group 1)
    builder.addQuad(1, frontBot[i], frontBot[i + 1], frontTop[i + 1], frontTop[i], colEdge, fwd);
    builder.addQuad(1, backBot[i + 1], backBot[i], backTop[i], backTop[i + 1], colEdge, back);
  }
  builder.addQuad(1, backBot[0], frontBot[0], frontTop[0], backTop[0], colEdge, new THREE.Vector3(-1, 0, 0));
  builder.addQuad(
    1,
    frontBot[nFlutes],
    backBot[nFlutes],
    backTop[nFlutes],
    frontTop[nFlutes],
    colEdge,
    new THREE.Vector3(1, 0, 0)
  );

  return builder.build();
}

/**
 * Builds a subset [ribStart..ribEnd) of the monumental 12-rib 3D origami scallop shell fan crown:
 * - Front (+Z): 24 iridescent corrugated origami bevel facets (#F8F1E5 / #EED5CE / #CFE5E6 / #DFD6E8)
 * - Rim (Group 1): thick 4.8cm #FAF6EE warm paper-white scalloped petal cut-edges
 * - Back (-Z): 12 prominent raised dorsal calcified radial spine ribs (#E2CCBC / #C7AF9F / #A58C83)
 *   converging into a sculpted dorsal umbo hinge boss, ensuring unmistakable front-vs-back 3D relief.
 */
function buildScallopRibRangeGeometry(
  spec: ShellArchAssetSpec,
  ribStart: number,
  ribEnd: number,
  boneLocalOffset: THREE.Vector3,
  includeDorsalUmboBoss: boolean
): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;
  const builder = new TwoGroupGeometryBuilder();

  const totalRibs = Math.max(11, Math.min(13, Math.round(prop.scallopRibCount)));
  const maxAngle = THREE.MathUtils.degToRad(77);

  const colPearl = new THREE.Color(p.nacrePearlWhite);
  const colRose = new THREE.Color(p.nacreSoftRose);
  const colAqua = new THREE.Color(p.nacreSeafoamAqua);
  const colLav = new THREE.Color(p.nacreLavenderTint);
  const colDorsalHi = new THREE.Color(p.dorsalRibLight);
  const colDorsalMid = new THREE.Color(p.dorsalRibMid);
  const colDorsalShade = new THREE.Color(p.dorsalRibShadow);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const nacreCycle = [colPearl, colRose, colAqua, colPearl, colLav, colRose, colAqua];

  const evalShellPoint = (
    angleNorm: number, // in [-1, 1]
    uRadial: number, // in [0, 1]
    isCrest: boolean,
    isFront: boolean
  ): THREE.Vector3 => {
    const theta = angleNorm * maxAngle;
    const crownProfile = Math.cos(angleNorm * Math.PI * 0.42);
    const rOuterBase = THREE.MathUtils.lerp(prop.scallopWingRadius, prop.scallopApexRadius, crownProfile);
    // Scalloped outer lobe crests protrude beyond valley notches
    const lobeAdd = isCrest ? 0.068 * uRadial : -0.012 * uRadial;
    const r = THREE.MathUtils.lerp(prop.scallopInnerRadius, rOuterBase + lobeAdd, uRadial);

    const x = Math.sin(theta) * r;
    const y = Math.cos(theta) * r;

    // Sweeping forward hood bowl curve along radial distance uRadial
    const hoodCurveZ = Math.pow(uRadial, 0.85) * 0.42 + Math.sin(uRadial * Math.PI) * 0.14 - Math.abs(angleNorm) * 0.16;
    const corrScale = 0.35 + 0.65 * uRadial;
    const halfThick = prop.scallopShellThickness * (0.68 - 0.22 * uRadial);

    let z: number;
    if (isFront) {
      // Front pearlescent origami corrugation
      const frontRelief = (isCrest ? 0.62 : -0.38) * prop.scallopCorrugationDepth * corrScale;
      z = hoodCurveZ + halfThick + frontRelief;
    } else {
      // Back raised dorsal calcified radial spine ribs projecting strongly in -Z!
      const dorsalSpine = (isCrest ? 0.95 : -0.25) * prop.scallopCorrugationDepth * (0.45 + 0.65 * uRadial);
      z = hoodCurveZ - halfThick - dorsalSpine;
    }

    return new THREE.Vector3(
      x - boneLocalOffset.x,
      y - boneLocalOffset.y,
      z - boneLocalOffset.z
    );
  };

  const uStations = [0.0, 0.52, 1.0];

  for (let rIdx = ribStart; rIdx < ribEnd; rIdx++) {
    // Subtle 1.2% angular overlap on outer wing joints so resonant wing spread never opens a seam gap
    const padL = rIdx === ribStart && ribStart > 0 ? -0.014 : 0;
    const padR = rIdx === ribEnd - 1 && ribEnd < totalRibs ? 0.014 : 0;

    const aLeft = -1 + (2 * rIdx) / totalRibs + padL;
    const aMid = -1 + (2 * (rIdx + 0.5)) / totalRibs;
    const aRight = -1 + (2 * (rIdx + 1)) / totalRibs + padR;

    const thetaMid = aMid * maxAngle;
    const radialDir = new THREE.Vector3(Math.sin(thetaMid), Math.cos(thetaMid), 0).normalize();
    const frontOut = new THREE.Vector3(Math.sin(thetaMid) * 0.16, Math.cos(thetaMid) * 0.12, 1.0).normalize();
    const backOut = new THREE.Vector3(Math.sin(thetaMid) * 0.2, Math.cos(thetaMid) * 0.14, -1.0).normalize();

    const fL = uStations.map((u) => evalShellPoint(aLeft, u, false, true));
    const fM = uStations.map((u) => evalShellPoint(aMid, u, true, true));
    const fR = uStations.map((u) => evalShellPoint(aRight, u, false, true));

    const bL = uStations.map((u) => evalShellPoint(aLeft, u, false, false));
    const bM = uStations.map((u) => evalShellPoint(aMid, u, true, false));
    const bR = uStations.map((u) => evalShellPoint(aRight, u, false, false));

    const baseNacre = nacreCycle[rIdx % nacreCycle.length];
    const nextNacre = nacreCycle[(rIdx + 1) % nacreCycle.length];
    const frontFacetL = baseNacre.clone().lerp(colPearl, 0.34);
    const frontFacetR = baseNacre.clone().lerp(nextNacre, 0.38).offsetHSL(0, 0.02, -0.035);

    const dorsalSpineL = colDorsalHi.clone().lerp(colDorsalMid, 0.22);
    const dorsalSpineR = colDorsalMid.clone().lerp(colDorsalShade, 0.48);

    for (let s = 0; s < uStations.length - 1; s++) {
      const innerWarm = s === 0 ? 0.15 : 0.0;
      const fColL = frontFacetL.clone().lerp(colPearl, innerWarm);
      const fColR = frontFacetR.clone().lerp(colRose, innerWarm * 0.5);

      // Front pearlescent origami corrugated facets (Group 0)
      builder.addQuad(0, fL[s], fM[s], fM[s + 1], fL[s + 1], fColL, frontOut);
      builder.addQuad(0, fM[s], fR[s], fR[s + 1], fM[s + 1], fColR, frontOut);

      // Back raised dorsal calcified radial spine ribs (Group 0)
      builder.addQuad(0, bM[s], bL[s], bL[s + 1], bM[s + 1], dorsalSpineL, backOut);
      builder.addQuad(0, bR[s], bM[s], bM[s + 1], bR[s + 1], dorsalSpineR, backOut);
    }

    // Thick #FAF6EE warm paper-white scalloped outer lobe cut-edge (Group 1)
    const last = uStations.length - 1;
    builder.addQuad(1, fL[last], fM[last], bM[last], bL[last], colEdge, radialDir);
    builder.addQuad(1, fM[last], fR[last], bR[last], bM[last], colEdge, radialDir);

    // Inner hinge collar cap into stone arch
    const inDir = radialDir.clone().negate();
    builder.addQuad(0, bL[0], bM[0], fM[0], fL[0], colDorsalShade, inDir);
    builder.addQuad(0, bM[0], bR[0], fR[0], fM[0], colDorsalShade, inDir);

    // Outer left/right auricle wing lateral paper cut-edges (Group 1)
    if (rIdx === ribStart) {
      const leftOut = new THREE.Vector3(-Math.cos(aLeft * maxAngle), Math.sin(aLeft * maxAngle), 0).normalize();
      for (let s = 0; s < uStations.length - 1; s++) {
        builder.addQuad(1, bL[s], fL[s], fL[s + 1], bL[s + 1], colEdge, leftOut);
      }
    }
    if (rIdx === ribEnd - 1) {
      const rightOut = new THREE.Vector3(Math.cos(aRight * maxAngle), -Math.sin(aRight * maxAngle), 0).normalize();
      for (let s = 0; s < uStations.length - 1; s++) {
        builder.addQuad(1, fR[s], bR[s], bR[s + 1], fR[s + 1], colEdge, rightOut);
      }
    }
  }

  // Sculpted dorsal umbo hinge boss on the back (-Z) of the central crown so the back has a rich focal keystone
  if (includeDorsalUmboBoss) {
    const bossSegs = 6;
    const bossCenter = new THREE.Vector3(-boneLocalOffset.x, 0.34 - boneLocalOffset.y, -0.08 - boneLocalOffset.z);
    const ringBase: THREE.Vector3[] = [];
    const ringCrest: THREE.Vector3[] = [];
    for (let i = 0; i < bossSegs; i++) {
      const a = (i / bossSegs) * Math.PI * 2;
      const sx = Math.cos(a);
      const sy = Math.sin(a);
      ringBase.push(new THREE.Vector3(bossCenter.x + sx * 0.36, bossCenter.y + sy * 0.22, bossCenter.z + 0.03));
      ringCrest.push(new THREE.Vector3(bossCenter.x + sx * 0.2, bossCenter.y + sy * 0.13, bossCenter.z - 0.13));
    }
    const apexBack = new THREE.Vector3(bossCenter.x, bossCenter.y, bossCenter.z - 0.18);
    const apexFront = new THREE.Vector3(bossCenter.x, bossCenter.y, bossCenter.z + 0.04);
    for (let i = 0; i < bossSegs; i++) {
      const ni = (i + 1) % bossSegs;
      const out = new THREE.Vector3()
        .addVectors(ringCrest[i], ringCrest[ni])
        .multiplyScalar(0.5)
        .sub(bossCenter)
        .setZ(-0.6)
        .normalize();
      builder.addTri(0, apexFront, ringBase[ni], ringBase[i], colDorsalShade, colDorsalShade, colDorsalShade, new THREE.Vector3(0, 0, 1));
      builder.addQuad(0, ringBase[i], ringBase[ni], ringCrest[ni], ringCrest[i], i % 2 === 0 ? colDorsalMid : colDorsalShade, out);
      builder.addTri(0, apexBack, ringCrest[i], ringCrest[ni], colDorsalHi, colDorsalMid, colDorsalMid, new THREE.Vector3(0, 0, -1));
    }
  }

  return builder.build();
}

function buildKeystonePearlCradleGeometry(spec: ShellArchAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const builder = new TwoGroupGeometryBuilder();
  const colPearl = new THREE.Color(p.nacrePearlWhite);
  const colRose = new THREE.Color(p.nacreSoftRose);
  const colAqua = new THREE.Color(p.nacreSeafoamAqua);
  const colShade = new THREE.Color(p.dorsalRibMid);

  const segs = 6;
  const r0: THREE.Vector3[] = [];
  const r1: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const sx = Math.sin(a);
    const cz = Math.cos(a);
    const petalTipY = i % 2 === 0 ? 0.11 : 0.075;
    r0.push(new THREE.Vector3(sx * 0.15, -0.03, cz * 0.14 - 0.03));
    r1.push(new THREE.Vector3(sx * 0.28, petalTipY + 0.02, cz * 0.25));
  }
  const botApex = new THREE.Vector3(0, -0.07, -0.02);
  const cupCenter = new THREE.Vector3(0, 0.03, 0);

  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const out = new THREE.Vector3().addVectors(r1[i], r1[ni]).multiplyScalar(0.5).setY(-0.25).normalize();
    const petalCol = i % 2 === 0 ? colPearl.clone().lerp(colAqua, 0.35) : colRose;
    builder.addTri(0, botApex, r0[ni], r0[i], colShade, colShade, colShade, new THREE.Vector3(0, -1, 0));
    builder.addQuad(0, r0[i], r0[ni], r1[ni], r1[i], petalCol, out);
    builder.addTri(0, cupCenter, r1[i], r1[ni], colPearl, petalCol, petalCol, new THREE.Vector3(0, 1, 0));
  }

  return builder.build();
}

function buildEchoPearlGeometry(spec: ShellArchAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const r = spec.proportions.echoPearlRadius;
  const ico = new THREE.IcosahedronGeometry(r, 1);
  const nonIndexed = ico.index ? ico.toNonIndexed() : ico;
  if (nonIndexed !== ico) ico.dispose();
  nonIndexed.deleteAttribute('uv');
  nonIndexed.clearGroups();
  nonIndexed.computeVertexNormals();

  const colCore = new THREE.Color(p.echoPearlCore);
  const colAqua = new THREE.Color(p.nacreSeafoamAqua);
  const colRose = new THREE.Color(p.nacreSoftRose);

  const posAttr = nonIndexed.getAttribute('position');
  const normAttr = nonIndexed.getAttribute('normal');
  const colors = new Float32Array(posAttr.count * 3);
  const n = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    n.fromBufferAttribute(normAttr, i);
    const upMix = THREE.MathUtils.clamp(0.5 + 0.5 * n.y, 0, 1);
    const sideMix = THREE.MathUtils.clamp(0.5 + 0.5 * n.x, 0, 1);
    const c = colAqua.clone().lerp(colRose, sideMix * 0.55).lerp(colCore, 0.58 + 0.38 * upMix);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

export class ShellArchProp {
  public readonly spec: ShellArchAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<ShellArchBoneName, THREE.Bone>;
  public readonly sockets: Record<ShellArchSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<ShellArchBoneName, THREE.Vector3>;
  private readonly uniforms: ResonanceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private archState: ShellArchStateName = 'calm';
  private resonance = 0;
  private elapsedSec = 0;

  constructor(customSpec?: DeepPartial<ShellArchAssetSpec>) {
    this.spec = resolveShellArchSpec(customSpec);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uResonance: { value: 0 },
      uResonanceAqua: { value: new THREE.Color(this.spec.palette.resonanceAquaGlow) },
      uResonancePearl: { value: new THREE.Color(this.spec.palette.echoPearlCore) }
    };

    this.surfaceMaterial = createShellPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.84,
      cacheKey: 'moon-shell-arch-nacre-surface-v1',
      emissiveHex: 0x18161a,
      emissiveIntensity: 0.12
    });
    this.surfaceMaterial.name = 'shell_arch_nacre_surface';

    this.cutEdgeMaterial = createShellPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.92,
      cacheKey: 'moon-shell-arch-paper-cut-edge-v1',
      emissiveHex: 0x241f1a,
      emissiveIntensity: 0.18
    });
    this.cutEdgeMaterial.name = 'shell_arch_paper_cut_edge';

    const boneMap = {} as Record<ShellArchBoneName, THREE.Bone>;
    const restMap = {} as Record<ShellArchBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as ShellArchBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as ShellArchBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<ShellArchSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as ShellArchSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assembleParts();
    this.setArchState('calm');
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    this.ownedGeometries.push(geom);
    return geom;
  }

  private assembleParts(): void {
    const twoMats = [this.surfaceMaterial, this.cutEdgeMaterial];
    const totalRibs = Math.max(11, Math.min(13, Math.round(this.spec.proportions.scallopRibCount)));
    const wingRibs = 2;

    // 1. Merged sandbar terraces + grey-purple coastal reef arch piers + lower-shell welcome step (2 groups)
    const baseGeom = this.trackGeometry(
      mergeTwoGroupGeometries([{ geom: buildArchPiersSandbarAndThresholdGeometry(this.spec) }])
    );
    const baseMesh = new THREE.Mesh(baseGeom, twoMats);
    baseMesh.name = 'part_arch_piers_and_sandbar';
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.bones.root_ground.add(baseMesh);

    // 2. Central 8 ribs of the 12-rib double-sided giant scallop fan + dorsal umbo boss (2 groups)
    const centerCrownGeom = this.trackGeometry(
      buildScallopRibRangeGeometry(this.spec, wingRibs, totalRibs - wingRibs, new THREE.Vector3(0, 0, 0), true)
    );
    const centerCrownMesh = new THREE.Mesh(centerCrownGeom, twoMats);
    centerCrownMesh.name = 'part_giant_scallop_crown';
    centerCrownMesh.castShadow = true;
    centerCrownMesh.receiveShadow = true;
    this.bones.shell_crown.add(centerCrownMesh);

    // 3. Left 2 auricle ribs on shell_wing_l (2 groups)
    const wingLGeom = this.trackGeometry(
      buildScallopRibRangeGeometry(this.spec, 0, wingRibs, this.restBonePositions.shell_wing_l, false)
    );
    const wingLMesh = new THREE.Mesh(wingLGeom, twoMats);
    wingLMesh.name = 'part_scallop_wing_l';
    wingLMesh.castShadow = true;
    wingLMesh.receiveShadow = true;
    this.bones.shell_wing_l.add(wingLMesh);

    // 4. Right 2 auricle ribs on shell_wing_r (2 groups)
    const wingRGeom = this.trackGeometry(
      buildScallopRibRangeGeometry(
        this.spec,
        totalRibs - wingRibs,
        totalRibs,
        this.restBonePositions.shell_wing_r,
        false
      )
    );
    const wingRMesh = new THREE.Mesh(wingRGeom, twoMats);
    wingRMesh.name = 'part_scallop_wing_r';
    wingRMesh.castShadow = true;
    wingRMesh.receiveShadow = true;
    this.bones.shell_wing_r.add(wingRMesh);

    // 5. Keystone folded nacre pearl cradle (1 group)
    const cradleMesh = new THREE.Mesh(
      this.trackGeometry(buildKeystonePearlCradleGeometry(this.spec)),
      this.surfaceMaterial
    );
    cradleMesh.name = 'part_keystone_cradle';
    cradleMesh.castShadow = true;
    this.bones.pearl_cradle.add(cradleMesh);

    // 6. Keystone luminous Echo Pearl (1 group)
    const pearlMesh = new THREE.Mesh(
      this.trackGeometry(buildEchoPearlGeometry(this.spec)),
      this.surfaceMaterial
    );
    pearlMesh.name = 'part_echo_pearl';
    pearlMesh.castShadow = true;
    this.bones.pearl_core.add(pearlMesh);
  }

  public setArchState(state: ShellArchStateName): void {
    this.archState = state;
    this.resonance = THREE.MathUtils.clamp(this.spec.states[state].resonance, 0, 1);
    this.applyPose();
  }

  public getArchState(): ShellArchStateName {
    return this.archState;
  }

  public setResonance(amount: number): void {
    this.resonance = THREE.MathUtils.clamp(Number.isFinite(amount) ? amount : 0, 0, 1);
    this.archState = this.resonance >= 0.5 ? 'resonant' : 'calm';
    this.applyPose();
  }

  public getResonance(): number {
    return this.resonance;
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
    const r = this.resonance;
    const ease = r * r * (3 - 2 * r);

    const calmCfg = this.spec.states.calm;
    const resCfg = this.spec.states.resonant;
    const hz = THREE.MathUtils.lerp(calmCfg.breathHz, resCfg.breathHz, ease);
    const amp = THREE.MathUtils.lerp(calmCfg.breathAmp, resCfg.breathAmp, ease);
    const phase = this.elapsedSec * hz * Math.PI * 2;
    const breath = Math.sin(phase);

    // Harmonic nacre & pearl shader shimmer intensity
    this.uniforms.uResonance.value = THREE.MathUtils.clamp(
      ease * (0.86 + 0.14 * Math.sin(phase * 1.5)),
      0,
      1
    );

    // Giant scallop fan crown gently blooms open & breathes in resonance
    const openPitch = resCfg.crownOpenPitchRad * ease - breath * amp * 0.45;
    b.shell_crown.position.set(
      rest.shell_crown.x,
      rest.shell_crown.y + 0.025 * ease + Math.max(0, breath) * amp * 0.25,
      rest.shell_crown.z
    );
    b.shell_crown.rotation.set(openPitch, 0, 0);
    const crownScale = 1 + 0.026 * ease + breath * amp * 0.3;
    b.shell_crown.scale.set(crownScale, crownScale, 1 + 0.015 * ease);

    // Left & right auricle wings unfurl symmetrically like a resonant acoustic shell
    const wingSpread = resCfg.wingSpreadRollRad * ease + breath * amp * 0.55;
    b.shell_wing_l.rotation.set(0, -wingSpread * 0.35, wingSpread);
    b.shell_wing_r.rotation.set(0, wingSpread * 0.35, -wingSpread);

    // Keystone Echo Pearl levitates & rotates gently in its nacre chalice
    b.pearl_core.position.set(
      rest.pearl_core.x,
      rest.pearl_core.y + resCfg.pearlLiftY * ease + breath * (0.004 + 0.014 * ease),
      rest.pearl_core.z + 0.018 * ease
    );
    b.pearl_core.rotation.set(phase * 0.18 * ease, phase * (0.15 + 0.45 * ease), 0);
    b.pearl_core.scale.setScalar(1 + 0.065 * ease + breath * 0.018 * ease);
  }

  public getSocketWorldPosition(socket: ShellArchSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  /**
   * Read-only navigation & clearance proxy reporting left/right pier blockers and the central
   * walkable arch portal (width >= 1.6m, height >= 1.9m).
   */
  public getNavigationProxy(): ShellArchNavigationProxy {
    const prop = this.spec.proportions;
    const halfW = prop.archClearWidth * 0.5;

    return {
      state: this.archState,
      resonance: this.resonance,
      passable: true,
      clearOpeningWidth: prop.archClearWidth,
      clearOpeningHeight: prop.archClearHeight,
      passage: {
        entry: [...this.spec.sockets.passageEntry.offset],
        exit: [...this.spec.sockets.passageExit.offset],
        min: [-halfW, prop.thresholdStepHeight, -0.58],
        max: [halfW, prop.thresholdStepHeight + prop.archClearHeight, 0.58]
      },
      stairMountLeft: [...this.spec.sockets.stairMountLeft.offset],
      blockers: [
        {
          id: 'arch_pier_and_sandbar_left',
          active: true,
          min: [-prop.sandbarOuterX, 0.0, -0.58],
          max: [-halfW, 2.25, 0.58]
        },
        {
          id: 'arch_pier_and_sandbar_right',
          active: true,
          min: [halfW, 0.0, -0.58],
          max: [prop.sandbarOuterX, 2.25, 0.58]
        }
      ]
    };
  }

  public getBudgetStats(): ShellArchBudgetStats {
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
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createShellArchProp(customSpec?: DeepPartial<ShellArchAssetSpec>): ShellArchProp {
  return new ShellArchProp(customSpec);
}
