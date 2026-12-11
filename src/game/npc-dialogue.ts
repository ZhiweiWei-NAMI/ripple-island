import {recordBellParcel} from './bell-parcel.ts';
import type {GameState,V2} from './contract.ts';
import type {Cmd,Frame} from './simulation.ts';
import {OUTER,TRADES,type OuterId} from './campaign-types.ts';
import type {KeeperContact,KeeperEmotion} from './keeper-stories.ts';
import {walkable,type WorldSite} from '../islands/world.ts';

/** There are five actual merchants. A rest point, landmark or decoration is not a sixth trader. */
export const TALKERS = {
 'morning-moss':{name:'阿壳',asset:'ake',tint:'#528268',mark:'shell'},
 'moon-shell':{name:'青蛙',asset:'frog',tint:'#4c8280',mark:'reed'},
 'purple-bell':{name:'音痴钟壳兽',asset:'bell',tint:'#837099',mark:'bell'},
 'red-maple':{name:'偷糖小狐狸',asset:'fox',tint:'#a75a46',mark:'leaf'},
 'wind-lantern':{name:'修灯学徒',asset:'apprentice',tint:'#88703e',mark:'lamp'}
} as const;
export const KEEPER_MAX_DISTANCE=3.2;
// 120ms minimum post-close combat lock so dialogue exit taps never swing at the NPC.
export const KEEPER_RECOVERY_MS=120;
export const KEEPER_RECOVERY_TICKS=Math.ceil((KEEPER_RECOVERY_MS/1000)*60);
export const KEEPER_LOCKED_COMBAT_ACTIONS=['attack','guard','dodge'] as const;
export const KEEPER_TYPE_STEP=2; // 2 ticks at 60Hz (~33.3ms/glyph, within 28-35ms/glyph).
export const KEEPER_TYPE_MS_PER_GLYPH=(KEEPER_TYPE_STEP/60)*1000;

export const DIALOGUE_STATES = ['first-meet','missing-item','trade-complete','after-trade'] as const;
export type DialogueState = (typeof DIALOGUE_STATES)[number];
export type DialoguePages = readonly [string,string] | readonly [string,string,string];
export type DialogueBranch = {
 readonly state:DialogueState;
 readonly emotion:KeeperEmotion;
 readonly pages:DialoguePages;
};
export type NpcDialogueTree = {
 readonly island:OuterId;
 readonly speaker:string;
 readonly persona:string;
 readonly states:Readonly<Record<DialogueState,DialoguePages>>;
 readonly finalThanks?:DialoguePages;
};

type Visitor = Exclude<OuterId,'morning-moss'>;

const VISITOR_FIRST_MEET: Record<Visitor,string> = {
 'moon-shell':'叫我青蛙就行。嘘……潮水咕咚咕咚拍岸，跟我一个嗓门呢。',
 'purple-bell':'我是钟壳兽。人家敲钟都准时报时，偏我一敲就跑调，真愁人。',
 'red-maple':'叫我小狐狸吧！本狐的鼻子比海风还灵，隔着浪都能闻着糖香。',
 'wind-lantern':'我在这工坊学修灯。你听，纸翼没绷匀，海风一穿缝就吱呀响。',
};

const VISITOR_REVISIT: Record<Visitor,string> = {
 'moon-shell':'又来陪我泡潮水啦？等泳圈漂回来了，咱俩一齐躺着听浪。',
 'purple-bell':'你回来得正好！快替我听听，刚那声咚是不是又敲低半拍了？',
 'red-maple':'我认得你的脚步声！快老实交代，兜里今天藏了甜丝丝的没？',
 'wind-lantern':'你回来啦。灯架的榫卯我都校平了，就差那片耐风的纸翼。',
};

const VISITOR_NEUTRAL: Record<Visitor,string> = {
 'moon-shell':'嘘，听见那声咕咚没？不是我打嗝，是涨潮拍石头呢。',
 'purple-bell':'叮、咚……哎哟，我又把高音低音敲反了，钟锤都不听使唤。',
 'red-maple':'站住别动，让我凑近闻闻你的口袋，就闻一小下！',
 'wind-lantern':'灯架骨架并没坏，你仔细瞧，独独缺一片够韧的耐风纸翼。',
};

