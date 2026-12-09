"""Write an unambiguous V3 full sixty-frame review; preserve earlier review files."""
from pathlib import Path
import argparse,json,re,statistics
P=argparse.ArgumentParser(description=__doc__);P.add_argument('--root',type=Path,default=Path.cwd());a=P.parse_args()
r=a.root; qa=r/'qa/rig';doc=r/'docs'
x=json.loads((qa/'fit-registration-audit.json').read_text())
t=json.loads((qa/'hero-fit-v3-assessment.json').read_text())
# Previously observed qualitative residual categories; current measured columns
# below are always V3 and new/changed observations replace the prior row.
old=(doc/'hero-fit-verdict.md').read_text()
annotations=[l.split('|')[-2].strip() for l in old.splitlines() if re.match(r'^\| F\d\d \|',l)]
assert len(annotations)==60
turn=dict(zip(range(30),annotations[:30]));arena=dict(zip(range(30),annotations[30:]))
turn.update({
 6:'真实披风折边更深，左边界仍约差 4.7 px',
 7:'主要侧向和远腕正确；帽缘与坡面遮挡仍偏',
 8:'近侧低位折边变宽，保留区误差由 2.73 增至 4.76 px；帽同排未合',
 10:'近肩边缘更接近，但相邻帧布料折法与原片不同',
 12:'右露面、左披风展开；保留切线仍差约 9.9 px',
 13:'动态轮廓随转身，后段伸展仍不充足',
 14:'较正向露面和远腕均成立，头中心与近披风外缘不重合',
 15:'左边缘更接近，袖／披风接缝可见不同',
 16:'靠近原头向，帽沿右侧保留切线误差反增为 12.1 px',
 17:'转回侧向成立；近斗篷切线改善，帽顶折线和近肩未合'
})
arena.update({
 13:'向右转回直立过程仍偏，后腿被残影遮',
 14:'斜背、帽顶距约−0.3 px；刀手与布料宽度仍不同',
 15:'背朝帽顶距约−0.1 px；肩和双脚并未对应',
 16:'背朝且真实双支撑，帽顶略高；腿、刀及真人比例仍不同',
 17:'面向背左，帽顶略高，脚距和刀不重合',
 20:'向左低身伸展；一条腿部分遮挡，不能用落点估计当源真值',
 21:'未拟合的后脚尖距离减至约 3.7 px，前腿仍非原片几何',
 22:'近脚拟合，后脚仍差约 5.9 px；两脚横距 53.0 vs 约58 px，帽心反增',
 23:'左冲拉长步伐，朝向接近；被残影遮住的后脚不可判',
 26:'三维刀片确实开扫；大片闪光遮挡双臂与源刃',
 27:'源中可参考的暗色左膝保留点差约 28 px；不能补全刀轨',
 28:'右前臂下落，靠近源裸露斜线，实际刀刃仍不可判断',
 29:'挥刀相位真实但和源未验同；右膝保留点差约 13.9 px'
})
def num(x):return '—' if x is None else f'{x:.2f}'
out=[
 '# 主角逐帧拟合 V3 · 同尺审计',
 '',
 '**仍不通过严格视觉复刻。** 这批是真实网格、骨骼和动作的改进，60 份原片对照均重新烘出。即使某个位置或方向子项接近，也不据此说任何整帧通过。',
 '',
 '## 保留旧证据和标尺',
 '',
 '- 此轮沿用第二轮位移和比例文件，逐字节相同。镜头固定 32.97°，路线不动；码头 0.67782878、斗场 0.59173330 原片像素/烘焙像素。没有每帧缩放、旋转或移整帧。',
 '- 单片位姿基点继续沿源地面路径放置。服装外缘误差和动作位移分别记录。中间每半秒或只导几帧都不能替代完整 60 个样点。',
 '- 原有第二轮逐帧材料见 hero-fit-verdict.md，第一轮见 hero-frame-audit.md；原件未改。公开源与图集里没有参考帧像素，含原片的并排页只私下分发。',
 '',
 '## 数字变化（拟合线索，不当验证）',
 '',
 '| 目标 | V2 | V3 | 解释 |',
 '|---|---:|---:|---|',
 '| 斗场 F14–17 帽顶高度（px，有符号；正=偏低） | '+ '/'.join(num(w['v2TopSignedPlatePx']) for w in t['fitCuesNotValidation']['uncoilArenaF14to17']) +' | '+ '/'.join(num(w['v3TopSignedPlatePx']) for w in t['fitCuesNotValidation']['uncoilArenaF14to17']) +' | 用真正抬髋、展开脊柱和颈部改善；不是移动屏幕坐标 |',
 '| F22 横向脚距（源约58 px） | '+num(t['fitCuesNotValidation']['arenaF22VisibleStride']['v2']['xStridePx'])+' | '+num(t['fitCuesNotValidation']['arenaF22VisibleStride']['v3']['xStridePx'])+' | 腿部长度在斗场内全段恒定，两个接触部位经两段骨骼约束；后脚仍有残差，帽心也未合 |',
 '| F28 露出的前臂相对软标记（px） | '+num(t['fitCuesNotValidation']['arenaF28ForearmVisible']['v2']['nearProjectedForearmDistPx'])+' | '+num(t['fitCuesNotValidation']['arenaF28ForearmVisible']['v3']['nearProjectedForearmDistPx'])+' | 实体前臂位置改善；原刀仍被遮，验不出刀刃的精确轨迹 |',
 '',
 'F14–17 每帧抬髋对屏幕帽顶修正约 4.1–4.5 px，上身和帽体高度约 2.6–3.1 px，深度投影部分约 0.4–0.5 px；世界原点不变。可查看 hero-fit-v3-assessment.json 分解和同尺结果。',
 '',
 '## 预留观察点（不喂给姿态拟合）',
 '',
 '这些是第三轮制作前锁定、没有传入几何调参的标记位置；不是独立新片。同一批原影像仍作整体参照，没有跨影片、尺度或角色的泛化结论。估计点本身约 ±3–6 px 模糊，几个像素的差额不能认作统计显著。',
 '',
 '| 片段 | 标记点 | V2 中位绝对误差 | V3 中位绝对误差 | 退步 |',
 '|---|---:|---:|---:|---|'
]
for k,txt in [('turn','码头'),('arena','斗场')]:
 ar=t['heldOutStats'][k];w=t['heldOutByClip'][k]
 bad=', '.join(f"F{q['frame']:02d} {q['landmark']}" for q in w if q['v3MinusV2AbsErrorPx'] is not None and q['v3MinusV2AbsErrorPx']>0)
 out.append(f"| {txt} | {ar['v3']['available']} | {num(ar['v2']['medianAbsoluteErrorPx'])} px | {num(ar['v3']['medianAbsoluteErrorPx'])} px | {bad} |")
