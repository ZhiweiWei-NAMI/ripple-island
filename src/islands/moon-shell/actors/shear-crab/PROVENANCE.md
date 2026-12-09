# PROVENANCE — A005 横行剪蟹 (`shear-crab`)

- **Asset ID**: `shear-crab` (`A005`，任务号 `03` 第一件)
- **Target Path**: `src/islands/moon-shell/actors/shear-crab/`
- **Island / Category**: `moon-shell`（月贝岛）/ `mob`（杂兵）
- **Author / Owner**: `gemini-collaborator`
- **License**: `Apache-2.0`

## 1. 原创性与来源声明 (Provenance & IP Cleanliness)

1. **100% 纯代码程序化生成**：本目录下的全部三维网格、顶点色、关节层级、解析式平底楔形六足接地运动学及 8 段关键帧动作均使用 TypeScript + Three.js (`BufferGeometry` / `Bone` / `MeshStandardMaterial.onBeforeCompile`) 原创编写，且所有几何体已移除冗余 `uv` 属性。
2. **零外部二进制与零参考像素内嵌**：不包含任何 `.glb`、`.blend`、外部纹理贴图、网络请求、第三方商店模型或概念图/私有 GIF 像素。
3. **设计对齐参考（仅作造型剪影、比例与色板对照，未内嵌）**：
   - `assets/concept/03-ten-monster-concepts.png`（上排第 4 只：低重心宽扁折面珊瑚红蟹壳、纯珊瑚红犀利 V 字压眉折棱、侧后甲翼 `4.5 mm` 暖白切边、背甲主副两株具真实三维前后 `±Z` 分叉景深的方棱平切珊瑚枝、宽平底六棱饱满榄核体左右不等大双钳与零缝隙严密闭合暖象牙四棱锥尖端、内凹深棕紫眼腔与 `≤ 1.2 mm` 贴合倒八字暖米白杏仁眼、六条加粗折面平底楔形步足）。
   - `docs/monster-roster.json`（剪贝蟹 / 横行剪蟹：不等大双钳、大钳连续无断阶大幅张开预警、双臂前探上下错位 X 字交叉剪刀夹击与打空合钳停顿）。
   - `docs/visual-production-spec-v2.1-zh.md` 与 `docs/webgl-asset-production-zh.md`（友敌蟹剪影分流、杂兵预算门槛与职责隔离边界）。
   - 架构接口对齐标杆：`src/islands/morning-moss/actors/moss-hopper/`（支持 `DeepPartial<ShearCrabAssetSpec>` 递归合并、`customProgramCacheKey`、`setTelegraph()`、`setHitFlash()` 与 `getSurfaceFeedback()`）。

## 2. 实测工程预算指标 (Verified Budget Metrics)

| 指标项 | 实测值 | 杂兵规范门槛 | 状态 |
| --- | ---: | --- | --- |
| 三角面数 (`triangles`) | **974 tris** | `700–1,150 tris`（硬上限 `400–1,200`） | PASS |
| 骨骼数量 (`bones`) | **17 `THREE.Bone`** | `14–18` 动骨（硬上限 `8–18`） | PASS |
| 材质数量 (`materials`) | **2** (`surfaceMaterial` + `cutEdgeMaterial`) | 严格 `2` 材质（含 `customProgramCacheKey`） | PASS |
| 合并后网格数 (`meshes`) | **16 `THREE.Mesh`** | 每根可视骨合并为单 `BufferGeometry`（`0` 冗余 `uv`） | PASS |
| 动作片段 (`clips`) | **8** (`idle`, `move`, `turn`, `charge`, `attack`, `hit`, `recover`, `defeat`) | 完整 8 动作 | PASS |
| 挂点数量 (`sockets`) | **14** | 双钳尖挂点与几何锥尖误差 `0.044 mm` / `0.049 mm`（`< 3 mm`） | PASS |
| 全动作接地范围 (`minWorldY`) | **`[0.00013 m, 0.00015 m]`** | 全 8 动作严格落在 `[0.0000, 0.0006 m]` 零穿地零悬空 | PASS |
| 主/副珊瑚局部 `Z` 景深 | **`0.1702 m` / `0.1433 m`** | 主珊瑚局部 `Z` 景深 `≥ 0.14 m` | PASS |
| 单件压缩体积 (`runtimeBytes`) | **42188 bytes** (`esbuild --minify --external:three`) | `50–120 KB` 以内 | PASS |

## 3. 职责隔离与安全边界核验

- **着色器反馈默认归零**：`uTelegraph`（暖橙 `#FF8826` Fresnel 边缘光）与 `uHitFlash`（暖纸白 `#FFFDF7` 混合）初始值均为 `0`；`charge` / `hit` 动作绝不擅自修改着色器 uniform，统一由外部战斗系统通过 `setSurfaceFeedback()`、`setTelegraph(weight)`、`setHitFlash(weight)` 驱动，并可通过 `getSurfaceFeedback()` 读取当前状态。
- **零越权逻辑**：演员内部不修改世界根位移（`root.position` 始终保持 `(0, 0, 0)`），不包含碰撞盒、伤害判定、地面预警贴花或粒子生成器；`dispose()` 完整释放全部 `BufferGeometry` 与 `MeshStandardMaterial` 并清空 `ownedGeometries.length = 0`。
- **本地验证范围声明**：已在本地无头 Chromium WebGL2 环境下完成多视角、全 8 动作序列帧与 360° 短录像真实渲染复验；尚未合并至 `dist/ripple-islands.html` 主游戏循环，待整合方统一验收。
