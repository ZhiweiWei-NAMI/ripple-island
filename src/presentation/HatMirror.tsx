import { useLayoutEffect, useRef, useState } from "react";
import { ITEMS } from "../game/campaign-types";
import { dismissHatMirror, requestHatMirror } from "../actors/hat-mirror";
import { useThumbTap } from "./two-thumb-menu";
import type { Modality } from "./pointers";

/** Turning the paper portrait only moves its camera. Trying a hat here does
 * not spend resources, alter the field or write an equipment command. */
export function HatMirror({hat,worn,input}:{hat:number;worn:number;input:Modality}){
 const ref=useRef<HTMLCanvasElement>(null),[side,turn]=useState(false),tap=useThumbTap(input);
 useLayoutEffect(()=>{
   const c=ref.current;if(!c)return;
   const expose=()=>requestHatMirror(c,hat,side);expose();
   const ro=new ResizeObserver(expose);ro.observe(c);
   return()=>{ro.disconnect();dismissHatMirror(c)};
 },[hat,worn,side]);
 const item=ITEMS.hat[hat]??"未戴纸帽",status=hat<0?"未戴帽":worn===hat?"穿戴中":"试戴中";
 return <button type="button" className="pack-hat-mirror" data-hat-mirror={hat} data-mirror-view={side?"side":"front"}
   aria-label={item+"，"+(side?"侧面":"正面")+"，转到"+(side?"正面":"侧面")} {...tap(()=>turn(!side))}>
   <span className="hat-mirror-heading"><b>试帽镜</b><small>{status}</small></span>
   <span className="hat-mirror-lens"><canvas ref={ref} role="img" aria-label={item+"的三维试戴像"}/></span>
   <span className="hat-mirror-turn"><b>{side?"侧面":"正面"}</b><span><i aria-hidden="true">↻</i> 转身</span></span>
 </button>;
}
