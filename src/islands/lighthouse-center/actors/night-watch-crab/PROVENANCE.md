# A023 摸鱼守夜蟹 (`night-watch-crab`) — Provenance & Verification

- **Asset ID**: `night-watch-crab` (`A023`)
- **Display Name**: 摸鱼守夜蟹 (Night-Watch Crab NPC)
- **Target Path**: `src/islands/lighthouse-center/actors/night-watch-crab/`
- **Island / Role**: `lighthouse-center` / Friendly NPC (Lighthouse & Windmill Village Night-Watchman)
- **License**: Apache-2.0 — 100% original procedural TypeScript + Three.js papercraft geometry and animation code. Zero external binary meshes, textures, or reference pixels are embedded.

## Visual & Design References (Study Only)
- `assets/concept/09-six-npc.png` (bottom-right character study: rounded caramel shell `#B57B52`/`#9A633F`, sea-blue wave sleep mask `#6F99B0` with `#EFE8D8` wave & `#E5D8C0` trim, smoky-plum cloak `#6D5270`/`#583F5B` with warm-gold tied bow `#E8D2A6` and `#F2E5CE` lining, drowsy half-open/closed eyes + wide `#7A3434` yawn mouth, blunt warm-brown claws, hand-held `#F7D774` paper lantern on `#6B4A34` wooden pole, four short rounded legs).
- `ref_MossHopperRig.ts` (API & shader uniform contract reference).

## Architecture & Engineering Boundaries
- **Coordinate System**: `+Y` up, `+Z` forward, `+X` right, ground contact flush at `y = 0`, unit = meters.
- **Skeleton**: 14 `THREE.Bone` nodes (`root_ground`, `body_lift`, `shell_body`, `eyemask_pivot`, `mouth_jaw`, `cloak_back`, `claw_r`, `claw_l`, `lantern_pole`, `lantern_swing`, `leg_fl`, `leg_fr`, `leg_bl`, `leg_br`).
- **Materials**: 2 shared `MeshStandardMaterial` instances (`surfaceMaterial` + `cutEdgeMaterial`), both hooked to passive `uTelegraph` and `uHitFlash` uniforms defaulting to `0.0` (NPC never emits hostile orange warning glow on its own).
- **Clips**: `idle`, `drowsy`, `yawn`, `startle`, `interact`, `turn`.
- **Strict Separation**: No world-space root translation, no collision volumes, no damage logic, and no gameplay state machine.

## Local WebGL2 Audit Metrics
- **TypeScript Check**: `tsc --noEmit` passed with 0 errors.
- **Triangles**: `1,092` tris (budget 450–1,200, target 900–1,160).
- **Bones**: `14` `THREE.Bone` nodes (budget 8–16).
- **Materials**: `2` (`surfaceMaterial` + `cutEdgeMaterial`).
- **Meshes**: `27`.
- **Minified Runtime Bundle (excl. three)**: `29,088` bytes (~28.4 KB).
- **Total Deliverable Source Size (5 files)**: `~65.9` KB (budget 45–100 KB).
- **Ground Contact (`minY`)**: `0.0000m` across `idle`, `drowsy`, `yawn`, `interact`, `turn` (airborne hop peak `0.0477m` during `startle`).
- **Visual Audit**: Verified via headless Chromium WebGL2 (`views.png` 6-angle turnaround + `clips.png` 6-clip keyframe contact sheet).
