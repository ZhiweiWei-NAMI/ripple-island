# A006 钟壳兽 (`bellbeast`) — 素材溯源与合规声明 (PROVENANCE)

- **资产编号与标识**：`A006` · `bellbeast`（紫钟岛杂兵 · 钟壳兽）
- **目标路径**：`src/islands/purple-bell/actors/bellbeast/`
- **作者 / 制作方**：`gemini-collaborator`
- **许可证**：`Apache-2.0`（与主仓库 `ZhiweiWei-NAMI/ripple-island` 开源协作协议一致，可自由内嵌至单文件离线 `dist/ripple-islands.html` 再分发）

## 1. 视觉参考与原创边界

1. **内部设计规范参考**（仅作造型比例、色彩拾取与友敌剪影区分对照，**零像素、零贴图、零外部网格或二进制块嵌入**）：
   - `docs/monster-roster.json`（钟壳兽：折面紫石钟壳、顶部金色裂纹、抬壳蓄力、原地踩地与收招明显停顿）
   - `docs/visual-production-spec-v2.1-zh.md` & `docs/webgl-asset-production-zh.md`（杂兵预算：`400–1,200 tris`、`8–18` 动骨、`≤ 2` 材质，`runtimeBytes: 39345`）
   - `assets/concept/03-ten-monster-concepts.png` 上排第 5 只怪物（一体化水密十棱三段折面烟紫石古钟重壳、`6.5mm` 精致暖纸白切边锯齿外翻钟裙、前檐倒 V 拱口与低垂护尾后檐、紧贴穹顶 5 片中央折棱扁平折纸金瓣星冠与无缝流淌而下的 5 道放射金裂纹、前檐阴影下无嘴双竖眼圆石小头、四只带 `7.5mm` 立体五边折面石趾块的同轴粗壮石象足）
   - `assets/concept/09-six-npc.png` 左下「音痴钟壳兽」NPC（核对友敌剪影分流：NPC 为双足直立、露圆润浅色肚皮与围巾、弯眼张口憨笑并持音叉；敌方 `bellbeast` 为低重心四足重甲古钟石兽、无嘴竖眼缩于倒 V 前檐阴影下、五瓣金星冠配放射金裂纹）
2. **标杆接口对齐与工程加固**：
   - 完整兼容 `origin/work/morning-moss-moss-hopper` 分支 `src/islands/morning-moss/actors/moss-hopper/` 的 TypeScript 模块导出签名、JSON Schema（`ripple.webgl-actor-asset.v1` / `ripple.asset-manifest.v1`）与双材质 `onBeforeCompile` 着色器反馈机制，支持 `DeepPartial<BellbeastAssetSpec>` 递归合并、`customProgramCacheKey` 管线缓存共享、全几何体零冗余 `uv` 属性、幂等 `dispose()`，并提供 `setTelegraph(weight)`、`setHitFlash(weight)`、`getSurfaceFeedback()` 便捷接口。

## 2. 职责隔离与安全合规核查

- **零外部依赖**：仅依赖项目运行时已有的 `three` 核心库，无任何外部 `.glb`、`.png`、`.webp`、网络请求或 Blender 运行时依赖。
- **战斗与世界逻辑解耦**：内部不包含伤害判定、碰撞盒、地面预警环/冲击环网格或 `root.position` 世界坐标位移；`uTelegraph`（`#FF8826`）与 `uHitFlash`（`#FFFDF7`）初始值恒为 `0`，完全交由外部战斗与特效系统驱动。
- **资源释放**：`dispose()` 显式销毁实例持有的全部 `THREE.BufferGeometry` 并清空持有数组（幂等可重入），同时释放双材质（`surfaceMaterial`、`cutEdgeMaterial`）。
