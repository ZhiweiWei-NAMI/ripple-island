# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A037` · 退潮贝铃（`ebb-shell-bell`）
- **所属任务与路径**：任务号 `19` · `src/content/shared/items/ebb-shell-bell/`
- **制作方式**：原创可编辑 TypeScript / Three.js 纸雕 3D 挂件/道具模块（`EbbShellBellMesh.ts` + `asset.json`）。
- **正式图标来源**：`icon.svg` 原样保留 `2623a541` 的仓库已用图标（Git blob `c4bfdc039b5770a9c107cc25bf333ce6014f5e52`），未合入 PR #14 提交的不同 SVG；3D 模型与当前显示图标来源分开。
- **设计参考来源**：
  - 仓库规范：`docs/asset-assignments-65-zh.md`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`src/game/campaign-types.ts`、`src/actors/wearables.ts`。
  - 项目视觉设定对照：严格继承已批准概念设定（`assets/concept/08a-trinkets-trades-and-tea.png#row1-col2`）中的剪影比例、折纸切面、暖纸白切边（`#FAF6EE`）与配色层级，**未嵌入、未采样、未打包任何参考图像素、外部位图、第三方字体或 `.glb` 模型**。
- **本次模型许可**：`Apache-2.0`；上面的既有图标不是此 PR 提交的 SVG，不由此声明归属。
- **职责边界确认**：仅提供图标、共用外观/状态参数、局部挂点（`sockets`）、轻量风摆姿态采样（`sampleIdleSway`）、外部驱动的视觉反馈接口（`setSurfaceFeedback` / `setTelegraph` / `setHitFlash`）与内存释放（`dispose()`）；不包含任何数值结算、碰撞体积或世界位移逻辑。
