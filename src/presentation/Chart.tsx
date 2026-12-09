import { ARCHIPELAGO, ISLAND_ORDER, SEA_BOUNDS } from "../islands/world";
import { NAMES, type Journey } from "../game/campaign-types";
import type { IslandId } from "../islands/contract";
import type { V2 } from "../game/contract";
const ww = SEA_BOUNDS.maxX - SEA_BOUNDS.minX,
  hh = SEA_BOUNDS.maxZ - SEA_BOUNDS.minZ;
const coord = (p: V2) => [
  4 + (100 * (p.x - SEA_BOUNDS.minX)) / ww,
  3 + (86 * (p.z - SEA_BOUNDS.minZ)) / hh,
];
export function portBearing(at: V2, id: IslandId) {
  const d = ARCHIPELAGO[id].dock.water,
    dx = d.x - at.x,
    dz = d.z - at.z,
    names = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"],
    dir = names[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
  return (
    NAMES[id] + "泊位 · " + dir + " " + Math.round(Math.hypot(dx, dz)) + " 米"
  );
}
export function Chart({
  journey,
  at,
  large = false,
  marked = null,
}: {
  journey: Journey;
  at: V2;
  large?: boolean;
  marked?: IslandId | null;
}) {
  const [hx, hz] = coord(at),
    ports = ISLAND_ORDER.map((id) => {
      const a = ARCHIPELAGO[id],
        [x, z] = coord(a.center);
      const [bx, bz] = coord(a.dock.water);
      return { id, x, z, bx, bz, title: NAMES[id] };
    });
  // Keep actual berths (including the center port) unobstructed by their own CJK labels.
  const labels = new Map<IslandId, number[]>();
  if (large) {
    const blocked = ports.flatMap((p) => [
      [p.bx, p.bz, p.id === marked ? 3.4 : 2.3, p.id === marked ? 3.4 : 2.3],
      [p.x, p.z, 4.3, 3.6],
    ]);
    blocked.push([hx, hz, 4, 4]);
    for (const p of ports) {
      const hw = Array.from(p.title).length * 1.86 + 0.5;
      const proposals = [
        [0, 8.3],
        [0, -5.25],
        [4.6, 8.3],
        [-4.6, 8.3],
        [4.6, -5.25],
        [-4.6, -5.25],
        [hw + 5.2, 1.4],
        [-(hw + 5.2), 1.4],
        [0, 11.2],
        [0, -8.2],
      ];
      let best = [p.x, p.z + 8.3];
      for (const [dx, dz] of proposals) {
        const x = Math.max(hw + 2, Math.min(106 - hw, p.x + dx)),
          y = Math.max(6, Math.min(89, p.z + dz)),
          cy = y - 1.25,
          hh = 2.2;
        if (
          blocked.some(
            ([bx, bz, bw, bh]) =>
              Math.abs(x - bx) < hw + bw + 0.3 &&
              Math.abs(cy - bz) < hh + bh + 0.3,
          )
        )
          continue;
        best = [x, y];
        break;
      }
      blocked.push([best[0], best[1] - 1.25, hw, 2.2]);
      labels.set(p.id, best);
    }
  }
  return (
    <svg
      className={"pf-chart " + (large ? "pf-chart-large" : "")}
      viewBox="0 0 108 92"
      role="img"
      aria-label={
        "六岛海图，空心圆标示真实泊位，亮点标示" +
        (journey.region === "arena" ? "所在岛中心" : "当前位置") +
        "。海图不能传送。"
      }
    >
      <rect x="1" y="1" width="106" height="90" rx="5" fill="#2e686b" />
      {[19, 39, 59, 79].map((n) => (
        <path
          key={n}
          d={"M3 " + n + "H105"}
          stroke="#c9daaa"
          opacity=".13"
          strokeDasharray="1 3"
        />
      ))}
      {large && (
        <text x="5" y="11" fill="#f7df99" fontSize="5">
          北 ↑
        </text>
      )}
      {marked &&
        (() => {
          const [a, b] = coord(ARCHIPELAGO[marked].dock.water);
          return (
            <path
              d={"M" + hx + " " + hz + "L" + a + " " + b}
              fill="none"
              stroke="#ffd786"
              strokeWidth=".7"
              strokeDasharray="1.4 1.5"
            />
          );
        })()}
      {ports.map(({ id, x, z, bx, bz, title }) => {
        const sel = id === journey.island,
          visited = journey.visited.includes(id);
        return (
          <g key={id}>
            <title>{title}</title>
            <path
              d={"M" + (x - 4) + " " + (z + 1) + "l1-4 5-1 3 3-3 3-5-1z"}
              fill={visited ? "#b7c986" : "#8eb4a9"}
              stroke={sel ? "#ffe5a5" : "#49736a"}
              strokeWidth={sel ? 1.2 : 0.6}
            />
            <g data-port={id}>
              <title>{title}泊位 · 双浮标之间</title>
              <circle
                cx={bx}
                cy={bz}
                r={id === marked ? 2.7 : 1.6}
                fill="#23535a"
                stroke={id === marked ? "#ffaf76" : "#ffedb0"}
                strokeWidth={id === marked ? 1.1 : 0.75}
              />
              {id === marked && (
                <circle cx={bx} cy={bz} r=".7" fill="#ffbd79" />
              )}
            </g>
            {large && (
              <text
                data-island-name={id}
                x={labels.get(id)![0]}
                y={labels.get(id)![1]}
                style={{
                  paintOrder: "stroke",
                  stroke: "#2e686b",
                  strokeWidth: 0.55,
                }}
                textAnchor="middle"
                fill="#fff2d5"
                fontSize="3.5"
              >
                {title}
              </text>
            )}
          </g>
        );
      })}
      <circle
        cx={hx}
        cy={hz}
        r="3.3"
        fill="#343d34"
        stroke="#254645"
        strokeWidth=".8"
      />
      <circle cx={hx} cy={hz} r="2.3" fill="#ffe29a" />
    </svg>
  );
}
