import type {Receipt} from "../game/pickup-receipt";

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

type Box={left:number;top:number;right:number;bottom:number};
/** One layout read per receipt or viewport resize; no animation-frame scans. */
export function pickupLandingShelf(w:number,h:number,cardW:number,cardH:number,blocks:Box[],safe={left:12,right:12,top:12}){
 const gap=7, mid=w/2,minX=safe.left+cardW/2,maxX=w-safe.right-cardW/2;
 const clamp=(x:number)=>Math.max(minX,Math.min(maxX,x));
 const xs=[clamp(mid),...blocks.flatMap(b=>[clamp(b.left-cardW/2-gap),clamp(b.right+cardW/2+gap)])];
 const ys=[safe.top,...blocks.map(b=>b.bottom+gap).filter(y=>y>=safe.top&&y+cardH<=h*.68)];
 let best:{x:number;y:number}|null=null,score=Infinity;
 for(const y of ys)for(const x of xs){
   if(blocks.some(b=>x-cardW/2<b.right+gap-.01&&x+cardW/2>b.left-gap+.01&&y<b.bottom+gap-.01&&y+cardH>b.top-gap+.01))continue;
   const weigh=y+Math.abs(x-mid)*.24;
   if(weigh<score){score=weigh;best={x,y};}
 }
 return best??{x:clamp(mid),y:Math.max(safe.top,Math.min(h-cardH-16,h*.39))};
}
