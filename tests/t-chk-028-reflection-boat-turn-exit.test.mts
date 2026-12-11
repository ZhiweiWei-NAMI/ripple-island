import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { freshJourney, type Journey } from "../src/game/campaign-types.ts";
import type { GameState } from "../src/game/contract.ts";
import { ISLAND_IDS } from "../src/islands/contract.ts";
import { ARCHIPELAGO, OCEAN_Y } from "../src/islands/world.ts";
import {
  boatReflectionYaw,
  createLiveWash,
  inWetMesh,
  isOverSeaWater,
  washUniforms,
  wetReceivers,
} from "../src/scene/liveWash.ts";
import { createLocalWaterSprites } from "../src/scene/localWaterSprites.ts";

function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function makeWaterMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({ uniforms: washUniforms() });
}

function makeWetPoolGeometry(cx: number, cz: number, halfSize: number, y = 0.026): T.BufferGeometry {
  const g = new T.BufferGeometry();
  const x0 = cx - halfSize, x1 = cx + halfSize, z0 = cz - halfSize, z1 = cz + halfSize;
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0],
      3,
    ),
  );
  g.computeBoundingBox();
  return g;
}

function makeRigScene(heroPos: { x: number; y: number; z: number }, boatPos: { x: number; y: number; z: number; yaw: number }) {
  const scene = new T.Scene();
  const cast = new T.Group();
  cast.name = "moss.articulated-cast";
  const hero = new T.Group();
  hero.name = "moss.hero";
  hero.position.set(heroPos.x, heroPos.y, heroPos.z);
  const hips = new T.Group();
  hips.name = "moss.hero.hips";
  hips.position.set(0, 0.45, 0);
  const hat = new T.Group();
  hat.name = "moss.hero.gear.hat";
  hat.position.set(0, 1.05, 0);
  hero.add(hips, hat);
  cast.add(hero);

  const boat = new T.Group();
  boat.name = "one-helmed-skiff";
  boat.position.set(boatPos.x, boatPos.y, boatPos.z);
  boat.rotation.set(0, boatPos.yaw, 0);

  scene.add(cast, boat);
  scene.updateMatrixWorld(true);

  const cam = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
  cam.position.set(heroPos.x, heroPos.y + 12, heroPos.z + 10);
  cam.lookAt(heroPos.x, heroPos.y, heroPos.z);
  cam.updateMatrixWorld(true);

  const ocean = new T.Mesh(new T.PlaneGeometry(240, 240, 12, 12));
  ocean.position.set(0, OCEAN_Y, 0);
  ocean.rotation.x = -Math.PI / 2;

  return { scene, cast, hero, boat, cam, ocean };
}

function makeState(journey: Journey, hero: { x: number; y: number; z: number; yaw: number }, epoch = 1): GameState {
  return {
    epoch,
    tick: 100,
    elapsed: 1.6,
    mode: "field",
    hero: {
      id: "hero",
      x: hero.x,
      y: hero.y,
      z: hero.z,
      yaw: hero.yaw,
      speed: 0,
      hp: 100,
      maxHp: 100,
      stamina: 100,
      maxStamina: 100,
      locomotion: journey.travel === "boat" ? "helm" : "idle",
    },
    events: [],
    journey,
  } as unknown as GameState;
}

test("T-CHK-028 正例：船只左转、右转、180°掉头与跨越 ±π 回绕时，水面倒影偏航角同帧严格同步旋转", () => {
  const seaPos = { x: -15, y: OCEAN_Y + 0.31, z: 16 };
  const { scene, boat, cam, ocean } = makeRigScene(seaPos, { ...seaPos, yaw: 0 });
  const sea = makeWaterMaterial();
  const wet = makeWaterMaterial();
  const wash = createLiveWash(true);
  const local = createLocalWaterSprites(true);
  const emptyPools = wetReceivers([]);

  const j = freshJourney();
  j.region = "sea";
  j.travel = "boat";
  j.boat = { x: seaPos.x, z: seaPos.z, yaw: 0, speed: 2.4 };

  const yawSequence = [
    0,
    0.65,
    -0.82,
    Math.PI,
    Math.PI - 0.04,
    -Math.PI + 0.04,
    -Math.PI / 2,
    Math.PI / 2,
    2.73,
    -2.73,
  ];

  for (const yaw of yawSequence) {
    // 仅更新船体局部旋转角，不提前手动调用 scene.updateMatrixWorld，验证 liveWash 同帧同步
    boat.rotation.set(0, yaw, 0.012);
    j.boat.yaw = yaw;
    const st = makeState(j, { ...seaPos, yaw }, 1);

    wash.update(scene, cam, st, sea, wet, emptyPools);
    local.update(sea, wet, [], ocean, st.elapsed);

    const reflectedYaw = boatReflectionYaw(sea);
    assert.notEqual(reflectedYaw, null, `yaw=${yaw} 时海面应存在船体倒影`);
    assert.ok(
      angleDiff(reflectedYaw!, yaw) < 1e-6,
      `船只倒影偏航角应同帧严格同步：expected=${yaw}, got=${reflectedYaw}`,
    );

    // 验证低画质精灵批次同样可见、不透明且船体纵轴随偏航角同步旋转
    assert.equal(local.mesh.visible, true);
    assert.equal((local.mesh.material as T.ShaderMaterial).opacity, 1);
    assert.ok(local.mesh.geometry.drawRange.count >= 6);

    const posAttr = local.mesh.geometry.getAttribute("position") as T.BufferAttribute;
    // 船体是 sea.uniforms 中最后一个槽位（索引 1），对应低画质精灵最后 6 个顶点（QUAD: 0,1,2,0,2,3）
    const base = local.mesh.geometry.drawRange.count - 6;
    const x0 = posAttr.getX(base), z0 = posAttr.getZ(base); // du=0, dv=0 (stern-left)
    const x3 = posAttr.getX(base + 5), z3 = posAttr.getZ(base + 5); // du=0, dv=1 (bow-left)
    const spriteYaw = Math.atan2(x3 - x0, z3 - z0);
    assert.ok(
      angleDiff(spriteYaw, yaw) < 1e-5,
      `低画质船只倒影精灵朝向应同帧同步：expected=${yaw}, got=${spriteYaw}`,
    );
  }
  local.dispose();
});

