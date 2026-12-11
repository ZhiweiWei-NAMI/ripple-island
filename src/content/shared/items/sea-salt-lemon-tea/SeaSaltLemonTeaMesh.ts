import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type DeepPartial<T> = T extends ReadonlyArray<infer U>
  ? ReadonlyArray<DeepPartial<U>>
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export type TeaSipCount = 0 | 1 | 2 | 3;
export type TeaMaxSips = 2 | 3;

export interface TeaSipsState {
  remainingSips: TeaSipCount;
  maxSips: TeaMaxSips;
}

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

export type SeaSaltLemonTeaBoneName = 'root' | 'pot_body' | 'pot_lid' | 'handle_pivot';
export type SeaSaltLemonTeaSocketName = 'ground' | 'palmGrip' | 'handleTop' | 'spoutTip' | 'lidTop';

export interface SeaSaltLemonTeaAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  displayName: string;
  category: string;
  defaults: {
    remainingSips: TeaSipCount;
    maxSips: TeaMaxSips;
  };
  palette: Record<string, string>;
  bones: Array<{
    name: SeaSaltLemonTeaBoneName;
    parent: SeaSaltLemonTeaBoneName | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    SeaSaltLemonTeaSocketName,
    {
      bone: SeaSaltLemonTeaBoneName;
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

const DEFAULT_SPEC = assetSpecJson as unknown as SeaSaltLemonTeaAssetSpec;

function mergeSpec(
  base: SeaSaltLemonTeaAssetSpec,
  override?: DeepPartial<SeaSaltLemonTeaAssetSpec>
): SeaSaltLemonTeaAssetSpec {
  if (!override) {
    return {
      ...base,
      defaults: { ...base.defaults },
      palette: { ...base.palette },
      bones: base.bones.map((b) => ({ ...b, position: [...b.position] as [number, number, number] })),
      sockets: Object.fromEntries(
        Object.entries(base.sockets).map(([k, v]) => [
          k,
          { ...v, offset: [...v.offset] as [number, number, number] }
        ])
      ) as SeaSaltLemonTeaAssetSpec['sockets']
    };
  }

  const sockets = {} as SeaSaltLemonTeaAssetSpec['sockets'];
  for (const key of Object.keys(base.sockets) as SeaSaltLemonTeaSocketName[]) {
    const bSock = base.sockets[key];
    const oSock = override.sockets?.[key];
    sockets[key] = {
      bone: (oSock?.bone as SeaSaltLemonTeaBoneName | undefined) ?? bSock.bone,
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
          name: (b?.name as SeaSaltLemonTeaBoneName | undefined) ?? fb.name,
          parent: (b?.parent !== undefined ? b.parent : fb.parent) as SeaSaltLemonTeaBoneName | null,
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
    defaults: {
      remainingSips: (override.defaults?.remainingSips as TeaSipCount | undefined) ?? base.defaults.remainingSips,
      maxSips: (override.defaults?.maxSips as TeaMaxSips | undefined) ?? base.defaults.maxSips
    },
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
    metalness: 0.04,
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
        float sheen = pow(1.0 - clamp(abs(dot(normalize(normal), viewDirA)), 0.0, 1.0), 1.8);
        gl_FragColor.rgb += uAwakenGlowColor * (0.06 + 0.28 * sheen) * clamp(uAwakened, 0.0, 1.0);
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

function buildLoftSolid(
  rings: ReadonlyArray<{
    center: [number, number, number];
    rx: number;
    rz: number;
  }>,
  sides: number,
  phase: number,
  bandColorFn: (bandIdx: number, sideIdx: number, mid: THREE.Vector3) => THREE.Color,
  bottomCapColor: THREE.Color,
  topCapColor: THREE.Color,
  bandMaterialFn?: (bandIdx: number) => 0 | 1,
  transform?: THREE.Matrix4
): TaggedPart[] {
  const surf = new TriCollector();
  const edge = new TriCollector();

  const pts: THREE.Vector3[][] = rings.map((r) =>
    Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.5) * Math.PI * 2) / sides + phase;
      const v = new THREE.Vector3(
        r.center[0] + Math.sin(a) * r.rx,
        r.center[1],
        r.center[2] + Math.cos(a) * r.rz
      );
      if (transform) v.applyMatrix4(transform);
      return v;
    })
  );

  const mid = new THREE.Vector3();
  for (let j = 0; j < pts.length - 1; j++) {
    const matIdx = bandMaterialFn ? bandMaterialFn(j) : 0;
    const dst = matIdx === 1 ? edge : surf;
    for (let i = 0; i < sides; i++) {
      const m = (i + 1) % sides;
      const b0 = pts[j][i];
      const b1 = pts[j][m];
      const t1 = pts[j + 1][m];
      const t0 = pts[j + 1][i];
      mid.copy(b0).add(b1).add(t1).add(t0).multiplyScalar(0.25);
      dst.addQuad(b0, b1, t1, t0, bandColorFn(j, i, mid));
    }
  }

  const bot = pts[0];
  const top = pts[pts.length - 1];
  for (let i = 1; i < sides - 1; i++) {
    surf.addTri(bot[0], bot[i + 1], bot[i], bottomCapColor);
    surf.addTri(top[0], top[i], top[i + 1], topCapColor);
  }

  const out: TaggedPart[] = [];
  if (surf.pos.length > 0) out.push({ geom: surf.toGeometry(), materialIndex: 0 });
  if (edge.pos.length > 0) out.push({ geom: edge.toGeometry(), materialIndex: 1 });
  return out;
}

function buildSweptPrism(
  stations: ReadonlyArray<{
    pos: THREE.Vector3;
    u: THREE.Vector3;
    v: THREE.Vector3;
    scaleU: number;
    scaleV: number;
  }>,
  profileCCW: ReadonlyArray<readonly [number, number]>,
  closedLoop: boolean,
  segColorFn: (segIdx: number, faceIdx: number) => THREE.Color,
  capColor: THREE.Color
): TaggedPart {
  const profile = signedArea2D(profileCCW) >= 0 ? [...profileCCW] : [...profileCCW].reverse();
  const col = new TriCollector();
  const kCount = profile.length;
  const rings: THREE.Vector3[][] = stations.map((st) =>
    profile.map(([du, dv]) =>
      new THREE.Vector3()
        .copy(st.pos)
        .addScaledVector(st.u, du * st.scaleU)
        .addScaledVector(st.v, dv * st.scaleV)
    )
  );

  const segCount = closedLoop ? rings.length : rings.length - 1;
  for (let j = 0; j < segCount; j++) {
    const r0 = rings[j];
    const r1 = rings[(j + 1) % rings.length];
    for (let k = 0; k < kCount; k++) {
      const kn = (k + 1) % kCount;
      col.addQuad(r0[k], r0[kn], r1[kn], r1[k], segColorFn(j, k));
    }
  }

  if (!closedLoop) {
    const first = rings[0];
    const last = rings[rings.length - 1];
    for (let k = 1; k < kCount - 1; k++) {
      col.addTri(first[0], first[k + 1], first[k], capColor);
      col.addTri(last[0], last[k], last[k + 1], capColor);
    }
  }

  return { geom: col.toGeometry(), materialIndex: 0 };
}

function buildCardstockParts(
  outlinePts: ReadonlyArray<readonly [number, number]>,
  thickness: number,
  faceColorFn: (localPos: THREE.Vector3) => THREE.Color,
  edgeColorHex: string,
  transform?: THREE.Matrix4
): TaggedPart[] {
  const outer = signedArea2D(outlinePts) >= 0 ? [...outlinePts] : [...outlinePts].reverse();
  const contourVec = outer.map(([x, y]) => new THREE.Vector2(x, y));
  const tris = THREE.ShapeUtils.triangulateShape(contourVec, []);

  const hz = thickness * 0.5;
  const frontPts = outer.map(([x, y]) => new THREE.Vector3(x, y, hz));
  const backPts = outer.map(([x, y]) => new THREE.Vector3(x, y, -hz));
  const frontCols = frontPts.map((p) => faceColorFn(p));
  const backCols = backPts.map((p) => faceColorFn(p));

  if (transform) {
    frontPts.forEach((p) => p.applyMatrix4(transform));
    backPts.forEach((p) => p.applyMatrix4(transform));
  }

  const capCol = new TriCollector();
  const edgeCol = new TriCollector();
  const edgeTint = new THREE.Color(edgeColorHex);

  for (const [ia, ib, ic] of tris) {
    const [ax, ay] = outer[ia];
    const [bx, by] = outer[ib];
    const [cx, cy] = outer[ic];
    const cross2 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const i1 = cross2 >= 0 ? ib : ic;
    const i2 = cross2 >= 0 ? ic : ib;
    capCol.addTri(frontPts[ia], frontPts[i1], frontPts[i2], frontCols[ia], frontCols[i1], frontCols[i2]);
    capCol.addTri(backPts[ia], backPts[i2], backPts[i1], backCols[ia], backCols[i2], backCols[i1]);
  }

  for (let i = 0; i < outer.length; i++) {
    const m = (i + 1) % outer.length;
    edgeCol.addQuad(backPts[i], backPts[m], frontPts[m], frontPts[i], edgeTint);
  }

  const parts: TaggedPart[] = [];
  if (capCol.pos.length > 0) parts.push({ geom: capCol.toGeometry(), materialIndex: 0 });
  if (edgeCol.pos.length > 0) parts.push({ geom: edgeCol.toGeometry(), materialIndex: 1 });
  return parts;
}

function buildClosedTetra(
  b0: THREE.Vector3,
  b1: THREE.Vector3,
  b2: THREE.Vector3,
  apex: THREE.Vector3,
  faceColors: [THREE.Color, THREE.Color, THREE.Color],
  baseColor: THREE.Color,
  transform?: THREE.Matrix4
): THREE.BufferGeometry {
  const p0 = b0.clone();
  const p1 = b1.clone();
  const p2 = b2.clone();
  const pa = apex.clone();

  const n = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0));
  const toApex = new THREE.Vector3().subVectors(pa, p0);
  const q1 = n.dot(toApex) >= 0 ? p1 : p2;
  const q2 = n.dot(toApex) >= 0 ? p2 : p1;

  if (transform) {
    p0.applyMatrix4(transform);
    q1.applyMatrix4(transform);
    q2.applyMatrix4(transform);
    pa.applyMatrix4(transform);
  }

  const tc = new TriCollector();
  tc.addTri(pa, p0, q1, faceColors[0]);
  tc.addTri(pa, q1, q2, faceColors[1]);
  tc.addTri(pa, q2, p0, faceColors[2]);
  tc.addTri(p0, q2, q1, baseColor);
  return tc.toGeometry();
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

