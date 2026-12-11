import { useMemo, useSyncExternalStore } from "react";
import { listenSimulationBatch } from "../game/scheduler";
import { bossBandStore, shellSlotState, type BandGame } from "./boss-band-model";
import "./boss-band.css";

// A sea-blue hard shell emblem in three fitted, differently lit facets.
// Its empty mount stays readable by shape; a shattered plate flies apart cleanly.
function Shell({ slot, layers, flying }: { slot: number; layers: number; flying: number }) {
  const state = shellSlotState(slot, layers, flying);
  return (
    <svg className="bb-shell" data-slot={slot} data-shell={state} viewBox="0 0 24 26" aria-hidden="true">
      <path
        className="bb-socket"
        d="M12 2 21.5 6l-.6 7c-.6 4.2-3.8 8-8.9 11-5.1-3-8.3-6.8-8.9-11l-.6-7Z"
      />
      {state !== "empty" && (
        <g className="bb-facets">
          <g className="bb-shard bb-left">
            <path
              d="M12 2 2.5 6l.6 7c.4 3.4 3 7 8.9 11l-3.1-11.2L12 9Z"
              fill="#3b859c"
              stroke="#204654"
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
            <path
              d="M4.7 7.3 10 4.8M5.4 10l1 3.5"
              fill="none"
              stroke="#ccf2f4"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>
          <g className="bb-shard bb-cap">
            <path
              d="m12 2 9.5 4-.4 4.8-6.4 2.3L12 9 8.9 12.8Z"
              fill="#7ec8d1"
              stroke="#204654"
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
            <path d="m13.5 4.9 4.8 2" stroke="#e8faf7" strokeWidth="1.35" strokeLinecap="round" />
          </g>
          <g className="bb-shard bb-right">
            <path
              d="m12 9 2.7 4.1 6.4-2.3-.2 2.2c-.6 4.2-3.8 8-8.9 11L8.9 12.8Z"
              fill="#266175"
              stroke="#1b3d4a"
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
            <path
              d="m12.2 12.4.4 6 3.4-3.6"
              fill="none"
              stroke="#92cfd0"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
          </g>
        </g>
      )}
      {state === "breaking" && (
        <path
          className="bb-spark"
          d="M12 5.5 13.6 10l4.6-1-3.2 3.3 2.5 4-4.7-1.6-2.8 4 .3-4.6-4.5-1.5 4.2-2.2Z"
        />
      )}
    </svg>
  );
}

const ratio = (value: number, max: number) => (max > 0 ? Math.min(1, Math.max(0, value / max)) : 0);

export function BossBand({ game, phase }: { game: BandGame; phase: string }) {
  const feed = useMemo(() => bossBandStore(game, listenSimulationBatch), [game]);
  const v = useSyncExternalStore(feed.subscribe, feed.read, feed.read);
  if (!v) return null;
  if (v.foxes) {
    return (
      <aside className="pf-foe bb-band bb-twins" data-avoid aria-label="枫叶双灵 · 独立生命">
        <i className="bb-sheet" aria-hidden="true" />
        <div className="bb-body">
          {v.foxes.map((fox) => (
            <div className="bb-fox" key={fox.id} data-fox={fox.id} data-down={fox.hp <= 0 ? "true" : undefined}>
              <strong>{fox.name}</strong>
              <div
                className="bb-rule"
                role="progressbar"
                aria-label={fox.name + "生命"}
                aria-valuemin={0}
                aria-valuenow={fox.hp}
                aria-valuemax={fox.max}
              >
                <i className="bb-after" data-hp={fox.echo} style={{ transform: `scaleX(${ratio(fox.echo, fox.max)})` }} />
                <i className="bb-ink" data-hp={fox.hp} style={{ transform: `scaleX(${ratio(fox.hp, fox.max)})` }} />
              </div>
              {!fox.hp && <small className="bb-fallen">已倒下</small>}
              <span className="bb-folio">
                {Math.ceil(fox.hp)}
                <small>/{fox.max}</small>
              </span>
            </div>
          ))}
        </div>
      </aside>
    );
  }
  const phaseText = v.count > 1 ? "尚有 " + v.alive + " 位" : phase;
  const slots = v.layers !== null && v.maxLayers > 0 ? Array.from({ length: v.maxLayers }, (_, i) => i + 1) : null;
  return (
    <aside
      className="pf-foe bb-band"
      data-avoid
      data-armor={v.layers !== null ? v.layers : undefined}
      aria-label="守卫状态"
    >
      <i className="bb-sheet" aria-hidden="true" />
      <div className="bb-body">
        <div className="bb-caption">
          <i className="bb-seal" aria-hidden="true" />
          <strong>{v.name}</strong>
          {phaseText && <span className="bb-phase">{phaseText}</span>}
          <span className="bb-folio">
            {Math.ceil(v.hp)}
            <small>/{v.max}</small>
          </span>
        </div>
        <div
          className="bb-rule"
          role="progressbar"
          aria-label={v.name + "生命"}
          aria-valuemin={0}
          aria-valuenow={v.hp}
          aria-valuemax={v.max}
        >
          <i className="bb-after" data-hp={v.echo} style={{ transform: `scaleX(${ratio(v.echo, v.max)})` }} />
          <i className="bb-ink" data-hp={v.hp} style={{ transform: `scaleX(${ratio(v.hp, v.max)})` }} />
        </div>
      </div>
      {slots && v.layers !== null && (
        <span className="bb-shells" role="img" aria-label={`硬壳护甲：${v.layers}/${v.maxLayers} 层`}>
          {slots.map((slot) => (
            <Shell key={slot} slot={slot} layers={v.layers!} flying={v.flying} />
          ))}
        </span>
      )}
    </aside>
  );
}
