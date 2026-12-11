import { useRef, useState } from "react";
import { useStore } from "zustand";
import type { Journey, ItemSlot, CampaignCommand } from "../game/campaign-types";
import { exportDiary, parseDiary } from "../game/save";
import type { Diary } from "../game/simulation";
import { hud, type HUD } from "../game/ui-store";
import type { PresentationMachine } from "./models";
import { GearWorkshop } from "./GearWorkshop";
import type { PackEquipReceipt } from "./pack-success-model";
type Command = (op: CampaignCommand,id?: string|number,slot?: ItemSlot) => boolean;
export function Satchel({j,call,change,onTab}:{j:Journey;call:Command;change?:PackEquipReceipt|null;onTab?:()=>void}) {
  return <GearWorkshop j={j} call={call} change={change} onTab={onTab}/>;
}
type Pending = { data: Diary; name: string; request: number };
const diaryStatusOf = (state: HUD) => state.diaryStatus;
const statusLine: Record<HUD["diaryStatus"], string> = {
  unwritten: "当前没有确认可续玩的本机游记。",
  saving: "正在保存游记…",
  durable: "本机已有可续玩的游记。",
  "session-only": "当前进度尚未写入本机，只在本次保留。",
};
const retrySave = "可再次点「保存到本机」重试，或导出 JSON 留底。";
export function SaveJournal({
  m,
  feedback,
}: {
  m: PresentationMachine;
  feedback: (s: string) => void;
}) {
  const chooser = useRef<HTMLInputElement>(null),
    selection = useRef(0),
    repeatingCheck = useRef(false),
    [pending, setPending] = useState<Pending | null>(null),
    [paste, setPaste] = useState(false),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false);
  const status = useStore(hud, diaryStatusOf);
  const invalidatePreview = () => {
    const request = ++selection.current;
    setPending(null);
    return request;
  };
  const reject = (message: string, audible = true) => {
    if (audible) m.audio.playUiDeny(m.game.state);
    feedback(message);
  };
  const preview = (raw: string, name: string, request: number, audible = true) => {
    if (request !== selection.current) return;
    const d = parseDiary(raw);
    if (!d || (m.game.state.journey ? d.version !== 2 : d.version !== 1)) {
      setPending(null);
      reject("游记格式或数据不正确。当前进度没有改变。", audible);
      return;
    }
    setPending({ data: d, name, request });
    feedback("");
  };
  const receive = async (input: HTMLInputElement) => {
    const f = input.files?.[0];
    if (!f) return;
    input.value = "";
    if (busy) return;
    // A new selection supersedes the old preview even if it cannot be read.
    const request = invalidatePreview();
    if (f.size > 1024 * 1024) {
      reject("文件过大。当前进度没有改变。");
      return;
    }
    feedback("");
    try {
      const raw = await f.text();
      if (chooser.current === input) preview(raw, f.name, request);
    } catch {
      if (chooser.current === input && request === selection.current)
        feedback("无法读取文件。当前进度没有改变。");
    }
  };
  const apply = async () => {
    if (!pending || busy || pending.request !== selection.current) return;
    setBusy(true);
    try {
      await m.restore(pending.data);
      setPending(null);
      setCode("");
      feedback(hud.getState().diaryStatus === "session-only"
        ? "游记已读入，但本次进度未写入本机。" + retrySave
        : "已用所选游记恢复进度。");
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
        hud.getState().diaryStatus === "durable"
          ? "游记已保存在这个浏览器。"
          : hud.getState().diaryStatus === "saving"
            ? statusLine.saving
            : "本次未能保存到本机。" + retrySave,
      );
    } catch {
      feedback("本次未能保存到本机。" + retrySave);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="pf-save">
      <p data-diary-status={status}>
        {statusLine[status]}{" "}
        {status === "session-only" ? retrySave : "换浏览器或移动 HTML 前，先导出游记。"}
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
        <button disabled={busy} onClick={() => chooser.current?.click()}>导入 JSON</button>
        <button onClick={() => setPaste(!paste)}>游记码</button>
      </div>
      <input
        ref={chooser}
        aria-label="导入游记文件"
        type="file"
        hidden
        accept=".json,application/json"
        onChange={(e) => void receive(e.currentTarget)}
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
            disabled={busy || !code.trim()}
            onKeyDown={e => { if (e.key === "Enter") repeatingCheck.current = e.repeat; }}
            onKeyUp={() => { repeatingCheck.current = false; }}
            onBlur={() => { repeatingCheck.current = false; }}
            onClick={e => preview(code, "粘贴的游记码", invalidatePreview(), e.detail !== 0 || !repeatingCheck.current)}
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
              invalidatePreview();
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
