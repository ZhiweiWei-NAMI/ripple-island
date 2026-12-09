import * as THREE from 'three';
import {
  ANKLE_SOCKET_HEIGHT,
  type BellbeastAssetSpec,
  type BellbeastBoneName,
  type DeepPartial,
  type SurfaceUniforms
} from './BellbeastTypes';

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function mergeDeepSpec<T>(base: T, override?: DeepPartial<T>): T {
  if (override === undefined) {
    return structuredClone(base);
  }
  if (!isPlainRecord(base) || !isPlainRecord(override)) {
    return structuredClone(override as unknown as T);
  }
  const out: Record<string, unknown> = {};
  const keys = new Set([...Object.keys(base), ...Object.keys(override)]);
  for (const k of keys) {
    const bVal = (base as Record<string, unknown>)[k];
    const oVal = (override as Record<string, unknown>)[k];
    if (oVal === undefined) {
      out[k] = structuredClone(bVal);
    } else if (isPlainRecord(bVal) && isPlainRecord(oVal)) {
      out[k] = mergeDeepSpec(bVal, oVal as DeepPartial<typeof bVal>);
    } else {
      out[k] = structuredClone(oVal);
    }
  }
  return out as T;
}

export function createPaperMaterial(
  uniforms: SurfaceUniforms,
  opts: { flatShading: boolean; roughness: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: opts.flatShading,
    roughness: opts.roughness,
    metalness: 0.03
  });

  mat.customProgramCacheKey = () =>
    opts.flatShading ? 'ripple-paper-surface-v1' : 'ripple-paper-edge-v1';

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

/**
 * Non-indexed papercraft facet builder that deterministically enforces outward CCW winding
 * for every emitted triangle, strips redundant `uv` attributes, and isolates Group 0/1 materials.
 */
class FacetGeometryBuilder {
  private readonly surfPos: number[] = [];
  private readonly surfCol: number[] = [];
  private readonly edgePos: number[] = [];
  private readonly edgeCol: number[] = [];

  private readonly tmpE1 = new THREE.Vector3();
  private readonly tmpE2 = new THREE.Vector3();
  private readonly tmpN = new THREE.Vector3();

  public addTri(
    group: 0 | 1,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
    outwardHint: THREE.Vector3
  ): void {
    this.tmpE1.subVectors(b, a);
    this.tmpE2.subVectors(c, a);
    this.tmpN.crossVectors(this.tmpE1, this.tmpE2);
    if (this.tmpN.lengthSq() < 1e-12) {
      return;
    }

    const posArr = group === 0 ? this.surfPos : this.edgePos;
    const colArr = group === 0 ? this.surfCol : this.edgeCol;

    if (this.tmpN.dot(outwardHint) >= 0) {
      posArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      colArr.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    } else {
      posArr.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      colArr.push(ca.r, ca.g, ca.b, cc.r, cc.g, cc.b, cb.r, cb.g, cb.b);
    }
  }

  public addQuad(
    group: 0 | 1,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
    cd: THREE.Color,
    outwardHint: THREE.Vector3
  ): void {
    this.addTri(group, a, b, c, ca, cb, cc, outwardHint);
    this.addTri(group, a, c, d, ca, cc, cd, outwardHint);
  }

  public build(): { geometry: THREE.BufferGeometry; hasCutEdge: boolean } {
    const totalPos = [...this.surfPos, ...this.edgePos];
    const totalCol = [...this.surfCol, ...this.edgeCol];

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(totalPos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(totalCol, 3));
    geom.deleteAttribute('uv');

    const surfCount = this.surfPos.length / 3;
    const edgeCount = this.edgePos.length / 3;
    geom.clearGroups();
    if (edgeCount > 0) {
      geom.addGroup(0, surfCount, 0);
      geom.addGroup(surfCount, edgeCount, 1);
    }
    geom.computeVertexNormals();
    return { geometry: geom, hasCutEdge: edgeCount > 0 };
  }
}

/**
 * Merges multiple sub-geometries bound to the same bone into a single multi-group BufferGeometry
 * (Group 0 -> `surfaceMaterial`, Group 1 -> `cutEdgeMaterial`), reducing draw calls and mesh nodes.
 */
export function mergeBoneParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const surfPos: number[] = [];
  const surfCol: number[] = [];
  const edgePos: number[] = [];
  const edgeCol: number[] = [];

  const v = new THREE.Vector3();
  const c = new THREE.Color();

  for (const part of parts) {
    const nonIdx = part.index ? part.toNonIndexed() : part;
    const pos = nonIdx.getAttribute('position');
    const col = nonIdx.getAttribute('color');
    const groups =
      nonIdx.groups.length > 0
        ? nonIdx.groups
        : [{ start: 0, count: pos.count, materialIndex: 0 }];

    for (const grp of groups) {
      const targetPos = grp.materialIndex === 1 ? edgePos : surfPos;
      const targetCol = grp.materialIndex === 1 ? edgeCol : surfCol;
      for (let i = grp.start; i < grp.start + grp.count; i++) {
        v.fromBufferAttribute(pos, i);
        targetPos.push(v.x, v.y, v.z);
        if (col) {
          c.fromBufferAttribute(col, i);
          targetCol.push(c.r, c.g, c.b);
        } else {
          targetCol.push(1, 1, 1);
        }
      }
    }

    if (nonIdx !== part) {
      nonIdx.dispose();
    }
    part.dispose();
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute([...surfPos, ...edgePos], 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute([...surfCol, ...edgeCol], 3));
  geom.deleteAttribute('uv');
  geom.clearGroups();

  const surfCount = surfPos.length / 3;
  const edgeCount = edgePos.length / 3;
  if (edgeCount > 0) {
    geom.addGroup(0, surfCount, 0);
    geom.addGroup(surfCount, edgeCount, 1);
  }
  geom.computeVertexNormals();
  return geom;
}

function buildCardstockCutout(
  outlinePts: Array<[number, number]>,
  thickness: number,
  faceColorFn: (pos: THREE.Vector3) => THREE.Color,
  edgeColorHex: string
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  outlinePts.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  const extruded = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: thickness,
    bevelEnabled: false
  });
  extruded.translate(0, 0, -thickness * 0.5);
  extruded.deleteAttribute('uv');
  extruded.computeVertexNormals();

  const edgeCol = new THREE.Color(edgeColorHex);
  const posAttr = extruded.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);

  const isEdgeVertex = new Uint8Array(posAttr.count);
  for (const grp of extruded.groups) {
    if (grp.materialIndex === 1) {
      for (let i = grp.start; i < grp.start + grp.count; i++) {
        const vertIdx = extruded.index ? extruded.index.getX(i) : i;
        isEdgeVertex[vertIdx] = 1;
      }
    }
  }

  const v = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const c = isEdgeVertex[i] ? edgeCol : faceColorFn(v);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  extruded.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return extruded;
}

