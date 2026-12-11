import * as T from 'three';
import type {IslandId} from '../islands/contract.ts';

export type SpecialtyIslandId =
  | 'morning-moss'
  | 'moon-shell'
  | 'purple-bell'
  | 'red-maple'
  | 'wind-lantern';

export interface SpecialtyRimGlowSpec {
  readonly id: SpecialtyIslandId;
  readonly specialtyKey: string;
  readonly color: string;
  readonly accentColor: string;
  readonly baseOpacity: number;
  readonly pulseAmplitude: number;
  readonly pulseSpeed: number;
  readonly fresnelPower: number;
  readonly scale: readonly [number, number, number];
  readonly yOffset: number;
}

export const SPECIALTY_ISLAND_IDS: readonly SpecialtyIslandId[] = [
  'morning-moss',
  'moon-shell',
  'purple-bell',
  'red-maple',
  'wind-lantern',
] as const;

export const MIN_SOFT_RIM_OPACITY = 0.16;
export const MAX_SOFT_RIM_OPACITY = 0.45;
export const SPECIALTY_RIM_GLOW_NAME = 'specialty.rim-glow';

export const SPECIALTY_RIM_GLOW: Readonly<Record<SpecialtyIslandId, SpecialtyRimGlowSpec>> = {
  'morning-moss': {
    id: 'morning-moss',
    specialtyKey: 'moss-dew',
    color: '#9bf2c6',
    accentColor: '#d9ffea',
    baseOpacity: 0.30,
    pulseAmplitude: 0.065,
    pulseSpeed: 1.55,
    fresnelPower: 2.30,
    scale: [0.54, 0.56, 0.54],
    yOffset: 0.24,
  },
  'moon-shell': {
    id: 'moon-shell',
    specialtyKey: 'moon-nacre',
    color: '#b6e6ff',
    accentColor: '#eef8ff',
    baseOpacity: 0.31,
    pulseAmplitude: 0.065,
    pulseSpeed: 1.35,
    fresnelPower: 2.25,
    scale: [0.54, 0.56, 0.54],
    yOffset: 0.24,
  },
  'purple-bell': {
    id: 'purple-bell',
    specialtyKey: 'purple-sound-crystal',
    color: '#d8a6ff',
    accentColor: '#f4e0ff',
    baseOpacity: 0.30,
    pulseAmplitude: 0.06,
    pulseSpeed: 1.45,
    fresnelPower: 2.35,
    scale: [0.64, 0.78, 0.64],
    yOffset: 0.52,
  },
  'red-maple': {
    id: 'red-maple',
    specialtyKey: 'maple-amber',
    color: '#ffba72',
    accentColor: '#ffe7b8',
    baseOpacity: 0.31,
    pulseAmplitude: 0.065,
    pulseSpeed: 1.50,
    fresnelPower: 2.30,
    scale: [0.54, 0.56, 0.54],
    yOffset: 0.24,
  },
  'wind-lantern': {
    id: 'wind-lantern',
    specialtyKey: 'wind-lantern-sand',
    color: '#ffd982',
    accentColor: '#fff2c4',
    baseOpacity: 0.29,
    pulseAmplitude: 0.055,
    pulseSpeed: 1.40,
    fresnelPower: 2.40,
    scale: [0.46, 0.62, 0.46],
    yOffset: 0.58,
  },
};

export function isSpecialtyIsland(id: string | null | undefined): id is SpecialtyIslandId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(SPECIALTY_RIM_GLOW, id);
}

export function getSpecialtyRimGlowSpec(id: IslandId | string | null | undefined): SpecialtyRimGlowSpec | null {
  return isSpecialtyIsland(id) ? SPECIALTY_RIM_GLOW[id] : null;
}

export function isSpecialtyHarvested(
  journey: {readonly gathered: readonly string[]} | null | undefined,
  id: IslandId | string | null | undefined,
): boolean {
  if (!journey || !Array.isArray(journey.gathered) || !isSpecialtyIsland(id)) return false;
  return journey.gathered.includes(id);
}

