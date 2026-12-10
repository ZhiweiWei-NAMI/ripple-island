# PROVENANCE — A103 F09 余烬回响 (`ember-echo`)

- **任务号与资产编号**：任务号 `52` · 第一件 `A103`（`F09 余烬回响`）
- **目标仓库路径**：`src/content/shared/fx/ember-echo/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task52`（100% 原创程序化 TypeScript / Three.js 五裂折纸枫叶、砖红三瓣回响环与火种几何）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/skill-ink.ts`（`emberCounter` / `emberEcho`）、`src/game/contract.ts`：严格遵循主仓契约——头顶三片五裂折纸枫叶严格按 `journey.ember` 的真实整数 `0..3` 显示（`0` 不绘制任何叶片）；`ember-start` 严格按事件传入的真实 `radius` 绘制贴地砖红三瓣环（`#B85A48` + `#E6A36B` 杏金脉边 + `#FAF6EE` 暖纸白切口，亮沙与 `#242A31` 深苔暗底均清晰可读，若 `radius <= 0.01` 直接忽略、绝不私补默认伤害半径，逐点走 `FloorProbe` 并在悬空处裁断）；唯独 `ember-contact` 在真实命中点沿镜头深度偏置 `0.14m` 绘制折纸火种并扬起五面枫叶碎纸。灯盆与纸藤两态完全归场景管理。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`16936` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 0 字节偏差）
- **材质数 (`materials`)**：`2`（折纸枫叶充能、砖红三瓣环与火种双面非加色顶点色材质 × 1，池化五面枫叶碎纸 `InstancedMesh` 材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`610` tris（高档 40 片五面枫叶碎纸满池 `200` tris + 3 片五裂充能枫叶、36 段三瓣回响环与折纸火种峰值 `410` tris）
- **实例池限额**：`low <= 20` 片、`high <= 40` 片（五面枫叶碎纸 `[A,F,B]..[E,F,A]` 逆时针绕序、`5/5` 法线朝 `+Y` 外侧、顶点 `tone <= 1.0`）
- **帧更新内存分配**：每帧 `update()` **0 堆分配**（预分配 `PreallocUpdateRange` 原地更新 `updateRanges`，模块级纯函数 `setEmberSeedPt` 零内联闭包）；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 完整释放 GPU 资源。
