# Asset Provenance — A026 贝母轻锋 (`nacre-lightblade`)

- **Asset ID**: `A026` / `nacre-lightblade`
- **Category**: Shared Weapon Attachment + Icon (`src/content/shared/items/nacre-lightblade/`)
- **License**: Apache-2.0
- **Model origin**: Original procedural TypeScript/Three.js geometry (`NacreLightbladeMesh.ts`). No external textures, meshes, or reference pixels are embedded in the model.
- **Live icon**: `icon.svg` preserves the existing project artwork introduced in `2623a541` (Git blob `064a850e23d502f64b0f0cd4216ff161ab4995a4`). The distinct proposed SVG in PR #3 was not adopted; the contributed model and the retained icon have separate provenance.
- **Visual Design Reference (Studied Only, Not Embedded)**: `assets/concept/08c-weapons-and-armor.png`, `docs/webgl-asset-production-zh.md`.
- **Boundary Compliance**: Pure visual attachment & icon with standard `grip` / `bladeTip` / `fxAnchor` sockets and passive `setSurfaceFeedback`/`setTelegraph`/`setHitFlash` uniforms (default 0); zero damage, hitbox, or world-space translation logic.
