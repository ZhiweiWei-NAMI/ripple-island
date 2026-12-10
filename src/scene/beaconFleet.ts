import type { GameState } from "../game/contract.ts";
import { ARCHIPELAGO } from "../islands/world.ts";
import {lampHead,lampTop} from "./beaconLensSite.ts";

const quay = ARCHIPELAGO["lighthouse-center"].dock;
const fx = Math.sin(quay.yaw), fz = Math.cos(quay.yaw);
const sat = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => { const u = sat(v); return u*u*(3-2*u); };
const lastArrival = 6.70;
const lookHold = lastArrival + .75, lookEnd = lookHold + 1.35;

// Each curve is authored in the real quay's along/across axes. The five
// slips are unchanged; the starboard leader rounds the headland first.
// Last handle points straight out of its own slip so no boat slides in sideways.
export const redSailLanes = Array.from({length:5}, (_,i) => {
  const order=4-i, f=2.74+.39*(i%2), side=.96+(i-2)*.79, L=6.8+.32*order, K=3+.50*order;
  return {
    at:.66+.33*order, duration:4+.18*order,
    a:[side-K,f+L], b:[side-K+2.12+.30*order, f+L+.34+.10*i],
    c:[side, f+1.65+.12*i], d:[side,f],
  };
});

type BoatPose = { x:number; z:number; yaw:number };
const moored = redSailLanes.map(l=>({
  x:quay.water.x+fx*l.d[1]+fz*l.d[0], z:quay.water.z+fz*l.d[1]-fx*l.d[0],
  yaw:quay.yaw+Math.PI,
}));

/** Write into a retained scratch pose. No scene rebuilds, tweens or per-frame vectors. */
export function redSailPose(i:number, age:number, out:BoatPose) {
  const l=redSailLanes[i];
  if(age>=l.at+l.duration) { const m=moored[i]; out.x=m.x;out.z=m.z;out.yaw=m.yaw;return out; }
  const u=smooth((age-l.at)/l.duration), q=1-u, qa=q*q*q, qb=3*q*q*u, qc=3*q*u*u, qd=u*u*u;
  const side=qa*l.a[0]+qb*l.b[0]+qc*l.c[0]+qd*l.d[0],
        fore=qa*l.a[1]+qb*l.b[1]+qc*l.c[1]+qd*l.d[1];
  const ds=q*q*(l.b[0]-l.a[0])+2*q*u*(l.c[0]-l.b[0])+u*u*(l.d[0]-l.c[0]),
        df=q*q*(l.b[1]-l.a[1])+2*q*u*(l.c[1]-l.b[1])+u*u*(l.d[1]-l.c[1]);
  out.x=quay.water.x+fx*fore+fz*side;out.z=quay.water.z+fz*fore-fx*side;
  out.yaw=quay.yaw+Math.atan2(ds,df);return out;
}

type Cue = { epoch:number; tail:number; tick:number; hx:number; hz:number; released:boolean };
const receipts=new WeakMap<GameState,Cue>();
function cue(s:GameState):Cue|null {
  const j=s.journey;
  if(!j||j.ending==="unlit"||j.island!=="lighthouse-center"||s.mode==="arena")return null;
  let a=receipts.get(s);
  if(!a || a.epoch!==s.epoch) {
    a={epoch:s.epoch,tail:-1,tick:-1,hx:0,hz:0,released:false};receipts.set(s,a);
  }
  if(a.tick<0) {
    // Real E emits 'ending'. A lit diary, revisiting a port, postcard choice
    // and a repeated E never do. An epoch change clears the game event buffer.
    const tail=s.events.length?s.events[s.events.length-1].id:-1;
    if(a.tail!==tail) {
      a.tail=tail;
      for(let i=s.events.length-1;i>=0;i--) {
        const e=s.events[i];
        if(e.epoch===s.epoch&&e.kind==="ending"&&e.source==="hero"&&e.target==="world") {
          a.tick=e.tick;a.hx=s.hero.x;a.hz=s.hero.z;break;
        }
      }
    }
  }
  return a.tick>=0&&s.tick>=a.tick?a:null;
}
export function redSailAge(s:GameState):number {
  const c=cue(s);return c?(s.tick-c.tick)/60:Infinity;
}

const left:BoatPose={x:0,z:0,yaw:0},right:BoatPose={x:0,z:0,yaw:0};
/** This modifies only the normal follow-camera's requested centre/width.
 * The same projection, controls, camera angle and normal damping remain in charge. */
export function harbourLook(s:GameState,focus:{x:number;y:number;z:number},width:number,aspect:number,reduced:boolean) {
  const j=s.journey;
  if(!j||j.region!=="land"||j.travel!=="foot"||j.transition||s.mode==="arena")return width;
  const c=cue(s);if(!c||c.released)return width;
  const age=(s.tick-c.tick)/60;
  if(age>=lookEnd)return width;
  // Walking off is always a choice. Never pull the camera back to the fleet
  // after the player has left the viewing spot, even if they double back.
  const walked=Math.hypot(s.hero.x-c.hx,s.hero.z-c.hz);
  if(walked>=1.7){c.released=true;return width;}
  const w=smooth(age/.88)*(1-smooth((age-lookHold)/(lookEnd-lookHold)))*(1-smooth((walked-.42)/1.28));
  if(!w)return width;
  // Track the ends of the real fan, not a timer-driven sweep through empty sea.
  // Reduced motion has a single fixed, wider harbour framing instead of tracking.
  redSailPose(0,reduced?2.8:age,left);redSailPose(4,reduced?2.8:age,right);
  const px=(left.x+right.x)*.5;
  // Fit the standing child's head and the furthest real hull in the native
  // orthographic up axis. This keeps the port attached to the lighthouse,
  // with space above the hero and below the boats for the touch HUD.
  const upY=.80559, upZ=.59248, cameraY=.07;
  // The tower is taller than the observer. Include its physical lantern and
  // nearest eave in the existing harbour composition without moving a boat.
  const high=Math.max(upY*(s.hero.y+1.75)-upZ*s.hero.z,upY*(lampTop+.50)-upZ*(lampHead.z-.55)), low=upY*(-.72)-upZ*(Math.max(left.z,right.z)+.50);
  const centerZ=(upY*cameraY-(low+.46*(high-low)))/upZ;
  const centerX=px+(s.hero.x-px)*.36;
  const spread=Math.abs(s.hero.x-px);
  const ww=Math.max(reduced?23:15.6, spread*1.45+6.0, aspect*Math.max(8.15,(high-low)/.75));
  focus.x+=(centerX-focus.x)*w;focus.y+=(.07-focus.y)*w;focus.z+=(centerZ-focus.z)*w;
  return width+(ww-width)*w;
}
