# 晨苔岛 M2 · 地图骨架和美术指导

- **以数据为准。** [世界数据](../src/world/morning-moss.m2.json) 和 [蓝图](../qa/world/morning-moss-blueprint.png) 定义可走范围。1600×1200；码头营地↔苔林广场↔纸雾小径↔码头营地；双向可走，不需清杂兵。瀑布密室和斗场在侧面，原路可退。19.3 秒是按中轴长度、当前走速算出的理论一圈，不是实测。此提交不包含可玩的 M2。
- **美术服务于认路。** [视觉指导图](../assets/concept/morning-moss-m2-visual-guide.png) 用暖纸米黄色画安全步道、青蓝画浅海和水帘、苔绿画树台和小怪、克制暖橙画斗场口。图里的某些高台和台阶只为构图，不许照着套碰撞。码头有帆和摊位，纸雾有瀑布与窄桥，苔林有换高度的折纸植物。入口要能看出退路。镜头、角色脚点和前后景遮挡遵循现有角色契约，不允许靠更换相机掩盖路口错误。
- **参考而非取材。** Nintendo 的[《织梦岛》美术访谈](https://zelda.nintendo.com/links-awakening/blog/director-yoshiki-haruhana/)说明了玩偶比例与箱庭的结合；借鉴比例和地标可读性，不移植 asset。《TUNIC》作者[解释固定斜俯视与遮挡](https://news.xbox.com/en-us/podcast/shredders-and-tunic/)，用于水帘后的可选密室，不用在无战斗主路上。角色实装以 [Blender 骨骼约束说明](https://studio.blender.org/training/blender-fundamentals-45-lts/bones-and-constraints/) 为技术参考；仅使用项目原创结果。
- **验收边界。** 场景美术画通不等于实际走通；走出 Boss 区时不能受区内残留攻击。要在手机尺寸离线实际操控，分别跑两个方向，另按锁定、起跳和冲击波已经产生三种状态退出。记录真实控制与时序。
