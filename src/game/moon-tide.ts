import type {GameState} from './contract.ts';
import {groundHeight,siteOf} from '../islands/world.ts';
import {
 MOON_SLUICE_FRAMES,
 MOON_SLUICE_SOURCE,
 MOON_SLUICE_TARGET,
 moonDrain,
} from './moon-sluice.ts';

export const MOON_TIDE_PERIOD=220;
export const MOON_TIDE_EBB_TICKS=118;
export const MOON_POOL_BAKED_OFFSET=0.026;

/** Relative basin water heights above Moon Shell tide-maze floor (metres). */
export const MOON_WATER_DRY_OFFSET=0;
export const MOON_WATER_LOW_OFFSET=0.014;
export const MOON_WATER_HIGH_OFFSET=0.052;
export const MOON_WATER_MID_OFFSET=(MOON_WATER_LOW_OFFSET+MOON_WATER_HIGH_OFFSET)*0.5;

/** Tide gauge float local Y positions on the staff (metres). */
export const MOON_FLOAT_DRY_Y=0.120;
export const MOON_FLOAT_LOW_Y=0.156;
export const MOON_FLOAT_HIGH_Y=0.540;

/** Sluice throat water local Y offsets in MoonTideBridge (metres). */
export const MOON_THROAT_DRY_Y=-0.030;
export const MOON_THROAT_LOW_Y=-0.003;
export const MOON_THROAT_HIGH_Y=0.011;

const TAU=Math.PI*2;
const OMEGA=TAU/MOON_TIDE_PERIOD;
const EBB_BOUNDARY_PHI=OMEGA*MOON_TIDE_EBB_TICKS;
/** Smooth periodic phase-warp constant mapping tau=0 -> theta=0, tau=118 -> theta=pi, tau=220 -> theta=2*pi. */
const PHASE_WARP_C=(EBB_BOUNDARY_PHI-Math.PI)/(1-Math.cos(EBB_BOUNDARY_PHI));
/** Short inertia decay time constant (in ticks) preserving C1 downward continuity at sluice pull. */
const DRAIN_INERTIA_TICKS=3;

const puzzleSite=siteOf('moon-shell','puzzle')!;
export const MOON_BASIN_GROUND_Y=groundHeight('moon-shell',puzzleSite);

export type TideStateInput=Pick<GameState,'journey'|'events'|'epoch'|'tick'>;

type DrainTracker={
 epoch:number;
 wasUnsolved:boolean;
 pullTick?:number;
};

const trackers=new WeakMap<object,DrainTracker>();

const unit=(x:number)=>Math.max(0,Math.min(1,x));
const smoothstep=(x:number)=>{
 const u=unit(x);
 return u*u*(3-2*u);
};

export function clampTideAlpha(alpha=0):number{
 return Number.isFinite(alpha)?unit(alpha):0;
}

export function moonTidePhase(tick:number,alpha=0):number{
 const t=tick+clampTideAlpha(alpha);
 return ((t%MOON_TIDE_PERIOD)+MOON_TIDE_PERIOD)%MOON_TIDE_PERIOD;
}

/** C^infinity periodic normalized tide height u(t) in [0, 1] over the 220-tick cycle:
 * - u(0) = 0.5 (falling smoothly from flood into ebb),
 * - 0 <= u(tau) < 0.5 across the entire ebb window tau in (0, 118),
 * - u(118) = 0.5 (rising smoothly from ebb into flood),
 * - 0.5 < u(tau) <= 1 across the entire flood window tau in (118, 220),
 * - u(220) === u(0) and u'(220) === u'(0) with zero step or derivative jump. */
export function moonPeriodicTide(tick:number,alpha=0):number{
 const tau=moonTidePhase(tick,alpha);
 const phi=OMEGA*tau;
 const theta=phi-PHASE_WARP_C*(1-Math.cos(phi));
 return 0.5*(1-Math.sin(theta));
}

/** Exact analytical derivative du/dt (per tick) of moonPeriodicTide. */
export function moonPeriodicTideSlope(tick:number,alpha=0):number{
 const tau=moonTidePhase(tick,alpha);
 const phi=OMEGA*tau;
 const theta=phi-PHASE_WARP_C*(1-Math.cos(phi));
 const dThetaDPhi=1-PHASE_WARP_C*Math.sin(phi);
 return -0.5*Math.cos(theta)*dThetaDPhi*OMEGA;
}

/** Theoretical global upper bound on |du/dt| per tick across the 220-tick cycle. */
export const MOON_PERIODIC_MAX_SLOPE_PER_TICK=0.5*(1+Math.abs(PHASE_WARP_C))*OMEGA;

function resolvePullTick(s:TideStateInput):number|undefined{
 const solved=!!s.journey?.flags.includes(MOON_SLUICE_SOURCE);
 if(!solved){
  trackers.set(s,{epoch:s.epoch,wasUnsolved:true,pullTick:undefined});
  return undefined;
 }
 for(let i=s.events.length-1;i>=0;i--){
  const e=s.events[i];
  if(e.kind==='moon-sluice'&&e.epoch===s.epoch&&e.sourceId===MOON_SLUICE_SOURCE&&e.targetId===MOON_SLUICE_TARGET){
   trackers.set(s,{epoch:s.epoch,wasUnsolved:false,pullTick:e.tick});
   return e.tick;
  }
 }
 const prev=trackers.get(s);
 if(prev&&prev.epoch===s.epoch){
  if(prev.pullTick!==undefined)return prev.pullTick;
  if(prev.wasUnsolved){
   trackers.set(s,{epoch:s.epoch,wasUnsolved:false,pullTick:s.tick});
   return s.tick;
  }
 }else{
  trackers.set(s,{epoch:s.epoch,wasUnsolved:false,pullTick:undefined});
 }
 return undefined;
}

