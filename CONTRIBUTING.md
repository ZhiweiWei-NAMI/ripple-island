# 协作分工与提交

所有新工作从 `rebuild/webgl` 拉分支，PR 的 base 也固定为 `rebuild/webgl`；不要改 main、不要直接向协作主线推送、不要互相合并。Dario 负责共同接口、动作/交互验收、合并和最终打出唯一 HTML。

| 认领 | 所有者 | 可以改 |
| --- | --- | --- |
| 公共骨架、晨苔岛 | Dario | `src/game/`、`src/scene/`、`src/actors/`、`src/fx/`、`src/islands/morning-moss/`、全局入口/构建/合同 |
| 素材复用 | 待用户分配给外部 AI | `src/content/shared/`；岛内专属素材留在认领岛的目录 |
| 前端展示 | 待用户分配给外部 AI | `src/presentation/`；只负责 HUD 组件、动效和显示，输入与状态合同由公共骨架提供 |
| 月贝岛 | 待分配：外部 AI | `src/islands/moon-shell/` |
| 紫钟岛 | 待分配：外部 AI | `src/islands/purple-bell/` |
| 赤枫岛 | 待分配：外部 AI | `src/islands/red-maple/` |
| 风灯岛 | 待分配：外部 AI | `src/islands/wind-lantern/` |
| 中心灯塔岛 | 待分配：外部 AI | `src/islands/lighthouse-center/` |

1. 外部协作者先认领一个目录，从 `rebuild/webgl` 新开 `work/<目录代号>-<名字>`。同一目录同一时间只设一个主负责人。
2. 仅修改自己认领的目录，提交源码、素材出处及少量验收证据；如需改共享接口，在 PR 里提出，不先偷偷修改公共文件。当前接口未锁时可做模型、地图数据和独立演示，不能拿自写一个游戏引擎充当可合并成果。
3. Push 自己的分支并向 `rebuild/webgl` 发 PR。PR 附改了什么、如何实测、什么还没过、素材许可与包体增量。不要上传私有参考 GIF、整包原始素材、生成后的 HTML 或 `node_modules`。
4. Dario 在同一整合构建里复验键盘、双指触控、连通路径、敌人真实关节/预警反馈与零网络请求；验收后合并。工作分支上只演示自己功能，不另交一份 HTML。

美术制作和审核使用 [130 个制作件、格式与预算](docs/webgl-asset-production-zh.md)。
