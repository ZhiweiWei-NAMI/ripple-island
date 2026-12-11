import type {ScreenBox as Box} from './frog-catch-paper.ts';
export type BellBadge={w:number;h:number;angle:number};
type Size={w:number;h:number;badge?:BellBadge};
type Head={x:number;y:number;w:number;h:number};
type Side='left'|'right';
export type BellPaperDock={x:number;y:number;below:boolean;fit:boolean;bellRail?:boolean;tipX?:number;tipY?:number;catchSide?:Side;nameX?:number;nameLift?:number;noTail?:boolean;workFallback?:boolean};
const floor=(r:number,l:number,h:number)=>Math.max(l,Math.min(h,Math.round(r)));
const hit=(a:Box,b:Box)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t;
const pad=(b:Box,g:number):Box=>({l:b.l-g,t:b.t-g,r:b.r+g,b:b.b+g});
const paperTail=(p:BellPaperDock,{w,h}:Size):Box=>{
 const {x,y,below,catchSide}=p,px=x+(p.tipX??15),py=y+(p.tipY??18);
 return catchSide==='left'?{l:x+w-9,t:py-13,r:x+w+16,b:py+13}:
  catchSide==='right'?{l:x-16,t:py-13,r:x+8,b:py+13}:{l:px-14,t:y+(below?-2:h-4),r:px+14,b:y+(below?16:h+11)};
};
// CSS transform order is rotate(tilt) translateY(lift). Include the
// translated 3px outward shadow, and a small allowance for CSS pixel rounding.
export function bellNamePaint(p:BellPaperDock,b:BellBadge,left:number,lift:number):Box{
 const a=b.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const ox=p.x+2+left+b.w*.5,oy=p.y+(p.below?10:2)+b.h*.5;
 const box={l:Infinity,t:Infinity,r:-Infinity,b:-Infinity};
 for(const x of [-b.w*.5,b.w*.5])for(const y of [-b.h*.5,b.h*.5+3]){
  const rx=ox+x*c-(y+lift)*s,ry=oy+x*s+(y+lift)*c;
  box.l=Math.min(box.l,rx);box.r=Math.max(box.r,rx);box.t=Math.min(box.t,ry);box.b=Math.max(box.b,ry);
 }
 return pad(box,.5);
}


/** Accepted Bell trade only. Seek actual unobstructed paper pockets, including the live
 * pickup slip and the paper pointer. The whole readable card remains interactive. */
