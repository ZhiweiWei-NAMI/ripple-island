import { useSyncExternalStore } from "react";
import type { LiveHud } from "./live-hud";
import { useThumbTap } from "./two-thumb-menu";
import type { Modality } from "./pointers";
import type { PresentationMachine } from "./models";
import { Icon } from "./icons";
import { keycap, padcap, shortcut } from "./bindings";
import "./vital-tea.css";

function Meter({ title, value, max, kind, floor = 0 }: {
  title: string; value: number; max: number; kind: string; floor?: number;
}) {
  return (
    <div className={"pf-meter-row pf-" + kind} data-stamina-floor={floor || undefined}>
      <span>{title}</span>
      <i role="meter" aria-label={title} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}
        aria-valuetext={value + " / " + max + (floor ? "，低于闪避所需的 " + floor + " 点" : "")}>
        <s style={{ width: (100 * value) / max + "%" }} />
      </i>
      <b>{value}</b>
    </div>
  );
}
export function FieldMeters({ feed }: { feed: LiveHud }) {
  const v = useSyncExternalStore(feed.subscribe, feed.vitals, feed.vitals);
  return <>
    <Meter title="生命" value={v.hp} max={v.maxHp} kind="hp"/>
    <Meter title="体力" value={v.sp} max={v.maxSp} kind="sp" floor={v.floor}/>
  </>;
}
/** Each stamped cup is one real sip. The number and accessible name carry the
 * same value; the folded-paper silhouette never acts as a second control. */
function TeaCup({ full }: { full:boolean }) {
  return <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" data-tea-cup={full?"full":"empty"}>
    <path className="pf-cup-handle" d="M14.7 7.1h1.5a2 2 0 0 1 0 4h-2.1"/>
    <path className="pf-cup-shell" d="M2.4 5.6h12.2l-.7 6.8a4 4 0 0 1-4 3.6H7.1a4 4 0 0 1-4-3.6Z"/>
    {full && <>
      <path className="pf-cup-fold" d="m10.2 7.3-1.6 7.8h1.2a3.4 3.4 0 0 0 3.4-3l.45-4.8Z"/>
      <path className="pf-cup-rim" d="M3.6 7.35h9.8M5 17.7h8.3"/>
    </>}
  </svg>;
}

export function FieldTea({ feed, input, machine }: { feed: LiveHud; input: Modality; machine: PresentationMachine }) {
  const v = useSyncExternalStore(feed.subscribe, feed.provisions, feed.provisions);
  const thumb = useThumbTap(input);
  const dry = v.tea === 0 && machine.game.state.hero.hp > 0;
  const text = v.reason || "喝一口海盐柠檬茶";
  const teaCap = input === "pad" ? padcap("tea") : keycap("tea");
  return <button type="button" className="pf-tea" data-avoid={input === "touch" ? "" : undefined} data-tea={v.tea}
    aria-keyshortcuts={input==="touch"?undefined:shortcut("tea")}
    aria-label={"海盐柠檬茶 " + v.tea + " / " + v.teaMax + "，" + text}
    aria-disabled={!!v.reason && !dry} title={input === "touch" ? text : teaCap + " · " + text} {...thumb(() => {
      // The HUD may wait for a browser commit. Real field input still asks
      // the current simulation, never the last painted number.
      const h = machine.game.state.hero;
      if (h.hp > 0 && (machine.game.tea === 0 || h.hp < h.maxHp)) {
        machine.keys.press("tea", input === "touch" ? "touch" : "keys");
        machine.keys.release("tea");
      }
    })}>
    <span className="pf-tea-readout" aria-hidden="true">
      <small>暖茶</small><b className="pf-tea-count">{v.tea}/{v.teaMax}</b>
      {input!=="touch"&&<kbd className="keycap">{teaCap}</kbd>}
    </span>
    <span className="pf-tea-cups" aria-hidden="true">
      {Array.from({length:v.teaMax},(_,i)=><TeaCup key={i} full={i<v.tea}/>)}
    </span>
  </button>;
}

export function FieldCoins({ feed, input }: { feed:LiveHud; input:Modality }) {
  const money = useSyncExternalStore(feed.subscribe, () => feed.provisions().money, () => feed.provisions().money);
  return money !== null && <span className="pf-money" data-avoid={input === "touch" ? "" : undefined} aria-label={"晶石 " + money}>
    <Icon name="crystal" /><b>{money}</b>
  </span>;
}