const VISITOR_CLUE: Record<Visitor,string> = {
 'moon-shell':`我的「${TRADES[0]}」还在晨苔岛晾着，替我问问阿壳吧。`,
 'purple-bell':`月贝岛的青蛙藏着只「${TRADES[1]}」，好想请它陪我一起跑调。`,
 'red-maple':`紫钟岛的钟壳兽守着罐「${TRADES[2]}」，光想想我牙都要黏住啦。`,
 'wind-lantern':`赤枫岛小狐狸那只「${TRADES[3]}」纸筋极韧，正好补翼。`,
};

const VISITOR_DETOUR: Partial<Record<Visitor,readonly string[]>> = {
 'purple-bell':['不过得先去晨苔岛找阿壳拿泳圈，青蛙泡舒坦了才肯开嗓呢。'],
 'red-maple':[
  '快先去晨苔岛找阿壳拿泳圈呀，磨磨蹭蹭的本狐都等饿啦！',
  '先把泳圈送去月贝岛呗，青蛙手里才有钟壳兽想要的宝贝。',
 ],
 'wind-lantern':[
  '先去晨苔岛跑一趟吧，论起针线活儿，阿壳比我更在行。',
  '泳圈得先送月贝岛，青蛙那里接着下一环物件。',
  '先把小海螺带去紫钟岛，钟壳兽手里有小狐狸惦记的蜂糖。',
 ],
};

const MORNING_MOSS_MIDWAY: readonly DialoguePages[] = [
 [
  '那圈线脚我刚收圆，摸摸看，软乎乎的不扎手吧？',
  `先把「${TRADES[0]}」送到月贝岛，青蛙下水正等着它呢。`,
 ],
 [
  '眼罩还没影儿呢，倒先听见你怀里的小海螺在嘀咕了。',
  '带去紫钟岛吧，那位钟壳兽准能跟它哼到一块儿去。',
 ],
 [
  '好甜的香味！我还当你兜里藏了花瓣，原来是蜂糖罐呀。',
  '赤枫岛的小狐狸鼻子最尖，先送去给它，我的午睡眼罩不急。',
 ],
 [
  '这只纸风车虽压扁了，可纸翼里的竹筋还挺拔着呢。',
  '先去风灯岛找修灯学徒，顺带替我问一声午睡眼罩。',
 ],
];

const MORNING_MOSS_FINAL_THANKS = (item:string):DialoguePages => [
 `哎呀，真是我的「${TRADES[4]}」！这道歪针脚我一摸就认得！`,
 '跑完五岛还记挂着我打盹的小事，你这趟风浪没白闯呀。',
 `快低低头，让我把「${item}」稳稳系在你的伞扣上！`,
];

const TRADE_HANDOFF: Record<OuterId,(item:string)=>DialoguePages> = {
 'morning-moss': item => [
  '我是阿壳！听说你要出海寻五岛印记，快把这件热乎物件捎上。',
  `这只「${item}」刚晾好，月贝岛的青蛙还惦记着呢。`,
 ],
 'moon-shell': item => [
  '咕哇！我的泳圈回来啦！你按按，里头还鼓着半口海风呢！',
  `这只「${item}」送你，带去紫钟岛准能遇上同道中人。`,
 ],
 'purple-bell': item => [
  '呜哇！你听这只小海螺，竟然跟我跑在同一个调子上！',
  '活了这么久头一回找着合拍的搭档，我敲钟都有底气啦！',
  `这罐「${item}」归你！赤枫岛那只小狐狸最馋这口甜。`,
 ],
 'red-maple': item => [
  '整罐蜂糖都归本狐啦？快帮我把盖子拧紧，不然我当场就舔光！',
  `喏，这只「${item}」换给你，才不是我一屁股坐扁的！`,
  '拿去风灯岛找修灯学徒吧，那纸翼结实得很，他一眼就能认出。',
 ],
 'wind-lantern': item => [
  '没错，就是这种耐风纸翼！折痕和竹筋都在，我能把它重新撑稳。',
  '等我把边角压实上蜡，这盏风灯就能扛住整晚的急风了。',
  `这件「${item}」托你带回晨苔岛，阿壳午歇时正好用上。`,
 ],
};

