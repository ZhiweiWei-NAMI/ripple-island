# 晨苔岛 M2 动画接合：候选，不进入 M1 build

## 交付

- `src/animation/actor-adapter.js`：无依赖 Canvas 薄驱动。显式适配主角、阿壳、三只晨苔敌人的现有三种布局，不修改图集或其资产源。
- `src/animation/scene-cues.js`：只读固定模拟时钟、已锁晨苔地图锚点和状态事件，输出暖风、落叶、瀑布水丝/泡沫、场地预警圈的装饰描述。没有地图定义、门、碰撞、伤害或存档代码。
- `qa/animation/m2-animation-lab.html`：独立、单文件、原创新渲染的 Android 风格横屏审阅台。4 个 30 帧片段可单步、全部五个身体可切 8 个真实朝向。输入的是现有资产，不能用“能看 30 帧”替代视觉验收。
- 「游戏状态采样」是固定步的机制演练；「M1 实测回放」从已记录的真 Chromium 对战/伤害、运动与计时读取，演示采样器如何消费已有状态；「晨苔时序」只画布局骨架与效果，不是正式 M2 场景。
- `asset-snapshot.json` 锁明图集索引、图像 SHA 复核的快照以及布局锁。预览不从远端下载素材，不含来源 GIF 像素。当前足底/方向验收通过并不意味着完成所有角色或逐帧动作无差。

## 如何嵌入下一版

1. **读取游戏快照，不生成游戏事件。** 从固定步提取 `{ id,x,y,z,simTick,fixedHz,dirX,dirY,phase,phaseElapsedTicks,phaseDurationTicks }`。移动速度／技能朝向由游戏决定；当前方向也可显式传 `direction`。玩家按键、出招、命中、物理、取消、暂停和存档仍本来归游戏；动画不会自触发伤害。若用计时器可传 `phaseStartTick`，但停顿需传冻结后的阶段 elapsedTicks；不要直接用 RAF 时间推进技能。
2. **选当前朝向已有的动作。** `normalize(actorId,index)` 可预处理一次；`select(actor,snapshot)` 取帧；`drawPlan(actor,pick,snapshot,{x,y,ox,oy,zoom})` 把脚底世界点变换为屏幕，再减一次帧内 `pivot`。`paint(ctx,plan,decodedAtlases)` 仅绘制。坐标是游戏 Y 向下；例如 (1,0) 对应真实东向。镜像没进入接口。M1/M2 真实绘制顺序按地面 Y，腾空不会把前景翻到后面。`pick.frame` 缺失则调用原机制绘制，不要显示冻结站姿当走路动画。审阅台才明确开启 `allowFacingFallback` 看降级。
3. **已有动作与缺口。** 主角的两段参考「码头转身」「斗场」是单独审阅片段，非全方向移动/技能；真实八向站姿已可切换。阿壳的待机是西南向真实动画，其他方向是对应真实静态，缝补仍审阅。杂兵的出招、弹跳、受击等只用图集中该动作的实有角度；当前掩蔽、受击、技能和移动没有八向完整覆盖。Boss 的三秒对照不进入游戏事件机。缺朝向继续现有绘制。
4. **运动只从一处来。** 原参考手标的 X/Y 只在 `exactReviewFrame + reviewPlacement` 调用；正常 `select` 永不会用该轨迹。元素的地面原点仍是 `snapshot.x/y`。若帧已烘焙腾空，默认不叠加游戏 z：缺少共用地面姿态时主动回退原画；候选预览明确传 `altitudeMode: 'art-only'` 可查看原烘焙高度。
5. **先背板，再角色，再有限前景效果。** `sc = RippleSceneCues.sample(world,snapshot)`, `draw(ctx,sc,'back')` 在角色前，`draw(ctx,sc,'front')` 只画水帘装饰。地图几何由锁定的 `src/world/morning-moss.m2.json` 与场景工位提供。这边只读取 `dock-sail / waterfall-front / leaves / boss-spawn`，不会重定义传送或障碍。
6. **主动提供状态。** `snapshot.flags.coveRevealed` 为假时不给暗门提示；`flags.leaves` 控制视觉粒子数量。斗场传 `{ region:'arena',activeEncounter:{active:true,epoch},events:[{epoch,type,xy,startTick,durationTicks,radius}] }`；活动区外、旧 epoch 和超时事件都被丢弃，线条裁切仅在斗场、半径不超布局锁。视觉层不判定碰撞或掉落。

## 独立测试

从此工作树或合并后的仓库根执行。预览构建读取原版的 `qa/m1/release-contact.json` 需要可选 `--replay` 参数。该记录没有保存每帧精确朝向，回放用交战向量估计；是读出未改的真实模拟状态，并非 M2 全局实战已完成。

```sh
python3 tools/animation/build_preview.py --root . --project . --world src/world/morning-moss.m2.json --replay qa/m1/release-contact.json
node tools/animation/test_adapters.cjs . src/world/morning-moss.m2.json
node tools/animation/test_preview.cjs .
```

本工位不把模块加进 M1 HTML、没有发布服务器，尤其没有验证实体手机帧率、体验手感或最终码头/斗场逐帧视觉合格。接入者要等场景地图、动作剪影及角色人工复核通过再切换默认绘制。

### 真 M2 桥：在候选自己的游戏时钟上退回

`test_m2_bridge.cjs <M2 合流 HTML> <仓库根> <证据 JSON>` 在候选的临时副本上加只读观测函数，用 Chromium 的 Space 开局、触控摇杆东走后北拐、J 出刀、K 闪避。核对动作前后世界脚底、方向和计时、无素材时默认走原绘制；用候选字节 SHA 区分版本，证明每次运行没改原文件。这个短验收不替代世界工位完整双向绕岛、Boss 退场、密室及存档验收；也不声称在成品中默认接入新图集。
