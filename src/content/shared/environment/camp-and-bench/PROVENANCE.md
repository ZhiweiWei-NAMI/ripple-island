# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A075` · `E11` 营火／长椅（`camp-and-bench`）
- **所属任务与路径**：任务号 `38` · `src/content/shared/environment/camp-and-bench/`
- **制作方式**：100% 原创纯代码化 TypeScript / Three.js 程序纸雕几何与骨骼分件生成（`CampAndBenchProp.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库内部规范：`docs/asset-assignments-65-zh.md`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/webgl-contract.md`、`src/islands/contract.ts`。
  - 项目视觉设定对照：严格参照 `assets/concept/05-six-location-studies.png` 中的码头／工坊暖木纸雕家具造型与 V2.1 色板规范，构建双层暖木座板观海休整长椅（含砖红 `#C85A48` 折纸坐垫与左端 `#FAF6EE` 折纸小飞机信物）及五石围合折纸营火堆（焦木交叉柴堆、五角炭灰底座、三层折纸火焰与跃升火星），全件层叠边缘均采用 `#FAF6EE` 暖纸白切边材质，**未嵌入、未采样、未打包任何参考图像素、GIF 帧、外部 `.glb`/`.blend` 模型或第三方贴图/字体**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零外部请求内嵌分发）。
- **职责边界确认**：仅包含单 `THREE.SkinnedMesh` 局部骨骼姿态与发光状态切换（`setState`、`setTransitionProgress`、`sampleAnimation`、`sampleState`、`sampleClip`）、标准挂点（`sockets`）、统一顶层契约的局部／世界碰撞与导航代理（`getCollisionProxies`、`getNavigationProxy`，含 `state`、`passable: false`、`footColliders`、`walkableCorridor`）及显式显存回收（`dispose()` 含 `skeleton.dispose()`）；不包含任何硬编码回血、存档触发、伤害判定或越界修改公共引擎状态逻辑。

## 实机工程与渲染核验记录
- **单 `THREE.SkinnedMesh` 合批与预算**：`296` 三角面（满足 `30–300 tris` 预算：纸雕主面 `153` tris、`#FAF6EE` 暖白切边 `120` tris、动态火焰/炭火发光层 `23` tris）、`10` 骨骼、`3` 材质组（`<= 3`）、单 `SkinnedMesh`（`meshes = 1`，`3` Draw Calls）、`esbuild` 最小化打包不动点运行时增量 `25311 B（24.7 KB）`（与 `manifest.json` `runtimeBytes` 零字节误差对齐）（满足常规环境模块 `20–90 KB` 目标）。
- **几何完整性与贴地稳定性**：全顶点蒙皮权重和 `1.0`（`badWeights = 0`），退化三角面 `0`，法线异常 `0`，绕序反转 `0`；在 `lit`、`ember` 及 `transitionProgress ∈ [0, 1]` 全时段采样下蒙皮包围盒最低点 `minY = 0.0000 m`（零穿地），根节点零世界位移漂移，`dispose()` 后 WebGL2 `leakedGeometries = 0`、`leakedTextures = 0`。
- **碰撞／导航代理与类型校验**：提供 4 组与 `IslandSpace['colliders']` 兼容的圆柱碰撞体、2 组 OBB 盒代理、统一 `footColliders` 与 `walkableCorridor`、`kind: "rest"` 交互标记及满足 `r = 0.32 m` 角色无遮挡接近的入座点 `sitApproachXZ`；已通过严格 `tsc --noEmit` 零报错校验与无头 Chromium WebGL2 四视图渲染验收。
