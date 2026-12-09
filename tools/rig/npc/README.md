# 涟漪群岛 · 五位友方 NPC

这是独立资产制作包。可编辑的 Blender 场景、烘焙图集和 Canvas 验收页，不改 M1 游戏逻辑；不把单张立绘旋转当成人物转身。正面、侧面、背面都来自各自骨骼转至相应角度的正交渲染，逐帧由场景动作求出。五位 NPC 未确认出现在用户参考 GIF 里，因此**没有源 GIF 逐帧对照，也不把原创动作声称为参考复刻**。

| 资产 | 辨别点 | 故事动作 | 主要骨组 |
|---|---|---|---|
| `dozy-frog` 发呆青蛙 | 大泳镜、薄荷色分片泳圈、长蹼 | 轻眨眼、张嘴打哈欠、闭眼点头、醒来 | 躯干连续权重、双臂与手、两段肢体和蹼脚、眼皮、下颌 |
| `shell-apprentice` 寄居蟹学徒 | 桃色螺旋高壳、紫带与浅色泳圈 | 倒挂挥爪、扭身翻正、稳身、泳圈入位 | 壳、躯干、眼皮、双钳可开合、六条两段腿 |
| `tone-deaf-bell` 音痴钟壳兽 | 烟紫色波浪边沿、铜小铃、双齿音叉 | 音叉举起、三只铃各相位摇动、音叉晃动与身体合拍失败、收势 | 头颌、四肢、双披风，三只铃独立 |
| `sugar-fox` 偷糖小狐狸 | 暖橙色三角耳、奶油尾梢、枫叶包、蜂糖罐 | 抱罐溜步、向前错步、抵住滑倒、复稳 | 躯干混合蒙皮、五节连续权重尾巴、耳朵、双手、脚和糖罐挂点 |
| `night-watch-crab` 摸鱼守夜蟹 | 矮宽深褐壳、蓝色海浪眼罩、灯笼 | 保持巡夜姿势、打哈欠、眼罩落下打盹、抬头 | 眼皮、眼罩、下颌、双披风、可以开合的圆钳、六条两段腿 |

- `assets/source/npc/*.blend`：含逐角色的骨架、顶点权重、动画插值、命名群组、光照及固定镜头。第 1–12 帧待机，第 25–44 帧剧情，第 50–57 帧为 8 个独立建模朝向。镜头不转。
- `assets/runtime/npc/*.webp` 加同名 JSON：手机 Canvas 可读取图集。JSON 的 `clips.facing/idle/story` 各有 8/12/20 个样本。朝向列是站定姿势，不是八套各自完整的剧情动作。循环保留了回到相同姿势的样本；需要压缩时可对相同样本再去重。
- `qa/rig/npc/npc-rig-demo.html`：双击即开；逐帧前后、循环、角度切换和挂点。不下载 `.blend` 或图集文件。 `npc-rig-contact.webp` 只含此次真实 Blender 渲染；`npc-asset-check.json` 记录裁切、像素/网格唯一及固定落地锚。
- 角色锚点：Blender 世界轴 +Z 向上，模型正脸 -Y，固定正交俯角 32.97° 。地面原点 `root.GROUND` 不随摆动。以 Canvas 方向约定判前后、根据角色方向索引真实渲染，不用负缩放镜像。UI 只绘 `atlas.drawImage(...sx,sy,sw,sh, actorX-px*scale,actorY-py*scale,sw*scale,sh*scale)`。前后遮挡由渲染得出，不由画家顺序模拟。攻击、地图与碰撞不在本资产包；狐狸是剧情滑步，不把它当作需要锁步的可玩 locomotion。

## 重建与只读验收

Blender 4.3.2、Python 3.x + Pillow，浏览器自动化依赖与主游戏相同。在仓库根目录逐条执行：

```sh
for id in dozy-frog shell-apprentice tone-deaf-bell sugar-fox night-watch-crab; do
  blender -b -t 2 --python-exit-code 1 --python tools/rig/npc/build_npc.py -- --id "$id" --root . --samples 33
  blender -b -t 1 "assets/source/npc/$id.blend" --python-exit-code 1 --python tools/rig/npc/verify_blend.py
done
python3 tools/rig/npc/pack_npc.py
node qa/rig/npc/test_demo.cjs
```

`build/npc/` 是中间帧，不纳入版本。NPC 包不含第三方贴图、不调用图像生成服务、没有外部脚本和下载。Blender 染色和纸纹使用程序噪声节点；不同 Blender/Pillow/Cycles 版本不承诺字节级相同。所有制作用 184×184 源采样，裁切后图集尺寸见角色 JSON。检测透明确实存在、同角色统一地面偏移、模型几何实际变化、所有方向实际渲染。
