# 月贝岛 · 双干路环的独立场景

以 `moon-shell.design.json` 为坐标唯一来源。原创矢量折贝、浅蓝灰层岩、暖砂纸、珊瑚岸桩；不从晨苔景物换色，也不贴入整张概念图。

- 沙洲集市是暖帆棚、地面刻贝与码头绳结；回音洞用青灰贝拱，内环平台有更高更大的白金贝背。
- 低潮侧袋位于主干路海侧；干岩有连续淡金石槽，两环任何潮态都维持 100% 相同地形。辽阔水域的离礁是不可通行装饰。真潮湿、奖励和相关开关由玩法负责，不是在美术层做物理。
- 拍浪浅滩的西口用双珊瑚桩，与贝梯支路不同。橙色预警需要的中心舞台不放暖红大图饰，场内不画短雨。西口、角色、移动/攻击和结算行为都必须等真实运行时。
- 折贝上盖与脚底遮挡层可分交前端，不能用装饰盒做碰撞盒。

## 对接约定

`globalThis.createMoonShellArt(map)` 载入 Classic JS。传真实世界坐标、t 秒、视口 `{x,y,w,h}` 或 `{left,top,right,bottom}`，无新增缩放/坐标。四层和晨苔一致：`paintGround`、`paintWorld`、`getDepthSprites`、`paintAtmosphere`。排序用地面 y。若前端显式使用 `getRoofSprites`，调用 `getDepthSprites` 时传 view.externalRoofPass=true（避免重复上盖）。独立上盖携 fadeBounds、fadeAlpha。外层传 `{tideLevel,phase,secretOpen,shortRain}` 或调用 `setVisualState`；未提供真实态时只显示默认静态潮位。

首屏直接画矢量，不分配整幅大 Canvas。可见景物以 256px 方格异步排队，每格底层、路径、细节三段分开；待看块最多 22 个，保存 RGBA 约 5.5 MiB，不计渲染器副本。暖帧只贴已有的可见块。尚未烘的可见块先画矢量底，队列中的离屏块移除。细节迟到不影响通路，用户坐标不受渲染影响。

## 审阅与复现

- `qa/moon-scene/moon-world-1x.webp` 是 1780×1300 同尺度地图画面。
- `moon-market.webp`、`moon-dry-lane.webp`、`moon-shell-terrace.webp`、`moon-echo-under-shell.webp`、`moon-secret-backfold.webp`、`moon-low-tide-pocket.webp`、`moon-high-tide-pocket.webp`、`moon-arena-gate.webp`、`moon-arena-dry-refuge.webp` 是 960×540 试摆镜头。用已提交角色图集让站位可读，代表性 HUD 与橙预警明确标注非实战；不是游戏过程。
- `moon-scene-audit.json` 是 native CPU Canvas 遮罩/潮位/缓存阶段与构建日志；`moon-browser-audit.json` 如存在则另外验证离线 Chromium 无异常、分层输出和实测调用时序，不是实体手机帧率。浏览器定位图用站位针，不冒充已上角色。
- `node tools/scene/render-moon-shell.cjs path/to/moon-shell.design.json assets/runtime/hero` 重建画面（需要 `@napi-rs/canvas`）。
- `node tools/scene/browser-moon-shell.cjs path/to/moon-shell.design.json` 独立浏览器回归（需要 Playwright 和已安装 Chromium；也可用 `RIPPLE_CHROMIUM` 指定实际可运行的浏览器，`RIPPLE_SOFTWARE_2D=1` 限定云验收旗标）。

门洞的真实前端可见性、后续关卡首开及碰撞走通，等玩法接相同 JSON 后另验收。
