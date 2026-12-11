import type {SeaShot} from '../game/campaign-types.ts';
import {FIELD,RULE,WORLD,type GameState} from '../game/contract.ts';
import {floorLegal} from '../game/physics.ts';
import {makeInkPoints,type SkillInk} from './frame-ink.ts';
import {lanternGust,LANTERN_GUST_EDGE} from './lantern-gust-ink.ts';

const trailReach=1.68, half=.057, margin=half+.027, floor=.042;
export const LANTERN_GUST_TRAIL_POOL_CAPACITY=32;
export const WIND_COMBAT_INK_PALETTE=[
 '#274d47','#bd9a61',LANTERN_GUST_EDGE,'#a8c4b3','#687e71',
 '#99ccc3','#54898b','#8c653e','#f0c789',
] as const;

type TrackSlot={active:boolean;id:number;x:number;z:number;vx:number;vz:number;frame:number};
export interface LanternGustPoolStats{
 readonly capacity:number;
 readonly active:number;
 readonly peakActive:number;
 readonly drawn:number;
 readonly recycled:number;
 readonly throttled:number;
 readonly resets:number;
}

/** Prewarm all Wind Lantern combat hex hues into the shared ink palette before frame 1. */
export function prewarmWindCombatPalette(palette:(hex:string)=>unknown){
 for(const hex of WIND_COMBAT_INK_PALETTE)palette(hex);
}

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
 * Both paper facets use FieldFX's original depth-tested ink. Uses a fixed-capacity
 * pre-allocated slot pool so 5-gust fans and high-pressure waves never allocate
 * per-shot Track objects or grow unboundedly in the combat hot path. */
export function createLanternGustTrails(capacity=LANTERN_GUST_TRAIL_POOL_CAPACITY){
 const cap=Math.max(5,Math.floor(capacity));
 const pool:TrackSlot[]=Array.from({length:cap},()=>({active:false,id:-1,x:0,z:0,vx:0,vz:0,frame:0}));
 const end={x:0,z:0};
 const points=makeInkPoints(6),{set:p}=points;
 let epoch=-1,tick=-1,frame=0;
 let activeCount=0,peakActive=0,drawn=0,recycled=0,throttled=0,resets=0;

 function reset(){
  for(let i=0;i<cap;i++){
   const slot=pool[i];
   slot.active=false;slot.id=-1;slot.x=0;slot.z=0;slot.vx=0;slot.vz=0;slot.frame=0;
  }
  activeCount=0;
  resets++;
 }

 function prewarm(){
  points.rewind();
  for(let i=0;i<6;i++)p(0,floor,0);
  points.rewind();
  end.x=0;end.z=0;
 }

 function draw(ink:SkillInk,s:GameState){
  const j=s.journey;
  if(epoch!==s.epoch||s.tick<tick)reset();
  epoch=s.epoch;tick=s.tick;
  if(s.mode!=='arena'||j?.region!=='arena'||j.island!=='wind-lantern'||j.encounter!=='boss'||
     s.defeated||s.boss?.id!=='sea-lantern'||s.boss.hp<=0){
   if(activeCount>0)reset();
   return;
  }
  frame++;
  for(const q of j.projectiles){
   if(!lanternGust(q))continue;
   const speed=Math.hypot(q.vx,q.vz);
   if(!(speed>.1))continue;
   const ux=q.vx/speed,uz=q.vz/speed;
   let slot:TrackSlot|null=null,freeIdx=-1,staleIdx=-1;
   for(let i=0;i<cap;i++){
    const cand=pool[i];
    if(cand.active){
     if(cand.id===q.id){slot=cand;break;}
     if(staleIdx<0&&cand.frame!==frame)staleIdx=i;
    }else if(freeIdx<0){
     freeIdx=i;
    }
   }
   // shots() advances once before a newly emitted gust is published. Retain
   // that real first step, then grow from the first observed position only.
   if(!slot){
    if(freeIdx>=0){
     slot=pool[freeIdx];
     slot.active=true;
     activeCount++;
     if(activeCount>peakActive)peakActive=activeCount;
    }else if(staleIdx>=0){
     slot=pool[staleIdx];
     recycled++;
    }else{
     throttled++;
     continue;
    }
    slot.id=q.id;
    slot.x=q.x-q.vx/RULE.hz;slot.z=q.z-q.vz/RULE.hz;
    slot.vx=q.vx;slot.vz=q.vz;
   }else if(slot.vx!==q.vx||slot.vz!==q.vz){
    slot.x=q.x-q.vx/RULE.hz;slot.z=q.z-q.vz/RULE.hz;
    slot.vx=q.vx;slot.vz=q.vz;
   }
   slot.frame=frame;
   const travelled=(q.x-slot.x)*ux+(q.z-slot.z)*uz;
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
   drawn++;
  }
  for(let i=0;i<cap;i++){
   const slot=pool[i];
   if(slot.active&&slot.frame!==frame){
    slot.active=false;slot.id=-1;activeCount--;
   }
  }
 }

 function stats():LanternGustPoolStats{
  return {capacity:cap,active:activeCount,peakActive,drawn,recycled,throttled,resets};
 }

 prewarm();
 return {draw,reset,prewarm,stats};
}
