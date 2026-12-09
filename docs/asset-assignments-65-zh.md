# 65 份外部分派：只改任务号

## 使用方式

每个会话认领 **一个任务号 01–65、两件制作物**。资产的流水号是 001–130，不是任务号；下表是唯一分配。不需要开 65 个会话才可以开始：先开 01、02、33、48、55、61 的代表样品校准，再扩大并行。若同一任务此前已被认领，就停止并回报，不创建撞名分支。地图的 25 个装配任务不在这 65 份里。

```
任务号：NN
阅读 https://github.com/ZhiweiWei-NAMI/ripple-island/blob/main/docs/asset-assignments-65-zh.md ，只执行任务号对应的两项；该页和链接的 GitHub 规格是完整要求。只改那两项的目录，按规定提交源码、逐项证据与 Draft PR；不要改共享入口或替我合并。工具不够就交实际源码文件并标记没有通过的测试，不准编造已经渲染、推送或通过。
```

## 所有人同一标准

- 开工必读：[视觉和数值预算](webgl-asset-production-zh.md)、[协作规则](../CONTRIBUTING.md)、[单文件接口](webgl-contract.md)。不要引入另一套渲染器、临时网页、打包器、依赖安装或游戏循环。已有源码/骨骼从 GitHub 查看和复用，不得烘旧 Canvas 整场景或嵌用户私有参考 GIF。发现旧素材丑就退回同一个任务，不另造平行名字。
- 从最新 `main` 开 `work/asset-NN`，只写表格给出的两个叶目录；不要修改全局清单、游戏状态、引擎、锁文件或其他同伴目录。`A002 苔跳怪` 已有 `work/morning-moss-moss-hopper` 所有者，**不新做、不覆写**：仅复用/复核并报告现有分支，01 的另一个资产正常做；冲突先保留现有作者。若复用成品同时修改其共享源需由整合者决定。
- 每件交可编辑源码与 `manifest.json`，说明用途、变体、尺寸、实际三角面/骨/材料/字节和来源许可。Three/TS 可直接作为源码，Blender 不强制。严禁自己锁定伤害/世界移动。GFX 每件附真实渲染：同尺度正背或状态对照＋动作短录像，跑不了浏览器则标 `NOT RENDERED`；音频件改交试听片段与时序参数，不造一张图当通过。两件分别出证据，不能拿组合海报凑数。
- 角色必须看得见关节形变、落脚与正背；场景必须显示切面/遮挡及状态变化；VFX 区分预警与接触；UI 真正可读，原生横屏手机和桌面都要试。按预算，不能宣称命中/连通/存档等整合功能已经通过。GitHub 不提交概念原图、测试录像或编译成品；证据放在 PR 附件/交付 ZIP 或可重跑的说明。私有原始参考文件不要公开。
- 推送自己的支线，向 `main` 提 Draft PR；一条 PR 两件，正文列每件的路径、证据、实测/未测、如何重现。不能推就交两份独立源码压缩包和 patch（如环境可用），附路径/许可/未验收说明。只由 Dario 合并。最终交付仍是一个离线 HTML，本任务产物不是新 HTML。

## 分派表