test("T-CHK-028 正例：下船登上码头/干地与离开浅滩边缘当帧即刻消影归零，绝不拖留模糊残影", () => {
  const dock = ARCHIPELAGO["morning-moss"].dock;
  const seaPos = { x: dock.water.x, y: OCEAN_Y + 0.31, z: dock.water.z };
  const { scene, hero, boat, cam, ocean } = makeRigScene(seaPos, { ...seaPos, yaw: dock.yaw });
  const sea = makeWaterMaterial();
  const wet = makeWaterMaterial();
  const wash = createLiveWash(true);
  const local = createLocalWaterSprites(true);

  const poolCenter = { x: 2.0, z: 2.0 };
  const wetGeo = makeWetPoolGeometry(poolCenter.x, poolCenter.z, 1.5, 0.026);
  const poolCheck = wetReceivers([wetGeo]);

  // 1) 在海上驾船：海面有角色 + 船只两份倒影
  const j = freshJourney();
  j.island = "morning-moss";
  j.region = "sea";
  j.travel = "boat";
  j.boat = { x: dock.water.x, z: dock.water.z, yaw: dock.yaw, speed: 0 };
  wash.update(scene, cam, makeState(j, { ...seaPos, yaw: dock.yaw }), sea, wet, poolCheck);
  assert.equal(sea.uniforms.washCount.value, 2, "海上驾船时应同时存在角色与船体倒影");

  // 2) 下船登上木栈道码头（signedLand = -0.68）：角色海面倒影当帧立刻消失，仅剩泊在水面的小船
  j.region = "land";
  j.travel = "foot";
  hero.position.set(dock.land.x, 0.035, dock.land.z);
  wash.update(scene, cam, makeState(j, { x: dock.land.x, y: 0.035, z: dock.land.z, yaw: 0 }), sea, wet, poolCheck);
  assert.equal(sea.uniforms.washCount.value, 1, "登岸踏上码头当帧角色海面倒影必须立即消失");
  assert.ok((sea.uniforms.washHigh.value[0] as T.Vector4).w < 0, "仅保留停泊于水面的船体倒影");
  assert.equal((sea.uniforms.washHigh.value[1] as T.Vector4).w, 0, "旧角色海面倒影槽位必须清零");

  // 3) 角色走入浅滩水池内部：wet 倒影开启，低画质精灵可见
  boat.visible = false; // 专注检验浅滩倒影离水消失
  hero.position.set(poolCenter.x, 0.026, poolCenter.z);
  wash.update(scene, cam, makeState(j, { x: poolCenter.x, y: 0.026, z: poolCenter.z, yaw: 0 }), sea, wet, poolCheck);
  local.update(sea, wet, [wetGeo], ocean, 1.6);
  assert.equal(wet.uniforms.washCount.value, 1, "角色位于浅滩水面内时应显示模糊倒影");
  assert.equal(local.mesh.visible, true);
  assert.equal((local.mesh.material as T.ShaderMaterial).opacity, 1);

  // 4) 角色跨出浅滩边缘 0.02m 踏上干地：当帧即刻归零隐藏（visible=false, opacity=0, drawRange=0）
  const dryEdgeX = poolCenter.x + 1.52;
  hero.position.set(dryEdgeX, 0.026, poolCenter.z);
  wash.update(scene, cam, makeState(j, { x: dryEdgeX, y: 0.026, z: poolCenter.z, yaw: 0 }), sea, wet, poolCheck);
  local.update(sea, wet, [wetGeo], ocean, 1.62);
  assert.equal(wet.uniforms.washCount.value, 0, "离开浅滩边缘踏上干地当帧倒影必须归零");
  assert.equal((wet.uniforms.washHigh.value[0] as T.Vector4).w, 0, "离水后 uniform 残值必须归零");
  assert.equal(local.mesh.visible, false);
  assert.equal((local.mesh.material as T.ShaderMaterial).opacity, 0);
  assert.equal(local.mesh.geometry.drawRange.count, 0);

  // 5) 角色虽在浅滩 XZ 上方但已踏上高台/石阶（y = 0.75 > 0.026 + 0.55）：同样当帧归零隐藏
  hero.position.set(poolCenter.x, 0.75, poolCenter.z);
  wash.update(scene, cam, makeState(j, { x: poolCenter.x, y: 0.75, z: poolCenter.z, yaw: 0 }), sea, wet, poolCheck);
  local.update(sea, wet, [wetGeo], ocean, 1.64);
  assert.equal(wet.uniforms.washCount.value, 0, "踏上高台/石阶离开水面高度后当帧倒影必须归零");
  assert.equal(local.mesh.visible, false);
  assert.equal((local.mesh.material as T.ShaderMaterial).opacity, 0);

  // 6) Standalone MossScene 路径（createLiveWash(false)）离水即刻消失验证
  const standaloneWash = createLiveWash(false);
  const standaloneCheck = (x: number, z: number) => inWetMesh(wetGeo, x, z);
  hero.position.set(poolCenter.x, 0.026, poolCenter.z);
  standaloneWash.update(scene, cam, makeState(j, { x: poolCenter.x, y: 0.026, z: poolCenter.z, yaw: 0 }), sea, wet, standaloneCheck);
  assert.equal(wet.uniforms.washCount.value, 1);
  hero.position.set(dryEdgeX, 0.026, poolCenter.z);
  standaloneWash.update(scene, cam, makeState(j, { x: dryEdgeX, y: 0.026, z: poolCenter.z, yaw: 0 }), sea, wet, standaloneCheck);
  assert.equal(wet.uniforms.washCount.value, 0, "独立场景离开水面边缘当帧倒影同样必须归零");

  local.dispose();
});

