/* Offline Moon Shell: input, save, and the frozen M2 visual ABI. */
(()=>{
'use strict';
const G=globalThis,D=document,$=id=>D.getElementById(id),M=G.RIPPLE_MOON_LAYOUT,cv=$('game'),c=cv.getContext('2d',{alpha:false}),
 W=960,H=540,Y=M.world.yScale,DT=1/M.world.fixedHz,TAU=Math.PI*2;
let joyX=0,joyY=0,joyDrive=37,joyTravel=30;
let DPR=1,CW=W,CH=H,mode='title',resetCam=true,qaEvent=null,mem=null,storage='browser',audio=null,silent=false,acc=0;
const key=M.migration.newKey, keys=new Set(),tid=new Map(),edge={},joy={x:0,y:0};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const emit=(type,v)=>qaEvent?.(type,v);
function getSave(){try{return JSON.parse(localStorage.getItem(key)||'null')||mem}catch(e){storage='memory';return mem}}
function persist(s){mem=s;try{localStorage.setItem(key,JSON.stringify(s))}catch(e){storage='memory'}}
function warm(){
 if(silent)return;
 try{const A=G.AudioContext||G.webkitAudioContext;if(!A)return;audio||=new A();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch(e){}
}
function beep(k){
 if(audio?.state!=='running'||silent)return;
 const f={slash:280,hit:170,pinch:127,tidalWave:95,dash:480,moon:440,bubbles:392,bell:523}[k]||230;
 const t=audio.currentTime,o=audio.createOscillator(),a=audio.createGain();o.type='triangle';o.frequency.setValueAtTime(f,t);
 o.frequency.exponentialRampToValueAtTime(f*.70,t+.14);a.gain.value=.030;a.gain.exponentialRampToValueAtTime(.001,t+.16);
 o.connect(a);a.connect(audio.destination);o.start(t);o.stop(t+.17);
}
const game=G.createMoonMechanics(M,{event:emit,persist,saved:getSave(),audio:beep}),K=game.K;
const state=()=>({...game.stage(mode),storageMode:storage,simTick:game.actors().steps});
const water=G.createMoonShellTideVisual?.(M)||null;
const art=G.createMoonShellArt?.(K.high.layout)||null;
const front=G.createMoonShellFront?.(M,{canvas:cv,mapCanvas:$('mini'),roomLabel:$('roomTag'),hint:$('message'),hud:$('hud'),tideLabel:$('tideTag'),
 bossHud:$('bossHud'),bossFill:$('bossFill'),externalTidePaint:!!water})||null;
const actorsLayer=G.createMoonShellActors?.(M,G.RIPPLE_MOON_ATLASES)||null;
const courier=G.RIPPLE_MOON_COURIER,heroSheet=new Image();heroSheet.src=courier.image;
function resize(){
 const r=cv.getBoundingClientRect();CW=Math.max(1,r.width);CH=Math.max(1,r.height);
 DPR=clamp(Math.min(devicePixelRatio||1,Math.sqrt(1160000/(CW*CH))),.55,1.52);
 cv.width=Math.round(DPR*CW);cv.height=Math.round(DPR*CH);resetCam=true;
}
addEventListener('resize',resize,{passive:true});resize();
function clearInput(){
 keys.clear();tid.clear();joy.x=joy.y=0;
 const e=$('joy');e.style.left=e.style.top=e.style.bottom=e.style.transform='';$('knob').style.transform='';
 for(const n of ['atk','roll','use','guard'])$(n).classList.remove('on');for(const k of Object.keys(edge))delete edge[k];
}
function menu(k,tag,title,desc,list,notice=''){
 mode=k;clearInput();$('hud').hidden=true;$('overlay').hidden=false;$('chartCanvas').hidden=k!=='chart';
 for(const [id,t] of [['eyebrow',tag],['title',title],['desc',desc],['notice',notice]])$(id).textContent=t;
 $('menu').replaceChildren();
 for(const [label,action,main] of list){
  const b=D.createElement('button');b.type='button';b.textContent=label;b.className=main?'link primary':'link';
  b.onclick=()=>{warm();action()};$('menu').append(b);
 }
}
function resume(){mode='play';$('overlay').hidden=true;$('hud').hidden=false;game.consumeBoard();game.persist()}
function begin(s){game.prepare(s);silent=game.serialize().sound===false;resetCam=true;resume()}
function titleFn(){
 const s=game.parse(getSave()),buttons=[];
 if(s)buttons.push(['继续月贝存档',()=>begin(s),true]);
 buttons.push(['踏上月贝岛（本地）',()=>s?menu('confirm','月贝本地存档','开始新档？','旧月贝进度会被替换，不影响晨苔或其他岛。',
  [['回到入口',titleFn,true],['导出旧档',exportSave],['确认重开',()=>begin()]]):begin(),!s]);
 buttons.push(['导入月贝存档',()=> $('load-save').click()]);
 menu('title','涟漪群岛 / LOCAL MOON SHELL','月贝岛','从集市走上干石径，绕过潮水、背过大贝壳，再从另一边回到集市。退潮时，可走到南边一处隐滩。',
 buttons,'本地离线试玩，没有接通船与其他岛。WASD / 摇杆；J 攻，K 闪，L 盾，E 互动，H 茶。');
}
function pause(){
 game.persist();
 menu('pause','月贝本地试玩','歇一歇','暂停时潮位和敌方动作同样暂停。',
  [['继续走',resume,true],['导出月贝存档',exportSave],['导入月贝存档',()=>$('load-save').click()],
  [silent?'打开声音':'关闭声音',()=>{silent=!silent;game.setSound(!silent);pause()}],['回到入口',titleFn]],
  storage==='browser'?'若搬动本文件，建议用 JSON 接续进度。':'当前环境只支持临时存档，请先导出。');
}
function showTide(){
 const s=state();menu('board','沙洲集市 · 潮牌',s.tide.phase==='high'?'现在涨潮':'现在低潮',
 '潮位只影响南坡的隐滩石脊。贝背折纸梯、集市主径和干岩副线仍可走。',
 [[s.tide.phase==='high'?'候到低潮':'候到涨潮',()=>{game.waitAtClock();resume()},true],['继续走',resume]],
 '候潮不改变角色位置、物品或战斗进度。');
}
function exportSave(){
 const s=mode==='title'||mode==='confirm'?game.parse(getSave())||game.serialize():game.serialize();
 const b=new Blob([JSON.stringify(s,null,2)],{type:'application/json'}),url=URL.createObjectURL(b),a=D.createElement('a');
 a.href=url;a.download='moon-shell.save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),900);
}
$('load-save').addEventListener('change',async e=>{
 try{
  const s=game.parse(JSON.parse(await e.target.files[0]?.text()));
  if(!s)throw Error('unknown');
  const back=mode==='title'?titleFn:pause;
  menu('import','月贝档预览','接续导入进度？','只替换这个文件的月贝档，不动其他岛。',[['采用这个档',()=>begin(s),true],['返回',back]]);
 }catch(e){$('notice').textContent='不是可识别的月贝本地存档，已保留原进度。'}
 finally{$('load-save').value=''}
});
$('pauseBtn').onclick=pause;
$('mapBtn').onclick=()=>{
 const s=state();game.persist();
 menu('chart','月贝本地路线','沿干地步行','小图只读：此文件没有海上航行或点选传送。',[['回到脚下',resume,true]]);
 const cv=$('chartCanvas'),g=cv.getContext('2d');
 if(front?.drawOverview)front.drawOverview(g,s,{expanded:true});
 else{
  const V=([x,y])=>[20+x*.149,12+y*.149];
  g.fillStyle='#295763';g.fillRect(0,0,cv.width,cv.height);
  for(const e of M.corridors){if(e.type==='tide-spur'&&!s.tide.open||e.type==='secret-spur'&&!s.secretFound)continue;
   ln(g,e.points.map(V),e.type==='arena-spur'?'#cd8e70':'#ecdfb1',3.3);}
  ell(g,...V([s.x,s.y]),6,4,'#fff3bf');
 }
};
function slide(e){
 const x=e.clientX-joyX,y=e.clientY-joyY,l=Math.hypot(x,y),s=Math.min(1,l/joyDrive),mag=s<=.09?0:Math.pow((s-.09)/.91,.87);
 joy.x=l?x/l*mag:0;joy.y=l?y/l*mag:0;$('knob').style.transform='translate('+(l?x/l*s*joyTravel:0)+'px,'+(l?y/l*s*joyTravel:0)+'px)';
}
cv.addEventListener('pointerdown',e=>{
 if(mode!=='play'||tid.has('move')||e.clientX>=innerWidth*.46)return;
 e.preventDefault();warm();tid.set('move',e.pointerId);
 const a=$('joy'),r=a.getBoundingClientRect(),cx=r.left+r.width*.5,cy=r.top+r.height*.5;
 joyTravel=r.width*.30;joyDrive=clamp(joyTravel,19,37);
 if(Math.hypot(e.clientX-cx,e.clientY-cy)<r.width*.57){joyX=cx;joyY=cy}
 else{const h=$('hud').getBoundingClientRect();joyX=e.clientX;joyY=e.clientY;
   a.style.left=(joyX-h.left)+'px';a.style.top=(joyY-h.top)+'px';a.style.bottom='auto';a.style.transform='translate(-50%,-50%)';}
 try{cv.setPointerCapture(e.pointerId)}catch(err){}slide(e);
});
cv.addEventListener('pointermove',e=>{if(tid.get('move')===e.pointerId){e.preventDefault();slide(e)}});
for(const v of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(v,e=>{
 if(tid.get('move')===e.pointerId){tid.delete('move');joy.x=joy.y=0;const a=$('joy');
 a.style.left=a.style.top=a.style.bottom=a.style.transform='';$('knob').style.transform=''}
});
for(const [id,k] of [['atk','attack'],['roll','dash'],['use','act'],['guard','guard']]){
 const b=$(id);
 b.addEventListener('pointerdown',e=>{if(mode!=='play')return;e.preventDefault();e.stopPropagation();warm();
  tid.set(k,e.pointerId);edge[k]=true;b.classList.add('on');try{b.setPointerCapture(e.pointerId)}catch(err){}});
 for(const z of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(z,e=>{
  if(tid.get(k)===e.pointerId){tid.delete(k);b.classList.remove('on')}});
 b.addEventListener('click',e=>{if(mode==='play'&&!e.detail)edge[k]=true});
}
const commands={KeyJ:'attack',Space:'dash',KeyK:'dash',ShiftLeft:'dash',ShiftRight:'dash',KeyL:'guard',KeyE:'act',KeyH:'tea'};
addEventListener('keydown',e=>{
 if(e.code==='Escape'&&!e.repeat){if(mode==='play')pause();else if(mode==='pause'||mode==='chart')resume();return}
 if(mode!=='play')return;
 if(!(/^Arrow|^Key[WASD]$/.test(e.code)||commands[e.code]))return;
 e.preventDefault();keys.add(e.code);if(commands[e.code]&&!e.repeat){warm();edge[commands[e.code]]=true}
});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',clearInput);addEventListener('pagehide',()=>{if(mode!=='title')game.persist()});
D.addEventListener('visibilitychange',()=>{if(D.hidden){clearInput();if(mode==='play')pause()}});
function sample(){
 const use=(a,b)=>+(keys.has(a)||keys.has(b));
 const x=tid.has('move')?joy.x:use('KeyD','ArrowRight')-use('KeyA','ArrowLeft');
 const y=tid.has('move')?joy.y:use('KeyS','ArrowDown')-use('KeyW','ArrowUp');
 const z={x,y,attack:!!edge.attack||tid.has('attack')||keys.has('KeyJ'),dash:!!edge.dash,act:!!edge.act,guard:!!edge.guard||keys.has('KeyL')||tid.has('guard'),guardEdge:!!edge.guard,tea:!!edge.tea};
 for(const k of Object.keys(edge))delete edge[k];return z;
}
function ell(cx,x,y,rx,ry,fill,stroke,th=1){
 cx.beginPath();cx.ellipse(x,y,rx,ry,0,0,TAU);if(fill){cx.fillStyle=fill;cx.fill()}if(stroke){cx.strokeStyle=stroke;cx.lineWidth=th;cx.stroke()}
}
function ln(cx,points,col,w=1){
 cx.beginPath();points.forEach(([x,y],i)=>i?cx.lineTo(x,y):cx.moveTo(x,y));cx.strokeStyle=col;cx.lineWidth=w;cx.stroke();
}
function poly(cx,points,col){cx.beginPath();points.forEach(([x,y],i)=>i?cx.lineTo(x,y):cx.moveTo(x,y));cx.closePath();cx.fillStyle=col;cx.fill()}
const reach=(v,x,y,r=65)=>v.x-r<=x&&x<=v.right+r&&v.y-r<=y&&y<=v.bottom+r;
function strip(cx,e,w,col){
 cx.save();cx.scale(1,Y);cx.lineCap='round';cx.lineJoin='round';ln(cx,e.points.map(([x,y])=>[x,y/Y]),col,w);cx.restore();
}
let bg=null;
function background(){
 if(bg)return bg;bg=D.createElement('canvas');bg.width=M.world.width;bg.height=M.world.height;const s=bg.getContext('2d',{alpha:false});
 let seed=6391;const rng=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
 const tone=s.createLinearGradient(0,0,bg.width,bg.height);tone.addColorStop(0,'#428896');tone.addColorStop(1,'#42869c');s.fillStyle=tone;s.fillRect(0,0,bg.width,bg.height);
 s.lineCap='round';s.lineJoin='round';
 for(let j=0;j<330;j++){const x=rng()*bg.width,y=rng()*bg.height,l=5+rng()*27;
  s.beginPath();s.moveTo(x,y);s.quadraticCurveTo(x+l*.6,y-3,x+l,y-.3);s.strokeStyle='#b7ded555';s.lineWidth=.9;s.stroke();}
 for(const e of K.high.layout.corridors){strip(s,e,e.width+8,'#859e9d');strip(s,e,e.width,e.type==='arena-spur'?'#d7ae83':'#e6ce96');}
 for(const r of Object.values(K.high.layout.regions)){
  if(r.walkPad.shape==='rect'){const [a,b,c,d]=r.walkPad.bounds;s.fillStyle='#e0c09b';s.fillRect(a,b,c-a,d-b);continue}
  const [x,y]=r.anchor,h=r.walkPad.radius;
  ell(s,x,y+7,h+3,h*Y+2,'#527581');ell(s,x,y,h,h*Y,'#f0d6ab','#fcddac',2);
  for(let j=0;j<23;j++){const t=rng()*TAU,v=Math.sqrt(rng())*h*.94;ell(s,x+Math.cos(t)*v,y+Math.sin(t)*v*Y,1+rng()*3,1.1,j%2?'#f9e4b7':'#bcab8f')}
 }
 for(const w of M.encounter.wallSegments)ln(s,w,'#a2836e',4.8);
 ln(s,M.encounter.onlyGate.segment,'#f4e0b4',3);return bg;
}
const low=M.corridors.find(e=>e.type==='tide-spur'),zone=M.encounter.zone;
function lowSurface(s){
 if(!s.tide.open)return;
 const r=M.regions[M.tide.branchRegion],h=r.walkPad.radius;
 strip(c,low,low.width+9,'#89a699');strip(c,low,low.width,s.tide.egress?'#b1bea9':'#e1cc99');
 ell(c,...r.anchor,h,h*Y,'#e1ce9d','#bed1b4',2);
 for(const q of low.points.slice(1))ell(c,...q,10,4,'#f8e6b6','#afad8d');
}
function clipped(scope,run){
 c.save();c.beginPath();
 if(scope==='boss')c.rect(zone[0],zone[1],zone[2]-zone[0],zone[3]-zone[1]);
 else{
  const f=M.fieldEncounter.footprint;c.ellipse(...f.center,f.radiusGround,f.radiusGround*Y,0,0,TAU);
 }
 c.clip();run();c.restore();
}
function legacyActor(n,t){
 const a=n.id,b=a==='crabking'?1.62:a==='shear'?.84:1,x=n.x,y=n.y-(n.z||0),w=n.action==='move'?Math.sin(t*24):0;
 c.save();c.translate(x,y);c.scale(b,b);
 if(a==='hero'){
  c.scale(n.dirX<0?-1:1,1);ell(c,0,0,13,4,'#39544d74');
  ln(c,[[-4,-13],[-5-w*4,0]],'#655343',4);
  ln(c,[[4,-12],[5+w*4,0]],'#70604b',4);
  poly(c,[[-9,-27],[7,-26],[16,-7],[6,-5],[-13,-9]],'#d8ad6a');
  ell(c,-1,-23,10,10,'#44777a');ell(c,3,-23,6,7,'#ecbf99');ell(c,5,-22,1.2,1.7,'#49352e');
  ln(c,[[4,-16],[9,-12+w],[16,-15-w*2]],'#cfded0',2.8);
 }else if(a==='frog'){
  ell(c,0,0,17,4,'#385b5070');ell(c,0,-11,15,12,'#7f9667');
  for(const xx of [-7,7]){ell(c,xx,-18,5.5,5,'#a6b580');ln(c,[[xx-2,-19],[xx+2,-19]],'#425f54',2);}
 }else if(a==='clam'){
  ell(c,0,0,18,4.5,'#38504c64');ell(c,0,-9,18,12,'#e4c18a','#ad8a65',2);
  poly(c,[[-17,-11],[-11,-19],[1,-24],[12,-20],[18,-10],[-1,-7]],'#eddaaa');ell(c,0,-9,7,4,'#665957');
 }else{
  ell(c,0,1,26,7,'#38504c70');const press=n.action==='telegraph'?7+(n.actionProgress||0)*4:0;
  for(const u of [-1,1]){
   for(let k=0;k<3;k++)ln(c,[[u*10,-12+k*2],[u*(16+k),-9+w*k],[u*(22+k),2-w]],'#855f58',2.5);
   const x=u*(23+press*.28),y=-11-press*.54,j=u>0?1.3:.92;
   ell(c,x,y,9*j,6,'#d1896c','#ae6a56',1);poly(c,[[x-u*2,y+3],[x+u*9*j,y-7],[x+u*5*j,y-1],[x+u*11*j,y+5]],'#e6aa8c');
  }
  ell(c,0,-14,22,14,a==='crabking'?'#d7c5b7':'#d0876c','#88695b',1.5);
  poly(c,[[-19,-18],[-9,-26],[2,-32],[16,-22],[21,-14],[2,-9],[-9,-12]],a==='crabking'?'#e8d1a9':'#e5aa8f');
  ell(c,-5,-12,2.3,1.7,'#fff3ce');ell(c,5,-12,2.3,1.7,'#fff3ce');
 }
 c.restore();
}
function lockedCourier(n,t){
 if(n.id!=='hero'||!heroSheet.complete||!heroSheet.naturalWidth)return false;
 const moving=n.moving>.17||n.action==='dodge';
 const z=courier.sprites[moving?(Math.floor(t*14)%2?'heroWalkA':'heroWalkB'):'hero'];
 const [x,y,w,h,u,v]=z,b=(n.action==='dodge'?.39:.41),hand=n.attack;
 const angle=hand?Math.sin(hand.t/hand.span*Math.PI)*.10:0;
 c.save();c.translate(n.x,n.y);ellipseHeroShadow(c);
 if(n.dirX<0)c.scale(-1,1);if(angle)c.rotate(angle);
 c.drawImage(heroSheet,x,y,w,h,-u*b,-v*b,w*b,h*b);
 c.restore();return true;
}
function ellipseHeroShadow(cx){ell(cx,0,1,17,5,'#3f57526a');}
function actor(n,t,s){
 const show=()=>{if(!actorsLayer?.drawActor?.(c,n,t,s)&&!lockedCourier(n,t))legacyActor(n,t)};
 if(n.kind==='boss'||n.kind==='field')clipped(n.kind,show);else show();
}
function poses(g,scope,phase){
 c.save();c.lineJoin='round';c.lineCap='round';
 if(phase==='ground'){
  for(const n of g.enemies){
   if(n.kind!==scope||n.phase!=='windup')continue;
   const shade='rgba(208,100,51,'+(.35+.33*n.phaseProgress).toFixed(3)+')';
   if(n.variant==='pinch'){
    ln(c,[[n.x,n.y],[n.tx,n.ty]],'#c2734c62',n.r*1.15);ln(c,[[n.x,n.y],[n.tx,n.ty]],shade,6);
    ell(c,n.tx,n.ty,n.r*.95,n.r*.68,shade,'#fbe7ba',2);
   }else if(n.variant==='bubbles'){
    const a=Math.atan2(n.dirY,n.dirX);
    for(let i=-2;i<=2;i++){const th=a+i*.135,d=75+n.phaseProgress*44;ln(c,[[n.x,n.y],[n.x+Math.cos(th)*d,n.y+Math.sin(th)*d*Y]],shade,3);}
   }else{ell(c,n.x,n.y,100,78,'#d78e5038','#f8bd79',2.8);ell(c,n.x,n.y,15+85*n.phaseProgress,(15+85*n.phaseProgress)*Y,null,'#f9d398',2)}
  }
  for(const r of g.rings)if(r.scope===scope){
   c.globalAlpha=clamp(1-r.age/r.life+.09,0,1);ell(c,r.x,r.y,r.r,r.r*Y,'#c0e9ec19','#d0ffee',4);
   ell(c,r.x,r.y,r.r*.91,r.r*Y*.91,null,'#53b7ba',1.8);c.globalAlpha=1;
  }
 }else{
  for(const z of g.shots)if(z.scope===scope){ell(c,z.x,z.y,z.r,z.r*.83,'#99dbd4a9','#dbfbde',2);ell(c,z.x-3,z.y-2,2.6,1.7,'#ebffe8')}
  for(const r of g.marks)if(r.scope===scope){
   const t=r.age/r.life;c.globalAlpha=clamp(1-t,0,1);
   if(r.type==='dash')ell(c,r.x,r.y-9,8+5*t,10,'#a4e6dc');
   else if(r.type!=='wave')for(let j=0;j<6;j++){
    const q=j*1.14,k=19*t,dx=Math.cos(q),dy=Math.sin(q);ln(c,[[r.x+dx*k,r.y-17+dy*k*.72],[r.x+dx*(k+6),r.y-17+dy*(k+6)*.72]],
      r.type==='ownHit'?'#ffab81':'#fff0bf',2);
   }
   c.globalAlpha=1;
  }
  if(g.player.attack&&scope===(g.arena?'boss':g.field?'field':'main')){
   const n=g.player.attack,t=clamp(n.t/n.span,0,1),th=Math.atan2(n.dirY,n.dirX);
   c.save();c.translate(g.player.x,g.player.y-10);c.scale(1,Y);c.globalAlpha=1-t;c.beginPath();c.arc(0,0,31+t*39,th-.62,th+.62);
   c.lineWidth=5;c.strokeStyle='#e4fae5';c.stroke();c.restore();
  }
 }
 c.restore();
}
function render(){
 const g=game.actors(),s=state(),t=g.time;
 c.setTransform(1,0,0,1,0,0);c.fillStyle='#377481';c.fillRect(0,0,cv.width,cv.height);
 const vv=front?.camera?.(g.player,CW,CH,DT,{moving:g.player.moving,lookX:g.player.dirX,lookY:g.player.dirY,reset:resetCam})||K.camera(g.player.x,g.player.y,CW,CH);
 resetCam=false;
 const v={left:vv.x,top:vv.y,right:vv.x+vv.w,bottom:vv.y+vv.h,scale:1,screenW:CW,screenH:CH,...vv,tideLevel:s.tide.level,
   externalRoofPass:!!front?.drawRoofAfter&&!!art?.getRoofSprites};
 const X=g.shake*Math.sin(t*156),Q=g.shake*Math.cos(t*114)*.57;
 c.save();if(front?.apply)front.apply(c,v,DPR,X,Q);
 else c.setTransform(DPR,0,0,DPR,(-v.x+X)*DPR,(-v.y+Q)*DPR);
 const viewState={...s,phase:s.tide.phase,tideLevel:s.tide.level,secretOpen:s.secretSeen,shortRain:t%48>27&&t%48<31?.35:0};
 if(art?.paintGround)art.paintGround(c,v,t,viewState);else c.drawImage(background(),0,0);
 art?.paintWorld?.(c,v,t,viewState);water?.paintBase?.(c,v,t,s);lowSurface(s);front?.drawGround?.(c,s,v);
 for(const [id,n] of Object.entries(M.pins)){
  const [x,y]=n.xy;if(!reach(v,x,y,34))continue;
  let size=0,col='#e8c38c';
  if(n.kind==='finite-resource'){size=s.spentNodes.includes(id)?4:11;col=s.spentNodes.includes(id)?'#ae9f84':'#fae4bb'}
  if(id==='secret-box'){size=s.secretOpened?7:17;col=s.secretOpened?'#847a5b':'#cba062'}
  if(id==='low-cache'&&s.tide.open){size=s.tideCacheOpened?7:18;col=s.tideCacheOpened?'#98977a':'#edca83'}
  if(id==='seal'&&s.bossCleared&&!s.sealEarned){size=22;col='#fff1b0'}
  if(size){ell(c,x,y,size*.64,4,'#6554475c');poly(c,[[x,y-size],[x+size*.58,y-size*.39],[x,y+2],[x-size*.58,y-size*.36]],col)}
  if(id==='tide-clock'){
   c.fillStyle='#856b52';c.fillRect(x-2,y-24,4,24);c.fillStyle='#efdcad';c.fillRect(x-11,y-24,22,12);ln(c,[[x-7,y-18],[x+7,y-18]],'#739a89',1.3);
  }
 }
 clipped('boss',()=>poses(g,'boss','ground'));clipped('field',()=>poses(g,'field','ground'));
 const all=[{id:'hero',y:g.player.y,draw:()=>actor(g.player,t,s)}],fq=M.pins.frog.xy;
 if(reach(v,...fq))all.push({id:'frog',y:fq[1],draw:()=>actor({id:'frog',x:fq[0],y:fq[1],z:0,dirX:0,dirY:1,action:'idle',phase:'idle'},t,s)});
 for(const n of g.enemies)if(reach(v,n.x,n.y,160))all.push({id:n.id,y:n.y,draw:()=>actor(n,t,s)});
 for(const n of art?.getDepthSprites?.(v,t,viewState)||[])all.push({id:n.id,y:n.y,draw:()=>n.draw(c)});
 all.sort((a,b)=>a.y-b.y||String(a.id).localeCompare(String(b.id)));all.forEach(n=>n.draw());
 clipped('boss',()=>poses(g,'boss','air'));clipped('field',()=>poses(g,'field','air'));poses(g,'main','air');
 if(v.externalRoofPass)front.drawRoofAfter(c,art.getRoofSprites(v,t,viewState),g.player,v);
 art?.paintAtmosphere?.(c,v,t,viewState);c.restore();
}
const mm=$('mini').getContext('2d');
function mini(s){
 const V=q=>[18+q[0]*.059,5+q[1]*.059];
 mm.fillStyle='#244d55';mm.fillRect(0,0,144,88);
 for(const e of M.corridors){
  if(e.type==='tide-spur'&&!s.tide.open||e.type==='secret-spur'&&!s.secretSeen)continue;
  ln(mm,e.points.map(V),e.type==='arena-spur'?'#d19673':e.type==='tide-spur'?'#acd2bf':'#dbcba0',2.4);
 }
 for(const [k,r] of Object.entries(M.regions)){
  if(k==='tide-hide'&&!s.tide.open||k==='secret'&&!s.secretSeen)continue;
  ell(mm,...V(r.anchor),3.2,2.6,k===s.region?'#f5d887':'#bed3aa');
 }
 ell(mm,...V([s.x,s.y]),2.6,2.2,'#fff3c5');
}
function hud(){
 const s=state(),g=game.actors(),b=g.enemies.find(n=>n.kind==='boss');
 $('hpFill').style.transform='scaleX('+s.hp/100+')';$('spFill').style.transform='scaleX('+s.stamina/100+')';
 $('teaCount').textContent=s.tea+'/2';$('shardCount').textContent=s.shards;$('bossHud').hidden=!b;
 if(b)$('bossFill').style.transform='scaleX('+b.hp/b.max+')';$('guard').dataset.locked=s.guardUnlocked?'0':'1';
 $('message').textContent=g.notice||g.context?.text||front?.hintFor?.(s,'')||'';
 $('guard').querySelector('span').textContent=s.guardUnlocked?'潮盾':'未解锁';
 $('use').querySelector('span').textContent=g.context?.id==='tide-clock'?'候潮':g.context?.id==='seal'?'拾印':g.context?'互动':'喝茶';
 $('message').classList.toggle('empty',!$('message').textContent);
 if(front?.tick)front.tick({...s,hudOwnsHint:true,contextHint:g.context?.text||''});
 else{
  $('roomTag').textContent=M.regions[s.region].name;
  $('tideTag').textContent=s.tide.egress?'回潮 · 等你撤出':s.tide.phase==='low'?'低潮 · 隐滩开放':'涨潮 · 干路永通';
  $('tideTag').dataset.low=s.tide.phase;mini(s);
 }
}
let last=performance.now(),lastHud=-1,drawErr=false;
function frame(now){
 const diff=clamp((now-last)/1000,0,.145);last=now;
 if(mode==='play'){
  acc=Math.min(.15,acc+diff);
  while(acc>=DT&&mode==='play'){
   game.step(DT,sample());acc-=DT;
   if(game.actors().boardWatch){showTide();acc=0;break}
  }
  if(now-lastHud>66){hud();lastHud=now;}
 }else acc=0;
 try{render()}catch(error){if(!drawErr){drawErr=true;console.error('Moon scene failed',error)}}
 requestAnimationFrame(frame);
}
titleFn();
/* MOON_QA_HOOK */
requestAnimationFrame(frame);
})();
