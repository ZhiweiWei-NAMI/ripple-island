# PROVENANCE — `A075` `E11` 营火／长椅 (`camp-and-bench`)

## 1. Asset Identity & Ownership
- **Asset Code / Env ID**: `A075` / `E11`
- **Module ID**: `camp-and-bench` (`CampAndBenchProp`, `createCampAndBenchProp`)
- **Repository Path**: `src/content/shared/environment/camp-and-bench`
- **Category / Island**: `environment` / `shared` (reusable across Harbor Dock, Maple Cliff Overlook, Wind-Lantern Promenade, and Lighthouse Rest Stops)
- **Author / Maintainer**: `gemini-collaborator` (Task 38)
- **License**: `Apache-2.0` — 100% original procedural TypeScript / Three.js `BufferGeometry` construction. Zero external 3D meshes, textures, or concept-art pixels are embedded in runtime code or JSON.

## 2. Visual & Design References (Read-Only Study)
- `assets/concept/05-six-location-studies.png` — studied for sea-view origami timber bench proportions, dual-slat warm wood seat, splayed A-frame legs with protruding mortise-and-tenon ends, and `#FAF6EE` warm paper-white cut edges.
- `assets/concept/12-lighthouse-finale.png` — studied for warm stone-ring campfire silhouette, layered honey-gold / coral-orange origami flame tongues, and cozy coastal rest-point color harmony.
- `docs/visual-production-spec-v2.1-zh.md` & `docs/webgl-asset-production-zh.md` — V2.1 modular reuse rule ("长椅的纸飞机另做可复用小件"): folded white paper dart airplane mounted on the bench's right-end `paperPlane` socket and independently toggleable via `setPaperPlaneVisible(boolean)` (default `true`).

## 3. Audited Budget & Topology Metrics
| Metric | Measured Value | Target / Budget | Status |
| --- | ---: | --- | --- |
| Triangles (`combo` full state) | `284` | `180–295` tris (env prop `30–300` limit) | PASS |
| Part Breakdown | `148 + 18 + 82 + 24 + 12` | `bench_body` (148), `paper_plane` (18), `campfire_base` (82), `flame_outer` (24), `flame_core` (12) | PASS |
| Bones (`THREE.Bone`) | `6` | `4–8` bones (`root_ground`, `bench_root`, `paper_plane`, `campfire_root`, `flame_outer`, `flame_core`) | PASS |
| Materials | `2` | `<= 2` (`surfaceMaterial` + `cutEdgeMaterial` `#FAF6EE`) | PASS |
| Batched Meshes / Draw Calls | `5` / `9` | `<= 6` meshes / `<= 10` Draw Calls (`mergeTwoGroupGeometries` per bone) | PASS |
| Minified Runtime Bundle (`esbuild --minify`) | `26,160` bytes | Compact procedural module (`external:three`) | PASS |
| Outward CCW Winding / Normals | `0` degenerate, `0` flipped | 100% outward CCW (`cross.dot(normal) > 0`), unit normals | PASS |
| Ground Clamping (`minWorldY`) | `0.000000` m | `worldY >= 0` across all states, variants, 20 animation steps, and `DeepPartial` overrides | PASS |

## 4. State, Variant & Boundary Contract
- **Campfire States**: `setCampState('unlit' | 'ember' | 'lit')` updates bone transforms and per-vertex `color` + `aSelfIllum` attributes (`unlit` hides flame tongues and cools charcoal bed; `ember` glows deep ruby charcoal with low ember tongue; `lit` expands multi-layer swaying origami flame tongues). Per-instance vertex attributes keep multi-instance R3F state changes independent without uniform collisions.
- **Variants & Reusable Sub-Prop**: `setVariant('combo' | 'bench-only' | 'campfire-only')` and `setPaperPlaneVisible(boolean)` toggle visibility and dynamically filter `getNavigationProxy()` colliders.
- **Sockets**: `ground`, `seatCenter`, `seatLeft`, `seatRight`, `paperPlane`, `fireCore`, `smokeTop`.
- **System Boundary**: Visuals and read-only `getNavigationProxy()` footprint only; zero checkpoint, save, or healing game logic embedded. `uTelegraph` and `uHitFlash` default strictly to `0` with `aFeedbackMask` isolating `cutEdgeMaterial` (`0.18`).

## 5. Verification Record
- `tsc --noEmit` against project strict `ES2022` / `Bundler` TypeScript config: `0 errors`.
- Automated Node ESM geometry, `DeepPartial` override (`0 NaN`), and double `dispose()` idempotency audit: `PASS`.
- Headless Chromium WebGL2 (`ANGLE / SwiftShader`) 9-view inspection sheet (`A075_camp_and_bench.png`): visually verified front/side/back silhouettes, `unlit / ember / lit` contrast, paper airplane toggle, and `bench-only` / `campfire-only` variants.
