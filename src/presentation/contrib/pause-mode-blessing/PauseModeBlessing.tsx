import type { Journey } from '../../../game/campaign-types';
import { keycap, padcap } from '../../bindings';
import { tuneName, type PresentationMachine } from '../../models';
import type { Modality } from '../../pointers';
import { isPrimaryTouchEnvironment } from '../../use-device-input';
import './pause-mode-blessing.css';

export interface PauseModeBlessingProps {
  machine: PresentationMachine;
  journey: Journey;
  input?: Modality;
  onResume?: () => void;
}

export function PauseModeBlessing({
  machine,
  journey,
  input,
  onResume,
}: PauseModeBlessingProps) {
  const resolvedInput: Modality =
    input ??
    (machine.keys?.modality === 'touch' || isPrimaryTouchEnvironment()
      ? 'touch'
      : machine.keys?.modality ?? 'keys');
  const toneLabel = tuneName(journey.tone);
  const blessing = Math.max(0, Math.min(3, Math.round(journey.blessing)));
  const call = (op: 'tone' | 'assist' | 'volume', val?: number) => {
    machine.game.command?.(op, val);
  };

  return (
    <section className="ri-u10-panel" aria-label="暂停、双调与海风护佑">
      <header className="ri-u10-head">
        <div>
          <small className="ri-u10-eyebrow">旅途小憩 · 动作窗口已冻结</small>
          <h3 className="ri-u10-title">双调与海风护佑</h3>
        </div>
        <button
          type="button"
          className="ri-u10-resume"
          onClick={() => {
            machine.game.pause(false);
            onResume?.();
          }}
        >
          继续航行
          {resolvedInput !== 'touch' && (
            <>
              {' '}
              <kbd>{resolvedInput === 'pad' ? padcap('pause') : keycap('pause')}</kbd>
            </>
          )}
        </button>
      </header>

      <div className="ri-u10-grid">
        <div className="ri-u10-card">
          <span className="ri-u10-card-label">当前曲调</span>
          <strong className="ri-u10-tune">{toneLabel}</strong>
          <p className="ri-u10-desc">
            {journey.tone === 'wind'
              ? '疾风调：轻快顺风节拍，适合巡岛与连段追击。'
              : '沉潮调：稳健潮汐律动，适合观察来招与弹反。'}
          </p>
          <button
            type="button"
            className="ri-u10-action"
            onClick={() => call('tone')}
          >
            切换为{journey.tone === 'wind' ? '沉潮调' : '疾风调'}
          </button>
        </div>

        <div className="ri-u10-card">
          <span className="ri-u10-card-label">海风护佑（0–3 层纸符）</span>
          <div className="ri-u10-talismans" aria-label={`当前护佑 ${blessing} 层`}>
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={'ri-u10-charm' + (idx < blessing ? ' is-lit' : '')}
              >
                符 {idx + 1}
              </span>
            ))}
          </div>
          <p className="ri-u10-desc">
            {journey.assist
              ? `护佑已开启（当前 ${blessing} / 3 层减伤回气协助，不跳过任何谜题或首领）。`
              : '标准挑战模式。开启护佑可在苦战时获得最多 3 层海风缓冲。'}
          </p>
          <button
            type="button"
            className="ri-u10-action"
            aria-pressed={journey.assist}
            onClick={() => call('assist')}
          >
            {journey.assist ? '关闭海风护佑' : '开启海风护佑'}
          </button>
        </div>
      </div>

      <footer className="ri-u10-bar">
        <button
          type="button"
          onClick={() => machine.game.setQuality(machine.game.quality === 'high' ? 'low' : 'high')}
        >
          画质：{machine.game.quality === 'high' ? '高档折纸' : '轻量流畅'}
        </button>
        <button
          type="button"
          aria-pressed={machine.game.muted}
          onClick={() => {
            const next = !machine.game.muted;
            machine.game.setMuted(next);
            machine.audio.setMuted(next);
          }}
        >
          {machine.game.muted ? '已静音' : '声音开启'}
        </button>
        <label className="ri-u10-vol">
          音量
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round((journey.volume ?? 0.75) * 100)}
            onChange={(e) => call('volume', Number(e.currentTarget.value) / 100)}
          />
        </label>
      </footer>
    </section>
  );
}
