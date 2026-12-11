import {Fragment,useLayoutEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import './deck-motion.css';

const reduced='(prefers-reduced-motion: reduce)';
const calm=()=>typeof matchMedia==='function'&&matchMedia(reduced).matches;
const subscribe=(fn:()=>void)=>{
 if(typeof matchMedia!=='function')return ()=>{};
 const q=matchMedia(reduced);q.addEventListener('change',fn);return()=>q.removeEventListener('change',fn);
};
const FLAT=()=>false;

/** A leaving surface is only paint: immediately inert/no pointer capture or
 * accessibility, while its last actual paper fades. Input never waits for CSS. */
export function DeckMotion({active,face,kind,children}:{active:boolean;face:string;kind:string;children:ReactNode}){
 const still=useSyncExternalStore(subscribe,calm,FLAT);
 // Reopening within the fade is still a fresh visit. Reset local sheets the
 // same way as the original unmount (including the one committed pack cue).
 const [visit,remember]=useState({active,number:0});
 if(visit.active!==active)remember({active,number:visit.number+Number(active)});

 const [retained,retain]=useState(active),paint=useRef(children),style=useRef(kind);
 useLayoutEffect(()=>{
  if(active){paint.current=children;style.current=kind;retain(true);}
  else if(still)retain(false);
 },[active,children,kind,still]);
 // Each logical face restarts paint even when the actual dialog DOM stays
 // mounted (focus trap, scroll containers and long presses can be in flight).
 // Alternate two equivalent names without replacing a single interactive node.
 const [pulse,setPulse]=useState(0),last=useRef(face);
 useLayoutEffect(()=>{
  if(!active||last.current===face)return;
  last.current=face;setPulse(n=>n^1);
 },[active,face]);
 if(!active&&(!retained||still))return null;
 return <div className={active?kind:style.current} data-deck-veil={active?'live':'leaving'}
  data-deck-pulse={pulse} inert={!active} aria-hidden={!active||undefined}
  onTransitionEnd={e=>{if(!active&&e.target===e.currentTarget&&e.propertyName==='opacity')retain(false);}}>
  <Fragment key={visit.number}>{active?children:paint.current}</Fragment>
 </div>;
}
