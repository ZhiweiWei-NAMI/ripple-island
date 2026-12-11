import * as THREE from 'three';
import {
  COMPASS_YAW_RAD,
  DEFAULT_SPEC,
  THREAD_REST_LENGTH,
  Z_FORWARD,
  createPaperMaterial,
  type AkeHermitAssetSpec,
  type AkeHermitBoneName,
  type AkeHermitClipName,
  type AkeHermitSocketName,
  type CompassDirection8,
  type PlayClipOptions,
  type RigBudgetStats,
  type SkinnedPartSlice,
  type SplitPartBuckets,
  type SurfaceFeedbackState,
  type SurfaceUniforms
} from './AkeHermitTypes.ts';
import {
  buildArtisanGlassesGeometry,
  buildCardstockCutoutBuckets,
  buildCrabHeadGeometry,
  buildCrabThoraxGeometry,
  buildDynamicThreadGeometry,
  buildEyestalkGeometry,
  buildLoftedPapercraftTube,
  buildMittenPincerThumbGeometry,
  buildPlumpMittenClawGeometry,
  buildShellOrigamiCollarGeometry,
  buildSideSpiralVoluteMassGeometry,
  buildSpiralConchShellGeometry,
  buildSpoolPouchGeometry,
  buildTransverseSewingNeedleGeometry,
  buildWalkingLegsBankGeometry,
  mergeNonIndexedAndDispose,
  smoothStepRange
} from './AkeHermitGeometry.ts';

export {
  COMPASS_YAW_RAD,
  type AkeHermitAssetSpec,
  type AkeHermitBoneName,
  type AkeHermitClipName,
  type AkeHermitSocketName,
  type CompassDirection8,
  type PlayClipOptions,
  type RigBudgetStats,
  type SkinnedPartSlice,
  type SurfaceFeedbackState
};

export class AkeHermitRig {
  public readonly spec: AkeHermitAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<AkeHermitBoneName, THREE.Bone>;
  public readonly sockets: Record<AkeHermitSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly skinnedMesh: THREE.SkinnedMesh;
  public readonly skeleton: THREE.Skeleton;
  public readonly partSlices: ReadonlyArray<SkinnedPartSlice>;

  private readonly orderedBones: THREE.Bone[] = [];
  private readonly boneIndexMap: Record<AkeHermitBoneName, number>;
  private readonly restBonePositions: Record<AkeHermitBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;

  private activeClip: AkeHermitClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;
  private dialogueWaveMix = 0;
  private dialogueWaveTimeSec = 0;

