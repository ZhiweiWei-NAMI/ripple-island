import { useSyncExternalStore } from "react";
import type { LiveHud } from "./live-hud";
import { useThumbTap } from "./two-thumb-menu";
import type { Modality } from "./pointers";
import type { PresentationMachine } from "./models";
import { Icon } from "./icons";
import { keycap, padcap, shortcut } from "./bindings";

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
  const v = useSyncExternalStore(feed.subscribe, feed.vitals);
  return <>
    <Meter title="生命" value={v.hp} max={v.maxHp} kind="hp"/>
    <Meter title="体力" value={v.sp} max={v.maxSp} kind="sp" floor={v.floor}/>
  </>;
}
export function FieldProvisions({ feed, input, machine }: { feed: LiveHud; input: Modality; machine: PresentationMachine }) {
  const v = useSyncExternalStore(feed.subscribe, feed.provisions);
  const thumb = useThumbTap(input);
  const text = v.reason || "喝一口海盐柠檬茶";
  return <>
    <button className="pf-tea" data-avoid={input === "touch" ? "" : undefined} data-tea={v.tea}
      aria-keyshortcuts={input==="touch"?undefined:shortcut("tea")}
      aria-label={"海盐柠檬茶 " + v.tea + " / " + v.teaMax + "，" + text}
      aria-disabled={!!v.reason} title={text} {...thumb(() => {
        // The HUD may wait for a browser commit. Real field input still asks
        // the current simulation, never the last painted number.
        const h = machine.game.state.hero;
        if (machine.game.tea > 0 && h.hp > 0 && h.hp < h.maxHp) {
          machine.keys.press("tea", input === "touch" ? "touch" : "keys");
          machine.keys.release("tea");
        }
      })}>
      <Icon name="tea" />
      <span><small>柠檬茶</small><b className="pf-tea-count">{v.tea}/{v.teaMax}</b></span>
      {input!=="touch"&&<kbd>{input === "pad" ? padcap("tea") : keycap("tea")}</kbd>}
    </button>
    {v.money !== null && <span className="pf-money" data-avoid={input === "touch" ? "" : undefined} aria-label={"晶石 " + v.money}>
      <Icon name="crystal" /><b>{v.money}</b>
    </span>}
  </>;
}