| 任务号 | 第一件 | 第二件 |
|--|--|--|
| 01 | A001 主角 · `src/content/shared/actors/hero/` | A002 苔跳怪〔已有 PR 候选，复用〕 · `src/islands/morning-moss/actors/moss-hopper/` |
| 02 | A003 滚苔球 · `src/islands/morning-moss/actors/moss-roller/` | A004 吐泡贝 · `src/islands/moon-shell/actors/bubble-clam/` |
| 03 | A005 横行剪蟹 · `src/islands/moon-shell/actors/shear-crab/` | A006 钟壳兽 · `src/islands/purple-bell/actors/bellbeast/` |
| 04 | A007 回音蝠 · `src/islands/purple-bell/actors/echo-bat/` | A008 旋叶狸 · `src/islands/red-maple/actors/leaf-tanuki/` |
| 05 | A009 灯笼灵 · `src/islands/red-maple/actors/lantern-spirit/` | A010 顺风纸鸢 · `src/islands/wind-lantern/actors/paper-kite/` |
| 06 | A011 巡风卫 · `src/islands/wind-lantern/actors/wind-guard/` | A012 苔跳王·大团子 · `src/islands/morning-moss/actors/moss-king/` |
| 07 | A013 潮壳王·拍浪蟹 · `src/islands/moon-shell/actors/crab-king/` | A014 紫钟守卫·大音钟 · `src/islands/purple-bell/actors/great-bell/` |
| 08 | A015 枫叶双灵·红狐 · `src/islands/red-maple/actors/red-fox/` | A016 枫叶双灵·金狐 · `src/islands/red-maple/actors/gold-fox/` |
| 09 | A017 风灯守卫·巡海灯灵 · `src/islands/wind-lantern/actors/sea-lantern/` | A018 修伞寄居蟹阿壳 · `src/islands/morning-moss/actors/ake-hermit/` |
| 10 | A019 发呆青蛙 · `src/islands/morning-moss/actors/dozy-frog/` | A020 寄居蟹学徒 · `src/islands/wind-lantern/actors/shell-apprentice/` |
| 11 | A021 音痴钟壳兽 · `src/islands/purple-bell/actors/tone-deaf-bell/` | A022 偷糖小狐狸 · `src/islands/red-maple/actors/sugar-fox/` |
| 12 | A023 摸鱼守夜蟹 · `src/islands/lighthouse-center/actors/night-watch-crab/` | A024 木桨短刃 · `src/content/shared/items/wooden-oar-knife/` |
| 13 | A025 潮汐折刃 · `src/content/shared/items/tide-foldblade/` | A026 贝母轻锋 · `src/content/shared/items/nacre-lightblade/` |
| 14 | A027 紫钟音刃 · `src/content/shared/items/bell-toneblade/` | A028 赤枫炽刃 · `src/content/shared/items/maple-emberblade/` |
| 15 | A029 风灯流刃 · `src/content/shared/items/wind-flowblade/` | A030 草编斗篷 · `src/content/shared/items/grasswoven-cloak/` |
| 16 | A031 苔纹披风 · `src/content/shared/items/moss-pattern-cape/` | A032 月贝护肩 · `src/content/shared/items/nacre-shoulders/` |
| 17 | A033 共振石甲 · `src/content/shared/items/resonant-stone-mail/` | A034 枫漆轻甲 · `src/content/shared/items/maple-lacquer-armor/` |
| 18 | A035 风铃羽衣 · `src/content/shared/items/windchime-feathers/` | A036 四叶草纸签 · `src/content/shared/items/paper-fourleaf/` |
| 19 | A037 退潮贝铃 · `src/content/shared/items/ebb-shell-bell/` | A038 小音叉挂坠 · `src/content/shared/items/tuning-fork/` |
| 20 | A039 温热枫糖扣 · `src/content/shared/items/warm-maple-clasp/` | A040 顺风小纸鸢 · `src/content/shared/items/little-tailwind-kite/` |
| 21 | A041 晴雨草挂坠·真 · `src/content/shared/items/weatherleaf-pendant/` | A042 半干的青蛙泳圈 · `src/content/shared/items/frog-float/` |
| 22 | A043 走音的小海螺 · `src/content/shared/items/offkey-conch/` | A044 紫钟蜂糖罐 · `src/content/shared/items/bell-honey-jar/` |
| 23 | A045 踩扁的砖红纸风车 · `src/content/shared/items/flattened-red-pinwheel/` | A046 海风午睡眼罩 · `src/content/shared/items/sea-breeze-eyemask/` |
| 24 | A047 苔跳怪伪装帽 · `src/content/shared/items/moss-hopper-hat/` | A048 反戴大贝壳帽 · `src/content/shared/items/backwards-shell-hat/` |
| 25 | A049 走音小钟帽 · `src/content/shared/items/offkey-bell-hat/` | A050 枫叶茶杯帽 · `src/content/shared/items/maple-teacup-hat/` |
| 26 | A051 晨苔露珠 · `src/islands/morning-moss/assets/items/moss-dew/` | A052 月贝母 · `src/islands/moon-shell/assets/items/moon-nacre/` |
| 27 | A053 紫音晶 · `src/islands/purple-bell/assets/items/purple-sound-crystal/` | A054 赤枫琥珀 · `src/islands/red-maple/assets/items/maple-amber/` |
| 28 | A055 风灯砂 · `src/islands/wind-lantern/assets/items/wind-lantern-sand/` | A056 涟漪晶 · `src/content/shared/items/ripple-crystal/` |
| 29 | A057 海盐柠檬茶 · `src/content/shared/items/sea-salt-lemon-tea/` | A058 晨苔钥印 · `src/content/shared/items/moss-seal/` |
| 30 | A059 月贝钥印 · `src/content/shared/items/moon-seal/` | A060 紫钟钥印 · `src/content/shared/items/bell-seal/` |
| 31 | A061 赤枫钥印 · `src/content/shared/items/maple-seal/` | A062 风灯钥印 · `src/content/shared/items/wind-seal/` |
| 32 | A063 通用宝箱 · `src/content/shared/items/treasure-chest/` | A064 核心纸伞〔六阶段累计〕 · `src/content/shared/items/core-umbrella/` |
| 33 | A065 E01 六边地砖 · `src/content/shared/environment/hex-tiles/` | A066 E02 海岸崖壁 · `src/content/shared/environment/coastal-strata/` |
| 34 | A067 E03 浅滩及潮线 · `src/content/shared/environment/tide-shallows/` | A068 E04 海面及航迹 · `src/content/shared/environment/sea-and-wake/` |
| 35 | A069 E05 岩块／掩体 · `src/content/shared/environment/rock-cover/` | A070 E06 石阶 · `src/content/shared/environment/stone-steps/` |
| 36 | A071 E07 纸树／草 · `src/content/shared/environment/paper-vegetation/` | A072 E08 码头及纸船 · `src/content/shared/environment/pier-and-boat/` |
| 37 | A073 E09 门框 · `src/content/shared/environment/doorway-frame/` | A074 E10 栏杆／路牌 · `src/content/shared/environment/rail-and-sign/` |
| 38 | A075 E11 营火／长椅 · `src/content/shared/environment/camp-and-bench/` | A076 E12 灯具群 · `src/content/shared/environment/lantern-set/` |
| 39 | A077 E13 可碎裂假墙 · `src/content/shared/environment/fold-crack-wall/` | A078 E14 瀑布与水帘入口 · `src/islands/morning-moss/assets/environment/waterfall-entry/` |
| 40 | A079 E15 纸雾墙 · `src/islands/morning-moss/assets/environment/paper-fog-gate/` | A080 E16 巨贝拱门 · `src/islands/moon-shell/assets/environment/shell-arch/` |
| 41 | A081 E17 回潮浅滩通路 · `src/islands/moon-shell/assets/environment/ebb-tide-path/` | A082 E18 贝壳折梯 · `src/islands/moon-shell/assets/environment/shell-folding-stair/` |
| 42 | A083 E19 共振柱 · `src/islands/purple-bell/assets/environment/resonance-pillar/` | A084 E20 大中小音钟套件 · `src/islands/purple-bell/assets/environment/three-chimes/` |
| 43 | A085 E21 锻钟装置 · `src/islands/purple-bell/assets/environment/bell-forge/` | A086 E22 枫桥糖浆两态 · `src/islands/red-maple/assets/environment/syrup-bridge/` |
| 44 | A087 E23 红灯盆／干藤两态 · `src/islands/red-maple/assets/environment/brazier-and-vines/` | A088 E24 蒸汽枫泉 · `src/islands/red-maple/assets/environment/maple-steam-spring/` |
| 45 | A089 E25 逆风旗阵 · `src/islands/wind-lantern/assets/environment/headwind-flags/` | A090 E26 风车 · `src/islands/wind-lantern/assets/environment/windmill/` |
| 46 | A091 E27 上升气流与起飞平台 · `src/islands/wind-lantern/assets/environment/thermal-and-launch/` | A092 E28 灯塔明暗 · `src/islands/lighthouse-center/assets/environment/lighthouse-lighting/` |
| 47 | A093 E29 港湾与观风台 · `src/islands/lighthouse-center/assets/environment/harbor-and-lookout/` | A094 E30 漂流瓶／明信片／纸烟火 · `src/islands/lighthouse-center/assets/environment/ending-paper-props/` |
| 48 | A095 F01 普攻刃线 · `src/content/shared/fx/basic-blade-trail/` | A096 F02 敌方预警描边与落点 · `src/content/shared/fx/enemy-telegraph/` |
| 49 | A097 F03 命中闪白／碎纸 · `src/content/shared/fx/hit-flash-scraps/` | A098 F04 破防／露弱点 · `src/content/shared/fx/guard-break-open/` |
| 50 | A099 F05 翻滚尘与残影 · `src/content/shared/fx/dodge-dust/` | A100 F06 回风斩 · `src/content/shared/fx/wind-sweep/` |
| 51 | A101 F07 潮盾与弹反 · `src/content/shared/fx/tide-parry/` | A102 F08 破壳重击 · `src/content/shared/fx/shell-break-slam/` |
| 52 | A103 F09 余烬回响 · `src/content/shared/fx/ember-echo/` | A104 F10 滑翔五色碎纸与落地 · `src/content/shared/fx/glide-papers/` |
| 53 | A105 F11 航迹／水溅 · `src/content/shared/fx/sail-wake-splash/` | A106 F12 潮泡／音波／风刃投射物族 · `src/content/shared/fx/projectile-family/` |
| 54 | A107 U01 血条 · `src/presentation/contrib/hp/` | A108 U02 体力条 · `src/presentation/contrib/stamina/` |
| 55 | A109 U03 动态茶壶／晶数 · `src/presentation/contrib/tea-crystal/` | A110 U04 摇杆 · `src/presentation/contrib/stick/` |
| 56 | A111 U05 四操作键 · `src/presentation/contrib/four-action-slots/` | A112 U06 键盘／手柄提示 · `src/presentation/contrib/input-glyphs/` |
| 57 | A113 U07 互动提示 · `src/presentation/contrib/world-prompt/` | A114 U08 Boss 血条 · `src/presentation/contrib/boss-hp/` |
| 58 | A115 U09 迷你海图 · `src/presentation/contrib/sea-chart/` | A116 U10 暂停／双调／护佑 · `src/presentation/contrib/pause-mode-blessing/` |
| 59 | A117 U11 装备与试戴 · `src/presentation/contrib/equipment-dressing/` | A118 U12 存档导入导出 · `src/presentation/contrib/save-transfer/` |
| 60 | A119 A01 陆地脚步 · `src/content/shared/audio/steps-land/` | A120 A02 浅水步 · `src/content/shared/audio/steps-water/` |
| 61 | A121 A03 翻滚纸声 · `src/content/shared/audio/dodge-fold/` | A122 A04 挥空 · `src/content/shared/audio/swing-miss/` |
| 62 | A123 A05 命中 · `src/content/shared/audio/impact-hit/` | A124 A06 格挡／弹反 · `src/content/shared/audio/block-parry/` |
| 63 | A125 A07 纸层破裂 · `src/content/shared/audio/paper-break/` | A126 A08 机关开合 · `src/content/shared/audio/mechanism/` |
| 64 | A127 A09 三口钟 · `src/content/shared/audio/three-bell-tones/` | A128 A10 海风／潮汐环境循环 · `src/content/shared/audio/shore-ambience/` |
| 65 | A129 A11 疾风调循环 · `src/content/shared/audio/bgm-gale/` | A130 A12 沉潮调循环 · `src/content/shared/audio/bgm-undertow/` |
