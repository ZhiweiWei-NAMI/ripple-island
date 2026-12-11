import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { ITEMS } from "../src/game/campaign-types.ts";
import { gather } from "../src/game/progression.ts";
import { savedJourney } from "../src/game/campaign-save.ts";

// Vite handles bare .ts / .json imports inside selectedWearables; register a
// lightweight ESM hook so Node 22 --experimental-transform-types can load the
// real 3D courier and CourierEquipment runtime modules directly in unit tests.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (err) {
      if (
        specifier.startsWith(".") &&
        !specifier.endsWith(".ts") &&
        !specifier.endsWith(".tsx") &&
        !specifier.endsWith(".json")
      ) {
        for (const ext of [".ts", ".tsx", ".js"]) {
          try {
            return nextResolve(specifier + ext, context);
          } catch {}
        }
      }
      throw err;
    }
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".json")) {
      return {
        format: "module",
        source: "export default " + readFileSync(fileURLToPath(url), "utf8") + ";\n",
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const { makeCourier } = await import("../src/actors/courier.ts");
const { CourierEquipment } = await import("../src/actors/wearables.ts");

function visibleHatMeshes(socket: THREE.Object3D): THREE.Mesh[] {
  return socket.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && c.visible);
}

function measureHeadAndFaceRestBounds(hero: ReturnType<typeof makeCourier>) {
  const pos = hero.skin.geometry.getAttribute("position");
  const skinIdx = hero.skin.geometry.getAttribute("skinIndex");
  const skinWt = hero.skin.geometry.getAttribute("skinWeight");
  const headBoneIdx = hero.skin.skeleton.bones.findIndex((b) => b.name === "moss.hero.head");
  assert.ok(headBoneIdx >= 0, "expected moss.hero.head bone on courier rig");

  const headBox = new THREE.Box3();
  const faceBox = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let hw = 0;
    for (let k = 0; k < 4; k++) {
      if (skinIdx.getComponent(i, k) === headBoneIdx) hw += skinWt.getComponent(i, k);
    }
    if (hw > 0.5) {
      v.fromBufferAttribute(pos, i);
      headBox.expandByPoint(v);
      if (v.z > 0.15 && v.y > 1.35 && v.y < 1.8) faceBox.expandByPoint(v);
    }
  }
  return { headBox, faceBox };
}

test("T-CHK-041 正例：背包内即时切换全部 4 顶纸帽，3D 主角头顶当帧同步且读档持久化", async () => {
  await readyPhysics();
  const g = new CampaignGame("low");
  const s = g.state;
  const j = s.journey!;

  assert.deepEqual(
    ITEMS.hat,
    ["苔跳怪伪装帽", "反戴大贝壳帽", "走音小钟帽", "枫叶茶杯帽"],
    "expected all 4 paper hats defined"
  );

  // Unlock and craft all 4 hats (one per island material).
  for (const island of ["morning-moss", "moon-shell", "purple-bell", "red-maple"] as const) {
    gather(j, island);
    gather(j, island);
  }
  for (let id = 0; id < 4; id++) {
    assert.equal(g.command("craft", id, "hat"), true, `craft hat ${id} should succeed`);
    assert.ok(j.owned.hat.includes(id), `owned.hat should include ${id}`);
  }

  // Open backpack (game paused) — 3D hero head socket must still update on the same frame.
  g.start();
  g.pause(true);
  assert.equal(s.paused, true);

  const hero = makeCourier();
  const gear = new CourierEquipment(hero);
  const hatSocket = hero.world.getObjectByName("moss.hero.gear.hat");
  assert.ok(hatSocket, "expected moss.hero.gear.hat socket on 3D hero");

  // Initially no hat worn.
  gear.update(j.equipment);
  assert.equal(visibleHatMeshes(hatSocket).length, 0);

  // Switch across all 4 hats while paused and verify immediate 3D switch + save/load roundtrip.
  const reloadedGame = new CampaignGame("low");
  for (const id of [0, 1, 2, 3, 1, 0]) {
    const ok = g.command("hat", id, "hat");
    assert.equal(ok, true, `equipping owned hat ${id} should succeed`);
    assert.equal(j.equipment.hat, id, `journey equipment.hat should immediately be ${id}`);

    // Mirrors MossActors.tsx useFrame(), which runs every frame even while paused.
    gear.update(j.equipment);
    gear.action(s);
    hero.world.updateMatrixWorld(true);

    const visible = visibleHatMeshes(hatSocket);
    assert.equal(visible.length, 1, `strictly 1 hat mesh should be visible for hat:${id}`);
    assert.equal(visible[0].name, `moss.hero.gear.hat.${id}`);
    assert.equal(hero.world.userData.equipment?.hat, id);

    // Save/load persistence check through diary() -> JSON roundtrip -> load().
    const snapshot = JSON.parse(JSON.stringify(g.diary()));
    assert.equal(savedJourney(snapshot.journey), true, `saved journey must validate for hat:${id}`);
    reloadedGame.load(snapshot);
    assert.equal(
      reloadedGame.state.journey?.equipment.hat,
      id,
      `reloaded save should preserve hat:${id}`
    );
  }

  // Unequip hat (-1) hides all head meshes immediately.
  assert.equal(g.command("hat", -1, "hat"), true);
  assert.equal(j.equipment.hat, -1);
  gear.update(j.equipment);
  assert.equal(visibleHatMeshes(hatSocket).length, 0);

  gear.dispose();
});

