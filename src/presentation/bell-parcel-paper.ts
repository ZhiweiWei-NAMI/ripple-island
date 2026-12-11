import type {ScreenBox as Box} from './frog-catch-paper.ts';
type Size={w:number;h:number};
type Head={x:number;y:number;w:number;h:number};
type Side='left'|'right';
export type BellPaperDock={x:number;y:number;below:boolean;fit:boolean;bellRail?:boolean;tipX?:number;tipY?:number;catchSide?:Side};
const floor=(r:number,l:number,h:number)=>Math.max(l,Math.min(h,Math.round(r)));
const hit=(a:Box,b:Box)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t;
const pad=(b:Box,g:number):Box=>({l:b.l-g,t:b.t-g,r:b.r+g,b:b.b+g});

/** Accepted Bell trade only. Seek actual unobstructed paper pockets, including the live
 * pickup slip and the paper pointer. The whole readable card remains interactive. */
export function dockBellPaper(head:Head,stage:Box,hud:Box[],full:Size,compact:Size|null,prior:BellPaperDock|null,rail:Size|null=null){
 const bounds=[pad(stage,6),...hud.map(b=>pad(b,5))],lo=11;
 // The award rail nameprint can rise above the wrapper, including its tilt.
 const railNameTop=18,railNameLeft=10;
 const shapes=(p:BellPaperDock,{w,h}:Size):Box[]=>{
  const {x,y,below,catchSide}=p,px=x+(p.tipX??floor(head.x-x,15,w-19)),py=y+(p.tipY??18);
  const boxes=[{l:x-4,t:y-4,r:x+w+4,b:y+h+5},catchSide==='left'?{l:x+w-9,t:py-13,r:x+w+16,b:py+13}:
   catchSide==='right'?{l:x-16,t:py-13,r:x+8,b:py+13}:{l:px-14,t:y+(below?-2:h-4),r:px+14,b:y+(below?15:h+11)}];
  if(p.bellRail)boxes.push({l:x+(catchSide==='right'?43:-railNameLeft),t:y-railNameTop,r:x+(catchSide==='right'?184:133),b:y+35});
  return boxes;
 };
 const fits=(p:BellPaperDock,z:Size)=>shapes(p,z).every(a=>a.l>=5&&a.t>=5&&a.r<=head.w-5&&a.b<=head.h-5&&!bounds.some(b=>hit(a,b)));
 const pointed=(p:BellPaperDock,z:Size):BellPaperDock=>({...p,tipX:floor(head.x-p.x,15,z.w-19),tipY:floor(head.y-p.y,20,z.h-19)});
 if(prior){
  const z=prior.bellRail?rail:prior.fit?compact:full;
  if(z){const p=pointed(prior,z);if(fits(p,z))return p;} // The pointer may follow the actor; thumb targets don't.
 }
 let best:BellPaperDock|null=null,min=Infinity;
 for(const [fit,bellRail,z] of [[false,false,full],[true,false,compact],[false,true,rail]] as const){
  if(!z||z.w<1||z.h<1)continue;
  const xmax=Math.floor(head.w-z.w-lo),ymax=Math.floor(head.h-z.h-lo),ymin=bellRail?railNameTop+5:lo,xmin=bellRail?railNameLeft+5:lo;
  if(xmax<xmin||ymax<ymin)continue;
  const xs=new Set([xmin,xmax,...[stage.r+23,stage.l-z.w-23,(stage.l+stage.r-z.w)/2,head.x-z.w*.40,...bounds.flatMap(b=>[b.l-z.w-6,b.r+6,...(bellRail?[b.r+railNameLeft]:[])])].map(x=>floor(x,xmin,xmax))]);
  const ys=new Set([ymin,ymax,...[head.y-z.h*.42,stage.t-z.h-22,stage.b+13,...bounds.flatMap(b=>[b.t-z.h-14,b.t-z.h-5,b.b+4,b.b+9,...(bellRail?[b.b+railNameTop]:[])])].map(y=>floor(y,ymin,ymax))]);
  for(const x of xs)for(const y of ys){
   for(const catchSide of [undefined,'right','left'] as const){
    if(catchSide==='right'&&x<stage.r+14||catchSide==='left'&&x+z.w>stage.l-14)continue;
    const below=!catchSide&&y>head.y;
    if(!catchSide&&(!below&&y+z.h>stage.t-5||below&&y<stage.b+5))continue;
    const p=pointed({x,y,below,fit,bellRail,catchSide},z);
    if(!fits(p,z))continue;
    const xx=catchSide==='left'?x+z.w:catchSide==='right'?x:x+p.tipX!,
      yy=catchSide?y+p.tipY!:below?y:y+z.h;
    const d=Math.hypot(xx-head.x,yy-head.y)+.19*Math.abs((y+z.h*.5)-head.y)+(fit?29:bellRail?35:0)+(!catchSide?16:catchSide==='left'?5:0);
    if(d<min){min=d;best=p;}
   }
  }
 }
 return best;
}
