# Asset Provenance — A022 偷糖小狐狸 (`sugar-fox`)

- **Asset ID**: `A022` / `sugar-fox`
- **Category**: Friendly NPC (Red Maple Island / 赤枫岛)
- **Target Path**: `src/islands/red-maple/actors/sugar-fox/`
- **License**: Apache-2.0
- **Origin**: 100% original procedural TypeScript / Three.js geometry and keyframe animation authored from scratch in `SugarFoxRig.ts`. Zero external meshes, zero external textures, zero embedded reference pixels, and zero third-party copyrighted assets.
- **Visual Design References (Studied Only, Not Embedded)**:
  - `assets/concept/09-six-npc.png` (bottom-center Sugar Fox silhouette, ginger-orange & cream fur palette, deep plum scarf, brown leather satchel with red maple emblem, honey jar with pleated cloth lid & red bow, fluffy cream-tipped tail)
  - `@ripple_islands_concepts` #15 (`赤枫岛·枫桥入口`) & #16 (`赤枫岛·落叶迷廊`) for scurry-with-jar and syrup-slip poses
  - `docs/webgl-asset-production-zh.md` & `docs/visual-production-spec-v2.1-zh.md`
- **Architecture & Boundary Compliance**:
  - Articulated 16-bone papercraft rig with `y = 0` ground origin, `+Y` up, `+Z` forward, `+X` right.
  - Strictly friendly NPC visual silhouette (distinct from Red/Gold Fox bosses); no enemy telegraph color, no world-space translation, no combat/damage/collision logic, no internal state machine.
  - Passive `setSurfaceFeedback`, `setTelegraph`, `setHitFlash` uniforms default to `0` and are controlled exclusively by the game runtime.
