import { useState } from 'react';
import { NAMES, type Journey } from '../../../game/campaign-types';
import type { V2 } from '../../../game/contract';
import type { IslandId } from '../../../islands/contract';
import { ARCHIPELAGO, ISLAND_ORDER, SEA_BOUNDS } from '../../../islands/world';
import { keycap, shortcut } from '../../bindings';
import { portBearing } from '../../Chart';
import type { Modality } from '../../pointers';
import './sea-chart.css';

export interface SeaChartHudProps {
  journey: Journey;
  at: V2;
  modality?: Modality;
  expanded?: boolean;
  defaultMarked?: IslandId | null;
  onMarkChange?: (marked: IslandId | null) => void;
}

const SPAN_X = SEA_BOUNDS.maxX - SEA_BOUNDS.minX;
const SPAN_Z = SEA_BOUNDS.maxZ - SEA_BOUNDS.minZ;
const toChart = (p: V2): [number, number] => [
  5 + (98 * (p.x - SEA_BOUNDS.minX)) / SPAN_X,
  4 + (84 * (p.z - SEA_BOUNDS.minZ)) / SPAN_Z,
];

function computeUnobstructedLabels(
  ports: ReadonlyArray<{ id: IslandId; x: number; z: number; bx: number; bz: number; title: string }>,
  heroPt: [number, number],
  marked: IslandId | null,
): Map<IslandId, [number, number]> {
  const occupied: Array<[number, number, number, number]> = ports.flatMap((p) => [
    [p.bx, p.bz, p.id === marked ? 3.5 : 2.4, p.id === marked ? 3.5 : 2.4],
    [p.x, p.z, 4.4, 3.6],
  ]);
  occupied.push([heroPt[0], heroPt[1], 3.8, 3.8]);
  const out = new Map<IslandId, [number, number]>();
  const offsets: ReadonlyArray<[number, number]> = [
    [0, 8.4], [0, -5.5], [5.2, 8.4], [-5.2, 8.4],
    [13.5, 1.4], [-13.5, 1.4], [0, 11.4], [0, -8.4],
  ];
  for (const p of ports) {
    const hw = Array.from(p.title).length * 1.9 + 0.6;
    let chosen: [number, number] = [p.x, p.z + 8.4];
    for (const [dx, dz] of offsets) {
      const cx = Math.max(hw + 2, Math.min(106 - hw, p.x + dx));
      const cy = Math.max(6.5, Math.min(89, p.z + dz));
      const boxY = cy - 1.2;
      const collides = occupied.some(
        ([ox, oz, ow, oh]) => Math.abs(cx - ox) < hw + ow + 0.3 && Math.abs(boxY - oz) < 2.2 + oh + 0.3,
      );
      if (!collides) {
        chosen = [cx, cy];
        break;
      }
    }
    occupied.push([chosen[0], chosen[1] - 1.2, hw, 2.2]);
    out.set(p.id, chosen);
  }
  return out;
}

