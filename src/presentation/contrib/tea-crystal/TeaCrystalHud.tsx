import { keycap, padcap, shortcut } from '../../bindings';
import type { InputPort, Modality } from '../../pointers';
import './tea-crystal.css';

export interface TeaCrystalHudProps {
  tea: number;
  teaMax?: number;
  awakened?: boolean;
  crystals: number;
  modality?: Modality;
  port?: Pick<InputPort, 'press' | 'release'>;
  onUnlockAudio?: () => void;
}

export function TeaCrystalHud({
  tea,
  teaMax = 2,
  awakened = false,
  crystals,
  modality = 'keys',
  port,
  onUnlockAudio,
}: TeaCrystalHudProps) {
  const capMax = Math.max(2, awakened ? 3 : teaMax);
  const charges = Math.max(0, Math.min(capMax, Math.round(tea)));
  const fillRatio = charges / capMax;
  const touch = modality === 'touch';
  const bindingLabel = modality === 'pad' ? padcap('tea') : keycap('tea');

  const triggerDrink = () => {
    if (charges <= 0 || !port) return;
    onUnlockAudio?.();
    port.press('tea', touch ? 'touch' : 'keys');
    port.release('tea');
  };

  return (
    <div className={'ri-u03-cluster' + (awakened ? ' is-awakened' : '')} data-avoid="hud-tea-crystal">
      <button
        type="button"
        className={'ri-u03-teapot' + (charges === 0 ? ' is-empty' : '')}
        disabled={charges <= 0}
        aria-label={`海盐柠檬茶：剩余 ${charges} / ${capMax} 盏`}
        aria-keyshortcuts={touch ? undefined : shortcut('tea')}
        title={touch ? `饮用海盐柠檬茶（${charges}/${capMax}）` : `${bindingLabel} · 饮用海盐柠檬茶（${charges}/${capMax}）`}
        onClick={triggerDrink}
      >
        <svg className="ri-u03-pot-svg" viewBox="0 0 44 40" width="36" height="33" aria-hidden="true">
          {charges > 0 && (
            <g className="ri-u03-steam" stroke="#FAF6EE" strokeWidth="1.8" fill="none" strokeLinecap="round">
              <path d="M17 10 C15 7 19 4 17 1" />
              <path d="M24 9 C22 6 26 3 24 0.8" />
            </g>
          )}
          {/* Origami teapot silhouette + dynamic amber-lemon liquid fill */}
          <polygon points="10,16 31,16 34,29 28,36 13,36 7,28" fill="#FAF6EE" />
          <polygon points="11,17 30,17 32,28 27,34 14,34 9,27" fill={awakened ? '#783B28' : '#5F4E42'} />
          {charges > 0 && (
            <polygon
              points={`11,${34 - Math.round(15 * fillRatio)} 30,${34 - Math.round(15 * fillRatio)} 31,28 27,34 14,34 10,28`}
              fill={awakened ? '#F2B84B' : '#E3A842'}
            />
          )}
          <polyline points="31,19 39,20 38,28 31,29" fill="none" stroke="#FAF6EE" strokeWidth="2.4" />
          <polygon points="8,22 2,17 4,15 10,19" fill="#FAF6EE" />
          <polygon points="14,15 27,15 24,12 17,12" fill={awakened ? '#E8B858' : '#C87A55'} stroke="#FAF6EE" strokeWidth="1.1" />
        </svg>
        <span className="ri-u03-meta">
          <span className="ri-u03-pips" aria-hidden="true">
            {Array.from({ length: capMax }, (_, idx) => (
              <i key={idx} className={idx < charges ? 'is-full' : ''} />
            ))}
          </span>
          <small>
            茶 <b>{charges}</b>/{capMax}
          </small>
        </span>
        {!touch && <kbd className="ri-u03-kbd">{bindingLabel}</kbd>}
      </button>

      <div className="ri-u03-crystal" role="status" aria-label={`涟漪晶 ${Math.max(0, Math.round(crystals))}`}>
        <svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true">
          <polygon points="14,2 24,10 21,25 7,25 4,10" fill="#FAF6EE" />
          <polygon points="14,4 22,11 19,23 9,23 6,11" fill="#52B2A8" />
          <polygon points="14,4 22,11 14,15 6,11" fill="#A6EBE0" />
        </svg>
        <span className="ri-u03-crystal-count">{Math.max(0, Math.round(crystals))}</span>
      </div>
    </div>
  );
}
