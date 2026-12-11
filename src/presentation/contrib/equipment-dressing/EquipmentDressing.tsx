import { useState } from 'react';
import {
  CHARM_EFFECTS,
  ITEMS,
  OUTER,
  RESOURCES,
  type CampaignCommand,
  type ItemSlot,
  type Journey,
} from '../../../game/campaign-types';
import { recipe } from '../../../game/progression';
import type { UiTactileVoice } from '../../../fx/audio';
import { EquipmentIcon } from '../../equipment';
import './equipment-dressing.css';

export type CampaignInvoker = (
  op: CampaignCommand,
  id?: string | number,
  slot?: ItemSlot,
) => boolean;

export interface EquipmentDressingProps {
  journey: Journey;
  call: CampaignInvoker;
  onUiSfx?: (kind: UiTactileVoice) => void;
}

const SLOT_TITLES: Record<ItemSlot, string> = {
  weapon: '武器',
  armor: '护具',
  charm: '饰品',
  hat: '纸帽',
};

const CLOAK_SWATCHES = ['#C4AD78', '#779A6A', '#92B3AB', '#9187A1', '#B36D58', '#CAB874'];
const BLADE_SWATCHES = ['#B9956B', '#68A4A4', '#C8CCB9', '#A896BA', '#C97856', '#CEBA72'];
const HAT_SWATCHES = ['#7E9F53', '#EDE2CC', '#7B698A', '#C85A42'];

