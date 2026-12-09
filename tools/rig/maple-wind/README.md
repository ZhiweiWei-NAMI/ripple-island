# 赤枫与风灯七个可编辑角色

依据《涟漪群岛》V2.1 的造型板重新建模。现成角色 GIF 未出现此组角色，故本组不做原 GIF 像素／原帧复刻声明。查看 `qa/rig/maple-wind/maple-wind-preview.html` 的独立离线验收页：可切角色、姿势方向与动作，暂停、按 100 ms 步进、打开地面锚点；不是游戏集成。

| 资源 ID | 角色 | 独立机械与剪影 |
|---|---|---|
| red-fox | 枫叶双灵 · 红狐 | 较大的四足身形，尖角枫叶尾和颈鬃；蓄势后前爪往外扫，低伏破防 |
| gold-fox | 枫叶双灵 · 金狐 | 较小的独立网格/骨架，弧形圆尾尖和金黄短颊；收弧蓄势后向侧扑，低伏破防 |
| leaf-tanuki | 旋叶狸 | 宽脸、眼罩、分色盘尾、四足，出招旋身 |
| lantern-spirit | 灯笼灵 | 折面红灯罩、脚靴、提手、纸带和暖色火瓣；前倾吐焰（这里只制作动作，不带判定或粒子） |
| paper-kite | 顺风纸鸢 | 双色有厚度折纸、真实加权翼缘、可独立摆动的两条低垂纸带；贴地低悬，渲染独立实色深投影，不写入穿越权限 |
| wind-guard | 巡风卫 | 带兜甲、青巾与青色厚盾，盾跟手转动，带接地双足 |
| sea-lantern | 巡海灯灵 | 宽石脚地面支撑；纸塔、门罩、两层四灯摆臂、旗；破防掀胸盖亮晶核 |

## 重建

从项目根目录执行（已测试 Blender 4.3.2 CPU；Python 3 + Pillow 带 WEBP）：

```sh
for id in red-fox gold-fox leaf-tanuki lantern-spirit paper-kite wind-guard sea-lantern; do
  blender -b -t 2 --python-exit-code 1 --python tools/rig/maple-wind/build.py -- --character "$id"
done
python3 tools/rig/maple-wind/pack.py
```

- `assets/source/maple-wind/*.blend` 是原始几何、权重、真实骨骼、灯光与可编辑 Actions。默认打开固定正交机位的待机时间轴。使用 Pose Mode 或 Action Editor 切换动作。各资产不引用外部纹理或 Blender 插件。
- `build/maple-wind/` 是本地重建工作目录，不纳入发布。每次构建产生透明 PNG 连帧及骨骼锚点。
- `assets/runtime/maple-wind/*.json` 记录每一 atlas 裁切格、局部地面 pivot、方向、毫秒、其他动画挂点、世界三维坐标及 WebP SHA-256。发布的是 8 个真实基础方位；每个动作的连续帧先烘焙到了显示性最好的一个方位。无需改设计可传 `--eight-way-actions` 输出八个方位的每个动作；未扩充前不要用未提供的动作方向来降低手感或假装镜像。
- 一格一帧，按 `[x,y,w,h]` 从 WebP 读取；按 `pivot` 像素对齐地面，按 `ppu` 决定统一真实大小。角色 0=S；旋转绕 Blender +Z，45°=SE、90°=E。各模型面向 Blender -Y。倾角 32.97°。所有图集有透明通道、无背景、无 FX，颜色不会改数据层。地面锚点一直是世界坐标 `(0,0,0)`。
- 正常待机、移动标记可循环；独立出招状态按 100 ms 单次播放再由游戏状态机切换。Action Editor 的循环闭合多一同姿态键，不编码进帧表，避免循环重复帧。
- 玩家攻击判定、速度、可走地形由当前游戏逻辑决定。纸鸢的运动不设飞行能力；相同地面 pivot 可供矮悬浮角色排序。灯塔有走路动作但非飞行体。
- 局部尺度、地面顺序、足和攻击挂点是技术约定，不是七个敌人已接入 M1 的声明。
