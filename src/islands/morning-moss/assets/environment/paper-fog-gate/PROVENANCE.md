# PROVENANCE — A079 E15 纸雾墙 (`paper-fog-gate`)

## 1. 资产身份与许可声明

- **任务号 / 资产编号**：Task 40（第一件）· `A079`（环境机关槽位 `E15`）
- **资产 ID / 名称**：`paper-fog-gate`（纸雾墙）
- **所属岛屿 / 房间**：晨苔岛（`morning-moss`）· 纸雾小径 · 机关组件（`environment-mechanism`）
- **源码路径（`sourceUrl`）**：`src/islands/morning-moss/assets/environment/paper-fog-gate`
- **源码实现方式**：100% 原创 TypeScript / Three.js 程序化纸雕几何与骨骼形变机关模块（零外部贴图、零外部模型导入、零私有参考像素内嵌）
- **许可证（License）**：`Apache-2.0`

## 2. 视觉对照来源（只读参考，未打包入产物）

1. `docs/asset-assignments-65-zh.md#task-40` & `docs/webgl-asset-production-zh.md`（机关预算：`300–1,000` tris，常规模块 `20–90 KB`）
2. `docs/visual-inventory-zh.md`（晨苔岛《纸雾小径》纸雾墙、层叠落叶堆与回风斩吹散通路设计）
3. `assets/concept/05-six-location-studies.png`（左上晨苔岛层叠折纸苔岩、暖白切边与植物造型）

## 3. 实测工程预算与门禁指标

| 指标项 | 实测数值 | 目标门禁区间 | 状态 |
| --- | ---: | --- | --- |
| 三角面数（`triangles`） | `588` | `320–620`（机关预算 `300–1,000`） | 通过 |
| 骨骼数（`bones`） | `9` | `7–11` | 通过 |
| 材质数（`materials`） | `2` | `2`（`opaquePaperMaterial` + `vellumFogMaterial`，含 `customProgramCacheKey`） | 通过 |
| 合批后网格数（`meshes`） | `8` | `≤ 9` | 通过 |
| 单趟 WebGL2 Draw Calls（`drawCalls`） | `12` | `≤ 13` | 通过 |
| 退化面 / 翻转法线 | `0 / 0` | 全朝外 CCW 绕序 | 通过 |
| 全状态全顶点最低高度（`minWorldY`） | `0.00300 m` | `≥ 0.002 m`（零穿地） | 通过 |
| `DeepPartial` 局部覆写 `NaN` 检查 | `0 NaN` | `0 NaN` + 幂等 `dispose()` | 通过 |
| 单资产 Minified Bundle（`runtimeBytes`，不含 `three`） | `21,569 B`（`21.1 KiB`） | `≤ 90 KB` | 通过 |

## 4. 状态接口、7 个标准挂点与导航代理

- **状态与动态接口**：`setFogState('dense' | 'thinning' | 'dispersed')`、`setDispersion(0..1)`、`update(dtSec)`。常态 4 层前后错落半透明描图纸雾屏（`#EEF6F5` / `#CFE4E4` + `#FAF6EE` 剪纸波浪顶边）反向微幅飘拂；随吹散度 `0 → 0.5 → 1`，雾屏向两侧界桩外卷收拢变薄，路中 3 簇暖褐/枯黄/苔绿折纸落叶堆同步被推向路边，敞开 `1.68 m` 净宽小径。
- **7 个标准挂点（`dense` 初态世界坐标，单位：米）**：
  - `ground`: `[0.0000, 0.0000, 0.0000]`
  - `fogCenter`: `[0.0000, 0.5400, 0.0000]`
  - `windTarget`: `[0.0000, 0.4800, 0.2800]`
  - `leafPileLeft`: `[-0.3400, 0.0510, 0.2200]`
  - `leafPileRight`: `[0.3600, 0.0510, -0.1800]`
  - `pathEntry`: `[0.0000, 0.0100, 0.7800]`
  - `pathExit`: `[0.0000, 0.0100, -0.7800]`
- **职责边界**：内部严禁内置回风斩碰撞检测或战斗判定；`getNavigationProxy()` 随状态只读返回左右礁石阻挡盒与中央通道通行状态（`dense/thinning` 为阻挡，`dispersed` 为畅通）。