export function getBoneWorldRestPos(spec: BellbeastAssetSpec, targetName: BellbeastBoneName): THREE.Vector3 {
  const map = new Map<string, { parent: string | null; position: [number, number, number] }>();
  for (const b of spec.bones) {
    map.set(b.name, b);
  }
  const acc = new THREE.Vector3();
  let cur: string | null = targetName;
  while (cur) {
    const entry = map.get(cur);
    if (!entry) break;
    acc.x += entry.position[0];
    acc.y += entry.position[1];
    acc.z += entry.position[2];
    cur = entry.parent;
  }
  return acc;
}

type ShellRingName = 'apex' | 'upperBend' | 'shoulder' | 'waist' | 'skirtOuter';

const SHELL_SECTORS = 10;

function evalShellRingWorld(spec: BellbeastAssetSpec, ring: ShellRingName, sRaw: number): THREE.Vector3 {
  const s = ((sRaw % SHELL_SECTORS) + SHELL_SECTORS) % SHELL_SECTORS;
  const yaw = (s / SHELL_SECTORS) * Math.PI * 2;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const p = spec.proportions;
  const isStarRay = s % 2 === 0;

  switch (ring) {
    case 'apex':
      return new THREE.Vector3(0, p.shellDomeApexY, 0);

    case 'upperBend': {
      const accent = isStarRay ? 1.028 : 0.982;
      return new THREE.Vector3(
        sinY * p.shellUpperBendRadiusX * accent,
        p.shellUpperBendY + (isStarRay ? 0.002 : -0.002),
        cosY * p.shellUpperBendRadiusZ * accent
      );
    }

    case 'shoulder': {
      const accent = isStarRay ? 1.032 : 0.980;
      const yBias = s === 0 ? 0.004 : s === 5 ? -0.006 : 0;
      return new THREE.Vector3(
        sinY * p.shellShoulderRadiusX * accent,
        p.shellShoulderY + yBias,
        cosY * p.shellShoulderRadiusZ * accent
      );
    }

    case 'waist': {
      let y = p.shellWaistY;
      const rx = p.shellWaistRadiusX;
      let rz = p.shellWaistRadiusZ;
      if (s === 0) {
        // Front waist crease rises gently over the central inverted-V brow arch
        y = p.shellWaistFrontArchY;
        rz *= 0.968;
      } else if (s === 5) {
        // Rear waist drops lower over the protective tail-guard skirt
        y = p.shellWaistY - 0.012;
        rz *= 1.018;
      } else if (s === 4 || s === 6) {
        y = p.shellWaistY - 0.004;
      }
      return new THREE.Vector3(sinY * rx, y, cosY * rz);
    }

    case 'skirtOuter': {
      // Continuous 10-point sawtooth flared bell skirt matching 03-ten-monster-concepts.png:
      // s=0 (0°): HIGH inverted-V front brow arch framing head & vertical eyes
      // s=1,9 (±36°): LOW angular front-cheek points flanking the head
      // s=2,8 (±72°): HIGH arched eaves over front elephantine legs
      // s=3,7 (±108°): LOW wide flank sawtooth peaks
      // s=4,6 (±144°): MEDIUM-HIGH arched eaves over hind elephantine legs
      // s=5 (180°): LOW protective rear tail-guard eave (clean front-vs-back silhouette)
      let y = p.skirtSidePeakY;
      let rScaleX = 1.0;
      let rScaleZ = 1.0;
      if (s === 0) {
        y = p.skirtFrontArchY;
        rScaleZ = 0.916;
      } else if (s === 1 || s === 9) {
        y = p.skirtFrontCheekPeakY;
        rScaleX = 0.962;
        rScaleZ = 0.986;
      } else if (s === 2 || s === 8) {
        y = p.skirtFrontLegArchY;
        rScaleX = 1.006;
        rScaleZ = 0.996;
      } else if (s === 3 || s === 7) {
        y = p.skirtSidePeakY;
        rScaleX = 1.022;
        rScaleZ = 1.0;
      } else if (s === 4 || s === 6) {
        y = p.skirtBackLegArchY;
        rScaleX = 0.986;
        rScaleZ = 1.008;
      } else if (s === 5) {
        y = p.skirtBackTailGuardY;
        rScaleZ = 1.012;
      }
      return new THREE.Vector3(
        sinY * p.skirtOuterRadiusX * rScaleX,
        y,
        cosY * p.skirtOuterRadiusZ * rScaleZ
      );
    }
  }
}

/**
 * Watertight 10-sector ancient stone bell body + continuous sawtooth skirt (`0.00mm` seam)
 * + `6.5mm` warm paper-white cut edge + vaulted inner bell cavity (120 tris).
 */
