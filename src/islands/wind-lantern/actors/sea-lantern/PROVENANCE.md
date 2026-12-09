# A017 风灯守卫·巡海灯灵 (`sea-lantern`) — 来源与许可声明 (PROVENANCE)

- **资产编号 / ID**：`A017` / `sea-lantern`
- **所属岛屿与类别**：风灯岛 (`wind-lantern`) · Boss 角色 (`boss`)
- **目标路径**：`src/islands/wind-lantern/actors/sea-lantern/`
- **许可证 (License)**：`Apache-2.0`（与《涟漪群岛》主仓库完全兼容）

## 原创性与零外部像素声明

1. **100% 纯程序化原创三维几何与单 `SkinnedMesh` 刚性蒙皮合批**：本目录下的 `SeaLanternRig.ts` 与 `asset.json` 完全通过数学曲线、折纸多面体与刚性蒙皮缓冲几何体（单 `THREE.SkinnedMesh` + 27 骨 `THREE.Skeleton`、仅 3 个材质组，单遍主渲染 3 Draw Calls）实时构建全部部件：含层叠折纸兜帽、9 缕迎风 S 形裁切纸发条、深灰紫内凹灵面、发光折纸双目、折铜风纹冠饰、无足迎风前倾斜掠蜜金折褶内袍、平行交领叠合护胸纸扉（`chest_gate_l`/`chest_gate_r`）、琥珀金风灯灵核弱点（`weak_core`）、宽幅折纸披肩包覆 + 长短参差三层共 27 条立体暖白切边纸条披风、双宽袖折纸手臂，以及绕 X 轴单自由度紧密握持的重檐六角古铜巡海风灯与底座砖红风签流苏。
2. **零外部二进制与参考像素嵌入**：本资产**未嵌入**任何外部 `.glb`/`.obj` 网格、任何光栅贴图/Base64 图片，亦未包含或重分发任何私有概念图/GIF 原始像素。
3. **视觉与契约对照出处**：
   - 仓库契约：`docs/webgl-asset-production-zh.md`、`docs/webgl-contract.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/asset-assignments-65-zh.md`（任务号 09 第一件 A017）。
   - 造型与色彩参照：仅对《涟漪群岛》概念设定集「22 风灯岛·巡海灯台 Boss战」中提灯风灵守卫的迎风前倾流线剪影、宽幅披肩与错落白纸风带、蜜金交领内袍及六角巡海提灯色板进行独立程序化建模还原。
4. **战斗与位移解耦边界**：全部 11 组动作（`idle`、`move`、`turn`、`charge`、`attack`、`chargeSurge`、`attackSurge`、`hit`、`guardBreak`、`recover`、`defeat`）仅驱动局部正交关节运动与贴地悬浮呼吸/顿压，绝不改写世界坐标或跨悬崖地形权限；线性色彩空间下的蓄力暖橙描边 (`#FF8826`, `uTelegraph`) 与受击闪白 (`#FFFDF7`, `uHitFlash`) 默认严格为 `0`，由游戏主循环通过 `setSurfaceFeedback()` / `setTelegraph()` / `setHitFlash()` 统一控制。
