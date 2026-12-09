# 月贝切片模块接缝 · 以晨苔 6dd22d9 为已验证输入边界

上游是原生单文件离线逻辑，锁版 SHA-256：
`6dd22d9a4b3f2376e96717f63ad69cde2d93427465c9fe34ce9fc0e990f9b325`。
固定 60Hz，世界 X 向东、Y 向南且已经投影（0.78，不再缩放 Y），速度 151 u/s，脚半径 10。960×540 只是初始基准；实际缩放根据当前 Canvas 的 CSS 宽高确定。
使用同一个可读 M2 几何核的高/低潮两个不可变实例；唯一碰撞差异是低潮石脊与它通往的隐滩。贝背折纸梯在两潮都可走。月贝不读写晨苔或其他岛的存档，不负责跨岛剧情／海面。

## 公共只读状态
`view={x,y,w,h,left,top,right,bottom,scale,screenW,screenH}`，世界已投影坐标，下游不改角色做物理。
`state={x,y,region,mode,seen,tide,bossActive,bossCleared,sealEarned,guardUnlocked,secretSeen,secretOpened,spentNodes,epoch,t}`。
`tide={phase,remaining,blend,branchOpen,egress,usedWait}`；phase 是 `high`／`low`，低潮结尾在已深入分支者撤出前 branchOpen 暂保持 true，egress=true，不会传送。
权限由逻辑核决定；前端场景消费状态即可，画面不能让可走区域失配。场域外不显示/结算任何首领效果，场门永远双向。
`bossActive` 只在实际踏入边界时为真，退回原坐标自然离开；独立状态不随最邻近地标变更。

## 场景导出（classic JS，无联网）
`globalThis.createMoonShellArt(dryLayout)` → 可选 `paintGround(ctx,view,t,state)`、`paintWorld(ctx,view,t,state)`、`getDepthSprites(view,t,state): Array<{id,y,draw(ctx)}>`、`getRoofSprites(view,t,state)`、`paintAtmosphere(ctx,view,t,state)`。
坐标契约兼容晨苔，调用时已经应用实际视口，禁止清屏或自写相机。第一层填满视口地表和海水，只负责旱路；潮面使用 `globalThis.createMoonShellTideVisual(fullLayout)` 的 `paintBase(ctx,view,t,state)`，低潮可走状态由 `state.tide.branchOpen` 决定。场景装饰不参与物理，所有可交互点和碰撞以 JSON 为准。普通前景和角色按脚底排序，盖层单独消费 `view.externalRoofPass`。

## 前端导出
`globalThis.createMoonShellFront(layout,dom)` → 可选 `camera(player,CW,CH,dt,{moving,lookX,lookY,reset})`、`tick(state)`、`hintFor(state,hint)`、`drawGround(ctx,state,view)`。
`dom={canvas,mapCanvas,roomLabel,hint,hud,tideLabel,bossHud,bossFill,externalTidePaint}` 只供前端绘制，不接受点击传送。横/竖屏都给 camera 传实测 CSS 宽高；`externalTidePaint` 只在已接独立潮面画法时启用，避免重复。
输入被逻辑层消费：左摇杆／方向键／WASD；攻 J，闪 K／空格／Shift，盾 L（没拾印时锁定），E 优先互动、无对象喝茶，H 为额外键盘茶键；手机分享晨苔四键 DOM、图标和样式，没有独立茶键。暂停只冻结游戏钟，不改坐标。

## 角色导出
`globalThis.createMoonShellActors(layout,bundle)` → 可选 `drawActor(ctx, actor, t, state):boolean` 和只读 `inspect()`。
actor 字段 `id=hero|crabking|clam|shear|frog`、`x,y,z,dirX,dirY,action,actionProgress,phase,phaseProgress,variant,hurt,powered`。
action 常用 `idle,move,telegraph,attack,recover,hit,defeat,dodge,guard`；phase 是实际战斗态，variant 是 `pinch|bubbles|tidalWave` 或空；dirX,Y 是未投影地面单位方向，+Y 是南。actionProgress 为 0–1，真实行动计时由业务层锁，画面不能取消判伤；显示失败时返回 false 使用预览几何。已支持的月贝资产清单图集是本地内联数据，不复制源参考 GIF。ATLAS 的方向为 S SE E NE N NW W SW。

构建 `tools/world/build_moon.py --base ...` 接可选 `--scene` / `--front` / `--actors`。任何其他模块可先用暂定函数名独立开发，不写正式目录或在浏览器拉取外链。
