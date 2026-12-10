import {getActorVisualChoice} from '../actors/visualChoices.ts';
import type {GameState,Pawn} from './contract.ts';
/** Only the canonical main-story pair. Never infer ownership from an island, a look or a rematch alone. */
export function isMapleDuet(s:GameState){return s.journey?.island==='red-maple'&&s.journey.region==='arena'&&s.journey.encounter==='boss'&&s.boss?.id==='red-fox'&&s.boss.look==='maple-red'&&s.adds?.[0]?.id==='gold-fox'&&s.adds[0].look==='maple-gold';}
export const selectedLanternStory=(s:GameState)=>s.journey?.island==='wind-lantern'&&s.journey.region==='arena'&&s.journey.encounter==='boss'&&s.boss?.id==='sea-lantern'&&s.boss.look==='sea-lantern'&&getActorVisualChoice(s,'sea-lantern')==='gemini-pr19-8154';
export const isMorningStory=(s:GameState)=>s.journey?.island==='morning-moss'&&s.journey.region==='arena'&&s.journey.encounter==='boss'&&s.boss?.id==='moss-king'&&s.boss.look==='moss-king';
/** Only these two authored FIRST encounters own these skins. Neither an optional
 * practice nor the repeat guardian acquires a shield/weak-point policy here. */
export const isShellBellStory=(s:GameState)=>{
 const j=s.journey,b=s.boss;
 return !!b&&!s.moonRematch&&j?.region==='arena'&&j.encounter==='boss'&&b.id===b.look&&
  ((j.island==='moon-shell'&&b.id==='crab-king')||(j.island==='purple-bell'&&b.id==='great-bell'))&&
  getActorVisualChoice(s,b.look!)===null;
};
export const earlyStory=(s:GameState)=>isMorningStory(s)||selectedLanternStory(s)||isShellBellStory(s);
/** A distinct no-reward plate owner. Only its default, equipped, native crab,
 * never the optional flag pair, another skin, nor the first-gate armor state. */
export function nativeMoonRematch(s:GameState,b=s.boss){return !!s.moonRematch&&!!b&&b===s.boss&&s.journey?.island==='moon-shell'&&s.journey.region==='arena'&&
 s.journey.encounter==='boss'&&b.id==='crab-king'&&b.look==='crab-king'&&getActorVisualChoice(s,'crab-king')===null;}
export const preMoveSkin=(s:GameState)=>earlyStory(s)||nativeMoonRematch(s);
const decisions=new WeakMap<GameState,{tick:number;epoch:number;action:number;x:number;y:number;z:number}>();
export function recordStoryDecision(s:GameState){const h=s.hero;let d=decisions.get(s);if(!d){d={tick:0,epoch:0,action:0,x:0,y:0,z:0};decisions.set(s,d);}d.tick=s.tick;d.epoch=s.epoch;d.action=h.actionId;d.x=h.x;d.y=h.y;d.z=h.z;}
export function storyDecision(s:GameState){const d=decisions.get(s);return d&&d.epoch===s.epoch&&d.tick===s.tick?d:undefined;}
export function storySurface(s:GameState,b:Pawn|null|undefined){return !!b&&((isMapleDuet(s)&&(b===s.boss||b===s.adds?.[0]))||(earlyStory(s)&&b===s.boss));}

/** Cover receipts keep their established pre-controller root. Moving ONLY the formal
 * skin test later in the fixed step must not turn a former air swing into a rock sound. */
const coverRoots=new WeakMap<Pawn,{tick:number;x:number;y:number;z:number}>();
export function rememberStoryCover(s:GameState){const h=s.hero;if(isMapleDuet(s)&&h.phase==='attack'&&h.phaseT>=6&&h.phaseT<=11){
 const q=coverRoots.get(h)??{tick:0,x:0,y:0,z:0};q.tick=s.tick;q.x=h.x;q.y=h.y;q.z=h.z;coverRoots.set(h,q);}}
export function storyCoverRoot(s:GameState,h:Pawn){const p=coverRoots.get(h);return p&&p.tick===s.tick?p:undefined;}
