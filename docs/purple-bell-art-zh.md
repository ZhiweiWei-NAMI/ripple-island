# 紫钟岛 · 风阶外岛与静音地宫

**范围：场景工程，不是行为实现或正式关卡验收。** 两套冻结布局分别为 1440×1100 外岛、1740×1150 地牢。代码绘制紫石高阶、折钟法兰、熔石镶边、铜金线脚与层叠檐口；没有复制月贝地标或加载完整参考图。没有改一处数据、碰撞、音效、音高规则或开门先决条件。

- **外岛：**中脊折阶横贯内线，外环风檐路牌和迷你古钟看台用不同剪影。风只在外海与路牌带画细线，旗布有摆幅。实际北向门阈值放在 `dungeon-seam: (1065,317)`，地面门缝 44u；两侧饰件在高处，不伪造换层按钮或竞技门。
- **地宫：**烟紫叠石与暖金灯。序厅南向出口 `outside-seam: (259,909)`，44u 可见门缝；三物理小钟从大到小、各自从冻结 pin 悬挂，不是同一个图换颜色。共振柱台位于共振柱连廊，主体沿脚底排序。暖白假墙在指定支路，有闭合裂纹态与读真实 open 状态的碎折态。中段锻钟地纹和后程爬梯不成为基础环路唯一通道。
- **大音钟殿：**西口 `(1270,465)` 和退让侧袋同轴。柱头铜角纹与紫石边沿围住四边，但不占用西口。一角暖纹与舞台中心浅烟紫面留出橙警告对比。室内不画风；钟仅在实际 `state.bells.pulse` 存在时轻摆，此外保持静止。

## 调用和分层

`globalThis.createPurpleBellArt({outside,interior})`，输入冻结两份 JSON。沿用世界坐标、t 秒，接通用相机并设置 `state.surface='outside'|'interior'`；其余视口、四个接口和月贝一致。另有 `getRoofSprites(view,t,state)` 可由前端实现接近顶盖的淡化，调用时在 `getDepthSprites` 的 view 里设 externalRoofPass=true，不重复盖片。

牌杆、门户、共振柱由场景画；运行时若另有实际三钟/墙视觉，可分别传 `state.externalProps:{chimes:true,wall:true,wind:true}`，禁用重叠替身（支架与柱体仍画）。钟仍认真实 `state.bells.last`（角色 ID，也接受带 indexBase=1 的一基序号）、pulse；折纸墙认 `state.wall.open/hinted`；梯在已有开放状态下可读 `state.ladder.open`。地图连接/存档/物理门槛不由 scene 控制。

开屏直接画矢量。没有巨型世界 Canvas；暖态逐个贴已完成的 240px 可见地块。每地块的底层、路径、纹理分 3 次 idle/timer，默认各面缓存独立 20 块；未建块首帧仍绘矢量，离屏候选取消。 `getTiming(surface)` 分面返回软件绘制调用和三段队列时序，不是完整体验帧率。

## 验收

`qa/purple-scene/purple-{outside,interior}-world-1x.webp` 同坐标原比例；其余 960×540 视口为**站位试摆、非实战**（真实已提交的角色图集和代表性 HUD，圈为预警对比色）。`purple-scene-audit.json` 是 Node 原生 Canvas 的走面遮罩、静/动像素和帧预算检查。原生测试不占 Chromium；实际穿门、机关先后、战斗或实体触屏需等待合流关卡。

```sh
node tools/scene/render-purple-bell.cjs \
  path/to/purple-bell-outside.design.json path/to/purple-bell-interior.design.json assets/runtime/hero
```

测试依赖 `@napi-rs/canvas` 与系统中文字体（或设置 `RIPPLE_ZH_FONT`）。同步仅带源码、工具、文档和上述压缩 QA，不带场景概念原图。