test("T-CHK-041 正例：4 顶纸帽相对 3D 主角头部包围盒尺寸比例自然、贴合头冠不悬空不陷头不挡脸", async () => {
  await readyPhysics();
  const g = new CampaignGame("low");
  const s = g.state;

  const hero = makeCourier();
  hero.world.updateMatrixWorld(true);
  const { headBox, faceBox } = measureHeadAndFaceRestBounds(hero);
  const headSize = new THREE.Vector3();
  headBox.getSize(headSize);
  const headCenter = new THREE.Vector3();
  headBox.getCenter(headCenter);

  const hatSocket = hero.world.getObjectByName("moss.hero.gear.hat")!;
  const invScale = 1 / hero.world.scale.x;
  const gear = new CourierEquipment(hero);

  for (let id = 0; id < 4; id++) {
    gear.update({ weapon: 0, armor: 0, hat: id, charm: -1 });
    gear.action(s); // Ensure hat:3 action() preserves calibrated base scale at rest.
    hero.world.updateMatrixWorld(true);

    const visible = visibleHatMeshes(hatSocket);
    assert.equal(visible.length, 1, `hat:${id} should have exactly 1 visible mesh`);
    const wb = new THREE.Box3().setFromObject(visible[0]);
    const rb = wb.clone();
    rb.min.multiplyScalar(invScale);
    rb.max.multiplyScalar(invScale);
    const rs = new THREE.Vector3();
    rb.getSize(rs);
    const rc = new THREE.Vector3();
    rb.getCenter(rc);

    const widthRatio = rs.x / headSize.x;
    const depthRatio = rs.z / headSize.z;
    const heightRatio = rs.y / headSize.y;

    assert.ok(
      widthRatio >= 0.88 && widthRatio <= 1.15,
      `hat:${id} widthRatio=${widthRatio.toFixed(3)} should naturally cover crown (0.88..1.15)`
    );
    assert.ok(
      depthRatio >= 0.6 && depthRatio <= 0.9,
      `hat:${id} depthRatio=${depthRatio.toFixed(3)} should be proportional to head depth (0.60..0.90)`
    );
    assert.ok(
      heightRatio >= 0.42 && heightRatio <= 0.8,
      `hat:${id} heightRatio=${heightRatio.toFixed(3)} should not look tiny or oversized (0.42..0.80)`
    );
    assert.ok(
      rb.min.y > faceBox.max.y + 0.04,
      `hat:${id} bottomY=${rb.min.y.toFixed(3)} must clear upper face (${faceBox.max.y.toFixed(3)}) without sinking`
    );
    assert.ok(
      rb.min.y < headBox.max.y - 0.05,
      `hat:${id} bottomY=${rb.min.y.toFixed(3)} must seat onto head crown (< ${headBox.max.y.toFixed(3)}) without floating`
    );
    assert.ok(
      rb.max.y > headBox.max.y + 0.18,
      `hat:${id} topY=${rb.max.y.toFixed(3)} must rise clearly above crown (${headBox.max.y.toFixed(3)})`
    );
    assert.ok(
      Math.abs(rc.x) < 0.08,
      `hat:${id} centerX=${rc.x.toFixed(3)} should stay centered over head`
    );
    assert.ok(
      Math.abs(rc.z - headCenter.z) < 0.15,
      `hat:${id} centerZ=${rc.z.toFixed(3)} should stay aligned with head centerZ=${headCenter.z.toFixed(3)}`
    );
  }

  // Verify hat:3 tea-sip animation modulates around its calibrated base scale rather than resetting to (1,1,1).
  gear.update({ weapon: 0, armor: 0, hat: 3, charm: -1 });
  s.hero.drinkTick = s.tick - 11; // Mid-sip peak
  gear.action(s);
  const cupHat = visibleHatMeshes(hatSocket)[0];
  assert.ok(cupHat.scale.x > 1.25, `hat:3 sip squash should widen calibrated X scale (got ${cupHat.scale.x.toFixed(3)})`);
  assert.ok(cupHat.scale.y < 1.0 && cupHat.scale.y > 0.7, `hat:3 sip squash should compress calibrated Y scale (got ${cupHat.scale.y.toFixed(3)})`);

  gear.dispose();
});

