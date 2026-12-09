# Asset Provenance — A021 音痴钟壳兽 (`tone-deaf-bell`)

- **Asset ID**: `A021` / `tone-deaf-bell`
- **Category**: Friendly NPC (Purple Bell Island / 紫钟岛)
- **Target Path**: `src/islands/purple-bell/actors/tone-deaf-bell/`
- **License**: Apache-2.0
- **Origin**: 100% original procedural TypeScript / Three.js geometry and keyframe animation authored from scratch in `ToneDeafBellRig.ts`. Zero external meshes, zero external textures, zero embedded reference pixels, and zero third-party copyrighted assets.
- **Visual Design References (Studied Only, Not Embedded)**:
  - `assets/concept/09-six-npc.png` (bottom-left Tone-Deaf Bellbeast NPC silhouette, smoky-lavender bell hood with cream scalloped rim, 3 hanging golden mini-bells, maroon vest & cream scarf, lilac head with happy closed-arc eyes & smile, golden tuning fork)
  - `@ripple_islands_concepts` #13 (`紫钟岛·中段锻钟室`) for warm chime-room stance and head-bobbing demeanor
  - `docs/webgl-asset-production-zh.md` & `docs/visual-production-spec-v2.1-zh.md`
- **Architecture & Boundary Compliance**:
  - Articulated 14-bone papercraft rig with `y = 0` ground origin, `+Y` up, `+Z` forward, `+X` right.
  - Strictly friendly upright NPC silhouette distinct from hostile quadruped Bellbeast; zero enemy telegraph color, zero world-space translation, zero combat/damage/collision logic, zero internal state machine.
  - Passive `setSurfaceFeedback`, `setTelegraph`, `setHitFlash` uniforms default to `0`.
