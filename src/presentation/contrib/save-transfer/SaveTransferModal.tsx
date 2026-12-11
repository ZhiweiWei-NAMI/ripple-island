import { useRef, useState } from 'react';
import { NAMES } from '../../../game/campaign-types';
import { exportDiary, parseDiary, type StorageMode } from '../../../game/save';
import type { Diary } from '../../../game/simulation';
import { hud } from '../../../game/ui-store';
import type { PresentationMachine } from '../../models';
import './save-transfer.css';

export interface SaveTransferModalProps {
  machine: PresentationMachine;
  storageMode?: StorageMode;
  onFeedback?: (msg: string) => void;
}

interface PendingRestore {
  diary: Diary;
  sourceName: string;
}

export function SaveTransferModal({
  machine,
  storageMode,
  onFeedback,
}: SaveTransferModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingRestore | null>(null);
  const [showCodeBox, setShowCodeBox] = useState(false);
  const [rawCode, setRawCode] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const activeStorage: StorageMode = storageMode ?? hud.getState().storage;
  const notify = (msg: string) => {
    setStatusMsg(msg);
    onFeedback?.(msg);
  };

  const stageCandidate = (text: string, sourceName: string) => {
    const parsed = parseDiary(text);
    const expectsCampaign = !!machine.game.state.journey;
    if (!parsed || (expectsCampaign ? parsed.version !== 2 : parsed.version !== 1)) {
      setPending(null);
      notify('游记格式或版本校验未通过，当前进度未受影响。');
      return;
    }
    setPending({ diary: parsed, sourceName });
    notify('已通过校验，请确认是否替换当前进度。');
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) {
        notify('文件超过 1 MB 上限，当前进度未改变。');
        return;
      }
      stageCandidate(await file.text(), file.name);
    } catch {
      notify('读取游记文件失败，当前进度未改变。');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLocalStore = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await machine.store();
      const modeAfter = storageMode ?? hud.getState().storage;
      notify(
        modeAfter === 'IndexedDB'
          ? '已写入本机浏览器 IndexedDB 存档。'
          : '当前环境仅支持本次会话暂存，未做持久写入；请导出 JSON 游记留底。',
      );
    } catch {
      notify('本机写入未完成，请导出 JSON 游记留底。');
    } finally {
      setBusy(false);
    }
  };

  const confirmRestore = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await machine.restore(pending.diary);
      setPending(null);
      setRawCode('');
      notify('已按所选游记恢复旅途进度。');
    } catch {
      notify('恢复未成功，当前进度保持不变。');
    } finally {
      setBusy(false);
    }
  };

  const pendingIsland =
    pending?.diary.version === 2 && pending.diary.journey
      ? NAMES[pending.diary.journey.island]
      : '试场记录';
  const pendingKeys =
    pending?.diary.version === 2 && pending.diary.journey
      ? pending.diary.journey.keys.length
      : 0;

  return (
    <section className="ri-u12-modal" aria-label="航海游记存档导入与导出">
      <header className="ri-u12-header">
        <div>
          <h3 className="ri-u12-title">航海游记备份与恢复</h3>
          <p className="ri-u12-storage">
            存储状态：
            <strong className={activeStorage === 'IndexedDB' ? 'is-ok' : 'is-ephemeral'}>
              {activeStorage === 'IndexedDB' ? 'IndexedDB（本机可续玩）' : '仅本次（关闭或移动 HTML 不持久保留）'}
            </strong>
          </p>
        </div>
      </header>

      <p className="ri-u12-note">
        {activeStorage === 'IndexedDB'
          ? '更换设备、清理浏览器或移动单文件 HTML 前，建议导出 JSON 游记备份。'
          : '当前浏览器未开放本地持久存储，本页绝不谎称已永久保存；请使用「导出 JSON」或复制游记码保存。'}
      </p>

      <div className="ri-u12-actions">
        <button type="button" disabled={busy} onClick={() => void handleLocalStore()}>
          {activeStorage === 'IndexedDB' ? '保存到本机' : '尝试写入本机'}
        </button>
        <button
          type="button"
          onClick={() => {
            exportDiary(machine.game.diary());
            notify('已导出 JSON 游记文件。');
          }}
        >
          导出 JSON
        </button>
        <button type="button" onClick={() => fileInputRef.current?.click()}>
          导入 JSON 文件
        </button>
        <button
          type="button"
          aria-expanded={showCodeBox}
          onClick={() => setShowCodeBox((v) => !v)}
        >
          游记码粘贴
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        hidden
        aria-label="选择游记 JSON 文件"
        accept=".json,application/json"
        onChange={(e) => void handleFile(e.currentTarget.files?.[0])}
      />

      {showCodeBox && (
        <div className="ri-u12-codebox">
          <label htmlFor="ri-u12-textarea">游记 JSON 文本</label>
          <textarea
            id="ri-u12-textarea"
            rows={3}
            value={rawCode}
            onChange={(e) => setRawCode(e.currentTarget.value)}
            placeholder="在此粘贴导出的 JSON 游记文本"
          />
          <div className="ri-u12-code-btns">
            <button
              type="button"
              onClick={() => {
                setRawCode(JSON.stringify(machine.game.diary()));
                notify('已生成当前游记码，可复制备份。');
              }}
            >
              生成当前游记码
            </button>
            <button
              type="button"
              disabled={!rawCode.trim()}
              onClick={() => stageCandidate(rawCode, '粘贴的游记码')}
            >
              校验游记码
            </button>
          </div>
        </div>
      )}

      {pending && (
        <div className="ri-u12-confirm" role="alertdialog" aria-label="确认替换当前进度">
          <strong>确认用「{pending.sourceName}」替换当前进度？</strong>
          <p>
            待读入记录：{pendingIsland} · 钥印 {pendingKeys}/5。点击「确认读入」前不会覆盖现有进度。
          </p>
          <div className="ri-u12-confirm-btns">
            <button type="button" className="is-primary" disabled={busy} onClick={() => void confirmRestore()}>
              确认读入
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPending(null);
                notify('已取消导入，保留当前进度。');
              }}
            >
              保留当前进度
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <p className="ri-u12-status" role="status" aria-live="polite">
          {statusMsg}
        </p>
      )}
    </section>
  );
}
