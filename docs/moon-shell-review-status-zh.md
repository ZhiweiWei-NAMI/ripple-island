# 月贝岛离线审阅版

[下载 HTML](../dist/ripple-moon-shell-review.html)，在浏览器打开。原四键、触控、收集、现场战斗、独立存档。此文件是可玩的月贝岛，尚未与航海小样、其他岛的存档或剧情合流。

[同字节功能验收](../qa/world/moon-final-audit.json)以软件 Canvas 的 Chromium 移动触控环境实际运行八项：涨潮/低潮的主环/副环各一，均不出招、不受伤、不进入战斗或换场；真实双指、潮线暗袋回潮撤出、蟹王退场与领奖独立、以及练习区双怪。自然涨潮时已在隐滩只准向外撤，走回干地才合闸。拍浪区域可从西门离场；带存活的 5 个泡弹和带潮环各实测退出，旧属主的效果在当步清零，无场外后续扣血。再进不重复拿钥印和潮盾。

[默认浏览器冷启动观察](../qa/moon-front/actual-cold-default.json)与[横竖屏功能](../qa/moon-front/actual-software-qa.json)分开。没有实体手机帧率结论；实验内发生过可见长帧隙。修复前的练习区位置无效版本和过冲／未踩中活跃窗口记录不用于结论。该版不替换 GitHub main。

## 按同字节构建

```sh
RIPPLE_BASE=. RIPPLE_ANIMATION=. RIPPLE_FRONT=. RIPPLE_SCENE=. \
  bash tools/world/build_moon_local.sh dist/ripple-moon-shell-review.html
```

SHA-256：`f937e5c6b55b18ee5d2c51eaf4ead6f4828da30d51c0a87d64260d05915bfedc`。
