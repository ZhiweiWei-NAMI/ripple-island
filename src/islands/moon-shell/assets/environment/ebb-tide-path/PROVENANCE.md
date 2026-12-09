# A081 `E17 回潮浅滩通路`（`ebb-tide-path`）溯源与制作合规说明

## 1. 资产归属与许可
- **资产编号 / ID**：`A081`（`E17`） / `ebb-tide-path`（任务号 `41` 第一件，`src/islands/moon-shell/assets/environment/ebb-tide-path/`）
- **所属岛屿与类别**：月贝岛（`moon-shell`）·《涨落潮谜阵》潮汐地形机关（`environment-mechanism`）
- **交付清单**：`EbbTidePathProp.ts`、`index.ts`、`asset.json`、`manifest.json`、`PROVENANCE.md`
- **开源许可**：`Apache-2.0`（100% 原创 TypeScript/Three.js 程序化纸雕几何与潮位插值机构，零外部贴图/网格/原画像素嵌入）

## 2. 定稿原画 `05` 月贝岛视觉还原与三态干湿边界
- 对照 `assets/concept/05-six-location-studies.png` 中上格月贝岛视觉基调、`docs/visual-production-spec-v2.1-zh.md` 与 `docs/world-plans/moon-shell.design.json`（`wet-pocket` 退潮浅滩）构建：
  - **首尾干燥高岸台**：东西两端设有高于最高潮位（`0.242m`）的双层蜜金沙岩岸台（`#F5D090` / `#D7A257`，顶高 `0.34m`），配多面体切面灰紫护礁（`#8F838E`）与暖木系缆短桩（`#B8804A` + `#EAD5AC` 麻绳箍）。
  - **折线蜜金沙脊与踏石**：中段以双层等高线折线沙洲（琥珀湿沙坡 `0.115m` + 蜜金主沙脊 `0.176m`）串联多块错落灰紫扁平踏石（`0.206m–0.216m`）、高潮微露尖顶的中段孤礁路标（`0.288m`）及浅滩珊瑚橙折纸小海星（`#E47158`）。
  - **双层海水剪纸与波浪潮沫花边**：底层铺设 `y = 0.000m` 深海青底托（`#2E7D8F`），上方由 `tide_hub`、`tide_sheet_north/south` 与 `foam_lace_north/south` 驱动南北两侧绿松石浅海剪纸层（`#58B4C4`）及曲折波浪镂空的暖纸白潮沫花边（`#FAF6EE`）。
- **涨退潮连续插值与呼吸**：支持 `setTideState('low-tide' | 'mid-tide' | 'high-tide')`、`setTideLevel(0..1)` 与 `update(dtSec)` 潮沫轻柔往复呼吸；`low-tide (0)` 完整显露干燥蜜金通路，`high-tide (1)` 海水与泡沫合拢封断中段沙洲，全姿态严格保证 `minWorldY === 0.000m` 零穿地。

## 3. 预算合批与工程边界
- 全组件仅使用 `surfaceMaterial` 与 `cutEdgeMaterial`（含 `#FAF6EE` 暖白切边与 `emissive: 0x241f1a` 暖底色），同骨骼静态部件通过 `mergeTwoGroupGeometries()` 合批为 `5` Meshes / `10` Draw Calls。
- `getNavigationProxy()` 只读返回当前潮位是否可通行（`tideLevel <= 0.45` 时 `passable: true`，涨潮封路时 `passable: false`）及走廊航点，零物理/伤害越界逻辑；支持 `DeepPartial` 递归配置合并与幂等 `dispose()`。
