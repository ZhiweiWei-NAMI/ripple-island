import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import { NAMES, OUTER, BOSS_NAMES, type Journey, type OuterId } from "../game/campaign-types";
import type {Goal, Side, WalkNotes} from "./quest";
import {pendingTrade,visits} from "./quest";
import {pocketGoalTitle} from "./quest-pocket-title";
import {Icon} from "./icons";
import type {Modality} from "./pointers";
import {useThumbTap} from "./two-thumb-menu";
import {provenSailLanding,provenTaskCompletion,sameTaskScene,type TaskProof,type TaskCompletion} from "./task-completion";
import "./task-note.css";
import "./field-capacity.css";
import {watchFieldCapacity} from "./field-capacity";

function GuideLamp({on}:{on:boolean}){return <svg className="q-guide-lamp" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
 {on&&<circle className="q-guide-aura" cx="8" cy="7.4" r="6.4" fill="#f6b942"/>}
 <path d="M4.2 7.3a3.8 3.8 0 1 1 7.6 0c0 1.6-1.1 2.4-1.8 3.4l-.3.7H6.3l-.3-.7c-.7-1-1.8-1.8-1.8-3.4Z" fill={on?"#f6cf75":"none"} stroke="currentColor" strokeWidth="1.2"/>
 <path d="M6.1 13h3.8M6.9 14.4h2.2" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.1"/>
 {on?<path d="M8 1v1.2M2 3l.8.8m10.4 0L14 3M1 7.4h1.25m11.5 0H15" fill="none" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round"/>:<path d="m2.9 2.4 10 9.9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>}
</svg>;}

type Sections={vitals:ReactNode;tools:ReactNode;chart:ReactNode;encounter:ReactNode;speaker:ReactNode;notices:ReactNode;task:ReactNode;movement:ReactNode;actions:ReactNode};
type FieldPart={p:Sections;beforeSpeaker?:boolean};
function DesktopField({p,beforeSpeaker}:FieldPart){
 if(beforeSpeaker)return <>
  <div className="q-field-left"><header className="q-status">{p.vitals}</header><aside className="q-desk-log">{p.task}</aside></div>
  <header className="q-desk-head">{p.tools}{p.chart}</header>{p.encounter}
 </>;
 return <>{p.notices}<footer className="q-keyboard-deck" aria-label="操作快捷键">{p.movement}{p.actions}</footer></>;
}
function TouchField({p,beforeSpeaker}:FieldPart){
 if(beforeSpeaker)return <><div className="q-field-left">{p.vitals}<aside className="q-pocket-task">{p.task}</aside></div><header className="q-pocket-head">{p.tools}{p.chart}</header>{p.encounter}</>;
 return <>{p.notices}<div className="q-left-thumb" aria-label="左手移动">{p.movement}</div><div className="q-right-thumb" aria-label="右手动作">{p.actions}</div></>;
}
/** Replace both control subtrees on a device switch, not the speaker between them.
 * Keeping the same paper here preserves its focus, projection and print cursor.
 * Leaving the playing surface still unmounts it and ends real reading. */
export function FieldSurface(p:Sections & {touch:boolean}){
 const Front=p.touch?TouchField:DesktopField;
 const surface=useRef<HTMLElement>(null);
 useLayoutEffect(()=>surface.current?watchFieldCapacity(surface.current):undefined,[]);
 return <section ref={surface} className={"pf-overlay "+(p.touch?"q-touch":"q-desktop")} data-frontend={p.touch?"touch":"desktop"} aria-label={p.touch?"触屏游戏操作":"桌面游戏操作"}>
  <i className="q-field-safe" aria-hidden="true"/><Front p={p} beforeSpeaker/>{p.speaker}<Front p={p}/>
 </section>;
}
/** Keep one pair of actual buttons for both the full card and the narrow
 * chime pocket. Collapsing therefore preserves focus and guide state. */
