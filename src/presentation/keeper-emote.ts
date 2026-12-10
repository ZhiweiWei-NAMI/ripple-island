import type {Object3D} from 'three';
import type {GameState} from '../game/contract.ts';
import type {ScreenSpeaker} from './npc-sight.ts';

export const STAMP_SIZE=30, STAMP_TICKS=84;
type Box={l:number;t:number;r:number;b:number};
type Gaze=Pick<ScreenSpeaker,'x'|'y'|'w'|'h'>;
// Near the temple, rather than painted over the face or over the paper arrow.
// The last two rows stay alongside the head when a full speech sheet is overhead.
const offsets=[
 [6,-38],[-36,-38],[16,-31],[-46,-31], [16,-18],[-46,-18],
 [16,-10],[-46,-10], [18,-6],[-48,-6],[18,-3],[-48,-3],[21,0],[-51,0],
] as const;
const intersects=(a:Box,b:Box,gap:number)=>a.l<b.r+gap&&a.r>b.l-gap&&a.t<b.b+gap&&a.b>b.t-gap;
export function fitKeeperStamp(e:Gaze,blocks:readonly Box[],preferred=-1,paper?:Box,tail?:Box){
 const order=offsets.map((_,i)=>i);if(preferred>=0&&preferred<order.length){order.splice(preferred,1);order.unshift(preferred);}
 for(const i of order){
  const [dx,dy]=offsets[i],x=Math.round(e.x+dx),y=Math.round(e.y+dy),r=x+STAMP_SIZE,b=y+STAMP_SIZE;
  const stamp={l:x,t:y,r,b};
  if(x<8||y<8||r>e.w-8||b>e.h-8||paper&&intersects(stamp,paper,2)||tail&&intersects(stamp,tail,2)||
     blocks.some(q=>intersects(stamp,q,2)))continue;
  return {x,y,slot:i};
 }
 return null; // never push existing paper or controls aside to make room for decoration
}
function onLiveRig(node:Object3D,asset:string){
 if(node.name!=='moss.trader.'+asset+'.gaze')return false;
 let owns=false;
 for(let n:Object3D|null=node;n;n=n.parent){
  if(!n.visible)return false;
  if(n.userData.asset===asset)owns=true;
  if(n.type==='Scene')return owns;
 }
 return false;
}
/** One transient gesture per *real speech object*, not per paint, syllable or page.
 * Losing the rig/visibility after its reveal consumes the gesture. An old line
 * is never replayed on a remounted head, resumed pause or a newly clear slot. */
export function keeperStampTrack(){
 let current:NonNullable<ScreenSpeaker['line']>|null=null,bound:Object3D|null=null,spent=false,shown=false,slot=-1;
 const stop=(line?:ScreenSpeaker['line'])=>{
  if(line)current=line; // an open line first projected while invisible is already spent
  if(current)spent=true;
  bound=null; // never keep a detached mesh or scene alive for a finished impression
  return null;
 };
 const sample=(s:Pick<GameState,'tick'|'epoch'|'playing'|'paused'>,e:ScreenSpeaker,blocks:readonly Box[],obstacles?:()=>[Box,Box])=>{
  const l=e.line;if(!l)return stop();
  if(l!==current){current=l;bound=e.anchor;spent=l.page!==0;shown=false;slot=-1;}
  const age=s.tick-l.openedAt;
  if(spent||age<0||age>=STAMP_TICKS||!s.playing||s.paused||l.epoch!==e.epoch||l.epoch!==s.epoch||
     l.asset!==e.asset||bound!==e.anchor||!onLiveRig(e.anchor,l.asset))return stop();
  const [paper,tail]=obstacles?.()??[];
  const p=fitKeeperStamp(e,blocks,slot,paper,tail);
  if(!p){if(shown)stop();return null;}
  shown=true;slot=p.slot;return {...p,age,line:l.id,emotion:l.emotion};
 };
 return {sample,stop};
}
export type KeeperStamp=NonNullable<ReturnType<ReturnType<typeof keeperStampTrack>['sample']>>;
