# A010 顺风纸鸢（`paper-kite`）溯源与制作合规说明

## 1. 资产归属与许可
- **资产编号 / ID**：`A010` / `paper-kite`（任务号 `05` 第二件，`src/islands/wind-lantern/actors/paper-kite/`）
- **所属岛屿与类别**：风灯岛（`wind-lantern`）· 贴地低悬杂兵（`mob`）
- **交付清单**：`PaperKiteRig.ts`、`index.ts`、`asset.json`、`manifest.json`、`PROVENANCE.md`
- **开源许可**：`Apache-2.0`（100% 原创 TypeScript/Three.js 程序化几何、骨骼蒙皮与动作曲线，零外部贴图/网格/参考图嵌入）

## 2. 定稿原画 `03b` 几何拓扑与非对称拼色精确对齐
- 严格依据 `docs/art-review-index-zh.md`（「以 03b 覆盖回音蝠和顺风纸鸢；旧轮式造型弃用」）、`docs/visual-production-spec-v2.1-zh.md` 与 `assets/concept/03b-two-low-hover-revisions.png` 右半幅定稿制作，**零旧木轮雪橇架残余**。
- **宽长菱形横置拓扑（1.72 : 1）**：正面 `Compass S (yaw = 0°)` 时彩绘面朝向 `+Z` 并绕 `X` 轴微向后仰 `0.39 rad (~22.3°)` 面向 2.5D 斜俯镜头；水平长竹骨沿局部 `X` 轴横置（左前鼻尖 `x = -0.355m`、中心方形红纸绑结 `x = -0.02m, y = 0`、右侧尾端顶点 `x = +0.45m`），竖向短竹骨沿局部 `Y` 轴纵置（上下顶底角 `y = ±0.255m` 均为干净竹骨尖端与纸面折边，绝无尾箍或飘带），`wing_upper` / `wing_lower` 沿水平长竹骨上下呼吸扇翼。
- **非对称风车交错四象限拼色与双竖椭圆眼**：内层大菱形为暖奶油纸色（`#F5E6C5` / `#EFE0BC`）；左上外沿近左鼻尖段为青绿（`#4D8983`）、中上至上顶角段为蜜金黄赭（`#E6B257`）；右上外沿近上顶角至中段为青绿（`#4D8983`）、近右尾箍尖角大三角为蜜金黄赭（`#E6B257`）；右下外沿近下底角至中段为蜜金黄赭（`#E6B257`）、中右段为青绿（`#4D8983`，最右尖角微收黄赭）；左下整条外沿全为青绿（`#4D8983`）。两只深紫竖椭圆纸片眼（`#53425E` + `#FAF6EE` 暖白切边）均位于水平长竹骨上方（`y > 0`），分落竖向短竹骨左右两侧奶油区内并微浮防穿模；**背面（`-Z`）为双层原木牛皮纸褐面（`#C49A5C` / `#AD8347`）+ 十字立体背竹骨 + 三角提线系扣，背面无眼睛**。
- **右端尾箍与零穿地双燕尾飘带**：右侧水平顶点 `tail_knot (x = +0.45m, y ≈ 0.50m)` 挂载双圈砖红折纸尾箍（`#C85A48`）及 7 骨骼合批 `SkinnedMesh` 双燕尾红飘带（`#CE604D` / `#B74E3D` + `#FAF6EE` 切边），呈错落双 S 形顺风延展（常态最低点 `y ≈ 0.093m`），经 `SkinnedMesh.applyBoneTransform` 全 8 动作全帧逐顶点实测 `minWorldY = 0.03200m >= 0.008m`（零穿地）。

## 3. 合批性能、双材质阴影隔离与工程健壮性
- **同骨骼静态合批与预算指标**：`774` triangles、`14` bones、`2` materials（`cutEdgeMaterial` 带 `emissive: 0x241f1a, emissiveIntensity: 0.18` 暖底色防背光发黑）、**`7` meshes、`13` draw calls**；`SkinnedMesh` 绑定后显式计算 `boundingBox` 与 `boundingSphere`。
- **阴影反馈隔离与健壮接口**：通过顶点属性 `aFeedbackMask`（本体与飘带 `1.0`，`y = 0.003m` 地面深紫灰阴影盘 `#4B3E4D` 为 `0.0`）确保 `setTelegraph` / `setHitFlash` 不污染地面阴影；构造函数支持 `DeepPartial<PaperKiteAssetSpec>` 递归深合并（局部覆写嵌套 clip 参数零 `NaN`），`dispose()` 清空内部几何与骨架引用数组保证幂等安全。