out+=['','码头换了真实开口较窄的帽沿、加厚翻边、近肩实体纸领和披风褶皱厚度；改了布料骨骼键，修了加厚折角复选导致的尖刺。未以换颜色代替模型，也不得把平均下降掩盖局部退步。斗场 F27 的左膝保留观察仍约 28 px，F29 右膝仍近 14 px。','']
for k,descr in [('turn','码头'),('arena','斗场')]:
 out+=['## '+descr+' 30 帧，每一帧仍有差距','','| 帧 | 姿势：帽中心 / 双脚 / 远腕估计差 [px] | 造型：帽切面宽差 [px] | 实看仍不足 |','|---|---:|---:|---|']
 text=turn if k=='turn' else arena
 for rr in x['clips'][k]['frames']:
  i=rr['frame'];p=rr['poseResidual'];h=rr['shapeResidual']
  out.append('| F%02d | %s / %s / %s | %s | %s |'%(i,num(p['hoodCenterDistancePx']),num(p['bothVisibleSolesMeanDistancePx']),
    num(p['farWristDistancePx']),num(h['hoodVisibleWidthDeltaPx']),text[i]))
 out.append('')
out += [
 '## 可检查的交付',
 '',
 '- 可编辑 Blender、固定正交机位、30+30 独立姿态和八向图集。独立 Canvas 离线页可按帧调整，不是 M1 里的已替换角色。',
 '- 逐帧源现象与不可判点见 fit-registration-audit.json。13 个保留标记单列于 hero-fit-v3-assessment.json。',
 '- 重建用此前命令，把渲染采样设为 33。第三轮测量先用 dump_hero_pose_world.py 读 V2 与 V3 的 Blender 骨骼，再用 check_hero_v3.py 在锁定比例下重算。脚本并不需要访问原始源帧像素以重跑 13 个保留标记对照。',
 ''
]
(doc/'hero-fit-v3-verdict.md').write_text('\n'.join(out),encoding='utf8')
