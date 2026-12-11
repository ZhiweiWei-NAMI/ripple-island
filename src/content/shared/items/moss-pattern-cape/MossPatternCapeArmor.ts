import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type MossPatternCapeBoneName = 'root_neck' | 'cloak_hem' | 'clasp_front';
export type MossPatternCapeSocketName = 'neckAnchor' | 'shoulderL' | 'shoulderR' | 'chestCenter' | 'backHem';

export interface HeroCloakOverride {
  baseColor: string;
  shadeColor: string;
  trimColor: string;
  claspColor: string;
  edgeHighlight: string;
  roughness: number;
  patternKind: string;
}

export interface MossPatternCapeAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  displayName: string;
  category: string;
  cloakOverride: HeroCloakOverride;
  palette: Record<string, string>;
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<MossPatternCapeSocketName, { bone: MossPatternCapeBoneName; offset: [number, number, number]; purpose: string }>;
}

export interface SurfaceFeedbackState {
  telegraph?: number;
  hitFlash?: number;
}

export interface ItemBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
}

const DEFAULT_SPEC = assetSpecJson as unknown as MossPatternCapeAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function paintGeometry(geom: THREE.BufferGeometry, colorFn: (pos: THREE.Vector3) => THREE.Color): THREE.BufferGeometry {
  const pos = geom.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const c = colorFn(v);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geom;
}

function paintSolid(geom: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  return paintGeometry(geom, () => c);
}