export function TaskCard({
  goal: g, input, on, compact, toggle, open, byPurpleChime, liveBoss, proof, onComplete,
}: {
  goal: Goal; input: Modality; on: boolean; compact: boolean; toggle: () => void; open: () => void;
  byPurpleChime?: boolean; liveBoss?:boolean; proof:TaskProof|null; onComplete?:(receipt:TaskCompletion)=>void;
}) {
  const tap=useThumbTap(input);
  const prev=useRef<TaskProof|null>(null);
  const [card,showStamp]=useState<{receipt:TaskCompletion;landing:boolean}|null>(null);
  const stamp=card?.receipt;
  useLayoutEffect(()=>{
    const old=prev.current;prev.current=proof;
    if(!old||!proof)return;
    if(!sameTaskScene(old,proof)){
      const arrival=provenSailLanding(old,proof);
      showStamp(arrival?{receipt:arrival,landing:true}:null);
      if(arrival)onComplete?.(arrival);
      return;
    }
    const done=provenTaskCompletion(old,proof);
    if(done){showStamp({receipt:done,landing:false});onComplete?.(done);}
  },[proof,onComplete]);
  useEffect(()=>{
    if(!card)return;
    // The world scene swap may queue a slower paint than an ordinary note.
    // Keep an opaque printed receipt through several paints after a landing.
    const timer=window.setTimeout(()=>showStamp(null),card.landing?1180:680);
    return ()=>window.clearTimeout(timer);
  },[card]);
  return (
    <div className={'q-task'+(g.combat?' q-fighting':'')} data-task-id={g.id} data-guide={on?"lit":"unlit"}
      data-chime-pocket={byPurpleChime ? "" : undefined} data-player-compact={compact ? "" : undefined}
      data-active-boss={liveBoss ? "" : undefined} data-dock-receipt={card?.landing ? "" : undefined} data-avoid>
      <button type="button" className="q-task-switch" {...tap(toggle)} aria-pressed={on}
        aria-label={'当前任务：'+g.title+'，'+(on?'关闭引路':'开启引路')} aria-description={g.instruction}>
        <span className="q-task-line">
          <span className="q-seed q-note-pin" aria-hidden="true">●</span>
          <small>{g.combat?'迎战 · 路灯暂隐':g.optional?'支线任务':'当前任务'}</small>
          <span key={String(on)} className={'q-toggle paper-face-ink'+(!on?' q-off':'')}><GuideLamp on={on}/>{on?'引路开':'引路关'}</span>
        </span>
        <span key={g.id} className="q-task-title-slot paper-face-ink" aria-hidden="true">
          <strong className="q-task-title-full">{g.title}</strong>
          <strong className="q-task-title-brief">{pocketGoalTitle(g)}</strong>
          <strong className="q-task-title-journal">在手记查看完整任务</strong>
        </span>
        <span className="q-task-pocket-label" aria-hidden="true"><b className="q-task-pocket-goal">{pocketGoalTitle(g)}</b><small><GuideLamp on={on}/>{on?'引路开':'引路关'}</small></span>
      </button>
      <button type="button" className="q-log-open" {...tap(open)} aria-label="打开任务手记" title="打开任务手记">
        <Icon name="compass"/><span>手记</span>
      </button>
      {stamp&&<span className={card?.landing?"q-landfall-stamp":"q-task-completed"} role="status" aria-live="polite" key={stamp.epoch+":"+stamp.tick+":"+stamp.from}
        data-quest-stamp={stamp.from} data-quest-next={stamp.to}>
        <span className="q-completed-title"><small>已完成</small><b>{stamp.title}</b></span>
        <span className="q-completion-seal" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m5.1 10.3 3.2 3.1 6.4-6.6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
      </span>}
    </div>
  );
}
const readFinaleStamps=new WeakSet<TaskCompletion>();
/** The final postcard is a pause-menu action, so the field task is not mounted.
 * Render the stored design, but only animate an explicit, one-use command receipt. */