const AFTER_TRADE_CHAT: Record<OuterId,DialoguePages> = {
 'morning-moss':[
  '抬一下伞让我瞧瞧，晴雨草的结头可还服帖？',
  '嗯，草叶迎风晃得灵巧，绳扣却半点没松。',
  '往后出海累了就回晨苔岛坐坐，我这儿总留着热茶和干帕子。',
 ],
 'moon-shell':[
  '我现在整天浮在你送回来的泳圈里，跟着潮水一颠一颠的。',
  '本来想数清楚浪花打了几个哈欠，数到第三朵就犯困了。',
  '结果先打哈欠的变成了我自己，咕咚……慢着点走呀。',
 ],
 'purple-bell':[
  '找到音准啦！海螺唱一声，我的大钟就稳稳敲上一拍。',
  '廊里的风都跟着这个拍子轻快打转呢。',
  '蜂糖香正飘向赤枫岛，顺着海风去看看小狐狸吧！',
 ],
 'red-maple':[
  '干嘛老盯着本狐的嘴角看？那一圈红亮亮的是枫叶映的！',
  '至于亮晶晶那道金边……咳，本狐就顺嘴舔了一下罐盖嘛！',
  '这罐紫钟蜂糖可是全岛最香的，我才舍不得一口气吃完呢。',
 ],
 'wind-lantern':[
  '我特地给新补的纸翼留了半指泄风口，既挡浪又不憋劲。',
  '你站近些听，急风顺着缝滑过去，整盏灯半点都不吱呀乱叫了。',
  '手艺活就怕急，把分寸量准了，灯火自然能亮到天明。',
 ],
};

/** Five island traders × four explicit dialogue states (plus 阿壳's step-6 final thanks). */
export const NPC_DIALOGUE_TREES: Readonly<Record<OuterId,NpcDialogueTree>> = {
 'morning-moss':{
  island:'morning-moss',
  speaker:TALKERS['morning-moss'].name,
  persona:'晨苔岛温暖热心的小摊主，边补线脚边照应过路船客',
  states:{
   'first-meet':[
    '我是阿壳，在晨苔岛守着这方小摊。听说你来寻五岛印记？',
    '听说你要寻五岛印记，摊边晾着件东西，正等你顺路捎去月贝岛。',
    '先歇口气别急，等会儿拿稳了再启程也不迟。',
   ],
   'missing-item':MORNING_MOSS_MIDWAY[0],
   'trade-complete':TRADE_HANDOFF['morning-moss'](TRADES[0]),
   'after-trade':AFTER_TRADE_CHAT['morning-moss'],
  },
  finalThanks:MORNING_MOSS_FINAL_THANKS(TRADES[5]),
 },
 'moon-shell':{
  island:'moon-shell',
  speaker:TALKERS['moon-shell'].name,
  persona:'月贝岛慢悠悠爱泡潮水的滩涂小贩，说话带水汽与咕咚声',
  states:{
   'first-meet':[VISITOR_FIRST_MEET['moon-shell'],VISITOR_CLUE['moon-shell']],
   'missing-item':[VISITOR_REVISIT['moon-shell'],VISITOR_CLUE['moon-shell']],
   'trade-complete':TRADE_HANDOFF['moon-shell'](TRADES[1]),
   'after-trade':AFTER_TRADE_CHAT['moon-shell'],
  },
 },
 'purple-bell':{
  island:'purple-bell',
  speaker:TALKERS['purple-bell'].name,
  persona:'紫钟岛憨厚苦恼自己敲钟总跑调的守钟人',
  states:{
   'first-meet':[VISITOR_FIRST_MEET['purple-bell'],VISITOR_CLUE['purple-bell']],
   'missing-item':[VISITOR_REVISIT['purple-bell'],VISITOR_CLUE['purple-bell']],
   'trade-complete':TRADE_HANDOFF['purple-bell'](TRADES[2]),
   'after-trade':AFTER_TRADE_CHAT['purple-bell'],
  },
 },
 'red-maple':{
  island:'red-maple',
  speaker:TALKERS['red-maple'].name,
  persona:'赤枫岛古灵精怪、嘴馋又爱炫耀的小狐狸',
  states:{
   'first-meet':[VISITOR_FIRST_MEET['red-maple'],VISITOR_CLUE['red-maple']],
   'missing-item':[VISITOR_REVISIT['red-maple'],VISITOR_CLUE['red-maple']],
   'trade-complete':TRADE_HANDOFF['red-maple'](TRADES[3]),
   'after-trade':AFTER_TRADE_CHAT['red-maple'],
  },
 },
 'wind-lantern':{
  island:'wind-lantern',
  speaker:TALKERS['wind-lantern'].name,
  persona:'风灯岛认真严谨、手巧专注的工坊学徒',
  states:{
   'first-meet':[VISITOR_FIRST_MEET['wind-lantern'],VISITOR_CLUE['wind-lantern']],
   'missing-item':[VISITOR_REVISIT['wind-lantern'],VISITOR_CLUE['wind-lantern']],
   'trade-complete':TRADE_HANDOFF['wind-lantern'](TRADES[4]),
   'after-trade':AFTER_TRADE_CHAT['wind-lantern'],
  },
 },
};