export function buildWatertightBellBodyGeometry(spec: BellbeastAssetSpec): THREE.BufferGeometry {
  const builder = new FacetGeometryBuilder();
  const shellOrigin = getBoneWorldRestPos(spec, 'bell_shell');
  const cutThick = spec.proportions.paperEdgeThickness; // 0.0065m (6.5mm)

  const colBright = new THREE.Color(spec.palette.shellPurpleBright);
  const colSkirtLight = new THREE.Color(spec.palette.shellSkirtLight ?? spec.palette.shellPurpleBright);
  const colMid = new THREE.Color(spec.palette.shellPurpleMid);
  const colShadow = new THREE.Color(spec.palette.shellPurpleShadow);
  const colCavity = new THREE.Color(spec.palette.shellCavityDark);
  const colEdge = new THREE.Color(spec.palette.paperWhiteEdge);

  const apex = evalShellRingWorld(spec, 'apex', 0).sub(shellOrigin);
  const cavityApex = new THREE.Vector3(0, 0.305, -0.025).sub(shellOrigin);

  const upperRing: THREE.Vector3[] = [];
  const shoulderRing: THREE.Vector3[] = [];
  const waistRing: THREE.Vector3[] = [];
  const skirtTopRing: THREE.Vector3[] = [];
  const skirtBotRing: THREE.Vector3[] = [];
  const underLipRing: THREE.Vector3[] = [];

  for (let s = 0; s < SHELL_SECTORS; s++) {
    upperRing.push(evalShellRingWorld(spec, 'upperBend', s).sub(shellOrigin));
    shoulderRing.push(evalShellRingWorld(spec, 'shoulder', s).sub(shellOrigin));

    const wWorld = evalShellRingWorld(spec, 'waist', s);
    waistRing.push(wWorld.clone().sub(shellOrigin));

    const skWorld = evalShellRingWorld(spec, 'skirtOuter', s);
    const rad = new THREE.Vector3(skWorld.x, 0, skWorld.z).normalize();
    const skTop = skWorld.clone().sub(shellOrigin);
    // Crisp 6.5mm die-cut rim
    const skBot = skTop.clone().add(new THREE.Vector3(-rad.x * 0.0025, -cutThick, -rad.z * 0.0025));
    skirtTopRing.push(skTop);
    skirtBotRing.push(skBot);

    // Inner bell cavity lip arches high in front (s=9,0,1) so the retracted head sits in deep shadow
    const isFrontAlcove = s === 0 || s === 1 || s === 9;
    const lipY = isFrontAlcove ? wWorld.y + 0.006 : wWorld.y - 0.012;
    const lipScale = isFrontAlcove ? 0.78 : 0.84;
    underLipRing.push(new THREE.Vector3(wWorld.x * lipScale, lipY, wWorld.z * lipScale).sub(shellOrigin));
  }

  const facetColor = (s: number, tierLight: number, baseTop: THREE.Color, baseLow: THREE.Color) => {
    const yawMid = ((s + 0.5) / SHELL_SECTORS) * Math.PI * 2;
    const sunFactor = THREE.MathUtils.clamp(0.54 + 0.32 * Math.cos(yawMid) - 0.14 * Math.sin(yawMid), 0.10, 0.98);
    const parityTint = s % 2 === 0 ? 0.035 : -0.025;
    const t = THREE.MathUtils.clamp(tierLight * 0.60 + sunFactor * 0.40 + parityTint, 0, 1);
    return baseLow.clone().lerp(baseTop, t);
  };

  for (let s = 0; s < SHELL_SECTORS; s++) {
    const sn = (s + 1) % SHELL_SECTORS;
    const radialOut = shoulderRing[s].clone().add(shoulderRing[sn]).setY(0).normalize();
    const yawMid = ((s + 0.5) / SHELL_SECTORS) * Math.PI * 2;
    const frontLight = THREE.MathUtils.clamp(0.54 + 0.36 * Math.cos(yawMid), 0.12, 1.0);
    const parity = s % 2 === 0 ? 0.035 : -0.028;

    // 1. Upper dome apex fan
    const cDomeHi = facetColor(s, 0.92, colBright, colMid);
    const cDomeMid = facetColor(s, 0.78, colBright, colMid);
    builder.addTri(
      0,
      apex,
      upperRing[s],
      upperRing[sn],
      colBright,
      cDomeMid,
      cDomeMid,
      radialOut.clone().setY(0.85).normalize()
    );

    // 2. Upper dome shoulder band
    const cDomeLow = facetColor(s, 0.62, colBright, colMid);
    builder.addQuad(
      0,
      upperRing[s],
      upperRing[sn],
      shoulderRing[sn],
      shoulderRing[s],
      cDomeHi,
      cDomeHi,
      cDomeLow,
      cDomeLow,
      radialOut.clone().setY(0.62).normalize()
    );

    // 3. Steep decagonal trapezoidal stone wall (sharing exact waistRing[s] vertices with skirt!)
    const cWallTop = facetColor(s, 0.54, colMid, colShadow);
    const cWallBot = facetColor(s, 0.20, colMid, colShadow);
    builder.addQuad(
      0,
      shoulderRing[s],
      shoulderRing[sn],
      waistRing[sn],
      waistRing[s],
      cWallTop,
      cWallTop,
      cWallBot,
      cWallBot,
      radialOut.clone().setY(0.26).normalize()
    );

    // 4. Continuous 10-sector outward-flared sawtooth bell skirt upper surface (0.00mm seam)
    const cSkirtIn = colMid.clone().lerp(colSkirtLight, THREE.MathUtils.clamp(frontLight * 0.75 + parity, 0, 1));
    const cSkirtOut = colMid.clone().lerp(colBright, THREE.MathUtils.clamp(frontLight * 0.88 + 0.12 + parity, 0, 1));
    builder.addQuad(
      0,
      waistRing[s],
      waistRing[sn],
      skirtTopRing[sn],
      skirtTopRing[s],
      cSkirtIn,
      cSkirtIn,
      cSkirtOut,
      cSkirtOut,
      radialOut.clone().setY(0.82).normalize()
    );

    // 5. Refined 6.5mm warm paper-white (#FAF6EE) die-cut skirt outer bevel
    builder.addQuad(
      1,
      skirtTopRing[s],
      skirtTopRing[sn],
      skirtBotRing[sn],
      skirtBotRing[s],
      colEdge,
      colEdge,
      colEdge,
      colEdge,
      radialOut.clone().setY(-0.10).normalize()
    );

    // 6. Dark stone skirt underside returning into the vaulted bell cavity
    const cUnder = colShadow.clone().lerp(colCavity, 0.55);
    builder.addQuad(
      0,
      skirtBotRing[s],
      skirtBotRing[sn],
      underLipRing[sn],
      underLipRing[s],
      cUnder,
      cUnder,
      colCavity,
      colCavity,
      radialOut.clone().negate().setY(-0.82).normalize()
    );

    // 7. Vaulted inner bell cavity ceiling closing the manifold cleanly
    builder.addTri(
      0,
      cavityApex,
      underLipRing[s],
      underLipRing[sn],
      colCavity,
      colCavity,
      colCavity,
      radialOut.clone().negate().setY(-0.65).normalize()
    );
  }

  return builder.build().geometry;
}

/**
 * Five closed radial golden crack inlays flowing directly out from the 5 tips of `crown_star`
 * along the decagonal stone ridges (front-center longest, rear shortest), seated 2.6–3.5mm proud
 * with dark-gold `#B27B2B` flush side bevels (110 tris).
 */
