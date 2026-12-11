import {recordBellParcel} from './bell-parcel.ts';
import type {GameState,V2} from './contract.ts';
import type {Cmd,Frame} from './simulation.ts';
import type {OuterId} from './campaign-types.ts';
import {keeperStoryBeat, type KeeperContact, type KeeperEmotion} from './keeper-stories.ts';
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
// 120ms minimum protection. A fixed 60Hz step cannot open the gate between samples.
export const KEEPER_RECOVERY_TICKS=Math.ceil(.120*60);
export const KEEPER_TYPE_STEP=2; // 2 ticks at 60Hz (~33.3ms/glyph, within 28-35ms/glyph).
export const KEEPER_TYPE_MS_PER_GLYPH=(KEEPER_TYPE_STEP/60)*1000;
type Page={text:string;glyphs:string[]};
export type KeeperSpeech = {
 id:number;epoch:number;island:OuterId;name:string;asset:string;tint:string;mark:string;text:string;until:number;
 site:V2;speaker:V2;openedAt:number;pageAt:number;page:number;pages:Page[];revealed:boolean;
};
export type OpenKeeperSpeech = KeeperSpeech & {readonly emotion:KeeperEmotion};
type Session={epoch:number;line:OpenKeeperSpeech|null;guardUntil:number;heldMask:number;requestedPage:number};
const sessions=new WeakMap<GameState,Session>();let serial=0;
function session(s:GameState,make=false){
 const old=sessions.get(s);if(old?.epoch===s.epoch)return old;
 if(old)sessions.delete(s);
 if(make){const k:Session={epoch:s.epoch,line:null,guardUntil:-1,heldMask:0,requestedPage:-1};sessions.set(s,k);return k;}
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
const lifetime=(text:string)=>Math.min(498,Math.max(310,120+[...text].length*8));
export function speakAtTrade(s:GameState,id:OuterId,site:V2,item:string|null,step:number,contact:KeeperContact){
 const a=TALKERS[id],{pages:script,emotion}=keeperStoryBeat(id,item,step,contact),text=script.join(' ');
 const pages=script.map(text=>({text,glyphs:[...text]}));
 const line:OpenKeeperSpeech={emotion,id:++serial,epoch:s.epoch,island:id,name:a.name,asset:a.asset,tint:a.tint,mark:a.mark,text,
  until:s.tick+lifetime(text),site:{x:site.x,z:site.z},speaker:keeperStand(id,site),
  openedAt:s.tick,pageAt:s.tick,page:0,pages,revealed:false};
 recordBellParcel(s,id,item,step,line);session(s,true)!.line=line;return line;
}
export function closeKeeperSpeech(s:GameState){
 const k=session(s);if(k?.line){k.line=null;k.requestedPage=-1;k.guardUntil=s.tick+KEEPER_RECOVERY_TICKS;}
}
export function keeperSpeech(s:GameState){
 const k=session(s),l=k?.line;if(!l)return null;
 // The estimated reading time (until) is metadata, not permission to dismiss the reader.
 if(s.paused||!s.journey||s.journey.region!=='land'||s.journey.island!==l.island||
    s.journey.transition||s.hero.hp<=0||Math.hypot(l.speaker.x-s.hero.x,l.speaker.z-s.hero.z)>KEEPER_MAX_DISTANCE){
  closeKeeperSpeech(s);return null;
 }
 return l;
}
/** A foreground Esc may consume exactly one currently active world session, never a cached HUD line. */
export function cancelKeeperReading(s:GameState):boolean {
 if(!s.playing||s.paused||!keeperSpeech(s))return false;
 closeKeeperSpeech(s);return true;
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
 l.page++;l.pageAt=s.tick;l.revealed=false;l.until=s.tick+lifetime(l.pages[l.page].text);
 return 'page' as const;
}
const preserved=[['attack','heldAttack',1],['guard','heldGuard',2],['dodge','heldDodge',4]] as const;
/** Read, consume and re-arm at the one simulation input boundary. Held actions swallowed by a
 * conversation cannot resume on an old finger after the lock expires; a release re-arms that input. */
export function protectKeeperInput(s:GameState,f:Frame&{edges:Set<Cmd>},opening:boolean){
 const line=keeperSpeech(s),k=session(s,opening);if(!k)return false;
 const locked=opening||!!line||s.tick<k.guardUntil;
 for(const [action,held,bit]of preserved){
  if(!f[held])k.heldMask&=~bit;
  if(locked&&f[held])k.heldMask|=bit;
  if(locked||k.heldMask&bit){f[held]=false;f.edges.delete(action);}
 }
 return locked;
}
