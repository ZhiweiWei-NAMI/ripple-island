/** Background layout cache for the paper receipt. The game event and first DOM
 * commit never need a geometrical DOM read. Browser resize/placement reads are
 * scheduled outside the React commit which introduces the paper card. */
import { pickupLandingShelf } from "./pickup-flow.ts";
type Box={left:number;top:number;right:number;bottom:number};
type Point={x:number;y:number};
export type PickupSize={w:number;h:number};
export type PickupPocketLayout={area:Box&{width:number;height:number};safe:{left:number;right:number;top:number;bottom?:number};blocks:Box[];target:Point|null};
const blockSelector=".pf-vitals,.pf-money,.pf-tools > button,.pf-face,.pf-walk,.lf-journal,[data-avoid]";
const blocker=(n:Element)=>n.matches(blockSelector)&&!n.classList.contains('pf-pocket-receipt');

export function pickupProvisional(layout:PickupPocketLayout,lines:number){
 const {width:w,height:h}=layout.area;
 // First placement is conservative until the browser has laid out the real paper.
 // These widths follow the existing CSS caps, rather than guessing the item label width.
 const width=Math.min(w*(w<=520?.77:w<=720?.49:.43),w<=520?310:w<=720?291:362);
 return pickupLandingShelf(w,h,width,35+48*Math.max(1,lines),layout.blocks,layout.safe);
}
export function pickupAt(layout:PickupPocketLayout,{w,h}:PickupSize){
 return pickupLandingShelf(layout.area.width,layout.area.height,w,h,layout.blocks,layout.safe);
}
export function pickupVector(layout:PickupPocketLayout,place:Point,size:PickupSize){
 const t=layout.target;if(!t)return null;
 return {x:t.x-layout.area.left-place.x,y:t.y-layout.area.top-place.y-size.h*.5};
}

export function watchPickupPockets(stage:HTMLElement,gutters:HTMLElement,entry:()=>HTMLButtonElement|null,publish:(v:PickupPocketLayout)=>void){
 let frame=0,task=0,dead=false,previous="";
 const watched=new Set<Element>();
 const resize=new ResizeObserver(schedule);
 function schedule(){
  if(dead||frame||task)return;
  frame=requestAnimationFrame(()=>{frame=0;task=window.setTimeout(()=>{task=0;read();},0);});
 }
 function read(){
  if(dead||!stage.isConnected)return;
  const button=entry(),mark=button?.querySelector<HTMLElement>('[data-pickup-anchor]');
  const nodes=Array.from(stage.querySelectorAll<HTMLElement>(blockSelector)).filter(blocker);
  const keep=new Set<Element>([stage,gutters,...nodes]);if(button)keep.add(button);if(mark)keep.add(mark);
  for(const n of watched)if(!keep.has(n)){resize.unobserve(n);watched.delete(n);}
  for(const n of keep)if(!watched.has(n)){watched.add(n);resize.observe(n);}
  const r=stage.getBoundingClientRect(),safeBox=gutters.getBoundingClientRect();if(!r.width||!r.height)return;
  const blocks:Box[]=[];for(const n of nodes){
   if(n.getAttribute('aria-hidden')==='true'||getComputedStyle(n).visibility==='hidden')continue;
   const b=n.getBoundingClientRect();
   if(b.width>1&&b.height>1&&b.width<r.width*.97)blocks.push({left:b.left-r.left,right:b.right-r.left,top:b.top-r.top,bottom:b.bottom-r.top});
  }
  const t=mark?.getBoundingClientRect();
  const value:PickupPocketLayout={area:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height},
    safe:{left:Math.max(0,safeBox.left-r.left),right:Math.max(0,r.right-safeBox.right),top:Math.max(0,safeBox.top-r.top),bottom:Math.max(0,r.bottom-safeBox.bottom)},blocks,
    target:t?.width&&t.height?{x:(t.left+t.right)*.5,y:(t.top+t.bottom)*.5}:null};
  const key=JSON.stringify(value);if(key!==previous){previous=key;publish(value);}
 }
 function addsBlock(n:Node):boolean{
  if(!(n instanceof Element)||n.classList.contains('pf-pocket-receipt'))return false;
  return blocker(n)||Array.from(n.querySelectorAll(blockSelector)).some(blocker);
 }
 const modality=new MutationObserver(entries=>{
   for(const e of entries)if(e.type==='attributes'&&e.target===stage||e.type==='childList'&&[...e.addedNodes,...e.removedNodes].some(addsBlock)){schedule();return;}
 });
 modality.observe(stage,{subtree:true,childList:true,attributes:true,attributeFilter:['data-input']});
 window.addEventListener('resize',schedule,{passive:true});
 window.visualViewport?.addEventListener('resize',schedule,{passive:true});
 schedule();
 return ()=>{dead=true;resize.disconnect();modality.disconnect();window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);cancelAnimationFrame(frame);window.clearTimeout(task);};
}
