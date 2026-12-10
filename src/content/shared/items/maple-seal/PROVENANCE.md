# PROVENANCE — A061 赤枫钥印 (`maple-seal`)

- **Asset ID**: `A061` (`src/content/shared/items/maple-seal/`)
- **Display Name**: 赤枫钥印 (Red Maple Key Seal)
- **Authoring Method**: 100% original procedural TypeScript + Three.js (`MapleSealMesh.ts`) and hand-authored layered papercraft vector SVG (`icon.svg`) created for *Ripple Island* (`ZhiweiWei-NAMI/ripple-island`) following the `08b` key-seal concept specification.
- **External Third-Party Assets Used**: None (zero external textures, zero third-party meshes, zero embedded raster images, zero network dependencies).
- **License**: `Apache-2.0` (project-native original source, unrestricted offline single-HTML redistribution).
- **Source URL**: `https://github.com/ZhiweiWei-NAMI/ripple-island/tree/main/src/content/shared/items/maple-seal`
- **Verified Engineering Specifications (2026-12-09)**:
  - Outer key-frame perimeter wall shaded in dark bronze antique gold (`#B58B3D` / `#9A732C`) on `surfaceMaterial`; `#FAF6EE` warm paper-white cut-edge preserved on the inner recessed window bevel and internal twin-fox / foreground maple-leaf papercraft layers.
  - Skeleton Bones (`3`): `root`, `seal_body`, `twin_fox_emblem`
  - Sockets (`5`): `ground`, `grip`, `pedestalMount`, `emblemCenter`, `keyBitTip`
  - Materials (`2`): `maple-seal.surface` + `maple-seal.cut-edge` (`customProgramCacheKey`, default `uTelegraph = 0`, `uHitFlash = 0`)
  - Grounding & Dimensions: `minWorldY = 0.000 m`, `maxWorldY = 0.300 m`, width `0.212 m`, depth `0.038 m`
