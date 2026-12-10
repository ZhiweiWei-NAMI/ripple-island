# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A083 · E19` 紫钟共振柱（`resonance-pillar`）
- **所属任务与路径**：任务号 `42` · `src/islands/purple-bell/assets/environment/resonance-pillar/`
- **制作方式**：100% 原创纯代码化 TypeScript / Three.js 程序折纸几何与骨骼蒙皮生成（`ResonancePillarProp.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库内部规范：`docs/asset-assignments-65-zh.md`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/world-plans/purple-bell-interior.design.json`。
  - 视觉设定对照：严格对照 `assets/concept/05-six-location-studies.png` 右上紫钟地牢八棱烟紫石柱造型，还原高 `1.85 m` 宽阶梯石础（`#5D516B`）、竖向音槽与 `#FAF6EE` 暖纸白切边浮雕烟紫八棱柱身（`#7C6A8B` / `#9281A0`）、铜金箍环（`#D0B276`）、柱顶四角镂空石龛内悬浮八面紫青/暖金音晶核心及底座双层谐振波环；**未嵌入、未采样、未打包任何参考图像素、外部 `.glb`/`.blend` 模型或第三方贴图**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零外部请求内嵌分发）。
- **第二轮审计闭环与实测工程指标**：
  - **单 `THREE.SkinnedMesh` 合批预算**：实测 `880` 三角面（`300–1,000` 区间内）、`11` 根 `THREE.Bone`、`3` 材质（`surfaceMaterial` + `#FAF6EE` `cutEdgeMaterial` + `emissiveMaterial`，全部 `THREE.FrontSide` 外向法线，`0` 退化面 / `0` NaN / `0` 绕序翻转）、`meshes = 1`。
  - **状态复位与防穿地/零泄漏**：`setState()` 显式重置 `transitionProgress = 1.0`；`damped` 态波环高度收敛至 `-0.002` 确保全状态蒙皮最低点 `minY >= 0.000 m`；`dispose()` 调用 `this.skeleton?.dispose()` 确保 WebGL2 `leakedGeometries === 0` 且 `leakedTextures === 0`；提供精确圆柱碰撞代理（`r = 0.48 m, h = 1.85 m`），零根位移、零战斗伤害逻辑。
