import * as THREE from 'three';
import {
  COMPASS_YAW_RAD,
  DEFAULT_SPEC,
  assetSpec,
  createSeaLanternMaterial,
  type CompassDirection8,
  type PlayClipOptions,
  type RigBudgetStats,
  type SeaLanternAssetSpec,
  type SeaLanternBoneName,
  type SeaLanternClipName,
  type SeaLanternManifest,
  type SeaLanternSocketName,
  type SurfaceFeedbackState,
  type SurfaceUniforms
} from './SeaLanternTypes';
import {
  SkinnedMultiGroupBuilder,
  appendChestGate,
  appendHeadAndHood,
  appendSweptInnerRobe,
  appendTorsoAndCoreChamber,
  appendWeakCore
} from './SeaLanternBuilder';
import {
  appendLanternTassel,
  appendLeftOrigamiHand,
  appendMantleTierCluster,
  appendPaperHairCluster,
  appendRightGrippingHand,
  appendSeaPatrolLantern,
  appendUpperArm,
  appendWideOrigamiSleeve
} from './SeaLanternParts';

export {
  COMPASS_YAW_RAD,
  assetSpec,
  type CompassDirection8,
  type PlayClipOptions,
  type RigBudgetStats,
  type SeaLanternAssetSpec,
  type SeaLanternBoneName,
  type SeaLanternClipName,
  type SeaLanternManifest,
  type SeaLanternSocketName,
  type SurfaceFeedbackState
};

export class SeaLanternRig {
  public readonly spec: SeaLanternAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<SeaLanternBoneName, THREE.Bone>;
  public readonly sockets: Record<SeaLanternSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly lanternGlowMaterial: THREE.MeshStandardMaterial;
  public readonly skinnedMesh: THREE.SkinnedMesh;
  public readonly skeleton: THREE.Skeleton;

  private readonly restBonePositions: Record<SeaLanternBoneName, THREE.Vector3>;
  private readonly orderedBones: THREE.Bone[];
  private readonly orderedRestPositions: THREE.Vector3[];
  private readonly boneIndexMap: Record<SeaLanternBoneName, number>;
  private readonly uniforms: SurfaceUniforms;
  private readonly updateSampleOpts: PlayClipOptions = { turnSign: 1, applyVerticalArc: true };