export function EquipmentDressing({ journey, call, onUiSfx }: EquipmentDressingProps) {
  const [slot, setSlot] = useState<ItemSlot>('hat');
  const [tryIndex, setTryIndex] = useState<number | null>(null);

  const equippedIdx = journey.equipment[slot];
  const previewWeapon = slot === 'weapon' && tryIndex !== null ? tryIndex : journey.equipment.weapon;
  const previewArmor = slot === 'armor' && tryIndex !== null ? tryIndex : journey.equipment.armor;
  const previewCharm = slot === 'charm' && tryIndex !== null ? tryIndex : journey.equipment.charm;
  const previewHat = slot === 'hat' && tryIndex !== null ? tryIndex : journey.equipment.hat;
  const isTryingOn = tryIndex !== null && tryIndex !== equippedIdx;

  return (
    <section className="ri-u11-wardrobe" aria-label="行囊配装与纸偶试戴">
      <div className="ri-u11-doll-card">
        <div className="ri-u11-doll-head">
          <strong>纸偶试戴台</strong>
          <span className={'ri-u11-badge' + (isTryingOn ? ' is-try' : '')}>
            {isTryingOn ? '试戴预览（未穿戴）' : '当前穿戴'}
          </span>
        </div>
        <svg className="ri-u11-doll" viewBox="0 0 120 132" role="img" aria-label="主角配装纸偶预览">
          {/* Cape / Armor */}
          <polygon
            points="32,58 60,46 88,58 96,104 60,112 24,104"
            fill={CLOAK_SWATCHES[previewArmor] || '#C4AD78'}
            stroke="#FAF6EE"
            strokeWidth="2.4"
          />
          {/* Teal hood & paper head */}
          <polygon points="40,52 60,26 80,52 72,62 48,62" fill="#46838A" stroke="#FAF6EE" strokeWidth="2.2" />
          <circle cx="60" cy="48" r="11" fill="#F5EAD6" />
          {/* Optional Try-on / Equipped Paper Hat */}
          {previewHat >= 0 && (
            <g data-hat-preview={previewHat}>
              <polygon
                points="34,34 60,12 86,34 78,39 42,39"
                fill={HAT_SWATCHES[previewHat] || '#7E9F53'}
                stroke="#FAF6EE"
                strokeWidth="2.2"
              />
            </g>
          )}
          {/* Held Weapon Silhouette */}
          <polygon
            points="88,76 109,46 114,50 93,82"
            fill={BLADE_SWATCHES[previewWeapon] || '#B9956B'}
            stroke="#FAF6EE"
            strokeWidth="2"
          />
          {/* Charm Pendant */}
          <circle cx="60" cy="72" r="6" fill="#FAF6EE" />
          <circle cx="60" cy="72" r="4" fill="#D99B4E" />
        </svg>
        <p className="ri-u11-summary">
          {ITEMS.weapon[previewWeapon]} · {ITEMS.armor[previewArmor]} ·{' '}
          {previewHat >= 0 ? ITEMS.hat[previewHat] : '未戴纸帽'}
        </p>
        {isTryingOn && (
          <button type="button" className="ri-u11-reset-try" onClick={() => setTryIndex(null)}>
            退出试戴预览
          </button>
        )}
      </div>

      <div className="ri-u11-catalog">
        <div className="ri-u11-tabs" role="tablist" aria-label="装备槽位">
          {(['weapon', 'armor', 'charm', 'hat'] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={slot === s}
              onClick={() => {
                if (slot !== s) onUiSfx?.('ui_tab');
                setSlot(s);
                setTryIndex(null);
              }}
            >
              {SLOT_TITLES[s]}
            </button>
          ))}
        </div>

        <div className="ri-u11-grid">
          {ITEMS[slot].map((itemName, idx) => {
            const owned = journey.owned[slot].includes(idx);
            const worn = equippedIdx === idx;
            const rec = !owned ? recipe(slot, idx) : null;
            const canCraft =
              !!rec &&
              journey.materials[rec.island] >= rec.material &&
              journey.crystals >= rec.crystals;

            return (
              <div
                key={itemName}
                className={'ri-u11-item' + (worn ? ' is-worn' : '') + (tryIndex === idx ? ' is-trying' : '')}
                data-item={`${slot}-${idx}`}
              >
                <div className="ri-u11-item-top" onClick={() => setTryIndex(idx)}>
                  <EquipmentIcon slot={slot} index={idx} />
                  <div>
                    <b>{itemName}</b>
                    <small>{worn ? '已穿戴' : owned ? '已拥有 · 点击试看' : '未获得 · 点击试戴外观'}</small>
                  </div>
                </div>
                {slot === 'charm' && <p className="ri-u11-effect">{CHARM_EFFECTS[idx]}</p>}
                <div className="ri-u11-item-actions">
                  {owned ? (
                    <button
                      type="button"
                      disabled={worn}
                      onClick={() => {
                        const ok = call(slot === 'hat' ? 'hat' : 'equip', idx, slot);
                        onUiSfx?.(ok ? 'ui_equip' : 'ui_deny');
                        setTryIndex(null);
                      }}
                    >
                      {worn ? '当前佩戴' : '换上'}
                    </button>
                  ) : rec ? (
                    <button
                      type="button"
                      disabled={!canCraft}
                      onClick={() => {
                        const ok = call('craft', idx, slot);
                        if (ok) setTryIndex(null);
                        else onUiSfx?.('ui_deny');
                      }}
                    >
                      制作（{RESOURCES[OUTER.indexOf(rec.island)]} {journey.materials[rec.island]}/{rec.material} · 晶 {journey.crystals}/{rec.crystals}）
                    </button>
                  ) : (
                    <span className="ri-u11-hint">旅途换物取得</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="ri-u11-footer">
          {slot === 'hat' && journey.equipment.hat >= 0 && (
            <button
              type="button"
              onClick={() => {
                const ok = call('hat', -1, 'hat');
                onUiSfx?.(ok ? 'ui_equip' : 'ui_deny');
                setTryIndex(null);
              }}
            >
              摘下当前纸帽
            </button>
          )}
          {slot === 'charm' && (
            <button
              type="button"
              disabled={
                journey.awakened ||
                !journey.owned.charm.includes(3) ||
                journey.materials['red-maple'] < 3 ||
                journey.crystals < 2
              }
              onClick={() => { if (!call('awaken')) onUiSfx?.('ui_deny'); }}
            >
              {journey.awakened ? '暖茶壶已觉醒（上限 3）' : '觉醒暖茶壶（赤枫琥珀×3 · 晶×2）'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
