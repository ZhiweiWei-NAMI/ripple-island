import type {GameState} from './contract.ts';

// Fixed 60 Hz helm. A fast water passage costs less per second than free flight.
export const SKIFF_CRUISE = 6.65, SKIFF_FAST = 8.6, TRIM_COST_PER_SECOND = 5.4;

/** Exhaustion reefs the sail until the pilot eases the throttle. Do not bounce
 * between boost and ordinary speed every time a fraction of stamina comes back. */
export function skiffTarget(s:GameState, magnitude:number, run:boolean){
  const driven=magnitude>.1, requested=driven&&run;
  s.skiffTrim=requested?(s.hero.stamina>0&&s.skiffTrim!=='spent'?'pull':'spent'):undefined;
  return driven?(s.skiffTrim==='pull'?SKIFF_FAST:SKIFF_CRUISE)*magnitude:0;
}

export function paySkiffTrim(s:GameState, driven:boolean, restCharm:boolean, dt:number){
  const h=s.hero;
  if(s.skiffTrim==='pull'){
    // Use actual travel, not stored propulsive speed against a rock.
    if(h.speed>.001)h.stamina=Math.max(0,h.stamina-TRIM_COST_PER_SECOND*dt);
    if(h.stamina===0)s.skiffTrim='spent';
  }else if(s.skiffTrim!=='spent'){
    h.stamina=Math.min(100,h.stamina+(driven?.14:.42)+(restCharm&&!driven?.085:0));
  }
}
