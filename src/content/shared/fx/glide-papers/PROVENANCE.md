# PROVENANCE — A104 F10 滑翔五色碎纸与落地 (`glide-papers`)

- **任务号与资产编号**：任务号 `52` · 第二件 `A104`（`F10 滑翔五色碎纸与落地`）
- **目标仓库路径**：`src/content/shared/fx/glide-papers/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task52`（100% 原创程序化 TypeScript / Three.js 双轨滑翔纸尾迹、五岛循环折角碎纸、上升气流螺旋与落地折边几何）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/skill-ink.ts`（`glideWake`）、`src/game/contract.ts`：严格遵循主仓契约——唯独 `journey.travel === 'glide'` 且处于真实滑翔态（`gliding`）并发生真实空间位移时，从任意 `THREE.Object3D` 场景根节点只读采样 `moss.hero.cape.edge.L/R`（缺省回退 `moss.hero.travel.glide.L/R`；二者皆无则绝不凭空画机翼，伞/船模型归角色层）；五色碎纸严格按晨苔绿 `#6FA86E` → 月贝青 `#B8DCE0` → 紫铃 `#857096` → 红枫 `#C85A48` → 风灯金 `#E9C477` 次序循环（亮海天与 `#242A31` 夜海/深苔暗底均具高对比度）；空中停住悬停（`stepSq < 0.035²`）不冒尾气且立即标记轨迹段断点重置起点，杜绝悬停再移动时跨停顿点拉出虚假长直线弦；`updraft` 绘制短提振双螺旋纸带，`glide-end` 绘制贴地落边折痕。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`21327` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 0 字节偏差）
- **材质数 (`materials`)**：`2`（双轨尾迹、上升气流与落地折边双面非加色顶点色材质 × 1，池化四面折角五色碎纸 `InstancedMesh` 材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`520` tris（高档 56 片四面折角碎纸满池 `224` tris + 双轨滑翔尾迹、`updraft` 螺旋与 `glide-end` 落边折痕峰值 `296` tris）
- **实例池限额**：`low <= 28` 片、`high <= 56` 片（对齐 `src/fx/README.md` 限额；四面折角碎纸 `4/4` 法线朝 `+Y` 外侧、顶点 `tone <= 1.0`）
- **帧更新内存分配**：每帧 `update()` **0 堆分配**（预分配 `PreallocUpdateRange` 与模块级 `_ringResult` 游标寄存器，彻底清零堆分配）；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 完整释放 GPU 资源。
