# Provenance & Originality Declaration — A012 苔跳王·大团子 (Moss King)

- **Asset ID**: `A012` (Task `06`, Item 2)
- **Actor Look / Schema**: `moss-king` · `ripple.actor/v1` (`src/actors/assetAdapter.ts`)
- **Target Directory**: `src/islands/morning-moss/actors/moss-king/`
- **Authoring Method**: 100% original procedural TypeScript / Three.js rest-space 3D papercraft geometry, weighted 27-bone `THREE.Skeleton` (`1` fixed ground origin root bone + `26` active deforming skin bones), SE(3) flat-sole ground leg solver, and procedural skeletal keyframe curves (`MossKingRig.ts`).
- **License**: MIT (same license and redistribution terms as `ZhiweiWei-NAMI/ripple-island`).
- **External Dependencies / Third-Party Assets**: **None (0 external meshes, 0 external textures, 0 embedded images/GIFs, 0 external network URLs).**

## Visual & Engineering Audit Alignment

Authored from scratch against the approved Morning Moss specifications (`docs/visual-production-spec-v2.1-zh.md`, `docs/webgl-asset-production-zh.md`, `docs/rig-acceptance-zh.md`):
1. **Wide Chubby "大团子" Torso & 7-Facet Front-Only Honey-Gold Belly Shield**: Low-slung antiprism-faceted deep forest-moss boulder body (`rx = 0.91 m`, `#53764C` / `#44633F` / `#324C2F`) with a convex 7-facet honey-gold armor plate (`#EAB95E` / `#D8A34B` / `#BD8838`, spanning ~51% of front torso height) and delicate `#FAF6EE` warm paper-white smooth-beveled die-cut border strictly on `+Z`, contrasting against a rounded deep-moss boulder back and 3-tier dorsal leaf cape on `-Z`.
2. **Unobstructed Cream Crescent Eyes & Outer Cheek Sprouts**: Proudly extruded (`+0.028 m`) inward-slanted cream paper-cut crescent eyes (`#FFF6DE` / `#FAF6EE` on `cutEdgeMaterial` so eyes stay warm cream and never glow yellow during `guardBreak`), shortened front brow bangs (`tipY >= 1.46 m`), and outer-cheek drooping olive leaf clusters (`|x| = 0.38..0.67 m`) with `>= 2.2 cm` layer separation (`coplanarOverlapPairs = 0`).
3. **5-Peak Golden Origami Crown, Emerald Diamond Gem, Zero-Intersection 3D-Arced 5 Royal Plumes & Concealed `weak_core`**: 5-pointed folded gold paper crown (`#E9BA55` / `#CCA03D`) with a raised front emerald-moss diamond gem (`#6FA86E` / `#8EC479`), 5 towering V-folded royal leaf plumes (`plume_center`, `plume_l`, `plume_r`, apex `2.41 m`, emerging cleanly from inside the crown bowl across a `0.28 m` front-to-back 3D Z-arc with double-sided `#FAF6EE` cut edges and `0` crown triangle intersections), and an exclusive `weak_core` origami bud (`112` tris, 100% owned by `weak_core` bone) completely concealed inside the head/crown cavity in normal states and telescoped `+0.43 m` upward into full luminous view during `guardBreak`.
4. **SE(3) Ground-Locked Stone Feet & Bidirectional Sweep**: Exact SE(3) grounded leg solver (`thigh_l/r` -> `shin_l/r` -> `foot_l/r`) guarantees **`minSkinnedY = 0.00000 m`** and **`maxStanceSoleY = 0.00000 m`** across all 101 samples (`u ∈ [0, 1]`) of all 11 clips (`idle`, `move`, `turn`, `chargeLeap`, `attackLeap`, `chargeSweep`, `attackSweep`, `hit`, `guardBreak`, `recover`, `defeat`), while `chargeSweep` / `attackSweep` respond bidirectionally to `state.cue?.sweepDirection ?? (pawn.variant ? 1 : -1)`.

## Measured Budget & Cross-Audit Verification

| Metric | Boss Budget Spec | Measured Value | Status |
| :--- | :--- | :--- | :--- |
| **Triangles** | `1,800–3,800` (target `2,300–3,200`) | **`2,658` tris** (`1,762` surface + `784` cut-edge + `112` weak-core) | PASS |
| **Bones** | `16–32` | **`27` bones** (`1` `ground` origin root + `26` active deforming skin bones) | PASS |
| **Materials** | `<= 3` (`THREE.FrontSide` only) | **`3` `MeshStandardMaterial`s** (`0` `DoubleSide`, `0` inverted normals, smooth `cutEdge` normals) | PASS |
| **Draw Calls** | Batched `THREE.SkinnedMesh` | **`3` `SkinnedMesh` draw calls** on 1 shared `THREE.Skeleton` | PASS |
| **Ground & Mesh Integrity** | `minSkinnedY >= -0.002 m`, `0` intersections | **`minSkinnedY = 0.00000 m`** across 11 clips × 101 frames; `0` crown/plume/arm intersections; `0` coplanar overlaps | PASS |
| **Runtime Size** | `120–260 KB` target ceiling | **`48,899` bytes (`47.8 KB` minified ESM)** / `107,341` bytes raw `.ts` | PASS |
| **Adapter & TS Check** | `verifyActor` & `tsc --noEmit` | **`verifyActor` PASS** · **`tsc --noEmit` exit `0`** · bidirectional `sweepDirection` active | PASS |
