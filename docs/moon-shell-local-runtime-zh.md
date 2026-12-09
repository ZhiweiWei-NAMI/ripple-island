# 月贝：独立离线试玩逻辑

只打开本地单文件。入口明确写「踏上月贝岛（本地）」，没有接船、中心岛或任何未确认的开航剧情。未编辑晨苔、其它岛的存档和发布文件。

## 实际玩法

- 真实的 1780 × 1300 连续坐标：集市、旱路、回音贝洞和巨贝背坡组成两条轮回路，没人需要先清一只怪，地图不能点选传送。地面足底半径 10、速度 151、Y 投影 0.78，物理步频 60 Hz，沿用晨苔 M2 锁版的几何核和脚底接触规则。
- 潮牌就在集市。E 或右侧互动键打开候潮，候潮相当于玩家自己等下一个潮位，不改世界位置、敌人或财物。正常游玩高/低分别持续 37/32 秒，暂停或弹窗不消耗游戏时间。
- **只有潮线下隐滩改变走路几何。** 高潮不会改变普通干路，也不控制一直可探索的贝背折纸梯。低潮时沿谜阵南侧石脊走入隐滩，暗袋一次领取。正处低潮独占区域时遇回潮，已踏入者只允许向外退；踩进合法旱地后立即闭合，无传送、无按键快切。不增加正式房。
- 潮壳王以横移预警、钳击、泡扇和潮环攻击为自己的逻辑。场外退让点不受首领身体牵引，入门后 56 u 内不给首领身体进入；出门当步先取消本轮技能、弹体、残浪、伤害来源，再更新敌方。可选小怪也仅在练习地生效。故障或败退只恢复到已存在的安全点，不退还已消耗的茶。
- 获胜后需实际走到场内拾月贝钥印，才得到本地潮盾。临时数值（奖励晶、生命、招式耗时／伤害、茶）仅供切片，不是路线经济或全局平衡结论。

## 共享控件

从 6dd 锁版原文本抽取 HUD HTML、CSS、按钮 SVG（攻击、闪避、潮盾、互动或喝茶）。构建器核对完整 SHA 再提取，没有画第五个茶按钮。左侧用同样的 Canvas 左区、移动原点和死区；从固定圆环边上按下会立刻起步，右侧可同点攻击；松开或切后台清掉状态。键盘：方向／WASD，J 可长按攻击，K 或空格闪避，L 潮盾，E 互动／无对象喝茶，H 可选茶键。右上小图只读，既不改世界 x/y，也不代表可以跨岛。宽高由实际画布计算，镜头单一缩放比例，不把竖屏挤压成角色变形。

## 构建与入口验收

    bash tools/world/build_moon_local.sh dist/ripple-moon-shell-fixed.html
    node tools/world/verify_moon_geometry.cjs ../ripple-island-repo/src/world/m2-kernel.js
    node tools/world/verify_moon_gameplay.cjs dual dist/ripple-moon-shell-fixed.html
    node tools/world/verify_moon_gameplay.cjs high-main dist/ripple-moon-shell-fixed.html
    node tools/world/verify_moon_gameplay.cjs high-alt dist/ripple-moon-shell-fixed.html
    node tools/world/verify_moon_gameplay.cjs low-main dist/ripple-moon-shell-fixed.html
    node tools/world/verify_moon_gameplay.cjs low-alt dist/ripple-moon-shell-fixed.html
    node tools/world/verify_moon_gameplay.cjs tide dist/ripple-moon-shell-fixed.html
    node tools/world/verify_moon_gameplay.cjs boss dist/ripple-moon-shell-fixed.html
    node tools/world/verify_moon_gameplay.cjs field dist/ripple-moon-shell-fixed.html
    python tools/world/summarize_moon_qa.py --html dist/ripple-moon-shell-fixed.html

默认集成路径可由 RIPPLE_BASE、RIPPLE_ANIMATION、RIPPLE_FRONT、RIPPLE_SCENE 重指目录。工具生产的是纯离线 HTML，开发验收才需 Playwright。几何探针与实际浏览器输入轨迹分开；测试页面只内联事件观察，没有写位置／敌血／潮汐时钟的测试接口。浏览器使用真实触控事件和键盘，设备是 Chromium 移动视口模拟，不是实体手机。

主机图形后端卡顿时可用 `RIPPLE_SOFTWARE_CANVAS=1` 只切换测试浏览器，HTML 字节保持不变。这个模式只验行为，不测帧率；结果 JSON 保留所用后端。各长用例串行运行。

角色渲染可回落到 6dd 主角动作与预览几何（缺少真正朝向动作时不能叫已补齐）；前端高低潮视觉消费实际状态，不能判伤、封路或发奖励。全球航道、五印尾声、跨岛技能通行、精细雨雾、设备帧率仍不在本版验收中。

独立存档名为 ripple.m2.moon-shell.v1。普通 file: 环境无法稳定共享同一 key 时，使用导出／导入 JSON。导入只收自己的版本和 schema，外岛文件故意不兼容。若失去浏览器永久储存权限会提示，仍可导出。

## 已知阻碍与误读防止

- 旧 4a68 曾把练习地半径读成不存在的属性；两怪在固定步 50、strut 刚开始时位置非有限。故障重现是 `qa/world/prelock/4a68-field-nonfinite.json`；旧 4a68 不作为交付或同 SHA 的通过证据。
- 旧并发软件渲染会卡截图/时序，最初泡扇探针出现墙钟超时。当时世界仍为 windup；后来单独样本能完整出招和通关，但仍只保留诊断与历史，不拿这些日志等同播放流畅。
- 修正版 f937 的第一次并发泡扇探针看到技能已发，等触控跨门时弹体先自然消失；这组窗口记录最长帧间隔 26.099 秒，保留原报告。此用例没有证实门外残留，也没有实测取消正在活动的泡扇。复测串行、从真实走到门内 4–19 u 起步，先只读抓刚发出的效果、再物理拖左摇杆撤退，记录同一轮在跨门前确实尚未消失的实体。没有修改成品或放宽验收项。
- 新候选每个真实模拟步都读验所有活体的有限 x/y/z、场外无战斗残余；并发样本只用作功能检查，显示帧或速度单由独占测试界定。两边视觉一致性、退潮石脊外观、低端实体触屏帧率并没有通过此关。