/** Inspection & berth-marking sea chart ONLY — clicking never teleports hero or skiff. */
export function SeaChartHud({
  journey,
  at,
  modality = 'keys',
  expanded: initialExpanded = false,
  defaultMarked = null,
  onMarkChange,
}: SeaChartHudProps) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const [marked, setMarked] = useState<IslandId | null>(defaultMarked);
  const [hx, hz] = toChart(at);

  const ports = ISLAND_ORDER.map((id) => {
    const space = ARCHIPELAGO[id];
    const [x, z] = toChart(space.center);
    const [bx, bz] = toChart(space.dock.water);
    return { id, x, z, bx, bz, title: NAMES[id] };
  });

  const labelMap = computeUnobstructedLabels(ports, [hx, hz], marked);
  const selectBerth = (id: IslandId) => {
    const next = marked === id ? null : id;
    setMarked(next);
    onMarkChange?.(next);
  };

  const centerSealed = journey.keys.length < 5;

  return (
    <aside
      className={'ri-u09-chart' + (expanded ? ' is-expanded' : ' is-mini')}
      data-avoid="hud-sea-chart"
      aria-label="群岛海图（仅查看与标记航向，不可传送）"
    >
      <div className="ri-u09-top">
        <span className="ri-u09-loc">{NAMES[journey.island]} · {journey.room}</span>
        <button
          type="button"
          className="ri-u09-toggle"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-keyshortcuts={modality === 'keys' ? shortcut('chart') : undefined}
          title={modality === 'keys' ? `海图 · ${keycap('chart')}` : '海图'}
        >
          <span>{expanded ? '收起' : '海图'}</span>
          {modality === 'keys' && <kbd className="keycap ri-u09-kbd">{keycap('chart')}</kbd>}
        </button>
      </div>

      <svg className="ri-u09-svg" viewBox="0 0 108 92" role="img" aria-label="六岛泊位海图">
        <rect x="1" y="1" width="106" height="90" rx="6" fill="#2B6367" stroke="#FAF6EE" strokeWidth="1.6" pointerEvents="none" />
        {[20, 42, 64].map((row) => (
          <path key={row} d={`M4 ${row} H104`} stroke="#D8E6C3" strokeOpacity="0.16" strokeDasharray="1.5 3" />
        ))}
        <text x="6" y="11" fill="#F9E29C" fontSize="4.6" fontWeight="700">北↑</text>

        {marked && (() => {
          const [tx, tz] = toChart(ARCHIPELAGO[marked].dock.water);
          return (
            <path
              d={`M${hx} ${hz} L${tx} ${tz}`}
              fill="none"
              stroke="#FFD884"
              strokeWidth="0.85"
              strokeDasharray="1.6 1.6"
            />
          );
        })()}

        {ports.map((p) => {
          const isCurrent = p.id === journey.island;
          const isVisited = journey.visited.includes(p.id);
          const isMarked = p.id === marked;
          const isLockedCenter = p.id === 'lighthouse-center' && centerSealed;
          const lbl = labelMap.get(p.id)!;
          return (
            <g
              key={p.id}
              className="ri-u09-island"
              data-port={p.id}
              onClick={() => selectBerth(p.id)}
              style={{ cursor: 'pointer' }}
            >
              <title>{`${p.title}（点击仅标示泊位航向，不传送）`}</title>
              <circle cx={(p.x + lbl[0]) * 0.5} cy={(p.z + lbl[1]) * 0.5} r="6.5" fill="transparent" />
              <polygon
                points={`${p.x - 4.2},${p.z + 1.2} ${p.x - 2.8},${p.z - 3.1} ${p.x + 2.6},${p.z - 3.6} ${p.x + 4.6},${p.z} ${p.x + 1.8},${p.z + 3.2}`}
                fill={isVisited ? '#BCD08A' : '#89B0A6'}
                stroke={isCurrent ? '#FFE7A3' : '#FAF6EE'}
                strokeWidth={isCurrent ? 1.3 : 0.75}
              />
              <circle
                cx={p.bx}
                cy={p.bz}
                r={isMarked ? 2.7 : 1.75}
                fill={isLockedCenter ? '#4A3F55' : '#214E54'}
                stroke={isMarked ? '#FFB074' : '#FFF0B8'}
                strokeWidth={isMarked ? 1.15 : 0.8}
              />
              {expanded && (
                <text
                  x={lbl[0]}
                  y={lbl[1]}
                  textAnchor="middle"
                  fill="#FAF6EE"
                  fontSize="3.45"
                  style={{ paintOrder: 'stroke', stroke: '#234F53', strokeWidth: 0.65 }}
                >
                  {p.title}
                </text>
              )}
            </g>
          );
        })}

        <circle cx={hx} cy={hz} r="3.1" fill="#2A342E" stroke="#FAF6EE" strokeWidth="0.8" pointerEvents="none" />
        <circle cx={hx} cy={hz} r="2.0" fill="#FFE294" pointerEvents="none" />
      </svg>

      {expanded && (
        <div className="ri-u09-footer">
          <div className="ri-u09-ports" role="group" aria-label="标记目标泊位">
            {ISLAND_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={marked === id}
                onClick={() => selectBerth(id)}
              >
                {NAMES[id]}
              </button>
            ))}
          </div>
          <p className="ri-u09-bearing">
            {marked
              ? portBearing(at, marked) +
                (marked === 'lighthouse-center' && centerSealed ? '（集齐五印后开放停靠）' : '')
              : '点击海图泊位仅标示航向与距离，不会直接传送。'}
          </p>
        </div>
      )}
    </aside>
  );
}
