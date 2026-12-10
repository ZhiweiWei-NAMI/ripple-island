import { useLayoutEffect, useState, type ReactNode } from "react";
import type { Journey } from "../game/campaign-types";
import type { TaskCompletion } from "./task-completion";
import { useThumbTap } from "./two-thumb-menu";

type Pattern=NonNullable<Journey["postcard"]>;
const labels:Record<Pattern,string>={boat:"折纸船",moss:"苔跳怪"};
function PostageArt({pattern}:{pattern:Pattern}){
  return <svg className="voyage-postage-art" viewBox="0 0 112 70" aria-hidden="true" focusable="false" data-postcard-illustration={pattern}>
    {pattern==="boat"?<>
      <path d="M4 55c15-6 22-6 33 0s21 6 33 0 25-5 38 0v14H4Z" fill="#8abdb0"/>
      <path d="M8 64c11-5 21-5 34 0m27-4c12-4 21-3 30 1" fill="none" stroke="#e3efc9" strokeWidth="2" strokeLinecap="round"/>
      <path d="m23 43 30 5 35-7-13 17H35Z" fill="#dbac68" stroke="#654e36" strokeLinejoin="round" strokeWidth="1.5"/>
      <path d="M53 48V13" stroke="#654e36" strokeWidth="1.8" strokeLinecap="round"/>
      <path d="m54 15 21 24-21 5z" fill="#bd6249" stroke="#793c31" strokeLinejoin="round" strokeWidth="1.5"/>
      <path d="m49 22-17 18 17 3Z" fill="#fff5d2" stroke="#a38452" strokeLinejoin="round" strokeWidth="1.1"/>
      <path d="m27 16 4 5 5-5m40 4 4 4 5-4" fill="none" stroke="#6f876a" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
    </>:<>
      <path d="M5 53c14-5 24-4 41 0s32 5 60-4v19H5Z" fill="#acd19c"/>
      <path d="M22 52c1-13 9-27 22-31l4-6 5 4 9-7 3 7c14 2 23 15 23 30-4 10-11 13-30 13-17 1-29-3-36-10Z" fill="#9abc75" stroke="#546747" strokeWidth="1.6" strokeLinejoin="round"/>
      <path d="M53 19c-2-7 1-12 7-14 2 6 0 9-3 13m4 0c3-5 8-7 14-7-1 6-6 10-13 10" fill="#4d8556" stroke="#426548" strokeWidth="1.1" strokeLinejoin="round"/>
      <path d="M30 54c-1-3 1-8 5-9m47 9c2-3 1-7-3-10" fill="none" stroke="#71945c" strokeWidth="2.2" strokeLinecap="round"/>
      <ellipse cx="57" cy="52" rx="16" ry="8" fill="#dce9ad"/>
      <path d="M42 40v2m29-2v2" stroke="#3d5338" strokeWidth="3" strokeLinecap="round"/>
      <path d="M53 44q4 5 8 0" fill="none" stroke="#495a36" strokeWidth="1.7" strokeLinecap="round"/>
      <path d="m19 25 2-6 4 5m68 9 3-5 3 5m-62-6-1-4" fill="none" stroke="#758f61" strokeWidth="1.5" strokeLinecap="round"/>
    </>}
  </svg>;
}
function Postmark(){
  return <svg className="voyage-postmark" viewBox="0 0 135 82" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
      <circle cx="42" cy="41" r="32"/><circle cx="42" cy="41" r="26" strokeDasharray="1.8 2.9"/>
      <path d="M13 29h57M13 53h57M74 29c11 0 11-6 21-6s11 6 22 6 12-2 15-5M76 42c9 0 11-6 19-6s11 6 22 6 12-3 15-6M74 54c10 0 13-6 21-6s11 6 22 6 12-3 15-6"/>
    </g>
    <text x="42" y="46" textAnchor="middle" fontSize="12" fontWeight="800" fill="currentColor">回声邮亭</text>
    <path d="m37 22 5-4 5 4Zm0 40 5 4 5-4Z" fill="currentColor"/>
  </svg>;
}
/** The outgoing envelope uses the actual selected illustration and the same ink
 * impression as its album print. These two sides are the leaf of that paper,
 * not a second stamped receipt. With motion off they never cover the print. */
