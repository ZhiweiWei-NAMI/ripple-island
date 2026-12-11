# A005 横行剪蟹（`shear-crab`）溯源、设计与版权合规声明（PROVENANCE）

## 1. 资产身份与归属路径

- **任务分派编号**：任务号 `03` 第一件（`A005 横行剪蟹`）
- **资产 ID / 外观标识 / 所属岛屿 / 类别**：`shear-crab`（`look: 'scissor-crab'`） / 月贝岛（`moon-shell`） / 杂兵（`mob`）
- **目标仓库路径**：`src/islands/moon-shell/actors/shear-crab/`
- **交付清单**：`ShearCrabRig.ts`、`index.ts`、`asset.json`、`manifest.json`、`PROVENANCE.md`（纯可编辑 TypeScript / JSON / Markdown 源码，零编译产物、零预览 HTML、零图片混入）

## 2. 设计规范对照与造型实现要点

本资产严格对照《涟漪群岛》仓库规范文档（`docs/asset-assignments-65-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/webgl-asset-production-zh.md`、`docs/monster-roster.json`）进行程序化三维纸雕建模与单网格骨骼蒙皮合批：

1. **`THREE.SkinnedMesh` 单网格双材质组蒙皮合批**：
   - 保留完整 15 根 `THREE.Bone` 关节层级树，在 Rest Pose 下将全部纸雕分件顶点变换至 `root` 绑定空间并写入刚体单骨 `skinIndex` / `skinWeight`，合并为 **1 个双材质组 `THREE.SkinnedMesh`**（组 0 为 `surfaceMaterial`，组 1 为 `cutEdgeMaterial`，均开启 `flatShading: true, side: THREE.DoubleSide`），每实例仅需 `2` 次 Draw Call。
2. **折面珊瑚砖红宽扁蟹壳、全封闭双层后裙甲与暖白纸边保护**：
   - 采用珊瑚砖红色阶（顶亮 `#D96E57`、中面 `#C85A48`、暗折面 `#A44434`、腹底深影 `#8B3628`）构建宽扁低伏折纸甲壳与 M 形压低眉檐；背面构建六面全封合双层折纸后裙甲与腹节折板；`cutEdgeMaterial` 在 `#include <opaque_fragment>` 前施加暖纸白最低明度保护，杜绝 `#FAF6EE` 模切纸边背光发黑。
3. **背甲两株不对称粗壮六棱折面珊瑚枝角**：
   - 背甲顶面生长两株高度、粗细与向后外侧（`-Z` / `±X`）立体伸展倾角明显不对称的六棱折面珊瑚块体，枝端采用干净利落的珊瑚红（`#E27960`）平切多边形封顶，正视、侧视、背视与 2.5D 斜俯视均具饱满立体块面感。
4. **深褐共面内凹面罩腔与 `+1.5 mm` 贴合杏仁纸雕双眼**：
   - 左右面罩内壁由精确正交平面基构建，两枚向内下方倾斜的杏仁形暖米白模切纸片双眼（`#F7EAC8` 面 + `#FAF6EE` 切边）沿面罩平面法向统一微浮 `+1.5 mm`，零穿模、零悬空；双螯向外侧下方展开，确保 33° `S` / `SE` / `SW` 游戏斜俯视全动作双眼 0% 遮挡。
5. **`1.12×` vs `0.72×` 强对比不对称双螯与真开合双剪刃**：
   - 自身右侧主剪螯（`claw_r`，正面画面左侧）放大至 `1.12×`，自身左侧副切螯（`claw_l`，正面画面右侧）收至 `0.72×`（由 `asset.json` 的 `primaryClawScale` 与 `secondaryClawLengthScale` 真实驱动）；腕节自然弯入掌窝收口，珊瑚红掌节与象牙白上动指（`pincer_upper`）+ 下定指（`pincer_lower`）沿 V 形折面干净衔接，蓄力大张呈现清晰 V 形大剪刀轮廓且零穿模，攻击闭合严丝合缝成象牙钻石锥尖。
6. **宽厚折面步足（`y = 0.000m` 精确触地）与高辨识度 `move` / `defeat` 姿态**：
   - 四条宽厚折纸板面步足在待机与支撑态精确落于 `y = 0.000m`；`move` 具备大幅度四足交替抬腿与横向迈步摆动；`defeat` 甲壳大幅塌落贴近地面、双螯无力外摊平贴地面、四足外劈、珊瑚枝垂落。

## 3. 架构边界与 `ripple.actor/v1` 契约兼容

- **`ripple.actor/v1` 原生适配**：同时导出独立 `createShearCrabRig` 与零外部路径依赖的 `shearCrabActor`（`schema: 'ripple.actor/v1'`, `look: 'scissor-crab'`）及 `createShearCrabAdapter(entityId)`，完整挂载 `moss.foe.<entityId>.{strike,weak,head,ground}` 物理锚点并保留全部 11 个既有挂点。
- **职责隔离与折面闪白保留**：`ShearCrabRig.sampleClip/update` 严禁修改 `root.position`，世界位姿（`pawn.x/y/z/yaw`）与状态映射仅在 `ActorAdapter.update(state, pawn)` 包装层同步；`uTelegraph` 与 `uHitFlash` 在 `#include <opaque_fragment>` 前作用于 `outgoingLight` 并保留约 30% 折面明暗梯度，受击闪白时折纸棱线依然清晰。
- **内存安全**：`dispose()` 显式释放 `skeleton.dispose()`、合批 `geometry.dispose()` 与双纸艺材质，销毁实例零几何与骨骼纹理泄漏。

## 4. 原创性、许可证与合规声明

- **100% 纯代码原创实现**：本目录下全部几何顶点、拓扑索引、顶点着色、蒙皮权重、骨骼层级、挂点与动作插值曲线均由 TypeScript + Three.js 数学过程式生成，零外部模型或参考图像素嵌入，完全兼容 **Apache License 2.0（Apache-2.0）**。
