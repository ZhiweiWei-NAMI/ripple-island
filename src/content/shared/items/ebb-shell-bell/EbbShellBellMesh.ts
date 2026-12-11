import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ItemVariantState = 'normal' | 'awakened';

export interface SurfaceFeedbackState {
  /** Game-controlled warm-orange telegraph rim intensity in [0, 1]. Default 0. */
  telegraph?: number;
  /** Game-controlled hit flash mix in [0, 1]. Default 0. */
  hitFlash?: number;
}

export interface ItemBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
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

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: { flatShading: boolean; roughness: number; emissiveHex?: string; emissiveIntensity?: number }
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
        gl_FragColor.rgb += uAwakenGlowColor * (0.12 + 0.45 * sheen) * clamp(uAwakened, 0.0, 1.0);
      }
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
  center = new THREE.Vector3(0, 0, 0)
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

function buildCardstockParts(
  outlinePts: Array<[number, number]>,
  thickness: number,
  faceColorFn: (pos: THREE.Vector3) => THREE.Color,
  edgeColorHex: string,
  transform?: THREE.Matrix4,
  holesPts?: Array<Array<[number, number]>>
): TaggedPart[] {
  const shape = new THREE.Shape();
  outlinePts.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  if (holesPts) {
    for (const hPts of holesPts) {
      const hole = new THREE.Path();
      hPts.forEach(([x, y], idx) => {
        if (idx === 0) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      });
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const extruded = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: thickness,
    bevelEnabled: false
  });
  extruded.translate(0, 0, -thickness * 0.5);
  if (transform) {
    extruded.applyMatrix4(transform);
  }

  const posAttr = extruded.getAttribute('position');
  const idxAttr = extruded.getIndex();
  const capPositions: number[] = [];
  const edgePositions: number[] = [];

  const pushTri = (target: number[], i0: number, i1: number, i2: number) => {
    const p0 = new THREE.Vector3().fromBufferAttribute(posAttr, i0);
    const p1 = new THREE.Vector3().fromBufferAttribute(posAttr, i1);
    const p2 = new THREE.Vector3().fromBufferAttribute(posAttr, i2);
    const area2 = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0)).lengthSq();
    if (area2 < 1e-12) return;
    target.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
  };

  for (const grp of extruded.groups) {
    const dest = grp.materialIndex === 1 ? edgePositions : capPositions;
    for (let i = grp.start; i < grp.start + grp.count; i += 3) {
      const i0 = idxAttr ? idxAttr.getX(i) : i;
      const i1 = idxAttr ? idxAttr.getX(i + 1) : i + 1;
      const i2 = idxAttr ? idxAttr.getX(i + 2) : i + 2;
      pushTri(dest, i0, i1, i2);
    }
  }
  extruded.dispose();

  const parts: TaggedPart[] = [];
  if (capPositions.length > 0) {
    const capGeom = new THREE.BufferGeometry();
    capGeom.setAttribute('position', new THREE.Float32BufferAttribute(capPositions, 3));
    capGeom.computeVertexNormals();
    paintGeometry(capGeom, (p) => faceColorFn(p));
    parts.push({ geom: capGeom, materialIndex: 0 });
  }
  if (edgePositions.length > 0) {
    const edgeCol = new THREE.Color(edgeColorHex);
    const edgeGeom = new THREE.BufferGeometry();
    edgeGeom.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
    edgeGeom.computeVertexNormals();
    paintGeometry(edgeGeom, () => edgeCol);
    parts.push({ geom: edgeGeom, materialIndex: 1 });
  }
  return parts;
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
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const col = g.getAttribute('color');

    const tPos = part.materialIndex === 1 ? mat1Pos : mat0Pos;
    const tNorm = part.materialIndex === 1 ? mat1Norm : mat0Norm;
    const tCol = part.materialIndex === 1 ? mat1Col : mat0Col;

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();

    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      if (ab.cross(ac).lengthSq() < 1e-12) continue;

      for (let k = 0; k < 3; k++) {
        const idx = i + k;
        tPos.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
        tNorm.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
        if (col) {
          tCol.push(col.getX(idx), col.getY(idx), col.getZ(idx));
        } else {
          tCol.push(1, 1, 1);
        }
      }
    }

    if (g !== part.geom) g.dispose();
    part.geom.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute([...mat0Pos, ...mat1Pos], 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute([...mat0Norm, ...mat1Norm], 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute([...mat0Col, ...mat1Col], 3));

  merged.clearGroups();
  const count0 = mat0Pos.length / 3;
  const count1 = mat1Pos.length / 3;
  if (count1 > 0) {
    if (count0 > 0) merged.addGroup(0, count0, 0);
    merged.addGroup(count0, count1, 1);
  }
  return { geom: merged, hasEdgeGroup: count1 > 0 };
}

export type EbbShellBellMeshBoneName = 'root_cord' | 'shell_fan' | 'bell_pendulum';
export type EbbShellBellMeshSocketName = 'charmMount' | 'shellCenter' | 'bellClapper';

export interface EbbShellBellMeshAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  displayName: string;
  category: string;
  slotIndex?: number;
  palette: Record<string, string>;
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<EbbShellBellMeshSocketName, { bone: EbbShellBellMeshBoneName; offset: [number, number, number]; purpose: string }>;
}

const DEFAULT_SPEC = assetSpecJson as unknown as EbbShellBellMeshAssetSpec;

