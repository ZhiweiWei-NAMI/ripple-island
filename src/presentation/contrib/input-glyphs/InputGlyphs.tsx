import {
  PAD_BINDINGS,
  keycap,
  moveCaps,
  padcap,
  type KeycapBindName,
} from '../../bindings';
import type { Modality } from '../../pointers';
import './input-glyphs.css';

export interface GlyphChipProps {
  bind: KeycapBindName | 'move';
  modality?: Modality;
  label?: string;
}

function resolveGlyphText(bind: KeycapBindName | 'move', modality: Modality): string {
  if (modality === 'touch') {
    return bind === 'move' ? '左摇杆' : '触控键';
  }
  if (modality === 'pad') {
    if (bind === 'move' || bind === 'up' || bind === 'down' || bind === 'left' || bind === 'right') {
      return '左摇杆';
    }
    if (bind in PAD_BINDINGS) {
      return padcap(bind as keyof typeof PAD_BINDINGS);
    }
    if (bind === 'pack' || bind === 'chart') {
      return padcap('pause');
    }
  }
  if (bind === 'move') return moveCaps();
  return keycap(bind);
}

export function InputGlyphChip({ bind, modality = 'keys', label }: GlyphChipProps) {
  const text = resolveGlyphText(bind, modality);
  return (
    <span className={`ri-u06-chip is-${modality}`}>
      {label && <span className="ri-u06-verb">{label}</span>}
      {modality === 'touch' ? (
        <span className="ri-u06-touch-pill">{text}</span>
      ) : (
        <kbd className="keycap ri-u06-kbd">{text}</kbd>
      )}
    </span>
  );
}

export interface InputGlyphsStripProps {
  modality: Modality;
  compact?: boolean;
}

const GUIDE_ITEMS: ReadonlyArray<{ bind: KeycapBindName | 'move'; title: string }> = [
  { bind: 'move', title: '移动' },
  { bind: 'run', title: '快跑' },
  { bind: 'attack', title: '挥击' },
  { bind: 'dodge', title: '闪避' },
  { bind: 'guard', title: '潮盾' },
  { bind: 'interact', title: '互动' },
  { bind: 'tea', title: '饮茶' },
  { bind: 'pack', title: '行囊' },
  { bind: 'chart', title: '海图' },
  { bind: 'pause', title: '暂停' },
];

export function InputGlyphs({ modality, compact = false }: InputGlyphsStripProps) {
  const shown = compact ? GUIDE_ITEMS.slice(0, 6) : GUIDE_ITEMS;
  const modeTitle = modality === 'pad' ? '手柄键位' : modality === 'touch' ? '触屏手势' : '键盘键位';
  return (
    <div className={'ri-u06-bar' + (compact ? ' is-compact' : '')} aria-label={modeTitle}>
      <span className="ri-u06-mode">{modeTitle}</span>
      <div className="ri-u06-list">
        {shown.map((row) => (
          <InputGlyphChip key={row.title} bind={row.bind} modality={modality} label={row.title} />
        ))}
      </div>
    </div>
  );
}
