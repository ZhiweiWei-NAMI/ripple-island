# PROVENANCE — A098 F04 破防／露弱点 (`guard-break-open`)

- **任务号与资产编号**：任务号 `49` · 第二件 `A098`（`F04 破防／露弱点`）
- **目标仓库路径**：`src/content/shared/fx/guard-break-open/`
- **交付日期**：`2026-12-09`
- **作者与所有权**：`gemini-collaborator-task49`（100% 原创程序化 TypeScript / Three.js 折纸几何与顶点色实现）
- **开源许可证**：`Apache-2.0`（零外部贴图、零第三方模型、零概念原画像素内嵌、零运行时网络请求）

## 参考来源与工程对标
- `src/fx/README.md`、`src/fx/FieldFX.tsx`、`src/fx/skill-ink.ts`、`src/game/contract.ts`、`src/actors/creatures.ts`：严格只读消费最新 `epoch` 的 `Feedback`（`kind: 'interrupt' | 'break'`）、目标实时状态（`boss` / `adds`）以及真实场景骨骼弱点挂点 `moss.foe.<id>.weak`。缺失 `moss.foe.<id>.weak` 时仅在真实碰撞坐标释放裂甲碎块，绝不伪造悬空弱点标记；严禁绘制假血条、失衡进度条或任何文字贴图。
- 概念视觉参考（仅作剪影比例与色板对标，未内嵌任何像素）：`assets/concept/02-morning-moss-hud-approved.png`、`assets/concept/07-five-skill-effects.png`、`assets/concept/11-interaction-states.png`（清晰分离三阶段：① `stagger` 破防瞬间 `#43564E`/`#715E79` 对称外翻双翼裂甲折线 + `#FAF6EE` 暖白切边 + `#ECC978` 金芯；② `RULE.stun = 50` 失衡期锚定于真实 `weak` 挂点的 `#FFE394`/`#EFA45D` + `#FAF6EE` 旋转呼吸暖金珀四瓣折纸花萼，与地面橙色攻击预警 100% 区分；③ 目标进入 `recover` 或退出失衡状态时 8 ticks 内四瓣迅速向内收拢闭合消失）。

## 实测预算与技术指标
- **打包命令**：`esbuild index.ts --bundle --minify --format=esm --external:three`
- **打包体积 (`runtimeBytes`)**：`22291` B（严格落在 `4,096 – 35,840 B` 预算区间内，与 `manifest.json` 顶层及 `budgets.runtimeBytes` 0 字节偏差）
- **材质数 (`materials`)**：`2`（裂甲双翼与四瓣弱点花萼双面非加色顶点色材质 × 1，池化六面碎甲 `InstancedMesh` 材质 × 1）
- **骨骼数 (`bones`)**：`0`
- **峰值三角面 (`triangles`)**：`354` tris（高档 48 片六面折纸碎甲满池 = `288` tris + `stagger` 对称外翻双翼裂甲与同屏真实 `weak` 四瓣折纸花萼峰值 = `66` tris）
- **实例池限额**：`low <= 24` 片、`high <= 48` 片（外向逆时针 CCW 绕序 100% 朝外法线，`tone` 严格在 `[0.72, 1.0]`，重力 `10.8 m/s²` 抛物线 + 空气阻力 + `y >= 0.019m` 触地平躺收束）
- **帧更新内存分配**：预分配 `updateRanges[0]` 持久槽位（零 `addUpdateRange` 调用）与弱点挂点缓存，实测连续 60+ ticks `update()` **0 堆分配**；`tsc --noEmit --strict --noUnusedLocals --noUnusedParameters` **0 错误**；`dispose()` 完整释放所有几何、材质与实例缓冲。
