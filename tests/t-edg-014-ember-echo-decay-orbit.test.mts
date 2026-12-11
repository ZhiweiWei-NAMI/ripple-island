import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { makeCourier } from "../src/actors/courier.ts";
import { CourierPose } from "../src/actors/pose.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import type { Feedback, Pawn } from "../src/game/contract.ts";
import {
  createEmberInk,
  EMBER_EXTINGUISH_FADE_TICKS,
  EMBER_IDLE_DECAY_SECONDS,
  EMBER_IDLE_DECAY_TICKS,
} from "../src/fx/ember-ink.ts";

await readyPhysics();

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

function makeAxes(backY = 8.5, backZ = 11.15) {
  const a = Math.hypot(backY, backZ);
  return {
    X: V(1, 0, 0),
    Y: V(0, backZ / a, -backY / a),
    N: V(0, backY / a, backZ / a),
  };
}

function makeMark(
  id: number,
  tick: number,
  count: 1 | 2 | 3,
  epoch = 1,
  actionId = id,
): Feedback {
  return {
    id,
    tick,
    epoch,
    kind: "ember-mark",
    source: "hero",
    target: "hero",
    x: 0,
    y: 0.86,
    z: 0,
    nx: 0,
    nz: 1,
    variant: 0,
    originCutActionId: actionId,
    emberMark: { count, via: "ordinary", targetId: "sea-lantern" },
  };
}

function makeStart(mark: Feedback): Feedback {
  return {
    ...mark,
    id: mark.id + 100,
    kind: "ember-start",
    target: "world",
    y: 0.045,
    radius: 3,
    halfAngle: Math.PI,
    skillCoverMask: 3,
  };
}

function captureSeeds(
  ink: ReturnType<typeof createEmberInk>,
  h: Pawn,
  label: number,
  tick: number,
  axes: ReturnType<typeof makeAxes>,
  calm = false,
  redMaple = false,
) {
  const proj = (v: Vector3) => [v.dot(axes.X), v.dot(axes.Y)];
  const leaves: Array<{ pts: number[][]; alphas: number[] }> = [];
  let curPts: number[][] = [];
  let curAlphas: number[] = [];
  let stems = 0;
  const spy = {
    reset() {},
    tri(a: Vector3, b: Vector3, c: Vector3, col: string, alpha: number) {
      curPts.push(proj(a), proj(b), proj(c));
      curAlphas.push(alpha);
      if (col === "#f0a849" && ++stems === 2) {
        leaves.push({ pts: curPts, alphas: curAlphas });
        curPts = [];
        curAlphas = [];
        stems = 0;
      }
    },
    quad(
      a: Vector3,
      b: Vector3,
      c: Vector3,
      d: Vector3,
      col: string,
      alpha: number,
    ) {
      this.tri(a, b, c, col, alpha);
      this.tri(c, d, a, col, alpha);
    },
    flush() {},
    dispose() {},
  };
  ink.seeds(spy, h, label, tick, axes, calm, redMaple);
  return leaves;
}

const heroStub = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  hp: 100,
  phase: "idle",
  phaseT: 1,
  yaw: 0,
}) as Pawn;

