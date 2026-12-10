# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A079` · `E15` 纸雾墙（`paper-fog-gate`）
- **所属任务与路径**：任务号 `40` · `src/islands/morning-moss/assets/environment/paper-fog-gate/`
- **制作方式**：100% 原创纯代码化 TypeScript / Three.js 程序纸雕几何与骨骼蒙皮生成（`PaperFogGateProp.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库内部规范：`docs/asset-assignments-65-zh.md#task-40-A079`、`docs/webgl-asset-production-zh.md`、`docs/visual-inventory-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/webgl-contract.md`。
  - 视觉设定对照：仅继承晨苔岛定稿视觉规范中的覆苔折纸界石柱（`#6D6673` 岩柱、`#749E66` 层叠苔冠、`#FAF6EE` 暖纸白切边、外侧 `|x| >= 1.72 m` 覆苔矮石墩）与中央 5 层（`y = 0.34..1.40 m`）交错起伏毛边纸雾条带（暖米白 `#E7E4D2`、雾苔青 `#B8C8B4`、`#FAF6EE` 模切纸边），**未嵌入、未采样、未打包任何参考图像素、GIF 帧、外部三维模型或第三方纹理贴图**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零外部请求内嵌分发）。
- **职责边界确认**：仅包含局部骨骼关节状态过渡（`'dense-blocking'` / `'wind-parting'` / `'dispersed-open'` 及 `setTransitionProgress(0..1)`）、纸带柔波微摆（`sampleAnimation(timeSec)`）、标准挂点（`sockets`）、导航碰撞代理（`getNavigationProxy()`）、引擎驱动的表面预警/闪白接口（`setSurfaceFeedback` / `setTelegraph` / `setHitFlash`）与显式显存释放（`dispose()` 含 `skeleton.dispose()`）；零根坐标世界位移、零战斗伤害判定逻辑。

## 交叉审计回炉修复与 WebGL2 验收记录
- **单 `THREE.SkinnedMesh` 合批与预算**：`960` 三角面（`300–1,000` tris）、`26` 骨骼、`3` `THREE.FrontSide` 材质组（`0` 退化面 / `NaN` / 绕序翻转）、单 `SkinnedMesh`（`meshes = 1`）。
- **零穿模与零泄漏验证**：底层纸带提升至 `y = 0.34 m` 避开柱础环边，外卷参数收紧为 `rootCurlYawRad: 1.02`、`tipCurlYawRad: 1.08`、`scrollTightenScaleX: 0.72`、`tipTightenScaleX: 0.74`，外侧覆苔矮石墩移至 `|x| >= 1.72 m, z = -0.08 m`；无头 Chromium WebGL2 实测 `dispose()` 后 `leakedGeometries === 0`、`leakedTextures === 0`。
