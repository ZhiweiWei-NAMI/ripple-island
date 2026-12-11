import * as THREE from 'three';
import assetSpecJson from './asset.json';

export const ACTOR_ADAPTER_ABI = 'ripple.actor/v1' as const;

export type BellbeastClipName =
  | 'idle'
  | 'move'
  | 'turn'
  | 'charge'
  | 'attack'
  | 'hit'
  | 'recover'
  | 'defeat';

export type BellbeastClipInput = BellbeastClipName | 'telegraph';
export type CompassDirection8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type BellbeastSocketName =
  | 'ground'
  | 'soleFL'
  | 'soleFR'
  | 'soleBL'
  | 'soleBR'
  | 'headFront'
  | 'chestHit'
  | 'centerMass'
  | 'weakPoint'
  | 'waveMount';

export type BellbeastBoneName =
  | 'root_ground'
  | 'body_lift'
  | 'plastron_core'
  | 'shell_bell'
  | 'crown_star'
  | 'neck_slide'
  | 'head_stone'
  | 'tail_stone'
  | 'hip_fl'
  | 'foot_fl'
  | 'hip_fr'
  | 'foot_fr'
  | 'hip_bl'
  | 'foot_bl'
  | 'hip_br'
  | 'foot_br';

export type BellbeastPawnPhase =
  | 'idle'
  | 'walk'
  | 'windup'
  | 'charge'
  | 'active'
  | 'attack'
  | 'recover'
  | 'rest'
  | 'hurt'
  | 'dead'
  | string;

export interface BellbeastAdapterPawn {
  id?: string;
  look?: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed?: number;
  phase: BellbeastPawnPhase;
  progress?: number;
  hitFlash?: number;
}

export interface BellbeastAdapterGameState {
  tick?: number;
  elapsed?: number;
  epoch?: number;
}

export interface ActorAdapter {
  readonly world: THREE.Group;
  update(state: BellbeastAdapterGameState, pawn: BellbeastAdapterPawn): void;
  dispose(): void;
}

export interface AuthoredActor {
  readonly schema: typeof ACTOR_ADAPTER_ABI;
  readonly look: string;
  readonly originalSource: string;
  readonly rights: string;
  readonly create: (entityId: string) => ActorAdapter;
}

