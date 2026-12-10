# PROVENANCE — A099 F05 翻滚尘与残影 (`dodge-dust`)

- **任务号与资产编号**：任务号 `50` · 第一件 `A099`（`F05 翻滚尘与残影`）
- **目标仓库路径**：`src/content/shared/fx/dodge-dust/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task50`（100% 原创程序化 TypeScript / Three.js 折纸尘团与剪影残影几何）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/FieldFX.tsx`、`src/game/contract.ts`：严格只读消费固定步 `dodge` / `land` 事件与主角 `hero.phase === 'dodge'` 状态进度，绝不修改无敌帧、耐力或位移状态，亦绝不复制完整角色骨骼蒙皮网格。
- 概念视觉参考（仅作剪影比例与色板对标，未内嵌任何像素）：`F01_F02_F05_arena_hud_ref.png`（起手沿 `backYaw ± 0.42 rad` 对称喷出左右双跟尘瓣 `#F3EAD6` / `#DFD2B7` / `#C2B397`；仅在真实无敌窗口 `ticks 3..12` 采样最多 3 帧冻结于历史世界坐标的青兜帽 `#4A8E98` + 暖金斗篷 `#E2B868` + `#FAF6EE` 纸白切边折纸残影；`hurt`/`dead` 打断、`epoch` 切换或 `tick` 回退时当帧清空）。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`16760` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 0 字节偏差）
- **材质数 (`materials`)**：`2`（折纸剪影残影双面非加色顶点色材质 × 1，池化十二面闭合折纸尘团 `InstancedMesh` 材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`645` tris（高档 48 团十二面闭合折纸尘团满池 `576` tris + 3 帧折纸剪影残影峰值 `69` tris）
- **实例池限额**：`low <= 24` 团、`high <= 48` 团（闭合十二面折纸团块 `12/12` 外向法线、顶点 `tone <= 1.0`、阻尼膨胀与 `y >= 0.024m` 贴地消散）
- **帧更新内存分配**：每帧 `update()` **0 堆分配**（预分配 `PreallocUpdateRange` 原地更新 `updateRanges`）；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 完整释放 GPU 资源。
