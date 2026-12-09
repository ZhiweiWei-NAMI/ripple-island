#!/usr/bin/env python3
"""Assemble a single offline HUD/render loop from the exact checked, unmodified islands."""
import argparse, hashlib, json, re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT.parent
parser=argparse.ArgumentParser()
review_names={
 'morning':'dist/ripple-island-m2-review.html',
 'moon':'dist/ripple-moon-shell-review.html',
 'sea-html':'dist/ripple-morning-moon-navigation-lab.html',
 'sea-plan':'src/sea/morning-moon.qa.json',
 'sea-engine':'src/sea/sea-kernel.js',
 'sea-view':'src/sea/prototype.js',
}
for k,v in {
 'morning':'ripple-m2-world-work/dist/ripple-island-m2-integrated-candidate.html',
 'moon':'ripple-m2-moon-world-work/dist/ripple-moon-shell-fixed.html',
 'sea-html':'ripple-continuous-sea-work/dist/ripple-morning-moon-navigation-lab.html',
 'sea-plan':'ripple-continuous-sea-work/src/sea/morning-moon.qa.json',
 'sea-engine':'ripple-continuous-sea-work/src/sea/sea-kernel.js',
 'sea-view':'ripple-continuous-sea-work/src/sea/prototype.js',
}.items(): parser.add_argument('--'+k,type=Path,default=ROOT/review_names[k] if (ROOT/review_names[k]).exists() else WORK/v)
parser.add_argument('--out',type=Path,default=ROOT/'dist/ripple-morning-moon-connected-qa.html')
a=parser.parse_args()
locked={
 'morning':'6dd22d9a4b3f2376e96717f63ad69cde2d93427465c9fe34ce9fc0e990f9b325',
 'moon':'f937e5c6b55b18ee5d2c51eaf4ead6f4828da30d51c0a87d64260d05915bfedc',
 'sea_html':'cad870fedb9c10c74cff01cc9f21c922b211a9ee1b3fb7a6e5ed036362a26343',
 'sea_plan':'7561daf5eb3adf16cebd8e5133bb196a4bdb8582e6a78f8c50edd216efd0beb5',
 'sea_engine':'80d6d9148f885e9dad57331f21b5726079e2cf7a62667a83e5245a29880ca233',
 'sea_view':'34fe7821d0b96664ee3dd6ed4f43c5df8e025d323027c65f2462f164bda98e59',
}
H=lambda b:hashlib.sha256(b).hexdigest()
def checked(k):
 value=getattr(a,k).read_bytes()
 if H(value)!=locked[k]: raise ValueError('Unlocked '+k+' '+H(value)+'; use the reviewed source, never the old Moon build.')
 return value.decode('utf-8')
def tx(s,f,t):
 n=s.count(f)
 if n!=1:raise ValueError(f'Expected one anchor, got {n}: {f[:120]}')
 return s.replace(f,t,1)
def region(s,start,end):
 if s.count(start)!=1 or s.count(end)!=1:raise ValueError((start,end,s.count(start),s.count(end)))
 i=s.index(start);j=s.index(end,i)
 assert j>i
 return s[i:j]
def drop(s,start,end):
 return tx(s,region(s,start,end),'')
def once(m):
 if len(m)!=1:raise ValueError('Unrecognized original structure')
 return m[0]
def js(n):
 return (ROOT/'src'/'connected'/n).read_text(encoding='utf8')
def json_text(a):
 return json.dumps(a,ensure_ascii=False,allow_nan=False,separators=(',',':')).replace('<','\\u003c')
base=checked('morning')
moon=checked('moon')
sea_original=checked('sea_html')
plan=json.loads(checked('sea_plan')); assert plan['schema']=='ripple.sea-berth-slice.v1'
sea_kernel=checked('sea_engine')
source_view=checked('sea_view')
assert sea_kernel.strip() in sea_original
sha_engine=H(sea_kernel.encode())
assert sha_engine==locked['sea_engine']
plan_comp=json.dumps(plan,ensure_ascii=False,separators=(',',':'))
assert source_view.replace('__SEA_PLAN__',plan_comp).strip() in sea_original,'published sea generator drift'
localM=once(re.findall(r'globalThis.MORNING_MOSS_LAYOUT=(\{.*\});',base))
localB=once(re.findall(r'globalThis.RIPPLE_MOON_LAYOUT=(\{.*\});',moon))
ports=plan['ports']
for d,b,id in [(json.loads(localM),'morning-moss','dock-sail'),(json.loads(localB),'moon-shell','dock')]:
 assert d['pins'][id]['xy']==ports[b]['landPinXY'] and d['world']['yScale']==plan['world']['yScale'] and d['world']['fixedHz']==60
 assert ports[b]['landPinId']==id and d['world']['playerRadius']==10

