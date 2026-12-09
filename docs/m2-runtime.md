# M2 共享世界研制分支

目标是把原来用按钮切的四房，改成可走通的同一张地图。还有砍怪、采集、开箱、首领战与离线存档；五岛海图仍只读。此分支不把主角造型、原 GIF 复刻或整套五岛发行标记为完成。

## 重建

从包含 M1 已验收单文件的仓库根运行。构建器只读校验 M1 SHA-256 `f8d12a7a…`，任何非锁定底版都拒绝，构建不写 M1。

```sh
python3 tools/world/build_m2.py --base dist/ripple-island-m1.html
python3 tools/world/build_m2.py \
  --base dist/ripple-island-m1.html \
  --scene src/scene/morning-moss-art.js --front src/ui/m2-front.js \
  --output dist/ripple-island-m2-integrated-candidate.html
```

无外部资源和服务器。第 1 个产物是地图与 M1 兼容测试版，使用原 M1 角色 + 几何地表；第 2 个加载同一碰撞世界和团队的美术／前端层。没有在发行版换入主角 WIP。文件小于 250 KB，实际大小随两模块变动。

## 入口与刻意保留的边界

- 原 M1 Canvas 输入、键位、蓄力、攻击防御与暂停流程保留；区域由玩家走到的坐标判定，没有通行交互／程序传送。唯一例外是主动读档、战败、重开，经过安全锚点。
- 受伤、冲撞、落地与过去的事件，都必须有本轮 Boss 身份加同一个序号，且玩家仍在战区。跨线当步先更新游玩区域、失效 Boss 并删除其粒子/圈/文字/余震，再进入下一段怪物逻辑。绘制另独立裁切预警、身体、残痕与当次战斗效果。M1 苔跳王技能的是起跳、连续落地和地面冲击，不新增远程弹体并把它声称为已完成的公网功能。
- 单次未完成 Boss 可以撤退重新挑战；在相同世界走回去不补茶、不重复奖励。普通路径与怪敌状态无关。密室按水帘后实际走位进入，只有宝箱本身要按互动。
- 旧 JSON 的资源与已解锁项保留。旧 V1 本地存储键只读，在浏览器允许互相访问的 origin，可直接迁移。如果 `file:` 文件的浏览器隔离存储，使用 M1 原有的 JSON 导出、再在 M2 导入。
- 文档 [地图与碰撞契约](m2-world-contract.md) 包含具体绳门、足半径、退场缓冲和入口位置；原地图数字和层次由一份 JSON 掌握。场景接口用 `createMorningMossArt(map)` 及四绘制层，前端接口用 `createM2Front(layout,dom)`。传给 scene 的 `view.x/y/w/h` 为地面投影后的世界单位。

## 可重现验收

```sh
python3 tools/world/check_layout.py --write
python3 tools/world/render_blueprint.py
node tools/world/verify_kernel.cjs
# 额外一次浏览器安装仅验证时需要；游戏本身不用
node tools/world/verify_gameplay.cjs dist/ripple-island-m2-integrated-candidate.html qa/world/integrated-runtime-audit.json
```

`verify_gameplay.cjs` 使用 Playwright Chromium 离线手机横屏模拟，实际接收低层触控输入，不用直接修改坐标、不快进模拟，不用关卡选择。只读 instrumentation 记录每个 60 Hz 真实模拟步和遭遇事件，报告含原单文件 SHA。可用 `VERIFY_CASE=loop|boss|save|cove` 重跑子集；撤离默认用同一触点从走入→回中→反向，备用 `BOSS_INPUT=keyboard` 则只替换撤离输入为真实按键。几何、游戏逻辑、冷开/合成、实体手机性能分别验收。
