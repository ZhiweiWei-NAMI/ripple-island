import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type MapleLacquerArmorBoneName = 'root_neck' | 'cloak_hem' | 'clasp_front';
export type MapleLacquerArmorSocketName = 'neckAnchor' | 'shoulderL' | 'shoulderR' | 'chestCenter' | 'backHem';

export interface HeroCloakOverride {
  baseColor: string;
  shadeColor: string;
  trimColor: string;
  claspColor: string;
  edgeHighlight: string;
  roughness: number;
  patternKind: string;
}

export interface MapleLacquerArmorAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  displayName: string;
  category: string;
  cloakOverride: HeroCloakOverride;
  palette: Record<string, string>;
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<MapleLacquerArmorSocketName, { bone: MapleLacquerArmorBoneName; offset: [number, number, number]; purpose: string }>;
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

const DEFAULT_SPEC = assetSpecJson as unknown as MapleLacquerArmorAssetSpec;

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

export class MapleLacquerArmorArmor {
  public readonly spec: MapleLacquerArmorAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<MapleLacquerArmorBoneName, THREE.Bone>;
  public readonly sockets: Record<MapleLacquerArmorSocketName, THREE.Object3D>;

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly uniforms: SurfaceUniforms;
  private timeSec = 0;

  constructor(customSpec?: Partial<MapleLacquerArmorAssetSpec>) {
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
    this.root.name = 'maple-lacquer-armor_root';

    const boneMap = {} as Record<MapleLacquerArmorBoneName, THREE.Bone>;
    for (const def of this.spec.bones) {
      const b = new THREE.Bone();
      b.name = def.name;
      b.position.set(def.position[0], def.position[1], def.position[2]);
      boneMap[def.name as MapleLacquerArmorBoneName] = b;
    }
    for (const def of this.spec.bones) {
      const b = boneMap[def.name as MapleLacquerArmorBoneName];
      if (def.parent) boneMap[def.parent as MapleLacquerArmorBoneName].add(b);
      else this.root.add(b);
    }
    this.bones = boneMap;

    const socketMap = {} as Record<MapleLacquerArmorSocketName, THREE.Object3D>;
    (Object.keys(this.spec.sockets) as MapleLacquerArmorSocketName[]).forEach((name) => {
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

    // High Mandarin lacquer collar with gold trim
    this.addPart(this.bones.root_neck, paintSolid(new THREE.CylinderGeometry(0.105, 0.118, 0.055, 7), pal.lacquerDeep), this.surfaceMaterial, [0, 0.02, 0], [0, 0, 0], [1, 1, 0.86], 'lacquer_collar');
    this.addPart(this.bones.root_neck, paintSolid(new THREE.TorusGeometry(0.106, 0.010, 4, 7), pal.goldTrim), this.surfaceMaterial, [0, 0.048, 0], [Math.PI * 0.5, 0, 0], [1, 0.86, 1], 'collar_gold_trim');
    // Sleeveless vermilion lacquer cuirass with layered scale tiers
    const cuirass = new THREE.CylinderGeometry(0.148, 0.142, 0.30, 7, 3);
    paintGeometry(cuirass, (v) => (v.y > 0.04 ? new THREE.Color(pal.lacquerBright) : v.y < -0.05 ? new THREE.Color(pal.lacquerDeep) : new THREE.Color(pal.lacquerRed)));
    this.addPart(this.bones.cloak_hem, cuirass, this.surfaceMaterial, [0, -0.15, 0], [0, 0, 0], [1.04, 1, 0.80], 'lacquer_cuirass');
    // Gold-trimmed shoulder epaulets
    for (const side of [-1, 1] as const) {
      this.addPart(this.bones.cloak_hem, paintSolid(new THREE.BoxGeometry(0.088, 0.032, 0.125), pal.goldTrim), this.surfaceMaterial, [side * 0.145, -0.025, 0], [0, 0, -side * 0.25], [1, 1, 1], `epaulet_${side < 0 ? 'l' : 'r'}`);
      // Side purple-brown straps
      this.addPart(this.bones.cloak_hem, paintSolid(new THREE.BoxGeometry(0.025, 0.035, 0.14), pal.strapPlum), this.surfaceMaterial, [side * 0.148, -0.19, 0], [0, 0, 0], [1, 1, 1], `side_strap_${side < 0 ? 'l' : 'r'}`);
    }
    // Golden-orange maple leaf chest crest emblem
    this.addPart(this.bones.clasp_front, paintSolid(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 5), pal.mapleCrest), this.surfaceMaterial, [0, -0.035, 0.028], [Math.PI * 0.5, 0, 0], [1, 1, 1], 'maple_chest_crest');
    // Warm paper-white cut hem rim
    this.addPart(this.bones.cloak_hem, paintSolid(new THREE.TorusGeometry(0.148, 0.009, 4, 7), pal.paperWhiteEdge), this.cutEdgeMaterial, [0, -0.30, 0], [Math.PI * 0.5, 0, 0], [1.04, 0.80, 1], 'lacquer_paper_edge');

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

  public getSocketWorldPosition(socket: MapleLacquerArmorSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createMapleLacquerArmorArmor(customSpec?: Partial<MapleLacquerArmorAssetSpec>): MapleLacquerArmorArmor {
  return new MapleLacquerArmorArmor(customSpec);
}