/** Resolve which of the four dialogue states applies at the accepted interaction. */
export function resolveDialogueState(
 id:OuterId,
 item:string|null,
 step:number,
 contact:KeeperContact,
):DialogueState {
 if(item!==null)return 'trade-complete';
 if(id==='morning-moss'){
  if(step>=TRADES.length)return 'after-trade';
  return step===0&&contact==='first'?'first-meet':'missing-item';
 }
 if(step>OUTER.indexOf(id))return 'after-trade';
 return contact==='first'?'first-meet':'missing-item';
}

/** Resolve the full dialogue branch (state, overhead emote, and 2–3 authored pages). */
export function resolveNpcDialogue(
 id:OuterId,
 item:string|null,
 step:number,
 contact:KeeperContact,
):DialogueBranch {
 const state=resolveDialogueState(id,item,step,contact);
 if(state==='trade-complete'){
  const gift=item??TRADES[id==='morning-moss'&&step===TRADES.length?5:OUTER.indexOf(id)];
  if(id==='morning-moss'&&step===TRADES.length){
   return {state,emotion:'thanks',pages:MORNING_MOSS_FINAL_THANKS(gift)};
  }
  const handoff=TRADE_HANDOFF[id](gift);
  if(id==='morning-moss'||contact!=='first')return {state,emotion:'thanks',pages:handoff};
  if(id==='moon-shell')return {state,emotion:'thanks',pages:[VISITOR_FIRST_MEET[id],handoff[0],handoff[1]]};
  if(id==='purple-bell'){
   return {state,emotion:'thanks',pages:[
    VISITOR_FIRST_MEET[id],
    '呜哇！这只小海螺竟然跟我跑在同一个调子上，太合拍啦！',
    handoff[2]!,
   ]};
  }
  if(id==='red-maple'){
   return {state,emotion:'thanks',pages:[
    VISITOR_FIRST_MEET[id],
    handoff[0],
    `喏，「${gift}」归你！风灯岛的修灯学徒识货得很。`,
   ]};
  }
  return {state,emotion:'thanks',pages:[VISITOR_FIRST_MEET[id],handoff[0],handoff[2]!]};
 }
 if(state==='after-trade'){
  return {state,emotion:'chat',pages:AFTER_TRADE_CHAT[id]};
 }
 if(id==='morning-moss'){
  if(state==='first-meet'){
   return {state,emotion:'hello',pages:NPC_DIALOGUE_TREES['morning-moss'].states['first-meet']};
  }
  if(step>=1&&step<TRADES.length){
   return {state,emotion:'chat',pages:MORNING_MOSS_MIDWAY[step-1]!};
  }
  return {state,emotion:'request',pages:['借我一点海光，针眼儿太小啦。','好了，线头穿过去了，先去月贝岛瞧瞧吧。']};
 }
 const greeting=contact==='first'?VISITOR_FIRST_MEET[id]:contact==='repeat'?VISITOR_REVISIT[id]:VISITOR_NEUTRAL[id];
 const clue=VISITOR_CLUE[id];
 const next=VISITOR_DETOUR[id]?.[step];
 const pages:DialoguePages=next?[greeting,clue,next]:[greeting,clue];
 return {state,emotion:state==='first-meet'?'hello':'request',pages};
}

type Page={text:string;glyphs:string[]};
export type KeeperSpeech = {
 id:number;epoch:number;island:OuterId;name:string;asset:string;tint:string;mark:string;text:string;
 site:V2;speaker:V2;openedAt:number;pageAt:number;page:number;pages:Page[];revealed:boolean;
};
/** One opening stamp belongs to the session; dialogueState follows the page being read. */
export type OpenKeeperSpeech = KeeperSpeech & {readonly emotion:KeeperEmotion;readonly dialogueState:DialogueState;readonly bellStage?:'offkey-before'|'conch-duet'|'tuned-after'};
type Session={epoch:number;line:OpenKeeperSpeech|null;guardUntil:number;closedAtMs:number;lockGeneration:number;heldMask:number;requestedPage:number};
const sessions=new WeakMap<GameState,Session>();let serial=0;
function session(s:GameState,make=false){
 const old=sessions.get(s);if(old?.epoch===s.epoch)return old;
 if(old)sessions.delete(s);
 if(make){const k:Session={epoch:s.epoch,line:null,guardUntil:-1,closedAtMs:-1,lockGeneration:0,heldMask:0,requestedPage:-1};sessions.set(s,k);return k;}
}
/** The same physical feet as StallKeepers; not a prompt rectangle or a guessed distance from the head. */
export function keeperStand(id:OuterId,site:V2):V2{
 return {x:site.x+(id==='morning-moss'?.97:.80),z:site.z-(id==='morning-moss'?.47:.40)};
}
/** Reach requires an open segment to the actual serving point. Authored stall poles, counter, shore,
 * dungeon portals and fold barriers reuse the same land walkability contract. This never affects
 * the player's movement, region, standing radius, or the other candidate sites. */