# Keep Moon's renderer, source geometry, atlas data, and combat/tide logic; not its input handlers or standalone menu.
moon_code=once(re.findall(r'<script>(.*?)</script>',moon,re.S))
moon_render_marker='/* Offline Moon Shell: input, save, and the frozen M2 visual ABI. */'
moon_core=moon_code.split(moon_render_marker)[0]
assert moon_code.count(moon_render_marker)==1 and 'G.createMoonMechanics=function(map' in moon_core
# Our clean scalar transfer is the only explicit addition to Moon mechanics.
moon_core=tx(moon_core,
 "prepare(opt.saved);\n return {K,step,stage,actors,fresh,parse,prepare,waitAtClock,consumeBoard,persist,serialize,context,setSound",
 """prepare(opt.saved);
 function connectedHandoff(raw,sp){
   prepare(raw);
   p.stamina=clamp(sp,0,100);
   p.ifr=0;
   return {x:p.x,y:p.y};
 }
 function leaveConnectedSurface(){
   const before={effects:shots.length+rings.length+marks.length,fighters:field.length+Number(!!boss),action:!!p.attack||p.rush>0};
   epoch++;fieldEpoch++;boss=null;field=[];marks=[];shots=[];rings=[];
   hitstop=shake=0;boardWatch=false;inArena=false;inField=false;
   p.attack=null;p.rush=p.cool=p.vx=p.vy=p.moving=p.hurt=p.atkBuffer=p.dashBuffer=0;p.guard=false;
   return {activeEffects:shots.length+rings.length+marks.length,activeFighters:field.length+Number(!!boss),before};
 }
 return {K,step,stage,actors,fresh,parse,prepare,waitAtClock,consumeBoard,persist,serialize,context,connectedHandoff,leaveConnectedSurface,setSound""")