function createPaperMaterial(uniforms: SurfaceUniforms, roughness: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
    roughness,
    metalness: 0.03,
    side: THREE.DoubleSide
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;
    shader.fragmentShader =
      `uniform float uTelegraph; uniform float uHitFlash; uniform vec3 uTelegraphColor; uniform vec3 uHitFlashColor;\n` +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      if (uTelegraph > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 2.1);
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

export class MossPatternCapeArmor {
  public readonly spec: MossPatternCapeAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<MossPatternCapeBoneName, THREE.Bone>;
  public readonly sockets: Record<MossPatternCapeSocketName, THREE.Object3D>;

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly uniforms: SurfaceUniforms;
  private timeSec = 0;

  constructor(customSpec?: Partial<MossPatternCapeAssetSpec>) {
    this.spec = {
      ...DEFAULT_SPEC,
      ...customSpec,
      palette: { ...DEFAULT_SPEC.palette, ...(customSpec?.palette ?? {}) },
      cloakOverride: { ...DEFAULT_SPEC.cloakOverride, ...(customSpec?.cloakOverride ?? {}) }
    };
    const pal = this.spec.palette;
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(pal.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(pal.hitFlashTint) }
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, this.spec.cloakOverride.roughness);
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 0.92);
    this.root = new THREE.Group();
    this.root.name = 'moss-pattern-cape_root';

    const boneMap = {} as Record<MossPatternCapeBoneName, THREE.Bone>;
    for (const def of this.spec.bones) {
      const b = new THREE.Bone();
      b.name = def.name;
      b.position.set(def.position[0], def.position[1], def.position[2]);
      boneMap[def.name as MossPatternCapeBoneName] = b;
    }
    for (const def of this.spec.bones) {
      const b = boneMap[def.name as MossPatternCapeBoneName];
      if (def.parent) boneMap[def.parent as MossPatternCapeBoneName].add(b);
      else this.root.add(b);
    }
    this.bones = boneMap;

    const socketMap = {} as Record<MossPatternCapeSocketName, THREE.Object3D>;
    (Object.keys(this.spec.sockets) as MossPatternCapeSocketName[]).forEach((name) => {
      const s = this.spec.sockets[name];
      const o = new THREE.Object3D();
      o.name = `socket_${name}`;
      o.position.set(s.offset[0], s.offset[1], s.offset[2]);
      this.bones[s.bone].add(o);
      socketMap[name] = o;
    });
    this.sockets = socketMap;

    this.buildMeshes(pal);
  }

  private addPart(
    parent: THREE.Object3D,
    geom: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot: [number, number, number],
    scale: [number, number, number],
    name: string
  ): THREE.Mesh {
    this.ownedGeometries.push(geom);
    const m = new THREE.Mesh(geom, mat);
    m.name = name;
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.scale.set(scale[0], scale[1], scale[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  private buildMeshes(pal: Record<string, string>): void {

    // Moss collar
    this.addPart(this.bones.root_neck, paintSolid(new THREE.TorusGeometry(0.108, 0.024, 5, 8), pal.mossDeep), this.surfaceMaterial, [0, 0.02, 0], [Math.PI * 0.5, 0, 0], [1.05, 0.92, 1], 'moss_collar');
    // Layered scalloped moss-leaf cape body
    const upperCape = new THREE.CylinderGeometry(0.115, 0.225, 0.16, 8, 1, true);
    paintGeometry(upperCape, (v) => (v.y > 0 ? new THREE.Color(pal.mossBright) : new THREE.Color(pal.mossMid)));
    this.addPart(this.bones.cloak_hem, upperCape, this.surfaceMaterial, [0, -0.07, 0], [0, 0, 0], [1.02, 1, 0.88], 'moss_upper');
    const lowerCape = new THREE.CylinderGeometry(0.185, 0.275, 0.18, 8, 1, true);
    paintGeometry(lowerCape, (v) => (v.y > 0 ? new THREE.Color(pal.mossMid) : new THREE.Color(pal.mossDeep)));
    this.addPart(this.bones.cloak_hem, lowerCape, this.surfaceMaterial, [0, -0.21, 0], [0, Math.PI / 8, 0], [1.02, 1, 0.88], 'moss_lower');
    this.addPart(this.bones.cloak_hem, paintSolid(new THREE.TorusGeometry(0.275, 0.009, 4, 8), pal.paperWhiteEdge), this.cutEdgeMaterial, [0, -0.30, 0], [Math.PI * 0.5, 0, 0], [1.02, 0.88, 1], 'hem_paper_edge');
    // Two cream 5-petal moss blossoms on left shoulder
    this.addPart(this.bones.cloak_hem, paintSolid(new THREE.CylinderGeometry(0.032, 0.032, 0.014, 5), pal.blossomCream), this.surfaceMaterial, [-0.11, -0.09, 0.13], [0.55, -0.4, 0], [1, 1, 1], 'blossom_1');
    this.addPart(this.bones.cloak_hem, paintSolid(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 5), pal.blossomCream), this.surfaceMaterial, [-0.15, -0.20, 0.16], [0.45, -0.5, 0], [1, 1, 1], 'blossom_2');
    // Round wooden button clasp
    this.addPart(this.bones.clasp_front, paintSolid(new THREE.CylinderGeometry(0.028, 0.028, 0.018, 7), pal.woodClasp), this.surfaceMaterial, [0.03, 0.01, 0], [Math.PI * 0.5, 0, 0], [1, 1, 1], 'wood_button_clasp');

  }

  public getCloakOverride(): HeroCloakOverride {
    return { ...this.spec.cloakOverride };
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    if (state.hitFlash !== undefined) this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
  }

  public setTelegraph(weight: number): void {
    this.setSurfaceFeedback({ telegraph: weight });
  }

  public setHitFlash(weight: number): void {
    this.setSurfaceFeedback({ hitFlash: weight });
  }

  public update(dtSec: number): void {
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;
    this.timeSec += dtSec;
    this.bones.cloak_hem.rotation.x = Math.sin(this.timeSec * 2.2) * 0.04;
    this.bones.clasp_front.rotation.z = Math.sin(this.timeSec * 2.8) * 0.05;
  }

  public getSocketWorldPosition(socket: MossPatternCapeSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): ItemBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    const mats = new Set<THREE.Material>();
    this.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) bones += 1;
      if ((obj as THREE.Mesh).isMesh) {
        meshes += 1;
        const g = (obj as THREE.Mesh).geometry;
        triangles += g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => mats.add(x));
        else if (m) mats.add(m);
      }
    });
    return { triangles: Math.round(triangles), bones, materials: mats.size, meshes };
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) g.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createMossPatternCapeArmor(customSpec?: Partial<MossPatternCapeAssetSpec>): MossPatternCapeArmor {
  return new MossPatternCapeArmor(customSpec);
}
