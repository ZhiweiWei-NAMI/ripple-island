import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type MapleEmberbladeBoneName = 'root_grip' | 'blade_body' | 'charm_pendulum';
export type MapleEmberbladeSocketName = 'grip' | 'bladeTip' | 'fxAnchor' | 'pendantAnchor';

export interface MapleEmberbladeAssetSpec {
  schema: string;
  id: string;
  assetCode: string;
  displayName: string;
  category: string;
  palette: Record<string, string>;
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<MapleEmberbladeSocketName, { bone: MapleEmberbladeBoneName; offset: [number, number, number]; purpose: string }>;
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

const DEFAULT_SPEC = assetSpecJson as unknown as MapleEmberbladeAssetSpec;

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

export class MapleEmberbladeMesh {
  public readonly spec: MapleEmberbladeAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<MapleEmberbladeBoneName, THREE.Bone>;
  public readonly sockets: Record<MapleEmberbladeSocketName, THREE.Object3D>;

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly uniforms: SurfaceUniforms;
  private timeSec = 0;

  constructor(customSpec?: Partial<MapleEmberbladeAssetSpec>) {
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
    this.root.name = 'maple-emberblade_root';

    const boneMap = {} as Record<MapleEmberbladeBoneName, THREE.Bone>;
    for (const def of this.spec.bones) {
      const b = new THREE.Bone();
      b.name = def.name;
      b.position.set(def.position[0], def.position[1], def.position[2]);
      boneMap[def.name as MapleEmberbladeBoneName] = b;
    }
    for (const def of this.spec.bones) {
      const b = boneMap[def.name as MapleEmberbladeBoneName];
      if (def.parent) boneMap[def.parent as MapleEmberbladeBoneName].add(b);
      else this.root.add(b);
    }
    this.bones = boneMap;

    const socketMap = {} as Record<MapleEmberbladeSocketName, THREE.Object3D>;
    (Object.keys(this.spec.sockets) as MapleEmberbladeSocketName[]).forEach((name) => {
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

    // Brick-red wrapped hilt + faceted gold pommel
    this.addPart(this.bones.root_grip, paintSolid(new THREE.CylinderGeometry(0.022, 0.024, 0.17, 6), pal.hiltBrick), this.surfaceMaterial, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'hilt_brick');
    this.addPart(this.bones.root_grip, paintSolid(new THREE.OctahedronGeometry(0.030, 0), pal.goldGuard), this.surfaceMaterial, [0, -0.098, 0], [0, 0, 0], [1, 0.9, 1], 'gold_pommel');
    // Curved golden wing crossguard
    this.addPart(this.bones.blade_body, paintSolid(new THREE.BoxGeometry(0.14, 0.032, 0.034), pal.goldGuard), this.surfaceMaterial, [0, 0, 0], [0, 0, 0.12], [1, 1, 1], 'gold_wing_guard');
    // Stacked layered red-orange maple leaf scimitar tiers (3 overlapping paper leaf segments)
    const tiers: Array<[number, number, number, number, string]> = [
      [0.0, 0.11, 0.115, 0.08, pal.mapleDeep],
      [0.018, 0.22, 0.132, -0.06, pal.mapleRed],
      [0.042, 0.34, 0.11, -0.22, pal.mapleOrange]
    ];
    tiers.forEach(([x, y, r, rz, col], idx) => {
      this.addPart(this.bones.blade_body, paintSolid(new THREE.ConeGeometry(r * 0.65, 0.16, 5), col), this.surfaceMaterial, [x, y, idx * 0.004], [0, 0, rz], [1.1, 1, 0.18], `maple_leaf_${idx}`);
      this.addPart(this.bones.blade_body, paintSolid(new THREE.ConeGeometry(r * 0.69, 0.165, 5), pal.paperWhiteEdge), this.cutEdgeMaterial, [x, y, idx * 0.004], [0, 0, rz], [1.14, 1.02, 0.09], `maple_edge_${idx}`);
    });
    // Dangling tiny maple leaf charm on charm_pendulum
    this.addPart(this.bones.charm_pendulum, paintSolid(new THREE.CylinderGeometry(0.028, 0.028, 0.01, 5), pal.mapleRed), this.surfaceMaterial, [0, -0.045, 0], [Math.PI * 0.5, 0, 0], [1, 1, 1], 'maple_charm');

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
    this.bones.charm_pendulum.rotation.z = Math.sin(this.timeSec * 3.4) * 0.16;

  }

  public getSocketWorldPosition(socket: MapleEmberbladeSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createMapleEmberbladeMesh(customSpec?: Partial<MapleEmberbladeAssetSpec>): MapleEmberbladeMesh {
  return new MapleEmberbladeMesh(customSpec);
}
