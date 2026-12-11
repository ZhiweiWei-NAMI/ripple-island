import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { NORMALIZED } from "../src/islands/world-data/normalized.ts";
import { bellMouth } from "../src/islands/world-data/bell-threshold.ts";
import {
  DOORWAY_CAMERA_MIN_DISTANCE,
  DOORWAY_CAMERA_SAFETY_MARGIN,
  FIVE_ISLAND_DOORWAYS,
  applyDoorwayClipGuard,
  createDoorwayClipGuard,
  rayIntersectAABB,
  resolveDoorwayCameraClip,
  stepDoorwayClipGuard,
  type DoorwayIslandId,
  type IslandDoorwaySpec,
} from "../src/scene/doorwayClipGuard.ts";

const DEFAULT_OFFSET = { x: 0, y: 8.2, z: 11.15 } as const;
const DEFAULT_DIST = Math.hypot(DEFAULT_OFFSET.x, DEFAULT_OFFSET.y, DEFAULT_OFFSET.z);
const DEFAULT_NEAR = 0.1;

function desiredFromFocus(focus: { x: number; y: number; z: number }) {
  return {
    x: focus.x + DEFAULT_OFFSET.x,
    y: focus.y + DEFAULT_OFFSET.y,
    z: focus.z + DEFAULT_OFFSET.z,
  };
}

test("T-EDG-001: all five islands have indoor/outdoor doorways registered, including purple-bell dungeon entrance and moon-shell echo cave", () => {
  const islands: DoorwayIslandId[] = [
    "morning-moss",
    "moon-shell",
    "purple-bell",
    "red-maple",
    "wind-lantern",
  ];
  for (const island of islands) {
    const matches = FIVE_ISLAND_DOORWAYS.filter((d) => d.island === island);
    assert.ok(matches.length >= 2, `island ${island} should register at least 2 doorways`);
  }

  const bellDoor = FIVE_ISLAND_DOORWAYS.find((d) => d.id === "purple-bell:dungeon-entrance");
  assert.ok(bellDoor, "purple-bell dungeon entrance doorway must exist");
  assert.ok(
    Math.hypot(bellDoor.x - bellMouth.x, bellDoor.z - bellMouth.z) < 0.01,
    "purple-bell dungeon entrance should align with authoritative bellMouth",
  );

  const echoCaveDoor = FIVE_ISLAND_DOORWAYS.find((d) => d.id === "moon-shell:echo-cave");
  assert.ok(echoCaveDoor, "moon-shell echo cave doorway must exist");
});

test("T-EDG-001: passing through every five-island doorway pulls camera in front of occluder with near + safetyMargin clearance", () => {
  for (const doorway of FIVE_ISLAND_DOORWAYS) {
    const focus = { x: doorway.x, y: 0.46, z: doorway.z };
    const desired = desiredFromFocus(focus);
    const res = resolveDoorwayCameraClip({
      focus,
      desiredCamera: desired,
      near: DEFAULT_NEAR,
      island: doorway.island,
    });

    assert.equal(res.clipped, true, `doorway ${doorway.id} should detect sightline occlusion`);
    assert.equal(res.doorwayId, doorway.id);
    assert.ok(res.hitDistance !== null && res.hitDistance < DEFAULT_DIST);

    const expectedClearance = DEFAULT_NEAR + DOORWAY_CAMERA_SAFETY_MARGIN;
    assert.ok(
      res.hitDistance! - res.safeDistance >= expectedClearance - 1e-6,
      `${doorway.id} must keep at least near + safetyMargin (${expectedClearance}) in front of occluder`,
    );
    assert.ok(
      res.safeDistance >= DOORWAY_CAMERA_MIN_DISTANCE,
      `${doorway.id} safeDistance must respect minimum floor`,
    );

    // Verify camera position itself is strictly outside every occluder AABB (never inside wall/backfaces)
    for (const box of doorway.occluders) {
      const insideBox =
        res.position.x >= box.minX &&
        res.position.x <= box.maxX &&
        res.position.y >= box.minY &&
        res.position.y <= box.maxY &&
        res.position.z >= box.minZ &&
        res.position.z <= box.maxZ;
      assert.equal(insideBox, false, `${doorway.id} camera must not sit inside ${box.id}`);
    }
  }
});

test("T-EDG-001: camera pulls in immediately on doorway entry and smoothly recovers to default distance upon exit", () => {
  const bellDoor = FIVE_ISLAND_DOORWAYS.find((d) => d.id === "purple-bell:dungeon-entrance")!;
  const guard = createDoorwayClipGuard();

  // Frame 1: hero steps right into purple-bell dungeon mouth -> immediate pull-in with zero lag frame
  const inFocus = { x: bellDoor.x, y: 0.46, z: bellDoor.z };
  const clippedFrame = stepDoorwayClipGuard(guard, {
    focus: inFocus,
    desiredCamera: desiredFromFocus(inFocus),
    near: DEFAULT_NEAR,
    dt: 1 / 60,
    island: "purple-bell",
    epoch: 1,
  });
  assert.equal(clippedFrame.clipped, true);
  assert.ok(clippedFrame.appliedRatio < 0.7, "should pull camera in immediately on doorway entry");
  assert.equal(clippedFrame.appliedRatio, clippedFrame.targetRatio);

  // Subsequent frames: hero exits to open stairs plaza -> smooth monotonic recovery without single-frame jump
  const openPos = NORMALIZED["purple-bell"].rooms.find((r) => r.id === "stairs")!.at;
  const openFocus = { x: openPos.x, y: 0.46, z: openPos.z };
  const ratios: number[] = [clippedFrame.appliedRatio];
  for (let i = 0; i < 60; i++) {
    const step = stepDoorwayClipGuard(guard, {
      focus: openFocus,
      desiredCamera: desiredFromFocus(openFocus),
      near: DEFAULT_NEAR,
      dt: 1 / 60,
      island: "purple-bell",
      epoch: 1,
    });
    assert.equal(step.clipped, false);
    ratios.push(step.appliedRatio);
  }

  for (let i = 1; i < ratios.length; i++) {
    assert.ok(ratios[i] >= ratios[i - 1], "recovery must be monotonically non-decreasing");
    const delta = ratios[i] - ratios[i - 1];
    assert.ok(delta < 0.12, `recovery step ${i} jumped too abruptly: ${delta}`);
  }
  assert.ok(ratios[1] < 0.9, "first exit frame should not instantaneously snap to 1.0");
  assert.ok(ratios[ratios.length - 1] > 0.99, "camera should smoothly converge back to default distance within ~1s");
});

