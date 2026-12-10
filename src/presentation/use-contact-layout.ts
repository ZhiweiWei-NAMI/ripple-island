import {useEffect,useLayoutEffect,useRef,useReducer} from "react";
import type { Modality } from "./pointers";
/** A hybrid tablet's first touch may land on the still-visible keyboard deck.
 * Keep that *render tree* for the physical press; otherwise switching decks
 * releases the captured pointer before a charge or guard can finish. This
 * only defers layout, never game input, and only for an enabled face. */
export function useContactLayout(desired:Modality,playing:boolean,boundary=0):Modality{
 const pinned=useRef<{id:number;display:Modality;boundary:number}|null>(null),shown=useRef(desired),generation=useRef(boundary),[,tick]=useReducer((n:number)=>n+1,0);
 const display=playing&&pinned.current?.boundary===boundary?pinned.current.display:desired;
 useLayoutEffect(()=>{
  if(pinned.current&&pinned.current.boundary!==boundary)pinned.current=null;
  generation.current=boundary;shown.current=display;
 },[display,boundary]);
 useEffect(()=>{
   if(!playing){pinned.current=null;return;}
   const start=(e:PointerEvent)=>{
    if(pinned.current||shown.current==="touch"||e.button!==0||!(e.pointerType==="touch"||e.pointerType==="pen"))return;
    if(!(e.target instanceof Element)||!e.target.closest('.pf-overlay [data-command][data-enabled="1"]'))return;
    pinned.current={id:e.pointerId,display:shown.current,boundary:generation.current};
   };
   const finish=(e:PointerEvent)=>{if(pinned.current?.id===e.pointerId){pinned.current=null;tick();}};
   const lost=()=>{if(pinned.current){pinned.current=null;tick();}};
   window.addEventListener("pointerdown",start,true);window.addEventListener("pointerup",finish);window.addEventListener("pointercancel",finish);window.addEventListener("blur",lost);
   return()=>{window.removeEventListener("pointerdown",start,true);window.removeEventListener("pointerup",finish);window.removeEventListener("pointercancel",finish);window.removeEventListener("blur",lost);pinned.current=null;};
 },[playing]);
 return display;
}
