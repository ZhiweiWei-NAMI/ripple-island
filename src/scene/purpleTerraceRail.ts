import { groundHeight } from '../islands/world.ts';
import {
  PURPLE_TERRACE_ARCS,
  PURPLE_TERRACE_BENCH,
} from '../islands/world-data/purple-terrace-rail.ts';
import { Paper, beam, box, type Vec } from './paperGeometry.ts';

export const purpleTerraceRailFeet = PURPLE_TERRACE_ARCS.map((arc) =>
  arc.map((p) => ({
    ...p,
    y: groundHeight('purple-bell', p),
  })),
);

export function purpleTerraceRail(b: Paper) {
  const stoneSide = '#6c5a7b',
    stoneTop = '#a997b8',
    capSide = '#534361',
    capTop = '#cbbbd3',
    paperBand = '#d9cee0',
    paperEdge = '#ede3d5',
    timber = '#8f7965',
    timberShade = '#665548';
  for (const arc of purpleTerraceRailFeet) {
    for (const p of arc) {
      const yaw = -(p.deg * Math.PI) / 180;
      box(b, p.x, p.y - 0.04, p.z, 0.118, 0.485, 0.114, stoneSide, stoneTop, yaw);
      box(b, p.x, p.y + 0.432, p.z, 0.15, 0.056, 0.142, capSide, capTop, yaw);
      box(b, p.x, p.y + 0.282, p.z, 0.124, 0.052, 0.118, paperBand, paperEdge, yaw);
    }
    for (let i = 1; i < arc.length; i++) {
      const a = arc[i - 1],
        c = arc[i],
        at = (u: number, dy: number): Vec => [
          a.x + (c.x - a.x) * u,
          a.y + (c.y - a.y) * u + dy,
          a.z + (c.z - a.z) * u,
        ];
      beam(b, at(0.01, 0.415), at(0.99, 0.415), 0.048, 0.046, timber, timberShade, 5);
      beam(b, at(0.02, 0.225), at(0.5, 0.188), 0.024, 0.022, stoneTop, stoneSide, 4);
      beam(b, at(0.5, 0.188), at(0.98, 0.225), 0.022, 0.024, stoneTop, stoneSide, 4);
    }
  }
}

export function purpleTerraceBench(b: Paper, _restX: number, _restZ: number) {
  const q = PURPLE_TERRACE_BENCH,
    y = groundHeight('purple-bell', q),
    tx = Math.cos(-q.yaw),
    tz = Math.sin(-q.yaw);
  for (const side of [-1, 1]) {
    const lx = q.x + tx * side * 0.34,
      lz = q.z + tz * side * 0.34,
      bx = lx + q.outX * 0.12,
      bz = lz + q.outZ * 0.12;
    box(b, lx, y - 0.03, lz, 0.095, q.seatTop - 0.015, 0.23, '#6e5c78', '#9886a6', q.yaw);
    beam(
      b,
      [bx, y, bz],
      [bx + q.outX * 0.02, y + 0.5, bz + q.outZ * 0.02],
      0.038,
      0.033,
      '#68584d',
      '#52443c',
    );
  }
  box(
    b,
    q.x,
    y + q.seatTop - 0.055,
    q.z,
    q.halfWidth * 2,
    0.062,
    q.depth,
    '#88705c',
    '#b79c7b',
    q.yaw,
  );
  box(
    b,
    q.x + q.outX * 0.13,
    y + 0.48,
    q.z + q.outZ * 0.13,
    q.halfWidth * 2,
    0.115,
    0.054,
    '#856e5c',
    '#cbbbd3',
    q.yaw,
  );
}
