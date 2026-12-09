# 紫钟双层前端接口

范围：紫钟外岛（1440×1100）与地牢（1740×1150）的本地步行切片。程序只读冻结地图和世界快照，不负责换层判定、碰撞、攻击、解谜或写存档。不把入口、缩略图、放梯、假墙或钟殿变成任何主环的通行条件。不代表已经有航海进度转移。

## 接入

1. 先载入晨苔共用的 `m2-front.js`，再载入 `src/ui/purple-bell-front.js`。调用 `createPurpleBellFront({outside,interior},dom)`，其中地图为两份冻结 JSON；`dom` 可选 `canvas,mapCanvas,roomLabel,hint,bellLabel,bossHud,bossFill`。所有原按键 DOM、CSS、刘海 inset、监听器归世界层，前端不创建任何按钮。
2. `camera(player,CW,CH,dt,{moving,lookX,lookY,reset},state)` 返回带 `surface` 的投影视口。尺寸传 **CSS 像素**，`apply(ctx,view,dpr,shakeX,shakeY)` 再乘实际设备比例。穿门后首次读到新的 `state.surface` 时只重置一次；`reset` 仅在读档/复位时显式使用，无门槛等待。`view()` 返回当前实际投影而非未加门槛函式的内部视图。镜头靠门平滑过渡到两层共用的比例与同一个屏幕门轴点，临近 38u 内保持同锚；夹紧在 8u 像素缓冲内，即使竖屏也不跳到另一侧。离门超 175u 仍用原相机。这个锚固定的是视觉门线，不把角色吸到门中心。
3. 顺序建议：`fillBackdrop` → `apply` → 场景地表／路面 → `drawGround` → 场景和演员按脚底 Y 经 `drawActors` → 效果（Boss 效果可经 `clipCombat(ctx,fn,state)`）→ 前景 `drawRoofAfter(ctx,roofs,player,view)` → 近景气氛 → 可选 `drawTransition(ctx,state)`。分离屋顶时给场景传 `externalRoofPass:true`；原屋顶的 `bounds,fadeBounds=[x0,y0,x1,y1]` 沿用共享相机 API。
4. 前端只画一层局部淡纸。玩法在越线同一固定 tick 切换坐标与地面，`state.portal={active,progress,direction,opacity}` 的 opacity（最大 .94）可选跳过。开关或系统“减少动态效果”不改变跨门、走路、解谜或撤离。若世界另做旧帧叠化，就不要再同时调用此淡纸效果。
5. `tick(state)` 更新原位置的房名／声景标签、提示、Boss 血条、当前层缩略图；已有合法互动文本优先于路线提示。世界已写提示时设 `hudOwnsHint:true`，可单独调用 `hintFor(state,interaction)`。`drawOverview(ctx,state,{width,height,expanded:true})` 只绘当前层。地宫小图必有“出口”，详图注明“步行回外岛”；钟殿三角与虚线为可选侧袋。前端没有鼠标点图、点击进房或传送的监听器。

## 快照与动作边界

- 只接受 `surface='outside'|'interior'`；玩家 `x/y` 为已投影脚底坐标，`dirX/dirY` 保留世界给出的地面朝向（绘制指针时 y 只乘一次 0.78）。地图两门轴：外 `[1065,317]`，向北入内；内 `[259,909]`，向南出外。配对后携带实际横偏及运动余量，前端不改 `x/y` 或朝向。可从 `portalInfo(state)` 读取两端锚及向量对照。
- `getSurfaceInfo(state)` 的 `windGain` 外岛 1、地宫 0；“静室”仅表示无海风，不禁敲钟。地宫三实体钟大、中、小，正下标低、中、高，三枚标记同色高对比。对合法 `bells.last`（big/mid/small-chime）和 `0…1` 剩余 `pulse` 的读数，文字给出对应实际音高；不以颜色判音、不把大小或 `bells.step` 当作解法。未敲钟不合成声音。是否发出音频仍归世界层。
- `wall.open===true` 前，小图和路径路标都不揭露密室。开墙不改变两层主环。Boss 状态在地宫真实、活跃、未清理且玩家脚点在斗场内时才出血条；画布效果仍裁到冻图矩形；伤害/遭遇 epoch 与撤退仍由世界保证。

## 可复验证据

- `node tools/purple-front/check_front.cjs`：读两份原锁图和世界作者的纯几何，验证相机样本 144、双层同屏门轴 18、实际几何窄门往返 6 个可通过姿态（每个同测门柱拒绝）、每层五条主环和十个方向路牌，检查绘制命令、静／风、文本音高、隐藏墙、斗场范围与可关淡纸。结果 `qa/purple-front/node-frontend.json`，不等同浏览器合流。
- `python3 tools/purple-front/build_harness.py --scene ../ripple-m2-purple-scene-work/src/scene/purple-bell-art.js` 生成私有 `build/purple-front-harness.html`。读相同 6dd HTML，原 CSS / 四键 DOM 逐字相同；只把已锁门几何、场景和前端接入旧控制作为开发试台。没有紫钟 Boss 战、真实解谜／奖励、跨岛存档，不发布；`qa/purple-front/harness-build.json` 是静态构建验证，不是浏览器测评。
- 横竖手机尺寸、真实触控穿门两向、真实敲钟、屋檐深度、暗墙与门外撤离、默认冷开和软件 Canvas 分档，仍须在世界合流 **同一锁定 SHA** 上验收。Chrome 与别卷串行，私有试台不占发布候选的时间槽。

另有 `tools/purple-front/inspect_native.cjs`（原生 Canvas 静态合成，不开 Chromium），证据 `qa/purple-front/{native-door-note-map.jpg,native-visual.json}`。390×844 样本两侧门锚都在屏内 `[195,468.47]`。用常用 700 字重规避另一 Canvas 后端将 650 解析成几百像素大字；出入口标记在迷你图原尺寸仍可辨。合流锁定时仍保留一项视觉观察：原生 Canvas 上详图底部出口图例和共振柱标签字距紧，另测 Chromium，不等同于实体手机。