export function buildGoldenCracksGeometry(spec: BellbeastAssetSpec): THREE.BufferGeometry {
  const builder = new FacetGeometryBuilder();
  const shellOrigin = getBoneWorldRestPos(spec, 'bell_shell');
  const p = spec.proportions;

  const colGoldHi = new THREE.Color(spec.palette.crownGoldHighlight);
  const colGoldMid = new THREE.Color(spec.palette.crownGoldPrimary);
  const colGoldShade = new THREE.Color(spec.palette.crownGoldShadow);

  const apex = evalShellRingWorld(spec, 'apex', 0).sub(shellOrigin);

  for (let m = 0; m < 5; m++) {
    const s = m * 2;
    const sLeft = (s + SHELL_SECTORS - 1) % SHELL_SECTORS;
    const sRight = (s + 1) % SHELL_SECTORS;
    const isFrontMain = m === 0;
    const isRear = m === 2 || m === 3;

    const uC = evalShellRingWorld(spec, 'upperBend', s).sub(shellOrigin);
    const uL = evalShellRingWorld(spec, 'upperBend', sLeft).sub(shellOrigin);
    const uR = evalShellRingWorld(spec, 'upperBend', sRight).sub(shellOrigin);

    const shC = evalShellRingWorld(spec, 'shoulder', s).sub(shellOrigin);
    const shL = evalShellRingWorld(spec, 'shoulder', sLeft).sub(shellOrigin);
    const shR = evalShellRingWorld(spec, 'shoulder', sRight).sub(shellOrigin);

    const wC = evalShellRingWorld(spec, 'waist', s).sub(shellOrigin);

    const radialDir = new THREE.Vector3(shC.x, 0, shC.z).normalize();
    const ridgeOutUpper = radialDir.clone().setY(0.68).normalize();
    const ridgeOutMid = radialDir.clone().setY(0.38).normalize();

    const spineOffset = p.crackSurfaceOffset; // 0.0032m (3.2mm)
    const edgeOffset = p.crackSurfaceOffset * 0.80; // 0.00256m (2.56mm)
    const seatOffset = 0.0002;

    // Station 0 begins tucked directly under the corresponding star petal tip (`r ~ 0.132m -> 0.146m`)
    // so the golden crack flows seamlessly out from each star point without any break or step.
    const t0 = 0.78;
    const w0 = isFrontMain ? 0.24 : isRear ? 0.18 : 0.20;
    const c0Base = apex.clone().lerp(uC, t0);
    const l0Base = c0Base.clone().lerp(apex.clone().lerp(uL, t0), w0);
    const r0Base = c0Base.clone().lerp(apex.clone().lerp(uR, t0), w0);

    const f1 = isFrontMain ? 0.20 : isRear ? 0.14 : 0.165;
    const l1Base = uC.clone().lerp(uL, f1);
    const r1Base = uC.clone().lerp(uR, f1);

    const f2 = isFrontMain ? 0.095 : isRear ? 0.055 : 0.072;
    const l2Base = shC.clone().lerp(shL, f2);
    const r2Base = shC.clone().lerp(shR, f2);

    // Front-center crack extends longest; rear cracks shorter for natural front-vs-back hierarchy
    const tTip = isFrontMain ? 0.48 : isRear ? 0.16 : 0.28;
    const tipBase = shC.clone().lerp(wC, tTip);
    const tipPt = tipBase.clone().addScaledVector(ridgeOutMid, seatOffset + 0.0006);

    const stBases = [
      { c: c0Base, l: l0Base, r: r0Base, n: ridgeOutUpper },
      { c: uC, l: l1Base, r: r1Base, n: ridgeOutUpper },
      { c: shC, l: l2Base, r: r2Base, n: ridgeOutMid }
    ];

    const stPts = stBases.map((st, idx) => ({
      cTop: st.c.clone().addScaledVector(st.n, idx === 0 ? spineOffset * 1.35 : spineOffset * 1.12),
      lTop: st.l.clone().addScaledVector(st.n, edgeOffset),
      rTop: st.r.clone().addScaledVector(st.n, edgeOffset),
      lSeat: st.l.clone().addScaledVector(st.n, seatOffset),
      rSeat: st.r.clone().addScaledVector(st.n, seatOffset),
      n: st.n
    }));

    const sideTangent = new THREE.Vector3(radialDir.z, 0, -radialDir.x);

    // Top root end-cap tucked under star crown tip
    const root = stPts[0];
    builder.addTri(0, root.lSeat, root.cTop, root.lTop, colGoldShade, colGoldHi, colGoldMid, radialDir.clone().negate());
    builder.addTri(0, root.lSeat, root.rSeat, root.cTop, colGoldShade, colGoldShade, colGoldHi, radialDir.clone().negate());
    builder.addTri(0, root.rSeat, root.rTop, root.cTop, colGoldShade, colGoldShade, colGoldHi, radialDir.clone().negate());

    for (let seg = 0; seg < 2; seg++) {
      const a = stPts[seg];
      const b = stPts[seg + 1];
      const outL = a.n.clone().addScaledVector(sideTangent, -0.35).normalize();
      const outR = a.n.clone().addScaledVector(sideTangent, 0.35).normalize();

      builder.addQuad(0, a.lTop, a.cTop, b.cTop, b.lTop, colGoldMid, colGoldHi, colGoldHi, colGoldMid, outL);
      builder.addQuad(0, a.cTop, a.rTop, b.rTop, b.cTop, colGoldHi, colGoldShade, colGoldShade, colGoldHi, outR);

      builder.addQuad(
        0,
        a.lSeat,
        a.lTop,
        b.lTop,
        b.lSeat,
        colGoldShade,
        colGoldMid,
        colGoldMid,
        colGoldShade,
        sideTangent.clone().negate().addScaledVector(a.n, 0.35)
      );
      builder.addQuad(
        0,
        a.rTop,
        a.rSeat,
        b.rSeat,
        b.rTop,
        colGoldShade,
        colGoldShade,
        colGoldShade,
        colGoldShade,
        sideTangent.clone().addScaledVector(a.n, 0.35)
      );
      // Closed bottom seat quad
      builder.addQuad(
        0,
        a.lSeat,
        b.lSeat,
        b.rSeat,
        a.rSeat,
        colGoldShade,
        colGoldShade,
        colGoldShade,
        colGoldShade,
        a.n.clone().negate()
      );
    }

    const last = stPts[2];
    builder.addTri(0, last.lTop, last.cTop, tipPt, colGoldMid, colGoldHi, colGoldMid, last.n);
    builder.addTri(0, last.cTop, last.rTop, tipPt, colGoldHi, colGoldShade, colGoldShade, last.n);
    builder.addTri(
      0,
      last.lSeat,
      last.lTop,
      tipPt,
      colGoldShade,
      colGoldMid,
      colGoldShade,
      sideTangent.clone().negate().addScaledVector(last.n, 0.3)
    );
    builder.addTri(
      0,
      last.rTop,
      last.rSeat,
      tipPt,
      colGoldShade,
      colGoldShade,
      colGoldShade,
      sideTangent.clone().addScaledVector(last.n, 0.3)
    );
    builder.addTri(
      0,
      last.lSeat,
      tipPt,
      last.rSeat,
      colGoldShade,
      colGoldShade,
      colGoldShade,
      last.n.clone().negate()
    );
  }

  return builder.build().geometry;
}

/**
 * Recessed dark faceted under-plastron stone chassis attached to `body_core` (54 tris).
 * Front chest wall is deeply recessed behind `z <= 0.015m` (well behind `z <= 0.115m`) so the
 * rounded stone head and vertical cream eyes retract into deep shadow with zero intersection.
 */
