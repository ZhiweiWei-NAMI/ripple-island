import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type EbbTideStateName = 'low-tide' | 'mid-tide' | 'high-tide';

export type EbbTidePathSocketName =
  | 'ground'
  | 'bankStart'
  | 'causewayMid'
  | 'bankEnd'
  | 'tideFoamEdge';

export type EbbTidePathBoneName =
  | 'root'
  | 'causeway_base'
  | 'tide_hub'
  | 'tide_sheet_north'
  | 'foam_lace_north'
  | 'tide_sheet_south'
  | 'foam_lace_south';

export type DeepPartial<T> = T extends ReadonlyArray<unknown>
  ? T
  : T extends (...args: never[]) => unknown
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

export interface EbbTidePathAssetSpec {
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
    totalSpanX: number;
    totalDepthZ: number;
    seaBedThickness: number;
    bankTopY: number;
    bankStepY: number;
    causewayWetY: number;
    causewayDryY: number;
    steppingStoneTopY: number;
    lowTideWaterY: number;
    midTideWaterY: number;
    highTideWaterY: number;
    lowTideRetreatZ: number;
    highTideAdvanceZ: number;
    passableMaxTideLevel: number;
    foamBreathAmpZ: number;
    foamBreathAmpY: number;
    foamBreathHz: number;
  };
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<
    EbbTidePathSocketName,
    { bone: EbbTidePathBoneName; offset: [number, number, number]; purpose: string }
  >;
  states: Record<
    EbbTideStateName,
    { tideLevel: number; passable: boolean; description: string }
  >;
}

export interface EbbTideNavigationProxy {
  readonly tideState: EbbTideStateName;
  readonly tideLevel: number;
  readonly passable: boolean;
  readonly passableMaxTideLevel: number;
  readonly waterSurfaceY: number;
  readonly causewayDeckY: number;
  readonly clearanceAboveWaterMeters: number;
  readonly corridorWidthMeters: number;
  readonly waypointsLocal: ReadonlyArray<readonly [number, number, number]>;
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

const DEFAULT_SPEC = assetSpecJson as unknown as EbbTidePathAssetSpec;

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
 * Compact extruded papercraft slab / faceted rock:
 * - Single-wall cut-edge mode (`singleCutWall: true`) eliminates double-wall triangles on thin paper layers & stones
 * - Optional bottom cap (`includeBottom: true` only on outermost seabed base) eliminates buried interior faces
 */
function buildStarPolygonSlabGeometry(opts: {
  ringXZ: Array<[number, number]>;
  yBottom: number;
  yTop: number;
  topScale?: number;
  crownLiftY?: number;
  colTop: THREE.Color;
  colSide: THREE.Color;
  colEdge: THREE.Color;
  cutRimHeight?: number;
  singleCutWall?: boolean;
  includeBottom?: boolean;
}): THREE.BufferGeometry {
  const { ringXZ, yBottom, yTop, colTop, colSide, colEdge } = opts;
  const topScale = opts.topScale ?? 1.0;
  const crownLiftY = opts.crownLiftY ?? 0.0;
  const singleWall = opts.singleCutWall ?? false;
  const includeBottom = opts.includeBottom ?? false;
  const cutRimH = singleWall ? yTop - yBottom : Math.min(yTop - yBottom, opts.cutRimHeight ?? 0.018);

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

  const topPts: Array<[number, number]> = ringXZ.map(([x, z]) => [
    cx + (x - cx) * topScale,
    cz + (z - cz) * topScale
  ]);
  const yRimSplit = yTop - cutRimH;
  const splitT = (yRimSplit - yBottom) / Math.max(1e-5, yTop - yBottom);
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
      0.12,
      (ringXZ[i][1] + ringXZ[j][1]) * 0.5 - cz
    ).normalize();

