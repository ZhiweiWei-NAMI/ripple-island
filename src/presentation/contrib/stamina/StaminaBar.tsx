import './stamina.css';

export interface StaminaBarProps {
  stamina: number;
  maxStamina?: number;
  gliding?: boolean;
  inUpdraft?: boolean;
  compact?: boolean;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

export function StaminaBar({
  stamina,
  maxStamina = 100,
  gliding = false,
  inUpdraft = false,
  compact = false,
}: StaminaBarProps) {
  const safeMax = Math.max(1, Math.round(maxStamina));
  const safeSp = clamp(Math.round(stamina), 0, safeMax);
  const pct = (safeSp / safeMax) * 100;
  const winded = safeSp < 20;

  return (
    <div
      className={
        'ri-u02-sp' +
        (winded ? ' is-winded' : '') +
        (gliding ? ' is-gliding' : '') +
        (compact ? ' is-compact' : '')
      }
      data-avoid="hud-stamina"
    >
      <div className="ri-u02-wing" aria-hidden="true">
        <svg viewBox="0 0 28 28" width="21" height="21">
          <polygon points="3,19 11,7 25,6 19,17 23,21 9,22" fill="#FAF6EE" />
          <polygon points="5,18 12,8 23,7 17,16 20,19 10,20" fill={winded ? '#D99B4E' : '#559E95'} />
        </svg>
      </div>
      <div className="ri-u02-body">
        <div className="ri-u02-head">
          <span className="ri-u02-title">{gliding ? '乘风体力' : '体力'}</span>
          {inUpdraft && <span className="ri-u02-tag">上升气流回力</span>}
          {winded && !inUpdraft && <span className="ri-u02-tag is-warn">回气中</span>}
          <b className="ri-u02-num">{safeSp}</b>
        </div>
        <div
          className="ri-u02-track"
          role="meter"
          aria-label="体力"
          aria-valuemin={0}
          aria-valuemax={safeMax}
          aria-valuenow={safeSp}
          aria-valuetext={`${safeSp} / ${safeMax}`}
        >
          <span className="ri-u02-fill" style={{ width: `${pct}%` }} />
          <i className="ri-u02-cost" style={{ left: '22%' }} title="闪避阈值" aria-hidden="true" />
          <i className="ri-u02-cost" style={{ left: '50%' }} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
