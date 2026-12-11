import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type SugarFoxClipName =
  | 'idle'
  | 'hold_jar'
  | 'scurry'
  | 'slip'
  | 'interact'
  | 'turn';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type SugarFoxSocketName =
  | 'ground'
  | 'centerMass'
  | 'headTop'
  | 'jarCenter'
  | 'pawL'
  | 'pawR'
  | 'tailTip';

export type SugarFoxBoneName =
  | 'root_ground'
  | 'body_lift'
  | 'torso'
  | 'head'
  | 'ear_l'
  | 'ear_r'
  | 'arm_l'
  | 'arm_r'
  | 'jar_prop'
  | 'satchel'
  | 'tail_base'
  | 'tail_tip'
  | 'hip_l'
  | 'foot_l'
  | 'hip_r'
  | 'foot_r';

export interface SugarFoxAssetSpec {
  schema: string;
  id: string;
  displayName: string;
  island: string;
  category: string;
  palette: Record<string, string>;
  proportions: Record<string, number>;
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<
    SugarFoxSocketName,
    { bone: SugarFoxBoneName; offset: [number, number, number]; purpose: string }
  >;
  clips: {
    idle: { durationSec: number; loop: boolean; breathAmp: number; earTwitchRad: number; tailSwayRad: number };
    hold_jar: { durationSec: number; loop: boolean; jarBounceY: number; headTiltRad: number; tailWagRad: number };
    scurry: {
      durationSec: number;
      loop: boolean;
      strideRad: number;
      forwardLeanRad: number;
      hopAmp: number;
      tailStreamRad: number;
    };
    slip: {
      durationSec: number;
      loop: boolean;
      tumblePitchRad: number;
      liftArcY: number;
      jarTossY: number;
      legKickRad: number;
    };
    interact: { durationSec: number; loop: boolean; offerZ: number; nodRad: number; earPerkRad: number };
    turn: { durationSec: number; loop: boolean; bankRollRad: number; stepLiftY: number; tailDragRad: number };
  };
}

export interface PlayClipOptions {
  turnSign?: 1 | -1;
  startTimeSec?: number;
  applyVerticalArc?: boolean;
}

export interface SurfaceFeedbackState {
  telegraph?: number;
  hitFlash?: number;
}

export interface RigBudgetStats {
  triangles: number;
  bones: number;
  materials: number;
  meshes: number;
}

export const COMPASS_YAW_RAD: Record<CompassDirection8, number> = {
  S: 0,
  SE: Math.PI * 0.25,
  E: Math.PI * 0.5,
  NE: Math.PI * 0.75,
  N: Math.PI,
  NW: -Math.PI * 0.75,
  W: -Math.PI * 0.5,
  SW: -Math.PI * 0.25
};

