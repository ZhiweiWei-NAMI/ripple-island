import * as THREE from 'three';
import assetSpecJson from './asset.json';
import {
  ANKLE_SOCKET_HEIGHT,
  COMPASS_YAW_RAD,
  type BellbeastAssetSpec,
  type BellbeastBoneName,
  type BellbeastClipName,
  type BellbeastSocketName,
  type CompassDirection8,
  type DeepPartial,
  type PlayClipOptions,
  type RigBudgetStats,
  type SurfaceFeedbackState,
  type SurfaceUniforms
} from './BellbeastTypes';
import {
  buildCoaxialUpperLegGeometry,
  buildCrownStarGeometry,
  buildGoldenCracksGeometry,
  buildHeadStoneGeometry,
  buildMergedEyesGeometry,
  buildRecessedUnderPlastronGeometry,
  buildStoneFootWithToePlatesGeometry,
  buildTailStoneGeometry,
  buildWatertightBellBodyGeometry,
  createPaperMaterial,
  getBoneWorldRestPos,
  mergeBoneParts,
  mergeDeepSpec
} from './BellbeastGeometry';

export {
  COMPASS_YAW_RAD,
  type BellbeastAssetSpec,
  type BellbeastBoneName,
  type BellbeastClipName,
  type BellbeastSocketName,
  type CompassDirection8,
  type DeepPartial,
  type PlayClipOptions,
  type RigBudgetStats,
  type SurfaceFeedbackState
};

const DEFAULT_SPEC = assetSpecJson as unknown as BellbeastAssetSpec;

