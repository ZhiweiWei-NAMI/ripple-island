# PROVENANCE — `A076` `E12` 灯具群 (`lantern-set`)

## 1. Asset Identity & Ownership
- **Asset Code / Env ID**: `A076` / `E12`
- **Module ID**: `lantern-set` (`LanternSetProp`, `createLanternSetProp`)
- **Repository Path**: `src/content/shared/environment/lantern-set`
- **Category / Island**: `environment` / `shared` (reusable across Wind-Lantern Thousand-Step Stairway, Harbor Docks, Maple Springs Walkways, and Coastal Paths)
- **Author / Maintainer**: `gemini-collaborator` (Task 38)
- **License**: `Apache-2.0` — 100% original procedural TypeScript / Three.js `BufferGeometry` construction. Zero external 3D meshes, textures, or concept-art pixels are embedded in runtime code or JSON.

## 2. Visual & Design References (Read-Only Study)
- `assets/concept/05-six-location-studies.png` — studied for Wind-Lantern stairway standing hexagonal lanterns, warm cream-gold glowing paper wicks framed by dark timber ribs, and harbor pier timber post lamps.
- `assets/concept/12-lighthouse-finale.png` — studied for evening path illumination contrast (`unlit` / `dim` / `lit`), warm paper translucency against dark cedar timber frames, and coastal stone-pedestal proportions.
- `docs/visual-production-spec-v2.1-zh.md` & `docs/webgl-asset-production-zh.md` — papercraft `#FAF6EE` warm cut-edge standard (`emissive: 0x241f1a, emissiveIntensity: 0.18`), 2-material budget, and modular single/trio deployment variants.

## 3. Audited Budget & Topology Metrics
| Metric | Measured Value | Target / Budget | Status |
| --- | ---: | --- | --- |
| Triangles (`trio-set` full state) | `364` | `220–380` tris | PASS |
| Part Breakdown | `138 + 68 + 62 + 96` | `step_lantern` (138), `post_frame` (68), `hanging_lantern` (62), `guide_pair` (96) | PASS |
| Bones (`THREE.Bone`) | `5` | `4–7` bones (`root_ground`, `post_root`, `hanging_lantern`, `step_lantern_root`, `guide_pair_root`) | PASS |
| Materials | `2` | `<= 2` (`surfaceMaterial` + `cutEdgeMaterial` `#FAF6EE`) | PASS |
| Batched Meshes / Draw Calls | `4` / `8` | `<= 6` meshes / `<= 10` Draw Calls (`mergeTwoGroupGeometries` per bone) | PASS |
| Minified Runtime Bundle (`esbuild --minify`) | `22,515` bytes | Compact procedural module (`external:three`) | PASS |
| Outward CCW Winding / Normals | `0` degenerate, `0` flipped | 100% outward CCW (`cross.dot(normal) > 0`), unit normals | PASS |
| Ground Clamping (`minWorldY`) | `0.000000` m | `worldY >= 0` across all states, variants, `windSway=1.0` animation steps, and `DeepPartial` overrides | PASS |

## 4. Modular Units, State & Boundary Contract
- **Three Modular Papercraft Units**:
  1. `step-lantern`: Stone-stair hexagonal standing lantern with deep-brown origami base, 6 slender vertical wooden ribs, flared hexagonal umbrella eaves cap, and inner folded warm cream-gold (`#FFE2A3` / `#FAF6EE`) glowing wick.
  2. `post-lantern`: Harbor L-shaped cantilever timber post anchored in a faceted reef-stone pedestal with knee brace and `hanging_lantern` bone joint driving damped sea-breeze pendulum sway (`setWindSway(0..1)`).
  3. `guide-pair`: Twin staggered low timber-bollard path guide lamps with sloped shingle caps and glowing paper chambers.
- **Lighting States & Variants**: `setLightState('unlit' | 'dim' | 'lit')` updates per-vertex `color` and `aSelfIllum` attributes for unmistakable daylight/dusk/night readability without cross-instance uniform interference; `setVariant('trio-set' | 'step-lantern' | 'post-lantern' | 'guide-pair')` switches individual or combined placement and filters `getNavigationProxy()`.
- **Sockets**: `ground`, `postLampWick`, `postHook`, `stepLampWick`, `guideLampWick`.
- **System Boundary**: Read-only `getNavigationProxy()` collision boxes only; `uTelegraph` and `uHitFlash` default strictly to `0`.

## 5. Verification Record
- `tsc --noEmit` against project strict `ES2022` / `Bundler` TypeScript config: `0 errors`.
- Automated Node ESM geometry, `DeepPartial` override (`0 NaN`), and double `dispose()` idempotency audit: `PASS`.
- Headless Chromium WebGL2 (`ANGLE / SwiftShader`) 9-view inspection sheet (`A076_lantern_set.png`): visually verified front/side/back silhouettes, vivid `unlit / dim / lit` wick luminescence under uniform stage lighting, and clean standalone `step-lantern`, `post-lantern`, and `guide-pair` variants.
