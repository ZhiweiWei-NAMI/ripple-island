import {useLayoutEffect,useRef} from 'react';
import type {GameState}from'../game/contract';
import {closeKeeperSpeech}from'../game/npc-dialogue';
import {watchSpeaker}from'./npc-sight';
import './npc-bubble.css';
type Box={l:number;r:number;t:number;b:number};
export function NpcBubble({s,interact}:{s:GameState;interact:()=>void}){
 const ref=useRef<HTMLElement>(null),ready=useRef<HTMLButtonElement>(null),doTalk=useRef(interact);doTalk.current=interact;
 useLayoutEffect(()=>{const el=ref.current,mark=ready.current;if(!el||!mark)return;const name=el.querySelector('.ri-npc-name')!,line=el.querySelector('.ri-npc-line')!,close=el.querySelector<HTMLButtonElement>('button')!;
  let id=-1,w=0,h=0,blocks:Box[]=[],last=-99,lastW=0,lastH=0,layout='';const hide=()=>{if(!el.hidden)el.hidden=true;id=-1;};
  const stop=watchSpeaker(s,e=>{if(!e){hide();mark.hidden=true;return;}if(!e.line){hide();mark.hidden=false;mark.style.transform='translate3d('+Math.round(e.x-22)+'px,'+Math.round(e.y-48)+'px,0)';
    if(mark.dataset.speaker!==e.asset||mark.dataset.reachable!==String(e.reachable)){mark.dataset.speaker=e.asset;mark.dataset.reachable=String(e.reachable);mark.disabled=!e.reachable;mark.setAttribute('aria-label',(e.reachable?'与':'靠近')+e.name+'交谈');mark.title=e.reachable?'与'+e.name+'交谈':'靠近后可以交谈';}
    return;}mark.hidden=true;const fresh=id!==e.line.id;if(fresh){id=e.line.id;el.hidden=false;name.textContent=e.line.name;line.textContent=e.line.text;el.style.setProperty('--speaker-ink',e.line.tint);el.dataset.mark=e.line.mark;el.dataset.speaker=e.line.asset;el.dataset.line=String(e.line.id);}
   if(fresh||e.w!==lastW||e.h!==lastH||s.tick-last>=20){
    const r=el.getBoundingClientRect();w=r.width;h=r.height;lastW=e.w;lastH=e.h;last=s.tick;
    const parent=el.closest('.pf-stage');blocks=Array.from(parent?.querySelectorAll<HTMLElement>('[data-avoid],.pf-vitals,.pf-task,.pf-task-card,.pf-mini,.pf-pause,.pf-right,.pf-action-rail')||[]).filter(p=>p!==el&&!p.contains(el)&&!!p.offsetWidth).map(p=>{const b=p.getBoundingClientRect();return{l:b.left,r:b.right,t:b.top,b:b.bottom}});
   }
   const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));let best={cost:Infinity,x:0,y:0,below:false};
   for(const below of[false,true])for(const shift of[.40,.58,.25,.76]){const x=clamp(e.x-w*shift,8,e.w-w-8),y=below?e.y+13:e.y-h-12;if(y<8||y+h>e.h-8)continue;
    let cost=(below?130:0)+Math.abs(shift-.40)*16;for(const b of blocks)cost+=Math.max(0,Math.min(b.r,x+w)-Math.max(b.l,x))*Math.max(0,Math.min(b.b,y+h)-Math.max(b.t,y));
    if(cost<best.cost)best={cost,x,y,below};}
   if(!Number.isFinite(best.cost)){el.hidden=true;return;}el.hidden=false;const x=Math.round(best.x),y=Math.round(best.y),tip=clamp(e.x-x,13,w-17),key=x+'/'+y+'/'+best.below+'/'+Math.round(tip);
   if(key!==layout){layout=key;el.style.transform='translate3d('+x+'px,'+y+'px,0)';el.style.setProperty('--tip',Math.round(tip)+'px');el.dataset.side=best.below?'below':'above';}
  });
  const onClose=(ev:Event)=>{ev.stopPropagation();closeKeeperSpeech(s);hide();};close.addEventListener('click',onClose);
  const onTalk=(ev:Event)=>{if(!mark.hidden&&!mark.disabled&&s.context?.id==='trade'){ev.stopPropagation();doTalk.current();}};mark.addEventListener('click',onTalk);
  return()=>{stop();close.removeEventListener('click',onClose);mark.removeEventListener('click',onTalk);closeKeeperSpeech(s);};
 },[s]);
 return <><button ref={ready} hidden type="button" className="ri-npc-ready" aria-label="岛民可交谈"><span aria-hidden="true">!</span><kbd aria-hidden="true">E</kbd></button><aside ref={ref} hidden className="ri-npc-talk" aria-label="岛民对话">
  <div className="ri-npc-card"><span className="ri-npc-label">
    <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <g className="mk-shell"><path d="M5 15c-2-5 2-10 7-10 6 0 9 7 6 11l-5 2H9z"/><path d="M7 11l4 4m0-8 1 7m4-5-3 6"/></g>
    <g className="mk-reed"><path d="M4 16q3 3 6 0t6 0 5 0M8 14l2-7m3 8 2-8"/><ellipse cx="10.6" cy="6.5" rx="1.5" ry="2.8"/><ellipse cx="16" cy="6" rx="1.5" ry="2.8"/></g>
    <g className="mk-bell"><path d="M5 15.5c3-1.5 2-5.5 4-8 2-2 6-2 8 1 1.1 2.2.3 5 2.3 7.2zM10 18q2 2 4 0M12 4v2"/></g>
    <g className="mk-leaf"><path d="M3 15c3-7 8-4 15-10 1 8-3 14-11 13zM5 19l10-8"/></g>
    <g className="mk-lamp"><path d="M8 6h8l2 3-1 9H7L6 9zM9 5q3-5 6 0m-8 5h10m-7 4 2-3 2 3-2 2z"/></g></svg><b className="ri-npc-name"/></span>
    <span className="ri-npc-line" role="status" aria-live="polite" aria-atomic="true"/>
    <button type="button" title="收起对话" aria-label="收起岛民对话">×</button><i className="ri-npc-stitch" aria-hidden="true">· · ·</i>
  </div><i className="ri-npc-tail" aria-hidden="true"/>
 </aside></>
}
