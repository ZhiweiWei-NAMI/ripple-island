import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ShellStairStateName = 'folded' | 'deployed';

export type ShellFoldingStairSocketName =
  | 'groundBottom'
  | 'topLanding'
  | 'hingeBase'
  | 'midStep';

export type ShellFoldingStairBoneName =
  | 'root'
  | 'hinge_platform'
  | 'stair_seg_1'
  | 'stair_seg_2'
  | 'stair_seg_3'
  | 'stair_seg_4'
  | 'stair_seg_5'
  | 'stair_seg_6';

export type DeepPartial<T> = T extends ReadonlyArray<unknown>
  ? T
  : T extends (...args: never[]) => unknown
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

export interface ShellFoldingStairAssetSpec {
  schema: string;
  id: string;
  assetCode?: string;
  elementCode?: string;
  displayName: string;
  island: string;
  category: string;
  coordinateSystem?: { up: string; forward: string; right: string; groundY: number; unit: string };
  palette: Record<string, string>;
  proportions: {
    topLandingY: number;
    stepCount: number;
    stepRunZ: number;
    stairWidthX: number;
    cardThickness: number;
    wingGuardHeight: number;
    wingGuardThickness: number;
    platformDepthZ: number;
    platformWidthX: number;
    oddFoldWorldAngleRad: number;
    evenFoldWorldAngleRad: number;
    deployTransitionSpeedPerSec: number;
  };
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<
    ShellFoldingStairSocketName,
    { bone: ShellFoldingStairBoneName; offset: [number, number, number]; purpose: string }
  >;
  states: Record<
    ShellStairStateName,
    { deployProgress: number; traversable: boolean; description: string }
  >;
}

export interface ShellStairNavigationProxy {
  readonly stairState: ShellStairStateName;
  readonly deployProgress: number;
  readonly traversable: boolean;
  readonly bottomFootWorldY: number;
  readonly topLandingY: number;
  readonly slopeAngleDeg: number;
  readonly corridorWidthMeters: number;
  readonly rampSegmentLocal: {
    readonly bottomEntry: readonly [number, number, number];
    readonly topExit: readonly [number, number, number];
  } | null;
}

export interface PropBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
  drawCalls: number;
}

export interface SurfaceFeedbackState {
  telegraph?: number;
  hitFlash?: number;
}

const DEFAULT_SPEC = assetSpecJson as unknown as ShellFoldingStairAssetSpec;

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function deepMergeSpec<T>(base: T, patch?: DeepPartial<T>): T {
  if (patch === undefined || patch === null) {
    if (Array.isArray(base)) return base.map((item) => deepMergeSpec(item)) as unknown as T;
    if (isPlainObject(base)) {
      const clone: Record<string, unknown> = {};
      for (const k of Object.keys(base)) clone[k] = deepMergeSpec(base[k]);
      return clone as T;
    }
    return base;
  }
  if (Array.isArray(patch)) return patch.map((item) => deepMergeSpec(item)) as unknown as T;
  if (isPlainObject(base) && isPlainObject(patch)) {
    const out: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(base), ...Object.keys(patch)])) {
      const bVal = base[key];
      const pVal = patch[key];
      if (pVal === undefined) out[key] = deepMergeSpec(bVal);
      else if (isPlainObject(bVal) && isPlainObject(pVal)) out[key] = deepMergeSpec(bVal, pVal as DeepPartial<typeof bVal>);
      else if (Array.isArray(pVal)) out[key] = pVal.map((item) => deepMergeSpec(item));
      else out[key] = pVal;
    }
    return out as T;
  }
  return patch as unknown as T;
}

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function pushOrientedTriangle(
  targetIndices: number[],
  positions: number[],
  a: number,
  b: number,
  c: number,
  expectedOutward: THREE.Vector3
): void {
  const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
  const abx = positions[b * 3] - ax, aby = positions[b * 3 + 1] - ay, abz = positions[b * 3 + 2] - az;
  const acx = positions[c * 3] - ax, acy = positions[c * 3 + 1] - ay, acz = positions[c * 3 + 2] - az;
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  if (nx * nx + ny * ny + nz * nz < 1e-12) return;
  if (nx * expectedOutward.x + ny * expectedOutward.y + nz * expectedOutward.z >= 0) {
    targetIndices.push(a, b, c);
  } else {
    targetIndices.push(a, c, b);
  }
}

function pushOrientedQuad(
  targetIndices: number[],
  positions: number[],
  a: number,
  b: number,
  c: number,
  d: number,
  expectedOutward: THREE.Vector3
): void {
  pushOrientedTriangle(targetIndices, positions, a, b, c, expectedOutward);
  pushOrientedTriangle(targetIndices, positions, a, c, d, expectedOutward);
}