export class BellbeastRig {
  public readonly spec: BellbeastAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<BellbeastBoneName, THREE.Bone>;
  public readonly sockets: Record<BellbeastSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<BellbeastBoneName, THREE.Vector3>;
  private readonly restFootRootPositions: Record<'fl' | 'fr' | 'bl' | 'br', THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private activeClip: BellbeastClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: DeepPartial<BellbeastAssetSpec>) {
    this.spec = mergeDeepSpec<BellbeastAssetSpec>(DEFAULT_SPEC, customSpec);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { flatShading: true, roughness: 0.90 });
    this.surfaceMaterial.name = 'bellbeast_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { flatShading: false, roughness: 0.94 });
    this.cutEdgeMaterial.name = 'bellbeast_paper_cut_edge';

    const boneMap = {} as Record<BellbeastBoneName, THREE.Bone>;
    const restMap = {} as Record<BellbeastBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as BellbeastBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as BellbeastBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    this.restFootRootPositions = {
      fl: getBoneWorldRestPos(this.spec, 'foot_fl'),
      fr: getBoneWorldRestPos(this.spec, 'foot_fr'),
      bl: getBoneWorldRestPos(this.spec, 'foot_bl'),
      br: getBoneWorldRestPos(this.spec, 'foot_br')
    };

    const socketMap = {} as Record<BellbeastSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as BellbeastSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    this.assemblePapercraftParts();
    this.sampleClip('idle', 0);
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    geom.deleteAttribute('uv');
    this.ownedGeometries.push(geom);
    return geom;
  }

  private assemblePapercraftParts(): void {
    const twoMats = [this.surfaceMaterial, this.cutEdgeMaterial];

    // 1. Unified watertight stone bell shell (10-sector dome + steep wall + continuous sawtooth skirt
    //    + 6.5mm warm-white cut edge + 5 seamless radial golden cracks + recessed rear under-plastron)
    //    merged into a single Mesh on `bell_shell` (0.00mm skirt tear, total rig meshes = 13 <= 13).
    const bellBodyGeom = buildWatertightBellBodyGeometry(this.spec);
    const goldenCracksGeom = buildGoldenCracksGeometry(this.spec);
    const plastronInShellGeom = buildRecessedUnderPlastronGeometry(this.spec);
    plastronInShellGeom.translate(
      -this.restBonePositions.bell_shell.x,
      -this.restBonePositions.bell_shell.y,
      -this.restBonePositions.bell_shell.z
    );

    const unifiedBellMesh = new THREE.Mesh(
      this.trackGeometry(mergeBoneParts([bellBodyGeom, goldenCracksGeom, plastronInShellGeom])),
      twoMats
    );
    unifiedBellMesh.name = 'part_bell_shell';
    unifiedBellMesh.castShadow = true;
    unifiedBellMesh.receiveShadow = true;
    this.bones.bell_shell.add(unifiedBellMesh);

    // 2. Dome-hugging 5-petal folded gold star crown cap on `crown_star` (single material, dark-gold bevels)
    const crownStarMesh = new THREE.Mesh(
      this.trackGeometry(buildCrownStarGeometry(this.spec)),
      this.surfaceMaterial
    );
    crownStarMesh.name = 'part_crown_star';
    crownStarMesh.castShadow = true;
    crownStarMesh.receiveShadow = true;
    this.bones.crown_star.add(crownStarMesh);

    // 3. Plump wide rounded dark purple-grey stone head (`#5A4555`) on `head_neck`
    const headMesh = new THREE.Mesh(this.trackGeometry(buildHeadStoneGeometry(this.spec)), this.surfaceMaterial);
    headMesh.name = 'part_head_stone';
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.bones.head_neck.add(headMesh);

    // 4. Single merged Mesh for the two curved-fit vertical warm cream-white oval eyes on `eyes_panel`
    const eyesMesh = new THREE.Mesh(this.trackGeometry(buildMergedEyesGeometry(this.spec)), twoMats);
    eyesMesh.name = 'part_front_eyes';
    this.bones.eyes_panel.add(eyesMesh);

    // 5. Compact faceted dark stone tail peeking out beneath lowered rear skirt on `tail_stone`
    const tailMesh = new THREE.Mesh(this.trackGeometry(buildTailStoneGeometry(this.spec)), this.surfaceMaterial);
    tailMesh.name = 'part_tail_stone';
    tailMesh.castShadow = true;
    tailMesh.receiveShadow = true;
    this.bones.tail_stone.add(tailMesh);

    // 6. Four coaxially lofted upper stone thigh pillars + four tall grounded elephantine stone feet
    const legConfigs: Array<{
      id: 'fl' | 'fr' | 'bl' | 'br';
      legBone: BellbeastBoneName;
      footBone: BellbeastBoneName;
      splayYawRad: number;
    }> = [
      { id: 'fl', legBone: 'leg_fl', footBone: 'foot_fl', splayYawRad: -0.34 },
      { id: 'fr', legBone: 'leg_fr', footBone: 'foot_fr', splayYawRad: 0.34 },
      { id: 'bl', legBone: 'leg_bl', footBone: 'foot_bl', splayYawRad: -0.86 },
      { id: 'br', legBone: 'leg_br', footBone: 'foot_br', splayYawRad: 0.86 }
    ];

    for (const cfg of legConfigs) {
      const upperLegGeom = this.trackGeometry(
        buildCoaxialUpperLegGeometry(this.spec, this.restBonePositions[cfg.footBone])
      );
      const legMesh = new THREE.Mesh(upperLegGeom, this.surfaceMaterial);
      legMesh.name = `part_leg_${cfg.id}`;
      legMesh.castShadow = true;
      legMesh.receiveShadow = true;
      this.bones[cfg.legBone].add(legMesh);

      const footGeom = this.trackGeometry(buildStoneFootWithToePlatesGeometry(this.spec, cfg.splayYawRad));
      const footMesh = new THREE.Mesh(footGeom, this.surfaceMaterial);
      footMesh.name = `part_foot_${cfg.id}`;
      footMesh.castShadow = true;
      footMesh.receiveShadow = true;
      this.bones[cfg.footBone].add(footMesh);
    }
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[BellbeastBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  /**
   * Solves exact coaxial 2-bone hip (`leg_*`) + ankle (`foot_*`) kinematics in `root_ground` space.
   * Because `buildCoaxialUpperLegGeometry` is lofted along the exact `restVec` from hip to ankle socket,
   * `setFromUnitVectors(restDir, curDir)` aligns the upper thigh centerline 100% through the ankle dome
   * with `0.00mm` horizontal dislocation across `charge`, `attack`, `hit`, `move`, and `defeat`.
   */
  private solveGroundedLimb(
    limbId: 'fl' | 'fr' | 'bl' | 'br',
    legBone: THREE.Bone,
    footBone: THREE.Bone,
    hipRestLocal: THREE.Vector3,
    targetFootRootPos: THREE.Vector3,
    footPitchRad = 0,
    footYawDeltaRad = 0,
    footRollRad = 0
  ): void {
    const body = this.bones.body_core;
    const qBody = new THREE.Quaternion().setFromEuler(body.rotation);
    const qBodyInv = qBody.clone().invert();

    const hipRoot = hipRestLocal.clone().applyQuaternion(qBody).add(body.position);

    const prop = this.spec.proportions;
    const tiltClearance =
      Math.abs(Math.sin(footPitchRad)) * prop.footBaseRadiusZ * 1.12 +
      Math.abs(Math.sin(footRollRad)) * prop.footBaseRadiusX * 1.12;
    const clampedFootRoot = targetFootRootPos.clone();
    clampedFootRoot.y = Math.max(tiltClearance, clampedFootRoot.y);

    const qFootRoot = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(footPitchRad, footYawDeltaRad, footRollRad, 'YXZ')
    );

    const ankleSocketLocal = new THREE.Vector3(0, ANKLE_SOCKET_HEIGHT, 0);
    const restHipRoot = hipRestLocal.clone().add(this.restBonePositions.body_core);
    const restVec = this.restFootRootPositions[limbId].clone().add(ankleSocketLocal).sub(restHipRoot);
    const restDir = restVec.lengthSq() > 1e-8 ? restVec.normalize() : new THREE.Vector3(0, -1, 0);

    const curAnkleRoot = ankleSocketLocal.clone().applyQuaternion(qFootRoot).add(clampedFootRoot);
    const curVec = curAnkleRoot.sub(hipRoot);
    const curDir = curVec.lengthSq() > 1e-8 ? curVec.normalize() : restDir.clone();

    const qLegRoot = new THREE.Quaternion().setFromUnitVectors(restDir, curDir);
    const qLegRootInv = qLegRoot.clone().invert();

    const qLegLocal = qBodyInv.clone().multiply(qLegRoot);
    legBone.position.copy(hipRestLocal);
    legBone.rotation.setFromQuaternion(qLegLocal);

    const localFootPos = clampedFootRoot.sub(hipRoot).applyQuaternion(qLegRootInv);
    const qFootLocal = qLegRootInv.multiply(qFootRoot);

    footBone.position.copy(localFootPos);
    footBone.rotation.setFromQuaternion(qFootLocal);
  }

  private solveAllFourLimbs(
    offsets: Partial<
      Record<
        'fl' | 'fr' | 'bl' | 'br',
        { dx?: number; dy?: number; dz?: number; pitch?: number; yaw?: number; roll?: number }
      >
    > = {}
  ): void {
    const entries: Array<{ id: 'fl' | 'fr' | 'bl' | 'br'; leg: BellbeastBoneName; foot: BellbeastBoneName }> = [
      { id: 'fl', leg: 'leg_fl', foot: 'foot_fl' },
      { id: 'fr', leg: 'leg_fr', foot: 'foot_fr' },
      { id: 'bl', leg: 'leg_bl', foot: 'foot_bl' },
      { id: 'br', leg: 'leg_br', foot: 'foot_br' }
    ];

    for (const item of entries) {
      const off = offsets[item.id];
      const base = this.restFootRootPositions[item.id];
      const target = new THREE.Vector3(
        base.x + (off?.dx ?? 0),
        Math.max(0, off?.dy ?? 0),
        base.z + (off?.dz ?? 0)
      );
      this.solveGroundedLimb(
        item.id,
        this.bones[item.leg],
        this.bones[item.foot],
        this.restBonePositions[item.leg],
        target,
        off?.pitch ?? 0,
        off?.yaw ?? 0,
        off?.roll ?? 0
      );
    }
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

  /**
   * Game-controlled visual shader hooks for attack telegraph rim (#FF8826) and hit flash (#FFFDF7).
   * Motion belongs to the asset; combat telegraph & damage timing belong to the game.
   */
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

  public getSurfaceFeedback(): Required<SurfaceFeedbackState> {
    return {
      telegraph: this.uniforms.uTelegraph.value,
      hitFlash: this.uniforms.uHitFlash.value
    };
  }

  public getActiveClip(): BellbeastClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: BellbeastClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: BellbeastClipName, options?: PlayClipOptions): void {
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
    this.sampleClip(this.activeClip, this.clipTimeSec, {
      turnSign: this.turnSign,
      applyVerticalArc: this.applyVerticalArc
    });
  }

  public sampleClip(clip: BellbeastClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const sign = options?.turnSign ?? this.turnSign;
    const useVerticalArc = options?.applyVerticalArc ?? this.applyVerticalArc;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const breath = Math.sin(phase);

        const lift = useVerticalArc ? breath * cfg.breathLiftY : 0;
        b.body_core.position.y = rest.body_core.y + lift;
        b.body_core.rotation.x = Math.sin(phase - 0.4) * 0.016;

        const s = breath * cfg.shellBreathScale;
        b.bell_shell.scale.set(1 - s * 0.32, 1 + s, 1 - s * 0.32);
        b.crown_star.position.y = rest.crown_star.y + Math.max(0, breath) * 0.002;

        const peek = (0.5 + 0.5 * Math.sin(phase - 0.3)) * cfg.headPeekZ;
        const lookYaw = Math.sin(phase) * cfg.headLookYawRad;
        b.head_neck.position.z = rest.head_neck.z + peek;
        b.head_neck.rotation.y = lookYaw;
        b.eyes_panel.rotation.z = -lookYaw * 0.16;

        b.tail_stone.rotation.y = Math.sin(phase - 0.8) * 0.10;

        this.solveAllFourLimbs();
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const twoPi = u * Math.PI * 2;

        const evalDiagonalStep = (phaseU: number) => {
          const p = ((phaseU % 1) + 1) % 1;
          if (p < 0.5) {
            const swingT = p / 0.5;
            const lift = useVerticalArc ? Math.sin(swingT * Math.PI) * cfg.stepHeight : 0;
            const dz = -Math.cos(swingT * Math.PI) * cfg.strideZ;
            const pitch = Math.sin(swingT * Math.PI) * 0.085;
            return { dy: lift, dz, pitch };
          }
          const stanceT = (p - 0.5) / 0.5;
          const dz = THREE.MathUtils.lerp(cfg.strideZ, -cfg.strideZ, stanceT);
          return { dy: 0, dz, pitch: 0 };
        };

        const stepA = evalDiagonalStep(u);
        const stepB = evalDiagonalStep(u + 0.5);

        const bob = useVerticalArc ? -Math.cos(twoPi * 2) * cfg.bodyBobY : 0;
        b.body_core.position.y = rest.body_core.y + bob;
        b.body_core.rotation.z = Math.sin(twoPi) * cfg.bodyRollRad;
        b.body_core.rotation.x = Math.sin(twoPi * 2) * cfg.bodyPitchRad;

        b.bell_shell.rotation.z = -Math.sin(twoPi - 0.35) * (cfg.bodyRollRad * 0.42);

        b.head_neck.position.z = rest.head_neck.z + Math.sin(twoPi * 2 + 0.4) * cfg.headBobZ;
        b.head_neck.rotation.y = -Math.sin(twoPi) * 0.06;
        b.tail_stone.rotation.y = Math.sin(twoPi) * 0.16;

        this.solveAllFourLimbs({
          fl: stepA,
          br: stepA,
          fr: stepB,
          bl: stepB
        });
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const env = Math.sin(u * Math.PI);

        const liftA = u < 0.5 ? Math.sin((u / 0.5) * Math.PI) * cfg.stepHeight : 0;
        const liftB = u >= 0.5 ? Math.sin(((u - 0.5) / 0.5) * Math.PI) * cfg.stepHeight : 0;

        b.body_core.position.y = rest.body_core.y + (useVerticalArc ? Math.sin(u * Math.PI * 2) * 0.008 : 0);
        b.body_core.rotation.z = -sign * env * cfg.bankRollRad;
        b.body_core.rotation.y = sign * env * 0.12;

        b.bell_shell.rotation.y = -sign * env * cfg.shellLagYawRad;
        b.head_neck.rotation.y = sign * env * cfg.headLeadYawRad;
        b.tail_stone.rotation.y = -sign * env * 0.18;

        const yawStepA = sign * (u < 0.5 ? Math.sin((u / 0.5) * Math.PI) * 0.14 : 0);
        const yawStepB = sign * (u >= 0.5 ? Math.sin(((u - 0.5) / 0.5) * Math.PI) * 0.14 : 0);

        this.solveAllFourLimbs({
          fl: { dy: useVerticalArc ? liftA : 0, yaw: yawStepA },
          br: { dy: useVerticalArc ? liftA : 0, yaw: yawStepA },
          fr: { dy: useVerticalArc ? liftB : 0, yaw: yawStepB },
          bl: { dy: useVerticalArc ? liftB : 0, yaw: yawStepB }
        });
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.35);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * Math.pow(u, 0.75);

        b.body_core.position.set(
          tremor * 0.65,
          rest.body_core.y + (useVerticalArc ? cfg.bodyLiftY * ease : 0),
          -0.010 * ease
        );
        b.body_core.rotation.x = cfg.shellTiltBackRad * 0.48 * ease;

        b.bell_shell.position.set(tremor, rest.bell_shell.y + cfg.shellRaiseY * ease, 0);
        b.bell_shell.rotation.x = cfg.shellTiltBackRad * 0.52 * ease;
        b.bell_shell.rotation.z = tremor * 2.8;

        b.crown_star.position.y = rest.crown_star.y + 0.004 * ease + Math.abs(tremor) * 0.5;

        b.head_neck.position.z = rest.head_neck.z + cfg.headHalfTuckZ * ease;
        b.head_neck.position.y = rest.head_neck.y + 0.010 * ease;
        b.head_neck.rotation.x = 0.06 * ease;
        b.tail_stone.position.z = rest.tail_stone.z + 0.032 * ease;

        const sx = cfg.footBraceSplayX * ease;
        const sz = cfg.footBraceSplayZ * ease;
        this.solveAllFourLimbs({
          fl: { dx: -sx, dz: sz },
          fr: { dx: sx, dz: sz },
          bl: { dx: -sx, dz: -sz },
          br: { dx: sx, dz: -sz }
        });
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        let bodyDeltaY = 0;
        let shellDeltaY = 0;
        let shellPitch = 0;
        let squashWeight = 0;
        let headTuckWeight = 0;
        let braceWeight = 0;
        let ringWave = 0;

        if (u < cfg.slamImpactPhase) {
          const dropT = Math.pow(u / cfg.slamImpactPhase, 2.2);
          bodyDeltaY = THREE.MathUtils.lerp(cfg.windupBodyLiftY, cfg.slamBodyDropY, dropT);
          shellDeltaY = THREE.MathUtils.lerp(cfg.windupShellRaiseY, cfg.slamShellDropY, dropT);
          shellPitch = THREE.MathUtils.lerp(-0.12, 0.03, dropT);
          squashWeight = Math.pow(dropT, 3.0);
          headTuckWeight = THREE.MathUtils.lerp(0.65, 1.0, dropT);
          braceWeight = 1.0;
        } else if (u < cfg.recoveryHoldEnd) {
          const holdT = (u - cfg.slamImpactPhase) / (cfg.recoveryHoldEnd - cfg.slamImpactPhase);
          const ringElapsed = timeSec - cfg.slamImpactPhase * cfg.durationSec;
          ringWave =
            Math.exp(-8.5 * ringElapsed) *
            Math.sin(ringElapsed * cfg.ringHz * Math.PI * 2) *
            cfg.ringAmpRad;

          const settleEase = 1 - 0.18 * holdT;
          bodyDeltaY = cfg.slamBodyDropY * settleEase;
          shellDeltaY = cfg.slamShellDropY * settleEase + Math.abs(ringWave) * 0.08;
          shellPitch = ringWave * 0.42;
          squashWeight = Math.exp(-3.4 * holdT);
          headTuckWeight = 1.0 - 0.15 * holdT;
          braceWeight = 1.0 - 0.12 * holdT;
        } else {
          const recT = (u - cfg.recoveryHoldEnd) / (1 - cfg.recoveryHoldEnd);
          const smooth = recT * recT * (3 - 2 * recT);
          bodyDeltaY = THREE.MathUtils.lerp(cfg.slamBodyDropY * 0.82, 0, smooth);
          shellDeltaY = THREE.MathUtils.lerp(cfg.slamShellDropY * 0.82, 0, smooth);
          squashWeight = 0;
          headTuckWeight = 0.85 * (1 - smooth);
          braceWeight = 0.88 * (1 - smooth);
        }

        b.body_core.position.y = rest.body_core.y + (useVerticalArc ? bodyDeltaY : 0);
        b.body_core.rotation.x = shellPitch * 0.4;

        b.bell_shell.position.y = rest.bell_shell.y + shellDeltaY;
        b.bell_shell.rotation.x = shellPitch * 0.6;
        b.bell_shell.rotation.z = ringWave * 0.85;

        const [sx, sy, sz] = cfg.slamSquashScale;
        b.bell_shell.scale.set(
          THREE.MathUtils.lerp(1, sx, squashWeight),
          THREE.MathUtils.lerp(1, sy, squashWeight),
          THREE.MathUtils.lerp(1, sz, squashWeight)
        );

        b.crown_star.position.y = rest.crown_star.y + Math.abs(ringWave) * 0.08;

        b.head_neck.position.z = rest.head_neck.z + cfg.headTuckZ * headTuckWeight;
        b.head_neck.position.y = rest.head_neck.y + 0.012 * headTuckWeight;
        b.tail_stone.position.z = rest.tail_stone.z + 0.046 * headTuckWeight;

        const bx = 0.016 * braceWeight;
        const bz = 0.012 * braceWeight;
        this.solveAllFourLimbs({
          fl: { dx: -bx, dz: bz },
          fr: { dx: bx, dz: bz },
          bl: { dx: -bx, dz: -bz },
          br: { dx: bx, dz: -bz }
        });
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.58) * Math.PI);
        const tuckProgress = 1 - Math.pow(1 - Math.min(1, u * 2.6), 3.0);

        b.body_core.position.y = rest.body_core.y + (useVerticalArc ? cfg.recoilLiftY * impulse : 0);
        b.body_core.rotation.set(
          cfg.recoilPitchRad * 0.45 * impulse,
          cfg.recoilYawRad * 0.4 * sign * impulse,
          cfg.recoilRollRad * 0.45 * sign * impulse
        );

        b.bell_shell.rotation.set(
          cfg.recoilPitchRad * 0.55 * impulse,
          cfg.recoilYawRad * 0.6 * sign * impulse,
          cfg.recoilRollRad * 0.55 * sign * impulse
        );

        const [kx, ky, kz] = cfg.shellSkewScale;
        b.bell_shell.scale.set(
          THREE.MathUtils.lerp(1, kx, impulse),
          THREE.MathUtils.lerp(1, ky, impulse),
          THREE.MathUtils.lerp(1, kz, impulse)
        );

        b.head_neck.position.z = rest.head_neck.z + cfg.headFullTuckZ * tuckProgress;
        b.head_neck.position.y = rest.head_neck.y + 0.018 * tuckProgress;
        b.head_neck.rotation.x = 0.12 * tuckProgress;
        b.head_neck.scale.setScalar(1 - 0.12 * tuckProgress);
        b.eyes_panel.scale.set(1, 1 - 0.30 * impulse, 1);

        b.tail_stone.position.z = rest.tail_stone.z + cfg.tailTuckZ * tuckProgress;

        this.solveAllFourLimbs({
          fl: { dz: -0.010 * impulse },
          fr: { dz: -0.006 * impulse }
        });
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec) *
          cfg.initialBellAmp;

        b.body_core.position.y = rest.body_core.y - spring * 0.18;
        b.body_core.rotation.x = spring * 0.40;

        b.bell_shell.rotation.x = spring * 0.65;
        b.bell_shell.scale.set(1 + spring * 0.50, 1 - spring * 0.62, 1 + spring * 0.48);

        const emerge = u * u * (3 - 2 * u);
        const tuckRemain = 1 - emerge;
        b.head_neck.position.z = rest.head_neck.z + cfg.headStartTuckZ * tuckRemain;
        b.head_neck.position.y = rest.head_neck.y + 0.018 * tuckRemain;
        b.head_neck.rotation.x = 0.12 * tuckRemain;
        b.head_neck.rotation.y = Math.sin(u * Math.PI) * 0.09 * sign;
        b.head_neck.scale.setScalar(1 - 0.12 * tuckRemain);

        b.tail_stone.position.z = rest.tail_stone.z + 0.052 * tuckRemain;

        this.solveAllFourLimbs();
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.6);
        const tuckEase = 1 - Math.pow(1 - Math.min(1, u * 1.65), 2.8);

        b.body_core.position.y = rest.body_core.y + (useVerticalArc ? cfg.collapseBodyDropY * ease : 0);
        b.body_core.rotation.x = 0.022 * ease;
        b.body_core.rotation.z = 0.020 * sign * ease;

        b.bell_shell.position.y = rest.bell_shell.y + cfg.collapseShellDropY * ease;
        const [fx, fy, fz] = cfg.flatScale;
        b.bell_shell.scale.set(
          THREE.MathUtils.lerp(1, fx, ease),
          THREE.MathUtils.lerp(1, fy, ease),
          THREE.MathUtils.lerp(1, fz, ease)
        );

        b.head_neck.position.z = rest.head_neck.z + cfg.headHideZ * tuckEase;
        b.head_neck.position.y = rest.head_neck.y + 0.022 * tuckEase;
        b.head_neck.scale.setScalar(1 - 0.22 * tuckEase);

        b.tail_stone.position.z = rest.tail_stone.z + cfg.tailHideZ * tuckEase;
        b.tail_stone.position.y = rest.tail_stone.y + 0.018 * tuckEase;
        b.tail_stone.scale.setScalar(1 - 0.24 * tuckEase);

        const sx = cfg.footSplayX * ease;
        const sz = cfg.footSplayZ * ease;
        this.solveAllFourLimbs({
          fl: { dx: -sx, dz: sz },
          fr: { dx: sx, dz: sz },
          bl: { dx: -sx, dz: -sz },
          br: { dx: sx, dz: -sz }
        });
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: BellbeastSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    this.ownedGeometries.length = 0;
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createBellbeastRig(customSpec?: DeepPartial<BellbeastAssetSpec>): BellbeastRig {
  return new BellbeastRig(customSpec);
}
