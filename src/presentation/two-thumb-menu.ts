import { useRef, type MouseEvent, type PointerEvent } from "react";
import type { Modality } from "./pointers";

/** The non-primary thumb does NOT yield a compatibility click on mobile
 * Chromium/WebKit. Make only a real down/up on the same button work while
 * moving; do not reinterpret a slide, cancellation, or a later keyboard click. */
export function useThumbTap(mode:Modality) {
  type Contact={id:number;x:number;y:number;acceptedAt?:number};
  const contacts=useRef(new WeakMap<HTMLButtonElement,Contact>());
  const drop=(el:HTMLButtonElement,id?:number)=>{
    const c=contacts.current.get(el);
    if(!c||(id!==undefined&&c.id!==id))return;
    contacts.current.delete(el);
  };
  return (act:()=>void)=>({
    onPointerDown:(e:PointerEvent<HTMLButtonElement>)=>{
      const el=e.currentTarget; contacts.current.delete(el);
      if(mode!=="touch"||e.isPrimary||e.button!==0||e.pointerType!=="touch")return;
      contacts.current.set(el,{id:e.pointerId,x:e.clientX,y:e.clientY});
      try{el.setPointerCapture(e.pointerId);}catch{}
    },
    onPointerMove:(e:PointerEvent<HTMLButtonElement>)=>{
      const el=e.currentTarget,c=contacts.current.get(el);
      if(!c||c.acceptedAt!==undefined||e.pointerId!==c.id)return;
      const r=el.getBoundingClientRect();
      if(Math.hypot(e.clientX-c.x,e.clientY-c.y)>14||(r.width>0&&r.height>0&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))){
        try{if(el.hasPointerCapture?.(e.pointerId))el.releasePointerCapture(e.pointerId);}catch{}
        contacts.current.delete(el);
      }
    },
    onPointerCancel:(e:PointerEvent<HTMLButtonElement>)=>drop(e.currentTarget,e.pointerId),
    onLostPointerCapture:(e:PointerEvent<HTMLButtonElement>)=>drop(e.currentTarget,e.pointerId),
    onPointerUp:(e:PointerEvent<HTMLButtonElement>)=>{
      const el=e.currentTarget, c=contacts.current.get(el);
      if(!c||c.acceptedAt!==undefined||e.pointerId!==c.id)return;
      const r=el.getBoundingClientRect();
      if(Math.hypot(e.clientX-c.x,e.clientY-c.y)>14||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){contacts.current.delete(el);return;}
      c.acceptedAt=e.timeStamp;e.preventDefault();act();
    },
    onClick:(e:MouseEvent<HTMLButtonElement>)=>{
      const el=e.currentTarget,c=contacts.current.get(el);contacts.current.delete(el);
      // Another browser can emit a click even for our completed second-thumb
      // tap. A *new* pointerdown clears this mark, including for a quick tap.
      if(e.detail!==0&&c?.acceptedAt!==undefined&&e.timeStamp-c.acceptedAt<750)return;
      act();
    }
  });
}