const DEFAULT_SPEC = assetSpecJson as unknown as SugarFoxAssetSpec;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function paintGeometry(
  geom: THREE.BufferGeometry,
  colorFn: (pos: THREE.Vector3) => THREE.Color
): THREE.BufferGeometry {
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

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: { flatShading: boolean; roughness: number; side?: THREE.Side }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.02,
    side: opts.side ?? THREE.FrontSide
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;

    shader.fragmentShader =
      `
      uniform float uTelegraph;
      uniform float uHitFlash;
      uniform vec3 uTelegraphColor;
      uniform vec3 uHitFlashColor;
      ` + shader.fragmentShader;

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

export class SugarFoxRig {
  public readonly spec: SugarFoxAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<SugarFoxBoneName, THREE.Bone>;
  public readonly sockets: Record<SugarFoxSocketName, THREE.Object3D>;

  private readonly restPositions: Record<SugarFoxBoneName, THREE.Vector3>;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly uniforms: SurfaceUniforms;

  private activeClip: SugarFoxClipName = 'idle';
  private clipTimeSec = 0;
  private clipOptions: PlayClipOptions = {};

  constructor(customSpec?: Partial<SugarFoxAssetSpec>) {
    this.spec = {
      ...DEFAULT_SPEC,
      ...customSpec,
      palette: { ...DEFAULT_SPEC.palette, ...(customSpec?.palette ?? {}) },
      proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec?.proportions ?? {}) }
    };

    const pal = this.spec.palette;
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(pal.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(pal.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { flatShading: true, roughness: 0.84 });
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { flatShading: true, roughness: 0.92 });

    this.root = new THREE.Group();
    this.root.name = 'sugar_fox_root';

    // Build bone hierarchy
    const boneMap = {} as Record<SugarFoxBoneName, THREE.Bone>;
    const restMap = {} as Record<SugarFoxBoneName, THREE.Vector3>;

    for (const def of this.spec.bones) {
      const b = new THREE.Bone();
      b.name = def.name;
      b.position.set(def.position[0], def.position[1], def.position[2]);
      boneMap[def.name as SugarFoxBoneName] = b;
      restMap[def.name as SugarFoxBoneName] = new THREE.Vector3(def.position[0], def.position[1], def.position[2]);
    }

    for (const def of this.spec.bones) {
      const b = boneMap[def.name as SugarFoxBoneName];
      if (def.parent) {
        boneMap[def.parent as SugarFoxBoneName].add(b);
      } else {
        this.root.add(b);
      }
    }

    this.bones = boneMap;
    this.restPositions = restMap;

    // Sockets
    const socketMap = {} as Record<SugarFoxSocketName, THREE.Object3D>;
    (Object.keys(this.spec.sockets) as SugarFoxSocketName[]).forEach((name) => {
      const sDef = this.spec.sockets[name];
      const obj = new THREE.Object3D();
      obj.name = `socket_${name}`;
      obj.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(obj);
      socketMap[name] = obj;
    });
    this.sockets = socketMap;

    this.buildMeshes();
    this.sampleClip('idle', 0);
  }

  private track(geom: THREE.BufferGeometry): THREE.BufferGeometry {
    this.ownedGeometries.push(geom);
    return geom;
  }

  private addPart(
    parent: THREE.Object3D,
    geom: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
    name = 'part'
  ): THREE.Mesh {
    this.track(geom);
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

  private buildMeshes(): void {
    const pal = this.spec.palette;
    const orangeBright = new THREE.Color(pal.furOrangeBright);
    const orangeMid = new THREE.Color(pal.furOrangeMid);
    const orangeShade = new THREE.Color(pal.furOrangeShade);
    const cream = new THREE.Color(pal.furCream);
    const creamShade = new THREE.Color(pal.furCreamShade);
    const earBrown = new THREE.Color(pal.earTipBrown);
    const scarfPlum = new THREE.Color(pal.scarfPlum);
    const scarfDark = new THREE.Color(pal.scarfPlumDark);
    const honeyBright = new THREE.Color(pal.jarHoneyBright);
    const honeyMid = new THREE.Color(pal.jarHoneyMid);

    // 1. TORSO: Faceted upright fox tunic/body (8 radial x 3 height = 48 tris)
    const torsoGeom = new THREE.CylinderGeometry(0.105, 0.145, 0.27, 8, 2);
    paintGeometry(torsoGeom, (v) => {
      if (v.z > 0.055 && Math.abs(v.x) < 0.08) return cream;
      return v.y > 0.03 ? orangeBright : v.y < -0.06 ? orangeShade : orangeMid;
    });
    this.addPart(this.bones.torso, torsoGeom, this.surfaceMaterial, [0, 0.03, 0], [0, Math.PI / 8, 0], [1, 1, 0.88], 'torso_body');

    // Warm paper-white cut hem rim at bottom of torso tunic (8 segs = 16 tris)
    const hemGeom = paintSolid(new THREE.CylinderGeometry(0.148, 0.154, 0.016, 8, 1), pal.paperWhiteEdge);
    this.addPart(this.bones.torso, hemGeom, this.cutEdgeMaterial, [0, -0.105, 0], [0, Math.PI / 8, 0], [1, 1, 0.88], 'torso_paper_hem');

    // 2. PLUM SCARF around neck + front draped tail (40 + 12 = 52 tris)
    const scarfCollar = new THREE.TorusGeometry(0.108, 0.034, 5, 8);
    paintGeometry(scarfCollar, (v) => (v.y > 0 ? scarfPlum : scarfDark));
    this.addPart(this.bones.torso, scarfCollar, this.surfaceMaterial, [0, 0.165, 0.01], [Math.PI * 0.5, 0, 0], [1.05, 0.92, 1], 'scarf_collar');

    const scarfTail = paintSolid(new THREE.BoxGeometry(0.062, 0.095, 0.022), pal.scarfPlum);
    this.addPart(this.bones.torso, scarfTail, this.surfaceMaterial, [0.075, 0.11, 0.095], [0.18, 0.25, -0.22], [1, 1, 1], 'scarf_flap');

    // Crossbody leather strap across chest (12 tris)
    const strapGeom = paintSolid(new THREE.BoxGeometry(0.026, 0.29, 0.018), pal.satchelStrap);
    this.addPart(this.bones.torso, strapGeom, this.surfaceMaterial, [-0.01, 0.04, 0.092], [0.1, 0, 0.62], [1, 1, 1], 'satchel_strap_front');
    const strapBack = paintSolid(new THREE.BoxGeometry(0.026, 0.28, 0.018), pal.satchelStrap);
    this.addPart(this.bones.torso, strapBack, this.surfaceMaterial, [-0.01, 0.04, -0.096], [-0.1, 0, -0.62], [1, 1, 1], 'satchel_strap_back');

    // 3. LEATHER SATCHEL WITH RED MAPLE LEAF EMBLEM on hip (-X side)
    const bagBody = paintSolid(new THREE.BoxGeometry(0.068, 0.125, 0.118), pal.satchelBrown);
    this.addPart(this.bones.satchel, bagBody, this.surfaceMaterial, [0, 0, 0], [0, 0, 0.14], [1, 1, 1], 'satchel_body');
    const bagEdge = paintSolid(new THREE.BoxGeometry(0.074, 0.132, 0.124), pal.paperWhiteEdge);
    this.addPart(this.bones.satchel, bagEdge, this.cutEdgeMaterial, [0.004, 0, 0], [0, 0, 0.14], [0.96, 1.02, 1.03], 'satchel_edge');
    // Maple leaf emblem (3-pointed diamond crest on outer face of satchel)
    const emblem = paintSolid(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 5), pal.mapleEmblemRed);
    this.addPart(this.bones.satchel, emblem, this.surfaceMaterial, [-0.038, -0.005, 0.002], [0, 0, Math.PI * 0.5 + 0.14], [1, 1, 1], 'satchel_maple_emblem');

    // 4. HEAD: Wide faceted diamond/cheek-fluff fox head (8x5 sphere = 80 tris)
    const headGeom = new THREE.SphereGeometry(0.148, 8, 5);
    const hPos = headGeom.getAttribute('position');
    for (let i = 0; i < hPos.count; i++) {
      let x = hPos.getX(i);
      let y = hPos.getY(i);
      let z = hPos.getZ(i);
      // Widen cheeks dramatically like 09-six-npc.png
      const cheekBoost = y < 0.02 && y > -0.09 ? 1.32 : 1.0;
      x *= cheekBoost;
      y *= 0.88;
      // Pull muzzle forward slightly
      if (z > 0.06 && y < 0.02) {
        z *= 1.18;
      }
      hPos.setXYZ(i, x, y, z);
    }
    headGeom.computeVertexNormals();
    paintGeometry(headGeom, (v) => {
      if (v.y < -0.015 && v.z > -0.02) return v.y < -0.08 ? creamShade : cream;
      return v.y > 0.05 ? orangeBright : orangeMid;
    });
    this.addPart(this.bones.head, headGeom, this.surfaceMaterial, [0, 0.02, 0], [0, 0, 0], [1, 1, 1], 'head_main');

    // Paper-white cheek fluff silhouette backing slice (distinct papercraft rim!)
    const cheekRim = paintSolid(new THREE.CylinderGeometry(0.195, 0.165, 0.016, 6), pal.paperWhiteEdge);
    this.addPart(this.bones.head, cheekRim, this.cutEdgeMaterial, [0, -0.01, -0.02], [Math.PI * 0.5, 0, 0], [1.05, 1, 0.72], 'head_paper_rim');

    // Pointed muzzle snout + nose + tongue dab
    const snoutGeom = paintSolid(new THREE.ConeGeometry(0.068, 0.105, 5), pal.furCream);
    this.addPart(this.bones.head, snoutGeom, this.surfaceMaterial, [0, -0.032, 0.145], [Math.PI * 0.48, 0, 0], [1.15, 1, 0.75], 'snout');
    const noseGeom = paintSolid(new THREE.OctahedronGeometry(0.022, 0), pal.noseDark);
    this.addPart(this.bones.head, noseGeom, this.surfaceMaterial, [0, -0.024, 0.198], [0, 0, 0], [1.1, 0.85, 0.9], 'nose');
    // Tiny cheeky tongue/honey lick
    const tongueGeom = paintSolid(new THREE.BoxGeometry(0.028, 0.032, 0.012), pal.tongueCoral);
    this.addPart(this.bones.head, tongueGeom, this.surfaceMaterial, [0.026, -0.066, 0.162], [0.2, 0.25, -0.35], [1, 1, 1], 'cheeky_tongue');

    // Half-lidded sly eyes (white sclera + dark pupil + heavy orange upper eyelid)
    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'l' : 'r';
      const sclera = paintSolid(new THREE.BoxGeometry(0.056, 0.034, 0.016), pal.eyeWhite);
      this.addPart(this.bones.head, sclera, this.surfaceMaterial, [side * 0.066, 0.02, 0.132], [0, side * 0.28, side * 0.08], [1, 1, 1], `eye_sclera_${tag}`);
      const pupil = paintSolid(new THREE.BoxGeometry(0.026, 0.026, 0.016), pal.eyePupil);
      this.addPart(this.bones.head, pupil, this.surfaceMaterial, [side * 0.058, 0.018, 0.141], [0, side * 0.28, 0], [1, 1, 1], `eye_pupil_${tag}`);
      const lid = paintSolid(new THREE.BoxGeometry(0.064, 0.022, 0.022), pal.furOrangeShade);
      this.addPart(this.bones.head, lid, this.surfaceMaterial, [side * 0.066, 0.038, 0.138], [0, side * 0.28, -side * 0.12], [1, 1, 1], `eye_lid_${tag}`);
    }

    // 5. BIG POINTED FOX EARS (orange base + dark chocolate tips + cream inner ear)
    for (const side of [-1, 1] as const) {
      const bone = side < 0 ? this.bones.ear_l : this.bones.ear_r;
      const earOuter = new THREE.ConeGeometry(0.068, 0.175, 4);
      paintGeometry(earOuter, (v) => (v.y > 0.025 ? earBrown : orangeBright));
      this.addPart(bone, earOuter, this.surfaceMaterial, [0, 0.075, 0], [0.06, Math.PI * 0.25, -side * 0.24], [1.05, 1, 0.58], `ear_outer_${side < 0 ? 'l' : 'r'}`);
      const earInner = paintSolid(new THREE.ConeGeometry(0.042, 0.115, 3), pal.earInnerCream);
      this.addPart(bone, earInner, this.surfaceMaterial, [0, 0.06, 0.022], [0.06, 0, -side * 0.24], [1, 1, 0.45], `ear_inner_${side < 0 ? 'l' : 'r'}`);
    }

    // 6. ARMS & DARK PAWS hugging the honey jar
    for (const side of [-1, 1] as const) {
      const bone = side < 0 ? this.bones.arm_l : this.bones.arm_r;
      const armGeom = new THREE.CylinderGeometry(0.034, 0.028, 0.14, 6);
      paintGeometry(armGeom, (v) => (v.y < -0.02 ? new THREE.Color(pal.pawDark) : orangeMid));
      this.addPart(bone, armGeom, this.surfaceMaterial, [0, -0.045, 0.055], [0.95, 0, side * 0.35], [1, 1, 1], `arm_${side < 0 ? 'l' : 'r'}`);
      const pawGeom = paintSolid(new THREE.OctahedronGeometry(0.034, 0), pal.pawDark);
      this.addPart(bone, pawGeom, this.surfaceMaterial, [-side * 0.032, -0.065, 0.115], [0, 0, 0], [1.05, 0.85, 1.1], `paw_${side < 0 ? 'l' : 'r'}`);
    }

    // 7. SIGNATURE HONEY / SUGAR JAR (`jar_prop`)
    const jarBody = new THREE.CylinderGeometry(0.078, 0.082, 0.125, 8, 2);
    paintGeometry(jarBody, (v) => (v.y > 0.0 ? honeyBright : honeyMid));
    this.addPart(this.bones.jar_prop, jarBody, this.surfaceMaterial, [0, 0, 0], [0, 0, 0], [1, 1, 0.92], 'jar_honey_body');
    // Pleated cream cloth lid cover
    const jarLid = paintSolid(new THREE.CylinderGeometry(0.064, 0.088, 0.042, 8), pal.jarClothLid);
    this.addPart(this.bones.jar_prop, jarLid, this.surfaceMaterial, [0, 0.074, 0], [0, 0, 0], [1, 1, 0.92], 'jar_cloth_lid');
    // Red ribbon band + bow
    const ribbonBand = paintSolid(new THREE.TorusGeometry(0.072, 0.011, 4, 8), pal.jarRibbonRed);
    this.addPart(this.bones.jar_prop, ribbonBand, this.surfaceMaterial, [0, 0.054, 0], [Math.PI * 0.5, 0, 0], [1, 0.92, 1], 'jar_ribbon_band');
    const ribbonBow = paintSolid(new THREE.BoxGeometry(0.058, 0.024, 0.022), pal.jarRibbonRed);
    this.addPart(this.bones.jar_prop, ribbonBow, this.surfaceMaterial, [0, 0.052, 0.074], [0, 0, 0], [1, 1, 1], 'jar_ribbon_bow');

    // 8. BIG FLUFFY CURVED FOX TAIL with jagged cream-white tip (`tail_base` -> `tail_tip`)
    // Tapered from narrow base at rump to wide fluffy mid-tail, then smoothly capped by cream tip cone
    const tailBaseGeom = new THREE.CylinderGeometry(0.096, 0.036, 0.21, 7, 1);
    paintGeometry(tailBaseGeom, (v) => (v.y > 0 ? orangeBright : orangeMid));
    this.addPart(this.bones.tail_base, tailBaseGeom, this.surfaceMaterial, [0, 0.072, -0.088], [-0.88, 0, 0], [1.05, 1, 0.88], 'tail_base_mesh');

    const tailTipGeom = paintSolid(new THREE.ConeGeometry(0.098, 0.185, 7), pal.tailTipCream);
    this.addPart(this.bones.tail_tip, tailTipGeom, this.surfaceMaterial, [0, 0.068, -0.032], [-0.58, 0, 0], [1.05, 1, 0.88], 'tail_tip_cream');
    const tailEdge = paintSolid(new THREE.CylinderGeometry(0.102, 0.098, 0.012, 7), pal.paperWhiteEdge);
    this.addPart(this.bones.tail_tip, tailEdge, this.cutEdgeMaterial, [0, -0.004, 0.006], [-0.72, 0, 0], [1.06, 1, 0.9], 'tail_paper_rim');

    // 9. LEGS & DARK PAW BOOTS (resting flush on y = 0!)
    // hip is at y = 0.24 - 0.12 = 0.12; foot bone is at hip + (0, -0.12, 0.025) => world y = 0.0!
    for (const side of [-1, 1] as const) {
      const hip = side < 0 ? this.bones.hip_l : this.bones.hip_r;
      const foot = side < 0 ? this.bones.foot_l : this.bones.foot_r;
      const legGeom = new THREE.CylinderGeometry(0.042, 0.032, 0.11, 6);
      paintGeometry(legGeom, (v) => (v.y < -0.01 ? new THREE.Color(pal.pawDark) : orangeShade));
      this.addPart(hip, legGeom, this.surfaceMaterial, [0, -0.052, 0], [0, 0, 0], [1, 1, 1], `leg_${side < 0 ? 'l' : 'r'}`);
      // Flat-bottom paw boot: height 0.042 centered at y = +0.021 => bottom is EXACTLY y = 0.000!
      const bootGeom = paintSolid(new THREE.BoxGeometry(0.068, 0.042, 0.098), pal.pawDark);
      this.addPart(foot, bootGeom, this.surfaceMaterial, [0, 0.021, 0.01], [0, side * 0.1, 0], [1, 1, 1], `foot_${side < 0 ? 'l' : 'r'}`);
    }
  }

  public setFacing(yawRad: number): void {
    this.root.rotation.y = yawRad;
  }

  public setFacingDirection(dir: CompassDirection8): void {
    this.setFacing(COMPASS_YAW_RAD[dir]);
  }

  public setSurfaceFeedback(state: SurfaceFeedbackState): void {
    if (state.telegraph !== undefined) {
      this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(state.telegraph, 0, 1);
    }
    if (state.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(state.hitFlash, 0, 1);
    }
  }

  public setTelegraph(weight: number): void {
    this.setSurfaceFeedback({ telegraph: weight });
  }

  public setHitFlash(weight: number): void {
    this.setSurfaceFeedback({ hitFlash: weight });
  }

  public playClip(clip: SugarFoxClipName, options: PlayClipOptions = {}): void {
    this.activeClip = clip;
    this.clipTimeSec = options.startTimeSec ?? 0;
    this.clipOptions = options;
    this.sampleClip(this.activeClip, this.clipTimeSec, this.clipOptions);
  }

  public update(dtSec: number): void {
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;
    const cfg = this.spec.clips[this.activeClip];
    this.clipTimeSec += dtSec;
    if (cfg.loop) {
      this.clipTimeSec = this.clipTimeSec % cfg.durationSec;
    } else {
      this.clipTimeSec = Math.min(this.clipTimeSec, cfg.durationSec);
    }
    this.sampleClip(this.activeClip, this.clipTimeSec, this.clipOptions);
  }

  private resetPose(): void {
    (Object.keys(this.bones) as SugarFoxBoneName[]).forEach((name) => {
      const b = this.bones[name];
      b.position.copy(this.restPositions[name]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    });
  }

  public sampleClip(clip: SugarFoxClipName, timeSec: number, options: PlayClipOptions = {}): void {
    this.resetPose();
    const b = this.bones;
    const r = this.restPositions;
    const sign = options.turnSign ?? 1;
    const useVerticalArc = options.applyVerticalArc ?? true;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const breath = Math.sin(phase);
        const dropY = breath * cfg.breathAmp;
        b.body_lift.position.y = r.body_lift.y + dropY;
        b.hip_l.position.y = r.hip_l.y - dropY;
        b.hip_r.position.y = r.hip_r.y - dropY;
        b.head.rotation.y = Math.sin(phase * 0.5) * 0.16;
        b.head.rotation.z = Math.cos(phase * 0.5) * 0.06;
        b.ear_l.rotation.z = Math.max(0, Math.sin(phase * 2.0)) * cfg.earTwitchRad;
        b.ear_r.rotation.z = -Math.max(0, Math.sin(phase * 2.0 + 1.1)) * cfg.earTwitchRad;
        b.tail_base.rotation.y = Math.sin(phase) * cfg.tailSwayRad;
        b.tail_tip.rotation.y = Math.sin(phase - 0.5) * cfg.tailSwayRad * 1.25;
        b.jar_prop.position.y = r.jar_prop.y + breath * 0.008;
        break;
      }

      case 'hold_jar': {
        const cfg = this.spec.clips.hold_jar;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const bounce = Math.abs(Math.sin(phase));
        b.jar_prop.position.y = r.jar_prop.y + bounce * cfg.jarBounceY;
        b.jar_prop.position.z = r.jar_prop.z + 0.025;
        b.jar_prop.rotation.z = Math.sin(phase) * 0.12;
        b.arm_l.rotation.x = -0.25 - bounce * 0.18;
        b.arm_r.rotation.x = -0.25 - bounce * 0.18;
        b.head.rotation.z = Math.sin(phase) * cfg.headTiltRad;
        b.head.rotation.x = 0.08 + bounce * 0.06;
        b.tail_base.rotation.y = Math.sin(phase * 2.0) * cfg.tailWagRad;
        b.tail_tip.rotation.y = Math.sin(phase * 2.0 - 0.6) * cfg.tailWagRad * 1.3;
        b.satchel.rotation.z = Math.sin(phase) * 0.1;
        break;
      }

      case 'scurry': {
        const cfg = this.spec.clips.scurry;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const stride = Math.sin(phase);
        const hop = Math.abs(Math.cos(phase));
        b.body_lift.position.y = r.body_lift.y + 0.028 + (useVerticalArc ? hop * cfg.hopAmp : 0);
        b.torso.rotation.x = cfg.forwardLeanRad;
        b.torso.rotation.y = stride * 0.14;
        b.head.rotation.x = -cfg.forwardLeanRad * 0.72;
        b.head.rotation.y = -stride * 0.1;
        b.ear_l.rotation.x = -0.28;
        b.ear_r.rotation.x = -0.28;
        b.hip_l.rotation.x = -cfg.forwardLeanRad + stride * cfg.strideRad;
        b.hip_r.rotation.x = -cfg.forwardLeanRad - stride * cfg.strideRad;
        b.foot_l.rotation.x = Math.max(0, -stride) * 0.45;
        b.foot_r.rotation.x = Math.max(0, stride) * 0.45;
        b.jar_prop.position.z = r.jar_prop.z + 0.015;
        b.jar_prop.rotation.x = -0.18 + hop * 0.12;
        b.arm_l.rotation.x = -0.22;
        b.arm_r.rotation.x = -0.22;
        b.tail_base.rotation.x = cfg.tailStreamRad;
        b.tail_base.rotation.y = stride * 0.22;
        b.tail_tip.rotation.x = -0.22;
        b.satchel.rotation.x = 0.25 + hop * 0.18;
        break;
      }

      case 'slip': {
        const cfg = this.spec.clips.slip;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        // Phase 1 (0..0.35): feet shoot forward, body tilts back onto rump
        // Phase 2 (0.35..0.72): comic tumble on back with jar tossed up
        // Phase 3 (0.72..1.0): scramble upright
        const arc = Math.sin(u * Math.PI);
        const pitch = -Math.sin(Math.min(1, u * 1.25) * Math.PI) * Math.abs(cfg.tumblePitchRad);
        b.body_lift.position.y = r.body_lift.y + (useVerticalArc ? arc * cfg.liftArcY : 0);
        b.torso.rotation.x = pitch;
        b.torso.rotation.z = Math.sin(u * Math.PI * 2) * 0.22 * sign;
        b.head.rotation.x = -pitch * 0.35;
        b.ear_l.rotation.z = 0.38 * arc;
        b.ear_r.rotation.z = -0.38 * arc;
        b.hip_l.rotation.x = -cfg.legKickRad * Math.sin(u * Math.PI * 2.5);
        b.hip_r.rotation.x = -cfg.legKickRad * Math.sin(u * Math.PI * 2.5 + 1.4);
        b.arm_l.rotation.x = -0.85 * arc;
        b.arm_l.rotation.z = 0.45 * arc;
        b.arm_r.rotation.x = -0.85 * arc;
        b.arm_r.rotation.z = -0.45 * arc;
        b.jar_prop.position.y = r.jar_prop.y + arc * cfg.jarTossY;
        b.jar_prop.rotation.z = u * Math.PI * 1.2 * sign;
        b.tail_base.rotation.x = 0.45 * arc;
        b.satchel.rotation.z = 0.48 * arc;
        break;
      }

      case 'interact': {
        const cfg = this.spec.clips.interact;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const env = Math.sin(u * Math.PI);
        b.body_lift.position.y = r.body_lift.y + 0.012 * env;
        b.torso.rotation.x = 0.1 * env;
        b.head.rotation.x = Math.sin(u * Math.PI * 3) * cfg.nodRad * env;
        b.ear_l.rotation.z = -cfg.earPerkRad * env;
        b.ear_r.rotation.z = cfg.earPerkRad * env;
        b.jar_prop.position.z = r.jar_prop.z + cfg.offerZ * env;
        b.jar_prop.position.y = r.jar_prop.y + 0.03 * env;
        b.arm_l.rotation.x = -0.35 * env;
        b.arm_r.rotation.x = -0.35 * env;
        b.tail_base.rotation.y = Math.sin(u * Math.PI * 4) * 0.32 * env;
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        b.body_lift.position.y = r.body_lift.y + (useVerticalArc ? arc * cfg.stepLiftY : 0);
        b.torso.rotation.z = cfg.bankRollRad * sign * arc;
        b.head.rotation.y = 0.24 * sign * arc;
        b.hip_l.rotation.x = 0.32 * sign * arc;
        b.hip_r.rotation.x = -0.32 * sign * arc;
        b.tail_base.rotation.y = -cfg.tailDragRad * sign * arc;
        b.tail_tip.rotation.y = -cfg.tailDragRad * 0.8 * sign * arc;
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: SugarFoxSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): RigBudgetStats {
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
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => matSet.add(m));
        } else if (mesh.material) {
          matSet.add(mesh.material);
        }
      }
    });

    return { triangles: Math.round(triangles), bones, materials: matSet.size, meshes };
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) g.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createSugarFoxRig(customSpec?: Partial<SugarFoxAssetSpec>): SugarFoxRig {
  return new SugarFoxRig(customSpec);
}
