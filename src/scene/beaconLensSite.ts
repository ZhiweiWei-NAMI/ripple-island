// The interaction footing is offset from the actual lantern. Keep HUD occlusion
// and the harbour camera on the registered tower instead of the prompt anchor.
import {ARCHIPELAGO,towerAnchor,groundHeight} from '../islands/world.ts';
export const lampHead=towerAnchor(ARCHIPELAGO['lighthouse-center'].sites.find(x=>x.kind==='lighthouse')!);
const h=groundHeight('lighthouse-center',lampHead);
export const lampTop=h+3.10*1.21;
export const lampPaneBounds=[{
  minX:lampHead.x-.57,maxX:lampHead.x+.57,minZ:lampHead.z-.57,maxZ:lampHead.z+.57,
  minY:h+2.54*1.21,maxY:lampTop+.17
}];
