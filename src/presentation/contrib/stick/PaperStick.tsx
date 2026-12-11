import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { PointerSlots } from '../../pointers';
import { isStickStartAllowed } from '../../thumb';
import './stick.css';

export interface PaperStickProps {
  slots: PointerSlots;
  travelMode?: 'foot' | 'boat' | 'glide';
  onUnlockAudio?: () => void;
}

export function PaperStick({
  slots,
  travelMode = 'foot',
  onUnlockAudio,
}: PaperStickProps) {
  const thumbRef = useRef<HTMLSpanElement>(null);
  const [engaged, setEngaged] = useState(false);
  const [sprinting, setSprinting] = useState(false);

  const resetVisual = () => {
    setEngaged(false);
    setSprinting(false);
    if (thumbRef.current) thumbRef.current.style.transform = '';
  };

  const updatePointer = (e: PointerEvent<HTMLDivElement>) => {
    if (!slots.wasStick(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const limitPx = Math.max(1, rect.width * 0.33);
    const rawX = (e.clientX - rect.left - rect.width * 0.5) / limitPx;
    const rawZ = (e.clientY - rect.top - rect.height * 0.5) / limitPx;
    const mag = Math.hypot(rawX, rawZ);
    const norm = Math.max(1, mag);
    const nx = rawX / norm;
    const nz = rawZ / norm;
    slots.moveStick(e.pointerId, nx, nz);
    setSprinting(Math.hypot(nx, nz) >= 0.86);
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate(${(nx * limitPx).toFixed(1)}px, ${(nz * limitPx).toFixed(1)}px)`;
    }
  };

  const releasePointer = (e: PointerEvent<HTMLDivElement>) => {
    if (!slots.wasStick(e.pointerId)) return;
    slots.end(e.pointerId);
    resetVisual();
  };

  const cancelPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (!slots.wasStick(e.pointerId)) return;
    slots.cancel(e.pointerId);
    resetVisual();
  };

  useEffect(() => {
    const clearAll = () => {
      slots.clear();
      resetVisual();
    };
    window.addEventListener('resize', clearAll);
    window.addEventListener('blur', clearAll);
    return () => {
      window.removeEventListener('resize', clearAll);
      window.removeEventListener('blur', clearAll);
      clearAll();
    };
  }, [slots]);

  const caption =
    travelMode === 'boat'
      ? '掌舵 · 推满快航'
      : travelMode === 'glide'
        ? '调整滑翔航向'
        : '移动 · 推满快跑';

  return (
    <div
      data-joy=""
      data-avoid="hud-stick"
      className={
        'ri-u04-stick' +
        (engaged ? ' is-active' : '') +
        (sprinting ? ' is-sprint' : '')
      }
      role="group"
      aria-label={travelMode === 'foot' ? '移动摇杆，推满快跑' : '方向摇杆'}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const stageRect = e.currentTarget.closest('.pf-stage')?.getBoundingClientRect() ?? null;
        if (!isStickStartAllowed(e.clientX, e.clientY, rect, stageRect)) return;
        if (!slots.startStick(e.pointerId)) return;
        e.preventDefault();
        onUnlockAudio?.();
        setEngaged(true);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
        updatePointer(e);
      }}
      onPointerMove={updatePointer}
      onPointerUp={releasePointer}
      onPointerCancel={cancelPointer}
      onLostPointerCapture={cancelPointer}
    >
      <svg className="ri-u04-rose" viewBox="0 0 120 120" aria-hidden="true">
        <polygon
          points="60,6 98,22 114,60 98,98 60,114 22,98 6,60 22,22"
          fill="rgba(244, 236, 218, 0.82)"
          stroke="#FAF6EE"
          strokeWidth="3"
        />
        <circle cx="60" cy="60" r="40" fill="none" stroke="#8C7B65" strokeWidth="1.4" strokeDasharray="4 4" />
        <polygon points="60,14 66,26 54,26" fill="#C95B48" />
        <polygon points="60,106 65,96 55,96" fill="#7D7262" />
        <polygon points="14,60 24,55 24,65" fill="#7D7262" />
        <polygon points="106,60 96,55 96,65" fill="#7D7262" />
      </svg>
      <span className="ri-u04-thumb" ref={thumbRef} aria-hidden="true">
        <i />
      </span>
      <small className="ri-u04-caption">{caption}</small>
    </div>
  );
}
