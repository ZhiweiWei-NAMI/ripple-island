import {ISLAND_IDS,type IslandId} from '../islands/contract.ts';
import {ARCHIPELAGO,mooringEye,type WorldPoint,towerAnchor,siteOf} from '../islands/world.ts';
export const BERTH_LIGHT_RADIUS=18;
export const quayLights=ISLAND_IDS.map(id=>({id,water:ARCHIPELAGO[id].dock.water,eyes:[mooringEye(id,-1),mooringEye(id,1)]}));
export function berthActive(id:IslandId,boat:WorldPoint,afloat:boolean){
 const b=ARCHIPELAGO[id].dock.water;return afloat&&(boat.x-b.x)**2+(boat.z-b.z)**2<=BERTH_LIGHT_RADIUS**2+1e-9;
}
export const beaconFoot=towerAnchor(siteOf('lighthouse-center','lighthouse')!);
export const wrap=(r:number)=>Math.atan2(Math.sin(r),Math.cos(r));
export function bearing(from:WorldPoint,to:WorldPoint){return Math.atan2(to.x-from.x,from.z-to.z);}
export const horizonView={half:1.71,maxOffset:.70};
export function skylineYaw(boat:WorldPoint,helm:number){
 const landmark=bearing(boat,beaconFoot),bow=wrap(Math.PI-helm);
 // The viewing direction follows the value of the real helm, within a wide
 // sightline on the physical tower. No player or main movement camera rotation.
 // A smooth sinusoid avoids discontinuity for a perfectly opposite heading.
 return wrap(landmark-.52*Math.sin(landmark)+.18*Math.sin(bow-landmark));
}
export type Rect={x:number;y:number;w:number;h:number};
export interface EdgeMark{x:number;y:number;dx:number;dy:number}
/** Intersect the ray from the skiff with the usable close-water window. Draw
 * only when an actual berth shoulder is offscreen/under the skyline or HUD. */
export function berthEdge(h:{x:number;y:number},eyes:{x:number;y:number}[],w:number,t:number,phone:boolean):EdgeMark|null{
 const top=t*(phone?.35:.33),pad=phone?18:24;
 const excludes=phone?[{x:0,y:0,w:w*.254,h:t*.48},{x:w*.73,y:t*.55,w:w*.27,h:t*.43},{x:0,y:t*.65,w:w*.195,h:t*.32}]:[];
 const good=(x:number,y:number)=>x>=pad&&x<=w-pad&&y>=top&&y<=t-pad*1.85&&!excludes.some(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);
 if(eyes.every(e=>good(e.x,e.y)))return null;
 const mx=(eyes[0].x+eyes[1].x)*.5,mz=(eyes[0].y+eyes[1].y)*.5,dx=mx-h.x,dy=mz-h.y,n=Math.hypot(dx,dy);if(n<1)return null;
 const X=dx/n,Y=dy/n;let last=0;
 for(let q=0;q<n;q+=3){if(!good(h.x+q*X,h.y+q*Y))break;last=q;}
 return last>23?{x:h.x+X*Math.max(0,last-8),y:h.y+Y*Math.max(0,last-8),dx:X,dy:Y}:null;
}
