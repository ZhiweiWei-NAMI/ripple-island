// The lookout borrows the existing camera, never the book, hero or controls.
import type {GameState} from '../game/contract.ts';
import {ARCHIPELAGO,siteOf} from '../islands/world.ts';
import {ISLAND_IDS} from '../islands/contract.ts';

const vent=siteOf('lighthouse-center','updraft')!;
const e=ISLAND_IDS.filter(id=>id!=='lighthouse-center').map(id=>ARCHIPELAGO[id].bounds);
const x0=Math.min(...e.map(b=>b.minX)), x1=Math.max(...e.map(b=>b.maxX));
const z0=Math.min(...e.map(b=>b.minZ)), z1=Math.max(...e.map(b=>b.maxZ));
const smooth=(a:number,b:number,v:number)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export const towerSurvey={
  x:(x0+x1)*.5,z:(z0+z1)*.5,spanX:x1-x0,spanZ:z1-z0,
  // Keep the old screen-space N/E and allow enough heel-room for real touch controls.
  width(aspect:number,thumb:boolean){return Math.max((x1-x0)*(thumb?1.76:1.30),aspect*((z1-z0)*.60+(thumb?23:13)));},
};
export const newTowerLook=()=>({epoch:-1,tick:-1,onPad:false,flying:false,start:-1,end:-1,edge:1,amount:0,atEnd:0});
type Look=ReturnType<typeof newTowerLook>;
export function updateTowerLook(q:Look,s:GameState):number {
  const j=s.journey, h=s.hero;
  if(q.epoch!==s.epoch){
    const recentLanding=q.flying&&q.amount>0&&j?.region==='land'&&s.events.some(e=>e.kind==='glide-end'&&e.epoch===s.epoch&&s.tick-e.tick<6);
    const tail=recentLanding?q.amount:0;
    Object.assign(q,newTowerLook(),{epoch:s.epoch,end:tail?s.tick:-1,atEnd:tail});
  }
  if(q.tick===s.tick)return q.amount;
  q.tick=s.tick;
  const eligible=!!j&&j.island==='lighthouse-center'&&j.keys.length>=5&&j.skills.includes('glide')&&s.mode!=='arena';
  const fly=!!(eligible&&j!.region==='sea'&&j!.travel==='glide'&&j!.gliding);
  if(fly&&!q.flying&&q.onPad){
    const pulse=s.events.find(e=>e.epoch===s.epoch&&e.kind==='glide-start'&&e.source==='hero'&&s.tick-e.tick<12&&Math.hypot(e.x-vent.x,e.z-vent.z)<=vent.reach+.29);
    if(pulse){q.start=pulse.tick;q.end=-1;q.edge=1;}
  }
  if(!fly&&q.flying&&q.start>=0){q.end=s.tick;q.atEnd=q.amount;q.start=-1;}
  q.flying=fly;q.onPad=!!(eligible&&j!.region==='land'&&j!.travel==='foot'&&!j!.transition&&Math.hypot(h.x-vent.x,h.z-vent.z)<=vent.reach+.28);
  if(q.end>=0){q.amount=q.atEnd*(1-smooth(0,34,s.tick-q.end));if(!q.amount)q.end=-1;return q.amount;}
  if(q.start<0){q.amount=0;return 0;}
  const age=(s.tick-q.start)/60;
  // First read the actual cloth unfolding, then the island circle, then the player again.
  // Direction reversal after exiting does not pull the lens back out.
  q.edge=Math.min(q.edge,1-smooth(19,29,Math.hypot(h.x-vent.x,h.z-vent.z)));
  q.amount=smooth(.23,1.39,age)*Math.min(q.edge,1-smooth(2.96,4.16,age));
  if(age>=4.16||q.edge===0){q.start=-1;q.amount=0;}
  return q.amount;
}