function MailFold(){
  return <span className="voyage-mail-fold" aria-hidden="true">
    <svg className="voyage-fold-inner" viewBox="0 0 90 76" preserveAspectRatio="none" focusable="false">
      <rect x=".8" y="1" width="88.2" height="74" rx="3" fill="#fff6d9" stroke="#977853" strokeWidth="1.5"/>
      <path d="M4 4v67" fill="none" stroke="#b69a70" strokeDasharray="2 3"/>
      <path d="M15 23h56m-56 8h45m-45 8h50" fill="none" stroke="#c8ae81" strokeWidth="1.2" strokeLinecap="round"/>
      <path d="m63 58 5-3 4 2 6-2" fill="none" stroke="#86a085" strokeWidth="1.4" strokeLinecap="round"/>
    </svg>
    <svg className="voyage-fold-outer" viewBox="0 0 90 76" preserveAspectRatio="none" focusable="false">
      <rect x=".8" y="1" width="88.2" height="74" rx="3" fill="#f1dfb4" stroke="#9a7950" strokeWidth="1.5"/>
      <path d="m2 72 31-30M87 72 57 43" fill="none" stroke="#c0a072" strokeWidth="1.2"/>
      <path d="M2 3 40 43q5 5 10 0L88 3" fill="#ffedc5" stroke="#ad8a5c" strokeWidth="1.4" strokeLinejoin="round"/>
      <path d="m37 47 6 4 7-4" fill="none" stroke="#d6b783" strokeWidth="1.15" strokeLinecap="round"/>
    </svg>
  </span>;
}
const postageClaims=new WeakSet<TaskCompletion>();
export function VoyagePostcard({
  pattern,receipt,input,submit,close,children,
}:{
  pattern: Journey["postcard"]; receipt:TaskCompletion|null; input:"touch"|"keys"|"pad";
  submit:(choice:Pattern)=>void; close?: ()=>void; children?:ReactNode;
}){
  const thumbTap=useThumbTap(input);
  const [strike,setStrike]=useState<TaskCompletion|null>(null);
  const fresh=!!pattern && !!receipt && receipt.from==="choose-postcard" && receipt.to==="done";
  useLayoutEffect(()=>{
    if(!fresh||!receipt){setStrike(null);return;}
    if(!postageClaims.has(receipt)){
      postageClaims.add(receipt);
      setStrike(receipt);
    }
  },[fresh,receipt]);
  return <div className={"voyage-postcard"+(close?" voyage-postcard-modal":"")} data-echo-postal={pattern?"sent":"ready"}>
    <div className="voyage-postal-header"><small>回声邮亭 · 灯塔来信</small>
      <p>{pattern?"寄往群岛的海风。": "挑一张喜欢的纸邮票，再把它寄给海风。"}</p>
    </div>
    {!pattern ? <div className="voyage-stamp-choices">
      {(["boat","moss"] as const).map(k=><button type="button" key={k} data-postcard-choice={k} className="voyage-stamp-choice" aria-label={labels[k]} {...thumbTap(()=>submit(k))}>
        <span className="voyage-perforation"><PostageArt pattern={k}/><span>{labels[k]}</span></span>
      </button>)}
    </div> : <div className="voyage-sent-print" data-postal-ink={fresh?"committed":"stored"}
      data-postal-strike={fresh && receipt===strike ? "" : undefined}>
      <div className="voyage-mail-window"><div className="voyage-mail-piece">
        <div className="voyage-perforation"><PostageArt pattern={pattern}/><span>{labels[pattern]}</span></div>
        <div className="voyage-address-lines" aria-hidden="true"><i/><i/><i/></div>
        <MailFold/><Postmark/>
      </div></div>
      <div className="voyage-post-slot" aria-hidden="true"><span>投信口</span></div>
    </div>}
    {children}
    {close&&<button type="button" className="pf-back voyage-postcard-dismiss" {...thumbTap(close)}>{pattern?"返回岛上":"先不寄，返回岛上"}</button>}
  </div>;
}
