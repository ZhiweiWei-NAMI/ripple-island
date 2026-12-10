import { Quaternion, Ray, Vector3 } from 'three';
import { ARCHIPELAGO, type WorldSite } from '../islands/world.ts';
import { chimeBody } from '../islands/world-data/chime-layout.ts';
import { CHIME_CAST, chimeEnergy, chimeSwing } from '../islands/world-data/chime-cast.ts';
import { ORDINARY_CUT, ordinaryGrip, ordinaryInFront, ordinarySliceAge, ordinarySliceCount, ordinarySteel, steelPoint } from './ordinary-geometry.ts';
import type { Feedback, GameState, Pawn } from './contract.ts';

type Point={x:number;y:number;z:number};
export type ChimeBladeContact={site:WorldSite;point:Point;hilt:Point;age:number};
const sites=ARCHIPELAGO['purple-bell'].sites.filter(p=>p.kind==='puzzle'&&(p.order===1||p.order===2||p.order===3));
const instruments=sites.map(site=>({site,...chimeBody(site,site.order as 1|2|3)}));
const N=CHIME_CAST.sides;
const vertices=CHIME_CAST.heights.map((y,k)=>Array.from({length:N},(_,j)=>{
 const a=CHIME_CAST.seam+2*Math.PI*j/N,r=CHIME_CAST.radii[k];
 return new Vector3(r*Math.cos(a),y-1.09,r*Math.sin(a)); // relative to suspension joint
}));
// Same ten-sided, open-bottom assembly as the actual casts. No stand, wire,
// invisible filled base, E radius or audio emitter participates in a cut.
const triangles:Vector3[][]=[];
for(let k=1;k<vertices.length;k++)for(let j=0;j<N;j++){
 const next=(j+1)%N,a=vertices[k-1],b=vertices[k];triangles.push([a[j],a[next],b[next]],[a[j],b[next],b[j]]);
}
const cap=vertices.at(-1)!.slice().reverse();for(let j=1;j<N-1;j++)triangles.push([cap[0],cap[j],cap[j+1]]);
function playingField(s:GameState){const j=s.journey;return j?.island==='purple-bell'&&j.region==='land'&&j.travel==='foot'&&!j.transition;}
const radius=ORDINARY_CUT.radius;
/** A real raised guard on a nearby, facing ordinary cut, not a lock-on hit.
 * Swing yaw, size and active frames remain unchanged; no lateral adjustment.
 * The centreline still has to cross a physical bronze face later in the action. */
export function chimeGripLift(s:GameState,h:Pawn){
 if(!playingField(s))return;
 let best=Infinity,aim:typeof instruments[number]|undefined;
 for(const b of instruments){
  const dx=b.x-h.x,dz=b.z-h.z,d=Math.hypot(dx,dz);
  if(d>ORDINARY_CUT.hilt+radius+.35*b.scale||d<.01)continue;
  const dot=(dx*Math.sin(h.attackYaw)+dz*Math.cos(h.attackYaw))/d;
  if(dot<.34)continue;
  const score=(1-dot)+d*.14;if(score<best){best=score;aim=b;}
 }
 if(aim)return Math.max(0,Math.min(.23,aim.rim+.024-h.y-ordinaryGrip(8)));
}
const axis=new Vector3(...CHIME_CAST.axis).normalize(),rotation=new Quaternion(),ray=new Ray(),hit=new Vector3();
/** Intersect the actual moving metal on the normal sword's active sub-sweeps.
 * Visit substeps chronologically, then choose the nearest finite metal surface on
 * that ray, not the expected note, nearest E site, or the index in the rack. */
export function sweepChime(s:GameState,h:Pawn,age:number):ChimeBladeContact|undefined{
 if(!playingField(s)||!h.normalCut||age<ORDINARY_CUT.activeFirst||age>ORDINARY_CUT.activeLast)return;
 if(!instruments.some(b=>(b.x-h.x)**2+(b.z-h.z)**2<2.55**2))return;
 const near=instruments.filter(b=>ordinaryInFront(h,b)&&Math.hypot(b.x-h.x,b.z-h.z)<ORDINARY_CUT.hilt+radius+.55*b.scale);
 const poses=near.map(b=>{
  let e:Feedback|undefined;for(let i=s.events.length-1;i>=0;i--){const q=s.events[i];
   if(q.epoch===s.epoch&&q.targetId===b.site.id&&(q.kind==='chime-strike'||q.kind==='chime-recall')){e=q;break;}
  }
  return {b,e};
 });
 for(let i=ordinarySliceCount(age)-1;i>=0;i--){
  const at=ordinarySliceAge(age,i),l=ordinarySteel(h,at);let nearest=Infinity,site:WorldSite|undefined;
  for(const {b,e} of poses){
   const time=e?s.tick-e.tick+(at-age):-1,energy=e?chimeEnergy(b.scale,time,e.kind==='chime-recall',e.nx<-.12?-1:1):0;
   rotation.setFromAxisAngle(axis,-chimeSwing(b.scale,time,energy));
   ray.origin.set(l.x-b.x,l.y-b.crown,l.z-b.z).applyQuaternion(rotation).multiplyScalar(1/b.scale);
   ray.direction.set(l.dx,l.dy,l.dz).applyQuaternion(rotation);
   for(const [v,w,u] of triangles){
    if(!ray.intersectTriangle(v,w,u,false,hit))continue;
    const span=hit.distanceTo(ray.origin)*b.scale;
    if(span<=radius+1e-8&&span<nearest){nearest=span;site=b.site;}
   }
  }
  if(site)return {site,point:steelPoint(l,nearest),hilt:{x:l.x,y:l.y,z:l.z},age:at};
 }
}