# Remove the duplicate declaration and duplicate DOM initialization; leave other Moon art layers as audited.
mm=region(moon_core,'// Pure movement geometry','(()=>{const $=id=>document.getElementById(id);const iconPaths=')
assert mm.strip() in base
moon_core=tx(moon_core,mm,'')
front_sig=region(moon_core,'/* Morning Moss connected-world frontend.','/* Moon Shell M2 scene')
assert front_sig.strip() in base
moon_core=tx(moon_core,front_sig,'')
icon_init=once(re.findall(r'\(\(\)=>\{const \$=id=>document\.getElementById\(id\);const iconPaths=\{[\s\S]*?\n\}\)\(\);',moon_core))
assert 'const ico=' in icon_init and 'createMoonShell' not in icon_init
moon_core=tx(moon_core,icon_init,'')
# The current locked renderer already includes the same M1 courier sheet.
m1_art=once(re.findall(r'const M1_ATLAS=(\{.*\});',base))
moon_art=once(re.findall(r'globalThis.RIPPLE_MOON_COURIER=(\{.*\});',moon_core))
assert json.loads(m1_art)['image']==json.loads(moon_art)['image']
moon_core=tx(moon_core,'globalThis.RIPPLE_MOON_COURIER='+moon_art+';','')
moon_draw=region(moon_code,"function ell(cx,","const mm=$('mini').getContext('2d');")
moon_draw=tx(moon_draw,'function render(){\n const g=','function render(){\n const {CW,CH,DPR}=env.viewport();\n const g=')
moon_draw=tx(moon_draw,'lowSurface(s);front?.drawGround?.(c,s,v);','lowSurface(s);front?.drawGround?.(c,s,v);env.onBerthPaint(c,v);')
moon_adapt="""globalThis.createLinkedMoonSurface=function(env){
'use strict';
const G=globalThis,D=document,{$,canvas:cv,ctx:c}=env,M=G.RIPPLE_MOON_LAYOUT,W=960,H=540,Y=M.world.yScale,DT=1/M.world.fixedHz,TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let resetCam=true;
const game=G.createMoonMechanics(M,{event:env.event,persist:env.persist,audio:env.audio}),K=game.K;
const state=()=>game.stage('play'),water=G.createMoonShellTideVisual?.(M)||null,art=G.createMoonShellArt?.(K.high.layout)||null;
const front=G.createMoonShellFront?.(M,{canvas:cv,mapCanvas:$('mini'),roomLabel:$('roomTag'),hint:$('message'),hud:$('hud'),tideLabel:$('tideTag'),
 bossHud:$('bossHud'),bossFill:$('bossFill'),externalTidePaint:!!water})||null;
const actorsLayer=G.createMoonShellActors?.(M,G.RIPPLE_MOON_ATLASES)||null;
const courier=G.RIPPLE_LINKED_COURIER,heroSheet=new Image();heroSheet.src=courier.image;
"""+moon_draw+"""
function restore(data,stamina){resetCam=true;return game.connectedHandoff(data,stamina);}
return Object.freeze({
 game,draw:render,restore,snapshot:()=>({data:game.serialize(),stamina:game.stage().stamina}),
 canBerth:q=>K.legalHigh(q.x,q.y)&&!K.inArena(q.x,q.y)&&!K.field(q.x,q.y)&&K.region(q.x,q.y,{branchOpen:false})==='market',
 hint:s=>front?.hintFor?.(s,'')||'',tickHud(s,h){
  if(front?.tick)front.tick({...s,hudOwnsHint:true,contextHint:h});
  else{$('roomTag').textContent=M.regions[s.region].name;$('tideTag').textContent=s.tide.phase==='low'?'低潮':'涨潮';}
 },
 detail:()=>M.regions[game.stage().region].name,
 inspect:()=>{const s=game.stage(),a=game.actors();return {...s,mode:'play',tick:a.steps,context:a.context,
  effects:{marks:a.marks.length,shots:a.shots.length,rings:a.rings.length},boss:!!a.arena,field:!!a.field};}
});
};
"""

sea_draw=region(source_view,'const clamp=(x,a,b)=>','let uiStamp=')
sea_draw=drop(sea_draw,'function resize(){','function visible(')
sea_draw=tx(sea_draw,'function draw(){\n const t=','function draw(){\n const {CW,CH,DPR}=e.viewport();\n const t=')
sea_draw=tx(sea_draw,"label(c,q.name+' · 测试泊位'","label(c,q.name+' · 锚泊区'")
sea_draw=tx(sea_draw,'c.save();c.translate(k.x,k.y);dot(c,0,2,11,4,\'#2e483d50\');',
 'c.save();c.translate(k.x,k.y);dot(c,0,2,11,4,\'#2e483d50\');if(e.drawHero(c,st.heading,t)){c.restore();return;}')
sea_draw=tx(sea_draw,'const c=mc,W=212,H=166,left=390,top=1180,ww=1565,hh=3140;',
   'const c=mc,W=c.canvas.width,H=c.canvas.height,left=390,top=1180,ww=1565,hh=3140;')
sea_draw=tx(sea_draw,"label(c,p.name,x+19,y-10,14);","label(c,p.name,x+11,y-6,8);")
sea_draw=tx(sea_draw,"guideUpdate();","guideUpdate();") if "guideUpdate();" in sea_draw else sea_draw
sea_adapt="""globalThis.createLinkedSeaView=function(e){
'use strict';
const {router,ctx,mini:mc}=e,sea=router.sea,plan=sea.plan,st=router.st,Y=plan.world.yScale,TAU=Math.PI*2;
let view=null,guide=-1,lastGuideKey='';
"""+sea_draw+"""
function chart(c,owner){
 const w=c.canvas.width,h=c.canvas.height,f=2,dx=380,dy=1110,tw=1650,th=3220;
 const P=p=>[22+(p[0]-dx)/tw*(w-44),17+(p[1]-dy)/th*(h-34)];
 c.fillStyle='#2c7381';c.fillRect(0,0,w,h);
 for(const id of portIds){const b=plan.islands[id];path(c,b.landHull.map(P),b.color,'#d8dca5',1.2);}
 c.save();c.setLineDash([7,5]);path(c,plan.channel.points.map(P),null,'#d4eee4aa',1.8);c.restore();
 for(const id of portIds){const k=plan.ports[id],x=P(k.seaPivot);dot(c,...x,4.8,3.6,'#f6d18b');label(c,k.name,x[0]+18,x[1]-8,12);}
 const x=P(owner==='sea'?[st.p.x,st.p.y]:plan.ports[owner].shorePivot);dot(c,...x,6,5,'#fff3be','#23535c',1.8);
}
return Object.freeze({draw(){guideUpdate();draw();},drawMini,chart});
};
"""