test("T-EDG-014 正例 1：攒出 1–2 片枫叶火种后脱战 > 12s 平滑淡出熄灭归 0，进入新战斗命中从 1 重新计数", () => {
  assert.equal(EMBER_IDLE_DECAY_SECONDS, 12);
  assert.equal(EMBER_IDLE_DECAY_TICKS, 720);

  const ink = createEmberInk();
  const axes = makeAxes();

  // 第 100 帧命中攒出 1 片，第 140 帧命中叠加至 2 片
  ink.mark(makeMark(1, 100, 1));
  ink.mark(makeMark(2, 140, 2));

  // 脱战 11.98s（719 ticks）：仍为满亮活跃态 2 片
  const justBeforeTick = 140 + EMBER_IDLE_DECAY_TICKS - 1;
  const beforeDecay = ink.decayState(2, justBeforeTick);
  assert.equal(beforeDecay.phase, "active");
  assert.equal(beforeDecay.count, 2);
  assert.equal(beforeDecay.fade, 0.97);
  assert.equal(captureSeeds(ink, heroStub, 2, justBeforeTick, axes).length, 2);

  // 脱战 12.0s..12.5s（720..749 ticks）：进入平滑淡出熄灭窗（alpha 严格单调下降，非硬切闪灭）
  const sampleOffsets = [0, 5, 10, 15, 20, 25, EMBER_EXTINGUISH_FADE_TICKS - 1];
  const sampledFades: number[] = [];
  for (const offset of sampleOffsets) {
    const t = 140 + EMBER_IDLE_DECAY_TICKS + offset;
    const st = ink.decayState(2, t);
    assert.equal(st.phase, "extinguishing", `偏移 +${offset} 帧应处于平滑淡出期`);
    assert.equal(st.count, 2);
    const leaves = captureSeeds(ink, heroStub, 2, t, axes);
    assert.equal(leaves.length, 2, `平滑淡出期偏移 +${offset} 帧仍应绘制 2 片渐隐火种`);
    sampledFades.push(st.fade);
  }
  for (let i = 1; i < sampledFades.length; i++) {
    assert.ok(
      sampledFades[i] < sampledFades[i - 1],
      `淡出透明度必须严格单调递减，避免硬切闪灭: ${sampledFades.join(" -> ")}`,
    );
  }
  assert.ok(sampledFades[0] > 0.9, "熄灭起点应从高透明度平滑起步");
  assert.ok(sampledFades.at(-1)! < 0.05, "熄灭末尾应平滑收束趋近 0");

  // 脱战 >= 12.5s（750 ticks）：彻底熄灭，有效层数归 0，渲染 0 图元
  const extinguishedTick =
    140 + EMBER_IDLE_DECAY_TICKS + EMBER_EXTINGUISH_FADE_TICKS;
  const afterDecay = ink.decayState(2, extinguishedTick);
  assert.equal(afterDecay.phase, "extinguished");
  assert.equal(afterDecay.count, 0);
  assert.equal(afterDecay.fade, 0);
  assert.equal(captureSeeds(ink, heroStub, 2, extinguishedTick, axes).length, 0);

  // 进入新战斗再次命中敌人：即使外部传入旧 rawLabel=2，也从 1 重新计数并恢复满亮
  const newBattleTick = extinguishedTick + 60;
  ink.mark(makeMark(3, newBattleTick, 2));
  const restarted = ink.decayState(2, newBattleTick + 1);
  assert.equal(restarted.phase, "active");
  assert.equal(restarted.count, 1, "熄灭后进入新战斗首击必须从 1 重新计数");
  assert.equal(restarted.fade, 0.97);
  assert.equal(captureSeeds(ink, heroStub, 2, newBattleTick + 1, axes).length, 1);

  // 新战斗第二击叠加至 2
  ink.mark(makeMark(4, newBattleTick + 25, 2));
  const secondHit = ink.decayState(2, newBattleTick + 26);
  assert.equal(secondHit.count, 2, "新战斗第二击应正常叠加至 2 片");
});

test("T-EDG-014 负例守卫：脱战 < 12s 内再次命中敌人会刷新计时器并保留/叠加火种，绝不提前熄灭", () => {
  const ink = createEmberInk();
  const axes = makeAxes();

  // 第 200 帧攒出第 1 片火种
  ink.mark(makeMark(10, 200, 1));

  // 脱战 10s（600 ticks < 720 ticks）时再次命中，刷新计时器并叠加至 2 片
  const refreshTick = 200 + 600;
  ink.mark(makeMark(11, refreshTick, 2));

  // 距离首次命中已达 16s（960 ticks），但距离刷新命中仅 6s（360 ticks < 720 ticks）：绝不提前熄灭
  const checkTick = refreshTick + 360;
  const st = ink.decayState(2, checkTick);
  assert.equal(st.phase, "active");
  assert.equal(st.count, 2);
  assert.equal(st.fade, 0.97);
  assert.equal(captureSeeds(ink, heroStub, 2, checkTick, axes).length, 2);

  // 再经过 5.9s（距刷新命中 11.9s = 714 ticks < 720 ticks）：仍保持活跃 2 片
  const nearLimitTick = refreshTick + EMBER_IDLE_DECAY_TICKS - 6;
  const nearLimit = ink.decayState(2, nearLimitTick);
  assert.equal(nearLimit.phase, "active");
  assert.equal(nearLimit.count, 2);
});

