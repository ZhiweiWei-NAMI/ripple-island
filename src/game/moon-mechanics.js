/* Moon Shell fixed-step local simulation. Independent from the Morning Moss boss handlers. */
(function(G){
'use strict';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), TAU=Math.PI*2;
const unit=(x,y)=>{const n=Math.hypot(x,y);return n>1e-6?[x/n,y/n]:[0,0]};
const ACTOR_R={hero:10,crabking:35,shear:18,clam:20};
const HP={crabking:218,clam:49,shear:54};
const TIME={idle:.48,strut:.42,pinchTell:.70,bubblesTell:.82,tidalWaveTell:.92,
 pinch:.19,bubbles:.24,tidalWave:.35,recovery:.63};
function shaftDistance(x,y,xa,ya,xb,yb,Y){
 const dx=xb-xa,dy=(yb-ya)/Y,u=x-xa,v=(y-ya)/Y,q=dx*dx+dy*dy;
 const t=q>1e-9?clamp((dx*u+dy*v)/q,0,1):0;
 return Math.hypot(u-dx*t,v-dy*t);
}
G.createMoonMechanics=function(map,opt={}){
 const K=G.createMoonShellKernel(map),Y=K.Y,W=map.world,m=map.encounter,TS=map.tide,
   idArena=m.region,fieldPad=map.fieldEncounter.footprint,high=TS.highSec,low=TS.lowSec;
 const event=(k,v={})=>opt.event?.(k,{t:time,...v});
 const pickPin=(id)=>({...K.pin(id),...map.pins[id]});
 const fieldBoard=fieldPad.center, hitRadius=100;
 let time=0,tide,save,p,seen,region,epoch=0,fieldEpoch=10000000,boss=null,field=[],marks=[],shots=[],rings=[],note='',noticeAge=0;
 let hitstop=0,shake=0,boardWatch=false,autosave=.5,inArena=false,inField=false,actionCount=0,steps=0;
 function fresh(){
  return {schema:map.migration.schema,version:1,region:'market',...K.pin('start'),hp:100,tea:2,shards:0,nodes:[],
   bossCleared:false,sealEarned:false,guardUnlocked:false,secretSeen:false,secretOpened:false,tideFound:false,
   tideCacheOpened:false,fieldCleared:false,sound:true,tidePhase:'high',tideRemaining:high,tideEgress:false,usedWait:0};
 }
 const permittedNodes=Object.entries(map.pins).filter(([id,v])=>v.kind==='finite-resource').map(([id])=>id);
 function parse(data){
  if(!data||data.schema!==map.migration.schema||data.version!==1)return null;
  const s=fresh();
  for(const key of ['bossCleared','sealEarned','guardUnlocked','secretSeen','secretOpened','tideFound','tideCacheOpened','fieldCleared','sound','tideEgress'])
   if(typeof data[key]==='boolean')s[key]=data[key];
  // Never mint skill from an inconsistent save progression flag.
  s.sealEarned=s.bossCleared&&s.sealEarned;s.guardUnlocked=s.sealEarned;
  if(Array.isArray(data.nodes))s.nodes=[...new Set(data.nodes.filter(k=>permittedNodes.includes(k)))];
  for(const [key,l,h] of [['hp',1,100],['tea',0,2],['shards',0,999],['usedWait',0,9999]])
   if(Number.isFinite(data[key]))s[key]=Math.floor(clamp(data[key],l,h));
  s.tidePhase=data.tidePhase==='low'?'low':'high';
  s.tideRemaining=Number.isFinite(data.tideRemaining)?clamp(data.tideRemaining,.04,s.tidePhase==='low'?low:high):s.tidePhase==='low'?low:high;
  s.tideEgress=s.tidePhase==='high'&&s.tideEgress;
  const t={branchOpen:s.tidePhase==='low'||s.tideEgress};
  if(Number.isFinite(data.x)&&Number.isFinite(data.y)){
   const pp=K.savePosition(data,t);s.x=pp.x;s.y=pp.y;
  }
  if(!K.legal(s.x,s.y,{branchOpen:true})){Object.assign(s,K.pin('start'));s.tideEgress=false;}
  if(K.legalHigh(s.x,s.y))s.tideEgress=false;
  s.region=K.region(s.x,s.y,{branchOpen:s.tidePhase==='low'||s.tideEgress});
  return s;
 }
 function serialize(){
  return {...save,x:p.x,y:p.y,region,tidePhase:tide.phase,tideRemaining:tide.remaining,tideEgress:tide.egress,nodes:[...save.nodes]};
 }
 function persist(){ opt.persist?.(serialize()); }
 function message(text,count=2.2){note=text;noticeAge=count;opt.toast?.(text);}
 function tideData(phase,remaining,egress,first=false){
  const o={phase,remaining,egress,branchOpen:phase==='low'||egress,blend:phase==='low'?0:1};
  if(!first)o.blend=tide.blend;
  return o;
 }
 function prepare(o){
  save=parse(o)||fresh();
  p={id:'hero',x:save.x,y:save.y,z:0,dirX:.8,dirY:-.6,vx:0,vy:0,moving:0,stamina:100,ifr:.65,regen:0,
     rush:0,dx:0,dy:0,attack:null,cool:0,atkBuffer:0,dashBuffer:0,hurt:0,guard:false};
  tide=tideData(save.tidePhase,save.tideRemaining,save.tideEgress,true);region=K.region(p.x,p.y,tide);
  time=0;steps=0;epoch=0;fieldEpoch=10000000;inArena=K.inArena(p.x,p.y);inField=K.field(p.x,p.y);
  boss=null;field=[];marks=[];shots=[];rings=[];seen=new Set([region]);actionCount=0;hitstop=0;shake=0;
  note='';noticeAge=0;boardWatch=false;autosave=.5;
  event('resume',{x:p.x,y:p.y,region,tide:tide.phase,bossCleared:save.bossCleared});
 }
 function flip(phase,reason){
  const held=phase==='high'&&!K.legalHigh(p.x,p.y)&&K.legal(p.x,p.y,{branchOpen:true});
  tide=tideData(phase,phase==='low'?low:high,held);
  event('tide-flip',{phase,open:tide.branchOpen,egress:tide.egress,reason,x:p.x,y:p.y});
  message(held?'潮水回来了。沿露出的石脊往上退，等你离开再合上。':phase==='low'?'低潮，南侧露出通向隐滩的石脊。':'涨潮，隐滩支路合上。干路不受潮位影响。',3.1);
  persist();
 }
 function waitAtClock(){
  if(!boardWatch||inArena||inField)return false;
  ++save.usedWait;flip(tide.phase==='high'?'low':'high','player-tide-sign');
  boardWatch=false;return true;
 }
 function updateTide(dt){
  tide.remaining-=dt;
  if(tide.remaining<=0)flip(tide.phase==='high'?'low':'high','natural-clock');
  tide.blend+=(+(tide.phase==='high')-tide.blend)*Math.min(1,dt*1.7);
  if(tide.egress&&K.legalHigh(p.x,p.y)){
   tide.egress=false;tide.branchOpen=false;
   event('tide-retreat-close',{x:p.x,y:p.y,legalHigh:true});message('脚已踩回干地，潮路在身后合上。');persist();
  }
 }
 function actor(id,pin,kind,e){
  const s=K.pin(pin);return {id,kind,...s,z:0,r:ACTOR_R[id],hp:HP[id],max:HP[id],phase:'idle',span:.58,age:0,index:0,
    epoch:e,dirX:-.95,dirY:.25,variant:'',hurt:0,side:1,sx:s.x,sy:s.y,tx:s.x,ty:s.y,dead:false,hit:false};
 }
 function arenaPermit(q){return inArena&&boss===q&&!q.dead&&q.epoch===epoch&&K.inArena(p.x,p.y);}
 function fieldPermit(q){return inField&&q.epoch===fieldEpoch&&K.field(p.x,p.y)&&!q.dead&&field.includes(q);}
 const live=q=>q.kind==='boss'?arenaPermit(q):fieldPermit(q);
 const isScopeLive=(n,e)=>(n==='boss'&&e===epoch&&inArena&&boss&&!boss.dead&&K.inArena(p.x,p.y))||
  (n==='field'&&e===fieldEpoch&&inField&&K.field(p.x,p.y));
 function cutOwn(scope){
  const aa=shots.filter(x=>x.scope===scope).length,bb=rings.filter(x=>x.scope===scope).length,cc=marks.filter(x=>x.scope===scope).length;
  shots=shots.filter(x=>x.scope!==scope);rings=rings.filter(x=>x.scope!==scope);marks=marks.filter(x=>x.scope!==scope);
  shake=hitstop=0;
  return {shots:aa,rings:bb,marks:cc};
 }
 function regionMove(){
  const nowArena=K.inArena(p.x,p.y),nowField=K.field(p.x,p.y);
  if(nowArena!==inArena){
   inArena=nowArena;
   if(nowArena){
    epoch++;cutOwn('boss');
    if(!save.bossCleared){
     boss=actor('crabking','boss','boss',epoch);
     event('arena-enter',{epoch,x:p.x,y:p.y,hp:save.hp,tea:save.tea,shards:save.shards,boss:!!boss});
     message('潮壳王！看钳线、看泡口，随时能原路退回。',3.4);
    }else event('arena-cleared-enter',{epoch,x:p.x,y:p.y,hp:save.hp});
   }else{
    const b=boss,own=cutOwn('boss');boss=null;
    event('arena-exit',{epoch,x:p.x,y:p.y,hp:save.hp,tea:save.tea,shards:save.shards,phase:b?.phase||null,
     variant:b?.variant||null,cleared:save.bossCleared,ownedBefore:own,pendingAfter:{shots:0,rings:0,marks:0},
     lastBody:b&&{x:b.x,y:b.y},teleported:false});
    epoch++;message('已退回干路，浪和追击在门内作废。',2);
   }
  }
  if(nowField!==inField){
   inField=nowField;
   if(nowField&&!save.fieldCleared){
    fieldEpoch++;cutOwn('field');
    field=[actor('clam','encounter-clam','field',fieldEpoch),actor('shear','encounter-shear','field',fieldEpoch)];
    event('field-enter',{epoch:fieldEpoch});message('这是可选交手点，原路可退。');
   }else if(!nowField){
    const own=cutOwn('field');field=[];event('field-exit',{epoch:fieldEpoch,own});fieldEpoch++;
   }
  }
  const old=region;region=K.region(p.x,p.y,tide);seen.add(region);
  if(region==='secret')save.secretSeen=true;
  if(region==='tide-hide')save.tideFound=true;
  if(old!==region)event('region',{from:old,to:region,x:p.x,y:p.y,teleported:false,tide:tide.phase,branchOpen:tide.branchOpen,bossActive:!!boss});
 }
 function strike(u,source,scope,e,damage){
  if((scope==='boss'||scope==='field')&&!isScopeLive(scope,e)){
   event('stale-damage-rejected',{scope,epoch:e,source,player:[p.x,p.y]});return false;
  }
  if(p.ifr>0||p.rush>0)return false;
  if(p.guard&&save.guardUnlocked&&p.stamina>9){p.stamina-=9;p.ifr=.22;damage=Math.floor(damage*.3);message('潮盾挡住了浪。');}
  const old=save.hp;save.hp=Math.max(0,old-damage);p.ifr=.68;p.hurt=.27;shake=5;hitstop=.025;
  marks.push({scope,epoch:e,x:p.x,y:p.y,type:'ownHit',age:0,life:.26});
  event('damage',{source,scope,epoch:e,amount:old-save.hp,hp:save.hp,x:p.x,y:p.y});
  if(save.hp===0){
   const aa=inArena?'arena-safe':inField?'encounter-safe':'start';
   const a=K.pin(aa);save.hp=100;p.x=a.x;p.y=a.y;p.vx=p.vy=p.rush=0;p.attack=null;p.cool=0;p.guard=false;p.ifr=1.0;
   // Explicit defeat recovery is the only automatic return.
   regionMove();event('defeat-recover',{pin:aa,x:p.x,y:p.y,tea:save.tea});
   message('退回安全点，可以重新走入挑战。未返还已花茶。',3);persist();
  }
  return true;
 }
 const look=(m,q)=>{const [x,y]=unit(q.x-m.x,(q.y-m.y)/Y);if(x||y){m.dirX=x;m.dirY=y;}};
 function distinctBodyPass(x,y,oldX,oldY){
  for(const q of boss?[boss,...field]:field){
   if(q.dead||!live(q))continue;
   if(q.kind==='boss'&&x<m.retreatBuffer.untilX&&K.insideMouth(y,p.id==='hero'?W.playerRadius:0))continue;
   const n=K.d({x,y},q),before=K.d({x:oldX,y:oldY},q);
   if(n<q.r+W.playerRadius&&n<before-1e-5)return false;
  }
  return true;
 }
 function safeBody(q,x,y){
  const old={x:q.x,y:q.y};
  q.x=x;q.y=y;
  if(q.kind==='boss')K.boundBoss(q,q.r);else{
   const [fx,fy]=fieldBoard,len=K.d(q,{x:fx,y:fy}),k=len?Math.min(1,(fieldPad.radiusGround-q.r)/len):1;
   q.x=fx+(q.x-fx)*k;q.y=fy+(q.y-fy)*k;
  }
  if(K.d(p,q)<q.r+W.playerRadius&&K.d(p,q)<K.d(p,old)-1e-5){q.x=old.x;q.y=old.y;}
 }
 function pauseAt(q,k,dur){q.phase=k;q.age=0;q.span=dur;q.hit=false;}
 function preTell(q,k){
  q.variant=k;look(q,p);q.sx=q.x;q.sy=q.y;
  const target={x:p.x,y:p.y};
  if(k==='pinch'){
   const maxRun=q.kind==='boss'?126:60,L=K.d(q,target);
   target.x=q.x+q.dirX*Math.min(L,maxRun);target.y=q.y+q.dirY*Math.min(L,maxRun)*Y;
   if(q.kind==='boss')K.boundBoss(target,q.r);else{
    const [fx,fy]=fieldBoard,len=K.d(target,{x:fx,y:fy});
    if(len>fieldPad.radiusGround-q.r){
     const k=(fieldPad.radiusGround-q.r)/len;target.x=fx+(target.x-fx)*k;target.y=fy+(target.y-fy)*k;
    }
   }
  }
  q.tx=target.x;q.ty=target.y;
  const cadence=(q.kind==='boss'&&q.hp<q.max*.45)?.83:1;
  const tell=k==='pinch'?TIME.pinchTell:k==='bubbles'?TIME.bubblesTell:TIME.tidalWaveTell;
  pauseAt(q,'windup',tell*cadence);
  event('telegraph',{id:q.id,scope:q.kind,epoch:q.epoch,variant:k,x:q.x,y:q.y,tx:q.tx,ty:q.ty,span:q.span});
 }
 function makeShots(q){
  const spread=q.kind==='boss'?[-.27,-.135,0,.135,.27]:[0];
  const angle=Math.atan2(q.dirY,q.dirX),speed=q.kind==='boss'?161:126;
  for(const a of spread){
   const dx=Math.cos(angle+a),dy=Math.sin(angle+a);
   const r=q.kind==='boss'?9:8;
   const x=q.x+dx*(q.r*.50),y=q.y+dy*(q.r*.50)*Y;
   if(!qBorder(x,y,0,q.kind))continue;
   shots.push({scope:q.kind,epoch:q.epoch,x,y,vx:dx*speed,vy:dy*speed,r,age:0,life:q.kind==='boss'?1.9:1.2});
  }
  event('projectile-spawn',{epoch:q.epoch,scope:q.kind,variant:q.variant,count:shots.filter(n=>n.epoch===q.epoch).length});
 }
 function attackStep(q,k){
  q.sx=q.x;q.sy=q.y;
  pauseAt(q,'commit',TIME[k]);
  if(k==='bubbles')makeShots(q);
  if(k==='tidalWave'){
   rings.push({scope:q.kind,epoch:q.epoch,x:q.x,y:q.y,r:10,age:0,life:.78,hit:false,max:hitRadius});
   marks.push({scope:q.kind,epoch:q.epoch,x:q.x,y:q.y,type:'wave',age:0,life:.55});
   shake=4;event('wave-spawn',{x:q.x,y:q.y,epoch:q.epoch,scope:q.kind,maxRadius:hitRadius});
  }
  opt.audio?.(k);
 }
 function tickFighter(q,dt){
  if(!live(q))return;
  q.age+=dt;q.hurt=Math.max(0,q.hurt-dt);
  if(q.phase==='idle'&&q.age>=q.span){look(q,p);q.side=q.index%2?1:-1;pauseAt(q,'strut',TIME.strut);}
  if(q.phase==='strut'){
   look(q,p);
   const d=K.d(q,p),pace=q.kind==='boss'?65:44;
   if(d>92||q.kind==='field'){
    const [vx,vy]=unit(q.dirX*.78+q.dirY*q.side*.54,q.dirY*.78-q.dirX*q.side*.54);
    safeBody(q,q.x+vx*pace*dt,q.y+vy*pace*dt*Y);
   }else if(q.kind==='boss'&&d>q.r+14){
    safeBody(q,q.x+q.dirY*q.side*pace*.55*dt,q.y-q.dirX*q.side*pace*.55*dt*Y);
   }
   if(q.age>=q.span)preTell(q,q.kind==='boss'?['pinch','bubbles','tidalWave'][q.index%3]:q.id==='clam'?'bubbles':'pinch');
  }else if(q.phase==='windup'&&q.age>=q.span){
   if(live(q))attackStep(q,q.variant);
  }else if(q.phase==='commit'){
   if(q.variant==='pinch'){
    const t=clamp(q.age/q.span,0,1),x=q.sx+(q.tx-q.sx)*t,y=q.sy+(q.ty-q.sy)*t;
    safeBody(q,x,y);
    if(!q.hit&&K.d(p,q)<q.r+W.playerRadius+17&&live(q))
     q.hit=strike(q,'pincer',q.kind,q.epoch,q.kind==='boss'?15:11);
    if(t>.68&&!q.flared){q.flared=true;marks.push({scope:q.kind,epoch:q.epoch,x:q.x,y:q.y,type:'pincer',age:0,life:.20});}
   }
   if(q.age>=q.span){q.flared=false;pauseAt(q,'recover',TIME.recovery);}
  }else if(q.phase==='recover'&&q.age>=q.span){
   q.index++;pauseAt(q,'idle',TIME.idle);
   if(q.kind==='boss'&&q.index%3===0)event('vulnerable-seam',{epoch:q.epoch});
  }
 }
 function qBorder(x,y,r,scope){
  if(scope==='boss')return K.within(x,y,r);
  const [a,b]=fieldBoard;return K.d({x,y},{x:a,y:b})<=fieldPad.radiusGround-r;
 }
 function updateVolume(dt){
  for(const e of shots){
   if(!isScopeLive(e.scope,e.epoch)){e.dead=true;continue;}
   e.age+=dt;const x=e.x+e.vx*dt,y=e.y+e.vy*dt*Y;
   if(!qBorder(x,y,e.r,e.scope)||e.age>=e.life){e.dead=true;continue;}
   if(shaftDistance(p.x,p.y,e.x,e.y,x,y,Y)<e.r+W.playerRadius&&strike(e,'bubble',e.scope,e.epoch,9))e.dead=true;
   e.x=x;e.y=y;
  }
  shots=shots.filter(e=>!e.dead&&isScopeLive(e.scope,e.epoch));
  for(const e of rings){
   if(!isScopeLive(e.scope,e.epoch)){e.dead=true;continue;}
   const old=e.r;e.age+=dt;
   e.r=clamp(10+(e.max-10)*e.age/.55,10,e.max);
   const ds=K.d(p,e);
   if(!e.hit&&ds<=e.r+10&&ds>=old-12&&strike(e,'tidal-wave',e.scope,e.epoch,14))e.hit=true;
  }
  rings=rings.filter(e=>!e.dead&&e.age<e.life&&isScopeLive(e.scope,e.epoch));
  marks=marks.filter(e=>{e.age+=dt;return e.age<e.life&&(e.scope==='main'||(e.type==='defeat'&&inArena)||isScopeLive(e.scope,e.epoch));});
 }
 function kill(q){
  q.dead=true;q.hp=0;
  if(q.kind==='boss'){
   save.bossCleared=true;cutOwn('boss');
   marks.push({scope:'boss',epoch,x:q.x,y:q.y,type:'defeat',age:0,life:.68});
   event('boss-clear',{epoch,x:p.x,y:p.y,shards:save.shards,sealEarned:save.sealEarned});
   message('潮壳王退下了。场内拾取月贝钥印，可学临时潮盾。',4.4);persist();
  }else if(field.every(n=>n.dead)){
   save.fieldCleared=true;cutOwn('field');save.shards+=4;
   event('field-clear',{epoch:fieldEpoch,loot:4});message('练习地安静了。获得 4 涟漪晶。');persist();
  }
 }
 function playerHit(){
  const a=p.attack;if(!a||a.hit)return;
  a.hit=true;
  const candidates=(boss?[boss,...field]:field).filter(live);
  for(const n of candidates){
   const d=K.d(p,n),[vx,vy]=unit(n.x-p.x,(n.y-p.y)/Y);
   if(d>n.r+69||vx*a.dirX+vy*a.dirY<.38)continue;
   const dmg=n.phase==='recover'&&n.variant==='tidalWave'?34:25;
   n.hp=Math.max(0,n.hp-dmg);n.hurt=.26;hitstop=.033;shake=3.3;
   marks.push({scope:n.kind,epoch:n.epoch,x:n.x,y:n.y,type:'hit',age:0,life:.20});
   event('player-hit',{id:n.id,scope:n.kind,epoch:n.epoch,dmg,hp:n.hp,x:n.x,y:n.y});
   if(n.hp===0)kill(n);
  }
  opt.audio?.('hit');
 }
 const display=(id,z)=>{
  if(z.kind==='finite-resource')return save.nodes.includes(id)?null:'采月贝母';
  if(id==='tide-clock')return '看潮牌／候潮';
  if(id==='frog')return '和发呆青蛙说话';
  if(id==='far-bronze-bell')return '敲远端铜铃';
  if(id==='fish-rod')return '查看半埋钓竿';
  if(id==='wet-pocket')return '看退潮石脊方向';
  if(id==='secret-box')return save.secretOpened?null:'打开贝背宝箱';
  if(id==='low-cache')return save.tideCacheOpened||!tide.branchOpen||tide.egress?null:'收潮汐暗袋';
  if(id==='seal')return save.bossCleared&&!save.sealEarned&&inArena?'拾月贝钥印':null;
  if(id==='dock')return '看本地码头说明';
  return null;
 };
 function context(){
  let best=null,D=57;
  for(const [id,z] of Object.entries(map.pins)){
   const text=display(id,z);if(!text)continue;
   if((id==='secret-box'&&region!=='secret')||(id==='low-cache'&&region!=='tide-hide'))continue;
   const o=K.pin(id),d=K.d(o,p);if(d<D){D=d;best={id,text,...o};}
  }
  return best;
 }
 function interact(){
  const z=context();if(!z)return false;
  const id=z.id;
  if(permittedNodes.includes(id)){
   save.nodes.push(id);save.shards+=2;message('采到月贝母（测试：+2 涟漪晶）。',2.2);persist();
  }else if(id==='tide-clock')boardWatch=true;
  else if(id==='frog')message('青蛙瞇了一眼：顺着高石总能回集市，潮退再往南看。',4);
  else if(id==='far-bronze-bell'){opt.audio?.('bell');message('铜铃回声从巨贝背坡折回。向洞后找折纸梯。',3.5);}
  else if(id==='fish-rod')message('钓竿半埋在沙里。右侧是去斗场的支路，不是回岛必经。',4);
  else if(id==='wet-pocket')message('南坡末端有石脊。看潮牌候到低潮就能走过去。',3.6);
  else if(id==='dock')message('这里是月贝本地试玩入口。船和离岛航线未连接。',4);
  else if(id==='secret-box'){
   save.secretOpened=true;save.shards+=4;event('shell-box-open',{tide:tide.phase,x:p.x,y:p.y});
   message('贝背宝箱已开：4 涟漪晶（临时值）。',3);persist();
  }else if(id==='low-cache'){
   save.tideCacheOpened=true;save.shards+=5;event('tide-cache-open',{tide:tide.phase,x:p.x,y:p.y});
   message('低潮暗袋已收：5 涟漪晶。',3);persist();
  }else if(id==='seal'){
   save.sealEarned=true;save.guardUnlocked=true;save.shards+=8;
   event('local-seal-awarded',{epoch,shards:save.shards,x:p.x,y:p.y});message('月贝钥印与临时潮盾已获得。未解锁或出航到别岛。',4.2);persist();
  }
  return true;
 }
 function step(dt,inpt={}){
  if(boardWatch)return; // Each dialog pauses the same world clock as the pause pane.
  time+=dt;steps++;noticeAge=Math.max(0,noticeAge-dt);
  const ix=inpt.x||0,iy=inpt.y||0,[mx,my]=unit(ix,iy),magnitude=clamp(Math.hypot(ix,iy),0,1);
  p.cool=Math.max(0,p.cool-dt);p.ifr=Math.max(0,p.ifr-dt);p.hurt=Math.max(0,p.hurt-dt);
  p.atkBuffer=inpt.attack?.13:Math.max(0,p.atkBuffer-dt);p.dashBuffer=inpt.dash?.12:Math.max(0,p.dashBuffer-dt);
  if(inpt.attack)actionCount++;
  p.guard=!!inpt.guard&&save.guardUnlocked&&p.stamina>8&&!p.rush;
  if(inpt.guard&&!save.guardUnlocked&&inpt.guardEdge)message('潮盾未获得。可用闪避越开浪口。');
  if(mx||my){p.dirX=mx;p.dirY=my;}
  if(p.dashBuffer&&p.rush<=0&&p.stamina>=22&&(!p.attack||p.attack.t>.095)){
   p.rush=.22;p.ifs=.19;p.stamina-=22;p.regen=.52;p.dx=mx||my?mx:p.dirX;p.dy=mx||my?my:p.dirY;
   p.dashBuffer=0;p.attack=null;event('dodge',{x:p.x,y:p.y,stamina:p.stamina});opt.audio?.('dash');
  }
  if(p.atkBuffer&&p.cool<=0&&!p.attack&&p.rush<=0){
   p.attack={t:0,span:.29,dirX:p.dirX,dirY:p.dirY,hit:false};p.cool=.32;p.atkBuffer=0;opt.audio?.('slash');
  }
  const speed=p.guard?.48:p.attack?.72:1;
  const vx=p.rush>0?p.dx*328:mx*magnitude*W.walkSpeed*speed,
        vy=p.rush>0?p.dy*328:my*magnitude*W.walkSpeed*speed;
  const oldX=p.x,oldY=p.y;
  const u=K.movePlayer(p,p.x+vx*dt,p.y+vy*Y*dt,tide,distinctBodyPass);
  p.vx=u.dx/dt;p.vy=u.dy/dt/Y;p.moving=clamp(Math.hypot(p.vx,p.vy)/W.walkSpeed,0,1);
  p.rush=Math.max(0,p.rush-dt);
  if(p.regen>0)p.regen-=dt;else if(!p.guard)p.stamina=Math.min(100,p.stamina+33*dt);
  if(p.rush>0&&steps%3===0){
   marks.push({scope:inArena?'boss':inField?'field':'main',epoch:inArena?epoch:inField?fieldEpoch:0,
    x:oldX,y:oldY,age:0,life:.24,type:'dash'});
  }
  // Critical ordering: movement crossed the boundary => invalidate attack owners before ticking enemies/effects.
  regionMove();updateTide(dt);
  if(p.attack){
   p.attack.t+=dt;
   if(p.attack.t>=.112)playerHit();
   if(p.attack.t>=p.attack.span)p.attack=null;
  }
  const drankInstead=inpt.act&&!context();
  if((inpt.tea||drankInstead)&&save.tea>0&&save.hp<94&&!p.rush){
   save.tea--;save.hp=clamp(save.hp+35,0,100);message('喝一口海盐茶（+35）。');persist();opt.audio?.('bell');
  }
  if(inpt.act&&!drankInstead)interact();
  if(boss&&arenaPermit(boss)){
   tickFighter(boss,dt);
   event('boss-tick',{epoch:boss.epoch,phase:boss.phase,variant:boss.variant,x:boss.x,y:boss.y,tx:boss.tx,ty:boss.ty,inside:K.bodyInArena(boss.x,boss.y),playerIn:inArena});
  }
  for(const n of field)if(fieldPermit(n))tickFighter(n,dt);
  updateVolume(dt);hitstop=Math.max(0,hitstop-dt);shake=Math.max(0,shake-dt*13);
  if(time>autosave){autosave=time+1.4;persist();}
 }
 function stage(mode='play'){
  const remaining=Math.max(0,tide.remaining);
  return {t:time,x:p.x,y:p.y,region,mode,seen:[...seen],dirX:p.dirX,dirY:p.dirY,hp:save.hp,maxHp:100,tea:save.tea,shards:save.shards,
   bossActive:!!(boss&&!boss.dead),bossCleared:save.bossCleared,sealEarned:save.sealEarned,guardUnlocked:save.guardUnlocked,
   secretSeen:save.secretSeen,secretFound:save.secretSeen,secretOpened:save.secretOpened,tideFound:save.tideFound,tideCacheOpened:save.tideCacheOpened,
   fieldActive:field.some(n=>!n.dead)&&inField,fieldCleared:save.fieldCleared,spentNodes:[...save.nodes],epoch,stamina:p.stamina,
   tide:{...tide,open:tide.branchOpen,remainingSec:remaining,remaining,level:tide.blend,area:TS.area,usedWait:save.usedWait}};
 }
 function actors(){
  const player={...p,phase:p.attack?'attack':p.rush?'dash':p.guard?'guard':'idle',action:p.hurt?'hit':p.attack?'attack':p.rush?'dodge':p.guard?'guard':p.moving>0?'move':'idle',
   actionProgress:p.attack?clamp(p.attack.t/p.attack.span,0,1):0,phaseProgress:0,variant:'',powered:save.guardUnlocked};
  const enemies=(boss?[boss,...field]:field).filter(q=>!q.dead).map(q=>({...q,
   action:q.hurt>0?'hit':q.phase==='windup'?'telegraph':q.phase==='commit'?'attack':q.phase==='strut'?'move':q.phase,
   phaseProgress:clamp(q.age/q.span,0,1),actionProgress:clamp(q.age/q.span,0,1),powered:q.hp<q.max*.45}));
  return {player,enemies,shots,rings,marks,shake,hitstop,time,notice:noticeAge?note:'',boardWatch,arena:inArena,field:inField,context:context(),steps,actionCount};
 }
 function consumeBoard(){boardWatch=false;}
 prepare(opt.saved);
 return {K,step,stage,actors,fresh,parse,prepare,waitAtClock,consumeBoard,persist,serialize,context,setSound(on){save.sound=!!on;persist();}};
};
})(globalThis);
