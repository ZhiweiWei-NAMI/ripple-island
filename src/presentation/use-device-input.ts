import {useLayoutEffect,useRef,useState} from "react";
import type {Modality} from "./pointers";
import {useContactLayout} from "./use-contact-layout";

export const isPrimaryTouchEnvironment = (): boolean => {
 if (typeof matchMedia !== "function") return false;
 if (matchMedia("(pointer: coarse)").matches) return true;
 if (matchMedia("(pointer: fine)").matches) return false;
 return matchMedia("(any-pointer: coarse)").matches;
};

const primary=(): "keys"|"touch" =>
 isPrimaryTouchEnvironment()?"touch":"keys";

/** Real media boundaries start a new presentation surface, not a new game.
 * A hybrid's individual contact may still own its original deck until release. */
export function useDeviceInput(sampled:Modality,playing:boolean,cancelContacts:()=>void){
 const [device,setDevice]=useState(()=>({primary:primary(),generation:0}));
 const known=useRef(device),lastInput=useRef<Modality|null>(null),cancel=useRef(cancelContacts),shown=useRef<Modality>(device.primary);
 const desired=sampled==="pad"?"pad":sampled==="touch"&&lastInput.current!=="keys"
  ?"touch":lastInput.current??device.primary;
 const input=useContactLayout(desired,playing,device.generation);
 useLayoutEffect(()=>{cancel.current=cancelContacts;shown.current=input;},[cancelContacts,input]);
 useLayoutEffect(()=>{
  const media=typeof matchMedia==="function"?matchMedia("(pointer: coarse)"):null;
  const anyCoarse=typeof matchMedia==="function"?matchMedia("(any-pointer: coarse)"):null;
  let w=window.innerWidth,h=window.innerHeight;
  const sync=()=>{
   const measured=primary(),previous=known.current;
   const resized=w!==window.innerWidth||h!==window.innerHeight;
   w=window.innerWidth;h=window.innerHeight;
   const changed=measured!==previous.primary;
   if(!changed&&!(resized&&shown.current==="touch"))return;
   if(changed)lastInput.current=measured;
   // Stick already clears physical captures on resize. Cancel the game
   // intent first, so clearing a charged contact is not an attack release.
   cancel.current();
   known.current={primary:measured,generation:previous.generation+1};
   setDevice(known.current);
  };
  media?.addEventListener?.("change",sync);
  anyCoarse?.addEventListener?.("change",sync);
  window.addEventListener("resize",sync,true);
  return()=>{
   media?.removeEventListener?.("change",sync);
   anyCoarse?.removeEventListener?.("change",sync);
   window.removeEventListener("resize",sync,true);
  };
 },[]);
 return {input,lastInput,contactGeneration:device.generation};
}
