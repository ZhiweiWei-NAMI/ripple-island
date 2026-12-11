import {useEffect,useLayoutEffect,useRef,useSyncExternalStore,type ButtonHTMLAttributes,type RefObject} from "react";
import type {GameState} from "../game/contract";
import {listenSimulationBatch} from "../game/scheduler";
import {readReceipt} from "../game/pickup-receipt";
import {InventoryGlyph,itemName} from "./item-symbol";
import {createPickupObserver,PICKUP_FLIGHT_MS,PICKUP_HOLD_MS,type PickupInbox} from "./pickup-flow";
import {pickupAt,pickupProvisional,pickupVector,watchPickupPockets,type PickupPocketLayout,type PickupSize} from "./pickup-placement";
import type {Modality} from "./pointers";
import "./pickup-receipt.css";

type Entry=RefObject<HTMLButtonElement|null>;
const prefersQuiet=()=>window.matchMedia("(prefers-reduced-motion: reduce)");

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

export function PackEntryButton({
  buttonRef,
  inbox,
  input,
  thumbProps,
}:{
  buttonRef:Entry;
  inbox:PickupInbox;
  input:Modality;
  thumbProps:ButtonHTMLAttributes<HTMLButtonElement>;
}){
  const cue=useSyncExternalStore(inbox.subscribe,inbox.cue,inbox.cue);
  const label=cue.unread?"打开行囊（有新物品）":"打开行囊";
  const title=input==="keys"?(cue.unread?"打开行囊（有新物品） · B / I":"打开行囊 · B / I"):label;
  return (
    <button
      type="button"
      className="pf-pack-shortcut"
      ref={buttonRef}
      data-avoid={input==="touch"?"":undefined}
      data-pack-entry=""
      data-pack-unread={cue.unread?"true":undefined}
      aria-label={label}
      aria-keyshortcuts={input==="keys"?"B I":undefined}
      title={title}
      {...thumbProps}
    >
      <PackPickupMark inbox={inbox}/>
      <b>行囊</b>
      {input==="keys"&&<kbd>B / I</kbd>}
    </button>
  );
}

