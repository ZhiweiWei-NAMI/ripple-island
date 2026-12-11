import type {GameState} from './contract.ts';
import {siteOf,towerAnchor} from '../islands/world.ts';
const s=siteOf('wind-lantern','puzzle')!;
const live=new WeakMap<GameState,{epoch:number;start:number}>();
export const seatVane={x:s.x-.53,z:s.z+.12,yaw:Math.PI};
export const VANE_LATCH=41,VANE_END=59;
export function startVane(st:GameState){live.set(st,{epoch:st.epoch,start:st.tick});}
export function vaneAge(st:GameState){const v=live.get(st),j=st.journey;if(!v||v.epoch!==st.epoch||j?.region!=='land'||j.island!=='wind-lantern'||j.travel!=='foot')return -1;const age=st.tick-v.start;return age>=0&&age<=VANE_END?age:-1;}
export const easeVane=(a:number)=>{a=Math.max(0,Math.min(1,a));return a*a*(3-2*a)};
// The short, gilt arrow end points along the arm toward the actual receiver.
const receiver=towerAnchor(siteOf('lighthouse-center','lighthouse')!);
export const calibratedYaw=Math.atan2(receiver.x-(s.x+.10),receiver.z-(s.z-.079))-Math.atan2(-1.12,.16);
export const vaneTurn=(age:number)=>calibratedYaw+.95*(1-easeVane((age-19)/(VANE_LATCH-19)));
export const vanePivot=[.10,1.126,-.079] as const;
// Hold the near shoulder of the timber with the fingers, rather than
// centring the wrist inside the shaft where the wood and cuff hide the hand.
export function vaneGrip(age:number){const d=vaneTurn(age),x=-.215,z=.027;return {x:s.x+vanePivot[0]+x*Math.cos(d)+z*Math.sin(d),y:vanePivot[1]-.092,z:s.z+vanePivot[2]-x*Math.sin(d)+z*Math.cos(d)+.054};}
// Short right-shoulder camera reveal while movement is already owned by the lever.
export function vaneCameraWeight(age:number){return age<0?0:easeVane(age/17)*(1-easeVane((age-43)/17));}
export const VANE_CAMERA_YAW=25*Math.PI/180;
export const VANE_CANOPY_ROLL=-.32;
