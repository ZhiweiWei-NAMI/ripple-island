# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A080` · `E16` 巨贝拱门（`shell-arch`）
- **所属任务与路径**：任务号 `40` · `src/islands/moon-shell/assets/environment/shell-arch/`
- **制作方式**：100% 原创纯代码化 TypeScript / Three.js 程序纸雕几何与骨骼蒙皮生成（`ShellArchProp.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库内部规范：`docs/asset-assignments-65-zh.md#task-40-A080`、`docs/webgl-asset-production-zh.md`、`docs/visual-inventory-zh.md`、`docs/world-plans/moon-shell.design.json#shell-arch`、`docs/webgl-contract.md`。
  - 视觉设定对照：仅继承月贝岛六大场景研究稿中上格的 11 道放射折棱珠贝巨扇造型、珠母暖白（`#FAF0DC`）/ 柔粉珠光（`#F4B8C8`）/ 贝母海沫青（`#9EE0E8`）/ 柔紫珠光（`#CBB8F0`）/ 暖纸白切边（`#FAF6EE`）虹彩色板、暖金砂岩与灰褐海礁洞门双墩（净跨 `2.04m >= 1.8m`）、白色管状珊瑚簇及暖玫瑰金托盏衬底的 `r = 0.23 m` 暖珠光（`#FFF2CC`）珍珠微光核心，**未嵌入、未采样、未打包任何参考图像素、GIF 帧、外部三维模型或第三方纹理贴图**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零外部请求内嵌分发）。
- **职责边界确认**：仅包含局部骨骼关节状态切换与平滑过渡（`'full-arch'` 完整巨贝拱门与 `'cutaway-open'` 主角穿行拱下时上层扇贝遮挡冠向后上方掀折减遮挡并保持拱脚清晰辨认，`setTransitionProgress(0..1)`）、海风呼吸与珊瑚微摆（`sampleAnimation(timeSec)`）、标准挂点（`sockets`）、导航碰撞代理（`getNavigationProxy()`，`passable: true`）、引擎驱动的表面预警/闪白接口（`setSurfaceFeedback` / `setTelegraph` / `setHitFlash`）与显式显存释放（`dispose()` 含 `skeleton.dispose()`）；零根坐标世界位移、零战斗伤害判定逻辑。

## 交叉审计回炉修复与 WebGL2 验收记录
- **单 `THREE.SkinnedMesh` 合批与预算**：`964` 三角面（`300–1,000` tris）、`15` 骨骼、`3` `THREE.FrontSide` 材质组（`0` 退化面 / `NaN` / 绕序翻转）、单 `SkinnedMesh`（`meshes = 1`）。
- **虹彩提亮、珍珠焦点与零泄漏验证**：11 道肋扇直接按粉（`#F4B8C8`）/ 紫（`#CBB8F0`）/ 青（`#9EE0E8`）交替赋柔和珠母虹彩；拱心珍珠升级为 `IcosahedronGeometry(0.23, 1)` 配 `#FFF2CC`（发光强度 `0.58 / 0.78`）及玫瑰金托盏对比；`cutEdgeMaterial` 配置 `#FAF6EE` 微自发光 `0.18` 与前倾 `+Z` 切边法线消除低角度背光发暗；无头 Chromium WebGL2 实测 `dispose()` 后 `leakedGeometries === 0`、`leakedTextures === 0`。
