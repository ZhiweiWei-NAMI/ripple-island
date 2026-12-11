import * as T from "three";
import { bellMouth } from "../islands/world-data/bell-threshold.ts";
import { NORMALIZED } from "../islands/world-data/normalized.ts";

export type DoorwayIslandId =
  | "morning-moss"
  | "moon-shell"
  | "purple-bell"
  | "red-maple"
  | "wind-lantern";

export interface DoorwayOccluderBox {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface IslandDoorwaySpec {
  readonly id: string;
  readonly island: DoorwayIslandId;
  readonly label: string;
  readonly x: number;
  readonly z: number;
  readonly triggerRadius: number;
  readonly occluders: readonly DoorwayOccluderBox[];
}

export interface Vec3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface DoorwayClipResolution {
  readonly clipped: boolean;
  readonly doorwayId: string | null;
  readonly occluderId: string | null;
  readonly hitDistance: number | null;
  readonly defaultDistance: number;
  readonly safeDistance: number;
  readonly targetRatio: number;
  readonly requiredClearance: number;
  readonly position: { x: number; y: number; z: number };
}

export interface DoorwayClipGuardState {
  currentRatio: number;
  activeDoorwayId: string | null;
  lastEpoch: number;
}

export const DOORWAY_CAMERA_SAFETY_MARGIN = 0.35;
export const DOORWAY_CAMERA_MIN_DISTANCE = 2.6;
export const DOORWAY_CAMERA_RECOVER_SPEED = 5.5;
export const DOORWAY_CAMERA_MIN_NEAR = 0.05;

function landmark(island: DoorwayIslandId, id: string): { x: number; z: number } {
  const hit = NORMALIZED[island].landmarks.find((item) => item.id === id);
  if (!hit) throw new Error(`Missing doorway landmark ${island}:${id}`);
  return hit.at;
}

function room(island: DoorwayIslandId, id: string): { x: number; z: number } {
  const hit = NORMALIZED[island].rooms.find((item) => item.id === id);
  if (!hit) throw new Error(`Missing doorway room ${island}:${id}`);
  return hit.at;
}

function midpoint(a: { x: number; z: number }, b: { x: number; z: number }) {
  return { x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5 };
}

function buildLintels(
  prefix: string,
  cx: number,
  cz: number,
  opts: {
    halfWidth?: number;
    lintelMinY?: number;
    lintelMaxY?: number;
    zNear?: number;
    zFar?: number;
    sideWall?: boolean;
  } = {},
): DoorwayOccluderBox[] {
  const halfWidth = opts.halfWidth ?? 3.2;
  const lintelMinY = opts.lintelMinY ?? 2.1;
  const lintelMaxY = opts.lintelMaxY ?? 10.5;
  const zNear = opts.zNear ?? 2.8;
  const zFar = opts.zFar ?? 7.4;
  const boxes: DoorwayOccluderBox[] = [
    {
      id: `${prefix}:lintel`,
      minX: cx - halfWidth,
      maxX: cx + halfWidth,
      minY: lintelMinY,
      maxY: lintelMaxY,
      minZ: cz + zNear,
      maxZ: cz + zFar,
    },
  ];
  if (opts.sideWall) {
    boxes.push({
      id: `${prefix}:brow`,
      minX: cx - (halfWidth + 0.8),
      maxX: cx + (halfWidth + 0.8),
      minY: lintelMinY + 1.4,
      maxY: lintelMaxY + 1.5,
      minZ: cz + zNear + 1.2,
      maxZ: cz + zFar + 1.6,
    });
  }
  return boxes;
}

const mossWaterfall = midpoint(
  landmark("morning-moss", "waterfall-front"),
  room("morning-moss", "cove"),
);
const mossArena = landmark("morning-moss", "arena-threshold");

const moonEcho = midpoint(
  room("moon-shell", "echo-cave"),
  landmark("moon-shell", "folded-back-stairs"),
);
const moonArch = landmark("moon-shell", "shell-arch");
const moonArena = landmark("moon-shell", "arena-mouth");

const bellSecret = midpoint(
  landmark("purple-bell", "secret-wall"),
  room("purple-bell", "secret"),
);
const bellArena = landmark("purple-bell", "arena-mouth");

const mapleVine = midpoint(
  landmark("red-maple", "vine"),
  room("red-maple", "secret"),
);
const mapleArena = landmark("red-maple", "arena-mouth");

const windSecretRoute = NORMALIZED["wind-lantern"].routes.find(
  (route) => route.id === "headwind--secret",
);
const windSecretMouth = windSecretRoute?.points[1] ?? room("wind-lantern", "secret");
const windArena = landmark("wind-lantern", "arena-mouth");

export const FIVE_ISLAND_DOORWAYS: readonly IslandDoorwaySpec[] = [
  {
    id: "morning-moss:waterfall-cove",
    island: "morning-moss",
    label: "晨苔岛·瀑布密室洞口",
    x: mossWaterfall.x,
    z: mossWaterfall.z,
    triggerRadius: 3.4,
    occluders: buildLintels("morning-moss:waterfall-cove", mossWaterfall.x, mossWaterfall.z, {
      halfWidth: 3.2,
      lintelMinY: 2.0,
      zNear: 2.85,
      zFar: 7.2,
      sideWall: true,
    }),
  },
  {
    id: "morning-moss:arena-threshold",
    island: "morning-moss",
    label: "晨苔岛·苔冠斗场门洞",
    x: mossArena.x,
    z: mossArena.z,
    triggerRadius: 3.2,
    occluders: buildLintels("morning-moss:arena-threshold", mossArena.x, mossArena.z, {
      halfWidth: 3.0,
      lintelMinY: 2.2,
      zNear: 3.0,
      zFar: 7.4,
    }),
  },
  {
    id: "moon-shell:echo-cave",
    island: "moon-shell",
    label: "月贝岛·回音贝洞口",
    x: moonEcho.x,
    z: moonEcho.z,
    triggerRadius: 3.8,
    occluders: buildLintels("moon-shell:echo-cave", moonEcho.x, moonEcho.z, {
      halfWidth: 3.6,
      lintelMinY: 1.9,
      zNear: 2.85,
      zFar: 7.6,
      sideWall: true,
    }),
  },
  {
    id: "moon-shell:shell-arch",
    island: "moon-shell",
    label: "月贝岛·巨贝拱廊洞口",
    x: moonArch.x,
    z: moonArch.z,
    triggerRadius: 3.4,
    occluders: buildLintels("moon-shell:shell-arch", moonArch.x, moonArch.z, {
      halfWidth: 3.3,
      lintelMinY: 2.0,
      zNear: 2.9,
      zFar: 7.2,
    }),
  },
  {
    id: "moon-shell:arena-mouth",
    island: "moon-shell",
    label: "月贝岛·拍浪浅滩门洞",
    x: moonArena.x,
    z: moonArena.z,
    triggerRadius: 3.2,
    occluders: buildLintels("moon-shell:arena-mouth", moonArena.x, moonArena.z, {
      halfWidth: 3.0,
      lintelMinY: 2.2,
      zNear: 3.0,
      zFar: 7.4,
    }),
  },
  {
    id: "purple-bell:dungeon-entrance",
    island: "purple-bell",
    label: "紫钟岛·紫钟地牢入口",
    x: bellMouth.x,
    z: bellMouth.z,
    triggerRadius: 3.8,
    occluders: buildLintels("purple-bell:dungeon-entrance", bellMouth.x, bellMouth.z, {
      halfWidth: 3.6,
      lintelMinY: 1.85,
      zNear: 2.85,
      zFar: 7.8,
      sideWall: true,
    }),
  },
  {
    id: "purple-bell:secret-wall",
    island: "purple-bell",
    label: "紫钟岛·折纸假墙密室洞口",
    x: bellSecret.x,
    z: bellSecret.z,
    triggerRadius: 3.4,
    occluders: buildLintels("purple-bell:secret-wall", bellSecret.x, bellSecret.z, {
      halfWidth: 3.1,
      lintelMinY: 2.0,
      zNear: 2.9,
      zFar: 7.3,
    }),
  },
  {
    id: "purple-bell:arena-mouth",
    island: "purple-bell",
    label: "紫钟岛·大音钟殿入口",
    x: bellArena.x,
    z: bellArena.z,
    triggerRadius: 3.2,
    occluders: buildLintels("purple-bell:arena-mouth", bellArena.x, bellArena.z, {
      halfWidth: 3.0,
      lintelMinY: 2.1,
      zNear: 2.9,
      zFar: 7.4,
    }),
  },
  {
    id: "red-maple:vine-secret",
    island: "red-maple",
    label: "赤枫岛·纸藤背后密室洞口",
    x: mapleVine.x,
    z: mapleVine.z,
    triggerRadius: 3.6,
    occluders: buildLintels("red-maple:vine-secret", mapleVine.x, mapleVine.z, {
      halfWidth: 3.3,
      lintelMinY: 2.0,
      zNear: 2.85,
      zFar: 7.3,
      sideWall: true,
    }),
  },
  {
    id: "red-maple:arena-mouth",
    island: "red-maple",
    label: "赤枫岛·红叶擂台门洞",
    x: mapleArena.x,
    z: mapleArena.z,
    triggerRadius: 3.2,
    occluders: buildLintels("red-maple:arena-mouth", mapleArena.x, mapleArena.z, {
      halfWidth: 3.0,
      lintelMinY: 2.2,
      zNear: 3.0,
      zFar: 7.4,
    }),
  },
  {
    id: "wind-lantern:stair-secret",
    island: "wind-lantern",
    label: "风灯岛·千灯梯密室洞口",
    x: windSecretMouth.x,
    z: windSecretMouth.z,
    triggerRadius: 3.4,
    occluders: buildLintels("wind-lantern:stair-secret", windSecretMouth.x, windSecretMouth.z, {
      halfWidth: 3.2,
      lintelMinY: 2.0,
      zNear: 2.85,
      zFar: 7.2,
      sideWall: true,
    }),
  },
  {
    id: "wind-lantern:arena-mouth",
    island: "wind-lantern",
    label: "风灯岛·巡海灯台门洞",
    x: windArena.x,
    z: windArena.z,
    triggerRadius: 3.2,
    occluders: buildLintels("wind-lantern:arena-mouth", windArena.x, windArena.z, {
      halfWidth: 3.0,
      lintelMinY: 2.2,
      zNear: 3.0,
      zFar: 7.4,
    }),
  },
];

/**
 * Slab-method ray vs AABB intersection along ray `origin + dir * t` (`dir` unit length).
 * Returns the nearest entry distance `t >= 0` within `[0, maxDistance]`, or `null` on miss.
 */
export function rayIntersectAABB(
  origin: Vec3Like,
  dir: Vec3Like,
  box: DoorwayOccluderBox,
  maxDistance: number,
): number | null {
  let tMin = 0;
  let tMax = maxDistance;
  const axes: readonly [number, number, number, number][] = [
    [origin.x, dir.x, box.minX, box.maxX],
    [origin.y, dir.y, box.minY, box.maxY],
    [origin.z, dir.z, box.minZ, box.maxZ],
  ];
  for (const [o, d, bMin, bMax] of axes) {
    if (Math.abs(d) < 1e-8) {
      if (o < bMin || o > bMax) return null;
      continue;
    }
    let t1 = (bMin - o) / d;
    let t2 = (bMax - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }
  return tMin >= 0 && tMin <= maxDistance ? tMin : null;
}

export function resolveDoorwayCameraClip(params: {
  focus: Vec3Like;
  desiredCamera: Vec3Like;
  near: number;
  island?: string | null;
  doorways?: readonly IslandDoorwaySpec[];
  safetyMargin?: number;
  minDistance?: number;
}): DoorwayClipResolution {
  const {
    focus,
    desiredCamera,
    near,
    island = null,
    doorways = FIVE_ISLAND_DOORWAYS,
    safetyMargin = DOORWAY_CAMERA_SAFETY_MARGIN,
    minDistance = DOORWAY_CAMERA_MIN_DISTANCE,
  } = params;

  const dx = desiredCamera.x - focus.x;
  const dy = desiredCamera.y - focus.y;
  const dz = desiredCamera.z - focus.z;
  const defaultDistance = Math.hypot(dx, dy, dz);
  const requiredClearance = Math.max(DOORWAY_CAMERA_MIN_NEAR, near) + Math.max(0, safetyMargin);

  if (defaultDistance < 1e-6) {
    return {
      clipped: false,
      doorwayId: null,
      occluderId: null,
      hitDistance: null,
      defaultDistance,
      safeDistance: defaultDistance,
      targetRatio: 1,
      requiredClearance,
      position: { x: desiredCamera.x, y: desiredCamera.y, z: desiredCamera.z },
    };
  }

  const dir = {
    x: dx / defaultDistance,
    y: dy / defaultDistance,
    z: dz / defaultDistance,
  };

  let closestHit: number | null = null;
  let hitDoorwayId: string | null = null;
  let hitOccluderId: string | null = null;

  for (const doorway of doorways) {
    if (island && doorway.island !== island) continue;
    const distXZ = Math.hypot(focus.x - doorway.x, focus.z - doorway.z);
    if (distXZ > doorway.triggerRadius) continue;

    for (const box of doorway.occluders) {
      const hitT = rayIntersectAABB(focus, dir, box, defaultDistance);
      if (hitT !== null && (closestHit === null || hitT < closestHit)) {
        closestHit = hitT;
        hitDoorwayId = doorway.id;
        hitOccluderId = box.id;
      }
    }
  }

  if (closestHit === null) {
    return {
      clipped: false,
      doorwayId: null,
      occluderId: null,
      hitDistance: null,
      defaultDistance,
      safeDistance: defaultDistance,
      targetRatio: 1,
      requiredClearance,
      position: { x: desiredCamera.x, y: desiredCamera.y, z: desiredCamera.z },
    };
  }

  const floorDist = Math.min(defaultDistance, Math.max(0, minDistance));
  const safeDistance = Math.max(
    floorDist,
    Math.min(defaultDistance, closestHit - requiredClearance),
  );
  const targetRatio = safeDistance / defaultDistance;

  return {
    clipped: true,
    doorwayId: hitDoorwayId,
    occluderId: hitOccluderId,
    hitDistance: closestHit,
    defaultDistance,
    safeDistance,
    targetRatio,
    requiredClearance,
    position: {
      x: focus.x + dir.x * safeDistance,
      y: focus.y + dir.y * safeDistance,
      z: focus.z + dir.z * safeDistance,
    },
  };
}

export function createDoorwayClipGuard(): DoorwayClipGuardState {
  return {
    currentRatio: 1,
    activeDoorwayId: null,
    lastEpoch: -1,
  };
}

export function stepDoorwayClipGuard(
  guard: DoorwayClipGuardState,
  params: {
    focus: Vec3Like;
    desiredCamera: Vec3Like;
    near: number;
    dt: number;
    island?: string | null;
    epoch?: number;
    bypass?: boolean;
    doorways?: readonly IslandDoorwaySpec[];
  },
): DoorwayClipResolution & { appliedRatio: number } {
  const { dt, epoch, bypass = false } = params;

  if (typeof epoch === "number" && guard.lastEpoch !== -1 && guard.lastEpoch !== epoch) {
    guard.currentRatio = 1;
    guard.activeDoorwayId = null;
  }
  if (typeof epoch === "number") {
    guard.lastEpoch = epoch;
  }

  const clampedDt = Math.min(0.15, Math.max(0, dt));
  const recoverAlpha = 1 - Math.exp(-clampedDt * DOORWAY_CAMERA_RECOVER_SPEED);

  if (bypass) {
    guard.currentRatio += (1 - guard.currentRatio) * recoverAlpha;
    if (1 - guard.currentRatio < 1e-4) guard.currentRatio = 1;
    guard.activeDoorwayId = null;
    const dx = params.desiredCamera.x - params.focus.x;
    const dy = params.desiredCamera.y - params.focus.y;
    const dz = params.desiredCamera.z - params.focus.z;
    const defaultDistance = Math.hypot(dx, dy, dz);
    return {
      clipped: false,
      doorwayId: null,
      occluderId: null,
      hitDistance: null,
      defaultDistance,
      safeDistance: defaultDistance * guard.currentRatio,
      targetRatio: 1,
      requiredClearance: Math.max(DOORWAY_CAMERA_MIN_NEAR, params.near) + DOORWAY_CAMERA_SAFETY_MARGIN,
      position: {
        x: params.focus.x + dx * guard.currentRatio,
        y: params.focus.y + dy * guard.currentRatio,
        z: params.focus.z + dz * guard.currentRatio,
      },
      appliedRatio: guard.currentRatio,
    };
  }

  const resolved = resolveDoorwayCameraClip(params);
  if (resolved.clipped) {
    // Pull in immediately so the camera near plane never penetrates the doorway geometry for even 1 frame.
    if (resolved.targetRatio <= guard.currentRatio) {
      guard.currentRatio = resolved.targetRatio;
    } else {
      guard.currentRatio += (resolved.targetRatio - guard.currentRatio) * recoverAlpha;
    }
    guard.activeDoorwayId = resolved.doorwayId;
  } else {
    guard.currentRatio += (1 - guard.currentRatio) * recoverAlpha;
    if (1 - guard.currentRatio < 1e-4) guard.currentRatio = 1;
    guard.activeDoorwayId = null;
  }

  const dx = params.desiredCamera.x - params.focus.x;
  const dy = params.desiredCamera.y - params.focus.y;
  const dz = params.desiredCamera.z - params.focus.z;
  return {
    ...resolved,
    appliedRatio: guard.currentRatio,
    position: {
      x: params.focus.x + dx * guard.currentRatio,
      y: params.focus.y + dy * guard.currentRatio,
      z: params.focus.z + dz * guard.currentRatio,
    },
  };
}

export function applyDoorwayClipGuard(
  guard: DoorwayClipGuardState,
  cam: T.OrthographicCamera | T.PerspectiveCamera,
  focus: T.Vector3,
  state: {
    epoch?: number;
    mode?: string;
    journey?: { region?: string; island?: string } | null;
  },
  dt: number,
  options: { bypass?: boolean } = {},
) {
  const res = stepDoorwayClipGuard(guard, {
    focus,
    desiredCamera: cam.position,
    near: cam.near,
    dt,
    island: state.journey?.region === "sea" ? null : (state.journey?.island ?? null),
    epoch: state.epoch,
    bypass: options.bypass ?? (state.journey?.region === "sea" || state.mode === "arena"),
  });
  cam.position.set(res.position.x, res.position.y, res.position.z);
  cam.userData.doorwayClipRatio = res.appliedRatio;
  cam.userData.doorwayClipId = res.doorwayId;
  return res;
}
