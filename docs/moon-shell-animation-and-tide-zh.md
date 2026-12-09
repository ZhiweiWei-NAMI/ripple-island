# 月贝岛动画与潮纹 · 离线候选

此工位只负责显示。地形锁为 1780 × 1300，固定 60 Hz、Y 已投影向南。不会修改世界时钟、干路、低潮分支、遇敌、伤害、解锁、资源或存档。

## 角色与实际方向

| 角色 | 真实可摆朝向 | 当前真实动作来源 |
|---|---:|---|
| 发呆青蛙 | 8 向 | S 角度档的待机、支线犯困；其他方向是真实静态 |
| 吐泡贝 | 8 向 | S/SE 的移动、预警、吐泡、挨打、恢复 |
| 横行剪蟹 | 8 向 | S/SE 的移动、预警、剪钳、挨打、恢复 |
| 潮壳王·拍浪蟹 | 8 向 | S/SE 的移动、预警、攻、挨打、恢复、弱点、落败 |

以上均消费既有原创可编辑 Blender 源所烘图集，并保留实际稀疏/密集采样。青蛙和月贝三敌都没有出现在用户参考 GIF 中，不应称逐帧还原。所有角色保留自己的真实正侧背和逐帧地面 pivot。图集没有某个方向的动作时，游戏桥返回 `false` 走原绘制而非镜像、旋转或用另一方向的动作冒充；独立验收台可选择明确标注的原方向站姿。站姿不是动作。

## 接入合同

```js
const actors = createMoonShellActors(layout, RIPPLE_MOON_ATLASES);
const tideFX = createMoonShellTideVisual(layout);
// ctx 已按世界视口平移/裁切。下面都是只读显示：
tideFX.paintBase(ctx, view, t, state);           // 地形后，演员/预警前
if (!actors.drawActor(ctx, actor, t, state)) drawLegacyActor(ctx, actor);
tideFX.paintCombat(ctx, view, t, state);         // 可选，仅当世界明确把装饰事件交给这一层
```

- `dist/moon-shell-visual-bridge.js` 可以交给 World 的 `--actors`（经典脚本，无联网）。原生世界装入贝/蟹三 atlas；单独的青蛙已只用原始 WebP 从同一生成器内联到该桥，不复制源参考。
- `actor.{x,y,z,dirX,dirY,action,actionProgress,phase,phaseProgress}` 由业务层给。出招, 受击, 支线动作以游戏侧 `actionProgress` 为准；自然待机由游戏 `state.t` / `simTick` 取样，暂停时无 tick 不动。英雄不由这四角色层替换。若贴图未解码、无精确朝向动作、浮空机制不兼容，返回 false，不拿假开合替代。
- 真实合流版以 `layout.tide.area.polygon` 为底；先接受 World 的 `state.tide.level`（或 `blend`），用泡沫边界表现连续过渡。画层从潮位指令成像，不由本层生成潮位、改变玩法。另将 5 条永久干路（包括替代回程）与斗场从离屏透明画层中抠除，再叠加到主画布，保证不会擦掉主画布或让潮沫覆盖干路。
- `branchOpen`、`egress` 只保留 World 含义；高水下允许撤出不意味着支路可进入。前端保留其路牌提示；此层不重绘可走岩脊，避免视觉僭越。若 World 启用 `externalTidePaint`，原水层应跳过同一个支路 polygon，禁止双重叠画。
- 拍浪、泡泡等需要真实 `events` 同一 `epoch`、角色脚底在 `duel` zone 内，且事件本身在 zone 内并未过期。所有 Boss 的装饰环、粒子和警示压在场边界内；泡沫先画，暖红预警最后。离开场地没有粒子结算和渲染。若世界本身已画正常战斗预警，不必重复调用 `paintCombat`。

## 审阅及验证

`qa/animation/moon/moon-shell-animation-lab.html` 双击打开。本页时钟按当前世界提供的高37s/低32s，展示两轮（138s）；过渡只是实验室的连续演示，实际世界传入的高低潮阶段、剩余、过渡值为真。页面下方有高低切换与 4 角色的 8 个真实方向。可选斗场证据不创建角色攻击或场地奖励。

构建器优先接受月贝合流 HTML（找它已声明的布局）；若只有世界 layout 加 World builder，就只提取世界工位的受控潮汐/分支常量，不执行其脚本，不到外部下载。该情况下浏览器证据验证锁定几何核、本人绘制和入/出场的裁切条件，不替代实际合流副本的独立触控路线、击败敌人或 Boss 退场 QA。

```sh
python tools/animation/build_moon_visual.py --layout <月贝合流HTML或世界规划JSON> \
  --world-builder <World build_moon.py> --m2-kernel <共享核> --moon-kernel <月贝核> \
  --atlas-root assets/runtime/moon-bell --npc-root assets/runtime/npc
node tools/animation/test_moon_visual.cjs <月贝布局JSON> assets/runtime/moon-bell assets/runtime/npc
node tools/animation/test_moon_lab.cjs .
```

追加 `--moon-mechanics <World moon-mechanics.js>` 后，浏览器两潮时钟由玩法作者的固定步逻辑原样跑出，不用实验室自拟曲线。若准备适配校验，可另执行 `test_compiled_seam.cjs <合流HTML> <M2核> <月贝核> <月贝机制>` 检查同字节嵌入；`test_moon_bridge.cjs <合流HTML> [输出JSON]` 只读采样一个实际开局和一步走动，不代替整版路线、存读档或首领测试。
