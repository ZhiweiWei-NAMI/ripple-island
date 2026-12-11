import {roomInfo,type WorldPoint} from '../islands/world.ts';
import type {IslandId} from '../islands/contract.ts';
import {mouthWash} from '../islands/world-data/bell-threshold.ts';

export type TrailRegion='land'|'sea'|'arena';

export type GuideDotStyle={
  readonly lightHex:string;
  readonly footingHex:string;
  readonly lightOpacity:number;
  readonly footingOpacity:number;
  readonly emissiveWeight:number;
};

export type GuideDotAppearance=GuideDotStyle&{readonly dim:number};

export const GUIDE_DOT_OUTDOOR:GuideDotStyle={
  lightHex:'#fff3a1',
  footingHex:'#22564d',
  lightOpacity:1,
  footingOpacity:1,
  emissiveWeight:1,
};

// Calibrated against purple-bell dungeon floors (duskInlay walk #796782 / paper #6a617d):
// trims glare by ~58% while preserving a clear warm-gold trail over the dark footing.
export const GUIDE_DOT_PURPLE_INDOOR:GuideDotStyle={
  lightHex:'#c4b47c',
  footingHex:'#1f3e46',
  lightOpacity:0.78,
  footingOpacity:0.76,
  emissiveWeight:0.54,
};

export const INDOOR_DIM_SMOOTH_RATE=7.5;
export const INDOOR_DIM_EPSILON=1e-4;
const MAX_STEP_DT=0.1;

const clamp01=(v:number)=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;

const parseHex=(hex:string):[number,number,number]=>{
  const clean=hex.replace('#','');
  return [
    parseInt(clean.slice(0,2),16),
    parseInt(clean.slice(2,4),16),
    parseInt(clean.slice(4,6),16),
  ];
};

const toHex=(r:number,g:number,b:number)=>
  '#'+[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');

const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;

const OUTDOOR_LIGHT_RGB=parseHex(GUIDE_DOT_OUTDOOR.lightHex);
const INDOOR_LIGHT_RGB=parseHex(GUIDE_DOT_PURPLE_INDOOR.lightHex);
const OUTDOOR_FOOTING_RGB=parseHex(GUIDE_DOT_OUTDOOR.footingHex);
const INDOOR_FOOTING_RGB=parseHex(GUIDE_DOT_PURPLE_INDOOR.footingHex);

/**
 * Spatial indoor dimming weight in [0, 1] for a single world point.
 * Only purple-bell's indoor dungeon rooms (including bell-hall arena) dim;
 * all outdoor islands, sea, and non-purple-bell arenas strictly return 0.
 * Across purple-bell's carved-tunnel doorway, mouthWash provides a C1-smooth
 * transition between outdoor (0) and dungeon interior (1).
 */
export function purpleIndoorWeight(region:TrailRegion,island:IslandId,point:WorldPoint):number{
  if(island!=='purple-bell'||region==='sea')return 0;
  if(region==='arena')return 1;
  const base=roomInfo('purple-bell',point).dungeon?1:0;
  const wash=mouthWash(point.x,point.z);
  return clamp01(base+(wash.inside-base)*wash.weight);
}

/**
 * Target trail-wide dim factor driven by the hero's current position.
 */
export function trailIndoorTarget(region:TrailRegion,island:IslandId,hero:WorldPoint):number{
  return purpleIndoorWeight(region,island,hero);
}

/**
 * Per-bead effective dim factor combining the hero's temporally smoothed dim
 * with the bead's own spatial dungeon weight so beads ahead inside the dark
 * interior never glare while the player is approaching the doorway.
 */
export function beadIndoorWeight(region:TrailRegion,island:IslandId,point:WorldPoint,smoothedDim:number):number{
  if(island!=='purple-bell'||region==='sea')return 0;
  return clamp01(Math.max(clamp01(smoothedDim),purpleIndoorWeight(region,island,point)));
}

/**
 * Frame-rate-independent exponential smoothing for indoor/outdoor brightness transitions.
 */
export function stepIndoorDim(current:number,target:number,dt:number):number{
  const c=clamp01(current),t=clamp01(target);
  if(Math.abs(t-c)<=INDOOR_DIM_EPSILON)return t;
  const safeDt=Number.isFinite(dt)?Math.max(0,Math.min(MAX_STEP_DT,dt)):0;
  if(safeDt===0)return c;
  const next=c+(t-c)*(1-Math.exp(-INDOOR_DIM_SMOOTH_RATE*safeDt));
  return Math.abs(t-next)<=INDOOR_DIM_EPSILON?t:clamp01(next);
}

/**
 * Computes interpolated color, opacity, and emissive weight for a dim factor in [0, 1].
 */
export function guideDotAppearance(dim:number):GuideDotAppearance{
  const d=clamp01(dim);
  if(d<=0)return {dim:0,...GUIDE_DOT_OUTDOOR};
  if(d>=1)return {dim:1,...GUIDE_DOT_PURPLE_INDOOR};
  return {
    dim:d,
    lightHex:toHex(
      lerp(OUTDOOR_LIGHT_RGB[0],INDOOR_LIGHT_RGB[0],d),
      lerp(OUTDOOR_LIGHT_RGB[1],INDOOR_LIGHT_RGB[1],d),
      lerp(OUTDOOR_LIGHT_RGB[2],INDOOR_LIGHT_RGB[2],d),
    ),
    footingHex:toHex(
      lerp(OUTDOOR_FOOTING_RGB[0],INDOOR_FOOTING_RGB[0],d),
      lerp(OUTDOOR_FOOTING_RGB[1],INDOOR_FOOTING_RGB[1],d),
      lerp(OUTDOOR_FOOTING_RGB[2],INDOOR_FOOTING_RGB[2],d),
    ),
    lightOpacity:lerp(GUIDE_DOT_OUTDOOR.lightOpacity,GUIDE_DOT_PURPLE_INDOOR.lightOpacity,d),
    footingOpacity:lerp(GUIDE_DOT_OUTDOOR.footingOpacity,GUIDE_DOT_PURPLE_INDOOR.footingOpacity,d),
    emissiveWeight:lerp(GUIDE_DOT_OUTDOOR.emissiveWeight,GUIDE_DOT_PURPLE_INDOOR.emissiveWeight,d),
  };
}