function finalizeTwoGroupGeometry(
  positions: number[],
  colors: number[],
  surfaceIndices: number[],
  edgeIndices: number[]
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex([...surfaceIndices, ...edgeIndices]);
  geom.clearGroups();
  if (surfaceIndices.length > 0) {
    geom.addGroup(0, surfaceIndices.length, 0);
  }
  if (edgeIndices.length > 0) {
    geom.addGroup(surfaceIndices.length, edgeIndices.length, 1);
  }
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

function mergeTwoGroupGeometries(geoms: THREE.BufferGeometry[], disposeInputs = false): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], surfIdx: number[] = [], edgeIdx: number[] = [];
  for (const g of geoms) {
    const vOffset = positions.length / 3;
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      colors.push(col.getX(i), col.getY(i), col.getZ(i));
    }
    const idx = g.getIndex();
    if (idx && g.groups.length > 0) {
      for (const grp of g.groups) {
        const target = grp.materialIndex === 1 ? edgeIdx : surfIdx;
        for (let k = grp.start; k < grp.start + grp.count; k++) target.push(idx.getX(k) + vOffset);
      }
    } else if (idx) {
      for (let k = 0; k < idx.count; k++) surfIdx.push(idx.getX(k) + vOffset);
    }
    if (disposeInputs) g.dispose();
  }
  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx);
}

function createPapercraftMaterial(
  uniforms: SurfaceUniforms,
  opts: { flatShading: boolean; roughness: number; isCutEdge: boolean; cacheTag: string }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.02,
    ...(opts.isCutEdge
      ? {
          emissive: new THREE.Color(0x241f1a),
          emissiveIntensity: 0.18
        }
      : {})
  });
  const edgeBoost = opts.isCutEdge ? '1.0' : '0.0';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;

    shader.fragmentShader =
      `uniform float uTelegraph;\nuniform float uHitFlash;\nuniform vec3 uTelegraphColor;\nuniform vec3 uHitFlashColor;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        if (uTelegraph > 0.001) {
          vec3 viewDir = normalize(vViewPosition);
          float ndv = clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0);
          float rim = pow(1.0 - ndv, 1.65);
          float cutOutline = mix(rim, max(rim, 0.78), ${edgeBoost});
          float wTel = clamp(uTelegraph, 0.0, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uTelegraphColor, wTel * cutOutline * 0.55);
          gl_FragColor.rgb += uTelegraphColor * (0.10 + cutOutline * 1.25) * wTel;
        }
        if (uHitFlash > 0.001) {
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));
        }
        #include <dithering_fragment>
        `
      );
  };

  mat.customProgramCacheKey = () => opts.cacheTag;
  return mat;
}

/**
 * Builds a double-sided cardstock quad panel with optional selective cut-edge walls (`edgeMask` for 4 sides)
 * so buried hinge/side seam edges can be omitted while exposed cardstock edges gleam in #FAF6EE.
 */
function buildCardstockQuadPanelGeometry(opts: {
  frontQuad: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  normal: THREE.Vector3;
  thickness: number;
  colFront: THREE.Color;
  colBack: THREE.Color;
  colEdge: THREE.Color;
  edgeMask?: [boolean, boolean, boolean, boolean];
}): THREE.BufferGeometry {
  const { frontQuad, thickness, colFront, colBack, colEdge } = opts;
  const edgeMask = opts.edgeMask ?? [true, true, true, true];
  const n = opts.normal.clone().normalize();
  const negN = n.clone().negate();
  const halfT = thickness * 0.5;

  const fPts = frontQuad.map((p) => p.clone().addScaledVector(n, halfT));
  const bPts = frontQuad.map((p) => p.clone().addScaledVector(n, -halfT));
  const center = new THREE.Vector3()
    .add(frontQuad[0])
    .add(frontQuad[1])
    .add(frontQuad[2])
    .add(frontQuad[3])
    .multiplyScalar(0.25);

  const positions: number[] = [], colors: number[] = [], surfIdx: number[] = [], edgeIdx: number[] = [];
  const addV = (p: THREE.Vector3, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  pushOrientedQuad(
    surfIdx,
    positions,
    addV(fPts[0], colFront),
    addV(fPts[1], colFront),
    addV(fPts[2], colFront),
    addV(fPts[3], colFront),
    n
  );
  pushOrientedQuad(
    surfIdx,
    positions,
    addV(bPts[0], colBack),
    addV(bPts[3], colBack),
    addV(bPts[2], colBack),
    addV(bPts[1], colBack),
    negN
  );

  for (let i = 0; i < 4; i++) {
    if (!edgeMask[i]) continue;
    const j = (i + 1) % 4;
    const mid = frontQuad[i].clone().add(frontQuad[j]).multiplyScalar(0.5);
    const outDir = mid.sub(center);
    outDir.addScaledVector(n, -outDir.dot(n)).normalize();
    pushOrientedQuad(
      edgeIdx,
      positions,
      addV(fPts[i], colEdge),
      addV(bPts[i], colEdge),
      addV(bPts[j], colEdge),
      addV(fPts[j], colEdge),
      outDir
    );
  }

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx);
}

