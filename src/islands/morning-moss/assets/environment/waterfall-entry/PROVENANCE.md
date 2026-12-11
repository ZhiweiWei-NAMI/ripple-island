# A078 · E14 瀑布与水帘入口 (`waterfall-entry`) — Provenance & Verification

- **Asset ID / Slot**: `A078` · `E14` (`src/islands/morning-moss/assets/environment/waterfall-entry/`)
- **Authoring Method**: 100% original procedural TypeScript / Three.js WebGL2 folded-papercraft `THREE.SkinnedMesh` generator (`WaterfallEntryProp.ts` + `asset.json`).
- **License**: `Apache-2.0` (project-owned original code; zero third-party meshes, textures, fonts, or concept image pixels embedded).
- **Visual Calibration**:
  - `assets/concept/11-interaction-states.png` (bottom-center): deep purple-brown origami cliff walls capped by scalloped wavy moss-green turf (`#8DB865`, `#689754`) and top fern tuft; dual-layer teal/aqua folded water ribbons (`#4FB5C6`, `#7BD1DF`) and `#FAF6EE` foam puffs falling into a semicircular shallow pool; `'parted-reveal'` gathers the water curtain leftward to expose the dark arched secret alcove and four-leaf clover emblem (`secretAlcoveSocket`, `chestSocket`).
  - `assets/concept/02-morning-moss-hud-approved.png` (top-right) & `assets/concept/05-six-location-studies.png` (top-left): hanging heart-leaf vines along left/right cliff pillars and warm golden crystal/shrine glow inside the revealed grotto chamber.
- **Runtime Contract**:
  - Single `THREE.SkinnedMesh` (`meshes: 1`), 3 `THREE.FrontSide` materials (`surfaceMaterial`, `cutEdgeMaterial`, `emissiveMaterial`), `setState('curtain-closed' | 'parted-reveal')`, continuous `setTransitionProgress(0..1)`, `sampleAnimation(timeSec)`, `getNavigationProxy()`, `setSurfaceFeedback` / `setTelegraph` / `setHitFlash`, `getSocketWorldPosition`, `getBudgetStats`, and `dispose()`.
