import type {SeaShot} from '../game/campaign-types.ts';
import type {CombatCue,GameState,Pawn} from '../game/contract.ts';
import {ink01} from './warning-rim.ts';

/** Projection only: a seal-boss's real round landing cue, never the island's
 * ambient gust, practice fight, an old action, or a sweep's fan. */
export function lanternSlamCue(s:GameState,who:Pawn|null,q:CombatCue|null) {
 const j=s.journey;
 return s.mode==='arena'&&j?.region==='arena'&&j.island==='wind-lantern'&&j.encounter==='boss'&&
  !!who&&who===s.boss&&who.id==='sea-lantern'&&who.hp>0&&(who.phase==='windup'||who.phase==='active')&&
  q===s.cue&&q?.kind==='slam'&&!q.lane;
}
export function lanternGust(q:SeaShot) {
 return q.ttl>0&&q.kind==='gust'&&q.source==='sea-lantern'&&!q.reflected;
}
export const LANTERN_GUST_EDGE='#2b504c';
export const LANTERN_GUST_FAN_OFFSETS=[-0.65,-0.29,0,0.29,0.65] as const;
export const LANTERN_GUST_MAX_ALPHA=0.95;

/** Use the existing committed cue's progress, including flight time. Motion
 * safe mode keeps both paper cuts in place and still deposits the dark ink. */
export function chargeLanternSwirl(p:number,yaw:number,calm:boolean,out:{set:(ink:number,turn:number)=>unknown}) {
 p=ink01(p);
 const f=p*p*(3-2*p);
 out.set(.32+.54*f,Math.PI*.5-yaw+(calm?0:1.24*f));
}

export const lanternSwirlGLSL=/* glsl */`
float lanternPaperCurl(vec2 at,float len,float radius,float turn,float aa) {
 float r=len/radius;
 // Two opposite open strips. Both taper well inside the existing paper seam.
 if(r<=.14||r>=.84)return 0.;
 float taper=smoothstep(.14,.27,r)*(1.-smoothstep(.71,.84,r));
 float gap=len*abs(sin(atan(at.y,at.x)-turn-4.44*r));
 float width=mix(.022,.047,taper);
 return taper*(1.-smoothstep(width*.48,width+aa,gap));
}
`;