export function keeperApproach(s:GameState,id:OuterId,site:WorldSite){
 const h=s.hero,dx=h.x-site.x,dz=h.z-site.z,d=Math.hypot(dx,dz);
 if(d>site.reach||!s.journey||s.journey.island!==id||s.journey.region!=='land')return false;
 const n=Math.ceil(d/.105);for(let i=1;i<n;i++){
  const t=i/n;if(!walkable(id,{x:site.x+dx*t,z:site.z+dz*t},.045,s.journey.flags))return false;
 }
 return true;
}
export function speakAtTrade(s:GameState,id:OuterId,site:V2,item:string|null,step:number,contact:KeeperContact){
 const a=TALKERS[id],branch=resolveNpcDialogue(id,item,step,contact);
 // Campaign has already committed this actual 0→1 handoff. Only split what
 // the reader sees on its pages, never the reward, receipt or contact log.
 const firstFloat=id==='morning-moss'&&contact==='first'&&step===1&&item===TRADES[0];
 const script:DialoguePages=firstFloat?[
  NPC_DIALOGUE_TREES['morning-moss'].states['first-meet'][0],
  `「${item}」刚晾好，多谢你捎去月贝岛给青蛙！`,
 ]:branch.pages;
 const text=script.join(' ');
 const pages=script.map(text=>({text,glyphs:[...text]}));
 const bellStage=id==='purple-bell'?(item===TRADES[2]&&step===3?'conch-duet':step>=3?'tuned-after':'offkey-before'):undefined;
 const line:OpenKeeperSpeech={emotion:firstFloat?'hello':branch.emotion,...(bellStage?{bellStage}:{}),
  get dialogueState(){return firstFloat&&this.page===0?'first-meet':branch.state;},
  id:++serial,epoch:s.epoch,island:id,name:a.name,asset:a.asset,tint:a.tint,mark:a.mark,text,
  site:{x:site.x,z:site.z},speaker:keeperStand(id,site),
  openedAt:s.tick,pageAt:s.tick,page:0,pages,revealed:false};
 recordBellParcel(s,id,item,step,line);
 const k=session(s,true)!;
 k.line=line;k.requestedPage=-1;
 // Reopening a bubble inside a prior 120ms recovery window immediately invalidates
 // the stale timer and re-enters the locked state under a new generation.
 k.guardUntil=-1;k.closedAtMs=-1;k.lockGeneration++;
 return line;
}
export function closeKeeperSpeech(s:GameState,nowMs?:number){
 const k=session(s);
 if(k?.line){
  k.line=null;k.requestedPage=-1;k.guardUntil=s.tick+KEEPER_RECOVERY_TICKS;
  k.closedAtMs=typeof nowMs==='number'&&Number.isFinite(nowMs)?nowMs:s.elapsed*1000;
 }
}
export function keeperSpeech(s:GameState){
 const k=session(s),l=k?.line;if(!l)return null;
 // Elapsed reading time alone never dismisses an active reader.
 if(s.paused||!s.journey||s.journey.region!=='land'||s.journey.island!==l.island||
    s.journey.transition||s.hero.hp<=0||Math.hypot(l.speaker.x-s.hero.x,l.speaker.z-s.hero.z)>KEEPER_MAX_DISTANCE){
  closeKeeperSpeech(s);return null;
 }
 return l;
}
/** A foreground Esc may consume exactly one currently active world session, never a cached HUD line. */
export function cancelKeeperReading(s:GameState,nowMs?:number):boolean {
 if(!s.playing||s.paused||!keeperSpeech(s))return false;
 closeKeeperSpeech(s,nowMs);return true;
}
export function keeperGlyphCount(l:KeeperSpeech,tick:number){
 const n=l.pages[l.page].glyphs.length;
 return l.revealed?n:Math.min(n,1+Math.max(0,Math.floor((tick-l.pageAt)/KEEPER_TYPE_STEP)));
}
/** Two-stage bubble click/tap contract:
 * - While typing: reveal full current page without turning/closing; ignore if the final glyph
 *   landed between pointerdown and pointerup so a reveal gesture can never skip a page.
 * - Once complete: advance to the next page. Only the labeled button may close the final page. */