    pushOrientedTriangle(
      surfIdx,
      positions,
      cTopIdx,
      topRingIdx[i],
      topRingIdx[j],
      crownLiftY > 0.005 ? outDir.clone().setY(0.85).normalize() : upDir
    );
    if (includeBottom) {
      pushOrientedTriangle(surfIdx, positions, cBotIdx, botRingIdx[j], botRingIdx[i], downDir);
    }

    pushOrientedQuad(
      edgeIdx,
      positions,
      addV(topPts[i][0], yTop, topPts[i][1], colEdge),
      addV(midPts[i][0], yRimSplit, midPts[i][1], colEdge),
      addV(midPts[j][0], yRimSplit, midPts[j][1], colEdge),
      addV(topPts[j][0], yTop, topPts[j][1], colEdge),
      outDir
    );

    if (!singleWall && yRimSplit - yBottom > 0.003) {
      const facetCol = i % 2 === 0 ? colSide : colTop.clone().lerp(colSide, 0.72);
      pushOrientedQuad(
        surfIdx,
        positions,
        addV(midPts[i][0], yRimSplit, midPts[i][1], facetCol),
        addV(ringXZ[i][0], yBottom, ringXZ[i][1], facetCol),
        addV(ringXZ[j][0], yBottom, ringXZ[j][1], facetCol),
        addV(midPts[j][0], yRimSplit, midPts[j][1], facetCol),
        outDir
      );
    }
  }

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx);
}

/**
 * Compact extruded papercraft ribbon sheet (zigzag sandbars, turquoise sea layers, scalloped foam lace)
 * with single-tier warm-white cut-paper perimeter walls and zero hidden interior bottom triangles.
 */
function buildRibbonSheetSlabGeometry(opts: {
  northEdgeXZ: Array<[number, number]>;
  southEdgeXZ: Array<[number, number]>;
  yBottom: number;
  yTop: number;
  colTop: THREE.Color;
  colSide: THREE.Color;
  colEdge: THREE.Color;
  northWallEdge?: boolean;
  southWallEdge?: boolean;
}): THREE.BufferGeometry {
  const { northEdgeXZ, southEdgeXZ, yBottom, yTop, colTop, colSide, colEdge } = opts;
  const count = Math.min(northEdgeXZ.length, southEdgeXZ.length);
  const northIsCut = opts.northWallEdge ?? true;
  const southIsCut = opts.southWallEdge ?? true;

  const positions: number[] = [], colors: number[] = [], surfIdx: number[] = [], edgeIdx: number[] = [];
  const addV = (x: number, y: number, z: number, c: THREE.Color): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return idx;
  };

  const upDir = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < count - 1; i++) {
    const n0 = northEdgeXZ[i], n1 = northEdgeXZ[i + 1];
    const s0 = southEdgeXZ[i], s1 = southEdgeXZ[i + 1];
    const topCol = i % 2 === 0 ? colTop : colTop.clone().lerp(colSide, 0.14);

    pushOrientedQuad(
      surfIdx,
      positions,
      addV(n0[0], yTop, n0[1], topCol),
      addV(s0[0], yTop, s0[1], topCol),
      addV(s1[0], yTop, s1[1], topCol),
      addV(n1[0], yTop, n1[1], topCol),
      upDir
    );

    const nTan = new THREE.Vector3(n1[0] - n0[0], 0, n1[1] - n0[1]).normalize();
    const nOut = new THREE.Vector3(nTan.z, 0, -nTan.x);
    if (nOut.z > 0) nOut.negate();
    pushOrientedQuad(
      northIsCut ? edgeIdx : surfIdx,
      positions,
      addV(n0[0], yTop, n0[1], northIsCut ? colEdge : colSide),
      addV(n0[0], yBottom, n0[1], northIsCut ? colEdge : colSide),
      addV(n1[0], yBottom, n1[1], northIsCut ? colEdge : colSide),
      addV(n1[0], yTop, n1[1], northIsCut ? colEdge : colSide),
      nOut
    );

    const sTan = new THREE.Vector3(s1[0] - s0[0], 0, s1[1] - s0[1]).normalize();
    const sOut = new THREE.Vector3(-sTan.z, 0, sTan.x);
    if (sOut.z < 0) sOut.negate();
    pushOrientedQuad(
      southIsCut ? edgeIdx : surfIdx,
      positions,
      addV(s0[0], yTop, s0[1], southIsCut ? colEdge : colSide),
      addV(s0[0], yBottom, s0[1], southIsCut ? colEdge : colSide),
      addV(s1[0], yBottom, s1[1], southIsCut ? colEdge : colSide),
      addV(s1[0], yTop, s1[1], southIsCut ? colEdge : colSide),
      sOut
    );
  }

  const nFirst = northEdgeXZ[0], sFirst = southEdgeXZ[0];
  pushOrientedQuad(
    edgeIdx,
    positions,
    addV(nFirst[0], yTop, nFirst[1], colEdge),
    addV(nFirst[0], yBottom, nFirst[1], colEdge),
    addV(sFirst[0], yBottom, sFirst[1], colEdge),
    addV(sFirst[0], yTop, sFirst[1], colEdge),
    new THREE.Vector3(-1, 0, 0)
  );

  const nLast = northEdgeXZ[count - 1], sLast = southEdgeXZ[count - 1];
  pushOrientedQuad(
    edgeIdx,
    positions,
    addV(nLast[0], yTop, nLast[1], colEdge),
    addV(sLast[0], yTop, sLast[1], colEdge),
    addV(sLast[0], yBottom, sLast[1], colEdge),
    addV(nLast[0], yBottom, nLast[1], colEdge),
    new THREE.Vector3(1, 0, 0)
  );

  return finalizeTwoGroupGeometry(positions, colors, surfIdx, edgeIdx);
}

