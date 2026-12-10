import type { GameState, V2 } from './contract.ts';
import {NAMES, OUTER, type OuterId} from './campaign-types.ts';

/** Five real trade actors; e.g. the night-watch crab's *bench* is a rest site, not a speaker. */
export const TALKERS = {
 'morning-moss':{name:'阿壳',asset:'ake',tint:'#528268',mark:'shell',voice:'我把线头都藏好啦。',after:'这枚挂坠就系在伞扣上。松了，再回来找我。'},
 'moon-shell':{name:'青蛙',asset:'frog',tint:'#4c8280',mark:'reed',voice:'嘘，我在听潮。',after:'你听，又一朵浪花打了个哈欠。'},
 'purple-bell':{name:'音痴钟壳兽',asset:'bell',tint:'#837099',mark:'bell',voice:'咚，叮……哎呀，敲反啦。',after:'这一次没唱准。下一声，你先来？'},
 'red-maple':{name:'偷糖小狐狸',asset:'fox',tint:'#a75a46',mark:'leaf',voice:'嘿，罐边的那点糖算我的。',after:'嘘，别让枫叶听见我嚼糖。'},
 'wind-lantern':{name:'修灯学徒',asset:'apprentice',tint:'#88703e',mark:'lamp',voice:'灯芯捻紧了！',after:'等你下次出海，我把这盏灯留着。'}
} as const;
export type KeeperSpeech = {id:number;epoch:number;island:OuterId;name:string;asset:string;tint:string;mark:string;text:string;until:number;site:V2};
const speech=new WeakMap<GameState,KeeperSpeech>();let serial=0;
export function speakAtTrade(s:GameState,id:OuterId,site:V2,item:string|null,step:number){
 const a=TALKERS[id];const next=[...OUTER,'morning-moss' as const][step];
 const text=item ? (step===6?'伞沿最后一针，缝好啦。把「'+item+'」带上吧。':a.voice+' 这个「'+item+'」，带上吧。')
  :next ? a.voice+' 交换物得去'+NAMES[next]+'找。':a.after;
 const line={id:++serial,epoch:s.epoch,island:id,name:a.name,asset:a.asset,tint:a.tint,mark:a.mark,text,until:s.tick+Math.min(498,Math.max(310,120+[...text].length*8)),site:{x:site.x,z:site.z}};
 speech.set(s,line);return line;
}
export function closeKeeperSpeech(s:GameState){speech.delete(s);}
export function keeperSpeech(s:GameState){const l=speech.get(s);if(!l)return null;
 if(s.paused||s.epoch!==l.epoch||s.tick>=l.until||!s.journey||s.journey.region!=='land'||s.journey.island!==l.island||s.journey.transition||s.hero.hp<=0||(s.context?.id!=='trade')||Math.hypot(l.site.x-s.hero.x,l.site.z-s.hero.z)>2.25){speech.delete(s);return null;}
 return l;
}
