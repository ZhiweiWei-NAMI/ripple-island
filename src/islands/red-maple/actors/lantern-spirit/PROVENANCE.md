# PROVENANCE — A009 灯笼灵 (`lantern-spirit`)

## 1. 资产身份与许可声明

- **任务号 / 资产编号**：Task 05（第一件）· `A009`
- **资产 ID / 名称**：`lantern-spirit`（灯笼灵）
- **所属岛屿 / 类别**：赤枫岛（`red-maple`）· 杂兵（`mob`）
- **目标路径**：`src/islands/red-maple/actors/lantern-spirit/`
- **源码路径（`sourceUrl`）**：`src/islands/red-maple/actors/lantern-spirit`
- **源码实现方式**：100% 原创 TypeScript / Three.js 程序化几何与关节动画模块（零外部贴图、零外部模型导入、零私有参考像素或概念原图内嵌）
- **许可证（License）**：`Apache-2.0`（与仓库主工程一致，可直接静态编译入单文件离线 `dist/ripple-islands.html`）

## 2. 视觉对照来源（只读核对，未打包入产物）

1. `docs/asset-assignments-65-zh.md`（任务 05 分派与交付边界规范）
2. `docs/webgl-asset-production-zh.md` & `docs/webgl-contract.md`（杂兵预算：400–1,200 tris、8–18 骨骼、≤2 材质、50–120 KB 增量上限，脚底原点 `y = 0`）
3. `docs/visual-production-spec-v2.1-zh.md` & `docs/world-plans/red-maple.design.json`（赤枫岛蒸汽枫泉与落叶迷廊生态设定）
4. `assets/concept/03-ten-monster-concepts.png`（下排左三：赤枫横折纸棱圆润纸灯笼、2.5D 俯视清晰可见的上下双浅金黄箍带、宽矮折面单层微倒角木顶盖与竖立圆拱提环、左侧 `-X` 硬朗三平面折纸 Z 字闪电符纸飘带、正面占灯高约 `60%` 的丰满水滴四瓣花剪纸贴片、宽厚钟形三折面分趾紫灰折纸短靴）
5. `origin/work/morning-moss-moss-hopper`：`src/islands/morning-moss/actors/moss-hopper/`（`DeepPartial` 递归参数合并、`customProgramCacheKey` 着色器缓存与 JSON 契约基准）

## 3. 实测工程预算与结构指标（v2 回炉修复审计）

| 指标项 | 实测数值 | 规范预算 / 门禁区间 | 状态 |
| --- | ---: | --- | --- |
| 三角面数（`triangles`） | `1,038` | `400–1,200`（建议 `700–1,050`） | 通过 |
| 骨骼数（`bones`） | `14` | `8–18` | 通过 |
| 材质数（`materials`） | `2` | `≤ 2`（`surfaceMaterial` + `cutEdgeMaterial`，均带 `customProgramCacheKey`） | 通过 |
| 合批后网格部件数（`meshes`） | `9` | `≤ 10`（同骨骼静态双材质 `BufferGeometry` 合批 + `clearGroups()`） | 通过 |
| 单趟 WebGL2 Draw Calls（`drawCalls`） | `13` | `≤ 13` | 通过 |
| 飘带 8 动作×25 帧最小归一化椭球半径（`minEllipR`） | `1.0906` | `≥ 1.04`（全动作 400 姿态零穿入灯身） | 通过 |
| 飘带全帧最低世界高度（`minWorldY`） | `0.2172 m` | `≥ 0.008 m`（零穿地；非靴部件最低 `0.0800 m`，靴底严贴 `0.0000 m`） | 通过 |
| `DeepPartial` 递归合并 `NaN` 校验 | `0 NaN` | 部分覆写 `{ clips: { idle: { durationSec: 2.0 } } }` 全动作零 `NaN` | 通过 |
| 单资产 Minified Bundle（`runtimeBytes`，不含 `three`） | `44,059 B`（`43.0 KiB`） | `≤ 120 KB` | 通过 |

### 14 根骨骼层级与 9 个合批网格分布

