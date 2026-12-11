import {Vector3,type Camera} from 'three';
import type {Feedback,GameState} from '../game/contract.ts';
import {crabReturnContact,crabReturnOrigin} from './skill-ink.ts';

export const CRAB_RETURN_MARK_MS=300;
export const CRAB_RETURN_REDUCED_MS=170;
export const CRAB_RETURN_MARK_SIZE=16;
type Trace=Readonly<{from:Feedback;to:Feedback}>;
type Reader=Pick<GameState,'epoch'|'tick'|'playing'|'paused'|'journey'|'boss'|'hero'|'events'>;
/** A visual bumper for one real recent receipt; cold/resume seeds the high water
 * mark so an old event cannot reappear. No gameplay state is written. */
export function createCrabReturnReadGate(){
 let epoch=-1,lastTick=-1,lastId=0,inArena=false;
 return (s:Reader,shown:boolean):{live:boolean;trace?:Trace}=>{
  const j=s.journey,active=shown&&s.playing&&!s.paused&&s.hero.hp>0&&
   j?.island==='moon-shell'&&j.region==='arena'&&!j.transition&&s.boss?.id==='crab-king';
  if(epoch!==s.epoch||s.tick<lastTick||!active||!inArena){
   epoch=s.epoch;lastTick=s.tick;inArena=!!active;lastId=0;
   for(const e of s.events)if(e.epoch===epoch&&e.id>lastId)lastId=e.id;
   return {live:false};
  }
  if(s.tick===lastTick)return {live:true};
  lastTick=s.tick;
  let trace:Trace|undefined;
  for(const e of s.events){
   if(e.epoch!==epoch||e.id<=lastId)continue;
   lastId=e.id;
   if(s.tick-e.tick<0||s.tick-e.tick>8||!crabReturnContact(e,j!.island,j!.region))continue;
   const from=crabReturnOrigin(e,s.events);
   if(from)trace={from,to:e};
  }
  return {live:true,trace};
 };
}

type Screen={x:number;y:number;z:number};
/** The emblem is an icon, not a lengthened track: exactly midpoint and yaw
 * from the two projected endpoints, independent of renderer resolution. */
export function crabReturnMarkPose(a:Screen,b:Screen,w:number,h:number){
 if(![a.x,a.y,a.z,b.x,b.y,b.z,w,h].every(Number.isFinite)||a.z< -1||a.z>1||b.z< -1||b.z>1)return;
 const dx=(b.x-a.x)*w*.5,dy=(a.y-b.y)*h*.5;
 if(Math.hypot(dx,dy)<1)return;
 const x=(1+(a.x+b.x)*.5)*w*.5,y=(1-(a.y+b.y)*.5)*h*.5;
 const edge=CRAB_RETURN_MARK_SIZE*.72+1;
 if(x<edge||x>w-edge||y<edge||y>h-edge)return;
 return {x,y,angle:Math.atan2(dy,dx)*180/Math.PI};
}

const ns='http://www.w3.org/2000/svg';
export function createCrabReturnAfterimage(){
 const gate=createCrabReturnReadGate(),a=new Vector3(),b=new Vector3();
 let mark:SVGSVGElement|undefined,active:Trace|undefined,timeout:ReturnType<typeof setTimeout>|undefined,
   animation:Animation|undefined,doc:Document|undefined,media:MediaQueryList|undefined,last:Reader|undefined;
 const clear=()=>{
  if(timeout!==undefined)clearTimeout(timeout);
  timeout=undefined;if(animation){animation.onfinish=null;animation.cancel();}animation=undefined;
  mark?.remove();mark=undefined;active=undefined;
 };
 const changed=()=>{if(last)gate(last,false);clear();};
 return {
  draw(s:Reader,camera:Camera,canvas:HTMLCanvasElement){
   last=s;
   if(!doc){doc=canvas.ownerDocument;doc.addEventListener('visibilitychange',changed);
    media=doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');media?.addEventListener('change',changed);}
   const parent=canvas.closest<HTMLElement>('.pf-world');
   const q=gate(s,!!parent&&!doc.hidden);
   if(!q.live){clear();return;}
   if(!q.trace&&!active)return;
   const trace=q.trace??active!;
   const rect=canvas.getBoundingClientRect(),host=parent!.getBoundingClientRect();
   a.copy(trace.from).project(camera);b.copy(trace.to).project(camera);
   const pose=crabReturnMarkPose(a,b,rect.width,rect.height);
   if(!pose){clear();return;}
   const x=pose.x+rect.left-host.left,y=pose.y+rect.top-host.top;
   if(q.trace){
    clear();
    const el=doc.createElementNS(ns,'svg');el.setAttribute('width','16');el.setAttribute('height','16');
    el.setAttribute('viewBox','-8 -8 16 16');el.setAttribute('aria-hidden','true');el.setAttribute('focusable','false');
    el.dataset.crabReturnAfterimage=String(trace.to.crabBubbleReturnId);
    Object.assign(el.style,{position:'absolute',left:'0',top:'0',zIndex:'1',pointerEvents:'none',transformOrigin:'center'});
    const cut=doc.createElementNS(ns,'path');
    cut.setAttribute('d','M -7 -5 L 1 -5 L 7 0 L 1 5 L -7 5 L -4 0 Z');
    cut.setAttribute('fill','#ffd04f');cut.setAttribute('stroke','#142b49');cut.setAttribute('stroke-width','2');cut.setAttribute('stroke-linejoin','round');
    el.append(cut);mark=el;active=trace;parent!.append(el);
    const duration=media?.matches?CRAB_RETURN_REDUCED_MS:CRAB_RETURN_MARK_MS;
    animation=el.animate([{opacity:1},{opacity:1,offset:.48},{opacity:0}],{duration,easing:'linear',fill:'forwards'});
    animation.onfinish=clear;timeout=setTimeout(clear,duration+35);
   }
   if(mark)mark.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%) rotate(${pose.angle}deg)`;
  },
  dispose(){clear();doc?.removeEventListener('visibilitychange',changed);media?.removeEventListener('change',changed);doc=undefined;media=undefined;last=undefined;}
 };
}
