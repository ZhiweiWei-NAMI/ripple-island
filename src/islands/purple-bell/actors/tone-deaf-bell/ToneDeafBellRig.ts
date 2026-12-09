import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type ToneDeafBellClipName =
  | 'idle'
  | 'chime_react'
  | 'sing_offkey'
  | 'walk'
  | 'interact'
  | 'turn';

export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type ToneDeafBellSocketName =
  | 'ground'
  | 'centerMass'
  | 'headTop'
  | 'tuningForkTip'
  | 'miniBells';

export type ToneDeafBellBoneName =
  | 'root_ground'
  | 'body_lift'
  | 'torso'
  | 'bell_shell'
  | 'mini_bells'
  | 'head'
  | 'arm_l'
  | 'tuning_fork'
  | 'arm_r'
  | 'hip_l'
  | 'foot_l'
  | 'hip_r'
  | 'foot_r'
  | 'tail';

export interface ToneDeafBellAssetSpec {
  schema: string;
  id: string;
  displayName: string;
  island: string;
  category: string;
  palette: Record<string, string>;
  proportions: Record<string, number>;
  bones: Array<{ name: string; parent: string | null; position: [number, number, number] }>;
  sockets: Record<
    ToneDeafBellSocketName,
    { bone: ToneDeafBellBoneName; offset: [number, number, number]; purpose: string }
  >;
  clips: {
    idle: { durationSec: number; loop: boolean; swayRad: number; breathAmp: number; bellSwingRad: number };
    chime_react: { durationSec: number; loop: boolean; headTiltRad: number; forkRaiseRad: number; bellSwingRad: number };
    sing_offkey: { durationSec: number; loop: boolean; wobbleRad: number; headBobRad: number; armWaveRad: number };
    walk: { durationSec: number; loop: boolean; waddleRollRad: number; strideRad: number; hopAmp: number };
    interact: { durationSec: number; loop: boolean; bowRad: number; forkWaveRad: number };
    turn: { durationSec: number; loop: boolean; bankRollRad: number; stepLiftY: number };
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

const DEFAULT_SPEC = assetSpecJson as unknown as ToneDeafBellAssetSpec;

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
    metalness: 0.03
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

export class ToneDeafBellRig {
  public readonly spec: ToneDeafBellAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<ToneDeafBellBoneName, THREE.Bone>;
  public readonly sockets: Record<ToneDeafBellSocketName, THREE.Object3D>;

  private readonly restPositions: Record<ToneDeafBellBoneName, THREE.Vector3>;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly surfaceMaterial: THREE.MeshStandardMaterial;
  private readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  private readonly uniforms: SurfaceUniforms;

  private activeClip: ToneDeafBellClipName = 'idle';
  private clipTimeSec = 0;
  private clipOptions: PlayClipOptions = {};

  constructor(customSpec?: Partial<ToneDeafBellAssetSpec>) {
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

    this.surfaceMaterial = createPaperMaterial(this.uniforms, 0.85);
    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, 0.93);

    this.root = new THREE.Group();
    this.root.name = 'tone_deaf_bell_root';

    const boneMap = {} as Record<ToneDeafBellBoneName, THREE.Bone>;
    const restMap = {} as Record<ToneDeafBellBoneName, THREE.Vector3>;

    for (const def of this.spec.bones) {
      const b = new THREE.Bone();
      b.name = def.name;
      b.position.set(def.position[0], def.position[1], def.position[2]);
      boneMap[def.name as ToneDeafBellBoneName] = b;
      restMap[def.name as ToneDeafBellBoneName] = new THREE.Vector3(def.position[0], def.position[1], def.position[2]);
    }
    for (const def of this.spec.bones) {
      const b = boneMap[def.name as ToneDeafBellBoneName];
      if (def.parent) boneMap[def.parent as ToneDeafBellBoneName].add(b);
      else this.root.add(b);
    }
    this.bones = boneMap;
    this.restPositions = restMap;

    const socketMap = {} as Record<ToneDeafBellSocketName, THREE.Object3D>;
    (Object.keys(this.spec.sockets) as ToneDeafBellSocketName[]).forEach((name) => {
      const s = this.spec.sockets[name];
      const o = new THREE.Object3D();
      o.name = `socket_${name}`;
      o.position.set(s.offset[0], s.offset[1], s.offset[2]);
      this.bones[s.bone].add(o);
      socketMap[name] = o;
    });
    this.sockets = socketMap;

    this.buildMeshes();
    this.sampleClip('idle', 0);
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

  private buildMeshes(): void {
    const pal = this.spec.palette;
    const shellBright = new THREE.Color(pal.shellLavenderBright);
    const shellMid = new THREE.Color(pal.shellLavenderMid);
    const shellShade = new THREE.Color(pal.shellLavenderShade);
    const skinBright = new THREE.Color(pal.skinLilacBright);
    const skinMid = new THREE.Color(pal.skinLilacMid);
    const vestPlum = new THREE.Color(pal.vestPlum);
    const vestDark = new THREE.Color(pal.vestPlumDark);
    const bellyBeige = new THREE.Color(pal.bellyBeige);
    const bellyBand = new THREE.Color(pal.bellyBand);

    // 1. PLUMP TORSO: Segmented beige belly + maroon/plum vest + cream scarf
    const torsoGeom = new THREE.SphereGeometry(0.185, 8, 6);
    paintGeometry(torsoGeom, (v) => {
      if (v.z > 0.06 && Math.abs(v.x) < 0.115) {
        return Math.sin(v.y * 42) > 0.2 ? bellyBand : bellyBeige;
      }
      return v.y > 0.02 ? vestPlum : vestDark;
    });
    this.addPart(this.bones.torso, torsoGeom, this.surfaceMaterial, [0, 0.04, 0], [0, 0, 0], [1.05, 0.96, 0.92], 'torso_vest_belly');

    // Cream scarf collar + two draped front flaps
    const scarfRing = paintSolid(new THREE.TorusGeometry(0.135, 0.032, 5, 8), pal.scarfCream);
    this.addPart(this.bones.torso, scarfRing, this.surfaceMaterial, [0, 0.145, 0.04], [Math.PI * 0.45, 0, 0], [1.05, 0.9, 1], 'scarf_collar');
    this.addPart(this.bones.torso, paintSolid(new THREE.BoxGeometry(0.068, 0.115, 0.022), pal.scarfCream), this.surfaceMaterial, [0.055, 0.065, 0.165], [-0.14, 0.22, -0.18], [1, 1, 1], 'scarf_flap_l');
    this.addPart(this.bones.torso, paintSolid(new THREE.BoxGeometry(0.056, 0.095, 0.022), pal.scarfCream), this.surfaceMaterial, [-0.055, 0.075, 0.165], [-0.14, -0.22, 0.18], [1, 1, 1], 'scarf_flap_r');

    // 2. LAVENDER BELL-SHELL HOOD & CAPE (`bell_shell`)
    // Upper rounded bell dome covering top and back, opening forward for the cute face!
    const bellDome = new THREE.SphereGeometry(0.248, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62);
    paintGeometry(bellDome, (v) => (v.y > 0.12 ? shellBright : v.y > 0.02 ? shellMid : shellShade));
    this.addPart(this.bones.bell_shell, bellDome, this.surfaceMaterial, [0, 0.09, -0.04], [-0.52, 0, 0], [1.04, 1.10, 1.05], 'bell_dome');

    // Back flared bell cape extending down behind torso (distinct back silhouette!)
    const bellBack = new THREE.CylinderGeometry(0.22, 0.275, 0.28, 8, 2, false, Math.PI * 0.35, Math.PI * 1.3);
    paintGeometry(bellBack, (v) => (v.y > 0 ? shellMid : shellShade));
    this.addPart(this.bones.bell_shell, bellBack, this.surfaceMaterial, [0, -0.11, -0.04], [0, 0, 0], [1.02, 1, 0.96], 'bell_back_cape');

    // Top bell knob / loop ring
    this.addPart(this.bones.bell_shell, paintSolid(new THREE.SphereGeometry(0.052, 6, 4), pal.shellLavenderBright), this.surfaceMaterial, [0, 0.34, -0.15], [-0.28, 0, 0], [1.1, 0.85, 1.1], 'bell_top_knob');
    this.addPart(this.bones.bell_shell, paintSolid(new THREE.TorusGeometry(0.036, 0.012, 4, 7), pal.shellScallopCream), this.surfaceMaterial, [0, 0.37, -0.16], [-0.28, 0, 0], [1, 1, 1], 'bell_top_ring');

    // Thick warm cream wavy scalloped rim framing the bell hood + warm paper-white cut edge
    const scallopRim = paintSolid(new THREE.TorusGeometry(0.236, 0.030, 5, 10), pal.shellScallopCream);
    this.addPart(this.bones.bell_shell, scallopRim, this.surfaceMaterial, [0, 0.075, -0.015], [Math.PI * 0.34, 0, 0], [1.06, 1.02, 1], 'bell_scallop_rim');
    const paperRim = paintSolid(new THREE.TorusGeometry(0.244, 0.014, 4, 10), pal.paperWhiteEdge);
    this.addPart(this.bones.bell_shell, paperRim, this.cutEdgeMaterial, [0, 0.068, -0.012], [Math.PI * 0.34, 0, 0], [1.08, 1.04, 1], 'bell_paper_edge');

    // 3. THREE HANGING GOLDEN-BRONZE MINI-BELLS along side rim (`mini_bells`)
    const bellsCfg: Array<[number, number, number, number]> = [
      [0.035, 0.02, 0.06, 0.034],
      [-0.015, -0.045, 0.01, 0.040],
      [-0.055, -0.095, -0.04, 0.030]
    ];
    bellsCfg.forEach(([x, y, z, r], idx) => {
      const bell = new THREE.ConeGeometry(r, r * 1.45, 6);
      paintGeometry(bell, (v) => (v.y < -r * 0.45 ? new THREE.Color(pal.goldBellDark) : new THREE.Color(pal.goldBell)));
      this.addPart(this.bones.mini_bells, bell, this.surfaceMaterial, [x, y, z], [0, 0, 0.14], [1, 1, 1], `mini_bell_${idx}`);
    });

    // 4. CUTE ROUND LILAC HEAD & CHEERFUL FACE (`head`)
    const headGeom = new THREE.SphereGeometry(0.132, 8, 5);
    paintGeometry(headGeom, (v) => (v.y > 0.02 ? skinBright : skinMid));
    this.addPart(this.bones.head, headGeom, this.surfaceMaterial, [0, 0.02, 0.015], [0, 0, 0], [1.08, 0.96, 0.98], 'head_main');

    // Happy closed-arc eyes (^ ^)
    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'r' : 'l';
      this.addPart(this.bones.head, paintSolid(new THREE.TorusGeometry(0.024, 0.007, 4, 6, Math.PI), pal.eyePlum), this.surfaceMaterial, [side * 0.056, 0.038, 0.136], [0, side * 0.25, 0], [1, 0.9, 1], `eye_arc_${tag}`);
      // Warm blush cheeks
      this.addPart(this.bones.head, paintSolid(new THREE.BoxGeometry(0.032, 0.018, 0.012), pal.cheekBlush), this.surfaceMaterial, [side * 0.082, 0.004, 0.124], [0, side * 0.42, 0], [1, 1, 1], `cheek_${tag}`);
    }
    // Wide cheerful open smile + coral tongue
    this.addPart(this.bones.head, paintSolid(new THREE.CylinderGeometry(0.036, 0.024, 0.016, 6), pal.mouthDark), this.surfaceMaterial, [0, -0.004, 0.138], [Math.PI * 0.5, 0, 0], [1.15, 1, 0.9], 'mouth_open');
    this.addPart(this.bones.head, paintSolid(new THREE.BoxGeometry(0.036, 0.018, 0.016), pal.tongueCoral), this.surfaceMaterial, [0, -0.014, 0.144], [0, 0, 0], [1, 1, 1], 'mouth_tongue');

    // 5. CHUBBY LILAC ARMS + GOLDEN TUNING FORK (`arm_l`, `tuning_fork`, `arm_r`)
    this.addPart(this.bones.arm_l, paintSolid(new THREE.CylinderGeometry(0.042, 0.034, 0.14, 6), pal.skinLilacBright), this.surfaceMaterial, [0.035, 0.05, 0.02], [0.25, 0, -0.58], [1, 1, 1], 'arm_left');
    this.addPart(this.bones.arm_r, paintSolid(new THREE.CylinderGeometry(0.042, 0.034, 0.14, 6), pal.skinLilacBright), this.surfaceMaterial, [-0.035, 0.05, 0.03], [0.35, 0, 0.72], [1, 1, 1], 'arm_right');

    // Golden U-shaped tuning fork held in left hand (`tuning_fork`)
    this.addPart(this.bones.tuning_fork, paintSolid(new THREE.CylinderGeometry(0.011, 0.011, 0.085, 5), pal.tuningForkGold), this.surfaceMaterial, [0, 0.02, 0], [0, 0, 0], [1, 1, 1], 'fork_handle');
    this.addPart(this.bones.tuning_fork, paintSolid(new THREE.BoxGeometry(0.072, 0.018, 0.016), pal.tuningForkGold), this.surfaceMaterial, [0, 0.068, 0], [0, 0, 0], [1, 1, 1], 'fork_base');
    this.addPart(this.bones.tuning_fork, paintSolid(new THREE.BoxGeometry(0.015, 0.105, 0.015), pal.tuningForkGold), this.surfaceMaterial, [-0.028, 0.125, 0], [0, 0, 0], [1, 1, 1], 'fork_prong_l');
    this.addPart(this.bones.tuning_fork, paintSolid(new THREE.BoxGeometry(0.015, 0.105, 0.015), pal.tuningForkGold), this.surfaceMaterial, [0.028, 0.125, 0], [0, 0, 0], [1, 1, 1], 'fork_prong_r');

    // 6. STUBBY LILAC LEGS & FEET resting flush at y = 0 + cute stubby tail
    // body_lift = 0.20, hip = -0.10 (world 0.10), foot = -0.10 (world 0.00)
    for (const side of [-1, 1] as const) {
      const hip = side < 0 ? this.bones.hip_l : this.bones.hip_r;
      const foot = side < 0 ? this.bones.foot_l : this.bones.foot_r;
      this.addPart(hip, paintSolid(new THREE.CylinderGeometry(0.056, 0.048, 0.095, 6), pal.skinLilacMid), this.surfaceMaterial, [0, -0.045, 0], [0, 0, 0], [1, 1, 1], `leg_${side < 0 ? 'l' : 'r'}`);
      // Flat sole height 0.040 centered at y = 0.020 => exact bottom y = 0.000!
      this.addPart(foot, paintSolid(new THREE.BoxGeometry(0.092, 0.040, 0.108), pal.skinLilacBright), this.surfaceMaterial, [0, 0.020, 0.01], [0, side * 0.15, 0], [1, 1, 1], `foot_${side < 0 ? 'l' : 'r'}`);
    }
    this.addPart(this.bones.tail, paintSolid(new THREE.ConeGeometry(0.042, 0.09, 5), pal.skinLilacShade), this.surfaceMaterial, [0, 0, -0.03], [-1.1, 0, 0], [1, 1, 1], 'stubby_tail');
  }

  public setFacing(yawRad: number): void {
    this.root.rotation.y = yawRad;
  }

  public setFacingDirection(dir: CompassDirection8): void {
    this.setFacing(COMPASS_YAW_RAD[dir]);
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

  public playClip(clip: ToneDeafBellClipName, options: PlayClipOptions = {}): void {
    this.activeClip = clip;
    this.clipTimeSec = options.startTimeSec ?? 0;
    this.clipOptions = options;
    this.sampleClip(this.activeClip, this.clipTimeSec, this.clipOptions);
  }

  public update(dtSec: number): void {
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;
    const cfg = this.spec.clips[this.activeClip];
    this.clipTimeSec += dtSec;
    this.clipTimeSec = cfg.loop ? this.clipTimeSec % cfg.durationSec : Math.min(this.clipTimeSec, cfg.durationSec);
    this.sampleClip(this.activeClip, this.clipTimeSec, this.clipOptions);
  }

  private resetPose(): void {
    (Object.keys(this.bones) as ToneDeafBellBoneName[]).forEach((name) => {
      const b = this.bones[name];
      b.position.copy(this.restPositions[name]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    });
  }

  public sampleClip(clip: ToneDeafBellClipName, timeSec: number, options: PlayClipOptions = {}): void {
    this.resetPose();
    const b = this.bones;
    const r = this.restPositions;
    const sign = options.turnSign ?? 1;
    const useVerticalArc = options.applyVerticalArc ?? true;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const p = (timeSec / cfg.durationSec) * Math.PI * 2;
        const drop = Math.sin(p) * cfg.breathAmp;
        b.body_lift.position.y = r.body_lift.y + 0.014 + Math.max(0, drop);
        b.hip_l.position.y = r.hip_l.y - Math.max(0, drop);
        b.hip_r.position.y = r.hip_r.y - Math.max(0, drop);
        b.torso.rotation.z = Math.sin(p) * cfg.swayRad;
        b.head.rotation.z = Math.sin(p + 0.4) * 0.1;
        b.mini_bells.rotation.z = -Math.sin(p - 0.3) * cfg.bellSwingRad;
        b.arm_l.rotation.z = Math.sin(p) * 0.08;
        b.tuning_fork.rotation.z = Math.sin(p * 2) * 0.08;
        break;
      }

      case 'chime_react': {
        const cfg = this.spec.clips.chime_react;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const env = Math.sin(u * Math.PI);
        b.body_lift.position.y = r.body_lift.y + 0.018 * env;
        b.torso.rotation.z = Math.sin(u * Math.PI * 3) * 0.12 * env;
        b.head.rotation.z = Math.sin(u * Math.PI * 4) * cfg.headTiltRad * env;
        b.head.rotation.y = Math.cos(u * Math.PI * 2) * 0.18 * env;
        b.arm_l.rotation.z = -cfg.forkRaiseRad * env;
        b.arm_l.rotation.x = -0.22 * env;
        b.tuning_fork.rotation.z = Math.sin(u * Math.PI * 10) * 0.14 * env;
        b.arm_r.rotation.z = 0.38 * env; // hand near cheek/ear listening off-key
        b.mini_bells.rotation.z = Math.sin(u * Math.PI * 5) * cfg.bellSwingRad * env;
        break;
      }

      case 'sing_offkey': {
        const cfg = this.spec.clips.sing_offkey;
        const p = (timeSec / cfg.durationSec) * Math.PI * 2;
        const bounce = Math.abs(Math.sin(p));
        b.body_lift.position.y = r.body_lift.y + (useVerticalArc ? bounce * 0.025 : 0);
        b.torso.rotation.z = Math.sin(p) * cfg.wobbleRad;
        b.bell_shell.rotation.z = -Math.sin(p) * 0.08;
        b.head.rotation.z = Math.sin(p * 2) * cfg.headBobRad;
        b.head.rotation.x = -0.14 - bounce * 0.12;
        b.arm_l.rotation.z = -cfg.armWaveRad * (0.5 + 0.5 * Math.sin(p));
        b.arm_r.rotation.z = cfg.armWaveRad * (0.5 - 0.5 * Math.sin(p));
        b.mini_bells.rotation.z = -Math.sin(p - 0.4) * 0.32;
        break;
      }

      case 'walk': {
        const cfg = this.spec.clips.walk;
        const p = (timeSec / cfg.durationSec) * Math.PI * 2;
        const stride = Math.sin(p);
        const hop = Math.abs(Math.cos(p));
        b.body_lift.position.y = r.body_lift.y + 0.036 + (useVerticalArc ? hop * cfg.hopAmp : 0);
        b.torso.rotation.z = stride * cfg.waddleRollRad;
        b.hip_l.rotation.x = stride * cfg.strideRad;
        b.hip_r.rotation.x = -stride * cfg.strideRad;
        b.arm_l.rotation.x = -stride * 0.25;
        b.arm_r.rotation.x = stride * 0.25;
        b.mini_bells.rotation.z = -stride * 0.24;
        break;
      }

      case 'interact': {
        const cfg = this.spec.clips.interact;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const env = Math.sin(u * Math.PI);
        b.body_lift.position.y = r.body_lift.y + 0.018 * env;
        b.torso.rotation.x = cfg.bowRad * env;
        b.arm_l.rotation.z = -cfg.forkWaveRad * env;
        b.tuning_fork.rotation.z = Math.sin(u * Math.PI * 6) * 0.18 * env;
        b.mini_bells.rotation.z = Math.sin(u * Math.PI * 4) * 0.22 * env;
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        b.body_lift.position.y = r.body_lift.y + 0.012 * arc + (useVerticalArc ? arc * cfg.stepLiftY : 0);
        b.torso.rotation.z = cfg.bankRollRad * sign * arc;
        b.hip_l.rotation.x = 0.28 * sign * arc;
        b.hip_r.rotation.x = -0.28 * sign * arc;
        b.mini_bells.rotation.z = -0.3 * sign * arc;
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: ToneDeafBellSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
        const g = (obj as THREE.Mesh).geometry;
        triangles += g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => matSet.add(x));
        else if (m) matSet.add(m);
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

export function createToneDeafBellRig(customSpec?: Partial<ToneDeafBellAssetSpec>): ToneDeafBellRig {
  return new ToneDeafBellRig(customSpec);
}
