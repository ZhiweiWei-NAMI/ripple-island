# PROVENANCE — A015 枫叶双灵·红狐 (`red-fox`)

## 1. 资产标识与归属路径
- **资产编号与名称**：A015 枫叶双灵·红狐（`red-fox`，任务号 08 第一件）
- **目标仓库路径**：`src/islands/red-maple/actors/red-fox/`
- **所属岛屿与类别**：赤枫岛（`red-maple`）· Boss 角色（`boss`）
- **制作方式**：100% 原创纯代码 TypeScript / Three.js 程序化折纸/模切卡纸几何与解析骨骼绑定（`RedFoxGeometry.ts` + `RedFoxRig.ts` + `asset.json` + `manifest.json` + `index.ts`）。

## 2. 视觉参考对齐与原创无侵权声明
- **设计参考对齐**：
  1. 仓库锁定设定稿 `assets/concept/04-five-boss-encounters.png` 及项目参考集 `@ripple_islands_concepts` 中「18 赤枫岛·红叶擂台 Boss战」的剪影比例、色板与色形双编码特征：较金狐更威猛高大的赤红四足妖狐体型、砖红棱面狐吻、后掠双尖暖米白颊毛、额中五裂金黄枫叶贴片、双耳间两枚立体红纸冠羽尖角、五尖锯齿暖米白胸鬃、左右肩胛五裂秋橙红立体折纸大枫叶披肩与背脊深红护叶（内部收纳金珀余烬枫心弱点核）、深酒红V字护踝、右前爪暖米白特征爪（其余三爪珊瑚砖红）、以及中段锯齿分层+两侧五裂金枫纹章+锐利叶形暖米白尾尖的标志性巨尾。
  2. 仓库公共接口与坐标契约：`src/islands/morning-moss/actors/moss-hopper/`、`docs/webgl-asset-production-zh.md`、`docs/webgl-contract.md`、`docs/rig-acceptance-zh.md`（米制单位，`+Y` 向上、`+Z` 朝前、`+X` 朝角色左/视图右，脚底稳定锚定 `y = 0`）。
- **零外部资产与零像素嵌入声明**：
  - 本目录内全部几何顶点、拓扑索引、顶点色、材质着色器钩子、27 根 `THREE.Bone` 骨骼层级及 10 段关键帧/解析 IK 动作曲线均为纯代码数学构建。
  - **零**嵌入外部贴图（PNG/JPG/WebP/Base64）、**零**外部 `.glb`/`.obj` 网格拷贝、**零**私有参考 GIF/概念图数据进入源码或运行时包。

## 3. 许可证（License）
- **许可证**：`Apache-2.0`（与《涟漪群岛》主仓库兼容，支持离线单文件 HTML 构建、修改与再分发）。

## 4. 实测工程预算与无头 WebGL2 验收指标

| 指标项 | Boss 档规范限额 | 实测数值 | 状态 |
|---|---:|---:|---|
| 三角面数（`triangles`） | 1,800 – 3,800 tris | **2,352 tris** | 通过（位于推荐区间 2,300–3,200 内） |
| 真实骨骼数（`bones`） | 16 – 32 `THREE.Bone` | **27 bones** | 通过（位于推荐区间 23–27 内） |
| 材质数量（`materials`） | ≤ 3 | **2**（`surfaceMaterial` + `cutEdgeMaterial`） | 通过 |
| 单件压缩运行体积（`runtimeBytes`） | 120 – 260 KB | **53,026 bytes**（~51.8 KB，不含共享 `three`） | 通过 |
| 法线与绕序审计 | 零退化面 / 零 NaN / 零法线翻转 | 退化面 `0`、NaN 法线 `0`、翻转面 `0`、负缩放网格 `0` | 通过 |
| 动作与接地稳定性 | 10 动作齐全，`minY >= -0.003m`，`root` 零世界位移 | 全部 10 动作共 130 采样帧 `minY = 0.00000m`，`root.position = (0,0,0)` | 通过 |
| 战斗着色钩子隔离 | `uTelegraph` / `uHitFlash` 默认 0，外部可控 | `setSurfaceFeedback` / `setTelegraph` / `setHitFlash` 均验证通过 | 通过 |
| 资源释放（`dispose()`） | 释放全部创建的 `BufferGeometry` 与 `Material` | 全部追踪几何体与双材质完整释放 | 通过 |
