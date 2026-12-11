# 涟漪群岛：297 项协作验收清单

**175 / 297 已验收 · 2026-12-11（北京时间）**  
[原计划 v3（未改一字）](RIPPLE_MASTERPLAN_V3.md) · [当前开发分支](https://github.com/ZhiweiWei-NAMI/ripple-island/tree/work/masterplan-m1)

- 外部协作者从本页**底部向上**挑选未打勾、无认领的独立项。先查开放/草稿 PR 是否已有人认领；开独立分支 `work/tick-<小写编号>`，将 PR 目标设为 `work/masterplan-m1`，标题写清编号。PR 暂未达到评审标准可建草稿，评审前转 Ready。不要直接改 main、此清单或原文。
- PR 只改认领范围；正文给出基准 SHA、实际正例与负例的操作和结果、涉及界面的同档同机位前后截图、实测环境，及离线单 HTML 构建方式。必须区分桌面/移动模拟/实体目标设备；环境不足明写。已有功能回归、素材候选和编号别名不重复计数。
- 最终验收与勾选由总控负责：只勾独立通过、已整合且远端已读回的项。分支/草稿不等于完成。原计划为规格；本页状态不改变验收口径。
- 第 297 项是前 296 项全部验收后的终局门槛；外部协作者从底部认领时先跳过，不提前施工。
- 当前本组认领见下方行尾。原计划与清单留在 main 入口，代码在开发分支集成；未通过全流程和目标设备最终验收不动 main 的游戏代码。


## T-GOV
- [ ] [`T-GOV-001`](RIPPLE_MASTERPLAN_V3.md#L22) 禁止哑交互
- [ ] [`T-GOV-002`](RIPPLE_MASTERPLAN_V3.md#L23) 禁止水轮次
- [ ] [`T-GOV-003`](RIPPLE_MASTERPLAN_V3.md#L24) 实时 Git 同步铁律
- [ ] [`T-GOV-004`](RIPPLE_MASTERPLAN_V3.md#L25) 每条 Tick 强制三件套证据
- [ ] [`T-GOV-005`](RIPPLE_MASTERPLAN_V3.md#L26) 性能一票否决
- [ ] [`T-GOV-006`](RIPPLE_MASTERPLAN_V3.md#L27) 状态持久化一致性
- [ ] [`T-GOV-007`](RIPPLE_MASTERPLAN_V3.md#L28) 新素材入库双检门禁
- [ ] [`T-GOV-008`](RIPPLE_MASTERPLAN_V3.md#L29) 单文件交付溯源

## T-GLB
- [ ] [`T-GLB-001`](RIPPLE_MASTERPLAN_V3.md#L35) 放宽普攻命中距离与扇形弧度
- [x] [`T-GLB-002`](RIPPLE_MASTERPLAN_V3.md#L36) 普攻刀光与真实判定 1
- [x] [`T-GLB-003`](RIPPLE_MASTERPLAN_V3.md#L37) 普攻支持扇形多目标同时结算
- [ ] [`T-GLB-004`](RIPPLE_MASTERPLAN_V3.md#L38) 普攻负向判定守卫（距离边界）
- [ ] [`T-GLB-005`](RIPPLE_MASTERPLAN_V3.md#L39) 普攻负向判定守卫（背对与隔墙）
- [x] [`T-GLB-006`](RIPPLE_MASTERPLAN_V3.md#L40) 战斗 3D 投影伤害飘字系统
- [x] [`T-GLB-007`](RIPPLE_MASTERPLAN_V3.md#L41) 小怪与 Boss 受击三联反馈
- [x] [`T-GLB-008`](RIPPLE_MASTERPLAN_V3.md#L42) 攻击与翻滚输入缓冲（Input Buffer）
- [x] [`T-GLB-009`](RIPPLE_MASTERPLAN_V3.md#L43) 普攻 3 段连击节奏打磨
- [x] [`T-GLB-010`](RIPPLE_MASTERPLAN_V3.md#L44) 翻滚无敌帧与体力消耗校验
- [x] [`T-GLB-011`](RIPPLE_MASTERPLAN_V3.md#L48) 蓄力底圈由淡至深强渐变 Shader
- [x] [`T-GLB-012`](RIPPLE_MASTERPLAN_V3.md#L49) 蓄力底圈内圈扩散进度环
- [x] [`T-GLB-013`](RIPPLE_MASTERPLAN_V3.md#L50) 蓄力底圈临战急闪提示
- [x] [`T-GLB-014`](RIPPLE_MASTERPLAN_V3.md#L51) 预警边界与真实伤害范围 1
- [x] [`T-GLB-015`](RIPPLE_MASTERPLAN_V3.md#L52) 回风斩（`wind`）特效与范围双升级
- [x] [`T-GLB-016`](RIPPLE_MASTERPLAN_V3.md#L53) 潮盾（`tide`）特效重做
- [x] [`T-GLB-017`](RIPPLE_MASTERPLAN_V3.md#L54) 破壳重击（`break`）特效重做
- [x] [`T-GLB-018`](RIPPLE_MASTERPLAN_V3.md#L55) 余烬回响（`ember`）特效重做
- [x] [`T-GLB-019`](RIPPLE_MASTERPLAN_V3.md#L56) 破防/破壳实战特效落地
- [x] [`T-GLB-020`](RIPPLE_MASTERPLAN_V3.md#L57) 特效全对象池化（彻底消除 GC 卡顿）
- [x] [`T-GLB-021`](RIPPLE_MASTERPLAN_V3.md#L61) 主角自然直立走姿重构
- [x] [`T-GLB-022`](RIPPLE_MASTERPLAN_V3.md#L62) 主角状态切换平滑插值
- [x] [`T-GLB-023`](RIPPLE_MASTERPLAN_V3.md#L63) 水面随动模糊倒影重构
- [x] [`T-GLB-024`](RIPPLE_MASTERPLAN_V3.md#L64) 新增紫钟四音高合成音频
- [x] [`T-GLB-025`](RIPPLE_MASTERPLAN_V3.md#L65) 新增动森风对话与 UI/机关音频
- [x] [`T-GLB-026`](RIPPLE_MASTERPLAN_V3.md#L66) 浏览器首触音频静默解锁
- [x] [`T-GLB-027`](RIPPLE_MASTERPLAN_V3.md#L70) 动森风 3D 锚定头顶对话气泡
- [x] [`T-GLB-028`](RIPPLE_MASTERPLAN_V3.md#L71) 对话气泡边界钳制与 NPC 演出
- [x] [`T-GLB-029`](RIPPLE_MASTERPLAN_V3.md#L72) 常驻可点击任务栏组件
- [x] [`T-GLB-030`](RIPPLE_MASTERPLAN_V3.md#L73) 地面光点沿可行路寻路算法
- [x] [`T-GLB-031`](RIPPLE_MASTERPLAN_V3.md#L74) HUD 独立背包快捷入口与分类抽屉
- [x] [`T-GLB-032`](RIPPLE_MASTERPLAN_V3.md#L75) 全套独立纸艺 SVG 图标资产
- [x] [`T-GLB-033`](RIPPLE_MASTERPLAN_V3.md#L76) 装备属性数值与素材缺口透明展示
- [x] [`T-GLB-034`](RIPPLE_MASTERPLAN_V3.md#L77) UI 高频状态同步改造
- [x] [`T-GLB-035`](RIPPLE_MASTERPLAN_V3.md#L81) 桌面端与手机端视图硬隔离
- [x] [`T-GLB-036`](RIPPLE_MASTERPLAN_V3.md#L82) 手机端王者荣耀式触控布局重构
- [x] [`T-GLB-037`](RIPPLE_MASTERPLAN_V3.md#L83) 手机端长按蓄力与冷却可视化
- [ ] [`T-GLB-038`](RIPPLE_MASTERPLAN_V3.md#L84) 手机端多指并发与安全区适配 · **本组认领：移动端多指**

## T-ISL1
- [ ] [`T-ISL1-001`](RIPPLE_MASTERPLAN_V3.md#L93) 泊船木栈登船/靠岸交互
- [ ] [`T-ISL1-002`](RIPPLE_MASTERPLAN_V3.md#L94) 泊船木栈负向距离校验
- [ ] [`T-ISL1-003`](RIPPLE_MASTERPLAN_V3.md#L95) 新档登岛首步任务闭环 · **本组认领：新档首步引导**
- [ ] [`T-ISL1-004`](RIPPLE_MASTERPLAN_V3.md#L99) 阿壳动森气泡与换物第 1 步
- [x] [`T-ISL1-005`](RIPPLE_MASTERPLAN_V3.md#L100) 阿壳第 1 步防复领与多态分支
- [ ] [`T-ISL1-006`](RIPPLE_MASTERPLAN_V3.md#L101) 阿壳第 6 步终极回访结算
- [ ] [`T-ISL1-007`](RIPPLE_MASTERPLAN_V3.md#L105) 晨苔露珠专属 3D 模型与空苔叶底座
- [ ] [`T-ISL1-008`](RIPPLE_MASTERPLAN_V3.md#L106) 晨苔露珠数值、音效与防复采
- [ ] [`T-ISL1-009`](RIPPLE_MASTERPLAN_V3.md#L107) 12 处采集点可达性核验
- [ ] [`T-ISL1-010`](RIPPLE_MASTERPLAN_V3.md#L111) 纸雾长椅实体坐姿回血
- [ ] [`T-ISL1-011`](RIPPLE_MASTERPLAN_V3.md#L112) 战斗状态禁坐负向校验
- [ ] [`T-ISL1-012`](RIPPLE_MASTERPLAN_V3.md#L116) 瀑帘纸雾屏障拦截
- [ ] [`T-ISL1-013`](RIPPLE_MASTERPLAN_V3.md#L117) 回风斩吹散瀑帘演出
- [ ] [`T-ISL1-014`](RIPPLE_MASTERPLAN_V3.md#L118) 瀑布后纸匣严格三态闭环
- [ ] [`T-ISL1-015`](RIPPLE_MASTERPLAN_V3.md#L122) 苔跳怪（`moss-hopper`, HP 24）实测交互
- [ ] [`T-ISL1-016`](RIPPLE_MASTERPLAN_V3.md#L123) 苔滚怪（`moss-roller`, HP 21）实测交互
- [ ] [`T-ISL1-017`](RIPPLE_MASTERPLAN_V3.md#L124) 洼地仇恨隔离与脱战重置
- [ ] [`T-ISL1-018`](RIPPLE_MASTERPLAN_V3.md#L128) 苔跳王·大团子（HP 104）跳砸七帧动作链
- [ ] [`T-ISL1-019`](RIPPLE_MASTERPLAN_V3.md#L129) 苔跳王跳砸正反例伤害检验
- [ ] [`T-ISL1-020`](RIPPLE_MASTERPLAN_V3.md#L130) 击败苔跳王结算与第 1 印解锁

## T-ISL2
- [x] [`T-ISL2-001`](RIPPLE_MASTERPLAN_V3.md#L139) 月贝码头靠岸双浮标与登岸
- [x] [`T-ISL2-002`](RIPPLE_MASTERPLAN_V3.md#L140) 青蛙的摊位换物第 2 步交互
- [x] [`T-ISL2-003`](RIPPLE_MASTERPLAN_V3.md#L141) 钓鱼石凳歇脚交互
- [ ] [`T-ISL2-004`](RIPPLE_MASTERPLAN_V3.md#L145) 220 帧潮汐周期全要素可视化 · **本组认领：月贝潮周期**
- [x] [`T-ISL2-005`](RIPPLE_MASTERPLAN_V3.md#L146) 潮闸定时机关正向触发
- [x] [`T-ISL2-006`](RIPPLE_MASTERPLAN_V3.md#L147) 潮闸涨潮期间负向拦截
- [x] [`T-ISL2-007`](RIPPLE_MASTERPLAN_V3.md#L148) 涨潮涉水减速与防卡死
- [ ] [`T-ISL2-008`](RIPPLE_MASTERPLAN_V3.md#L152) 月贝母专属 3D 模型与空贝托底座
- [x] [`T-ISL2-009`](RIPPLE_MASTERPLAN_V3.md#L153) 巨贝拱廊与折纸梯流畅通行
- [ ] [`T-ISL2-010`](RIPPLE_MASTERPLAN_V3.md#L157) 回音贝洞声光氛围切换
- [ ] [`T-ISL2-011`](RIPPLE_MASTERPLAN_V3.md#L158) 贝背折纸梯密室纸匣交互
- [ ] [`T-ISL2-012`](RIPPLE_MASTERPLAN_V3.md#L162) 泡泡贝（`bubble-shell`）蓄泡吐弹与弹反交互
- [ ] [`T-ISL2-013`](RIPPLE_MASTERPLAN_V3.md#L163) 剪刀蟹（`scissor-crab`）横行剪击交互
- [ ] [`T-ISL2-014`](RIPPLE_MASTERPLAN_V3.md#L167) 潮壳王·拍浪蟹（HP 120，`shieldArmor=2`）硬壳视觉显性化
- [ ] [`T-ISL2-015`](RIPPLE_MASTERPLAN_V3.md#L168) 拍浪蟹三连泡泡弹与破甲大硬直
- [ ] [`T-ISL2-016`](RIPPLE_MASTERPLAN_V3.md#L169) 击败潮壳王结算闭环

## T-ISL3
- [x] [`T-ISL3-001`](RIPPLE_MASTERPLAN_V3.md#L178) 石阶脚风檐路台路牌交互
- [ ] [`T-ISL3-002`](RIPPLE_MASTERPLAN_V3.md#L179) 古钟西看台歇脚交互 · **本组认领：紫钟看台歇脚待验**
- [x] [`T-ISL3-003`](RIPPLE_MASTERPLAN_V3.md#L180) 地牢入口至序厅（`vestibule`）平滑转场
- [x] [`T-ISL3-004`](RIPPLE_MASTERPLAN_V3.md#L184) 紫钟房零遮挡硬性验收（用户严厉点名痛点）
- [x] [`T-ISL3-005`](RIPPLE_MASTERPLAN_V3.md#L185) 三口钟独立实体物理摆动重构
- [x] [`T-ISL3-006`](RIPPLE_MASTERPLAN_V3.md#L186) 三口钟体量梯度、三音高与音符飘字
- [x] [`T-ISL3-007`](RIPPLE_MASTERPLAN_V3.md#L187) 三钟顺序正反例严格校验
- [x] [`T-ISL3-008`](RIPPLE_MASTERPLAN_V3.md#L188) 音痴钟壳兽换物第 3 步交互
- [x] [`T-ISL3-009`](RIPPLE_MASTERPLAN_V3.md#L192) 折墙视觉裂纹提示与破壳重击精准距离校验
- [x] [`T-ISL3-010`](RIPPLE_MASTERPLAN_V3.md#L193) 折墙开桥后双向畅通与零遮挡验证
- [x] [`T-ISL3-011`](RIPPLE_MASTERPLAN_V3.md#L194) 密室折纸收藏匣交互
- [x] [`T-ISL3-012`](RIPPLE_MASTERPLAN_V3.md#L198) 紫音晶专属采集点与空石槽底座
- [x] [`T-ISL3-013`](RIPPLE_MASTERPLAN_V3.md#L199) 钟壳兽小怪（`bell-shell`）三态攻防实测
- [x] [`T-ISL3-014`](RIPPLE_MASTERPLAN_V3.md#L200) 回音蝠（`echo-bat`）声波俯冲交互
- [ ] [`T-ISL3-015`](RIPPLE_MASTERPLAN_V3.md#L204) 紫钟守卫·大音钟（HP 147）四道音波弹与柱体掩护
- [x] [`T-ISL3-016`](RIPPLE_MASTERPLAN_V3.md#L205) 击败大音钟结算闭环

## T-ISL4
- [x] [`T-ISL4-001`](RIPPLE_MASTERPLAN_V3.md#L214) 枫桥入口桥面碰撞连续性
- [ ] [`T-ISL4-002`](RIPPLE_MASTERPLAN_V3.md#L215) 偷糖小狐狸换物第 4 步交互 · **本组认领：狐狸换物待验**
- [x] [`T-ISL4-003`](RIPPLE_MASTERPLAN_V3.md#L216) 糖衣滑面（`sugar
- [x] [`T-ISL4-004`](RIPPLE_MASTERPLAN_V3.md#L220) 暖泉纸灯盆歇脚交互
- [ ] [`T-ISL4-005`](RIPPLE_MASTERPLAN_V3.md#L221) 赤枫琥珀专属采集点与空底座 · **本组认领：赤枫琥珀待验**
- [x] [`T-ISL4-006`](RIPPLE_MASTERPLAN_V3.md#L225) 纸藤屏障拦截与提示
- [x] [`T-ISL4-007`](RIPPLE_MASTERPLAN_V3.md#L226) 余烬引燃灯盆烧藤闭环
- [x] [`T-ISL4-008`](RIPPLE_MASTERPLAN_V3.md#L227) 纸藤背后小储室纸匣交互
- [ ] [`T-ISL4-009`](RIPPLE_MASTERPLAN_V3.md#L231) 枫叶狸（`leaf-tanuki`）与灯笼灵（`lantern-sprite`）实测交互 · **本组认领：赤枫两种小怪**
- [x] [`T-ISL4-010`](RIPPLE_MASTERPLAN_V3.md#L235) 红狐扑击 vs 金狐蓄风起手动作强区分（重点巩固）
- [x] [`T-ISL4-011`](RIPPLE_MASTERPLAN_V3.md#L236) 金狐双风弹正反例验收
- [x] [`T-ISL4-012`](RIPPLE_MASTERPLAN_V3.md#L237) 双 Boss 错峰令牌防无解围殴
- [x] [`T-ISL4-013`](RIPPLE_MASTERPLAN_V3.md#L238) 击败枫叶双灵结算闭环

## T-ISL5
- [x] [`T-ISL5-001`](RIPPLE_MASTERPLAN_V3.md#L247) 风车村阵风视觉与听觉氛围
- [x] [`T-ISL5-002`](RIPPLE_MASTERPLAN_V3.md#L248) 守夜蟹歇脚台交互
- [x] [`T-ISL5-003`](RIPPLE_MASTERPLAN_V3.md#L252) 双风袋实时风向与推力可视化
- [x] [`T-ISL5-004`](RIPPLE_MASTERPLAN_V3.md#L253) 零印零技能存档实走复验
- [x] [`T-ISL5-005`](RIPPLE_MASTERPLAN_V3.md#L257) 修灯学徒换物第 5 步交互
- [x] [`T-ISL5-006`](RIPPLE_MASTERPLAN_V3.md#L258) 风灯砂专属采集点与空底座
- [x] [`T-ISL5-007`](RIPPLE_MASTERPLAN_V3.md#L262) 校正风灯五印门槛负向拦截
- [x] [`T-ISL5-008`](RIPPLE_MASTERPLAN_V3.md#L263) 五印后拨正风灯与千灯梯纸匣闭环
- [x] [`T-ISL5-009`](RIPPLE_MASTERPLAN_V3.md#L267) 纸鸢怪（`paper-kite`）与风盾卫（`wind-guard`）交互
- [x] [`T-ISL5-010`](RIPPLE_MASTERPLAN_V3.md#L271) 巡海灯灵（HP 170）五道风弹与阵风旋涡
- [ ] [`T-ISL5-011`](RIPPLE_MASTERPLAN_V3.md#L272) 风灯岛战斗 0.28s 卡顿彻底清零验收（一票否决项）
- [x] [`T-ISL5-012`](RIPPLE_MASTERPLAN_V3.md#L273) 击败巡海灯灵结算闭环
- [x] [`T-ISL5-013`](RIPPLE_MASTERPLAN_V3.md#L277) 峭壁螺旋上升气流柱可视化
- [x] [`T-ISL5-014`](RIPPLE_MASTERPLAN_V3.md#L278) 长按 `12` 帧流畅展伞与负向防坠落

## T-SEA
- [x] [`T-SEA-001`](RIPPLE_MASTERPLAN_V3.md#L286) 小船转向、快航与停船反馈
- [x] [`T-SEA-002`](RIPPLE_MASTERPLAN_V3.md#L287) 海上触礁防原地冒尾浪与攒速（实驶复验项）
- [x] [`T-SEA-003`](RIPPLE_MASTERPLAN_V3.md#L288) 海域远景地标与双浮标引导
- [x] [`T-SEA-004`](RIPPLE_MASTERPLAN_V3.md#L289) 船上紧急展伞起飞
- [x] [`T-SEA-005`](RIPPLE_MASTERPLAN_V3.md#L293) 3 个海面气流环穿过反馈
- [x] [`T-SEA-006`](RIPPLE_MASTERPLAN_V3.md#L294) 滑翔偏航/耗体安全兜底
- [x] [`T-SEA-007`](RIPPLE_MASTERPLAN_V3.md#L298) 五印锁泊位门禁（`dock-sealed` / `dock-in`）
- [x] [`T-SEA-008`](RIPPLE_MASTERPLAN_V3.md#L299) 灯塔聚光镜点亮暗窗与五船入港（终局核心）
- [x] [`T-SEA-009`](RIPPLE_MASTERPLAN_V3.md#L300) 灯塔点亮正反例与持久化
- [x] [`T-SEA-010`](RIPPLE_MASTERPLAN_V3.md#L301) 港边长椅（`rest`）与顶层观风台（`deck` / `ramp` / `rail` / `updraft`）
- [x] [`T-SEA-011`](RIPPLE_MASTERPLAN_V3.md#L302) 回声邮亭（`postcard-nook`）明信片直选寄出
- [x] [`T-SEA-012`](RIPPLE_MASTERPLAN_V3.md#L303) 终局后自由坐船返航

## T-SYS
- [x] [`T-SYS-001`](RIPPLE_MASTERPLAN_V3.md#L309) 6 把武器独立 SVG 与 `+7%/级` 攻击实测
- [x] [`T-SYS-002`](RIPPLE_MASTERPLAN_V3.md#L310) 6 件护具独立 SVG 与 `-5.5%/级` 减伤实测
- [x] [`T-SYS-003`](RIPPLE_MASTERPLAN_V3.md#L311) 6 件饰品被动词条全实装
- [x] [`T-SYS-004`](RIPPLE_MASTERPLAN_V3.md#L312) 4 顶纸帽 3D 头顶挂点比例与试戴预览
- [x] [`T-SYS-005`](RIPPLE_MASTERPLAN_V3.md#L316) 暖茶壶喝茶演出与觉醒（`teaMax` 2 → 3）
- [x] [`T-SYS-006`](RIPPLE_MASTERPLAN_V3.md#L317) 6 步跨岛换物无断点全通验收
- [x] [`T-SYS-007`](RIPPLE_MASTERPLAN_V3.md#L321) IndexedDB 自动存档 + JSON 导入导出无损闭环
- [ ] [`T-SYS-008`](RIPPLE_MASTERPLAN_V3.md#L322) 完全断网离线单文件门禁
- [ ] [`T-SYS-009`](RIPPLE_MASTERPLAN_V3.md#L323) 桌面端（`1280×720`）全主线 0 报错实玩通验
- [ ] [`T-SYS-010`](RIPPLE_MASTERPLAN_V3.md#L324) 手机端（`844×390` 横屏真机 + 触控模拟）全主线通验
- [ ] [`T-SYS-011`](RIPPLE_MASTERPLAN_V3.md#L325) 最终交付放行签字

## T-EDG
- [ ] [`T-EDG-001`](RIPPLE_MASTERPLAN_V3.md#L331) 五岛室内外门洞（紫钟地牢入口、回音贝洞等）均加装镜头近裁面防穿墙检测，绝不出现镜头穿入山体看到模型背面
- [ ] [`T-EDG-002`](RIPPLE_MASTERPLAN_V3.md#L332) 在任意岛屿悬崖边缘或礁石夹角连续翻滚 10 次，不得穿透边界掉出地图或卡死在岩石缝隙中
- [ ] [`T-EDG-003`](RIPPLE_MASTERPLAN_V3.md#L333) 全部 5 位换物 NPC 站位周围保留 `>= 1.2m` 无障碍交互半径，摊位装饰碰撞体绝不阻挡玩家触发对话
- [ ] [`T-EDG-004`](RIPPLE_MASTERPLAN_V3.md#L334) 五岛 5 类特产采集点均配置柔和轮廓微光，在雾天或阴影中无需贴脸即可清晰发现
- [ ] [`T-EDG-005`](RIPPLE_MASTERPLAN_V3.md#L335) 角色在石阶、折纸梯、折墙桥面或斜坡上挥刀/砸地时，地面预警与冲击特效自动贴合坡面高度，不悬空也不埋地
- [ ] [`T-EDG-006`](RIPPLE_MASTERPLAN_V3.md#L339) 同时靠近两个可交互点（如长椅与露珠、码头与 NPC）时，严格按“面向夹角 + 距离”选出唯一高亮目标并在 3D 头顶显示目标名，按一次交互绝不同时触发两个事件
- [ ] [`T-EDG-007`](RIPPLE_MASTERPLAN_V3.md#L340) 动森风对话气泡开启期间锁定战斗攻击/技能输入，防止翻页误挥刀砍向 NPC；关闭气泡 `120ms` 后恢复战斗输入
- [ ] [`T-EDG-008`](RIPPLE_MASTERPLAN_V3.md#L341) 手机端打开背包或暂停菜单时自动挂起虚拟摇杆并归零方向向量，防止关掉背包后角色朝旧方向失控狂奔
- [ ] [`T-EDG-009`](RIPPLE_MASTERPLAN_V3.md#L342) 任务栏点击开关地面光点具备 `200ms` 防连点节流，展开/折叠偏好持久化写入本地存储，切岛刷新不重置
- [ ] [`T-EDG-010`](RIPPLE_MASTERPLAN_V3.md#L343) 角色死亡/血量归零后平滑回营（当前岛最近长椅或码头营地并补满状态），保留已采素材与已解机关，不丢档不黑屏
- [ ] [`T-EDG-011`](RIPPLE_MASTERPLAN_V3.md#L347) Boss 战落败回营后再次踏入斗场，Boss 血量、护甲（如拍浪蟹 `shieldArmor=2`）与阶段完整重置，旧场残留弹幕与预警圈全部清空
- [ ] [`T-EDG-012`](RIPPLE_MASTERPLAN_V3.md#L348) 潮盾完美弹反（`< 9` 帧）面对连发弹幕（3 连泡 / 4 音波 / 5 风弹）时，首颗弹反成功赋予 `0.25s` 连续弹反宽容窗，避免刚弹反第 1 颗就被第 2 颗必中打断
- [ ] [`T-EDG-013`](RIPPLE_MASTERPLAN_V3.md#L349) 破壳重击长按蓄力期间若按下闪避键（K / 手机闪避），立即取消蓄力并翻滚躲招，绝不锁死在原地白吃 Boss 大招
- [ ] [`T-EDG-014`](RIPPLE_MASTERPLAN_V3.md#L350) 余烬回响攒出的 1–3 片枫叶火种在脱战超过 `12s` 后平滑熄灭，进入新战斗重新计数；火种绕身轨道不遮挡主角正脸
- [ ] [`T-EDG-015`](RIPPLE_MASTERPLAN_V3.md#L351) 背包、任务栏、动森气泡、明信片弹窗统一采用暖米纸张底色 + 深棕墨线描边风格，淘汰原生浏览器粗糙滚动条；手机端所有可点击热区 `>= 44×44px`

## T-CHK
- [ ] [`T-CHK-001`](RIPPLE_MASTERPLAN_V3.md#L411) 普攻第 1 击挥刀弧度与真实伤害扇形完全重合，擦边可命中
- [ ] [`T-CHK-002`](RIPPLE_MASTERPLAN_V3.md#L412) 普攻第 2 击反手挥刀无判定盲区，紧贴身位小怪不漏判
- [ ] [`T-CHK-003`](RIPPLE_MASTERPLAN_V3.md#L413) 普攻第 3 击在解锁回风斩后稳定附加青白大风刃，范围达标
- [x] [`T-CHK-004`](RIPPLE_MASTERPLAN_V3.md#L414) 背对怪物挥刀即使距离极近也严格 0 伤害
- [ ] [`T-CHK-005`](RIPPLE_MASTERPLAN_V3.md#L415) 隔着石头、柱子或假墙挥刀严格 0 伤害且不触发受击音
- [ ] [`T-CHK-006`](RIPPLE_MASTERPLAN_V3.md#L416) 面对 2 只并排苔跳怪，一刀同时弹出 2 个 `-8` 伤害飘字
- [ ] [`T-CHK-007`](RIPPLE_MASTERPLAN_V3.md#L417) 翻滚无敌帧窗口清晰，滚入红圈砸地瞬间 0 伤
- [ ] [`T-CHK-008`](RIPPLE_MASTERPLAN_V3.md#L418) 翻滚结束后的收招硬直不超过 4 帧，手感跟手不拖泥带水
- [ ] [`T-CHK-009`](RIPPLE_MASTERPLAN_V3.md#L419) 普攻输入缓冲在收招末尾按 J 可无缝连段，无吞键现象
- [ ] [`T-CHK-010`](RIPPLE_MASTERPLAN_V3.md#L420) 破壳重击蓄力中途按 K 可立即翻滚取消，不罚站吃招
- [ ] [`T-CHK-011`](RIPPLE_MASTERPLAN_V3.md#L421) 蓄力预警底圈初始透明度柔和，不刺眼也不遮挡地面细节
- [ ] [`T-CHK-012`](RIPPLE_MASTERPLAN_V3.md#L422) 蓄力预警底圈进度 50% 时颜色已明显加深，肉眼一眼识别危险度
- [ ] [`T-CHK-013`](RIPPLE_MASTERPLAN_V3.md#L423) 蓄力预警底圈进度 90% 时转为深红并伴外圈脉冲急闪
- [ ] [`T-CHK-014`](RIPPLE_MASTERPLAN_V3.md#L424) 蓄力预警底圈出招瞬间消散干脆，不残留半透明鬼影
- [ ] [`T-CHK-015`](RIPPLE_MASTERPLAN_V3.md#L425) 蓄力预警底圈装饰花纹严格收束在真实伤圈内，无越界误导
- [x] [`T-CHK-016`](RIPPLE_MASTERPLAN_V3.md#L426) 潮盾开启瞬间护盾棱镜边缘清晰反光，暗光地牢内同样醒目
- [x] [`T-CHK-017`](RIPPLE_MASTERPLAN_V3.md#L427) 潮盾完美弹反成功瞬间触发金色浪花爆散与 `reflect` 脆响
- [x] [`T-CHK-018`](RIPPLE_MASTERPLAN_V3.md#L428) 破壳重击蓄力满 23 帧时发出明确“蓄满闪光 + 提示音”
- [x] [`T-CHK-019`](RIPPLE_MASTERPLAN_V3.md#L429) 破壳重击砸地波纹清晰贴地，与真实破甲范围严丝合缝
- [ ] [`T-CHK-020`](RIPPLE_MASTERPLAN_V3.md#L430) 余烬回响第 1/2 片枫叶环绕清晰，第 3 击引爆火环冲击感强
- [ ] [`T-CHK-021`](RIPPLE_MASTERPLAN_V3.md#L431) 战斗特效全对象池复用，连续释放 20 次技能内存平稳无锯齿跃升
- [ ] [`T-CHK-022`](RIPPLE_MASTERPLAN_V3.md#L432) 破防/破壳特效在实战打破拍浪蟹硬壳与风盾卫时稳定触发
- [ ] [`T-CHK-023`](RIPPLE_MASTERPLAN_V3.md#L433) 首次点击屏幕静默解锁 AudioContext，无首局静音 Bug
- [ ] [`T-CHK-024`](RIPPLE_MASTERPLAN_V3.md#L434) 多只怪物同时受击时音效有轻量限幅，不产生爆音破音
- [ ] [`T-CHK-025`](RIPPLE_MASTERPLAN_V3.md#L438) 主角直立走路背部自然舒展，彻底消除“弓腰小偷感”
- [ ] [`T-CHK-026`](RIPPLE_MASTERPLAN_V3.md#L439) 主角停步瞬间脚步收拢平稳，不发生滑步或脚踝扭曲
- [ ] [`T-CHK-027`](RIPPLE_MASTERPLAN_V3.md#L440) 模糊水面倒影实时紧跟角色移动，延迟为 0 帧
- [ ] [`T-CHK-028`](RIPPLE_MASTERPLAN_V3.md#L441) 模糊水面倒影在船只转向时同步旋转，离开水面边缘即刻消失不留残影
- [ ] [`T-CHK-029`](RIPPLE_MASTERPLAN_V3.md#L442) 倒影色调随五岛不同天气环境光自适应，无违和纯黑纯白块
- [ ] [`T-CHK-030`](RIPPLE_MASTERPLAN_V3.md#L443) 动森风 NPC 气泡弹出带有弹性缩放动效（`scale 0.85 -> 1.0`）
- [ ] [`T-CHK-031`](RIPPLE_MASTERPLAN_V3.md#L444) 动森风 NPC 气泡在 `1280×720` 与 `844×390` 下均不超出屏幕顶部边界
- [ ] [`T-CHK-032`](RIPPLE_MASTERPLAN_V3.md#L445) 动森风 NPC 气泡字号在手机横屏下 `>= 13px`，对比度清晰易读
- [x] [`T-CHK-033`](RIPPLE_MASTERPLAN_V3.md#L446) 任务栏点击一次开启地面光点，再点一次立即熄灭全部光点
- [ ] [`T-CHK-034`](RIPPLE_MASTERPLAN_V3.md#L447) 地面光点沿可行道路弯曲，绝不穿墙、不穿海面暗礁
- [x] [`T-CHK-035`](RIPPLE_MASTERPLAN_V3.md#L448) 地面光点到达目标 NPC 或机关脚下 `1.5m` 处自动汇聚成柔和光环
- [x] [`T-CHK-036`](RIPPLE_MASTERPLAN_V3.md#L449) 地面光点进入紫钟地牢室内后亮度微调不刺眼
- [ ] [`T-CHK-037`](RIPPLE_MASTERPLAN_V3.md#L450) 主界面右上角背包图标醒目，拾取新特产或新换物件时亮小红点
- [x] [`T-CHK-038`](RIPPLE_MASTERPLAN_V3.md#L451) 背包内点击任意特产 SVG 图标，弹出产自岛屿与可打造装备清单
- [ ] [`T-CHK-039`](RIPPLE_MASTERPLAN_V3.md#L452) 背包内点击换物关键件，显示当前持有人线索与下一站岛屿
- [ ] [`T-CHK-040`](RIPPLE_MASTERPLAN_V3.md#L453) 装备打造界面清晰对比“当前穿戴 vs 目标打造”的攻防数值差值
- [ ] [`T-CHK-041`](RIPPLE_MASTERPLAN_V3.md#L454) 背包内更换 4 顶纸帽时，3D 角色头顶即时切换且尺寸比例自然
- [ ] [`T-CHK-042`](RIPPLE_MASTERPLAN_V3.md#L455) 手机端虚拟摇杆支持在左半屏任意落指处动态唤起，不强迫盲找固定圆心
- [ ] [`T-CHK-043`](RIPPLE_MASTERPLAN_V3.md#L456) 手机端右下角主普攻键直径显著大于周边副键，拇指盲操零误按
- [ ] [`T-CHK-044`](RIPPLE_MASTERPLAN_V3.md#L457) 手机端闪避键紧邻普攻键左下侧，拇指微移即可秒滚躲招
- [ ] [`T-CHK-045`](RIPPLE_MASTERPLAN_V3.md#L458) 手机端潮盾与互动键位于普攻键上方弧线，互不重叠也不遮挡中央视野
- [ ] [`T-CHK-046`](RIPPLE_MASTERPLAN_V3.md#L459) 手机端全程 0 个键盘按键字母（无 J/K/L/E/WASD/Shift 字样）
- [ ] [`T-CHK-047`](RIPPLE_MASTERPLAN_V3.md#L460) 桌面端全程 0 个虚拟触控圆钮，键帽提示清晰统一
- [ ] [`T-CHK-048`](RIPPLE_MASTERPLAN_V3.md#L461) 手机端所有可点击图标热区 `>= 44×44px`，左右手多指并发零冲突
- [ ] [`T-CHK-049`](RIPPLE_MASTERPLAN_V3.md#L465) 晨苔码头泊船木栈在晨雾光照下轮廓清晰，登船提示不与底栏重叠
- [ ] [`T-CHK-050`](RIPPLE_MASTERPLAN_V3.md#L466) 阿壳摊位摆件完整，对话期间阿壳朝向主角并播放招手动作
- [ ] [`T-CHK-051`](RIPPLE_MASTERPLAN_V3.md#L467) 晨苔露珠全图 12 处采集点逐一可采，采后全部留下清晰空苔叶底座
- [ ] [`T-CHK-052`](RIPPLE_MASTERPLAN_V3.md#L468) 纸雾长椅起身瞬间角色朝向道路而非面朝墙壁或卡入椅背
- [ ] [`T-CHK-053`](RIPPLE_MASTERPLAN_V3.md#L469) 瀑布密室纸雾吹开后，地面任务光点若指向密室可顺畅穿过原雾区
- [x] [`T-CHK-054`](RIPPLE_MASTERPLAN_V3.md#L470) 瀑布纸匣红绳在低画质下依然肉眼可见“紧绑”与“松散”明确差异
- [x] [`T-CHK-055`](RIPPLE_MASTERPLAN_V3.md#L471) 瀑布纸匣吹松红绳不发奖，走回箱前按 E 开盖才领 `+7` 晶，再按不给
- [x] [`T-CHK-056`](RIPPLE_MASTERPLAN_V3.md#L472) 苔跳王跳砸落地微震克制，不导致手机端晕眩或 UI 错位
- [x] [`T-CHK-057`](RIPPLE_MASTERPLAN_V3.md#L473) 苔跳王倒地后不阻挡玩家拾取第 1 印或走出斗场
- [x] [`T-CHK-058`](RIPPLE_MASTERPLAN_V3.md#L474) 拿到`回风斩`后在广场连按 3 次普攻，第 3 击稳定触发青白大风刃
- [x] [`T-CHK-059`](RIPPLE_MASTERPLAN_V3.md#L475) 月贝岛青蛙摊位站位不阻挡码头通往涨落潮谜阵的干道
- [x] [`T-CHK-060`](RIPPLE_MASTERPLAN_V3.md#L476) 月贝岛青蛙气泡不与海面反光混成一团导致字迹难辨
- [x] [`T-CHK-061`](RIPPLE_MASTERPLAN_V3.md#L477) 涨落潮谜阵水位变化曲线平滑，无瞬间跳变水位现象
- [ ] [`T-CHK-062`](RIPPLE_MASTERPLAN_V3.md#L478) 涨落潮谜阵水尺刻度在退潮剩余最后 3 秒闪烁提示
- [x] [`T-CHK-063`](RIPPLE_MASTERPLAN_V3.md#L479) 潮闸扳下排干通道后，等待下一 `220` 帧周期通道仍保持干爽通行
- [x] [`T-CHK-064`](RIPPLE_MASTERPLAN_V3.md#L480) 月贝母采集点全部可近身触发，无因潮水碰撞体导致的不可采死点
- [x] [`T-CHK-065`](RIPPLE_MASTERPLAN_V3.md#L481) 巨贝拱廊折纸梯上下过程镜头不穿入拱顶贝壳内部造成黑屏
- [x] [`T-CHK-066`](RIPPLE_MASTERPLAN_V3.md#L482) 拍浪蟹泡泡弹被潮盾弹反后转为玩家侧金蓝色并准确回击拍浪蟹
- [x] [`T-CHK-067`](RIPPLE_MASTERPLAN_V3.md#L483) 拍浪蟹带盾受击灰字与破甲倒地白字对比鲜明
- [x] [`T-CHK-068`](RIPPLE_MASTERPLAN_V3.md#L484) 拿到`潮盾`后长按格挡体力消耗平滑，松手立即取消无粘滞
- [x] [`T-CHK-069`](RIPPLE_MASTERPLAN_V3.md#L488) 古钟石阶攀登全程无空气墙绊脚，西看台栏杆完整防坠落
- [x] [`T-CHK-070`](RIPPLE_MASTERPLAN_V3.md#L489) 进入回音左翼第一眼同时框见大、中、小三口钟，零遮挡
- [x] [`T-CHK-071`](RIPPLE_MASTERPLAN_V3.md#L490) 大、中、小三口钟体量梯度一眼可辨（`大 > 中 > 小`）
- [x] [`T-CHK-072`](RIPPLE_MASTERPLAN_V3.md#L491) 三口钟挥刀敲击判定圈与钟体严密贴合，敲响干脆不漏判
- [ ] [`T-CHK-073`](RIPPLE_MASTERPLAN_V3.md#L492) 三口钟音高差明显（低/中/高三度以上），盲听即可分辨
- [x] [`T-CHK-074`](RIPPLE_MASTERPLAN_V3.md#L493) 故意按 `3→2→1` 或 `1→3→2` 敲钟，100% 走音红闪重置且不发奖
- [x] [`T-CHK-075`](RIPPLE_MASTERPLAN_V3.md#L494) 音痴钟壳兽在交付海螺前后，气泡台词与动作演出明显区分
- [x] [`T-CHK-076`](RIPPLE_MASTERPLAN_V3.md#L495) 暖白折墙未获`破壳重击`时，普攻与回风斩砸上去仅出灰尘弹刀绝不裂开
- [x] [`T-CHK-077`](RIPPLE_MASTERPLAN_V3.md#L496) 暖白折墙离墙 `> 0.6m` 释放破壳重击打空绝不破墙，震圈贴墙端才裂开
- [x] [`T-CHK-078`](RIPPLE_MASTERPLAN_V3.md#L497) 折墙开桥后桥面双向奔跑翻滚不坠落，且桥体绝不挡住三口钟
- [x] [`T-CHK-079`](RIPPLE_MASTERPLAN_V3.md#L498) 紫钟岛钟壳兽小怪打中推开钟裙、被挡顶住刀刃、未出刀回防三态清晰
- [x] [`T-CHK-080`](RIPPLE_MASTERPLAN_V3.md#L499) 大音钟殿 Boss 战中，4 道音波弹撞柱即消，绝不隔柱暗伤
- [x] [`T-CHK-081`](RIPPLE_MASTERPLAN_V3.md#L500) 赤枫岛枫桥入口桥面碰撞连续，奔跑翻滚不卡桥缝
- [x] [`T-CHK-082`](RIPPLE_MASTERPLAN_V3.md#L501) 偷糖小狐狸交付糖罐后，落叶迷廊糖霜反光立刻生效且读档保留
- [x] [`T-CHK-083`](RIPPLE_MASTERPLAN_V3.md#L502) 糖衣滑面滑行撞墙能正常停步不穿墙
- [ ] [`T-CHK-084`](RIPPLE_MASTERPLAN_V3.md#L503) 暖泉纸灯盆歇脚蒸汽柔和不掉帧，起身不卡进泉池水体
- [x] [`T-CHK-085`](RIPPLE_MASTERPLAN_V3.md#L504) 悬空红叶亭余烬灯盆未点燃前完全熄灭，引燃后常驻火焰且纸藤烧毁
- [x] [`T-CHK-086`](RIPPLE_MASTERPLAN_V3.md#L505) 纸藤燃烧动画持续 `0.8s–1.2s` 再彻底化灰，不突兀瞬移消失
- [x] [`T-CHK-087`](RIPPLE_MASTERPLAN_V3.md#L506) 枫叶双灵战红狐低伏扑击与金狐后坐挺胸卷尾吐风 7 帧对照极易区分
- [x] [`T-CHK-088`](RIPPLE_MASTERPLAN_V3.md#L507) 金狐双风弹碰撞盒与风刃贴合，不躲掉 9 血，按 K 或穿夹缝无伤
- [x] [`T-CHK-089`](RIPPLE_MASTERPLAN_V3.md#L508) 余烬回响攒满 3 片枫叶火种在赤枫红叶背景下依然高对比醒目
- [x] [`T-CHK-090`](RIPPLE_MASTERPLAN_V3.md#L512) 风车村与逆风走廊衔接处风声随距离渐强，无突兀切换或爆音
- [x] [`T-CHK-091`](RIPPLE_MASTERPLAN_V3.md#L513) 逆风走廊两只风袋材质柔软，一垂一展对照鲜明且方向与风力一致
- [x] [`T-CHK-092`](RIPPLE_MASTERPLAN_V3.md#L514) 零印玩家在逆风走廊停步不会被吹下悬崖或吹出地图边界
- [x] [`T-CHK-093`](RIPPLE_MASTERPLAN_V3.md#L515) 零印玩家沿干路去寄居蟹工坊全程不触发强制战斗，且能走回风车村
- [x] [`T-CHK-094`](RIPPLE_MASTERPLAN_V3.md#L516) 修灯学徒交出眼罩后，任务光点支持切回换物线并引回晨苔码头
- [x] [`T-CHK-095`](RIPPLE_MASTERPLAN_V3.md#L517) 校正风灯未满五印不可交互，满五印拨正后强光直指中心灯塔
- [ ] [`T-CHK-096`](RIPPLE_MASTERPLAN_V3.md#L518) 巡海灯灵 5 道风弹同屏齐发时，桌面软件渲染与手机模拟均 0 卡顿
- [x] [`T-CHK-097`](RIPPLE_MASTERPLAN_V3.md#L519) 峭壁起飞台气流柱指向海面第 1 个气流环，展伞后视角平滑拉升
- [x] [`T-CHK-098`](RIPPLE_MASTERPLAN_V3.md#L520) 滑翔穿过 3 个海面气流环，每环均提供稳定抬升与体力回复，必达灯塔
- [x] [`T-CHK-099`](RIPPLE_MASTERPLAN_V3.md#L521) 海上触礁后小船转舵 `>= 45°` 即可从 `0` 速顺畅脱困，无原地尾浪
- [x] [`T-CHK-100`](RIPPLE_MASTERPLAN_V3.md#L522) 中心灯塔五印锁泊位未解锁前有清晰半透明光栅与缺印提示
- [x] [`T-CHK-101`](RIPPLE_MASTERPLAN_V3.md#L523) 中心灯塔按 E 点亮暗窗后，原暗窗与亮窗对比度极高，关页重开保留
- [x] [`T-CHK-102`](RIPPLE_MASTERPLAN_V3.md#L524) 5 艘红帆纸船入港轨迹优雅，停靠后互不穿模
- [x] [`T-CHK-103`](RIPPLE_MASTERPLAN_V3.md#L525) 回声邮亭明信片弹窗支持键鼠与手机单指确认，寄出款式永久存盘
- [x] [`T-CHK-104`](RIPPLE_MASTERPLAN_V3.md#L526) 终局后坐船返航五岛，全部已解机关、已开纸匣与空采集底座状态零回滚
- [ ] [`T-CHK-105`](RIPPLE_MASTERPLAN_V3.md#L527) 离线单文件在无网环境下连续实玩 2 小时无内存泄漏、无音频失真、无存档损坏

## T-OPS
- [ ] [`T-OPS-001`](RIPPLE_MASTERPLAN_V3.md#L531) 每日早晚两次由 A6 公布最新已签字进度，严格写明
- [ ] [`T-OPS-002`](RIPPLE_MASTERPLAN_V3.md#L532) 凡新提交造成旧 Tick 回归（如折墙重新挡钟、新特效引发卡顿），A6 立即回滚该提交并将对应 Tick 重置为 `[ ]`，直至修复复验通过
- [ ] [`T-OPS-003`](RIPPLE_MASTERPLAN_V3.md#L533) 凡交付给用户的试玩版或最终版 `.html`，必须由远端最新已验证 commit 自动打包并附带 `commit SHA` 及本版关闭的 Tick 清单

## T-UIA
- [ ] [`T-UIA-001`](RIPPLE_MASTERPLAN_V3.md#L640) 废除深青黑网游条，统一奶油暖纸色盘
- [x] [`T-UIA-002`](RIPPLE_MASTERPLAN_V3.md#L641) 圆润字体层级与徽章化数字
- [ ] [`T-UIA-003`](RIPPLE_MASTERPLAN_V3.md#L642) 全局弹簧动效曲线（禁止硬切）
- [x] [`T-UIA-004`](RIPPLE_MASTERPLAN_V3.md#L643) 全套 UI 触感音效补齐（`src/fx/audio.ts`）

## T-UIB
- [x] [`T-UIB-001`](RIPPLE_MASTERPLAN_V3.md#L644) 逐字打字机 + 动森式“巴拉巴拉”配音
- [x] [`T-UIB-002`](RIPPLE_MASTERPLAN_V3.md#L645) 经典动森双层云朵大对话框造型
- [x] [`T-UIB-003`](RIPPLE_MASTERPLAN_V3.md#L646) 多句自然对话脚本与状态树
- [ ] [`T-UIB-004`](RIPPLE_MASTERPLAN_V3.md#L647) 对话演出与防误关保护

## T-UIC
- [x] [`T-UIC-001`](RIPPLE_MASTERPLAN_V3.md#L648) 4–5 列圆角口袋大格栅（废除后台双栏长条）
- [x] [`T-UIC-002`](RIPPLE_MASTERPLAN_V3.md#L649) 选中格弹性浮起 + 底部/侧边手账详情卡
- [x] [`T-UIC-003`](RIPPLE_MASTERPLAN_V3.md#L650) 暖茶、装备、纸帽操作即时演出
- [x] [`T-UIC-004`](RIPPLE_MASTERPLAN_V3.md#L651) 动森风拾取提示与飞入行囊反馈

## T-UID
- [x] [`T-UID-001`](RIPPLE_MASTERPLAN_V3.md#L652) 顶部状态区精简化与纸艺立体化
- [x] [`T-UID-002`](RIPPLE_MASTERPLAN_V3.md#L653) 动森“集邮便签”式可开关任务卡
- [x] [`T-UID-003`](RIPPLE_MASTERPLAN_V3.md#L654) 独立登岛手账横幅
- [x] [`T-UID-004`](RIPPLE_MASTERPLAN_V3.md#L655) Boss 战顶部横幅与护甲盾徽

## T-UIE
- [x] [`T-UIE-001`](RIPPLE_MASTERPLAN_V3.md#L656) 清理旧 CSS 死代码
- [x] [`T-UIE-002`](RIPPLE_MASTERPLAN_V3.md#L657) 手机端王者荣耀式触控键位升级
- [x] [`T-UIE-003`](RIPPLE_MASTERPLAN_V3.md#L658) 桌面端底部快捷栏去“工具条味”
- [x] [`T-UIE-004`](RIPPLE_MASTERPLAN_V3.md#L659) 海图（`Chart.tsx`）、暂停菜单与回声邮亭明信片统一换皮

## T-UIF
- [x] [`T-UIF-001`](RIPPLE_MASTERPLAN_V3.md#L662) 游戏实装开屏与真续档
- [x] [`T-UIF-002`](RIPPLE_MASTERPLAN_V3.md#L663) 暖纸界面的可读性与无障碍反馈
- [x] [`T-UIF-003`](RIPPLE_MASTERPLAN_V3.md#L664) 手机手记、背包、对话和触控互不遮挡
- [ ] [`T-UIF-004`](RIPPLE_MASTERPLAN_V3.md#L665) UI 动效与声音不拖慢实战
- [x] [`T-UIF-005`](RIPPLE_MASTERPLAN_V3.md#L680) 跑步脚后扬起小团纸灰

## 终局门槛（前 296 项全部完成后启动）
- [ ] [`T-FIN-297`](RIPPLE_FINAL_297.md) 清除冗余防御代码、复用功能；自研有效代码量减少至少 50%，同等负载下目标双端平均战斗运行速度提升至少 50%，原功能与离线存档不回归。
