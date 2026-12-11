import * as THREE from 'three';
import assetSpecJson from './asset.json' with { type: 'json' };
import {
  COMPASS_YAW_RAD,
  createPaperMaterial,
  buildOrigamiLoftedHull,
  makeOctaCrossSectionZ,
  buildCardstockCutout3D,
  buildFiveLobeMapleGeometry,
  buildPelvisTorsoGeometry,
  buildChestTorsoGeometry,
  buildNeckGeometry,
  buildHeadSkullGeometry,
  buildLowerJawGeometry,
  buildOrigamiEarShellGeometry,
  buildCrownCrestHornGeometry,
  buildUpperLimbGeometry,
  buildLowerLimbGeometry,
  buildOrigamiFoxPawGeometry,
  buildWeakCoreCrystalGeometry,
  buildTailBaseGeometry,
  buildTailMidGeometry,
  buildLeafTailTipGeometry,
  type RedFoxClipName,
  type CompassDirection8,
  type RedFoxSocketName,
  type RedFoxBoneName,
  type RedFoxAssetSpec,
  type PlayClipOptions,
  type SurfaceFeedbackState,
  type RigBudgetStats,
  type SurfaceUniforms,
  type HullSection
} from './RedFoxGeometry.ts';
export {
  type CompassDirection8,
  type PlayClipOptions,
  type RedFoxAssetSpec,
  type RedFoxBoneName,
  type RedFoxClipName,
  type RedFoxSocketName,
  type RigBudgetStats,
  type SurfaceFeedbackState,
  COMPASS_YAW_RAD
} from './RedFoxGeometry.ts';

const DEFAULT_SPEC = assetSpecJson as unknown as RedFoxAssetSpec;
export class RedFoxRig {
  public readonly spec: RedFoxAssetSpec;
  public readonly root: THREE.Group;
  public readonly bones: Record<RedFoxBoneName, THREE.Bone>;
  public readonly sockets: Record<RedFoxSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;

  private readonly restBonePositions: Record<RedFoxBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private activeClip: RedFoxClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  private readonly _matRootInv = new THREE.Matrix4();
  private readonly _vecShoulder = new THREE.Vector3();
  private readonly _vecAnkle = new THREE.Vector3();
  private readonly _vecDelta = new THREE.Vector3();
  private readonly _vecDir = new THREE.Vector3();
  private readonly _vecPole = new THREE.Vector3();
  private readonly _vecJoint = new THREE.Vector3();
  private readonly _axisX = new THREE.Vector3();
  private readonly _axisY = new THREE.Vector3();
  private readonly _axisZ = new THREE.Vector3();
  private readonly _basisMat = new THREE.Matrix4();
  private readonly _qUpperRoot = new THREE.Quaternion();
  private readonly _qLowerRoot = new THREE.Quaternion();
  private readonly _qPawRoot = new THREE.Quaternion();
  private readonly _qRootWorld = new THREE.Quaternion();
  private readonly _qParentWorld = new THREE.Quaternion();
  private readonly _qParentRoot = new THREE.Quaternion();
  private readonly _tmpEuler = new THREE.Euler();
  private readonly _flTarget = new THREE.Vector3();
  private readonly _frTarget = new THREE.Vector3();
  private readonly _hlTarget = new THREE.Vector3();
  private readonly _hrTarget = new THREE.Vector3();
  private readonly _shFL = new THREE.Vector3();
  private readonly _shFR = new THREE.Vector3();
  private readonly _hipHL = new THREE.Vector3();
  private readonly _hipHR = new THREE.Vector3();
  private readonly _poleFL = new THREE.Vector3();
  private readonly _poleFR = new THREE.Vector3();
  private readonly _poleHL = new THREE.Vector3();
  private readonly _poleHR = new THREE.Vector3();
  private readonly _zeroOffset = new THREE.Vector3(0, 0, 0);