function buildExtrudedYPolygonGeometry(opts: {
  ringXZ: Array<[number, number]>;
  yBottom: number;
  yTop: number;
  topScale?: number;
  crownLiftY?: number;
  colTop: THREE.Color;
  colSide: THREE.Color;
  colEdge: THREE.Color;
  singleCutWall?: boolean;
  includeBottom?: boolean;
}): THREE.BufferGeometry {
  const { ringXZ, yBottom, yTop, colTop, colSide, colEdge } = opts;
  const topScale = opts.topScale ?? 1.0;
  const crownLiftY = opts.crownLiftY ?? 0.0;
  const singleWall = opts.singleCutWall ?? true;
  const includeBottom = opts.includeBottom ?? false;
  const cutRimH = singleWall ? yTop - yBottom : Math.min(yTop - yBottom, 0.018);

  const positions: number[] = [], colors: number[] = [], surfIdx: number[] = [], edgeIdx: number[] = [];
  const addV = (x: number, y: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  let cx = 0, cz = 0;
  for (const [x, z] of ringXZ) {
    cx += x;
    cz += z;
  }
  cx /= ringXZ.length;
  cz /= ringXZ.length;

  const n = ringXZ.length;
  const upDir = new THREE.Vector3(0, 1, 0);
  const downDir = new THREE.Vector3(0, -1, 0);
  const topPts: Array<[number, number]> = ringXZ.map(([x, z]) => [cx + (x - cx) * topScale, cz + (z - cz) * topScale]);
  const ySplit = yTop - cutRimH;
  const splitT = (ySplit - yBottom) / Math.max(1e-5, yTop - yBottom);
  const midPts: Array<[number, number]> = ringXZ.map(([x, z], i) => [
    x + (topPts[i][0] - x) * splitT,
    z + (topPts[i][1] - z) * splitT
  ]);

  const cTopIdx = addV(cx, yTop + crownLiftY, cz, colTop);
  const topRingIdx = topPts.map(([x, z]) => addV(x, yTop, z, colTop));
  const cBotIdx = includeBottom ? addV(cx, yBottom, cz, colSide) : -1;
  const botRingIdx = includeBottom ? ringXZ.map(([x, z]) => addV(x, yBottom, z, colSide)) : [];

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const outDir = new THREE.Vector3(
      (ringXZ[i][0] + ringXZ[j][0]) * 0.5 - cx,
      0.1,
      (ringXZ[i][1] + ringXZ[j][1]) * 0.5 - cz
    ).normalize();

    pushOrientedTriangle(
      surfIdx,
      positions,
      cTopIdx,
      topRingIdx[i],
      topRingIdx[j],
      crownLiftY > 0.004 ? outDir.clone().setY(0.85).normalize() : upDir
    );
    if (includeBottom) {
      pushOrientedTriangle(surfIdx, positions, cBotIdx, botRingIdx[j], botRingIdx[i], downDir);
    }

    pushOrientedQuad(
      edgeIdx,
      positions,
      addV(topPts[i][0], yTop, topPts[i][1], colEdge),
      addV(midPts[i][0], ySplit, midPts[i][1], colEdge),
      addV(midPts[j][0], ySplit, midPts[j][1], colEdge),
      addV(topPts[j][0], yTop, topPts[j][1], colEdge),
      outDir
    );
    if (!singleWall && ySplit - yBottom > 0.003) {
      pushOrientedQuad(
        surfIdx,
        positions,
        addV(midPts[i][0], ySplit, midPts[i][1], colSide),
        addV(ringXZ[i][0], yBottom, ringXZ[i][1], colSide),
        addV(ringXZ[j][0], yBottom, ringXZ[j][1], colSide),
        addV(midPts[j][0], ySplit, midPts[j][1], colSide),
        outDir
      );
    }
  }

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx);
}

/**
 * Builds a unified radiating 7-ribbed iridescent scallop deck fan (zero hidden inter-rib walls)
 */
