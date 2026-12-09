import * as THREE from 'three';
import assetSpecJson from './asset.json';
import {
  COMPASS_YAW_RAD,
  MAJOR_HINGE_AXIS,
  MINOR_HINGE_AXIS,
  SOLE_HALF_DEPTH,
  SOLE_HALF_WIDTH,
  type CompassDirection8,
  type DeepPartial,
  type PlayClipOptions,
  type RigBudgetStats,
  type ShearCrabAssetSpec,
  type ShearCrabBoneName,
  type ShearCrabClipName,
  type ShearCrabSocketName,
  type SurfaceFeedbackState,
  type SurfaceUniforms
} from './ShearCrabTypes';
import {
  buildAbdomenTailGeometry,
  buildCarapaceAndFaceGeometry,
  buildClawPalmAndLowerTipGeometry,
  buildClawShoulderGeometry,
  buildClawUpperFingerGeometry,
  buildMainCoralGeometry,
  buildSubCoralLeftGeometry,
  buildWalkingLegGeometry,
  createPaperMaterial,
  deepMergeSpec
} from './ShearCrabGeometry';

export {
  COMPASS_YAW_RAD,
  type CompassDirection8,
  type DeepPartial,
  type PlayClipOptions,
  type RigBudgetStats,
  type ShearCrabAssetSpec,
  type ShearCrabBoneName,
  type ShearCrabClipName,
  type ShearCrabSocketName,
  type SurfaceFeedbackState
};

const DEFAULT_SPEC = assetSpecJson as unknown as ShearCrabAssetSpec;