export function buildRecessedUnderPlastronGeometry(spec: BellbeastAssetSpec): THREE.BufferGeometry {
  const builder = new FacetGeometryBuilder();
  const origin = getBoneWorldRestPos(spec, 'body_core');
  const colMid = new THREE.Color(spec.palette.headStoneMid);
  const colDark = new THREE.Color(spec.palette.shellCavityDark);
  const colShadow = new THREE.Color(spec.palette.headStoneShadow);

  // 9-station horseshoe/shield ring whose front wall sits far back at z <= 0.012m, leaving the entire
  // front under-bell chamber [z = 0.015 .. 0.31m] 100% open for full head & eye retraction.
  const stations: Array<[number, number]> = [
    [0.0, -0.038],
    [0.108, -0.034],
    [0.185, -0.045],
    [0.205, -0.120],
    [0.145, -0.208],
    [0.0, -0.232],
    [-0.145, -0.208],
    [-0.205, -0.120],
    [-0.185, -0.045],
    [-0.108, -0.034]
  ];

  const centerWorld = new THREE.Vector3(0, 0.0, -0.108);
  const botCenter = new THREE.Vector3(0, 0.092, -0.108).sub(origin);
  const topCenter = new THREE.Vector3(0, 0.285, -0.095).sub(origin);

  const ringBot: THREE.Vector3[] = [];
  const ringMid: THREE.Vector3[] = [];
  const ringTop: THREE.Vector3[] = [];

  for (const [sx, sz] of stations) {
    ringBot.push(new THREE.Vector3(sx * 0.80, 0.094, centerWorld.z + (sz - centerWorld.z) * 0.82).sub(origin));
    ringMid.push(new THREE.Vector3(sx, 0.162, sz).sub(origin));
    ringTop.push(new THREE.Vector3(sx * 0.90, 0.275, centerWorld.z + (sz - centerWorld.z) * 0.88).sub(origin));
  }

  const n = stations.length;
  const downDir = new THREE.Vector3(0, -1, 0);
  const upDir = new THREE.Vector3(0, 1, 0);
  const localCenter = centerWorld.clone().sub(origin);

  for (let i = 0; i < n; i++) {
    const inx = (i + 1) % n;
    const midPt = ringMid[i].clone().add(ringMid[inx]).multiplyScalar(0.5);
    const outDir = new THREE.Vector3(midPt.x - localCenter.x, 0, midPt.z - localCenter.z).normalize();

    builder.addTri(0, botCenter, ringBot[i], ringBot[inx], colDark, colShadow, colShadow, downDir);
    builder.addQuad(
      0,
      ringBot[i],
      ringBot[inx],
      ringMid[inx],
      ringMid[i],
      colShadow,
      colShadow,
      colMid,
      colMid,
      outDir.clone().addScaledVector(downDir, 0.35)
    );
    builder.addQuad(
      0,
      ringMid[i],
      ringMid[inx],
      ringTop[inx],
      ringTop[i],
      colMid,
      colMid,
      colDark,
      colDark,
      outDir.clone().addScaledVector(upDir, 0.25)
    );
    builder.addTri(0, topCenter, ringTop[i], ringTop[inx], colDark, colDark, colDark, upDir);
  }

  return builder.build().geometry;
}

/**
 * Tightly dome-hugging 5-petal central-ridged origami gold star bell crown cap (`crown_star`, 40 tris).
 * Low `7mm` outer bevel rim finished in dark bronze-gold `#B27B2B` (zero high white collar wall),
 * allowing the 5 golden cracks to flow seamlessly from the 5 petal tips.
 */
export function buildCrownStarGeometry(spec: BellbeastAssetSpec): THREE.BufferGeometry {
  const builder = new FacetGeometryBuilder();
  const crownOrigin = getBoneWorldRestPos(spec, 'crown_star');
  const p = spec.proportions;

  const colHi = new THREE.Color(spec.palette.crownGoldHighlight);
  const colMid = new THREE.Color(spec.palette.crownGoldPrimary);
  const colShade = new THREE.Color(spec.palette.crownGoldShadow);

  const starApex = new THREE.Vector3(0, p.crownApexY, 0).sub(crownOrigin);
  const starBottomCenter = new THREE.Vector3(0, p.shellDomeApexY - 0.022, 0).sub(crownOrigin);

  const topPerim: THREE.Vector3[] = [];
  const botPerim: THREE.Vector3[] = [];

  for (let k = 0; k < SHELL_SECTORS; k++) {
    const yaw = (k / SHELL_SECTORS) * Math.PI * 2;
    const isTip = k % 2 === 0;
    const r = isTip ? p.crownTipRadius : p.crownValleyRadius;

    // Evaluate exact purple dome height along this ray so the 5 gold petals hug the dome tightly
    const uPt = evalShellRingWorld(spec, 'upperBend', k);
    const uRad = Math.hypot(uPt.x, uPt.z);
    const domeY = THREE.MathUtils.lerp(p.shellDomeApexY, uPt.y, r / Math.max(0.01, uRad));

    const yBot = domeY - 0.0018;
    // Central petal spine ridge rises slightly higher than inner valleys for crisp origami fold contrast;
    // outer bevel rim stays strictly 6–8mm (`crownRimHeight = 0.007m`) in dark gold `#B27B2B`.
    const rimH = isTip ? p.crownRimHeight : p.crownRimHeight * 0.86;
    const yTop = domeY + rimH;

    topPerim.push(new THREE.Vector3(Math.sin(yaw) * r, yTop, Math.cos(yaw) * r).sub(crownOrigin));
    botPerim.push(new THREE.Vector3(Math.sin(yaw) * r * 0.992, yBot, Math.cos(yaw) * r * 0.992).sub(crownOrigin));
  }

  const downDir = new THREE.Vector3(0, -1, 0);

  for (let k = 0; k < SHELL_SECTORS; k++) {
    const kn = (k + 1) % SHELL_SECTORS;
    const isSunSideOfPetal = k % 2 === 0;
    const cFacetA = isSunSideOfPetal ? colHi : colMid;
    const cFacetB = isSunSideOfPetal ? colMid : colShade;

    const midPerim = topPerim[k].clone().add(topPerim[kn]).multiplyScalar(0.5);
    const outTop = new THREE.Vector3(midPerim.x, 0, midPerim.z).normalize().setY(1.45).normalize();
    const outRim = new THREE.Vector3(midPerim.x, 0, midPerim.z).normalize().setY(0.15).normalize();

    builder.addTri(0, starApex, topPerim[k], topPerim[kn], colHi, cFacetA, cFacetB, outTop);
    builder.addQuad(0, topPerim[k], topPerim[kn], botPerim[kn], botPerim[k], colMid, colShade, colShade, colShade, outRim);
    builder.addTri(0, starBottomCenter, botPerim[k], botPerim[kn], colShade, colShade, colShade, downDir);
  }

  return builder.build().geometry;
}

/**
 * Evaluates the exact front surface Z and outward normal of the widened rounded dark purple-grey
 * stone head (`headRadiusX = 0.118m`, `#5A4555`) in `head_neck` local space so the vertical eyes
 * conform to the curved face with `<= 0.8mm` clearance.
 */
