# A106 F12 潮泡／音波／风刃投射物族 (`projectile-family`)

- **许可证**：Apache-2.0
- **来源声明**：100% 原创 TypeScript / Three.js 程序化三变体水密折纸投射物（`bubble` 潮泡、`wave` 音波、`gust` 风刃）与弹反碎纸实例池，零外部纹理或 GIF。
- **契约遵循**：只读消费 `journey.projectiles`（`SeaShot` 真实位置、半径、朝向、`reflected` 状态）与 `reflect` / `reflect-contact` 事件；通过 `step(1.13)` 顶色掩码保留 `#FAF6EE` 折纸前缘白边，清晰区分敌方来弹与潮盾弹反回弹。
