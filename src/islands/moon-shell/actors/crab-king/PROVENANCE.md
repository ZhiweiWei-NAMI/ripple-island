# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A013` · 潮壳王·拍浪蟹（`crab-king`）
- **所属任务与路径**：任务号 `07` · `src/islands/moon-shell/actors/crab-king/`
- **制作方式**：100% 原创纯代码化 TypeScript / Three.js 程序几何与骨骼分件生成（`CrabKingRig.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库内部规范：`docs/asset-assignments-65-zh.md`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/webgl-contract.md`、`docs/world-plans/moon-shell.design.json`。
  - 项目视觉设定对照：仅继承已批准项目参考（月贝岛拍浪浅滩 Boss 战与友敌螃蟹生态对比视觉规范）中的宽大扁壳锯齿侧缘、蜜金暖沙层叠折纸色板、暖纸白切边（`#FAF6EE`）、白锯齿内刃双巨螯与破防掀壳弱点结构，**未嵌入、未采样、未打包任何参考图像素、GIF 帧、外部 `.glb`/`.blend` 模型或第三方贴图/字体**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零外部请求内嵌分发）。
- **职责边界确认**：仅包含局部骨骼关节动画、标准挂点（`sockets`）、游戏驱动的视觉预警/闪白权重接口（`setSurfaceFeedback` / `setTelegraph` / `setHitFlash`）与显式内存释放（`dispose()`）；不包含任何世界坐标位移、伤害判定、地面预警贴花或状态机越权逻辑。
