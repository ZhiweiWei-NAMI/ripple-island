# PROVENANCE · A059 月贝钥印 (`moon-seal`)

- **Asset ID**: `A059`
- **Display Name**: 月贝钥印 (`moon-seal`)
- **Repository Target**: `src/content/shared/items/moon-seal/`
- **Project**: `ZhiweiWei-NAMI/ripple-island` (Task 30)
- **Date**: `2026-12-09`
- **Author / Owner**: `ZhiweiWei-NAMI/ripple-island` (100% original procedural TypeScript/Three.js geometry + hand-authored SVG vector papercraft)
- **License**: `Apache-2.0` (project-native procedural source code and vector artwork; zero external third-party models, textures, fonts, or scraped assets; redistribution-clean for single-HTML offline packaging)

## Visual & Structural Specification Alignment

- **Concept Alignment**: Authored to match the `08b` seal concept silhouette and palette:
  - Five-lobed cloud-scallop antique gold outer key frame (`#D9B15F` / `#B58B3D`) with `#FAF6EE` warm paper-white inner/layer cut edges and bottom shaft carrying a right-side (`+X`) double-tooth `F` key bit.
  - Recessed deep-sea teal basin (`#396A7A` / `#2A5361`) extending into the vertical U-shaped key stem channel.
  - Two staggered paper-cut sea-foam and curling wave crest layers (`#7FB2BE` / `#DCE9E6`).
  - Central 3D corrugated 7-ridge / 6-valley radiating pearl scallop shell (`#F5E8D3` / `#E4D0B4`) with symmetric rounded bottom double auricle ears (`shell_emblem`).
  - Left-right symmetric `-Z` back relief featuring a centered 3D antique gold key spine, centered upward-cradling 3D crescent moon emblem, and symmetric twin sea-tide arc reliefs beneath the crescent.

## Verified Engineering Metrics

| Metric | Measured Value | Budget / Requirement |
|---|---|---|
| `icon.svg` Size | `7,239 B` | `3,200–9,500 B` (`128×128`, transparent background) |
| Minified ESM Bundle (`--external:three`) | `11,384 B` | Standalone Three.js procedural module |
| Combined Runtime Bytes (`runtimeBytes`) | `18,623 B` (`18.19 KB`) | `10,240–35,840 B` (`10–35 KB`) |
| Total Triangles (`triangles`) | `336 tris` (`204` surface + `132` cut-edge) | `90–340 tris` (hard cap `350`) |
| Degenerate Faces / NaN Normals | `0` / `0` | `0` / `0` |
| Winding & Manifold Check | `100% outward CCW` (`0` unmatched half-edges, all 8 closed sub-solids `V > 0`) | `100% outward CCW`, `deleteAttribute('uv')` |
| Bones | `3` (`root`, `seal_body`, `shell_emblem`) | Required rig hierarchy |
| Sockets | `5` (`ground`, `grip`, `pedestalMount`, `emblemCenter`, `keyBitTip`) | Required sockets |
| Materials / Draw Calls | `2` (`surfaceMaterial`, `cutEdgeMaterial`) / `2` | `<= 2` materials with `customProgramCacheKey`, `uTelegraph=0`, `uHitFlash=0` |
| Grounding (`minWorldY`) | `0.0000 m` (`root.position = (0,0,0)`) | Steady contact at `y = 0.000 m` |
