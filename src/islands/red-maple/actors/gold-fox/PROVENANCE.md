# PROVENANCE — A016 枫叶双灵·金狐 (`gold-fox`)

## 1. 资产标识与归属路径
- **资产编号与名称**：A016 枫叶双灵·金狐（`gold-fox`，任务号 08 第二件）
- **目标仓库路径**：`src/islands/red-maple/actors/gold-fox/`
- **所属岛屿与类别**：赤枫岛（`red-maple`）· Boss 角色（`boss`）
- **制作方式**：100% 原创纯代码 TypeScript / Three.js 程序化折纸/模切卡纸几何与解析双关节 3D IK 骨骼绑定（`GoldFoxGeometry.ts` + `GoldFoxRig.ts` + `asset.json` + `manifest.json` + `index.ts`）。

## 2. 视觉参考对齐与原创无侵权声明
- **设计参考对齐**：
  1. 仓库锁定设定稿 `assets/concept/04-five-boss-encounters.png` 及项目参考集 `@ripple_islands_concepts` 中「18 赤枫岛·红叶擂台 Boss战」的剪影比例、色板与色形双编码特征：较红狐更娇小灵巧、低伏敏捷的蜜金灵狐体型（肩高 `0.563m`、耳尖高 `0.874m`、圆弧尾顶高 `1.088m`）；头顶圆润光滑无尖刺冠羽、带杏仁弧度的蜜金外耳框+暖米白模切内耳、额中六瓣圆润金橄榄星花纹贴片、灵动上挑暖金白杏眼、暖米白双颊与下颌；后颈斜向翘起的两片带叶脉中折的青苔橄榄绿立体纸叶领巾（`#6A8442` / `#526A32` + `#FAF6EE` 暖白切边）；脖颈与肩胸环绕的多层花瓣状暖米白折纸领圈（下方隐藏蜜珀共鸣灵核弱点，`guardBreak` 时青绿颈叶与后领花瓣大幅外翻托出灵核）；四只全白带三趾折痕的暖米白纸爪（`#F6EFE0`）；以及中段圆浪波纹分层、末端收为饱满圆润新月圆弧形暖米白大尾尖（`#F7F0E0` + `#FAF6EE` 暖白切边）的标志性巨尾。
  2. 仓库公共接口与坐标契约：`src/islands/morning-moss/actors/moss-hopper/`、`docs/webgl-asset-production-zh.md`、`docs/webgl-contract.md`、`docs/rig-acceptance-zh.md`（米制单位，`+Y` 向上、`+Z` 朝前、`+X` 朝角色左/视图右，脚底稳定锚定 `y = 0`）。
- **零外部资产与零像素嵌入声明**：
  - 本目录内全部几何顶点、拓扑绕序、顶点色、材质着色器钩子、27 根 `THREE.Bone` 骨骼层级及 10 段关键帧/解析 3D IK 动作曲线均为独立纯代码数学构建（绝非红狐缩放换色克隆）。
  - **零**嵌入外部贴图（PNG/JPG/WebP/Base64）、**零**外部 `.glb`/`.obj` 网格拷贝、**零**私有参考 GIF/概念图数据进入源码或运行时包。

## 3. 许可证（License）
- **许可证**：`Apache-2.0`（与《涟漪群岛》主仓库兼容，支持离线单文件 HTML 构建、修改与再分发）。

## 4. 实测工程预算与无头 WebGL2 验收指标

| 指标项 | Boss 档规范限额 | 实测数值 | 状态 |
|---|---:|---:|---|
| 三角面数（`triangles`） | 1,800 – 3,800 tris | **3,206 tris** | 通过（位于 Boss 档 1,800–3,800 限额内） |
| 真实骨骼数（`bones`） | 16 – 32 `THREE.Bone` | **27 bones** | 通过（位于推荐区间 25–27 内） |
| 材质数量（`materials`） | ≤ 3 | **2**（`surfaceMaterial` + `cutEdgeMaterial`） | 通过 |
| 单件压缩运行体积（`runtimeBytes`） | 120 – 260 KB | **56,706 bytes**（~55.4 KB，不含共享 `three`） | 通过 |
| 法线与绕序审计 | 零退化面 / 零 NaN / 零法线翻转 | 退化面 `0`、NaN 法线 `0`、翻转面 `0`、负缩放网格 `0` | 通过 |
| 动作与接地稳定性 | 10 动作齐全，`minY >= -0.003m`，`root` 零世界位移 | 全部 10 动作正反各 25 帧共 500 采样帧 `minY = 0.00000m`，`root.position = (0,0,0)` | 通过 |
| 战斗着色钩子隔离 | `uTelegraph` / `uHitFlash` 默认 0，外部可控 | `setSurfaceFeedback` / `setTelegraph` / `setHitFlash` 均验证通过 | 通过 |
| 资源释放（`dispose()`） | 释放全部创建的 `BufferGeometry` 与 `Material` | 全部追踪几何体与双材质完整释放 | 通过 |
