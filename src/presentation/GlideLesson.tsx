import type {Journey} from "../game/campaign-types";
import {keycap,padcap} from "./bindings";
import {learnedAction} from "./learned-action";
import type {Modality} from "./pointers";
import {WIND_GLIDE_GOAL} from "./quest";
import {useThumbTap} from "./two-thumb-menu";

/** A receipt opens this sheet; reading it never grants a seal or forces a route. */
export function GlideLesson({input,journey,close}:{input:Modality;journey:Journey;close:()=>void}){
  const thumb=useThumbTap(input);
  const dodgeCap=input==="pad"?padcap("dodge"):keycap("dodge");
  return <article className="q-book" data-glide-lesson="">
    <div className="pf-eyebrow">风灯印 · 第五枚钥印</div>
    <h2 id="pf-menu-title">五色伞 · 滑翔</h2>
    <p>{input==="touch"?learnedAction("glide",input,journey):<>在峭壁起飞台或船上，长按闪避键 <kbd className="keycap">{dodgeCap}</kbd> 展伞起飞；飞行中短按 <kbd className="keycap">{dodgeCap}</kbd> 收伞。</>}</p>
    <p className="q-live"><small>下一步</small><strong>{WIND_GLIDE_GOAL}</strong>先从试场西侧双灯回岛，再沿跑道走到风眼。</p>
    <button type="button" className="pf-primary" {...thumb(close)}>收起手记，返回试场</button>
  </article>;
}
