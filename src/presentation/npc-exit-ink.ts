type Box={l:number;t:number;r:number;b:number};
type View={x:number;y:number;w:number;h:number};
export type ExitPaint={head:View;sheet:Box;tail:Box};

/** A fade may keep the sheet actually painted just before an ordinary close.
 * Its clickable owner is already gone. Never lay a new card out from this
 * geometry; the caller also requires the very same live anchor and world. */
export function canHoldExitPaint(old:ExitPaint,view:View,blocks:ReadonlyArray<Box>):boolean{
 const a=old.head;
 if(view.w!==a.w||view.h!==a.h||![a.x,a.y,view.x,view.y,view.w,view.h].every(Number.isFinite)||
    Math.hypot(view.x-a.x,view.y-a.y)>3)return false;
 const safe=(p:Box)=>Number.isFinite(p.l)&&Number.isFinite(p.r)&&Number.isFinite(p.t)&&Number.isFinite(p.b)&&
  p.r>p.l&&p.b>p.t&&p.l>=2&&p.t>=2&&p.r<=view.w-2&&p.b<=view.h-2&&
  !blocks.some(q=>q.r>q.l&&q.b>q.t&&p.l<q.r&&p.r>q.l&&p.t<q.b&&p.b>q.t);
 return safe(old.sheet)&&((old.tail.r===old.tail.l&&old.tail.b===old.tail.t)||safe(old.tail));
}

/** Drop only the old paper's focus/captures; never focus a replacement or
 * dispatch an input. The very same DOM node can finish its CSS exit inert. */
export function releaseNpcInk(el:HTMLElement,card:Element,claims:Map<number,unknown>){
 if(el.inert)return;
 const focused=el.ownerDocument.activeElement as HTMLElement|null;
 if(focused&&el.contains(focused))focused.blur?.();
 el.inert=true;
 for(const id of claims.keys())if(card.hasPointerCapture(id))card.releasePointerCapture(id);
 claims.clear();
}
