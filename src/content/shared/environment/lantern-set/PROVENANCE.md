# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A076` · `E12` 灯具群（`lantern-set`）
- **所属任务与路径**：任务号 `38` · `src/content/shared/environment/lantern-set/`
- **制作方式**：100% 原创纯代码化 TypeScript / Three.js 程序纸雕几何与骨骼分件生成（`LanternSetProp.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库内部规范：`docs/asset-assignments-65-zh.md`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/webgl-contract.md`、`src/islands/contract.ts`。
  - 项目视觉设定对照：严格参照 `assets/concept/05-six-location-studies.png` 中晨苔码头 L 形悬臂木挂灯、赤枫廊下暖灯与风灯石阶错落纸灯群造型，构建高／中／矮三级错落纸灯群（1.44m 高挑臂六角主挂灯配砖红 `#C85A48` 风签、0.98m 斜挑五角副挂灯配蜜金 `#E9C477` 风签、0.42m 矮石座四角引路纸灯），挑臂、斜撑、石座切口、宝塔灯檐及风签均配置 `#FAF6EE` 暖纸白切边，**未嵌入、未采样、未打包任何参考图像素、GIF 帧、外部 `.glb`/`.blend` 模型或第三方贴图/字体**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零外部请求内嵌分发）。
- **职责边界确认**：仅包含单 `THREE.SkinnedMesh` 局部多级钟摆骨骼动画与明暗切换（`setState`、`setTransitionProgress`、`sampleAnimation`、`sampleState`、`sampleClip`、`setLightingState`、`setBreezeStrength`）、三级光源挂点采样（`getLightSamples`）、统一顶层契约的仅底座阻挡而挑檐下方可通行的碰撞与导航代理（`getCollisionProxies`、`getNavigationProxy`，含 `state`、`passable: true`、`footColliders`、`walkableCorridor`）及显式显存回收（`dispose()` 含 `skeleton.dispose()`）；不包含任何越界状态机修改或外部资源请求。

## 实机工程与渲染核验记录
- **单 `THREE.SkinnedMesh` 合批与预算**：`266` 三角面（满足 `30–300 tris` 预算：纸雕木石结构面 `124` tris、`#FAF6EE` 暖白切边 `112` tris、动态灯罩发光层 `30` tris）、`10` 骨骼、`3` 材质组（`<= 3`）、单 `SkinnedMesh`（`meshes = 1`，`3` Draw Calls）、`esbuild` 最小化打包不动点运行时增量 `26605 B（26.0 KB）`（与 `manifest.json` `runtimeBytes` 零字节误差对齐）（满足常规环境模块 `20–90 KB` 目标）。
- **几何完整性与贴地稳定性**：地面石座绑定于 `root_ground`，木杆枢轴置于石座顶面（`y = 0.13 m / 0.11 m`），全顶点蒙皮权重和 `1.0`（`badWeights = 0`），退化三角面 `0`，法线异常 `0`，绕序反转 `0`；在 `lit`、`unlit`、`breeze` 及 `transitionProgress ∈ [0, 1]` 全周期摆动采样下 `minY = 0.0000 m`（零穿地），风签尾端摆幅达 `0.2269 m`，`dispose()` 后 WebGL2 `leakedGeometries = 0`、`leakedTextures = 0`。
- **碰撞／导航代理与类型校验**：遵循 `world.ts` 仅底座碰撞规范（3 组石座圆柱碰撞体 + 挑檐上方 `passableOverhead: true` 标记，顶层 `passable: true` 且悬灯下方净空 `>= 0.72 m`）；已通过严格 `tsc --noEmit` 零报错校验与无头 Chromium WebGL2 四视图渲染验收。
