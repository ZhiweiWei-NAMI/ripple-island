import { ARCHIPELAGO, dist, roomInfo, siteOf, type WorldPoint } from '../islands/world.ts';
import { WORLD, type GameState } from '../game/contract.ts';
import { NAMES, OUTER, BOSS_NAMES, TRADES, type Journey, type OuterId } from '../game/campaign-types.ts';
import type { IslandId } from '../islands/contract.ts';
import type { Modality } from './pointers.ts';
import { keycap, padcap, moveCaps, displayCode, PAPER_BINDINGS, type ActionName } from './bindings.ts';
import { touchVerb } from './course.ts';
import { cliffLaunchText, fieldFaceLabel } from './learned-action.ts';
export const MOON_NEXT_GOAL='前往紫钟岛';
export const WIND_GLIDE_GOAL='前往峭壁起飞台滑翔至中心灯塔';
export type Side='main'|'field'|'secret'|'trade';
/** There is no parcel before the first exchange or after 阿壳 receives the eyemask.
 * Read the same earned step as the pack; selecting a guide never awards an item. */
export function pendingTrade(j:Journey|undefined){
 if(!j||j.tradeStep<1||j.tradeStep>=TRADES.length)return null;
 const island=OUTER[j.tradeStep]??OUTER[0];
 return {step:j.tradeStep,item:TRADES[j.tradeStep-1],island,port:NAMES[island].replace(/岛$/,'')+'码头'};
}
/** A cargo itinerary crosses scene epochs but must never leak onto a newly imported diary. */
export function selectedSide(side:Side,origin:IslandId|null,owner:Journey|undefined,j:Journey|undefined):Side{
 if(side==='trade')return j&&owner===j&&pendingTrade(j)?'trade':'main';
 return j&&origin===j.island?side:'main';
}
export interface Goal { id:string; title:string; instruction:string; target?:WorldPoint; reach?:number; region?:'land'|'sea'|'arena'; island?:IslandId; optional?:boolean; combat?:boolean; }
export interface Visit { id:string; label:string; room?:string; kind?:'trade'|'rest'; }
export const visits:Record<OuterId,Visit[]>={
 'morning-moss':[{id:'ake',label:'去码头找阿壳',kind:'trade'},{id:'grove',label:'穿过苔林广场',room:'grove'},{id:'camp',label:'去纸雾长椅歇脚',kind:'rest'}],
 'moon-shell':[{id:'tide',label:'走进涨落潮谜阵',room:'tide-maze'},{id:'camp',label:'在钓鱼石凳补茶',kind:'rest'}],
 'purple-bell':[{id:'door',label:'穿过地牢入口',room:'entrance'},{id:'foyer',label:'走进序厅',room:'vestibule'},{id:'forge',label:'经过中段锻钟室',room:'middle-forge'}],
 'red-maple':[{id:'leaves',label:'穿过落叶迷廊',room:'maze'},{id:'spring',label:'走到蒸汽枫泉',room:'spring'}],
 'wind-lantern':[{id:'headwind',label:'进入逆风走廊',room:'headwind'},{id:'camp',label:'在守夜蟹歇脚台补茶',kind:'rest'},{id:'works',label:'经过寄居蟹工坊',room:'workshop'}],
};
export const stageAnchor=(i:OuterId,g:Visit)=>g.kind?siteOf(i,g.kind):ARCHIPELAGO[i].rooms.find(r=>r.id===g.room)?.at;
/** Waypoints are advisory and never advance the game. Anchor arrival / real rest or exchange advances a prompt; a menu toggle cannot award a seal. Entitlements remain the journey's alone. */
export class WalkNotes {
 private route=new WeakMap<Journey,Map<IslandId,number>>();
 at(j:Journey){return this.route.get(j)?.get(j.island)??0;}
 private advance(j:Journey,id:IslandId,n:number){let a=this.route.get(j);if(!a){a=new Map();this.route.set(j,a);}a.set(id,Math.max(a.get(id)||0,n));}
 skip(j:Journey){const i=j.island as OuterId;if(visits[i])this.advance(j,i,visits[i].length);}
 observe(s:GameState){const j=s.journey;if(!j||j.region!=='land')return;const i=j.island as OuterId,rows=visits[i];if(!rows)return;
  if(j.attempts[i]||j.clears.includes(i)||j.keys.includes(i)||s.context?.id==='boss')return this.advance(j,i,rows.length);
  if(!this.route.get(j)?.has(i)){
   // A diary can reopen midway along an island. Use the current real room to
   // skip earlier recommended stops, not to claim an exchange, camp or seal.
   const learnedAtFlag=j.flags.includes('field:'+i)&&s.context?.id==='skirmish';
   // A genuine saved victory beside the optional flag is already beyond the
   // landing tour. Do not send a returning player back to the entrance.
   let local=learnedAtFlag?rows.length:0;const here=roomInfo(i,s.hero);for(let k=0;k<rows.length;k++){const pin=stageAnchor(i,rows[k]);if(pin&&roomInfo(i,pin).id===here.id&&dist(pin,s.hero)<Math.max(1.8,here.r*.9))local=Math.max(local,k);}this.advance(j,i,local);
  }if(i==='morning-moss'&&j.tradeStep>0)this.advance(j,i,1);
  for(let k=0;k<rows.length;k++){const r=rows[k],p=stageAnchor(i,r);if(!p)continue;if((r.kind==='rest'&&s.hero.phase==='rest'&&(i!=='wind-lantern'||s.windRest?.seatedTick!==undefined)&&dist(p,s.hero)<1.3)||(!r.kind&&dist(p,s.hero)<1.25))this.advance(j,i,k+1);}
 }
}
export function actionWord(a:ActionName,m:Modality,j:Journey,what='互动'){
 if(m==='touch'){if(a==='interact')return `点「${touchVerb(what)}」`;if(a==='attack'||a==='dodge'||a==='guard')return `点「${fieldFaceLabel(a,j.skills,j.travel)}」`;return a==='pause'?'点暂停':'点茶壶';}
 return `按 ${m==='pad'?padcap(a):keycap(a)}`;
}
export function nextIsland(j:Journey):IslandId{return OUTER.find(i=>!j.keys.includes(i))||'lighthouse-center';}
export function objective(s:GameState,m:Modality,notes:WalkNotes,side:Side='main'):Goal|null{
 const j=s.journey;if(!j)return null;const here=j.island,want=nextIsland(j),loc=ARCHIPELAGO[here],at=s.hero,c=s.context;
 // Prior to the first lighthouse landing only. Side errands and subsequent visits keep their own goals.
 const firstGlide=here==='wind-lantern'&&j.keys[4]===here&&j.skills.includes('glide')&&j.ending==='unlit'&&!j.visited.includes('lighthouse-center');
 const moonToPurple=here==='moon-shell'&&j.keys[1]===here&&want==='purple-bell';
 const use=(verb:string)=>actionWord('interact',m,j,verb);const move=m==='touch'?'左手推摇杆':m==='pad'?'推左摇杆':`用 ${moveCaps().split(' / ')[0]} 或方向键移动`;
 const target=(id:string,title:string,instruction:string,p:WorldPoint,reach:number,region:Goal['region']=j.region,extra:Partial<Goal>={}):Goal=>({id,title,instruction,target:p,reach,region,island:here,...extra});
 const local=(siteId:string,title:string,far:string,optional=false):Goal=>{const v=loc.sites.find(n=>n.id===siteId)!;return target((optional?'side:':'')+here+':'+siteId,title,c?.id===v.id?`${use(c.label)}，${c.label}。`:far,v,v.reach,'land',{optional});};
 if(j.region==='arena'){
  const field=j.encounter==='field';if(field){if(s.defeated||(!s.boss?.hp&&!(s.adds||[]).some(f=>f.hp>0)))return target('field-return','从双灯出口回岛',c?.id==='return'?`${use(c.label)}回到原路。`:'去场地西面的双灯之间。',WORLD.arena.exit,.9,'arena',{optional:true});return {id:'field-fight',title:'苔林试手'===j.room?'可选：苔林试手':'可选：'+j.room,instruction:`${actionWord('attack',m,j)}挥击；西侧双灯可随时离场。`,optional:true,combat:true};}
  if(!j.keys.includes(here as OuterId)&&j.clears.includes(here as OuterId))return target('claim:'+here,'到石座拾取钥印',c?.id==='reward'?`${use(c.label)}，把钥印缝上伞。`:'首领已退场。走到东侧亮起的石座，靠近后拾取。',WORLD.arena.reward,1.05);
  if(j.keys.includes(here as OuterId)&&s.defeated)return target('exit:'+here,firstGlide?WIND_GLIDE_GOAL:moonToPurple?MOON_NEXT_GOAL:'从西侧双灯回岛',c?.id==='return'?(moonToPurple?`${use(c.label)}回到岛上，再回码头前往紫钟岛。`:`${use(c.label)}回到岛上。`):firstGlide?'先从试场西侧双灯回岛，再沿跑道去起飞台。':moonToPurple?'月贝印已收好；先从西侧双灯回岛，再回码头前往紫钟岛。':'钥印已经收好；回到西侧双灯。',WORLD.arena.exit,.95);
  return {id:'boss-fight:'+here,title:'迎战'+(BOSS_NAMES[OUTER.indexOf(here as OuterId)]||'守卫'),instruction:`${actionWord('dodge',m,j)}避开地面预警，等它收招再${actionWord('attack',m,j)}。`,combat:true};
 }
 if(side==='trade'){
  const parcel=pendingTrade(j);
  if(parcel){
   const {island,port,item,step}=parcel,prefix='trade:'+step+':',recipient=siteOf(island,'trade')!;
   if(j.region==='sea'){
    if(j.gliding){
     const canLand=c?.id==='land-glide'&&c.detail===NAMES[island];
     return {id:prefix+'glide:'+island,title:'把'+item+'送到'+port,instruction:canLand?use(c!.label)+'收伞落岸。':'飞向'+port+'，或在海面收伞回船，跟随海上光点。',optional:true};
    }
    const near=c?.id==='dock-in:'+island;
    return target(prefix+'sail:'+island,(near?'在':'驶向')+port+(near?'靠岸':''),near?use(c!.label)+'靠岸，带上「'+item+'」。':'沿海上光点驶向'+port+'，在双浮标间松舵靠泊。',ARCHIPELAGO[island].dock.water,.65,'sea',{island,optional:true});
   }
   const spot=here===island?recipient:siteOf(here,'dock')!;
   if(here===island)return target(prefix+'give:'+island,'把'+(step===5?'眼罩交给阿壳':item+'送到交换摊'),c?.id===spot.id?use(c.label)+'，交出「'+item+'」。':'沿光点去'+recipient.label+'，交出「'+item+'」。',spot,spot.reach,'land',{optional:true});
   return target(prefix+'leave:'+here,step===3&&here==='purple-bell'?'带糖罐去赤枫岛':'回'+NAMES[here].replace(/岛$/,'')+'码头上船',c?.id===spot.id?use(c.label)+'扬帆，前往'+port+'。':'带着「'+item+'」去泊船木栈，扬帆前往'+port+'。',spot,spot.reach,'land',{optional:true});
  }
  // A completed delivery is not a continuing side quest.
  side='main';
 }
 if(j.ending==='postcard'&&(side==='main'||j.region!=='land'||here==='lighthouse-center'||(side==='field'?j.flags.includes('field:'+here):j.flags.includes('chest:'+here))))return {id:'done',title:'灯塔已亮，明信片已寄出',instruction:'主线完成。可以返航、换物，或选择尚未探访的支线。'};
 if(j.region==='sea'){
  if(j.gliding){const land=c?.id==='land-glide'&&(!firstGlide||c.detail===NAMES[want]);return {id:'glide:'+want,title:land?'找到落岸位置':'滑翔前往'+NAMES[want],instruction:land?`${use(c!.label)}收伞落岸。`:firstGlide?'穿过海上气流环回体力，飞到中心灯塔上空再收伞落岸。':'循气流回体力。看海图找下一座岛；海上收伞会回到船上。'};}
  const id='dock-in:'+want,near=c?.id===id;return target('sail:'+want,'靠泊'+NAMES[want],near?`${use(c!.label)}，从这里下船。`:m==='touch'?'上下推摇杆给帆，左右推掌舵；驶到双浮标之间松舵。':m==='pad'?'左摇杆前后给帆、左右掌舵；到双浮标之间松舵。':`${displayCode(PAPER_BINDINGS.up[0])} / ${displayCode(PAPER_BINDINGS.down[0])} 给帆，${displayCode(PAPER_BINDINGS.left[0])} / ${displayCode(PAPER_BINDINGS.right[0])} 掌舵；驶到双浮标之间松舵。`,ARCHIPELAGO[want].dock.water,.65,'sea',{island:want});
 }
 if(side!=='main'&&here!=='lighthouse-center'){
  if(side==='field'&&!j.flags.includes('field:'+here))return local('skirmish','选做：到练习旗试手','走到练习旗；只有主动互动才开战。',true);
  if(side==='secret'&&!j.flags.includes('chest:'+here)){
   if(j.flags.includes('puzzle:'+here))return local('chest','选做：打开折纸收藏匣','机关已开，去收藏匣领取。',true);
   const seq=here==='purple-bell'?Math.min(3,(j.puzzles[here]||0)+1):undefined;
   const p=loc.sites.find(q=>q.kind==='puzzle'&&(seq===undefined||q.order===seq))!;
   if(here==='morning-moss'&&!j.skills.includes('wind'))return {id:'locked-cove',title:'选做：瀑帘有回风印',instruction:'先取晨苔钥印学会回风斩，再回来。手记里可以切回主线。',optional:true};
   if(here==='red-maple'&&!j.skills.includes('ember'))return {id:'locked-maple',title:'选做：灯盆缠着枯藤',instruction:'先取赤枫钥印学会余烬回响，再回来。手记里可以切回主线。',optional:true};
   if(here==='wind-lantern'&&!j.skills.includes('glide'))return {id:'locked-wind',title:'选做：风标卡住了',instruction:`还差 ${5 - j.keys.length} 枚钥印。集齐五岛印记后，借五色滑翔伞稳住阵风，再拨正风标。`,optional:true};
   const phrase=here==='morning-moss'?`面向瀑帘纸结，${actionWord('attack',m,j)}普通挥击。每第三击带出回风斩。`:here==='moon-shell'?`等潮位标尺下降，再${use('查看转动潮闸')}扳下贝闸。`:here==='red-maple'?`面对灯盆，${actionWord('attack',m,j)}挥击。集齐三片枫叶可点燃纸藤。`:here==='wind-lantern'?`带着五色伞，到风标旁${use('校正风灯')}拨正灯芯。`:c?.id===p.id?`${use(c.label)}，听这一声。`:'走到对应钟前，再敲响它。';
   return target('side:puzzle:'+here+(seq?':'+seq:''),seq?'选做：第'+seq+'声 · '+p.label:'选做：'+p.label,phrase,p,p.reach,'land',{optional:true});
  }
 }
 if(firstGlide&&side==='main'){
  const pad=siteOf('wind-lantern','updraft')!;
  const hold=cliffLaunchText(m);
  return target('wind-lantern:updraft',WIND_GLIDE_GOAL,c?.id===pad.id?hold+'，朝中心灯塔飞。':'沿跑道站入峭壁气口，再'+hold+'。',pad,pad.reach,'land');
 }
 if(here!==want){return local('dock', '回码头，去'+NAMES[want], '回到泊船木栈，上船再向下一座岛出发。');}
 if(here==='lighthouse-center'){
  if(j.ending==='unlit')return local('lighthouse','点亮中心灯塔','五枚钥印已齐，去广场的聚光镜。');
  if(!j.flags.includes('postcard-open'))return local('postcard','到回声邮亭写明信片','灯塔已经亮起。沿外侧坡道去观风台后的邮亭。');
  return {id:'choose-postcard',title:'选一张明信片寄出',instruction:`${actionWord('pause',m,j)}打开手记，选「折纸船」或「苔跳怪」。`};
 }
 const i=here as OuterId;const stages=visits[i],n=notes.at(j);
 if(n<stages.length){const st=stages[n],p=stageAnchor(i,st)!;if(st.kind)return local(st.kind,st.label,st.kind==='trade'?`${move}，走到针线摊旁，${use('与阿壳交谈')}。`:`到歇脚处，${use('歇脚补茶')}补给。`);
 return target(i+':visit:'+st.id,st.label,`${move}，沿步道走到${loc.rooms.find(r=>r.id===st.room)!.label}。`,p,1.1);}
 return local('boss',j.clears.includes(i)?'回试场取钥印':'去挑战'+BOSS_NAMES[OUTER.indexOf(i)],'到试场门前主动互动；不必清完小怪或密室。');
}
