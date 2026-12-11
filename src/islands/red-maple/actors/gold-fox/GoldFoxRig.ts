import * as THREE from 'three';
import assetSpecJson from './asset.json' with { type: 'json' };
import {
  COMPASS_YAW_RAD,
  createPaperMaterial,
  buildPelvisGeometry,
  buildChestGeometry,
  buildBackCollarPetalsGeometry,
  buildNapeLeafGeometry,
  buildWeakCoreGeometry,
  buildNeckGeometry,
  buildHeadGeometry,
  buildJawGeometry,
  buildAlmondEarGeometry,
  buildUpperLimbGeometry,
  buildLowerLimbGeometry,
  buildWhitePaperPawGeometry,
  buildTailBaseGeometry,
  buildTailMidGeometry,
  buildTailTipCrescentGeometry,
  type GoldFoxClipName,
  type CompassDirection8,
  type GoldFoxSocketName,
  type GoldFoxBoneName,
  type GoldFoxAssetSpec,
  type PlayClipOptions,
  type SurfaceFeedbackState,
  type RigBudgetStats,
  type SurfaceUniforms
} from './GoldFoxGeometry.ts';
export {
  type CompassDirection8,
  type GoldFoxAssetSpec,
  type GoldFoxBoneName,
  type GoldFoxClipName,
  type GoldFoxSocketName,
  type PlayClipOptions,
  type RigBudgetStats,
  type SurfaceFeedbackState,
  COMPASS_YAW_RAD
} from './GoldFoxGeometry.ts';

const DEFAULT_SPEC = assetSpecJson as unknown as GoldFoxAssetSpec;
export class GoldFoxRig {
  public readonly root: THREE.Group;
  public readonly spec: GoldFoxAssetSpec;
  public readonly bones: Record<GoldFoxBoneName, THREE.Bone>;
  public readonly sockets: Record<GoldFoxSocketName, THREE.Object3D>;

  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<GoldFoxBoneName, THREE.Vector3>;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly uniforms: SurfaceUniforms;

  private activeClip: GoldFoxClipName = 'idle';
  private clipTimeSec = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;
  private facingYawRad = 0;

  private readonly _mParentInv = new THREE.Matrix4();
  private readonly _mBasis = new THREE.Matrix4();
  private readonly _vAnkleWorld = new THREE.Vector3();
  private readonly _vAnkleLocal = new THREE.Vector3();
  private readonly _vPoleWorld = new THREE.Vector3();
  private readonly _vPoleLocal = new THREE.Vector3();
  private readonly _vRightWorld = new THREE.Vector3();
  private readonly _vRightLocal = new THREE.Vector3();
  private readonly _vDelta = new THREE.Vector3();
  private readonly _vU = new THREE.Vector3();
  private readonly _vBend = new THREE.Vector3();
  private readonly _vSeg1 = new THREE.Vector3();
  private readonly _vKnee = new THREE.Vector3();
  private readonly _vSeg2 = new THREE.Vector3();
  private readonly _vSeg2Upper = new THREE.Vector3();
  private readonly _axX = new THREE.Vector3();
  private readonly _axY = new THREE.Vector3();
  private readonly _axZ = new THREE.Vector3();
  private readonly _qUpperInv = new THREE.Quaternion();
  private readonly _qRootWorld = new THREE.Quaternion();
  private readonly _qParentWorld = new THREE.Quaternion();
  private readonly _qLowerWorld = new THREE.Quaternion();
  private readonly _qPawChar = new THREE.Quaternion();
  private readonly _qPawWorld = new THREE.Quaternion();
  private readonly _ePaw = new THREE.Euler();
  private readonly _targetFL = new THREE.Vector3();
  private readonly _targetFR = new THREE.Vector3();
  private readonly _targetHL = new THREE.Vector3();
  private readonly _targetHR = new THREE.Vector3();
  private readonly _poleFL = new THREE.Vector3();
  private readonly _poleFR = new THREE.Vector3();
  private readonly _poleHL = new THREE.Vector3();
  private readonly _poleHR = new THREE.Vector3();
  private readonly _pawRotFL = { pitch: 0, yaw: 0.07, roll: 0 };
  private readonly _pawRotFR = { pitch: 0, yaw: -0.07, roll: 0 };
  private readonly _pawRotHL = { pitch: 0, yaw: 0.06, roll: 0 };
  private readonly _pawRotHR = { pitch: 0, yaw: -0.06, roll: 0 };

