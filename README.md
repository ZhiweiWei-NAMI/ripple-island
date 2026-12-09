# 涟漪群岛 · WebGL 重建

`main` 是唯一协作主线。旧 Canvas 试玩、构建和图集不进入新版。**现为可复现的玩法开发基线，不是美术终版或手机性能验收版。**

## 构建并验证

使用 Node.js 22.18+（该基线使用 Node 24 复现）：

```sh
npm ci
npm test
npm run build
```

直接打开唯一产物 `dist/ripple-archipelago.html`；不用服务器，不依赖网络。基线产物 6,826,411 字节，SHA-256 `b3f9fadf68ed0e85b1fae9889777f0f79326900247e0a63ea1ec7492e9ef4c91`。编译产物不随源码提交。

当前源码：TypeScript / Vite / React / React Three Fiber / Three.js；Rapier 离线 WASM、Miniplex 固定步实体逻辑、Zustand HUD。独立控制测试已从零进度用游戏键盘操作走完五印、跨海滑翔、点亮中心灯塔、寄明信片和返航；全套源码测试 11/11。触屏为浏览器模拟，未声称实体手机帧率。关卡现使用本项目现有及程序化素材，普通挡击在遮挡时仍不够好认。外部苔跳怪候选未并入本基线。

## 协作

- [分工和 PR 流程](CONTRIBUTING.md)
- [65 个双素材任务与提示词](docs/asset-assignments-65-zh.md)
- [运行与资产边界](docs/webgl-contract.md)
- [接入合同](docs/integration-contract.md)

早期仓库自有 Blender 骨架参考已移到 `assets/reference/rigs/`。源码 provenance 中原 `assets/source/` 记录的是取材时的路径；新版构建用已编入的轻量数据，不读取这些 Blender 文件。概念板、原始 GIF、录屏、依赖目录和旧版 HTML 不入新运行时。