- `root_ground` `[0, 0, 0]`（世界地面脚底旋转原点）
  - `body_lift` `[0, 0.308, 0]`（躯干起伏、俯仰与侧倾中心）
    - `lantern_squash` `[0, 0, 0]` → `part_lantern_body`（合批：横折纸棱灯身 `pleatAmplitude = 0.0038 m` + 背面叠缝与双金扣 + 正面球面测地线浮贴丰满四瓣花剪纸贴片，2 groups）
      - `front_emblem` `[0, 0, 0.228]`（正面面板参考骨骼，保持 14 骨骼契约兼容）
    - `top_cap` `[0, 0.172, 0]` → `part_top_cap`（宽矮折面单层微倒角枣木顶盖，1 group）
      - `hang_ring` `[0, 0.038, 0]` → `part_hang_ring_arch`（竖立多面体圆拱提环，`defeat` 倾角夹紧 `≤ 0.76 rad` 零穿盖，1 group）
      - `ribbon_1` `[-0.136, 0.018, -0.018]` → `part_ribbon_seg_1`（随 `radialAvg` 同步外移的首节水平外张折面，1 group）
        - `ribbon_2` `[-0.106, -0.022, -0.022]` → `part_ribbon_seg_2`（陡斜下折中段折面，1 group）
          - `ribbon_3` `[-0.046, -0.106, 0.014]` → `part_ribbon_seg_3`（向外翻出宽斜切尾折面，1 group）
    - `bottom_collar` `[0, -0.172, 0]` → `part_bottom_collar`（合批：深紫褐底圈 + 背面暗紫折纸小尾结，2 groups）
    - `hip_l` `[-0.102, -0.184, 0.008]` → `foot_l` `[0, -0.124, 0.014]` → `part_boot_l`（合批：左粗短深紫踝柱 + 宽厚钟形正面左/中/右三折面紫灰短靴 + `#FAF6EE` 纸白底切边，`y = 0` 接地，2 groups）
    - `hip_r` `[0.102, -0.184, 0.008]` → `foot_r` `[0, -0.124, 0.014]` → `part_boot_r`（合批：右粗短深紫踝柱 + 宽厚钟形正面左/中/右三折面紫灰短靴 + `#FAF6EE` 纸白底切边，`y = 0` 接地，2 groups）

### 7 个标准挂点（`idle` `t = 0`, 朝向 `S / +Z` 世界坐标，单位：米）

- `ground`: `[0.0000, 0.0000, 0.0000]`
- `soleL`: `[-0.1020, 0.0000, 0.0380]`
- `soleR`: `[0.1020, 0.0000, 0.0380]`
- `chestHit`: `[0.0000, 0.3080, 0.2380]`
- `centerMass`: `[0.0000, 0.3160, 0.0000]`
- `headTop`: `[-0.0033, 0.6419, -0.0042]`
- `ribbonTip`: `[-0.3816, 0.3312, -0.0456]`

## 4. 动作与职责边界核验结论

- **原画还原与八方向可辨识度**：正面（`+Z`）具备丰满水滴形四瓣花剪纸贴片（`emblemOuterRadius = 0.118 m`、`emblemPetalHalfWidth = 0.031 m`）与 `2.5D Elev 26°` 下清晰对称可见的上下双浅金黄箍带（下箍上沿 `v = 0.245`、上箍下沿 `v = 0.775`，零过渡环段断层）；左侧（`-X`）具备硬朗三平面折纸 Z 字阶梯状悬空红飘带（全动作 200×2 帧实测 `minEllipR = 1.0906 ≥ 1.04` 零穿模）；双足为宽厚钟形三折面分趾紫灰折纸短靴（`#8D7790` / `#746079` / `#55445E` + `#FAF6EE` 暖纸底切边，`cutEdgeMaterial` 带 `emissive: 0x241f1a, emissiveIntensity: 0.18` 防朝下切边发黑），静止时粗短深紫踝柱紧接底圈不露细长腿杆，迈步时自然露踝。
- **动作归素材，伤害归游戏**：完整实现 `idle`、`move`、`turn`、`charge`、`attack`、`hit`、`recover`、`defeat` 共 8 个动作；严禁修改 `root` 世界位移（实测偏移 `0.000000 m`），不包含地面预警贴花或伤害判定；`uTelegraph` 与 `uHitFlash` 默认值均为 `0`，仅由游戏逻辑通过 `setTelegraph()`、`setHitFlash()` 或 `setSurfaceFeedback()` 驱动。
- **验证状态**：已通过 TypeScript `strict` 编译、400 姿态椭球防穿模与接地连续采样门禁、`DeepPartial` 递归合并零 `NaN` 单元测试，以及无头 Chromium WebGL2 八方向、八动作关键帧（`5a. attack` 完整入镜无截断）、着色器反馈与转盘动作 WebM 录屏目视核验；状态标记为 `local-webgl2-audited-v2-awaiting-dario-game-html-integration`。
