/* The game consumes one input sample per 60Hz tick. It has no DOM or clock access. */
(function(G){
'use strict';
const DT=1/60, HP=100, STA=100, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), finite=(v,k)=>Number.isFinite(v)?v:k;
const from=([x,y])=>({x,y}), vec=(x,y)=>({x,y}), L2=(x,y)=>Math.hypot(x,y);
function dir(x,y,fx=0,fy=1){const n=L2(x,y);return n>.0001?{x:x/n,y:y/n}:{x:fx,y:fy};}
function createPurpleBellMechanics(L,Q,opts={}){
 const K=G.createPurpleGeometry(L,Q.portal),Y=K.Y,F=L.interior.fieldEncounter.footprint,BR=Q.boss,zone=L.interior.encounter.zone,
  bossHome=K.closed.pin('boss'),dock=K.outside.pin('dock'),safe=K.closed.pin('arena-safe'),npcPin=K.closed.pin('npc'),
  knobs=Q.bells.order,pin=id=>K.closed.pin(id),contact=(a,b)=>K.closed.d(a,b);
 const flagsTemplate={bellsSolved:false,wallOpen:false,boxOpened:false,oreSpent:false,bossCleared:false,fieldCleared:false,sound:true};
 let flags, surface, hero, tick, seen, B,Fd,portal,bells,transient,stats,message,hurtUntil,flashUntil,feedback,events;
 let nextEpoch=0;
 const hint=(s,n=220)=>{message={s,until:tick+n};};
 const sound=n=>opts.audio?.(n);
 function emit(type,data={}){
  const ev={type,tick,...data};if(events.length>=32)events.shift();events.push(ev);opts.event?.(ev);
 }
 function parse(s){
  if(!s||s.schema!==Q.save.schema||!['outside','interior'].includes(s.surface)||!Number.isFinite(s.x)||!Number.isFinite(s.y))return null;
  const f={};
  for(const k of Object.keys(flagsTemplate))f[k]=k==='sound'?s.flags?.[k]!==false:s.flags?.[k]===true;
  f.bellsSolved||=f.wallOpen;f.wallOpen||=f.boxOpened;f.bellsSolved||=f.wallOpen;
  const K0=K.forSurface(s.surface,f.wallOpen),point={x:s.x,y:s.y};
  let where=s.surface;
  if(!K0.walkable(point.x,point.y)){
   if(where==='interior')Object.assign(point,from(L.interior.regions.vestibule.anchor));
   else Object.assign(point,dock);
  }
  if(where==='interior'&&K0.inArena(point.x,point.y)&&!f.bossCleared)Object.assign(point,safe);
  if(where==='interior'&&K0.padContains('optional-hunt',point.x,point.y)&&!f.fieldCleared)Object.assign(point,from(L.interior.corridors.find(e=>e.b==='optional-hunt').mouthA));
  const d=dir(finite(s.dirX,0),finite(s.dirY,-1),0,-1);
  return {schema:Q.save.schema,surface:where,...point,dirX:d.x,dirY:d.y,hp:clamp(finite(s.hp,HP),1,HP),
   stamina:clamp(finite(s.stamina,STA),0,STA),tea:Math.floor(clamp(finite(s.tea,2),0,2)), flags:f};
 }
 function serialize(){
  const pos={x:hero.x,y:hero.y};
  if(surface==='interior'&&B?.active&&!flags.bossCleared)Object.assign(pos,safe);
  if(surface==='interior'&&Fd?.active&&!flags.fieldCleared)Object.assign(pos,from(L.interior.corridors.find(e=>e.b==='optional-hunt').mouthA));
  return {schema:Q.save.schema,surface,...pos,dirX:hero.dirX,dirY:hero.dirY,hp:hero.hp,stamina:hero.stamina,tea:hero.tea,flags:{...flags}};
 }
 function persist(){opts.persist?.(serialize());}
 function prepare(raw){
  const save=parse(raw),s=save||{surface:'outside',...dock,dirX:0,dirY:-1,hp:HP,stamina:STA,tea:2,flags:flagsTemplate};
  flags={...s.flags};surface=s.surface;
  hero={x:s.x,y:s.y,dirX:s.dirX,dirY:s.dirY,hp:s.hp,stamina:s.stamina,tea:s.tea,z:0,vx:0,vy:0,speed:0,
    atk:0,atkBuffer:0,chain:0,lastAtk:0,dash:0,inv:0,guard:false,guardSince:-999,swing:0,heavy:false};
  tick=0;seen=new Set();B=null;Fd=null;portal=null;transient=[];message={s:'',until:0};flashUntil=hurtUntil=0;feedback={attackHit:0,riposte:0};
  bells={step:flags.bellsSolved?3:0,last:null,until:0,hinted:false};events=[];
  stats={attacks:0,dashes:0,guardToggles:0,acts:0,tea:0,damage:0,transfers:0,bossEntries:0,arenaExits:0,awards:0,regularHits:0,weakHits:0,blocked:0,totalWalk:0};
 }
 function surfaceK(){return K.forSurface(surface,flags.wallOpen);}
 function fieldContains(p,r=0){return contact(p,from(F.center))<=F.radiusGround-r+1e-6;}
 function beginBoss(){
  if(B?.active||flags.bossCleared)return;
  B={active:true,epoch:++nextEpoch,enteredTick:tick,hp:BR.maxHp,...bossHome,face:vec(0,1),
   phase:'chase',since:tick,dur:32,variant:'ring',attackNo:0,fx:[],hurt:0,defeated:false};
  stats.bossEntries++;emit('encounter-start',{id:'greatbell',epoch:B.epoch,x:hero.x,y:hero.y});
  hint('从钟声侧面绕过去，等金色裂纹露出来。');
 }
 function exitBoss(why){
  if(!B?.active)return;
  const fromPhase=B.phase, clearedEffects=B.fx.length;
  B.active=false;B.fx.length=0;B.phase='off';B.hurt=0;feedback.riposte=0;
  transient=transient.filter(a=>a.scope!=='boss');if(why==='walk')stats.arenaExits++;
  emit('encounter-end',{id:'greatbell',epoch:B.epoch,reason:why,fromPhase,clearedEffects,hp:hero.hp,x:hero.x,y:hero.y});
 }
 function beginField(){
  if(Fd?.active||flags.fieldCleared)return;
  Fd={active:true,epoch:++nextEpoch,enteredTick:tick,fx:[],actors:L.interior.fieldEncounter.spawnIds.map((id,i)=>{
   const q=L.interior.pins[id];return {id:q.actorId,...from(q.xy),dirX:0,dirY:1,phase:'chase',since:tick,dur:22+i*31,
    hp:i===0?36:28,r:i===0?13:12,hurt:0};
  })};
  emit('field-start',{epoch:Fd.epoch});
 }
 function exitField(){
  if(!Fd?.active)return;
  Fd.active=false;Fd.fx.length=0;transient=transient.filter(a=>a.scope!=='field');emit('field-end',{epoch:Fd.epoch});
 }
 function bodyLegal(x,y,ax,ay){
  const p={x,y},prev={x:ax,y:ay};
  if(B?.active&&surface==='interior'&&surfaceK().inArena(x,y)){
   const z=L.interior.encounter.bodyRadius+K.R;
   if(!(contact(p,B)>=z-1e-5||contact(p,B)>contact(prev,B)+1e-5))return false;
  }
  if(Fd?.active&&surface==='interior'&&fieldContains(p)){
   for(const b of Fd.actors)if(b.hp>0&&contact(p,b)<b.r+K.R-1e-5&&contact(p,b)<=contact(prev,b)+1e-5)return false;
  }
  return true;
 }
 function audioBell(id){sound(Q.bells.pitch[id]);}
 function nearby(){
  const visible=surface==='interior'?['big-chime','mid-chime','small-chime','npc','secret-wall','ore','optional-box','seal']:['dock','wind-sign','bell-rail'];
  const candidates=[];
  for(const id of visible){
   if(id==='optional-box'&&(!flags.wallOpen||flags.boxOpened)||id==='ore'&&flags.oreSpent||id==='seal'&&!flags.bossCleared)continue;
   const p=K.forSurface(surface,flags.wallOpen).pin(id),d=contact(hero,p);
   if(d>(knobs.includes(id)?26:37))continue;
   candidates.push({id,p,d});
  }
  candidates.sort((a,b)=>a.d-b.d);return candidates[0]||null;
 }
 function interact(){
  const n=nearby();stats.acts++;if(!n)return;
  const {id}=n;
  if(knobs.includes(id)){
   bells.last=id;bells.until=tick+Q.bells.pulseTicks;audioBell(id);
   if(!flags.bellsSolved){
    if(id===knobs[bells.step])bells.step++;
    else bells.step=id===knobs[0]?1:0;
    if(bells.step===3){flags.bellsSolved=true;hint('三声合上了。回声里，暖白纸折轻轻动了一下。');persist();}
   }
   emit('chime-struck',{chime:id,step:bells.step,frequencyHz:Q.bells.pitch[id],pitch:Q.bells.pitch[id],solved:flags.bellsSolved});return;
  }
  if(id==='npc'){bells.hinted=true;hint('钟壳兽：咚，叮，铛！先敲最大的，蹦到最小的，最后回中间。');emit('hint',{id});return;}
  if(id==='secret-wall'){
   bells.hinted=true;
   if(flags.wallOpen){hint('暖白纸门已经折开。');return;}
   if(!flags.bellsSolved){hint('冷石封死；暖白折痕正在等三声回响。');emit('paper-wall-cold');return;}
   flags.wallOpen=true;hint('暖白折墙展开了。可以沿里面的小路走。');emit('paper-wall-changed',{open:true});sound('paper');persist();return;
  }
  if(id==='optional-box'){flags.boxOpened=true;hint('纸匣打开：紫钟蜂糖罐。');emit('finite-paid',{id:'optional-box',reward:'紫钟蜂糖罐'});persist();return;}
  if(id==='ore'){flags.oreSpent=true;hint('拾到一块紫音晶。这个矿点不会刷新。');emit('finite-paid',{id:'ore',reward:'紫音晶'});persist();return;}
  if(id==='seal'){hint('已获得紫钟钥印与破壳重击。');return;}
  if(id==='wind-sign'){hint('上回廊和石阶都能走。地宫从北向石拱直接步入，不用按键。');return;}
  if(id==='bell-rail'){hint('高处有风。顺这条路回去，可以从西边下石阶。');return;}
  if(id==='dock')hint('此本地试玩只含紫钟外岛和地宫，没有跨岛航行。');
 }
 function maybeMove(input){
  const sx=clamp(finite(input.x,0),-1,1),sy=clamp(finite(input.y,0),-1,1);
  const analog=Math.min(1,L2(sx,sy)),m=analog>=.07?analog:0,ux=m?sx:0,uy=m?sy:0,moveDir=dir(ux,uy,hero.dirX,hero.dirY);
  if(input.guardEdge||input.guard&&!hero.guard){hero.guardSince=tick;stats.guardToggles++;}
  hero.guard=!!input.guard&&hero.stamina>0&&!hero.dash;
  if(input.tea&&hero.tea>0&&hero.hp<HP){hero.hp=Math.min(HP,hero.hp+36);hero.tea--;stats.tea++;sound('tea');persist();}
  if(input.attack)hero.atkBuffer=8;else hero.atkBuffer=Math.max(0,hero.atkBuffer-1);
  if(input.dash&&!hero.dash&&hero.stamina>=24){
   hero.dash=11;hero.inv=14;hero.atk=hero.atkBuffer=0;hero.guard=false;hero.stamina-=24;
   hero.dirX=moveDir.x;hero.dirY=moveDir.y;stats.dashes++;sound('dash');
   emit('hero-dodge',{x:hero.x,y:hero.y});
  }
  if(!hero.dash&&!hero.atk&&hero.atkBuffer){
   hero.chain=tick-hero.lastAtk<40?(hero.chain+1)%3:0;
   hero.atk=flags.bossCleared&&hero.guard&&hero.stamina>=17?25:19;hero.heavy=hero.atk===25;hero.swing=hero.atk;
   if(hero.heavy)hero.stamina-=17;
   hero.atkBuffer=0;hero.lastAtk=tick;hero.dirX=moveDir.x;hero.dirY=moveDir.y;stats.attacks++;
   sound('slash');emit('hero-attack',{x:hero.x,y:hero.y,variant:hero.heavy?'heavy':'slant',chain:hero.chain});
  }else if(!hero.atk&&!hero.dash&&m>.07){hero.dirX=moveDir.x;hero.dirY=moveDir.y;}
  const v=L[surface].world.walkSpeed*(hero.guard?.68:(hero.atk?.76:1)),ease=m>.07?.50:.72;
  hero.vx+=(moveDir.x*m*v-hero.vx)*ease;
  hero.vy+=(moveDir.y*m*v-hero.vy)*ease;
  if(m<.07&&L2(hero.vx,hero.vy)<4)hero.vx=hero.vy=0;
  let vx=hero.dash?hero.dirX*365:hero.vx,vy=hero.dash?hero.dirY*365:hero.vy;
  if(hero.atk&&hero.swing-hero.atk<4){vx+=hero.dirX*37;vy+=hero.dirY*37;}
  const prev={x:hero.x,y:hero.y},oldSurface=surface;
  const r=K.walk(surface,hero,vx*DT,vy*DT*Y,{wallOpen:flags.wallOpen,obstacle:bodyLegal});
  surface=r.surface;
  if(r.transfer){
   const a=r.transfer;
   portal={start:tick,direction:a.forwards,fromSurface:a.surface,toSurface:a.to,fromFoot:a.crossFrom,toFoot:a.crossTo,
    fromPin:K.doors[a.surface].id,toPin:K.doors[a.to].id,facing:[hero.dirX,hero.dirY]};
   stats.transfers++;emit('portal-crossed',{...portal,durationTicks:Q.portal.transitionTicks,
    footEnd:[hero.x,hero.y],relative:a.offset});
   exitBoss('surface');exitField();persist();sound('paper');
  }
  const walked=r.chunks.reduce((z,q)=>z+contact(from(q.a),from(q.b)),0);
  hero.speed=walked/DT;stats.totalWalk+=walked;
  if(hero.inv)hero.inv--;
  if(hero.dash){hero.dash--;hero.z=Math.sin((11-hero.dash)*Math.PI/11)*3.8;
   if(tick%3===0)transient.push({kind:'trail',scope:'hero',x:hero.x,y:hero.y,born:tick,end:tick+10,surface});}
  else hero.z=0;
  if(!hero.guard&&!hero.dash)hero.stamina=clamp(hero.stamina+22*DT,0,STA);
  else if(hero.guard)hero.stamina=Math.max(0,hero.stamina-7.5*DT);
  // End or enter before updating any pending hit. Body-centre crossing is real,
  // not classified by room cards or x-nearest pins; damage uses full footprint.
  if(surface==='interior'){
   const A=surfaceK(),was=oldSurface==='interior'&&A.inArena(prev.x,prev.y),now=A.inArena(hero.x,hero.y);
   const changeX=(prev.x<zone[0]&&hero.x>=zone[0])||(prev.x>=zone[0]&&hero.x<zone[0]);
   if(was&&!now)exitBoss('walk');
   else if(!was&&now&&changeX)beginBoss();
   const inOld=oldSurface==='interior'&&fieldContains(prev),inNew=fieldContains(hero);
   if(inOld&&!inNew)exitField();else if(!inOld&&inNew)beginField();
  }
 }
 function faceAim(b){return dir(hero.x-b.x,(hero.y-b.y)/Y,b.face?.x||0,b.face?.y||1);}
 function weakPoint(b){return {x:b.x-b.face.x*BR.weakDistance,y:b.y-b.face.y*BR.weakDistance*Y};}
 function weakOpen(b){return b.phase==='recover'&&tick-b.since>4;}
 function setBoss(phase,dur){B.phase=phase;B.since=tick;B.dur=dur;}
 function hurtHero(amount,scope,epoch,fx){
  const live=scope==='boss'?B:Fd,inside=surface==='interior'&&(scope==='boss'?surfaceK().inArena(hero.x,hero.y,K.R):fieldContains(hero,K.R));
  if(!live?.active||live.epoch!==epoch||!inside||hero.inv||tick<hurtUntil)return false;
  let hp=amount,name='body';
  if(hero.guard&&hero.stamina>=7){
   const parry=tick-hero.guardSince<=10;
   hero.stamina-=parry?7:14;hp=parry?0:Math.ceil(amount*.22);name=parry?'parry':'guard';stats.blocked++;
   sound('block');emit('hero-block',{scope,epoch,parry,amount:hp,x:hero.x,y:hero.y});
   if(parry&&scope==='boss'){
    feedback.riposte=tick+30;
    setBoss('recover',112);
    for(const z of B.fx)z.cancel=true;
   }
  }
  if(hp){
   hero.hp=Math.max(0,hero.hp-hp);stats.damage+=hp;hurtUntil=tick+29;flashUntil=tick+8;
   sound('hit');emit('hero-hit',{scope,epoch,amount:hp,from:fx.kind,x:hero.x,y:hero.y});
  }
  if(hero.hp<=0){
   exitBoss('defeat');exitField();
   Object.assign(hero,scope==='boss'?safe:from(L.interior.corridors.find(e=>e.b==='optional-hunt').mouthA));
   hero.vx=hero.vy=hero.atk=hero.dash=0;hero.hp=HP;hero.stamina=STA;hero.inv=45;flashUntil=tick+15;
   emit('hero-recover',{scope,x:hero.x,y:hero.y});hint('退回安全的地方了。可以换一条路，也可以回来再试。');persist();
  }
  return name;
 }
 function hitFx(fx,scope){
  if(fx.cancel||fx.hit||tick<fx.live||tick>=fx.end)return;
  const D=contact(hero,fx),progress=(tick-fx.live)/Math.max(1,fx.end-fx.live);
  const doesHit=fx.kind==='ring'?Math.abs(D-(12+fx.r*progress))<=fx.band+K.R*.5:D<=fx.r+K.R*.55;
  if(doesHit){
   // One resolution per marker, including an i-frame. Exit invalidates the
   // entire queue in maybeMove before this block runs.
   fx.hit=true;hurtHero(fx.kind==='ring'?22:fx.kind==='pulse'?17:13,scope,fx.epoch,fx);
  }
 }
 function stepBoss(){
  if(!B?.active)return;
  const a=tick-B.since;
  if(B.phase==='chase'){
   const aim=faceAim(B),d=contact(hero,B);
   if(d>BR.standOff){
    const move=dir(hero.x-B.x,(hero.y-B.y)/Y),K0=surfaceK();
    const n=K0.boundBoss({x:B.x+move.x*BR.speed*DT,y:B.y+move.y*BR.speed*DT*Y},L.interior.encounter.bodyRadius);
    n.x=Math.max(n.x,zone[0]+BR.retreatDepth+L.interior.encounter.bodyRadius);
    if(contact(n,hero)>L.interior.encounter.bodyRadius+K.R-1){B.x=n.x;B.y=n.y;}
   }
   // The face slowly tracks in anticipation; it stays physically fixed throughout
   // the committed attack/recovery. That is what makes circling the shell work.
   const w=clamp(BR.turnRate*DT,0,1);B.face=dir(B.face.x+(aim.x-B.face.x)*w,B.face.y+(aim.y-B.face.y)*w,0,1);
   if(a>=B.dur&&(contact(hero,B)<278||a>=B.dur+96)){
    B.variant=B.attackNo++%2?'pulse':'ring';
    const point=B.variant==='ring'?{x:B.x,y:B.y}:surfaceK().boundBoss(hero,18);
    const pre=B.variant==='ring'?37:31,live=B.variant==='ring'?25:15;
    const fx={...point,kind:B.variant,r:B.variant==='ring'?70:60,band:9,born:tick,live:tick+pre,end:tick+pre+live,epoch:B.epoch,hit:false,cancel:false};
    B.fx.push(fx);setBoss('telegraph',pre);emit('boss-telegraph',{epoch:B.epoch,variant:B.variant,x:fx.x,y:fx.y});
   }
  }else if(B.phase==='telegraph'&&a>=B.dur){setBoss('attack',B.variant==='ring'?25:15);sound('bell');}
  else if(B.phase==='attack'&&a>=B.dur){setBoss('recover',98);emit('boss-weak-open',{epoch:B.epoch,...weakPoint(B)});}
  else if(B.phase==='recover'&&a>=B.dur)setBoss('chase',38);
  if(!B.active)return;
  for(const f of B.fx)hitFx(f,'boss');
  B.fx=B.fx.filter(f=>!f.cancel&&tick<f.end&&f.epoch===B.epoch&&B.active);
 }
 function stepField(){
  if(!Fd?.active)return;
  for(const b of Fd.actors){
   if(b.hp<=0)continue;
   const a=tick-b.since,dist=contact(hero,b);
   if(b.phase==='chase'){
    const d=dir(hero.x-b.x,(hero.y-b.y)/Y);b.dirX=d.x;b.dirY=d.y;
    if(dist>34){
     const n={x:b.x+d.x*48*DT,y:b.y+d.y*48*DT*Y};
     if(fieldContains(n,b.r)&&Fd.actors.every(q=>q===b||q.hp<=0||contact(q,n)>q.r+b.r)){b.x=n.x;b.y=n.y;}
    }
    if(a>=b.dur&&dist<80){
     b.phase='telegraph';b.since=tick;b.dur=24;
     Fd.fx.push({x:b.x,y:b.y,kind:'tap',r:30,born:tick,live:tick+24,end:tick+34,epoch:Fd.epoch,hit:false});
    }
   }else if(a>=b.dur){b.phase=b.phase==='telegraph'?'attack':b.phase==='attack'?'recover':'chase';b.since=tick;b.dur=b.phase==='attack'?10:b.phase==='recover'?41:16;}
  }
  for(const f of Fd.fx)hitFx(f,'field');
  Fd.fx=Fd.fx.filter(f=>tick<f.end&&Fd.active&&f.epoch===Fd.epoch);
 }
 function aimed(p,r,a=.07){
  const dx=p.x-hero.x,dy=(p.y-hero.y)/Y,l=L2(dx,dy);
  return l<=r&&(l<.1||(dx*hero.dirX+dy*hero.dirY)/l>=a);
 }
 function doSwing(){
  if(!hero.atk)return;
  const age=hero.swing-hero.atk;
  if(age===(hero.heavy?10:5)){
   transient.push({kind:hero.heavy?'heavy':'slash',scope:'hero',x:hero.x,y:hero.y,dirX:hero.dirX,dirY:hero.dirY,chain:hero.chain,born:tick,end:tick+11,surface});
   if(B?.active&&surface==='interior'&&surfaceK().inArena(hero.x,hero.y,K.R)){
    const weak=weakPoint(B),d=dir(hero.x-B.x,(hero.y-B.y)/Y);
    const back=d.x*B.face.x+d.y*B.face.y<-.30;
    const strong=weakOpen(B)&&back&&aimed(weak,57,-.10);
    if(strong||aimed(B,76)){
     const damage=strong?BR.weakHit:BR.brassChip;
     B.hp=Math.max(0,B.hp-damage);B.hurt=tick+7;feedback.attackHit=tick+BR.lastHitFreezeTicks;
     stats[strong?'weakHits':'regularHits']++;sound(strong?'crack':'clang');
     transient.push({kind:strong?'spark':'chip',scope:'boss',x:strong?weak.x:B.x,y:strong?weak.y:B.y,born:tick,end:tick+16,surface,epoch:B.epoch});
     emit('boss-hit',{epoch:B.epoch,weak:strong,back,damage,hp:B.hp});
     if(B.hp===0&&!flags.bossCleared){
      // Reward and completion share one stored object; reevaluation, reload,
      // inspection of the seal or replay of the encounter cannot pay again.
      flags.bossCleared=true;stats.awards++;const epoch=B.epoch;B.defeated=true;
      exitBoss('cleared');flashUntil=tick+6;
      emit('seal-awarded',{id:'greatbell-seal',epoch,key:'紫钟钥印',skill:'破壳重击'});hint('拿到紫钟钥印！以后按住盾再攻击，就是破壳重击。',400);
      sound('victory');persist();
     }
    }
   }
   if(Fd?.active&&fieldContains(hero,K.R)){
    for(const b of Fd.actors)if(b.hp>0&&aimed(b,62,.05)){b.hp=Math.max(0,b.hp-18);b.hurt=tick+7;sound('crack');}
    if(Fd.actors.every(b=>b.hp===0)){flags.fieldCleared=true;exitField();emit('field-cleared');persist();}
   }
  }
  hero.atk--;
 }
 function step(input={}){
  tick++;
  const f=feedback.attackHit>tick;
  if(!f){const next={...input,dash:!!input.dash||hero.dashBuffered};hero.dashBuffered=false;maybeMove(next);}
  else{
   if(input.attack)hero.atkBuffer=8;
   if(input.dash)hero.dashBuffered=true;
   if(input.act)hero.actBuffered=true;
  }
  if(!f){
   if(input.act||hero.actBuffered){hero.actBuffered=false;interact();}
   doSwing();
  }
  stepBoss();stepField();
  transient=transient.filter(e=>e.end>tick&&e.surface===surface);
  if(portal&&tick-portal.start>=Q.portal.transitionTicks)portal=null;
  const r=surfaceK().region(hero.x,hero.y);if(!seen.has(surface+':'+r)){seen.add(surface+':'+r);emit('region-enter',{surface,region:r,x:hero.x,y:hero.y});}
  if(tick%240===0)persist();
 }
 function progress(o){return clamp((tick-o.since)/Math.max(1,o.dur),0,1);}
 function actorList(){
  const H={id:'hero',x:hero.x,y:hero.y,z:hero.z,dirX:hero.dirX,dirY:hero.dirY,moving:hero.speed/151,hurt:tick<flashUntil,
   action:hero.dash?'dodge':hero.atk?'attack':hero.guard?'guard':hero.speed>7?'move':'idle',
   actionProgress:hero.dash?1-hero.dash/11:hero.atk?1-hero.atk/hero.swing:0,variant:hero.atk&&hero.heavy?'heavy':'',powered:flags.bossCleared};
  const list=[H];
  if(surface==='interior'){
   list.push({id:'tone-deaf-bell',...npcPin,z:0,dirX:-.35,dirY:.94,action:'idle',actionProgress:0});
   if(B?.active){
    const w=weakPoint(B),open=weakOpen(B);
    list.push({id:'greatbell',x:B.x,y:B.y,z:0,dirX:B.face.x,dirY:B.face.y,phase:B.phase,
      phaseProgress:progress(B),action:B.hurt>tick?'hit':B.phase==='chase'?'move':B.phase,actionProgress:progress(B),
      variant:B.variant,hurt:B.hurt>tick,weakOpen:open,weakX:w.x,weakY:w.y,epoch:B.epoch});
   }
   if(Fd?.active)for(const b of Fd.actors)if(b.hp>0)list.push({id:b.id,x:b.x,y:b.y,z:b.id==='bat'?4:0,dirX:b.dirX,dirY:b.dirY,
    phase:b.phase,phaseProgress:progress(b),action:b.hurt>tick?'hit':b.phase==='chase'?'move':b.phase,actionProgress:progress(b),hurt:b.hurt>tick,epoch:Fd.epoch});
  }
  return list;
 }
 function stage(mode='play'){
  const phase=portal?clamp((tick-portal.start)/Q.portal.transitionTicks,0,1):1,focus=nearby(),A=surfaceK();
  let help=message.until>tick?message.s:'';
  if(!help&&focus){help=focus.id==='dock'?'互动 · 码头（本地版，没有通航）':('互动 · '+L[surface].pins[focus.id].name);}
  if(!help&&contact(hero,from(K.doors[surface].anchor))<74)help=surface==='outside'?'朝北走过石门，进入地宫':'向南走过门槛，回到外岛';
  const fx=[...transient,...(B?.active?B.fx.map(f=>({...f,scope:'boss'})):[]),...(Fd?.active?Fd.fx.map(f=>({...f,scope:'field'})):[])].map(f=>({...f}));
  return {surface,x:hero.x,y:hero.y,z:hero.z,dirX:hero.dirX,dirY:hero.dirY,moving:hero.speed,vx:hero.vx,vy:hero.vy,
   hp:hero.hp,maxHp:HP,stamina:hero.stamina,maxStamina:STA,tea:hero.tea,teaMax:2,region:A.region(hero.x,hero.y),
   regionName:L[surface].regions[A.region(hero.x,hero.y)].name,mode,seen:[...seen].filter(v=>v.startsWith(surface+':')).map(v=>v.split(':')[1]),seenAll:[...seen],t:tick*DT,simTick:tick,simHz:60,
   portal:portal?{...portal,active:true,progress:phase,opacity:.92*(1-phase)**1.35}:{active:false,progress:1,opacity:0,direction:null},
   bells:{step:bells.step,solved:flags.bellsSolved,last:bells.last,pulse:clamp((bells.until-tick)/Q.bells.pulseTicks,0,1),
     pitch:bells.last?Q.bells.pitch[bells.last]:null},
   wall:{open:flags.wallOpen,hinted:bells.hinted},puzzle:{wallOpen:flags.wallOpen},sealEarned:flags.bossCleared,skillUnlocked:flags.bossCleared,
   bossActive:!!B?.active,bossCleared:flags.bossCleared,bossHp:B?.active?B.hp:flags.bossCleared?0:BR.maxHp,bossMaxHp:BR.maxHp,
   encounter:{id:'greatbell',region:'bell-hall',active:!!B?.active,epoch:B?.epoch||0,enteredTick:B?.enteredTick||0,
    playerFoot:[hero.x,hero.y],phase:B?.phase||'off',phaseProgress:B?progress(B):0,variant:B?.variant||null,defeated:flags.bossCleared},
   field:{active:!!Fd?.active,epoch:Fd?.epoch||0,cleared:flags.fieldCleared},actors:actorList(),effects:fx,focus:focus?.id||null,help,
   spentNodes:[...(flags.oreSpent?['ore']:[]),...(flags.boxOpened?['optional-box']:[])],guardUnlocked:true,sound:flags.sound,
   hurt:tick<flashUntil,stats:{...stats}};
 }
 function drainEvents(){const q=events;events=[];return q;}
 const setSound=v=>{flags.sound=!!v;persist();};
 prepare(opts.saved);return {K,step,prepare,stage,parse,serialize,persist,drainEvents,setSound};
}
G.createPurpleBellMechanics=createPurpleBellMechanics;
if(typeof module==='object'&&module.exports)module.exports=createPurpleBellMechanics;
})(globalThis);
