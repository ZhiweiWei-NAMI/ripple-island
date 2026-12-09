# PROVENANCE — A080 E16 巨贝拱门 (`shell-arch`)

## 1. 资产身份与许可声明

- **任务号 / 资产编号**：Task 40（第二件）· `A080`（环境地标槽位 `E16`）
- **资产 ID / 名称**：`shell-arch`（巨贝拱门）
- **所属岛屿 / 房间**：月贝岛（`moon-shell`）· 回音贝洞 · 地标组件（`environment-landmark`）
- **源码路径（`sourceUrl`）**：`src/islands/moon-shell/assets/environment/shell-arch`
- **源码实现方式**：100% 原创 TypeScript / Three.js 程序化双面立体折纸扇贝几何与共鸣骨骼模块（零外部贴图、零外部模型导入、零私有参考像素内嵌）
- **许可证（License）**：`Apache-2.0`

## 2. 视觉对照来源（只读参考，未打包入产物）

1. `docs/asset-assignments-65-zh.md#task-40` & `docs/webgl-asset-production-zh.md`（机关/地标预算：`300–1,000` tris，单件增量 `≤ 220 KB`）
2. `docs/world-plans/moon-shell.design.json` & `docs/visual-inventory-zh.md`（月贝岛《回音贝洞》蜜金沙洲配色 `#F5D090` / `#D7A257`、巨贝拱廊与左侧折纸梯衔接平台）
3. `assets/concept/05-six-location-studies.png`（中上月贝岛：放射棱纹幻彩珠光巨型扇贝壳、明珠、金色沙洲石阶与海蚀紫灰礁岩）

## 3. 实测工程预算与门禁指标

| 指标项 | 实测数值 | 目标门禁区间 | 状态 |
| --- | ---: | --- | --- |
| 三角面数（`triangles`） | `780` | `480–920`（机关/地标预算 `300–1,000`） | 通过 |
| 骨骼数（`bones`） | `6` | `4–8` | 通过 |
| 材质数（`materials`） | `2` | `2`（`surfaceMaterial` + `cutEdgeMaterial`，含 `customProgramCacheKey` 与 `#241F1A` 暖纸底光） | 通过 |
| 合批后网格数（`meshes`） | `6` | `≤ 7` | 通过 |
| 单趟 WebGL2 Draw Calls（`drawCalls`） | `10` | `≤ 12` | 通过 |
| 退化面 / 翻转法线 | `0 / 0` | 全朝外 CCW 绕序、双面闭合立体体积 | 通过 |
| 中央可通行拱道净空（宽 × 高） | `1.76 m × 2.10 m` | 宽 `≥ 1.6 m`、高 `≥ 1.9 m`（侵入顶点数 `0`） | 通过 |
| 全状态全顶点最低高度（`minWorldY`） | `0.000000 m` | `≥ 0.000 m`（严贴地面零穿地） | 通过 |
| `DeepPartial` 局部覆写 `NaN` 检查 | `0 NaN` | `0 NaN` + 幂等 `dispose()` | 通过 |
| 单资产 Minified Bundle（`runtimeBytes`，不含 `three`） | `23,361 B`（`22.8 KiB`） | `≤ 90 KB` | 通过 |

## 4. 双面立体结构、状态接口、6 个标准挂点与导航代理

- **正背双面立体造型**：左右基座由蜜金沙洲层叠阶石（`#F5D090` / `#D7A257` + `#FAF6EE` 切边）与海蚀灰紫多面体岩拱柱构成，底部铺设弧形下贝唇迎宾踏阶；上方前倾展开 **12 道立体放射折纸扇贝冠**——正面（`+Z`）为珍珠暖白 `#F8F1E5`、柔贝母粉 `#EED5CE`、幻彩浅海青 `#CFE5E6` 交替棱面，外缘为 `4.8 cm` 厚 `#FAF6EE` 扇瓣纸白切边，背面（`-Z`）塑造 **12 道凸起钙化放射贝脊肋骨** 与背侧贝铰护拱凸台，正背结构鲜明。
- **状态与共鸣反馈**：`setArchState('calm' | 'resonant')`、`setResonance(0..1)`、`update(dtSec)`。共鸣态下 12 道扇贝冠与左右耳翼优雅微张呼吸，拱心回音明珠悬浮自转，同时 `uResonance` 着色器激活温润贝母青/珍珠白菲涅尔谐振光泽。
- **6 个标准挂点（`calm` 初态世界坐标，单位：米）**：
  - `ground`: `[0.0000, 0.0000, 0.0000]`
  - `archApex`: `[0.0000, 3.5273, 0.2744]`
  - `pearlFocus`: `[0.0000, 2.5327, 0.3800]`
  - `passageEntry`: `[0.0000, 0.0560, 0.6200]`
  - `passageExit`: `[0.0000, 0.0000, -0.6200]`
  - `stairMountLeft`: `[-1.5800, 0.7200, -0.1800]`
- **导航代理**：`getNavigationProxy()` 只读返回左右岩拱沙洲阻挡盒、中央 `1.76 m × 2.10 m` 畅通拱道包围盒及 `stairMountLeft` 折纸梯衔接点。
