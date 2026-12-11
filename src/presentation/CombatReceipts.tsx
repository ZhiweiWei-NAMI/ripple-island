import {useEffect,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {Vector3} from 'three';
import {WORLD,type Runtime,type Pawn,type GameState} from '../game/contract.ts';
import {readFlair,type Flair,type Label} from './combat-receipts-model.ts';
import {pickReceiptPawn,placeCombatReceiptBox,type ReceiptBox} from './combat-receipts-layout.ts';
import './combat-receipts.css';

export {readFlair,type Flair,type Label};

type Note=Label&{el:HTMLSpanElement,id:number,tick:number,bladeActionId?:number,born:number,x:number,y:number,z:number,w:number,h:number};
type Box=ReceiptBox;
const noteMs=650,staleTicks=39;
const word=(kind:Flair)=>kind==='block'||kind==='parry'||kind==='break';
const level=(s:GameState,p:Pawn|undefined,who:string)=>who==='hero'?1.71:!p?1.49:p.look==='great-bell'||p.look==='beacon-ward'?2.26:p.look==='moss-roller'?1.24:s.journey?.encounter==='field'?1.44:1.99;
const guards='[data-avoid],.pf-vitals,.pf-foe,.pf-side-fact,.pf-tools > button';
// Parallel rays are correct for the game's orthographic camera. Only solid,
// intact arena cover may hide an already-landed tag.
export function hiddenByCover(x:number,y:number,z:number,ray:Vector3,opened?:readonly string[]){
 const d=ray.x*ray.x+ray.z*ray.z;if(d<1e-7)return false;
 return WORLD.arena.covers.some(c=>{if(opened?.includes(c.id)||y>c.h)return false;const dx=x-c.x,dz=z-c.z,b=dx*ray.x+dz*ray.z,
  disc=b*b-d*(dx*dx+dz*dz-c.r*c.r);if(disc<0)return false;const a=(-b-Math.sqrt(disc))/d,bk=(-b+Math.sqrt(disc))/d;
  const first=Math.max(.015,a);return bk>first&&y+ray.y*first<=c.h+.015});
}
export function CombatReceipts({runtime}:{runtime:Runtime}){
 const {gl,camera,size}=useThree(),holder=useRef<HTMLDivElement|null>(null),
  book=useRef({epoch:-1,t:-1,id:-1,notes:[] as Note[],avoid:[] as Box[],stamp:-Infinity,w:0,h:0,calm:false}),
  proj=useRef(new Vector3()),ray=useRef(new Vector3());
 useEffect(()=>{
  const node=document.createElement('div');node.className='ri-combat-receipts';node.setAttribute('role','group');node.setAttribute('aria-label','战斗反馈');
  const parent=gl.domElement.closest('.pf-world')??gl.domElement.parentElement;if(!parent)return;
  parent.appendChild(node);holder.current=node;
  const pref=matchMedia('(prefers-reduced-motion: reduce)'),refresh=()=>{book.current.calm=pref.matches;};
  refresh();pref.addEventListener('change',refresh);
  return()=>{pref.removeEventListener('change',refresh);node.remove();holder.current=null;book.current.notes=[];book.current.epoch=-1;};
 },[gl]);
 useFrame(()=>{
  const host=holder.current;if(!host)return;const b=book.current,s=runtime.state,last=s.events.at(-1);
  if(b.epoch!==s.epoch||s.tick<b.t){host.replaceChildren();b.notes=[];b.id=-1;b.t=-1;b.epoch=s.epoch;b.stamp=-Infinity;}
  if(!s.playing||s.paused){
   if(!host.hidden)host.hidden=true;
   if(b.notes.length){host.replaceChildren();b.notes=[];}
   b.t=s.tick;b.id=last?.id??b.id;return;
  }
  if(host.hidden)host.hidden=false;
  const prev=b.id,scanning=!!last&&last.id>prev;
  b.t=s.tick;
  if(!scanning&&!b.notes.length)return;
  const now=performance.now(),w=size.width,h=size.height;
  // Render-time lifetime is independent of combat hit-stop or the game tick.
  for(let i=b.notes.length-1;i>=0;i--)if(now-b.notes[i].born>=noteMs){b.notes[i].el.remove();b.notes.splice(i,1);}
  let spawned=false;
  if(scanning){
   let j=s.events.length-1;while(j>0&&s.events[j-1].id>prev)j--;
   for(;j<s.events.length;j++){
    const e=s.events[j],age=s.tick-e.tick;
    if(e.epoch!==s.epoch||e.id<=prev||age<0||age>=staleTicks)continue;
    const q=readFlair(e,s);if(!q)continue;
    const p=pickReceiptPawn(s,q.who,e.x,e.z),el=document.createElement('span');el.className='ri-combat-note ri-combat-'+q.kind;
    el.dataset.rippleFloatingNumber=q.kind;el.dataset.event=String(e.id);el.dataset.owner=q.who;
    el.textContent=q.text;
    if(q.kind==='opening'){
     const caption=document.createElement('span');caption.className='ri-combat-opening-tag';caption.setAttribute('aria-hidden','true');caption.textContent='破绽';el.prepend(caption);
    }
    if(q.kind==='crab-armor'){
     const caption=document.createElement('span');caption.className='ri-combat-crab-armor-tag';caption.setAttribute('aria-hidden','true');caption.textContent='硬壳';el.prepend(caption);
    }
    el.setAttribute('aria-label',q.desc);el.style.visibility='hidden';host.appendChild(el);
    b.notes.push({...q,el,id:e.id,tick:e.tick,bladeActionId:e.bladeActionId,born:now,x:p?.x??e.x,y:p?.y??e.y,z:p?.z??e.z,w:0,h:0});spawned=true;
   }
   b.id=last.id;
  }
  if(!b.notes.length)return;
  const resized=b.w!==w||b.h!==h;
  if(spawned||resized||now-b.stamp>=200){
   b.stamp=now;b.w=w;b.h=h;
   const base=host.getBoundingClientRect(),stage=host.closest('.pf-stage')??document;
   b.avoid=[];for(const k of stage.querySelectorAll<HTMLElement>(guards)){
    if(k===host||k.getAttribute('aria-hidden')==='true')continue;
    const z=k.getBoundingClientRect();
    if(z.width>0&&z.height>0&&!(z.width>.8*w&&z.height>.8*h))b.avoid.push({l:z.left-base.left,r:z.right-base.left,t:z.top-base.top,b:z.bottom-base.top});
   }
   // Batch one DOM measurement for new/resized glyphs, never per simulation tick.
   for(const n of b.notes)if(!n.w||resized){n.w=n.el.offsetWidth;n.h=n.el.offsetHeight;}
  }
  const busy=b.avoid.slice(),v=proj.current,dir=ray.current;camera.getWorldDirection(dir).negate();
  const ordered=b.notes.slice().sort((a,z)=>Number(word(a.kind))-Number(word(z.kind))||z.id-a.id);
  for(const n of ordered){
   const p=pickReceiptPawn(s,n.who,n.x,n.z);if(p){n.x=p.x;n.y=p.y;n.z=p.z;}const y=n.y+level(s,p,n.who);
   if(s.mode==='arena'&&hiddenByCover(n.x,y,n.z,dir,s.openedCovers)){n.el.style.visibility='hidden';continue;}
   v.set(n.x,y,n.z).project(camera);
   if(Math.abs(v.x)>1.03||Math.abs(v.y)>1.03||Math.abs(v.z)>1){n.el.style.visibility='hidden';continue;}
   const age=(now-n.born)/noteMs,up=1-(1-age)**2,tail=Math.max(0,(age-.53)/.47),fade=1-tail*tail*(3-2*tail),
    pop=b.calm?1:1+.12*Math.max(0,1-age/.16),rise=b.calm?7:5+23*up,
    x=(v.x+1)*w/2,sy=(1-v.y)*h/2,cw=n.w*pop+8,ch=n.h*pop+8;
   const multiHit=n.kind==='enemy'&&ordered.some(o=>o!==n&&o.kind==='enemy'&&(n.bladeActionId!==undefined?o.bladeActionId===n.bladeActionId:o.tick===n.tick));
   const move=placeCombatReceiptBox(x,sy-rise,cw,ch,w,h,busy,multiHit);
   if(!move){n.el.style.visibility='hidden';continue;}
   busy.push(move);n.el.style.visibility='visible';
   n.el.style.transform=`translate3d(${(move.l+move.r)*.5}px,${move.b-3}px,0) translate(-50%,-100%) scale(${pop})`;
   n.el.style.opacity=String(fade);
  }
 });
 return null;
}
