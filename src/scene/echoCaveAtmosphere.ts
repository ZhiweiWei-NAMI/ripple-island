import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import type {IslandId} from '../islands/contract.ts';
import {ARCHIPELAGO,dist,type WorldPoint} from '../islands/world.ts';
import {openDay} from './daylight-palette.ts';

const MOON_SHELL=ARCHIPELAGO['moon-shell'];
const ECHO_CAVE_ROOM=MOON_SHELL.rooms.find(r=>r.id==='echo-cave')!;

/** Spatial envelope around Moon Shell Island's echo-cave room.
 * Full interior atmosphere within innerRadius; feathered smoothstep out to outerRadius. */
export const ECHO_CAVE_ZONE=Object.freeze({
 island:'moon-shell' as const,
 roomId:'echo-cave' as const,
 center:Object.freeze({x:ECHO_CAVE_ROOM.at.x,z:ECHO_CAVE_ROOM.at.z}),
 roomRadius:ECHO_CAVE_ROOM.r,
 innerRadius:ECHO_CAVE_ROOM.r*.72,
 outerRadius:ECHO_CAVE_ROOM.r+1.15,
});

/** Lighting & pale-cyan pearlescent wall palette inside the echo-cave (mix = 1). */
export const ECHO_CAVE_LIGHTING=Object.freeze({
 sky:'#8fb0b6',
 mist:'#85a7ae',
 fill:'#bfd8dc',
 bounce:'#5f8a92',
 sun:'#cfe4e6',
 edge:'#9ce6e2',
 fillPower:.86,
 keyPower:1.18,
 edgePower:.42,
 wallEmissive:'#8fe8df',
 wallEmissiveIntensity:.38,
});

export const OUTDOOR_EDGE_POWER=.56;
export const ECHO_CAVE_SMOOTH_TAU=.35;

export interface EchoCaveAtmosphereSample{
 readonly mix:number;
 readonly sky:string;
 readonly mist:string;
 readonly fill:string;
 readonly bounce:string;
 readonly sun:string;
 readonly edge:string;
 readonly fillPower:number;
 readonly keyPower:number;
 readonly edgePower:number;
 readonly wallEmissive:string;
 readonly wallEmissiveIntensity:number;
}

const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smoothstep=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;

const cA=new T.Color(),cB=new T.Color();
function lerpHex(fromHex:string,toHex:string,t:number):string{
 if(t<=0)return fromHex;
 if(t>=1)return toHex;
 cA.set(fromHex);
 cB.set(toHex);
 return '#'+cA.lerp(cB,t).getHexString();
}

/** Pure spatial blend factor in [0, 1] for Moon Shell Island's echo-cave.
 * Returns 0 on all other islands, at sea, in arenas, while sailing/gliding, or on invalid coordinates. */
export function echoCaveBlendAt(
 island:IslandId|null|undefined,
 p:WorldPoint,
 region:'land'|'sea'|'arena'='land',
 travel:'foot'|'boat'|'glide'='foot'
):number{
 if(island!=='moon-shell'||region!=='land'||travel!=='foot')return 0;
 if(!Number.isFinite(p.x)||!Number.isFinite(p.z))return 0;
 const d=dist(p,ECHO_CAVE_ZONE.center);
 if(d<=ECHO_CAVE_ZONE.innerRadius)return 1;
 if(d>=ECHO_CAVE_ZONE.outerRadius)return 0;
 return smoothstep((ECHO_CAVE_ZONE.outerRadius-d)/(ECHO_CAVE_ZONE.outerRadius-ECHO_CAVE_ZONE.innerRadius));
}

/** Authoritative echo-cave blend weight from live GameState. */
export function echoCaveWeight(s:GameState):number{
 const j=s.journey;
 if(!j)return 0;
 return echoCaveBlendAt(j.island,s.hero,j.region,j.travel);
}

/** Exponentially smooths the echo-cave atmosphere mix without overshoot. */
export function stepEchoCaveMix(current:number,target:number,dt:number,tau=ECHO_CAVE_SMOOTH_TAU):number{
 const cur=clamp(Number.isFinite(current)?current:0);
 const dst=clamp(Number.isFinite(target)?target:0);
 if(!(dt>0)||!Number.isFinite(dt))return cur;
 const alpha=1-Math.exp(-Math.min(dt,.25)/Math.max(.02,tau));
 const next=cur+(dst-cur)*alpha;
 return Math.abs(dst-next)<1e-4?dst:next;
}

/** Samples interpolated scene lighting and pale-cyan pearlescent wall emissive glow for mix in [0, 1]. */
export function sampleEchoCaveAtmosphere(mix:number):EchoCaveAtmosphereSample{
 const t=clamp(Number.isFinite(mix)?mix:0);
 return {
  mix:t,
  sky:lerpHex(openDay.sky,ECHO_CAVE_LIGHTING.sky,t),
  mist:lerpHex(openDay.mist,ECHO_CAVE_LIGHTING.mist,t),
  fill:lerpHex(openDay.fill,ECHO_CAVE_LIGHTING.fill,t),
  bounce:lerpHex(openDay.bounce,ECHO_CAVE_LIGHTING.bounce,t),
  sun:lerpHex(openDay.sun,ECHO_CAVE_LIGHTING.sun,t),
  edge:lerpHex(openDay.edge,ECHO_CAVE_LIGHTING.edge,t),
  fillPower:lerp(openDay.fillPower,ECHO_CAVE_LIGHTING.fillPower,t),
  keyPower:lerp(openDay.keyPower,ECHO_CAVE_LIGHTING.keyPower,t),
  edgePower:lerp(OUTDOOR_EDGE_POWER,ECHO_CAVE_LIGHTING.edgePower,t),
  wallEmissive:ECHO_CAVE_LIGHTING.wallEmissive,
  wallEmissiveIntensity:lerp(0,ECHO_CAVE_LIGHTING.wallEmissiveIntensity,t),
 };
}

/** Subtle pearlescent shimmer modulation for cave walls when inside the cave; strictly 0 outdoors. */
export function echoCaveWallGlowIntensity(mix:number,elapsed:number):number{
 const base=sampleEchoCaveAtmosphere(mix).wallEmissiveIntensity;
 if(base<=0)return 0;
 return base*(1+.08*Math.sin(elapsed*1.45));
}