function makeRegularRingXZ(cx: number, cz: number, rx: number, rz: number, sides: number, rot = 0): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]);
  }
  return pts;
}

function makeStarfishRingXZ(cx: number, cz: number, rOuter: number, rInner: number, rot = 0.25): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const a = rot + (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return pts;
}

export class EbbTidePathProp {
  public readonly spec: EbbTidePathAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<EbbTidePathBoneName, THREE.Bone>;
  public readonly sockets: Record<EbbTidePathSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<EbbTidePathBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private tideLevel = 0.0;
  private tideState: EbbTideStateName = 'low-tide';
  private elapsedSec = 0.0;

  constructor(customSpec?: DeepPartial<EbbTidePathAssetSpec>) {
    this.spec = customSpec
      ? deepMergeSpec<EbbTidePathAssetSpec>(DEFAULT_SPEC, customSpec)
      : deepMergeSpec<EbbTidePathAssetSpec>(DEFAULT_SPEC);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPapercraftMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.88,
      isCutEdge: false,
      cacheTag: 'ebb_tide_path_surface_v1'
    });
    this.surfaceMaterial.name = 'ebb_tide_surface';

    this.cutEdgeMaterial = createPapercraftMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.94,
      isCutEdge: true,
      cacheTag: 'ebb_tide_path_cut_edge_v1'
    });
    this.cutEdgeMaterial.name = 'ebb_tide_cut_edge';

    const boneMap = {} as Record<EbbTidePathBoneName, THREE.Bone>;
    const restMap = {} as Record<EbbTidePathBoneName, THREE.Vector3>;
    for (const bDef of this.spec.bones) {
      const bName = bDef.name as EbbTidePathBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;
      if (bDef.parent) boneMap[bDef.parent as EbbTidePathBoneName].add(bone);
      else this.root.add(bone);
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<EbbTidePathSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as EbbTidePathSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assemblePapercraftParts();
    this.setTideState('low-tide');
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    this.ownedGeometries.push(geom);
    return geom;
  }

  private assemblePapercraftParts(): void {
    const p = this.spec.palette;
    const prop = this.spec.proportions;
    const twoMats = [this.surfaceMaterial, this.cutEdgeMaterial];

    const colEdge = new THREE.Color(p.paperWhiteEdge);
    const colDryGold = new THREE.Color(p.drySandGold);
    const colDryWarm = new THREE.Color(p.drySandWarm);
    const colWetAmber = new THREE.Color(p.wetSandAmber);
    const colDeepSea = new THREE.Color(p.deepSeaTeal);
    const colDeepShade = new THREE.Color(p.deepSeaShade);
    const colTurquoise = new THREE.Color(p.shallowTurquoise);
    const colTurqShade = new THREE.Color(p.shallowTurquoiseShade);
    const colFoamWhite = new THREE.Color(p.tideFoamWhite);
    const colFoamTint = new THREE.Color(p.tideFoamTint);
    const colReef = new THREE.Color(p.reefGreyPurple);
    const colReefDark = new THREE.Color(p.reefDarkPurple);
    const colWood = new THREE.Color(p.mooringWood);
    const colRope = new THREE.Color(p.mooringRope);
    const colStarfish = new THREE.Color(p.starfishCoral);

    const baseParts: THREE.BufferGeometry[] = [];
    const halfX = prop.totalSpanX * 0.5;
    const halfZ = prop.totalDepthZ * 0.5;

    // 1a. Deep-sea base bed grounded flush at y = 0.000m (with bottom cap)
    baseParts.push(
      buildStarPolygonSlabGeometry({
        ringXZ: [
          [-halfX, -halfZ * 0.62],
          [-halfX * 0.72, -halfZ],
          [halfX * 0.72, -halfZ],
          [halfX, -halfZ * 0.62],
          [halfX, halfZ * 0.62],
          [halfX * 0.72, halfZ],
          [-halfX * 0.72, halfZ],
          [-halfX, halfZ * 0.62]
        ],
        yBottom: 0.0,
        yTop: prop.seaBedThickness,
        colTop: colDeepSea,
        colSide: colDeepShade,
        colEdge,
        singleCutWall: true,
        includeBottom: true
      })
    );

    // 1b. Zigzag sandbar causeway spine (two contour tiers: wet amber apron + dry honey-gold crest)
    const spineStations: Array<{ x: number; z: number; hwWet: number; hwDry: number }> = [
      { x: -1.42, z: 0.06, hwWet: 0.58, hwDry: 0.42 },
      { x: -0.74, z: 0.22, hwWet: 0.51, hwDry: 0.35 },
      { x: 0.02, z: 0.04, hwWet: 0.48, hwDry: 0.33 },
      { x: 0.72, z: -0.2, hwWet: 0.51, hwDry: 0.35 },
      { x: 1.42, z: -0.05, hwWet: 0.58, hwDry: 0.42 }
    ];

    baseParts.push(
      buildRibbonSheetSlabGeometry({
        northEdgeXZ: spineStations.map((s) => [s.x, s.z - s.hwWet]),
        southEdgeXZ: spineStations.map((s) => [s.x, s.z + s.hwWet]),
        yBottom: 0.024,
        yTop: prop.causewayWetY,
        colTop: colWetAmber,
        colSide: colWetAmber.clone().multiplyScalar(0.84),
        colEdge
      }),
      buildRibbonSheetSlabGeometry({
        northEdgeXZ: spineStations.map((s) => [s.x, s.z - s.hwDry]),
        southEdgeXZ: spineStations.map((s) => [s.x, s.z + s.hwDry]),
        yBottom: prop.causewayWetY - 0.004,
        yTop: prop.causewayDryY,
        colTop: colDryWarm,
        colSide: colWetAmber,
        colEdge
      })
    );

    // 1c. Start (-X) & End (+X) elevated dry honey-gold sandstone banks (above high-tide line y = 0.34m)
    for (const side of [-1, 1] as const) {
      const cx = side * 1.68;
      const cz = side < 0 ? 0.06 : -0.06;
      baseParts.push(
        buildStarPolygonSlabGeometry({
          ringXZ: makeRegularRingXZ(cx, cz, 0.54, 0.72, 6, side < 0 ? 0.15 : -0.2),
          yBottom: 0.024,
          yTop: prop.bankStepY,
          topScale: 0.95,
          colTop: colWetAmber,
          colSide: colWetAmber.clone().multiplyScalar(0.82),
          colEdge,
          cutRimHeight: 0.018
        }),
        buildStarPolygonSlabGeometry({
          ringXZ: makeRegularRingXZ(cx + side * 0.04, cz, 0.43, 0.56, 6, side < 0 ? 0.18 : -0.18),
          yBottom: prop.bankStepY - 0.005,
          yTop: prop.bankTopY,
          topScale: 0.94,
          colTop: colDryGold,
          colSide: colDryWarm,
          colEdge,
          cutRimHeight: 0.02
        }),
        // Faceted grey-purple corner guard reef rock
        buildStarPolygonSlabGeometry({
          ringXZ: makeRegularRingXZ(cx + side * 0.16, cz - side * 0.42, 0.22, 0.19, 5, 0.4),
          yBottom: prop.bankStepY,
          yTop: prop.bankTopY + 0.09,
          topScale: 0.7,
          crownLiftY: 0.032,
          colTop: colReef,
          colSide: colReefDark,
          colEdge,
          cutRimHeight: 0.016
        })
      );

      // Short wooden mooring bollard + warm rope collar
      const bx = cx - side * 0.14;
      const bz = cz + side * 0.36;
      baseParts.push(
        buildStarPolygonSlabGeometry({
          ringXZ: makeRegularRingXZ(bx, bz, 0.068, 0.068, 5, 0.2),
          yBottom: prop.bankTopY - 0.005,
          yTop: prop.bankTopY + 0.16,
          topScale: 0.92,
          colTop: colWood,
          colSide: colWood.clone().multiplyScalar(0.8),
          colEdge,
          singleCutWall: false,
          cutRimHeight: 0.014
        }),
        buildStarPolygonSlabGeometry({
          ringXZ: makeRegularRingXZ(bx, bz, 0.082, 0.082, 5, 0.2),
          yBottom: prop.bankTopY + 0.095,
          yTop: prop.bankTopY + 0.125,
          colTop: colRope,
          colSide: colDryWarm,
          colEdge,
          singleCutWall: true
        })
      );
    }

    // 1d. Staggered flat grey-purple stepping stones + tall mid-channel reef sentinel + coral starfish
    const steppingStones: Array<{ x: number; z: number; rx: number; rz: number; yTop: number; rot: number; crown?: number }> = [
      { x: -1.04, z: 0.14, rx: 0.19, rz: 0.15, yTop: prop.steppingStoneTopY, rot: 0.2 },
      { x: -0.54, z: 0.23, rx: 0.22, rz: 0.17, yTop: prop.steppingStoneTopY + 0.008, rot: -0.35 },
      { x: 0.02, z: 0.04, rx: 0.24, rz: 0.18, yTop: prop.steppingStoneTopY + 0.01, rot: 0.12 },
      { x: 0.56, z: -0.19, rx: 0.21, rz: 0.16, yTop: prop.steppingStoneTopY + 0.006, rot: 0.45 },
      { x: 1.04, z: -0.11, rx: 0.19, rz: 0.15, yTop: prop.steppingStoneTopY, rot: -0.18 },
      { x: -0.22, z: -0.34, rx: 0.17, rz: 0.14, yTop: 0.146, rot: 0.5 },
      { x: 0.26, z: 0.42, rx: 0.2, rz: 0.17, yTop: 0.262, rot: -0.4, crown: 0.026 }
    ];

    for (const st of steppingStones) {
      baseParts.push(
        buildStarPolygonSlabGeometry({
          ringXZ: makeRegularRingXZ(st.x, st.z, st.rx, st.rz, 5, st.rot),
          yBottom: 0.1,
          yTop: st.yTop,
          topScale: 0.86,
          crownLiftY: st.crown ?? 0.004,
          colTop: colReef,
          colSide: colReefDark,
          colEdge,
          singleCutWall: st.yTop < 0.22
        })
      );
    }

    baseParts.push(
      buildStarPolygonSlabGeometry({
        ringXZ: makeStarfishRingXZ(-0.82, -0.14, 0.105, 0.048, 0.3),
        yBottom: prop.causewayDryY - 0.002,
        yTop: prop.causewayDryY + 0.02,
        topScale: 0.9,
        crownLiftY: 0.008,
        colTop: colStarfish,
        colSide: colStarfish,
        colEdge,
        singleCutWall: true
      })
    );

    const causewayMesh = new THREE.Mesh(this.trackGeometry(mergeTwoGroupGeometries(baseParts, true)), twoMats);
    causewayMesh.name = 'part_causeway_and_banks';
    causewayMesh.castShadow = true;
    causewayMesh.receiveShadow = true;
    this.bones.causeway_base.add(causewayMesh);

    // =========================================================================
    // Meshes 2–5: Dynamic North & South turquoise sea sheets + scalloped white foam lace (9 crisp origami wave stations)
    // =========================================================================
    const waveCols = 9;
    const xMin = -1.38, xMax = 1.38;

    for (const side of [-1, 1] as const) {
      const sheetBone = side < 0 ? this.bones.tide_sheet_north : this.bones.tide_sheet_south;
      const foamBone = side < 0 ? this.bones.foam_lace_north : this.bones.foam_lace_south;
      const suffix = side < 0 ? 'north' : 'south';

      const outerZ = side * 0.80;
      const sheetNorth: Array<[number, number]> = [];
      const sheetSouth: Array<[number, number]> = [];
      const foamNorth: Array<[number, number]> = [];
      const foamSouth: Array<[number, number]> = [];

      for (let i = 0; i < waveCols; i++) {
        const u = i / (waveCols - 1);
        const x = THREE.MathUtils.lerp(xMin, xMax, u);
        const wave =
          Math.sin(u * Math.PI * 3.0 + (side < 0 ? 0.3 : 1.4)) * 0.095 +
          (i % 2 === 0 ? 0.042 : -0.042);
        const innerShoreZ = -side * (0.04 + wave);
        const foamTipZ = innerShoreZ - side * (0.135 + (i % 2 === 0 ? 0.052 : 0.012));
        const foamBackZ = innerShoreZ + side * 0.045;

        if (side < 0) {
          sheetNorth.push([x, outerZ]);
          sheetSouth.push([x, innerShoreZ]);
          foamNorth.push([x, foamBackZ]);
          foamSouth.push([x, foamTipZ]);
        } else {
          sheetNorth.push([x, innerShoreZ]);
          sheetSouth.push([x, outerZ]);
          foamNorth.push([x, foamTipZ]);
          foamSouth.push([x, foamBackZ]);
        }
      }

      const seaSheetMesh = new THREE.Mesh(
        this.trackGeometry(
          buildRibbonSheetSlabGeometry({
            northEdgeXZ: sheetNorth,
            southEdgeXZ: sheetSouth,
            yBottom: -0.022,
            yTop: 0.0,
            colTop: colTurquoise,
            colSide: colTurqShade,
            colEdge
          })
        ),
        twoMats
      );
      seaSheetMesh.name = `part_tide_sheet_${suffix}`;
      seaSheetMesh.receiveShadow = true;
      sheetBone.add(seaSheetMesh);

      const foamLaceMesh = new THREE.Mesh(
        this.trackGeometry(
          buildRibbonSheetSlabGeometry({
            northEdgeXZ: foamNorth,
            southEdgeXZ: foamSouth,
            yBottom: -0.009,
            yTop: 0.005,
            colTop: colFoamWhite,
            colSide: colFoamTint,
            colEdge
          })
        ),
        twoMats
      );
      foamLaceMesh.name = `part_foam_lace_${suffix}`;
      foamBone.add(foamLaceMesh);
    }
  }

  private applyTideKinematics(): void {
    const prop = this.spec.proportions;
    const b = this.bones;
    const rest = this.restBonePositions;
    const lv = this.tideLevel;

    const baseWaterY =
      lv <= 0.5
        ? THREE.MathUtils.lerp(prop.lowTideWaterY, prop.midTideWaterY, lv * 2.0)
        : THREE.MathUtils.lerp(prop.midTideWaterY, prop.highTideWaterY, (lv - 0.5) * 2.0);

    const phase = this.elapsedSec * prop.foamBreathHz * Math.PI * 2;
    const breathY = Math.sin(phase) * prop.foamBreathAmpY;
    const breathZ = Math.sin(phase) * prop.foamBreathAmpZ;
    const foamFlutterZ = Math.cos(phase * 1.5) * (prop.foamBreathAmpZ * 0.55);

    b.tide_hub.position.set(0, Math.max(0.056, baseWaterY + breathY), 0);

    const spreadZ = THREE.MathUtils.lerp(prop.lowTideRetreatZ, prop.highTideAdvanceZ, lv);
    b.tide_sheet_north.position.set(0, rest.tide_sheet_north.y, rest.tide_sheet_north.z - spreadZ - breathZ);
    b.tide_sheet_south.position.set(0, rest.tide_sheet_south.y, rest.tide_sheet_south.z + spreadZ + breathZ);

    b.foam_lace_north.position.set(0, rest.foam_lace_north.y, foamFlutterZ);
    b.foam_lace_south.position.set(0, rest.foam_lace_south.y, -foamFlutterZ);
  }

  public setTideState(state: EbbTideStateName): void {
    this.tideState = state;
    const preset = this.spec.states[state];
    this.tideLevel = THREE.MathUtils.clamp(preset ? preset.tideLevel : 0, 0, 1);
    this.applyTideKinematics();
  }

  public setTideLevel(level01: number): void {
    this.tideLevel = THREE.MathUtils.clamp(level01, 0, 1);
    if (this.tideLevel <= 0.25) this.tideState = 'low-tide';
    else if (this.tideLevel < 0.75) this.tideState = 'mid-tide';
    else this.tideState = 'high-tide';
    this.applyTideKinematics();
  }

  public getTideState(): EbbTideStateName {
    return this.tideState;
  }

  public getTideLevel(): number {
    return this.tideLevel;
  }

  public update(dtSec: number): void {
    if (Number.isFinite(dtSec) && dtSec > 0) {
      this.elapsedSec += dtSec;
    }
    this.applyTideKinematics();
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

  public getNavigationProxy(): EbbTideNavigationProxy {
    const prop = this.spec.proportions;
    const waterY = this.bones.tide_hub.position.y;
    const deckY = prop.causewayDryY;
    const passable = this.tideLevel <= prop.passableMaxTideLevel;
    return {
      tideState: this.tideState,
      tideLevel: this.tideLevel,
      passable,
      passableMaxTideLevel: prop.passableMaxTideLevel,
      waterSurfaceY: +waterY.toFixed(4),
      causewayDeckY: deckY,
      clearanceAboveWaterMeters: +(deckY - waterY).toFixed(4),
      corridorWidthMeters: passable ? 0.72 : 0.0,
      waypointsLocal: [
        [-1.72, prop.bankTopY, 0.06],
        [-0.54, prop.steppingStoneTopY, 0.23],
        [0.02, prop.steppingStoneTopY, 0.04],
        [0.56, prop.steppingStoneTopY, -0.19],
        [1.72, prop.bankTopY, -0.06]
      ]
    };
  }

  public getSocketWorldPosition(socket: EbbTidePathSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createEbbTidePathProp(customSpec?: DeepPartial<EbbTidePathAssetSpec>): EbbTidePathProp {
  return new EbbTidePathProp(customSpec);
}
