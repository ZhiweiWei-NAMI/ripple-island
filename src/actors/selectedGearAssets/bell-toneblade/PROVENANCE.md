# Asset Provenance — A027 紫钟音刃 (`bell-toneblade`)

- **Asset ID**: `A027` / `bell-toneblade`
- **Category**: Shared Weapon Attachment + Icon (`src/content/shared/items/bell-toneblade/`)
- **License**: Apache-2.0
- **Origin**: 100% original procedural TypeScript/Three.js geometry (`BellTonebladeMesh.ts`) and original hand-authored vector icon (`icon.svg`). Zero external textures, meshes, or reference pixels embedded.
- **Visual Design Reference (Studied Only, Not Embedded)**: `assets/concept/08c-weapons-and-armor.png`, `docs/webgl-asset-production-zh.md`.
- **Boundary Compliance**: Pure visual attachment & icon with standard `grip` / `bladeTip` / `fxAnchor` sockets and passive `setSurfaceFeedback`/`setTelegraph`/`setHitFlash` uniforms (default 0); zero damage, hitbox, or world-space translation logic.
