# PROVENANCE — A082 · E18 月贝贝壳折梯 (`shell-folding-stair`)

- **Asset ID**: `shell-folding-stair` (`A082 · E18`)
- **Island / Category**: `moon-shell` / `environment`
- **Reference Date**: `2026-12-09`
- **Author / Owner**: Project original procedural TypeScript / Three.js generator (`gemini-task-41`)
- **License**: `Apache-2.0` (100% project-original procedural Three.js `SkinnedMesh` code; zero third-party `.glb`, `.blend`, textures, or embedded concept pixels)

## Design & Gameplay Alignment

1. **Visual Study (`assets/concept/05-six-location-studies.png` top-center + `moon-shell.design.json#folded-back-stairs`)**:
   - `0.96 m` honey-gold sandstone terrace pedestal (`#D8B074`, `#B58D58`) flanked by sculpted pearl-shell dorsal rib shoulders (`珠贝背棱`) and a side shell latch lever (`侧面贝壳插销扳手`).
   - **6-step accordion-hinged mother-of-pearl origami staircase** (`#F2E4CB` fluted pearl treads, `#DEC3A2` risers, and `#FAF6EE` lateral triangular origami bellows pleat wings), deploying to exact `0.16 m` step height × `6` = `0.96 m` total terrace rise.
2. **State & Transition Rules (`docs/world-plans/moon-shell.design.json` & `visual-production-spec-v2.1-zh.md`)**:
   - `'folded-up'`: Side shell latch lever raised; all 6 steps fold upward tightly against the upper cliff notch in a fluted scallop-shell back fan (`passable: false`).
   - `'unfolded-down'`: Latch lever pulled down; 6 accordion steps unfold step-by-step down to `y = 0` to connect the lower ground landing and upper `0.96 m` sandstone terrace (`passable: true`).
   - Continuous `setTransitionProgress(0..1)` drives true articulated serial bone rotations with zero ground, cliff, or inter-step penetration.
3. **Runtime Budget & Single-SkinnedMesh Verification**:
   - Merged into **1 `THREE.SkinnedMesh`** (`meshes: 1`, `materials: 3`, all `THREE.FrontSide`, outward CCW normals, 0 degenerate triangles, 0 NaNs, zero `DataTexture` / geometry leaks on `dispose()`), within the `300–1,000` triangle and `<= 90 KB` minified ESM bundle budget, verified in headless Chromium WebGL2.
