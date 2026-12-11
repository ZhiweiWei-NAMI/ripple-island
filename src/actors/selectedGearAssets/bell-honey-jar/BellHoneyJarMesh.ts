import * as THREE from 'three';
import assetSpecJson from './asset.json' with {type:'json'};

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

export type BellHoneyJarMeshBoneName = 'root_base' | 'jar_body' | 'cork_stopper' | 'syrup_drip';
export type BellHoneyJarMeshSocketName = 'ground' | 'grip' | 'corkTop';

export interface BellHoneyJarMeshAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  displayName: string;
  category: string;
  slotIndex?: number;
  palette: Record<string, string>;
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<BellHoneyJarMeshSocketName, { bone: BellHoneyJarMeshBoneName; offset: [number, number, number]; purpose: string }>;
}

const DEFAULT_SPEC = assetSpecJson as unknown as BellHoneyJarMeshAssetSpec;

export class BellHoneyJarMesh {
  public readonly spec: BellHoneyJarMeshAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<BellHoneyJarMeshBoneName, THREE.Bone>;
  public readonly sockets: Record<BellHoneyJarMeshSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<BellHoneyJarMeshBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private variantState: ItemVariantState = 'normal';

  constructor(customSpec?: Partial<BellHoneyJarMeshAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) }
        } as BellHoneyJarMeshAssetSpec)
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

    const boneMap = {} as Record<BellHoneyJarMeshBoneName, THREE.Bone>;
    const restMap = {} as Record<BellHoneyJarMeshBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as BellHoneyJarMeshBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as BellHoneyJarMeshBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<BellHoneyJarMeshSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as BellHoneyJarMeshSocketName;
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
    const cLight = new THREE.Color(p.jarPurpleLight);
    const cMid = new THREE.Color(p.jarPurpleMid);
    const cDeep = new THREE.Color(p.jarPurpleDeep);
    const cCorkTop = new THREE.Color(p.corkTop);
    const cCorkSide = new THREE.Color(p.corkSide);
    const cTwine = new THREE.Color(p.twineCream);
    const cSyrup = new THREE.Color(p.syrupViolet);
    const cSyrupHi = new THREE.Color(p.syrupHighlight);

    // 1. Faceted 8-sided smoky-lavender papercraft honey jar + flared rim + twine cord wrap
    const jarParts: TaggedPart[] = [];
    const lowerJar = new THREE.CylinderGeometry(0.076, 0.056, 0.082, 8, 1).toNonIndexed();
    lowerJar.translate(0, 0.041, 0);
    ensureOutwardWinding(lowerJar, new THREE.Vector3(0, 0.041, 0));
    paintGeometry(lowerJar, (pos) => (pos.x < 0 ? cMid : cDeep));
    jarParts.push({ geom: lowerJar, materialIndex: 0 });

    const shoulderJar = new THREE.CylinderGeometry(0.052, 0.076, 0.038, 8, 1).toNonIndexed();
    shoulderJar.translate(0, 0.101, 0);
    ensureOutwardWinding(shoulderJar, new THREE.Vector3(0, 0.101, 0));
    paintGeometry(shoulderJar, () => cLight);
    jarParts.push({ geom: shoulderJar, materialIndex: 0 });

    const rimLip = new THREE.CylinderGeometry(0.060, 0.058, 0.018, 8, 1).toNonIndexed();
    rimLip.translate(0, 0.136, 0);
    ensureOutwardWinding(rimLip, new THREE.Vector3(0, 0.136, 0));
    paintGeometry(rimLip, () => cLight);
    jarParts.push({ geom: rimLip, materialIndex: 0 });

    // Cream twine neck ring + side knot tails
    const twineRing = new THREE.TorusGeometry(0.054, 0.006, 5, 10).toNonIndexed();
    twineRing.rotateX(Math.PI * 0.5);
    twineRing.translate(0, 0.122, 0);
    paintGeometry(twineRing, () => cTwine);
    jarParts.push({ geom: twineRing, materialIndex: 0 });

    const knotPts: Array<[number, number]> = [
      [-0.008, 0.006], [0.010, 0.006], [0.024, -0.026], [0.012, -0.030], [0.002, -0.008], [-0.008, -0.028], [-0.018, -0.024]
    ];
    const km = new THREE.Matrix4().makeTranslation(0.046, 0.120, 0.034);
    jarParts.push(...buildCardstockParts(knotPts, 0.008, () => cTwine, p.paperWhiteEdge, km));
    this.attachBoneBatch(this.bones.jar_body, 'part_jar_body', jarParts);

    // 2. Thick chamfered tan cork stopper
    const cork = new THREE.CylinderGeometry(0.048, 0.042, 0.030, 8, 1).toNonIndexed();
    cork.translate(0, 0.012, 0);
    ensureOutwardWinding(cork, new THREE.Vector3(0, 0.012, 0));
    paintGeometry(cork, (pos) => (pos.y > 0.022 ? cCorkTop : cCorkSide));
    this.attachBoneBatch(this.bones.cork_stopper, 'part_cork_stopper', [{ geom: cork, materialIndex: 0 }]);

    // 3. Oozing purple-plum bee-syrup drips hugging both upper shoulder slope and lower wall
    const upperDripPts: Array<[number, number]> = [
      [-0.020, 0.014], [0.020, 0.014], [0.024, -0.038], [-0.020, -0.038]
    ];
    const lowerDripPts: Array<[number, number]> = [
      [-0.018, 0.004], [0.022, 0.004], [0.020, -0.034],
      [0.010, -0.040], [0.004, -0.014], [-0.006, -0.024], [-0.016, -0.020]
    ];
    const dmUpper = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.54, 0.35, 0, 'YXZ'));
    const dmLower = new THREE.Matrix4()
      .makeRotationY(0.35)
      .multiply(new THREE.Matrix4().makeTranslation(0, -0.036, 0.020))
      .multiply(new THREE.Matrix4().makeRotationX(0.22));
    this.attachBoneBatch(
      this.bones.syrup_drip,
      'part_syrup_drip',
      [
        ...buildCardstockParts(upperDripPts, 0.009, (pos) => (pos.x > 0.006 ? cSyrupHi : cSyrup), p.paperWhiteEdge, dmUpper),
        ...buildCardstockParts(lowerDripPts, 0.009, (pos) => (pos.x > 0.006 ? cSyrupHi : cSyrup), p.paperWhiteEdge, dmLower)
      ]
    );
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
    for (const [bName, bone] of Object.entries(this.bones) as Array<[BellHoneyJarMeshBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    const w = THREE.MathUtils.clamp(breezeStrength, 0, 2);
    this.bones.jar_body.rotation.z = Math.sin(timeSec * 2.0) * 0.03 * w;
    this.bones.cork_stopper.position.y = this.restBonePositions.cork_stopper.y + Math.max(0, Math.sin(timeSec * 2.6)) * 0.003 * w;
  }

  public getSocketWorldPosition(socket: BellHoneyJarMeshSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createBellHoneyJarMesh(customSpec?: Partial<BellHoneyJarMeshAssetSpec>): BellHoneyJarMesh {
  return new BellHoneyJarMesh(customSpec);
}
