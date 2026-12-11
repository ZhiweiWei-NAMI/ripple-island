import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type WoodenOarKnifeBoneName = 'root_grip' | 'blade_body';
export type WoodenOarKnifeSocketName = 'grip' | 'bladeTip' | 'fxAnchor';

export interface WoodenOarKnifeAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  displayName: string;
  category: string;
  palette: Record<string, string>;
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<WoodenOarKnifeSocketName, { bone: WoodenOarKnifeBoneName; offset: [number, number, number]; purpose: string }>;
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

const DEFAULT_SPEC = assetSpecJson as unknown as WoodenOarKnifeAssetSpec;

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
    metalness: 0.04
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

export class WoodenOarKnifeMesh {
  public readonly spec: WoodenOarKnifeAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<WoodenOarKnifeBoneName, THREE.Bone>;
  public readonly sockets: Record<WoodenOarKnifeSocketName, THREE.Object3D>;

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly uniforms: SurfaceUniforms;
  private timeSec = 0;

  constructor(customSpec?: Partial<WoodenOarKnifeAssetSpec>) {
    this.spec = {
      ...DEFAULT_SPEC,
      ...customSpec,
      palette: { ...DEFAULT_SPEC.palette, ...(customSpec?.palette ?? {}) }
    };
    const pal = this.spec.palette;
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(pal.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(pal.hitFlashTint) }
    };
    this.surfaceMaterial = createPaperMaterial(this.uniforms, 0.78);
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 0.92);
    this.root = new THREE.Group();
    this.root.name = 'wooden-oar-knife_root';

    const boneMap = {} as Record<WoodenOarKnifeBoneName, THREE.Bone>;
    for (const def of this.spec.bones) {
      const b = new THREE.Bone();
      b.name = def.name;
      b.position.set(def.position[0], def.position[1], def.position[2]);
      boneMap[def.name as WoodenOarKnifeBoneName] = b;
    }
    for (const def of this.spec.bones) {
      const b = boneMap[def.name as WoodenOarKnifeBoneName];
      if (def.parent) boneMap[def.parent as WoodenOarKnifeBoneName].add(b);
      else this.root.add(b);
    }
    this.bones = boneMap;

    const socketMap = {} as Record<WoodenOarKnifeSocketName, THREE.Object3D>;
    (Object.keys(this.spec.sockets) as WoodenOarKnifeSocketName[]).forEach((name) => {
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

    // Walnut handle + pommel cap
    this.addPart(this.bones.root_grip, paintSolid(new THREE.CylinderGeometry(0.022, 0.024, 0.22, 6), pal.woodDark), this.surfaceMaterial, [0, 0.02, 0], [0, 0, 0], [1, 1, 1], 'handle_shaft');
    this.addPart(this.bones.root_grip, paintSolid(new THREE.CylinderGeometry(0.032, 0.030, 0.036, 6), pal.woodDark), this.surfaceMaterial, [0, -0.095, 0], [0, 0, 0], [1, 1, 1], 'pommel_cap');
    // Criss-cross hemp rope wrap at collar
    this.addPart(this.bones.blade_body, paintSolid(new THREE.CylinderGeometry(0.034, 0.030, 0.085, 6), pal.ropeCream), this.surfaceMaterial, [0, 0.02, 0], [0, 0, 0], [1.08, 1, 0.88], 'rope_wrap');
    // Faceted honey-oak oar paddle blade (tapered flat box + bevel ridge + tip)
    const paddle = new THREE.CylinderGeometry(0.095, 0.048, 0.30, 6, 2);
    paintGeometry(paddle, (v) => (Math.abs(v.x) < 0.032 ? new THREE.Color(pal.woodMid) : new THREE.Color(pal.woodLight)));
    this.addPart(this.bones.blade_body, paddle, this.surfaceMaterial, [0, 0.21, 0], [0, 0, 0], [1, 1, 0.22], 'oar_paddle');
    // Tip chamfer
    this.addPart(this.bones.blade_body, paintSolid(new THREE.ConeGeometry(0.095, 0.075, 6), pal.woodLight), this.surfaceMaterial, [0, 0.395, 0], [0, 0, 0], [1, 1, 0.22], 'oar_tip');
    // Warm paper-white cut edge rim
    this.addPart(this.bones.blade_body, paintSolid(new THREE.CylinderGeometry(0.102, 0.054, 0.305, 6, 1), pal.paperWhiteEdge), this.cutEdgeMaterial, [0, 0.21, 0], [0, 0, 0], [1.04, 1.01, 0.12], 'oar_paper_edge');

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

  }

  public getSocketWorldPosition(socket: WoodenOarKnifeSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createWoodenOarKnifeMesh(customSpec?: Partial<WoodenOarKnifeAssetSpec>): WoodenOarKnifeMesh {
  return new WoodenOarKnifeMesh(customSpec);
}
