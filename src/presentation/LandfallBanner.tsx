import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { IslandId } from "../islands/contract";
import { ARCHIPELAGO } from "../islands/world";
import type { GameState } from "../game/contract";
import type { Journey } from "../game/campaign-types";
import { listenSimulationBatch } from "../game/scheduler";
import "./landfall-banner.css";

// Each island prints its own two-ink motif. These are journal marks, not keys
// or inventory grants. In particular the central lighthouse has no boss key.
const marks: Record<IslandId, readonly [ink:string, wash:string, shape:string]> = {
  "morning-moss": ["#3a6244","#e1eac4","M15 25v-6C9 19 5 16 4 10c6-1 11 2 12 6 1-6 5-10 13-12 0 8-4 14-11 15v6h6l2 3H6l2-3z"],
  "moon-shell": ["#446b79","#daeae6","M3 18C1 13 4 9 8 9c0-5 5-7 9-5 4-2 8 0 9 5 4 1 6 5 4 9L21 26H11zM13 27h7l1 2H12zM8 11l4 9 1-.5-4-9zm7-4 1 13h1V7zm8 3-4 10 1 .5 5-9z"],
  "purple-bell": ["#695481","#e9e0ef","M13 4a3 3 0 0 1 6 0v2c5 1 7 5 7 10 0 3 1 5 3 6v2H3v-2c2-1 4-3 4-6 0-5 2-9 6-10zm1.5.5v1h3v-1a1.5 1.5 0 1 0-3 0zM12 26h8a4.2 4.2 0 0 1-8 0z"],
  "red-maple": ["#8a5037","#f4ddc0","M16 1l3 7 3-2-1 9 5-5 .4 4 5-.5-3 5 2 2-11 4 .7 2.5-3.6-.7-.3 4-2-.1.5-4-5 1 1-3-10-4 2.4-2.4-2.4-4.4 4.3.8 1-3.9 5 4.2-1.4-8.6 3 2z"],
  "wind-lantern": ["#786037","#efe4bd","M14 2h4v3h6v3H8V5h6zM7 10h18l2 3-3 11H8L5 13zm4 2 1 9h2l-1-9zm6 0-.5 9h2l1-9zM10 26h12v2h-5v3h-2v-3h-5z"],
  "lighthouse-center": ["#88513f","#f4dfbc","M16 2l7 6H9zm-5 7h10v6h2v2H9v-2h2zm3 1v4h4v-4zm-2.5 8h9l2 10H9.5zM6 28h20v2H6zM1 9l7 1v3l-7 2zm30 0v6l-7-2v-3z"],
};
type Crossing={journey:Journey;epoch:number;from:IslandId;via:Journey["travel"];visited:Set<IslandId>};
function underway(s:GameState):Crossing|null{
  const j=s.journey;
  return j && j.region==="sea" && (j.travel==="boat"||j.travel==="glide")
    ? {journey:j,epoch:s.epoch,from:j.island,via:j.travel,visited:new Set(j.visited)} : null;
}
function arrived(before:Crossing,s:GameState):IslandId|null{
  const j=s.journey;
  if(!j||j!==before.journey||j.region!=="land"||j.travel!=="foot"||s.epoch!==before.epoch+1||
     j.island===before.from||before.visited.has(j.island)||!j.visited.includes(j.island))return null;
  for(const e of s.events){
    if(e.epoch!==s.epoch)continue;
    const a=e.landfall;
    if(e.kind==="landfall"&&e.source==="world"&&e.target==="hero"&&a?.firstVisit&&
       a.from===before.from&&a.to===j.island&&a.via===before.via)return j.island;
    // Ordinary glide-to-ground commits a hero→world glide-end *after* the new
    // land layer is installed. A water stow is explicitly targeted at "boat".
    if(before.via==="glide"&&e.kind==="glide-end"&&e.source==="hero"&&e.target==="world"&&e.targetId!=="boat")return j.island;
  }
  return null;
}
type Ticket={island:IslandId;epoch:number};
export function LandfallBanner({state}:{state:GameState}){
  const [ticket,setTicket]=useState<Ticket|null>(null);
  const shown=useRef<Ticket|null>(null);
  // Object identity matters: an old timer cannot dismiss a newer crossing,
  // even after a diary reset that happens to reuse the same island or epoch.
  const clear=useCallback((only?:Ticket)=>{
    if(shown.current&&(!only||only===shown.current)){shown.current=null;setTicket(null)}
  },[]);
  useLayoutEffect(()=>{
    let passage=underway(state);clear();
    const visibility=()=>{if(document.hidden){passage=null;clear()}};
    const stop=listenSimulationBatch(()=>{
      const j=state.journey;
      if(!j||document.hidden||!state.playing||state.paused){passage=null;clear();return}
      if(shown.current&&(j.region!=="land"||j.island!==shown.current.island))clear();
      if(j.region==="sea"){
        if(!passage||passage.journey!==j||passage.epoch!==state.epoch||
           passage.via!==j.travel||passage.from!==j.island)passage=underway(state);
        return;
      }
      if(!passage)return;
      const landing=arrived(passage,state);
      passage=null; // Consume this crossing, not a remembered island label.
      if(!landing)return;
      const next={island:landing,epoch:state.epoch};shown.current=next;setTicket(next);
    });
    document.addEventListener("visibilitychange",visibility);
    return ()=>{stop();document.removeEventListener("visibilitychange",visibility)};
  },[state,clear]);
  return ticket?<PrintedLanding key={ticket.epoch+":"+ticket.island} ticket={ticket} done={clear}/>:null;
}
function PrintedLanding({ticket,done}:{ticket:Ticket;done:(t:Ticket)=>void}){
  const island=ticket.island,paper=useRef<HTMLDivElement>(null);
  const motion=useRef(window.matchMedia("(prefers-reduced-motion: reduce)"));
  const [phase,setPhase]=useState<"enter"|"hold"|"exit">(()=>motion.current.matches?"hold":"enter");
  useLayoutEffect(()=>{
    const media=motion.current;
    const finish=()=>{if(phase==="enter")setPhase("hold");else if(phase==="exit")done(ticket)};
    const changed=()=>{if(media.matches)finish()};
    media.addEventListener("change",changed);
    // The readable interval starts after the animation really finished, not
    // at the simulation tick: the world swap may delay its first paint.
    // A browser/embedded stylesheet can suppress animations without changing
    // the media query. Also bound a lost animationend to avoid a stuck banner:
    // these 1.6s fail-safes don't set or shorten the measured readable hold.
    const hasAnimation=paper.current&&getComputedStyle(paper.current).animationName!=="none";
    const timer=phase==="hold"?window.setTimeout(()=>{
      if(media.matches)done(ticket);else setPhase("exit");
    },2200):window.setTimeout(finish,hasAnimation?1600:0);
    return ()=>{media.removeEventListener("change",changed);window.clearTimeout(timer)};
  },[phase,ticket,done]);
  const [ink,wash,shape]=marks[island], place=ARCHIPELAGO[island];
  return <div className="lf-journal" aria-live="polite" aria-atomic="true" role="status">
    <div ref={paper} className="lf-paper" data-landfall-banner={island} data-paper-phase={phase}
      onAnimationEnd={e=>{if(e.target!==e.currentTarget)return;
        if(e.animationName==="lf-arrive"&&phase==="enter")setPhase("hold");
        else if(e.animationName==="lf-depart"&&phase==="exit")done(ticket);
      }} style={{"--lf-ink":ink,"--lf-wash":wash} as CSSProperties}>
      <svg className="lf-seal" data-island-seal={island} aria-hidden="true" viewBox="0 0 44 44" focusable="false">
        <circle cx="22" cy="22" r="19.3" stroke="currentColor" strokeWidth="1.5" fill="var(--lf-wash)"/>
        <circle cx="22" cy="22" r="16.7" stroke="currentColor" strokeWidth=".8" strokeDasharray="2.2 1.8" fill="none"/>
        <path transform="translate(9 8.5) scale(.80)" d={shape} fill="currentColor" fillRule="evenodd"/>
      </svg>
      <div className="lf-type"><span className="lf-kicker">登岛手记</span>
        <strong>{place.title}</strong><small>天气 · {place.weather}</small></div>
      <i className="lf-binding" aria-hidden="true"/>
    </div>
  </div>;
}
