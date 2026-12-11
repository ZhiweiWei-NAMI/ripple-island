# PROVENANCE · A060 紫钟钥印 (`bell-seal`)

- **Asset ID**: `A060`
- **Display Name**: 紫钟钥印 (`bell-seal`)
- **Repository Target**: `src/content/shared/items/bell-seal/`
- **Project**: `ZhiweiWei-NAMI/ripple-island` (Task 30)
- **Date**: `2026-12-09`
- **Author / Owner**: `ZhiweiWei-NAMI/ripple-island` (100% original procedural TypeScript/Three.js geometry + hand-authored SVG vector papercraft)
- **License**: `Apache-2.0` (project-native procedural source code and vector artwork; zero external third-party models, textures, fonts, or scraped assets; redistribution-clean for single-HTML offline packaging)

## Visual & Structural Specification Alignment

- **Concept Alignment**: Authored to match the `08b` seal concept silhouette and palette:
  - Arch-lobed belfry-niche antique gold outer key frame (`#D9B15F` / `#B58B3D`) with `#FAF6EE` warm paper-white cut edges and bottom shaft carrying a right-side (`+X`) double-tooth `F` key bit.
  - Recessed deep dusk-purple inner basin (`#4D384D` / `#39273A`) extending down into the vertical U-shaped key stem channel.
  - Pale-gold sandstone twin tapered belfry pillars and curved pagoda-peak arch crossbeam (`#DFC08E` / `#C49F68`).
  - Two-layer smoky-purple stepped arch plinth (`#7B5D79` / `#644963`) framing the bell cavity with full swing clearance.
  - Articulated 3D multi-faceted smoky-purple bronze chime bell (`#C8A59E` / `#9E7A84`) with golden dome cap, flared golden waist/mouth rim, and bottom 3D round golden clapper bead (`#E2B45A`) bound to `bell_clapper_pivot` for non-clipping harmonic pendulum resonance via `update(dtSec)`.
  - Left-right symmetric `-Z` back relief featuring a centered 3D antique gold key spine branching into a resonant U-tuning fork flanked by twin acoustic wave chevrons.

## Verified Engineering Metrics

| Metric | Measured Value | Budget / Requirement |
|---|---|---|
| `icon.svg` Size | `7,273 B` | `3,200–9,500 B` (`128×128`, transparent background) |
| Minified ESM Bundle (`--external:three`) | `12,073 B` | Standalone Three.js procedural module |
| Combined Runtime Bytes (`runtimeBytes`) | `19,346 B` (`18.89 KB`) | `10,240–35,840 B` (`10–35 KB`) |
| Total Triangles (`triangles`) | `332 tris` (`220` surface + `112` cut-edge) | `90–340 tris` (hard cap `350`) |
| Degenerate Faces / NaN Normals | `0` / `0` | `0` / `0` |
| Winding & Manifold Check | `100% outward CCW` (`0` unmatched half-edges, all 11 closed sub-solids `V > 0`) | `100% outward CCW`, `deleteAttribute('uv')` |
| Bones | `3` (`root`, `seal_body`, `bell_clapper_pivot`) | Required rig hierarchy with active `update(dtSec)` pendulum swing |
| Sockets | `5` (`ground`, `grip`, `pedestalMount`, `emblemCenter`, `keyBitTip`) | Required sockets |
| Materials / Draw Calls | `2` (`surfaceMaterial`, `cutEdgeMaterial`) / `2` | `<= 2` materials with `customProgramCacheKey`, `uTelegraph=0`, `uHitFlash=0` |
| Grounding (`minWorldY`) | `0.0000 m` (`root.position = (0,0,0)`) | Steady contact at `y = 0.000 m` |
