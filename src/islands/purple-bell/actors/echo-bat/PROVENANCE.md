# PROVENANCE — A007 回音蝠 (`echo-bat`)

- **任务号 / 资产编号**：Task `04` / `A007`
- **所属岛屿与目录**：紫钟岛（`purple-bell`）· `src/islands/purple-bell/actors/echo-bat/`
- **制作方式**：100% 原创纯代码程序化 Three.js / TypeScript 折纸蒙皮分件实现（单合批 `THREE.SkinnedMesh` + 14 根层次化 `THREE.Bone` + 双材质组：折纸哑光纸面与 `#FAF6EE` 暖纸白裁切边）。
- **设计对照依据**（仅作视觉剪影、色板与低悬动作规范核对，零像素、零贴图、零外部 `.glb`/`.blend` 嵌入运行时）：
  - `docs/art-review-index-zh.md`（按规范以 `03b` 低悬修订版覆盖旧 `03` 落地蝙蝠造型）
  - `docs/visual-production-spec-v2.1-zh.md`（贴地低悬、平砍可命中身位、正下方 `y = 0` 固定实色深投影）
  - `docs/webgl-asset-production-zh.md` & `docs/rig-acceptance-zh.md`
  - `src/actors/assetAdapter.ts`（原生兼容 `ripple.actor/v1` `AuthoredActor` 与 `moss.foe.<id>.strike/weak/head/ground` 物理锚点）
- **许可证与零侵权声明**：本目录下的所有几何拓扑算法、顶点色板、骨骼层级、动作曲线与着色器反馈接口均由协作者原创编写，以仓库一致的 **Apache-2.0** 许可发布，不含任何第三方版权模型、扫描件、贴图、字体或私有参考图文件。
