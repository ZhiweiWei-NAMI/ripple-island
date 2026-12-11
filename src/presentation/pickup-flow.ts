import type {Receipt} from "../game/pickup-receipt";
import {fitPaper, papersOverlap, type PaperBox} from "./paper-capacity.ts";

type Cue = Readonly<{unread:boolean;pulse:number}>;
type Handler = () => void;
const quietCue:Cue={unread:false,pulse:0};
export const PICKUP_HOLD_MS=1400;
export const PICKUP_FLIGHT_MS=320;

/** An ephemeral read inbox, never an inventory. IDs come only from committed
 * reward receipts. Seeing the same receipt again cannot restore a card. */
export function createPickupInbox(){
 const listeners=new Set<Handler>();
 const pending:Receipt[]=[];
 let seen=0, cue=quietCue, active:Receipt|null=null, serial=0, lastPlayed=0;
 function change(card:Receipt|null,unread:boolean,pulse:number){
   if(card===active&&cue.unread===unread&&cue.pulse===pulse)return;
   active=card;
   if(cue.unread!==unread||cue.pulse!==pulse)cue={unread,pulse};
   for(const fn of listeners)fn();
 }
 return {
   card:()=>active,
   cue:()=>cue,
   subscribe(fn:Handler){listeners.add(fn);return ()=>{listeners.delete(fn);};},
   receive(r:Receipt|null,mode:"field"|"quiet"|"reading",reduced:boolean){
     if(!r||r.id<=seen)return;
     seen=r.id;
     if(mode==="reading")return;
     if(mode==="quiet"){change(active,true,0);return;}
     if(active){pending.push(r);if(reduced)change(active,true,0);return;}
     change(r,cue.unread||reduced,cue.pulse);
   },
   quiet(){if(active)change(active,true,0);},
   claimPulse(id:number){
     if(!id||id!==cue.pulse||id<=lastPlayed)return false;
     lastPlayed=id;return true;
   },
   finish(id:number,landed:boolean){
     if(active?.id!==id)return; // stale animation finishes are no-ops
     change(pending.shift()??null,true,landed?++serial:0);
   },
   interrupt(reading:boolean){
     const hadWork=!!active||pending.length>0;
     pending.length=0;
     change(null,reading?false:cue.unread||hadWork,0);
   },
 };
}
export type PickupInbox=ReturnType<typeof createPickupInbox>;

/** The legacy shelf's visual preference comes first, then another measured
 * safe slot. On a genuinely full screen the real bag unread cue is enough:
 * never place a prepared card on top of a touched control or other paper. */
export function pickupLandingShelf(w:number,h:number,cardW:number,cardH:number,blocks:PaperBox[],
 safe:{left:number;right:number;top:number;bottom?:number}={left:12,right:12,top:12}){
 const gap=7, mid=w/2,minX=safe.left+cardW/2,maxX=w-safe.right-cardW/2;
 const end=Math.min(h-(safe.bottom??12),h*.77);
 if(cardW<=0||cardH<=0||minX>maxX||safe.top+cardH>end)return null;
 const clamp=(x:number)=>Math.max(minX,Math.min(maxX,x));
 const xs=[clamp(mid),...blocks.flatMap(b=>[clamp(b.left-cardW/2-gap),clamp(b.right+cardW/2+gap)])];
 const ys=[safe.top,...blocks.map(b=>b.bottom+gap).filter(y=>y>=safe.top&&y+cardH<=h*.68)];
 const at=(x:number,y:number):PaperBox=>({left:x-cardW/2,top:y,right:x+cardW/2,bottom:y+cardH});
 let best:{x:number;y:number}|null=null,score=Infinity;
 for(const y of ys)for(const x of xs){
   const r=at(x,y);
   if(blocks.some(b=>papersOverlap(r,b,gap)))continue;
   const weigh=y+Math.abs(x-mid)*.24;
   if(weigh<score){score=weigh;best={x,y};}
 }
 if(best)return best;
 const x=clamp(mid),y=Math.min(end-cardH,Math.max(safe.top,h*.39));
 const spare=fitPaper(at(x,y),{left:safe.left,right:w-safe.right,top:safe.top,bottom:end},blocks,gap);
 return spare?{x:x+spare.x,y:y+spare.y}:null;
}
