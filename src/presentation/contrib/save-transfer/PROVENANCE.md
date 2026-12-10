# A118 U12 存档导入导出 (`save-transfer`)

- **许可证**：Apache-2.0
- **来源声明**：100% 原创 React `.tsx` + `.css` + `icon.svg` 矢量折纸 HUD 组件，不内嵌任何中文字体或外部链接。
- **契约遵循**：严格复用 `src/game/save.ts` 的 `parseDiary`、`exportDiary` 与 `StorageMode`（`IndexedDB` vs `仅本次`）；在 `仅本次` 模式下绝不谎称持久保存，并在覆盖进度前强制执行二步确认。
