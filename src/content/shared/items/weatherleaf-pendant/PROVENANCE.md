# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A041` · 晴雨草挂坠·真（`weatherleaf-pendant`）
- **所属任务与路径**：任务号 `21` · `src/content/shared/items/weatherleaf-pendant/`
- **制作方式**：100% 原创纯代码化 SVG 矢量图标（`icon.svg`，128×128）与可编辑 TypeScript / Three.js 纸雕 3D 挂件/道具模块（`WeatherleafPendantMesh.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库规范：`docs/asset-assignments-65-zh.md`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`src/game/campaign-types.ts`、`src/actors/wearables.ts`。
  - 项目视觉设定对照：严格继承已批准概念设定（`assets/concept/08a-trinkets-trades-and-tea.png#row2-col2`）中的剪影比例、折纸切面、暖纸白切边（`#FAF6EE`）与配色层级，**未嵌入、未采样、未打包任何参考图像素、外部位图、第三方字体或 `.glb` 模型**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零网络请求内嵌分发）。
- **职责边界确认**：仅提供图标、共用外观/状态参数、局部挂点（`sockets`）、轻量风摆姿态采样（`sampleIdleSway`）、外部驱动的视觉反馈接口（`setSurfaceFeedback` / `setTelegraph` / `setHitFlash`）与内存释放（`dispose()`）；不包含任何数值结算、碰撞体积或世界位移逻辑。