test("T-EDG-014 正例 2：1–3 片枫叶火种绕身轨道在全岛视角与全相位下均严格避开主角真实正脸包围盒", () => {
  const g = new CampaignGame("low");
  const rig = makeCourier();
  const pose = new CourierPose(rig);
  try {
    g.start();
    const s = g.state;
    pose.update(s);
    rig.world.updateMatrixWorld(true);
    rig.skin.skeleton.update();

    const mesh = rig.skin;
    const faceRanges = Object.entries(
      mesh.geometry.userData.courierSourceParts as Record<string, [number, number]>,
    )
      .filter(([name]) => name.startsWith("Face "))
      .map(([, range]) => range);
    assert.ok(faceRanges.length >= 5, "必须使用主角真实 Face 网格顶点进行遮挡检测");

    const faceVerts: Vector3[] = [];
    for (const [lo, hi] of faceRanges) {
      for (let i = lo; i < hi; i++) {
        faceVerts.push(
          mesh.getVertexPosition(i, V()).applyMatrix4(mesh.matrixWorld),
        );
      }
    }

    const box2d = (pts: number[][]) => ({
      l: Math.min(...pts.map((p) => p[0])),
      r: Math.max(...pts.map((p) => p[0])),
      b: Math.min(...pts.map((p) => p[1])),
      t: Math.max(...pts.map((p) => p[1])),
    });
    const gap2d = (
      a: ReturnType<typeof box2d>,
      b: ReturnType<typeof box2d>,
    ) => Math.max(a.l - b.r, b.l - a.r, a.b - b.t, b.b - a.t);

    // 测试常规岛屿俯视视角与较低仰角视角，以及非赤枫岛 / 赤枫岛两种燃放态
    for (const backY of [6.5, 8.5, 10.5]) {
      const axes = makeAxes(backY, 11.15);
      const proj = (v: Vector3) => [v.dot(axes.X), v.dot(axes.Y)];
      const faceBox = box2d(faceVerts.map(proj));

      for (const redMaple of [false, true]) {
        const ink = createEmberInk();
        const m3 = makeMark(30, 500, 3, s.epoch, 77);
        const st3 = makeStart(m3);
        ink.mark(m3);
        ink.start(st3);

        let minFaceGap = Infinity;
        // 采样 3 片瞬态燃放全窗口与 1–2 片持续绕身多相位周期
        for (let tick = 500; tick <= 508; tick++) {
          const leaves = captureSeeds(ink, s.hero, 0, tick, axes, false, redMaple);
          assert.equal(leaves.length, 3, "第 3 片燃放窗内应绘制全部 3 片火种");
          for (const leaf of leaves) {
            minFaceGap = Math.min(minFaceGap, gap2d(box2d(leaf.pts), faceBox));
          }
        }
        ink.reset();
        ink.mark(makeMark(31, 600, 2, s.epoch, 78));
        for (let tick = 600; tick <= 680; tick += 8) {
          const leaves = captureSeeds(ink, s.hero, 2, tick, axes, false, redMaple);
          assert.equal(leaves.length, 2);
          for (const leaf of leaves) {
            minFaceGap = Math.min(minFaceGap, gap2d(box2d(leaf.pts), faceBox));
          }
        }
        assert.ok(
          minFaceGap > 0.025,
          `backY=${backY}, redMaple=${redMaple} 时所有火种必须与主角正脸保持 > 0.025m 投影间隙，实际=${minFaceGap.toFixed(4)}m`,
        );
      }
    }
  } finally {
    rig.dispose();
    g.dispose();
  }
});
