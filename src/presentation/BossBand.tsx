import { useMemo, useSyncExternalStore } from "react";
import { listenSimulationBatch } from "../game/scheduler";
import { bossBandStore, type BandGame } from "./boss-band-model";
import "./boss-band.css";

// A hard shell in three fitted, differently lit facets. Its empty mount is
// still readable by shape; a lost plate isn't just a color change.
function Shell({ slot, layers, flying }: { slot: number; layers: number; flying: number }) {
  const state = slot <= layers ? "whole" : flying & (1 << (slot - 1)) ? "breaking" : "empty";
  return <svg className="bb-shell" data-slot={slot} data-shell={state} viewBox="0 0 24 26" aria-hidden="true">
    <path className="bb-socket" d="M12 2 21.5 6l-.6 7c-.6 4.2-3.8 8-8.9 11-5.1-3-8.3-6.8-8.9-11l-.6-7Z"/>
    {state !== "empty" && <g className="bb-facets">
      <g className="bb-shard bb-left"><path d="M12 2 2.5 6l.6 7c.4 3.4 3 7 8.9 11l-3.1-11.2L12 9Z" fill="#41869a"/><path d="M4.7 7.3 10 4.8M5.4 10l1 3.5" fill="none" stroke="#c4eef0" strokeWidth="1.4" strokeLinecap="round"/></g>
      <g className="bb-shard bb-cap"><path d="m12 2 9.5 4-.4 4.8-6.4 2.3L12 9 8.9 12.8Z" fill="#8bc9cc"/><path d="m13.5 4.9 4.8 2" stroke="#e3f5e9" strokeWidth="1.3" strokeLinecap="round"/></g>
      <g className="bb-shard bb-right"><path d="m12 9 2.7 4.1 6.4-2.3-.2 2.2c-.6 4.2-3.8 8-8.9 11L8.9 12.8Z" fill="#276577"/><path d="m12.2 12.4.4 6 3.4-3.6" fill="none" stroke="#8cc3be" strokeWidth="1.2" strokeLinejoin="round"/></g>
    </g>}
  </svg>;
}

export function BossBand({ game, phase }: { game: BandGame; phase: string }) {
  const feed = useMemo(() => bossBandStore(game, listenSimulationBatch), [game]);
  const v = useSyncExternalStore(feed.subscribe, feed.read, feed.read);
  if (!v) return null;
  if(v.foxes) return <aside className="pf-foe bb-band bb-twins" data-avoid aria-label="枫叶双灵 · 独立生命">
    <i className="bb-sheet" aria-hidden="true"/>
    <div className="bb-body">{v.foxes.map(fox=><div className="bb-fox" key={fox.id} data-fox={fox.id} data-down={fox.hp<=0?"true":undefined}>
      <strong>{fox.name}</strong>
      <div className="bb-rule" role="progressbar" aria-label={fox.name+"生命"} aria-valuemin={0} aria-valuenow={fox.hp} aria-valuemax={fox.max}>
        <i className="bb-after" data-hp={fox.echo} style={{transform:`scaleX(${fox.echo/fox.max})`}}/>
        <i className="bb-ink" data-hp={fox.hp} style={{transform:`scaleX(${fox.hp/fox.max})`}}/>
      </div>
      {!fox.hp&&<small className="bb-fallen">已倒下</small>}
      <span className="bb-folio">{Math.ceil(fox.hp)}<small>/{fox.max}</small></span>
    </div>)}</div>
  </aside>;
  const phaseText = v.count > 1 ? "尚有 " + v.alive + " 位" : phase;
  return <aside className="pf-foe bb-band" data-avoid aria-label="守卫状态">
    <i className="bb-sheet" aria-hidden="true"/>
    <div className="bb-body">
      <div className="bb-caption">
        <strong>{v.name}</strong>{phaseText && <span className="bb-phase">{phaseText}</span>}
        <span className="bb-folio">{Math.ceil(v.hp)}<small>/{v.max}</small></span>
      </div>
      <div className="bb-rule" role="progressbar" aria-label={v.name + "生命"} aria-valuemin={0} aria-valuenow={v.hp} aria-valuemax={v.max}>
        <i className="bb-after" data-hp={v.echo} style={{transform:`scaleX(${v.echo/v.max})`}}/>
        <i className="bb-ink" data-hp={v.hp} style={{transform:`scaleX(${v.hp/v.max})`}}/>
      </div>
    </div>
    {v.layers !== null && <span className="bb-shells" role="img" aria-label={`硬壳护甲：${v.layers}/2 层`}>
      <Shell slot={1} layers={v.layers} flying={v.flying}/><Shell slot={2} layers={v.layers} flying={v.flying}/>
    </span>}
  </aside>;
}
