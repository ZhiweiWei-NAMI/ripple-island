import type {GameState} from './contract.ts';

export function windRestReceipt(s:GameState){
  const r=s.windRest;
  return r&&r.epoch===s.epoch&&s.journey?.island==='wind-lantern'&&
    s.journey.region==='land'&&s.journey.travel==='foot' ? r : undefined;
}
export function activeWindRest(s:GameState){
  const r=windRestReceipt(s);
  return r&&r.actionId===s.hero.actionId&&s.hero.phase==='rest' ? r : undefined;
}