export function resolveBubbleTapAction(l:KeeperSpeech,tick:number,startedWhileTyping:boolean,region:'paper'|'turn'):'reveal'|'page'|'close'|'ignore'{
 const len=l.pages[l.page].glyphs.length;
 if(startedWhileTyping){
  return keeperGlyphCount(l,tick+1)>=len?'ignore':'reveal';
 }
 if(keeperGlyphCount(l,tick)<len)return 'reveal';
 return l.page+1<l.pages.length?'page':region==='turn'?'close':'ignore';
}
/** A tap on the actual paging button can finish reading even if a nearby rest site now
 * has ordinary E focus. It still passes the same one-shot, fixed-tick interaction entry. */
export function requestKeeperPage(s:GameState){
 const l=keeperSpeech(s);if(!l)return false;session(s)!.requestedPage=l.id;return true;
}
export function consumeKeeperPage(s:GameState){
 const k=session(s);if(!k)return false;const yes=!!k.line&&k.requestedPage===k.line.id;k.requestedPage=-1;return yes;
}
export function advanceKeeperSpeech(s:GameState){
 const l=keeperSpeech(s);if(!l)return null;
 if(keeperGlyphCount(l,s.tick)<l.pages[l.page].glyphs.length){l.revealed=true;return 'reveal' as const;}
 if(l.page+1>=l.pages.length){closeKeeperSpeech(s);return 'close' as const;}
 l.page++;l.pageAt=s.tick;l.revealed=false;
 return 'page' as const;
}
const preserved=[['attack','heldAttack',1],['guard','heldGuard',2],['dodge','heldDodge',4]] as const;
/** Read, consume and re-arm at the one simulation input boundary. Held actions swallowed by a
 * conversation cannot resume on an old finger after the lock expires; a release re-arms that input. */
/** True while an Animal-Crossing-style NPC bubble is open or within the 120ms post-close cooldown. */
export function isKeeperCombatLocked(s:GameState,nowMs?:number):boolean {
 if(keeperSpeech(s))return true;
 const k=session(s);
 if(!k||k.guardUntil<0)return false;
 if(typeof nowMs==='number'&&Number.isFinite(nowMs)&&k.closedAtMs>=0){
  return nowMs-k.closedAtMs<KEEPER_RECOVERY_MS;
 }
 return s.tick<k.guardUntil;
}
/** Remaining post-close combat lock duration in ms (KEEPER_RECOVERY_MS while open, 0 once unlocked). */
export function keeperCombatLockRemainingMs(s:GameState,nowMs?:number):number {
 if(keeperSpeech(s))return KEEPER_RECOVERY_MS;
 const k=session(s);
 if(!k||k.guardUntil<0)return 0;
 if(typeof nowMs==='number'&&Number.isFinite(nowMs)&&k.closedAtMs>=0){
  return Math.max(0,KEEPER_RECOVERY_MS-Math.max(0,nowMs-k.closedAtMs));
 }
 const leftTicks=Math.max(0,k.guardUntil-s.tick);
 return leftTicks>0?Math.min(KEEPER_RECOVERY_MS,(leftTicks/60)*1000):0;
}
/** Monotonic generation counter incremented on each dialogue open to invalidate stale close windows. */
export function keeperLockGeneration(s:GameState):number {
 return session(s)?.lockGeneration??0;
}
export function protectKeeperInput(s:GameState,f:Frame&{edges:Set<Cmd>},opening:boolean,nowMs?:number){
 const line=keeperSpeech(s),k=session(s,opening);if(!k)return false;
 const inCooldown=k.guardUntil>=0&&(
  typeof nowMs==='number'&&Number.isFinite(nowMs)&&k.closedAtMs>=0
   ? nowMs-k.closedAtMs<KEEPER_RECOVERY_MS
   : s.tick<k.guardUntil
 );
 const locked=opening||!!line||inCooldown;
 for(const [action,held,bit]of preserved){
  if(!f[held])k.heldMask&=~bit;
  if(locked&&f[held])k.heldMask|=bit;
  if(locked||k.heldMask&bit){f[held]=false;f.edges.delete(action);}
 }
 return locked;
}
