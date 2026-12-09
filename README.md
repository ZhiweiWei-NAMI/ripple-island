# 涟漪群岛 · Ripple Island

手机优先的离线 Canvas 2D 动作游戏。下载 [晨苔岛 M1](dist/ripple-island-m1.html)，用浏览器打开即可，不需要服务器或联网。推荐手机横屏，也支持键盘。若浏览器限制本地存储，使用游戏内存档的导出与导入。

| 目录 | 内容 |
| --- | --- |
| [src/game](src/game) | 游戏源码 |
| [assets/runtime](assets/runtime) | 游戏实际加载的小图集与定位数据 |
| [assets/source](assets/source) | 源美术与早期透明素材；早期素材不内嵌到现版 |
| [assets/concept](assets/concept) | V2.1 美术概念图，只用于评审 |
| [tools](tools) | 构建工具 |
| [qa](qa) | 测试与验收材料 |
| [docs](docs) | 设计规范与变更 |

`python3 tools/build.py` 重建同一离线单文件。浏览器自动化测试：`npm install`、`npx playwright install chromium`，再运行 `npm run qa:gameplay` 和 `npm run qa:save`。

**M1 现状：**晨苔岛四房可玩，含触控、战斗、秘密房和本地存档。跨岛海图仍是预览；M1 不包含五岛流程，也还不是逐帧转向复刻。
