# A078 E14 瀑布与水帘入口（`waterfall-entry`）溯源与制作合规说明

## 1. 资产归属与开源许可
- **资产编号 / 模块号 / ID**：`A078` / `E14` / `waterfall-entry`（任务号 `39` 第二件，`src/islands/morning-moss/assets/environment/waterfall-entry/`）
- **所属岛屿与类别**：晨苔岛（`morning-moss`）· 纸雕地形机关组件（`environment-mechanism`）
- **交付文件（5 件）**：`WaterfallEntryProp.ts`、`index.ts`、`asset.json`、`manifest.json`、`PROVENANCE.md`
- **开源许可**：`Apache-2.0`（100% 原创 TypeScript / Three.js 程序化海岸苔崖、蒙皮折纸水帘、剪纸浪花与只读导航代理，零外部纹理、网格或原画像素嵌入）

## 2. 原画对齐与结构设计
- **视觉参照**：严格对照 `assets/concept/11-interaction-states.png` 中下两态（多层垂苔海岸岩洞 + 青蓝白折纸瀑布水帘 + 底部圆弧白纸浪花 → 水帘向左斜向导流收束，完整敞开右侧深色拱形密室与内部四叶草基座）及 `assets/concept/05-six-location-studies.png` 左上角晨苔瀑布洞穴。
- **垂苔崖壁拱洞与密室凹腔**：左右与拱顶为多面体海岸岩壁（`#85707F` / `#6D5969` / `#A88F9C`），覆有垂挂圆瓣绿苔草皮裙边（`#8DB460` / `#6FA86E` / `#4A7A4E` + `#FAF6EE` 暖白切边）及三叶纸草簇，下方为带剪纸水纹的浅青水潭与右岸苔滩巨石；拱洞内部为深色密室凹腔（`#261E2A`，`aFeedbackMask = 0.0`）、干燥抬升基座及可按需显隐的四叶草纸雕标识（`setAlcoveEmblemVisible`）。
- **5 条分层蒙皮水帘与水帘拨开形变**：洞前挂载由 5 根水帘骨骼驱动的 5 条分层青蓝（`#58B4C4` / `#7FD0DC` / `#2E7D8F`）与暖纸白（`#FAF6EE`）纵向折纸水帘条带（合批为单件 `SkinnedMesh`）及两组圆弧白纸浪花云团。提供 `setCurtainState('closed' | 'parted')`、`setPartProgress(0..1)` 与 `update(dtSec)`：`0 = closed` 宽幅水帘完全遮蔽洞口；`1 = parted` 水帘中膝与落水脚向左侧斜向折曲收束入左浪花团（全程水帘底端稳落水潭面、全部顶点 `worldY >= 0.002 m`），清晰露出中央与右侧密室洞口。

## 3. 工程预算与职责边界
- **双材质合批与健壮性**：严格使用 `surfaceMaterial` 与 `cutEdgeMaterial`（含 `emissive: 0x241f1a` 暖底色防切边发黑）共 `2` 种材质，`5` 个 Mesh、`10` 个 Draw Calls；`SkinnedMesh` 绑定后显式更新 `boundingBox` / `boundingSphere`；支持 `DeepPartial` 递归深合并与幂等 `dispose()`。
- **职责边界**：零内置宝箱掉落、碰撞触发或游戏存档副作用；`getNavigationProxy()` 随水帘开合只读返回岩壁阻挡、水帘阻挡与密室入口通行走廊。