export interface BellbeastAssetSpec {
  schema: string;
  id: string;
  displayName: string;
  island: string;
  category: string;
  palette: Record<string, string>;
  proportions: {
    shellApexY: number;
    crownApexY: number;
    shellSeatY: number;
    shellKnuckleY: number;
    shellWaistY: number;
    shellSkirtY: number;
    frontArchLiftY: number;
    shellSeatRadius: number;
    shellKnuckleRadius: number;
    shellWaistRadius: number;
    shellSkirtRadius: number;
    crownStarOuterLerp: number;
    crownStarInnerLerp: number;
    crownCapThickness: number;
    paperEdgeThickness: number;
    headRadiusX: number;
    headRadiusY: number;
    headRadiusZ: number;
    footSoleRadiusX: number;
    footSoleRadiusZ: number;
    footHeightY: number;
  };
  bones: Array<{
    name: string;
    parent: string | null;
    position: [number, number, number];
  }>;
  sockets: Record<
    BellbeastSocketName,
    {
      bone: BellbeastBoneName;
      offset: [number, number, number];
      purpose: string;
    }
  >;
  clips: {
    idle: {
      durationSec: number;
      loop: boolean;
      breathLiftAmp: number;
      shellScaleAmp: number;
      headPeekAmp: number;
      headNodRad: number;
      tailSwayRad: number;
    };
    move: {
      durationSec: number;
      loop: boolean;
      stepLiftY: number;
      strideZ: number;
      shellRollRad: number;
      shellBobY: number;
      headBobZ: number;
      suggestedForwardStepMeters: number;
    };
    turn: {
      durationSec: number;
      loop: boolean;
      stepLiftY: number;
      bankTiltRad: number;
      shellTwistYawRad: number;
      headLeadYawRad: number;
    };
    charge: {
      durationSec: number;
      loop: boolean;
      shellRaiseY: number;
      shellPitchBackRad: number;
      headSemiTuckZ: number;
      legBraceOutX: number;
      tremorHz: number;
      tremorAmp: number;
    };
    attack: {
      durationSec: number;
      loop: boolean;
      windupApexY: number;
      slamImpactPhase: number;
      holdEndPhase: number;
      slamDropY: number;
      slamSquashScale: [number, number, number];
      kneeBendDropY: number;
      kneeSplayX: number;
      headSlamTuckZ: number;
      ringVibHz: number;
      ringVibAmp: number;
    };
    hit: {
      durationSec: number;
      loop: boolean;
      headRetractZ: number;
      recoilPitchRad: number;
      recoilRollRad: number;
      recoilYawRad: number;
      recoilLiftY: number;
    };
    recover: {
      durationSec: number;
      loop: boolean;
      dampingHz: number;
      dampingDecay: number;
      initialTiltRad: number;
      headEmergeStart: number;
      headRetractFromZ: number;
    };
    defeat: {
      durationSec: number;
      loop: boolean;
      shellCollapseDropY: number;
      shellListRollRad: number;
      headFullTuckZ: number;
      tailTuckZ: number;
      footSplayX: number;
      footSplayZ: number;
    };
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

const DEFAULT_SPEC = assetSpecJson as unknown as BellbeastAssetSpec;
const SHELL_SIDES = 10;

interface SurfaceUniforms {
  uTelegraph: { value: number };
  uHitFlash: { value: number };
  uTelegraphColor: { value: THREE.Color };
  uHitFlashColor: { value: THREE.Color };
}

function resolveCanonicalClip(clip: BellbeastClipInput): BellbeastClipName {
  return clip === 'telegraph' ? 'charge' : clip;
}

function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: { roughness: number; isCutEdge: boolean }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
    side: THREE.DoubleSide,
    roughness: opts.roughness,
    metalness: 0.02
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;

    shader.fragmentShader =
      `uniform float uTelegraph;\nuniform float uHitFlash;\nuniform vec3 uTelegraphColor;\nuniform vec3 uHitFlashColor;\n` +
      shader.fragmentShader;

    const cutEdgeGuard = opts.isCutEdge
      ? `outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.82);`
      : ``;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      ${cutEdgeGuard}
      if (uTelegraph > 0.001) {
        vec3 viewDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normalize(normal), viewDir)), 0.0, 1.0), 1.9);
        float tW = clamp(uTelegraph, 0.0, 1.0);
        outgoingLight += uTelegraphColor * (rim * 1.38 + 0.12) * tW;
      }
      if (uHitFlash > 0.001) {
        float hW = clamp(uHitFlash, 0.0, 1.0);
        float facetLuma = clamp(dot(outgoingLight, vec3(0.299, 0.587, 0.114)), 0.0, 1.2);
        float facetShade = mix(0.68, 1.06, clamp(facetLuma * 1.45, 0.0, 1.0));
        vec3 sculptedFlash = mix(outgoingLight * 1.18, uHitFlashColor * facetShade, 0.72);
        outgoingLight = mix(outgoingLight, sculptedFlash, hW);
      }
      #include <opaque_fragment>
      `
    );
  };

  return mat;
}

interface RawPartGeometry {
  surfPos: number[];
  surfCol: number[];
  edgePos: number[];
  edgeCol: number[];
}

class PapercraftBuilder {
  public readonly surfPos: number[] = [];
  public readonly surfCol: number[] = [];
  public readonly edgePos: number[] = [];
  public readonly edgeCol: number[] = [];
  private readonly e1 = new THREE.Vector3();
  private readonly e2 = new THREE.Vector3();
  private readonly cr = new THREE.Vector3();

  public addTri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    outDir: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color = ca,
    cc: THREE.Color = ca,
    isEdge = false
  ): void {
    this.e1.subVectors(b, a);
    this.e2.subVectors(c, a);
    this.cr.crossVectors(this.e1, this.e2);
    if (this.cr.lengthSq() < 1e-13) return;

    const pos = isEdge ? this.edgePos : this.surfPos;
    const col = isEdge ? this.edgeCol : this.surfCol;
    if (this.cr.dot(outDir) >= 0) {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    } else {
      pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      col.push(ca.r, ca.g, ca.b, cc.r, cc.g, cc.b, cb.r, cb.g, cb.b);
    }
  }

  public addQuad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    outDir: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color = ca,
    cc: THREE.Color = ca,
    cd: THREE.Color = ca,
    isEdge = false
  ): void {
    this.addTri(a, b, c, outDir, ca, cb, cc, isEdge);
    this.addTri(a, c, d, outDir, ca, cc, cd, isEdge);
  }

  public raw(): RawPartGeometry {
    return {
      surfPos: this.surfPos,
      surfCol: this.surfCol,
      edgePos: this.edgePos,
      edgeCol: this.edgeCol
    };
  }
}

/**
 * Packs rigid bone-attached papercraft subparts into a single dual-group THREE.SkinnedMesh
 * in rest pose (Group 0 -> surfaceMaterial, Group 1 -> cutEdgeMaterial), cutting draw calls to <= 2
 * and fulfilling main's ripple.actor/v1 verifyActor SkinnedMesh contract.
 */
class SkinnedPapercraftPacker {
  private readonly surfPos: number[] = [];
  private readonly surfCol: number[] = [];
  private readonly surfSkinIdx: number[] = [];
  private readonly surfSkinWgt: number[] = [];

  private readonly edgePos: number[] = [];
  private readonly edgeCol: number[] = [];
  private readonly edgeSkinIdx: number[] = [];
  private readonly edgeSkinWgt: number[] = [];

  private readonly tmpV = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();

  public appendPart(
    part: RawPartGeometry,
    boneIndex: number,
    boneWorldMatrix: THREE.Matrix4,
    localTransform?: THREE.Matrix4
  ): void {
    this.tmpMat.copy(boneWorldMatrix);
    if (localTransform) {
      this.tmpMat.multiply(localTransform);
    }

    const pushStream = (
      srcPos: number[],
      srcCol: number[],
      dstPos: number[],
      dstCol: number[],
      dstIdx: number[],
      dstWgt: number[]
    ) => {
      for (let i = 0; i < srcPos.length; i += 3) {
        this.tmpV.set(srcPos[i], srcPos[i + 1], srcPos[i + 2]).applyMatrix4(this.tmpMat);
        dstPos.push(this.tmpV.x, this.tmpV.y, this.tmpV.z);
        dstCol.push(srcCol[i], srcCol[i + 1], srcCol[i + 2]);
        dstIdx.push(boneIndex, 0, 0, 0);
        dstWgt.push(1, 0, 0, 0);
      }
    };

    pushStream(part.surfPos, part.surfCol, this.surfPos, this.surfCol, this.surfSkinIdx, this.surfSkinWgt);
    pushStream(part.edgePos, part.edgeCol, this.edgePos, this.edgeCol, this.edgeSkinIdx, this.edgeSkinWgt);
  }

  public buildGeometry(): THREE.BufferGeometry {
    const allPos = [...this.surfPos, ...this.edgePos];
    const allCol = [...this.surfCol, ...this.edgeCol];
    const allIdx = [...this.surfSkinIdx, ...this.edgeSkinIdx];
    const allWgt = [...this.surfSkinWgt, ...this.edgeSkinWgt];

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(allPos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(allCol, 3));
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(allIdx, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(allWgt, 4));

    geom.clearGroups();
    const surfVerts = this.surfPos.length / 3;
    const edgeVerts = this.edgePos.length / 3;
    if (surfVerts > 0) geom.addGroup(0, surfVerts, 0);
    if (edgeVerts > 0) geom.addGroup(surfVerts, edgeVerts, 1);

    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    return geom;
  }
}

function getWorldRestOrigin(spec: BellbeastAssetSpec, targetBone: BellbeastBoneName): THREE.Vector3 {
  const byName = new Map(spec.bones.map((b) => [b.name, b]));
  const acc = new THREE.Vector3();
  let cur = byName.get(targetBone);
  while (cur) {
    acc.x += cur.position[0];
    acc.y += cur.position[1];
    acc.z += cur.position[2];
    cur = cur.parent ? byName.get(cur.parent) : undefined;
  }
  return acc;
}

/**
 * Zig-zag scalloped polygonal bell-skirt arch profile:
 * - k=0, 1, 9: wide vaulted front arch clearing the plump dark-plum head & vertical eyes in 33° SE/S/SW views
 * - k=2, 8: crisp downward折角 dip between front arch and forelegs, then subtle arch over hind legs (k=3, 7)
 * - k=4, 6: crisp rear-flank折角 dip framing the short faceted stone tail at k=5
 */
function bellArchFactor(kIdx: number): number {
  const idx = ((kIdx % SHELL_SIDES) + SHELL_SIDES) % SHELL_SIDES;
  return [0.96, 0.44, -0.24, 0.06, -0.26, -0.06, -0.26, 0.06, -0.24, 0.44][idx];
}

interface BellRingsLocal {
  apex: THREE.Vector3;
  seat: THREE.Vector3[];
  knuckle: THREE.Vector3[];
  waist: THREE.Vector3[];
  skirtTop: THREE.Vector3[];
  skirtLip: THREE.Vector3[];
  cutEdge: THREE.Vector3[];
  innerStep: THREE.Vector3[];
  innerCeiling: THREE.Vector3;
}

function computeBellRingsLocal(spec: BellbeastAssetSpec): BellRingsLocal {
  const prop = spec.proportions;
  const shellY = getWorldRestOrigin(spec, 'shell_bell').y;

  const apex = new THREE.Vector3(0, prop.shellApexY - shellY, -0.003);
  const innerCeiling = new THREE.Vector3(0, 0.244 - shellY, -0.005);
  const seat: THREE.Vector3[] = [];
  const knuckle: THREE.Vector3[] = [];
  const waist: THREE.Vector3[] = [];
  const skirtTop: THREE.Vector3[] = [];
  const skirtLip: THREE.Vector3[] = [];
  const cutEdge: THREE.Vector3[] = [];
  const innerStep: THREE.Vector3[] = [];

  for (let k = 0; k < SHELL_SIDES; k++) {
    const theta = (k / SHELL_SIDES) * Math.PI * 2;
    const sx = Math.sin(theta);
    const cz = Math.cos(theta);
    const arch = bellArchFactor(k);

    // Sculpted polyhedral 5-ridge prominence (even k = protruding bell ridges, odd k = chiseled valley planes)
    const isMainRidge = k % 2 === 0;
    const ridgeScale = isMainRidge ? 1.055 : 0.962;
    const skirtRidgeScale = isMainRidge ? 1.045 : 0.978;

    seat.push(
      new THREE.Vector3(
        sx * prop.shellSeatRadius * 1.02 * ridgeScale,
        prop.shellSeatY + (isMainRidge ? 0.004 : -0.002) - shellY,
        cz * prop.shellSeatRadius * 0.98 * ridgeScale - 0.003
      )
    );
    knuckle.push(
      new THREE.Vector3(
        sx * prop.shellKnuckleRadius * 1.03 * ridgeScale,
        prop.shellKnuckleY + 0.010 * arch + (isMainRidge ? 0.005 : -0.003) - shellY,
        cz * prop.shellKnuckleRadius * 0.97 * ridgeScale - 0.004
      )
    );
    waist.push(
      new THREE.Vector3(
        sx * prop.shellWaistRadius * 1.03 * ridgeScale,
        prop.shellWaistY + 0.022 * arch + (isMainRidge ? 0.003 : -0.003) - shellY,
        cz * prop.shellWaistRadius * 0.96 * ridgeScale - 0.005
      )
    );

    const frontPull = k === 0 ? 0.865 : k === 1 || k === 9 ? 0.915 : 1.0;
    const rxSkirt = prop.shellSkirtRadius * 1.03 * skirtRidgeScale;
    const rzSkirt = prop.shellSkirtRadius * 0.96 * frontPull * skirtRidgeScale;
    const ySkirtTop = prop.shellSkirtY + prop.frontArchLiftY * arch;

    const pTop = new THREE.Vector3(sx * rxSkirt, ySkirtTop - shellY, cz * rzSkirt - 0.004);
    skirtTop.push(pTop);

    // Outward-beveled lower purple lip followed by outward-facing warm paper-white cut edge (never downward-facing!)
    const pLip = new THREE.Vector3(pTop.x * 1.008, pTop.y - 0.011, pTop.z * 1.008);
    skirtLip.push(pLip);

    const pEdge = new THREE.Vector3(
      pLip.x * 1.006,
      pLip.y - prop.paperEdgeThickness * 0.85,
      pLip.z * 1.006
    );
    cutEdge.push(pEdge);

    innerStep.push(new THREE.Vector3(pEdge.x * 0.74, pEdge.y + 0.020, pEdge.z * 0.74));
  }

  return { apex, seat, knuckle, waist, skirtTop, skirtLip, cutEdge, innerStep, innerCeiling };
}

function buildBellCarapaceGeometry(spec: BellbeastAssetSpec, rings: BellRingsLocal): RawPartGeometry {
  const pb = new PapercraftBuilder();
  const p = spec.palette;

  const colTop = new THREE.Color(p.shellPurpleTop);
  const colMid = new THREE.Color(p.shellPurpleMid);
  const colBody = new THREE.Color(p.shellPurpleBody);
  const colSkirt = new THREE.Color(p.shellPurpleSkirt);
  const colShadow = new THREE.Color(p.shellPurpleShadow);
  const colCavity = new THREE.Color(p.shellCavityDark);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const upDir = new THREE.Vector3(0, 1, 0);
  const downDir = new THREE.Vector3(0, -1, 0);

  for (let k = 0; k < SHELL_SIDES; k++) {
    const kn = (k + 1) % SHELL_SIDES;
    const midTheta = ((k + 0.5) / SHELL_SIDES) * Math.PI * 2;
    const radialOut = new THREE.Vector3(Math.sin(midTheta), 0.34, Math.cos(midTheta)).normalize();
    const flareOut = new THREE.Vector3(Math.sin(midTheta), 0.62, Math.cos(midTheta)).normalize();
    const lipOut = new THREE.Vector3(Math.sin(midTheta), 0.14, Math.cos(midTheta)).normalize();
    // Outward + slightly upward cut-edge normal so warm paper-white rim catches key/hemisphere light cleanly
    const edgeOut = new THREE.Vector3(Math.sin(midTheta), 0.16, Math.cos(midTheta)).normalize();
    const cavityIn = new THREE.Vector3(-Math.sin(midTheta) * 0.35, -0.92, -Math.cos(midTheta) * 0.35).normalize();

    const parityShift = k % 2 === 0 ? 0.024 : -0.020;
    const backShade = THREE.MathUtils.clamp((-Math.cos(midTheta) + 0.25) * 0.15, 0, 0.17);
    const tone = (base: THREE.Color, lift = 0): THREE.Color => {
      const c = base.clone().offsetHSL(0, 0, parityShift + lift);
      if (backShade > 0.001) c.lerp(colShadow, backShade);
      return c;
    };

    pb.addTri(rings.seat[k], rings.seat[kn], rings.apex, upDir, tone(colTop, 0.012));
    pb.addQuad(
      rings.knuckle[k],
      rings.knuckle[kn],
      rings.seat[kn],
      rings.seat[k],
      radialOut,
      tone(colMid, 0.024),
      tone(colMid, 0.024),
      tone(colTop, 0.008),
      tone(colTop, 0.008)
    );
    pb.addQuad(
      rings.waist[k],
      rings.waist[kn],
      rings.knuckle[kn],
      rings.knuckle[k],
      radialOut,
      tone(colBody, -0.010),
      tone(colBody, -0.010),
      tone(colMid, 0.006),
      tone(colMid, 0.006)
    );
    pb.addQuad(
      rings.skirtTop[k],
      rings.skirtTop[kn],
      rings.waist[kn],
      rings.waist[k],
      flareOut,
      tone(colSkirt, 0.020),
      tone(colSkirt, 0.020),
      tone(colBody, 0.002),
      tone(colBody, 0.002)
    );
    pb.addQuad(rings.skirtLip[k], rings.skirtLip[kn], rings.skirtTop[kn], rings.skirtTop[k], lipOut, tone(colShadow, 0.018));
    pb.addQuad(rings.cutEdge[k], rings.cutEdge[kn], rings.skirtLip[kn], rings.skirtLip[k], edgeOut, colEdge, colEdge, colEdge, colEdge, true);
    pb.addQuad(rings.cutEdge[k], rings.cutEdge[kn], rings.innerStep[kn], rings.innerStep[k], cavityIn, colShadow, colShadow, colCavity, colCavity);
    pb.addTri(rings.innerStep[k], rings.innerStep[kn], rings.innerCeiling, downDir, colCavity);
  }

  return pb.raw();
}

/**
 * Conforms the 5-point golden bell-crown cap directly onto the actual purple shell ridge & valley slopes
 * (zero floating tips, fully sealed bottom manifold, chiseled ochre-gold side bevels with zero sticker white border).
 */
function buildGoldenStarCrownGeometry(spec: BellbeastAssetSpec, rings: BellRingsLocal): RawPartGeometry {
  const pb = new PapercraftBuilder();
  const p = spec.palette;
  const prop = spec.proportions;
  const crownRelY = getWorldRestOrigin(spec, 'crown_star').y - getWorldRestOrigin(spec, 'shell_bell').y;

  const colBright = new THREE.Color(p.crownGoldBright);
  const colMid = new THREE.Color(p.crownGoldMid);
  const colSide = new THREE.Color(p.crownGoldSide);

  const apex = new THREE.Vector3(0, prop.crownApexY - getWorldRestOrigin(spec, 'crown_star').y, -0.003);
  const botCenter = new THREE.Vector3(0, rings.apex.y - crownRelY - 0.004, -0.003);
  const topRing: THREE.Vector3[] = [];
  const botRing: THREE.Vector3[] = [];

  for (let k = 0; k < SHELL_SIDES; k++) {
    const isTip = k % 2 === 0;
    // Interpolate exact point on the purple shell surface in shell_bell coordinates, then shift to crown_star space
    const shellSurfacePt = isTip
      ? rings.seat[k].clone().lerp(rings.knuckle[k], prop.crownStarOuterLerp)
      : rings.apex.clone().lerp(rings.seat[k], prop.crownStarInnerLerp);

    const baseLocal = new THREE.Vector3(
      shellSurfacePt.x * 0.996,
      shellSurfacePt.y - crownRelY + 0.0004,
      shellSurfacePt.z * 0.996
    );
    const liftH = isTip ? prop.crownCapThickness * 0.88 : prop.crownCapThickness * 1.08;
    const topLocal = new THREE.Vector3(
      shellSurfacePt.x * 0.985,
      shellSurfacePt.y - crownRelY + liftH,
      shellSurfacePt.z * 0.985
    );

    botRing.push(baseLocal);
    topRing.push(topLocal);
  }

  const upDir = new THREE.Vector3(0, 1, 0);
  const downDir = new THREE.Vector3(0, -1, 0);
  for (let k = 0; k < SHELL_SIDES; k++) {
    const kn = (k + 1) % SHELL_SIDES;
    const midTheta = ((k + 0.5) / SHELL_SIDES) * Math.PI * 2;
    const sideOut = new THREE.Vector3(Math.sin(midTheta), 0.18, Math.cos(midTheta)).normalize();
    const facetCol = k % 2 === 0 ? colBright : colMid;
    const sideCol = k % 2 === 0 ? colSide : colSide.clone().lerp(colMid, 0.35);

    pb.addTri(topRing[k], topRing[kn], apex, upDir, facetCol, facetCol, colBright);
    pb.addQuad(botRing[k], botRing[kn], topRing[kn], topRing[k], sideOut, sideCol);
    pb.addTri(botRing[kn], botRing[k], botCenter, downDir, colSide);
  }

  return pb.raw();
}

/**
 * Builds 5 chiseled two-tone golden mineral crack veins seamlessly inlaid along the 5 main ridges
 * (coplanar base edges along adjacent shell triangles -> zero Z-fighting and zero sticker white borders).
 */
function buildGoldenCrackStripsGeometry(spec: BellbeastAssetSpec, rings: BellRingsLocal): RawPartGeometry {
  const pb = new PapercraftBuilder();
  const p = spec.palette;
  const colBright = new THREE.Color(p.crownGoldBright);
  const colMid = new THREE.Color(p.crownGoldMid);
  const colSide = new THREE.Color(p.crownGoldSide);

  for (const k of [0, 2, 4, 6, 8]) {
    const kPrev = (k + SHELL_SIDES - 1) % SHELL_SIDES;
    const kNext = (k + 1) % SHELL_SIDES;
    const theta = (k / SHELL_SIDES) * Math.PI * 2;
    const ridgeOut = new THREE.Vector3(Math.sin(theta), 0.50, Math.cos(theta)).normalize();
    const leftBevelOut = new THREE.Vector3(Math.sin(theta - 0.38), 0.44, Math.cos(theta - 0.38)).normalize();
    const rightBevelOut = new THREE.Vector3(Math.sin(theta + 0.38), 0.44, Math.cos(theta + 0.38)).normalize();
    const waistReach = k === 0 ? 0.52 : 0.40;

    const evalSt = (tier: 'upper' | 'waist', t: number, wFrac: number, spineLift: number) => {
      const rA = tier === 'upper' ? rings.seat : rings.knuckle;
      const rB = tier === 'upper' ? rings.knuckle : rings.waist;
      const pC = rA[k].clone().lerp(rB[k], t);
      const pPrevEdge = rA[kPrev].clone().lerp(rB[kPrev], t);
      const pNextEdge = rA[kNext].clone().lerp(rB[kNext], t);
      // Coplanar interpolation on the exact flat triangle faces flanking ridge k
      const baseL = pC.clone().lerp(pPrevEdge, wFrac);
      const baseR = pC.clone().lerp(pNextEdge, wFrac);
      const nT = new THREE.Vector3(Math.sin(theta), tier === 'upper' ? 0.62 : 0.34, Math.cos(theta)).normalize();
      // Slight 0.6mm embed at baseL/baseR + crisp raised golden ridge spine
      return {
        edgeL: baseL.clone().addScaledVector(nT, 0.0004),
        spineC: pC.clone().addScaledVector(nT, spineLift),
        edgeR: baseR.clone().addScaledVector(nT, 0.0004)
      };
    };

    const st0 = evalSt('upper', 0.245, 0.145, 0.0056);
    const st1 = evalSt('upper', 0.60, 0.135, 0.0066);
    const st2 = evalSt('upper', 1.00, 0.095, 0.0054);
    const st3 = evalSt('waist', waistReach, 0.0, 0.0012);

    const segs = [st0, st1, st2];
    for (let i = 0; i < 2; i++) {
      const a = segs[i];
      const b = segs[i + 1];
      pb.addQuad(a.edgeL, b.edgeL, b.spineC, a.spineC, leftBevelOut, colBright, colMid, colBright, colBright);
      pb.addQuad(a.spineC, b.spineC, b.edgeR, a.edgeR, rightBevelOut, colMid, colSide, colSide, colMid);
    }

    pb.addTri(st2.edgeL, st3.spineC, st2.spineC, leftBevelOut, colMid, colMid, colBright);
    pb.addTri(st2.spineC, st3.spineC, st2.edgeR, rightBevelOut, colMid, colSide, colSide);
    // Seal root cap under crown star
    pb.addTri(st0.edgeL, st0.spineC, st0.edgeR, ridgeOut.clone().negate(), colSide);
  }

  return pb.raw();
}

function buildPlastronCoreGeometry(spec: BellbeastAssetSpec): RawPartGeometry {
  const pb = new PapercraftBuilder();
  const p = spec.palette;
  const colTop = new THREE.Color(p.shellPurpleShadow);
  const colBot = new THREE.Color(p.shellCavityDark);
  const segs = 10;
  const profiles = [
    { y: -0.058, rx: 0.160, rz: 0.152 },
    { y: -0.026, rx: 0.216, rz: 0.206 },
    { y: 0.026, rx: 0.208, rz: 0.198 }
  ];

  const rings = profiles.map((rp) =>
    Array.from({ length: segs }, (_, s) => {
      const a = (s / segs) * Math.PI * 2;
      return new THREE.Vector3(Math.sin(a) * rp.rx, rp.y, Math.cos(a) * rp.rz);
    })
  );

  const botC = new THREE.Vector3(0, -0.062, 0);
  const topC = new THREE.Vector3(0, 0.044, 0);
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const midA = ((s + 0.5) / segs) * Math.PI * 2;
    const outDir = new THREE.Vector3(Math.sin(midA), 0, Math.cos(midA));
    pb.addTri(rings[0][s], rings[0][sn], botC, new THREE.Vector3(0, -1, 0), colBot);
    pb.addQuad(rings[0][s], rings[0][sn], rings[1][sn], rings[1][s], outDir, colBot, colBot, colTop, colTop);
    pb.addQuad(rings[1][s], rings[1][sn], rings[2][sn], rings[2][s], outDir, colTop);
    pb.addTri(rings[2][s], rings[2][sn], topC, new THREE.Vector3(0, 1, 0), colTop);
  }

  return pb.raw();
}

/**
 * Evaluates the broad, gently curved front face of the dark-plum stone head so both vertical oval cream eyes
 * conform flush onto the stone surface with zero side-view floating gap.
 */
function evalStoneHeadFrontZ(x: number, y: number, prop: BellbeastAssetSpec['proportions']): number {
  const nx = THREE.MathUtils.clamp(x / prop.headRadiusX, -0.95, 0.95);
  const ny = THREE.MathUtils.clamp(y / prop.headRadiusY, -0.95, 0.95);
  const dome = Math.sqrt(Math.max(0.04, 1.0 - 0.58 * nx * nx - 0.52 * ny * ny));
  return prop.headRadiusZ * (0.20 + 0.78 * dome);
}

function buildStoneHeadWithConformedEyesGeometry(spec: BellbeastAssetSpec): RawPartGeometry {
  const pb = new PapercraftBuilder();
  const p = spec.palette;
  const prop = spec.proportions;
  const { headRadiusX: rx, headRadiusY: ry, headRadiusZ: rz } = prop;
  const colTop = new THREE.Color(p.headStoneTop);
  const colShade = new THREE.Color(p.headStoneShade);
  const colEyeBright = new THREE.Color(p.eyeCreamBright);
  const colEyeWarm = new THREE.Color(p.eyeCreamWarm);
  const colEdge = new THREE.Color(p.paperWhiteEdge);

  const segs = 12;
  const zStations = [
    { z: -rz * 1.22, sx: 0.68, sy: 0.66, yOff: 0.004 },
    { z: -rz * 0.42, sx: 0.95, sy: 0.93, yOff: 0.002 },
    { z: rz * 0.24, sx: 1.00, sy: 0.98, yOff: 0.0 }
  ];

  const backRings = zStations.map((st) =>
    Array.from({ length: segs }, (_, s) => {
      const a = (s / segs) * Math.PI * 2;
      const yFlat = Math.sin(a) < 0 ? 0.88 : 1.0;
      return new THREE.Vector3(Math.cos(a) * rx * st.sx, Math.sin(a) * ry * st.sy * yFlat + st.yOff, st.z);
    })
  );

  // Front rings conform directly to evalStoneHeadFrontZ so head mesh and conformed eye patches share identical surface
  const frontMidRing = Array.from({ length: segs }, (_, s) => {
    const a = (s / segs) * Math.PI * 2;
    const yFlat = Math.sin(a) < 0 ? 0.88 : 1.0;
    const px = Math.cos(a) * rx * 0.82;
    const py = Math.sin(a) * ry * 0.80 * yFlat;
    return new THREE.Vector3(px, py, evalStoneHeadFrontZ(px, py, prop));
  });

  const frontTipRing = Array.from({ length: segs }, (_, s) => {
    const a = (s / segs) * Math.PI * 2;
    const yFlat = Math.sin(a) < 0 ? 0.88 : 1.0;
    const px = Math.cos(a) * rx * 0.42;
    const py = Math.sin(a) * ry * 0.40 * yFlat;
    return new THREE.Vector3(px, py, evalStoneHeadFrontZ(px, py, prop));
  });

  const rings = [...backRings, frontMidRing, frontTipRing];
  const backPole = new THREE.Vector3(0, 0.004, -rz * 1.34);
  const frontPole = new THREE.Vector3(0, 0.0, evalStoneHeadFrontZ(0, 0, prop));

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const midA = ((s + 0.5) / segs) * Math.PI * 2;
    const radialDir = new THREE.Vector3(Math.cos(midA), Math.sin(midA), 0.22).normalize();
    const shadeT = THREE.MathUtils.clamp((Math.sin(midA) + 0.85) / 1.75, 0, 1);
    const facetCol = colShade.clone().lerp(colTop, shadeT);

    pb.addTri(rings[0][s], rings[0][sn], backPole, new THREE.Vector3(0, 0, -1), colShade);
    for (let r = 0; r < rings.length - 1; r++) {
      const cBand = facetCol.clone().offsetHSL(0, 0, (r >= 2 ? 0.018 : 0) + (s % 2 === 0 ? 0.008 : -0.005));
      pb.addQuad(rings[r][s], rings[r][sn], rings[r + 1][sn], rings[r + 1][s], radialDir, cBand);
    }
    pb.addTri(
      rings[rings.length - 1][s],
      rings[rings.length - 1][sn],
      frontPole,
      new THREE.Vector3(0, 0, 1),
      facetCol.clone().offsetHSL(0, 0, 0.022)
    );
  }

  // Conformed vertical oval warm-cream papercraft eyes (embedded -0.8mm at back, raised +1.6mm on front -> 0.0mm gap!)
  const eyeSegs = 10;
  const eyeRx = 0.0155;
  const eyeRy = 0.0255;
  const eyeCenterY = 0.002;
  for (const side of [-1, 1] as const) {
    const cx = side * 0.035;
    const nCenter = new THREE.Vector3(side * 0.24, 0.04, 0.97).normalize();
    const cz = evalStoneHeadFrontZ(cx, eyeCenterY, prop);
    const fCenter = new THREE.Vector3(cx, eyeCenterY, cz).addScaledVector(nCenter, 0.0018);
    const bCenter = new THREE.Vector3(cx, eyeCenterY, cz).addScaledVector(nCenter, -0.0008);

    const fPts: THREE.Vector3[] = [];
    const bPts: THREE.Vector3[] = [];
    for (let i = 0; i < eyeSegs; i++) {
      const a = (i / eyeSegs) * Math.PI * 2;
      const px = cx + Math.cos(a) * eyeRx;
      const py = eyeCenterY + Math.sin(a) * eyeRy;
      const pz = evalStoneHeadFrontZ(px, py, prop);
      const nLocal = new THREE.Vector3((px / rx) * 0.45, (py / ry) * 0.25, 0.92).normalize();
      fPts.push(new THREE.Vector3(px, py, pz).addScaledVector(nLocal, 0.0017));
      bPts.push(new THREE.Vector3(px, py, pz).addScaledVector(nLocal, -0.0009));
    }

    for (let i = 0; i < eyeSegs; i++) {
      const j = (i + 1) % eyeSegs;
      const midA = ((i + 0.5) / eyeSegs) * Math.PI * 2;
      const rimOut = new THREE.Vector3(Math.cos(midA) / eyeRx, Math.sin(midA) / eyeRy, 0.25).normalize();
      const faceCol = colEyeWarm.clone().lerp(colEyeBright, THREE.MathUtils.clamp((Math.sin(midA) + 1) * 0.45, 0.15, 0.92));
      // Use cutEdgeMaterial (with warm-white minimum ambient floor) for the bright cream eye face & rim so eyes stay bright under the bell arch!
      pb.addTri(fCenter, fPts[i], fPts[j], nCenter, colEyeBright, faceCol, faceCol, true);
      pb.addTri(bCenter, bPts[i], bPts[j], nCenter.clone().negate(), colEyeWarm);
      pb.addQuad(fPts[i], bPts[i], bPts[j], fPts[j], rimOut, colEdge, colEdge, colEdge, colEdge, true);
    }
  }

  return pb.raw();
}

function buildStoneTailGeometry(spec: BellbeastAssetSpec): RawPartGeometry {
  const pb = new PapercraftBuilder();
  const p = spec.palette;
  const colTop = new THREE.Color(p.legStoneLight);
  const colBot = new THREE.Color(p.headStoneShade);
  const segs = 6;
  const stations = [
    { z: 0.025, rx: 0.052, ry: 0.040, y: 0.008 },
    { z: -0.045, rx: 0.042, ry: 0.032, y: -0.003 },
    { z: -0.096, rx: 0.024, ry: 0.019, y: -0.009 }
  ];

  const rings = stations.map((st) =>
    Array.from({ length: segs }, (_, s) => {
      const a = (s / segs) * Math.PI * 2 + Math.PI / 6;
      return new THREE.Vector3(Math.cos(a) * st.rx, Math.sin(a) * st.ry + st.y, st.z);
    })
  );

  const baseC = new THREE.Vector3(0, 0.008, 0.032);
  const tipP = new THREE.Vector3(0, -0.009, -0.118);
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const midA = ((s + 0.5) / segs) * Math.PI * 2 + Math.PI / 6;
    const outDir = new THREE.Vector3(Math.cos(midA), Math.sin(midA), -0.25).normalize();
    const c = Math.sin(midA) >= 0 ? colTop : colBot;
    pb.addTri(rings[0][s], rings[0][sn], baseC, new THREE.Vector3(0, 0, 1), colBot);
    pb.addQuad(rings[0][s], rings[0][sn], rings[1][sn], rings[1][s], outDir, c);
    pb.addQuad(rings[1][s], rings[1][sn], rings[2][sn], rings[2][s], outDir, c);
    pb.addTri(rings[2][s], rings[2][sn], tipP, new THREE.Vector3(0, -0.1, -1).normalize(), c);
  }

  return pb.raw();
}

function buildUpperLegColumnGeometry(spec: BellbeastAssetSpec): RawPartGeometry {
  const pb = new PapercraftBuilder();
  const p = spec.palette;
  const colLight = new THREE.Color(p.legStoneLight);
  const colDark = new THREE.Color(p.legStoneDark);
  const segs = 8;
  const topY = 0.018;
  const botY = -0.036;
  const topR = 0.044;
  const botR = 0.064;

  const topRing: THREE.Vector3[] = [];
  const botRing: THREE.Vector3[] = [];
  for (let s = 0; s < segs; s++) {
    const a = (s / segs) * Math.PI * 2 + Math.PI / 8;
    topRing.push(new THREE.Vector3(Math.sin(a) * topR, topY, Math.cos(a) * topR));
    botRing.push(new THREE.Vector3(Math.sin(a) * botR, botY, Math.cos(a) * botR + 0.004));
  }

  const topC = new THREE.Vector3(0, topY + 0.005, 0);
  const botC = new THREE.Vector3(0, botY - 0.004, 0.004);
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const midA = ((s + 0.5) / segs) * Math.PI * 2 + Math.PI / 8;
    const outDir = new THREE.Vector3(Math.sin(midA), 0, Math.cos(midA));
    const facetCol = colDark.clone().lerp(colLight, THREE.MathUtils.clamp((Math.cos(midA) + 1) * 0.38, 0, 0.76));

    pb.addTri(topRing[s], topRing[sn], topC, new THREE.Vector3(0, 1, 0), colDark);
    pb.addQuad(botRing[s], botRing[sn], topRing[sn], topRing[s], outDir, facetCol, facetCol, colDark, colDark);
    pb.addTri(botRing[s], botRing[sn], botC, new THREE.Vector3(0, -1, 0), colDark);
  }

  return pb.raw();
}

/**
 * Builds a stout, octagonal faceted stone pillar foot with flat sole at y = 0 and two chiseled
 * lighter-lavender front toe scutes seamlessly embedded into the foot front (zero tooth-like white border).
 */
function buildElephantFootWithToenailsGeometry(spec: BellbeastAssetSpec): RawPartGeometry {
  const pb = new PapercraftBuilder();
  const p = spec.palette;
  const { footSoleRadiusX: rx, footSoleRadiusZ: rz, footHeightY: h } = spec.proportions;

  const colLight = new THREE.Color(p.legStoneLight);
  const colDark = new THREE.Color(p.legStoneDark);
  const colSole = new THREE.Color(p.shellCavityDark);
  const colNailBright = new THREE.Color(p.toenailLavender);
  const colNailShade = new THREE.Color(p.toenailShade);

  const segs = 8;
  const levels = [
    { y: 0.0, sx: 1.0, sz: 1.0, zShift: 0.006 },
    { y: h * 0.48, sx: 0.93, sz: 0.92, zShift: 0.004 },
    { y: h * 0.96, sx: 0.80, sz: 0.80, zShift: 0.002 }
  ];

  const rings = levels.map((lv) =>
    Array.from({ length: segs }, (_, s) => {
      const a = (s / segs) * Math.PI * 2 + Math.PI / 8;
      const fwdScale = Math.cos(a) > 0 ? 1.04 : 0.92;
      return new THREE.Vector3(Math.sin(a) * rx * lv.sx, lv.y, Math.cos(a) * rz * lv.sz * fwdScale + lv.zShift);
    })
  );

  const soleC = new THREE.Vector3(0, 0.0, 0.005);
  const ankleTop = new THREE.Vector3(0, h * 1.04, 0.002);

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const midA = ((s + 0.5) / segs) * Math.PI * 2 + Math.PI / 8;
    const outDir = new THREE.Vector3(Math.sin(midA), 0.22, Math.cos(midA)).normalize();
    const frontT = THREE.MathUtils.clamp((Math.cos(midA) + 0.8) / 1.8, 0, 1);
    const cLow = colDark.clone().lerp(colLight, frontT * 0.92).offsetHSL(0, 0, s % 2 === 0 ? 0.014 : -0.010);
    const cHigh = colDark.clone().lerp(colLight, frontT * 0.65);

    pb.addTri(rings[0][s], rings[0][sn], soleC, new THREE.Vector3(0, -1, 0), colSole);
    pb.addQuad(rings[0][s], rings[0][sn], rings[1][sn], rings[1][s], outDir, cLow);
    pb.addQuad(rings[1][s], rings[1][sn], rings[2][sn], rings[2][s], outDir, cLow, cLow, cHigh, cHigh);
    pb.addTri(rings[2][s], rings[2][sn], ankleTop, new THREE.Vector3(0, 1, 0), cHigh);
  }

  // Two flush chiseled lavender stone toe-shields per foot (matching concept_bellbeast.png)
  for (const side of [-1, 1] as const) {
    const aInner = side * 0.035;
    const aMid = side * 0.37;
    const aOuter = side * 0.74;

    const ptOnFoot = (ang: number, yVal: number, radialPad: number): THREE.Vector3 => {
      const tH = THREE.MathUtils.clamp(yVal / (h * 0.52), 0, 1);
      const sc = THREE.MathUtils.lerp(1.0, 0.92, tH);
      const zOff = THREE.MathUtils.lerp(0.006, 0.004, tH);
      return new THREE.Vector3(
        Math.sin(ang) * (rx * sc * 0.98 + radialPad),
        yVal,
        Math.cos(ang) * (rz * sc * 1.02 + radialPad) + zOff
      );
    };

    const padOut = 0.0036;
    const padEmbed = -0.0012;
    const yBot = 0.0005;
    const yInTop = 0.040;
    const yPeak = 0.055;
    const yOutTop = 0.035;

    const fBotIn = ptOnFoot(aInner, yBot, padOut);
    const fBotMid = ptOnFoot(aMid, yBot, padOut + 0.0020);
    const fBotOut = ptOnFoot(aOuter, yBot, padOut);
    const fTopIn = ptOnFoot(aInner, yInTop, padOut * 0.90);
    const fPeak = ptOnFoot(aMid, yPeak, padOut + 0.0012);
    const fTopOut = ptOnFoot(aOuter, yOutTop, padOut * 0.88);

    const bBotIn = ptOnFoot(aInner, yBot, padEmbed);
    const bBotOut = ptOnFoot(aOuter, yBot, padEmbed);
    const bTopIn = ptOnFoot(aInner, yInTop, padEmbed);
    const bPeak = ptOnFoot(aMid, yPeak, padEmbed);
    const bTopOut = ptOnFoot(aOuter, yOutTop, padEmbed);

    const nailFwd = new THREE.Vector3(Math.sin(aMid), 0.16, Math.cos(aMid)).normalize();
    const inDir = new THREE.Vector3(-side * Math.cos(aInner), 0.12, Math.sin(aInner) * side).normalize();
    const outDir = new THREE.Vector3(side * Math.cos(aOuter), 0.12, -Math.sin(aOuter) * side).normalize();
    const topDir = new THREE.Vector3(Math.sin(aMid) * 0.35, 0.92, Math.cos(aMid) * 0.35).normalize();

    pb.addQuad(fBotIn, fBotMid, fPeak, fTopIn, nailFwd, colNailBright, colNailBright, colNailBright, colNailShade);
    pb.addQuad(fBotMid, fBotOut, fTopOut, fPeak, nailFwd, colNailBright, colNailShade, colNailShade, colNailBright);

    pb.addQuad(bBotIn, fBotIn, fTopIn, bTopIn, inDir, colNailShade);
    pb.addQuad(bTopIn, fTopIn, fPeak, bPeak, topDir, colNailShade);
    pb.addQuad(bPeak, fPeak, fTopOut, bTopOut, topDir, colNailShade);
    pb.addQuad(fBotOut, bBotOut, bTopOut, fTopOut, outDir, colNailShade);

    pb.addTri(bBotIn, fBotMid, fBotIn, new THREE.Vector3(0, -1, 0), colSole);
    pb.addTri(bBotIn, bBotOut, fBotMid, new THREE.Vector3(0, -1, 0), colSole);
    pb.addTri(bBotOut, fBotOut, fBotMid, new THREE.Vector3(0, -1, 0), colSole);
  }

  return pb.raw();
}

export class BellbeastRig {
  public readonly spec: BellbeastAssetSpec;
  public readonly entityId: string;
  public readonly root: THREE.Group;
  public readonly bones: Record<BellbeastBoneName, THREE.Bone>;
  public readonly sockets: Record<BellbeastSocketName, THREE.Object3D>;
  public readonly surfaceMaterial: THREE.MeshStandardMaterial;
  public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  public readonly skeleton: THREE.Skeleton;
  public readonly skinnedMesh: THREE.SkinnedMesh;

  private readonly restBonePositions: Record<BellbeastBoneName, THREE.Vector3>;
  private readonly uniforms: SurfaceUniforms;

  private activeClip: BellbeastClipName = 'idle';
  private clipTimeSec = 0;
  private facingYawRad = 0;
  private turnSign: 1 | -1 = 1;
  private applyVerticalArc = true;

  constructor(customSpec?: Partial<BellbeastAssetSpec>, entityId = 'bellbeast') {
    this.entityId = entityId;
    this.spec = customSpec
      ? ({
          ...DEFAULT_SPEC,
          ...customSpec,
          palette: { ...DEFAULT_SPEC.palette, ...(customSpec.palette ?? {}) },
          proportions: { ...DEFAULT_SPEC.proportions, ...(customSpec.proportions ?? {}) },
          clips: { ...DEFAULT_SPEC.clips, ...(customSpec.clips ?? {}) }
        } as BellbeastAssetSpec)
      : DEFAULT_SPEC;

    this.root = new THREE.Group();
    this.root.name = this.spec.id;

    this.uniforms = {
      uTelegraph: { value: 0 },
      uHitFlash: { value: 0 },
      uTelegraphColor: { value: new THREE.Color(this.spec.palette.telegraphRim) },
      uHitFlashColor: { value: new THREE.Color(this.spec.palette.hitFlashTint) }
    };

    this.surfaceMaterial = createPaperMaterial(this.uniforms, { roughness: 0.88, isCutEdge: false });
    this.surfaceMaterial.name = 'bellbeast_paper_surface';

    this.cutEdgeMaterial = createPaperMaterial(this.uniforms, { roughness: 0.92, isCutEdge: true });
    this.cutEdgeMaterial.name = 'bellbeast_paper_cut_edge';

    const boneMap = {} as Record<BellbeastBoneName, THREE.Bone>;
    const restMap = {} as Record<BellbeastBoneName, THREE.Vector3>;
    const boneList: THREE.Bone[] = [];
    const boneIdxMap = {} as Record<BellbeastBoneName, number>;

    for (const bDef of this.spec.bones) {
      const bName = bDef.name as BellbeastBoneName;
      const bone = new THREE.Bone();
      bone.name = bName;
      bone.position.set(bDef.position[0], bDef.position[1], bDef.position[2]);
      restMap[bName] = bone.position.clone();
      boneIdxMap[bName] = boneList.length;
      boneList.push(bone);
      boneMap[bName] = bone;

      if (bDef.parent) {
        boneMap[bDef.parent as BellbeastBoneName].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.bones = boneMap;
    this.restBonePositions = restMap;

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

    // Mount native ripple.actor/v1 campaign physical anchors (moss.foe.<entityId>.strike / weak / head / ground)
    const foePrefix = `moss.foe.${this.entityId}.`;
    const mountFoeAnchor = (suffix: string, boneName: BellbeastBoneName, offset: [number, number, number]) => {
      const node = new THREE.Object3D();
      node.name = foePrefix + suffix;
      node.position.set(offset[0], offset[1], offset[2]);
      this.bones[boneName].add(node);
    };
    mountFoeAnchor('strike', 'root_ground', this.spec.sockets.waveMount.offset);
    mountFoeAnchor('weak', 'crown_star', this.spec.sockets.weakPoint.offset);
    mountFoeAnchor('head', 'head_stone', this.spec.sockets.headFront.offset);
    mountFoeAnchor('ground', 'root_ground', [0, 0, 0]);

    // Bake all papercraft parts into a single dual-material SkinnedMesh in Rest Pose
    this.root.updateMatrixWorld(true);
    const skinnedGeom = this.buildMergedSkinnedGeometry(boneIdxMap);
    this.skinnedMesh = new THREE.SkinnedMesh(skinnedGeom, [this.surfaceMaterial, this.cutEdgeMaterial]);
    this.skinnedMesh.name = 'bellbeast_skinned_papercraft';
    this.skinnedMesh.castShadow = true;
    this.skinnedMesh.receiveShadow = true;
    this.skinnedMesh.frustumCulled = false;
    this.root.add(this.skinnedMesh);

    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(boneList);
    this.skinnedMesh.bind(this.skeleton, new THREE.Matrix4());

    this.sampleClip('idle', 0);
  }

  private buildMergedSkinnedGeometry(boneIdxMap: Record<BellbeastBoneName, number>): THREE.BufferGeometry {
    const packer = new SkinnedPapercraftPacker();
    const bellRings = computeBellRingsLocal(this.spec);

    packer.appendPart(
      buildBellCarapaceGeometry(this.spec, bellRings),
      boneIdxMap.shell_bell,
      this.bones.shell_bell.matrixWorld
    );
    packer.appendPart(
      buildGoldenCrackStripsGeometry(this.spec, bellRings),
      boneIdxMap.shell_bell,
      this.bones.shell_bell.matrixWorld
    );
    packer.appendPart(
      buildGoldenStarCrownGeometry(this.spec, bellRings),
      boneIdxMap.crown_star,
      this.bones.crown_star.matrixWorld
    );
    packer.appendPart(
      buildPlastronCoreGeometry(this.spec),
      boneIdxMap.plastron_core,
      this.bones.plastron_core.matrixWorld
    );
    packer.appendPart(
      buildStoneTailGeometry(this.spec),
      boneIdxMap.tail_stone,
      this.bones.tail_stone.matrixWorld
    );
    packer.appendPart(
      buildStoneHeadWithConformedEyesGeometry(this.spec),
      boneIdxMap.head_stone,
      this.bones.head_stone.matrixWorld
    );

    const upperLegRaw = buildUpperLegColumnGeometry(this.spec);
    const footRaw = buildElephantFootWithToenailsGeometry(this.spec);
    const legConfigs: Array<{
      hip: BellbeastBoneName;
      foot: BellbeastBoneName;
      splayRoll: number;
      splayPitch: number;
      toeYaw: number;
    }> = [
      { hip: 'hip_fl', foot: 'foot_fl', splayRoll: -0.12, splayPitch: 0.10, toeYaw: -0.32 },
      { hip: 'hip_fr', foot: 'foot_fr', splayRoll: 0.12, splayPitch: 0.10, toeYaw: 0.32 },
      { hip: 'hip_bl', foot: 'foot_bl', splayRoll: -0.15, splayPitch: -0.08, toeYaw: -0.78 },
      { hip: 'hip_br', foot: 'foot_br', splayRoll: 0.15, splayPitch: -0.08, toeYaw: 0.78 }
    ];

    const localM = new THREE.Matrix4();
    const euler = new THREE.Euler();
    for (const lc of legConfigs) {
      euler.set(lc.splayPitch, 0, lc.splayRoll);
      localM.makeRotationFromEuler(euler);
      packer.appendPart(upperLegRaw, boneIdxMap[lc.hip], this.bones[lc.hip].matrixWorld, localM);

      euler.set(0, lc.toeYaw, 0);
      localM.makeRotationFromEuler(euler);
      packer.appendPart(footRaw, boneIdxMap[lc.foot], this.bones[lc.foot].matrixWorld, localM);
    }

    return packer.buildGeometry();
  }

  private resetBonesToRest(): void {
    for (const [bName, bone] of Object.entries(this.bones) as Array<[BellbeastBoneName, THREE.Bone]>) {
      bone.position.copy(this.restBonePositions[bName]);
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

  public setTelegraph(weight: number): void {
    this.uniforms.uTelegraph.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public setHitFlash(weight: number): void {
    this.uniforms.uHitFlash.value = THREE.MathUtils.clamp(weight, 0, 1);
  }

  public setSurfaceFeedback(feedback: SurfaceFeedbackState): void {
    if (feedback.telegraph !== undefined) this.setTelegraph(feedback.telegraph);
    if (feedback.hitFlash !== undefined) this.setHitFlash(feedback.hitFlash);
  }

  public getActiveClip(): BellbeastClipName {
    return this.activeClip;
  }

  public getClipTimeSec(): number {
    return this.clipTimeSec;
  }

  public getClipDurationSec(clip: BellbeastClipInput = this.activeClip): number {
    return this.spec.clips[resolveCanonicalClip(clip)].durationSec;
  }

  public isClipFinished(): boolean {
    const clipCfg = this.spec.clips[this.activeClip];
    if (clipCfg.loop) return false;
    return this.clipTimeSec >= clipCfg.durationSec;
  }

  public playClip(clip: BellbeastClipInput, options?: PlayClipOptions): void {
    const resolved = resolveCanonicalClip(clip);
    this.activeClip = resolved;
    this.clipTimeSec = options?.startTimeSec ?? 0;
    if (options?.turnSign !== undefined) this.turnSign = options.turnSign;
    if (options?.applyVerticalArc !== undefined) this.applyVerticalArc = options.applyVerticalArc;
    this.sampleClip(resolved, this.clipTimeSec, options);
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

  /**
   * Adjusts hip & foot transforms while keeping every planted sole flat and horizontal on y = 0
   * (zero tilting penetration below ground disc even during heavy slam or defeat splay).
   */
  private applyPlantedKneeFlex(
    kneeDropY: number,
    splayOutX: number,
    splayZ = 0,
    hipTiltRollRad = 0,
    footSquatY = 1.0
  ): void {
    const b = this.bones;
    const rest = this.restBonePositions;
    const pairs: Array<{
      hip: THREE.Bone;
      foot: THREE.Bone;
      rHip: THREE.Vector3;
      rFoot: THREE.Vector3;
      xSign: -1 | 1;
      zSign: 1 | -1;
    }> = [
      { hip: b.hip_fl, foot: b.foot_fl, rHip: rest.hip_fl, rFoot: rest.foot_fl, xSign: -1, zSign: 1 },
      { hip: b.hip_fr, foot: b.foot_fr, rHip: rest.hip_fr, rFoot: rest.foot_fr, xSign: 1, zSign: 1 },
      { hip: b.hip_bl, foot: b.foot_bl, rHip: rest.hip_bl, rFoot: rest.foot_bl, xSign: -1, zSign: -1 },
      { hip: b.hip_br, foot: b.foot_br, rHip: rest.hip_br, rFoot: rest.foot_br, xSign: 1, zSign: -1 }
    ];

    for (const leg of pairs) {
      const roll = leg.xSign * hipTiltRollRad;
      const targetHipX = leg.rHip.x + leg.xSign * splayOutX * 0.30;
      const targetHipY = leg.rHip.y + kneeDropY;
      const targetHipZ = leg.rHip.z + leg.zSign * splayZ * 0.30;

      leg.hip.position.set(targetHipX, targetHipY, targetHipZ);
      leg.hip.rotation.set(0, 0, roll);

      // Desired foot world/root_ground origin: y === 0.0000 exactly!
      const desiredFootRootX = leg.rHip.x + leg.rFoot.x + leg.xSign * splayOutX;
      const desiredFootRootY = 0.0;
      const desiredFootRootZ = leg.rHip.z + leg.rFoot.z + leg.zSign * splayZ;

      const relX = desiredFootRootX - targetHipX;
      const relY = desiredFootRootY - targetHipY;
      const relZ = desiredFootRootZ - targetHipZ;

      const cosR = Math.cos(-roll);
      const sinR = Math.sin(-roll);
      leg.foot.position.set(relX * cosR - relY * sinR, relX * sinR + relY * cosR, relZ);
      leg.foot.rotation.set(0, 0, -roll);
      leg.foot.scale.set(1 + (1 - footSquatY) * 0.14, footSquatY, 1 + (1 - footSquatY) * 0.10);
    }
  }

  public sampleClip(clipInput: BellbeastClipInput, timeSec: number, options?: PlayClipOptions): void {
    const clip = resolveCanonicalClip(clipInput);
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

        b.body_lift.position.y = rest.body_lift.y + breath * cfg.breathLiftAmp * 0.45;
        b.shell_bell.position.y = rest.shell_bell.y + breath * cfg.breathLiftAmp * 0.55;
        b.shell_bell.rotation.x = Math.cos(phase) * 0.015;
        const sc = breath * cfg.shellScaleAmp;
        b.shell_bell.scale.set(1 - sc * 0.45, 1 + sc, 1 - sc * 0.45);

        b.neck_slide.position.z = rest.neck_slide.z + (0.5 + 0.5 * Math.sin(phase - 0.5)) * cfg.headPeekAmp;
        b.head_stone.rotation.x = Math.sin(phase - 0.6) * cfg.headNodRad;
        b.head_stone.rotation.y = Math.sin(phase * 0.5) * 0.035;
        b.tail_stone.rotation.y = Math.cos(phase) * cfg.tailSwayRad;
        break;
      }

      case 'move': {
        const cfg = this.spec.clips.move;
        const u = (((timeSec % cfg.durationSec) + cfg.durationSec) % cfg.durationSec) / cfg.durationSec;
        const phase = u * Math.PI * 2;
        const sinP = Math.sin(phase);
        const cosP = Math.cos(phase);

        const liftA = Math.max(0, sinP) * cfg.stepLiftY;
        const liftB = Math.max(0, -sinP) * cfg.stepLiftY;
        const strideA = -cosP * cfg.strideZ;
        const strideB = cosP * cfg.strideZ;

        b.hip_fl.position.z = rest.hip_fl.z + strideA * 0.55;
        b.foot_fl.position.set(rest.foot_fl.x, rest.foot_fl.y + liftA, rest.foot_fl.z + strideA * 0.45);
        b.hip_br.position.z = rest.hip_br.z + strideA * 0.55;
        b.foot_br.position.set(rest.foot_br.x, rest.foot_br.y + liftA, rest.foot_br.z + strideA * 0.45);

        b.hip_fr.position.z = rest.hip_fr.z + strideB * 0.55;
        b.foot_fr.position.set(rest.foot_fr.x, rest.foot_fr.y + liftB, rest.foot_fr.z + strideB * 0.45);
        b.hip_bl.position.z = rest.hip_bl.z + strideB * 0.55;
        b.foot_bl.position.set(rest.foot_bl.x, rest.foot_bl.y + liftB, rest.foot_bl.z + strideB * 0.45);

        const stepBob = Math.abs(sinP) * cfg.shellBobY;
        b.body_lift.position.y = rest.body_lift.y + (useVerticalArc ? stepBob * 0.5 : 0);
        b.shell_bell.position.y = rest.shell_bell.y + (useVerticalArc ? stepBob * 0.5 : 0);
        b.shell_bell.rotation.z = -sinP * cfg.shellRollRad;
        b.shell_bell.rotation.x = Math.sin(phase * 2) * 0.028;
        b.body_lift.rotation.y = sinP * 0.040;

        b.neck_slide.position.z = rest.neck_slide.z + Math.sin(phase * 2 - 0.4) * cfg.headBobZ * 0.5 + 0.006;
        b.head_stone.rotation.y = -sinP * 0.060;
        b.tail_stone.rotation.y = sinP * 0.16;
        break;
      }

      case 'turn': {
        const cfg = this.spec.clips.turn;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const env = Math.sin(u * Math.PI);
        const stepWave = Math.sin(u * Math.PI * 2);

        b.foot_fl.position.y = rest.foot_fl.y + Math.max(0, stepWave) * cfg.stepLiftY;
        b.foot_br.position.y = rest.foot_br.y + Math.max(0, stepWave) * cfg.stepLiftY;
        b.foot_fr.position.y = rest.foot_fr.y + Math.max(0, -stepWave) * cfg.stepLiftY;
        b.foot_bl.position.y = rest.foot_bl.y + Math.max(0, -stepWave) * cfg.stepLiftY;

        b.body_lift.position.y = rest.body_lift.y + (useVerticalArc ? env * 0.016 : 0);
        b.shell_bell.rotation.z = -sign * env * cfg.bankTiltRad;
        b.shell_bell.rotation.y = sign * env * cfg.shellTwistYawRad;
        b.plastron_core.rotation.y = sign * env * cfg.shellTwistYawRad * 0.7;

        b.head_stone.rotation.y = sign * Math.sin(Math.pow(u, 0.75) * Math.PI) * cfg.headLeadYawRad;
        b.tail_stone.rotation.y = -sign * env * 0.18;
        break;
      }

      case 'charge': {
        const cfg = this.spec.clips.charge;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.4);
        const tSin = Math.sin(timeSec * cfg.tremorHz * Math.PI * 2);
        const tCos = Math.cos(timeSec * cfg.tremorHz * Math.PI * 2 * 1.13);
        const tr = cfg.tremorAmp * Math.pow(u, 0.85);

        this.applyPlantedKneeFlex(0.014 * ease, cfg.legBraceOutX * ease, 0.006 * ease, -0.04 * ease, 1.0);

        const liftY = useVerticalArc ? cfg.shellRaiseY * ease : cfg.shellRaiseY * 0.55 * ease;
        b.body_lift.position.set(tSin * tr, rest.body_lift.y + liftY * 0.52, tCos * tr * 0.6);
        b.shell_bell.position.set(0, rest.shell_bell.y + liftY * 0.48, 0);
        b.shell_bell.rotation.set(cfg.shellPitchBackRad * ease + tCos * tr * 2.1, tSin * tr * 1.7, tSin * tr * 2.8);

        b.neck_slide.position.z = rest.neck_slide.z + cfg.headSemiTuckZ * ease;
        b.head_stone.rotation.x = 0.06 * ease;
        b.tail_stone.position.z = rest.tail_stone.z + 0.026 * ease;
        break;
      }

      case 'attack': {
        const cfg = this.spec.clips.attack;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);

        if (u < cfg.slamImpactPhase) {
          const p = u / cfg.slamImpactPhase;
          const slam = Math.pow(p, 2.3);
          const curY = THREE.MathUtils.lerp(cfg.windupApexY, cfg.slamDropY, slam);

          b.body_lift.position.y = rest.body_lift.y + curY * 0.46;
          b.shell_bell.position.y = rest.shell_bell.y + curY * 0.54;
          b.shell_bell.rotation.x = THREE.MathUtils.lerp(-0.11, 0.025, slam);

          const stretch = Math.sin(p * Math.PI) * 0.045;
          b.shell_bell.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);

          this.applyPlantedKneeFlex(
            THREE.MathUtils.lerp(0.014, -0.048, slam),
            THREE.MathUtils.lerp(0.016, cfg.kneeSplayX, slam),
            0.008,
            THREE.MathUtils.lerp(-0.04, 0.07, slam),
            THREE.MathUtils.lerp(1.0, 0.50, slam)
          );

          b.neck_slide.position.z = rest.neck_slide.z + THREE.MathUtils.lerp(-0.064, cfg.headSlamTuckZ, slam);
          b.tail_stone.position.z = rest.tail_stone.z + THREE.MathUtils.lerp(0.026, 0.052, slam);
        } else if (u < cfg.holdEndPhase) {
          const holdU = (u - cfg.slamImpactPhase) / (cfg.holdEndPhase - cfg.slamImpactPhase);
          const ringWave = Math.sin(holdU * cfg.ringVibHz * Math.PI * 2) * Math.exp(-6.2 * holdU);
          const squashFade = Math.exp(-3.8 * holdU);

          const curDrop = THREE.MathUtils.lerp(cfg.slamDropY, cfg.slamDropY * 0.80, holdU * 0.65);
          b.body_lift.position.set(ringWave * cfg.ringVibAmp, rest.body_lift.y + curDrop * 0.45, 0);
          b.shell_bell.position.y = rest.shell_bell.y + curDrop * 0.55 + Math.abs(ringWave) * 0.005;
          b.shell_bell.rotation.z = ringWave * 0.042;
          b.shell_bell.rotation.x = 0.022 * (1 - holdU * 0.6);

          const [sx, sy, sz] = cfg.slamSquashScale;
          b.shell_bell.scale.set(
            THREE.MathUtils.lerp(1, sx, squashFade),
            THREE.MathUtils.lerp(1, sy, squashFade),
            THREE.MathUtils.lerp(1, sz, squashFade)
          );

          this.applyPlantedKneeFlex(
            -0.048 * (1 - holdU * 0.22),
            cfg.kneeSplayX * (1 - holdU * 0.20),
            0.008,
            0.07 * (1 - holdU * 0.25),
            THREE.MathUtils.lerp(0.50, 0.58, holdU)
          );

          b.neck_slide.position.z = rest.neck_slide.z + cfg.headSlamTuckZ * (1 - holdU * 0.22);
          b.tail_stone.position.z = rest.tail_stone.z + 0.052 * (1 - holdU * 0.22);
        } else {
          const recU = (u - cfg.holdEndPhase) / (1 - cfg.holdEndPhase);
          const remain = 1 - recU * recU * (3 - 2 * recU);
          const curDrop = cfg.slamDropY * 0.80 * remain;

          b.body_lift.position.y = rest.body_lift.y + curDrop * 0.45;
          b.shell_bell.position.y = rest.shell_bell.y + curDrop * 0.55;

          this.applyPlantedKneeFlex(
            -0.038 * remain,
            cfg.kneeSplayX * 0.80 * remain,
            0.008 * remain,
            0.055 * remain,
            THREE.MathUtils.lerp(1.0, 0.58, remain)
          );

          b.neck_slide.position.z = rest.neck_slide.z + cfg.headSlamTuckZ * 0.78 * remain;
          b.tail_stone.position.z = rest.tail_stone.z + 0.038 * remain;
        }
        break;
      }

      case 'hit': {
        const cfg = this.spec.clips.hit;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const tuckEnv = u < 0.18 ? 1 - Math.pow(1 - u / 0.18, 3.0) : 1 - 0.10 * ((u - 0.18) / 0.82);
        const rock = Math.sin(Math.pow(u, 0.62) * Math.PI);

        b.neck_slide.position.z = rest.neck_slide.z + cfg.headRetractZ * tuckEnv;
        b.neck_slide.position.y = rest.neck_slide.y + 0.012 * tuckEnv;
        b.head_stone.rotation.x = -0.15 * tuckEnv;
        b.head_stone.scale.setScalar(1 - 0.10 * tuckEnv);

        b.body_lift.position.y = rest.body_lift.y + (useVerticalArc ? cfg.recoilLiftY * rock : 0);
        b.shell_bell.rotation.set(cfg.recoilPitchRad * rock, cfg.recoilYawRad * sign * rock, cfg.recoilRollRad * sign * rock);
        b.plastron_core.rotation.x = cfg.recoilPitchRad * 0.35 * rock;

        this.applyPlantedKneeFlex(-0.014 * rock, 0.014 * rock, 0.006 * rock, 0.05 * rock, 1 - 0.08 * rock);
        b.tail_stone.position.z = rest.tail_stone.z + 0.050 * tuckEnv;
        break;
      }

      case 'recover': {
        const cfg = this.spec.clips.recover;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const spring =
          Math.exp(-cfg.dampingDecay * timeSec) *
          Math.cos(cfg.dampingHz * Math.PI * 2 * timeSec) *
          cfg.initialTiltRad;

        b.shell_bell.rotation.x = -Math.abs(spring) * 0.55;
        b.shell_bell.rotation.z = spring * sign;
        b.body_lift.position.y = rest.body_lift.y - Math.abs(spring) * 0.07;

        const emergeT = THREE.MathUtils.clamp((u - cfg.headEmergeStart) / (1 - cfg.headEmergeStart), 0, 1);
        const smooth = emergeT * emergeT * (3 - 2 * emergeT);
        b.neck_slide.position.z = rest.neck_slide.z + cfg.headRetractFromZ * (1 - smooth);
        b.neck_slide.position.y = rest.neck_slide.y + 0.010 * (1 - smooth);
        b.head_stone.scale.setScalar(1 - 0.10 * (1 - smooth));
        b.head_stone.rotation.y = Math.sin(emergeT * Math.PI) * 0.10 * sign;
        b.tail_stone.position.z = rest.tail_stone.z + 0.046 * (1 - smooth);
        break;
      }

      case 'defeat': {
        const cfg = this.spec.clips.defeat;
        const u = THREE.MathUtils.clamp(timeSec / cfg.durationSec, 0, 1);
        const ease = 1 - Math.pow(1 - u, 2.6);
        const headSnap = Math.min(1, u * 2.5);

        b.neck_slide.position.z = rest.neck_slide.z + cfg.headFullTuckZ * headSnap;
        b.neck_slide.position.y = rest.neck_slide.y + 0.018 * ease;
        b.head_stone.rotation.x = -0.18 * headSnap;
        b.head_stone.scale.setScalar(1 - 0.12 * headSnap);
        b.tail_stone.position.z = rest.tail_stone.z + cfg.tailTuckZ * ease;

        this.applyPlantedKneeFlex(
          -0.068 * ease,
          cfg.footSplayX * ease,
          cfg.footSplayZ * ease,
          0.08 * ease,
          THREE.MathUtils.lerp(1.0, 0.38, ease)
        );

        b.body_lift.position.y = rest.body_lift.y - 0.040 * ease;
        b.shell_bell.position.y = rest.shell_bell.y + (cfg.shellCollapseDropY + 0.040) * ease;
        b.shell_bell.scale.set(1 + 0.05 * ease, 1 - 0.05 * ease, 1 + 0.04 * ease);
        b.shell_bell.rotation.z = cfg.shellListRollRad * sign * ease;
        b.shell_bell.rotation.x = 0.016 * ease;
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
    this.skeleton.dispose();
    this.skinnedMesh.geometry.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
  }
}

export function createBellbeastRig(
  customSpec?: Partial<BellbeastAssetSpec>,
  entityId = 'bellbeast'
): BellbeastRig {
  return new BellbeastRig(customSpec, entityId);
}

export function createBellbeastAdapter(entityId = 'bellbeast'): ActorAdapter {
  const rig = createBellbeastRig(undefined, entityId);
  return {
    world: rig.root,
    update(state: BellbeastAdapterGameState, pawn: BellbeastAdapterPawn): void {
      rig.root.position.set(pawn.x ?? 0, pawn.y ?? 0, pawn.z ?? 0);
      rig.root.rotation.set(0, pawn.yaw ?? 0, 0);
      rig.setFacingYaw(0);

      const elapsed = state.elapsed ?? (state.tick ?? 0) / 60;
      const prog = THREE.MathUtils.clamp(pawn.progress ?? 0, 0, 1);

      let clip: BellbeastClipName = 'idle';
      let tSec = 0;
      let telegraph = 0;

      switch (pawn.phase) {
        case 'walk': {
          clip = 'move';
          const dur = rig.getClipDurationSec('move');
          tSec = dur > 0 ? ((elapsed % dur) + dur) % dur : 0;
          break;
        }
        case 'windup':
        case 'charge': {
          clip = 'charge';
          tSec = prog * rig.getClipDurationSec('charge');
          telegraph = THREE.MathUtils.clamp(prog * 1.15, 0, 1);
          break;
        }
        case 'active':
        case 'attack': {
          clip = 'attack';
          tSec = prog * rig.getClipDurationSec('attack');
          telegraph = Math.max(0, 0.25 * (1 - prog * 2));
          break;
        }
        case 'recover':
        case 'rest': {
          clip = 'recover';
          tSec = prog * rig.getClipDurationSec('recover');
          break;
        }
        case 'hurt': {
          clip = 'hit';
          tSec = prog * rig.getClipDurationSec('hit');
          break;
        }
        case 'dead': {
          clip = 'defeat';
          const deadProg = pawn.progress !== undefined ? prog : 1;
          tSec = deadProg * rig.getClipDurationSec('defeat');
          break;
        }
        case 'idle':
        default: {
          clip = 'idle';
          const dur = rig.getClipDurationSec('idle');
          tSec = dur > 0 ? ((elapsed % dur) + dur) % dur : 0;
          break;
        }
      }

      rig.setSurfaceFeedback({
        telegraph,
        hitFlash: THREE.MathUtils.clamp(pawn.hitFlash ?? 0, 0, 1)
      });
      rig.sampleClip(clip, tSec);
      rig.root.updateMatrixWorld(true);
    },
    dispose(): void {
      rig.dispose();
    }
  };
}

export const bellbeastActor: AuthoredActor = Object.freeze({
  schema: ACTOR_ADAPTER_ABI,
  look: 'bell-shell',
  originalSource: 'src/islands/purple-bell/actors/bellbeast/BellbeastRig.ts',
  rights: 'Apache-2.0 — 100% original procedural Three.js papercraft rig',
  create: (entityId: string) => createBellbeastAdapter(entityId)
});
