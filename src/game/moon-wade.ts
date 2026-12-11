import type {GameState,V2} from './contract.ts';
import {groundHeight,siteOf} from '../islands/world.ts';
import {
 MOON_WATER_HIGH_OFFSET,
 MOON_WATER_MID_OFFSET,
 moonTideWaterOffset,
} from './moon-tide.ts';

const basin=siteOf('moon-shell','puzzle')!;
const cx=basin.x+.29,cz=basin.z+.35,rx=1.04,rz=.76; // Inner portion of the existing authored pool ellipse.
export const MOON_WADE_NOTE='潮水漫过鞋面，脚步放慢了。可走回高地，也可等退潮。';
export const MOON_SPLASH_LIFE=25;
const unit=(x:number)=>Math.max(0,Math.min(x,1));
const smooth=(x:number)=>{const u=unit(x);return u*u*(3-2*u);};
const radius=(p:V2)=>Math.hypot((p.x-cx)/rx,(p.z-cz)/rz);
export function moonWaterDepth(s:GameState,p:V2,alpha=0){
 const j=s.journey;
 if(s.mode!=='approach'||j?.island!=='moon-shell'||j.region!=='land'||j.travel!=='foot'||j.transition||
    j.flags.includes('puzzle:moon-shell'))return 0;
 const flood=smooth((moonTideWaterOffset(s,alpha)-MOON_WATER_MID_OFFSET)/(MOON_WATER_HIGH_OFFSET-MOON_WATER_MID_OFFSET));
 if(flood<=0)return 0;
 const spatial=smooth((.91-radius(p))/.40);
 return spatial*flood;
}
export const moonWadeSpeed=(s:GameState,p:V2,alpha=0)=>1-.43*moonWaterDepth(s,p,alpha);
type Drop=Readonly<{tick:number;x:number;y:number;z:number;side:number;vx:number;vz:number}>;
type Wading={epoch:number;active:boolean;stride:number;side:number;drops:Drop[]};
const states=new WeakMap<GameState,Wading>(),empty:readonly Drop[]=[];
/** Only realized grounded KCC displacement can splash. No movement request,
 * blocked collision, old diary or inventory implication can produce a splash. */
export function trackMoonWade(s:GameState,dx:number,dz:number):boolean{
 let w=states.get(s);
 const h=s.hero,depth=moonWaterDepth(s,h);
 if(depth<.18||!h.grounded){
   if(w){w.active=false;w.stride=0;if(!depth&&s.tick%220<118)w.drops.length=0;}
   return false;
 }
 if(!w||w.epoch!==s.epoch){w={epoch:s.epoch,active:false,stride:0,side:-1,drops:[]};states.set(s,w);}
 const moved=Math.hypot(dx,dz);
 if(moved<.004)return false;
 const first=!w.active;w.active=true;w.stride+=moved;
 if(first||w.stride>=.34){
   const vx=dx/moved,vz=dz/moved,side=w.side;
   let x=h.x-vx*.10+vz*side*.15,z=h.z-vz*.10-vx*side*.15;
   if(radius({x,z})>=.95){x=h.x;z=h.z;}
   w.drops.push({tick:s.tick,x,y:groundHeight('moon-shell',{x,z})+.036,z,side,vx,vz});
   while(w.drops.length>3)w.drops.shift();
   w.side=-side;w.stride=0;
 }
 return first;
}
export function readMoonWade(s:GameState):readonly Drop[]{
 const j=s.journey,w=states.get(s);
 return !w||w.epoch!==s.epoch||j?.island!=='moon-shell'||j.region!=='land'||j.transition||
    j.flags.includes('puzzle:moon-shell')||s.tick%220<118?empty:w.drops;
}
