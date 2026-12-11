import type {SeaShot} from '../game/campaign-types.ts';
import {FIELD,RULE,WORLD,type GameState} from '../game/contract.ts';
import {floorLegal} from '../game/physics.ts';
import {makeInkPoints,type SkillInk} from './frame-ink.ts';
import {lanternGust} from './lantern-gust-ink.ts';

const trailReach=1.68, half=.057, margin=half+.027, floor=.042;
export const LANTERN_GUST_TRAIL_POOL_CAPACITY=24;
export type LanternGustTrackSlot={
 active:boolean;
 id:number;
 x:number;
 z:number;
 vx:number;
 vz:number;
 frame:number;
};
const scratchEnd={x:0,z:0};

/** The track is only behind a living bolt, on ground it already traversed.
 * Clip the full width before a solid or the retreat/land boundary. */
export function lanternGustGroundRun(q:SeaShot,ux:number,uz:number,length:number,opened?:readonly string[]) {
 const limit=FIELD.arenaSafeX+margin;
 if(q.x<limit || !floorLegal('arena',q,margin))return 0;
 let reach=ux>0?Math.min(length,(q.x-limit)/ux):length;
 const covers=WORLD.arena.covers;
 const hasOpened=!!opened&&opened.length>0;
 for(let ci=0;ci<covers.length;ci++){
  const c=covers[ci];
  if(hasOpened&&opened!.includes(c.id))continue;
  const x=c.x-q.x,z=c.z-q.z,along=-(x*ux+z*uz),R=c.r+margin;
  const side=x*uz-z*ux,det=R*R-side*side;
  if(det<0)continue;
  const chord=Math.sqrt(det);
  if(along+chord>=0)reach=Math.max(0,Math.min(reach,along-chord-.013));
 }
 scratchEnd.x=q.x-ux*reach;
 scratchEnd.z=q.z-uz*reach;
 if(floorLegal('arena',scratchEnd,margin))return reach;
 let lo=0,hi=reach;
 for(let i=0;i<6;i++){
  const m=(lo+hi)*.5;
  scratchEnd.x=q.x-ux*m;
  scratchEnd.z=q.z-uz*m;
  if(floorLegal('arena',scratchEnd,margin))lo=m;else hi=m;
 }
 return lo;
}

/** A small scuff behind each orb, not a replacement bolt or future danger beam.
 * Both paper facets use FieldFX's original depth-tested ink. The mantle or
 * the rocks may hide a segment; the exposed flown track still separates the fan.
 * Preallocates a fixed-capacity slot table for zero per-frame heap allocations. */
export function createLanternGustTrails(capacity=LANTERN_GUST_TRAIL_POOL_CAPACITY){
 const cap=Math.max(5,capacity|0);
 const slots:LanternGustTrackSlot[]=Array.from({length:cap},()=>({
  active:false,id:-1,x:0,z:0,vx:0,vz:0,frame:0,
 }));
 const points=makeInkPoints(6),{set:p}=points;
 let epoch=-1,tick=-1,frame=0,activeCount=0;

 function clear(){
  if(activeCount===0){
   for(let i=0;i<cap;i++){if(slots[i].active){slots[i].active=false;slots[i].id=-1;}}
   return;
  }
  for(let i=0;i<cap;i++){
   slots[i].active=false;
   slots[i].id=-1;
   slots[i].frame=0;
  }
  activeCount=0;
 }

 function acquireSlot(id:number,x:number,z:number,vx:number,vz:number):LanternGustTrackSlot{
  let freeIdx=-1,staleIdx=-1,staleFrame=Infinity,oldestIdx=0,oldestFrame=Infinity;
  for(let i=0;i<cap;i++){
   const s=slots[i];
   if(s.active&&s.id===id){
    if(s.vx!==vx||s.vz!==vz){
     s.x=x-vx/RULE.hz;
     s.z=z-vz/RULE.hz;
     s.vx=vx;
     s.vz=vz;
    }
    s.frame=frame;
    return s;
   }
   if(!s.active){
    if(freeIdx<0)freeIdx=i;
   }else{
    if(s.frame!==frame&&s.frame<staleFrame){staleFrame=s.frame;staleIdx=i;}
    if(s.frame<oldestFrame){oldestFrame=s.frame;oldestIdx=i;}
   }
  }
  const idx=freeIdx>=0?freeIdx:staleIdx>=0?staleIdx:oldestIdx;
  const target=slots[idx];
  if(!target.active)activeCount++;
  target.active=true;
  target.id=id;
  target.x=x-vx/RULE.hz;
  target.z=z-vz/RULE.hz;
  target.vx=vx;
  target.vz=vz;
  target.frame=frame;
  return target;
 }

 function draw(ink:SkillInk,s:GameState){
  const j=s.journey;
  if(epoch!==s.epoch||s.tick<tick)clear();
  epoch=s.epoch;tick=s.tick;
  if(s.mode!=='arena'||j?.region!=='arena'||j.island!=='wind-lantern'||j.encounter!=='boss'||
     s.defeated||s.boss?.id!=='sea-lantern'||s.boss.hp<=0){
   clear();
   return;
  }
  frame++;
  const projectiles=j.projectiles;
  for(let qi=0;qi<projectiles.length;qi++){
   const q=projectiles[qi];
   if(!lanternGust(q))continue;
   const speed=Math.hypot(q.vx,q.vz);
   if(!(speed>.1))continue;
   const ux=q.vx/speed,uz=q.vz/speed;
   // shots() advances once before a newly emitted gust is published. Retain
   // that real first step, then grow from the first observed position only.
   const start=acquireSlot(q.id,q.x,q.z,q.vx,q.vz);
   const travelled=(q.x-start.x)*ux+(q.z-start.z)*uz;
   const length=lanternGustGroundRun(q,ux,uz,Math.min(trailReach,travelled),s.openedCovers);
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
  let live=0;
  for(let i=0;i<cap;i++){
   const r=slots[i];
   if(r.active){
    if(r.frame!==frame){r.active=false;r.id=-1;}
    else live++;
   }
  }
  activeCount=live;
 }

 return {
  draw,
  clear,
  get activeCount(){return activeCount;},
  get capacity(){return cap;},
  slots:slots as readonly Readonly<LanternGustTrackSlot>[],
 };
}
