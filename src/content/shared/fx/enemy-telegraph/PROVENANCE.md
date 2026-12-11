# PROVENANCE — A096 F02 敌方预警描边与落点 (`enemy-telegraph`)

- **任务号与资产编号**：任务号 `48` · 第二件 `A096`（`F02 敌方预警描边与落点`）
- **目标仓库路径**：`src/content/shared/fx/enemy-telegraph/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task48`（100% 原创程序化 TypeScript / Three.js 与非加色 GLSL 折纸贴地着色器实现）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/FieldFX.tsx`、`src/game/contract.ts`：严格只读消费 `CombatCue`（100% 兼容主仓 `'slam' | 'sweep'`，并扩展远程/冲刺 `'line'` 贴地直线弹道前兆线模式与可选 `lineWidth`）与敌方 `FoePhase`；仅在 `mode === 'arena'` 且敌方存活处于 `windup` 或有效 `active` 伤害窗口内显示，受击打断（`hurt`/`recover`）、死亡（`hp <= 0` / `dead`）或友方 NPC（`ake-hermit`、`dozy-frog` 等）立即归零隐藏，**友方 NPC 严禁出现橙色地面预警**。
- 概念视觉参考（仅作剪影比例与色板对标，未内嵌任何像素）：`F01_F02_F05_arena_hud_ref.png`（还原大团子脚下分段暖橙折纸圈 `#FA6712`→`#FF9B2A`、`#3F1408` 深焦褐墨线外框、外周 12 齿太阳放射梯形橙色刻度纸齿、内部斜向折纸条纹、`uSafeX` 安全边界裁剪、`sweep` 激活态扫掠射线 `uRay`、`uMode > 1.5` 直线弹道走廊沿发射方向递进的折纸箭头刻度、可选 `FloorProbe` 地形贴合与 `computeVertexNormals()` `+Y` 法线更新，以及 `moss.foe.<id>.strike` 发招器官蓄力折纸芒角）。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`27240` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 0 字节偏差）
- **材质数 (`materials`)**：`3`（主/副敌方独立贴地非加色 `ShaderMaterial` × 2，发招器官蓄力芒角与尾迹双面顶点色材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`1308` tris（双敌同屏 `2 × 648 = 1296` tris `18×18` 地形贴合网格 + 发招器官折纸芒角 `12` tris；单 Boss 预警实测 `660` tris）
- **实例池限额**：`low <= 2`、`high <= 2` 个独立贴地预警网格（`NormalBlending, depthTest: true, depthWrite: false, polygonOffset: true`）
- **帧更新内存分配**：每帧 `update()` **0 堆分配**；`computeEnemyTelegraphRimWeight(phase, progress)` 严格归一于 `[0, 1]`；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 零泄漏。
