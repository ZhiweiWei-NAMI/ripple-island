# PROVENANCE — A095 F01 普攻刃线 (`basic-blade-trail`)

- **任务号与资产编号**：任务号 `48` · 第一件 `A095`（`F01 普攻刃线`）
- **目标仓库路径**：`src/content/shared/fx/basic-blade-trail/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task48`（100% 原创程序化 TypeScript / Three.js 几何与顶点色实现）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/FieldFX.tsx`、`src/game/contract.ts`：严格只读采样主角手持短刃真实骨骼挂点 `moss.hero.knife.hilt` 与 `moss.hero.knife.tip`，默认有效采样窗口对齐主仓 `RULE.heroAttack = 24` 固定步中的 `6..11` 有效帧（并支持通过 `BasicBladeTrailOptions` 配置窗口）；缺锚点、跨 `actionId`、`epoch` 变更、`tick` 回退、`dodge`/`hurt`/`dead` 打断或静止（弧长 `< 0.088m`）时立即清空且绝不伪造刃线、绝不绘制第二把刀。
- 概念视觉参考（仅作剪影比例与色板对标，未内嵌任何像素）：`F01_F02_F05_arena_hud_ref.png`（锁定 `#FAF6EE` 暖纸白前缘切边 + `#BEE8E4`/`#7EC8CE` 清透海青阶梯中折面 + `#42646A` 深青墨影边三层折纸新月弧，纯挥空 `whiff` 仅绘制三层折纸新月弧、严格 **0 碎纸** 且无假命中闪白；仅在真实命中 `e.kind === 'hit' && e.source === 'hero'` 时于命中点绘制局部切口微折痕并播撒少量细切纸屑，同时支持正反连段 `variant` 弧向反转与燕尾风卷变体）。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`20170` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 0 字节偏差）
- **材质数 (`materials`)**：`2`（三层折纸新月弧双面非加色顶点色材质 × 1，池化五面细切纸屑 `InstancedMesh` 材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`328` tris（高档 24 片五面细切纸屑满池 = `120` tris + 反手连段三层新月弧与双燕尾分叉风卷峰值 = `208` tris；单次正手挥空爆发实测 `224` tris）
- **实例池限额**：`low <= 12` 片、`high <= 24` 片（重力 `9.4 m/s²` 抛物线 + 空气阻力 + `y >= 0.019m` 触地平躺收束）
- **帧更新内存分配**：每帧 `update()` **0 堆分配**；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 完整释放 `BufferGeometry`、`Material` 与 `InstancedMesh`。