test("T-CHK-041 负例守卫：未解锁纸帽拒装、重复佩戴不消失不叠加、切换无双帽残留、非法 ID 不生成幽灵网格", async () => {
  await readyPhysics();
  const g = new CampaignGame("low");
  const s = g.state;
  const j = s.journey!;
  const hero = makeCourier();
  const gear = new CourierEquipment(hero);
  const hatSocket = hero.world.getObjectByName("moss.hero.gear.hat")!;

  // 1. Unowned hats cannot be equipped.
  for (let id = 0; id < 4; id++) {
    assert.equal(g.command("hat", id, "hat"), false, `unowned hat:${id} must be rejected`);
    assert.equal(j.equipment.hat, -1);
    gear.update(j.equipment);
    assert.equal(visibleHatMeshes(hatSocket).length, 0);
  }

  // 2. Out-of-range / non-integer hat IDs are rejected by command and never spawn meshes in 3D.
  for (const badId of [-2, 4, 99, 1.5, Number.NaN]) {
    assert.equal(g.command("hat", badId, "hat"), false, `invalid hat id ${badId} must be rejected`);
    assert.equal(gear.fittingHat(badId), undefined, `fittingHat(${badId}) must return undefined`);
    gear.update({ weapon: 0, armor: 0, hat: badId, charm: -1 });
    assert.equal(visibleHatMeshes(hatSocket).length, 0, `invalid hat id ${badId} must not show any hat`);
    assert.equal(
      hatSocket.children.some((c) => c.name === `moss.hero.gear.hat.${badId}`),
      false,
      `invalid hat id ${badId} must not instantiate a stray mesh`
    );
  }

  // 3. Repeatedly equipping the currently worn hat is idempotent (neither vanishes nor stacks).
  gather(j, "purple-bell");
  assert.equal(g.command("craft", 2, "hat"), true);
  assert.equal(g.command("hat", 2, "hat"), true);
  gear.update(j.equipment);
  const eventsBefore = s.events.length;
  const childrenBefore = hatSocket.children.length;

  for (let i = 0; i < 3; i++) {
    assert.equal(g.command("hat", 2, "hat"), true);
    gear.update(j.equipment);
  }
  assert.equal(s.events.length, eventsBefore, "re-equipping current hat should not emit duplicate equip-change events");
  assert.equal(hatSocket.children.length, childrenBefore, "re-equipping current hat must not duplicate child meshes");
  const visibleAfterRepeat = visibleHatMeshes(hatSocket);
  assert.equal(visibleAfterRepeat.length, 1);
  assert.equal(visibleAfterRepeat[0].name, "moss.hero.gear.hat.2");

  // 4. Previewing another hat in HatMirror and switching hats never leaves two hats visible simultaneously.
  gather(j, "moon-shell");
  assert.equal(g.command("craft", 1, "hat"), true);
  const previewMesh = gear.fittingHat(1);
  assert.ok(previewMesh);
  assert.equal(previewMesh.visible, false, "previewing hat:1 must not turn it visible on the live field hero");
  assert.equal(visibleHatMeshes(hatSocket).length, 1);

  assert.equal(g.command("hat", 1, "hat"), true);
  gear.update(j.equipment);
  const visibleAfterSwitch = visibleHatMeshes(hatSocket);
  assert.equal(visibleAfterSwitch.length, 1);
  assert.equal(visibleAfterSwitch[0].name, "moss.hero.gear.hat.1");
  const hiddenOld = hatSocket.children.find((c) => c.name === "moss.hero.gear.hat.2");
  assert.equal(hiddenOld?.visible, false, "previous hat:2 must be hidden after switching to hat:1");

  gear.dispose();
});
