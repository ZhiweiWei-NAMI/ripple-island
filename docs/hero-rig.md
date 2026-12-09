# 潮汐信使 / 主角骨骼与动作样本

## 使用

- **浏览**：双击 `qa/rig/hero-rig-demo.html`，不必启动服务器或联网。可切码头转身与斗场，单步、拖帧、循环、点 8 方向、开脚底与挂点。这里只验收主角，不是 M1 通关游戏。
- **编辑**：Blender 4.3 打开 `assets/source/hero/tide-courier.blend`。选择 `Courier / edit or pose me`，用 Pose Mode 或 Dope Sheet → Action Editor。默认保存于码头 F14；动作表：`Dock turn` 1–30、`Eight facing holds` 40–47、`Arena dodge return slash` 60–89。看斗场时退出码头预览范围或设 60–89；剑的三件部件在 Optional equipment 中，可勾显示及渲染。切蓝披风可给外/内层分配 `Arena cape` 材料。构建脚本会自动切换。
- **挂件**：帽顶 `mount.hat`、背伞 `mount.umbrella`、左右武器 `mount.hand.L/R` 已有硬绑定示例。码头烘焙默认不戴帽、不背伞、不带剑。脚底 `anchor.sole.L/R` 用于校验；`root.GROUND` 用于定位。披风有真实蒙皮，两个前襟骨独立遮挡手臂，不用左右镜像或浮贴图。

## 复现

从仓库根开始。Blender 4.3.2，Python 3 和 Pillow 10.1+，Pillow 需有 WebP。

```sh
blender -b -t 4 --python-exit-code 1 --python tools/rig/build_hero.py -- --root . --size 208 --samples 33
python3 tools/rig/pack_hero.py --root .
blender -b assets/source/hero/tide-courier.blend --python-exit-code 1 --python tools/rig/verify_blend.py
python3 tools/rig/verify_atlas.py --root .
```

`--source-only` 只写可编辑源；`--preview` 只写几张 PNG（不覆盖源）。全量临时帧放在 `build/hero-frames/`，不进游戏。不同编码器或渲染器可能产生轻微 RGB 差异；验收记录只对应本轮 WebP 指纹。浏览器回归可运行 `tools/rig/verify_preview.cjs`（Playwright + Chromium，仅验收时需要）。

## 验收边界

| 资产 | 已做 | 仍与源片不同 |
|---|---|---|
| 码头 | 30 个时间点；F07/F14/F23 具有真实朝向、脸和衣襟开口与手臂露出变化；右支撑脚固定，左鞋微回转，不额外迈步 | 脸/帽形、披风宽度、光向、手袖与脚比例均有差异；背景与 NPC 不在主角图集内 |
| 八向 | 每 45° 独立烘焙，真实背面、眼睛自遮挡、偏侧纸尖 | 是方向保持图，不是 8 方向全动作库 |
| 斗场 | 30 个时间点，架势、侧闪、回身、反冲与回旋斩；剑绑定手部；地面位移另记 | 原帧有重影、右侧裁切和特效遮挡。脚点和藏起部分只能估计；不把 Boss 或特效烘入主角 |

参考 GIF 仅作内部参照，不公开，不进入运行时。渲染可以逐帧对照，不承诺像素完全一致。独立演练未整合进晨苔岛 M1。网页验证是 Chromium 桌面与手机触控模拟，不代表实体手机兼容性或性能。核心接口见 [角色资产契约](actor-rig-contract.md)。

第二轮：实际骨骼与网格经过同尺校正，逐帧差距、缩放锁定、不可判说明见 [第二轮复核](hero-fit-verdict.md)。原有 30 帧码头、八向、30 帧斗场的索引不变。仍未通过严格逐帧一致性门槛。

第三轮的同尺修订、拆分拟合点和预留点、60 帧逐行差距见 [第三轮复核](hero-fit-v3-verdict.md)。严格视觉仍未通过。

第四轮定向校正见 [第四轮复核](hero-fit-v4-verdict.md)；第一到三轮证据未覆盖，整体严门槛仍 HOLD。
