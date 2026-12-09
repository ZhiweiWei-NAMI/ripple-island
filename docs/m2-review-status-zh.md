# 晨苔岛 M2：功能验收候选，不替换 M1

[下载离线 HTML](../dist/ripple-island-m2-review.html)。这是同一连续晨苔地图，可实际走动、攻击、存档，不是海图或概念演示。打开本地 HTML，不需要网络。未实现跨岛航行及其余四外岛；仍使用已验的 M1 战斗角色，不偷换未通过视觉验收的角色原型。

[同版真实触控测试](../qa/world/integrated-runtime-audit.json)在 Chromium 离线跑两向探索环，19.400/19.417 秒，0 次攻击、未进斗场、完整返回码头。实际逐模拟步脚点最多 2.5167 u，无跨区域传送。另用原摇杆分别对蓄力、起跳和冲击波后的 Boss 撤回。三次均从门口原路走出，377 个采样的身体和目标均在退场缓冲区内，跨线后 650 ms 内无继续伤害。冲击波例在场内受伤，84 HP 出门后保持 84；25 个归属场内的效果离场作废。旧 M1 存档迁移、重复回斗场不再领以及无战斗进入密室也通过。

[预锁版本的测试拒绝记录](../qa/world/prelock-browser-poll-rejection.json)保留。外部浏览器状态轮询有一轮出现约半秒检测间隔；逐模拟步连续性通过不证明视觉无停顿。默认云渲染首开仍在单独复验。没有实体设备帧率、刘海硬件或真实触感结论。此候选不上 main。

## 重建

```sh
python3 tools/world/build_m2.py --base dist/ripple-island-m1.html \
  --scene src/scene/morning-moss-art.js --front src/ui/m2-front.js \
  --output dist/ripple-island-m2-review.html
```

SHA-256：`6dd22d9a4b3f2376e96717f63ad69cde2d93427465c9fe34ce9fc0e990f9b325`。
