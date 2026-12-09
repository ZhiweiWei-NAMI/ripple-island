# A082 `E18 贝壳折梯`（`shell-folding-stair`）溯源与制作合规说明

## 1. 资产归属与许可
- **资产编号 / ID**：`A082`（`E18`） / `shell-folding-stair`（任务号 `41` 第二件，`src/islands/moon-shell/assets/environment/shell-folding-stair/`）
- **所属岛屿与类别**：月贝岛（`moon-shell`）·《回音贝洞》捷径折叠阶梯机关（`environment-mechanism`）
- **交付清单**：`ShellFoldingStairProp.ts`、`index.ts`、`asset.json`、`manifest.json`、`PROVENANCE.md`
- **开源许可**：`Apache-2.0`（100% 原创 TypeScript/Three.js 程序化纸雕几何与 6 级串联手风琴铰链运动学，零外部贴图/网格/原画像素嵌入）

## 2. 定稿原画 `05` 月贝岛扇贝视觉与 6 级真实铰链手风琴机构
- 严格依据 `docs/visual-production-spec-v2.1-zh.md`（「放下阶梯等应预留变化状态」）、`docs/world-plans/moon-shell.design.json`（`folded-back-stairs` 贝背折纸梯）与 `assets/concept/05-six-location-studies.png` 中上月贝岛珍珠扇贝视觉语言制作：
  - **上端扇贝纹铰链座台（`topLandingY = 1.50m`）**：蜜金砂岩高台边托上方铺设 7 瓣放射状珍珠白/浅珊瑚/淡丁香虹彩扇贝棱盘、立式 5 瓣折纸扇贝背冠、中央多面体月光珍珠（`#FFFBF2`）、左右对称螺旋贝耳护柱及横贯象牙纸管转轴销。
  - **6 级串联真实铰链 Z 字手风琴折梯（`stair_seg_1..6`）**：每级均由珊瑚贝母粉双层厚卡纸立板（`#E6C6B8`）、暖珍珠白水平踏板（`#F7EFE2` + 贝母防滑压纹条）、奇偶微错位伸缩扇贝弧形折翼护边及醒目 `#FAF6EE` 暖白卡纸切边构成。
  - **收起/放下双态与零穿地/零自穿模**：支持 `setStairState('folded' | 'deployed')`、`setDeployProgress(0..1)` 与 `update(dtSec)`；`0 = folded` 时 6 级骨骼绕各自铰链轴呈 Z 字折扇紧凑收纳于上平台锚座处（`y ≈ 1.40–1.86m`），下方完全悬空且各层卡纸保留真实厚度间隙；`1 = deployed` 时 6 级阶梯顺滑展开锁定，最末级底脚稳稳落于 `y = 0.000m` 下地面，全过程 `0..1` 任意进度严格满足 `minWorldY >= 0.000m` 零穿地。

## 3. 预算合批与工程边界
- 全组件仅使用 `surfaceMaterial` 与 `cutEdgeMaterial`（含 `#FAF6EE` 暖白切边与 `emissive: 0x241f1a` 暖底色），同骨骼静态部件通过 `mergeTwoGroupGeometries()` 合批为 `7` Meshes / `14` Draw Calls。
- `getNavigationProxy()` 只读返回 `deployed` 时的斜坡攀爬走廊参数与 `folded` 时的未连通状态；支持 `DeepPartial` 递归配置合并（包括动态适配自定义 `topLandingY`）与幂等 `dispose()`。