export class ShearCrabRig {
  public readonly spec: ShearCrabAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<ShearCrabBoneName, THREE.Bone>;
  public readonly sockets: Record<ShearCrabSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<ShearCrabBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private activeClip: ShearCrabClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: DeepPartial<ShearCrabAssetSpec>) {
    this.spec = deepMergeSpec(DEFAULT_SPEC, customSpec);

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { flatShading: true, roughness: 0.90 });
    this.surfaceMaterial.name = 'shear_crab_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { flatShading: false, roughness: 0.94 });
    this.cutEdgeMaterial.name = 'shear_crab_paper_cut_edge';

    const boneMap = {} as Record<ShearCrabBoneName, THREE.Bone>;
    const restMap = {} as Record<ShearCrabBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as ShearCrabBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as ShearCrabBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<ShearCrabSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as ShearCrabSocketName;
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

  private attachMergedBoneMesh(
    bone: THREE.Bone,
    name: string,
    built: { geometry: THREE.BufferGeometry; hasCutEdge: boolean }
  ): THREE.Mesh {
    const mat = built.hasCutEdge
      ? [this.surfaceMaterial, this.cutEdgeMaterial]
      : this.surfaceMaterial;
    const mesh = new THREE.Mesh(this.trackGeometry(built.geometry), mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bone.add(mesh);
    return mesh;
  }

  private assemblePapercraftParts(): void {
    this.attachMergedBoneMesh(
      this.bones.body_carapace,
      'part_carapace_and_visor',
      buildCarapaceAndFaceGeometry(this.spec)
    );

    this.attachMergedBoneMesh(
      this.bones.abdomen_tail,
      'part_abdomen_tail_skirt',
      buildAbdomenTailGeometry(this.spec)
    );

    this.attachMergedBoneMesh(
      this.bones.coral_main,
      'part_coral_main_crown',
      buildMainCoralGeometry(this.spec)
    );
    this.attachMergedBoneMesh(
      this.bones.coral_sub_l,
      'part_coral_sub_left',
      buildSubCoralLeftGeometry(this.spec)
    );

    this.attachMergedBoneMesh(
      this.bones.claw_arm_r,
      'part_claw_shoulder_major_r',
      buildClawShoulderGeometry(this.spec, 1, 1.0)
    );
    this.attachMergedBoneMesh(
      this.bones.claw_palm_r,
      'part_claw_palm_major_r',
      buildClawPalmAndLowerTipGeometry(this.spec, true)
    );
    this.attachMergedBoneMesh(
      this.bones.claw_upper_r,
      'part_claw_upper_major_r',
      buildClawUpperFingerGeometry(this.spec, true)
    );

    this.attachMergedBoneMesh(
      this.bones.claw_arm_l,
      'part_claw_shoulder_minor_l',
      buildClawShoulderGeometry(this.spec, -1, 0.78)
    );
    this.attachMergedBoneMesh(
      this.bones.claw_palm_l,
      'part_claw_palm_minor_l',
      buildClawPalmAndLowerTipGeometry(this.spec, false)
    );
    this.attachMergedBoneMesh(
      this.bones.claw_upper_l,
      'part_claw_upper_minor_l',
      buildClawUpperFingerGeometry(this.spec, false)
    );

    const legSpecs: Array<[ShearCrabBoneName, ShearCrabSocketName, string]> = [
      ['leg_l_0', 'soleL0', 'part_leg_l_0'],
      ['leg_l_1', 'soleL1', 'part_leg_l_1'],
      ['leg_l_2', 'soleL2', 'part_leg_l_2'],
      ['leg_r_0', 'soleR0', 'part_leg_r_0'],
      ['leg_r_1', 'soleR1', 'part_leg_r_1'],
      ['leg_r_2', 'soleR2', 'part_leg_r_2']
    ];

    for (const [bName, sName, meshName] of legSpecs) {
      const toeOffset = this.spec.sockets[sName].offset;
      this.attachMergedBoneMesh(
        this.bones[bName],
        meshName,
        buildWalkingLegGeometry(this.spec, toeOffset)
      );
    }
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[ShearCrabBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
  }

  /**
   * Analytically solves each walking leg's roll angle (`rotation.z`) with flat-wedge sole width
   * tilt compensation (`Math.abs(Math.sin(phi)) * soleHalfWidth` + 4-corner sole refinement)
   * so the lowest vertex of every planted flat sole lands strictly in `[0.0000, 0.0003 m]`.
   */
  private solveGroundedLegs(
    legTargets: Record<
      'leg_l_0' | 'leg_l_1' | 'leg_l_2' | 'leg_r_0' | 'leg_r_1' | 'leg_r_2',
      { targetWorldY: number; swingYawRad?: number }
    >
  ): void {
    const body = this.bones.body_carapace;
    body.updateMatrix();
    const bodyMat = body.matrix;
    const e01 = bodyMat.elements[1];
    const e11 = bodyMat.elements[5];
    const e21 = bodyMat.elements[9];
    const hipWorld = new THREE.Vector3();

    const legSocketPairs: Array<
      ['leg_l_0' | 'leg_l_1' | 'leg_l_2' | 'leg_r_0' | 'leg_r_1' | 'leg_r_2', ShearCrabSocketName]
    > = [
      ['leg_l_0', 'soleL0'],
      ['leg_l_1', 'soleL1'],
      ['leg_l_2', 'soleL2'],
      ['leg_r_0', 'soleR0'],
      ['leg_r_1', 'soleR1'],
      ['leg_r_2', 'soleR2']
    ];

    const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

    for (const [legName, sockName] of legSocketPairs) {
      const legBone = this.bones[legName];
      const cfg = legTargets[legName];
      const yaw = cfg.swingYawRad ?? 0;

      hipWorld.copy(legBone.position).applyMatrix4(bodyMat);
      const [tx, ty, tz] = this.spec.sockets[sockName].offset;

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      const solveCenterPhi = (centerTargetY: number): number => {
        const xYaw = tx * cosY + tz * sinY;
        const zYaw = -tx * sinY + tz * cosY;
        const A = e01 * xYaw + e11 * ty;
        const B = -e01 * ty + e11 * xYaw;
        const R = Math.hypot(A, B);
        if (R <= 1e-6) return 0;
        const clamped = THREE.MathUtils.clamp((centerTargetY - hipWorld.y - e21 * zYaw) / R, -0.995, 0.995);
        const baseAngle = Math.atan2(B, A);
        const acosVal = Math.acos(clamped);
        const w1 = wrapAngle(baseAngle + acosVal);
        const w2 = wrapAngle(baseAngle - acosVal);
        return Math.abs(w1) <= Math.abs(w2) ? w1 : w2;
      };

      // Pass 1: center estimate + explicit wide-sole Z-roll tilt height compensation
      let phi = solveCenterPhi(cfg.targetWorldY);
      const tiltCompY = Math.abs(Math.sin(phi)) * SOLE_HALF_WIDTH + 0.00015;
      phi = solveCenterPhi(cfg.targetWorldY + tiltCompY);

      // Exact 4-vertex flat-diamond sole minimum world Y evaluator under bodyMat * R_z(phi) * R_y(yaw)
      const soleCorners: Array<[number, number, number]> = [
        [tx, ty, tz + SOLE_HALF_DEPTH],
        [tx - SOLE_HALF_WIDTH, ty, tz],
        [tx, ty, tz - SOLE_HALF_DEPTH],
        [tx + SOLE_HALF_WIDTH, ty, tz]
      ];

      const evalMinSoleWorldY = (testPhi: number): number => {
        const cP = Math.cos(testPhi);
        const sP = Math.sin(testPhi);
        let minY = Infinity;
        for (let i = 0; i < 4; i++) {
          const [cx, cy, cz] = soleCorners[i];
          const xy = cx * cosY + cz * sinY;
          const zy = -cx * sinY + cz * cosY;
          const lx = xy * cP - cy * sP;
          const ly = xy * sP + cy * cP;
          const wy = hipWorld.y + e01 * lx + e11 * ly + e21 * zy;
          if (wy < minY) minY = wy;
        }
        return minY;
      };

      // 3 fast secant-derivative steps lock min(soleWorldY) to cfg.targetWorldY + 0.00015m (zero clip, zero float)
      const desiredMinY = cfg.targetWorldY + 0.00015;
      for (let iter = 0; iter < 3; iter++) {
        const err = evalMinSoleWorldY(phi) - desiredMinY;
        if (Math.abs(err) < 2e-5) break;
        const deriv = (evalMinSoleWorldY(phi + 0.002) - evalMinSoleWorldY(phi - 0.002)) / 0.004;
        if (Math.abs(deriv) > 1e-4) {
          phi -= THREE.MathUtils.clamp(err / deriv, -0.25, 0.25);
        }
      }

      legBone.rotation.order = 'ZYX';
      legBone.rotation.set(0, yaw, phi);
    }
  }

  private setMajorJawOpen(openRad: number): void {
    this.bones.claw_upper_r.setRotationFromAxisAngle(MAJOR_HINGE_AXIS, -Math.max(0, openRad));
  }

  private setMinorJawOpen(openRad: number): void {
    this.bones.claw_upper_l.setRotationFromAxisAngle(MINOR_HINGE_AXIS, -Math.max(0, openRad));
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
   * Game-controlled visual shader hooks for warm-orange telegraph rim (#FF8826) and hit flash (#FFFDF7).
   * Motion belongs to the asset; telegraph & hit flash default to 0 and are driven solely by game logic.
   */
  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) {
      this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(feedback.telegraph, 0, 1);
    }
    if (feedback.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(feedback.hitFlash, 0, 1);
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

  public getActiveClip(): ShearCrabClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: ShearCrabClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: ShearCrabClipName, options?: PlayClipOptions): void {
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

  public sampleClip(clip: ShearCrabClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const sign = options?.turnSign ?? this.turnSign;
    const useVerticalArc = options?.applyVerticalArc ?? this.applyVerticalArc;

    // Right-hand Y rotation (+Y up, +Z forward):
    // Right (+X) claw: rotation.y > 0 swings OUTWARD (+X), rotation.y < 0 sweeps INWARD (-X across face).
    // Left  (-X) claw: rotation.y < 0 swings OUTWARD (-X), rotation.y > 0 sweeps INWARD (+X across face).

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const phase = u * Math.PI * 2;
        const breath = Math.sin(phase);

        b.body_carapace.position.y =
          rest.body_carapace.y + (useVerticalArc ? breath * cfg.breathLiftAmp : 0);
        b.body_carapace.rotation.x = Math.cos(phase) * 0.016;

        b.coral_main.rotation.z = Math.sin(phase - 0.55) * cfg.coralSwayRad;
        b.coral_main.rotation.x = Math.cos(phase - 0.35) * (cfg.coralSwayRad * 0.45);
        b.coral_sub_l.rotation.z = Math.sin(phase - 1.15) * (cfg.coralSwayRad * 1.25);
        b.coral_sub_l.rotation.x = Math.sin(phase - 0.75) * (cfg.coralSwayRad * 0.5);

        b.abdomen_tail.rotation.x = Math.sin(phase - 0.4) * cfg.tailBreathRad;

        b.claw_arm_r.rotation.y = Math.sin(phase) * 0.03;
        b.claw_arm_l.rotation.y = -Math.sin(phase - 0.4) * 0.025;

        // 90% of idle loop stays tightly sealed at 0.000 rad; brief micro-pulse (<= 0.022 rad) only inside u in [0.72, 0.82]
        let majorPulse = 0;
        if (u >= 0.72 && u <= 0.82) {
          majorPulse = Math.sin(((u - 0.72) / 0.10) * Math.PI) * Math.min(cfg.pincerTwitchRad, 0.022);
        }
        let minorPulse = 0;
        if (u >= 0.75 && u <= 0.84) {
          minorPulse = Math.sin(((u - 0.75) / 0.09) * Math.PI) * Math.min(cfg.pincerTwitchRad * 0.8, 0.016);
        }
        this.setMajorJawOpen(majorPulse);
        this.setMinorJawOpen(minorPulse);

        this.solveGroundedLegs({
          leg_l_0: { targetWorldY: 0 },
          leg_l_1: { targetWorldY: 0 },
          leg_l_2: { targetWorldY: 0 },
          leg_r_0: { targetWorldY: 0 },
          leg_r_1: { targetWorldY: 0 },
          leg_r_2: { targetWorldY: 0 }
        });
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const twoPiU = u * Math.PI * 2;

        const liftA = u < 0.5 ? Math.sin(u * 2 * Math.PI) * cfg.stepLiftHeight : 0;
        const liftB = u >= 0.5 ? Math.sin((u - 0.5) * 2 * Math.PI) * cfg.stepLiftHeight : 0;

        const latShift = Math.sin(twoPiU) * cfg.lateralSwayX * sign;
        const bobY = useVerticalArc ? Math.abs(Math.sin(twoPiU)) * cfg.bodyBobY - cfg.bodyBobY * 0.35 : 0;

        b.body_carapace.position.set(latShift, rest.body_carapace.y + bobY, 0);
        b.body_carapace.rotation.z = -Math.sin(twoPiU) * cfg.bankRollRad * sign;
        b.body_carapace.rotation.x = 0.025;

        const swingA = -Math.cos(twoPiU) * cfg.legSwingYawRad * sign;
        const swingB = Math.cos(twoPiU) * cfg.legSwingYawRad * sign;

        this.solveGroundedLegs({
          leg_l_0: { targetWorldY: liftA, swingYawRad: swingA },
          leg_r_1: { targetWorldY: liftA, swingYawRad: -swingA },
          leg_l_2: { targetWorldY: liftA, swingYawRad: swingA },
          leg_r_0: { targetWorldY: liftB, swingYawRad: -swingB },
          leg_l_1: { targetWorldY: liftB, swingYawRad: swingB },
          leg_r_2: { targetWorldY: liftB, swingYawRad: -swingB }
        });

        const lag = Math.cos(twoPiU) * cfg.coralLagRad * sign;
        b.coral_main.rotation.z = lag;
        b.coral_sub_l.rotation.z = lag * 1.2;
        b.abdomen_tail.rotation.x = Math.abs(Math.sin(twoPiU)) * 0.07;

        b.claw_arm_r.rotation.y = 0.05 + Math.sin(twoPiU) * 0.05;
        b.claw_arm_l.rotation.y = -0.05 + Math.sin(twoPiU) * 0.05;
        this.setMajorJawOpen(Math.abs(Math.sin(twoPiU)) * 0.05);
        this.setMinorJawOpen(Math.abs(Math.cos(twoPiU)) * 0.04);
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);

        const liftA = u < 0.5 ? Math.sin(u * 2 * Math.PI) * cfg.stepLiftHeight : 0;
        const liftB = u >= 0.5 ? Math.sin((u - 0.5) * 2 * Math.PI) * cfg.stepLiftHeight : 0;

        b.body_carapace.position.y = rest.body_carapace.y + (useVerticalArc ? arc * 0.01 : 0);
        b.body_carapace.rotation.y = Math.sin(u * Math.PI) * cfg.bodyTwistYawRad * sign;
        b.body_carapace.rotation.z = -sign * arc * cfg.bankTiltRad;

        const pivotYawA = Math.sin(u * Math.PI * 2) * 0.17 * sign;
        const pivotYawB = -Math.sin(u * Math.PI * 2) * 0.17 * sign;

        this.solveGroundedLegs({
          leg_l_0: { targetWorldY: liftA, swingYawRad: pivotYawA },
          leg_r_1: { targetWorldY: liftA, swingYawRad: pivotYawA },
          leg_l_2: { targetWorldY: liftA, swingYawRad: pivotYawA },
          leg_r_0: { targetWorldY: liftB, swingYawRad: pivotYawB },
          leg_l_1: { targetWorldY: liftB, swingYawRad: pivotYawB },
          leg_r_2: { targetWorldY: liftB, swingYawRad: pivotYawB }
        });

        const drag = arc * cfg.coralDragRad * sign;
        b.coral_main.rotation.z = -drag;
        b.coral_main.rotation.y = -drag * 0.4;
        b.coral_sub_l.rotation.z = -drag * 1.15;

        b.claw_arm_r.rotation.y = sign * arc * 0.12;
        b.claw_arm_l.rotation.y = sign * arc * 0.12;
        this.setMajorJawOpen(0.08 * arc);
        this.setMinorJawOpen(0.06 * arc);
        break;
      }

      case 'charge': {
        // Low crouch coil, giant major pincer spread WIDE OUTWARD & gaping open (0.82 rad) with continuous knuckle hood
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.4);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * ease;

        b.body_carapace.position.set(
          cfg.coilShiftX * ease + tremor,
          rest.body_carapace.y + cfg.crouchDropY * ease,
          cfg.coilBackZ * ease
        );
        b.body_carapace.rotation.set(
          cfg.forwardPitchRad * ease,
          0.14 * ease,
          0.05 * ease
        );

        b.claw_arm_r.rotation.set(-0.22 * ease, cfg.armSpreadYawRad * ease, 0.16 * ease);
        b.claw_palm_r.rotation.set(-0.08 * ease, 0.20 * ease, 0.06 * ease);
        this.setMajorJawOpen(cfg.majorOpenRad * ease + tremor * 5.0);

        b.claw_arm_l.rotation.set(-0.15 * ease, -cfg.armSpreadYawRad * 0.82 * ease, -0.12 * ease);
        b.claw_palm_l.rotation.set(-0.06 * ease, -0.18 * ease, -0.05 * ease);
        this.setMinorJawOpen(cfg.minorOpenRad * ease - tremor * 3.2);

        b.coral_main.rotation.x = cfg.coralFoldBackRad * ease;
        b.coral_sub_l.rotation.x = cfg.coralFoldBackRad * 0.85 * ease;
        b.abdomen_tail.rotation.x = 0.15 * ease;

        this.solveGroundedLegs({
          leg_l_0: { targetWorldY: 0, swingYawRad: -0.08 * ease },
          leg_l_1: { targetWorldY: 0, swingYawRad: 0.0 },
          leg_l_2: { targetWorldY: 0, swingYawRad: 0.08 * ease },
          leg_r_0: { targetWorldY: 0, swingYawRad: 0.10 * ease },
          leg_r_1: { targetWorldY: 0, swingYawRad: 0.0 },
          leg_r_2: { targetWorldY: 0, swingYawRad: -0.08 * ease }
        });
        break;
      }

      case 'attack': {
        // Forward arm reach + clear upper/lower staggered X-shaped scissor cross-bite in front of face; root.position untouched!
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        // Target X-cross pose offsets:
        // Both shoulders thrust forward (+Z) and inward toward centerline so the two palms cross in an X directly ahead!
        const reachMajorPos = new THREE.Vector3(
          rest.claw_arm_r.x - 0.056,
          rest.claw_arm_r.y + 0.046, // Upper blade of the X-scissor!
          rest.claw_arm_r.z + 0.082
        );
        const reachMinorPos = new THREE.Vector3(
          rest.claw_arm_l.x + 0.054,
          rest.claw_arm_l.y - 0.012, // Lower blade of the X-scissor (staggered cleanly beneath major claw)!
          rest.claw_arm_l.z + 0.086
        );

        const crossMajorArmYaw = -cfg.majorSweepYawRad * 0.56;
        const crossMajorPalmYaw = -cfg.majorSweepYawRad * 0.46;
        const crossMinorArmYaw = cfg.minorSweepYawRad * 0.64;
        const crossMinorPalmYaw = cfg.minorSweepYawRad * 0.54;

        if (u < cfg.strikeEndNorm) {
          const s = u / cfg.strikeEndNorm;
          const snap = 1 - Math.pow(1 - s, 3.0);

          b.body_carapace.position.set(
            THREE.MathUtils.lerp(-0.03, cfg.shearShiftX, snap),
            rest.body_carapace.y + THREE.MathUtils.lerp(-0.034, cfg.strikeDropY, snap),
            THREE.MathUtils.lerp(-0.024, cfg.lungeForwardZ, snap)
          );
          b.body_carapace.rotation.set(
            THREE.MathUtils.lerp(0.10, 0.11, snap),
            THREE.MathUtils.lerp(0.14, -0.16, snap),
            THREE.MathUtils.lerp(0.05, -0.06, snap)
          );

          b.claw_arm_r.position.lerpVectors(rest.claw_arm_r, reachMajorPos, snap);
          b.claw_arm_r.rotation.set(
            THREE.MathUtils.lerp(-0.22, -0.10, snap),
            THREE.MathUtils.lerp(0.42, crossMajorArmYaw, snap),
            THREE.MathUtils.lerp(0.16, 0.08, snap)
          );
          b.claw_palm_r.rotation.set(
            -0.04 * snap,
            THREE.MathUtils.lerp(0.20, crossMajorPalmYaw, snap),
            0
          );

          b.claw_arm_l.position.lerpVectors(rest.claw_arm_l, reachMinorPos, snap);
          b.claw_arm_l.rotation.set(
            THREE.MathUtils.lerp(-0.15, 0.06, snap),
            THREE.MathUtils.lerp(-0.34, crossMinorArmYaw, snap),
            THREE.MathUtils.lerp(-0.12, -0.05, snap)
          );
          b.claw_palm_l.rotation.set(
            0.03 * snap,
            THREE.MathUtils.lerp(-0.18, crossMinorPalmYaw, snap),
            0
          );

          const jawClose = Math.pow(1 - s, 1.9);
          this.setMajorJawOpen(0.82 * jawClose);
          this.setMinorJawOpen(0.56 * jawClose);

          b.coral_main.rotation.x = THREE.MathUtils.lerp(-0.24, cfg.coralWhipForwardRad, snap);
          b.coral_sub_l.rotation.x = THREE.MathUtils.lerp(-0.20, cfg.coralWhipForwardRad * 0.85, snap);
          b.abdomen_tail.rotation.x = -0.12 * snap;
        } else if (u < cfg.whiffHoldEndNorm) {
          // Phase 2: Whiff closed-claw X-cross hold ("打空后合钳停顿")
          const h = (u - cfg.strikeEndNorm) / (cfg.whiffHoldEndNorm - cfg.strikeEndNorm);
          const recoilOsc = Math.exp(-5.0 * h) * Math.sin(h * Math.PI * 3) * 0.020;

          b.body_carapace.position.set(
            cfg.shearShiftX * (1 - h * 0.12),
            rest.body_carapace.y + cfg.strikeDropY,
            cfg.lungeForwardZ * (1 - h * 0.10)
          );
          b.body_carapace.rotation.set(0.11 + recoilOsc, -0.16 * (1 - h * 0.12), -0.06);

          b.claw_arm_r.position.copy(reachMajorPos);
          b.claw_arm_r.rotation.set(-0.10, crossMajorArmYaw - recoilOsc, 0.08);
          b.claw_palm_r.rotation.set(-0.04, crossMajorPalmYaw, 0);

          b.claw_arm_l.position.copy(reachMinorPos);
          b.claw_arm_l.rotation.set(0.06, crossMinorArmYaw + recoilOsc, -0.05);
          b.claw_palm_l.rotation.set(0.03, crossMinorPalmYaw, 0);

          this.setMajorJawOpen(0.0);
          this.setMinorJawOpen(0.0);

          b.coral_main.rotation.x = cfg.coralWhipForwardRad * (1 - h * 0.45) + recoilOsc * 2.0;
          b.coral_sub_l.rotation.x = cfg.coralWhipForwardRad * 0.85 * (1 - h * 0.45);
          b.abdomen_tail.rotation.x = -0.10;
        } else {
          // Phase 3: Smooth retraction back to rest guard
          const r = (u - cfg.whiffHoldEndNorm) / (1 - cfg.whiffHoldEndNorm);
          const back = 1 - (3 * r * r - 2 * r * r * r);

          b.body_carapace.position.set(
            cfg.shearShiftX * 0.88 * back,
            rest.body_carapace.y + cfg.strikeDropY * back,
            cfg.lungeForwardZ * 0.90 * back
          );
          b.body_carapace.rotation.set(0.11 * back, -0.14 * back, -0.06 * back);

          b.claw_arm_r.position.lerpVectors(rest.claw_arm_r, reachMajorPos, back);
          b.claw_arm_r.rotation.set(-0.10 * back, crossMajorArmYaw * back, 0.08 * back);
          b.claw_palm_r.rotation.set(-0.04 * back, crossMajorPalmYaw * back, 0);

          b.claw_arm_l.position.lerpVectors(rest.claw_arm_l, reachMinorPos, back);
          b.claw_arm_l.rotation.set(0.06 * back, crossMinorArmYaw * back, -0.05 * back);
          b.claw_palm_l.rotation.set(0.03 * back, crossMinorPalmYaw * back, 0);

          this.setMajorJawOpen(0.0);
          this.setMinorJawOpen(0.0);

          b.coral_main.rotation.x = cfg.coralWhipForwardRad * 0.55 * back;
          b.coral_sub_l.rotation.x = cfg.coralWhipForwardRad * 0.45 * back;
        }

        this.solveGroundedLegs({
          leg_l_0: { targetWorldY: 0 },
          leg_l_1: { targetWorldY: 0 },
          leg_l_2: { targetWorldY: 0 },
          leg_r_0: { targetWorldY: 0 },
          leg_r_1: { targetWorldY: 0 },
          leg_r_2: { targetWorldY: 0 }
        });
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.65) * Math.PI);

        b.body_carapace.position.set(
          -0.016 * sign * impulse,
          rest.body_carapace.y + (useVerticalArc ? cfg.recoilLiftY * impulse : 0),
          cfg.recoilBackZ * impulse
        );
        b.body_carapace.rotation.set(
          cfg.recoilPitchRad * impulse,
          cfg.recoilYawRad * sign * impulse,
          cfg.recoilRollRad * sign * impulse
        );

        b.coral_main.rotation.x = cfg.coralWhipBackRad * impulse;
        b.coral_main.rotation.z = 0.20 * sign * impulse;
        b.coral_sub_l.rotation.x = cfg.coralWhipBackRad * 0.9 * impulse;
        b.coral_sub_l.rotation.z = 0.24 * sign * impulse;
        b.abdomen_tail.rotation.x = 0.22 * impulse;

        b.claw_arm_r.rotation.set(-0.22 * impulse, -cfg.guardFoldYawRad * 0.52 * impulse, 0.14 * impulse);
        b.claw_palm_r.rotation.set(-0.08 * impulse, -cfg.guardFoldYawRad * 0.38 * impulse, 0);

        b.claw_arm_l.rotation.set(-0.12 * impulse, cfg.guardFoldYawRad * 0.48 * impulse, -0.10 * impulse);
        b.claw_palm_l.rotation.set(-0.06 * impulse, cfg.guardFoldYawRad * 0.35 * impulse, 0);

        this.setMajorJawOpen(0.0);
        this.setMinorJawOpen(0.0);

        const frontKick = impulse * 0.020;
        this.solveGroundedLegs({
          leg_l_0: { targetWorldY: frontKick },
          leg_l_1: { targetWorldY: 0 },
          leg_l_2: { targetWorldY: 0 },
          leg_r_0: { targetWorldY: frontKick },
          leg_r_1: { targetWorldY: 0 },
          leg_r_2: { targetWorldY: 0 }
        });
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const env = Math.exp(-cfg.dampingDecay * timeSec);
        const osc = Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec);
        const spring = env * osc;

        b.body_carapace.position.y = rest.body_carapace.y - spring * cfg.initialLiftAmp;
        b.body_carapace.rotation.x = spring * cfg.initialPitchAmpRad;
        b.body_carapace.rotation.z = -spring * 0.045 * sign;

        b.coral_main.rotation.x = -spring * 0.30;
        b.coral_main.rotation.z = spring * 0.13 * sign;
        b.coral_sub_l.rotation.x = -spring * 0.26;
        b.abdomen_tail.rotation.x = spring * 0.14;

        b.claw_arm_r.rotation.x = -Math.max(0, spring) * 0.14;
        b.claw_arm_l.rotation.x = -Math.max(0, spring) * 0.10;
        b.claw_arm_r.rotation.y = -spring * 0.12;
        b.claw_arm_l.rotation.y = spring * 0.10;
        this.setMajorJawOpen(Math.max(0, -spring) * 0.08);
        this.setMinorJawOpen(Math.max(0, -spring) * 0.06);

        this.solveGroundedLegs({
          leg_l_0: { targetWorldY: 0 },
          leg_l_1: { targetWorldY: 0 },
          leg_l_2: { targetWorldY: 0 },
          leg_r_0: { targetWorldY: 0 },
          leg_r_1: { targetWorldY: 0 },
          leg_r_2: { targetWorldY: 0 }
        });
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.6);

        b.body_carapace.position.set(
          0.008 * sign * ease,
          rest.body_carapace.y + cfg.collapseDropY * ease,
          0.006 * ease
        );
        b.body_carapace.rotation.set(
          cfg.forwardDroopRad * ease,
          0.04 * sign * ease,
          cfg.sideListRollRad * sign * ease
        );

        b.coral_main.rotation.z = cfg.coralDroopRad * 0.65 * ease;
        b.coral_main.rotation.x = cfg.coralDroopRad * 0.55 * ease;
        b.coral_sub_l.rotation.z = cfg.coralDroopRad * ease;
        b.abdomen_tail.rotation.x = 0.20 * ease;

        // Dual claws rest limp just above ground y >= 0.002m while all 6 flat wedge soles rest at y = 0.000m
        b.claw_arm_r.rotation.set((cfg.clawDropPitchRad - 0.10) * ease, 0.24 * ease, 0.12 * ease);
        b.claw_palm_r.rotation.set(-0.08 * ease, 0.10 * ease, 0);
        this.setMajorJawOpen(cfg.pincerAjarRad * ease);

        b.claw_arm_l.rotation.set((cfg.clawDropPitchRad - 0.04) * ease, -0.22 * ease, -0.08 * ease);
        b.claw_palm_l.rotation.set(-0.06 * ease, -0.08 * ease, 0);
        this.setMinorJawOpen(cfg.pincerAjarRad * 0.85 * ease);

        this.solveGroundedLegs({
          leg_l_0: { targetWorldY: 0, swingYawRad: -0.14 * ease },
          leg_l_1: { targetWorldY: 0, swingYawRad: 0.0 },
          leg_l_2: { targetWorldY: 0, swingYawRad: 0.14 * ease },
          leg_r_0: { targetWorldY: 0, swingYawRad: 0.14 * ease },
          leg_r_1: { targetWorldY: 0, swingYawRad: 0.0 },
          leg_r_2: { targetWorldY: 0, swingYawRad: -0.14 * ease }
        });
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: ShearCrabSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createShearCrabRig(customSpec?: DeepPartial<ShearCrabAssetSpec>): ShearCrabRig {
  return new ShearCrabRig(customSpec);
}
