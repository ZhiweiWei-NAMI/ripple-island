# PROVENANCE — A101 F07 潮盾与弹反 (`tide-parry`)

- **任务号与资产编号**：任务号 `51` · 第一件 `A101`（`F07 潮盾与弹反`）
- **目标仓库路径**：`src/content/shared/fx/tide-parry/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task51`（100% 原创程序化 TypeScript / Three.js 贝母扇贝折盾与双折弹反几何）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/skill-ink.ts`（`tideVeil`）、`src/game/contract.ts`：严格区分五态语义——唯独已习得 `'tide'` 且处于真实 `hero.phase === 'guard'` 时展开半透明青紫贝母折面（`open <= 0.015` 绝不绘制）；`block` 为受压哑光橄榄砂纸盾（`#8B886D` / `#B5B499` / `#625D4E`），绝不暗示成功弹反；`tide-parry` 绘制双折返痕（`#A2E0D8` + `#2D535C` 深墨描边，兼容亮沙底与 `#242A31` 深苔暗底高对比可读性）及 `0.26m` 深度偏移紧贴扇贝外拱的四芒折纸星（`#FFFDF7`）；`reflect` 仅在反弹起点绘短折返箭头（存活弹体继续由 `journey.projectiles` 驱动）；`reflect-contact` 在反弹命中对方时绽开珠裂纹与五面贝母碎纸。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`18944` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 0 字节偏差）
- **材质数 (`materials`)**：`2`（贝母扇贝折面与弹反折痕双面非加色顶点色材质 × 1，池化五面贝母碎纸 `InstancedMesh` 材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`436` tris（高档 40 片五面贝母碎纸满池 `200` tris + 9 肋贝母扇贝盾与双折弹反星芒/珠裂并发峰值 `236` tris）
- **实例池限额**：`low <= 20` 片、`high <= 40` 片（五面贝母碎纸 `[A,F,B]..[E,F,A]` 逆时针绕序、`5/5` 法线朝 `+Y` 外侧、顶点 `tone <= 1.0`）
- **帧更新内存分配**：每帧 `update()` **0 堆分配**（彻底消除 `addUpdateRange`，改用预分配 `PreallocUpdateRange` 原地写入 `updateRanges`）；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 完整释放 GPU 资源。
