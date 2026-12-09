import { useRef, useState } from "react";
import {
  ITEMS,
  CHARM_EFFECTS,
  OUTER,
  NAMES,
  RESOURCES,
  SKILLS,
  SKILL_NAMES,
  TRADES,
  type Journey,
  type ItemSlot,
  type CampaignCommand,
} from "../game/campaign-types";
import { recipe } from "../game/progression";
import { exportDiary, parseDiary } from "../game/save";
import type { Diary } from "../game/simulation";
import { hud } from "../game/ui-store";
import { EquipmentIcon } from "./equipment";
import type { PresentationMachine } from "./models";
type Command = (
  op: CampaignCommand,
  id?: string | number,
  slot?: ItemSlot,
) => boolean;
const slotName: Record<ItemSlot, string> = {
  weapon: "武器",
  armor: "护具",
  charm: "饰品",
  hat: "纸帽",
};
export function Satchel({ j, call }: { j: Journey; call: Command }) {
  const [chosen, setChosen] = useState<ItemSlot>("weapon");
  const worn = j.equipment[chosen];
  return (
    <div className="pf-satchel">
      <div className="pf-tabs" aria-label="行囊类别">
        {(["weapon", "armor", "charm", "hat"] as const).map((t) => (
          <button
            key={t}
            aria-pressed={t === chosen}
            onClick={() => setChosen(t)}
          >
            {slotName[t]}
          </button>
        ))}
      </div>
      <div className="pf-equipped">
        {worn >= 0 ? (
          <>
            <EquipmentIcon slot={chosen} index={worn} />
            <span>
              <small>当前{slotName[chosen]}</small>
              <b>{ITEMS[chosen][worn]}</b>
              {chosen === "charm" && (
                <small className="pf-charm-effect">{CHARM_EFFECTS[worn]}</small>
              )}
            </span>
          </>
        ) : (
          <span>尚未戴纸帽</span>
        )}
      </div>
      <div className="pf-item-picks" aria-label={slotName[chosen]}>
        {ITEMS[chosen].map((n, i) => {
          const has = j.owned[chosen].includes(i),
            on = j.equipment[chosen] === i;
          return (
            <button
              key={n}
              className="pf-item"
              title={chosen === "charm" ? CHARM_EFFECTS[i] : n}
              data-item={chosen + "-" + i}
              aria-pressed={on}
              disabled={!has || on}
              onClick={() =>
                call(chosen === "hat" ? "hat" : "equip", i, chosen)
              }
            >
              <EquipmentIcon slot={chosen} index={i} />
              <span>{n}</span>
              <small>{on ? "已佩戴" : has ? "换上" : "未获得"}</small>
            </button>
          );
        })}
      </div>
      {chosen === "hat" && j.equipment.hat >= 0 && (
        <button
          className="pf-small-link"
          onClick={() => call("hat", -1, "hat")}
        >
          摘下纸帽
        </button>
      )}
      <details>
        <summary>制作与材料</summary>
        <div className="pf-craft">
          {ITEMS[chosen].map((n, i) => {
            const r = recipe(chosen, i);
            if (!r || j.owned[chosen].includes(i)) return null;
            const ready =
              j.materials[r.island] >= r.material && j.crystals >= r.crystals;
            return (
              <button
                key={n}
                disabled={!ready}
                title={ready ? "材料已齐" : "材料不足"}
                onClick={() => call("craft", i, chosen)}
              >
                <b>制作 {n}</b>
                <small>
                  {RESOURCES[OUTER.indexOf(r.island)]} {j.materials[r.island]}/
                  {r.material} · 涟漪晶 {j.crystals}/{r.crystals}
                </small>
              </button>
            );
          })}
        </div>
      </details>
      {chosen === "charm" && (
        <details>
          <summary>暖茶觉醒</summary>
          <p>
            持有「{ITEMS.charm[3]}」，再消耗赤枫琥珀 ×3、涟漪晶
            ×2，茶壶容量就能从 2 提升至 3。
          </p>
          <button
            disabled={
              j.awakened ||
              !j.owned.charm.includes(3) ||
              j.materials["red-maple"] < 3 ||
              j.crystals < 2
            }
            onClick={() => call("awaken")}
          >
            {j.awakened ? "茶壶已觉醒" : "觉醒茶壶"}
          </button>
        </details>
      )}
      <details>
        <summary>材料与岛上见闻</summary>
        <p className="pf-facts">
          {OUTER.map((id, i) => (
            <span key={id}>
              {RESOURCES[i]} × {j.materials[id]}
            </span>
          ))}
        </p>
        <p>
          钥印：
          {j.keys.length ? j.keys.map((k) => NAMES[k]).join("、") : "尚未取得"}
          。技能：
          {j.skills.length
            ? j.skills.map((k) => SKILL_NAMES[SKILLS.indexOf(k)]).join("、")
            : "尚未解锁"}
          。
        </p>
        {j.tradeStep > 0 && (
          <p>交换物：{TRADES[Math.min(TRADES.length - 1, j.tradeStep - 1)]}</p>
        )}
      </details>
    </div>
  );
}
type Pending = { data: Diary; name: string };
export function SaveJournal({
  m,
  feedback,
}: {
  m: PresentationMachine;
  feedback: (s: string) => void;
}) {
  const chooser = useRef<HTMLInputElement>(null),
    [pending, setPending] = useState<Pending | null>(null),
    [paste, setPaste] = useState(false),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false);
  const storage = hud.getState().storage;
  const preview = (raw: string, name: string) => {
    const d = parseDiary(raw);
    if (!d || (m.game.state.journey ? d.version !== 2 : d.version !== 1)) {
      setPending(null);
      feedback("游记格式或数据不正确。当前进度没有改变。");
      return;
    }
    setPending({ data: d, name });
    feedback("");
  };
  const receive = async (f?: File) => {
    if (!f) return;
    try {
      if (f.size > 1024 * 1024) {
        feedback("文件过大。当前进度没有改变。");
        return;
      }
      preview(await f.text(), f.name);
    } catch {
      feedback("无法读取文件。当前进度没有改变。");
    } finally {
      if (chooser.current) chooser.current.value = "";
    }
  };
  const apply = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await m.restore(pending.data);
      setPending(null);
      setCode("");
      feedback("已用所选游记恢复进度。");
    } catch {
      feedback("这份游记未能恢复，请保留原文件。");
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await m.store();
      feedback(
        hud.getState().storage === "IndexedDB"
          ? "游记已保存在这个浏览器。"
          : "浏览器未开放本地存储，请导出 JSON。",
      );
    } catch {
      feedback("未能保存；请导出 JSON 留底。");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="pf-save">
      <p>
        {storage === "IndexedDB" ? "本机可续玩。" : "这里只暂存本次进度。"}{" "}
        换浏览器或移动 HTML 前，先导出游记。
      </p>
      <div className="pf-command-grid">
        <button disabled={busy} onClick={() => void save()}>
          保存到本机
        </button>
        <button
          onClick={() => {
            exportDiary(m.game.diary());
            feedback("已生成 JSON 游记。");
          }}
        >
          导出 JSON
        </button>
        <button onClick={() => chooser.current?.click()}>导入 JSON</button>
        <button onClick={() => setPaste(!paste)}>游记码</button>
      </div>
      <input
        ref={chooser}
        aria-label="导入游记文件"
        type="file"
        hidden
        accept=".json,application/json"
        onChange={(e) => void receive(e.target.files?.[0])}
      />
      {paste && (
        <div className="pf-codes">
          <label>
            游记码
            <textarea
              rows={3}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="可在此粘贴 JSON"
            />
          </label>
          <button
            onClick={() => {
              setCode(JSON.stringify(m.game.diary()));
              feedback("游记码已列出，可复制到安全的地方。");
            }}
          >
            列出当前游记码
          </button>{" "}
          <button
            disabled={!code.trim()}
            onClick={() => preview(code, "粘贴的游记码")}
          >
            核对游记码
          </button>
        </div>
      )}
      {pending && (
        <div className="pf-confirm" role="group" aria-label="确认替换进度">
          <strong>用「{pending.name}」替换当前进度？</strong>
          <p>确认前不会改动进度。需要保留现在这份时，请先导出。</p>
          <button disabled={busy} onClick={() => void apply()}>
            确认读入
          </button>{" "}
          <button
            disabled={busy}
            onClick={() => {
              setPending(null);
              feedback("保留了当前进度。");
            }}
          >
            保留当前进度
          </button>
        </div>
      )}
    </div>
  );
}
