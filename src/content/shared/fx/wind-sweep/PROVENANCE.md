# PROVENANCE — A100 F06 回风斩 (`wind-sweep`)

- **任务号与资产编号**：任务号 `50` · 第二件 `A100`（`F06 回风斩`）
- **目标仓库路径**：`src/content/shared/fx/wind-sweep/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task50`（100% 原创程序化 TypeScript / Three.js 镂空青蓝折纸弧与折痕纸叶几何）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/skill-ink.ts`（`windCut`）、`src/game/contract.ts`：严格区分三态——`wind-start` 仅在出手处围绕真实刀锚点 `moss.hero.knife.hilt`/`tip` 蓄风（被闪避/受击打断立即清空，绝不提前展开扇面）；第 7 逻辑步 `wind-release` 严格按事件传入的真实 `radius`/`distance` 与 `halfAngle` 绘制镂空五层青蓝折弧（`#FAF6EE` + `#46A8B2` + `#8BD2D4` + `#357782` + `#26555E`，绝不自行私补伤害半径，绝不填满地面扇面，挥空亦有弧线但无受击碎屑）；唯独 `wind-contact` 在真实碰撞点沿镜头深度偏移 `0.24m` 绘制双向上剪裁折痕并扬起受击纸叶。散雾状态完全交由场景读取模拟结果。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`18342` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 0 字节偏差）
- **材质数 (`materials`)**：`2`（五层镂空青蓝折弧与受击折痕双面非加色顶点色材质 × 1，池化六面闭合折痕纸叶 `InstancedMesh` 材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`472` tris（高档 40 片六面折痕纸叶满池 `240` tris + 22 段五层镂空回风折弧与受击剪裁折痕峰值 `232` tris）
- **实例池限额**：`low <= 20` 片、`high <= 40` 片（左右叶翼共享 `[base, midSpineA, tip]` 中脊严丝合缝闭合、`6/6` 法线朝 `+Y` 外侧、顶点 `tone <= 1.0`）
- **帧更新内存分配**：每帧 `update()` **0 堆分配**（预分配 `PreallocUpdateRange` 原地更新 `updateRanges`）；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 完整释放 GPU 资源。
