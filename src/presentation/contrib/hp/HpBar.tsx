import { useEffect, useState } from 'react';
import './hp.css';

export interface HpBarProps {
  hp: number;
  maxHp?: number;
  hitFlash?: number;
  blessingLayers?: number;
  compact?: boolean;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

export function HpBar({
  hp,
  maxHp = 100,
  hitFlash = 0,
  blessingLayers = 0,
  compact = false,
}: HpBarProps) {
  const safeMax = Math.max(1, Math.round(maxHp));
  const safeHp = clamp(Math.round(hp), 0, safeMax);
  const pct = (safeHp / safeMax) * 100;
  const [chipPct, setChipPct] = useState(pct);

  useEffect(() => {
    if (pct >= chipPct) {
      setChipPct(pct);
      return;
    }
    const timer = window.setTimeout(() => setChipPct(pct), 240);
    return () => window.clearTimeout(timer);
  }, [pct, chipPct]);

  const lowVital = pct > 0 && pct <= 28;
  const ticks = [25, 50, 75];

  return (
    <div
      className={
        'ri-u01-hp' +
        (lowVital ? ' is-low' : '') +
        (hitFlash > 0.05 ? ' is-hit' : '') +
        (compact ? ' is-compact' : '')
      }
      data-avoid="hud-hp"
    >
      <div className="ri-u01-crest" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="24" height="24">
          <polygon points="16,28 4,16 7,7 14,8 16,12 18,8 25,7 28,16" fill="#FAF6EE" />
          <polygon points="16,26 6,16 8,9 14,10 16,14 18,10 24,9 26,16" fill="#C95B48" />
          <polygon points="16,26 16,14 24,9 26,16" fill="#AD4332" />
        </svg>
      </div>
      <div className="ri-u01-main">
        <div className="ri-u01-head">
          <span className="ri-u01-title">生命</span>
          {blessingLayers > 0 && (
            <span className="ri-u01-blessing" title={`海风护佑 ${blessingLayers} 层`}>
              护佑 ×{Math.min(3, blessingLayers)}
            </span>
          )}
          <b className="ri-u01-num">
            {safeHp}
            <small>/{safeMax}</small>
          </b>
        </div>
        <div
          className="ri-u01-track"
          role="meter"
          aria-label="生命"
          aria-valuemin={0}
          aria-valuemax={safeMax}
          aria-valuenow={safeHp}
          aria-valuetext={`${safeHp} / ${safeMax}`}
        >
          <span className="ri-u01-chip" style={{ width: `${Math.max(pct, chipPct)}%` }} />
          <span className="ri-u01-fill" style={{ width: `${pct}%` }} />
          {ticks.map((mk) => (
            <i key={mk} className="ri-u01-fold" style={{ left: `${mk}%` }} aria-hidden="true" />
          ))}
        </div>
      </div>
    </div>
  );
}