  private activeClip: SeaLanternClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: Partial<SeaLanternAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as SeaLanternAssetSpec)
      : DEFAULT_SPEC;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createSeaLanternMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.86,
      metalness: 0.04,
      paperAmbientFloor: 0.24,
      cacheKey: 'sea_lantern_surface_v2'
    });
    this.surfaceMaterial.name = 'sea_lantern_paper_surface';

    this.cutEdgeMaterial = createSeaLanternMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.91,
      metalness: 0.02,
      paperAmbientFloor: 0.28,
      cacheKey: 'sea_lantern_cut_edge_v2'
    });
    this.cutEdgeMaterial.name = 'sea_lantern_paper_cut_edge';

    this.lanternGlowMaterial = createSeaLanternMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.34,
      metalness: 0.0,
      selfGlow: 1.05,
      cacheKey: 'sea_lantern_glow_v2'
    });
    this.lanternGlowMaterial.name = 'sea_lantern_flame_and_core_glow';

    const boneMap = {} as Record<SeaLanternBoneName, THREE.Bone>;
    const restMap = {} as Record<SeaLanternBoneName, THREE.Vector3>;
    const idxMap = {} as Record<SeaLanternBoneName, number>;
    const orderedBones: THREE.Bone[] = [];
    const orderedRestPositions: THREE.Vector3[] = [];

    for (let idx = 0; idx < this.spec.bones.length; idx++) {
      const bDef = this.spec.bones[idx];
      const bName = bDef.name as SeaLanternBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.rotation.order = 'YXZ';
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      const restPos = bone.position.clone();
      restMap[bName] = restPos;
      boneMap[bName] = bone;
      idxMap[bName] = idx;
      orderedBones.push(bone);
      orderedRestPositions.push(restPos);

      if (bDef.parent) {
        boneMap[bDef.parent as SeaLanternBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;
    this.orderedBones = orderedBones;
    this.orderedRestPositions = orderedRestPositions;
    this.boneIndexMap = idxMap;

    const socketMap = {} as Record<SeaLanternSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as SeaLanternSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    // Update bind-pose bone world matrices once before assembling the single merged SkinnedMesh
    this.root.updateMatrixWorld(true);
    const { geometry, triPartTags } = this.buildMergedSkinnedGeometry();

    this.skinnedMesh = new THREE.SkinnedMesh(geometry, [
      this.surfaceMaterial,
      this.cutEdgeMaterial,
      this.lanternGlowMaterial
    ]);
    this.skinnedMesh.name = 'sea_lantern_skinned_body';
    this.skinnedMesh.castShadow = true;
    this.skinnedMesh.receiveShadow = true;
    this.skinnedMesh.frustumCulled = false;
    this.skinnedMesh.userData.triPartTags = triPartTags;

    this.root.add(this.skinnedMesh);
    this.root.updateMatrixWorld(true);

    this.skeleton = new THREE.Skeleton(orderedBones);
    this.skinnedMesh.bind(this.skeleton);

    this.sampleClip('idle', 0);
  }

  private activateBonePart(
    builder: SkinnedMultiGroupBuilder,
    boneName: SeaLanternBoneName,
    partName: string
  ): void {
    builder.setActivePart(this.boneIndexMap[boneName], this.bones[boneName].matrixWorld, partName);
  }

  private buildMergedSkinnedGeometry(): { geometry: THREE.BufferGeometry; triPartTags: string[] } {
    const builder = new SkinnedMultiGroupBuilder();

    this.activateBonePart(builder, 'body_hover', 'part_inner_pleated_skirt');
    appendSweptInnerRobe(builder, this.spec);

    this.activateBonePart(builder, 'spine_chest', 'part_torso_and_chamber');
    appendTorsoAndCoreChamber(builder, this.spec);

    this.activateBonePart(builder, 'weak_core', 'part_weak_core_crystal');
    appendWeakCore(builder, this.spec);

    this.activateBonePart(builder, 'chest_gate_l', 'part_chest_gate_l');
    appendChestGate('L', builder, this.spec);

    this.activateBonePart(builder, 'chest_gate_r', 'part_chest_gate_r');
    appendChestGate('R', builder, this.spec);

    this.activateBonePart(builder, 'neck_head', 'part_hood_and_face');
    appendHeadAndHood(builder, this.spec);

    this.activateBonePart(builder, 'hair_stream_l', 'part_hair_stream_l');
    appendPaperHairCluster('L', builder, this.spec);

    this.activateBonePart(builder, 'hair_stream_c', 'part_hair_stream_c');
    appendPaperHairCluster('C', builder, this.spec);

    this.activateBonePart(builder, 'hair_stream_r', 'part_hair_stream_r');
    appendPaperHairCluster('R', builder, this.spec);

    this.activateBonePart(builder, 'mantle_upper_l', 'part_mantle_upper_l');
    appendMantleTierCluster('UPPER', 'L', builder, this.spec);

    this.activateBonePart(builder, 'mantle_upper_c', 'part_mantle_upper_c');
    appendMantleTierCluster('UPPER', 'C', builder, this.spec);

    this.activateBonePart(builder, 'mantle_upper_r', 'part_mantle_upper_r');
    appendMantleTierCluster('UPPER', 'R', builder, this.spec);

    this.activateBonePart(builder, 'ribbon_mid_l', 'part_ribbon_mid_l');
    appendMantleTierCluster('MID', 'L', builder, this.spec);

    this.activateBonePart(builder, 'ribbon_mid_c', 'part_ribbon_mid_c');
    appendMantleTierCluster('MID', 'C', builder, this.spec);

    this.activateBonePart(builder, 'ribbon_mid_r', 'part_ribbon_mid_r');
    appendMantleTierCluster('MID', 'R', builder, this.spec);

    this.activateBonePart(builder, 'ribbon_tail_l', 'part_ribbon_tail_l');
    appendMantleTierCluster('TAIL', 'L', builder, this.spec);

    this.activateBonePart(builder, 'ribbon_tail_c', 'part_ribbon_tail_c');
    appendMantleTierCluster('TAIL', 'C', builder, this.spec);

    this.activateBonePart(builder, 'ribbon_tail_r', 'part_ribbon_tail_r');
    appendMantleTierCluster('TAIL', 'R', builder, this.spec);

    this.activateBonePart(builder, 'shoulder_r', 'part_upper_arm_r');
    appendUpperArm('R', builder, this.spec);

    this.activateBonePart(builder, 'forearm_r', 'part_wide_sleeve_r');
    appendWideOrigamiSleeve('R', builder, this.spec);

    this.activateBonePart(builder, 'hand_r', 'part_gripping_hand_r');
    appendRightGrippingHand(builder, this.spec);

    this.activateBonePart(builder, 'lantern_pivot', 'part_sea_patrol_lantern');
    appendSeaPatrolLantern(builder, this.spec);

    this.activateBonePart(builder, 'lantern_tassel', 'part_lantern_wind_tassel');
    appendLanternTassel(builder, this.spec);

    this.activateBonePart(builder, 'shoulder_l', 'part_upper_arm_l');
    appendUpperArm('L', builder, this.spec);

    this.activateBonePart(builder, 'forearm_l', 'part_wide_sleeve_l');
    appendWideOrigamiSleeve('L', builder, this.spec);

    this.activateBonePart(builder, 'hand_l', 'part_wind_hand_l');
    appendLeftOrigamiHand(builder, this.spec);

    return builder.build();
  }

  private resetBonesToRest(): void {
    for (let i = 0; i < this.orderedBones.length; i++) {
      const bone = this.orderedBones[i];
      bone.position.copy(this.orderedRestPositions[i]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  public setFacingYaw(yawRad: number): void {
    this.facingYawRad = yawRad;
    this.bones.root_ground.rotation.y = yawRad;
  }

  public setCompassDirection(dir: CompassDirection8): void {
    this.setFacingYaw(COMPASS_YAW_RAD[dir]);
  }

  public getFacingYaw(): number {
    return this.facingYawRad;
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.setTelegraph(feedback.telegraph);
    }
    if (feedback.hitFlash !== undefined) {
      this.setHitFlash(feedback.hitFlash);
    }
  }

  public setTelegraph(weight: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public setHitFlash(weight: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public getTelegraph(): number {
    return this.uniforms.uTelegraph.value;
  }

  public getHitFlash(): number {
    return this.uniforms.uHitFlash.value;
  }

  public getActiveClip(): SeaLanternClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: SeaLanternClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: SeaLanternClipName, options?: PlayClipOptions): void {
    this.activeClip = clip;
    this.clipTimeSec = options?.startTimeSec ?? 0;
    if (options?.turnSign !== undefined) {
      this.turnSign = options.turnSign;
    }
    if (options?.applyVerticalArc !== undefined) {
      this.applyVerticalArc = options.applyVerticalArc;
    }
    this.sampleClip(clip, this.clipTimeSec, options);
  }

  public update(dtSec: number): void {
    const clipCfg = this.spec.clips[this.activeClip];
    this.clipTimeSec += Math.max(0, dtSec);
    if (clipCfg.loop && clipCfg.durationSec > 0) {
      this.clipTimeSec = this.clipTimeSec % clipCfg.durationSec;
    } else {
      this.clipTimeSec = Math.min(this.clipTimeSec, clipCfg.durationSec);
    }
    this.updateSampleOpts.turnSign = this.turnSign;
    this.updateSampleOpts.applyVerticalArc = this.applyVerticalArc;
    this.sampleClip(this.activeClip, this.clipTimeSec, this.updateSampleOpts);
  }

  /**
   * 3-tier phase-shifted wind waves across the 9 mantle bones and 3 hair bones.
   */
  private applyWindWaveToMantle(
    phase: number,
    ribbonWaveAmp: number,
    hairWaveAmp: number,
    liftBiasRad: number,
    flareOutRad: number,
    yawSweepRad = 0
  ): void {
    const b = this.bones;

    const wHair = Math.sin(phase - 0.35) * hairWaveAmp;
    b.hair_stream_c.rotation.set(liftBiasRad * 0.65 + wHair, yawSweepRad * 0.6, 0);
    b.hair_stream_l.rotation.set(
      liftBiasRad * 0.6 + Math.sin(phase - 0.52) * hairWaveAmp,
      yawSweepRad * 0.65 - flareOutRad * 0.36,
      -flareOutRad * 0.32
    );
    b.hair_stream_r.rotation.set(
      liftBiasRad * 0.6 + Math.sin(phase - 0.18) * hairWaveAmp,
      yawSweepRad * 0.65 + flareOutRad * 0.36,
      flareOutRad * 0.32
    );

    const w1 = Math.sin(phase - 0.48) * (ribbonWaveAmp * 0.72);
    b.mantle_upper_c.rotation.set(liftBiasRad * 0.72 + w1, yawSweepRad * 0.72, 0);
    b.mantle_upper_l.rotation.set(
      liftBiasRad * 0.68 + Math.sin(phase - 0.68) * (ribbonWaveAmp * 0.75),
      yawSweepRad * 0.75 - flareOutRad * 0.42,
      -flareOutRad * 0.55
    );
    b.mantle_upper_r.rotation.set(
      liftBiasRad * 0.68 + Math.sin(phase - 0.28) * (ribbonWaveAmp * 0.75),
      yawSweepRad * 0.75 + flareOutRad * 0.42,
      flareOutRad * 0.55
    );

    const w2 = Math.sin(phase - 1.08) * (ribbonWaveAmp * 1.12);
    b.ribbon_mid_c.rotation.set(liftBiasRad + w2, yawSweepRad * 0.95, 0);
    b.ribbon_mid_l.rotation.set(
      liftBiasRad * 0.95 + Math.sin(phase - 1.28) * (ribbonWaveAmp * 1.12),
      yawSweepRad - flareOutRad * 0.55,
      -flareOutRad * 0.78
    );
    b.ribbon_mid_r.rotation.set(
      liftBiasRad * 0.95 + Math.sin(phase - 0.88) * (ribbonWaveAmp * 1.12),
      yawSweepRad + flareOutRad * 0.55,
      flareOutRad * 0.78
    );

    const w3 = Math.sin(phase - 1.68) * (ribbonWaveAmp * 1.25);
    b.ribbon_tail_c.rotation.set(liftBiasRad * 0.88 + w3, yawSweepRad * 1.1, 0);
    b.ribbon_tail_l.rotation.set(
      liftBiasRad * 0.82 + Math.sin(phase - 1.9) * (ribbonWaveAmp * 1.22),
      yawSweepRad * 1.08 - flareOutRad * 0.48,
      -flareOutRad * 0.7
    );
    b.ribbon_tail_r.rotation.set(
      liftBiasRad * 0.82 + Math.sin(phase - 1.46) * (ribbonWaveAmp * 1.22),
      yawSweepRad * 1.08 + flareOutRad * 0.48,
      flareOutRad * 0.7
    );
  }

  /**
   * 1-DOF X-axis lantern bail hinge physics:
   * - `lantern_pivot` pitches freely around its local X bail bar (`rotation.y = 0`, `rotation.z` clamped to +-0.05 rad)
   *   so the rigid bronze bail bar NEVER cuts sideways through the closed fingers!
   * - Lateral centrifugal roll is borne naturally by wrist pronation/supination on `hand_r.rotation.z`.
   */
  private applyWristAndLanternSwing(
    parentPitchTotal: number,
    wristRollRad: number,
    lanternSwingPitchRad: number,
    microBailRollRad: number,
    tasselPitchRad: number,
    tasselRollRad: number
  ): void {
    const b = this.bones;
    b.hand_r.rotation.set(0.05, 0, wristRollRad);
    const rawLanternPitch = -parentPitchTotal * 0.55 + lanternSwingPitchRad;
    b.lantern_pivot.rotation.set(
      Math.min(rawLanternPitch, parentPitchTotal < -0.15 ? 0.08 : 0.85),
      0,
      THREE.MathUtils.clamp(microBailRollRad, -0.05, 0.05)
    );
    b.lantern_tassel.rotation.set(tasselPitchRad, 0, tasselRollRad);
  }

  /**
   * Shared windward idle baseline pose (20.6 deg graceful forward lean matching Wind-Lantern cliff arena concept)
   * evaluated at phase = 0 so `recover(u=1)` and `idle(u=0)` align seamlessly.
   */
  private applyIdlePoseAtPhase(phase: number, useVerticalArc: boolean): void {
    const cfg = this.spec.clips.idle;
    const baseLean = this.spec.proportions.baseForwardLeanRad;
    const b = this.bones;
    const rest = this.restBonePositions;

    const hoverY = useVerticalArc ? Math.sin(phase) * cfg.hoverAmpY : 0;
    b.body_hover.position.y = rest.body_hover.y + hoverY;

    const p0 = baseLean * 0.56;
    const p1 = baseLean * 0.44 + Math.sin(phase) * cfg.breathPitchRad;
    b.body_hover.rotation.x = p0;
    b.spine_chest.rotation.x = p1;
    // Counter-pitch neck so hood brim and glowing gold eyes gaze levelly forward
    b.neck_head.rotation.set(-(p0 + p1) * 0.72 + Math.sin(phase) * 0.025, Math.sin(phase) * 0.03, 0);

    // Right arm extends forward-downward holding the Sea Patrol Lantern out front
    const rArmPitch = -(p0 + p1) * 0.62 + Math.sin(phase) * 0.04;
    const fArmPitch = -0.08;
    b.shoulder_r.rotation.set(rArmPitch, -0.06, 0.04);
    b.forearm_r.rotation.set(fArmPitch, -0.04, 0);

    // Left arm tucked naturally back alongside the left flank cloak (never stiff zombie-outstretched)
    b.shoulder_l.rotation.set(0.06 + Math.sin(phase) * 0.045, 0.08, -0.08 + Math.sin(phase) * 0.03);
    b.forearm_l.rotation.set(-0.08 + Math.sin(phase) * 0.035, 0.1, -0.04);
    b.hand_l.rotation.set(0.04, 0, -0.06 + Math.sin(phase) * 0.05);

    this.applyWristAndLanternSwing(
      p0 + p1 + rArmPitch + fArmPitch + 0.05,
      Math.sin(phase) * 0.045,
      Math.sin(phase) * cfg.lanternSwayRad,
      Math.sin(phase) * 0.03,
      Math.sin(phase) * cfg.tasselSwayRad,
      Math.sin(phase) * (cfg.tasselSwayRad * 0.75)
    );

    b.weak_core.rotation.z = phase;
    this.applyWindWaveToMantle(phase, cfg.ribbonWaveRad, cfg.hairWaveRad, -0.06, 0.05);
  }

  public sampleClip(clip: SeaLanternClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const sign = options?.turnSign ?? this.turnSign;
    const useVerticalArc = options?.applyVerticalArc ?? this.applyVerticalArc;
    const baseLean = this.spec.proportions.baseForwardLeanRad;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        this.applyIdlePoseAtPhase(phase, useVerticalArc);
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const phase =
          ((((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec) *
          Math.PI *
          2;
        const bobY = useVerticalArc ? Math.sin(phase) * cfg.cruiseBobY : 0;

        const p0 = (baseLean + cfg.forwardPitchRad) * 0.56;
        const p1 = (baseLean + cfg.forwardPitchRad) * 0.44 + Math.sin(phase) * 0.038;

        b.body_hover.position.y = rest.body_hover.y + bobY;
        b.body_hover.rotation.x = p0;
        b.spine_chest.rotation.x = p1;
        b.neck_head.rotation.x = -(p0 + p1) * 0.76 + Math.sin(phase - 0.3) * 0.03;

        const rArmPitch = -(p0 + p1) * 0.58 + cfg.armLeadPitchRad + Math.sin(phase - 0.4) * 0.05;
        const fArmPitch = -0.1;
        b.shoulder_r.rotation.set(rArmPitch, -0.1, 0.05);
        b.forearm_r.rotation.set(fArmPitch, -0.06, 0);

        b.shoulder_l.rotation.set(0.24 + Math.sin(phase + Math.PI) * 0.06, 0.14, -0.12);
        b.forearm_l.rotation.set(0.14, 0.12, -0.06);
        b.hand_l.rotation.set(0.1, 0, -0.08);

        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch + fArmPitch + 0.05,
          Math.cos(phase) * 0.06,
          cfg.lanternTrailRad + Math.sin(phase - 0.8) * 0.08,
          Math.cos(phase) * 0.035,
          0.24 + Math.sin(phase - 1.25) * 0.15,
          Math.cos(phase - 0.6) * 0.09
        );

        this.applyWindWaveToMantle(
          phase * 2,
          cfg.ribbonFlutterRad,
          cfg.ribbonFlutterRad * 0.85,
          cfg.ribbonStreamBackRad * 0.45,
          0.08
        );
        b.hair_stream_c.rotation.x += cfg.hairStreamBackRad * 0.4;
        b.hair_stream_l.rotation.x += cfg.hairStreamBackRad * 0.35;
        b.hair_stream_r.rotation.x += cfg.hairStreamBackRad * 0.35;
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const whip = Math.sin(Math.pow(u, 0.9) * Math.PI);

        const p0 = baseLean * 0.56;
        const p1 = baseLean * 0.44;
        b.body_hover.position.y = rest.body_hover.y + (useVerticalArc ? arc * cfg.liftArcY : 0);
        b.body_hover.rotation.set(p0, 0, -sign * arc * cfg.bankRollRad);
        b.spine_chest.rotation.set(p1, sign * arc * cfg.torsoTwistYawRad, 0);
        b.neck_head.rotation.set(
          -(p0 + p1) * 0.72,
          sign * Math.sin(Math.min(1, u * 1.2) * Math.PI) * (cfg.torsoTwistYawRad * 0.72),
          0
        );

        const rArmPitch = -(p0 + p1) * 0.62 - 0.08 * arc;
        b.shoulder_r.rotation.set(rArmPitch, -0.06 + sign * 0.16 * arc, 0.08 * arc);
        b.forearm_r.rotation.set(-0.08, -0.04, -sign * whip * 0.14);

        b.shoulder_l.rotation.set(0.14 * arc + 0.06, 0.08 + sign * 0.18 * arc, -0.18 * arc - 0.08);
        b.forearm_l.rotation.set(-0.06, 0.12, -0.08 * arc);
        b.hand_l.rotation.z = -0.12 * arc;

        // Lateral centrifugal swing carried cleanly by wrist roll (`hand_r.rotation.z`), keeping bail bar 0-clip!
        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch - 0.03,
          -sign * whip * cfg.wristCentrifugalRollRad,
          0.12 * arc,
          -sign * whip * 0.045,
          0.15 * arc,
          -sign * whip * cfg.tasselWhipRollRad
        );

        this.applyWindWaveToMantle(
          u * Math.PI * 2,
          0.1 * arc,
          0.09 * arc,
          -0.04 + 0.12 * arc,
          0.06 + 0.12 * arc,
          -sign * arc * cfg.ribbonDragYawRad
        );
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.4);
        // Tremor damps cleanly to 0 at u=0 and u=1 so charge(u=1) === attack(u=0) with zero seam jump!
        const tremorEnv = Math.sin(u * Math.PI);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * tremorEnv;

        const p0 = baseLean * 0.56 + cfg.windupPitchRad * 0.4 * ease;
        const p1 = baseLean * 0.44 + cfg.windupPitchRad * 0.6 * ease;

        b.body_hover.position.set(
          tremor,
          rest.body_hover.y + (useVerticalArc ? cfg.crouchDropY * ease : 0),
          rest.body_hover.z
        );
        b.body_hover.rotation.set(p0, cfg.windupYawRad * 0.45 * ease, 0);
        b.spine_chest.rotation.set(p1, cfg.windupYawRad * 0.55 * ease, -0.06 * ease);
        b.neck_head.rotation.set(-(p0 + p1) * 0.72 + 0.06 * ease, -cfg.windupYawRad * 0.82 * ease, 0.04 * ease);

        const rArmPitch = THREE.MathUtils.lerp(-(baseLean * 0.62), cfg.rightArmLiftPitchRad, ease);
        const rArmYaw = THREE.MathUtils.lerp(-0.06, cfg.rightArmPullYawRad, ease);
        const fArmPitch = THREE.MathUtils.lerp(-0.08, -0.14, ease);
        b.shoulder_r.rotation.set(rArmPitch, rArmYaw, 0.04 + 0.18 * ease);
        b.forearm_r.rotation.set(fArmPitch, -0.04 - 0.1 * ease, 0.08 * ease);

        b.shoulder_l.rotation.set(0.06 - 0.34 * ease, 0.08 - cfg.leftArmBackRad * ease, -0.08 - 0.24 * ease);
        b.forearm_l.rotation.set(-0.08 - 0.22 * ease, 0.1 + 0.16 * ease, -0.04);
        b.hand_l.rotation.set(0.04 - 0.2 * ease, 0, -0.06 - 0.12 * ease);

        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch + fArmPitch + 0.05,
          cfg.wristLagRollRad * ease + tremor * 2.5,
          -0.14 * ease,
          0.04 * ease,
          0.12 * ease,
          0.36 * ease + tremor * 4.0
        );

        this.applyWindWaveToMantle(
          u * Math.PI * 2,
          0.06 * tremorEnv,
          0.05 * tremorEnv,
          -0.06 + 0.2 * ease,
          0.05 + cfg.ribbonFlareRad * ease,
          0.22 * ease
        );
        break;
      }

      case 'attack': {
        const ch = this.spec.clips.charge;
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        // Smooth C0-continuous interpolation starting from EXACT charge(u=1) pose at u=0!
        let slashT = 0;
        let settleT = 0;
        if (u <= cfg.slashApexEnd) {
          const k = u / cfg.slashApexEnd;
          slashT = 1 - Math.pow(1 - k, 2.6);
        } else {
          slashT = 1;
          const k = (u - cfg.slashApexEnd) / (1 - cfg.slashApexEnd);
          settleT = k * k * (3 - 2 * k);
        }
        const whipPeak = Math.sin(Math.min(1, u / cfg.slashApexEnd) * Math.PI);

        const startDropY = ch.crouchDropY;
        const apexLiftY = 0.055;
        const curY = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(startDropY, apexLiftY, slashT),
          0,
          settleT
        );
        b.body_hover.position.y = rest.body_hover.y + (useVerticalArc ? curY : 0);

        const startP0 = baseLean * 0.56 + ch.windupPitchRad * 0.4;
        const apexP0 = (baseLean + cfg.lungePitchRad) * 0.56;
        const p0 = THREE.MathUtils.lerp(THREE.MathUtils.lerp(startP0, apexP0, slashT), baseLean * 0.56, settleT);

        const startP1 = baseLean * 0.44 + ch.windupPitchRad * 0.6;
        const apexP1 = (baseLean + cfg.lungePitchRad) * 0.44;
        const p1 = THREE.MathUtils.lerp(THREE.MathUtils.lerp(startP1, apexP1, slashT), baseLean * 0.44, settleT);

        const yaw0 = THREE.MathUtils.lerp(THREE.MathUtils.lerp(ch.windupYawRad * 0.45, cfg.slashYawRad * 0.42, slashT), 0, settleT);
        const yaw1 = THREE.MathUtils.lerp(THREE.MathUtils.lerp(ch.windupYawRad * 0.55, cfg.slashYawRad * 0.58, slashT), 0, settleT);
        const roll1 = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.06, 0.1, slashT), 0, settleT);

        b.body_hover.rotation.set(p0, yaw0, 0);
        b.spine_chest.rotation.set(p1, yaw1, roll1);
        b.neck_head.rotation.set(
          -(p0 + p1) * 0.72 + THREE.MathUtils.lerp(0.06, -0.06, slashT) * (1 - settleT),
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(-ch.windupYawRad * 0.82, -cfg.slashYawRad * 0.6, slashT), 0, settleT),
          0.04 * (1 - slashT)
        );

        const rArmPitch = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(ch.rightArmLiftPitchRad, cfg.rightArmSlashPitchRad - baseLean * 0.4, slashT),
          -(baseLean * 0.62),
          settleT
        );
        const rArmYaw = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(ch.rightArmPullYawRad, cfg.rightArmSlashYawRad, slashT),
          -0.06,
          settleT
        );
        const rArmRoll = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.22, -0.08, slashT), 0.04, settleT);
        const fArmPitch = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.14, -0.06, slashT), -0.08, settleT);
        b.shoulder_r.rotation.set(rArmPitch, rArmYaw, rArmRoll);
        b.forearm_r.rotation.set(
          fArmPitch,
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.14, 0.14, slashT), -0.04, settleT),
          0.08 * (1 - slashT)
        );

        b.shoulder_l.rotation.set(
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.28, 0.34, slashT), 0.06, settleT),
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.08 - ch.leftArmBackRad, cfg.leftSleeveCounterRad, slashT), 0.08, settleT),
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.32, -0.38, slashT), -0.08, settleT)
        );
        b.forearm_l.rotation.set(
          THREE.MathUtils.lerp(-0.3, -0.08, settleT),
          THREE.MathUtils.lerp(0.26, 0.1, settleT),
          -0.04
        );
        b.hand_l.rotation.set(
          THREE.MathUtils.lerp(-0.16, 0.04, settleT),
          0,
          THREE.MathUtils.lerp(-0.18, -0.06, settleT)
        );

        const wristRoll = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(ch.wristLagRollRad, -0.34, slashT),
          0,
          settleT
        );
        const lanternPitch = THREE.MathUtils.lerp(
          -0.14 * (1 - slashT) + cfg.lanternWhipPitchRad * whipPeak,
          0,
          settleT
        );
        const tasselPitch = THREE.MathUtils.lerp(0.12 * (1 - slashT) - 0.52 * whipPeak, 0, settleT);
        const tasselRoll = THREE.MathUtils.lerp(0.36 * (1 - slashT) - 0.58 * whipPeak, 0, settleT);

        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch + fArmPitch + 0.05,
          wristRoll,
          lanternPitch,
          THREE.MathUtils.lerp(0.04, -0.04, slashT) * (1 - settleT),
          tasselPitch,
          tasselRoll
        );

        const liftBias = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.14, 0.24, slashT),
          -0.06,
          settleT
        );
        const flareBias = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.05 + ch.ribbonFlareRad, cfg.ribbonWhipRad, slashT),
          0.05,
          settleT
        );
        const ribbonYaw = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.22, -0.34, slashT),
          0,
          settleT
        );
        this.applyWindWaveToMantle(
          u * Math.PI * 2,
          0.12 * whipPeak,
          0.1 * whipPeak,
          liftBias,
          flareBias,
          ribbonYaw
        );
        break;
      }

      case 'chargeSurge': {
        const cfg = this.spec.clips.chargeSurge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.25);
        // Smooth tremor envelope vanishing at u=0 and u=1 so chargeSurge(u=1) === attackSurge(u=0)!
        const tremorEnv = Math.sin(u * Math.PI);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * tremorEnv;

        const p0 = THREE.MathUtils.lerp(baseLean * 0.56, 0.06, ease);
        const p1 = THREE.MathUtils.lerp(baseLean * 0.44, cfg.backArchPitchRad, ease);

        b.body_hover.position.set(
          tremor,
          rest.body_hover.y + (useVerticalArc ? cfg.ascendLiftY * ease : 0),
          rest.body_hover.z
        );
        b.body_hover.rotation.x = p0;
        b.spine_chest.rotation.x = p1;
        b.neck_head.rotation.x = THREE.MathUtils.lerp(-(baseLean * 0.72), 0.2, ease);

        // Right arm lifts the Sea Patrol Lantern cleanly out front-high; left sleeve frames it from the left with ~26cm safe clearance!
        const rArmPitch = THREE.MathUtils.lerp(-(baseLean * 0.62), cfg.armsRaisePitchRad, ease);
        const fArmPitch = THREE.MathUtils.lerp(-0.08, -0.14, ease);
        b.shoulder_r.rotation.set(
          rArmPitch,
          THREE.MathUtils.lerp(-0.06, cfg.rightArmConvergeYawRad, ease),
          THREE.MathUtils.lerp(0.04, -0.06, ease)
        );
        b.forearm_r.rotation.set(fArmPitch, -0.04 - 0.08 * ease, 0);

        b.shoulder_l.rotation.set(
          THREE.MathUtils.lerp(0.06, -0.82, ease),
          THREE.MathUtils.lerp(0.08, cfg.leftArmFrameYawRad, ease),
          THREE.MathUtils.lerp(-0.08, 0.08, ease)
        );
        b.forearm_l.rotation.set(
          THREE.MathUtils.lerp(-0.08, -0.36, ease),
          THREE.MathUtils.lerp(0.1, 0.18, ease),
          -0.04
        );
        b.hand_l.rotation.set(
          THREE.MathUtils.lerp(0.04, -0.35, ease),
          -0.25 * ease,
          THREE.MathUtils.lerp(-0.06, 0.1, ease)
        );

        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch + fArmPitch + 0.05,
          tremor * 3.0,
          cfg.lanternSteadyPitchRad * ease + tremor * 2.0,
          tremor * 1.5,
          Math.sin(u * Math.PI * 4) * 0.16 * tremorEnv,
          Math.sin(u * Math.PI * 3) * 0.14 * tremorEnv
        );

        this.applyWindWaveToMantle(
          u * Math.PI * 2,
          0.07 * tremorEnv,
          0.06 * tremorEnv,
          THREE.MathUtils.lerp(-0.06, 0.24, ease),
          THREE.MathUtils.lerp(0.05, cfg.ribbonBillowRad, ease),
          0
        );
        break;
      }

      case 'attackSurge': {
        const cs = this.spec.clips.chargeSurge;
        const cfg = this.spec.clips.attackSurge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        // Starts at EXACT chargeSurge(u=1) pose at u=0, plunges into storm slam at slamImpactAt, then settles!
        let slamT = 0;
        let settleT = 0;
        if (u <= cfg.slamImpactAt) {
          const k = u / cfg.slamImpactAt;
          slamT = k * k * (3 - 2 * k);
        } else {
          slamT = 1;
          const k = (u - cfg.slamImpactAt) / (1 - cfg.slamImpactAt);
          settleT = k * k * (3 - 2 * k);
        }
        const shockWave = Math.sin(Math.min(1, u / (cfg.slamImpactAt * 1.35)) * Math.PI);

        const curLiftY = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(cs.ascendLiftY, cfg.slamDropY, slamT),
          0,
          settleT
        );
        b.body_hover.position.y = rest.body_hover.y + (useVerticalArc ? curLiftY : 0);

        const slamP0 = (baseLean + cfg.slamForwardPitchRad) * 0.56;
        const slamP1 = (baseLean + cfg.slamForwardPitchRad) * 0.44;
        const p0 = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.06, slamP0, slamT), baseLean * 0.56, settleT);
        const p1 = THREE.MathUtils.lerp(THREE.MathUtils.lerp(cs.backArchPitchRad, slamP1, slamT), baseLean * 0.44, settleT);

        b.body_hover.rotation.x = p0;
        b.spine_chest.rotation.x = p1;
        b.neck_head.rotation.x = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.2, -(slamP0 + slamP1) * 0.78, slamT),
          -(baseLean * 0.72),
          settleT
        );

        const rArmPitch = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(cs.armsRaisePitchRad, cfg.rightArmSlamPitchRad - (slamP0 + slamP1) * 0.5, slamT),
          -(baseLean * 0.62),
          settleT
        );
        const fArmPitch = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.14, 0.04, slamT), -0.08, settleT);
        b.shoulder_r.rotation.set(
          rArmPitch,
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(cs.rightArmConvergeYawRad, 0.08, slamT), -0.06, settleT),
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.06, 0.12, slamT), 0.04, settleT)
        );
        b.forearm_r.rotation.set(
          fArmPitch,
          THREE.MathUtils.lerp(-0.12, -0.04, settleT),
          0
        );

        b.shoulder_l.rotation.set(
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.82, 0.28, slamT), 0.06, settleT),
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(cs.leftArmFrameYawRad, cfg.leftArmBlastYawRad, slamT), 0.08, settleT),
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.08, -0.44, slamT), -0.08, settleT)
        );
        b.forearm_l.rotation.set(
          THREE.MathUtils.lerp(-0.36, -0.08, settleT),
          THREE.MathUtils.lerp(0.18, 0.1, settleT),
          -0.04
        );
        b.hand_l.rotation.set(
          THREE.MathUtils.lerp(-0.35, 0.04, settleT),
          THREE.MathUtils.lerp(-0.25, 0, settleT),
          THREE.MathUtils.lerp(0.1, -0.06, settleT)
        );

        const lanternPitch = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(cs.lanternSteadyPitchRad, cfg.lanternShockPitchRad, slamT),
          0,
          settleT
        );
        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch + fArmPitch + 0.05,
          0.12 * shockWave,
          lanternPitch,
          0.03 * shockWave,
          -0.48 * shockWave,
          0.18 * shockWave
        );

        this.applyWindWaveToMantle(
          u * Math.PI * 2,
          0.12 * shockWave,
          0.1 * shockWave,
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.24, 0.36, slamT), -0.06, settleT),
          THREE.MathUtils.lerp(THREE.MathUtils.lerp(cs.ribbonBillowRad, cfg.ribbonRadialBurstRad, slamT), 0.05, settleT),
          0
        );
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.68) * Math.PI);

        const p0 = baseLean * 0.56 + cfg.recoilPitchRad * 0.45 * impulse;
        const p1 = baseLean * 0.44 + cfg.recoilPitchRad * 0.55 * impulse;

        b.body_hover.position.y =
          rest.body_hover.y + (useVerticalArc ? cfg.recoilLiftY * impulse : 0);
        b.body_hover.rotation.set(
          p0,
          cfg.recoilYawRad * 0.4 * sign * impulse,
          cfg.recoilRollRad * sign * impulse
        );
        b.spine_chest.rotation.set(
          p1,
          cfg.recoilYawRad * 0.6 * sign * impulse,
          0
        );
        b.neck_head.rotation.set(
          -(p0 + p1) * 0.72 - 0.16 * impulse,
          0.14 * sign * impulse,
          0.08 * sign * impulse
        );

        const rArmPitch = -(baseLean * 0.62) - 0.24 * impulse;
        const fArmPitch = -0.08 - 0.06 * impulse;
        b.shoulder_r.rotation.set(rArmPitch, -0.06 - 0.22 * impulse, 0.04 + 0.26 * impulse);
        b.forearm_r.rotation.set(fArmPitch, -0.04, 0);

        b.shoulder_l.rotation.set(0.06 - 0.38 * impulse, 0.08 + 0.28 * impulse, -0.08 - 0.36 * impulse);
        b.forearm_l.rotation.set(-0.08 - 0.16 * impulse, 0.1, -0.04);
        b.hand_l.rotation.set(0.04, 0, -0.06 - 0.18 * impulse);

        const osc = Math.cos(u * Math.PI * 3.0) * impulse;
        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch + fArmPitch + 0.05,
          cfg.wristJoltRollRad * sign * impulse,
          cfg.lanternJoltPitchRad * osc,
          0.045 * sign * impulse,
          cfg.tasselSnapRad * osc,
          cfg.tasselSnapRad * 0.75 * sign * impulse
        );

        this.applyWindWaveToMantle(
          u * Math.PI * 3,
          0.16 * impulse,
          0.14 * impulse,
          -0.06 + 0.26 * impulse,
          0.05 + cfg.ribbonScatterRad * impulse,
          -0.2 * sign * impulse
        );
        break;
      }

      case 'guardBreak': {
        const cfg = this.spec.clips.guardBreak;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const openEase = u < 0.28 ? 1 - Math.pow(1 - u / 0.28, 3.0) : 1.0;
        // Breathing pant returns cleanly to 0 at u=1 so guardBreak(u=1) === recover(u=0)!
        const pant =
          u >= 0.28 ? Math.sin(((u - 0.28) / 0.72) * Math.PI * 2) * 0.032 : 0;

        const p0 = THREE.MathUtils.lerp(baseLean * 0.56, 0.14, openEase);
        const p1 = THREE.MathUtils.lerp(baseLean * 0.44, -0.04 + pant * 0.5, openEase);

        b.body_hover.position.y =
          rest.body_hover.y + (useVerticalArc ? cfg.slumpDropY * openEase + pant * 0.3 : 0);
        b.body_hover.rotation.x = p0;
        b.spine_chest.rotation.x = p1;
        b.neck_head.rotation.set(
          THREE.MathUtils.lerp(-(baseLean * 0.72), cfg.headDroopPitchRad, openEase),
          -0.1 * openEase,
          0.06 * openEase
        );

        // Right arm drops & swings outward-right, clearing both chest_gate_r and weak_core completely!
        const rArmPitch = THREE.MathUtils.lerp(-(baseLean * 0.62), cfg.armExhaustDropRad, openEase);
        const fArmPitch = THREE.MathUtils.lerp(-0.08, 0.08, openEase);
        b.shoulder_r.rotation.set(
          rArmPitch,
          THREE.MathUtils.lerp(-0.06, cfg.armOutwardClearYawRad, openEase),
          THREE.MathUtils.lerp(0.04, 0.42, openEase)
        );
        b.forearm_r.rotation.set(fArmPitch, -0.04 - 0.04 * openEase, 0);

        b.shoulder_l.rotation.set(
          0.06 + 0.18 * openEase,
          0.08 + 0.16 * openEase,
          -0.08 - 0.24 * openEase
        );
        b.forearm_l.rotation.set(-0.08 + 0.14 * openEase, 0.1, -0.04);
        b.hand_l.rotation.set(0.04, 0, -0.06 - 0.1 * openEase);

        // Controlled ~79 deg outward shrine-door swing: exposes 100% of weak_core with 0 arm collision!
        const gateOvershoot = u < 0.4 ? Math.sin((u / 0.4) * Math.PI) * 0.06 : pant * 0.4;
        const gateAngle = (cfg.gateOpenYawRad + gateOvershoot) * openEase;
        b.chest_gate_l.rotation.y = -gateAngle;
        b.chest_gate_r.rotation.y = gateAngle;

        const coreScale = THREE.MathUtils.lerp(1.0, cfg.weakCoreScale, openEase) + pant * 1.2;
        b.weak_core.position.z = rest.weak_core.z + cfg.weakCoreProtrudeZ * openEase;
        b.weak_core.scale.setScalar(coreScale);
        b.weak_core.rotation.z = u * Math.PI * 2;

        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch + fArmPitch + 0.05,
          0.12 * openEase + pant,
          pant * 1.1,
          0.025 * openEase,
          pant * 2.0,
          0.08 * openEase
        );

        const gbWaveEnv = Math.sin(u * Math.PI);
        // Natural backward-downward drape & gentle asymmetric fan (no peacock spike wheel!)
        this.applyWindWaveToMantle(
          u * Math.PI * 2,
          0.055 * gbWaveEnv,
          0.048 * gbWaveEnv,
          THREE.MathUtils.lerp(-0.06, -0.02, openEase),
          THREE.MathUtils.lerp(0.05, cfg.ribbonFanBackRad, openEase),
          0.05 * openEase
        );
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const gb = this.spec.clips.guardBreak;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        const closeT = THREE.MathUtils.clamp(u / cfg.gateCloseEnd, 0, 1);
        const closeEase = closeT * closeT * (3 - 2 * closeT);
        const riseEase = u * u * (3 - 2 * u);
        const remain = 1 - riseEase;

        // Damped spring starts at 0 at u=0 and decays to 0 at u=1 so guardBreak(u=1)->recover->idle(u=0) is 100% seamless!
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.sin(cfg.dampingHz * Math.PI * 2 * timeSec) *
          cfg.initialBounceAmp *
          (1 - u);

        const p0 = THREE.MathUtils.lerp(0.14, baseLean * 0.56, riseEase);
        const p1 = THREE.MathUtils.lerp(-0.04, baseLean * 0.44, riseEase) + spring * 0.55;

        b.body_hover.position.y =
          rest.body_hover.y + (useVerticalArc ? gb.slumpDropY * remain + spring * 0.28 : 0);
        b.body_hover.rotation.x = p0;
        b.spine_chest.rotation.x = p1;
        b.neck_head.rotation.set(
          THREE.MathUtils.lerp(gb.headDroopPitchRad, -(baseLean * 0.72), riseEase) - spring * 0.4,
          -0.1 * remain,
          0.06 * remain
        );

        const gateRemain = Math.max(0, 1 - closeEase);
        b.chest_gate_l.rotation.y = -gb.gateOpenYawRad * gateRemain;
        b.chest_gate_r.rotation.y = gb.gateOpenYawRad * gateRemain;

        b.weak_core.position.z = rest.weak_core.z + gb.weakCoreProtrudeZ * gateRemain;
        b.weak_core.scale.setScalar(THREE.MathUtils.lerp(1.0, gb.weakCoreScale, gateRemain));
        b.weak_core.rotation.z = (1 - riseEase) * Math.PI * 2;

        const rArmPitch =
          THREE.MathUtils.lerp(gb.armExhaustDropRad, -(baseLean * 0.62), riseEase) + spring * 0.4;
        const fArmPitch = THREE.MathUtils.lerp(0.08, -0.08, riseEase);
        b.shoulder_r.rotation.set(
          rArmPitch,
          THREE.MathUtils.lerp(gb.armOutwardClearYawRad, -0.06, riseEase),
          THREE.MathUtils.lerp(0.42, 0.04, riseEase)
        );
        b.forearm_r.rotation.set(fArmPitch, THREE.MathUtils.lerp(-0.08, -0.04, riseEase), 0);

        b.shoulder_l.rotation.set(
          0.06 + 0.18 * remain,
          0.08 + 0.16 * remain,
          -0.08 - 0.24 * remain - spring * 0.35
        );
        b.forearm_l.rotation.set(-0.08 + 0.14 * remain, 0.1, -0.04);
        b.hand_l.rotation.set(0.04, 0, -0.06 - 0.1 * remain);

        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch + fArmPitch + 0.05,
          0.12 * remain + spring * 0.7,
          spring * 0.9,
          0.025 * remain,
          spring * 1.4,
          0.08 * remain + spring * 1.1
        );

        this.applyWindWaveToMantle(
          u * Math.PI * 2,
          Math.abs(spring) * 0.6 + this.spec.clips.idle.ribbonWaveRad * riseEase,
          Math.abs(spring) * 0.5 + this.spec.clips.idle.hairWaveRad * riseEase,
          THREE.MathUtils.lerp(-0.02, -0.06, riseEase) + spring * 0.6,
          THREE.MathUtils.lerp(gb.ribbonFanBackRad, 0.05, riseEase),
          0.05 * remain
        );
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.5);

        // 100% orthogonal pure joint rotations (ZERO non-uniform bone scaling -> maxMatrixShearCos === 0!)
        // Spirit sinks low and bows forward while lantern lowers to rest tilted right on the ground (y ~ 0.035m).
        const p0 = baseLean * 0.56 + cfg.forwardCollapsePitchRad * 0.55 * ease;
        const p1 = baseLean * 0.44 + cfg.forwardCollapsePitchRad * 0.45 * ease;

        b.body_hover.position.y =
          rest.body_hover.y + (useVerticalArc ? cfg.collapseDropY * ease : 0);
        b.body_hover.rotation.x = p0;
        b.spine_chest.rotation.set(p1, 0.06 * sign * ease, 0.05 * sign * ease);
        b.neck_head.rotation.set(
          THREE.MathUtils.lerp(-(baseLean * 0.72), 0.22, ease),
          -0.14 * sign * ease,
          0.1 * sign * ease
        );

        b.chest_gate_l.rotation.y = -cfg.gateAjarYawRad * ease;
        b.chest_gate_r.rotation.y = cfg.gateAjarYawRad * ease;
        b.weak_core.scale.setScalar(THREE.MathUtils.lerp(1.0, cfg.weakCoreDimScale, ease));

        // Right arm lowers forward-downward & wrist pronates so the hexagonal bronze lantern rests tilted on the ground!
        const rArmPitch = THREE.MathUtils.lerp(-(baseLean * 0.62), 0.54, ease);
        const fArmPitch = THREE.MathUtils.lerp(-0.08, 0.34, ease);
        b.shoulder_r.rotation.set(
          rArmPitch,
          THREE.MathUtils.lerp(-0.06, -0.22, ease),
          THREE.MathUtils.lerp(0.04, 0.18, ease)
        );
        b.forearm_r.rotation.set(fArmPitch, -0.04 - 0.06 * ease, 0);

        // Wrist bears the lateral rest roll (`wristRestRollRad`) while bail hinge pitches smoothly onto ground
        this.applyWristAndLanternSwing(
          p0 + p1 + rArmPitch + fArmPitch + 0.05,
          cfg.wristRestRollRad * ease,
          cfg.lanternRestPitchRad * ease,
          0.04 * ease,
          1.02 * ease,
          -0.38 * ease
        );

        b.shoulder_l.rotation.set(0.06 - 0.22 * ease, 0.08 + 0.18 * ease, -0.08 - 0.34 * ease);
        b.forearm_l.rotation.set(-0.08 - 0.16 * ease, 0.1 + 0.08 * ease, -0.04);
        b.hand_l.rotation.set(0.04 + 0.18 * ease, 0, -0.06 - 0.12 * ease);

        // Paper mantle strips lift relative to bowed torso so they fan & drape across ground (y >= 0.02m)
        this.applyWindWaveToMantle(
          u * Math.PI,
          0.025 * (1 - ease),
          0.02 * (1 - ease),
          THREE.MathUtils.lerp(-0.06, 0.42, ease),
          THREE.MathUtils.lerp(0.05, cfg.ribbonSpreadRad, ease),
          0
        );
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: SeaLanternSocketName, target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.sockets[socket].getWorldPosition(target);
  }

  public getBudgetStats(): RigBudgetStats {
    let triangles = 0;
    let bones = 0;
    let meshes = 0;
    const matSet = new Set<THREE.Material>();

    this.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        bones += 1;
      }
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

    return {
      triangles: Math.round(triangles),
      bones,
      materials: matSet.size,
      meshes
    };
  }

  public dispose(): void {
    this.skinnedMesh.geometry.dispose();
    this.skeleton.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
    this.lanternGlowMaterial.dispose();
  }
}

export function createSeaLanternRig(customSpec?: Partial<SeaLanternAssetSpec>): SeaLanternRig {
  return new SeaLanternRig(customSpec);
}
