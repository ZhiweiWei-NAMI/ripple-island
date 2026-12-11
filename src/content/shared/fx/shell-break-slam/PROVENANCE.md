# PROVENANCE — A102 F08 破壳重击 (`shell-break-slam`)

- **任务号与资产编号**：任务号 `51` · 第二件 `A102`（`F08 破壳重击`）
- **目标仓库路径**：`src/content/shared/fx/shell-break-slam/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task51`（100% 原创程序化 TypeScript / Three.js 贴地紫灰折波与破壳解理裂甲几何）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/skill-ink.ts`（`shellShock` / `splitMaterial`）、`src/game/contract.ts`：严格遵循“参数来自真实范围，绝不自行补出伤害半径”契约——`heavy-start` 与 `heavy-impact` 若未提供有效 `radius`/`distance`（`<= 0.01`）则直接忽略，绝不私补默认半径；逐顶点调用 `FloorProbe(x, z)` 贴合斜坡/台阶并在悬空（返回 `null`）处自动裁断；`heavy-impact` 仅绘短贴地紫灰波（`#61556B` + `#F2E6D0`/`#FAF6EE` 暖纸白冠边，亮沙与 `#242A31` 深苔暗底均清晰可读），唯独收到真实 `break` 事件才绽开 `0.20m` 镜头深度偏置的薰衣草解理裂面（`#E8DCF2`/`#D2BFE2`）与重型碎甲块。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`17066` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 0 字节偏差）
- **材质数 (`materials`)**：`2`（贴地紫灰冲击环与解理裂面双面非加色顶点色材质 × 1，池化六面闭合碎岩块 `InstancedMesh` 材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`471` tris（高档 48 块六面闭合碎甲满池 `288` tris + 27 段贴地紫灰冲击环与双侧解理裂面峰值 `183` tris）
- **实例池限额**：`low <= 24` 块、`high <= 48` 块（无破口闭合双三棱锥岩块 `6/6` 法线朝外、顶点 `tone <= 1.0`）
- **帧更新内存分配**：每帧 `update()` **0 堆分配**（预分配 `PreallocUpdateRange` 原地更新 `updateRanges`，模块级纯函数 `setBreakCleavagePt` 零内联闭包）；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 完整释放 GPU 资源。