# Own master Canvas/controls are rooted in Morning, no output modifies either native edition.
ms=once(re.findall(r'<script>(.*?)</script>',base,re.S))
m2_marker="\n'use strict';\n(()=>{\nconst $=id=>"
assert ms.count(m2_marker)==1
mi=ms.index(m2_marker)
m_engine=ms[mi:]
m_engine=tx(m_engine,"k=key+'.probe'","k='ripple.archipelago.two-berth-qa.v1.probe'")
m_engine=tx(m_engine,region(m_engine,'function write(){','let soundCtx=null'),'function write(){return bridge.persist();}\n')
m_engine=tx(m_engine,'function draw(){\n const c=','function draw(){\n if(bridge.draw(mode))return;\n const c=')
m_engine=tx(m_engine,' if(m2Visible(view,pDock.x,pDock.y))boat(c,pDock.x-42,pDock.y+44+Math.sin(t*1.2)*1.2,.72);',
                ' bridge.paintLocal(c,view,\'morning-moss\');')
# Render the very brief visual arrival tint after the land engine paints, not through getImageData.
dr=region(m_engine,'function draw(){','function vec(ax')
last=dr.rfind('\n}')
assert last>=0
m_engine=tx(m_engine,dr,dr[:last]+'\n bridge.veilTint();'+dr[last:])
m_engine=tx(m_engine,"if(mode!=='play')return;\n worldTime+=dt;","if(mode!=='play')return;\n if(bridge.step(dt))return;\n worldTime+=dt;")
m_engine=tx(m_engine,"['chart','翻开海图（仅预览）','dock-sail']","['chart','走近码头岸锚','dock-sail']")
m_engine=tx(m_engine,"function refreshHUD(){const o=nearestCtx();","function refreshHUD(){if(bridge.hud(mode))return;const o=nearestCtx();")
m_engine=tx(m_engine,"hint=o?(o.id==='ake'?'阿壳的修伞摊':o.text):",
 "hint=o?(o.id==='chart'?(bridge.ready('morning-moss')?'在晨苔岸锚 · 按「登艇」':'走近码头金色岸锚'):o.id==='ake'?'阿壳的修伞摊':o.text):")
m_engine=tx(m_engine,"set('use',o?(o.id==='cove'?'开箱':o.id==='ake'?'交谈':'互动'):'喝茶'",
 "set('use',o?(o.id==='chart'?(bridge.ready('morning-moss')?'登艇':'靠近岸锚'):o.id==='cove'?'开箱':o.id==='ake'?'交谈':'互动'):'喝茶'")
