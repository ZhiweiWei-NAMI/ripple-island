# A077 · E13 可碎裂假墙 (`fold-crack-wall`) — Provenance & Verification

- **Asset ID / Slot**: `A077` · `E13` (`src/content/shared/environment/fold-crack-wall/`)
- **Authoring Method**: 100% original procedural TypeScript / Three.js WebGL2 folded-papercraft `THREE.SkinnedMesh` generator (`FoldCrackWallProp.ts` + `asset.json`).
- **License**: `Apache-2.0` (project-owned original code; zero third-party meshes, textures, fonts, or concept image pixels embedded).
- **Visual Calibration**:
  - `assets/concept/11-interaction-states.png` (bottom-left): smoky-purple layered origami rock wall (`#8F7D8C`, `#746375`) with sloped warm-sandstone top bevel (`#DFCDB4`), central Y-shaped crease with `#FAF6EE` warm-white cut-edge, base grass tufts & pebbles, breaching into a jagged triangular arch revealing the `#312736` dark-purple passage with 4 rock-paper shards folded onto the left and right threshold shoulders.
  - `assets/concept/05-six-location-studies.png` (top-right): `'cracked-hint'` warm amber-gold light (`#FFB84D` / `#FFE394`) seeping through the Y-shaped rock fracture.
- **Runtime Contract**:
  - Single `THREE.SkinnedMesh` (`meshes: 1`), 3 `THREE.FrontSide` materials (`surfaceMaterial`, `cutEdgeMaterial`, `emissiveMaterial`), `setState('intact' | 'cracked-hint' | 'breached')`, continuous `setTransitionProgress(0..1)`, `sampleAnimation(timeSec)`, `getNavigationProxy()`, `setSurfaceFeedback` / `setTelegraph` / `setHitFlash`, `getSocketWorldPosition`, `getBudgetStats`, and `dispose()`.
