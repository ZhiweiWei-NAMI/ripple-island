"""Package an offline PRIVATE source/rig 60-frame inspector.
This includes reference pixels. Don't commit the generated file or the input clips.
"""
import argparse, base64, io, json
from pathlib import Path
from PIL import Image
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--dock-reference',type=Path,required=True)
p.add_argument('--arena-reference',type=Path,required=True)
p.add_argument('--output',type=Path,required=True)
a=p.parse_args()
root=a.root.resolve(); raw=root/'build'/'hero-frames'
b=json.loads((raw/'raw-anchors.json').read_text())
r=json.loads((root/'qa/rig/fit-registration-audit.json').read_text())
data={}
for clip, source in [('turn',a.dock_reference),('arena',a.arena_reference)]:
 cal=r['clips'][clip]['calibration']
 s=cal['scaleGifPxPerRenderPx']
 panel=Image.open(source)
 cell=136 if clip=='turn' else 112
 sheet=Image.new('RGB',(cell*10,cell*6),'#d4b58a')
 out={'cell':cell,'scale':s,'frames':[]}
 for i,(row,ren) in enumerate(zip(r['clips'][clip]['frames'],b[clip])):
  panel.seek(i); assert panel.info.get('duration')==100
  px,py=row['declaredRouteGroundProxyPx']
  bx=px-(65 if clip=='turn' else 56);by=py-(107 if clip=='turn' else 83)
  xr=(i%5)*2*cell;yr=(i//5)*cell
  box=(bx,by,bx+cell,by+cell)
  im=panel.convert('RGB').crop(box)
  sheet.paste(im,(xr,yr))
  pose=Image.open(raw/ren['file']).convert('RGBA')
  resized=pose.resize((round(pose.width*s),round(pose.height*s)),Image.Resampling.LANCZOS)
  pivot=ren['anchors']['root.GROUND']
  dx,dy=[round(row['candidate']['ground'][j]-pivot[j]*s-(bx,by)[j]) for j in (0,1)]
  tgt=Image.new('RGB',(cell,cell),'#d4b58a');tgt.paste(resized,(dx,dy),resized)
  sheet.paste(tgt,(xr+cell,yr))
  hit=row['poseResidual']
  out['frames'].append({'index':i,'rect':[xr,yr,cell,cell],'pose':hit,'masked':len(row['unjudged'])>1 if clip=='turn' else bool(row['unjudged'])})
 q=io.BytesIO();sheet.save(q,'WEBP',lossless=True,method=4)
 out['sprite']='data:image/webp;base64,'+base64.b64encode(q.getbuffer()).decode('ascii')
 data[clip]=out
templ=r'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>私人逐帧验收 · 涟漪群岛</title>
<style>:root{--sea:#204a46;--paper:#f6e8c6;--ink:#233d39}*,*::before{box-sizing:border-box}body{margin:0;background:#eadbb6;color:var(--ink);font:15px/1.55 system-ui,sans-serif}main{max-width:860px;margin:auto;padding:1rem}.box{border:1px solid #c5ac86;padding:1rem;background:var(--paper);border-radius:16px}button{background:#f8edcf;color:var(--ink);border:1px solid #d8be96;min-height:44px;padding:.35rem .65rem;border-radius:10px;font:inherit}button[aria-pressed=true]{background:var(--sea);color:white}p{margin:.25rem 0 1rem}h1{font-size:22px;margin:0}h2{font-size:16px;margin:0}.badge{color:#694638}#review{width:100%;display:block;aspect-ratio:2/1;background:#d4b58a;border-radius:9px}input{width:100%;height:38px;accent-color:var(--sea)}.row{display:flex;flex-wrap:wrap;gap:.45rem;margin-bottom:.6rem}.labels{display:flex;justify-content:space-between;gap:1rem;padding:0 0 4px;font-size:14px}.read{color:#385d59;margin-bottom:0}</style></head>
<body><main><h1>涟漪群岛 · 主角同尺逐帧验收</h1><p class="badge">私人审阅，含参考 GIF 原始裁切，不上传公开仓库。外观与动作仍有可见差距，不判 100% 通过。</p>
<section class="box">
<div class="row"><button id="dock" aria-pressed="true">码头</button><button id="arena" aria-pressed="false">斗场</button><button id="prev">上一帧</button><button id="next">下一帧</button><button id="play" aria-pressed="false">循环播放</button></div>
<div class="labels"><div>左：原片实际像素</div><div>右：独立 Blender 烘焙</div></div>
<canvas id="review" aria-label="按同一原片尺寸并排比较"></canvas>
<input type="range" id="timeline" min="0" max="29" value="0" aria-label="选择原片时间点">
<h2 id="frame">F00</h2><p class="read" id="residual"></p>
</section></main>
<script>
'use strict';
const data=__PRIVATE_DATA__,el=id=>document.getElementById(id),c=el('review'),ctx=c.getContext('2d'),ims={};
let clip='turn',i=0,play=false,start=0;
for (const [k,a] of Object.entries(data)){const im=new Image();im.addEventListener('load',render);im.src=a.sprite;ims[k]=im;}
function render(){
 const a=data[clip],sw=a.cell,f=a.frames[i],im=ims[clip];
 c.width=sw*4;c.height=sw*2;ctx.imageSmoothingEnabled=false;
 if(im?.complete&&im.naturalWidth){const[x,y,w,h]=f.rect;ctx.drawImage(im,x,y,w*2,h,0,0,c.width,c.height);}
 el('dock').setAttribute('aria-pressed',String(clip==='turn'));el('arena').setAttribute('aria-pressed',String(clip==='arena'));el('play').setAttribute('aria-pressed',String(play));
 el('play').textContent=play?'暂停':'循环播放';el('timeline').value=i;c.dataset.frame=String(i);c.dataset.clip=clip;
 el('frame').textContent='F'+String(i).padStart(2,'0')+' · '+(i/10).toFixed(1)+' 秒';
 const {hoodCenterDistancePx:h,bothVisibleSolesMeanDistancePx:p,farWristDistancePx:w}=f.pose;
 const approx=v=>v===null?'不可判':v.toFixed(1)+' 像素';
 el('residual').textContent='帽中心差 '+approx(h)+'；双足可见点差 '+approx(p)+(w===null?'':'；远腕差 '+approx(w))+'。'+(f.masked?'源重影、遮挡或闪光，不可按完整姿态验收。':'同段比例固定，数字为屏幕标记差，不是动作通过。');
}
function jump(n){i=(n+30)%30;play=false;render();}
[el('dock'),el('arena')].forEach((b,n)=>b.onclick=()=>{clip=n?'arena':'turn';jump(0);});
el('next').onclick=()=>jump(i+1);el('prev').onclick=()=>jump(i-1);el('timeline').oninput=()=>jump(+el('timeline').value);
el('play').onclick=()=>{play=!play;start=performance.now()-i*100;render();};
function loop(now){if(play){const n=Math.floor((now-start)/100)%30;if(n!==i){i=n;render();}}requestAnimationFrame(loop);}
requestAnimationFrame(loop);render();
</script></body></html>'''
a.output.parent.mkdir(parents=True,exist_ok=True)
a.output.write_text(templ.replace('__PRIVATE_DATA__',json.dumps(data,separators=(',',':'))),encoding='utf8')
print(a.output.name,a.output.stat().st_size,'bytes, source pixels: PRIVATE')
