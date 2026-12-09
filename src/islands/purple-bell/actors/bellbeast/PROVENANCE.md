# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A006 钟壳兽`（`bellbeast` / 战役外观标识 `bell-shell`）
- **所属任务号与目录**：任务号 `03` · `src/islands/purple-bell/actors/bellbeast/`
- **所属岛屿与分类**：紫钟岛（`purple-bell`）· 杂兵（`mob`）

## 1. 创作方式与原创性声明

本目录下的全部文件（`BellbeastRig.ts`、`index.ts`、`asset.json`、`manifest.json`、`PROVENANCE.md`）均为 **100% 纯代码原创的 TypeScript / Three.js 程序化折面纸雕几何与骨骼动画实现**：

1. **零外部资源嵌入**：未导入、未转换、未内嵌任何第三方 `.glb` / `.gltf` / `.obj` / `.fbx` 模型、任何外部贴图或音频字节，亦未将任何概念设计图、私有参考 GIF 或图集像素烘焙或 Base64 编码进源码与配置中。
2. **零运行时网络请求**：不含任何外部 CDN、远程 URL 或动态加载逻辑，完全符合单 HTML 离线运行规范。
3. **视觉设计依据**：仅依据本仓库公开设计规范（`docs/asset-assignments-65-zh.md`、`docs/monster-roster.json#bellback`、`docs/visual-production-spec-v2.1-zh.md`、`docs/webgl-asset-production-zh.md`）与项目概念设定中的体块比例、色板与动作特征独立编写三维顶点、法线、顶点色与骨骼权重。

## 2. 接口契约与职责边界

- **双接口 100% 兼容**：
  - 独立组件接口：导出 `BellbeastRig`、`createBellbeastRig`、`COMPASS_YAW_RAD`、`assetSpec`、`manifest`，支持 8 方向朝向、8 段标准动作（`idle`、`move`、`turn`、`charge`〔兼容 `telegraph`〕、`attack`、`hit`、`recover`、`defeat`）、10 个语义挂点以及 `setTelegraph(weight)` / `setHitFlash(weight)` / `setSurfaceFeedback({ telegraph, hitFlash })`。
  - 主分支原生战役适配器契约（`ripple.actor/v1`）：导出 `ACTOR_ADAPTER_ABI`、`bellbeastActor`（`look: 'bell-shell'`）与 `createBellbeastAdapter(entityId)`，使用单 `THREE.SkinnedMesh` 双材质组合批（每实例仅 `2` 次 Draw Call）并挂载 `moss.foe.<entityId>.{strike,weak,head,ground}` 四个物理锚点，通过 `verifyActor` 校验。
- **动作归素材，伤害归游戏**：源码仅负责局部骨骼形变、正/侧/背立体折面遮挡、脚底 `y = 0` 触地支撑以及外部权重驱动的预警/受击着色反馈；不含世界坐标位移篡改、地面冲击环网格、碰撞体或伤害判定逻辑；`dispose()` 完整释放 `Skeleton`、几何缓冲与材质。

## 3. 开源许可证

本素材源码与参数配置遵循仓库主线 **Apache-2.0** 许可证发布与再分发。
