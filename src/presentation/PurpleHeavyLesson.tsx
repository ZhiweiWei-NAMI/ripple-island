import { useLayoutEffect, useRef, useState } from "react";
import type { GameState } from "../game/contract";
import { listenSimulationBatch } from "../game/scheduler";
import { keycap, padcap } from "./bindings";
import { fieldFaceLabel } from "./learned-action";
import type { Modality } from "./pointers";
import { purpleRewardRoom, watchPurpleHeavyAward } from "./purple-heavy-award";
import { useThumbTap } from "./two-thumb-menu";
import "./purple-heavy-lesson.css";

type Pose = "moving" | "hold" | "lift" | "land";

/** One articulated paper puppet: shoulder, body, grip and the maple paddle
 * share a rig. The still figures use the same joint extremes as the flipbook. */
function Puppet({pose}: {pose: Pose}) {
  return <svg className="phl-puppet" data-pose={pose} viewBox="0 0 130 89" fill="none" aria-hidden="true" focusable="false">
    <path d="M6 78q17-4 27-2l24 1 26-2 22 2 19-1-5 7-25-1-27 2-28-2H13z" fill="#c9b9cc"/>
    <path d="m8 78 26-1 43 1 29-2" stroke="#766285" strokeWidth="1.25" strokeLinecap="round"/>
    <ellipse cx="47" cy="76" rx="18" ry="2.5" fill="#9e8ba9"/>
    <g className="phl-swish" strokeLinecap="round"><path d="M49 6q42 0 53 57Q82 29 62 21z" fill="#f7c776"/><path d="M61 7q32 8 43 39" stroke="#bb7646" strokeWidth="1.6"/></g>
    <g className="phl-shock" strokeLinecap="round" strokeLinejoin="round">
      <path d="m77 75 8-3-3-9 10 6 4-14 3 14 11-6-5 9 13 3-19 1z" fill="#f4bb58" stroke="#a66038" strokeWidth="1.3"/>
      <path d="M72 78q8 4 24 4m8-2 15-2m-4-8 6-2m-51 2 5 1" stroke="#876181" strokeWidth="1.7"/>
    </g>
    <g stroke="#5a4654" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round">
      <path d="m38 62 8 2-4 8 2 3-1 2-11-.4-1-3 4-4z" fill="#765856"/>
      <path d="m47 62 7-1 4 9 5 3-.4 3-12 .5-1-4z" fill="#8d6358"/>
      <path d="m32 76 11 .4m9-.5 11-.4" stroke="#e4c29c" strokeWidth="1.8"/>
    </g>
    <g className="phl-body" stroke="#58465a" strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.35">
      <path d="m36 48-8 4-1 10 8-2 5-7z" fill="#bc9167"/>
      <path d="m36 46 11-2 7 5 2 9 2 7-11 1-10-1-6 2 2-10z" fill="#418a84"/>
      <path d="m35 56 4 2 1 7-7-1zm7-9 6-.5 3 13-6 3z" fill="#83b3a2" stroke="none"/>
      <path d="m33 61 21-2 1.4 3-20 4z" fill="#dac08a"/>
      <path d="M31 42q-2-12 7-16 11-6 18 1l3 7-1 7-4 5-13 2z" fill="#f4c896"/>
      <path d="M29 37q-2-13 6-17 9-6 18-.2l5 6 2 9-4-3-1-3-5 5-1-3-6 4-6-1-.3 7-4 .5z" fill="#684c4b"/>
      <path d="M28 37q-4-10 2-16l10-11 3 2 3-4q12 3 14 18l-4-1-9 1-9 4-4 9z" fill="#61a69e"/>
      <path d="m33 24 9-9 2-1 2-3 4 1-4 9z" fill="#91c8b5" stroke="none"/>
      <path d="m27 36 9-7 11-4 12-1 1.5 3-12 1-12 5-8 6z" fill="#d4dcc1"/>
      <path d="m36 36-2.5-.2q-3 3 1.5 5" fill="#efbd91"/>
      <path d="m52 34 .2 1.5m1 5 2.4-.6" stroke="#634440" strokeWidth="1.8"/>
      <path d="M46 39h3" stroke="#e59a80" strokeWidth="2.5"/>
      <path d="m35 46 7 3 9-4 3 2-7 7-8-1-5 3 1-6z" fill="#c496b1"/>
      <g className="phl-arm">
        <path d="m49 49 2-3 5 .5 6 .7-.5 5-6 1-5-1z" fill="#73a89b"/>
        <path d="m59 47.3 6-1.3 4 2-1 3.5-7 1.5z" fill="#f3ca91"/>
        <path d="m64 49.8 8-1.9 4-3.2 16-2.2 5 1.1 3 4.4-4 2.3-20 2-4-1-8 1z" fill="#ba8352"/>
        <path d="m75.7 45.5 16.3-2 5 .9-4.5 2.1-18 2.3z" fill="#ead294" stroke="none"/>
        <path d="m68 48 1 3m1-3.5 1 3" stroke="#6c5b52"/>
      </g>
    </g>
    <g className="phl-spark" fill="#e8a845"><path d="m31 8 1.5 4 4 1-4 1.5-1.5 4-1.5-4-3.5-1.5 4-1z"/><path d="m18 19 1 2.3 2.5.7-2.5 1-1 2.3-.8-2.4-2.6-1 2.6-.7z"/></g>
  </svg>;
}
function Stamp() {
  return <svg aria-hidden="true" viewBox="0 0 34 34" fill="none"><path d="m17 1 12 5 4 11-5 12-11 4-12-5-4-11L6 5z" fill="#e1cbdc" stroke="#8d7391" strokeWidth="1.5"/><path d="m17 6 1.8 1.2.3 2q5 .9 5.4 7.2l.2 2.6 2 3H7.4l2-3 .4-2.6q.6-6 5.3-7.2l.2-2z" fill="#84668b"/><path d="M14 24h6q-.5 3-3.1 3T14 24" fill="#936c89"/><path d="M15.1 12q-2.8 1-3 5.6" stroke="#f8e9d1" strokeWidth="1.5" strokeLinecap="round"/></svg>;
}
function UseMark({crab=false}:{crab?:boolean}) {
  return <svg aria-hidden="true" viewBox="0 0 28 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
    {crab ? <g stroke="#996048" strokeWidth="1.25"><path d="m7 14-3-2-2 1m5 3-4 1-1 2m19-5 3-2 2 1m-5 3 4 1 1 2M7 12 3 9 1 5l4 2 2-3 1 5m13 3 4-3 2-4-4 2-2-3-1 5" fill="#efae7e"/><path d="m6 14 4-5 8-1 5 5-1 5-7 2-8-2z" fill="#df9268"/><path d="M11 11v1m6-1v1m-4.5 3 2.5-2-1 3 2 .6" stroke="#75473f" /></g>
    : <g stroke="#977d63" strokeWidth="1.25"><path d="m3 19 1-12 7-3 5 3 8-2 .5 13-8.5 3-6-3z" fill="#f8ecd3"/><path d="m11 4-.8 14 6.4 3-.6-14z" fill="#e4cfa6"/><path d="m21 7-2.5 5 1 1-3 4" stroke="#aa805d"/><path d="m4 20 5.5-2" stroke="#b38f6f"/></g>}
  </svg>;
}
export function PurpleHeavyLesson({state,input,initialReceipt}:{state:GameState;input:Modality;initialReceipt?:number|null}) {
  const [receipt, setReceipt] = useState<number|null>(initialReceipt ?? null);
  const active=useRef<number|null>(null), close=useRef<HTMLButtonElement>(null);
  const thumbTap=useThumbTap(input);
  useLayoutEffect(()=>{
    const read=watchPurpleHeavyAward(state);
    return listenSimulationBatch(()=>{
      const earned=read();
      if(earned!==null){active.current=earned;setReceipt(earned);}
      else if(active.current!==null&&!purpleRewardRoom(state)){active.current=null;setReceipt(null);}
    });
  },[state]);
  useLayoutEffect(()=>{if(receipt!==null)close.current?.focus({preventScroll:true});},[receipt]);
  if(receipt===null)return null;
  const bind=input==="touch"?"右侧「"+fieldFaceLabel("attack",state.journey?.skills??[])+"」"
    :input==="pad"?padcap("attack"):keycap("attack");
  const dismiss=()=>{
    const world=close.current?.closest(".pf-stage")?.querySelector<HTMLElement>(".pf-world");
    active.current=null;setReceipt(null);world?.focus({preventScroll:true});
  };
  return <section className="phl-sheet" data-purple-heavy-lesson={receipt} role="dialog" aria-labelledby="phl-title" aria-describedby="phl-how phl-uses">
    <header className="phl-heading"><span className="phl-stamp"><Stamp/></span><div><small>紫钟印 · 招式手帖</small><h2 id="phl-title">破壳重击</h2></div>
      <button ref={close} type="button" className="phl-close" {...thumbTap(dismiss)} aria-label="收起破壳重击手帖">收起 <span aria-hidden="true">×</span></button></header>
    <div className="phl-content">
      <div className="phl-theatre" aria-hidden="true">
        <div className="phl-flip"><Puppet pose="moving"/></div>
        <div className="phl-stills">{(["hold","lift","land"] as const).map((p,i)=><div key={p}><Puppet pose={p}/><b>{["按住","蓄满","砸地"][i]}</b></div>)}</div>
        <div className="phl-strip"><i>1 按住</i><i>2 蓄满</i><i>3 砸地</i></div>
      </div>
      <div className="phl-type">
        <p id="phl-how" className="phl-how">按住 {input==="touch"?<strong>{bind}</strong>:<kbd className="keycap">{bind}</kbd>} 蓄力<br/><b>松开，向前砸地。</b></p>
        <ul id="phl-uses" className="phl-uses"><li><UseMark/><span>就近震开<b>紫钟暖白折墙</b></span></li>
          <li><UseMark crab/><span>或回<b>月贝岛破蟹壳</b></span></li></ul>
      </div>
    </div>
  </section>;
}
