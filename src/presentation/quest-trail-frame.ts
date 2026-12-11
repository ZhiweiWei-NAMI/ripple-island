import type {InstancedMesh,Object3D} from 'three';
import {groundHeight,OCEAN_Y,dist,type WorldPoint as P} from '../islands/world.ts';
import {surfaceHeight} from '../game/physics.ts';
import type {GameState} from '../game/contract.ts';
import {chartPath,spaceFor,prepareGuide,guideBeads,type GuideLine,type PlanSpace} from './quest-path.ts';
import type {TrailRequest} from './trail-link.ts';

export const QUEST_TRAIL_MAX_DOTS=18;

export type GuideCache={
 key:string;
 line:GuideLine|null;
 env:PlanSpace|null;
 last:P;
 tick:number;
 checked:P|null;
 points:P[];
};

export function createQuestTrailCache():GuideCache{
 return {key:'',line:null,env:null,last:{x:0,z:0},tick:0,checked:null,points:[]};
}

/**
 * Synchronizes the ground guide dot instanced meshes for one frame.
 * When guide is off or suppressed, hides both layers and zeroes instance counts
 * and cached waypoints on the exact frame so zero residual dots remain.
 */
export function stepQuestTrailFrame(
 s:GameState,
 req:TrailRequest|undefined,
 base:InstancedMesh,
 glow:InstancedMesh,
 c:GuideCache,
 ob:Object3D,
){
 const j=s.journey,g=req?.goal;
 const hide=()=>{
  base.visible=glow.visible=false;
  base.count=glow.count=0;
  c.points=[];
  c.checked=null;
  base.userData.waypoints=[];
  base.userData.task=g?.id??null;
 };
 if(!s.playing||s.paused||!j||!req?.enabled||!g?.target||j.transition||s.cue||s.addCues?.length||g.combat||g.region!==j.region){
  hide();
  return;
 }
 const p=s.hero,step=j.region==='sea'?1.20:.69;
 const key=[s.epoch,j.region,j.island,j.flags.length,j.region==='arena'?s.openedCovers?.length:0,g.id,g.target.x,g.target.z].join('/');
 if(key===c.key&&c.checked?.x===p.x&&c.checked.z===p.z){
  const active=c.points.length>0;
  base.visible=glow.visible=active;
  base.count=glow.count=active?c.points.length:0;
  return;
 }
 c.checked={x:p.x,z:p.z};
 let pts=key===c.key&&c.env&&c.line?guideBeads(c.line,p,step,QUEST_TRAIL_MAX_DOTS,c.env):[];
 if(key!==c.key||(!pts.length&&dist(p,c.last)>.20&&s.tick-c.tick>=8)){
  c.key=key;c.env=spaceFor(s,g);c.last={x:p.x,z:p.z};c.tick=s.tick;
  c.line=c.env?prepareGuide(chartPath(c.last,g.target,(g.reach||.8)*.84,c.env),c.env,step):null;
  pts=c.env&&c.line?guideBeads(c.line,p,step,QUEST_TRAIL_MAX_DOTS,c.env):[];
 }
 if(!pts.length){hide();return;}
 base.visible=glow.visible=true;
 // Skip matrix uploads only when all displayed points and instance counts match.
 if(base.userData.task===g.id&&base.count===pts.length&&glow.count===pts.length&&pts.length===c.points.length&&pts.every((pt,i)=>pt.x===c.points[i].x&&pt.z===c.points[i].z))return;
 c.points=pts;
 base.count=glow.count=pts.length;
 for(let i=0;i<pts.length;i++){
  const t=pts[i],y=j.region==='sea'?OCEAN_Y+.075:j.region==='arena'?surfaceHeight('arena',t)+.053:groundHeight(j.island,t)+.054;
  const width=(j.region==='sea'?.20:.141)*(i%4===0?1.12:.9);
  ob.position.set(t.x,y,t.z);ob.rotation.set(0,Math.PI*.25,0);ob.scale.set(width,.029,width);ob.updateMatrix();base.setMatrixAt(i,ob.matrix);
  ob.position.y+=.024;ob.scale.set(width*.75,.028,width*.75);ob.updateMatrix();glow.setMatrixAt(i,ob.matrix);
 }
 base.instanceMatrix.needsUpdate=true;
 glow.instanceMatrix.needsUpdate=true;
 base.userData.waypoints=pts;
 base.userData.task=g.id;
}
