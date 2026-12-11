import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type DeepPartial<T> = T extends ReadonlyArray<infer U>
  ? ReadonlyArray<DeepPartial<U>>
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export type SealVariantState = 'normal' | 'awakened';

export interface SurfaceFeedbackState {
  /** External telegraph rim intensity in [0, 1]. Default 0. */
  telegraph?: number;
  /** External hit-flash mix in [0, 1]. Default 0. */
  hitFlash?: number;
}

export interface ItemBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
}

export type MossSealBoneName = 'root' | 'seal_body' | 'sprout_emblem';
export type MossSealSocketName = 'ground' | 'grip' | 'pedestalMount' | 'emblemCenter' | 'keyBitTip';

export interface MossSealAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  displayName: string;
  category: string;
  islandId: string;
  palette: Record<string, string>;
  bones: Array<{
    name: MossSealBoneName;
    parent: MossSealBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    MossSealSocketName,
    {
      bone: MossSealBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
}

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uAwakened: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
  uAwakenGlowColor: { value: THREE.Color };
}

interface TaggedPart {
  geom: THREE.BufferGeometry;
  materialIndex: 0 | 1;
}

const DEFAULT_SPEC = assetSpecJson as unknown as MossSealAssetSpec;

function mergeSpec(
  base: MossSealAssetSpec,
  override?: DeepPartial<MossSealAssetSpec>
): MossSealAssetSpec {
  if (!override) {
    return {
      ...base,
      palette: { ...base.palette },
      bones: base.bones.map((b) => ({ ...b, position: [...b.position] as [number, number, number] })),
      sockets: Object.fromEntries(
        Object.entries(base.sockets).map(([k, v]) => [
          k,
          { ...v, offset: [...v.offset] as [number, number, number] }
        ])
      ) as MossSealAssetSpec['sockets']
    };
  }

  const sockets = {} as MossSealAssetSpec['sockets'];
  for (const key of Object.keys(base.sockets) as MossSealSocketName[]) {
    const bSock = base.sockets[key];
    const oSock = override.sockets?.[key];
    sockets[key] = {
      bone: (oSock?.bone as MossSealBoneName | undefined) ?? bSock.bone,
      offset: oSock?.offset
        ? [
            oSock.offset[0] ?? bSock.offset[0],
            oSock.offset[1] ?? bSock.offset[1],
            oSock.offset[2] ?? bSock.offset[2]
          ]
        : [...bSock.offset],
      purpose: oSock?.purpose ?? bSock.purpose
    };
  }

  const bones = override.bones
    ? override.bones.map((b, i) => {
        const fb = base.bones[Math.min(i, base.bones.length - 1)];
        return {
          name: (b?.name as MossSealBoneName | undefined) ?? fb.name,
          parent: (b?.parent !== undefined ? b.parent : fb.parent) as MossSealBoneName | null,
          position: [
            b?.position?.[0] ?? fb.position[0],
            b?.position?.[1] ?? fb.position[1],
            b?.position?.[2] ?? fb.position[2]
          ] as [number, number, number]
        };
      })
    : base.bones.map((b) => ({ ...b, position: [...b.position] as [number, number, number] }));

  const palette: Record<string, string> = { ...base.palette };
  if (override.palette) {
    for (const [k, v] of Object.entries(override.palette)) {
      if (typeof v === 'string') palette[k] = v;
    }
  }

  return {
    schema: override.schema ?? base.schema,
    id: override.id ?? base.id,
    assetCode: override.assetCode ?? base.assetCode,
    displayName: override.displayName ?? base.displayName,
    category: override.category ?? base.category,
    islandId: override.islandId ?? base.islandId,
    palette,
    bones,
    sockets
  };
}

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: {
    cacheKey: string;
    flatShading: boolean;
    roughness: number;
    metalness?: number;
    emissiveHex?: string;
    emissiveIntensity?: number;
  }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.FrontSide,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: opts.metalness ?? 0.08,
    emissive: opts.emissiveHex ? new THREE.Color(opts.emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0.0
  });

  mat.customProgramCacheKey = () => opts.cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uAwakened = uniforms.uAwakened;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;
    shader.uniforms.uAwakenGlowColor = uniforms.uAwakenGlowColor;

    shader.fragmentShader =
      `
      uniform float uTelegraph;
      uniform float uHitFlash;
      uniform float uAwakened;
      uniform vec3 uTelegraphColor;
      uniform vec3 uHitFlashColor;
      uniform vec3 uAwakenGlowColor;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      if (uAwakened > 0.001) {
        vec3 viewDirA = normalize(vViewPosition);
        float sheen = pow(1.0 - clamp(abs(dot(normalize(normal), viewDirA)), 0.0, 1.0), 1.7);
        gl_FragColor.rgb += uAwakenGlowColor * (0.08 + 0.34 * sheen) * clamp(uAwakened, 0.0, 1.0);
      }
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

class TriCollector {
  public readonly pos: number[] = [];
  public readonly col: number[] = [];

  public addTri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color = ca,
    cc: THREE.Color = ca
  ): void {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const acx = c.x - a.x;
    const acy = c.y - a.y;
    const acz = c.z - a.z;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    if (nx * nx + ny * ny + nz * nz < 1e-16) return;

    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }

  public addQuad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: THREE.Color
  ): void {
    this.addTri(a, b, c, color);
    this.addTri(a, c, d, color);
  }

  public toGeometry(): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geom.deleteAttribute('uv');
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
    return geom;
  }
}

function signedArea2D(pts: ReadonlyArray<readonly [number, number]>): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    area += x0 * y1 - x1 * y0;
  }
  return area * 0.5;
}

function buildCardstockLayer(
  outlinePts: ReadonlyArray<readonly [number, number]>,
  zBack: number,
  zFront: number,
  faceColorFn: (x: number, y: number, isFront: boolean) => THREE.Color,
  outerEdgeHex: string,
  outerEdgeMatIdx: 0 | 1 = 1,
  holesPts?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  holeEdgeHex?: string,
  holeEdgeMatIdx: 0 | 1 = 1
): TaggedPart[] {
  const outer = signedArea2D(outlinePts) >= 0 ? [...outlinePts] : [...outlinePts].reverse();
  const holes = (holesPts ?? []).map((h) => (signedArea2D(h) <= 0 ? [...h] : [...h].reverse()));

  const outerVec = outer.map(([x, y]) => new THREE.Vector2(x, y));
  const holesVec = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)));
  const tris = THREE.ShapeUtils.triangulateShape(outerVec, holesVec);

  const all2D: Array<readonly [number, number]> = [...outer];
  for (const h of holes) all2D.push(...h);

  const frontPts = all2D.map(([x, y]) => new THREE.Vector3(x, y, zFront));
  const backPts = all2D.map(([x, y]) => new THREE.Vector3(x, y, zBack));
  const frontCols = all2D.map(([x, y]) => faceColorFn(x, y, true));
  const backCols = all2D.map(([x, y]) => faceColorFn(x, y, false));

  const surfCol = new TriCollector();
  const edgeCol = new TriCollector();
  const outerTint = new THREE.Color(outerEdgeHex);
  const holeTint = new THREE.Color(holeEdgeHex ?? outerEdgeHex);

  for (const [ia, ib, ic] of tris) {
    const [ax, ay] = all2D[ia];
    const [bx, by] = all2D[ib];
    const [cx, cy] = all2D[ic];
    const cross2 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const i1 = cross2 >= 0 ? ib : ic;
    const i2 = cross2 >= 0 ? ic : ib;
    surfCol.addTri(frontPts[ia], frontPts[i1], frontPts[i2], frontCols[ia], frontCols[i1], frontCols[i2]);
    surfCol.addTri(backPts[ia], backPts[i2], backPts[i1], backCols[ia], backCols[i2], backCols[i1]);
  }

  const outerTarget = outerEdgeMatIdx === 1 ? edgeCol : surfCol;
  for (let i = 0; i < outer.length; i++) {
    const m = (i + 1) % outer.length;
    outerTarget.addQuad(backPts[i], backPts[m], frontPts[m], frontPts[i], outerTint);
  }

  let offset = outer.length;
  const holeTarget = holeEdgeMatIdx === 1 ? edgeCol : surfCol;
  for (const h of holes) {
    const n = h.length;
    for (let i = 0; i < n; i++) {
      const aIdx = offset + i;
      const bIdx = offset + ((i + 1) % n);
      holeTarget.addQuad(backPts[aIdx], backPts[bIdx], frontPts[bIdx], frontPts[aIdx], holeTint);
    }
    offset += n;
  }

  const out: TaggedPart[] = [];
  if (surfCol.pos.length > 0) out.push({ geom: surfCol.toGeometry(), materialIndex: 0 });
  if (edgeCol.pos.length > 0) out.push({ geom: edgeCol.toGeometry(), materialIndex: 1 });
  return out;
}

function buildFoldedLeafSolid(
  perimeterPts: ReadonlyArray<readonly [number, number]>,
  zBack: number,
  zRim: number,
  ridgeApex: [number, number, number],
  facetColorFn: (segIdx: number, midY: number) => THREE.Color,
  backColor: THREE.Color,
  edgeColorHex: string
): TaggedPart[] {
  const outer = signedArea2D(perimeterPts) >= 0 ? [...perimeterPts] : [...perimeterPts].reverse();
  const n = outer.length;
  const rimPts = outer.map(([x, y]) => new THREE.Vector3(x, y, zRim));
  const backPts = outer.map(([x, y]) => new THREE.Vector3(x, y, zBack));
  const apex = new THREE.Vector3(ridgeApex[0], ridgeApex[1], ridgeApex[2]);

  const surfCol = new TriCollector();
  const edgeCol = new TriCollector();
  const edgeTint = new THREE.Color(edgeColorHex);

  const forwardSign = ridgeApex[2] >= zRim ? 1 : -1;

  for (let i = 0; i < n; i++) {
    const m = (i + 1) % n;
    const midY = (outer[i][1] + outer[m][1]) * 0.5;
    const col = facetColorFn(i, midY);
    if (forwardSign > 0) {
      surfCol.addTri(apex, rimPts[i], rimPts[m], col);
      edgeCol.addQuad(backPts[i], backPts[m], rimPts[m], rimPts[i], edgeTint);
    } else {
      surfCol.addTri(apex, rimPts[m], rimPts[i], col);
      edgeCol.addQuad(rimPts[i], rimPts[m], backPts[m], backPts[i], edgeTint);
    }
  }

  for (let i = 1; i < n - 1; i++) {
    if (forwardSign > 0) {
      surfCol.addTri(backPts[0], backPts[i + 1], backPts[i], backColor);
    } else {
      surfCol.addTri(backPts[0], backPts[i], backPts[i + 1], backColor);
    }
  }

  return [
    { geom: surfCol.toGeometry(), materialIndex: 0 },
    { geom: edgeCol.toGeometry(), materialIndex: 1 }
  ];
}

function mergeBoneParts(parts: TaggedPart[]): { geom: THREE.BufferGeometry; hasEdgeGroup: boolean } {
  const mat0Pos: number[] = [];
  const mat0Norm: number[] = [];
  const mat0Col: number[] = [];
  const mat1Pos: number[] = [];
  const mat1Norm: number[] = [];
  const mat1Col: number[] = [];

  for (const part of parts) {
    const g = part.geom.index ? part.geom.toNonIndexed() : part.geom;
    g.deleteAttribute('uv');
    g.computeVertexNormals();

    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const col = g.getAttribute('color');

    const tPos = part.materialIndex === 1 ? mat1Pos : mat0Pos;
    const tNorm = part.materialIndex === 1 ? mat1Norm : mat0Norm;
    const tCol = part.materialIndex === 1 ? mat1Col : mat0Col;

    for (let i = 0; i < pos.count; i++) {
      tPos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      tNorm.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      if (col) tCol.push(col.getX(i), col.getY(i), col.getZ(i));
      else tCol.push(1, 1, 1);
    }

    if (g !== part.geom) g.dispose();
    part.geom.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute([...mat0Pos, ...mat1Pos], 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute([...mat0Norm, ...mat1Norm], 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute([...mat0Col, ...mat1Col], 3));
  merged.deleteAttribute('uv');

  merged.clearGroups();
  const count0 = mat0Pos.length / 3;
  const count1 = mat1Pos.length / 3;
  if (count1 > 0) {
    if (count0 > 0) merged.addGroup(0, count0, 0);
    merged.addGroup(count0, count1, 1);
  }
  merged.computeBoundingSphere();
  return { geom: merged, hasEdgeGroup: count1 > 0 };
}

export class MossSealMesh {
  public readonly spec: MossSealAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<MossSealBoneName, THREE.Bone>;
  public readonly sockets: Record<MossSealSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<MossSealBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private variantState: SealVariantState = 'normal';
  private elapsedSec = 0;
  private disposed = false;

  constructor(customSpec?: DeepPartial<MossSealAssetSpec>) {
    this.spec = mergeSpec(DEFAULT_SPEC, customSpec);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;
    this.root.position.set(0, 0, 0);

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uAwakened: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim ?? '#FF8826') },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint ?? '#FFFDF7') },
      uAwakenGlowColor: { value: new THREE.Color(this.spec.palette.awakenGlow ?? '#DCE89E') }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, {
      cacheKey: 'ripple-a058-moss-seal-surface-v1',
      flatShading: true,
      roughness: 0.82,
      metalness: 0.12
    });
    this.surfaceMaterial.name = `${this.spec.id}_surface`;

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      cacheKey: 'ripple-a058-moss-seal-cut-edge-v1',
      flatShading: false,
      roughness: 0.91,
      metalness: 0.03,
      emissiveHex: this.spec.palette.paperWhiteEdge ?? '#FAF6EE',
      emissiveIntensity: 0.18
    });
    this.cutEdgeMaterial.name = `${this.spec.id}_cut_edge`;

    const boneMap = {} as Record<MossSealBoneName, THREE.Bone>;
    const restMap = {} as Record<MossSealBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bone = new THREE.Bone();
      bone.name = bDef.name;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bDef.name] = bone.position.clone();
      boneMap[bDef.name] = bone;

      if (bDef.parent && boneMap[bDef.parent]) {
        boneMap[bDef.parent].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<MossSealSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as MossSealSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assembleParts();
  }

  private attachBoneBatch(bone: THREE.Bone, meshName: string, parts: TaggedPart[]): THREE.Mesh {
    const { geom, hasEdgeGroup } = mergeBoneParts(parts);
    this.ownedGeometries.push(geom);
    const mat = hasEdgeGroup ? [this.surfaceMaterial, this.cutEdgeMaterial] : this.surfaceMaterial;
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = meshName;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bone.add(mesh);
    return mesh;
  }

  private assembleParts(): void {
    const p = this.spec.palette;
    const cGoldHi = new THREE.Color(p.goldHighlight);
    const cGoldMid = new THREE.Color(p.goldMid);
    const cGoldLo = new THREE.Color(p.goldShadow);
    const cGoldSpine = new THREE.Color(p.goldBackSpine);
    const cMossDark = new THREE.Color(p.deepMossDark);
    const cMossLight = new THREE.Color(p.deepMossLight);
    const cBackLeaf = new THREE.Color(p.backLeafSage);
    const cHillHi = new THREE.Color(p.hillMossLight);
    const cHillMid = new THREE.Color(p.hillMossMid);
    const cHillLo = new THREE.Color(p.hillMossDeep);
    const cSproutHi = new THREE.Color(p.sproutBright);
    const cSproutMid = new THREE.Color(p.sproutLight);
    const cSproutLo = new THREE.Color(p.sproutShade);
    const cStem = new THREE.Color(p.sproutStem);

    const bodyParts: TaggedPart[] = [];

    // 1. Thick 29 mm (-14.5..+14.5 mm) 5-lobed tree-canopy antique-gold outer frame + bottom shaft with right-side dual F-shaped key teeth
    const outerCrownAndFKey: Array<[number, number]> = [
      [-0.015, 0.000],
      [0.015, 0.000],
      [0.022, 0.008],
      [0.022, 0.016],
      [0.039, 0.016],
      [0.039, 0.026],
      [0.022, 0.026],
      [0.022, 0.034],
      [0.045, 0.034],
      [0.045, 0.046],
      [0.022, 0.046],
      [0.022, 0.056],
      [0.068, 0.064],
      [0.098, 0.102],
      [0.077, 0.128],
      [0.079, 0.158],
      [0.037, 0.178],
      [0.000, 0.218],
      [-0.037, 0.178],
      [-0.079, 0.158],
      [-0.077, 0.128],
      [-0.098, 0.102],
      [-0.068, 0.064],
      [-0.022, 0.056],
      [-0.022, 0.008]
    ];

    const innerWellAndShaftSlot: Array<[number, number]> = [
      [0.000, 0.199],
      [0.029, 0.166],
      [0.063, 0.149],
      [0.062, 0.125],
      [0.080, 0.102],
      [0.052, 0.073],
      [0.010, 0.060],
      [0.010, 0.015],
      [-0.010, 0.015],
      [-0.010, 0.060],
      [-0.052, 0.073],
      [-0.080, 0.102],
      [-0.062, 0.125],
      [-0.063, 0.149],
      [-0.029, 0.166]
    ];

    bodyParts.push(
      ...buildCardstockLayer(
        outerCrownAndFKey,
        -0.0145,
        0.0145,
        (x, y, isFront) => {
          if (!isFront) return y > 0.14 ? cGoldMid : cGoldLo;
          if (y > 0.15 && x < 0.03) return cGoldHi;
          if (y < 0.055 || x > 0.05) return cGoldLo;
          return cGoldMid;
        },
        p.goldShadow,
        0,
        [innerWellAndShaftSlot],
        p.paperWhiteEdge,
        1
      )
    );

    // 2. Recessed 13 mm (-6.5..+6.5 mm) deep forest-moss core plate tucked seamlessly inside the gold frame wall
    const coreMossPlate: Array<[number, number]> = [
      [0.000, 0.205],
      [-0.068, 0.151],
      [-0.085, 0.102],
      [-0.054, 0.068],
      [-0.015, 0.058],
      [-0.015, 0.011],
      [0.015, 0.011],
      [0.015, 0.058],
      [0.054, 0.068],
      [0.085, 0.102],
      [0.068, 0.151]
    ];
    bodyParts.push(
      ...buildCardstockLayer(
        coreMossPlate,
        -0.0065,
        0.0065,
        (_x, y) => (y > 0.12 ? cMossLight : cMossDark),
        p.deepMossDark,
        0
      )
    );

    // 3. Front (+Z) central pointed sage-green back leaf behind the sprout (z = +6.7..+10.2 mm)
    const backSageLeaf: Array<[number, number]> = [
      [0.000, 0.186],
      [-0.025, 0.145],
      [0.000, 0.112],
      [0.025, 0.145]
    ];
    bodyParts.push(
      ...buildCardstockLayer(
        backSageLeaf,
        0.0067,
        0.0102,
        (x) => (x <= 0 ? cHillMid : cBackLeaf),
        p.paperWhiteEdge,
        1
      )
    );

    // 4. Front (+Z) layered wavy light-moss hills cradling the full lower canopy basin
    const leftMossHill: Array<[number, number]> = [
      [-0.079, 0.101],
      [-0.050, 0.117],
      [-0.016, 0.107],
      [0.010, 0.062],
      [-0.052, 0.072]
    ];
    bodyParts.push(
      ...buildCardstockLayer(
        leftMossHill,
        0.0070,
        0.0128,
        (_x, y) => (y > 0.096 ? cHillHi : cHillMid),
        p.paperWhiteEdge,
        1
      )
    );

    const rightMossHill: Array<[number, number]> = [
      [0.079, 0.100],
      [0.046, 0.115],
      [0.013, 0.101],
      [-0.010, 0.059],
      [0.052, 0.072]
    ];
    bodyParts.push(
      ...buildCardstockLayer(
        rightMossHill,
        0.0096,
        0.0156,
        (_x, y) => (y > 0.094 ? cHillMid : cHillLo),
        p.paperWhiteEdge,
        1
      )
    );

    // 5. Back (-Z) sculptural relief: antique-gold vertical key spine + central diamond boss (reaching z = -19.0 mm)
    const backGoldSpine: Array<[number, number]> = [
      [0.000, 0.176],
      [-0.024, 0.122],
      [-0.008, 0.022],
      [0.008, 0.022],
      [0.024, 0.122]
    ];
    bodyParts.push(
      ...buildCardstockLayer(
        backGoldSpine,
        -0.0190,
        -0.0067,
        (x, y) => (y > 0.12 && x <= 0 ? cGoldHi : cGoldSpine),
        p.paperWhiteEdge,
        1
      )
    );

    // Back (-Z) embossed twin moss-bud folded relief leaves flanking the gold spine (z = -6.8..-14.8 mm)
    const backBudLeft: Array<[number, number]> = [
      [-0.016, 0.118],
      [-0.044, 0.142],
      [-0.066, 0.128],
      [-0.046, 0.098]
    ];
    bodyParts.push(
      ...buildFoldedLeafSolid(
        backBudLeft,
        -0.0068,
        -0.0112,
        [-0.042, 0.122, -0.0148],
        (_seg, midY) => (midY > 0.122 ? cHillHi : cHillMid),
        cMossDark,
        p.paperWhiteEdge
      )
    );

    const backBudRight: Array<[number, number]> = [
      [0.016, 0.118],
      [0.046, 0.098],
      [0.066, 0.128],
      [0.044, 0.142]
    ];
    bodyParts.push(
      ...buildFoldedLeafSolid(
        backBudRight,
        -0.0068,
        -0.0112,
        [0.042, 0.122, -0.0148],
        (_seg, midY) => (midY > 0.122 ? cHillHi : cHillMid),
        cMossDark,
        p.paperWhiteEdge
      )
    );

    this.attachBoneBatch(this.bones.seal_body, 'mesh_seal_body', bodyParts);

    // 6. Front (+Z) high-relief folded twin-leaf young sprout on `sprout_emblem` (origin at y = 0.122 m, reaching z = +19.0 mm -> 38.0 mm total thickness)
    const sproutParts: TaggedPart[] = [];

    const stemOutline: Array<[number, number]> = [
      [-0.006, -0.042],
      [0.006, -0.042],
      [0.008, 0.008],
      [-0.008, 0.008]
    ];
    sproutParts.push(
      ...buildCardstockLayer(
        stemOutline,
        0.0082,
        0.0142,
        (x) => (x <= 0 ? cSproutHi : cStem),
        p.paperWhiteEdge,
        1
      )
    );

    const leftLeafOutline: Array<[number, number]> = [
      [-0.004, 0.002],
      [-0.018, 0.028],
      [-0.064, 0.036],
      [-0.048, 0.004],
      [-0.022, -0.005]
    ];
    sproutParts.push(
      ...buildFoldedLeafSolid(
        leftLeafOutline,
        0.0108,
        0.0150,
        [-0.033, 0.016, 0.0190],
        (_seg, midY) => (midY >= 0.015 ? cSproutHi : cSproutLo),
        cSproutMid,
        p.paperWhiteEdge
      )
    );

    const rightLeafOutline: Array<[number, number]> = [
      [0.004, 0.002],
      [0.022, -0.005],
      [0.048, 0.004],
      [0.064, 0.035],
      [0.018, 0.027]
    ];
    sproutParts.push(
      ...buildFoldedLeafSolid(
        rightLeafOutline,
        0.0108,
        0.0150,
        [0.033, 0.016, 0.0190],
        (_seg, midY) => (midY >= 0.015 ? cSproutMid : cSproutLo),
        cSproutLo,
        p.paperWhiteEdge
      )
    );

    this.attachBoneBatch(this.bones.sprout_emblem, 'mesh_sprout_emblem', sproutParts);
  }

  public setVariantState(state: SealVariantState): void {
    this.variantState = state;
    this.uniforms.uAwakened.value = state === 'awakened' ? 1.0 : 0.0;
  }

  public getVariantState(): SealVariantState {
    return this.variantState;
  }

  public resetPose(): void {
    this.elapsedSec = 0;
    this.root.position.set(0, 0, 0);
    for (const [bName, bone] of Object.entries(this.bones) as Array<[MossSealBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
  }

  public update(dtSec: number): void {
    if (Number.isFinite(dtSec) && dtSec > 0) {
      this.elapsedSec += dtSec;
    }
    this.root.position.set(0, 0, 0);
    this.bones.seal_body.position.copy(this.restBonePositions.seal_body);
    this.bones.seal_body.rotation.set(0, 0, 0);
    this.bones.sprout_emblem.position.copy(this.restBonePositions.sprout_emblem);
    this.bones.sprout_emblem.rotation.z =
      this.elapsedSec > 0 ? Math.sin(this.elapsedSec * 2.2) * 0.025 : 0;
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(feedback.telegraph, 0, 1);
    }
    if (feedback.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(feedback.hitFlash, 0, 1);
    }
  }

  public getSurfaceFeedback(): Required<SurfaceFeedbackState> {
    return {
      telegraph: this.uniforms.uTelegraph.value,
      hitFlash: this.uniforms.uHitFlash.value
    };
  }

  public setTelegraph(value: number): void {
    this.setSurfaceFeedback({ telegraph: value });
  }

  public setHitFlash(value: number): void {
    this.setSurfaceFeedback({ hitFlash: value });
  }

  public getSocketWorldPosition(
    socket: MossSealSocketName,
    target = new THREE.Vector3()
  ): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): ItemBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    const matSet = new Set<THREE.Material>();

    this.root.traverse((obj) => {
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
    if (this.disposed) return;
    this.disposed = true;
    for (const g of this.ownedGeometries) g.dispose();
    this.ownedGeometries.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createMossSealMesh(customSpec?: DeepPartial<MossSealAssetSpec>): MossSealMesh {
  return new MossSealMesh(customSpec);
}