function evalHeadFrontSurface(
  spec: BellbeastAssetSpec,
  localX: number,
  localY: number
): { z: number; yawRad: number; pitchRad: number } {
  const p = spec.proportions;
  const nx = THREE.MathUtils.clamp(localX / (p.headRadiusX * 0.84), -0.92, 0.92);
  const ny = THREE.MathUtils.clamp(localY / (p.headRadiusY * 0.84), -0.92, 0.92);
  const r2 = Math.min(0.92, nx * nx + ny * ny);
  const zCurve = Math.sqrt(1 - r2);
  const z = p.headRadiusZ * (0.34 + 0.64 * zCurve);
  const yawRad = Math.atan2(nx * 0.62, 1.0);
  const pitchRad = -Math.atan2(ny * 0.48, 1.0);
  return { z, yawRad, pitchRad };
}

/**
 * Plump, wide rounded faceted dark purple-grey stone head (`#5A4555`, `headRadiusX = 0.118m`)
 * peeking beneath the front inverted-V brow arch, attached to `head_neck` (80 tris).
 */
export function buildHeadStoneGeometry(spec: BellbeastAssetSpec): THREE.BufferGeometry {
  const builder = new FacetGeometryBuilder();
  const p = spec.proportions;
  const colLight = new THREE.Color(spec.palette.headStoneLight ?? spec.palette.headStoneMid);
  const colMid = new THREE.Color(spec.palette.headStoneMid);
  const colShadow = new THREE.Color(spec.palette.headStoneShadow);

  const segs = 10;
  // Compact rear neck (`-0.78 * rz`) prevents back-end protrusion during full head retraction
  const zStations = [
    { z: -p.headRadiusZ * 0.62, scaleX: 0.68, scaleY: 0.64, yBias: 0.003 },
    { z: -p.headRadiusZ * 0.16, scaleX: 0.96, scaleY: 0.94, yBias: 0.002 },
    { z: p.headRadiusZ * 0.34, scaleX: 1.0, scaleY: 1.0, yBias: 0.0 },
    { z: p.headRadiusZ * 0.82, scaleX: 0.82, scaleY: 0.84, yBias: -0.001 }
  ];

  const rearPole = new THREE.Vector3(0, 0.004, -p.headRadiusZ * 0.78);
  const frontPole = new THREE.Vector3(0, -0.001, p.headRadiusZ * 0.98);

  const rings: THREE.Vector3[][] = zStations.map((st) => {
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const flatBottom = Math.sin(a) < 0 ? 0.85 : 1.0;
      pts.push(
        new THREE.Vector3(
          Math.cos(a) * p.headRadiusX * st.scaleX,
          Math.sin(a) * p.headRadiusY * st.scaleY * flatBottom + st.yBias,
          st.z
        )
      );
    }
    return pts;
  });

  const ringColor = (pt: THREE.Vector3) => {
    const upT = THREE.MathUtils.clamp((pt.y + p.headRadiusY) / (p.headRadiusY * 1.9), 0, 1);
    const frontT = THREE.MathUtils.clamp((pt.z + p.headRadiusZ) / (p.headRadiusZ * 1.9), 0, 1);
    return colShadow
      .clone()
      .lerp(colMid, THREE.MathUtils.clamp(upT * 0.50 + frontT * 0.62, 0, 1))
      .lerp(colLight, frontT * 0.45);
  };

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    builder.addTri(
      0,
      rearPole,
      rings[0][s],
      rings[0][sn],
      colShadow,
      ringColor(rings[0][s]),
      ringColor(rings[0][sn]),
      new THREE.Vector3(0, 0, -1)
    );

    for (let r = 0; r < rings.length - 1; r++) {
      const a = rings[r][s];
      const b = rings[r][sn];
      const c = rings[r + 1][sn];
      const d = rings[r + 1][s];
      const out = a.clone().add(b).add(c).add(d).multiplyScalar(0.25);
      out.z *= 0.35;
      builder.addQuad(0, a, b, c, d, ringColor(a), ringColor(b), ringColor(c), ringColor(d), out);
    }

    const last = rings[rings.length - 1];
    builder.addTri(
      0,
      frontPole,
      last[s],
      last[sn],
      colLight,
      ringColor(last[s]),
      ringColor(last[sn]),
      new THREE.Vector3((last[s].x + last[sn].x) * 0.28, (last[s].y + last[sn].y) * 0.28, 1).normalize()
    );
  }

  return builder.build().geometry;
}

/**
 * Merged pair of vertical warm cream-white oval die-cut eyes (`#F6EAC8` + `#FAF6EE` cut edge, no mouth)
 * surface-projected directly onto the curved front stone head (`<= 0.8mm` flush gap) as a single Mesh (88 tris).
 */
export function buildMergedEyesGeometry(spec: BellbeastAssetSpec): THREE.BufferGeometry {
  const prop = spec.proportions;
  const eyePanelOffset = spec.bones.find((b) => b.name === 'eyes_panel')?.position ?? [0, 0.005, 0.088];
  const eyePts: Array<[number, number]> = [];
  const eyeSegs = 12;
  for (let i = 0; i < eyeSegs; i++) {
    const a = (i / eyeSegs) * Math.PI * 2;
    eyePts.push([Math.cos(a) * prop.eyeHalfWidth, Math.sin(a) * prop.eyeHalfHeight]);
  }

  const eyeCreamCol = new THREE.Color(spec.palette.eyeCreamCutout);
  const thickness = 0.0036;

  const makeEye = (sideSign: -1 | 1): THREE.BufferGeometry => {
    const g = buildCardstockCutout(eyePts, thickness, () => eyeCreamCol, spec.palette.paperWhiteEdge);
    const xHead = sideSign * prop.eyeSpacingX;
    const yHead = eyePanelOffset[1];
    const surf = evalHeadFrontSurface(spec, xHead, yHead);

    const m = new THREE.Matrix4();
    const rot = new THREE.Euler(surf.pitchRad, surf.yawRad, -sideSign * 0.02, 'YXZ');
    m.makeRotationFromEuler(rot);
    // Seat rear face 1.0mm inside stone face so outer face sits ~2.6mm proud with zero air gap (0.0mm–0.8mm at rim)
    m.setPosition(
      xHead - eyePanelOffset[0],
      0,
      surf.z - eyePanelOffset[2] + thickness * 0.28
    );
    g.applyMatrix4(m);
    return g;
  };

  return mergeBoneParts([makeEye(-1), makeEye(1)]);
}

/**
 * Compact faceted dark stone tail peeking out beneath the lowered rear bell skirt,
 * attached to `tail_stone` (24 tris).
 */
