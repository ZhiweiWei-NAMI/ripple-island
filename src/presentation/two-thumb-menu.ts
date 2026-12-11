import { useRef, type MouseEvent, type PointerEvent } from "react";
import type { Modality } from "./pointers";

/** The non-primary thumb does NOT yield a compatibility click on mobile
 * Chromium/WebKit. Make only a real down/up on the same button work while
 * moving; do not reinterpret a slide, cancellation, or a later keyboard click. */
type Contact={id:number;x:number;y:number;acceptedAt?:number};

export function bindThumbTap(mode:Modality, contacts:WeakMap<HTMLButtonElement,Contact>) {
  return (act:()=>void,beforeAction?:(button:HTMLButtonElement)=>void)=>{
    const commit=(el:HTMLButtonElement)=>{try{beforeAction?.(el);}finally{act();}};
    return ({
    onPointerDown:(e:PointerEvent<HTMLButtonElement>)=>{
      const el=e.currentTarget; contacts.delete(el);
      if(mode!=="touch"||e.isPrimary||e.button!==0||e.pointerType!=="touch")return;
      contacts.set(el,{id:e.pointerId,x:e.clientX,y:e.clientY});
      el.setPointerCapture(e.pointerId);
      if(!el.disabled&&el.getAttribute("aria-disabled")!=="true")el.dataset.paperHeld=String(e.pointerId);
    },
    onPointerCancel:(e:PointerEvent<HTMLButtonElement>)=>{
      const el=e.currentTarget;
      if(el.dataset.paperHeld===String(e.pointerId))delete el.dataset.paperHeld;
      contacts.delete(el);
    },
    onLostPointerCapture:(e:PointerEvent<HTMLButtonElement>)=>{
      if(e.currentTarget.dataset.paperHeld===String(e.pointerId))delete e.currentTarget.dataset.paperHeld;
    },
    onPointerUp:(e:PointerEvent<HTMLButtonElement>)=>{
      const el=e.currentTarget, c=contacts.get(el);
      if(el.dataset.paperHeld===String(e.pointerId))delete el.dataset.paperHeld;
      if(!c||c.acceptedAt!==undefined||e.pointerId!==c.id)return;
      const r=el.getBoundingClientRect();
      if(Math.hypot(e.clientX-c.x,e.clientY-c.y)>14||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){contacts.delete(el);return;}
      c.acceptedAt=e.timeStamp;e.preventDefault();commit(el);
    },
    onClick:(e:MouseEvent<HTMLButtonElement>)=>{
      const el=e.currentTarget,c=contacts.get(el);contacts.delete(el);
      // Another browser can emit a click even for our completed second-thumb
      // tap. A *new* pointerdown clears this mark, including for a quick tap.
      if(e.detail!==0&&c?.acceptedAt!==undefined&&e.timeStamp-c.acceptedAt<750)return;
      commit(el);
    }
    });
  };
}

export function useThumbTap(mode:Modality) {
  const contacts=useRef(new WeakMap<HTMLButtonElement,Contact>());
  return bindThumbTap(mode,contacts.current);
}
