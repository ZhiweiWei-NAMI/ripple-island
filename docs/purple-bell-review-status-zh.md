# 紫钟岛：外岛与地牢独立试玩

[下载离线 HTML](../dist/ripple-purple-bell-review.html)。外岛和地牢是真实的两层步行地图，不从菜单选层。走过实地门槛后可在淡化尚未结束时拐回；保留朝向与相对门中线偏移。与其他岛的跨岛存档与海上航行未接此文件。

[最终验收](../qa/world/purple-final-audit.json)记录同字节实触控跑完四条环路（内外各主、副），均零攻击、零伤。门口走偏时会被正确挡住，重新用摇杆对正后不靠按钮就能过门。真实战斗中仍有音环时从钟殿西门退出会清效果，门外未扣血；弱点击败奖励只结算一次。三钟、折墙和暗盒实操通过，不是主路门禁。

此次仍是审阅版；手机模拟不等于实体手机或顺滑性能。竖横屏触摸/四键通过，地宫详图的出口与邻近文字挤压需要修。未把缺方向的静姿冒充新的走路帧。整串的一次偏轴失败和后来实际自然校准复过门都保留；不声称全部长串无失败。

## 重建

```sh
python3 tools/world/build_purple.py --base dist/ripple-island-m2-review.html \
 --shared-front src/ui/m2-front.js --front src/ui/purple-bell-front.js \
 --scene src/scene/purple-bell-art.js --actors dist/purple-bell-visual-bridge.js \
 --atlas-dir assets/runtime/moon-bell --npc-dir assets/runtime/npc \
 --output dist/ripple-purple-bell-review.html
```

SHA-256：`fde3d6bc4566781ceea8a72c439113302e4a0caa7e8f61be6188f0782cc5a6d4`。
