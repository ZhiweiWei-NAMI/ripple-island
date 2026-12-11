import { useEffect, useRef, type PointerEvent } from 'react';
import { FACE_SLOTS, keycap, padcap, shortcut, type FaceName } from '../../bindings';
import { isPointOutsideFaceBox } from '../../thumb';
import { Icon } from '../../icons';
import type { Modality, PointerSlots } from '../../pointers';
import './four-action-slots.css';

export interface ActionSlotDescriptor {
  id: FaceName;
  label: string;
  description: string;
  active: boolean;
  note?: string;
  icon?: string;
}

export interface FourActionSlotsProps {
  slots: PointerSlots;
  input: Modality;
  actions?: readonly ActionSlotDescriptor[];
}

const DEFAULT_ACTIONS: readonly ActionSlotDescriptor[] = [
  { id: 'attack', label: '挥击', description: '轻点普攻，解锁重击后长按蓄力', active: true },
  { id: 'dodge', label: '闪避', description: '折纸翻滚或乘风起飞', active: true },
  { id: 'guard', label: '潮盾', description: '面向来招举盾或弹反', active: true },
  { id: 'interact', label: '互动', description: '与身边出现提示的对象交互', active: false },
];

function ActionSlotButton({
  item,
  input,
  slots,
}: {
  item: ActionSlotDescriptor;
  input: Modality;
  slots: PointerSlots;
}) {
  const activePointers = useRef(new Set<number>());
  const btnRef = useRef<HTMLButtonElement>(null);
  const badge = input === 'pad' ? padcap(item.id) : keycap(item.id);

  const releaseAll = () => {
    for (const pid of activePointers.current) slots.cancel(pid);
    activePointers.current.clear();
    btnRef.current?.removeAttribute('data-pressed');
  };

  useEffect(() => () => releaseAll(), [slots]);
  useEffect(() => {
    if (!item.active) releaseAll();
  }, [item.active]);

  const finish = (e: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    if (!activePointers.current.delete(e.pointerId)) return;
    if (cancelled) slots.cancel(e.pointerId);
    else slots.end(e.pointerId);
    if (!activePointers.current.size) btnRef.current?.removeAttribute('data-pressed');
  };

  return (
    <button
      ref={btnRef}
      type="button"
      className={`ri-u05-btn is-${item.id}`}
      data-command={item.id}
      data-enabled={item.active ? '1' : '0'}
      aria-disabled={!item.active}
      aria-label={`${item.label}：${item.description}`}
      aria-keyshortcuts={shortcut(item.id)}
      title={`${badge} · ${item.description}`}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0 || !item.active) return;
        e.preventDefault();
        const kind = e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'keys';
        if (!slots.startButton(e.pointerId, item.id, kind)) return;
        activePointers.current.add(e.pointerId);
        e.currentTarget.dataset.pressed = '1';
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      }}
      onPointerMove={(e) => {
        if (!activePointers.current.has(e.pointerId)) return;
        if (isPointOutsideFaceBox(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect())) {
          try {
            if (e.currentTarget.hasPointerCapture?.(e.pointerId))
              e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {}
          finish(e, true);
        }
      }}
      onPointerUp={(e) => finish(e)}
      onPointerCancel={(e) => finish(e, true)}
      onLostPointerCapture={(e) => finish(e, true)}
    >
      <span className="ri-u05-icon">
        <Icon name={item.icon || item.id} />
      </span>
      <span className="ri-u05-label">{item.label}</span>
      <kbd className="ri-u05-cap">{badge}</kbd>
      {item.note && <small className="ri-u05-note">{item.note}</small>}
    </button>
  );
}

export function FourActionSlots({
  slots,
  input,
  actions = DEFAULT_ACTIONS,
}: FourActionSlotsProps) {
  const byId = new Map(actions.map((a) => [a.id, a]));
  const ordered = FACE_SLOTS.map(
    (id) => byId.get(id) ?? DEFAULT_ACTIONS.find((d) => d.id === id)!,
  );

  return (
    <div className="ri-u05-diamond" role="group" aria-label="动作四操作键" data-avoid="hud-actions" onContextMenu={(e) => e.preventDefault()}>
      {ordered.map((item) => (
        <ActionSlotButton key={item.id} item={item} input={input} slots={slots} />
      ))}
    </div>
  );
}
