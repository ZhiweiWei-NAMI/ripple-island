# PROVENANCE — A062 风灯钥印 (`wind-seal`)

- **Asset ID**: `A062` (`src/content/shared/items/wind-seal/`)
- **Display Name**: 风灯钥印 (Wind Lantern Key Seal)
- **Authoring Method**: 100% original procedural TypeScript + Three.js (`WindSealMesh.ts`) and hand-authored layered papercraft vector SVG (`icon.svg`) created for *Ripple Island* (`ZhiweiWei-NAMI/ripple-island`) following the `08b` key-seal concept specification.
- **External Third-Party Assets Used**: None (zero external textures, zero third-party meshes, zero embedded raster images, zero network dependencies).
- **License**: `Apache-2.0` (project-native original source, unrestricted offline single-HTML redistribution).
- **Source URL**: `https://github.com/ZhiweiWei-NAMI/ripple-island/tree/main/src/content/shared/items/wind-seal`
- **Verified Engineering Specifications (2026-12-09)**:
  - Outer key-frame perimeter wall shaded in dark bronze antique gold (`#B58B3D` / `#9A732C`) on `surfaceMaterial`; `#FAF6EE` warm paper-white cut-edge preserved on the inner recessed cloud-arch window bevel and internal wave / fan-beam / lighthouse doorway papercraft layers.
  - Skeleton Bones (`3`): `root`, `seal_body`, `beam_pivot`
  - Sockets (`5`): `ground`, `grip`, `pedestalMount`, `lanternBeacon`, `keyBitTip`
  - Materials (`2`): `wind-seal.surface` + `wind-seal.cut-edge` (`customProgramCacheKey`, default `uTelegraph = 0`, `uHitFlash = 0`)
  - Grounding & Dimensions: `minWorldY = 0.000 m`, `maxWorldY = 0.300 m`, width `0.212 m`, depth `0.038 m`
