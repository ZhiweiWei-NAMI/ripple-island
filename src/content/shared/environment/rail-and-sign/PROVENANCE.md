# Provenance & Licensing — A074 E10 栏杆／路牌 (`rail-and-sign`)

- **Asset ID**: `A074` / `E10` / `rail-and-sign`
- **Target Path**: `src/content/shared/environment/rail-and-sign/`
- **Category**: Shared Environment Component (`environment`)
- **Author / Owner**: `gemini-collaborator` (Task 37, Asset 2, verified 2026-12-09)
- **License**: `Apache-2.0`

## Originality & Zero-Embedding Declaration

1. **100% Pure Procedural TypeScript / Three.js Geometry**: Every vertex, normal, vertex color, UV coordinate, and polygon in `RailAndSignModule.ts` (`rail-and-sign-combo` 2.4 m double-bar lookout guardrail + corner wayfinding signpost, `guardrail-span-2m4` 2.4 m spliceable straight guardrail span with grounded stone plinths and `#FAF6EE` cut-edged top handrail, `wayfinding-signpost` faceted ballast stone pile + 1.32 m tilted hexagonal post + bidirectional pentagonal pointed thick-cardstock sign blades with `#FAF6EE` 3D origami arrow emblems, and `createGuardrailLineBatch` `THREE.InstancedMesh` continuous perimeter fence batcher) is generated algorithmically at runtime from mathematical formulas.
2. **Zero External Binary, Mesh, Font, Texture, or Pixel Embedding**: No external `.glb`, `.gltf`, `.obj`, `.blend`, `.png`, `.webp`, CJK/Latin font binaries, Base64 textures, third-party meshes, or concept-art pixels are imported or embedded anywhere in this package.
3. **Design & Proportion Study References (Visual Inspection Only, Not Embedded)**:
   - `docs/asset-assignments-65-zh.md` (Task 37 — `A074 E10 栏杆／路牌`)
   - `src/scene/coastLand.ts` (`sign()` pentagonal pointed board geometry and canonical wayfinding semantics: `trial` `#794F3B`, `look` `#48656A`, `return` `#4E6668`)
   - `docs/visual-production-spec-v2.1-zh.md` & `docs/webgl-asset-production-zh.md` (2.5D papercraft layering, `#FAF6EE` warm paper-white cut edges, strict `<= 300` triangle small-component ceiling, `<= 2` `THREE.FrontSide` materials)
   - `assets/concept/01-connected-islands.png` & `assets/concept/05-six-location-studies.png` (inspected strictly for lookout platform double-rail proportion and island color harmony)
