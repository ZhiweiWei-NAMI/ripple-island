# 涟漪群岛 · 紫钟动画桥

这是紫钟外岛、地牢的只读动画接合与独立验收台。开门、三钟谜题、寻路、回响伤害、奖励和存档仍归玩法内核。两份冻结地图为外岛 1440 × 1100、地牢 1740 × 1150，X 东、Y 南，地图 Y 已投影到 0.78，绘制人物时不要再乘。四只角色不在提供的 GIF 里，不能给它们填写 GIF 匹配分数；也不包括主角或阿壳的 GIF 验收。

## 角色覆盖

| 角色 | 源骨数 | 真朝向 | 有动态帧的朝向 |
|---|---:|---|---|
| 音痴钟壳兽 | 28 | 八向各 1 个转向静姿 | S 类实际烘焙 20°，12 帧待机、20 帧敲错调 |
| 钟壳兽 | 20 | 八向都有静姿 | S 待机；S/SE 行走、蓄力、攻击、受击、恢复 |
| 回音蝠 | 16 | 八向都有静姿 | 同钟壳兽，各帧来自原骨架 |
| 紫钟守卫·大音钟 | 18 | 八向都有静姿 | 同钟壳兽，另 S/SE 弱点与倒下 |

定格不是该朝向的动作。默认缺帧返回 false 交给游戏原画法，不转正、不镜像。正式候选会用同向真静姿作为缺动作的退路，所以钟壳兽／回音蝠改走某些方向时仍可能像纸片平移；主角仍是上一版 courier，八向移动动画并未验收或完成。独立台审阅缺帧时只展示该方向真定姿，仍标为缺失。`batGroundedHover` 是可选特例，用自带低空姿态的蝠骨架替世界的显示 z=4，不再抬一次；其他浮空仍回退。大钟可显式设 `bossPresentation: 'authored-front'`，即按设计采用正面的真实骨骼表演，不声称世界八向都已制成动作；世界瞄向、命中和真弱点坐标照旧。两项默认关闭。

## 工程接法

`dist/purple-bell-visual-bridge.js` 是约 32 KB 的浏览器用桥，无图集、无第三方库、不自动修改发布版。分别内嵌时按 `purple-actors.js` → `purple-scene.js` → `purple-runtime-bridge.js`。

~~~js
const layouts = { outside, interior };
const visual = createPurpleBellScene(layouts);
const actors = createPurpleBellActors(layouts, bundle, {
  batGroundedHover: true,
  bossPresentation: "authored-front",
});
const vf = visual.update(worldSnapshot, eventsThisFixedTick);
const drawState = { ...worldSnapshot, purpleVisual: vf };
if (!actors.drawActor(ctxAlreadyInWorldSpace, actor, simSeconds, drawState)) {
  drawOriginalActor();
}
~~~