function buildUnifiedScallopFanDeckGeometry(
  depth: number,
  colPearl: THREE.Color,
  colCoral: THREE.Color,
  colLilac: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], surfIdx: number[] = [], edgeIdx: number[] = [];
  const addV = (x: number, y: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const ribCount = 7;
  const fanZ = -0.03;
  const yTopBase = 0.026;
  const upDir = new THREE.Vector3(0, 1, 0);

  const rimPts: Array<{ x: number; y: number; z: number; col: THREE.Color }> = [];
  for (let i = 0; i <= ribCount * 2; i++) {
    const u = i / (ribCount * 2) - 0.5;
    const ang = -Math.PI * 0.5 + u * 2.24;
    const isCrest = i % 2 === 1;
    const rX = isCrest ? 0.525 : 0.485;
    const rZ = isCrest ? depth - 0.015 : depth - 0.055;
    const y = isCrest ? yTopBase + 0.012 : yTopBase;
    const lobeIdx = Math.floor(i / 2);
    const col = lobeIdx % 3 === 0 ? colPearl : lobeIdx % 3 === 1 ? colCoral : colLilac;
    rimPts.push({ x: Math.cos(ang) * rX, y, z: fanZ + Math.sin(ang) * rZ, col });
  }

  for (let i = 0; i < rimPts.length - 1; i++) {
    const p0 = rimPts[i], p1 = rimPts[i + 1];
    const lobeCol = i % 2 === 0 ? p0.col : p1.col;
    pushOrientedTriangle(
      surfIdx,
      positions,
      addV(0, yTopBase + 0.004, fanZ, lobeCol),
      addV(p0.x, p0.y, p0.z, lobeCol),
      addV(p1.x, p1.y, p1.z, lobeCol),
      upDir
    );
    const outDir = new THREE.Vector3((p0.x + p1.x) * 0.5, 0.1, (p0.z + p1.z) * 0.5 - fanZ).normalize();
    pushOrientedQuad(
      edgeIdx,
      positions,
      addV(p0.x, p0.y, p0.z, colEdge),
      addV(p0.x, 0.0, p0.z, colEdge),
      addV(p1.x, 0.0, p1.z, colEdge),
      addV(p1.x, p1.y, p1.z, colEdge),
      outDir
    );
  }

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx);
}

function buildScallopHingePlatformGeometry(spec: ShellFoldingStairAssetSpec): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;

  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const colPearl = new THREE.Color(p.treadPearlWhite);
  const colPearlShade = new THREE.Color(p.treadPearlShade);
  const colCoral = new THREE.Color(p.riserCoralPink);
  const colCoralShade = new THREE.Color(p.riserCoralShade);
  const colLilac = new THREE.Color(p.nacreLilac);
  const colSphere = new THREE.Color(p.pearlSphere);
  const colGold = new THREE.Color(p.sandstoneGold);
  const colAmber = new THREE.Color(p.sandstoneAmber);
  const colIvory = new THREE.Color(p.hingePinIvory);

  const parts: THREE.BufferGeometry[] = [];
  const halfW = prop.platformWidthX * 0.5;
  const depth = prop.platformDepthZ;

  // 1. Honey-gold cliff-edge sandstone corbel ledge (local y: -0.20 -> 0.00m, strictly at y_world >= 1.30m)
  parts.push(
    buildExtrudedYPolygonGeometry({
      ringXZ: [
        [-halfW, -depth],
        [halfW, -depth],
        [halfW * 0.94, -0.015],
        [-halfW * 0.94, -0.015]
      ],
      yBottom: -0.18,
      yTop: 0.0,
      colTop: colGold,
      colSide: colAmber,
      colEdge,
      singleCutWall: false,
      includeBottom: true
    })
  );

  // 2. Unified 7-ribbed iridescent scallop fan deck
  parts.push(buildUnifiedScallopFanDeckGeometry(depth, colPearl, colCoral, colLilac, colEdge));

  // 3. Upright 5-pleat origami scallop backrest crest + faceted nacre pearl orb
  for (let r = 0; r < 5; r++) {
    const t0 = (r - 2.5) / 2.5;
    const t1 = (r - 1.5) / 2.5;
    const x0 = t0 * 0.36, x1 = t1 * 0.36;
    const h0 = 0.22 + (1 - Math.abs(t0) * 0.45) * 0.11;
    const h1 = 0.22 + (1 - Math.abs(t1) * 0.45) * 0.11;
    const z0 = -0.44 - (1 - Math.abs(t0)) * 0.06;
    const z1 = -0.44 - (1 - Math.abs(t1)) * 0.06;
    const crestCol = r % 2 === 0 ? colPearl : colLilac;

    parts.push(
      buildCardstockQuadPanelGeometry({
        frontQuad: [
          new THREE.Vector3(x0 * 0.55, 0.02, -0.38),
          new THREE.Vector3(x1 * 0.55, 0.02, -0.38),
          new THREE.Vector3(x1, h1, z1),
          new THREE.Vector3(x0, h0, z0)
        ],
        normal: new THREE.Vector3((t0 + t1) * 0.12, 0.24, 1).normalize(),
        thickness: 0.016,
        colFront: crestCol,
        colBack: colCoral,
        colEdge,
        edgeMask: [false, r === 4, true, r === 0]
      })
    );
  }

  parts.push(
    buildExtrudedYPolygonGeometry({
      ringXZ: [
        [0.0, -0.25],
        [0.052, -0.275],
        [0.052, -0.335],
        [0.0, -0.36],
        [-0.052, -0.335],
        [-0.052, -0.275]
      ],
      yBottom: 0.024,
      yTop: 0.11,
      topScale: 0.72,
      crownLiftY: 0.026,
      colTop: colSphere,
      colSide: colPearlShade,
      colEdge,
      singleCutWall: true
    })
  );

  // 4. Paired shell-ear hinge guard pillars (x = ±0.475m) + horizontal ivory hinge pin bar
  for (const side of [-1, 1] as const) {
    const px = side * 0.475;
    parts.push(
      buildExtrudedYPolygonGeometry({
        ringXZ: [
          [px - 0.05, -0.12],
          [px + 0.05, -0.12],
          [px + 0.045, 0.05],
          [px - 0.045, 0.05]
        ],
        yBottom: 0.0,
        yTop: 0.16,
        topScale: 0.9,
        colTop: colCoral,
        colSide: colCoralShade,
        colEdge,
        singleCutWall: false
      }),
      buildExtrudedYPolygonGeometry({
        ringXZ: [
          [px - 0.04, -0.095],
          [px + 0.04, -0.095],
          [px + 0.036, 0.028],
          [px - 0.036, 0.028]
        ],
        yBottom: 0.155,
        yTop: 0.25,
        topScale: 0.74,
        crownLiftY: 0.02,
        colTop: colPearl,
        colSide: colCoral,
        colEdge,
        singleCutWall: true
      })
    );
  }

  parts.push(
    buildCardstockQuadPanelGeometry({
      frontQuad: [
        new THREE.Vector3(-0.43, 0.016, 0.016),
        new THREE.Vector3(0.43, 0.016, 0.016),
        new THREE.Vector3(0.43, -0.016, 0.016),
        new THREE.Vector3(-0.43, -0.016, 0.016)
      ],
      normal: new THREE.Vector3(0, 0.35, 1).normalize(),
      thickness: 0.026,
      colFront: colIvory,
      colBack: colCoralShade,
      colEdge,
      edgeMask: [true, false, true, false]
    })
  );

  return mergeTwoGroupGeometries(parts, true);
}

