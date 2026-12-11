// Rendering only. The runway and the first physical thermal come from the same
// registered world sites used by the campaign. No second set of coordinates.
import type {GameState} from '../game/contract.ts';
import type {Journey} from '../game/campaign-types.ts';
import {GLIDE_RINGS, groundHeight, siteOf, type WorldPoint} from '../islands/world.ts';
const pad = siteOf('wind-lantern','updraft')!;
const ring = GLIDE_RINGS.find(s => s.order === 1)!;
const dx = ring.x - pad.x, dz = ring.z - pad.z;
export const cliffCourse = {
  pad, ring, length: Math.hypot(dx,dz),
  yaw: Math.atan2(dx,dz),        // Three child points forward along local +Z.
  clothAngle: Math.atan2(dz,dx), // Batched cloth is authored along local +X.
};
/** Which edge of the same paper spiral is sampled, in the course's +Z frame.
 * Rise is monotone; its axis leans seaward into the nose and first real hoop. */
export function cliffCurl(t:number,lane:number,out:{set:(x:number,y:number,z:number)=>unknown}){
 const a=2*Math.PI*(1.18*t+.08+lane*.50),r=.54-.14*t+.045*Math.sin(Math.PI*t);
 const co=Math.cos(a),si=Math.sin(a);
 out.set(r*co,.10+1.49*t+lane*.13,.16+.51*t+.96*r*si);
 return a;
}
export function smoothBand(value: number, inner: number, outer: number) {
  const u = Math.max(0,Math.min(1,(value-inner)/(outer-inner)));
  return u*u*(3-2*u);
}
export function distanceToRunway(h: WorldPoint) {return Math.hypot(h.x-pad.x,h.z-pad.z);}

type LaunchBook=Pick<Journey,'region'|'travel'|'island'|'skills'|'keys'>;
export const newCliffView=()=>({air:false,wasOnPad:false,wasGliding:false,lift:0,epoch:-1,padView:0,compose:0,rise:0});
/** A local camera pose only. Never writes to the book, the hero, or input. */
export function updateCliffView(q:ReturnType<typeof newCliffView>,j:LaunchBook|undefined|null,h:WorldPoint,epoch:number,dt:number){
  if(q.epoch!==epoch){q.epoch=epoch;q.air=false;q.wasOnPad=false;q.wasGliding=false;q.lift=0;}
  const ok=j?.island==='wind-lantern'&&j.keys.length>=5&&j.skills.includes('glide');
  const flying=!!ok&&j.travel==='glide',ground=!!ok&&j.region==='land'&&j.travel==='foot';
  const d=ground||flying?distanceToRunway(h):Infinity;
  // Rise only following a real departure here. Flying PAST the site cannot
  // reacquire the takeoff camera. Do not let an imported epoch inherit it.
  if(!flying)q.air=false;
  else if(!q.wasGliding)q.air=q.wasOnPad&&d<=cliffCourse.pad.reach+.4;
  q.wasGliding=flying;
  q.wasOnPad=ground&&d<=cliffCourse.pad.reach+.28;
  q.padView=ground?1-smoothBand(d,cliffCourse.pad.reach+.28,4.7):0;
  q.compose=Math.max(q.padView,q.air?1-smoothBand(d,0,cliffCourse.length):0);
  const goal=q.air?1-smoothBand(d,cliffCourse.length,cliffCourse.length+10):0;
  q.lift+=(goal-q.lift)*(1-Math.exp(-Math.min(.15,dt)*3.45));
  q.rise=smoothBand(q.lift,0,1);
  return q;
}


// Ground takeoff uses the original wing's GPU fold pose in reverse. Follow the true launch
// receipt, so saves, four-seal rolls, ordinary flight, and deck catches never replay it.
export function cliffHeldUnfold(s:GameState){
  if(s.journey?.travel!=='glide'||s.journey.island!=='wind-lantern')return null;
  for(let i=s.events.length-1;i>=0;i--){
    const e=s.events[i],age=s.tick-e.tick;
    if(e.epoch!==s.epoch||age>13)return null;
    if(e.kind!=='glide-start'&&e.kind!=='glide-end')continue;
    if(e.kind!=='glide-start'||e.sourceId!=='wind-cliff-held-launch'||age<0)return null;
    const spread=smoothBand(age,0,12);
    const lift=smoothBand(age+2,0,15);
    return {fold:1-spread,offsetY:(groundHeight('wind-lantern',e)-e.y)*(1-lift)};
  }
  return null;
}
