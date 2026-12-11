import type {Object3D} from 'three';
import {bellPerformance,BELL_BREATH} from '../game/bell-parcel.ts';
import type {GameState} from '../game/contract.ts';
import type {KeeperEmotion} from '../game/keeper-stories.ts';
import type {OpenKeeperSpeech} from '../game/npc-dialogue.ts';
import type {ScreenSpeaker} from './npc-sight.ts';

export const STAMP_SIZE=30, STAMP_TICKS=84;
export type BellEmoteCue = 'confused' | 'surprise' | 'resonance-note' | 'in-tune';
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
/** Resolve the die-cut visual icon & Bell-Keeper-specific cue without altering story branch emotion. */
export function resolveKeeperStampVisual(
 l:Pick<OpenKeeperSpeech,'island'|'asset'|'emotion'|'bellStage'>,
 age:number,
):{cut:KeeperEmotion;bellCue:BellEmoteCue|null} {
 if(l.island!=='purple-bell'||l.asset!=='bell')return {cut:l.emotion,bellCue:null};
 const stage=l.bellStage??(l.emotion==='thanks'?'conch-duet':l.emotion==='chat'?'tuned-after':'offkey-before');
 if(stage==='offkey-before')return {cut:'request',bellCue:'confused'};
 if(stage==='conch-duet'){
  return age<BELL_BREATH?{cut:'hello',bellCue:'surprise'}:{cut:'chat',bellCue:'resonance-note'};
 }
 return {cut:'chat',bellCue:'in-tune'};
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
 const sample=(s:GameState,e:ScreenSpeaker,blocks:readonly Box[],obstacles?:()=>[Box,Box])=>{
  const l=e.line;if(!l)return stop();
  if(l!==current){current=l;bound=e.anchor;spent=l.page!==0;shown=false;slot=-1;}
  const age=s.tick-l.openedAt;
  if(spent||age<0||age>=STAMP_TICKS||!s.playing||s.paused||l.epoch!==e.epoch||l.epoch!==s.epoch||
     l.asset!==e.asset||bound!==e.anchor||!onLiveRig(e.anchor,l.asset))return stop();
  const [paper,tail]=obstacles?.()??[];
  const p=fitKeeperStamp(e,blocks,slot,paper,tail);
  if(!p){if(shown)stop();return null;}
  const view=l.bellStage==='conch-duet'&&!bellPerformance(s,l.id)?{...l,bellStage:'tuned-after' as const}:l;
   const {cut,bellCue}=resolveKeeperStampVisual(view,age);
  shown=true;slot=p.slot;return {...p,age,line:l.id,emotion:l.emotion,cut,bellCue};
 };
 return {sample,stop};
}
export type KeeperStamp=NonNullable<ReturnType<ReturnType<typeof keeperStampTrack>['sample']>>;

export function showKeeperStamp(el:HTMLSpanElement,p:KeeperStamp){
 const first=el.hidden||el.dataset.line!==String(p.line),cut=p.cut??p.emotion;
 if(first){el.dataset.line=String(p.line);el.hidden=false;}
 if(el.dataset.emotion!==cut)el.dataset.emotion=cut;
 if(p.bellCue){if(el.dataset.bellCue!==p.bellCue)el.dataset.bellCue=p.bellCue;}
 else if(el.dataset.bellCue)delete el.dataset.bellCue;
 el.style.transform='translate3d('+p.x+'px,'+p.y+'px,0)';
 // Sample the existing opening's elapsed game steps. Changing pages cannot
 // start another animation; no timer, detached nodes or particle queue.
 const a=p.age,open=Math.min(1,a/9),finish=Math.max(0,(a-(STAMP_TICKS-18))/18);
 const cueTilt=p.bellCue==='confused'?7*Math.sin(a*.22)+5:p.bellCue==='resonance-note'?6*Math.sin((a-28)*.32):p.bellCue==='in-tune'?4*Math.sin(a*.26):0;
 const cueLift=p.bellCue==='resonance-note'?-2.2*Math.abs(Math.sin((a-28)*.28)):p.bellCue==='confused'?1.2:0;
 const scale=open<1?.80+.20*open+.14*Math.sin(Math.PI*open):p.bellCue==='resonance-note'?1+.08*Math.sin(Math.min(1,(a-28)/8)*Math.PI):1;
 el.style.setProperty('--stamp-scale',scale.toFixed(3));
 el.style.setProperty('--stamp-lift',(2*(1-open)-2*finish+cueLift).toFixed(2)+'px');
 el.style.setProperty('--stamp-angle',(-11*(1-open)-4*finish+cueTilt).toFixed(2)+'deg');
 el.style.setProperty('--stamp-alpha',(1-finish).toFixed(3));
}