m_engine=tx(m_engine,"case 'chart':showChart(resumeGame,true);break;", "case 'chart':bridge.useMorning(o);break;")
m_engine=tx(m_engine,"function sourceAction(n){if(mode!=='play'||winDelay>0)return;", "function sourceAction(n){if(mode!=='play'||winDelay>0)return;if(bridge.action(n))return;")
m_engine=tx(m_engine,"function hush(){keys.clear();","function hush(){bridge.clearActions();keys.clear();")
m_engine=tx(m_engine,"'KeyL','KeyE','Space','Escape','Enter'","'KeyL','KeyE','KeyH','Space','Escape','Enter'")
m_engine=tx(m_engine,"else if(e.code==='KeyE')sourceAction('use')","else if(e.code==='KeyE')sourceAction('use');else if(e.code==='KeyH')sourceAction('tea')")
m_engine=tx(m_engine,region(m_engine,'function titleMenu(){','function resumeGame(){'),"""function titleMenu(){modalBack=null;panel('title','RIPPLE ATLAS　／　泊位验证','涟漪群岛',
 '晨苔、月贝与两岛之间的真实海面。沿地图走到岸锚，先登船，再亲手转舵。',[[hasSave?'继续冒险':'踏上晨苔岛',begin,'primary'],['玩法与按键',()=>helpScreen(titleMenu)],['导入存档',()=>storageScreen(titleMenu)]],
 '离线接缝测试 · 不含中心岛、飞行或五印奖励。');}
function begin(){bridge.load();audioUnlock();write();resumeGame();
 if(storeKind!=='localStorage'&&!saveWarn++)toast('浏览器只会临时记住进度。暂停菜单里可以导出存档。',4);}
""")
m_engine=tx(m_engine,region(m_engine,'function helpScreen(back){','function options(){'),"""function helpScreen(back){modalBack=back;panel('help','FIELD GUIDE　／　泊位验证','随身小纸条',
 '摇杆／WASD 步行；E 或「登艇」从实际岸锚出海。水面用同一摇杆转舵，经过纸旗中点后，向岸侧驶入目标锚泊圈。地图始终只读。<br>岛上 J 攻、K 或空格闪、E 互动；月贝 L 盾（拾印后）、H 喝茶。',[['收起纸条',back,'primary']]);}
function pauseGame(){if(!['play','pause','options','storage','confirm','help','voyage-chart','tide-board'].includes(mode))return;
 write();modalBack=resumeGame;const list=[['继续冒险',resumeGame,'primary'],['小岛海图',()=>showChart(pauseGame)],['玩法与按键',()=>helpScreen(pauseGame)],
  [bridge.sound()?'关闭声音':'打开声音',()=>{bridge.setSound(!bridge.sound());pauseGame()}],['存档与备份',()=>storageScreen(pauseGame)],['回到标题',()=>{write();titleMenu()}]];
 if(bridge.surface()==='morning-moss')list.splice(4,0,['晨苔护佑设置',options]);
 panel('pause','FIELD NOTES　／　双岛试航','歇一会儿',bridge.activeAt(),list,storeKind==='localStorage'?'当前进度已记录。':'当前浏览器只保证本次有效，请导出备份。');}
""")
m_engine=tx(m_engine,region(m_engine,'function doImport(raw,back){','let fileBack=null;'),"""function doImport(raw,back){
 const x=bridge.decode(raw);
 if(!x){if($('note'))$('note').textContent='不识别这个档案，或海面位置不合法。原进度没有改变。';return false;}
 if(x.kind==='moon-only'&&bridge.surface()==='moon-shell'){
  if($('note'))$('note').textContent='要导入月贝旧档，请先从月贝驶离。原进度没有改变。';return false;}
 const note=x.kind==='moon-only'?'复制月贝岛进度，不替换当前地点、血量、茶和晨苔档。':
   x.kind==='morning'?'接续旧晨苔位置与进度；月贝岛进度保留。':'用这份双岛备份替换当前试航；不修改两个独立游戏的原档。';
 modalBack=()=>storageScreen(back);panel('confirm','SAVE DESK　／　存档','接上这段航程？',note,
  [['使用这份存档',()=>{if(bridge.adopt(x)){resumeGame();toast('存档已读入。')}},'primary'],['保留现在的进度',()=>storageScreen(back)]]);
 return true;
}
function storageScreen(back){
 modalBack=back;const dump=()=>bridge.saveJSON();
 panel('storage','SAVE DESK　／　离线','存档与备份',storeKind==='localStorage'?'本机可续玩。':'当前环境只能临时记住进度。',[
 ['返回',back,'primary'],['复制存档码',async()=>{const t=$('saveArea');t.value=dump();t.focus();t.select();
  try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(t.value);$('note').textContent='已复制。';}
  else if(document.execCommand('copy'))$('note').textContent='已复制。';else $('note').textContent='存档码已选中，可手动复制。';}
  catch(e){$('note').textContent='存档码已选中，可手动复制。';}}],
 ['导出 JSON',()=>{const blob=new Blob([dump()],{type:'application/json'}),url=URL.createObjectURL(blob),d=document.createElement('a');
   d.href=url;d.download='涟漪群岛-双岛试航档.json';document.body.appendChild(d);d.click();d.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}],
 ['导入粘贴的码',()=>doImport($('saveArea').value,back)],['选 JSON 文件',()=>{fileBack=back;$('loadFile').click()}],
 ['重新启程',()=>resetScreen(back)]],
 '可读取晨苔、月贝原版 JSON；导入不会写入它们。','<textarea id="saveArea" rows="3" aria-label="存档码">'+noHtml(dump())+'</textarea>');
}
""")
m_engine=tx(m_engine,region(m_engine,'function resetScreen(back){','let anchorSnapshot=null'),"""function resetScreen(back){modalBack=()=>storageScreen(back);panel('confirm','NEW VOYAGE　／　重开','从晨苔重新出发？',
 '只替换本地双岛试玩进度，不改晨苔和月贝的独立旧档。先导出 JSON 可以备份。',[['先不重开',()=>storageScreen(back),'primary'],
 ['确认重新开始',()=>{bridge.reset();resumeGame();toast('阿壳在帐篷前等你。')}]]);}
""")
m_engine=tx(m_engine,region(m_engine,'function showChart(back,fromDock=false){','function shop(){'),"""function showChart(back){
 modalBack=back;write();panel('voyage-chart','SEA CHART　／　连通海面','晨苔 ⇄ 月贝','小图只读。用方向驶船，不能点地图换岛。',[['收起海图',back,'primary']],
 '只测试两处真实岸锚；不会授予全局通行。','<canvas id="voyageChart" width="390" height="217" aria-label="只读航线"></canvas>');
 bridge.drawChart($('voyageChart').getContext('2d'));
}
function openConnectedTide(game){
 modalBack=()=>{game.consumeBoard();resumeGame()};
 panel('tide-board','沙洲集市 · 潮牌',game.stage().tide.phase==='high'?'现在涨潮':'现在低潮',
 '潮位只影响南坡隐滩。贝背折纸梯、集市主径和干岩副线仍可走。',[
 [game.stage().tide.phase==='high'?'候到低潮':'候到涨潮',()=>{game.waitAtClock();resumeGame()},'primary'],['继续走',modalBack]],'候潮不改变角色位置、物品或战斗进度。');
}
""")
assert m_engine.count("function loop(t){const frame=")==1 # original single RAF owns all fixed steps
master="""const bridge=(()=>{
 const get=(k)=>{try{return store?.getItem(k)||null;}catch(_){return null;}};
 const put=(k,raw)=>{
  for(const n of ['localStorage','sessionStorage'])try{window[n].setItem(k,raw);return n;}catch(_){}
  return 'memory';
 };
 globalThis.RIPPLE_LINKED_COURIER=M1_ATLAS;
 return globalThis.createConnectedRuntime({
  $,canvas:cv,ctx,readRaw:get,writeRaw:put,viewport:()=>({CW,CH,DPR}),
  soundPort:()=>tone(438,.16,'triangle',.20,710),paintSail:boat,toast,openTide:openConnectedTide,
  actions:{move:movement,attackHeld:()=>holdAtk,guardHeld:()=>keys.has('KeyL')||[...pressed.values()].includes('guard')},
  settings:{
   apply(v){save.sound=!!v;if(v)audioUnlock();},
   storage(k){storeKind=k;hasSave=true;},
   beep(id){const f={slash:280,hit:170,pinch:127,tidalWave:95,dash:480,moon:440,bubbles:392,bell:523}[id]||230;tone(f,.17,'triangle',.20,f*.72);}
  },
  morning:{
   parse:checkSave,fresh,legacy:read,position:()=>({x:p.x,y:p.y}),detail:()=>ROOMS[room].n,invalidate:()=>{hudStamp='';},
   snapshot:()=>({data:{...save,nodes:[...save.nodes],room,x:p.x,y:p.y},stamina:p.sp}),
   restore(data,sp){save=data;restoreRoom(data.room,data.x,data.y);p.sp=clamp(sp,0,maxSP());p.ifr=0;return {x:p.x,y:p.y};},
   canBerth(q){return M2.walkable(q.x,q.y,WORLD.world.playerRadius)&&!M2.inArena(q.x,q.y)&&M2.markRegion(q.x,q.y)==='dock';},
   clearTransient(){
    const before={effects:fx.length+ripples.length+labels.length,fighters:mobs.length+Number(!!m2Boss),action:p.atk>0||p.dodge>0};
    if(m2Boss)m2ExitArena();
    m2Grove=[];mobs=[];fx=[];ripples=[];labels=[];clearArenaMarks();m2SourceEpoch=0;m2Epoch++;
    p.atk=p.dodge=p.follow=p.cd=p.vx=p.vy=p.moving=p.hurt=0;
    p.trace.length=0;attackBuffer=dodgeBuffer=hitstop=shake=winDelay=0;
    return {activeEffects:fx.length+ripples.length+labels.length,activeFighters:mobs.length+Number(!!m2Boss),before};
   },
   walkSprite(c,t){return sprite(c,Math.floor(t*11)%2?'heroWalkA':'heroWalkB')||sprite(c,'hero')},
   inspect:()=>({x:p.x,y:p.y,region:room,mode,hp:save.hp,maxHp:maxHP(),stamina:p.sp,tea:save.tea,
     shards:save.shards,spentNodes:[...save.nodes],bossCleared:save.boss,gladeCleared:save.grove,clover:save.clover,weapon:save.weapon,
     context:nearestCtx(),effects:{particles:fx.length,rings:ripples.length,labels:labels.length},boss:!!m2Boss,time:worldTime})
  }
 });
})();
globalThis.__rippleVoyageInspect=()=>({...bridge.inspect(),jo:{...jo},mode}); // copied data, never commands or page messages
if(bridge.continueFlag)hasSave=true;
"""
m_engine=tx(m_engine,"resize();restoreRoom(save.room,save.x,save.y);titleMenu();rAF=requestAnimationFrame(loop);",master+"\nresize();restoreRoom(save.room,save.x,save.y);titleMenu();rAF=requestAnimationFrame(loop);")
m_script=ms[:mi]+moon_core+'\n'+sea_kernel+'\n'+'globalThis.RIPPLE_LINKED_SEA_PLAN='+json_text(plan)+';\n'
m_script+='\n'.join(js(f) for f in ['voyage-save.js','berth-router.js','connected-runtime.js'])+'\n'+moon_adapt+sea_adapt+m_engine
assert '</script' not in m_script.lower()
page=tx(base,ms,m_script)
page=tx(page,"<title>涟漪群岛 · 晨苔岛</title>","<title>涟漪群岛 · 晨苔 ⇄ 月贝接缝试玩</title>") if "<title>涟漪群岛 · 晨苔岛</title>" in page else re.sub(r'<title>.*?</title>','<title>涟漪群岛 · 晨苔 ⇄ 月贝接缝试玩</title>',page,count=1)
page=tx(page,'<div id="roomTag"></div>','<div id="roomTag"></div><div id="tideTag" role="status" hidden></div>')
page=tx(page,'id="bossHud" hidden>苔跳王 · 大团子','id="bossHud" hidden><span id="bossName">苔跳王 · 大团子</span>')
page=tx(page,'</style>',"""
#tideTag{position:absolute;left:50%;top:calc(1% + 29px);transform:translateX(-50%);padding:2px 9px;border-radius:12px;background:#225561e0;color:#fbefd5;font-size:clamp(9px,1.9vh,13px);white-space:nowrap}
#tideTag[data-low="low"],#tideTag[data-phase="low"]{background:#674b2de2}
#guard[data-locked="0"]{opacity:1}
#voyageChart{display:block;width:min(100%,505px);height:auto;border-radius:6px;pointer-events:none}
@media(orientation:portrait){#tideTag{top:calc(11% + 26px)}}
</style>""")
# Deny external modules, iframes, cross-origin connections, and gadget navigation from backup text.
page=tx(page,'<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; connect-src \'none\'; frame-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'">')
assert re.search(r'<iframe|addEventListener\([\'"]message|\.postMessage\(',page,re.I) is None
assert page.count('id="game"')==page.count('id="hud"')==1 and len(re.findall(r'<script>',page))==1
out=a.out.resolve()
if not out.is_relative_to(ROOT/'dist'):raise ValueError('Output must stay in connected candidate dist')
out.parent.mkdir(parents=True,exist_ok=True);out.write_text(page,encoding='utf-8')
record={'sources':locked,'output':{'file':out.name,'sha256':H(page.encode()),'bytes':len(page.encode())},'kind':'qa slice, no story rights',
 'runtime':'Actual Morning and Moon engines; one shared Canvas and fixed-step loop; no iframe/network.'
}
(ROOT/'qa'/'connected'/'build-lineage.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(record['output'],ensure_ascii=False))