export function PickupReceipt({state,inbox,playing,reading,entry}:{state:GameState;inbox:PickupInbox;playing:boolean;reading:boolean;entry:Entry}){
 const gift=useSyncExternalStore(inbox.subscribe,inbox.card,inbox.card);
 const node=useRef<HTMLElement>(null),gutters=useRef<HTMLSpanElement>(null);
 const layout=useRef<PickupPocketLayout|null>(null), refresh=useRef<((fromResize:boolean)=>void)|null>(null);
 useEffect(()=>{
   const shim=gutters.current,stage=shim?.parentElement;if(!playing||!shim||!stage)return;
   const cleanup=watchPickupPockets(stage,shim,()=>entry.current,v=>{
     const prior=layout.current;
     const moved=!!prior&&(prior.area.width!==v.area.width||prior.area.height!==v.area.height||
       prior.target?.x!==v.target?.x||prior.target?.y!==v.target?.y);
     layout.current=v;refresh.current?.(moved);
   });
   return ()=>{cleanup();layout.current=null;};
 },[playing,entry]);
 const observer=useRef<ReturnType<typeof createPickupObserver>|null>(null);
 const observerInbox=useRef<PickupInbox|null>(null);
 if(observerInbox.current!==inbox||!observer.current){
   observerInbox.current=inbox;
   observer.current=createPickupObserver(inbox,{
     epoch:state.epoch,
     island:state.journey?.island,
     region:state.journey?.region,
     transfer:state.journey?.transition?.kind,
   });
 }
 useLayoutEffect(()=>{
   const quiet=prefersQuiet();
   const sample=()=>{
     const j=state.journey;
     observer.current?.({
       epoch:state.epoch,
       island:j?.island,
       region:j?.region,
       transfer:j?.transition?.kind,
       playing,
       statePlaying:state.playing,
       paused:state.paused,
       hidden:document.hidden,
       reading,
       reduced:quiet.matches,
       receipt:readReceipt(state),
     });
   };
   sample();
   const unsubscribe=listenSimulationBatch(sample);
   document.addEventListener("visibilitychange",sample);
   return ()=>{unsubscribe();document.removeEventListener("visibilitychange",sample);};
 },[state,playing,reading,inbox]);

 useLayoutEffect(()=>{
   const card=node.current;
   if(!playing||!card||!gift)return;
   const el:HTMLElement=card, id=gift.id, quiet=prefersQuiet();
   let flight:Animation|null=null,size:PickupSize|null=null,position:{x:number;y:number}|null=null;
   let started=-1,timer=0,wait=0;
   function place(moved=false){
     if(flight){if(moved)inbox.finish(id,false);return;}
     const view=layout.current;if(!view)return;
     position=size?pickupAt(view,size):pickupProvisional(view,gift!.lines.length);
     el.toggleAttribute("data-capacity-wait",!position);
     if(!position)return;
     el.style.setProperty("--pickup-x",position.x+"px");el.style.setProperty("--pickup-y",position.y+"px");
     if(started<0){
       started=performance.now();window.clearTimeout(wait);
       timer=window.setTimeout(launch,PICKUP_HOLD_MS);
     }
   }
   // The real card size is delivered after layout, not forced with getBoundingClientRect during insertion.
   const resize=new ResizeObserver(entries=>{
     const e=entries[0];if(!e)return;
     const box=e.borderBoxSize?.[0];size={w:box?.inlineSize??e.contentRect.width,h:box?.blockSize??e.contentRect.height};
     place();
   });
   resize.observe(el);
   refresh.current=place;
   const adapt=()=>{
     if(!quiet.matches)return;
     inbox.quiet();
     if(flight)inbox.finish(id,false);
   };
   wait=window.setTimeout(()=>{if(started<0)inbox.finish(id,false);},PICKUP_HOLD_MS);
   place();
   quiet.addEventListener("change",adapt);
   function launch(){
     if(!el.isConnected||inbox.card()?.id!==id)return;
     const view=layout.current,target=view&&position&&size?pickupVector(view,position,size):null;
     if(quiet.matches||!target||!entry.current?.isConnected||document.hidden||typeof el.animate!=="function"){
       inbox.finish(id,false);return;
     }
     const {x:dx,y:dy}=target;
     el.dataset.pickupPhase="flight";
     el.dataset.pickupHoldMs=String(Math.round(performance.now()-started));
     flight=el.animate([
       {transform:"translate(0,0) scale(1)",opacity:1},
       {transform:`translate(${dx*.54}px,${dy*.42-12}px) scale(.56)`,opacity:.97,offset:.52},
       {transform:`translate(${dx}px,${dy}px) scale(.105)`,opacity:.22}
     ],{duration:PICKUP_FLIGHT_MS,easing:"cubic-bezier(.39,.11,.38,1)",fill:"both"});
     flight.onfinish=()=>inbox.finish(id,true);
   }
   return ()=>{
     resize.disconnect();
     if(refresh.current===place)refresh.current=null;
     window.clearTimeout(timer);window.clearTimeout(wait);
     quiet.removeEventListener("change",adapt);
     if(flight){flight.onfinish=null;flight.cancel();}
   };
 },[gift,playing,entry,inbox]);

 if(!playing)return null;
 return <><span className="pf-pickup-gutters" aria-hidden="true" ref={gutters}/>{gift&&<aside ref={node} key={gift.epoch+":"+gift.id} className="pf-pocket-receipt" role="status" aria-live="polite"
    data-avoid="" data-capacity-wait="" data-ripple-pickup={gift.verb} data-pickup-id={gift.id} data-pickup-phase="hold">
   <div className="pf-pocket-slip">
     <div className="pf-pocket-letter"><span>{gift.verb}</span><small>收进行囊</small></div>
     <div className="pf-pocket-gains">
       {gift.lines.map((line,i)=><div key={i} className="pf-pocket-gain" data-gain={line.quantity}>
         <span className="pf-pocket-picture"><InventoryGlyph item={line.item}/><b>{line.quantity>0?"+":""}{line.quantity}</b></span>
         <strong>{itemName(line.item)}</strong>
       </div>)}
     </div>
   </div>
 </aside>}</>;
}
