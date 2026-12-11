import type {SeaShot} from '../game/campaign-types.ts';
import {FIELD,RULE,WORLD,type GameState} from '../game/contract.ts';
import {floorLegal} from '../game/physics.ts';
import {makeInkPoints,type SkillInk} from './frame-ink.ts';
import {lanternGust} from './lantern-gust-ink.ts';

const trailReach=1.68, half=.057, margin=half+.027, floor=.042;
type Track={x:number;z:number;vx:number;vz:number;frame:number};

/** The track is only behind a living bolt, on ground it already traversed.
 * Clip the full width before a solid or the retreat/land boundary. */
export function lanternGustGroundRun(q:SeaShot,ux:number,uz:number,length:number,opened?:readonly string[]) {
 return groundRun(q,ux,uz,length,opened);
}

function groundRun(q:SeaShot,ux:number,uz:number,length:number,opened:readonly string[]|undefined,scratch?:{x:number;z:number}) {
 const limit=FIELD.arenaSafeX+margin;
 if(q.x<limit || !floorLegal('arena',q,margin))return 0;
 let reach=ux>0?Math.min(length,(q.x-limit)/ux):length;
 for(const c of WORLD.arena.covers){
  if(opened?.includes(c.id))continue;
  const x=c.x-q.x,z=c.z-q.z,along=-(x*ux+z*uz),R=c.r+margin;
  const side=x*uz-z*ux,det=R*R-side*side;
  if(det<0)continue;
  const chord=Math.sqrt(det);
  if(along+chord>=0)reach=Math.max(0,Math.min(reach,along-chord-.013));
 }
 const end=scratch??{x:0,z:0};
 end.x=q.x-ux*reach;end.z=q.z-uz*reach;
 if(floorLegal('arena',end,margin))return reach;
 let lo=0,hi=reach;
 for(let i=0;i<6;i++){
  const m=(lo+hi)*.5;end.x=q.x-ux*m;end.z=q.z-uz*m;
  if(floorLegal('arena',end,margin))lo=m;else hi=m;
 }
 return lo;
}

/** A small scuff behind each orb, not a replacement bolt or future danger beam.
 * Both paper facets use FieldFX's original depth-tested ink. The mantle or
 * the rocks may hide a segment; the exposed flown track still separates the fan. */
const TRACK_POOL_CAP=32;
export function createLanternGustTrails(){
 const track=new Map<number,Track>();
 const freeTracks:Track[]=Array.from({length:TRACK_POOL_CAP},()=>({x:0,z:0,vx:0,vz:0,frame:0}));
 // The hot path reuses one private clipping endpoint; no renderer or
 // projectile can retain it. Pooled Track records avoid per-shot allocations.
 const end={x:0,z:0};
 const points=makeInkPoints(6),{set:p}=points;
 let epoch=-1,tick=-1,frame=0;
 function releaseTrack(r:Track){
  r.frame=0;
  if(freeTracks.length<TRACK_POOL_CAP)freeTracks.push(r);
 }
 function acquireTrack():Track{
  if(freeTracks.length>0)return freeTracks.pop()!;
  const oldest=track.entries().next();
  if(!oldest.done){
   const [oldId,oldRec]=oldest.value;
   track.delete(oldId);
   return oldRec;
  }
  return {x:0,z:0,vx:0,vz:0,frame:0};
 }
 function reset(){
  for(const r of track.values())releaseTrack(r);
  track.clear();
 }
 function draw(ink:SkillInk,s:GameState){
  const j=s.journey;
  if(epoch!==s.epoch||s.tick<tick)reset();
  epoch=s.epoch;tick=s.tick;
  if(s.mode!=='arena'||j?.region!=='arena'||j.island!=='wind-lantern'||j.encounter!=='boss'||
     s.defeated||s.boss?.id!=='sea-lantern'||s.boss.hp<=0){reset();return}
  frame++;
  for(const q of j.projectiles){
   if(!lanternGust(q))continue;
   const speed=Math.hypot(q.vx,q.vz);
   if(!(speed>.1))continue;
   const ux=q.vx/speed,uz=q.vz/speed;
   let start=track.get(q.id);
   // shots() advances once before a newly emitted gust is published. Retain
   // that real first step, then grow from the first observed position only.
   if(!start){
    start=acquireTrack();
    start.x=q.x-q.vx/RULE.hz;start.z=q.z-q.vz/RULE.hz;start.vx=q.vx;start.vz=q.vz;start.frame=frame;
    track.set(q.id,start);
   }else if(start.vx!==q.vx||start.vz!==q.vz){
    start.x=q.x-q.vx/RULE.hz;start.z=q.z-q.vz/RULE.hz;start.vx=q.vx;start.vz=q.vz;start.frame=frame;
   }
   start.frame=frame;
   const travelled=(q.x-start.x)*ux+(q.z-start.z)*uz;
   const length=groundRun(q,ux,uz,Math.min(trailReach,travelled),s.openedCovers,end);
   if(length<.038)continue;
   const x=q.x-ux*length,z=q.z-uz*length;
   const tail=Math.min(half,length*.52),tip=tail*.40;
   const sx=-uz,sz=ux;
   points.rewind();
   const a=p(x+sx*tail,floor,z+sz*tail),b=p(x,floor,z),c=p(q.x,floor,q.z),
    d=p(q.x+sx*tip,floor,q.z+sz*tip),e=p(x-sx*tail*.63,floor,z-sz*tail*.63),
    f=p(q.x-sx*tip*.63,floor,q.z-sz*tip*.63);
   ink.quad(a,b,c,d,'#274d47',.94,.73);
   ink.quad(b,e,f,c,'#bd9a61',.88,.64);
  }
  for(const [id,r] of track)if(r.frame!==frame){track.delete(id);releaseTrack(r);}
 }
 return {draw,reset,get activeCount(){return track.size;},get capacity(){return TRACK_POOL_CAP;}};
}