export function buildTailStoneGeometry(spec: BellbeastAssetSpec): THREE.BufferGeometry {
  const builder = new FacetGeometryBuilder();
  const p = spec.proportions;
  const colMid = new THREE.Color(spec.palette.headStoneMid);
  const colShadow = new THREE.Color(spec.palette.headStoneShadow);

  const segs = 6;
  const baseCenter = new THREE.Vector3(0, 0.008, 0.032);
  const tip = new THREE.Vector3(0, -0.010, -p.tailLength);

  const baseRing: THREE.Vector3[] = [];
  const midRing: THREE.Vector3[] = [];
  for (let s = 0; s < segs; s++) {
    const a = (s / segs) * Math.PI * 2 + Math.PI / 6;
    baseRing.push(new THREE.Vector3(Math.cos(a) * p.tailRadius, Math.sin(a) * p.tailRadius * 0.78 + 0.006, 0.028));
    midRing.push(
      new THREE.Vector3(
        Math.cos(a) * p.tailRadius * 0.70,
        Math.sin(a) * p.tailRadius * 0.58 - 0.002,
        -p.tailLength * 0.44
      )
    );
  }

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const out = midRing[s].clone().add(midRing[sn]).setZ(-0.02).normalize();
    builder.addTri(0, baseCenter, baseRing[s], baseRing[sn], colShadow, colShadow, colShadow, new THREE.Vector3(0, 0, 1));
    builder.addQuad(0, baseRing[s], baseRing[sn], midRing[sn], midRing[s], colShadow, colShadow, colMid, colMid, out);
    builder.addTri(0, tip, midRing[s], midRing[sn], colMid, colMid, colShadow, out.clone().setZ(-0.65).normalize());
  }

  return builder.build().geometry;
}

/**
 * Coaxially lofted octagonal upper stone thigh pillar built directly along each leg's true rest
 * hip-to-ankle vector `restAxis = footRestLocal + (0, ANKLE_SOCKET_HEIGHT, 0)` (32 tris per leg).
 * Eliminates horizontal hip-to-ankle dislocation during `charge` lift and `hit` recoil.
 */
export function buildCoaxialUpperLegGeometry(
  spec: BellbeastAssetSpec,
  footRestLocal: THREE.Vector3
): THREE.BufferGeometry {
  const builder = new FacetGeometryBuilder();
  const colUpper = new THREE.Color(spec.palette.legStoneUpper ?? spec.palette.legStoneMid);
  const colMid = new THREE.Color(spec.palette.legStoneMid);
  const colShadow = new THREE.Color(spec.palette.legStoneShadow ?? spec.palette.headStoneShadow);

  const restAnkleVec = new THREE.Vector3(
    footRestLocal.x,
    footRestLocal.y + ANKLE_SOCKET_HEIGHT,
    footRestLocal.z
  );
  const restLen = Math.max(0.04, restAnkleVec.length());
  const axisDir = restAnkleVec.clone().normalize();

  // Rotate local -Y axis onto `axisDir` so cross-sections sit orthogonal to the hip-to-ankle line
  const qAlign = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), axisDir);

  const segs = 8;
  // Top extends 20mm up into the hip socket inside the bell cavity; bottom extends 36mm past the ankle
  // pivot so even at +70mm `charge` lift it remains buried deep inside the foot dome.
  const sTop = -0.020;
  const sBot = restLen + 0.036;

  const topCenter = axisDir.clone().multiplyScalar(sTop - 0.006);
  const botCenter = axisDir.clone().multiplyScalar(sBot + 0.006);

  const topRing: THREE.Vector3[] = [];
  const botRing: THREE.Vector3[] = [];

  for (let s = 0; s < segs; s++) {
    const a = ((s + 0.5) / segs) * Math.PI * 2;
    const pTop = new THREE.Vector3(Math.sin(a) * 0.052, 0, Math.cos(a) * 0.054)
      .applyQuaternion(qAlign)
      .addScaledVector(axisDir, sTop);
    const pBot = new THREE.Vector3(Math.sin(a) * 0.043, 0, Math.cos(a) * 0.045)
      .applyQuaternion(qAlign)
      .addScaledVector(axisDir, sBot);
    topRing.push(pTop);
    botRing.push(pBot);
  }

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const mid = topRing[s].clone().add(topRing[sn]).multiplyScalar(0.5);
    const out = mid.clone().addScaledVector(axisDir, -mid.dot(axisDir)).normalize();
    const isOuterLit = out.z > -0.25;
    const cTop = isOuterLit ? colUpper : colShadow;
    const cBot = isOuterLit ? colMid : colShadow;

    builder.addTri(0, topCenter, topRing[s], topRing[sn], colShadow, cTop, cTop, axisDir.clone().negate());
    builder.addQuad(0, botRing[s], botRing[sn], topRing[sn], topRing[s], cBot, cBot, cTop, cTop, out);
    builder.addTri(0, botCenter, botRing[s], botRing[sn], colShadow, cBot, cBot, axisDir);
  }

  return builder.build().geometry;
}

/**
 * Continuous wider-at-bottom, narrower-at-top elephantine faceted stone leg & foot (`footHeight = 0.148m`)
 * with rounded ankle socket dome, flat sole at `y = 0`, and two `7.5mm`-thick 3D faceted stone toe blocks
 * grounded at the bottom edge with zero coarse white frame (104 tris per foot, single material).
 */