/**
 * Single-piece arched scallop wing guard panel along ±X with crisp warm-white cut-paper arch rim
 */
function buildScallopSideWingGeometry(
  wx: number,
  side: -1 | 1,
  thickness: number,
  stepRise: number,
  runZ: number,
  wingH: number,
  colOuter: THREE.Color,
  colInner: THREE.Color,
  colEdge: THREE.Color
): THREE.BufferGeometry {
  const halfT = thickness * 0.5;
  const halfRise = stepRise * 0.5;
  const xOut = wx + side * halfT;
  const xIn = wx - side * halfT;

  // 5-point arched scallop wing profile in (Y, Z)
  const prof: Array<[number, number]> = [
    [0.016, 0.0],
    [-halfRise + wingH, runZ * 0.46],
    [-stepRise + 0.03, runZ],
    [-stepRise + 0.004, runZ - 0.008],
    [-halfRise - 0.016, runZ * 0.36]
  ];

  const positions: number[] = [], colors: number[] = [], surfIdx: number[] = [], edgeIdx: number[] = [];
  const addV = (x: number, y: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const outDir = new THREE.Vector3(side, 0, 0);
  const inDir = new THREE.Vector3(-side, 0, 0);

  let cy = 0, cz = 0;
  for (const [y, z] of prof) {
    cy += y;
    cz += z;
  }
  cy /= prof.length;
  cz /= prof.length;

  const outRing = prof.map(([y, z]) => addV(xOut, y, z, colOuter));
  const inRing = prof.map(([y, z]) => addV(xIn, y, z, colInner));

  for (let i = 1; i < prof.length - 1; i++) {
    pushOrientedTriangle(surfIdx, positions, outRing[0], outRing[i], outRing[i + 1], outDir);
    pushOrientedTriangle(surfIdx, positions, inRing[0], inRing[i + 1], inRing[i], inDir);
  }

  for (let i = 0; i < prof.length; i++) {
    const j = (i + 1) % prof.length;
    const edgeOut = new THREE.Vector3(
      0,
      (prof[i][0] + prof[j][0]) * 0.5 - cy,
      (prof[i][1] + prof[j][1]) * 0.5 - cz
    ).normalize();
    pushOrientedQuad(
      edgeIdx,
      positions,
      addV(xOut, prof[i][0], prof[i][1], colEdge),
      addV(xIn, prof[i][0], prof[i][1], colEdge),
      addV(xIn, prof[j][0], prof[j][1], colEdge),
      addV(xOut, prof[j][0], prof[j][1], colEdge),
      edgeOut
    );
  }

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx);
}

