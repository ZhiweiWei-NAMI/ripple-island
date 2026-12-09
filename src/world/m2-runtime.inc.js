// M2 bridge inside the untouched M1 Canvas runtime. Input/menus/fixed-step combat stay M1.
let m2Epoch=0,m2SourceEpoch=0,m2Boss=null,m2Grove=[],m2Seen=new Set(),m2CoveFound=false,m2LastUpdate=0;
let m2Front=null,m2Art=null,m2Static=null,m2Debug=null,m2CameraReset=true;
const m2Pin=id=>M2.pin(id),m2Arena=()=>M2.inArena(p.x,p.y);
const m2Tag=()=>m2SourceEpoch||(m2Arena()?m2Epoch:0);
function m2RunMob(m,dt){
 const old=m2SourceEpoch;m2SourceEpoch=m.kind==='boss'?m.enc:0;
 try{mobStep(m,dt);}finally{m2SourceEpoch=old;}
}
function m2Event(type,data){if(m2Debug)m2Debug(type,data);}
function m2ArenaPermit(m){
 const ok=!!m&&m.kind==='boss'&&m.enc===m2Epoch&&m2Boss===m&&m2Arena()&&mode==='play';
 if(!ok&&m&&m.kind==='boss')m2Event('rejected-boss-event',{phase:m.phase,oldEpoch:m.enc,current:m2Epoch,px:p.x,py:p.y});
 return ok;
}
function m2ClipArena(c,draw){
 const [x,y,x2,y2]=WORLD.encounter.zone;c.save();c.beginPath();c.rect(x,y,x2-x,y2-y);c.clip();
 m2Event('arena-render-clip',{x,y,x2,y2});draw();c.restore();
}
function m2TerrainPass(x,y,px,py){
 if(!M2.inArena(x,y))return true;
 for(let i=0;i<ARENA_COLS.length;i++){
  if(!columnUp(i))continue;
  const q=ARENA_COLS[i],r=q.r+ARENA_PLAYER_R;
  const newD=floorD2(x,y,q.x,q.y),old=floorD2(px,py,q.x,q.y);
  if(newD<r*r-1e-6&&newD<=old+1e-7)return false;
 }
 return true;
}
function m2ResolveBoss(m,grounded){
 M2.boundBoss(m);
 if(grounded){arenaColumnsContact(m,ARENA_BOSS_R);M2.boundBoss(m);}
 return m;
}
function m2Position(a,x,y){
 if(a===p){
  M2.movePlayer(a,x,y,ARENA_PLAYER_R,m2TerrainPass);
 }else if(a.kind==='boss'){
  a.x=x;a.y=y;m2ResolveBoss(a,a.phase!=='leap'&&a.z<7);
 } else {
  // Grove mobs guard the grove, not the entire connected map.
  const [gx,gy]=WORLD.regions.grove.anchor;
  let mx=x-gx,my=(y-gy)/M2.Y,n=Math.hypot(mx,my),lim=WORLD.regions.grove.walkPad.radius-15;
  if(n>lim){mx*=lim/n;my*=lim/n}
  a.x=gx+mx;a.y=gy+my*M2.Y;
 }
}
function constrain(a){
 if(a===p){
  if(!M2.walkable(p.x,p.y,ARENA_PLAYER_R)){
   const safe=M2.savedPosition(room,p.x,p.y,save.boss);p.x=safe.x;p.y=safe.y;
  }
 }else if(a.kind==='boss'){m2ResolveBoss(a,a.phase!=='leap'&&a.z<7);}
 else m2Position(a,a.x,a.y);
}
function advance(a,dx,dy,amount){m2Position(a,a.x+dx*amount,a.y+dy*amount*M2.Y);}
const dist=(a,b)=>M2.d(a,b);
function m2PickMobs(){mobs=room==='arena'?(m2Boss?[m2Boss]:[]):room==='grove'?m2Grove:[];}
function m2ResetGrove(){
 const q=m2Pin('hop-spawn'),r=m2Pin('ball-spawn');
 m2Grove=save.grove?[]:[makeMob('hop',q.x,q.y),makeMob('ball',r.x,r.y)];
}
function m2ResetArenaFX(){
 arenaBroken=0;clearArenaMarks();
 // Keep non-arena effects. A lingering previous encounter never resumes.
 fx=fx.filter(e=>!e.enc);ripples=ripples.filter(e=>!e.enc);labels=labels.filter(e=>!e.enc);
 hitstop=shake=0;
}
function m2EnterArena(){
 m2Epoch++;
 m2ResetArenaFX();
 if(!save.boss){
  const q=m2Pin('boss-spawn');m2Boss=makeMob('boss',q.x,q.y);m2Boss.enc=m2Epoch;
  toast('前方是苔冠斗场。可由原路撤回；撞苔柱与浅水规则不变。',2.4);
 }else m2Boss=null;
 m2Event('enter-arena',{epoch:m2Epoch,cleared:save.boss,x:p.x,y:p.y,hp:save.hp,tea:save.tea,shards:save.shards});
}
function m2ExitArena(){
 const m=m2Boss;
 m2Event('exit-arena',{epoch:m2Epoch,x:p.x,y:p.y,hp:save.hp,
    phase:m?m.phase:'cleared',ownedFx:fx.filter(e=>e.enc).length,
    ownedRings:ripples.filter(e=>e.enc).length,aftershock:m&&Number.isFinite(m.landedAt)&&m.age-m.landedAt<.44,
    bossAt:m&&{x:m.x,y:m.y}});
 m2Boss=null;m2Epoch++;
 m2ResetArenaFX();
 // Terminate dodge/swing through the encounter boundary? No; retain player input
 // and move. Only volume-specific delayed reward modal cannot fire outside.
 winDelay=0;
}
function m2SyncRegion(){
 const next=M2.markRegion(p.x,p.y);
 if(next===room)return;
 const old=room;
 if(old==='arena')m2ExitArena();
 room=next;save.room=next;m2Seen.add(next);if(next==='cove')m2CoveFound=true;
 if(next==='arena')m2EnterArena();
 m2PickMobs();hudStamp='';
 m2Event('region',{from:old,to:next,x:p.x,y:p.y,hp:save.hp,teleported:false,at:worldTime});
}
function restoreRoom(id,x,y){
 // Explicit load/retry, not an exploration transition.
 if(m2Boss)m2ExitArena();
 const q=M2.savedPosition(id,x,y,save.boss);
 p.x=q.x;p.y=q.y;room=M2.markRegion(p.x,p.y);save.room=room;save.x=p.x;save.y=p.y;
 p.dodge=p.atk=p.cd=p.follow=p.z=p.hurt=p.teaAnim=p.moving=p.vx=p.vy=0;
 p.trace.length=0;p.traceClock=0;p.ifr=.65;p.regen=0;attackBuffer=dodgeBuffer=0;
 m2ResetGrove();m2PickMobs();
 fx=[];ripples=[];labels=[];hiddenCove=false;hitstop=shake=winDelay=0;land=null;scene=0;contextObj=null;hudStamp='';
 m2Seen=new Set([room]);m2CoveFound=room==='cove'||save.clover;m2CameraReset=true;
}
function m2PointRows(){
 return {
  dock:[['ake','阿壳','ake'],['n1','采晨苔露珠','n1'],['fire','篝火 · 休整','fire'],['chart','翻开海图（仅预览）','dock-sail']],
  grove:[['n2','采晨苔露珠','n2'],['n3','采晨苔露珠','n3']],
  mist:[['bench','长椅 · 休整','bench'],['n4','采晨苔露珠','n4'],['leaves','折纸落叶堆','leaves']],
  arena:[['seal','晨苔钥印','seal']],
  cove:[['cove','打开瀑布密室宝箱','clover-chest']],
 };
}
function m2Points(){return Object.fromEntries(Object.entries(m2PointRows()).map(([region,list])=>
 [region,list.map(([id,n,pin])=>[id,n,...WORLD.pins[pin].xy])]));}
