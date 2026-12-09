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

## 历史内部试玩档案

下面的固定版本仅保留为已归档测试，不是当前版本或正式发布。探索互动、战斗表现、桌面操作提示和动画还在重新验收；主分支旧 M1 文件未替换。

| 候选 | 试玩与证据 | 边界 |
| --- | --- | --- |
| 晨苔 ⇄ 月贝合流 | [单文件和实测](https://github.com/ZhiweiWei-NAMI/ripple-island/tree/66f92a782da42553b1220c8074b5a516bf1ae495) | 真开船与跨岛读档；只有两岛 |
| 晨苔 M2 | [单文件和测试](https://github.com/ZhiweiWei-NAMI/ripple-island/tree/98fca26c57d16690aeda669a1ac7980073dcc175) | 双向步行、Boss 可撤；默认冷开仍有迟滞 |
| 月贝 | [单文件和八项验证](https://github.com/ZhiweiWei-NAMI/ripple-island/tree/22ea4a23d06f111d4a0a76a10f8faf7c8fc47c69) | 独立存档，软件 Chromium 功能测试 |
| 紫钟 | [双层步行审阅](https://github.com/ZhiweiWei-NAMI/ripple-island/tree/3db18ea6ff5771de5b9dca7f9f15e46abeedc0e3) | 实地过门与侧袋 Boss；详图和手机手感仍待验 |
| 23 角色骨骼 | [源文件、图集、预览](https://github.com/ZhiweiWei-NAMI/ripple-island/tree/cc6d5c1f08b21985e2eb9ac5eae1031c97667126/qa/rig) | 技术通过不是 GIF 复刻通过 |
| 主角第四轮校正 | [逐帧差距](https://github.com/ZhiweiWei-NAMI/ripple-island/tree/12625112646c9486706fc4459b164d2a1a9310c7/docs/hero-fit-v4-verdict.md) | 视觉仍未通过，未替换旧主角 |
| 全群岛构想 | [地面与海图蓝图](https://github.com/ZhiweiWei-NAMI/ripple-island/tree/36e8debece1cf6b948801bb8ddf6fff3e04079cb) | 通过几何审查，不表示每座岛都能玩 |

真机流畅度尚未认证。下载 HTML 后用能执行本地 JavaScript 的浏览器打开。