export class SeaSaltLemonTeaMesh {
  public readonly spec: SeaSaltLemonTeaAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<SeaSaltLemonTeaBoneName, THREE.Bone>;
  public readonly sockets: Record<SeaSaltLemonTeaSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<SeaSaltLemonTeaBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private spoutSteamMesh!: THREE.Mesh;
  private lidSteamMesh!: THREE.Mesh;

  private remainingSips: TeaSipCount;
  private maxSips: TeaMaxSips;
  private pourTilt01 = 0;
  private elapsedSec = 0;
  private disposed = false;

  constructor(customSpec?: DeepPartial<SeaSaltLemonTeaAssetSpec>) {
    this.spec = mergeSpec(DEFAULT_SPEC, customSpec);
    this.remainingSips = this.spec.defaults.remainingSips;
    this.maxSips = this.spec.defaults.maxSips;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;
    this.root.position.set(0, 0, 0);

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uAwakened: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim ?? '#FF8826') },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint ?? '#FFFDF7') },
      uAwakenGlowColor: { value: new THREE.Color(this.spec.palette.awakenTeaGlow ?? '#FFD584') }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, {
      cacheKey: 'ripple-a057-tea-paper-surface-v1',
      flatShading: true,
      roughness: 0.87
    });
    this.surfaceMaterial.name = `${this.spec.id}_surface`;

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      cacheKey: 'ripple-a057-tea-cut-edge-v1',
      flatShading: false,
      roughness: 0.92,
      emissiveHex: this.spec.palette.paperWhiteEdge ?? '#FAF6EE',
      emissiveIntensity: 0.18
    });
    this.cutEdgeMaterial.name = `${this.spec.id}_cut_edge`;

    const boneMap = {} as Record<SeaSaltLemonTeaBoneName, THREE.Bone>;
    const restMap = {} as Record<SeaSaltLemonTeaBoneName, THREE.Vector3>;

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

    const socketMap = {} as Record<SeaSaltLemonTeaSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as SeaSaltLemonTeaSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assembleParts();
    this.setTeaSips(this.remainingSips, this.maxSips);
    this.setPourTilt(0);
  }

  private attachBoneBatch(bone: THREE.Bone | THREE.Object3D, meshName: string, parts: TaggedPart[]): THREE.Mesh {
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
    const cCreamHi = new THREE.Color(p.creamUpperLight);
    const cCreamMid = new THREE.Color(p.creamUpperMid);
    const cCreamLo = new THREE.Color(p.creamUpperShade);
    const cTealHi = new THREE.Color(p.seaSaltBaseLight);
    const cTealMid = new THREE.Color(p.seaSaltBaseMid);
    const cTealLo = new THREE.Color(p.seaSaltBaseDeep);
    const cLidTop = new THREE.Color(p.lidTealTop);
    const cLidSide = new THREE.Color(p.lidTealSide);
    const cKnobTop = new THREE.Color(p.knobWoodTop);
    const cKnobSide = new THREE.Color(p.knobWoodSide);
    const cSpoutIn = new THREE.Color(p.spoutInnerShade);
    const cStrapHi = new THREE.Color(p.strapOchreLight);
    const cStrapMid = new THREE.Color(p.strapOchreMid);
    const cStrapLo = new THREE.Color(p.strapOchreDark);
    const cLemonRind = new THREE.Color(p.lemonRindGold);
    const cLemonPulpHi = new THREE.Color(p.lemonPulpBright);
    const cLemonPulpMid = new THREE.Color(p.lemonPulpMid);
    const cPith = new THREE.Color(p.lemonPithCream);
    const cBambooHi = new THREE.Color(p.handleBambooLight);
    const cBambooMid = new THREE.Color(p.handleBambooMid);
    const cBambooLo = new THREE.Color(p.handleBambooShade);
    const cCordHi = new THREE.Color(p.gripCordRed);
    const cCordLo = new THREE.Color(p.gripCordShade);
    const cEdge = new THREE.Color(p.paperWhiteEdge);
    const cSteam = new THREE.Color(p.steamPaper);

    const bodyParts: TaggedPart[] = [];

    // 1. Squat 8-sided papercraft teapot body: bottom y=0.000, dipped sea-salt / warm-cream split at y=0.048
    bodyParts.push(
      ...buildLoftSolid(
        [
          { center: [0, 0.000, 0], rx: 0.062, rz: 0.056 },
          { center: [0, 0.048, 0], rx: 0.078, rz: 0.0704 },
          { center: [0, 0.096, 0], rx: 0.094, rz: 0.0848 },
          { center: [0, 0.142, 0], rx: 0.062, rz: 0.056 }
        ],
        8,
        0,
        (bandIdx, sideIdx, mid) => {
          const lightSide = mid.x <= 0.01 && mid.z >= -0.02;
          if (bandIdx === 0) {
            if (mid.z < -0.03 || mid.x > 0.04) return cTealLo;
            return lightSide ? cTealHi : cTealMid;
          }
          if (bandIdx === 2) {
            return mid.x > 0.03 ? cCreamMid : cCreamHi;
          }
          if (sideIdx === 1 || sideIdx === 2) return cCreamLo;
          return lightSide ? cCreamHi : cCreamMid;
        },
        cTealLo,
        cCreamHi
      )
    );

    // 2. Left upward-tilted 4-sided origami folded cream spout with #FAF6EE cut-edge lip & recessed tea mouth
    const spoutMat = new THREE.Matrix4()
      .makeTranslation(-0.078, 0.086, 0)
      .multiply(new THREE.Matrix4().makeRotationZ(0.66));
    bodyParts.push(
      ...buildLoftSolid(
        [
          { center: [0, 0.000, 0], rx: 0.026, rz: 0.024 },
          { center: [0, 0.040, 0], rx: 0.019, rz: 0.018 },
          { center: [0, 0.068, 0], rx: 0.0155, rz: 0.015 },
          { center: [0, 0.072, 0], rx: 0.0115, rz: 0.011 }
        ],
        4,
        0,
        (bandIdx, sideIdx) => {
          if (bandIdx === 2) return cEdge;
          return sideIdx === 0 || sideIdx === 3 ? cCreamHi : cCreamLo;
        },
        cCreamLo,
        cSpoutIn,
        (bandIdx) => (bandIdx === 2 ? 1 : 0),
        spoutMat
      )
    );

    // 3. Horizontal 8-sided ochre-brown waist belt hugging mid-belly around y = 0.079 m
    const beltStations = Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5) * Math.PI * 2) / 8;
      const radial = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).normalize();
      const pos = new THREE.Vector3(Math.sin(a) * 0.089, 0.079, Math.cos(a) * 0.0805);
      return {
        pos,
        u: radial,
        v: new THREE.Vector3(0, -1, 0),
        scaleU: 1,
        scaleV: 1
      };
    });
    const beltProfile: Array<[number, number]> = [
      [-0.002, 0.0],
      [0.0055, -0.0095],
      [0.0055, 0.0095]
    ];
    bodyParts.push(
      buildSweptPrism(
        beltStations,
        beltProfile,
        true,
        (segIdx, faceIdx) => {
          if (faceIdx === 1) return segIdx >= 1 && segIdx <= 3 ? cStrapLo : cStrapHi;
          return cStrapMid;
        },
        cStrapLo
      )
    );

    // 4. Four flush 2-slope vertical harness straps (front-L, front-R, back-L, back-R) tucked cleanly at top shoulder & base
    const strapYs = [0.0035, 0.096, 0.1385];
    const strapZs = [0.0526, 0.0783, 0.0512];
    for (const sideZ of [1, -1] as const) {
      for (const sideX of [-0.028, 0.028] as const) {
        const pts = strapYs.map((y, idx) => new THREE.Vector3(sideX, y, sideZ * strapZs[idx]));
        const stations = pts.map((pt, idx) => {
          const prev = pts[Math.max(0, idx - 1)];
          const next = pts[Math.min(pts.length - 1, idx + 1)];
          const tang = new THREE.Vector3().subVectors(next, prev).normalize();
          const uVec = new THREE.Vector3(1, 0, 0);
          const vVec = new THREE.Vector3().crossVectors(tang, uVec).normalize();
          const outSign = -sideZ;
          const profile: Array<[number, number]> =
            outSign > 0
              ? [
                  [0.0, -0.0014],
                  [0.0068, 0.0044],
                  [-0.0068, 0.0044]
                ]
              : [
                  [0.0, 0.0014],
                  [-0.0068, -0.0044],
                  [0.0068, -0.0044]
                ];
          return { st: { pos: pt, u: uVec, v: vVec, scaleU: 1, scaleV: 1 }, profile };
        });
        bodyParts.push(
          buildSweptPrism(
            stations.map((s) => s.st),
            stations[0].profile,
            false,
            (_seg, faceIdx) => (faceIdx === 1 ? (sideX > 0 ? cStrapMid : cStrapHi) : cStrapLo),
            cStrapLo
          )
        );
      }
    }

    // 5. Front central bright-yellow faceted lemon slice medallion:
    // Warm cream pith face (#FAF6EE) + golden rind rim + 7 distinct golden citrus pulp wedges separated by crisp radial pith spokes
    const lemonTransform = new THREE.Matrix4()
      .makeTranslation(0, 0.080, 0.080)
      .multiply(new THREE.Matrix4().makeRotationX(-0.14));
    const lemonDiscOutline: Array<[number, number]> = Array.from({ length: 7 }, (_, i) => {
      const a = (i * Math.PI * 2) / 7 - Math.PI * 0.5;
      return [Math.cos(a) * 0.042, Math.sin(a) * 0.042];
    });
    bodyParts.push(
      ...buildCardstockParts(
        lemonDiscOutline,
        0.009,
        (lp) => (lp.z > 0 ? cPith : cLemonRind),
        p.lemonRindGold,
        lemonTransform
      )
    );

    for (let w = 0; w < 7; w++) {
      const a0 = (w * Math.PI * 2) / 7 - Math.PI * 0.5 + 0.13;
      const a1 = ((w + 1) * Math.PI * 2) / 7 - Math.PI * 0.5 - 0.13;
      const aMid = (a0 + a1) * 0.5;
      const b0 = new THREE.Vector3(Math.cos(aMid) * 0.0062, Math.sin(aMid) * 0.0062, 0.0047);
      const b1 = new THREE.Vector3(Math.cos(a0) * 0.0355, Math.sin(a0) * 0.0355, 0.0047);
      const b2 = new THREE.Vector3(Math.cos(a1) * 0.0355, Math.sin(a1) * 0.0355, 0.0047);
      const apex = new THREE.Vector3(Math.cos(aMid) * 0.021, Math.sin(aMid) * 0.021, 0.0073);
      const cA = w % 2 === 0 ? cLemonPulpHi : cLemonPulpMid;
      const cB = w % 2 === 0 ? cLemonPulpMid : cLemonPulpHi;
      bodyParts.push({
        geom: buildClosedTetra(b0, b1, b2, apex, [cA, cB, cLemonPulpHi], cPith, lemonTransform),
        materialIndex: 0
      });
    }

    // 6. Back (-Z) embossed ochre-brass harness cinch buckle plate with #FAF6EE cut edge
    const backBuckleMat = new THREE.Matrix4()
      .makeTranslation(0, 0.080, -0.080)
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI))
      .multiply(new THREE.Matrix4().makeRotationX(-0.14));
    const bucklePts: Array<[number, number]> = [
      [0, 0.024],
      [-0.034, 0],
      [0, -0.024],
      [0.034, 0]
    ];
    bodyParts.push(
      ...buildCardstockParts(
        bucklePts,
        0.008,
        (lp) => (lp.y >= 0 ? cLemonRind : cStrapLo),
        p.paperWhiteEdge,
        backBuckleMat
      )
    );

    this.attachBoneBatch(this.bones.pot_body, 'mesh_pot_body', bodyParts);

    // 7. Sea-salt teal 7-sided faceted lid + 5-sided beige-wood flat disc knob on `pot_lid`
    const lidParts: TaggedPart[] = [];
    lidParts.push(
      ...buildLoftSolid(
        [
          { center: [0, -0.002, 0], rx: 0.044, rz: 0.041 },
          { center: [0, 0.016, 0], rx: 0.042, rz: 0.039 }
        ],
        7,
        0,
        (_b, sideIdx) => (sideIdx <= 2 ? cLidTop : cLidSide),
        cLidSide,
        cLidTop
      )
    );
    lidParts.push(
      ...buildLoftSolid(
        [
          { center: [0, 0.0162, 0], rx: 0.015, rz: 0.015 },
          { center: [0, 0.031, 0], rx: 0.022, rz: 0.021 }
        ],
        5,
        0.2,
        (_b, sideIdx) => (sideIdx <= 1 ? cKnobTop : cKnobSide),
        cKnobSide,
        cKnobTop
      )
    );
    this.attachBoneBatch(this.bones.pot_lid, 'mesh_pot_lid', lidParts);

    // 8. Arched bamboo-rattan top handle + flared brick-red anti-scald wrapped cord grip on `handle_pivot`
    const archCoords: Array<{ x: number; y: number; scale: number }> = [
      { x: -0.052, y: 0.000, scale: 1.15 },
      { x: -0.050, y: 0.040, scale: 0.92 },
      { x: -0.026, y: 0.066, scale: 1.32 },
      { x: 0.026, y: 0.066, scale: 1.32 },
      { x: 0.050, y: 0.040, scale: 0.92 },
      { x: 0.052, y: 0.000, scale: 1.15 }
    ];
    const handleStations = archCoords.map((c, idx) => {
      const prev = archCoords[Math.max(0, idx - 1)];
      const next = archCoords[Math.min(archCoords.length - 1, idx + 1)];
      const tang = new THREE.Vector3(next.x - prev.x, next.y - prev.y, 0).normalize();
      const vVec = new THREE.Vector3(0, 0, 1);
      const uVec = new THREE.Vector3().crossVectors(vVec, tang).normalize();
      return {
        pos: new THREE.Vector3(c.x, c.y, 0),
        u: uVec,
        v: vVec,
        scaleU: c.scale,
        scaleV: c.scale
      };
    });
    const handleProfile: Array<[number, number]> = [
      [0.0085, 0.0],
      [-0.006, 0.0085],
      [-0.006, -0.0085]
    ];
    const handlePart = buildSweptPrism(
      handleStations,
      handleProfile,
      false,
      (segIdx, faceIdx) => {
        if (segIdx === 2) {
          return faceIdx === 0 ? cCordHi : cCordLo;
        }
        if (faceIdx === 0) return cBambooHi;
        return faceIdx === 1 ? cBambooMid : cBambooLo;
      },
      cBambooLo
    );
    this.attachBoneBatch(this.bones.handle_pivot, 'mesh_handle_arch', [handlePart]);

    // 9. Dynamic folded-paper steam curls (driven by setTeaSips: 3 / 2 / 1 / 0 sips)
    const spoutSteamGeom = buildClosedTetra(
      new THREE.Vector3(-0.004, 0.002, -0.004),
      new THREE.Vector3(0.005, 0.011, 0.005),
      new THREE.Vector3(-0.006, 0.018, 0.003),
      new THREE.Vector3(-0.013, 0.032, -0.002),
      [cSteam, cEdge, cCreamHi],
      cEdge
    );
    this.spoutSteamMesh = this.attachBoneBatch(this.sockets.spoutTip, 'mesh_spout_steam', [
      { geom: spoutSteamGeom, materialIndex: 1 }
    ]);

    const lidSteamGeom = buildClosedTetra(
      new THREE.Vector3(0.016, 0.002, -0.004),
      new THREE.Vector3(0.025, 0.009, 0.005),
      new THREE.Vector3(0.014, 0.017, 0.003),
      new THREE.Vector3(0.024, 0.029, -0.001),
      [cSteam, cEdge, cCreamHi],
      cEdge
    );
    this.lidSteamMesh = this.attachBoneBatch(this.sockets.lidTop, 'mesh_lid_steam', [
      { geom: lidSteamGeom, materialIndex: 1 }
    ]);
  }

  public setTeaSips(remainingSips: TeaSipCount, maxSips?: TeaMaxSips): void {
    if (maxSips !== undefined) {
      this.maxSips = maxSips === 3 ? 3 : 2;
    } else if (remainingSips === 3) {
      this.maxSips = 3;
    }
    const clamped = Math.max(0, Math.min(this.maxSips, Math.round(remainingSips))) as TeaSipCount;
    this.remainingSips = clamped;

    this.uniforms.uAwakened.value = this.maxSips === 3 && clamped > 0 ? 1.0 : 0.0;
    this.applyPose();
  }

  public getTeaSips(): TeaSipsState {
    return {
      remainingSips: this.remainingSips,
      maxSips: this.maxSips
    };
  }

  public setPourTilt(amount01: number): void {
    this.pourTilt01 = THREE.MathUtils.clamp(amount01, 0, 1);
    this.applyPose();
  }

  public getPourTilt(): number {
    return this.pourTilt01;
  }

  public resetPose(): void {
    this.elapsedSec = 0;
    this.pourTilt01 = 0;
    this.applyPose();
  }

  public update(dtSec: number): void {
    if (Number.isFinite(dtSec) && dtSec > 0) {
      this.elapsedSec += dtSec;
    }
    this.applyPose();
  }

  private applyPose(): void {
    this.root.position.set(0, 0, 0);

    for (const [bName, bone] of Object.entries(this.bones) as Array<[SeaSaltLemonTeaBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }

    const t = this.elapsedSec;
    const tilt = this.pourTilt01;

    if (tilt > 0) {
      this.bones.pot_body.rotation.z = tilt * 0.64;
      this.bones.pot_body.position.y = tilt * 0.052;
    }

    const idleSwing = t > 0 ? Math.sin(t * 2.4) * 0.035 : 0;
    this.bones.handle_pivot.rotation.x = idleSwing;
    this.bones.handle_pivot.rotation.z = -tilt * 0.30;

    if (this.remainingSips === 0) {
      this.spoutSteamMesh.visible = false;
      this.lidSteamMesh.visible = false;
      this.bones.pot_lid.position.x = 0.006;
      this.bones.pot_lid.position.y = this.restBonePositions.pot_lid.y - 0.001;
      this.bones.pot_lid.rotation.z = -0.16;
    } else {
      const bobA = t > 0 ? Math.sin(t * 3.2) * 0.003 : 0;
      const bobB = t > 0 ? Math.cos(t * 2.8) * 0.0025 : 0;
      this.spoutSteamMesh.visible = true;
      const spoutScale = this.remainingSips === 3 ? 1.2 : this.remainingSips === 2 ? 1.0 : 0.68;
      this.spoutSteamMesh.scale.setScalar(spoutScale);
      this.spoutSteamMesh.position.set(0, Math.max(0, bobA), 0);

      this.lidSteamMesh.visible = this.remainingSips >= 2;
      if (this.lidSteamMesh.visible) {
        const lidScale = this.remainingSips === 3 ? 1.15 : 0.85;
        this.lidSteamMesh.scale.setScalar(lidScale);
        this.lidSteamMesh.position.set(0, Math.max(0, bobB), 0);
      }

      if (this.remainingSips >= 2 && t > 0) {
        this.bones.pot_lid.position.y =
          this.restBonePositions.pot_lid.y + Math.max(0, Math.sin(t * 4.0)) * 0.0015;
      }
    }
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
    socket: SeaSaltLemonTeaSocketName,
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

export function createSeaSaltLemonTeaMesh(
  customSpec?: DeepPartial<SeaSaltLemonTeaAssetSpec>
): SeaSaltLemonTeaMesh {
  return new SeaSaltLemonTeaMesh(customSpec);
}