  constructor(customSpec?: Partial<AkeHermitAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as AkeHermitAssetSpec)
      : DEFAULT_SPEC;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    // Friendly NPC: uTelegraph and uHitFlash strictly default to 0 (no enemy orange telegraph on friendly NPCs)
    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, {
      flatShading: true,
      roughness: 0.90,
      cacheKey: 'ake_hermit_surface_v1'
    });
    this.surfaceMaterial.name = 'ake_hermit_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, {
      flatShading: false,
      roughness: 0.94,
      cacheKey: 'ake_hermit_cut_edge_v1'
    });
    this.cutEdgeMaterial.name = 'ake_hermit_paper_cut_edge';

    const boneMap = {} as Record<AkeHermitBoneName, THREE.Bone>;
    const restMap = {} as Record<AkeHermitBoneName, THREE.Vector3>;
    const idxMap = {} as Record<AkeHermitBoneName, number>;

    for (let i = 0; i < this.spec.bones.length; i++) {
      const bDef = this.spec.bones[i];
      const bName = bDef.name as AkeHermitBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;
      idxMap[bName] = i;
      this.orderedBones.push(bone);

      if (bDef.parent) {
        boneMap[bDef.parent as AkeHermitBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;
    this.boneIndexMap = idxMap;

    const socketMap = {} as Record<AkeHermitSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as AkeHermitSocketName;
      const anchor = new THREE.Object3D();
      anchor.name = `socket_${sName}`;
      anchor.position.set(sDef.offset[0], sDef.offset[1], sDef.offset[2]);
      this.bones[sDef.bone].add(anchor);
      socketMap[sName] = anchor;
    }
    this.sockets = socketMap;

    // Update bind-pose bone world matrices at pure rest pose (identity rotations/scales) before building merged SkinnedMesh
    this.root.updateMatrixWorld(true);
    const { mergedGeometry, slices } = this.buildBatchedSkinnedGeometry();
    this.partSlices = slices;

    this.skeleton = new THREE.Skeleton(this.orderedBones);
    this.skinnedMesh = new THREE.SkinnedMesh(mergedGeometry, [this.surfaceMaterial, this.cutEdgeMaterial]);
    this.skinnedMesh.name = 'ake_hermit_skinned_papercraft';
    this.skinnedMesh.castShadow = true;
    this.skinnedMesh.receiveShadow = true;
    this.skinnedMesh.frustumCulled = false;

    this.root.add(this.skinnedMesh);
    this.root.updateMatrixWorld(true);
    this.skinnedMesh.bind(this.skeleton, new THREE.Matrix4());

    this.sampleClip('idle', 0);
  }

  private buildBatchedSkinnedGeometry(): {
    mergedGeometry: THREE.BufferGeometry;
    slices: SkinnedPartSlice[];
  } {
    const p = this.spec.palette;
    const prop = this.spec.proportions;

    interface PendingChunk {
      name: string;
      boneName: AkeHermitBoneName;
      boneIndex: number;
      materialGroup: 0 | 1;
      pos: Float32Array;
      norm: Float32Array;
      col: Float32Array;
    }

    const group0Chunks: PendingChunk[] = [];
    const group1Chunks: PendingChunk[] = [];

    const registerGeom = (
      name: string,
      boneName: AkeHermitBoneName,
      geom: THREE.BufferGeometry | null,
      materialGroup: 0 | 1,
      localOffset?: [number, number, number],
      localEuler?: [number, number, number]
    ) => {
      if (!geom) return;
      const boneIdx = this.boneIndexMap[boneName];
      const boneBindMat = this.bones[boneName].matrixWorld.clone();

      const localMat = new THREE.Matrix4();
      if (localOffset || localEuler) {
        const pos = new THREE.Vector3(...(localOffset ?? [0, 0, 0]));
        const quat = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(...(localEuler ?? [0, 0, 0]), 'XYZ')
        );
        localMat.compose(pos, quat, new THREE.Vector3(1, 1, 1));
      }
      const partBindMat = boneBindMat.multiply(localMat);
      const normalMat = new THREE.Matrix3().getNormalMatrix(partBindMat);

      const pAttr = geom.getAttribute('position');
      const nAttr = geom.getAttribute('normal');
      const cAttr = geom.getAttribute('color');
      const count = pAttr.count;

      const posOut = new Float32Array(count * 3);
      const normOut = new Float32Array(count * 3);
      const colOut = new Float32Array(count * 3);

      const v = new THREE.Vector3();
      const n = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(pAttr, i).applyMatrix4(partBindMat);
        posOut[i * 3] = v.x;
        posOut[i * 3 + 1] = v.y;
        posOut[i * 3 + 2] = v.z;

        n.fromBufferAttribute(nAttr, i).applyMatrix3(normalMat).normalize();
        normOut[i * 3] = n.x;
        normOut[i * 3 + 1] = n.y;
        normOut[i * 3 + 2] = n.z;

        colOut[i * 3] = cAttr.getX(i);
        colOut[i * 3 + 1] = cAttr.getY(i);
        colOut[i * 3 + 2] = cAttr.getZ(i);
      }

      // Immediately dispose temporary sub-geometry so zero unreferenced BufferGeometries remain in memory
      geom.dispose();

      const chunk: PendingChunk = {
        name,
        boneName,
        boneIndex: boneIdx,
        materialGroup,
        pos: posOut,
        norm: normOut,
        col: colOut
      };
      if (materialGroup === 0) group0Chunks.push(chunk);
      else group1Chunks.push(chunk);
    };

    const registerCutout = (
      name: string,
      boneName: AkeHermitBoneName,
      buckets: SplitPartBuckets,
      localOffset?: [number, number, number],
      localEuler?: [number, number, number]
    ) => {
      registerGeom(name, boneName, buckets.surfaceGeom, 0, localOffset, localEuler);
      registerGeom(`${name}_edge`, boneName, buckets.cutEdgeGeom, 1, localOffset, localEuler);
    };

    // 1. Obliquely-striped spiral conch shell + wide folded origami hood collar + solid beveled spiral volutes
    registerGeom('part_shell_spiral_body', 'shell_spiral', buildSpiralConchShellGeometry(this.spec), 0);
    registerGeom('part_shell_origami_collar', 'shell_spiral', buildShellOrigamiCollarGeometry(this.spec), 0);
    registerGeom('part_shell_whorl_r', 'shell_spiral', buildSideSpiralVoluteMassGeometry(this.spec, 1, 6, 1.0), 0);
    registerGeom('part_shell_whorl_l', 'shell_spiral', buildSideSpiralVoluteMassGeometry(this.spec, -1, 4, 0.82), 0);

    // 2. Low-slung warm terracotta crab thorax + connected smoky-plum V-collar robe lapels + right-waist spool pouch
    registerGeom('part_crab_thorax', 'body_core', buildCrabThoraxGeometry(this.spec), 0);

    const colPlum = new THREE.Color(p.apronPlumStrap);
    // Strict CCW 2D contour seated cleanly above the apron waist sash and below peek eyestalks (0 intersections!)
    const lapelPtsL: Array<[number, number]> = [
      [-0.015, -0.019],
      [0.013, -0.019],
      [0.008, 0.021],
      [-0.018, 0.018]
    ];
    const lapelPtsR: Array<[number, number]> = [
      [-0.013, -0.019],
      [0.015, -0.019],
      [0.018, 0.018],
      [-0.008, 0.021]
    ];
    registerCutout(
      'part_apron_strap_l',
      'apron_flap',
      buildCardstockCutoutBuckets(lapelPtsL, 0.006, () => colPlum, p.paperWhiteEdge),
      [-0.092, 0.014, -0.015],
      [-0.22, -0.34, -0.36]
    );
    registerCutout(
      'part_apron_strap_r',
      'apron_flap',
      buildCardstockCutoutBuckets(lapelPtsR, 0.006, () => colPlum, p.paperWhiteEdge),
      [0.092, 0.014, -0.015],
      [-0.22, 0.34, 0.36]
    );

    // Mounted on apron_flap lower-right waist flank: completely clear beneath arm_upper_r and ahead of legs_bank_r & shell!
    registerGeom(
      'part_right_spool_pouch',
      'apron_flap',
      buildSpoolPouchGeometry(this.spec),
      0,
      [0.088, -0.058, 0.000],
      [-0.10, 0.26, -0.26]
    );

    // 3. Peeking crab head + gentle dark-brown ω origami smile (no white teeth border!) + curved white eyebrows + 10-gon brass spectacles
    registerGeom('part_crab_head', 'head_peek', buildCrabHeadGeometry(this.spec), 0);

    const colSmile = new THREE.Color(p.crabSmileInk);
    const smilePtsCCW: Array<[number, number]> = [
      [-0.027, 0.009],
      [-0.012, -0.005],
      [0.012, -0.005],
      [0.027, 0.009],
      [0.020, 0.014],
      [0.009, 0.002],
      [-0.009, 0.002],
      [-0.020, 0.014]
    ];
    registerCutout(
      'part_craftsman_smile',
      'head_peek',
      buildCardstockCutoutBuckets(
        smilePtsCCW,
        0.005,
        () => colSmile,
        p.crabSmileEdge ?? p.crabTerracottaShade,
        false
      ),
      [0, 0.016, 0.096],
      [-0.08, 0, 0]
    );

    const colBrow = new THREE.Color(p.paperWhiteEdge);
    // Gently arched friendly 6-point warm-white eyebrows (strict CCW)
    const browPtsCCW: Array<[number, number]> = [
      [-0.024, -0.007],
      [0.0, -0.003],
      [0.024, -0.007],
      [0.021, 0.007],
      [0.0, 0.011],
      [-0.021, 0.007]
    ];
    registerCutout(
      'part_eyebrow_l',
      'head_peek',
      buildCardstockCutoutBuckets(browPtsCCW, 0.006, () => colBrow, p.paperWhiteEdge),
      [-0.047, 0.118, 0.092],
      [-0.10, -0.16, 0.15]
    );
    registerCutout(
      'part_eyebrow_r',
      'head_peek',
      buildCardstockCutoutBuckets(browPtsCCW, 0.006, () => colBrow, p.paperWhiteEdge),
      [0.047, 0.118, 0.092],
      [-0.10, 0.16, -0.15]
    );

    registerGeom('part_artisan_glasses', 'head_peek', buildArtisanGlassesGeometry(this.spec), 0);

    // 4. Independent upright movable eyestalks
    registerGeom('part_eyestalk_l', 'eyestalk_l', buildEyestalkGeometry(this.spec), 0);
    registerGeom('part_eyestalk_r', 'eyestalk_r', buildEyestalkGeometry(this.spec), 0);

    // 5. Pure oatmeal-linen craftsman apron + smoky-plum waist sash + front pocket (all strict CCW contours)
    const colApron = new THREE.Color(p.apronOatmealLinen);
    const colApronShade = new THREE.Color(p.apronLinenShade);
    const apronPtsCCW: Array<[number, number]> = [
      [-0.076, -0.094],
      [0.0, -0.106],
      [0.076, -0.094],
      [0.068, 0.018],
      [-0.068, 0.018]
    ];
    registerCutout(
      'part_oatmeal_apron',
      'apron_flap',
      buildCardstockCutoutBuckets(apronPtsCCW, prop.paperEdgeThickness, () => colApron, p.paperWhiteEdge),
      [0, 0, 0],
      [-0.14, 0, 0]
    );

    const sashPtsCCW: Array<[number, number]> = [
      [-0.082, -0.010],
      [0.082, -0.010],
      [0.082, 0.010],
      [-0.082, 0.010]
    ];
    registerCutout(
      'part_apron_waist_sash',
      'apron_flap',
      buildCardstockCutoutBuckets(sashPtsCCW, 0.006, () => colPlum, p.paperWhiteEdge),
      [0, 0.010, 0.006],
      [-0.14, 0, 0]
    );

    const pocketPtsCCW: Array<[number, number]> = [
      [-0.032, -0.022],
      [0.032, -0.022],
      [0.035, 0.016],
      [-0.035, 0.016]
    ];
    registerCutout(
      'part_apron_pocket',
      'apron_flap',
      buildCardstockCutoutBuckets(pocketPtsCCW, 0.005, () => colApronShade, p.paperWhiteEdge),
      [0, -0.048, 0.012],
      [-0.14, 0, 0]
    );

    // 6. Watertight upper crab arms + plump mitten claws + movable thumbs + zero-clipping transverse needle + dynamic thread
    const colArmTop = new THREE.Color(p.crabTerracottaMain);
    const colArmShade = new THREE.Color(p.crabTerracottaShade);
    const buildClosedUpperArm = (endOffset: [number, number, number]): THREE.BufferGeometry =>
      buildLoftedPapercraftTube(
        [
          { center: new THREE.Vector3(0, 0, -0.010), rx: 0.0, ry: 0.0 },
          { center: new THREE.Vector3(endOffset[0] * 0.35, endOffset[1] * 0.35 + 0.004, endOffset[2] * 0.35), rx: 0.028, ry: 0.027 },
          { center: new THREE.Vector3(endOffset[0] * 0.88, endOffset[1] * 0.88, endOffset[2] * 0.88), rx: 0.025, ry: 0.024 },
          { center: new THREE.Vector3(endOffset[0], endOffset[1], endOffset[2] + 0.004), rx: 0.0, ry: 0.0 }
        ],
        5,
        { bandColorFn: (_b, _s, center) => (center.y > -0.002 ? colArmTop : colArmShade) }
      );

    registerGeom('part_arm_upper_l', 'arm_l', buildClosedUpperArm([-0.052, -0.008, 0.090]), 0);
    registerGeom('part_arm_upper_r', 'arm_r', buildClosedUpperArm([0.052, -0.010, 0.090]), 0);

    registerGeom('part_mitten_claw_l', 'claw_l', buildPlumpMittenClawGeometry(this.spec, 'L'), 0);
    registerGeom('part_mitten_pincer_l', 'pincer_l', buildMittenPincerThumbGeometry(this.spec, 'L'), 0);
    registerGeom('part_sewing_needle', 'claw_l', buildTransverseSewingNeedleGeometry(this.spec), 0);
    registerGeom('part_dynamic_thread', 'needle_hold', buildDynamicThreadGeometry(this.spec), 0);

    registerGeom('part_mitten_claw_r', 'claw_r', buildPlumpMittenClawGeometry(this.spec, 'R'), 0);
    registerGeom('part_mitten_pincer_r', 'pincer_r', buildMittenPincerThumbGeometry(this.spec, 'R'), 0);

    // 7. Six sturdy curved origami walking legs resting flush at world y = 0.000m
    registerGeom('part_walking_legs_l', 'legs_bank_l', buildWalkingLegsBankGeometry(this.spec, -1), 0);
    registerGeom('part_walking_legs_r', 'legs_bank_r', buildWalkingLegsBankGeometry(this.spec, 1), 0);

    // Pack all chunks into a single two-group SkinnedMesh BufferGeometry (-> 2 Draw Calls!)
    const allChunks = [...group0Chunks, ...group1Chunks];
    let totalVerts = 0;
    let group0Verts = 0;
    let group1Verts = 0;
    for (const ch of group0Chunks) group0Verts += ch.pos.length / 3;
    for (const ch of group1Chunks) group1Verts += ch.pos.length / 3;
    totalVerts = group0Verts + group1Verts;

    const mergedPos = new Float32Array(totalVerts * 3);
    const mergedNorm = new Float32Array(totalVerts * 3);
    const mergedCol = new Float32Array(totalVerts * 3);
    const skinIndices = new Uint16Array(totalVerts * 4);
    const skinWeights = new Float32Array(totalVerts * 4);
    const slices: SkinnedPartSlice[] = [];

    let vCursor = 0;
    for (const ch of allChunks) {
      const vCount = ch.pos.length / 3;
      mergedPos.set(ch.pos, vCursor * 3);
      mergedNorm.set(ch.norm, vCursor * 3);
      mergedCol.set(ch.col, vCursor * 3);

      for (let i = 0; i < vCount; i++) {
        const base4 = (vCursor + i) * 4;
        skinIndices[base4] = ch.boneIndex;
        skinIndices[base4 + 1] = 0;
        skinIndices[base4 + 2] = 0;
        skinIndices[base4 + 3] = 0;

        skinWeights[base4] = 1.0;
        skinWeights[base4 + 1] = 0.0;
        skinWeights[base4 + 2] = 0.0;
        skinWeights[base4 + 3] = 0.0;
      }

      slices.push({
        name: ch.name,
        boneName: ch.boneName,
        boneIndex: ch.boneIndex,
        materialGroup: ch.materialGroup,
        vertexStart: vCursor,
        vertexCount: vCount
      });
      vCursor += vCount;
    }

    const mergedGeometry = new THREE.BufferGeometry();
    mergedGeometry.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
    mergedGeometry.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
    mergedGeometry.setAttribute('color', new THREE.BufferAttribute(mergedCol, 3));
    mergedGeometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    mergedGeometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    mergedGeometry.clearGroups();
    if (group0Verts > 0) mergedGeometry.addGroup(0, group0Verts, 0);
    if (group1Verts > 0) mergedGeometry.addGroup(group0Verts, group1Verts, 1);

    return { mergedGeometry, slices };
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[AkeHermitBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
    this.bones.arm_l.rotation.set(0.06, 0.14, 0.05);
    this.bones.claw_l.rotation.set(-0.06, 0.12, 0.0);
    this.bones.pincer_l.rotation.set(0.0, 0.0, 0.0);

    this.bones.arm_r.rotation.set(0.10, -0.20, -0.05);
    this.bones.claw_r.rotation.set(-0.04, -0.20, 0.0);
    this.bones.pincer_r.rotation.set(-0.14, 0.0, 0.0);
  }

  /**
   * Dynamically aims and stretches needle_hold (origin at the outer brass needle eye) so the warm-white sewing thread
   * connects tautly down to the front umbrella stitch spot during `stitch`, or drapes naturally in open air otherwise.
   */
  private updateDynamicThreadBone(mode: 'stitch' | 'idle' | 'free', stitchAnchorRoot?: THREE.Vector3): void {
    const b = this.bones;
    b.root_ground.updateWorldMatrix(true, true);

    const eyeWorld = new THREE.Vector3();
    b.needle_hold.getWorldPosition(eyeWorld);
    const eyeInRoot = b.root_ground.worldToLocal(eyeWorld.clone());

    let targetInRoot: THREE.Vector3;
    if (mode === 'stitch' && stitchAnchorRoot) {
      targetInRoot = stitchAnchorRoot;
    } else if (mode === 'idle') {
      targetInRoot = new THREE.Vector3(-0.085, 0.082, 0.275);
    } else {
      // Neat gravity-draped tail hanging outward-downward from the outer needle eye, completely clear of claw & legs
      targetInRoot = eyeInRoot.clone().add(new THREE.Vector3(-0.022, -0.074, 0.020));
    }

    const targetWorld = b.root_ground.localToWorld(targetInRoot.clone());
    const targetInClaw = b.claw_l.worldToLocal(targetWorld);
    const dirInClaw = targetInClaw.sub(b.needle_hold.position);
    const dist = THREE.MathUtils.clamp(dirInClaw.length(), 0.055, 0.36);

    if (dirInClaw.lengthSq() > 1e-10) {
      dirInClaw.normalize();
      b.needle_hold.quaternion.setFromUnitVectors(Z_FORWARD, dirInClaw);
    }
    b.needle_hold.scale.set(1, 1, dist / THREAD_REST_LENGTH);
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

  public setTelegraph(weight: number): void {
    this.setSurfaceFeedback({ telegraph: weight });
  }

  public setHitFlash(weight: number): void {
    this.setSurfaceFeedback({ hitFlash: weight });
  }

  public getTelegraph(): number {
    return this.uniforms.uTelegraph.value;
  }

  public getHitFlash(): number {
    return this.uniforms.uHitFlash.value;
  }

  public getActiveClip(): AkeHermitClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  private getClipConfig(clip: AkeHermitClipName): { durationSec: number; loop: boolean } {
    if (clip === 'wave') {
      return this.spec.clips.wave ?? { durationSec: 0.74, loop: true };
    }
    return this.spec.clips[clip];
  }

  public getClipDurationSec(clip: AkeHermitClipName = this.activeClip): number {
    return this.getClipConfig(clip).durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.getClipConfig(this.activeClip);
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: AkeHermitClipName, options?: PlayClipOptions): void {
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

  public updateDialogueGreeting(
    params: { talking: boolean; targetYawRad: number; defaultYawRad?: number },
    dtSec: number
  ): void {
    const dt = Math.max(0, dtSec);
    const defaultYaw = params.defaultYawRad ?? -0.25;
    const desiredYaw = params.talking ? params.targetYawRad : defaultYaw;
    const err = Math.atan2(Math.sin(desiredYaw - this.facingYawRad), Math.cos(desiredYaw - this.facingYawRad));
    const yawRate = params.talking ? 10.5 : 6.5;
    this.setFacingYaw(this.facingYawRad + err * (1 - Math.exp(-dt * yawRate)));

    const mixTarget = params.talking ? 1 : 0;
    this.dialogueWaveMix += (mixTarget - this.dialogueWaveMix) * (1 - Math.exp(-dt * (params.talking ? 11.5 : 8.5)));
    if (!params.talking && this.dialogueWaveMix < 0.0015) {
      this.dialogueWaveMix = 0;
      this.dialogueWaveTimeSec = 0;
      if (this.activeClip === 'wave') this.activeClip = 'idle';
      this.update(dt);
      return;
    }
    this.dialogueWaveTimeSec += dt;
    this.clipTimeSec += dt;
    this.sampleClip('idle', this.clipTimeSec);
    const wCfg = this.spec.clips.wave ?? {
      durationSec: 0.74,
      loop: true,
      raisePitchRad: -0.74,
      waveRollRad: 0.44,
      clawFollowRad: 0.28,
      nodPitchRad: 0.085
    };
    const m = this.dialogueWaveMix;
    const ph = (this.dialogueWaveTimeSec / wCfg.durationSec) * Math.PI * 2;
    const osc = Math.sin(ph);
    const lag = Math.sin(ph - 0.55);
    const nod = Math.sin(ph * 0.5);
    const b = this.bones;
    b.head_peek.rotation.x += (-0.06 + nod * wCfg.nodPitchRad) * m;
    b.head_peek.rotation.y += (osc * 0.05 + (params.talking ? err * 0.22 : 0)) * m;
    b.arm_r.rotation.order = 'YXZ';
    b.arm_r.rotation.x += wCfg.raisePitchRad * m;
    b.arm_r.rotation.y += (-0.12 + 0.18 * osc) * m;
    b.arm_r.rotation.z += (-0.32 + osc * wCfg.waveRollRad) * m;
    b.claw_r.rotation.z += lag * wCfg.clawFollowRad * m;
    b.claw_r.rotation.y += lag * 0.22 * m;
    b.pincer_r.rotation.x += (-0.22 - Math.max(0, osc) * 0.14) * m;
    this.updateDynamicThreadBone('free');
  }

  public getDialogueWaveMix(): number {
    return this.dialogueWaveMix;
  }

  public update(dtSec: number): void {
    const clipCfg = this.getClipConfig(this.activeClip);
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

  public sampleClip(clip: AkeHermitClipName, timeSec: number, options?: PlayClipOptions): void {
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

        b.body_core.position.y = rest.body_core.y + breath * cfg.breathLiftY;
        b.shell_spiral.rotation.x = Math.sin(phase - 0.45) * cfg.shellSwayRad;
        b.shell_spiral.rotation.z = Math.cos(phase - 0.6) * (cfg.shellSwayRad * 0.65);

        b.head_peek.rotation.x = Math.sin(phase + 0.3) * 0.028;
        b.head_peek.rotation.y = Math.sin(phase * 0.5) * 0.035;
        b.eyestalk_l.rotation.z = Math.sin(phase + 0.4) * cfg.eyestalkTiltRad;
        b.eyestalk_r.rotation.z = -Math.sin(phase + 0.7) * cfg.eyestalkTiltRad;
        b.eyestalk_l.rotation.x = Math.cos(phase) * (cfg.eyestalkTiltRad * 0.45);
        b.eyestalk_r.rotation.x = Math.cos(phase) * (cfg.eyestalkTiltRad * 0.45);

        b.apron_flap.rotation.x = -0.02 + Math.sin(phase - 0.4) * 0.026;

        b.arm_l.rotation.x += Math.sin(phase + 0.2) * cfg.clawMicroRad;
        b.claw_l.rotation.y += Math.cos(phase) * (cfg.clawMicroRad * 0.7);
        b.pincer_l.rotation.x = -Math.max(0, -Math.sin(phase)) * 0.04;

        b.arm_r.rotation.x += -Math.sin(phase + 0.5) * cfg.clawMicroRad;
        b.pincer_r.rotation.x = -0.14 - Math.max(0, Math.sin(phase)) * 0.06;

        this.updateDynamicThreadBone('idle');
        break;
      }

      case 'stitch': {
        const cfg = this.spec.clips.stitch;
        const t = ((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec;

        const prepWave =
          Math.sin((Math.min(t, 0.85) / 0.85) * Math.PI * 2) *
          (1 - smoothStepRange(t, 0.72, 0.90));

        const liftUp = smoothStepRange(t, 0.82, 1.36);
        const dropDown = smoothStepRange(t, 1.84, 2.34);
        const highPull = liftUp * (1 - dropDown);

        const peakAccent = Math.exp(-Math.pow((t - 1.42) / 0.20, 2));
        const highHoldWindow = smoothStepRange(t, 1.18, 1.32) * (1 - smoothStepRange(t, 1.72, 1.88));
        const tensionTremor = Math.sin((t - 1.2) * Math.PI * 16) * cfg.pullTensionTremorAmp * highHoldWindow;

        const rightSupport =
          smoothStepRange(t, 0.85, 1.20) * (1 - smoothStepRange(t, 1.82, 2.12));

        const tuckPhase =
          smoothStepRange(t, 2.36, 2.66) * (1 - smoothStepRange(t, 2.74, 3.0));

        b.body_core.position.y = rest.body_core.y + highPull * 0.014 - tuckPhase * 0.006;
        b.body_core.rotation.x = -highPull * 0.08 + tuckPhase * 0.05;
        b.body_core.rotation.z = -highPull * 0.05;
        b.shell_spiral.rotation.x = -highPull * 0.05;
        b.shell_spiral.rotation.z = -highPull * 0.04;

        // Left outer needle-pulling claw: lifts high above eyestalks in F12-F18, re-grips needle in F24-F28
        b.arm_l.rotation.order = 'YXZ';
        b.arm_l.rotation.x =
          0.12 +
          prepWave * 0.07 +
          (highPull + peakAccent * 0.16) * cfg.liftArmPitchRad +
          tensionTremor +
          tuckPhase * 0.12;
        b.arm_l.rotation.y =
          0.18 -
          highPull * 0.28 -
          peakAccent * 0.05 +
          tuckPhase * 0.18;
        b.arm_l.rotation.z =
          0.06 +
          (highPull + peakAccent * 0.12) * cfg.liftArmRollRad +
          tensionTremor * 0.5;

        b.claw_l.rotation.order = 'YXZ';
        b.claw_l.rotation.x =
          -0.06 +
          highPull * cfg.liftClawPitchRad -
          peakAccent * 0.08 +
          tuckPhase * 0.12;
        b.claw_l.rotation.y = 0.14 - highPull * 0.14 + tuckPhase * 0.14;
        b.claw_l.rotation.z = -highPull * 0.08;
        // Real pincer_l micro-release & re-clamp during low stitch tuck (F24-F28)
        b.pincer_l.rotation.x = -tuckPhase * 0.14;

        // Expressive right supporting claw (6-8 cm world travel across F00-F08 press/sweep, F12-F18 lift brace, F24-F28 feed)
        b.arm_r.rotation.order = 'YXZ';
        b.arm_r.rotation.x =
          0.14 -
          Math.abs(prepWave) * 0.12 +
          rightSupport * cfg.supportLiftRad +
          tuckPhase * 0.16;
        b.arm_r.rotation.y =
          -0.22 +
          prepWave * cfg.prepSweepRad -
          rightSupport * 0.18 +
          tuckPhase * 0.24;
        b.arm_r.rotation.z =
          -0.06 -
          rightSupport * 0.16 +
          prepWave * 0.08;

        b.claw_r.rotation.order = 'YXZ';
        b.claw_r.rotation.x = -0.04 - rightSupport * 0.20 + tuckPhase * 0.16;
        b.claw_r.rotation.y = -0.20 + prepWave * 0.24 + tuckPhase * 0.18;
        b.pincer_r.rotation.x = -0.14 - rightSupport * 0.18 + tuckPhase * 0.10 - Math.max(0, prepWave) * 0.10;

        b.head_peek.rotation.x = 0.06 - (highPull + peakAccent * 0.15) * 0.24 + tuckPhase * 0.08;
        b.head_peek.rotation.y = 0.04 + (highPull + peakAccent * 0.12) * 0.22 - prepWave * 0.08;

        b.eyestalk_l.rotation.x = 0.04 - (highPull + peakAccent * 0.18) * cfg.eyestalkTrackRad + tuckPhase * 0.06;
        b.eyestalk_r.rotation.x = 0.04 - (highPull + peakAccent * 0.18) * cfg.eyestalkTrackRad + tuckPhase * 0.06;
        b.eyestalk_l.rotation.y = highPull * 0.18;
        b.eyestalk_r.rotation.y = highPull * 0.22;
        b.eyestalk_l.rotation.z = highPull * 0.10;
        b.eyestalk_r.rotation.z = highPull * 0.08;

        b.apron_flap.rotation.x = -0.02 - highPull * 0.05 + tuckPhase * 0.04;

        // Live umbrella seam anchor right in front of the supporting right claw!
        const seamAnchor = new THREE.Vector3(
          -0.020 + prepWave * 0.022 - tuckPhase * 0.015,
          0.112 + rightSupport * 0.032,
          0.275 + tuckPhase * 0.014
        );
        this.updateDynamicThreadBone('stitch', seamAnchor);
        break;
      }

      case 'peek': {
        const cfg = this.spec.clips.peek;
        const t = THREE.MathUtils.clamp(timeSec, 0, cfg.durationSec);

        const tuckEnv =
          smoothStepRange(t, 0.0, 0.28) * (1 - smoothStepRange(t, 0.42, 0.68));
        const peekEnv =
          smoothStepRange(t, 0.52, 0.88) * (1 - smoothStepRange(t, 1.74, 2.18));
        const lookWindow =
          smoothStepRange(t, 0.82, 0.98) * (1 - smoothStepRange(t, 1.66, 1.84));
        const lookScan = Math.sin(((t - 0.85) / 0.85) * Math.PI * 2) * lookWindow;
        const waveOsc = Math.sin(((t - 0.80) / 0.42) * Math.PI * 2) * lookWindow;

        b.body_core.position.y = rest.body_core.y + tuckEnv * cfg.tuckDropY + peekEnv * 0.012;
        b.body_core.position.z = rest.body_core.z + tuckEnv * -0.016 + peekEnv * 0.016;
        b.shell_spiral.rotation.x = tuckEnv * 0.16 - peekEnv * 0.08;

        b.head_peek.position.z =
          rest.head_peek.z + tuckEnv * cfg.tuckDepthZ + peekEnv * cfg.peekForwardZ;
        b.head_peek.position.y =
          rest.head_peek.y + tuckEnv * -0.016 + peekEnv * cfg.peekLiftY;
        b.head_peek.rotation.x = tuckEnv * 0.14 - peekEnv * 0.14;
        b.head_peek.rotation.y = lookScan * cfg.lookYawRad;

        // Eyestalks duck cleanly downward-and-back INSIDE head_peek during tuck (never pitching forward into glasses!)
        b.eyestalk_l.position.y = rest.eyestalk_l.y - tuckEnv * 0.008 + peekEnv * 0.010;
        b.eyestalk_r.position.y = rest.eyestalk_r.y - tuckEnv * 0.008 + peekEnv * 0.010;
        b.eyestalk_l.position.z = rest.eyestalk_l.z - tuckEnv * 0.008;
        b.eyestalk_r.position.z = rest.eyestalk_r.z - tuckEnv * 0.008;
        b.eyestalk_l.rotation.x = tuckEnv * 0.05 - peekEnv * 0.10;
        b.eyestalk_r.rotation.x = tuckEnv * 0.05 - peekEnv * 0.10;
        b.eyestalk_l.rotation.z = lookScan * 0.12 + peekEnv * 0.05;
        b.eyestalk_r.rotation.z = lookScan * 0.12 - peekEnv * 0.05;

        b.arm_l.rotation.x = 0.06 + tuckEnv * 0.18 - peekEnv * 0.12;
        b.arm_l.rotation.y = 0.14 + tuckEnv * 0.16;

        b.arm_r.rotation.order = 'YXZ';
        b.arm_r.rotation.x = 0.10 + tuckEnv * 0.18 - peekEnv * 0.60;
        b.arm_r.rotation.y = -0.20 - tuckEnv * 0.16 + peekEnv * 0.14;
        b.arm_r.rotation.z = -0.05 - peekEnv * 0.34 + waveOsc * cfg.greetWaveRad;
        b.claw_r.rotation.z = waveOsc * 0.22;
        b.pincer_r.rotation.x = -0.14 - peekEnv * 0.22 - Math.max(0, waveOsc) * 0.12;

        this.updateDynamicThreadBone('free');
        break;
      }

      case 'present': {
        const cfg = this.spec.clips.present;
        const t = THREE.MathUtils.clamp(timeSec, 0, cfg.durationSec);
        const env =
          smoothStepRange(t, 0.0, 0.38) * (1 - smoothStepRange(t, 1.36, 1.80));
        const cheer = Math.sin((t / cfg.durationSec) * Math.PI * 4) * env;

        b.body_core.position.y =
          rest.body_core.y + env * 0.016 + Math.abs(cheer) * cfg.cheerBounceY;
        b.body_core.rotation.x = -env * 0.10;
        b.shell_spiral.rotation.x = -env * 0.08 - Math.abs(cheer) * 0.04;
        b.shell_spiral.rotation.z = cheer * 0.04;

        b.head_peek.position.y = rest.head_peek.y + env * 0.012;
        b.head_peek.rotation.x = -env * 0.14;
        b.head_peek.rotation.z = cheer * 0.05;
        b.eyestalk_l.rotation.z = env * 0.10 + cheer * 0.06;
        b.eyestalk_r.rotation.z = -env * 0.10 + cheer * 0.06;

        b.arm_l.rotation.order = 'YXZ';
        b.arm_l.rotation.x = 0.06 + env * cfg.raisePitchRad - Math.abs(cheer) * 0.08;
        b.arm_l.rotation.y = 0.14 - env * cfg.openYawRad;
        b.arm_l.rotation.z = 0.05 + env * 0.22 + cheer * 0.10;
        b.claw_l.rotation.x = -0.06 - env * 0.20;
        b.pincer_l.rotation.x = -env * 0.12;

        b.arm_r.rotation.order = 'YXZ';
        b.arm_r.rotation.x = 0.10 + env * cfg.raisePitchRad - Math.abs(cheer) * 0.08;
        b.arm_r.rotation.y = -0.20 + env * cfg.openYawRad;
        b.arm_r.rotation.z = -0.05 - env * 0.22 + cheer * 0.10;
        b.claw_r.rotation.x = -0.04 - env * 0.20;
        b.pincer_r.rotation.x = -0.14 - env * cfg.pincerOpenRad;

        b.apron_flap.rotation.x = -0.04 - env * 0.08;

        this.updateDynamicThreadBone('free');
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const phase = u * Math.PI * 2;
        const stepL = Math.max(0, Math.sin(phase));
        const stepR = Math.max(0, -Math.sin(phase));
        const bob = Math.abs(Math.sin(phase));

        b.legs_bank_l.position.y = rest.legs_bank_l.y + (useVerticalArc ? stepL * cfg.stepLiftY : 0);
        b.legs_bank_l.position.x = rest.legs_bank_l.x - Math.cos(phase) * cfg.strideSwayX * sign;
        b.legs_bank_l.rotation.z = -stepL * cfg.stepRollRad;

        b.legs_bank_r.position.y = rest.legs_bank_r.y + (useVerticalArc ? stepR * cfg.stepLiftY : 0);
        b.legs_bank_r.position.x = rest.legs_bank_r.x - Math.cos(phase) * cfg.strideSwayX * sign;
        b.legs_bank_r.rotation.z = stepR * cfg.stepRollRad;

        b.body_core.position.y = rest.body_core.y + (useVerticalArc ? bob * 0.011 : 0);
        b.body_core.position.x = rest.body_core.x + Math.sin(phase) * (cfg.strideSwayX * 0.6) * sign;
        b.body_core.rotation.z = Math.sin(phase) * 0.042 * sign;

        b.shell_spiral.rotation.z = -Math.sin(phase - 0.35) * cfg.shellBobRad * sign;
        b.shell_spiral.rotation.x = bob * 0.032;

        b.head_peek.rotation.y = sign * 0.08;
        b.eyestalk_l.rotation.z = -sign * 0.06 + Math.sin(phase) * 0.04;
        b.eyestalk_r.rotation.z = -sign * 0.06 - Math.sin(phase) * 0.04;

        b.arm_l.rotation.x = -0.10 - stepR * 0.08;
        b.arm_r.rotation.x = -0.06 - stepL * 0.08;
        b.apron_flap.rotation.z = -Math.sin(phase - 0.3) * 0.045 * sign;

        this.updateDynamicThreadBone('free');
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const stepL = Math.max(0, Math.sin(u * Math.PI * 2));
        const stepR = Math.max(0, -Math.sin(u * Math.PI * 2));

        b.legs_bank_l.position.y = rest.legs_bank_l.y + (useVerticalArc ? stepL * cfg.stepLiftY : 0);
        b.legs_bank_r.position.y = rest.legs_bank_r.y + (useVerticalArc ? stepR * cfg.stepLiftY : 0);
        b.legs_bank_l.position.z = rest.legs_bank_l.z - sign * stepL * 0.016;
        b.legs_bank_r.position.z = rest.legs_bank_r.z + sign * stepR * 0.016;

        b.body_core.position.y = rest.body_core.y + (useVerticalArc ? arc * 0.010 : 0);
        b.body_core.rotation.z = -sign * arc * cfg.bankTiltRad;
        b.shell_spiral.rotation.y = -sign * arc * cfg.shellLagYawRad;
        b.shell_spiral.rotation.z = sign * arc * (cfg.bankTiltRad * 0.65);

        b.head_peek.rotation.y = sign * arc * 0.14;
        b.eyestalk_l.rotation.y = sign * arc * 0.10;
        b.eyestalk_r.rotation.y = sign * arc * 0.10;

        b.arm_l.rotation.x = -0.06 - arc * 0.12;
        b.arm_r.rotation.x = -0.04 - arc * 0.12;

        this.updateDynamicThreadBone('free');
        break;
      }

      case 'wave': {
        const wCfg = this.spec.clips.wave ?? {
          durationSec: 0.74,
          loop: true,
          raisePitchRad: -0.74,
          waveRollRad: 0.44,
          clawFollowRad: 0.28,
          nodPitchRad: 0.085
        };
        const ph = (timeSec / wCfg.durationSec) * Math.PI * 2;
        const osc = Math.sin(ph);
        const lag = Math.sin(ph - 0.55);
        const nod = Math.sin(ph * 0.5);

        b.body_core.position.y = rest.body_core.y + 0.008 + Math.abs(osc) * 0.005;
        b.shell_spiral.rotation.x = -0.05 - Math.abs(osc) * 0.025;
        b.shell_spiral.rotation.z = lag * 0.04;

        b.head_peek.rotation.x = -0.06 + nod * wCfg.nodPitchRad;
        b.head_peek.rotation.y = osc * 0.05;
        b.eyestalk_l.rotation.z = 0.05 + nod * 0.04;
        b.eyestalk_r.rotation.z = -0.05 - nod * 0.04;

        b.arm_r.rotation.order = 'YXZ';
        b.arm_r.rotation.x = wCfg.raisePitchRad;
        b.arm_r.rotation.y = -0.12 + 0.18 * osc;
        b.arm_r.rotation.z = -0.32 + osc * wCfg.waveRollRad;
        b.claw_r.rotation.z = lag * wCfg.clawFollowRad;
        b.claw_r.rotation.y = lag * 0.22;
        b.pincer_r.rotation.x = -0.24 - Math.max(0, osc) * 0.14;

        b.apron_flap.rotation.x = -0.03 + Math.abs(osc) * 0.02;

        this.updateDynamicThreadBone('free');
        break;
      }
    }
  }

  public getSocketWorldPosition(socket: AkeHermitSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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
  }
}

export function createAkeHermitRig(customSpec?: Partial<AkeHermitAssetSpec>): AkeHermitRig {
  return new AkeHermitRig(customSpec);
}
