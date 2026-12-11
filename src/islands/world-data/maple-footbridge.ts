import { NORMALIZED } from "./normalized.ts";
type Point = { x:number; z:number };
const marker = NORMALIZED["red-maple"].landmarks.find(p => p.id === "sugar-bridge")!.at;
const approach = NORMALIZED["red-maple"].routes.find(r => r.id === "bridge--maze")!.points[2];
// The original sugar-bridge pin, not the berth. Snap the four abutments to the
// existing half-metre terrain lattice so the hidden ground cannot overlap the deck.
const x = marker.x, z = Math.floor(marker.z * 2) / 2;
export const MAPLE_DECK = {
  minX: x-.75, maxX:x+.75, minZ:z-1.5, maxZ:z+1.5, y:0,
  // Only extend flush-floor support to the short approach and the first
  // crossing into the maze route, not to the berth, sugar lane or vault.
  apron: {minX:x-.95,maxX:approach.x+.60,minZ:z-3,maxZ:approach.z+.30},
  // A low solid cheek along the coastal edge. The landward side opens to the valve.
  cheek: {x:x-.80,z,w:.115,h:.52,d:1.82}
} as const;
export const mapleBoardAt = (p:Point) => p.x >= MAPLE_DECK.minX && p.x <= MAPLE_DECK.maxX &&
  p.z >= MAPLE_DECK.minZ && p.z <= MAPLE_DECK.maxZ;

// Small windrows on specific boards. A bare strip still exists along either edge.
// The same individual leaf positions feed drawing AND the shoe-contact test.
const drifts = [
  [-.13,-1.02,.34], [.09,-.24,2.2], [-.15,.46,-.61], [.12,1.0,2.74]
] as const;
export const MAPLE_LITTER = drifts.flatMap(([u,v,a],k) =>
  [[-.165,-.035,.083,-.5],[.028,.085,.103,.8],[.175,-.035,.074,2.2],[-.012,-.080,.085,-1.5]]
  .map(([du,dv,r,spin],i) => ({x:x+u+du,z:z+v+dv,r,spin:a+spin,ink:(k+i)%3})));
export const MAPLE_PAPER = ["#c5382c","#df6734","#e9a632"] as const;
export const MAPLE_FOLD = ["#9c312c","#b74832","#bc7833"] as const;
export const MAPLE_VEIN = ["#ffb071","#ffd399","#ffe0a0"] as const;
export function touchedMapleLeaf(heel:Point) {
  if (!mapleBoardAt(heel)) return null;
  let nearest = null as null | typeof MAPLE_LITTER[number], best = Infinity;
  for (const leaf of MAPLE_LITTER) {
    const d=Math.hypot(heel.x-leaf.x,heel.z-leaf.z);
    // Narrow heel contact plus the exposed leaf blade, not a trigger for the room.
    if (d <= .073 + leaf.r * .78 && d < best) { nearest=leaf; best=d; }
  }
  return nearest;
}