  constructor(customSpec?: Partial<RedFoxAssetSpec>) {
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as RedFoxAssetSpec)
      : DEFAULT_SPEC;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { flatShading: true, roughness: 0.89 });
    this.surfaceMaterial.name = 'red_fox_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { flatShading: true, roughness: 0.92 });
    this.cutEdgeMaterial.name = 'red_fox_paper_cut_edge';

    const boneMap = {} as Record<RedFoxBoneName, THREE.Bone>;
    const restMap = {} as Record<RedFoxBoneName, THREE.Vector3>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as RedFoxBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as RedFoxBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

    const socketMap = {} as Record<RedFoxSocketName, THREE.Object3D>;
    for (const [sKey, sDef] of Object.entries(this.spec.sockets)) {
      const sName = sKey as RedFoxSocketName;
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
    this.ownedGeometries.push(geom);
    return geom;
  }

  private assemblePapercraftParts(): void {
    const p = this.spec.palette;
    const prop = this.spec.proportions;
    const twoMats = [this.surfaceMaterial, this.cutEdgeMaterial];

    const colCrimsonPrimary = new THREE.Color(p.crimsonPrimary);
    const colCrimsonBright = new THREE.Color(p.crimsonBright);
    const colCrimsonShade = new THREE.Color(p.crimsonShade);
    const colCrimsonDeep = new THREE.Color(p.crimsonDeepBract);
    const colBurgundy = new THREE.Color(p.ankleBurgundy);
    const colBurgundyDeep = new THREE.Color(p.ankleBurgundyDeep);
    const colCream = new THREE.Color(p.creamCutout);
    const colCreamRuffShade = new THREE.Color(p.creamRuffShade);
    const colMapleGold = new THREE.Color(p.mapleGoldEmblem);
    const colMapleGoldShade = new THREE.Color(p.mapleGoldShade);

    const setLeafOrientation = (mesh: THREE.Mesh, lobeTipDir: THREE.Vector3, faceOutDir: THREE.Vector3) => {
      const yAxis = lobeTipDir.clone().normalize();
      const zAxis = faceOutDir.clone().addScaledVector(yAxis, -faceOutDir.dot(yAxis)).normalize();
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
      zAxis.crossVectors(xAxis, yAxis).normalize();
      const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
      mesh.quaternion.setFromRotationMatrix(m);
    };

    // 1. Torso: Pelvis + Broad Front Chest + Neck
    const pelvisMesh = new THREE.Mesh(this.trackGeometry(buildPelvisTorsoGeometry(this.spec)), this.surfaceMaterial);
    pelvisMesh.name = 'part_torso_pelvis';
    pelvisMesh.castShadow = true;
    pelvisMesh.receiveShadow = true;
    this.bones.body_pelvis.add(pelvisMesh);

    const chestMesh = new THREE.Mesh(this.trackGeometry(buildChestTorsoGeometry(this.spec)), this.surfaceMaterial);
    chestMesh.name = 'part_torso_chest';
    chestMesh.castShadow = true;
    chestMesh.receiveShadow = true;
    this.bones.spine_chest.add(chestMesh);

    const neckMesh = new THREE.Mesh(this.trackGeometry(buildNeckGeometry(this.spec)), this.surfaceMaterial);
    neckMesh.name = 'part_neck';
    neckMesh.castShadow = true;
    neckMesh.receiveShadow = true;
    this.bones.neck.add(neckMesh);

    // 2. Lush, Body-Hugging 3D 5-Pointed Jagged Warm Cream-White Chest Mane (`spine_chest`)
    // Sweeps backward along the sternum slope and wraps around both shoulders (zero side-view gap!)
    const fivePointManePts: Array<[number, number]> = [
      [-0.148, 0.095],
      [-0.194, -0.012], // Point 1 (outer-right shoulder ruff spike)
      [-0.122, -0.046],
      [-0.106, -0.158], // Point 2 (mid-right chest spike)
      [-0.048, -0.108],
      [0.0, -0.222],    // Point 3 (bold central sternum spike)
      [0.048, -0.108],
      [0.106, -0.158],  // Point 4 (mid-left chest spike)
      [0.122, -0.046],
      [0.194, -0.012],  // Point 5 (outer-left shoulder ruff spike)
      [0.148, 0.095],
      [0.085, 0.122],
      [0.0, 0.132],
      [-0.085, 0.122]
    ];
    const fivePointManeGeom = this.trackGeometry(
      buildCardstockCutout3D(
        fivePointManePts,
        0.034,
        (pos) => {
          const pleat = Math.sin((pos.x / 0.18) * Math.PI * 2.5) * 0.5 + 0.5;
          const topLight = THREE.MathUtils.clamp((pos.y + 0.16) / 0.28, 0, 1);
          return colCreamRuffShade.clone().lerp(colCream, 0.48 + topLight * 0.36 - pleat * 0.24);
        },
        p.paperWhiteEdge,
        (v) => {
          // Proud in front of red sternum while wrapping around shoulders & sloping gently backward (zero bleed-through & zero side gap!)
          const wrapX = -Math.pow(Math.abs(v.x) / 0.194, 1.6) * 0.072;
          const dropT = THREE.MathUtils.clamp((0.11 - v.y) / 0.33, 0, 1);
          const slopeY = -dropT * 0.044;
          const pleatZ = Math.cos((v.x / 0.19) * Math.PI * 2.5) * 0.012;
          v.z += wrapX + slopeY + pleatZ;
        }
      )
    );
    const centerManeMesh = new THREE.Mesh(fivePointManeGeom, twoMats);
    centerManeMesh.name = 'part_chest_mane_five_point';
    centerManeMesh.position.set(0, 0.040, 0.216);
    centerManeMesh.rotation.x = 0.06;
    centerManeMesh.castShadow = true;
    this.bones.spine_chest.add(centerManeMesh);

    // 3. Head, Jaw, Nose, Swept-Back Double-Spiked Cheek Ruffs, Almond Eyes, 3D Crown Horns, Forehead 5-Lobed Maple
    const skullMesh = new THREE.Mesh(this.trackGeometry(buildHeadSkullGeometry(this.spec)), this.surfaceMaterial);
    skullMesh.name = 'part_head_skull';
    skullMesh.castShadow = true;
    skullMesh.receiveShadow = true;
    this.bones.head.add(skullMesh);

    const jawMesh = new THREE.Mesh(this.trackGeometry(buildLowerJawGeometry(this.spec)), this.surfaceMaterial);
    jawMesh.name = 'part_lower_jaw';
    jawMesh.castShadow = true;
    this.bones.jaw.add(jawMesh);

    // Dark ink-brown origami nose tip (`#2D2726`)
    const colNose = new THREE.Color(p.noseInkBrown);
    const noseSections: HullSection[] = [
      makeOctaCrossSectionZ(0, -0.033, 0.242, 0.022, 0.019, 0.014, 1.0),
      makeOctaCrossSectionZ(0, -0.035, 0.264, 0.016, 0.015, 0.011, 1.0),
      makeOctaCrossSectionZ(0, -0.038, 0.274, 0.006, 0.006, 0.005, 1.0)
    ];
    const noseMesh = new THREE.Mesh(
      this.trackGeometry(buildOrigamiLoftedHull(noseSections, () => colNose)),
      this.surfaceMaterial
    );
    noseMesh.name = 'part_nose_tip';
    this.bones.head.add(noseMesh);

    for (const side of [1, -1] as Array<1 | -1>) {
      const tag = side === 1 ? 'l' : 'r';

      // Upper crimson cheek spike flaring backward & outward beneath the ear (rotated +Y*side -> sweeps BACKWARD -Z!)
      const upperCheekPts: Array<[number, number]> = [
        [0.0, 0.024],
        [0.105 * side, 0.038],
        [0.064 * side, -0.018],
        [0.0, -0.016]
      ];
      const upperCheekGeom = this.trackGeometry(
        buildCardstockCutout3D(
          upperCheekPts,
          prop.paperEdgeThickness * 0.95,
          () => colCrimsonPrimary.clone().lerp(colCrimsonBright, 0.32),
          p.paperWhiteEdge
        )
      );
      const upperCheekMesh = new THREE.Mesh(upperCheekGeom, twoMats);
      upperCheekMesh.name = `part_upper_cheek_spike_${tag}`;
      upperCheekMesh.position.set(0.118 * side, 0.030, 0.005);
      // Note: +Y rotation * side swings +X*side BACKWARD toward -Z!
      upperCheekMesh.rotation.set(0.06, 0.62 * side, 0.12 * side);
      this.bones.head.add(upperCheekMesh);

      // Signature double-pointed SWEPT-BACK warm cream-white cheek ruff cutout (`#F5ECD8` + `#FAF6EE` cut edge):
      // Runs smoothly from the lower muzzle sides backward & outward into two crisp swept-back points!
      const creamCheekPts: Array<[number, number]> = [
        [-0.028 * side, 0.004],
        [0.078 * side, 0.028],
        [0.186 * side, 0.052], // Upper swept-back cheek spike
        [0.138 * side, 0.008], // Crisp V-notch between double spikes
        [0.168 * side, -0.022], // Lower swept-back cheek spike
        [0.072 * side, -0.034],
        [-0.026 * side, -0.018]
      ];
      const creamCheekGeom = this.trackGeometry(
        buildCardstockCutout3D(
          creamCheekPts,
          prop.paperEdgeThickness * 0.85,
          (pos) => (pos.y > 0.005 ? colCream.clone() : colCreamRuffShade.clone().lerp(colCream, 0.55)),
          p.paperWhiteEdge,
          (v) => {
            v.z -= Math.pow(Math.abs(v.x) / 0.185, 1.35) * 0.028;
          }
        )
      );
      const creamCheekMesh = new THREE.Mesh(creamCheekGeom, twoMats);
      creamCheekMesh.name = `part_cream_cheek_ruff_${tag}`;
      creamCheekMesh.position.set(0.038 * side, -0.024, 0.174);
      // +1.04 * side around Y sweeps the cheek ruff seamlessly from muzzle side backward along the cheek!
      creamCheekMesh.rotation.set(0.06, 1.04 * side, 0.06 * side);
      creamCheekMesh.castShadow = true;
      this.bones.head.add(creamCheekMesh);

      // Fierce upward-slanted glowing warm ivory-gold almond eye (`#FAF3DC`) + dark orbital liner
      const colEye = new THREE.Color(p.eyeWarmIvory);
      const colLiner = new THREE.Color(p.ankleBurgundyDeep);

      const browLinerPts: Array<[number, number]> = [
        [-0.036 * side, -0.015],
        [-0.008 * side, 0.009],
        [0.048 * side, 0.026],
        [0.024 * side, -0.011],
        [-0.015 * side, -0.021]
      ];
      const linerGeom = this.trackGeometry(
        buildCardstockCutout3D(browLinerPts, 0.005, () => colLiner, p.ankleBurgundy)
      );
      const linerMesh = new THREE.Mesh(linerGeom, this.surfaceMaterial);
      linerMesh.name = `part_eye_liner_${tag}`;
      linerMesh.position.set(0.078 * side, 0.034, 0.108);
      linerMesh.rotation.set(-0.26, 0.56 * side, 0.14 * side);
      this.bones.head.add(linerMesh);

      const almondEyePts: Array<[number, number]> = [
        [-0.030 * side, -0.012],
        [-0.006 * side, 0.006],
        [0.040 * side, 0.021],
        [0.019 * side, -0.009],
        [-0.012 * side, -0.017]
      ];
      const eyeGeom = this.trackGeometry(
        buildCardstockCutout3D(almondEyePts, 0.006, () => colEye, p.paperWhiteEdge)
      );
      const eyeMesh = new THREE.Mesh(eyeGeom, twoMats);
      eyeMesh.name = `part_almond_eye_${tag}`;
      eyeMesh.position.set(0.0818 * side, 0.0358, 0.1128);
      eyeMesh.rotation.set(-0.26, 0.56 * side, 0.14 * side);
      this.bones.head.add(eyeMesh);
    }

    // Twin Bold 3D Crimson-Paper Crown Crest Horn-Spikes standing upright between the two ears!
    for (const side of [1, -1] as Array<1 | -1>) {
      const tag = side === 1 ? 'l' : 'r';
      const crownHornMesh = new THREE.Mesh(
        this.trackGeometry(buildCrownCrestHornGeometry(this.spec, side)),
        this.surfaceMaterial
      );
      crownHornMesh.name = `part_crown_crest_spike_${tag}`;
      crownHornMesh.position.set(0.028 * side, 0.104, 0.022);
      crownHornMesh.rotation.set(0.10, 0.08 * side, -0.07 * side);
      crownHornMesh.castShadow = true;
      this.bones.head.add(crownHornMesh);
    }

    // Forehead 5-Lobed Golden-Yellow Maple Leaf Emblem (`#ECC053` + `#FAF6EE` warm paper-white cut edge)
    const foreheadMapleGeom = this.trackGeometry(
      buildFiveLobeMapleGeometry({
        radius: 0.074,
        thickness: 0.008,
        creaseAmp: 0.0045,
        domeBendZ: 0.008,
        withStem: true,
        colBright: colMapleGold,
        colBase: colMapleGold,
        colShade: colMapleGoldShade,
        edgeHex: p.paperWhiteEdge
      })
    );
    const foreheadMapleMesh = new THREE.Mesh(foreheadMapleGeom, twoMats);
    foreheadMapleMesh.name = 'part_forehead_maple_emblem';
    foreheadMapleMesh.position.set(0, 0.090, 0.095);
    foreheadMapleMesh.rotation.x = -0.68;
    this.bones.head.add(foreheadMapleMesh);

    // 4. Tall Pointed Origami Ears + Warm Cream-White Inner Ear Cutouts (`ear_l`, `ear_r`)
    for (const side of [1, -1] as Array<1 | -1>) {
      const earBone = side === 1 ? this.bones.ear_l : this.bones.ear_r;
      const tag = side === 1 ? 'l' : 'r';

      const earShellMesh = new THREE.Mesh(
        this.trackGeometry(buildOrigamiEarShellGeometry(this.spec, side)),
        this.surfaceMaterial
      );
      earShellMesh.name = `part_ear_shell_${tag}`;
      earShellMesh.castShadow = true;
      earBone.add(earShellMesh);

      const innerEarPts: Array<[number, number]> = [
        [-0.029 * side, 0.012],
        [0.033 * side, 0.005],
        [0.019 * side, 0.154]
      ];
      const innerEarGeom = this.trackGeometry(
        buildCardstockCutout3D(innerEarPts, 0.006, () => colCream, p.paperWhiteEdge)
      );
      const innerEarMesh = new THREE.Mesh(innerEarGeom, twoMats);
      innerEarMesh.name = `part_ear_inner_cutout_${tag}`;
      innerEarMesh.position.set(0.002 * side, 0.004, 0.025);
      innerEarMesh.rotation.set(-0.09, 0.06 * side, 0);
      earBone.add(innerEarMesh);
    }

    // 5. Left & Right 5-Lobed Autumn Orange-Red Folded Maple Shoulder Mantles (`mantle_leaf_l`, `mantle_leaf_r`)
    //    + Deep Crimson Dorsal Bract (`dorsal_bract`) + Hidden Golden-Amber Ember Maple-Heart Weak Core (`weak_core`)
    const colMantleBright = new THREE.Color(p.mantleOrangeBright);
    const colMantleBase = new THREE.Color(p.mantleOrangeRed);
    const colMantleShade = new THREE.Color(p.mantleOrangeShade);

    const shoulderMapleGeom = this.trackGeometry(
      buildFiveLobeMapleGeometry({
        radius: 0.188,
        thickness: prop.paperEdgeThickness * 0.72,
        creaseAmp: 0.012,
        domeBendZ: 0.038,
        withStem: true,
        colBright: colMantleBright,
        colBase: colMantleBase,
        colShade: colMantleShade,
        edgeHex: p.paperWhiteEdge
      })
    );

    const upperCollarBractGeom = this.trackGeometry(
      buildFiveLobeMapleGeometry({
        radius: 0.126,
        thickness: prop.paperEdgeThickness * 0.58,
        creaseAmp: 0.008,
        domeBendZ: 0.026,
        withStem: false,
        colBright: colCrimsonPrimary,
        colBase: colCrimsonDeep,
        colShade: colCrimsonShade,
        edgeHex: '#EACBB5'
      })
    );

    const mantleMainL = new THREE.Mesh(shoulderMapleGeom, twoMats);
    mantleMainL.name = 'part_mantle_maple_main_l';
    mantleMainL.position.set(0.016, -0.048, -0.032);
    setLeafOrientation(mantleMainL, new THREE.Vector3(0.32, -0.82, -0.46), new THREE.Vector3(0.88, 0.44, -0.14));
    mantleMainL.castShadow = true;

    const mantleUpperL = new THREE.Mesh(upperCollarBractGeom, twoMats);
    mantleUpperL.name = 'part_mantle_collar_bract_l';
    mantleUpperL.position.set(0.006, 0.004, -0.052);
    setLeafOrientation(mantleUpperL, new THREE.Vector3(0.30, -0.34, -0.89), new THREE.Vector3(0.75, 0.64, -0.14));
    mantleUpperL.castShadow = true;
    this.bones.mantle_leaf_l.add(mantleMainL, mantleUpperL);

    const mantleMainR = new THREE.Mesh(shoulderMapleGeom, twoMats);
    mantleMainR.name = 'part_mantle_maple_main_r';
    mantleMainR.position.set(-0.016, -0.048, -0.032);
    setLeafOrientation(mantleMainR, new THREE.Vector3(-0.32, -0.82, -0.46), new THREE.Vector3(-0.88, 0.44, -0.14));
    mantleMainR.castShadow = true;

    const mantleUpperR = new THREE.Mesh(upperCollarBractGeom, twoMats);
    mantleUpperR.name = 'part_mantle_collar_bract_r';
    mantleUpperR.position.set(-0.006, 0.004, -0.052);
    setLeafOrientation(mantleUpperR, new THREE.Vector3(-0.30, -0.34, -0.89), new THREE.Vector3(-0.75, 0.64, -0.14));
    mantleUpperR.castShadow = true;
    this.bones.mantle_leaf_r.add(mantleMainR, mantleUpperR);

    const dorsalMapleGeom = this.trackGeometry(
      buildFiveLobeMapleGeometry({
        radius: 0.168,
        thickness: prop.paperEdgeThickness * 0.62,
        creaseAmp: 0.010,
        domeBendZ: 0.032,
        withStem: false,
        colBright: colCrimsonPrimary,
        colBase: colCrimsonDeep,
        colShade: colCrimsonShade,
        edgeHex: '#EACBB5'
      })
    );
    const dorsalBractMesh = new THREE.Mesh(dorsalMapleGeom, twoMats);
    dorsalBractMesh.name = 'part_dorsal_crimson_bract';
    dorsalBractMesh.position.set(0, -0.002, -0.045);
    setLeafOrientation(dorsalBractMesh, new THREE.Vector3(0, -0.26, -0.965), new THREE.Vector3(0, 0.965, -0.26));
    dorsalBractMesh.castShadow = true;
    this.bones.dorsal_bract.add(dorsalBractMesh);

    // Golden-Amber Ember Maple-Heart Weak Core (`weak_core`)
    const weakCoreCrystal = new THREE.Mesh(
      this.trackGeometry(buildWeakCoreCrystalGeometry(this.spec)),
      this.surfaceMaterial
    );
    weakCoreCrystal.name = 'part_weak_core_amber_heart';
    this.bones.weak_core.add(weakCoreCrystal);

    const weakCoreStarGeom = this.trackGeometry(
      buildFiveLobeMapleGeometry({
        radius: 0.088,
        thickness: 0.007,
        creaseAmp: 0.008,
        domeBendZ: -0.016,
        withStem: false,
        colBright: new THREE.Color(p.weakCoreGoldBright),
        colBase: new THREE.Color(p.weakCoreAmber),
        colShade: new THREE.Color(p.weakCoreEmber),
        edgeHex: p.paperWhiteEdge
      })
    );
    const weakCoreStar = new THREE.Mesh(weakCoreStarGeom, twoMats);
    weakCoreStar.name = 'part_weak_core_calyx';
    weakCoreStar.position.set(0, 0.018, 0);
    weakCoreStar.rotation.x = -Math.PI * 0.5;
    this.bones.weak_core.add(weakCoreStar);

    // 6. Four Faceted Limbs + V-Shaped Burgundy Ankle Guards + Asymmetric Paws (`paw_fr` cream-white!)
    const foreUpperGeom = this.trackGeometry(
      buildUpperLimbGeometry(
        prop.foreUpperLength,
        0.068,
        0.078,
        0.048,
        0.054,
        colCrimsonBright,
        colCrimsonPrimary,
        colCrimsonShade
      )
    );
    const foreLowerGeom = this.trackGeometry(
      buildLowerLimbGeometry(
        prop.foreLowerLength,
        0.048,
        0.054,
        0.040,
        0.044,
        colCrimsonPrimary,
        colBurgundy,
        colBurgundyDeep
      )
    );
    const hindUpperGeom = this.trackGeometry(
      buildUpperLimbGeometry(
        prop.hindUpperLength,
        0.082,
        0.098,
        0.050,
        0.058,
        colCrimsonBright,
        colCrimsonPrimary,
        colCrimsonShade
      )
    );
    const hindLowerGeom = this.trackGeometry(
      buildLowerLimbGeometry(
        prop.hindLowerLength,
        0.050,
        0.056,
        0.040,
        0.044,
        colCrimsonPrimary,
        colBurgundy,
        colBurgundyDeep
      )
    );

    const colCreamPaw = new THREE.Color(p.creamRightFrontPaw);
    const colCoralPaw = new THREE.Color(p.coralRedPaw);
    const colCoralShade = new THREE.Color(p.coralPawShade);

    const coralPawGeom = this.trackGeometry(
      buildOrigamiFoxPawGeometry(
        prop.pawAnkleHeight,
        prop.pawHalfWidth,
        prop.pawLength,
        colCoralPaw,
        colCoralShade,
        colBurgundyDeep
      )
    );

    const creamRightFrontPawGeom = this.trackGeometry(
      buildOrigamiFoxPawGeometry(
        prop.pawAnkleHeight,
        prop.pawHalfWidth,
        prop.pawLength,
        colCreamPaw,
        new THREE.Color('#B5A287'),
        new THREE.Color('#9E8B70')
      )
    );

    const attachLegMeshes = (
      tag: string,
      upperBone: THREE.Bone,
      lowerBone: THREE.Bone,
      pawBone: THREE.Bone,
      uGeom: THREE.BufferGeometry,
      lGeom: THREE.BufferGeometry,
      pGeom: THREE.BufferGeometry
    ) => {
      const uMesh = new THREE.Mesh(uGeom, this.surfaceMaterial);
      uMesh.name = `part_leg_${tag}_upper`;
      uMesh.castShadow = true;
      uMesh.receiveShadow = true;
      upperBone.add(uMesh);

      const lMesh = new THREE.Mesh(lGeom, this.surfaceMaterial);
      lMesh.name = `part_leg_${tag}_lower`;
      lMesh.castShadow = true;
      lMesh.receiveShadow = true;
      lowerBone.add(lMesh);

      const pMesh = new THREE.Mesh(pGeom, this.surfaceMaterial);
      pMesh.name = `part_paw_${tag}`;
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      pawBone.add(pMesh);
    };

    attachLegMeshes('fl', this.bones.leg_fl_upper, this.bones.leg_fl_lower, this.bones.paw_fl, foreUpperGeom, foreLowerGeom, coralPawGeom);
    attachLegMeshes('fr', this.bones.leg_fr_upper, this.bones.leg_fr_lower, this.bones.paw_fr, foreUpperGeom, foreLowerGeom, creamRightFrontPawGeom);
    attachLegMeshes('hl', this.bones.leg_hl_upper, this.bones.leg_hl_lower, this.bones.paw_hl, hindUpperGeom, hindLowerGeom, coralPawGeom);
    attachLegMeshes('hr', this.bones.leg_hr_upper, this.bones.leg_hr_lower, this.bones.paw_hr, hindUpperGeom, hindLowerGeom, coralPawGeom);

    // 7. Iconic 3-Bone Jagged Sawtooth + Razor-Sharp Leaf-Tipped Giant Tail (`tail_base`, `tail_mid`, `tail_tip`)
    const tailBaseMesh = new THREE.Mesh(this.trackGeometry(buildTailBaseGeometry(this.spec)), this.surfaceMaterial);
    tailBaseMesh.name = 'part_tail_base_plume';
    tailBaseMesh.castShadow = true;
    tailBaseMesh.receiveShadow = true;
    this.bones.tail_base.add(tailBaseMesh);

    // Prominent stepped outer sawtooth crimson barbs along the outer dorsal curve of `tail_base`
    const outerBarbPts: Array<[number, number]> = [
      [0.02, -0.02],
      [-0.145, -0.055],
      [-0.048, 0.082],
      [-0.172, 0.076],
      [-0.032, 0.238],
      [0.045, 0.175]
    ];
    const outerBarbGeom = this.trackGeometry(
      buildCardstockCutout3D(
        outerBarbPts,
        prop.paperEdgeThickness * 1.15,
        (pos) => (pos.y > 0.08 ? colCrimsonPrimary.clone() : colCrimsonDeep.clone()),
        '#EACBB5'
      )
    );
    const outerBarbMesh = new THREE.Mesh(outerBarbGeom, twoMats);
    outerBarbMesh.name = 'part_tail_outer_sawtooth_fin';
    outerBarbMesh.position.set(0, 0.075, -0.182);
    outerBarbMesh.rotation.y = Math.PI * 0.5;
    outerBarbMesh.castShadow = true;
    this.bones.tail_base.add(outerBarbMesh);

    const tailMidMesh = new THREE.Mesh(this.trackGeometry(buildTailMidGeometry(this.spec)), this.surfaceMaterial);
    tailMidMesh.name = 'part_tail_mid_plume';
    tailMidMesh.castShadow = true;
    tailMidMesh.receiveShadow = true;
    this.bones.tail_mid.add(tailMidMesh);

    // Left & Right Giant Tail 5-Lobed Golden-Yellow Maple Leaf Crest Emblems curved snugly onto `tail_mid` flank!
    const tailMapleCrestGeom = this.trackGeometry(
      buildFiveLobeMapleGeometry({
        radius: 0.146,
        thickness: 0.008,
        creaseAmp: 0.005,
        domeBendZ: 0.022,
        cylWrapX: 0.014,
        withStem: true,
        colBright: colMapleGold,
        colBase: colMapleGold,
        colShade: colMapleGoldShade,
        edgeHex: p.paperWhiteEdge
      })
    );

    const tailCrestL = new THREE.Mesh(tailMapleCrestGeom, twoMats);
    tailCrestL.name = 'part_tail_maple_crest_l';
    tailCrestL.position.set(0.200, 0.112, 0.008);
    setLeafOrientation(tailCrestL, new THREE.Vector3(-0.06, 0.93, 0.35), new THREE.Vector3(0.99, 0.06, 0.02));
    this.bones.tail_mid.add(tailCrestL);

    const tailCrestR = new THREE.Mesh(tailMapleCrestGeom, twoMats);
    tailCrestR.name = 'part_tail_maple_crest_r';
    tailCrestR.position.set(-0.200, 0.112, 0.008);
    setLeafOrientation(tailCrestR, new THREE.Vector3(0.06, 0.93, 0.35), new THREE.Vector3(-0.99, 0.06, 0.02));
    this.bones.tail_mid.add(tailCrestR);

    // Lush, Broad, Sweeping Razor-Sharp Leaf-Shaped Warm Cream-White Tail Tip (`tail_tip`)
    const tailTipMesh = new THREE.Mesh(this.trackGeometry(buildLeafTailTipGeometry(this.spec)), this.surfaceMaterial);
    tailTipMesh.name = 'part_tail_leaf_tip';
    tailTipMesh.castShadow = true;
    tailTipMesh.receiveShadow = true;
    this.bones.tail_tip.add(tailTipMesh);

    // Batch static child meshes per bone by material (`surfaceMaterial` vs `cutEdgeMaterial`)
    // Slashes Draw Calls from 68 -> ~32 while keeping 100% outward normals & full dispose() tracking!
    this.batchStaticMeshesPerBone();
  }

  private batchStaticMeshesPerBone(): void {
    const geomsToDispose = new Set<THREE.BufferGeometry>();
    const geomsStillInUse = new Set<THREE.BufferGeometry>();

    for (const bone of Object.values(this.bones)) {
      const childMeshes = bone.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh === true);
      const hasMultiGroup = childMeshes.some((m) => Array.isArray(m.material));
      if (childMeshes.length <= 1 && !hasMultiGroup) {
        childMeshes.forEach((m) => geomsStillInUse.add(m.geometry));
        continue;
      }

      const surfPos: number[] = [];
      const surfNorm: number[] = [];
      const surfCol: number[] = [];
      const edgePos: number[] = [];
      const edgeNorm: number[] = [];
      const edgeCol: number[] = [];

      const vPos = new THREE.Vector3();
      const vNorm = new THREE.Vector3();
      const normalMat = new THREE.Matrix3();

      for (const mesh of childMeshes) {
        mesh.updateMatrix();
        const mat4 = mesh.matrix;
        normalMat.getNormalMatrix(mat4);
        const geom = mesh.geometry;
        geomsToDispose.add(geom);

        const posAttr = geom.getAttribute('position');
        const normAttr = geom.getAttribute('normal');
        const colAttr = geom.getAttribute('color');
        const idxAttr = geom.index;

        const appendVertex = (vi: number, isEdge: boolean) => {
          vPos.fromBufferAttribute(posAttr, vi).applyMatrix4(mat4);
          if (normAttr) {
            vNorm.fromBufferAttribute(normAttr, vi).applyMatrix3(normalMat).normalize();
          } else {
            vNorm.set(0, 1, 0);
          }
          const cr = colAttr ? colAttr.getX(vi) : 1;
          const cg = colAttr ? colAttr.getY(vi) : 1;
          const cb = colAttr ? colAttr.getZ(vi) : 1;
          if (isEdge) {
            edgePos.push(vPos.x, vPos.y, vPos.z);
            edgeNorm.push(vNorm.x, vNorm.y, vNorm.z);
            edgeCol.push(cr, cg, cb);
          } else {
            surfPos.push(vPos.x, vPos.y, vPos.z);
            surfNorm.push(vNorm.x, vNorm.y, vNorm.z);
            surfCol.push(cr, cg, cb);
          }
        };

        if (Array.isArray(mesh.material) && geom.groups.length > 0) {
          for (const grp of geom.groups) {
            const isEdge = mesh.material[grp.materialIndex ?? 0] === this.cutEdgeMaterial;
            for (let k = grp.start; k < grp.start + grp.count; k++) {
              const vi = idxAttr ? idxAttr.getX(k) : k;
              appendVertex(vi, isEdge);
            }
          }
        } else {
          const isEdge = mesh.material === this.cutEdgeMaterial;
          const count = idxAttr ? idxAttr.count : posAttr.count;
          for (let k = 0; k < count; k++) {
            const vi = idxAttr ? idxAttr.getX(k) : k;
            appendVertex(vi, isEdge);
          }
        }

        bone.remove(mesh);
      }

      if (surfPos.length > 0) {
        const gSurf = new THREE.BufferGeometry();
        gSurf.setAttribute('position', new THREE.Float32BufferAttribute(surfPos, 3));
        gSurf.setAttribute('normal', new THREE.Float32BufferAttribute(surfNorm, 3));
        gSurf.setAttribute('color', new THREE.Float32BufferAttribute(surfCol, 3));
        this.trackGeometry(gSurf);
        geomsStillInUse.add(gSurf);
        const mSurf = new THREE.Mesh(gSurf, this.surfaceMaterial);
        mSurf.name = `part_${bone.name}_surface`;
        mSurf.castShadow = true;
        mSurf.receiveShadow = true;
        bone.add(mSurf);
      }

      if (edgePos.length > 0) {
        const gEdge = new THREE.BufferGeometry();
        gEdge.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
        gEdge.setAttribute('normal', new THREE.Float32BufferAttribute(edgeNorm, 3));
        gEdge.setAttribute('color', new THREE.Float32BufferAttribute(edgeCol, 3));
        this.trackGeometry(gEdge);
        geomsStillInUse.add(gEdge);
        const mEdge = new THREE.Mesh(gEdge, this.cutEdgeMaterial);
        mEdge.name = `part_${bone.name}_cut_edge`;
        mEdge.castShadow = true;
        mEdge.receiveShadow = true;
        bone.add(mEdge);
      }
    }

    // Dispose and prune temporary pre-batch geometries so zero leaked BufferGeometries remain!
    for (let i = this.ownedGeometries.length - 1; i >= 0; i--) {
      const g = this.ownedGeometries[i];
      if (geomsToDispose.has(g) && !geomsStillInUse.has(g)) {
        g.dispose();
        this.ownedGeometries.splice(i, 1);
      }
    }
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[RedFoxBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
      bone.rotation.set(0, 0, 0);
      bone.quaternion.identity();
      bone.scale.set(1, 1, 1);
    }
    this.bones.root_ground.rotation.y = this.facingYawRad;
    // Completely hide `weak_core` in all normal stances (enabled ONLY during guardBreak & early recover!)
    this.bones.weak_core.visible = false;
    this.bones.weak_core.position.y = this.restBonePositions.weak_core.y - 0.055;
    this.bones.weak_core.scale.setScalar(0.34);
  }

  private solveLimbIK(
    parentBone: THREE.Bone,
    upperBone: THREE.Bone,
    lowerBone: THREE.Bone,
    pawBone: THREE.Bone,
    len1: number,
    len2: number,
    shoulderInRoot: THREE.Vector3,
    targetSoleInRoot: THREE.Vector3,
    poleHintInRoot: THREE.Vector3,
    pawPitchRad = 0,
    pawYawRad = 0,
    pawRollRad = 0
  ): void {
    const ankleH = this.spec.proportions.pawAnkleHeight;
    const clampedSoleY = Math.max(0, targetSoleInRoot.y);
    const groundBlend = THREE.MathUtils.clamp(clampedSoleY / 0.025, 0, 1);
    const effPitch = pawPitchRad * groundBlend;
    const effRoll = pawRollRad * groundBlend;

    // Never dislocate shoulder/hip from its parent torso bone!
    this._vecShoulder.copy(shoulderInRoot);
    this._vecAnkle.set(targetSoleInRoot.x, clampedSoleY + ankleH, targetSoleInRoot.z);

    this._vecDelta.copy(this._vecAnkle).sub(this._vecShoulder);
    const rawDist = this._vecDelta.length();
    const minReach = Math.abs(len1 - len2) + 0.008;
    const maxReach = len1 + len2 - 0.003;

    if (rawDist < 1e-5) {
      this._vecDir.set(0, -1, 0);
    } else {
      this._vecDir.copy(this._vecDelta).divideScalar(rawDist);
    }

    const d = THREE.MathUtils.clamp(rawDist, minReach, maxReach);
    // Clamp ankle along shoulder->target ray if airborne extension exceeds maxReach
    this._vecAnkle.copy(this._vecShoulder).addScaledVector(this._vecDir, d);

    const cosTheta1 = THREE.MathUtils.clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
    const theta1 = Math.acos(cosTheta1);

    this._vecPole.copy(poleHintInRoot);
    const proj = this._vecPole.dot(this._vecDir);
    this._vecPole.addScaledVector(this._vecDir, -proj);
    if (this._vecPole.lengthSq() < 1e-6) {
      this._vecPole.set(0, 0, -1);
      this._vecPole.addScaledVector(this._vecDir, -this._vecPole.dot(this._vecDir));
    }
    this._vecPole.normalize();

    this._vecJoint
      .copy(this._vecShoulder)
      .addScaledVector(this._vecDir, len1 * Math.cos(theta1))
      .addScaledVector(this._vecPole, len1 * Math.sin(theta1));

    this._axisY.copy(this._vecShoulder).sub(this._vecJoint).normalize();
    this._axisZ.copy(this._vecPole).negate();
    this._axisX.crossVectors(this._axisY, this._axisZ);
    if (this._axisX.lengthSq() < 1e-6) {
      this._axisX.set(1, 0, 0);
    } else {
      this._axisX.normalize();
    }
    this._axisZ.crossVectors(this._axisX, this._axisY).normalize();
    this._basisMat.makeBasis(this._axisX, this._axisY, this._axisZ);
    this._qUpperRoot.setFromRotationMatrix(this._basisMat);

    // Convert upperBone orientation from root_ground space into parentBone (`spine_chest` / `body_pelvis`) local space!
    this.bones.root_ground.getWorldQuaternion(this._qRootWorld);
    parentBone.getWorldQuaternion(this._qParentWorld);
    this._qParentRoot.copy(this._qRootWorld).invert().multiply(this._qParentWorld);
    upperBone.quaternion.copy(this._qParentRoot).invert().multiply(this._qUpperRoot);

    this._axisY.copy(this._vecJoint).sub(this._vecAnkle).normalize();
    this._axisZ.copy(this._vecPole).negate();
    this._axisX.crossVectors(this._axisY, this._axisZ);
    if (this._axisX.lengthSq() < 1e-6) {
      this._axisX.set(1, 0, 0);
    } else {
      this._axisX.normalize();
    }
    this._axisZ.crossVectors(this._axisX, this._axisY).normalize();
    this._basisMat.makeBasis(this._axisX, this._axisY, this._axisZ);
    this._qLowerRoot.setFromRotationMatrix(this._basisMat);

    lowerBone.position.set(0, -len1, 0);
    lowerBone.quaternion.copy(this._qUpperRoot).invert().multiply(this._qLowerRoot);

    pawBone.position.set(0, -len2, 0);
    this._tmpEuler.set(effPitch, pawYawRad, effRoll, 'YXZ');
    this._qPawRoot.setFromEuler(this._tmpEuler);
    pawBone.quaternion.copy(this._qLowerRoot).invert().multiply(this._qPawRoot);
  }

  private solveAllFourLegs(targets: {
    fl: THREE.Vector3;
    fr: THREE.Vector3;
    hl: THREE.Vector3;
    hr: THREE.Vector3;
    flPitch?: number;
    frPitch?: number;
    hlPitch?: number;
    hrPitch?: number;
    flYaw?: number;
    frYaw?: number;
    hlYaw?: number;
    hrYaw?: number;
    elbowSplay?: number;
  }): void {
    const prop = this.spec.proportions;
    const splay = targets.elbowSplay ?? 0.16;

    // Ensure upper limb positions stay strictly anchored at their anatomical shoulder/hip sockets!
    this.bones.leg_fl_upper.position.copy(this.restBonePositions.leg_fl_upper);
    this.bones.leg_fr_upper.position.copy(this.restBonePositions.leg_fr_upper);
    this.bones.leg_hl_upper.position.copy(this.restBonePositions.leg_hl_upper);
    this.bones.leg_hr_upper.position.copy(this.restBonePositions.leg_hr_upper);

    this.bones.root_ground.updateWorldMatrix(true, true);
    this._matRootInv.copy(this.bones.root_ground.matrixWorld).invert();

    this._shFL.copy(this._zeroOffset).applyMatrix4(this.bones.leg_fl_upper.matrixWorld).applyMatrix4(this._matRootInv);
    this._shFR.copy(this._zeroOffset).applyMatrix4(this.bones.leg_fr_upper.matrixWorld).applyMatrix4(this._matRootInv);
    this._hipHL.copy(this._zeroOffset).applyMatrix4(this.bones.leg_hl_upper.matrixWorld).applyMatrix4(this._matRootInv);
    this._hipHR.copy(this._zeroOffset).applyMatrix4(this.bones.leg_hr_upper.matrixWorld).applyMatrix4(this._matRootInv);

    this._poleFL.set(splay, 0.05, -1.0);
    this._poleFR.set(-splay, 0.05, -1.0);
    this._poleHL.set(splay * 0.9, 0.08, -1.0);
    this._poleHR.set(-splay * 0.9, 0.08, -1.0);

    this.solveLimbIK(
      this.bones.spine_chest,
      this.bones.leg_fl_upper,
      this.bones.leg_fl_lower,
      this.bones.paw_fl,
      prop.foreUpperLength,
      prop.foreLowerLength,
      this._shFL,
      targets.fl,
      this._poleFL,
      targets.flPitch ?? 0,
      targets.flYaw ?? 0.05,
      0
    );

    this.solveLimbIK(
      this.bones.spine_chest,
      this.bones.leg_fr_upper,
      this.bones.leg_fr_lower,
      this.bones.paw_fr,
      prop.foreUpperLength,
      prop.foreLowerLength,
      this._shFR,
      targets.fr,
      this._poleFR,
      targets.frPitch ?? 0,
      targets.frYaw ?? -0.05,
      0
    );

    this.solveLimbIK(
      this.bones.body_pelvis,
      this.bones.leg_hl_upper,
      this.bones.leg_hl_lower,
      this.bones.paw_hl,
      prop.hindUpperLength,
      prop.hindLowerLength,
      this._hipHL,
      targets.hl,
      this._poleHL,
      targets.hlPitch ?? 0,
      targets.hlYaw ?? 0.08,
      0
    );

    this.solveLimbIK(
      this.bones.body_pelvis,
      this.bones.leg_hr_upper,
      this.bones.leg_hr_lower,
      this.bones.paw_hr,
      prop.hindUpperLength,
      prop.hindLowerLength,
      this._hipHR,
      targets.hr,
      this._poleHR,
      targets.hrPitch ?? 0,
      targets.hrYaw ?? -0.08,
      0
    );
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
    this.setSurfaceFeedback({ telegraph: value });
  }

  public setHitFlash(value: number): void {
    this.setSurfaceFeedback({ hitFlash: value });
  }

  public getActiveClip(): RedFoxClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: RedFoxClipName = this.activeClip): number {
    return this.spec.clips[clip].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: RedFoxClipName, options?: PlayClipOptions): void {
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

  public sampleClip(clip: RedFoxClipName, timeSec: number, options?: PlayClipOptions): void {
    this.resetBonesToRest();
    const b = this.bones;
    const rest = this.restBonePositions;
    const prop = this.spec.proportions;
    const sign = options?.turnSign ?? this.turnSign;
    const useVerticalArc = options?.applyVerticalArc ?? this.applyVerticalArc;

    const flTarget = this._flTarget.set(prop.stanceFrontX, 0, prop.stanceFrontZ);
    const frTarget = this._frTarget.set(-prop.stanceFrontX, 0, prop.stanceFrontZ);
    const hlTarget = this._hlTarget.set(prop.stanceHindX, 0, prop.stanceHindZ);
    const hrTarget = this._hrTarget.set(-prop.stanceHindX, 0, prop.stanceHindZ);

    switch (clip) {
      case 'idle': {
        const cfg = this.spec.clips.idle;
        const phase = (timeSec / cfg.durationSec) * Math.PI * 2;
        const breath = Math.sin(phase);

        b.body_pelvis.position.y = rest.body_pelvis.y + breath * cfg.breathAmp * 0.45;
        b.spine_chest.position.y = rest.spine_chest.y + breath * cfg.breathAmp * 0.45;
        b.spine_chest.rotation.x = -breath * 0.018;

        b.neck.rotation.x = -breath * 0.035;
        b.head.rotation.x = breath * 0.042;
        b.head.rotation.y = Math.sin(phase * 0.5) * 0.03;

        b.ear_l.rotation.z = -0.06 + Math.sin(phase - 0.5) * cfg.earTwitchRad;
        b.ear_r.rotation.z = 0.06 - Math.sin(phase - 1.1) * cfg.earTwitchRad;

        b.mantle_leaf_l.rotation.z = Math.sin(phase - 0.6) * cfg.mantleFlutterRad;
        b.mantle_leaf_r.rotation.z = -Math.sin(phase - 0.6) * cfg.mantleFlutterRad;
        b.dorsal_bract.rotation.x = Math.sin(phase - 0.8) * (cfg.mantleFlutterRad * 0.55);

        b.tail_base.rotation.y = Math.sin(phase) * cfg.tailSwayRad;
        b.tail_base.rotation.x = Math.sin(phase) * 0.035;
        b.tail_mid.rotation.y = Math.sin(phase - 0.85) * (cfg.tailSwayRad * 1.15);
        b.tail_tip.rotation.y = Math.sin(phase - 1.65) * (cfg.tailSwayRad * 1.25);
        b.tail_tip.rotation.x = Math.sin(phase - 0.9) * 0.05;

        this.solveAllFourLegs({ fl: flTarget, fr: frTarget, hl: hlTarget, hr: hrTarget });
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const phase = u * Math.PI * 2;

        const swingA = Math.max(0, Math.sin(phase));
        const swingB = Math.max(0, -Math.sin(phase));
        const strideCos = -Math.cos(phase);

        const bob = Math.abs(Math.sin(phase)) * cfg.bodyBobAmp;
        b.body_pelvis.position.y = rest.body_pelvis.y + (useVerticalArc ? bob : 0);
        b.body_pelvis.rotation.x = Math.sin(phase * 2) * cfg.spinePitchRad;
        b.body_pelvis.rotation.z = Math.sin(phase) * 0.038;

        b.spine_chest.rotation.y = -Math.sin(phase) * 0.055;
        b.neck.rotation.x = -Math.sin(phase * 2) * 0.045;
        b.head.rotation.x = Math.sin(phase * 2) * 0.035;

        b.ear_l.rotation.x = -0.10 - bob * 1.8;
        b.ear_r.rotation.x = -0.10 - bob * 1.8;
        b.mantle_leaf_l.rotation.z = swingA * 0.14;
        b.mantle_leaf_r.rotation.z = -swingB * 0.14;

        b.tail_base.rotation.x = -0.08 + Math.sin(phase * 2 - 0.6) * cfg.tailBounceRad;
        b.tail_base.rotation.y = Math.sin(phase - 0.4) * 0.14;
        b.tail_mid.rotation.x = Math.sin(phase * 2 - 1.2) * (cfg.tailBounceRad * 0.8);
        b.tail_tip.rotation.y = Math.sin(phase - 1.1) * 0.18;

        flTarget.z += strideCos * cfg.strideZ;
        flTarget.y = swingA * cfg.stepHeight;

        hrTarget.z += strideCos * cfg.strideZ;
        hrTarget.y = swingA * (cfg.stepHeight * 0.92);

        frTarget.z -= strideCos * cfg.strideZ;
        frTarget.y = swingB * cfg.stepHeight;

        hlTarget.z -= strideCos * cfg.strideZ;
        hlTarget.y = swingB * (cfg.stepHeight * 0.92);

        this.solveAllFourLegs({
          fl: flTarget,
          fr: frTarget,
          hl: hlTarget,
          hr: hrTarget,
          flPitch: swingA * 0.36,
          hrPitch: swingA * 0.32,
          frPitch: swingB * 0.36,
          hlPitch: swingB * 0.32
        });
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const arc = Math.sin(u * Math.PI);
        const hopY = useVerticalArc ? arc * cfg.hopHeight : 0;

        b.body_pelvis.position.y = rest.body_pelvis.y + hopY;
        b.body_pelvis.rotation.z = -sign * arc * cfg.bankRollRad;
        b.body_pelvis.rotation.y = sign * arc * (cfg.spineBendYawRad * 0.45);
        b.spine_chest.rotation.y = sign * arc * cfg.spineBendYawRad;
        b.neck.rotation.y = sign * arc * (cfg.spineBendYawRad * 0.65);
        b.head.rotation.y = sign * arc * (cfg.spineBendYawRad * 0.55);

        const drag = -sign * Math.sin(Math.pow(u, 0.85) * Math.PI) * cfg.tailDragYawRad;
        b.tail_base.rotation.y = drag * 0.65;
        b.tail_mid.rotation.y = drag * 0.85;
        b.tail_tip.rotation.y = drag * 0.95;
        b.tail_base.rotation.z = sign * arc * 0.16;

        b.mantle_leaf_l.rotation.z = arc * 0.18;
        b.mantle_leaf_r.rotation.z = -arc * 0.18;

        const stepFirst = Math.max(0, Math.sin(u * Math.PI * 2)) * cfg.stepLiftHeight;
        const stepSecond = Math.max(0, -Math.sin(u * Math.PI * 2)) * cfg.stepLiftHeight;

        flTarget.y = stepFirst;
        hrTarget.y = stepFirst * 0.8;
        frTarget.y = stepSecond;
        hlTarget.y = stepSecond * 0.8;
        flTarget.x += sign * arc * 0.03;
        frTarget.x += sign * arc * 0.03;

        this.solveAllFourLegs({
          fl: flTarget,
          fr: frTarget,
          hl: hlTarget,
          hr: hrTarget,
          flYaw: sign * arc * 0.22,
          frYaw: sign * arc * 0.22
        });
        break;
      }

      case 'charge': {
        // Low-slung horizontal pounce-wedge telegraph (红狐低伏弓背前压蓄势):
        // Lower torso & chest close to ground, shift center of mass forward, pin ears & flatten giant tail backward.
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.2);
        const tremor = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2) * cfg.tremorAmp * u;

        b.body_pelvis.position.set(
          tremor,
          rest.body_pelvis.y + cfg.pelvisLiftY * ease,
          rest.body_pelvis.z + 0.088 * ease
        );
        const crouchPitch = 0.22 * ease;
        b.body_pelvis.rotation.x = crouchPitch;

        b.spine_chest.position.y = rest.spine_chest.y + cfg.chestDropY * ease * 0.24;
        b.spine_chest.rotation.x = 0.06 * ease;

        b.neck.rotation.x = -0.18 * ease;
        b.head.rotation.x = -0.16 * ease;
        b.jaw.rotation.x = 0.10 * ease;

        b.ear_l.rotation.x = -0.48 * ease;
        b.ear_l.rotation.z = -0.20 * ease;
        b.ear_r.rotation.x = -0.48 * ease;
        b.ear_r.rotation.z = 0.20 * ease;

        b.mantle_leaf_l.rotation.z = cfg.mantleFlareRad * ease;
        b.mantle_leaf_l.rotation.y = -0.24 * ease;
        b.mantle_leaf_r.rotation.z = -cfg.mantleFlareRad * ease;
        b.mantle_leaf_r.rotation.y = 0.24 * ease;
        b.dorsal_bract.rotation.x = 0.22 * ease;

        b.tail_base.rotation.x = -crouchPitch + cfg.tailCoilPitchRad * 1.12 * ease;
        b.tail_mid.rotation.x = cfg.tailCoilPitchRad * 0.42 * ease;
        b.tail_tip.rotation.x = -0.18 * ease;
        b.tail_tip.position.x = tremor * 0.8;

        flTarget.set(prop.stanceFrontX + cfg.frontBraceWideX * ease, 0, prop.stanceFrontZ + cfg.frontBraceForwardZ * ease);
        frTarget.set(-(prop.stanceFrontX + cfg.frontBraceWideX * ease), 0, prop.stanceFrontZ + cfg.frontBraceForwardZ * ease);
        hlTarget.set(prop.stanceHindX + 0.024 * ease, 0, prop.stanceHindZ - 0.035 * ease);
        hrTarget.set(-(prop.stanceHindX + 0.024 * ease), 0, prop.stanceHindZ - 0.035 * ease);

        this.solveAllFourLegs({
          fl: flTarget,
          fr: frTarget,
          hl: hlTarget,
          hr: hrTarget,
          flYaw: 0.14 * ease,
          frYaw: -0.14 * ease,
          elbowSplay: 0.16 + 0.32 * ease
        });
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < cfg.airStart) {
          const p = u / cfg.airStart;
          b.body_pelvis.position.y = THREE.MathUtils.lerp(rest.body_pelvis.y - 0.105, rest.body_pelvis.y + 0.03, p);
          b.body_pelvis.position.z = THREE.MathUtils.lerp(rest.body_pelvis.z + 0.088, rest.body_pelvis.z + 0.125, p);
          b.body_pelvis.rotation.x = THREE.MathUtils.lerp(0.28, -0.18, p);
          b.spine_chest.rotation.x = THREE.MathUtils.lerp(0.10, -0.06, p);
          b.neck.rotation.x = -0.18 * (1 - p);
          b.jaw.rotation.x = 0.10 + 0.22 * p;
          b.tail_base.rotation.x = THREE.MathUtils.lerp(-1.10, -0.56, p);
          b.tail_mid.rotation.x = -0.26;
          flTarget.x += 0.056 * (1 - p * 0.5);
          frTarget.x -= 0.056 * (1 - p * 0.5);
          flTarget.z += 0.068 + 0.06 * p;
          frTarget.z += 0.068 + 0.06 * p;
          flTarget.y = 0.04 * p;
          frTarget.y = 0.04 * p;
          this.solveAllFourLegs({ fl: flTarget, fr: frTarget, hl: hlTarget, hr: hrTarget, elbowSplay: 0.42 - 0.08 * p });
        } else if (u < cfg.airEnd) {
          const airU = (u - cfg.airStart) / (cfg.airEnd - cfg.airStart);
          const arc = Math.sin(airU * Math.PI);
          const liftY = useVerticalArc ? arc * cfg.apexHeight : 0;
          const surgeZ = Math.sin(airU * Math.PI * 0.85) * cfg.lungeLocalZ;

          b.body_pelvis.position.set(0, rest.body_pelvis.y + liftY, rest.body_pelvis.z + surgeZ);
          b.body_pelvis.rotation.x = THREE.MathUtils.lerp(-0.26, 0.24, airU);
          b.spine_chest.rotation.x = -0.08 * arc;

          const biteCurve = airU < 0.65 ? Math.sin((airU / 0.65) * Math.PI * 0.5) : Math.max(0, 1 - (airU - 0.65) / 0.18);
          b.jaw.rotation.x = biteCurve * cfg.jawBiteRad;
          b.head.rotation.x = -0.16 * biteCurve + 0.12 * (1 - biteCurve);

          b.ear_l.rotation.x = -0.42 * arc;
          b.ear_r.rotation.x = -0.42 * arc;
          b.mantle_leaf_l.rotation.z = 0.48 * arc;
          b.mantle_leaf_r.rotation.z = -0.48 * arc;

          b.tail_base.rotation.x = -0.56 * arc;
          b.tail_mid.rotation.x = -0.24 * arc;
          b.tail_tip.rotation.x = 0.22 * arc;

          const slashIn = Math.sin(airU * Math.PI) * 0.085;
          flTarget.set(prop.stanceFrontX - slashIn, liftY + 0.13 * arc, prop.stanceFrontZ + surgeZ + 0.20 * arc);
          frTarget.set(-(prop.stanceFrontX - slashIn), liftY + 0.15 * arc, prop.stanceFrontZ + surgeZ + 0.22 * arc);
          hlTarget.set(prop.stanceHindX, liftY * 0.72 + 0.04 * arc, prop.stanceHindZ + surgeZ - 0.12 * arc);
          hrTarget.set(-prop.stanceHindX, liftY * 0.72 + 0.04 * arc, prop.stanceHindZ + surgeZ - 0.12 * arc);

          this.solveAllFourLegs({
            fl: flTarget,
            fr: frTarget,
            hl: hlTarget,
            hr: hrTarget,
            flPitch: -0.48 * arc,
            frPitch: -0.52 * arc,
            hlPitch: 0.55 * arc,
            hrPitch: 0.55 * arc,
            elbowSplay: 0.30
          });
        } else {
          const landU = (u - cfg.airEnd) / (1 - cfg.airEnd);
          const cushion = Math.sin(landU * Math.PI);
          const residualZ = (1 - landU) * cfg.lungeLocalZ * 0.45;

          b.body_pelvis.position.set(0, rest.body_pelvis.y + cfg.landCrouchY * cushion, rest.body_pelvis.z + residualZ);
          b.body_pelvis.rotation.x = 0.18 * cushion;
          b.neck.rotation.x = -0.14 * cushion;

          b.mantle_leaf_l.rotation.z = 0.24 * cushion;
          b.mantle_leaf_r.rotation.z = -0.24 * cushion;
          b.tail_base.rotation.x = 0.22 * cushion;

          flTarget.set(prop.stanceFrontX + 0.035 * cushion, 0, prop.stanceFrontZ + residualZ);
          frTarget.set(-(prop.stanceFrontX + 0.035 * cushion), 0, prop.stanceFrontZ + residualZ);
          hlTarget.set(prop.stanceHindX, 0, prop.stanceHindZ + residualZ);
          hrTarget.set(-prop.stanceHindX, 0, prop.stanceHindZ + residualZ);

          this.solveAllFourLegs({ fl: flTarget, fr: frTarget, hl: hlTarget, hr: hrTarget, elbowSplay: 0.28 });
        }
        break;
      }

      case 'attackTailCleave': {
        const cfg = this.spec.clips.attackTailCleave;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        let twist = 0;
        let tailSweep = 0;
        let tailFlat = 0;
        let stompLift = 0;

        if (u < cfg.windupEnd) {
          const w = 1 - Math.pow(1 - u / cfg.windupEnd, 2.0);
          twist = -w * 0.62;
          tailSweep = -w * 0.75;
          tailFlat = w * 0.35;
          stompLift = Math.sin(w * Math.PI * 0.85) * cfg.forepawStompHeight;
        } else if (u < cfg.cleaveEnd) {
          const c = (u - cfg.windupEnd) / (cfg.cleaveEnd - cfg.windupEnd);
          const whip = 1 - Math.pow(1 - c, 2.8);
          twist = THREE.MathUtils.lerp(-0.62, 1.0, whip);
          tailSweep = THREE.MathUtils.lerp(-0.75, 1.0, whip);
          tailFlat = Math.sin(c * Math.PI * 0.85) * 1.0 + 0.25 * (1 - c);
          stompLift = (1 - Math.min(1, c * 3.2)) * cfg.forepawStompHeight * 0.4;
        } else {
          const r = (u - cfg.cleaveEnd) / (1 - cfg.cleaveEnd);
          const settle = Math.pow(1 - r, 2.0);
          twist = settle;
          tailSweep = settle * (1 + 0.15 * Math.sin(r * Math.PI * 2));
          tailFlat = settle * 0.3;
          stompLift = 0;
        }

        b.body_pelvis.position.y = rest.body_pelvis.y - 0.045 * Math.abs(twist);
        b.body_pelvis.rotation.y = sign * twist * cfg.torsoTwistYawRad;
        b.spine_chest.rotation.y = sign * twist * (cfg.torsoTwistYawRad * 0.55);
        b.neck.rotation.y = -sign * twist * (cfg.torsoTwistYawRad * 0.45);
        b.head.rotation.y = -sign * twist * (cfg.torsoTwistYawRad * 0.45);
        b.jaw.rotation.x = Math.max(0, tailSweep) * 0.32;

        b.tail_base.rotation.order = 'YXZ';
        b.tail_base.rotation.y = sign * tailSweep * cfg.tailSweepYawRad;
        b.tail_base.rotation.x = -tailFlat * cfg.tailFlattenPitchRad;
        b.tail_base.rotation.z = -sign * tailFlat * 0.48;

        b.tail_mid.rotation.order = 'YXZ';
        b.tail_mid.rotation.y = sign * tailSweep * (cfg.tailSweepYawRad * 0.58);
        b.tail_mid.rotation.x = -tailFlat * 0.28;

        b.tail_tip.rotation.y = sign * tailSweep * (cfg.tailSweepYawRad * 0.42);

        b.mantle_leaf_l.rotation.z = 0.35 * Math.abs(tailSweep);
        b.mantle_leaf_r.rotation.z = -0.35 * Math.abs(tailSweep);

        if (sign > 0) {
          frTarget.y = stompLift;
          frTarget.z += Math.max(0, twist) * 0.05;
        } else {
          flTarget.y = stompLift;
          flTarget.z += Math.max(0, twist) * 0.05;
        }
        flTarget.x += 0.03;
        frTarget.x -= 0.03;

        this.solveAllFourLegs({ fl: flTarget, fr: frTarget, hl: hlTarget, hr: hrTarget, elbowSplay: 0.26 });
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const impulse = Math.sin(Math.pow(u, 0.65) * Math.PI);

        b.body_pelvis.position.set(
          sign * 0.025 * impulse,
          rest.body_pelvis.y - 0.035 * impulse,
          rest.body_pelvis.z + cfg.recoilBackZ * impulse
        );
        b.body_pelvis.rotation.set(
          cfg.recoilPitchRad * 0.45 * impulse,
          cfg.recoilYawRad * sign * impulse,
          0.10 * sign * impulse
        );

        b.spine_chest.rotation.x = cfg.recoilPitchRad * 0.55 * impulse;
        b.neck.rotation.x = cfg.recoilPitchRad * 0.65 * impulse;
        b.head.rotation.x = cfg.recoilPitchRad * 0.55 * impulse;
        b.head.rotation.y = cfg.recoilYawRad * 0.7 * sign * impulse;
        b.jaw.rotation.x = 0.28 * impulse;

        b.ear_l.rotation.x = cfg.earPinRad * impulse;
        b.ear_l.rotation.z = -0.25 * impulse;
        b.ear_r.rotation.x = cfg.earPinRad * impulse;
        b.ear_r.rotation.z = 0.25 * impulse;

        b.mantle_leaf_l.rotation.z = 0.38 * impulse;
        b.mantle_leaf_r.rotation.z = -0.38 * impulse;
        b.dorsal_bract.rotation.x = 0.24 * impulse;

        b.tail_base.rotation.y = -sign * cfg.tailWhipRad * impulse;
        b.tail_mid.rotation.y = -sign * cfg.tailWhipRad * 0.85 * impulse;
        b.tail_tip.rotation.y = -sign * cfg.tailWhipRad * 0.9 * impulse;

        this.solveAllFourLegs({ fl: flTarget, fr: frTarget, hl: hlTarget, hr: hrTarget, elbowSplay: 0.24 });
        break;
      }

      case 'guardBreak': {
        const cfg = this.spec.clips.guardBreak;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const openEase = u < 0.28 ? 1 - Math.pow(1 - u / 0.28, 2.6) : 1.0;
        const pant = u >= 0.28 ? Math.sin((u - 0.28) * Math.PI * 6) * 0.015 : 0;

        b.body_pelvis.position.set(0, rest.body_pelvis.y + cfg.collapsePelvisY * openEase + pant, rest.body_pelvis.z - 0.02 * openEase);
        b.body_pelvis.rotation.x = 0.24 * openEase;

        b.spine_chest.position.y = rest.spine_chest.y + (cfg.collapseChestY - cfg.collapsePelvisY) * 0.35 * openEase;
        b.spine_chest.rotation.x = 0.14 * openEase;

        b.neck.rotation.x = 0.22 * openEase;
        b.head.rotation.x = 0.16 * openEase + pant * 1.6;
        b.jaw.rotation.x = (0.24 + pant * 2.5) * openEase;

        b.ear_l.rotation.z = -0.48 * openEase;
        b.ear_l.rotation.x = -0.22 * openEase;
        b.ear_r.rotation.z = 0.48 * openEase;
        b.ear_r.rotation.x = -0.22 * openEase;

        b.mantle_leaf_l.rotation.z = cfg.mantleOpenRollRad * openEase;
        b.mantle_leaf_l.rotation.x = 0.25 * openEase;
        b.mantle_leaf_r.rotation.z = -cfg.mantleOpenRollRad * openEase;
        b.mantle_leaf_r.rotation.x = 0.25 * openEase;
        b.dorsal_bract.rotation.x = Math.abs(cfg.dorsalOpenPitchRad) * 1.48 * openEase;

        const pulse = 1 + (u >= 0.28 ? Math.sin((u - 0.28) * Math.PI * 8) * 0.07 : 0);
        b.weak_core.visible = openEase > 0.02;
        b.weak_core.position.y = THREE.MathUtils.lerp(rest.weak_core.y - 0.055, rest.weak_core.y + cfg.weakCoreLiftY, openEase);
        b.weak_core.position.z = rest.weak_core.z + 0.025 * openEase;
        b.weak_core.rotation.x = -(0.38 * openEase);
        b.weak_core.rotation.y = timeSec * 2.4 * openEase;
        b.weak_core.scale.setScalar(THREE.MathUtils.lerp(0.34, cfg.weakCoreOpenScale * pulse, openEase));

        b.tail_base.rotation.x = -0.68 * openEase;
        b.tail_mid.rotation.x = -0.22 * openEase;
        b.tail_tip.rotation.x = 0.28 * openEase;

        flTarget.set(prop.stanceFrontX + cfg.foreSplayX * openEase, 0, prop.stanceFrontZ + 0.045 * openEase);
        frTarget.set(-(prop.stanceFrontX + cfg.foreSplayX * openEase), 0, prop.stanceFrontZ + 0.045 * openEase);
        hlTarget.set(prop.stanceHindX + 0.035 * openEase, 0, prop.stanceHindZ - 0.02 * openEase);
        hrTarget.set(-(prop.stanceHindX + 0.035 * openEase), 0, prop.stanceHindZ - 0.02 * openEase);

        this.solveAllFourLegs({
          fl: flTarget,
          fr: frTarget,
          hl: hlTarget,
          hr: hrTarget,
          flYaw: 0.22 * openEase,
          frYaw: -0.22 * openEase,
          elbowSplay: 0.42 * openEase + 0.16
        });
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const bodyStandRemain = Math.pow(1 - u, 2.4);
        const coreCloseRemain = Math.pow(Math.max(0, 1 - u / 0.25), 2.0);
        const closeRemain = bodyStandRemain;
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec) *
          cfg.initialShakeAmp;

        b.body_pelvis.position.y = rest.body_pelvis.y - 0.095 * bodyStandRemain - spring * 0.12;
        b.body_pelvis.rotation.z = spring * 0.55;
        b.body_pelvis.rotation.x = 0.22 * bodyStandRemain;

        b.spine_chest.rotation.z = -spring * 0.75;
        b.head.rotation.z = spring * 1.45;
        b.head.rotation.x = 0.14 * bodyStandRemain;

        b.mantle_leaf_l.rotation.z = 1.24 * coreCloseRemain + Math.abs(spring) * 0.25;
        b.mantle_leaf_r.rotation.z = -1.24 * coreCloseRemain - Math.abs(spring) * 0.25;
        b.dorsal_bract.rotation.x = 1.58 * coreCloseRemain;

        b.weak_core.visible = coreCloseRemain > 0.015;
        b.weak_core.position.y = THREE.MathUtils.lerp(rest.weak_core.y - 0.055, rest.weak_core.y + 0.155, coreCloseRemain);
        b.weak_core.scale.setScalar(THREE.MathUtils.lerp(0.34, 1.24, coreCloseRemain));

        b.tail_base.rotation.x = -0.55 * closeRemain + spring * 0.6;
        b.tail_base.rotation.y = spring * 0.9;
        b.tail_mid.rotation.y = -spring * 1.1;

        flTarget.x += 0.075 * closeRemain;
        frTarget.x -= 0.075 * closeRemain;

        this.solveAllFourLegs({
          fl: flTarget,
          fr: frTarget,
          hl: hlTarget,
          hr: hrTarget,
          elbowSplay: 0.16 + 0.26 * closeRemain
        });
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.5);

        b.body_pelvis.position.set(
          sign * 0.025 * ease,
          rest.body_pelvis.y + cfg.pelvisDropY * ease,
          rest.body_pelvis.z - 0.02 * ease
        );
        b.body_pelvis.rotation.set(0.05 * ease, 0, sign * cfg.sideRollRad * ease);

        b.spine_chest.position.y = rest.spine_chest.y + (cfg.chestDropY - cfg.pelvisDropY) * ease;
        b.spine_chest.rotation.x = -0.06 * ease;

        b.neck.rotation.x = -0.18 * ease;
        b.head.rotation.set(0.14 * ease, sign * 0.22 * ease, sign * 0.18 * ease);

        b.ear_l.rotation.z = -0.68 * ease;
        b.ear_l.rotation.x = -0.25 * ease;
        b.ear_r.rotation.z = 0.68 * ease;
        b.ear_r.rotation.x = -0.25 * ease;

        b.mantle_leaf_l.rotation.z = 0.22 * ease;
        b.mantle_leaf_r.rotation.z = -0.22 * ease;

        b.tail_base.rotation.order = 'YXZ';
        b.tail_base.rotation.y = sign * 0.58 * ease;
        b.tail_base.rotation.x = cfg.tailDroopPitchRad * 0.64 * ease;
        b.tail_mid.rotation.x = -0.16 * ease;
        b.tail_mid.rotation.y = sign * 0.34 * ease;
        b.tail_tip.rotation.x = 0.42 * ease;

        flTarget.set(prop.stanceFrontX + cfg.pawSplayX * ease, 0, prop.stanceFrontZ + 0.085 * ease);
        frTarget.set(-(prop.stanceFrontX + cfg.pawSplayX * ease), 0, prop.stanceFrontZ + 0.085 * ease);
        hlTarget.set(prop.stanceHindX + cfg.pawSplayX * ease, 0, prop.stanceHindZ - 0.065 * ease);
        hrTarget.set(-(prop.stanceHindX + cfg.pawSplayX * ease), 0, prop.stanceHindZ - 0.065 * ease);

        this.solveAllFourLegs({
          fl: flTarget,
          fr: frTarget,
          hl: hlTarget,
          hr: hrTarget,
          flYaw: 0.34 * ease,
          frYaw: -0.34 * ease,
          hlYaw: 0.32 * ease,
          hrYaw: -0.32 * ease,
          elbowSplay: 0.58 * ease + 0.16
        });
        break;
      }
    }

    this.root.updateWorldMatrix(true, true);
  }

  public getSocketWorldPosition(socket: RedFoxSocketName, target = new THREE.Vector3()): THREE.Vector3 {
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

export function createRedFoxRig(customSpec?: Partial<RedFoxAssetSpec>): RedFoxRig {
  return new RedFoxRig(customSpec);
}
