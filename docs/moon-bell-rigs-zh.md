# 月贝、紫钟的六个可编辑角色骨骼

**这里交付的是角色源文件、实际烘焙图集和离线动作台，不是这两个岛的可玩关卡。** 固定斜俯视正交拍摄；角色立体转向时，脸、甲壳、钳爪和翅膜的可见面来自几何遮挡，不用左右镜像补方向。

| 文件 ID | 角色 | 分辨剪影和动作 |
| --- | --- | --- |
| `clam` | 吐泡贝 | 蜜金放射折贝，真实上下铰链，软体探出、瞄准和喷吐后坐；泡弹挂点 `mount.bubble` 交给战斗逻辑。 |
| `shear` | 横行剪蟹 | 珊瑚扇状突枝、大小不等的左右尖螯；三组脚对完成侧行，钳掌与活动指独立。 |
| `crabking` | 潮壳王·拍浪蟹 | 暖白厚壳、风化木角与海草，重螯挥拍，外壳后抬并露琥珀色弱点；有独立倒地尾段。 |
| `bellbeast` | 钟壳兽 | 烟紫折面石罩、金顶标记，四脚沉重走步，受击时头缩回罩内。 |
| `bat` | 回音蝠 | 低悬纸膜、上扬梅紫粉耳；每侧三骨加权蒙皮，翼根、翼肘、翼尖变形；阴影跟地面原点，贴地可击，不授予跨水能力。 |
| `greatbell` | 紫钟守卫·大音钟 | 木质挂架、钟摆、压印重复弧带和金色折裂；罩口倾抬露弱点，悬签跟随，双足不共一个刚体。 |

## 文件、姿态和方向

- `assets/source/moon-bell/*.blend`：每只一份原生骨骼、独立动作、网格、材质和正交烘焙舞台。打开 `01 • Skeleton` 骨架，切图表／动作编辑器选择以对应片段名结尾的 Action。`root.GROUND` 库存锚点不随关节运动；`anchor.*`、`mount.*` 可接阴影、投射物及碰撞提示。
- `assets/runtime/moon-bell/*.webp` ＋ `*.json`：透明图集、绝对裁剪框 `rect`、局部地面原点 `footPivot`、关节挂点 `anchors`、原生参考帧号与方向。不同裁剪框不改变游戏里演员的地面位置：`drawImage(image, ...rect, x-footPivot[0]*scale, y-footPivot[1]*scale, rect[2]*scale, rect[3]*scale)`。单位为图像像素；尺寸需按分辨率／源正交范围配置，不得将各只像素高度直接当成同一世界高度。
- `qa/rig/moon-bell/preview.html`：双击即开，完全离线；切角色、角度、动作，逐帧与锚点开关。八方向的待机首帧均可选择，**发布包的正面动作按 10 Hz 连续取样，斜前方 SE 提供作者关键帧；其他六向仅烘焙待机首帧**。如运行时需要任意八向主动战斗，用 `--render full` 扩展到全向动作，不得用镜像替代。有两位 Boss 各八个片段，其余四只各六个。
- `qa/rig/moon-bell/*-contact.jpg`：原创网格的选帧，不包括用户的 GIF 或概念原件。
- 码头与晨苔战斗参考没有这些角色，**没有可校对的原片逐帧数据**。本组登记为基于已批准设定的原创骨骼/动作，不能证明逐帧复刻要求在这些角色上有对应源。

## 重建与复审

依赖：Blender 4.3（这里执行于 4.3.2）、Python 3 与 Pillow。Blender 只用于离线制作，运行时不需要 Blender、WebGL、外链或任何服务。

```sh
# 主目录运行。大音钟和蟹王使用更高的 180 px 栅格。
for k in clam shear crabking bellbeast bat greatbell; do
  px=144
  samples=12
  test "$k" != bat || samples=15
  case "$k" in crabking|greatbell) px=180;; esac
  blender -b -t 2 --python-exit-code 1 -P tools/rig/moon-bell/build_rigs.py -- --animal "$k" --render normal --size "$px" --samples "$samples"
done
python3 tools/rig/moon-bell/pack_atlases.py
blender -b -t 2 --python-exit-code 1 -P tools/rig/moon-bell/verify_rigs.py
python3 tools/rig/moon-bell/verify_atlases.py
python3 tools/rig/moon-bell/motion_reel.py
node tools/rig/moon-bell/verify_preview.cjs
```

`verify_rigs.py` 不调用生成器，逐个重新打开打包源文件，检查所有可见网格实际权重、动作有效骨数、无外部贴图、接地采样与根锚。接地检查针对烘焙整数帧的最低可见网格与地面的距离；不等价于全步态脚底零滑移、物理碰撞或集成战斗验收。回音蝠按低悬区间验收，不把它贴到地面。预览测试在实际 Chromium 断网页面逐帧操作，复核不同姿势图像、帧数、可选方向且无联网请求。
