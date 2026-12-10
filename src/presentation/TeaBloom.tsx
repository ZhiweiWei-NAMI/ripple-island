import {useLayoutEffect,useRef,useState} from "react";
import type {GameState} from "../game/contract";
import {listenSimulationBatch} from "../game/scheduler";
import {listenProjection} from "./projection";
import {createTeaBloomWindow,type TeaReceipt} from "./pack-success-model";
import "./pack-success.css";

function TeaLight({tea}:{tea:TeaReceipt}) {
  const root=useRef<HTMLSpanElement>(null);
  // Follow the already-rendered camera only while a real sip owns the effect.
  // One bounded CSS mark; no new timer or Three.js pass for this light.
  useLayoutEffect(()=>listenProjection(({hero,w,h})=>{
    const el=root.current;if(!el)return;
    const x=(hero.left+hero.right)*.5,y=hero.top+(hero.bottom-hero.top)*.71;
    if(x<0||x>w||y<0||y>h){el.style.visibility="hidden";return;}
    el.style.visibility="";
    el.style.transform="translate3d("+Math.round(x)+"px,"+Math.round(y)+"px,0)";
  }),[]);
  return <span className="ri-tea-bloom" ref={root} aria-hidden="true" data-tea-bloom={tea.id}
    data-heal-before={tea.before} data-heal-after={tea.after}>
    <span className="ri-tea-paper-glow"/>
    <i/><i/><i/>
  </span>;
}
export function TeaBloom({state,playing}:{state:GameState;playing:boolean}) {
  const [tea,setTea]=useState<TeaReceipt|null>(null);
  const silence=useRef<()=>void>(()=>{});
  useLayoutEffect(()=>{
    const ledger=createTeaBloomWindow(state);
    let shown:TeaReceipt|null=null;
    const publish=(next:TeaReceipt|null)=>{if(shown!==next){shown=next;setTea(next);}};
    const clear=()=>publish(ledger.clear());
    silence.current=clear;
    const listen=listenSimulationBatch(()=>document.hidden?clear():publish(ledger.sample()));
    const obscured=()=>{if(document.hidden)clear();};
    document.addEventListener("visibilitychange",obscured);
    return ()=>{
      silence.current=()=>{};
      listen();document.removeEventListener("visibilitychange",obscured);
    };
  },[state]);
  useLayoutEffect(()=>{if(!playing)silence.current();},[playing]);
  return playing&&tea&&tea.epoch===state.epoch?<TeaLight key={tea.epoch+":"+tea.id} tea={tea}/>:null;
}