- `bundle[id]` 是 `{manifest,image:"data:image/webp;base64,..."}` 或 `{raw,dataURI}`。四个 ID 如图集名，NPC 还接受 `npc`。角色带世界 x/y、真实方向向量或方向枚举、动作和玩法进度；缺帧交回旧画法。`drawActor` 返回 true 表示已处理（包括正确隐藏退场的旧 Boss）。`pick()` 提供帧、方向和回退理由。同 Y 时实体 ID 稳定排序，画布已做世界坐标变换，不重复减相机。
- 每局新建 `visual`，每 60 Hz 游戏步只提交一次完整事件批次。`surface` 支持全名或 `outside`、`interior`。只有 `puzzle.wallOpen` 由 false 变 true 且收到本步 `paper-wall-changed` 才出现碎纸，存档回来已开时不重演。只摆动实际收到 `chime-struck` 的小钟。音高从实际事件读取，仍让游戏照常发声，不额外播放一次。实际 `hint(id:'npc')` 触发故事动作。
- `paintAmbient(ctx,vf,[left,top,right,bottom])`：可选外风和地宫静态光。原美术已有三钟和墙则不必重复画。若替换，用 `getPropDepthSprites(vf,viewBox)`（`id,y,draw(ctx)`）交给现有深度排序，或用 `paintProps` 独立预览。原美术支持 `externalProps:{chimes:true,wall:true,wind:true}` 停止对应部分、保留架梁和背景。
- 钟殿 `encounter` 需 `id:'greatbell',region:'bell-hall',active,epoch,enteredTick,playerFoot:[x,y]`。世界进入时换新 epoch，退场先停当前代次，Boss actor 携自己的 epoch。只有当前同代次且在厅内才画烘焙动画，弱点装饰取实际 `weakOpen/weakX/weakY`。若需要桥的独立预警画法，把物理层确认过的 `{scope:'greatbell',kind:'telegraph'|'ring'|'dust',epoch,x,y,radius,startTick,endTick}` 传入 `encounter.fx` 并调用 `paintCombat`。世界已有预警时不要重复画。桥的绘制上限半径 92、矩形硬裁，不穿门。
- 真走过门槛才送 `portal-crossed`。事件含正确 `fromPin/toPin,fromFoot,toFoot,facing:[dx,dy],fromView:{x,y,zoom,ox,oy}`。若玩法给了本步末 `footEnd`（包括过门后余量），用它作为目标脚落点。「推荐相机」`scene.portalPlan(event).recommended` 只算投影，不回写脚或朝向；可选 `toZoom/toOrigin`。已用游戏原版淡入淡出时不必再铺桥的纸色遮罩。

## 验收和重跑

- `qa/animation/purple/purple-bell-animation-lab.html` 是一个自给的离线验收台，不是通关入口。逐项观察门槛、真三尺寸钟、机关事件、Boss 边界和各骨架方向。不需要 CDN、登录或下载外链。
- `unit-check.json`：318 帧脚锚通过；每角色八向像素确实不同。地宫无事件时两个固定步的底层像素相同；外风随步数变。把预警刻意推到厅边，只出现 12,872 个厅内像素，越界 0；退出和重放旧代次时，厅内、外都为 0。此项是 CPU Canvas，不是 fps 或手机手感。
- `actual-world-source-bridge.json`：只读调用实际紫钟玩法源，用合法固定步行走双向跨门各一次，脚屏坐标投影误差约 5.7×10⁻¹⁴ 像素（数学量，不是视频实测）。真实响序 220→495→330 Hz；正确响序后仍保持墙闭，真互动才开墙。实际大钟代次 1→2，故意把旧预警送回显示层仍为 0。
- `actual-built-bridge.json`：对照候选文件和构建收据同 SHA，实际内嵌四图集解码；正式画法下敲大钟只有大钟像素变化，真实 Boss 蓄力逐步绘制、退场旧身体 0 像素；两种画布比例的真实门限贴合。不另起 Chromium，不重录相同样张。
- `asset-snapshot.json` 固定地图、四图集、场景源及离线台 SHA-256。模块不改底层原骨架，不把原参考 GIF 放进验收台。

~~~bash
python tools/animation/purple/build_purple_visual.py \
  --plans PATH_TO_FROZEN_PLANS --encounter-atlases PATH_TO_MOON_BELL_ATLASES \
  --npc-atlases PATH_TO_NPC_ATLASES --art PATH_TO_PURPLE_SCENE_JS \
  --rules PATH_TO_PURPLE_RULES_JSON
node tools/animation/purple/test_purple_visual.cjs     # node + @napi-rs/canvas
node tools/animation/purple/test_purple_world_bridge.cjs WORLD_WORK_DIRECTORY PATH_TO_FROZEN_PLANS
node tools/animation/purple/test_purple_built_bridge.cjs WORLD_WORK_DIRECTORY CANDIDATE_HTML BUILD_RECEIPT
node tools/animation/purple/test_purple_lab.cjs        # node + Playwright Chromium
~~~

独立台未另外启动 Chromium，以便真实候选的试玩验收串行；不要把源码或 CPU 验收写成手机实玩。
