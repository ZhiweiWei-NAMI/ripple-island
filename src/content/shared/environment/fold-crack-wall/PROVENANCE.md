# A077 E13 可碎裂假墙（`fold-crack-wall`）溯源与制作合规说明

## 1. 资产归属与开源许可
- **资产编号 / 模块号 / ID**：`A077` / `E13` / `fold-crack-wall`（任务号 `39` 第一件，`src/content/shared/environment/fold-crack-wall/`）
- **所属范围与类别**：跨岛共用（`shared`）· 纸雕地形机关组件（`environment-mechanism`）
- **交付文件（5 件）**：`FoldCrackWallProp.ts`、`index.ts`、`asset.json`、`manifest.json`、`PROVENANCE.md`
- **开源许可**：`Apache-2.0`（100% 原创 TypeScript / Three.js 程序化多面体纸雕几何、骨骼铰链破墙动力学与只读导航代理，零外部纹理、网格或原画像素嵌入）

## 2. 原画对齐与结构设计
- **视觉参照**：严格对照 `assets/concept/11-interaction-states.png` 左下角两态（分叉折痕裂纹烟紫岩墙 → 破开露出深邃拱形密道与两侧地面碎石块）及 `assets/concept/05-six-location-studies.png` 右上角紫钟裂纹透光石壁。
- **门框与封堵墙芯双面折纸结构**：左右两侧与拱顶为带浅暖纸顶盖（`#F2DEC0`）及 `#FAF6EE` 暖白切边的厚重折面烟紫岩壁门框（`#7C688A` / `#695678` / `#544461`），内嵌深色尖拱密道衬腔（`#251C2F`，`aFeedbackMask = 0.0`）与拱眉折齿；中央由 5 块互锁多边形折纸岩板拼合封堵，正背面均刻有立体 Y 形分叉折痕裂槽与暖白切边。支持 `'purple-stone' | 'origami-vellum' | 'moss-rock'` 三套跨岛色盘主题切换。
- **三态与 `0..1` 铰链破墙防穿地保证**：提供 `setWallState('intact' | 'cracked' | 'breached')` 与 `setBreachProgress(0..1)`。`0` 为严丝合缝裂纹提示态；`cracked`（默认 `0.24`）岩块微张并透出内部暖金裂隙微光（`#F6BC5E`）；`1` 为中央 5 块岩板经骨骼铰链向外翻折坍落至拱门两侧地面形成碎石堆，敞开中央可通行拱洞。每块碎石均经局部凸包角点实时高度下界保护，全过程任意进度 `p ∈ [0, 1]` 所有顶点严格满足 `worldY >= 0.004 m`（零穿地）。

## 3. 工程预算与职责边界
- **双材质合批与健壮性**：共用 `surfaceMaterial`（`flatShading: true`）与 `cutEdgeMaterial`（`emissive: 0x241f1a, emissiveIntensity: 0.18` 防背光发黑）共 `2` 种材质；同骨骼静态几何经 `mergeTwoGroupGeometries` 合批；支持 `DeepPartial` 递归配置深合并与幂等 `dispose()`。
- **职责边界**：零内置破壳重击碰撞或伤害判定；`getNavigationProxy()` 随破墙进度只读返回整墙阻挡盒或左右门柱碎石阻挡盒 + 中央通行走廊盒。
