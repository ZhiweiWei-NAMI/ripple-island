import {useLayoutEffect,useRef,useSyncExternalStore,type RefObject} from "react";
import type {GameState} from "../game/contract";
import {listenSimulationBatch} from "../game/scheduler";
import {readReceipt} from "../game/pickup-receipt";
import {InventoryGlyph,itemName} from "./item-symbol";
import {PICKUP_FLIGHT_MS,PICKUP_HOLD_MS,pickupLandingShelf,type PickupInbox} from "./pickup-flow";
import "./pickup-receipt.css";

type Entry=RefObject<HTMLButtonElement|null>;
const prefersQuiet=()=>window.matchMedia("(prefers-reduced-motion: reduce)");
const blockSelector=".pf-vitals,.pf-money,.pf-tools > button,[data-avoid]";

export function PackPickupMark({inbox}:{inbox:PickupInbox}){
 const cue=useSyncExternalStore(inbox.subscribe,inbox.cue,inbox.cue);
 const picture=useRef<HTMLSpanElement>(null);
 useLayoutEffect(()=>{
   const el=picture.current;
   if(!el||!inbox.claimPulse(cue.pulse)||prefersQuiet().matches)return;
   const done=()=>{delete el.dataset.pickupAnimating;};
   el.addEventListener("animationend",done);
   el.addEventListener("animationcancel",done);
   el.dataset.pickupPulse=String(cue.pulse);
   el.dataset.pickupAnimating="";
   return ()=>{
     el.removeEventListener("animationend",done);
     el.removeEventListener("animationcancel",done);
     delete el.dataset.pickupPulse;
     done();
   };
 },[inbox,cue.pulse]);
 return <span className="pf-pack-marker" data-pickup-anchor>
   <span key={cue.pulse} ref={picture} className="pf-pack-picture">
     <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false" data-paper-satchel strokeLinecap="round" strokeLinejoin="round">
       <path d="M10.5 8V6.8a3.5 3.5 0 0 1 7 0V8" stroke="#62493a" strokeWidth="1.65" fill="none"/>
       <path d="M7 12.5 4.2 15v7.5L7 24m14-11.5 2.8 2.5v7.5L21 24" stroke="#62493a" strokeWidth="1.2" fill="#c7a170"/>
       <path d="M7 10.3 10 7.4l8-.1 3 3v12.8l-2 2H8.9L7 23z" stroke="#62493a" strokeWidth="1.4" fill="#d5aa78"/>
       <path d="M8.5 21.5 10 23h8.8l1.2-1.5v1.6l-1.5 1.4H9.1L8 23z" fill="#af8054"/>
       <path d="M7.6 10.5 10.3 8l7.4-.1 2.7 2.6v2.9l-2.4 2h-8l-2.4-2z" fill="#f7e4b7" stroke="#715840" strokeWidth="1.15"/>
       <path d="M10.4 17.4h7.2v4.2l-1.3 1.2h-4.6l-1.3-1.2z" fill="#eed29b" stroke="#765940" strokeWidth="1.1"/>
       <path d="M12.6 14h2.8v3.4h-2.8z" fill="#8ea47a" stroke="#625739" strokeWidth=".95"/>
     </svg>
   </span>
   {cue.unread&&<span className="pf-pack-unread" data-pickup-unread="" aria-hidden="true"/>}
 </span>;
}
export function PickupReceipt({state,inbox,playing,reading,entry}:{state:GameState;inbox:PickupInbox;playing:boolean;reading:boolean;entry:Entry}){
 const gift=useSyncExternalStore(inbox.subscribe,inbox.card,inbox.card);
 const node=useRef<HTMLElement>(null);
 const last=useRef({e:state.epoch,island:state.journey?.island,region:state.journey?.region,transfer:state.journey?.transition?.kind});
 useLayoutEffect(()=>{
   const quiet=prefersQuiet();
   const sample=()=>{
     const j=state.journey, transfer=j?.transition?.kind, hidden=document.hidden;
     const was=last.current;
     if(was.e!==state.epoch||was.island!==j?.island||was.region!==j?.region||was.transfer!==transfer){
       last.current={e:state.epoch,island:j?.island,region:j?.region,transfer};
       inbox.interrupt(reading);
     }
     const live=playing&&state.playing&&!state.paused&&!hidden&&!transfer;
     if(!live)inbox.interrupt(reading);
     inbox.receive(readReceipt(state),reading?"reading":live?"field":"quiet",quiet.matches);
   };
   sample();
   const unsubscribe=listenSimulationBatch(sample);
   document.addEventListener("visibilitychange",sample);
   return ()=>{unsubscribe();document.removeEventListener("visibilitychange",sample);};
 },[state,playing,reading,inbox]);

 useLayoutEffect(()=>{
   const el=node.current, stage=el?.parentElement;
   if(!playing||!el||!stage||!gift)return;
   const id=gift.id, quiet=prefersQuiet();
   let flight:Animation|null=null;
   function place(){
     if(!stage||!el)return;
     if(flight){inbox.finish(id,false);return;}
     const r=stage.getBoundingClientRect(), box=el.getBoundingClientRect();
     const blocks=Array.from(stage.querySelectorAll<HTMLElement>(blockSelector)).flatMap(k=>{
       if(k===el||k.getAttribute("aria-hidden")==="true")return [];
       const b=k.getBoundingClientRect();
       return b.width>1&&b.height>1&&b.width<r.width*.97?[{left:b.left-r.left,right:b.right-r.left,top:b.top-r.top,bottom:b.bottom-r.top}]:[];
     });
     const gutters=getComputedStyle(el,"::before");
     const safe={left:parseFloat(gutters.left)||12,right:parseFloat(gutters.right)||12,top:parseFloat(gutters.top)||12};
     const next=pickupLandingShelf(r.width,r.height,box.width,box.height,blocks,safe);
     el.style.setProperty("--pickup-x",next.x+"px");el.style.setProperty("--pickup-y",next.y+"px");
   }
   const adapt=()=>{
     if(!quiet.matches)return;
     inbox.quiet();
     if(flight)inbox.finish(id,false);
   };
   place();
   const resized=()=>place();
   const modality=new MutationObserver(resized);
   modality.observe(stage,{attributes:true,attributeFilter:["data-input"]});
   window.addEventListener("resize",resized,{passive:true});
   quiet.addEventListener("change",adapt);
   const started=performance.now();
   const timer=window.setTimeout(()=>{
     const button=entry.current, mark=button?.querySelector<HTMLElement>("[data-pickup-anchor]");
     if(!el.isConnected||inbox.card()?.id!==id)return;
     const target=mark?.getBoundingClientRect();
     if(quiet.matches||!target?.width||!target.height||document.hidden||typeof el.animate!=="function"){
       inbox.finish(id,false);return;
     }
     const start=el.getBoundingClientRect();
     const dx=target.left+target.width/2-start.left-start.width/2,
       dy=target.top+target.height/2-start.top-start.height/2;
     el.dataset.pickupPhase="flight";
     el.dataset.pickupHoldMs=String(Math.round(performance.now()-started));
     flight=el.animate([
       {transform:"translate(0,0) scale(1)",opacity:1},
       {transform:`translate(${dx*.54}px,${dy*.42-12}px) scale(.56)`,opacity:.97,offset:.52},
       {transform:`translate(${dx}px,${dy}px) scale(.105)`,opacity:.22}
     ],{duration:PICKUP_FLIGHT_MS,easing:"cubic-bezier(.39,.11,.38,1)",fill:"both"});
     flight.onfinish=()=>inbox.finish(id,true);
   },PICKUP_HOLD_MS);
   return ()=>{
     modality.disconnect();
     window.clearTimeout(timer);
     window.removeEventListener("resize",resized);
     quiet.removeEventListener("change",adapt);
     if(flight){flight.onfinish=null;flight.cancel();}
   };
 },[gift,playing,entry,inbox]);

 if(!playing||!gift)return null;
 return <aside ref={node} key={gift.epoch+":"+gift.id} className="pf-pocket-receipt" role="status" aria-live="polite"
    data-avoid="" data-ripple-pickup={gift.verb} data-pickup-id={gift.id} data-pickup-phase="hold">
   <div className="pf-pocket-slip">
     <div className="pf-pocket-letter"><span>{gift.verb}</span><small>收进行囊</small></div>
     <div className="pf-pocket-gains">
       {gift.lines.map((line,i)=><div key={i} className="pf-pocket-gain" data-gain={line.quantity}>
         <span className="pf-pocket-picture"><InventoryGlyph item={line.item}/><b>{line.quantity>0?"+":""}{line.quantity}</b></span>
         <strong>{itemName(line.item)}</strong>
       </div>)}
     </div>
   </div>
 </aside>;
}