test("T-CHK-028 负例守卫：六岛正常泊船与海面航行稳定不闪烁，跨岛切图/读档干净重置无旧倒影残留", () => {
  // 1) 六座岛屿泊船点全部位于有效水面，登岸点全部位于干地
  for (const id of ISLAND_IDS) {
    const d = ARCHIPELAGO[id].dock;
    assert.equal(isOverSeaWater(d.water), true, `${id} 泊船点应位于水面`);
    assert.equal(isOverSeaWater(d.land), false, `${id} 登岸码头应位于干地`);
  }

  // 2) 连续 30 帧停泊于水面：船只倒影每帧稳定显示不闪烁消失
  const dock = ARCHIPELAGO["moon-shell"].dock;
  const sea = makeWaterMaterial();
  const wet = makeWaterMaterial();
  const wash = createLiveWash(true);
  const emptyPools = wetReceivers([]);
  const firstRig = makeRigScene(
    { x: dock.land.x, y: 0.035, z: dock.land.z },
    { x: dock.water.x, y: OCEAN_Y + 0.31, z: dock.water.z, yaw: dock.yaw },
  );
  const j = freshJourney();
  j.island = "moon-shell";
  j.region = "land";
  j.travel = "foot";

  for (let f = 0; f < 30; f++) {
    wash.update(
      firstRig.scene,
      firstRig.cam,
      makeState(j, { x: dock.land.x, y: 0.035, z: dock.land.z, yaw: 0 }, 1),
      sea,
      wet,
      emptyPools,
    );
    assert.equal(sea.uniforms.washCount.value, 1, `第 ${f} 帧正常停泊于水面时倒影不得闪烁消失`);
    assert.ok(angleDiff(boatReflectionYaw(sea)!, dock.yaw) < 1e-6);
  }

  // 3) 跨岛切图 / 读档（epoch 递增 + 切至赤枫岛干地且进入 arena）：旧倒影干净重置
  const jReload = freshJourney();
  jReload.island = "red-maple";
  jReload.region = "arena";
  jReload.travel = "foot";
  const mapleCenter = ARCHIPELAGO["red-maple"].center;
  const secondRig = makeRigScene(
    { x: mapleCenter.x, y: 0.2, z: mapleCenter.z },
    { x: mapleCenter.x, y: 0.2, z: mapleCenter.z, yaw: 0 },
  );
  secondRig.boat.visible = false;

  wash.update(
    secondRig.scene,
    secondRig.cam,
    makeState(jReload, { x: mapleCenter.x, y: 0.2, z: mapleCenter.z, yaw: 0 }, 2),
    sea,
    wet,
    emptyPools,
  );
  assert.equal(sea.uniforms.washCount.value, 0, "跨岛/读档切入无水场景后旧海面倒影必须彻底清零");
  assert.equal(boatReflectionYaw(sea), null);
  assert.equal((sea.uniforms.washLow.value[0] as T.Vector4).lengthSq(), 0, "旧倒影槽位坐标必须归零无残留");
});
