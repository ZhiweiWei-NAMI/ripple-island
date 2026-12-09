# 阿壳 · 可编辑骨骼与图集

本目录是码头寄居蟹阿壳的独立资产与浏览器验收，**不是**已把新版 NPC 嵌入 M1。原片只能界定可见动作和遮挡，不能提供被遮住的模型表面、关节透视、精确足端和针线端点。对照里标出的离差不算通过。

- `assets/source/harbor/ake-hermit-mender.blend`：原创造型；39 根骨（30 根变形骨）、78 个有蒙皮权重的网格。可直接选 Pose 骨编辑壳、头、眼梗/眼睑、大钳/指、针和六条行足，工具和围裙没有烘死进脸或壳。节段以刚性权重保留“纸折”造型。
- 三个动作：`Dock stitch`（Blender 1–30, 原片 F00–29，每步 100 ms），`eight actual yaw holds`（40–47，真三维八方向），`glance and idle breathing`（60–79，原创探头和呼吸）。
- 同一机位，世界坐标 +Z 向上、-Y 向前/南。无水平镜像替代转向。根点是地面世界原点，朝向和动作不可用透明边界底部代替定位。图库保存 `rect`、`pivot`、双钳/脚/眼/壳/针锚和每帧时间，倒播、暂停或分方向都不改脚底根点。
- 参考 F00–29 使用可见外钳尖/近钳中心引导真实 IK，以一个统一换算做每帧屏幕目标，从 Blender 原模型渲染。约 ±2–4 原片像素的手工读点不是精确真值。方向角及隐藏深度是制作参数，不说成从 GIF 唯一恢复的 3D。
- `assets/runtime/harbor` 三张透明 WebP（缝补、朝向、待机）；不用将所有 58 帧在所有场景一并载入。半透明纸边、抗锯齿、针线和蒙皮影由渲染后烘焙，不靠平移、镜像或场景特效冒充动作。
- `qa/rig/harbor/ake-offline-demo.html` 可断网双击。支持手机触控、暂停、选帧、原时序/待机播放、八向按键及根/双钳/针锚点。
- 私用完整比较从用户原片按同一索引生成。公开仓库不包含原片像素；`private_compare.py` 仅在明确提供原片路径时重生成对照。

## 重建和验收

```sh
blender -b -t 5 --python-exit-code 1 --python tools/rig/harbor/build_ake.py -- --root . --samples 38
python3 tools/rig/harbor/pack_ake.py --root .
blender -b assets/source/harbor/ake-hermit-mender.blend -t 2 --python-exit-code 1 --python tools/rig/harbor/verify_ake.py -- --out qa/rig/harbor/blend-check.json
python3 tools/rig/harbor/verify_ake_atlas.py --root .
node tools/rig/harbor/verify_ake_demo.cjs .
```

使用 Blender 4.3.2、支持 WebP 的 Pillow，以及游戏仓库的 Playwright 开发依赖。预览图集本身无联网依赖；浏览器通过证明不代表手机真机性能。
