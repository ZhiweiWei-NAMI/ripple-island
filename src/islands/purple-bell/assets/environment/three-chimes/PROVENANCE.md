# 素材出处与零外部侵权声明（PROVENANCE）

- **资产编号与名称**：`A084 · E20` 大中小音钟套件（`three-chimes`）
- **所属任务与路径**：任务号 `42` · `src/islands/purple-bell/assets/environment/three-chimes/`
- **制作方式**：100% 原创纯代码化 TypeScript / Three.js 程序折纸几何与骨骼蒙皮生成（`ThreeChimesProp.ts` + `asset.json`）。
- **设计参考来源**：
  - 仓库内部规范：`docs/asset-assignments-65-zh.md`、`docs/webgl-asset-production-zh.md`、`docs/visual-production-spec-v2.1-zh.md`、`docs/world-plans/purple-bell-interior.design.json`（“大、中、小三个钟用实体尺寸说明低中高，不用读文字也能排顺序”）。
  - 视觉设定对照：逐像素对照 `assets/concept/11-interaction-states.png` 右下格与 `assets/concept/05-six-location-studies.png` 右上格，还原梯形石础烟紫榫卯门式横梁钟架（`#7E6C7D`、`#625264`、`#FAF6EE` 暖白切边）、脚边折纸草簇碎石、前方地面红白条纹敲钟小木槌，以及横梁下自左向右悬挂的 **小（高音 `0.62x`）、中（中音 `0.84x` 菱纹腰带）、大（低音 `1.12x` 双层浮雕宽裙大钟）** 三口蜜金古铜八棱折纸音钟（`#E4B95B`、`#C7963B`）；**未嵌入、未采样、未打包任何参考图像素、外部 `.glb`/`.blend` 模型或第三方贴图**。
- **开源许可与再分发条件**：`Apache-2.0`（与主仓库一致，支持单文件离线 HTML 零外部请求内嵌分发）。
- **第二轮审计闭环与实测工程指标**：
  - **单 `THREE.SkinnedMesh` 合批预算**：实测 `969` 三角面（`300–1,000` 区间内）、`12` 根 `THREE.Bone`（含独立 `bell_small`/`clapper_small`、`bell_medium`/`clapper_medium`、`bell_large`/`clapper_large` 及顶部三枚解谜进度晶石骨）、`3` 材质（`surfaceMaterial` + `#FAF6EE` `cutEdgeMaterial` + `emissiveMaterial`，全部 `THREE.FrontSide` 外向法线，`0` 退化面 / `0` NaN / `0` 绕序翻转）、`meshes = 1`。
  - **小屏单钟敲击剪影可读性与状态复位**：`maxSwingRad` 提升至 `small: 0.46 / medium: 0.38 / large: 0.32 rad`，为被敲击钟叠加同相耦合侧向横滚摆角（`bellRoll = ±cos(ωt)·(0.42·maxSwingRad)·env`，敲击瞬间即呈现 `7.7°–11.1°` 鲜明侧摆剪影偏移，其余两口钟保持静止/微余振，钟舌反相摆角限幅于 `[-0.34, 0.34]` 零穿模，顶部音晶缩放拉大为静止 `0.76` vs 敲击 `0.95 + 0.48·env`）；`setState()` 与 `strikeChime()` 均显式重置 `transitionProgress = 1.0`，`dispose()` 调用 `this.skeleton?.dispose()` 确保 WebGL2 零几何/零纹理泄漏。