  constructor(customSpec?: Partial<GoldFoxAssetSpec>) {
    this.spec = {
      ...DEFAULT_SPEC,
      ...customSpec,
      palette: { ...DEFAULT_SPEC.palette, ...(customSpec?.palette ?? {}) },
      proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec?.proportions ?? {}) },
      clips: { ...DEFAULT_SPEC.clips, ...(customSpec?.clips ?? {}) }
    };

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { roughness: 0.89, metalness: 0.02 });
    this.surfaceMaterial.name = 'gold_fox_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { roughness: 0.92, metalness: 0.02 });
    this.cutEdgeMaterial.name = 'gold_fox_paper_cut_edge';

    this.bones = {} as Record<GoldFoxBoneName, THREE.Bone>;
    this.restBonePositions = {} as Record<GoldFoxBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bone = new THREE.Bone();
      bone.name = bDef.name;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      this.bones[bDef.name] = bone;
      this.restBonePositions[bDef.name] = bone.position.clone();
    }

    for (const bDef of this.spec.bones) {
      const bone = this.bones[bDef.name];
      if (bDef.parent === null) {
        this.root.add(bone);
      } else {
        this.bones[bDef.parent].add(bone);
      }
    }

    this.sockets = {} as Record<GoldFoxSocketName, THREE.Object3D>;
    for (const [sName, sDef] of Object.entries(this.spec.sockets) as Array<
      [GoldFoxSocketName, GoldFoxAssetSpec['sockets'][GoldFoxSocketName]]
    >) {
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      this.sockets[sName] = anchor;
    }

    this.assemblePapercraftMeshes();
    this.sampleClip('idle', 0);
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    this.ownedGeometries.push(geom);
    return geom;
  }

  private attachPart(
    parent: THREE.Object3D,
    name: string,
    geom: THREE.BufferGeometry,
    mat: THREE.Material
  ): THREE.Mesh {
    this.trackGeometry(geom);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private assemblePapercraftMeshes(): void {
    const b = this.bones;
    const prop = this.spec.proportions;

    this.attachPart(b.body_pelvis, 'part_pelvis_hull', buildPelvisGeometry(this.spec), this.surfaceMaterial);

    const chestGeoms = buildChestGeometry(this.spec);
    this.attachPart(b.spine_chest, 'part_chest_and_petal_ruff', chestGeoms.surf, this.surfaceMaterial);
    this.attachPart(b.spine_chest, 'part_chest_petal_cut_edges', chestGeoms.edge, this.cutEdgeMaterial);

    const collarBackGeoms = buildBackCollarPetalsGeometry(this.spec);
    this.attachPart(b.collar_back, 'part_collar_back_petals', collarBackGeoms.surf, this.surfaceMaterial);
    this.attachPart(b.collar_back, 'part_collar_back_cut_edges', collarBackGeoms.edge, this.cutEdgeMaterial);

    this.attachPart(b.neck, 'part_neck_column', buildNeckGeometry(this.spec), this.surfaceMaterial);

    const leafL = buildNapeLeafGeometry(this.spec, 1);
    this.attachPart(b.nape_leaf_l, 'part_nape_leaf_l', leafL.surf, this.surfaceMaterial);
    this.attachPart(b.nape_leaf_l, 'part_nape_leaf_l_edge', leafL.edge, this.cutEdgeMaterial);

    const leafR = buildNapeLeafGeometry(this.spec, -1);
    this.attachPart(b.nape_leaf_r, 'part_nape_leaf_r', leafR.surf, this.surfaceMaterial);
    this.attachPart(b.nape_leaf_r, 'part_nape_leaf_r_edge', leafR.edge, this.cutEdgeMaterial);

    const coreGeoms = buildWeakCoreGeometry(this.spec);
    this.attachPart(b.weak_core, 'part_weak_core_gem', coreGeoms.surf, this.surfaceMaterial);
    this.attachPart(b.weak_core, 'part_weak_core_edge', coreGeoms.edge, this.cutEdgeMaterial);

    const headGeoms = buildHeadGeometry(this.spec);
    this.attachPart(b.head, 'part_head_cranium_face', headGeoms.surf, this.surfaceMaterial);
    this.attachPart(b.head, 'part_head_cut_edges', headGeoms.edge, this.cutEdgeMaterial);

    this.attachPart(b.jaw, 'part_lower_jaw', buildJawGeometry(this.spec), this.surfaceMaterial);

    const earL = buildAlmondEarGeometry(this.spec, 1);
    this.attachPart(b.ear_l, 'part_ear_l', earL.surf, this.surfaceMaterial);
    this.attachPart(b.ear_l, 'part_ear_l_edge', earL.edge, this.cutEdgeMaterial);

    const earR = buildAlmondEarGeometry(this.spec, -1);
    this.attachPart(b.ear_r, 'part_ear_r', earR.surf, this.surfaceMaterial);
    this.attachPart(b.ear_r, 'part_ear_r_edge', earR.edge, this.cutEdgeMaterial);

    const foreUpperGeom = this.trackGeometry(buildUpperLimbGeometry(this.spec, prop.foreUpperLength, false));
    const foreLowerGeom = this.trackGeometry(buildLowerLimbGeometry(this.spec, prop.foreLowerLength));
    const hindUpperGeom = this.trackGeometry(buildUpperLimbGeometry(this.spec, prop.hindUpperLength, true));
    const hindLowerGeom = this.trackGeometry(buildLowerLimbGeometry(this.spec, prop.hindLowerLength));

    const pawGeoms = buildWhitePaperPawGeometry(this.spec);
    this.trackGeometry(pawGeoms.surf);
    this.trackGeometry(pawGeoms.edge);

    const addLimbMeshes = (
      tag: string,
      upperBone: THREE.Bone,
      lowerBone: THREE.Bone,
      pawBone: THREE.Bone,
      isHind: boolean
    ) => {
      const mUp = new THREE.Mesh(isHind ? hindUpperGeom : foreUpperGeom, this.surfaceMaterial);
      mUp.name = `part_leg_${tag}_upper`;
      mUp.castShadow = true;
      mUp.receiveShadow = true;
      upperBone.add(mUp);

      const mLow = new THREE.Mesh(isHind ? hindLowerGeom : foreLowerGeom, this.surfaceMaterial);
      mLow.name = `part_leg_${tag}_lower`;
      mLow.castShadow = true;
      mLow.receiveShadow = true;
      lowerBone.add(mLow);

      const mPaw = new THREE.Mesh(pawGeoms.surf, this.surfaceMaterial);
      mPaw.name = `part_paw_${tag}`;
      mPaw.castShadow = true;
      mPaw.receiveShadow = true;
      pawBone.add(mPaw);

      const mPawEdge = new THREE.Mesh(pawGeoms.edge, this.cutEdgeMaterial);
      mPawEdge.name = `part_paw_${tag}_edge`;
      mPawEdge.castShadow = true;
      mPawEdge.receiveShadow = true;
      pawBone.add(mPawEdge);
    };

    addLimbMeshes('fl', b.leg_fl_upper, b.leg_fl_lower, b.paw_fl, false);
    addLimbMeshes('fr', b.leg_fr_upper, b.leg_fr_lower, b.paw_fr, false);
    addLimbMeshes('hl', b.leg_hl_upper, b.leg_hl_lower, b.paw_hl, true);
    addLimbMeshes('hr', b.leg_hr_upper, b.leg_hr_lower, b.paw_hr, true);

    const tailBaseGeoms = buildTailBaseGeometry(this.spec);
    this.attachPart(b.tail_base, 'part_tail_base', tailBaseGeoms.surf, this.surfaceMaterial);
    this.attachPart(b.tail_base, 'part_tail_base_edge', tailBaseGeoms.edge, this.cutEdgeMaterial);

    const tailMidGeoms = buildTailMidGeometry(this.spec);
    this.attachPart(b.tail_mid, 'part_tail_mid_waves', tailMidGeoms.surf, this.surfaceMaterial);
    this.attachPart(b.tail_mid, 'part_tail_mid_wave_edges', tailMidGeoms.edge, this.cutEdgeMaterial);

    const tailTipGeoms = buildTailTipCrescentGeometry(this.spec);
    this.attachPart(b.tail_tip, 'part_tail_tip_rounded_crescent', tailTipGeoms.surf, this.surfaceMaterial);
    this.attachPart(b.tail_tip, 'part_tail_tip_crescent_edges', tailTipGeoms.edge, this.cutEdgeMaterial);
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[GoldFoxBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.quaternion.identity();
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
    this.bones.weak_core.visible = false;
    this.bones.weak_core.scale.setScalar(0.50);
  }

  private solveTwoBoneLimbIK(
    parentBone: THREE.Bone,
    upperBone: THREE.Bone,
    lowerBone: THREE.Bone,
    pawBone: THREE.Bone,
    l1: number,
    l2: number,
    ankleTargetChar: THREE.Vector3,
    poleDirChar: THREE.Vector3,
    pawEulerChar: { pitch?: number; yaw?: number; roll?: number },
    limbFrameYawRad = 0
  ): void {
    const rootBone = this.bones.root_ground;
    this._vAnkleWorld.copy(ankleTargetChar).applyMatrix4(rootBone.matrixWorld);
    this._vPoleWorld.copy(poleDirChar).transformDirection(rootBone.matrixWorld).normalize();
    this._vRightWorld
      .set(Math.cos(limbFrameYawRad), 0, -Math.sin(limbFrameYawRad))
      .transformDirection(rootBone.matrixWorld)
      .normalize();

    this._mParentInv.copy(parentBone.matrixWorld).invert();
    this._vAnkleLocal.copy(this._vAnkleWorld).applyMatrix4(this._mParentInv);
    this._vPoleLocal.copy(this._vPoleWorld).transformDirection(this._mParentInv).normalize();
    this._vRightLocal.copy(this._vRightWorld).transformDirection(this._mParentInv).normalize();

    this._vDelta.subVectors(this._vAnkleLocal, upperBone.position);
    const rawDist = this._vDelta.length();
    const maxReach = (l1 + l2) * 0.996;
    const minReach = Math.abs(l1 - l2) + 0.025;
    const d = THREE.MathUtils.clamp(rawDist, minReach, maxReach);

    if (rawDist > 1e-6) {
      this._vU.copy(this._vDelta).divideScalar(rawDist);
    } else {
      this._vU.set(0, -1, 0);
    }

    this._vBend.copy(this._vPoleLocal).addScaledVector(this._vU, -this._vPoleLocal.dot(this._vU));
    if (this._vBend.lengthSq() < 1e-6) {
      this._vBend.set(0, 0, -1).addScaledVector(this._vU, -this._vU.z);
    }
    this._vBend.normalize();

    const cosAlpha = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

    this._vSeg1
      .copy(this._vU)
      .multiplyScalar(cosAlpha)
      .addScaledVector(this._vBend, sinAlpha)
      .normalize();

    this._vKnee.copy(upperBone.position).addScaledVector(this._vSeg1, l1);
    this._vSeg2
      .copy(upperBone.position)
      .addScaledVector(this._vU, d)
      .sub(this._vKnee)
      .normalize();

    this._axY.copy(this._vSeg1).negate();
    this._axX.copy(this._vRightLocal).addScaledVector(this._axY, -this._vRightLocal.dot(this._axY));
    if (this._axX.lengthSq() < 1e-6) {
      this._axX.set(1, 0, 0).addScaledVector(this._axY, -this._axY.x);
    }
    this._axX.normalize();
    this._axZ.crossVectors(this._axX, this._axY).normalize();
    this._mBasis.makeBasis(this._axX, this._axY, this._axZ);
    upperBone.quaternion.setFromRotationMatrix(this._mBasis);

    this._qUpperInv.copy(upperBone.quaternion).invert();
    this._vSeg2Upper.copy(this._vSeg2).applyQuaternion(this._qUpperInv).normalize();
    this._axY.copy(this._vSeg2Upper).negate();
    this._axX.set(1, 0, 0).addScaledVector(this._axY, -this._axY.x);
    if (this._axX.lengthSq() < 1e-6) {
      this._axX.set(0, 0, 1).addScaledVector(this._axY, -this._axY.z);
    }
    this._axX.normalize();
    this._axZ.crossVectors(this._axX, this._axY).normalize();
    this._mBasis.makeBasis(this._axX, this._axY, this._axZ);
    lowerBone.quaternion.setFromRotationMatrix(this._mBasis);

    rootBone.getWorldQuaternion(this._qRootWorld);
    parentBone.getWorldQuaternion(this._qParentWorld);
    this._qLowerWorld
      .copy(this._qParentWorld)
      .multiply(upperBone.quaternion)
      .multiply(lowerBone.quaternion);

    this._ePaw.set(pawEulerChar.pitch ?? 0, pawEulerChar.yaw ?? limbFrameYawRad, pawEulerChar.roll ?? 0, 'YXZ');
    this._qPawChar.setFromEuler(this._ePaw);
    this._qPawWorld.copy(this._qRootWorld).multiply(this._qPawChar);
    pawBone.quaternion.copy(this._qLowerWorld).invert().multiply(this._qPawWorld);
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
      this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(feedback.telegraph, 0, 1);
    }
    if (feedback.hitFlash !== undefined) {
      this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(feedback.hitFlash, 0, 1);
    }
  }

  public setTelegraph(value: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(value, 0, 1);
  }

  public setHitFlash(value: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(value, 0, 1);
  }

  public getActiveClip(): GoldFoxClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: GoldFoxClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: GoldFoxClipName, options?: PlayClipOptions): void {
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

  public sampleClip(clip: GoldFoxClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const prop = this.spec.proportions;
    const sign = options?.turnSign ?? this.turnSign;
    const useVerticalArc = options?.applyVerticalArc ?? this.applyVerticalArc;

    const ankleY = prop.pawAnkleHeight;
    const targetFL = this._targetFL.set(prop.stanceFrontX, ankleY, prop.stanceFrontZ);
    const targetFR = this._targetFR.set(-prop.stanceFrontX, ankleY, prop.stanceFrontZ);
    const targetHL = this._targetHL.set(prop.stanceHindX, ankleY, prop.stanceHindZ);
    const targetHR = this._targetHR.set(-prop.stanceHindX, ankleY, prop.stanceHindZ);

    const poleFL = this._poleFL.set(0.10, 0.12, -1.0);
    const poleFR = this._poleFR.set(-0.10, 0.12, -1.0);
    const poleHL = this._poleHL.set(0.10, 0.14, -1.0);
    const poleHR = this._poleHR.set(-0.10, 0.14, -1.0);

    const pawRotFL = this._pawRotFL; pawRotFL.pitch = 0; pawRotFL.yaw = 0.07; pawRotFL.roll = 0;
    const pawRotFR = this._pawRotFR; pawRotFR.pitch = 0; pawRotFR.yaw = -0.07; pawRotFR.roll = 0;
    const pawRotHL = this._pawRotHL; pawRotHL.pitch = 0; pawRotHL.yaw = 0.06; pawRotHL.roll = 0;
    const pawRotHR = this._pawRotHR; pawRotHR.pitch = 0; pawRotHR.yaw = -0.06; pawRotHR.roll = 0;
    let limbSpinYaw = 0;

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const breath = Math.sin(phase);

        b.body_pelvis.position.y = rest.body_pelvis.y + breath * cfg.breathAmp * 0.7;
        b.spine_chest.position.y = rest.spine_chest.y + Math.sin(phase - 0.35) * cfg.breathAmp;
        b.spine_chest.rotation.x = -breath * 0.024;

        b.neck.rotation.y = Math.sin(phase * 0.5) * 0.05;
        b.head.rotation.z = Math.sin(phase - 0.5) * cfg.headTiltRad;
        b.head.rotation.x = 0.04 + Math.cos(phase) * 0.025;
        b.ear_l.rotation.z = -0.05 + Math.sin(phase * 2 - 0.3) * 0.045;
        b.ear_r.rotation.z = 0.05 - Math.sin(phase * 2 + 0.4) * 0.045;

        b.nape_leaf_l.rotation.x = Math.sin(phase * 2 - 0.4) * cfg.leafFlutterRad;
        b.nape_leaf_r.rotation.x = Math.sin(phase * 2 - 1.1) * cfg.leafFlutterRad;
        b.collar_back.rotation.x = Math.sin(phase - 0.6) * 0.03;

        b.tail_base.rotation.y = Math.sin(phase - 0.3) * cfg.tailCrescentSwayRad;
        b.tail_base.rotation.x = Math.cos(phase) * 0.04;
        b.tail_mid.rotation.y = Math.sin(phase - 0.95) * (cfg.tailCrescentSwayRad * 0.85);
        b.tail_tip.rotation.y = Math.sin(phase - 1.55) * (cfg.tailCrescentSwayRad * 0.75);
        b.tail_tip.rotation.x = Math.sin(phase - 0.8) * 0.06;
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const pA = u * Math.PI * 2;
        const pB = (u + 0.5) * Math.PI * 2;

        const hop = Math.abs(Math.sin(pA));
        const hopY = useVerticalArc ? hop * cfg.hopHeight : 0;
        b.body_pelvis.position.y = rest.body_pelvis.y + hopY;
        b.body_pelvis.rotation.x = Math.sin(pA * 2) * cfg.pitchAmpRad * 0.45;
        b.spine_chest.rotation.x = -Math.sin(pA * 2 - 0.4) * cfg.pitchAmpRad * 0.55;
        b.spine_chest.rotation.z = Math.sin(pA) * 0.045;

        b.head.rotation.x = -0.04 + Math.cos(pA * 2) * 0.035;
        b.ear_l.rotation.x = -0.10 - hop * 0.08;
        b.ear_r.rotation.x = -0.10 - hop * 0.08;
        b.nape_leaf_l.rotation.x = -0.08 + Math.sin(pA * 2) * 0.10;
        b.nape_leaf_r.rotation.x = -0.08 + Math.sin(pA * 2 - 0.5) * 0.10;

        b.tail_base.rotation.x = -0.14 + Math.sin(pA * 2 - 0.5) * 0.12;
        b.tail_base.rotation.y = Math.sin(pA) * cfg.tailWaveRad;
        b.tail_mid.rotation.y = Math.sin(pA - 0.8) * (cfg.tailWaveRad * 0.85);
        b.tail_tip.rotation.x = Math.sin(pA * 2 - 1.1) * 0.14;

        const evalGaitFoot = (phase: number, baseZ: number, outTarget: THREE.Vector3, outRot: { pitch: number }) => {
          const s = Math.sin(phase);
          const c = Math.cos(phase);
          outTarget.z = baseZ + c * cfg.strideZ;
          const lift = Math.max(0, s);
          outTarget.y = ankleY + lift * cfg.pawLiftY;
          outRot.pitch = lift * 0.34;
        };

        evalGaitFoot(pA, prop.stanceFrontZ, targetFL, pawRotFL);
        evalGaitFoot(pA, prop.stanceHindZ, targetHR, pawRotHR);
        evalGaitFoot(pB, prop.stanceFrontZ, targetFR, pawRotFR);
        evalGaitFoot(pB, prop.stanceHindZ, targetHL, pawRotHL);
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);

        b.body_pelvis.position.y = rest.body_pelvis.y + (useVerticalArc ? arc * 0.026 : 0);
        b.body_pelvis.position.x = sign * arc * 0.036;
        b.body_pelvis.rotation.z = -sign * arc * cfg.bankRollRad;
        b.body_pelvis.rotation.y = sign * arc * (cfg.spineArcYawRad * 0.45);

        b.spine_chest.rotation.y = sign * arc * (cfg.spineArcYawRad * 0.55);
        b.neck.rotation.y = sign * arc * 0.24;
        b.head.rotation.y = sign * arc * 0.26;
        b.head.rotation.z = -sign * arc * 0.15;

        const drag = Math.sin(Math.pow(u, 0.85) * Math.PI) * cfg.tailArcDragRad;
        b.tail_base.rotation.y = -sign * drag;
        b.tail_mid.rotation.y = -sign * drag * 0.80;
        b.tail_tip.rotation.y = -sign * drag * 0.62;

        const step1 = Math.max(0, Math.sin(u * Math.PI * 2));
        const step2 = Math.max(0, -Math.sin(u * Math.PI * 2));
        targetFL.y = ankleY + step1 * cfg.pawStepLiftY;
        targetHR.y = ankleY + step1 * cfg.pawStepLiftY * 0.8;
        targetFR.y = ankleY + step2 * cfg.pawStepLiftY;
        targetHL.y = ankleY + step2 * cfg.pawStepLiftY * 0.8;

        targetFL.x += sign * arc * 0.030;
        targetFR.x += sign * arc * 0.018;
        pawRotFL.yaw = 0.07 + sign * arc * 0.24;
        pawRotFR.yaw = -0.07 + sign * arc * 0.24;
        break;
      }

      case 'charge': {
        // Signature Sit-Back, Chest-Up & Curled-Tail Twin-Gust Windup (金狐后坐挺胸卷尾蓄风起手):
        // Haunches sit back & settle, chest & head rear proudly upward, crescent tail curls high & forward over the spine!
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.2);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        b.body_pelvis.position.set(
          tremor,
          rest.body_pelvis.y + cfg.crouchDropY * ease,
          rest.body_pelvis.z - 0.088 * ease
        );
        b.body_pelvis.rotation.x = -0.28 * ease;

        b.spine_chest.position.y = rest.spine_chest.y + 0.028 * ease;
        b.spine_chest.position.z = rest.spine_chest.z - 0.012 * ease;
        b.spine_chest.rotation.x = -0.22 * ease;
        b.spine_chest.scale.set(1 + 0.10 * ease, 1 + 0.05 * ease, 1 + 0.07 * ease);

        b.neck.rotation.x = -0.14 * ease;
        b.head.rotation.x = 0.36 * ease;
        b.jaw.rotation.x = 0.18 * ease;
        b.ear_l.rotation.x = 0.10 * ease;
        b.ear_r.rotation.x = 0.10 * ease;
        b.ear_l.rotation.z = -0.08 * ease;
        b.ear_r.rotation.z = 0.08 * ease;

        b.nape_leaf_l.rotation.x = -cfg.napeLeafPerkRad * ease + tremor * 4.5;
        b.nape_leaf_r.rotation.x = -cfg.napeLeafPerkRad * ease - tremor * 4.5;
        b.collar_back.rotation.x = -0.22 * ease;

        // Crescent tail lifts at the croup and curls dramatically upward & forward over the arched back!
        b.tail_base.position.y = rest.tail_base.y + 0.052 * ease;
        b.tail_base.position.z = rest.tail_base.z + 0.036 * ease;
        b.tail_base.rotation.x = cfg.tailCoilRad * ease;
        b.tail_base.rotation.y = sign * 0.10 * ease;
        b.tail_mid.rotation.x = 0.46 * ease;
        b.tail_mid.rotation.y = -sign * 0.08 * ease;
        b.tail_tip.rotation.x = 0.34 * ease;

        // Keep all 4 white paper paws grounded within maxReach at y = ankleY!
        targetFL.set(prop.stanceFrontX + 0.014 * ease, ankleY, prop.stanceFrontZ - 0.068 * ease);
        targetFR.set(-prop.stanceFrontX - 0.014 * ease, ankleY, prop.stanceFrontZ - 0.068 * ease);
        targetHL.set(prop.stanceHindX + 0.016 * ease, ankleY, prop.stanceHindZ - 0.048 * ease);
        targetHR.set(-prop.stanceHindX - 0.016 * ease, ankleY, prop.stanceHindZ - 0.048 * ease);
        poleFL.set(0.14, 0.16, -1.0);
        poleFR.set(-0.14, 0.16, -1.0);
        poleHL.set(0.18, 0.18, -1.0);
        poleHR.set(-0.18, 0.18, -1.0);
        break;
      }

      case 'attack': {
        // Twin-Gust Exhale Thrust & Crescent Tail Follow-Through:
        // Early release frame thrusts chest & muzzle forward to expel twin cyan-gold wind blades, then sweeps through!
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const gustBurst = u < 0.38 ? Math.sin((u / 0.38) * Math.PI) : 0;

        const smoothSpin = u * u * u * (u * (u * 6 - 15) + 10);
        const spinAngle = sign * smoothSpin * Math.PI * 2;
        const sweepEnv = Math.sin(u * Math.PI);
        const hopEnv = Math.pow(sweepEnv, 0.85);

        limbSpinYaw = spinAngle;

        b.body_pelvis.position.set(
          0,
          rest.body_pelvis.y + (useVerticalArc ? hopEnv * cfg.spinHopApexY : 0) - 0.022 * gustBurst,
          THREE.MathUtils.lerp(rest.body_pelvis.z, -0.02, sweepEnv) + 0.068 * gustBurst
        );
        b.body_pelvis.rotation.x = 0.18 * gustBurst;
        b.body_pelvis.rotation.y = spinAngle;
        b.body_pelvis.rotation.z = -sign * 0.16 * sweepEnv;

        b.spine_chest.rotation.y = sign * 0.30 * sweepEnv;
        b.spine_chest.rotation.x = 0.10 * sweepEnv + 0.22 * gustBurst;
        b.neck.rotation.x = 0.14 * gustBurst;
        b.head.rotation.x = -0.10 * gustBurst;
        b.head.rotation.y = sign * 0.24 * sweepEnv;
        b.jaw.rotation.x = 0.26 * sweepEnv + 0.56 * gustBurst;

        b.nape_leaf_l.rotation.z = 0.28 * sweepEnv;
        b.nape_leaf_r.rotation.z = -0.28 * sweepEnv;

        b.tail_base.rotation.x = cfg.tailFlattenPitchRad * sweepEnv;
        b.tail_base.rotation.y = -sign * cfg.tailArcCurveRad * sweepEnv;
        b.tail_mid.rotation.x = -0.22 * sweepEnv;
        b.tail_mid.rotation.y = -sign * cfg.tailArcCurveRad * 0.78 * sweepEnv;
        b.tail_tip.rotation.y = -sign * cfg.tailArcCurveRad * 0.58 * sweepEnv;

        const cosS = Math.cos(spinAngle);
        const sinS = Math.sin(spinAngle);
        const rotateXZ = (lx: number, lz: number, out: THREE.Vector3, liftScale: number) => {
          out.x = lx * cosS + lz * sinS;
          out.z = -lx * sinS + lz * cosS;
          out.y = ankleY + hopEnv * cfg.spinHopApexY * liftScale;
        };

        const rExpand = cfg.pawSwipeRadius * sweepEnv;
        rotateXZ(prop.stanceFrontX + rExpand * 0.55, prop.stanceFrontZ + rExpand * 0.35, targetFL, 0.92);
        rotateXZ(-prop.stanceFrontX - rExpand * 0.55, prop.stanceFrontZ + rExpand * 0.35, targetFR, 0.92);
        rotateXZ(prop.stanceHindX + rExpand * 0.25, prop.stanceHindZ - rExpand * 0.15, targetHL, 0.55);
        rotateXZ(-prop.stanceHindX - rExpand * 0.25, prop.stanceHindZ - rExpand * 0.15, targetHR, 0.55);

        poleFL.set(sinS * -1.0, 0.14, cosS * -1.0);
        poleFR.set(sinS * -1.0, 0.14, cosS * -1.0);
        poleHL.set(sinS * -1.0, 0.16, cosS * -1.0);
        poleHR.set(sinS * -1.0, 0.16, cosS * -1.0);
        pawRotFL.yaw = spinAngle + 0.08;
        pawRotFR.yaw = spinAngle - 0.08;
        pawRotHL.yaw = spinAngle + 0.06;
        pawRotHR.yaw = spinAngle - 0.06;
        pawRotFL.pitch = hopEnv * 0.28;
        pawRotFR.pitch = hopEnv * 0.28;
        break;
      }

      case 'attackFlankPounce': {
        // Boss Move 2: Flank Arc Double-Paw Pounce (侧翼跃弧双爪拍)
        const cfg = this.spec.clips.attackFlankPounce;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < 0.22) {
          const wu = u / 0.22;
          const ease = wu * wu * (3 - 2 * wu);
          b.body_pelvis.position.set(
            -sign * 0.045 * ease,
            rest.body_pelvis.y - 0.068 * ease,
            rest.body_pelvis.z - 0.032 * ease
          );
          b.body_pelvis.rotation.z = sign * 0.14 * ease;
          b.spine_chest.rotation.x = 0.12 * ease;
          b.tail_base.rotation.x = -0.24 * ease;
        } else if (u < 0.68) {
          const au = (u - 0.22) / 0.46;
          const leapArc = Math.sin(au * Math.PI);
          const liftY = useVerticalArc ? leapArc * cfg.leapApexY : 0;
          const flankX = sign * Math.sin(au * Math.PI) * cfg.flankArcX;

          b.body_pelvis.position.set(
            flankX,
            rest.body_pelvis.y + liftY,
            rest.body_pelvis.z + Math.sin(au * Math.PI) * 0.085
          );
          b.body_pelvis.rotation.x = THREE.MathUtils.lerp(-0.24, 0.28, au);
          b.body_pelvis.rotation.z = -sign * cfg.bankRollRad * leapArc;
          b.spine_chest.rotation.x = THREE.MathUtils.lerp(-0.14, 0.20, au);

          b.head.rotation.x = 0.12 * leapArc;
          b.jaw.rotation.x = 0.28 * leapArc;
          b.nape_leaf_l.rotation.x = -0.26 * leapArc;
          b.nape_leaf_r.rotation.x = -0.26 * leapArc;

          b.tail_base.rotation.x = -0.32 * leapArc;
          b.tail_mid.rotation.x = 0.24 * leapArc;
          b.tail_tip.rotation.y = -sign * 0.25 * leapArc;

          const clapSweep = Math.sin(au * Math.PI);
          const clapConverge = au > 0.45 ? Math.sin(((au - 0.45) / 0.55) * Math.PI) : 0;
          targetFL.set(
            flankX + prop.stanceFrontX * (1 + 0.35 * clapSweep - 0.48 * clapConverge),
            ankleY + liftY * 0.85 + Math.sin(au * Math.PI * 0.85) * 0.075,
            prop.stanceFrontZ + cfg.pawClapReachZ * clapSweep
          );
          targetFR.set(
            flankX - prop.stanceFrontX * (1 + 0.35 * clapSweep - 0.48 * clapConverge),
            ankleY + liftY * 0.85 + Math.sin(au * Math.PI * 0.85) * 0.075,
            prop.stanceFrontZ + cfg.pawClapReachZ * clapSweep
          );
          pawRotFL.pitch = 0.45 * clapSweep;
          pawRotFR.pitch = 0.45 * clapSweep;

          targetHL.set(flankX + prop.stanceHindX, ankleY + liftY * 0.68, prop.stanceHindZ - 0.05 * leapArc);
          targetHR.set(flankX - prop.stanceHindX, ankleY + liftY * 0.68, prop.stanceHindZ - 0.05 * leapArc);
          pawRotHL.pitch = 0.38 * leapArc;
          pawRotHR.pitch = 0.38 * leapArc;
        } else {
          const lu = (u - 0.68) / 0.32;
          const absorb = Math.sin(lu * Math.PI);
          b.body_pelvis.position.y = rest.body_pelvis.y + cfg.landCrouchY * absorb;
          b.spine_chest.rotation.x = 0.14 * absorb;
          b.head.rotation.x = -0.10 * absorb;
          b.nape_leaf_l.rotation.x = 0.22 * absorb;
          b.nape_leaf_r.rotation.x = 0.22 * absorb;
          b.tail_base.rotation.x = 0.18 * absorb;

          targetFL.z = prop.stanceFrontZ + 0.032 * (1 - lu);
          targetFR.z = prop.stanceFrontZ + 0.032 * (1 - lu);
        }
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const imp = Math.sin(Math.pow(u, 0.62) * Math.PI);

        b.body_pelvis.position.set(
          sign * 0.034 * imp,
          rest.body_pelvis.y - 0.058 * imp,
          rest.body_pelvis.z + cfg.slideBackZ * 0.72 * imp
        );
        b.body_pelvis.rotation.y = sign * cfg.twistYawRad * 0.55 * imp;
        b.body_pelvis.rotation.z = -sign * cfg.recoilRollRad * imp;
        b.body_pelvis.rotation.x = -0.14 * imp;

        b.spine_chest.rotation.y = sign * cfg.twistYawRad * 0.45 * imp;
        b.head.rotation.y = sign * 0.28 * imp;
        b.head.rotation.x = -0.16 * imp;
        b.jaw.rotation.x = 0.30 * imp;

        b.ear_l.rotation.z = -cfg.earFoldRad * imp;
        b.ear_r.rotation.z = cfg.earFoldRad * imp;
        b.ear_l.rotation.x = -0.30 * imp;
        b.ear_r.rotation.x = -0.30 * imp;

        b.collar_back.rotation.x = -cfg.collarFlareRad * imp;
        b.nape_leaf_l.rotation.z = -0.44 * imp;
        b.nape_leaf_r.rotation.z = 0.44 * imp;

        b.tail_base.rotation.x = -0.28 * imp;
        b.tail_base.rotation.y = -sign * 0.38 * imp;
        b.tail_mid.rotation.y = -sign * 0.28 * imp;

        targetFL.x += (0.016 + sign * 0.022) * imp;
        targetFR.x += (-0.016 + sign * 0.022) * imp;
        targetFL.z += cfg.slideBackZ * 0.45 * imp;
        targetFR.z += cfg.slideBackZ * 0.45 * imp;
        break;
      }

      case 'guardBreak': {
        const cfg = this.spec.clips.guardBreak;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const openEase = u < 0.20 ? 1 - Math.pow(1 - u / 0.20, 2.5) : 1.0;
        const dizzy = Math.sin(timeSec * cfg.dizzySwayHz * Math.PI * 2) * openEase;

        b.body_pelvis.position.set(
          dizzy * 0.018,
          rest.body_pelvis.y + cfg.sprawlDropY * openEase,
          rest.body_pelvis.z - 0.018 * openEase
        );
        b.body_pelvis.rotation.x = 0.10 * openEase;
        b.spine_chest.position.y = rest.spine_chest.y - 0.022 * openEase;
        b.spine_chest.rotation.x = 0.14 * openEase;
        b.spine_chest.rotation.z = dizzy * 0.06;

        b.neck.rotation.x = 0.22 * openEase;
        b.head.rotation.x = 0.18 * openEase;
        b.head.rotation.y = dizzy * 0.18;
        b.head.rotation.z = dizzy * 0.14;
        b.jaw.rotation.x = 0.24 * openEase;
        b.ear_l.rotation.z = -0.58 * openEase;
        b.ear_r.rotation.z = 0.58 * openEase;

        // Peel wide open twin olive-green nape leaves & dorsal white petals!
        b.nape_leaf_l.rotation.z = -cfg.napeLeafOpenRad * openEase;
        b.nape_leaf_l.rotation.x = 0.54 * openEase;
        b.nape_leaf_r.rotation.z = cfg.napeLeafOpenRad * openEase;
        b.nape_leaf_r.rotation.x = 0.54 * openEase;
        b.collar_back.rotation.x = cfg.collarPeelBackRad * openEase;

        const corePulse = 1 + Math.sin(timeSec * 14) * 0.07 * openEase;
        b.weak_core.visible = openEase > 0.02;
        b.weak_core.position.y = rest.weak_core.y + cfg.weakCoreLiftY * openEase;
        b.weak_core.position.z = rest.weak_core.z + 0.018 * openEase;
        b.weak_core.rotation.y = timeSec * 3.2;
        b.weak_core.scale.setScalar(THREE.MathUtils.lerp(0.50, cfg.weakCoreOpenScale, openEase) * corePulse);

        b.tail_base.rotation.x = -0.76 * openEase;
        b.tail_mid.rotation.x = -0.18 * openEase;
        b.tail_tip.rotation.y = dizzy * 0.16;

        targetFL.set(prop.stanceFrontX + 0.052 * openEase, ankleY, prop.stanceFrontZ + 0.046 * openEase);
        targetFR.set(-prop.stanceFrontX - 0.052 * openEase, ankleY, prop.stanceFrontZ + 0.046 * openEase);
        targetHL.set(prop.stanceHindX + 0.048 * openEase, ankleY, prop.stanceHindZ - 0.036 * openEase);
        targetHR.set(-prop.stanceHindX - 0.048 * openEase, ankleY, prop.stanceHindZ - 0.036 * openEase);
        poleFL.set(0.10 + 0.65 * openEase, 0.12 + 0.36 * openEase, -1.0 + 0.45 * openEase);
        poleFR.set(-0.10 - 0.65 * openEase, 0.12 + 0.36 * openEase, -1.0 + 0.45 * openEase);
        poleHL.set(0.10 + 0.60 * openEase, 0.14 + 0.34 * openEase, -1.0 + 0.40 * openEase);
        poleHR.set(-0.10 - 0.60 * openEase, 0.14 + 0.34 * openEase, -1.0 + 0.40 * openEase);
        pawRotFL.yaw = 0.24 * openEase;
        pawRotFR.yaw = -0.24 * openEase;
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const closeOpen = Math.pow(Math.max(0, 1 - u / 0.25), 2.0);
        const standRemain = Math.pow(1 - u, 2.2);
        const damp = Math.exp(-cfg.dampingDecay * timeSec);
        const shake = Math.sin(timeSec * cfg.shakeRollHz * Math.PI * 2) * cfg.shakeRollAmpRad * damp;
        // Damped downward-settle bounce so all 4 paws remain 100% planted on y = 0 while shaking off stagger!
        const settleDip = Math.abs(Math.sin(u * Math.PI * 2)) * cfg.springBounceY * damp * 0.45;

        b.body_pelvis.position.y = rest.body_pelvis.y - 0.095 * standRemain - settleDip;
        b.body_pelvis.rotation.z = shake * 0.38;
        b.spine_chest.rotation.z = shake * 0.68;
        b.head.rotation.z = -shake * 1.05;

        b.nape_leaf_l.rotation.z = -1.12 * closeOpen + shake * 0.3;
        b.nape_leaf_r.rotation.z = 1.12 * closeOpen + shake * 0.3;
        b.collar_back.rotation.x = -1.18 * closeOpen;
        b.weak_core.visible = closeOpen > 0.015;
        b.weak_core.position.y = rest.weak_core.y + 0.185 * closeOpen;
        b.weak_core.scale.setScalar(THREE.MathUtils.lerp(0.50, 1.40, closeOpen));

        b.tail_base.rotation.x = -0.62 * closeOpen;
        b.tail_base.rotation.y = shake * 0.7;
        b.tail_mid.rotation.y = -shake * 0.6;

        targetFL.x = prop.stanceFrontX + 0.045 * closeOpen;
        targetFR.x = -prop.stanceFrontX - 0.045 * closeOpen;
        targetHL.x = prop.stanceHindX + 0.040 * closeOpen;
        targetHR.x = -prop.stanceHindX - 0.040 * closeOpen;
        break;
      }

      case 'defeat': {
        // Exhausted curled fox rest on the ground: belly & chest lower peacefully close to y = 0 (strictly y >= 0!),
        // four white paws tucked forward/outward softly on y = 0, crescent tail curled down beside the flank!
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.5);

        b.body_pelvis.position.set(
          sign * 0.032 * ease,
          rest.body_pelvis.y + cfg.curlDropY * ease,
          rest.body_pelvis.z - 0.015 * ease
        );
        b.body_pelvis.rotation.z = sign * cfg.curlSideRollRad * ease;
        b.body_pelvis.rotation.y = sign * 0.24 * ease;
        b.body_pelvis.rotation.x = 0.02 * ease;

        b.spine_chest.position.y = rest.spine_chest.y - 0.010 * ease;
        b.spine_chest.rotation.y = sign * 0.24 * ease;
        b.spine_chest.rotation.z = sign * 0.10 * ease;
        b.spine_chest.rotation.x = -0.10 * ease; // keeps front chest bib petals cleanly above y >= 0.008m!

        b.neck.rotation.x = 0.12 * ease;
        b.neck.rotation.y = sign * 0.26 * ease;
        b.head.rotation.x = 0.04 * ease;
        b.head.rotation.z = sign * 0.18 * ease;
        b.ear_l.rotation.z = -0.52 * ease;
        b.ear_r.rotation.z = 0.52 * ease;
        b.ear_l.rotation.x = -0.22 * ease;
        b.ear_r.rotation.x = -0.22 * ease;

        b.nape_leaf_l.rotation.x = -0.28 * ease;
        b.nape_leaf_r.rotation.x = -0.28 * ease;

        // Crescent tail curls gently down around the flank just above y = 0.02m
        b.tail_base.rotation.x = cfg.tailRestDropRad * ease;
        b.tail_base.rotation.y = sign * 0.88 * ease;
        b.tail_base.rotation.z = -sign * 0.24 * ease;
        b.tail_mid.rotation.x = 0.36 * ease;
        b.tail_mid.rotation.y = sign * 0.56 * ease;
        b.tail_tip.rotation.x = 0.22 * ease;
        b.tail_tip.rotation.y = sign * 0.36 * ease;

        targetFL.set(prop.stanceFrontX + cfg.pawSplayX * ease, ankleY, prop.stanceFrontZ + 0.095 * ease);
        targetFR.set(-prop.stanceFrontX - cfg.pawSplayX * 0.4 * ease, ankleY, prop.stanceFrontZ + 0.088 * ease);
        targetHL.set(prop.stanceHindX + cfg.pawSplayX * ease, ankleY, prop.stanceHindZ - 0.048 * ease);
        targetHR.set(-prop.stanceHindX - cfg.pawSplayX * ease, ankleY, prop.stanceHindZ - 0.062 * ease);
        poleFL.set(0.10 + 0.85 * ease, 0.12 + 0.68 * ease, -1.0 + 0.72 * ease);
        poleFR.set(-0.10 - 0.85 * ease, 0.12 + 0.68 * ease, -1.0 + 0.72 * ease);
        poleHL.set(0.10 + 0.85 * ease, 0.14 + 0.62 * ease, -1.0 + 0.65 * ease);
        poleHR.set(-0.10 - 0.85 * ease, 0.14 + 0.62 * ease, -1.0 + 0.65 * ease);
        pawRotFL.yaw = 0.22 * ease;
        pawRotFR.yaw = -0.14 * ease;
        pawRotHL.yaw = 0.24 * ease;
        pawRotHR.yaw = -0.24 * ease;
        break;
      }
    }

    this.root.updateWorldMatrix(true, true);

    this.solveTwoBoneLimbIK(
      b.spine_chest,
      b.leg_fl_upper,
      b.leg_fl_lower,
      b.paw_fl,
      prop.foreUpperLength,
      prop.foreLowerLength,
      targetFL,
      poleFL,
      pawRotFL,
      limbSpinYaw
    );
    this.solveTwoBoneLimbIK(
      b.spine_chest,
      b.leg_fr_upper,
      b.leg_fr_lower,
      b.paw_fr,
      prop.foreUpperLength,
      prop.foreLowerLength,
      targetFR,
      poleFR,
      pawRotFR,
      limbSpinYaw
    );
    this.solveTwoBoneLimbIK(
      b.body_pelvis,
      b.leg_hl_upper,
      b.leg_hl_lower,
      b.paw_hl,
      prop.hindUpperLength,
      prop.hindLowerLength,
      targetHL,
      poleHL,
      pawRotHL,
      limbSpinYaw
    );
    this.solveTwoBoneLimbIK(
      b.body_pelvis,
      b.leg_hr_upper,
      b.leg_hr_lower,
      b.paw_hr,
      prop.hindUpperLength,
      prop.hindLowerLength,
      targetHR,
      poleHR,
      pawRotHR,
      limbSpinYaw
    );
  }

  public getSocketWorldPosition(socket: GoldFoxSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createGoldFoxRig(customSpec?: Partial<GoldFoxAssetSpec>): GoldFoxRig {
  return new GoldFoxRig(customSpec);
}
