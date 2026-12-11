# PROVENANCE — A097 F03 命中闪白／碎纸 (`hit-flash-scraps`)

- **任务号与资产编号**：任务号 `49` · 第一件 `A097`（`F03 命中闪白／碎纸`）
- **目标仓库路径**：`src/content/shared/fx/hit-flash-scraps/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task49`（100% 原创程序化 TypeScript / Three.js 折纸几何与顶点色实现）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/FieldFX.tsx`、`src/game/contract.ts`：严格只读消费最新 `epoch` 的 `Feedback`（`kind: 'hit' | 'hurt'`），自动过滤同帧伴随 `interrupt` 的重复 `hurt` 事件；接触折痕仅沿镜头视线法向偏移 `+0.26m`，保持真实屏幕空间碰撞锚点与 `depthTest: true` 非加色混合，绝不绘制血滴或全屏闪白。
- 概念视觉参考（仅作剪影比例与色板对标，未内嵌任何像素）：`assets/concept/02-morning-moss-hud-approved.png`、`assets/concept/07-five-skill-effects.png`、`assets/concept/11-interaction-states.png`（主角命中敌方 `hit` 采用 `#FFFDF7`/`#FAF6EE` 暖白核心 + `#EFA45D`/`#D8A259` 黄铜金斜面 7 角不对称折纸爆星 + `#554831` 深墨衬底与蜜金/苔褐折纸碎屑；主角受击 `hurt` 采用 `#694D47`/`#9E5A4C`/`#E2B29B` 赤陶暗褐内凹折痕与干陶红碎纸；支持 `poseHold` / `hitStop` 顿帧冻结切口折痕进度同时允许碎纸 `0.18x` 低速微散）。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`20288` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 顶层及 `budgets.runtimeBytes` 0 字节偏差）
- **材质数 (`materials`)**：`2`（接触折痕与爆星双面非加色顶点色材质 × 1，池化五面折纸碎屑 `InstancedMesh` 材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`330` tris（高档 56 片五面折纸碎屑满池 = `280` tris + 单次 `hit` 7 角三层折纸爆星、深墨切痕与脱离飞边 = `50` tris）
- **实例池限额**：`low <= 28` 片、`high <= 56` 片（外向逆时针 CCW 绕序 100% 朝外法线，`tone` 严格在 `[0.69, 1.0]`，重力 `10.6 m/s²` 抛物线 + 空气阻力 + `y >= 0.019m` 触地平躺收束）
- **帧更新内存分配**：预分配 `updateRanges[0]` 持久槽位（零 `addUpdateRange` 调用），实测连续 60+ ticks `update()` **0 堆分配**；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 完整释放所有几何、材质与实例缓冲。