export class EbbShellBellMesh {
  public readonly spec: EbbShellBellMeshAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<EbbShellBellMeshBoneName, THREE.Bone>;
  public readonly sockets: Record<EbbShellBellMeshSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<EbbShellBellMeshBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private variantState: ItemVariantState = 'normal';

  constructor(customSpec?: Partial<EbbShellBellMeshAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) }
        } as EbbShellBellMeshAssetSpec)
      : DEFAULT_SPEC;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uAwakened: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim ?? '#FF8826') },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint ?? '#FFFDF7') },
      uAwakenGlowColor: { value: new THREE.Color(this.spec.palette.awakenGlow ?? '#FFD27D') }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.86
    });
    this.surfaceMaterial.name = `${this.spec.id}_paper_surface`;

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.91,
      emissiveHex: this.spec.palette.paperWhiteEdge ?? '#FAF6EE',
      emissiveIntensity: 0.20
    });
    this.cutEdgeMaterial.name = `${this.spec.id}_paper_cut_edge`;

    const boneMap = {} as Record<EbbShellBellMeshBoneName, THREE.Bone>;
    const restMap = {} as Record<EbbShellBellMeshBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as EbbShellBellMeshBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as EbbShellBellMeshBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<EbbShellBellMeshSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as EbbShellBellMeshSocketName;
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
    const cCord = new THREE.Color(p.cordPlum);
    const cGold = new THREE.Color(p.goldBell);
    const cGoldShade = new THREE.Color(p.goldShade);
    const nacreCols = [
      new THREE.Color(p.nacreCream),
      new THREE.Color(p.nacreRose),
      new THREE.Color(p.nacreAqua),
      new THREE.Color(p.nacreLilac)
    ];

    // 1. Plum top cord loop + gold grommet ring
    const cordGeom = new THREE.TorusGeometry(0.018, 0.0045, 4, 8).toNonIndexed();
    cordGeom.scale(0.75, 1.35, 0.8);
    paintGeometry(cordGeom, () => cCord);
    const grommetGeom = new THREE.TorusGeometry(0.011, 0.0035, 4, 6).toNonIndexed();
    grommetGeom.translate(0, -0.028, 0);
    paintGeometry(grommetGeom, () => cGold);
    this.attachBoneBatch(this.bones.root_cord, 'part_top_cord', [
      { geom: cordGeom, materialIndex: 0 },
      { geom: grommetGeom, materialIndex: 0 }
    ]);

    // 2. Scalloped 6-ribbed iridescent nacre fan shell
    const shellParts: TaggedPart[] = [];
    const ribCount = 6;
    const fanSpread = 1.48;
    for (let i = 0; i < ribCount; i++) {
      const a0 = -fanSpread * 0.5 + (i / ribCount) * fanSpread;
      const a1 = -fanSpread * 0.5 + ((i + 1) / ribCount) * fanSpread;
      const aMid = (a0 + a1) * 0.5;
      const r0 = 0.095;
      const rPeak = 0.106;
      const ribPts: Array<[number, number]> = [
        [0, 0],
        [Math.sin(a0) * r0, -Math.cos(a0) * r0],
        [Math.sin(aMid) * rPeak, -Math.cos(aMid) * rPeak],
        [Math.sin(a1) * r0, -Math.cos(a1) * r0]
      ];
      const tiltZ = (i - (ribCount - 1) * 0.5) * 0.04;
      const m = new THREE.Matrix4().makeRotationY(tiltZ);
      const col = nacreCols[i % nacreCols.length];
      shellParts.push(...buildCardstockParts(ribPts, 0.010, () => col, p.paperWhiteEdge, m));
    }
    this.attachBoneBatch(this.bones.shell_fan, 'part_shell_fan', shellParts);

    // 3. Round golden brass slit-bell dangling below fan shell
    const bellSphere = new THREE.IcosahedronGeometry(0.022, 1).toNonIndexed();
    bellSphere.translate(0, -0.026, 0);
    ensureOutwardWinding(bellSphere, new THREE.Vector3(0, -0.026, 0));
    paintGeometry(bellSphere, (pos) => (pos.y < -0.030 ? cGoldShade : cGold));

    const bail = new THREE.CylinderGeometry(0.004, 0.004, 0.014, 5, 1).toNonIndexed();
    bail.translate(0, -0.006, 0);
    ensureOutwardWinding(bail, new THREE.Vector3(0, -0.006, 0));
    paintGeometry(bail, () => cGold);

    this.attachBoneBatch(this.bones.bell_pendulum, 'part_brass_bell', [
      { geom: bail, materialIndex: 0 },
      { geom: bellSphere, materialIndex: 0 }
    ]);
  }

  public setVariantState(state: ItemVariantState): void {
    this.variantState = state;
    this.uniforms.uAwakened.value = state === 'awakened' ? 1.0 : 0.0;
  }

  public getVariantState(): ItemVariantState {
    return this.variantState;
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

  public sampleIdleSway(timeSec: number, breezeStrength = 1.0): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[EbbShellBellMeshBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    const w = THREE.MathUtils.clamp(breezeStrength, 0, 2);
    this.bones.shell_fan.rotation.z = Math.sin(timeSec * 2.5) * 0.09 * w;
    this.bones.bell_pendulum.rotation.z = Math.sin(timeSec * 3.8 - 0.7) * 0.18 * w;
  }

  public getSocketWorldPosition(socket: EbbShellBellMeshSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
    for (const g of this.ownedGeometries) g.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createEbbShellBellMesh(customSpec?: Partial<EbbShellBellMeshAssetSpec>): EbbShellBellMesh {
  return new EbbShellBellMesh(customSpec);
}
