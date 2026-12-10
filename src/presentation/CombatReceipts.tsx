import {useEffect,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {Vector3} from 'three';
import {WORLD,type Feedback,type Runtime,type Pawn,type GameState} from '../game/contract.ts';
import './combat-receipts.css';
type Flair='enemy'|'hero'|'heal'|'block';
type Note={el:HTMLSpanElement,id:number,t:number,who:string,kind:Flair,x:number,y:number,z:number,text:string};
type Box={l:number,r:number,t:number,b:number};
const overlap=(a:Box,b:Box)=>a.l<b.r+3&&a.r>b.l-3&&a.t<b.b+3&&a.b>b.t-3;
const pick=(s:GameState,who:string):Pawn|undefined=>who==='hero'?s.hero:who==='primary'?s.boss??undefined:s.boss?.id===who?s.boss:s.adds?.find(v=>v.id===who);
const level=(s:GameState,p:Pawn|undefined,who:string)=>who==='hero'?1.71:!p?1.49:p.look==='great-bell'||p.look==='beacon-ward'?2.26:p.look==='moss-roller'?1.24:s.journey?.encounter==='field'?1.44:1.99;
const lifespan=(kind:Flair)=>kind==='block'?36:58;
export function readFlair(e:Feedback,s:GameState):{who:string,kind:Flair,text:string,desc:string}|undefined{
 const h=e.health;if(h){const n=h.after-h.before;if(!Number.isFinite(n)||n===0)return;const kind=n>0?'heal':h.owner==='hero'?'hero':'enemy';
  return {who:h.owner,kind,text:(n>0?'+':'−')+Math.abs(n),desc:(n>0?'恢复':kind==='hero'?'自己受到伤害':'目标受到伤害')+Math.abs(n)};
 }
 if(e.kind==='block'&&(e.source==='hero'||e.source==='boss'))return{who:e.source==='hero'?'hero':e.sourceId??s.boss?.id??'primary',kind:'block',text:'格挡',desc:'成功格挡，未损失生命'};
}
// Parallel rays are correct for the game's orthographic camera. Only solid, intact
// arena cover may hide an already-landed tag; nothing here infers a hit through cover.
export function hiddenByCover(x:number,y:number,z:number,ray:Vector3,opened?:readonly string[]){
 const d=ray.x*ray.x+ray.z*ray.z;if(d<1e-7)return false;
 return WORLD.arena.covers.some(c=>{if(opened?.includes(c.id)||y>c.h)return false;const dx=x-c.x,dz=z-c.z,b=dx*ray.x+dz*ray.z,
  disc=b*b-d*(dx*dx+dz*dz-c.r*c.r);if(disc<0)return false;const a=(-b-Math.sqrt(disc))/d,bk=(-b+Math.sqrt(disc))/d;
  const first=Math.max(.015,a);return bk>first&&y+ray.y*first<=c.h+.015});
}
export function CombatReceipts({runtime}:{runtime:Runtime}){
 const {gl,camera,size}=useThree(),holder=useRef<HTMLDivElement|null>(null),book=useRef({epoch:-1,t:-1,id:-1,notes:[] as Note[],avoid:[] as Box[],stamp:-9999,w:0,h:0}),proj=useRef(new Vector3()),ray=useRef(new Vector3());
 useEffect(()=>{const node=document.createElement('div');node.className='ri-combat-receipts';node.setAttribute('role','group');node.setAttribute('aria-label','战斗反馈');
 const parent=gl.domElement.closest('.pf-world')??gl.domElement.parentElement;if(!parent)return;parent.appendChild(node);holder.current=node;return()=>{node.remove();holder.current=null;book.current.notes=[];book.current.epoch=-1;};},[gl]);
 useFrame(()=>{const host=holder.current;if(!host)return;const b=book.current,s=runtime.state;
  host.hidden=!s.playing||s.paused;if(b.epoch!==s.epoch||s.tick<b.t){host.replaceChildren();b.notes=[];b.id=-1;b.t=-1;b.epoch=s.epoch;b.stamp=-9999;}
  if(host.hidden||b.t===s.tick)return;b.t=s.tick;
  const w=size.width,h=size.height;for(let i=b.notes.length-1;i>=0;i--)if(s.tick-b.notes[i].t>=lifespan(b.notes[i].kind)){b.notes[i].el.remove();b.notes.splice(i,1)}
  const prev=b.id,last=s.events[s.events.length-1];let spawned=false;
  if(last&&last.id>prev){let j=s.events.length-1;while(j>0&&s.events[j-1].id>prev)j--;
   for(;j<s.events.length;j++){const e=s.events[j];if(e.epoch!==s.epoch||e.id<=prev)continue;const q=readFlair(e,s);if(!q||s.tick-e.tick>=lifespan(q.kind))continue;
    const p=pick(s,q.who),el=document.createElement('span');el.className='ri-combat-note ri-combat-'+q.kind;el.dataset.rippleFloatingNumber=q.kind;el.dataset.event=String(e.id);el.dataset.owner=q.who;el.textContent=q.text;el.setAttribute('aria-label',q.desc);el.style.visibility='hidden';host.appendChild(el);
    b.notes.push({el,id:e.id,t:e.tick,who:q.who,kind:q.kind,text:q.text,x:p?.x??e.x,y:p?.y??0,z:p?.z??e.z});spawned=true;
   }b.id=last.id;
  }
  if(!b.notes.length)return;
  if(spawned||s.tick-b.stamp>=13||b.w!==w||b.h!==h){b.stamp=s.tick;b.w=w;b.h=h;const base=host.getBoundingClientRect(),stage=host.closest('.pf-stage')??document;
   b.avoid=[];for(const k of stage.querySelectorAll<HTMLElement>('[data-avoid]')){if(k===host||k.getAttribute('aria-hidden')==='true')continue;const z=k.getBoundingClientRect();
    if(z.width>0&&z.height>0&&!(z.width>.8*w&&z.height>.8*h))b.avoid.push({l:z.left-base.left,r:z.right-base.left,t:z.top-base.top,b:z.bottom-base.top});}
  }
  const busy=b.avoid.slice(),v=proj.current,dir=ray.current;camera.getWorldDirection(dir).negate();
  // Latest concrete amounts take the nearest open slot; guard copy never takes a
  // numeric slot first. Placements use a bounded neighborhood, no screen-edge pile.
  const ordered=b.notes.slice().sort((a,z)=>Number(a.kind==='block')-Number(z.kind==='block')||z.id-a.id);
  for(const n of ordered){const p=pick(s,n.who),a=s.tick-n.t;if(p){n.x=p.x;n.y=p.y;n.z=p.z;}const y=n.y+level(s,p,n.who);
   if(s.mode==='arena'&&hiddenByCover(n.x,y,n.z,dir,s.openedCovers)){n.el.style.visibility='hidden';continue;}
   v.set(n.x,y,n.z).project(camera);if(Math.abs(v.x)>1.03||Math.abs(v.y)>1.03||Math.abs(v.z)>1){n.el.style.visibility='hidden';continue;}
   const x=(v.x+1)*w/2,sy=(1-v.y)*h/2,age=a/lifespan(n.kind),rise=5+9*Math.min(1,a/24),cw=n.kind==='block'?44:13+n.text.length*(h<501?14:16),ch=n.kind==='block'?19:h<501?27:31;
   let move:Box|undefined;
   for(const [dx,dy] of [[0,0],[0,-ch-4],[.61*cw,-4],[-.61*cw,-4],[1.12*cw,0],[-1.12*cw,0],[.75*cw,-ch-6],[-.75*cw,-ch-6],[0,-2*ch-9],[0,14],[-1.45*cw,-19],[1.45*cw,-19]]){
    const cx=x+dx,bot=sy-rise+dy,bb={l:cx-cw/2,r:cx+cw/2,t:bot-ch,b:bot};if(bb.l>4&&bb.r<w-4&&bb.t>4&&bb.b<h-4&&!busy.some(t=>overlap(bb,t))){move=bb;break;}
   }
   if(!move){n.el.style.visibility='hidden';continue;}busy.push(move);n.el.style.visibility='visible';n.el.style.left=(move.l+move.r)*.5+'px';n.el.style.top=move.b+'px';
   const pop=1+.14*Math.max(0,1-a/6);n.el.style.transform='translate(-50%,-100%) scale('+pop+')';n.el.style.opacity=String(Math.min(1,Math.max(0,(1-age)*4))); 
  }
 });
 return null;
}
