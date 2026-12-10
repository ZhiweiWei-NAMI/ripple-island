import { useEffect, useState } from 'react';
import './boss-hp.css';

export interface BossHpBarProps {
  name: string;
  hp: number;
  maxHp: number;
  phaseCue?: string;
  staggered?: boolean;
}

export function BossHpBar({
  name,
  hp,
  maxHp,
  phaseCue = '',
  staggered = false,
}: BossHpBarProps) {
  const safeMax = Math.max(0, Math.round(maxHp));
  const safeHp = Math.max(0, Math.min(safeMax, Math.round(hp)));
  const pct = safeMax > 0 ? (safeHp / safeMax) * 100 : 0;
  const [trailPct, setTrailPct] = useState(pct);

  useEffect(() => {
    if (pct >= trailPct) {
      setTrailPct(pct);
      return;
    }
    const timer = window.setTimeout(() => setTrailPct(pct), 280);
    return () => window.clearTimeout(timer);
  }, [pct, trailPct]);

  if (safeMax <= 0 || safeHp <= 0) return null;

  const isVulnerable = staggered || phaseCue.includes('失衡') || phaseCue.includes('空当');
  const isWindup = !isVulnerable && phaseCue.length > 0;

  return (
    <section
      className={
        'ri-u08-boss' +
        (isVulnerable ? ' is-vulnerable' : '') +
        (isWindup ? ' is-windup' : '')
      }
      aria-label={`首领生命：${name}`}
      data-avoid="hud-boss-hp"
    >
      <header className="ri-u08-header">
        <span className="ri-u08-title">
          <i className="ri-u08-seal" aria-hidden="true" />
          <b>{name}</b>
        </span>
        <span className="ri-u08-right">
          {phaseCue && <em className="ri-u08-cue">{phaseCue}</em>}
          <span className="ri-u08-num">
            {safeHp} / {safeMax}
          </span>
        </span>
      </header>
      <div
        className="ri-u08-track"
        role="meter"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={safeHp}
      >
        <span className="ri-u08-trail" style={{ width: `${Math.max(pct, trailPct)}%` }} />
        <span className="ri-u08-fill" style={{ width: `${pct}%` }} />
        <i className="ri-u08-notch" style={{ left: '33.3%' }} aria-hidden="true" />
        <i className="ri-u08-notch" style={{ left: '66.6%' }} aria-hidden="true" />
      </div>
    </section>
  );
}
