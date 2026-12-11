# PROVENANCE — A001 主角 (`src/content/shared/actors/hero/`)

## 1. 许可证与原创性声明 (License & Originality)

- **资产编号与名称**：`A001` · 主角 (`hero`)
- **目标集成路径**：`src/content/shared/actors/hero/`
- **许可证**：`Apache-2.0`
- **原创声明**：本目录交付的 `HeroRig.ts`、`index.ts`、`asset.json`、`manifest.json` 均为面向《涟漪群岛》(Ripple Archipelago) V2.1 规范 **100% 原创编写的纯程序化 TypeScript / Three.js 折纸蒙皮角色资产**。所有三维静止空间顶点、逆时针外向 (`CCW`) 二维流形 (`nonManifoldEdges = 0`) 切面网格、双材质 (`THREE.FrontSide`) 纸纹着色器、29 根骨骼层级、4 通道归一化蒙皮权重 (`skinIndex` / `skinWeight`)、23 个物理接触/装备挂点以及 16 套动作曲线均由代码实时生成；**零外部模型 (`.glb` / `.obj`)、零外部贴图、零概念原画像素或参考 GIF 嵌入**。

## 2. 任务 01 第二资产说明 (`A002 苔跳怪`)

根据主仓派工规范 [`docs/asset-assignments-65-zh.md`](../../../../docs/asset-assignments-65-zh.md)（提交 `94d8cfb` 明确规定）：

> `A002 苔跳怪`（`src/islands/morning-moss/actors/moss-hopper/`）已有 `work/morning-moss-moss-hopper`（PR #1）所有者，**不新做、不覆写**：仅复用/复核现有分支，任务 01 仅新制并交付第一件 `A001 主角`（`src/content/shared/actors/hero/`）。

本交付严格遵守该边界，不触碰、不覆写 `src/islands/morning-moss/actors/moss-hopper/` 及任何全局共享入口文件。

## 3. 视觉特征、几何流形与主仓契约对齐

1. **视觉造型对标 (`assets/concept/06-hero-mirroring-and-parts.png` & `02-morning-moss-hud-approved.png` & `06c-umbrella-glide-supplement.png`)**：
   - **尖拱折纸帽檐、后垂尖尾青蓝兜帽与内退立体面部**：双层闭合纸雕体积青蓝兜帽 (`#347E88` 外壳 + `#1C4952` 深青内衬 + `#F3E8D0` / `#FAF6EE` 厚折边暖白帽沿 + 下颌双按扣领片)，帽口上缘 `phi = π/2` 具倒 V 尖拱折纸屋脊前探，后脑 `ct < -0.35` 向后下方收尖形成风帽垂尾；面部与五绺分层棕发刘海整体内退收纳于帽沿内（实测 `maxBrimZ - maxFaceOrHairZ >= 0.0375 m`），背面完全封闭绝不露假脸；头顶双叶小芽支持 `setHeadSproutVisible(visible: boolean)` 通过 `BufferGeometry.setDrawRange` 零退化面开关。
   - **外扩防穿模蜜金斗篷、肩部混权领圈与服装**：蜜金短斗篷 (`#E4A84B` 外褶 + `#A46C26` 琥珀内衬 + `#F7DDA0` 镶边) 与披肩领圈 (`rx = 0.302..0.316, rz = 0.206..0.216`) 左右肩侧混入 `armL/R` (`~0.28`) 蒙皮权重，前襟 `lapelL/R` 前置 (`Z >= 0.191 m`) 并在抬臂动作 (`heavy`/`hurt`/`glideStart`/`glide`) 同步外展上翻，彻底消除青蓝胸衣与上臂穿模；内穿青蓝交领短衣、双凸四边形闭合切边米白前摆 (`nonManifoldEdges = 0`)、深棕皮带与八角金扣、米白翻折袖口与深棕护腕、深紫棕宽折边平底短靴 (`minY === 0.000 m`)。
   - **五五对折木柄折纸短刃与绕体外弧垂鞘**：胡桃木柄护手 + 米白菱脊双段折纸短刃（`foldRest` 设为五五对折 `+0.62` 使折叠近端刃长 `0.4888 m`，展开态 `hilt -> tip` 精确 `1.1814 m`）；掌舵/滑翔过渡沿体侧外前弧（外侧 `+0.24 m`、前方 `+0.28 m`）绕过躯干零穿胸腹，收纳于左胯外侧 `moss.hero.travel.sheath` (`pt(0.245, 0.82, -0.04)`) 斜向下垂（实测刀尾 `Z >= -0.2245 m >= -0.28 m`），零刺穿斗篷；`sit` 坐姿顺右膝外侧收放；`heavy` 蓄力右肩高举不遮脸，下劈双手紧握同一木柄（双掌间距 `0.0354 m <= 0.048 m`）。
2. **`AuthoredHero` / `verifyHero`、23 挂点与每帧 `0` 堆分配**：
   - `heroActor` 严格声明 `schema: 'ripple.actor/v1'`，100% 通过主仓 `verifyHero(heroActor)` 与 `CourierEquipment` 联调；原生提供 `setCloakPalette(primaryHex, trimHex)`（对齐 `A030–A035` 六套防具配色）。
   - `sampleClip` 与 60Hz `update(state, pawn)` 全程复用模块级静态暂存器与静态曲线表，实测每帧 **`0` 堆对象分配**，且 `sampleClip` 绝不篡改 `world.position`。

## 4. 实测预算与技术指标

| 指标项 | 预算/审计要求 | 实测值 | 状态 |
|---|---:|---:|---|
| 三角面数 (`triangles`) | `2,500 – 4,500` tris | `3,520` tris (`3,068` 主体 + `452` 暖白切边；含 `112` 可开关头芽) | PASS |
| 非流形/开放边 (`nonManifoldEdges`) | `0` | `0` (`primaryMesh` 4,602 边 + `trimMesh` 678 边全为严格二流形闭合边，`0` 退化面) | PASS |
| 骨骼数 (`bones`) | `22 – 30` (`<= 36`, `> 6`) | `29` 根 | PASS |
| 材质与蒙皮网格 | `<= 2` `THREE.FrontSide` / `1–2` `SkinnedMesh` | `2` `FrontSide` `MeshStandardMaterial` (`customProgramCacheKey`) / `2` `SkinnedMesh` | PASS |
| 默认预警 / 受击着色 | `0` / `0` | `uTelegraph = 0`, `uHitFlash = 0` | PASS |
| 折刃收纳与展开跨度 | 折叠 `~0.488 m` / 展开 `1.1814 m` / 垂鞘 `Z >= -0.28 m` | 折叠 `0.4888 m` / 展开 `1.1814 m` / 垂鞘 `minZ = -0.2245 m` / 躯干穿透 `0` | PASS |
| 每帧堆分配 (`update` / `sampleClip`) | `0` 堆对象分配 | `0` (`Vector3`/`Quaternion`/`Matrix4`/配置对象零动态分配) | PASS |
| 打包体积 (`runtimeBytes`) | `<= 358,400` B (`<= 180 KB` 优选) | `63,624` B / `63624` bytes (`esbuild index.ts --bundle --minify --format=esm --external:three`) | PASS |
| `verifyHero(heroActor)` & `tsc --strict` | 100% 通过 / 0 错误 | 100% 通过 / 0 错误 | PASS |