export function PostcardCompletionCard({choice,receipt}:{choice:Journey["postcard"];receipt:TaskCompletion|null}){
  const root=useRef<HTMLElement>(null);
  const [stamp,show]=useState<TaskCompletion|null>(null);
  useLayoutEffect(()=>{
    if(!receipt||receipt.from!=="choose-postcard"||receipt.to!=="done"||readFinaleStamps.has(receipt))return;
    readFinaleStamps.add(receipt);show(receipt);
    root.current?.scrollIntoView({block:"nearest",inline:"nearest"});
  },[receipt]);
  useEffect(()=>{
    if(!stamp)return;
    const timer=window.setTimeout(()=>show(null),680);
    return ()=>window.clearTimeout(timer);
  },[stamp]);
  const design=choice==="boat"?"折纸船":choice==="moss"?"苔跳怪":null;
  return <aside ref={root} className="q-postcard-finale" role="status" aria-live="polite" data-postcard-result={choice??"sent"}>
    <svg className="q-postcard-print" viewBox="0 0 42 30" fill="none" aria-hidden="true">
      <rect x="2" y="3" width="38" height="24" rx="4" fill="#f9e7b2" stroke="currentColor" strokeWidth="1.6"/>
      <path d="M4 23 14 15m24 8L28 15M4 6l17 13L38 6" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="m29 7 3 .4.8 3-2.8 1.4-2-2.4Z" fill="#b67255"/>
    </svg>
    <div className="q-postcard-sent-copy"><small>旅途手记 · 终章</small><strong>明信片已寄出</strong>
      <span>{design?"寄出的图案："+design+"。":""}可以继续航行。</span>
    </div>
    {stamp&&<span className="q-postcard-completed" data-quest-stamp={stamp.from} data-quest-next={stamp.to}>
      <span className="q-completed-title"><small>已完成</small><b>{stamp.title}</b></span>
      <span className="q-completion-seal" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m5.1 10.3 3.2 3.1 6.4-6.6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
    </span>}
  </aside>;
}

export function QuestBook({j,goal,side,notes,choose,skip}:{j:Journey;goal:Goal;side:Side;notes:WalkNotes;choose:(s:Side)=>void;skip:()=>void}){const i=j.island as OuterId,rows=visits[i],parcel=pendingTrade(j);return <div className="q-book"><p className="q-live"><small>眼下要做</small><strong>{goal.title}</strong>{goal.instruction}</p>
 {parcel&&j.region!=='arena'&&<><h3>岛民换物 · {parcel.item}</h3><div className="pf-command-grid">
   <button type="button" aria-pressed={side==='trade'} onClick={()=>choose('trade')}>追踪换物线：{parcel.port}</button>
   {(!rows||j.region!=='land')&&<button type="button" aria-pressed={side==='main'} onClick={()=>choose('main')}>回到主线</button>}
 </div></>}{rows&&j.region==='land'&&<><h3>{NAMES[i]} · 岛上路线</h3><ol>{rows.map((r,k)=><li key={r.id} className={k<notes.at(j)?'q-past':''}>{r.label}<small>{k<notes.at(j)?'已走过或略过':'可绕过'}</small></li>)}<li>{BOSS_NAMES[OUTER.indexOf(i)]}<small>{j.clears.includes(i)?'已击败':'挑战试场'}</small></li><li>{i==="wind-lantern"?"拾取风灯印，去峭壁起飞台":"拾取钥印，回码头扬帆"}<small>{j.keys.includes(i)?'已拾取':'主线'}</small></li></ol><div className="pf-command-grid">{!j.keys.includes(i)&&<><button onClick={()=>choose('main')}>跟随主线</button>{notes.at(j)<rows.length&&<button onClick={skip}>绕过沿途停靠，直接去试场</button>}</>}{!j.flags.includes('field:'+i)&&<button aria-pressed={side==='field'} onClick={()=>choose('field')}>追踪练习旗（选做）</button>}{!j.flags.includes('chest:'+i)&&<button aria-pressed={side==='secret'} onClick={()=>choose('secret')}>追踪本岛机关（选做）</button>}{j.keys.includes(i)&&<button onClick={()=>choose('main')}>回到主线</button>}</div></>}<h3>海上行程 · {j.keys.length}/5 枚钥印</h3><div className="q-itinerary">{OUTER.map(k=><span key={k} className={j.keys.includes(k)?'q-sealed':''}>{j.keys.includes(k)?'✓ ':''}{NAMES[k]}</span>)}<span>中心灯塔</span></div><p className="pf-footnote">沿途推荐停靠并非通关条件。点画面上的任务可开关地面路灯；战斗中路灯暂隐，不会替你移动或开战。</p></div>;}
