# 晨苔岛 M2 · 四层场景

使用同一冻结 M2 地图，直接绘制箱庭环线 1600×1200。所有形状、纹理、明暗与动态均为原创 Canvas 2D 代码；概念板只用于配色与纸雕造型，不是背景图。地形物理、角色与交互仍由游戏负责。不可达的离岸岩丘均隔水，不是隐藏桥或可通行台阶。

| 位置 | 识别物 |
| --- | --- |
| 码头营地 | 铜箍系泊木桩、刻鱼旧木排、折纸棚 + 海风暖旗；船和阿壳由运行时画 |
| 苔林广场 | 圆形六瓣风向苔纹、两侧深浅松冠 |
| 纸雾小径 | 紫灰折纸门与纸签、琥珀/紫色小径镶边 |
| 瀑布密室 | 岩檐、暗洞钥印色、垂水后的浅绿台；水帘单独遮挡，但不是门或传送 |
| 苔冠斗场 | 唯一西口双岩柱、石段苔壁、战斗地面低对比冠纹；砂地中心足够清楚地呈现橙色预警 |

## 接口

`src/scene/morning-moss-art.js` 是一个 Classic JS 模块，无包、无外链。在世界数据读取后调用 `globalThis.createMorningMossArt(map)`，传入未改写的 `ripple.world-layout.v1` 晨苔岛地图。

- `paintGround(ctx, view, t)`：世界单张 1600×1200 静态缓存，截取可见范围。海洋、沿岸深浅、岩崖、草地、宽路、地板、两个浅水区、交互所在底板都在这里。
- `paintWorld(ctx, view, t)`：水面小光纹与水池反光，在战斗地面预警前画。
- `getDepthSprites(view, t)`：每项 `{y, id, draw(ctx)}`，和玩家/NPC/敌方按真实世界地面 `y` 排序。多数树、岩、栏杆已经缓存，只有水帘和纸布需要实时重绘；视口裁剪后返回角色叠层。瀑布的排序 `y=251`。
- `paintAtmosphere(ctx, view, t)`：纸雾淡层，绘制前排除斗场区域。不会画透明色块覆盖全屏或把暖色预警洗白。

`ctx` 已经是世界坐标，`t` 以秒计。视口支持 `{x,y,w,h}` 以及 `left/top/right/bottom` 别名，不重新投影轴。轮廓计算使用地图 `yScale=.78` 的地面距离，最终沿原世界画布绘制。

## 本地复现和验收

用当前 M2 世界构建器加上 `--scene src/scene/morning-moss-art.js` 生成离线单文件 HTML。将该 HTML 作为首个参数传给 `node tools/scene/render-scenes.cjs path/to/m2.html`；使用 Playwright Chromium。截图脚本可选 `RIPPLE_CHROMIUM` 或 `RIPPLE_SPARTICUZ_MODULE` 指定现有浏览器，无游戏资源网络请求。云 Chromium 截图强制软件 Canvas 2D 以避免该虚拟显卡读回不稳定；不能外推为实体手机帧率。全世界同尺度渲染只检查美术层，另保存同一单文件内实际按键走动的视口截图，不能替代独立的路环/战斗/存档验收。

仅上传 `src/scene`、`tools/scene`、本说明与 `qa/scene` 下压缩彩图及 JSON。原始 PNG、参考图和临时浏览器文件不入库。
