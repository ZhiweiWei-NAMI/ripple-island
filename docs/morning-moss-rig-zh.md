# 晨苔岛生物骨骼：苔跳王、苔跳怪和滚苔球

| 角色 | Blender 动作 | 运行时素材 | 重点 |
| --- | --- | --- | --- |
| 苔跳王·大团子 | 3 秒砸地、独立攻击、受击、八向站姿 | 30 + 10 + 10 + 8 帧 | 冠、片状苔叶、金腹；两段臂几何混合蒙皮，脚掌与左拳落点有 IK |
| 苔跳怪 | 苔跳、独立攻击、受击、八向站姿 | 10 + 10 + 10 + 8 帧 | 低伏压缩、叶茎甩动、腾空收脚与落地回弹 |
| 滚苔球 | 收脚翻滚、独立攻击、受击、八向站姿 | 10 + 10 + 10 + 8 帧 | 叶片铠甲转过背面，非将同一张正面贴图平移 |

**三种是可编辑的 .blend，不是静态立绘。** 所有可见网格有骨骼权重，每个动作都可在 Blender 的 Action Editor 调整。选中 Armature 后切到 Pose Mode 即可看或改骨骼。脚底原点、攻击挂点、弱点及逐帧画格记录在图集 JSON。动作与撞击取样是每 100 ms 一帧，不代表游戏渲染帧率。

## 苔跳王：逐帧如何对应参考

参考战斗 GIF 的敌方是长臂石冠魔像；V2.1 场景中的苔跳王却是圆体团子。这里保留团子造型，将参考里两臂、双足、身体重心与头冠方向的变化落实到真实骨骼上。以下是动作映射，而非像素相同的宣称。

- **F00–03，预备。** 逐帧压低重心和屈足，冠叶相对躯干有滞后。
- **F04–08，离地和到顶。** 身体升、双腿屈曲，两个臂向后逐渐摆开。F07 是本版最高点。地面锚点继续记录轨迹，不跟随升高。
- **F09–10，出拳前。** 左侧拳举高、另侧伸出保持平衡；朝向与俯仰开始转到落点。
- **F11–20，触地与低伏。** F11 建立触地、F12–16 保持接地拳，另一条臂向外伸；冠面俯向脚底、前沿腹剪影被遮挡。接触保持后回弹起身。
- **F21–25，恢复。** 肩、冠、腹和双拳分开逐帧回正，左拳退回待机位置。
- **F26–29，反击。** 先向后偏，再短暂稳定，第二次后仰。原片这里的白闪和刀光会遮住关节；本版不把遮挡后推测称为测得，记录为 `occludedInSource`、`hitFlashCue`，便于游戏 VFX 层决定何时叠加。

源参考给出可见遮挡和节奏，给不出真实关节位置。本版没有借用源画面像素；原图仅用于不公开的逐帧对照。小怪未在原 GIF 中独立登场，因此使用各自的原创动作，不伪造逐帧来源。

## 从资产到画面

- `assets/source/morning-moss/`：三套模型、骨骼、动作和固定正交机位。
- `assets/runtime/morning-moss/`：透明 WebP 图集和定位元数据。真实八向，无镜像替代。
- `qa/rig/moss/morning-moss-motion-review.html`：把这三个角色的图集和索引内嵌到单文件 HTML 的预览。可定格、逐帧、选择 8 方向、显示定位挂点。不是已经替换正式游戏战斗画面的证明。
- `qa/rig/moss/*jpg`：只由本项目实际烘焙生成的动作接触表。
- `tools/rig/moss/`：模型、动画、图集、预览和验证脚本。

JSON 格式沿用 `ripple.actor-atlas.v1`。每帧 `atlas` 指图集字典索引，`rect=[x,y,w,h]`，`pivot=[x,y]` 与 `anchors` 均相对裁剪区域左上角。世界 +Z 向上，-Y 为角色正面，+90° 转到画面右，正交俯视角 32.96629°。用世界地面排序与碰撞，不以 alpha 底边排序。预览中 `rootMotion[0:2]` 是在原片 640×360 屏幕坐标估计的相对路段，游戏实际位移/攻击逻辑应使用自己的世界坐标。 `rootMotion[2]` 的跳跃高度已经烘焙，不要再用它上移一次。碰撞与足底影子不随贴图裁剪变化。

## 重建

以下三条分别重建 Blender 文件和透明 PNG 中间件；后续只有压缩图集与索引是运行时必需。Blender 4.3.2，Cycles CPU，推荐分角色跑，避免同时占满 CPU。套件不下载外部模型/纹理。

    blender -b -t 4 -P tools/rig/moss/build_moss_rigs.py -- --root . --creature moss-king --size 208 --samples 52
    blender -b -t 4 -P tools/rig/moss/build_moss_rigs.py -- --root . --creature moss-hopper --size 168 --samples 36
    blender -b -t 4 -P tools/rig/moss/build_moss_rigs.py -- --root . --creature moss-roller --size 168 --samples 36
    for c in moss-king moss-hopper moss-roller; do
      python3 tools/rig/moss/pack_moss_atlas.py --root . --creature "$c"
      blender -b "assets/source/morning-moss/$c.blend" -P tools/rig/moss/qa_blender_moss.py
    done
    python3 tools/rig/moss/build_moss_preview.py --root .
    node tools/rig/moss/qa_moss_preview.cjs qa/rig/moss/morning-moss-motion-review.html

图集工具依赖 Pillow；接触表字体用 DejaVu Sans。浏览器校验使用仓库现有 Playwright 与 Chromium 支持。设备兼容和实机战斗集成需要另轮验证。

另外，`qa/rig/moss/moss-king-30-motion.gif` 是原创新烘焙的 30 帧 GIF，可脱离浏览器直接观看，不包含参考 GIF 的画面。`docs/moss-king-frame-review-zh.md` 列出所有 30 帧审阅结论与未达到的可见项。