function dampToDry(
 dry:number,
 low:number,
 high:number,
 uAtPull:number,
 slopeAtPull:number,
 ageTicks:number,
):number{
 if(ageTicks>=MOON_SLUICE_FRAMES)return dry;
 const span=high-low;
 const y0=low+span*uAtPull;
 if(ageTicks<=0)return y0;
 const p=unit(ageTicks/MOON_SLUICE_FRAMES);
 const s=smoothstep(p);
 const v0=Math.min(0,span*slopeAtPull);
 const inertia=v0*DRAIN_INERTIA_TICKS*(1-Math.exp(-ageTicks/DRAIN_INERTIA_TICKS))*(1-s);
 return Math.max(dry,y0+(dry-y0)*s+inertia);
}

export interface MoonTideSample{
 readonly phase:number;
 readonly sluiceProgress:number;
 readonly drain:number;
 readonly drained:boolean;
 /** Relative water height above basin ground floor (metres): 0 when fully drained. */
 readonly waterOffset:number;
 /** Absolute world-space Y of the Moon Shell tide-maze shallow water surface (metres). */
 readonly worldWaterY:number;
 /** Mesh Y offset applied to moon-sluice-shallow-water relative to its +0.026m baked cap. */
 readonly poolMeshY:number;
 /** Local Y position of the tide-float-on-banded-staff mesh (metres). */
 readonly floatY:number;
 /** Local Y offset of the sluice-throat water mesh in MoonTideBridge (metres). */
 readonly throatMeshY:number;
}

export function moonTideSample(s:TideStateInput,alpha=0):MoonTideSample{
 const sub=clampTideAlpha(alpha);
 const phase=moonTidePhase(s.tick,sub);
 const solved=!!s.journey?.flags.includes(MOON_SLUICE_SOURCE);
 if(!solved){
  resolvePullTick(s);
  const u=moonPeriodicTide(s.tick,sub);
  const waterOffset=MOON_WATER_LOW_OFFSET+(MOON_WATER_HIGH_OFFSET-MOON_WATER_LOW_OFFSET)*u;
  return{
   phase,
   sluiceProgress:0,
   drain:0,
   drained:false,
   waterOffset,
   worldWaterY:MOON_BASIN_GROUND_Y+waterOffset,
   poolMeshY:waterOffset-MOON_POOL_BAKED_OFFSET,
   floatY:MOON_FLOAT_LOW_Y+(MOON_FLOAT_HIGH_Y-MOON_FLOAT_LOW_Y)*u,
   throatMeshY:MOON_THROAT_LOW_Y+(MOON_THROAT_HIGH_Y-MOON_THROAT_LOW_Y)*u,
  };
 }
 const pullTick=resolvePullTick(s);
 if(pullTick===undefined||(s.tick+sub)-pullTick>=MOON_SLUICE_FRAMES){
  return{
   phase,
   sluiceProgress:1,
   drain:1,
   drained:true,
   waterOffset:MOON_WATER_DRY_OFFSET,
   worldWaterY:MOON_BASIN_GROUND_Y+MOON_WATER_DRY_OFFSET,
   poolMeshY:MOON_WATER_DRY_OFFSET-MOON_POOL_BAKED_OFFSET,
   floatY:MOON_FLOAT_DRY_Y,
   throatMeshY:MOON_THROAT_DRY_Y,
  };
 }
 const age=Math.max(0,(s.tick+sub)-pullTick);
 const sluiceProgress=unit(age/MOON_SLUICE_FRAMES);
 const drain=moonDrain(sluiceProgress);
 const u0=moonPeriodicTide(pullTick,0);
 const du0=moonPeriodicTideSlope(pullTick,0);
 const waterOffset=dampToDry(
  MOON_WATER_DRY_OFFSET,
  MOON_WATER_LOW_OFFSET,
  MOON_WATER_HIGH_OFFSET,
  u0,
  du0,
  age,
 );
 const floatY=dampToDry(
  MOON_FLOAT_DRY_Y,
  MOON_FLOAT_LOW_Y,
  MOON_FLOAT_HIGH_Y,
  u0,
  du0,
  age,
 );
 const throatMeshY=dampToDry(
  MOON_THROAT_DRY_Y,
  MOON_THROAT_LOW_Y,
  MOON_THROAT_HIGH_Y,
  u0,
  du0,
  age,
 );
 return{
  phase,
  sluiceProgress,
  drain,
  drained:false,
  waterOffset,
  worldWaterY:MOON_BASIN_GROUND_Y+waterOffset,
  poolMeshY:waterOffset-MOON_POOL_BAKED_OFFSET,
  floatY,
  throatMeshY,
 };
}

/** World-space Y height (metres) of Moon Shell's tide-maze water surface. */
export function moonTideWaterLevel(s:TideStateInput,alpha=0):number{
 return moonTideSample(s,alpha).worldWaterY;
}

/** Relative water surface height above Moon Shell's tide-maze basin floor (metres). */
export function moonTideWaterOffset(s:TideStateInput,alpha=0):number{
 return moonTideSample(s,alpha).waterOffset;
}

/** Local Y height (metres) of the tide gauge float on the banded staff. */
export function moonTideFloatY(s:TideStateInput,alpha=0):number{
 return moonTideSample(s,alpha).floatY;
}

/** Local Y offset (metres) of the sluice throat water surface in MoonTideBridge. */
export function moonThroatWaterOffset(s:TideStateInput,alpha=0):number{
 return moonTideSample(s,alpha).throatMeshY;
}
