# Asset Provenance — A024 木桨短刃 (`wooden-oar-knife`)

- **Asset ID**: `A024` / `wooden-oar-knife`
- **Category**: Shared Weapon Attachment + Icon (`src/content/shared/items/wooden-oar-knife/`)
- **License**: Apache-2.0
- **Origin**: 100% original procedural TypeScript/Three.js geometry (`WoodenOarKnifeMesh.ts`) and original hand-authored vector icon (`icon.svg`). Zero external textures, meshes, or reference pixels embedded.
- **Visual Design Reference (Studied Only, Not Embedded)**: `assets/concept/08c-weapons-and-armor.png`, `docs/webgl-asset-production-zh.md`.
- **Boundary Compliance**: Pure visual attachment & icon with standard `grip` / `bladeTip` / `fxAnchor` sockets and passive `setSurfaceFeedback`/`setTelegraph`/`setHitFlash` uniforms (default 0); zero damage, hitbox, or world-space translation logic.
