import {Quaternion,Vector3} from 'three';
import type {PaperRig} from './PaperRig.ts';
import {HERO_SCALE} from './courier.ts';
import {groundHeight,siteOf} from '../islands/world.ts';
import {WIND_REST,overWindSeat} from '../islands/world-data/wind-rest.ts';

const site=siteOf('wind-lantern','rest')!, top=groundHeight('wind-lantern',site)+WIND_REST.top;
const point=new Vector3();
const bottom=new WeakMap<PaperRig,number[]>();
/** Use the worn courier's actual shorts, not the pelvis pivot, as the bearing
 * contact. Knees and planted boots are solved after the correction. */
export function bearOnWindBench(r:PaperRig,weight:number){
  if(weight<=0)return;
  let ids=bottom.get(r);
  if(!ids){
    const g=r.skin.geometry,part=g.userData.courierSourceParts?.['01 • Under tunic & shorts'];
    if(!part)return;
    const p=g.attributes.position,seen=new Set<string>();ids=[];
    for(let i=part[0];i<part[1];i++){const key=p.getX(i)+','+p.getY(i)+','+p.getZ(i);if(!seen.has(key)){seen.add(key);ids.push(i);}}
    bottom.set(r,ids);
  }
  let y=Infinity;
  for(const i of ids){
    r.skin.getVertexPosition(i,point).applyMatrix4(r.skin.matrixWorld);
    if(overWindSeat(site,point.x,point.z))y=Math.min(y,point.y);
  }
  if(!Number.isFinite(y))return;
  const gap=top-y,dy=Math.max(0,gap)+Math.min(0,gap)*Math.max(0,(weight-.96)/.04);
  if(Math.abs(dy)>.000001){r.b.hips.position.y+=dy/HERO_SCALE;r.b.hips.updateWorldMatrix(true,true);}
}

const soles=new WeakMap<PaperRig,Record<'L'|'R',number>>();
const level=new Quaternion(),floor=groundHeight('wind-lantern',site),foot=new Vector3();
const smooth=(u:number)=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u);};
/** Both native soles settle completely before the exit. Use two staggered low
 * gather steps, then preserve their real plant points under the rise. */
export function windBenchFoot(r:PaperRig,side:'L'|'R',ankle:Vector3,rotation:Quaternion,age:number){
  const g=r.skin.geometry,parts=g.userData.courierSourceParts;if(!parts)return false;
  let offsets=soles.get(r);
  if(!offsets){
    offsets={L:0,R:0};
    for(const k of ['L','R'] as const){
      const [a,b]=parts['Boot • grounded layered sole '+k],p=g.attributes.position;
      let y=Infinity;for(let i=a;i<b;i++)y=Math.min(y,p.getY(i));
      offsets[k]=(r.station['boot'+k][1]-y)*HERO_SCALE;
    }
    soles.set(r,offsets);
  }
  const u=smooth((age-(side==='L'?16:20))/13);
  if(u<=0)return false;
  foot.set(site.x+(side==='L'?.132:-.132),floor+offsets[side],site.z-.136);
  ankle.lerp(foot,u);rotation.slerp(level,u);
  return u>=1;
}
