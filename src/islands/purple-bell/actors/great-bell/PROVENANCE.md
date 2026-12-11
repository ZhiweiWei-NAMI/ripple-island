# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A014` · 紫钟守卫·大音钟（`great-bell`）
- **所属任务与路径**：任务号 `07` · `src/islands/purple-bell/actors/great-bell/`
- **制作方式**：100% 原创纯代码化 TypeScript / Three.js 程序几何与骨骼分件生成（`GreatBellRig.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库内部规范：`docs/asset-assignments-65-zh.md`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/webgl-contract.md`、`docs/world-plans/purple-bell-interior.design.json`。
  - 项目视觉设定对照：严格依据紫钟岛大音钟殿 Boss 战视觉规范，还原低空悬浮的烟紫×古铜青纸雕大钟剪影、双云耳镂空钟钮、淡紫莲瓣顶盖与如意云头肩带、四幅钲间流云浮雕贴片、正面菱形青玉共鸣晶核徽记、背部纵脊调音锁印、下裙口 `∞` 海浪回纹带、暖纸白切边（`#FAF6EE`）以及破防时四瓣纸壳张裂露出内部钟舌与金色共振音核的机构，**未嵌入、未采样、未打包任何参考图像素、GIF 帧、外部 `.glb`/`.blend` 模型或第三方贴图/字体**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零外部请求内嵌分发）。
- **职责边界确认**：仅包含局部骨骼关节动画、标准挂点（`sockets`）、游戏驱动的视觉预警/闪白权重接口（`setSurfaceFeedback` / `setTelegraph` / `setHitFlash`）与显式内存释放（`dispose()`）；不包含任何世界坐标位移、伤害判定、地面预警环贴花或状态机越权逻辑。
