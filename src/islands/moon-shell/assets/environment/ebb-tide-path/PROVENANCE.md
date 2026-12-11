# PROVENANCE — A081 · E17 月贝回潮浅滩通路 (`ebb-tide-path`)

- **Asset ID**: `ebb-tide-path` (`A081 · E17`)
- **Island / Category**: `moon-shell` / `environment`
- **Reference Date**: `2026-12-09`
- **Author / Owner**: Project original procedural TypeScript / Three.js generator (`gemini-task-41`)
- **License**: `Apache-2.0` (100% project-original procedural Three.js `SkinnedMesh` code; zero third-party `.glb`, `.blend`, textures, or embedded concept pixels)

## Design & Gameplay Alignment

1. **Visual Study (`assets/concept/05-six-location-studies.png` top-center + `CampaignScene.tsx` Moon Shell tide gauge)**:
   - Curved 7-stone staggered polygonal reef causeway (`#8F9B8E` mossy grey-green & `#C9B894` warm sand rock) grounded to `y = 0` seabed, framed by honey-sand shore terraces, lavender-grey barrier reef boulders, branching & tubular `#FAF6EE` white paper corals, and an origami `#DF6D51` 5-armed starfish.
   - Shore-side sandstone tide-scale obelisk (`#867B68` / `#A59882`) with `#FAF6EE` high/low tide scale collars and an articulated cyan-white buoy float (`#78CBD6` / `#CDE0CE`).
2. **World Rule (`docs/world-plans/moon-shell.design.json`)**:
   - Strictly obeys `"不准把浮在水面的路片当可走地板"`: stepping stones never float on water; `'high-tide-submerged'` physically submerges middle low stepping stones beneath the opaque `#4AA8B8` / `#78CBD6` tidal water sheet (`passable: false`, buoy at high mark), and `'ebb-tide-exposed'` lowers the water and buoy to reveal the continuous dry 7-stone path (`passable: true`).
3. **Runtime Budget & Single-SkinnedMesh Verification**:
   - Merged into **1 `THREE.SkinnedMesh`** (`meshes: 1`, `materials: 3`, all `THREE.FrontSide`, outward CCW normals, 0 degenerate triangles, 0 NaNs, zero `DataTexture` / geometry leaks on `dispose()`), within the `300–1,000` triangle and `<= 90 KB` minified ESM bundle budget, verified in headless Chromium WebGL2.