export function dockBellPaper(head:Head,stage:Box,hud:Box[],full:Size,compact:Size|null,prior:BellPaperDock|null,rail:Size|null=null){
 const hard=hud.map(b=>pad(b,5)),work=pad(stage,6),bounds=[work,...hard],lo=11;
 // The award rail nameprint can rise above the wrapper, including its tilt.
 const railNameTop=18,railNameLeft=10;
 const pointed=(p:BellPaperDock,z:Size):BellPaperDock=>({...p,tipX:floor(head.x-p.x,15,z.w-19),tipY:floor(head.y-p.y,20,z.h-19)});
 const inside=(b:Box,guards:Box[]=bounds)=>b.l>=5&&b.t>=5&&b.r<=head.w-5&&b.b<=head.h-5&&!guards.some(q=>hit(b,q));
 const resolve=(p:BellPaperDock,z:Size,allowPlain=false,allowWork=false):BellPaperDock|null=>{
  const guards=allowWork?hard:bounds;
  const card={l:p.x-4,t:p.y-4,r:p.x+z.w+4,b:p.y+z.h+5},tail=paperTail(p,z);
  if(!inside(card,guards)||!allowPlain&&!inside(tail,guards))return null;
  if(!z.badge){
   if(p.bellRail&&!inside({l:p.x+(p.catchSide==='right'?43:-railNameLeft),t:p.y-railNameTop,r:p.x+(p.catchSide==='right'?184:133),b:p.y+35}))return null;
   return p;
  }
  const b=z.badge,prefer=p.bellRail?(p.catchSide==='right'?45:-7):p.fit?8:16;
  const startLift=p.below?-3:0;
  // Lower rail ink has only 16px padding, unlike the full Bell paper
  // (26px in its below-head form). Keep four real px beyond the shadow.
  const firstInk=p.y+(p.bellRail?(p.below?32:30):p.below?42:p.fit?35:38);
  const base=bellNamePaint(p,b,0,startLift);
  const lift=startLift-Math.max(0,Math.ceil((base.b-(firstInk-4))/Math.cos(b.angle*Math.PI/180)));
  const zero=bellNamePaint(p,b,0,lift),inner=pad(tail,2);
  const mn=-9,mx=Math.floor(z.w-b.w+9);
  if(mx<mn)return null;
  const stop=[...(allowPlain?[]:[inner]),...guards].filter(q=>zero.t<q.b&&zero.b>q.t);
  const choices=new Set([prefer,p.nameX??prefer,mn,mx,Math.ceil(5-zero.l),Math.floor(head.w-5-zero.r),
   ...stop.flatMap(q=>[Math.floor(q.l-zero.r),Math.ceil(q.r-zero.l)])].map(x=>floor(x,mn,mx)));
  let nameX:number|null=null,score=Infinity;
  for(const left of choices){
   const box={...zero,l:zero.l+left,r:zero.r+left};
   if(!inside(box,guards)||!allowPlain&&hit(box,inner))continue;
   const d=Math.abs(left-(p.nameX??prefer))+.12*Math.abs(left-prefer);
   if(d<score){score=d;nameX=left;}
  }
  return nameX===null?null:{...p,nameX,nameLift:lift,noTail:allowPlain,workFallback:allowWork};
 };
 if(prior){
  const z=prior.bellRail?rail:prior.fit?compact:full;
  if(z){const p=resolve(pointed(prior,z),z);if(p)return p;}
 }
 let best:BellPaperDock|null=null,min=Infinity,plain:BellPaperDock|null=null,plainCost=Infinity;
 const overlap=(a:Box,b:Box)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));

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
    const xx=catchSide==='left'?x+z.w:catchSide==='right'?x:x+p.tipX!,
      yy=catchSide?y+p.tipY!:below?y:y+z.h;
    const d=Math.hypot(xx-head.x,yy-head.y)+.19*Math.abs((y+z.h*.5)-head.y)+(fit?29:bellRail?35:0)+(!catchSide?16:catchSide==='left'?5:0);
    if(d<min){const named=resolve(p,z);if(named){min=d;best=named;}}
    if(z.badge&&d<plainCost){const named=resolve(p,z,true);if(named){plainCost=d;plain=named;}}
   }
  }
 }
 if(best||plain)return best??plain;
 // A normal player must be able to finish reading when their final page is
 // taller than all strict work pockets. Preserve viewport, touch and pickup
 // HUD guards. Among these readable, genuinely unpointed cards, minimise
 // overlap with the 3-D presentation until the strict pocket opens again.
 let fallback:BellPaperDock|null=null,cost=Infinity;
 const costOf=(p:BellPaperDock,z:Size)=>{
  const {x,y}=p,name=bellNamePaint(p,z.badge!,p.nameX!,p.nameLift!);
  const area=overlap({l:x-4,t:y-4,r:x+z.w+4,b:y+z.h+5},work)+overlap(name,work);
  return area*2+Math.hypot(x+z.w*.5-head.x,y+z.h*.5-head.y)+(p.fit?29:p.bellRail?35:0);
 };
 for(const [fit,bellRail,z] of [[false,false,full],[true,false,compact],[false,true,rail]] as const){
  if(!z?.badge)continue;
  const xmin=9,xmax=Math.floor(head.w-z.w-9),ymin=9,ymax=Math.floor(head.h-z.h-10);
  if(xmax<xmin||ymax<ymin)continue;
  const clampX=(x:number)=>floor(x,xmin,xmax),clampY=(y:number)=>floor(y,ymin,ymax);
  const xs=new Set([xmin,xmax,clampX(head.x-z.w*.38),...(prior?[clampX(prior.x)]:[]),
   ...bounds.flatMap(b=>[clampX(b.l-z.w-5),clampX(b.r+5)])]);
  const ys=new Set([ymin,ymax,clampY(head.y+15),clampY(head.y-z.h-12),...(prior?[clampY(prior.y)]:[]),
   ...bounds.flatMap(b=>[clampY(b.t-z.h-6),clampY(b.b+5)])]);
  for(const x of xs)for(const y of ys){
   const p=resolve({x,y,below:y>head.y,fit,bellRail},z,true,true);
   if(!p)continue;
   const d=costOf(p,z);
   if(d<cost){cost=d;fallback=p;}
  }
 }
 if(prior?.workFallback){
  const z=prior.bellRail?rail:prior.fit?compact:full;
  if(z?.badge){
   const steady=resolve(prior,z,true,true);
   // Keep physically clickable buttons from drifting with tiny head movement.
   if(steady&&costOf(steady,z)<=cost+80)return steady;
  }
 }
 return fallback;
}
