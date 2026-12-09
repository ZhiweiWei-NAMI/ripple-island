# 晨苔岛 M2 · 连续地图前端

前端只读取已经冻结的岛屿坐标、角色世界位置和遭遇状态，不参与移速、碰撞、Boss 结算、奖励或存档。复用 M1 手机 HUD、原摇杆和右侧攻击／闪避／互动／盾按钮，保留刘海安全区，不增加阻挡触控的导航按钮。

## 看得懂再动手

- **镜头**：同一 XY 场景，以角色世界位置平滑跟随。换区域没有切场或重新居中；只有载入或复活明确要求重置镜头。横竖屏用同一缩放值处理 X/Y，世界 Y 已经投影，避免二次压扁。相机边界往内保留 8 世界单位缓冲，不让场景缓存外的暗背景露出一条竖缝。
- **走路指示**：六个双向环路口各有沿道路切线的双箭头与纸标，离近时 HUD 提示下一处。苔冠斗场用三角标和门沿区别，不把斗场画成必经道路。原互动提示优先；环路本身不响应该不该按 E。瀑布支路不在未探索的地图上露出，进去后可走原路回来。
- **缩略图**：上角读入同一个碰撞规划，不读取场景截图，不去改游戏世界；标出角色实际位置和朝向。点按继续打开原只读航线预览，没有关卡按钮、地图跃迁或传送。
- **遮挡**：地形先画，指路标和门缘随后，远近角色和瀑布/前景以脚下 Y 按顺序绘制。普通物件只参与深度排序；带 `fadeBounds` 的最后一层水帘/顶面可以在角色挡不住视线时回到原透明度。区别于视觉重叠，Boss 的碰撞与伤害仍须走世界模块；视觉裁切使用同一斗场矩形 (1170,237) 至 (1540,553)。

## 同单文件构建

`src/ui/m2-front.js` 是普通脚本，不需要模块加载器、CDN 或外部资源，先于 M2 runtime 内联。接口：

```js
const UI = createM2Front(layout, {canvas, mapCanvas, roomLabel});
const view = UI.camera(actor, canvasCssWidth, canvasCssHeight, dtSeconds, {
  lookX: actor.dirX, lookY: actor.dirY, moving: actor.moving,
  reset: justLoadedOrRespawned
});
// x/y 和 left/top 指视口左上世界坐标，w/h 是视口世界范围。
// 场景已经预先投影；apply 使用相同缩放并处理 DPR、屏幕震动。
UI.apply(ctx, view, dpr, shakeScreenX, shakeScreenY);
scene.paintGround(ctx, view, timeSeconds);
scene.paintWorld(ctx, view, timeSeconds);
UI.drawGround(ctx, state, view);
UI.drawActors(ctx, [...scene.getDepthSprites(view, timeSeconds), ...actorRecords]);
UI.drawRoofAfter(ctx, finalRoofRecords, actor, view); // 有软遮挡层时才传记录。
scene.paintAtmosphere(ctx, view, timeSeconds);
UI.tick({...state, t: timeSeconds, dirX, dirY, hudOwnsHint: true});
const hint = UI.hintFor(state, existingInteractionText);
```

`state` 提供 `{x,y,region,mode,seen,coveFound,bossActive,bossCleared}`，其中凭据状态由游戏拥有。测试读 `UI.view()` 不推进相机状态，也不改变游戏进度。游戏只在真正有互动对象时带 E 按键提示。

```sh
python tools/world/build_m2.py --base dist/ripple-island-m1.html \
  --front src/ui/m2-front.js --scene src/scene/morning-moss-art.js \
  --output /tmp/ripple-m2-front-candidate.html
node tools/front/check_math.cjs src/world/morning-moss.m2.json
node tools/front/probe_integration.cjs /tmp/ripple-m2-front-candidate.html
```

## 验收边界

`qa/front/check-math.json` 校验 6 种视口的等比投影、环路末梢、门和通道深度排序；相机数值只在测试步长受控时作为连续性检查，不是性能跑分。集成测试在实际 Chromium 断网以 `file://` 加载上述 SHA 的单文件，触摸由真实 CDP 手机双指事件进入原生产触控处理器。验双指走/攻与独立放手、原路口徒步、海图停留不传送、门外 Boss 不开场、徒步进场和原路退出。站点准备有独立测试定位钩子，过门和出门仍由真实按键驱动。没有实体手机、刘海设备或触觉验收，也不替代整岛双向走通和 Boss 所有攻击帧的世界验收。

`qa/front/fixture` 另存示意地形 harness 的裁切实验。它使用原 M1 控件与输入处理、但地形和 gate touch 由测试适配器提供，只用于定位绘图错误，不能充作实际 M2 关卡或美术效果。生产构建不含测试适配器。
