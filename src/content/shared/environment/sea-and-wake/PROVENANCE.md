# Provenance & Licensing — A068 E04 海面及航迹 (`sea-and-wake`)

- **Asset ID**: `A068` / `E04` / `sea-and-wake`
- **Target Path**: `src/content/shared/environment/sea-and-wake/`
- **Category**: Shared Environment Component (`environment`)
- **Author / Owner**: `gemini-collaborator` (Task 34, Asset 2, verified 2026-12-09)
- **License**: `Apache-2.0`

## Originality & Zero-Embedding Declaration

1. **100% Pure Procedural TypeScript / Three.js Geometry**: Every vertex, normal, color attribute, UV coordinate, and cardstock polygon in `SeaAndWakeModule.ts` (`sailing-wake-patch` 2.5D layered sea swell terraces with `#FAF6EE` V-shaped dual wake wings, origami folded bow wave curls, and elliptical wake foam cutouts; `open-sea-swell` `4m × 4m` periodic seamless ocean swell tile; `updraft-sea-rings` concentric origami sea ripple rings and grounded spiral ascending wind-ribbon fins; and `createSeaAndWakeBatch` `THREE.InstancedMesh` batcher) is generated algorithmically at runtime from mathematical formulas.
2. **Zero External Binary, Mesh, Texture, or Pixel Embedding**: No external `.glb`, `.gltf`, `.obj`, `.blend`, `.png`, `.webp`, Base64 textures, third-party meshes, or concept-art pixels are imported or embedded anywhere in this package.
3. **Design & Proportion Study References (Visual Inspection Only, Not Embedded)**:
   - `docs/asset-assignments-65-zh.md` (Task 34 — `A068 E04 海面及航迹`)
   - `docs/visual-production-spec-v2.1-zh.md` & `docs/webgl-asset-production-zh.md` (2.5D papercraft `1.4–2.0 cm` layered wave cardstock steps, `#2E7D8F` → `#3C93A5` → `#58B4C4` sea palette, `#FAF6EE` warm paper-white wake wings and cut edges, `360–740` triangles budget, `2` materials / `2` draw calls)
   - `assets/concept/01-connected-islands.png` & `assets/concept/05-six-location-studies.png` (inspected strictly for paper-boat V-wake geometry, stepped ocean wave bands, and six-island color harmony)
