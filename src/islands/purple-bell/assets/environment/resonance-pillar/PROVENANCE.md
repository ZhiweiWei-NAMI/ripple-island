# Provenance & Zero-Infringement Declaration — A083 E19 共振柱 (`resonance-pillar`)

- **Asset ID**: `A083` (`E19`, `resonance-pillar`)
- **Target Path**: `src/islands/purple-bell/assets/environment/resonance-pillar/`
- **Authoring Method**: 100% original procedural TypeScript / Three.js faceted papercraft geometry (`ResonancePillarProp.ts`) and declarative JSON parameters (`asset.json`).
- **Visual Design Grounding**: Proportioned from project-owned Purple Bell Island visual specs (`docs/visual-production-spec-v2.1-zh.md`, `docs/webgl-asset-production-zh.md`) and locked architectural studies (`05-six-location-studies.png` Purple Bell sanctuary columns). No reference images, external `.glb`/`.blend` binaries, or third-party textures are embedded or redistributed.
- **Gameplay Boundary Compliance**: Pure visual & read-only navigation proxy module (`getNavigationProxy()`). Exposes `setPillarState('dormant' | 'primed' | 'resonating')`, `setResonance(weight)`, `triggerPulse()`, and game-driven `setTelegraph` / `setHitFlash` uniforms (defaulting to `0`). Contains zero puzzle-state persistence, collision/damage evaluation, or world-space root translation.
- **License**: Apache-2.0 (compatible with repository baseline).
