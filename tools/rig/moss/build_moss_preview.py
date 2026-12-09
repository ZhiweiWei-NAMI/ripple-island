"""Build self-contained, offline Canvas validation UI from our WebP atlases only."""
import argparse, base64, hashlib, json
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('--root',type=Path,default=Path('.'))
p.add_argument('--creatures',nargs='+',default=['moss-king','moss-hopper','moss-roller'])
a=p.parse_args()
out=a.root/'qa/rig/moss/morning-moss-motion-review.html'
assets=a.root/'assets/runtime/morning-moss'
r={}
for actor in a.creatures:
    r[actor]=json.loads((assets/(actor+'-atlas.json')).read_text())
    for group in r[actor]['atlases'].values():
        d=(assets/group['file']).read_bytes()
        assert hashlib.sha256(d).hexdigest()==group['sha256']
        group['data']='data:image/webp;base64,'+base64.b64encode(d).decode('ascii')
s=r'''<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>晨苔岛 · 生物动作验收</title><style>
:root{font-family:system-ui,sans-serif;color:#dfede3;background:#102c33;color-scheme:dark}
*{box-sizing:border-box}main{margin:auto;max-width:830px;padding:20px}h1{font-size:1.5rem;margin:.3em 0}p{font-size:.92rem;margin:.4em 0 1em;color:#abc5b9;}
canvas{display:block;width:100%;aspect-ratio:16/9;background:#d6c096;border:1px solid #6b8271;border-radius:12px;touch-action:none}
fieldset{border:0;padding:0;margin:.8rem 0;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
button,select{font:inherit;padding:.5em .65em;border:1px solid #688574;border-radius:7px;background:#254a4d;color:#fff;touch-action:manipulation}
button[aria-pressed=true]{background:#d7b568;color:#152f33}input[type=range]{width:min(50vw,270px)}
code{color:#c3e1ca;font-size:.89rem}.directions{font-size:.82rem}.status{min-height:1.3em;color:#d7b568}
</style></head><body><main>
<h1>晨苔岛 · 生物动作验收</h1><p>Blender 实际骨骼烘焙｜固定斜俯视｜全部离线。这里不是游戏关卡，只检查动作与方向。</p>
<canvas id="stage" width="640" height="360"></canvas>
<fieldset><label>角色 <select id="actor"></select></label><label>动作 <select id="clip"></select></label>
<button id="prev" aria-label="上一帧">◀</button><button id="play" aria-label="播放或暂停">暂停</button><button id="next" aria-label="下一帧">▶</button>
<input type="range" id="scrub" min="0" max="29" value="0" aria-label="定位到单帧"><label><input type="checkbox" id="show">显示骨骼挂点</label></fieldset>
<fieldset class="directions" id="dirs"></fieldset>
<div id="status" class="status" role="status"></div><p>逐帧对照依据是可见动作与节奏，非原 GIF 像素复用。十帧/秒，任意帧可单独看。洋红十字是脚底地面原点，不是贴图底边。</p>
</main><script>
'use strict';
const DATA=__DATA__;
const $=x=>document.getElementById(x), cv=$('stage'), ctx=cv.getContext('2d');
const C='combat-reference', D='directions', dirs=['S','SE','E','NE','N','NW','W','SW'];
const labels={[C]:'参考逐帧动作（30 帧）',[D]:'八个朝向',attack:'攻击',hit:'受击',hop:'苔跳',roll:'翻滚'};
let running=true,t0=performance.now(), frame=0, nowActor=Object.keys(DATA)[0], nowClip=C;
const images=Object.create(null);
for(const [id,actor] of Object.entries(DATA)){
  const opt=document.createElement('option');opt.value=id;opt.text=actor.captionZh;$('actor').add(opt);
  images[id]=Object.fromEntries(Object.entries(actor.atlases).map(([k,g])=>{const img=new Image();img.src=g.data;return[k,img]}));
}
const list=()=>nowClip===D?DATA[nowActor].directions:DATA[nowActor].clips[nowClip].frames;
function toggle(v){running=v;t0=performance.now()-frame*100;$('play').textContent=v?'暂停':'播放';}
function selectActor(){
  nowActor=$('actor').value;$('clip').innerHTML='';
  for(const k of [...Object.keys(DATA[nowActor].clips),D]){
    const o=document.createElement('option');o.value=k;o.text=labels[k];$('clip').add(o)
  }
  setClip();
}
function setClip(){nowClip=$('clip').value;frame=0;$('scrub').max=list().length-1;toggle(nowClip!==D);}
function seek(n){frame=(n+list().length)%list().length;toggle(false);}
$('actor').onchange=selectActor;$('clip').onchange=setClip;
$('play').onclick=()=>toggle(!running);
$('prev').onclick=()=>seek(frame-1);$('next').onclick=()=>seek(frame+1);
$('scrub').oninput=e=>seek(+e.target.value);
dirs.forEach((d,i)=>{const o=document.createElement('button');o.textContent=d;o.id='dir-'+d;o.onclick=()=>{$('clip').value=D;setClip();seek(i)};$('dirs').append(o);});
$('scrub').onkeydown=e=>{if(e.key===' '){e.preventDefault();toggle(!running);}};
selectActor();
function path(points,color){
 ctx.beginPath();points.forEach((v,i)=>i?ctx.lineTo(v[0],v[1]):ctx.moveTo(v[0],v[1]));ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
const palette=['#e6d2a2','#dfc794','#e9d4a7','#d8c390','#d4c394'];
function stage(){
  ctx.fillStyle='#4e7b79';ctx.fillRect(0,0,640,360);
  for(let y=96;y<346;y+=29)for(let x=38;x<622;x+=46){
    const xx=x+(Math.floor((y-96)/29)%2)*23;
    if((xx-321)**2/275**2+(y-221)**2/126**2>1.0)continue;
    path([[xx-22,y],[xx-11,y-14],[xx+11,y-14],[xx+22,y],[xx+11,y+13],[xx-11,y+13]],
      palette[(x*17+y*13)%palette.length]);
  }
  ctx.fillStyle='#325457';ctx.font='600 16px system-ui';ctx.fillText('MORNING MOSS / RIG REVIEW',18,28);
}
function draw(t){
  if(running)frame=Math.floor(Math.max(0,t-t0)/100)%list().length;
  const f=list()[frame],img=images[nowActor][f.atlas];
  stage();
  const k=nowActor==='moss-king'?1.30:1.22;
  const moving=nowClip===C;
  const x=(moving?395:320)+(f.rootMotion[0]||0)*1.20,y=260+(f.rootMotion[1]||0)*.75;
  ctx.fillStyle='rgba(58,78,60,.20)';ctx.beginPath();ctx.ellipse(x,y+5,nowActor==='moss-king'?58:39,14,0,0,Math.PI*2);ctx.fill();
  const [sx,sy,w,h]=f.rect;
  const x0=x-f.pivot[0]*k,y0=y-f.pivot[1]*k;
  if(img.complete&&img.naturalWidth)ctx.drawImage(img,sx,sy,w,h,x0,y0,w*k,h*k);
  if($('show').checked){
    for(const [key,pt] of Object.entries(f.anchors)){
      const q=x0+pt[0]*k,r=y0+pt[1]*k;
      ctx.strokeStyle=key==='ground'?'#9e275d':'#e2f0ec';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(q-5,r);ctx.lineTo(q+5,r);ctx.moveTo(q,r-5);ctx.lineTo(q,r+5);ctx.stroke();
      ctx.fillStyle='#193f45';ctx.font='12px system-ui';ctx.fillText(key,q+7,r-4)
    }
  }
  const status=(f.view||f.pose)+'  ·  F'+String(f.index).padStart(2,'0')+'  ·  '+f.tMs+' ms  ·  '+'高 '+f.rootMotion[2].toFixed(2)+(f.occludedInSource?'  ·  原参考有特效遮挡':'');
  $('status').textContent=status;$('scrub').value=frame;
  for(const dir of dirs)$('dir-'+dir).setAttribute('aria-pressed',String(f.view===dir));
  cv.dataset.actor=nowActor;cv.dataset.frame=f.index;cv.dataset.clip=nowClip;cv.dataset.ready=String(img.complete&&img.naturalWidth>0);
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
</script></body></html>'''
out.write_text(s.replace('__DATA__',json.dumps(r,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')),encoding='utf-8')
print(out,out.stat().st_size,'bytes',hashlib.sha256(out.read_bytes()).hexdigest())