export function buildStoneFootWithToePlatesGeometry(spec: BellbeastAssetSpec, splayYawRad: number): THREE.BufferGeometry {
  const builder = new FacetGeometryBuilder();
  const p = spec.proportions;

  const colUpper = new THREE.Color(spec.palette.legStoneUpper ?? spec.palette.legStoneMid);
  const colMid = new THREE.Color(spec.palette.legStoneMid);
  const colShadow = new THREE.Color(spec.palette.legStoneShadow ?? spec.palette.headStoneShadow);
  const colToeLight = new THREE.Color(spec.palette.toePlateLight);
  const colToeHi = colToeLight.clone().lerp(new THREE.Color('#C2A8B7'), 0.28);
  const colToeShade = new THREE.Color(spec.palette.toePlateShade ?? spec.palette.shellPurpleMid);

  const yawQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), splayYawRad);
  const rot = (v: THREE.Vector3) => v.applyQuaternion(yawQuat);

  const segs = 8;
  const soleCenter = rot(new THREE.Vector3(0, 0, 0.003));
  const domeApex = rot(new THREE.Vector3(0, p.footHeight + 0.006, -0.002));

  const ringSole: THREE.Vector3[] = [];
  const ringMid: THREE.Vector3[] = [];
  const ringUpper: THREE.Vector3[] = [];
  const ringDome: THREE.Vector3[] = [];

  for (let s = 0; s < segs; s++) {
    const a = ((s + 0.5) / segs) * Math.PI * 2;
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    const fwdBias = cosA > 0 ? 1.05 : 0.95;

    ringSole.push(rot(new THREE.Vector3(sinA * p.footBaseRadiusX, 0.0, cosA * p.footBaseRadiusZ * fwdBias)));
    ringMid.push(
      rot(
        new THREE.Vector3(
          sinA * p.footBaseRadiusX * 0.91,
          p.footHeight * 0.44,
          cosA * p.footBaseRadiusZ * 0.89 * fwdBias
        )
      )
    );
    ringUpper.push(
      rot(
        new THREE.Vector3(
          sinA * p.footBaseRadiusX * 0.78,
          p.footHeight * 0.84,
          cosA * p.footBaseRadiusZ * 0.78 - 0.002
        )
      )
    );
    ringDome.push(
      rot(
        new THREE.Vector3(
          sinA * p.footBaseRadiusX * 0.64,
          p.footHeight * 0.99,
          cosA * p.footBaseRadiusZ * 0.64 - 0.002
        )
      )
    );
  }

  const downDir = new THREE.Vector3(0, -1, 0);
  const upDir = new THREE.Vector3(0, 1, 0);

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    const out = ringMid[s].clone().add(ringMid[sn]).setY(0).normalize();
    const lightT = THREE.MathUtils.clamp(0.5 + 0.4 * out.z, 0.1, 0.95);
    const cSole = colShadow.clone().lerp(colMid, lightT * 0.55);
    const cMid = colShadow.clone().lerp(colMid, 0.35 + lightT * 0.65);
    const cTop = colMid.clone().lerp(colUpper, lightT * 0.75);

    builder.addTri(0, soleCenter, ringSole[s], ringSole[sn], colShadow, cSole, cSole, downDir);
    builder.addQuad(
      0,
      ringSole[s],
      ringSole[sn],
      ringMid[sn],
      ringMid[s],
      cSole,
      cSole,
      cMid,
      cMid,
      out.clone().setY(0.18).normalize()
    );
    builder.addQuad(
      0,
      ringMid[s],
      ringMid[sn],
      ringUpper[sn],
      ringUpper[s],
      cMid,
      cMid,
      cTop,
      cTop,
      out.clone().setY(0.32).normalize()
    );
    builder.addQuad(
      0,
      ringUpper[s],
      ringUpper[sn],
      ringDome[sn],
      ringDome[s],
      cTop,
      cTop,
      cTop,
      cTop,
      out.clone().setY(0.58).normalize()
    );
    builder.addTri(0, domeApex, ringDome[s], ringDome[sn], colUpper, cTop, cTop, upDir);
  }

  // Two chunky 7.5mm-thick 3D faceted pentagonal stone toe blocks grounded flush at y = 0.0
  const cosHalf = Math.cos(Math.PI / segs);
  const frontWallZ0 = p.footBaseRadiusZ * 1.05 * cosHalf;
  const frontWallZMid = p.footBaseRadiusZ * 0.89 * 1.05 * cosHalf;

  const frontSurfaceZ = (lx: number, ly: number): number => {
    const t = THREE.MathUtils.clamp(ly / (p.footHeight * 0.44), 0, 1.3);
    const baseZ = THREE.MathUtils.lerp(frontWallZ0, frontWallZMid, t);
    const halfFlatSpan = p.footBaseRadiusX * Math.sin(Math.PI / segs) * THREE.MathUtils.lerp(1.0, 0.91, t);
    const excessX = Math.max(0, Math.abs(lx) - halfFlatSpan);
    return baseZ - excessX * 0.85;
  };

  const toeDepth = p.toeBlockDepth; // 0.0075m (7.5mm)
  const addToeBlock = (xCenter: number, halfW: number, sideSign: -1 | 1) => {
    const yBot = 0.0; // Bottom edge grounded directly on y = 0.000m
    const yShoulderOut = 0.044;
    const yShoulderIn = 0.048;
    const yPeak = 0.068;

    const sideRelief = toeDepth * 0.82;
    const ridgeRelief = toeDepth * 1.12;
    const seatEmbed = -0.002;

    const mkFrontAndSeat = (lx: number, ly: number, extraZ: number) => {
      const fz = frontSurfaceZ(lx, ly);
      const pFront = rot(new THREE.Vector3(lx, ly, fz + extraZ));
      const pSeat = rot(new THREE.Vector3(lx * 0.98, ly, fz + seatEmbed));
      return { f: pFront, s: pSeat };
    };

    const xLeft = xCenter - halfW;
    const xRight = xCenter + halfW;
    const yShL = sideSign < 0 ? yShoulderOut : yShoulderIn;
    const yShR = sideSign < 0 ? yShoulderIn : yShoulderOut;

    const botL = mkFrontAndSeat(xLeft, yBot, sideRelief);
    const botC = mkFrontAndSeat(xCenter, yBot, ridgeRelief);
    const botR = mkFrontAndSeat(xRight, yBot, sideRelief);
    const shL = mkFrontAndSeat(xLeft * 0.95, yShL, sideRelief * 0.92);
    const shR = mkFrontAndSeat(xRight * 0.95, yShR, sideRelief * 0.92);
    const peak = mkFrontAndSeat(xCenter, yPeak, ridgeRelief * 0.86);

    const nFwdL = rot(new THREE.Vector3(-0.30, 0.16, 1.0).normalize());
    const nFwdR = rot(new THREE.Vector3(0.30, 0.16, 1.0).normalize());

    // Front folded stone facets
    builder.addQuad(0, botL.f, botC.f, peak.f, shL.f, colToeLight, colToeHi, colToeHi, colToeLight, nFwdL);
    builder.addQuad(0, botC.f, botR.f, shR.f, peak.f, colToeHi, colToeShade, colToeShade, colToeHi, nFwdR);

    // 7.5mm 3D stone side bevels & grounded bottom sole (stone-shaded, no distracting thick white border)
    const bevels = [
      { a: botL, b: shL, c: colToeShade, n: rot(new THREE.Vector3(-1, 0, 0.25)) },
      { a: shL, b: peak, c: colToeHi, n: rot(new THREE.Vector3(-0.55, 0.85, 0.25)) },
      { a: peak, b: shR, c: colToeLight, n: rot(new THREE.Vector3(0.55, 0.85, 0.25)) },
      { a: shR, b: botR, c: colToeShade, n: rot(new THREE.Vector3(1, 0, 0.25)) },
      { a: botR, b: botC, c: colShadow, n: downDir },
      { a: botC, b: botL, c: colShadow, n: downDir }
    ];
    for (const seg of bevels) {
      builder.addQuad(0, seg.a.f, seg.b.f, seg.b.s, seg.a.s, seg.c, seg.c, colToeShade, colToeShade, seg.n);
    }
  };

  addToeBlock(-0.0285, 0.0255, -1);
  addToeBlock(0.0285, 0.0255, 1);

  return builder.build().geometry;
}
