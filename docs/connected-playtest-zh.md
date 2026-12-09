# 涟漪群岛：晨苔—月贝单文件试航

本文件是两岛接缝试玩，不替代晨苔、月贝单岛版，也不是全五岛发布。使用前下载 `dist/ripple-morning-moon-connected-qa.html` 用支持本地 JavaScript 的浏览器打开，不用联网。沿实际地形走到码头金色岸锚，按「登艇」或 E；再用原来的摇杆/方向键开船，经航线上的纸旗，向岸侧驶进对岸泊位。靠稳后从真实月贝码头继续走，不是点地图切关。岸上仍有各岛原版的采集、战斗、密室和本地进度。中心岛、飞行、不在本样本内的泊位及正式五印剧情权均没有接入。

- 晨苔和月贝的资源数、采集点、宝箱、钥印、岛内技能和进度分开。共享血量比例、体力比例、剩茶和声音。跨海不恢复生命和茶；本岛装备用本岛上限。
- 菜单的海图只读。导入旧档先预览，双岛版用独立档键，不覆盖两个旧版。浏览器若隔离离线文件或只允许临时保存，可从菜单导出 JSON；文件改名或搬电脑后用同一个菜单读入。
- 国内安卓浏览器和实体 iPhone 默认 GPU 均未实机逐台认证；在手机端只出现静态预览时，请从可执行本地 HTML 的浏览器打开，不能把文件预览当成游戏。

## 重新构建和验收

在同步了各岛基线和海面源的仓库根运行：

```sh
python3 tools/build_connected.py
node tools/verify_connected_model.cjs
# Chromium 浏览器须串行，且独立关闭临时实例。编译不依赖 Chromium。
node tools/verify_connected_browser.cjs
CSL_SOFTWARE=1 node tools/verify_connected_browser.cjs
```

构建从 `dist/ripple-island-m2-review.html`、`dist/ripple-moon-shell-review.html`、`dist/ripple-morning-moon-navigation-lab.html` 和 `src/sea/` 只读提取，输入哈希有任一不符即拒绝构建。验证脚本可显式传入同一候选；可用 `CSL_CHROMIUM` 指定系统 Chromium。默认 Chrome 和软件画布属于两种环境，软件旗只出现在验证脚本，不更改单文件发布逻辑。真实触屏报告读取成品 `file:`，不注入移动、伤害、道具、开战、潮钟或脚点指令；浏览器夹具仅预置两份合法旧档和记录帧时。模拟器报告则直接调用相同引擎与菜单，以脚本方向在无浏览器环境复跑，不是手机手感或性能证书。

更细的接缝设计见 [跨岛接缝契约](connected-berth-contract-zh.md)，输入及产物哈希见 `qa/connected/build-lineage.json`。