function buildAccordionStairSegmentGeometry(
  spec: ShellFoldingStairAssetSpec,
  stepIndex: number,
  stepRise: number
): THREE.BufferGeometry {
  const p = spec.palette;
  const prop = spec.proportions;

  const colEdge = new THREE.Color(p.paperWhiteEdge);
  const colTread = new THREE.Color(p.treadPearlWhite);
  const colTreadShade = new THREE.Color(p.treadPearlShade);
  const colRiser = new THREE.Color(p.riserCoralPink);
  const colRiserShade = new THREE.Color(p.riserCoralShade);
  const colLilac = new THREE.Color(p.nacreLilac);

  const runZ = prop.stepRunZ;
  const halfRise = stepRise * 0.5;
  const cardT = prop.cardThickness;
  const halfW = prop.stairWidthX * 0.5 + (stepIndex % 2 === 0 ? 0.009 : -0.009);
  const innerW = halfW - prop.wingGuardThickness;

  const parts: THREE.BufferGeometry[] = [];

  // 1. Upper coral nacre half-riser (side edges hidden inside wing guards -> edgeMask [true, false, false, false])
  parts.push(
    buildCardstockQuadPanelGeometry({
      frontQuad: [
        new THREE.Vector3(-innerW, 0.0, 0.0),
        new THREE.Vector3(innerW, 0.0, 0.0),
        new THREE.Vector3(innerW, -halfRise, 0.016),
        new THREE.Vector3(-innerW, -halfRise, 0.016)
      ],
      normal: new THREE.Vector3(0, 0.13, 1).normalize(),
      thickness: cardT * 0.85,
      colFront: colRiser,
      colBack: colRiserShade,
      colEdge,
      edgeMask: [true, false, false, false]
    })
  );

  // 2. Warm pearl-white horizontal double-layer tread (front & back nosings gleam with #FAF6EE cut edge)
  parts.push(
    buildCardstockQuadPanelGeometry({
      frontQuad: [
        new THREE.Vector3(-innerW, -halfRise, 0.012),
        new THREE.Vector3(-innerW, -halfRise, runZ - 0.012),
        new THREE.Vector3(innerW, -halfRise, runZ - 0.012),
        new THREE.Vector3(innerW, -halfRise, 0.012)
      ],
      normal: new THREE.Vector3(0, 1, 0),
      thickness: cardT,
      colFront: colTread,
      colBack: colTreadShade,
      colEdge,
      edgeMask: [false, true, false, true]
    })
  );

  // Thin embossed nacre grip inlay quad on tread top (2 tris)
  {
    const yInlay = -halfRise + cardT * 0.5 + 0.0018;
    const cInlay = stepIndex % 2 === 0 ? colLilac : colRiser;
    const pos = [
      -innerW * 0.74, yInlay, runZ * 0.36,
      -innerW * 0.74, yInlay, runZ * 0.64,
      innerW * 0.74, yInlay, runZ * 0.64,
      innerW * 0.74, yInlay, runZ * 0.36
    ];
    const col = [
      cInlay.r, cInlay.g, cInlay.b,
      cInlay.r, cInlay.g, cInlay.b,
      cInlay.r, cInlay.g, cInlay.b,
      cInlay.r, cInlay.g, cInlay.b
    ];
    const sIdx: number[] = [];
    pushOrientedQuad(sIdx, pos, 0, 1, 2, 3, new THREE.Vector3(0, 1, 0));
    parts.push(finalizeTwoGroupGeometry(pos, col, sIdx, []));
  }

  // 3. Lower coral nacre half-riser
  parts.push(
    buildCardstockQuadPanelGeometry({
      frontQuad: [
        new THREE.Vector3(-innerW, -halfRise, runZ - 0.016),
        new THREE.Vector3(innerW, -halfRise, runZ - 0.016),
        new THREE.Vector3(innerW, -stepRise + 0.004, runZ),
        new THREE.Vector3(-innerW, -stepRise + 0.004, runZ)
      ],
      normal: new THREE.Vector3(0, 0.13, 1).normalize(),
      thickness: cardT * 0.85,
      colFront: colRiser,
      colBack: colRiserShade,
      colEdge,
      edgeMask: [false, false, true, false]
    })
  );

  // 4. Unified scalloped side wing guards on ±X
  for (const side of [-1, 1] as const) {
    const wx = side * (halfW - prop.wingGuardThickness * 0.5);
    parts.push(
      buildScallopSideWingGeometry(
        wx,
        side,
        prop.wingGuardThickness,
        stepRise,
        runZ,
        prop.wingGuardHeight,
        stepIndex % 2 === 0 ? colRiser : colLilac,
        colTread,
        colEdge
      )
    );
  }

  // 5. Final step flat landing footpad flush at y = -stepRise (touches worldY = 0.0000m when deployed)
  if (stepIndex === prop.stepCount - 1) {
    const footT = 0.018;
    parts.push(
      buildCardstockQuadPanelGeometry({
        frontQuad: [
          new THREE.Vector3(-innerW, -stepRise + footT * 0.5, runZ - 0.088),
          new THREE.Vector3(-innerW, -stepRise + footT * 0.5, runZ),
          new THREE.Vector3(innerW, -stepRise + footT * 0.5, runZ),
          new THREE.Vector3(innerW, -stepRise + footT * 0.5, runZ - 0.088)
        ],
        normal: new THREE.Vector3(0, 1, 0),
        thickness: footT,
        colFront: colTread,
        colBack: colRiserShade,
        colEdge
      })
    );
  }

  return mergeTwoGroupGeometries(parts, true);
}

