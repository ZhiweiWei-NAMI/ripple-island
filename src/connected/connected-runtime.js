/* Master lifespan for the two real islands and the existing sea vessel. */
(function(g){
'use strict';
const M='morning-moss', B='moon-shell', SEA='sea';
const deep=x=>JSON.parse(JSON.stringify(x)), cap=(v,l,h)=>Math.max(l,Math.min(v,h));
function createConnectedRuntime(e){
 const {$,canvas,ctx,readRaw,writeRaw,viewport,actions,morning,settings}=e;
 const sea=g.createSeaKernel(g.RIPPLE_LINKED_SEA_PLAN),auditLog=[];
 let book=null, edges=Object.create(null), seaView, lastSurface=M,hudTick=0,lastHint='', lastStatus='';
 function audit(event,data){
  if(event==='boss-tick')return;
  const o={event,surface:router.owner(),...data};auditLog.push(o);if(auditLog.length>128)auditLog.shift();
 }
 const router=g.createBerthRouter({sea,access(id,p){return id===M?morning.canBerth(p):moon.canBerth(p);},
  leave(id){
   const raw=id===M?morning.snapshot():moon.snapshot();
   if(!book.capture(id,raw.data,raw.stamina))throw Error('Invalid departure archive');
   const scope=id===M?morning.clearTransient():moon.game.leaveConnectedSurface();
   // Keep the last legal land point durable until the sea integrator actually casts off.
   book.persist();edges=Object.create(null);noticeSurface(SEA);
   return scope;
  },
  enter(id,pos){
   const a=book.activate(id,pos);
   const actual=id===M?morning.restore(a.data,a.stamina):moon.restore(a.data,a.stamina);
   const snap=id===M?morning.snapshot():moon.snapshot();
   if(!book.capture(id,snap.data,snap.stamina))throw Error('Invalid arrival archive');
   book.persist();edges=Object.create(null);noticeSurface(id);
   return actual;
  },
  checkpoint(nav){book.afloat(nav);book.persist();},report(type,d){audit('navigation:'+type,d);}
 });
 const moon=g.createLinkedMoonSurface({ctx,canvas,$,viewport,event:(type,d)=>audit('moon:'+type,d),
  persist:raw=>{if(book&&router.owner()===B&&book.capture(B,raw,moon.game.stage().stamina))book.persist();},
  audio:settings.beep, onBerthPaint:(c,v)=>paintLocal(c,v,B)});
 const moonLegacy=(()=>{try{return JSON.parse(readRaw(g.RIPPLE_MOON_LAYOUT.migration.newKey)||'null');}catch(_){return null;}})();
 const codecs={
  [M]:{parse:morning.parse,fresh:morning.fresh,caps:raw=>({hp:raw.armor?115:100,stamina:raw.boss?110:100,tea:raw.teaCap===3?3:2})},
  [B]:{parse:moon.game.parse,fresh:moon.game.fresh,caps:()=>({hp:100,stamina:100,tea:2})}
 };
 book=g.createVoyageSave({codecs,readRaw,writeRaw,safeNavigation:router.safeNavigation,
  legacyMorning:morning.legacy(),legacyMoon:moonLegacy});
 function noticeSurface(id){
  lastSurface=id;hudTick=0;lastHint='';lastStatus='';morning.invalidate(); 
 }
 // A single input state: the root joystick and keys are never rebound during travel.
 const actionsOff=(yes)=>{for(const id of ['atk','roll','guard']){
  $(id).disabled=!!yes;$(id).setAttribute('aria-disabled',yes?'true':'false');}};
 function load(){
  const a=book.view();
  router.hydrate(a.active,a.navigation);
  edges=Object.create(null);noticeSurface(a.active);
  if(a.active===M){const r=book.activate(M);morning.restore(r.data,r.stamina);}
  if(a.active===B){const r=book.activate(B);moon.restore(r.data,r.stamina);}
  settings.apply(a.shared.sound);return a.active;
 }
 function persist(){
  const id=router.owner();
  if(id===M||id===B){
   const raw=id===M?morning.snapshot():moon.snapshot();
   book.capture(id,raw.data,raw.stamina);
  }else if(router.serial())book.afloat(router.serial());
  const k=book.persist();settings.storage(k);return k!=='memory';
 }
 function drawHero(c,ang,t){
  c.save();c.scale(.62,.62);if(Math.cos(ang)<0)c.scale(-1,1);
  const done=morning.walkSprite(c,t);
  c.restore();return done;
 }
 function paintLocal(c,v,id){
  if(router.owner()!==id&&id!==M)return;
  if(id!==router.owner()&&lastSurface!==id)return; // title portrait does not add a phantom second vessel
  const p=router.port(id), boat=router.toLand(id,p.b);
  if(p.pin.x<v.x-150||p.pin.x>v.x+v.w+150||p.pin.y<v.y-120||p.pin.y>v.y+v.h+120)return;
  // The short nearshore gangway is built on the same two endpoints seen from sea.
  const hx=(boat.x-p.pin.x), hy=(boat.y-p.pin.y), len=Math.hypot(hx,hy/sea.plan.world.yScale), wid=16;
  const ax=-hy/sea.plan.world.yScale/len*wid, ay=hx/len*wid*sea.plan.world.yScale;
  const line=(u,v,stroke,w)=>{c.beginPath();c.moveTo(...u);c.lineTo(...v);c.strokeStyle=stroke;c.lineWidth=w;c.stroke();};
  c.save();
  c.beginPath();c.moveTo(p.pin.x+ax,p.pin.y+ay);c.lineTo(boat.x+ax,boat.y+ay);c.lineTo(boat.x-ax,boat.y-ay);c.lineTo(p.pin.x-ax,p.pin.y-ay);c.closePath();
  c.fillStyle='#b88f66';c.fill();c.lineWidth=2.4;c.strokeStyle='#ead2a3';c.stroke();
  for(let r=.03;r<1;r+=.057){const x=p.pin.x+hx*r,y=p.pin.y+hy*r;line([x-ax,y-ay],[x+ax,y+ay],r>.85?'#8b654b':'#a37858',1.1);}
  c.beginPath();c.ellipse(p.pin.x,p.pin.y,13,8,0,0,Math.PI*2);c.fillStyle='#f2db9a7f';c.fill();c.strokeStyle='#fff3c1';c.lineWidth=1.5;c.stroke();
  e.paintSail(c,boat.x,boat.y,.80);
  c.restore();
 }
 function waterHud(){
  const r=router.state(),s=book.view(),near=r.phase==='sea',trip=r.trip,p=router.port(r.port),finish=trip&&router.port(trip.to);
  const phase=near?'连续海面':r.phase==='launch'?'登艇 · 过栈桥':'靠泊 · 过栈桥';
  const text=near?(router.st.lastBlock?'船身碰到岸线或礁石，转舵绕开。':
    router.st.lastDeny==='QA-mid-water-not-yet-crossed'?'这条测试航次须先经过航道中点。':
    trip?.seenMid?'沿航标用方向驶进泊位。':'用摇杆连续转舵，沿纸旗经过航道中点。'):'始终在同一艘船的栈桥上；靠实岸锚后继续步行。';
  $('hud').hidden=false;$('turn').hidden=viewport().CH<=viewport().CW;
  $('roomTag').textContent=phase+(near&&finish?' · 往'+finish.name:' · '+p.name);$('tideTag').hidden=true;$('bossHud').hidden=true;
  $('hpFill').style.transform='scaleX('+s.shared.health+')';$('spFill').style.transform='scaleX('+s.shared.stamina+')';
  $('teaCount').textContent=s.shared.tea+'/—';$('shardCount').textContent='—';
  const key=phase+'|'+text;
  if(key!==lastStatus){lastStatus=key;$('message').textContent=text;$('message').classList.remove('empty');}
  $('use').querySelector('span').textContent=near?'驶向海锚':'过栈桥';$('use').disabled=true;actionsOff(true);
  seaView.drawMini();
 }
 function moonHud(){
  const a=moon.game.stage('play'),g=moon.game.actors(),can=router.proximity(B,a),z=g.context,
   boss=g.enemies.find(x=>x.kind==='boss');
  $('hud').hidden=false;$('turn').hidden=viewport().CH<=viewport().CW;
  $('tideTag').hidden=false;$('hpFill').style.transform='scaleX('+a.hp/100+')';
  $('spFill').style.transform='scaleX('+a.stamina/100+')';$('teaCount').textContent=a.tea+'/2';$('shardCount').textContent=a.shards;
  $('bossHud').hidden=!boss;if(boss)$('bossFill').style.transform='scaleX('+boss.hp/boss.max+')';
  $('bossName').textContent='潮壳王 · 拍浪蟹';
  $('guard').dataset.locked=a.guardUnlocked?'0':'1';$('guard').querySelector('span').textContent=a.guardUnlocked?'潮盾':'未解锁';
  $('use').disabled=false;actionsOff(false);
  $('use').querySelector('span').textContent=can?'登艇':z?.id==='dock'?'靠近岸锚':z?.id==='tide-clock'?'候潮':z?.id==='seal'?'拾印':z?'互动':'喝茶';
  const current=can?'在月贝岸锚 · 按「登艇」或 E':z?.id==='dock'?'走近系泊的纸旗，再按「登艇」。':g.notice||z?.text||moon.hint(a);
  moon.tickHud(a,z?.id==='dock'?'':z?.text||'');
  if(current!==lastHint||$('message').textContent!==current){lastHint=current;$('message').textContent=current;$('message').classList.toggle('empty',!current);}
 }
 function hud(mode){
  if(mode!=='play')return false;
  if(router.owner()===SEA){waterHud();return true;}
  if(router.owner()===B){moonHud();return true;}
  actionsOff(false);$('use').disabled=false;$('tideTag').hidden=true;
  $('guard').dataset.locked='1';$('guard').querySelector('span').textContent='未解锁';$('bossName').textContent='苔跳王 · 大团子';
  return false;
 }
 function draw(mode,force=false){
  if(mode==='title'&&!force)return false;
  let o=router.owner();
  if(o===SEA){seaView.draw();return true;}
  if(o===B){moon.draw();veilTint();return true;}
  return false;
 }
 function veilTint(){
  const age=router.arrivalTint();
  if(age==null)return;
  const z=cap(1-age/sea.plan.seam.crossfadeSeconds,0,1);
  if(z<.01)return;
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=z*.20;ctx.fillStyle='#d4dfc4';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();
 }
 function action(n){
  const id=router.owner();
  if(id===SEA)return true;
  if(id===B){edges[n]=true;return true;}
  return n==='tea'; // Morning retains the original E/act tea rules.
 }
 function tryBoard(id,raw){
  if(router.board(id,raw)){e.soundPort();return true;}
  return false;
 }
 function useMorning(o){
  if(o?.id!=='chart')return false;
  const p=morning.position();
  if(!tryBoard(M,p))e.toast('走近金色岸锚，再按「登艇」。',1.5);
  return true;
 }
 function step(dt){
  const old=router.owner(),[x,y]=actions.move();
  router.step(x,y);
  if(old===M)return false;
  if(old===B){
   const a=moon.game.stage('play'),pending=edges;edges=Object.create(null);
   if(pending.use&&tryBoard(B,a)){hud('play');return true;}
   const at=moon.game.context();
   const acts=!!pending.use&&at?.id!=='dock';
   moon.game.step(dt,{x,y,attack:!!pending.atk||actions.attackHeld(),dash:!!pending.roll,act:acts,
      guard:!!pending.guard||actions.guardHeld(),guardEdge:!!pending.guard,tea:!!pending.tea});
   if(moon.game.actors().boardWatch){e.openTide(moon.game);return true;}
  }
  if((hudTick+=dt)>.066||old!==router.owner()){hudTick=0;hud('play');}
  return true;
 }
 function drawChart(c){seaView.chart(c,router.owner());}
 function activeAt(){
  const id=router.owner();
  return id===M?morning.detail():id===B?moon.detail():'+ 连续海面';
 }
 function sound(){
  return book.view().shared.sound;
 }
 function setSound(flag){
  const v=!!flag;settings.apply(v);book.sound(v);
  if(router.owner()===B)moon.game.setSound(v);else persist();
 }
 function adopt(data){
  if(data?.kind==='moon-only'&&router.owner()===B)return false;
  if(!book.adopt(data))return false;
  load();persist();return true;
 }
 function inspect(){
  const o=router.owner(),r=router.state(),a=book.view();
  return deep({router:r,save:a,current:o===M?morning.inspect():o===B?moon.inspect():null,
   geometry:{Y:sea.plan.world.yScale,channel:sea.plan.channel,ports:sea.plan.ports,midpoint:sea.plan.midWater,
      legal:o===SEA&&router.st.mode==='sea'?!sea.blocker(router.st.p.x,router.st.p.y):true},
   checks:{clockOwner:o,offline:true,controls:'single-canvas-hud',unresolvedCenter:sea.canLandCenter(sea.plan.rules).unresolved===true,
     unresolvedGlide:sea.canGlide(sea.plan.rules).unresolved===true},events:auditLog});
 }
 seaView=g.createLinkedSeaView({router,ctx,mini:$('mini').getContext('2d'),viewport,drawHero});
 return Object.freeze({draw,step,hud,action,clearActions:()=>{edges=Object.create(null);},load,persist,activeAt,ready:(id)=>router.proximity(id,id===M?morning.position():moon.game.stage()),useMorning,
   paintLocal,veilTint,drawChart,inspect,surface:router.owner,continueFlag:book.continued,decode:book.decode,adopt,
   saveJSON:()=>JSON.stringify(book.view(),null,2),reset:()=>{book.reset();load();persist();},sound,setSound});
}
g.createConnectedRuntime=createConnectedRuntime;
})(globalThis);
