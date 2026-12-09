/* Offline 紫钟: visual composition and four-button input; no author-added routing buttons. */
(()=>{
'use strict';
const G=globalThis,D=document,$=id=>D.getElementById(id),L=G.RIPPLE_PURPLE_LAYOUTS,Q=G.RIPPLE_PURPLE_RULES,
 cv=$('game'),c=cv.getContext('2d',{alpha:false}),Y=L.outside.world.yScale,DT=1/60,TAU=Math.PI*2;
let joyX=0,joyY=0,joyDrive=37,joyTravel=30;
let DPR=1,CW=1,CH=1,mode='title',resetCam=true,qaEvent=null,mem=null,storage='browser',audio=null,silent=false,acc=0,lastView=null;
const key=Q.save.key,keys=new Set(),tid=new Map(),edge={},joy={x:0,y:0};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function getSave(){try{return JSON.parse(localStorage.getItem(key)||'null')||mem}catch(e){storage='memory';return mem}}
function persist(s){mem=s;try{localStorage.setItem(key,JSON.stringify(s))}catch(e){storage='memory'}}
function warm(){
 if(silent)return;
 try{const A=G.AudioContext||G.webkitAudioContext;if(!A)return;audio||=new A();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch(e){}
}
function beep(k){
 if(audio?.state!=='running'||silent)return;
 const chime=typeof k==='number',f=chime?k:{slash:325,hit:133,clang:136,crack:435,bell:189,dash:490,paper:603,block:363,victory:588,tea:520}[k]||236;
 const t=audio.currentTime,span=chime?.43:k==='bell'?.31:.12;
 const o=audio.createOscillator(),a=audio.createGain();o.type=chime?'sine':'triangle';o.frequency.setValueAtTime(f,t);
 if(!chime)o.frequency.exponentialRampToValueAtTime(f*.69,t+span);
 a.gain.setValueAtTime(.001,t);a.gain.exponentialRampToValueAtTime(chime?.078:.037,t+.014);
 a.gain.exponentialRampToValueAtTime(.001,t+span);o.connect(a);a.connect(audio.destination);o.start(t);o.stop(t+span+.015);
 if(chime){
  const v=audio.createOscillator(),q=audio.createGain();v.frequency.value=f*2.01;q.gain.value=.015;q.gain.exponentialRampToValueAtTime(.001,t+.31);
  v.connect(q);q.connect(audio.destination);v.start(t);v.stop(t+.33);
 }
}
const game=G.createPurpleBellMechanics(L,Q,{event:e=>qaEvent?.(e),persist,audio:beep}),K=game.K;
const art=G.createPurpleBellArt(L,{tileCacheLimit:15});
const front=G.createPurpleBellFront(L,{canvas:cv,mapCanvas:$('mini'),roomLabel:$('roomTag'),hint:$('message'),
 bellLabel:$('bellTag'),bossHud:$('bossHud'),bossFill:$('bossFill')});
const actorsLayer=G.createPurpleBellActors(L,G.RIPPLE_PURPLE_ATLASES,{batGroundedHover:true,bossPresentation:'authored-front'});
let visual=G.createPurpleBellScene(L),visualFrame=null,current=game.stage(mode);
const courier=G.RIPPLE_PURPLE_COURIER,heroSheet=new Image(); heroSheet.src=courier.image;
function resize(){
 const r=cv.getBoundingClientRect();CW=Math.max(1,r.width);CH=Math.max(1,r.height);
 DPR=clamp(Math.min(devicePixelRatio||1,Math.sqrt(980000/(CW*CH))),.6,1.42);
 cv.width=Math.round(DPR*CW);cv.height=Math.round(DPR*CH);resetCam=true;
}
addEventListener('resize',resize,{passive:true});
function clearInput(){
 keys.clear();tid.clear();joy.x=joy.y=0;
 const e=$('joy');e.style.left=e.style.top=e.style.bottom=e.style.transform='';$('knob').style.transform='';
 for(const n of ['atk','roll','use','guard'])$(n).classList.remove('on');for(const k of Object.keys(edge))delete edge[k];
}
function menu(k,tag,title,desc,list,notice=''){
 mode=k;current=game.stage(mode);clearInput();$('hud').hidden=true;$('overlay').hidden=false;$('chartCanvas').hidden=k!=='chart';
 for(const [id,t] of [['eyebrow',tag],['title',title],['desc',desc],['notice',notice]])$(id).textContent=t;
 $('menu').replaceChildren();
 for(const [label,action,main] of list){
  const b=D.createElement('button');b.type='button';b.textContent=label;b.className=main?'link primary':'link';
  b.onclick=()=>{warm();action()};$('menu').append(b);
 }
}
function resume(){mode='play';current=game.stage(mode);$('overlay').hidden=true;$('hud').hidden=false;game.persist();hud();}
function begin(s){
 game.prepare(s);silent=game.serialize().sound===false;
 visual=G.createPurpleBellScene(L);lastView=visualFrame=null;resetCam=true;acc=0;
 resume();
}
function titleFn(){
 const s=game.parse(getSave()),buttons=[];
 if(s)buttons.push(['继续紫钟存档',()=>begin(s),true]);
 buttons.push(['走上紫钟岛',()=>s?menu('confirm','紫钟本地存档','开始新档？','这个操作只替换本地紫钟进度，不影响晨苔和月贝。',
  [['返回',titleFn,true],['导出旧档',exportSave],['确认重开',()=>begin()]]):begin(),!s]);
 buttons.push(['导入紫钟存档',()=>$('load-save').click()]);
 menu('title','涟漪群岛 / PURPLE BELL','紫钟岛',
  '从古钟石阶走上外环。穿过实际石门，地宫还有自己的环路。钟殿和三口小钟都是支路，不打也能绕回来。',
  buttons,'离线试玩，没有通航。方向键／WASD 或左摇杆；J 攻、K 闪、L 盾、E 互动、H 喝茶。');
}
function pause(){
 game.persist();
 menu('pause','紫钟本地路线','歇一歇','暂停不会推进地宫或敌人的动作。',
  [['继续走',resume,true],['导出紫钟存档',exportSave],['导入紫钟存档',()=>$('load-save').click()],
  [silent?'打开声音':'关闭声音',()=>{silent=!silent;game.setSound(!silent);pause()}],['回到入口',titleFn]],
  storage==='browser'?'要搬动本文件时，可以导出 JSON 接续进度。':'当前浏览器只能临时保存，离开前请导出。');
}
function exportSave(){
 const s=mode==='title'||mode==='confirm'?game.parse(getSave())||game.serialize():game.serialize();
 const b=new Blob([JSON.stringify(s,null,2)],{type:'application/json'}),url=URL.createObjectURL(b),a=D.createElement('a');
 a.href=url;a.download='purple-bell.save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),900);
}
$('load-save').addEventListener('change',async e=>{
 try{
  const s=game.parse(JSON.parse(await e.target.files[0]?.text()));
  if(!s)throw Error('unknown');
  const back=mode==='title'?titleFn:pause;
  menu('import','紫钟档预览','接续导入进度？','只替换这个文件的紫钟档，不动其他岛。',[['采用这个档',()=>begin(s),true],['返回',back]]);
 }catch(e){$('notice').textContent='不是可识别的紫钟本地存档，已保留原进度。'}
 finally{$('load-save').value=''}
});
$('pauseBtn').onclick=pause;
$('mapBtn').onclick=()=>{
 const s=game.stage('play');game.persist();
 menu('chart','紫钟本地路线',s.surface==='outside'?'外岛步行图':'地宫步行图',
 '这张图只看路线，不能点击传送。外岛和地宫要从实际门槛来回走。',[['回到脚下',resume,true]]);
 const map=$('chartCanvas');front.drawOverview(map.getContext('2d'),s,{expanded:true});
};
/* PURPLE_CONTROLS_SLOT */

function ell(g,x,y,rx,ry,fill,stroke,th=1){
 g.beginPath();g.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,TAU);
 if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=th;g.stroke()}
}
function ln(g,points,col,w=1){
 g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.strokeStyle=col;g.lineWidth=w;g.stroke();
}
function poly(g,points,col){g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=col;g.fill()}
const reach=(v,x,y,r=50)=>v.x-r<=x&&x<=v.right+r&&v.y-r<=y&&y<=v.bottom+r;
const zone=L.interior.encounter.zone,foot=L.interior.fieldEncounter.footprint;
function clipped(scope,run,s){
 if(scope==='boss'&&!s.bossActive||scope==='field'&&!s.field.active)return;
 c.save();c.beginPath();
 if(scope==='boss')c.rect(zone[0],zone[1],zone[2]-zone[0],zone[3]-zone[1]);
 else c.ellipse(...foot.center,foot.radiusGround,foot.radiusGround*Y,0,0,TAU);
 c.clip();run();c.restore();
}
function actor(n,t,s){
 if(n.id==='hero'){
  if(!heroSheet.complete||!heroSheet.naturalWidth)return;
  const moving=n.moving>.14||n.action==='dodge',sprite=courier.sprites[moving?(Math.floor(t*14)%2?'heroWalkA':'heroWalkB'):'hero'];
  const [x,y,w,h,u,v]=sprite,b=n.action==='dodge'?.39:.41;
  c.save();c.translate(n.x,n.y);ell(c,0,1,17,5,'#372a476e');
  // This is exactly the prior accepted courier visual, not the unapproved new GIF replica.
  if(n.dirX<0)c.scale(-1,1);
  if(n.action==='attack')c.rotate(Math.sin(n.actionProgress*Math.PI)*.10);
  if(n.hurt)c.globalAlpha=.61+.32*Math.cos(t*82)**2;
  c.drawImage(heroSheet,x,y,w,h,-u*b,-v*b-(n.z||0),w*b,h*b);
  if(n.action==='guard')ell(c,6,-16,19,20,'#99dfdf3e','#dfebdd',1.8);
  c.restore();return;
 }
 if(actorsLayer.drawActor(c,n,t,s))return;
 // Reuse a genuinely baked angle as a hold only for a missing clip, never an opposite-facing animation.
 if(actorsLayer.drawActor(c,{...n,action:'idle',phase:'idle',actionProgress:0},t,s))return;
 // Bridge images may still be decoding on the first frame. A ground cue
 // continues to disclose the collider; never substitute an unrigged actor.
 c.save();ell(c,n.x,n.y,n.id==='greatbell'?34:14,n.id==='greatbell'?12:5,'#5137515c','#d4b6bc77',1.6);c.restore();
}
function loot(s,v){
 if(s.surface!=='interior')return;
 for(const id of ['ore','optional-box']){
  if(id==='optional-box'&&!s.wall.open)continue;
  const [x,y]=L.interior.pins[id].xy;if(!reach(v,x,y,28))continue;
  const spent=s.spentNodes.includes(id);
  ell(c,x,y,spent?10:17,5,'#3f2d4388');
  const r=spent?4:id==='ore'?16:14;
  if(id==='ore'){
   poly(c,[[x-r,y],[x-5,y-r*.75],[x+1,y-r*1.35],[x+r,y-3],[x+2,y+3]],spent?'#746077':'#ae8abe');
   if(!spent)poly(c,[[x-5,y-r*.75],[x+1,y-r*1.35],[x+9,y-r*.65],[x,y-5]],'#e6c9e6');
  }else{
   c.fillStyle='#806079';c.fillRect(x-r,y-8,r*2,10);
   poly(c,[[x-r,y-8],[x-r+4,y-(spent?21:13)],[x+r-4,y-(spent?22:13)],[x+r,y-8]],spent?'#a587a0':'#e2b977');
   if(!spent)ln(c,[[x,y-13],[x,y-4]],'#fff1b8',2);
  }
 }
}
function fxPass(q,s,air){
 const now=s.simTick,age=clamp((now-q.born)/(q.end-q.born||1),0,1);
 if(q.kind==='trail'||q.kind==='slash'||q.kind==='heavy'){
  if(!air)return;
  c.save();c.globalAlpha=(1-age)*.84;
  if(q.kind==='trail'){ell(c,q.x,q.y-11,10+age*9,9,'#b9dcd4');}
  else{
   c.translate(q.x,q.y-7);c.scale(1,Y);const a=Math.atan2(q.dirY,q.dirX),r=(q.kind==='heavy'?33:25)+28*age;
   c.beginPath();c.arc(0,0,r,a-.89,a+.89);c.strokeStyle=q.kind==='heavy'?'#efc273':'#fff3ca';c.lineWidth=6; c.stroke();
   c.beginPath();c.arc(0,0,r+4,a-.71,a+.63);c.strokeStyle='#ccaeda';c.lineWidth=2.2;c.stroke();
  }
  c.restore();return;
 }
 if(q.kind==='chip'||q.kind==='spark'){
  if(!air)return;c.save();c.globalAlpha=1-age;
  for(let j=0;j<6;j++){
   const a=j*1.047+.41,x=q.x+Math.cos(a)*18*age,y=q.y-20+Math.sin(a)*13*age;
   ln(c,[[x,y],[x+Math.cos(a)*8,y+Math.sin(a)*5]],q.kind==='spark'?'#ffe5a4':'#d4b7d7',2.5);
  }
  c.restore();return;
 }
 if(air)return;
 const pre=now<q.live;
 if(pre){
  const l=clamp((now-q.born)/(q.live-q.born||1),0,1);
  ell(c,q.x,q.y,q.kind==='ring'?q.r+14:q.r,(q.kind==='ring'?q.r+14:q.r)*Y,'#d4846428','#ffe19b',2.6);
  ell(c,q.x,q.y,(7+(q.r-7)*l),(7+(q.r-7)*l)*Y,'#e7a47044',l>.73?'#fff1c5':'#eab073',1.6);
 }else if(q.kind==='ring'){
  const r=12+q.r*clamp((now-q.live)/(q.end-q.live||1),0,1);
  ell(c,q.x,q.y,r,r*Y,null,'#efbf85',4.6);ell(c,q.x,q.y,r+4,(r+4)*Y,null,'#fce7c3',1.7);
 }else{
  const a=1-clamp((now-q.live)/(q.end-q.live||1),0,1);
  c.save();c.globalAlpha=a;ell(c,q.x,q.y,q.r,q.r*Y,'#de887085','#ffe5b3',3);c.restore();
 }
}
function effects(s,scope,air){
 const run=()=>{for(const q of s.effects)if(q.scope===scope)fxPass(q,s,air);};
 if(scope==='hero')run();else clipped(scope,run,s);
}
function updateVisual(){
 const events=game.drainEvents(),s=current;
 if(lastView)for(const e of events)if(e.type==='portal-crossed'){
  e.fromView={x:lastView.x,y:lastView.y,zoom:lastView.scale,ox:0,oy:0};
 }
 visualFrame=visual.update(s,events);
}
function render(dt){
 const s=visualFrame?{...current,purpleVisual:visualFrame}:current,t=s.t;
 const v=front.camera(s,CW,CH,dt,{moving:clamp(s.moving/151,0,1),lookX:s.dirX,lookY:s.dirY,reset:resetCam},s);
 v.externalRoofPass=true;resetCam=false;lastView=v;
 front.fillOcean(c,DPR,v,t);c.save();
 const shake=s.hurt&&mode==='play'&&!G.matchMedia?.('(prefers-reduced-motion: reduce)').matches?1.85:0;
 front.apply(c,v,DPR,shake*Math.sin(t*108),shake*.62*Math.cos(t*132));
 art.paintGround(c,v,t,s);art.paintWorld(c,v,t,s);front.drawGround(c,s,v);loot(s,v);
 effects(s,'boss',false);effects(s,'field',false);
 const stack=art.getDepthSprites(v,t,s);
 for(const a of s.actors)if(reach(v,a.x,a.y,146))stack.push({id:a.id,y:a.y,draw:()=>actor(a,t,s)});
 stack.sort((a,b)=>a.y-b.y||(a.id>b.id?1:-1));for(const x of stack)x.draw(c);
 effects(s,'boss',true);effects(s,'field',true);effects(s,'hero',true);
 front.drawRoofAfter(c,art.getRoofSprites(v,t,s),s,v);
 art.paintAtmosphere(c,v,t,s);c.restore();
 front.drawTransition(c,s);
}
function hud(){
 const s=current;
 $('hpFill').style.transform='scaleX('+s.hp/s.maxHp+')';$('spFill').style.transform='scaleX('+s.stamina/s.maxStamina+')';
 $('teaCount').textContent=s.tea+'/'+s.teaMax;$('shardCount').textContent=s.spentNodes.includes('ore')?'1':'0';
 $('guard').dataset.locked='0';$('guard').setAttribute('aria-label','潮盾');$('guard').querySelector('span').textContent='潮盾';
 $('use').querySelector('span').textContent=s.focus?'互动':'喝茶';
 front.tick({...s,contextHint:s.help});
}
let last=performance.now(),lastHud=-1,drawErr=false;
function frame(now){
 const diff=clamp((now-last)/1000,0,.14);last=now;
 if(mode==='play'){
  acc=Math.min(.143,acc+diff);
  for(let j=0;acc>=DT&&j<7;j++){
   game.step(sample());current=game.stage(mode);updateVisual();acc-=DT;
  }
  if(now-lastHud>65){hud();lastHud=now;}
 }else acc=0;
 try{render(diff||DT)}catch(error){if(!drawErr){drawErr=true;console.error('Purple Bell rendering failed',error)}}
 requestAnimationFrame(frame);
}
resize();titleFn();
/* PURPLE_QA_HOOK */
requestAnimationFrame(frame);
})();
