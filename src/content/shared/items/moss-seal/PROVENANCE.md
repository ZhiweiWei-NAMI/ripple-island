# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A058` · 晨苔钥印（`moss-seal`）
- **所属任务与路径**：任务号 `29` · `src/content/shared/items/moss-seal/`
- **制作方式**：100% 原创纯代码化 SVG 矢量图标（`icon.svg`，`128×128` 透明底）与可编辑 TypeScript / Three.js 多层级浮雕纸雕 3D 钥印组件（`MossSealMesh.ts` + `asset.json`，总立体厚度 `38.0 mm`）。
- **设计参考来源**：
  - 仓库规范：`docs/asset-assignments-65-zh.md#task-29`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/webgl-contract.md`、`src/game/campaign-types.ts`。
  - 视觉设定对照：严格还原五瓣树冠古金厚外框（`#D9B15F/#B58B3D`）与下方右侧双齿 `F` 形钥齿柄杆、内凹深林苔绿底盘（`#466D43/#5F8D58`）、前方层叠波浪浅苔山丘（`#76A567/#8AB878`）与立体折棱双叶嫩绿新芽（`#DCE59F/#B9CC78`）、背面古金钥匙中脊与苔芽暗纹浮雕及全周 `#FAF6EE` 暖纸白切边，**未嵌入、未采样、未打包任何参考图像素、外部位图、第三方字体或 `.glb` 模型**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零网络请求内嵌分发）。
- **职责边界确认**：仅提供纯洁高辨识度图标、可调配色/分件/骨骼（`root`, `seal_body`, `sprout_emblem`）/挂点（`ground`, `grip`, `pedestalMount`, `emblemCenter`, `keyBitTip`）、轻量呼吸微摆（`update`）、外部驱动视觉反馈（`setSurfaceFeedback` / `setTelegraph` / `setHitFlash` / `getSurfaceFeedback`）及幂等销毁（`dispose()`）；不包含任何通关钥匙解锁判定、碰撞体或存档读写逻辑。
