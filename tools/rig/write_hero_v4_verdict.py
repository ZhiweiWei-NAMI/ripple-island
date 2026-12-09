"""Write full V4 60-frame report with source confidence and disjoint score sets."""
import argparse,re,json
from pathlib import Path
P=argparse.ArgumentParser(description=__doc__);P.add_argument('--root',type=Path,default=Path.cwd());a=P.parse_args()
r=a.root;qa=r/'qa/rig';doc=r/'docs'
t=json.loads((qa/'hero-fit-v4-assessment.json').read_text())
g=json.loads((qa/'fit-registration-audit.json').read_text())['clips']
old=(doc/'hero-fit-v3-verdict.md').read_text()
notes=[l.split('|')[-2].strip() for l in old.splitlines() if re.match(r'^\| F\d\d \|',l)]
assert len(notes)==60
turn=dict(zip(range(30),notes[:30]));arena=dict(zip(range(30),notes[30:]))
by=[x for x in t['fitCuesNotValidation']]
num=lambda x:'—' if x is None else f'{x:.2f}'
turn.update({
 12:f"风摆随真实布料权重加大，F12 近沿拟合点差 {num(by[0]['v4ErrorPx'])} px，整条边还不相同",
 13:'近披风伸展增大，肩领、布尾重力和源片剪纸仍不等价',
 14:'真实帽折/眼周遮挡更深，远侧臂体可以读到；纸张曲率和近肩宽度存在视差',
 15:'帽沿和衣摆在实际网格内折起，发线、帽尖与肩领位置仍不同',
 16:f"远侧帽沿作为网格折回，拟合边界仍有 {num(by[1]['v4ErrorPx'])} px 残差；不判整帧复刻",
 17:'折线和风摆逐步复位，披风边界和帽沿仍可区分'
})
arena.update({
 22:'两脚和两膝在定标画面上与 V3 数值一致，F22 原有投影步幅不回退；原片主体和腿形仍有差异',
 26:'进入回斩时只是小幅分配身体重量，没有根据闪白猜刀刃',
 27:f"左膝更向外弯，低置信可见标记误差 {num(by[2]['v4ErrorPx'])} px；闪光掩蔽姿态不可宣称精确",
 28:'过渡帧保留站桩高度/持刃角，肩、手、披风与闪光遮挡关系仍非同一画面',
 29:f"真实后腿撑开与右肩跟随，右膝拟合点仍差 {num(by[3]['v4ErrorPx'])} px；暗处刀位置不判"
})
hold=t['heldOutAorBStats']
s=[
 '# 主角第四轮定向修正 · 严格视觉未通过',
 '',
 '**整体 HOLD。** 只动此前误差大的四处和必要的邻帧过渡。两段所有原时间点重新采样，仍然不能把参考差异或遮挡帧当成通过。第一、二、三轮证据保留；未修改 M1。',
 '',
 '## 只做几何/真实骨骼修改',
 '',
 '- 斗场在 F26–29 调髋部偏移、两条腿的三维弯曲平面和肩根。剑仍是真实手骨绑定的上一轮刀相位，不根据闪白拟合所谓刀刃。',
 '- F22 双腿的脚与膝投影与 V3 一致，斗场全部 30 帧、每只脚实际高度的最大变化为 '+num(t['maxSoleHeightDeltaWorld'])+' Blender 世界单位。不是移动图像，也没有每帧调缩放。',
 '- 码头 F12 一带以披风各层骨与真实顶点权重发力，F16 通过帽沿网格形变收折实物厚边，原配色不动。肩部和远腕仍保留独立动作。',
 '- 固定 640×360 原片标尺及镜头；码头 0.67782878，斗场 0.59173330 原片像素/烘焙像素，路线、灯光和机位不改。',
 '',
 '## 拟合目标（不是独立验证）',
 '',
 '| 线索 | 置信度 | V3 偏差 [px] | V4 偏差 [px] |',
 '|---|---|---:|---:|'
]
for label,o in zip(('码头 F12 披风切线','码头 F16 帽沿边界','斗场 F27 左膝粗估','斗场 F29 右膝粗估'),by):
 s.append(f"| {label} | {o['confidence']} | {num(o['v3ErrorPx'])} | {num(o['v4ErrorPx'])} |")
s += [
 '',
 '## 盲的数字保留点与回退',
 '',
 f'几何与动画冻结后才计算同原片的预置量尺。A/B 有效 {hold["count"]} 项，V3/V4 中位误差 {num(hold["v3MedianErrPx"])} / {num(hold["v4MedianErrPx"])} px，改善 {hold["improved"]} 项、变差 {hold["worsened"]} 项。无有效标记和置信 C 的标记不把结果拉进平均；实际曝光影片仍是同一批，不算外部独立验证。',
 '',
 '| 范围 | 点 | 原片置信度 | V3 diff | V4 diff |',
 '|---|---|---|---:|---:|'
]
for q in t['heldOutCues']:
 s.append(f"| F{q['frame']:02d} | {q['kind']} | {q['confidence']} | {num(q['v3ErrorPx'])} | {num(q['v4ErrorPx'])} |")
s += ['','','同帧相对地面原点的各膝、肩运动连续性（F24–29 最大相邻步，在相同画面像素内）：','']
for n,tab in t['relativeMotionContinuity'].items():
 s.append(f"- {n}: {num(tab['beforePeakPx'])} → {num(tab['afterPeakPx'])} px。")
s += [
 '',
 'A = 轮廓清楚但非原真值蒙版，B = 可见但只有约 3–5 像素手标精度，C = 残影附近或只露一段（F27 膝坐标不是精确真值），D = 不可判（如闪白后的刀）。'
]
def conf(k,i):
 if k=='turn':
  return '帽沿 A/B；披风/远腕 B 或不见为 D；近肩下方 D'
 if i<=8:return '帽头 A；腿和持物 B'
 if i<=13:return '帽头 B；实影腿 B/C；重影遮挡处 D'
 if i<=18:return '帽头 A；可见脚 B/C；遮住部分 D'
 if i<=25:return '帽头 B；接触 B/C；后影遮住部分 D'
 if i==29:return '帽头 B；可见膝 B；刀与亮区 D'
 return '闪白附近的肩/膝 C；刀刃 D'
for k,n in [('turn','码头'),('arena','斗场')]:
 s += ['','## '+n+' 30 帧','','| 帧 | 源可见置信度 | 姿态：帽中心/双脚/远腕差 [px] | 外观：帽可见宽差 [px] | 还未通过 |','|---|---|---:|---:|---|']
 notes=turn if k=='turn' else arena
 for f in g[k]['frames']:
  i=f['frame'];a=f['poseResidual'];b=f['shapeResidual']
  s.append('| F%02d | %s | %s / %s / %s | %s | %s |'%(i,conf(k,i),num(a['hoodCenterDistancePx']),num(a['bothVisibleSolesMeanDistancePx']),
           num(a['farWristDistancePx']),num(b['hoodVisibleWidthDeltaPx']),notes[i]))
s+=['','验收目录：公开的原创建模源、图集、独立离线预览与结构检查不含参考像素；实际源片并排页、原片裁切和直观画面对照只私下交付。','']
(doc/'hero-fit-v4-verdict.md').write_text('\n'.join(s),encoding='utf8')