test("T-EDG-001 (negative): open unobstructed areas on all five islands never trigger false pull-in", () => {
  const openSamples: readonly { island: DoorwayIslandId; roomId: string }[] = [
    { island: "morning-moss", roomId: "dock" },
    { island: "moon-shell", roomId: "market" },
    { island: "purple-bell", roomId: "stairs" },
    { island: "red-maple", roomId: "bridge" },
    { island: "wind-lantern", roomId: "village" },
  ];

  for (const sample of openSamples) {
    const at = NORMALIZED[sample.island].rooms.find((r) => r.id === sample.roomId)!.at;
    const focus = { x: at.x, y: 0.46, z: at.z };
    const desired = desiredFromFocus(focus);
    const res = resolveDoorwayCameraClip({
      focus,
      desiredCamera: desired,
      near: DEFAULT_NEAR,
      island: sample.island,
    });
    assert.equal(res.clipped, false, `${sample.island}:${sample.roomId} must not false-trigger clip guard`);
    assert.equal(res.targetRatio, 1);
    assert.deepEqual(res.position, desired);
  }
});

test("T-EDG-001 (negative): extreme wall-hug clamps camera distance at safe floor and never overlaps hero head", () => {
  const focus = { x: 10, y: 0.46, z: -20 };
  const desired = desiredFromFocus(focus);
  // Place a rock wall right behind the hero (only ~1.0m along the sightline)
  const hugDoorway: IslandDoorwaySpec = {
    id: "test:wall-hug",
    island: "purple-bell",
    label: "极限贴墙测试",
    x: focus.x,
    z: focus.z,
    triggerRadius: 3.0,
    occluders: [
      {
        id: "test:wall-hug:rock",
        minX: focus.x - 2,
        maxX: focus.x + 2,
        minY: 0.5,
        maxY: 6.0,
        minZ: focus.z + 0.6,
        maxZ: focus.z + 4.0,
      },
    ],
  };

  const res = resolveDoorwayCameraClip({
    focus,
    desiredCamera: desired,
    near: DEFAULT_NEAR,
    island: "purple-bell",
    doorways: [hugDoorway],
  });

  assert.equal(res.clipped, true);
  assert.ok(res.hitDistance !== null && res.hitDistance < DOORWAY_CAMERA_MIN_DISTANCE);
  assert.equal(
    res.safeDistance,
    DOORWAY_CAMERA_MIN_DISTANCE,
    "extreme wall-hug must clamp to DOORWAY_CAMERA_MIN_DISTANCE",
  );

  // Hero head sits roughly at (focus.x, focus.y + 1.1, focus.z); verify camera stays clear of hero head
  const heroHead = { x: focus.x, y: focus.y + 1.1, z: focus.z };
  const distToHead = Math.hypot(
    res.position.x - heroHead.x,
    res.position.y - heroHead.y,
    res.position.z - heroHead.z,
  );
  assert.ok(distToHead >= 1.8, `camera must stay well clear of hero head, got ${distToHead}`);
});

test("T-EDG-001: applyDoorwayClipGuard mutates Three.js OrthographicCamera cleanly and records userData", () => {
  const cam = new T.OrthographicCamera(-6, 6, 4, -4, DEFAULT_NEAR, 110);
  const bellDoor = FIVE_ISLAND_DOORWAYS.find((d) => d.id === "purple-bell:dungeon-entrance")!;
  const focus = new T.Vector3(bellDoor.x, 0.46, bellDoor.z);
  cam.position.set(focus.x + DEFAULT_OFFSET.x, focus.y + DEFAULT_OFFSET.y, focus.z + DEFAULT_OFFSET.z);

  const guard = createDoorwayClipGuard();
  const res = applyDoorwayClipGuard(
    guard,
    cam,
    focus,
    { epoch: 1, mode: "field", journey: { region: "island", island: "purple-bell" } },
    1 / 60,
  );

  assert.equal(res.clipped, true);
  assert.equal(cam.userData.doorwayClipId, "purple-bell:dungeon-entrance");
  assert.ok(typeof cam.userData.doorwayClipRatio === "number" && cam.userData.doorwayClipRatio < 1);
  assert.ok(cam.position.distanceTo(focus) < DEFAULT_DIST);

  // Ray helper sanity check: ray pointing away from box returns null
  const miss = rayIntersectAABB(
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: -1 },
    { id: "behind", minX: -1, maxX: 1, minY: -1, maxY: 1, minZ: 2, maxZ: 4 },
    10,
  );
  assert.equal(miss, null);
});