export class ShellFoldingStairProp {
  public readonly spec: ShellFoldingStairAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<ShellFoldingStairBoneName, THREE.Bone>;
  public readonly sockets: Record<ShellFoldingStairSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly stepBones: THREE.Bone[];
  private readonly stepRise: number;

  private deployProgress = 0.0;
  private targetDeployProgress = 0.0;
  private stairState: ShellStairStateName = 'folded';

  constructor(customSpec?: DeepPartial<ShellFoldingStairAssetSpec>) {
    this.spec = customSpec
      ? deepMergeSpec<ShellFoldingStairAssetSpec>(DEFAULT_SPEC, customSpec)
      : deepMergeSpec<ShellFoldingStairAssetSpec>(DEFAULT_SPEC);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.stepRise = this.spec.proportions.topLandingY / Math.max(1, this.spec.proportions.stepCount);

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPapercraftMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.87,
      isCutEdge: false,
      cacheTag: 'shell_folding_stair_surface_v1'
    });
    this.surfaceMaterial.name = 'shell_stair_surface';

    this.cutEdgeMaterial = createPapercraftMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.94,
      isCutEdge: true,
      cacheTag: 'shell_folding_stair_cut_edge_v1'
    });
    this.cutEdgeMaterial.name = 'shell_stair_cut_edge';

    const boneMap = {} as Record<ShellFoldingStairBoneName, THREE.Bone>;
    for (const bDef of this.spec.bones) {
      const bName = bDef.name as ShellFoldingStairBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      if (bName === 'hinge_platform') {
        bone.position.set(bDef.position[0], this.spec.proportions.topLandingY, bDef.position[2]);
      } else if (bName.startsWith('stair_seg_') && bName !== 'stair_seg_1') {
        bone.position.set(0, -this.stepRise, this.spec.proportions.stepRunZ);
      } else {
        bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      }
      boneMap[bName] = bone;
      if (bDef.parent) boneMap[bDef.parent as ShellFoldingStairBoneName].add(bone);
      else this.root.add(bone);
    }
    this.bones = boneMap;
    this.stepBones = [
      this.bones.stair_seg_1,
      this.bones.stair_seg_2,
      this.bones.stair_seg_3,
      this.bones.stair_seg_4,
      this.bones.stair_seg_5,
      this.bones.stair_seg_6
    ];

    const socketMap = {} as Record<ShellFoldingStairSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as ShellFoldingStairSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      if (sName === 'groundBottom') {
        anchor.position.set(0, 0, this.spec.proportions.stepRunZ * this.spec.proportions.stepCount);
      } else {
        anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      }
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assemblePapercraftParts();
    this.setStairState('deployed');
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    this.ownedGeometries.push(geom);
    return geom;
  }

  private assemblePapercraftParts(): void {
    const twoMats = [this.surfaceMaterial, this.cutEdgeMaterial];

    const platformMesh = new THREE.Mesh(this.trackGeometry(buildScallopHingePlatformGeometry(this.spec)), twoMats);
    platformMesh.name = 'part_scallop_hinge_platform';
    platformMesh.castShadow = true;
    platformMesh.receiveShadow = true;
    this.bones.hinge_platform.add(platformMesh);

    for (let i = 0; i < this.stepBones.length; i++) {
      const segMesh = new THREE.Mesh(
        this.trackGeometry(buildAccordionStairSegmentGeometry(this.spec, i, this.stepRise)),
        twoMats
      );
      segMesh.name = `part_stair_segment_${i + 1}`;
      segMesh.castShadow = true;
      segMesh.receiveShadow = true;
      this.stepBones[i].add(segMesh);
    }
  }

  private applyAccordionKinematics(): void {
    const prop = this.spec.proportions;
    const foldFactor = 1.0 - this.deployProgress;

    let prevWorldAngle = 0.0;
    for (let i = 0; i < this.stepBones.length; i++) {
      const targetWorldFoldAngle = i % 2 === 0 ? prop.oddFoldWorldAngleRad : prop.evenFoldWorldAngleRad;
      const worldAngle = foldFactor * targetWorldFoldAngle;
      const localHingeAngle = worldAngle - prevWorldAngle;
      this.stepBones[i].rotation.set(localHingeAngle, 0, 0);
      prevWorldAngle = worldAngle;
    }
  }

  public setStairState(state: ShellStairStateName, immediate = true): void {
    this.stairState = state;
    const target = state === 'deployed' ? 1.0 : 0.0;
    this.targetDeployProgress = target;
    if (immediate) {
      this.deployProgress = target;
      this.applyAccordionKinematics();
    }
  }

  public setDeployProgress(progress01: number): void {
    const clamped = THREE.MathUtils.clamp(progress01, 0, 1);
    this.deployProgress = clamped;
    this.targetDeployProgress = clamped;
    this.stairState = clamped >= 0.995 ? 'deployed' : 'folded';
    this.applyAccordionKinematics();
  }

  public getDeployProgress(): number {
    return this.deployProgress;
  }

  public getStairState(): ShellStairStateName {
    return this.stairState;
  }

  public update(dtSec: number): void {
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;
    if (Math.abs(this.deployProgress - this.targetDeployProgress) > 1e-5) {
      const maxDelta = this.spec.proportions.deployTransitionSpeedPerSec * dtSec;
      if (this.deployProgress < this.targetDeployProgress) {
        this.deployProgress = Math.min(this.targetDeployProgress, this.deployProgress + maxDelta);
      } else {
        this.deployProgress = Math.max(this.targetDeployProgress, this.deployProgress - maxDelta);
      }
      this.stairState = this.deployProgress >= 0.995 ? 'deployed' : 'folded';
      this.applyAccordionKinematics();
    }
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

  public getNavigationProxy(): ShellStairNavigationProxy {
    const prop = this.spec.proportions;
    const totalRunZ = prop.stepRunZ * prop.stepCount;
    const traversable = this.deployProgress >= 0.995;

    this.root.updateWorldMatrix(true, true);
    const footLocal = new THREE.Vector3(0, -this.stepRise, prop.stepRunZ);
    const footWorld = footLocal.applyMatrix4(this.bones.stair_seg_6.matrixWorld);
    const slopeDeg = (Math.atan2(prop.topLandingY, totalRunZ) * 180) / Math.PI;

    return {
      stairState: this.stairState,
      deployProgress: +this.deployProgress.toFixed(4),
      traversable,
      bottomFootWorldY: +Math.max(0, footWorld.y).toFixed(4),
      topLandingY: prop.topLandingY,
      slopeAngleDeg: +slopeDeg.toFixed(2),
      corridorWidthMeters: traversable ? +(prop.stairWidthX - prop.wingGuardThickness * 2).toFixed(3) : 0.0,
      rampSegmentLocal: traversable
        ? {
            bottomEntry: [0.0, 0.0, +totalRunZ.toFixed(3)],
            topExit: [0.0, prop.topLandingY, -0.26]
          }
        : null
    };
  }

  public getSocketWorldPosition(socket: ShellFoldingStairSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): PropBudgetStats {
    let triangles = 0, bones = 0, meshes = 0, drawCalls = 0;
    const matSet = new Set<THREE.Material>();

    this.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) bones += 1;
      if ((obj as THREE.Mesh).isMesh) {
        meshes += 1;
        const mesh = obj as THREE.Mesh;
        const geom = mesh.geometry;
        triangles += geom.index ? geom.index.count / 3 : geom.getAttribute('position').count / 3;
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => matSet.add(m));
          drawCalls += geom.groups.length > 0 ? geom.groups.filter((g) => g.count > 0).length : 1;
        } else if (mesh.material) {
          matSet.add(mesh.material);
          drawCalls += 1;
        }
      }
    });

    return { triangles: Math.round(triangles), bones, materials: matSet.size, meshes, drawCalls };
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) g.dispose();
    this.ownedGeometries.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createShellFoldingStairProp(customSpec?: DeepPartial<ShellFoldingStairAssetSpec>): ShellFoldingStairProp {
  return new ShellFoldingStairProp(customSpec);
}
