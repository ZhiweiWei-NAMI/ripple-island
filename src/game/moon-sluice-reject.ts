import type {GameState} from './contract';

export const MOON_SLUICE_HIGH_NOTE='潮水太高扳不动，等退潮再试';
const strikes=new WeakMap<GameState,{epoch:number;tick:number}>();
export function rejectMoonSluice(s:GameState){strikes.set(s,{epoch:s.epoch,tick:s.tick});}
// Mechanical play under load, one small pull and two diminishing rebounds.
// Closed and open latch bits always belong to the original physical transaction.
const motion=[[0,0],[4,-.224],[8,.117],[12,-.047],[16,.022],[20,0]] as const;
export function moonSluiceRattle(s:GameState):number{
 const j=s.journey,x=strikes.get(s);
 if(!x||x.epoch!==s.epoch||j?.island!=='moon-shell'||j.region!=='land'||j.transition||
    j.flags.includes('puzzle:moon-shell'))return 0;
 const n=s.tick-x.tick;
 if(n<0||n>=20)return 0;
 for(let i=1;i<motion.length;i++){
  const [end,b]=motion[i];if(n===end)return b;if(n>end)continue;
  const [begin,a]=motion[i-1],q=(n-begin)/(end-begin),t=q*q*(3-2*q);
  return a+(b-a)*t;
 }
 return 0;
}