export function sampleSpecialtyRimOpacity(
  id: IslandId | string | null | undefined,
  elapsed: number,
  harvested: boolean,
  reducedMotion = false,
): number {
  if (harvested) return 0;
  const spec = getSpecialtyRimGlowSpec(id);
  if (!spec) return 0;
  const safeElapsed = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const raw = reducedMotion
    ? spec.baseOpacity
    : spec.baseOpacity + spec.pulseAmplitude * Math.sin(safeElapsed * spec.pulseSpeed);
  return Math.min(MAX_SOFT_RIM_OPACITY, Math.max(MIN_SOFT_RIM_OPACITY, raw));
}

const RIM_VERTEX_SHADER = /* glsl */ `
varying vec3 vNormalView;
varying vec3 vViewDir;
varying float vLocalY;

void main() {
  vLocalY = position.y;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormalView = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const RIM_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uAccent;
uniform float uOpacity;
uniform float uPower;

varying vec3 vNormalView;
varying vec3 vViewDir;
varying float vLocalY;

void main() {
  float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
  float rim = pow(1.0 - ndotv, uPower);
  float verticalFade = smoothstep(-0.98, -0.35, vLocalY);
  float alpha = rim * verticalFade * uOpacity;
  if (alpha < 0.004) discard;
  vec3 tint = mix(uColor, uAccent, rim * 0.45);
  gl_FragColor = vec4(tint, alpha);
}
`;

let sharedRimGeometry: T.IcosahedronGeometry | null = null;
let sharedRimGeometryRefs = 0;

export function getSharedRimGeometry(): T.IcosahedronGeometry {
  if (!sharedRimGeometry) {
    sharedRimGeometry = new T.IcosahedronGeometry(1, 1);
    sharedRimGeometry.computeBoundingSphere();
  }
  return sharedRimGeometry;
}

export function getSharedRimGeometryRefCount(): number {
  return sharedRimGeometryRefs;
}

export interface SpecialtyRimGlowHandle {
  readonly spec: SpecialtyRimGlowSpec;
  readonly mesh: T.Mesh;
  readonly material: T.ShaderMaterial;
  readonly geometry: T.BufferGeometry;
  update(elapsed: number, harvested: boolean, reducedMotion?: boolean): void;
  dispose(): void;
}

export function createSpecialtyRimGlow(id: SpecialtyIslandId): SpecialtyRimGlowHandle {
  const spec = SPECIALTY_RIM_GLOW[id];
  const geometry = getSharedRimGeometry();
  sharedRimGeometryRefs += 1;

  const material = new T.ShaderMaterial({
    uniforms: {
      uColor: {value: new T.Color(spec.color)},
      uAccent: {value: new T.Color(spec.accentColor)},
      uOpacity: {value: spec.baseOpacity},
      uPower: {value: spec.fresnelPower},
    },
    vertexShader: RIM_VERTEX_SHADER,
    fragmentShader: RIM_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
    side: T.FrontSide,
    blending: T.NormalBlending,
  });

  const mesh = new T.Mesh(geometry, material);
  mesh.name = `${SPECIALTY_RIM_GLOW_NAME}.${id}`;
  mesh.position.set(0, spec.yOffset, 0);
  mesh.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
  mesh.renderOrder = 3;
  mesh.frustumCulled = true;
  // Purely visual rim halo: never intercept pointer/raycast queries for the collectible or socket.
  mesh.raycast = () => {};

  let disposed = false;

  return {
    spec,
    mesh,
    material,
    geometry,
    update(elapsed: number, harvested: boolean, reducedMotion = false) {
      if (disposed) return;
      const opacity = sampleSpecialtyRimOpacity(id, elapsed, harvested, reducedMotion);
      material.uniforms.uOpacity.value = opacity;
      mesh.visible = opacity > 0;
      if (mesh.visible) {
        const safeElapsed = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
        const breathe = reducedMotion ? 1 : 1 + 0.028 * Math.sin(safeElapsed * spec.pulseSpeed);
        mesh.scale.set(spec.scale[0] * breathe, spec.scale[1] * breathe, spec.scale[2] * breathe);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      material.dispose();
      sharedRimGeometryRefs = Math.max(0, sharedRimGeometryRefs - 1);
      if (sharedRimGeometryRefs === 0 && sharedRimGeometry) {
        sharedRimGeometry.dispose();
        sharedRimGeometry = null;
      }
    },
  };
}
