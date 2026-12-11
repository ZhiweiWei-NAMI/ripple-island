# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A057` · 海盐柠檬茶（`sea-salt-lemon-tea`）
- **所属任务与路径**：任务号 `29` · `src/content/shared/items/sea-salt-lemon-tea/`
- **制作方式**：100% 原创纯代码化 SVG 矢量图标（`icon.svg`，`128×128` 透明底，不烘死口数文字）与可编辑 TypeScript / Three.js 纸雕 3D 补给茶壶组件（`SeaSaltLemonTeaMesh.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库规范：`docs/asset-assignments-65-zh.md#task-29`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/webgl-contract.md`、`src/game/campaign-types.ts`。
  - 视觉设定对照：严格对照项目设定（矮胖八棱暖米白/海盐灰青浸涂纸雕壶身、海盐青折面壶盖与米木盖钮、左侧上翘多面米白折纸壶嘴、赭棕水平腰带与前后双竖带、正面七瓣明黄柠檬圆片徽章、背面束带扣结、上方缠砖红防烫绳的竹藤色拱形提梁及 `#FAF6EE` 暖纸白切边），**未嵌入、未采样、未打包任何参考图像素、外部位图、第三方字体或 `.glb` 模型**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零网络请求内嵌分发）。
- **职责边界确认**：仅提供纯洁高辨识度图标、可调配色/分件/骨骼/挂点（`ground`, `palmGrip`, `handleTop`, `spoutTip`, `lidTop`）、口数外观切换（`setTeaSips`，默认上限 2 口、觉醒后上限 3 口，绝不内置回血结算逻辑）、倾倒与微摆姿态（`setPourTilt` / `update`）、外部驱动视觉反馈（`setSurfaceFeedback` / `setTelegraph` / `setHitFlash` / `getSurfaceFeedback`）及幂等销毁（`dispose()`）。
