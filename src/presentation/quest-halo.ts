import {ARCHIPELAGO,dist,groundHeight,signedLand,walkable,type WorldPoint} from '../islands/world.ts';
import type {IslandId} from '../islands/contract.ts';
import type {Goal} from './quest.ts';
import {keeperStand} from '../game/npc-dialogue.ts';

const RANGE=1.5;
export const HALO_RADIUS=.56;
const eligible=new Set(['trade','puzzle','chest','lighthouse','postcard']);
// The five fixed keeper rigs stand beside their interaction markers. Keep this
// display anchor stable between frames without changing the destination used for walking.
const keeperFeet=new WeakMap<WorldPoint,WorldPoint>();
/** The registered slot establishes identity; a keeper's actual feet locate its halo. */
export function haloSite(island:IslandId,goal:Goal){
 if(goal.region!=='land'||goal.island!==island||!goal.target)return undefined;
 const slot=ARCHIPELAGO[island].sites.find(site=>site===goal.target&&eligible.has(site.kind));
 if(!slot||slot.kind!=='trade'||island==='lighthouse-center')return slot;
 let foot=keeperFeet.get(slot);if(!foot){foot=keeperStand(island,slot);keeperFeet.set(slot,foot);}
 return foot;
}
export function haloFloor(island:IslandId,p:WorldPoint,flags:readonly string[]):number|null{
 if(!walkable(island,p,.06,flags))return null;
 let lo=groundHeight(island,p),hi=lo;
 // Check both annulus edges for continuous land support. Do not bridge sharp
 // relief; the renderer drapes the supported annulus across the actual height.
 for(let i=0;i<32;i++){const a=i*Math.PI/16;
  for(const r of [HALO_RADIUS*.70,HALO_RADIUS]){
   const q={x:p.x+r*Math.cos(a),z:p.z+r*Math.sin(a)};
   // A prop collider does not remove the terrain under its silhouette.
   if(signedLand(ARCHIPELAGO[island],q)>-.02)return null;
   const y=groundHeight(island,q);lo=Math.min(lo,y);hi=Math.max(hi,y);
  }
 }
 return hi-lo<=.10?groundHeight(island,p)+.022:null;
}
export function haloApproach(
 hero:WorldPoint,site:WorldPoint,beads:readonly WorldPoint[],previousTail:WorldPoint|null,
 clear:(a:WorldPoint,b:WorldPoint)=>boolean,
):WorldPoint|null{
 const tail=beads.at(-1);
 if(tail){
  if(dist(tail,site)>RANGE||!clear(tail,site))return null;
  let prev=hero;
  for(const p of beads){if(!clear(prev,p))return null;prev=p;}
  return tail;
 }
 // Only sustain an already certified chain as its last short forward step
 // collapses under the player. Distance alone cannot create or retain a halo.
 return previousTail&&dist(hero,previousTail)<=.24&&dist(hero,site)<=RANGE&&clear(hero,site)?previousTail:null;
}
