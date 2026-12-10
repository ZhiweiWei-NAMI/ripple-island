# A119 A01 陆地脚步 (`steps-land`)

- **许可证**：Apache-2.0
- **来源声明**：100% 原创程序化合成与 FFmpeg `libmp3lame` 编码内联 MP3（`mp3-inline.ts`）+ 可编辑 TypeScript 合成源码（`StepsLandAudio.ts`）+ 时序参数（`asset.json`），不提交任何运行时 `.wav` 或外部音频文件。
- **描述**：苔地轻步、石阶踏步与木栈落脚三变体折纸鞋底微拟音。
- **手势门控契约**：模块加载时严格零 `AudioContext` / `Howl` 创建，仅在收到真实用户手势调用 `unlock()` 后惰性解码内存 MP3 数据流。