function m2FrontState(){
 return {x:p.x,y:p.y,region:room,mode,seen:[...m2Seen],coveFound:m2CoveFound,bossActive:m2Boss!==null&&!save.boss,bossCleared:save.boss};
}
function m2View(){
 if(typeof globalThis.createM2Front==='function'&&!m2Front)m2Front=globalThis.createM2Front(WORLD,
  {canvas:cv,mapCanvas:$('mini'),roomLabel:$('roomTag'),hint:$('message')});
 if(m2Front&&m2Front.camera&&m2Front.apply) {
  const view=m2Front.camera({x:p.x,y:p.y},CW,CH,DT,{moving:p.moving,lookX:p.dirX,lookY:p.dirY,reset:m2CameraReset});m2CameraReset=false;
  if(view&&[view.x,view.y,view.w,view.h].every(Number.isFinite))return {view,front:true};
 }
 return {view:M2.camera(p.x,p.y,W,H),front:false};
}
function m2WorldStatic(){
 if(m2Static)return m2Static;
 const out=document.createElement('canvas');out.width=WORLD.world.width;out.height=WORLD.world.height;
 const g=out.getContext('2d',{alpha:false}),SX=WORLD.world.width,SY=WORLD.world.height,Y=M2.Y;
 const sea=g.createLinearGradient(0,0,SX,SY);sea.addColorStop(0,'#428d8e');sea.addColorStop(1,'#275b6a');
 g.fillStyle=sea;g.fillRect(0,0,SX,SY);g.lineCap='round';g.lineJoin='round';
 const rng=seedRand(20261209);
 for(let i=0;i<700;i++){const x=rng()*SX,y=rng()*SY,s=4+rng()*22;g.strokeStyle=i%3===0?'#81a89e80':'#71a19a60';g.lineWidth=.7;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+s*.55,y+3,x+s,y-1);g.stroke();}
 function edge(e,width,col,dy=0){
  g.save();g.translate(0,dy);g.scale(1,Y);g.strokeStyle=col;g.lineWidth=width;
  g.beginPath();e.points.forEach(([x,y],i)=>i?g.lineTo(x,y/Y):g.moveTo(x,y/Y));g.stroke();g.restore();
 }
 const pads=Object.values(WORLD.regions);
 for(const e of WORLD.corridors)edge(e,e.width+12,'#305c61',9);
 for(const v of pads){
  if(v.walkPad.shape==='disk')ell(g,v.anchor[0],v.anchor[1]+10,v.walkPad.radius+7,v.walkPad.radius*Y+5,'#305c61');
  else{const [a,b,c,d]=v.walkPad.bounds;g.fillStyle='#694e46';g.fillRect(a-5,b,c-a+10,d-b+11)}
 }
 for(const e of WORLD.corridors)edge(e,e.width+4,'#b2c39d');
 for(const e of WORLD.corridors)edge(e,e.width,e.type==='arena-spur'?'#ada181':e.type==='secret-spur'?'#799e7f':'#92aa73');
 for(const v of pads){
  if(v.walkPad.shape==='disk')ell(g,v.anchor[0],v.anchor[1],v.walkPad.radius,v.walkPad.radius*Y,v.accent,'#c6ce9e',1.5);
  else{const [a,b,c,d]=v.walkPad.bounds;g.fillStyle='#a59179';g.fillRect(a,b,c-a,d-b)}
 }
 for(const e of WORLD.corridors){
  if(e.type==='secret-spur')continue;
  edge(e,e.type==='arena-spur'?21:20,e.type==='arena-spur'?'#c4b093':'#bac296');
 }
 for(let i=0;i<1400;i++){
  const x=rng()*SX,y=rng()*SY;
  if(M2.clearance(x,y)>3){g.fillStyle=i%2?'#fbec9c41':'#2e6a6038';g.fillRect(x,y,1.4+rng()*3,1.2+rng()*1.1)}
 }
 const [a,b,c,d]=WORLD.encounter.zone,[[,y0],[,y1]]=WORLD.encounter.onlyGate.segment;
 g.strokeStyle='#705852';g.lineWidth=5;g.beginPath();g.moveTo(a,y0);g.lineTo(a,b);g.lineTo(c,b);g.lineTo(c,d);g.lineTo(a,d);g.lineTo(a,y1);g.stroke();
 ln(g,[[a,y0],[a,y1]],'#efcb89',1.8);
 for(const w of ARENA_WATER)ell(g,w.x,w.y,w.rx,w.ry,'#6f9293','#b8c1ac',2);
 // Minimal schematic world props. Scene module can replace all static drawing.
 for(const [k,v] of Object.entries(WORLD.regions)){
  if(k==='cove')continue;
  g.font='600 20px system-ui,sans-serif';g.textAlign='center';g.lineWidth=4;g.strokeStyle='#526354';g.fillStyle='#f9ebc0';
  g.strokeText(v.name,v.anchor[0],v.anchor[1]-72);g.fillText(v.name,v.anchor[0],v.anchor[1]-72);
 }
 const sp=m2Pin('dock-sail');g.fillStyle='#ad8264';g.fillRect(sp.x-62,sp.y-15,120,65);
 g.strokeStyle='#e3bf8a';for(let i=0;i<8;i++){g.beginPath();g.moveTo(sp.x-62,sp.y-13+i*8);g.lineTo(sp.x+58,sp.y-13+i*8);g.stroke();}
 m2Static=out;return out;
}
function m2Visible(view,x,y,margin=80){return x>=view.x-margin&&x<=view.x+view.w+margin&&y>=view.y-margin&&y<=view.y+view.h+margin;}
function draw(){
 const c=ctx,t=clock;
 c.setTransform(1,0,0,1,0,0);c.fillStyle='#294d59';c.fillRect(0,0,cv.width,cv.height);
 c.setTransform(DPR*scl,0,0,DPR*scl,DPR*offX,DPR*offY);c.lineJoin='round';c.lineCap='round';
 if(mode==='chart'){chartDraw(c,t);return;}
 if(typeof globalThis.createMorningMossArt==='function'&&!m2Art)m2Art=globalThis.createMorningMossArt(WORLD);
 const {view,front}=m2View(),sx=shake>0&&mode==='play'?Math.sin(t*153)*shake:0,
       sy=shake>0&&mode==='play'?Math.cos(t*117)*shake*.63:0;
 if(front&&m2Front.fillOcean)m2Front.fillOcean(c,DPR,view,t);
 c.save();
 if(front)m2Front.apply(c,view,DPR,sx,sy);
 else {c.beginPath();c.rect(0,0,W,H);c.clip();c.translate(-view.x+sx,-view.y+sy);}
 if(m2Art&&m2Art.paintGround)m2Art.paintGround(c,view,t);
 else {
  const v=m2WorldStatic();
  const x=Math.max(0,view.x-8),y=Math.max(0,view.y-8),
       w=Math.min(v.width-x,view.x+view.w+8-x),h=Math.min(v.height-y,view.y+view.h+8-y);
  c.drawImage(v,x,y,w,h,x,y,w,h);
 }
 if(m2Art&&m2Art.paintWorld)m2Art.paintWorld(c,view,t);
 if(front&&m2Front.drawGround)m2Front.drawGround(c,m2FrontState(),view);
 const pDock=m2Pin('dock-sail'),ake=m2Pin('ake'),water=m2Pin('waterfall-front'),ch=m2Pin('clover-chest'),fire=m2Pin('fire');
 if(m2Visible(view,pDock.x,pDock.y))boat(c,pDock.x-42,pDock.y+44+Math.sin(t*1.2)*1.2,.72);
 if(!m2Art&&m2Visible(view,water.x,water.y)){
  c.save();c.globalAlpha=.8;waterfall(c,water.x,water.y,57,66,t);c.restore();
 }
 if(m2Visible(view,fire.x,fire.y,20)){
   for(let j=0;j<3;j++){const a=t*3.5+j*2.2,h=11+Math.sin(a)*4,x=fire.x+(j-1)*4;
      poly(c,[[x-4,fire.y],[x-5,fire.y-4],[x+Math.sin(a)*2,fire.y-h],[x+4,fire.y-4],[x+4,fire.y]],
        j===1?'#ffe09a':'#d88a4f')}
 }
 for(const list of Object.values(pts))for(const [id,n,x,y] of list)
  if(id[0]==='n'&&m2Visible(view,x,y,45))dew(c,x,y,save.nodes.includes(id));
 if(m2Visible(view,ch.x,ch.y,34))chestArt(c,ch.x,ch.y,save.clover);
 const actors=[];
 if(m2Art&&m2Art.getDepthSprites)for(const s of m2Art.getDepthSprites(view,t)||[])actors.push([s.y,()=>s.draw(c)]);
 if(m2Visible(view,ake.x,ake.y,45))actors.push([ake.y,()=>{c.save();c.translate(ake.x-304,ake.y-278);crab(c,t);if(!save.talked)charm(c,304,230,'!',t);c.restore()}]);
 if(m2Visible(view,1420,412,120))arenaPropsInto(actors,c);
 for(const m of m2Grove)if(m2Visible(view,m.x,m.y)&&m.h>0)actors.push([m.y,()=>monster(c,m,t)]);
 for(const m of m2Grove)if(m2Visible(view,m.x,m.y)&&room==='grove')tellMark(c,m);
 if(m2Boss){
  m2ClipArena(c,()=>{arenaFloorScars(c);arenaAftershock(c,m2Boss);tellMark(c,m2Boss)});
  actors.push([m2Boss.y,()=>m2ClipArena(c,()=>monster(c,m2Boss,t))]);
 }
 if(save.boss&&winDelay<=0){const k=m2Pin('seal');if(m2Visible(view,k.x,k.y,35))
  actors.push([k.y,()=>{c.save();c.translate(k.x,k.y);ell(c,0,4,20,5,'#8da6754d');leaf(c,0,2,16,5,.56,'#c6ce89','#91ac6b');leaf(c,0,2,12,5,-.57,'#b8c984','#83a266');c.restore();}]);}
 if(mode==='play')ctxMarker(c,contextObj,t);
 actors.push([p.y,()=>hero(c,t)]);
 actors.sort((a,b)=>a[0]-b[0]);for(const a of actors)a[1]();
 slashArt(c);effects(c,false);
 if(m2Boss||m2Arena())m2ClipArena(c,()=>effects(c,true));
 if(m2Art&&m2Art.paintAtmosphere)m2Art.paintAtmosphere(c,view,t);
 c.restore();
}
