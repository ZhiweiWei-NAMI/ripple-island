import {projectFrogCatch,type ScreenBox} from './frog-catch-paper.ts';
import {Vector2,Vector3,Raycaster,Mesh,type Camera,type Box3,type Scene,type Object3D} from 'three';
import type {GameState} from '../game/contract.ts';
import {TALKERS,keeperSpeech,type OpenKeeperSpeech} from '../game/npc-dialogue.ts';
import {outer} from '../game/campaign-types.ts';
import {siteOf} from '../islands/world.ts';
export type ScreenSpeaker={line:OpenKeeperSpeech|null;anchor:Object3D;epoch:number;name:string;asset:string;tint:string;prompt:boolean;reachable:boolean;frogCatch?:ScreenBox;frogFace?:ScreenBox;x:number;y:number;w:number;h:number;work?:ScreenBox;bellStage?:ScreenBox};
type Observer={show:(e:ScreenSpeaker|null)=>void;follows:(anchor:Object3D,epoch:number)=>boolean};
const listeners=new WeakMap<GameState,Set<Observer>>();
export function watchSpeaker(s:GameState,show:Observer['show'],follows:Observer['follows']){
 let all=listeners.get(s);if(!all)listeners.set(s,all=new Set());
 const observer={show,follows};all.add(observer);return()=>{all.delete(observer)};
}
const head=new Vector3(),facePt=new Vector3(),clip=new Vector3(),xy=new Vector2(),ray=new Raycaster();
type Check={id:string;at:number;head:Vector3;mesh:Mesh|null;clear:boolean};
const cache=new WeakMap<GameState,Check>();

/**
 * Project the Moon-Shell frog's real 3D face envelope (jaw, eyes, and forehead goggles)
 * and lift the overhead speech anchor to its true crown top so bubbles never sit on its eyes.
 */
function projectFrogHeadAndCrown(
 anchorPos:Vector3,
 scene:Scene,
 camera:Camera,
 width:number,
 height:number,
):ScreenBox{
 const actor=scene.getObjectByName('moss.trader.frog');
 const goggles=actor?.getObjectByName('moss.trader.frog.mount.goggles');
 const jaw=actor?.getObjectByName('moss.trader.frog.jaw.yawn');
 const lidL=actor?.getObjectByName('moss.trader.frog.lid.L');
 const lidR=actor?.getObjectByName('moss.trader.frog.lid.R');
 const box={l:Infinity,t:Infinity,r:-Infinity,b:-Infinity};
 const acc=(wx:number,wy:number,wz:number)=>{
  clip.set(wx,wy,wz).project(camera);
  const px=(clip.x+1)*.5*width,py=(1-clip.y)*.5*height;
  box.l=Math.min(box.l,px);box.r=Math.max(box.r,px);box.t=Math.min(box.t,py);box.b=Math.max(box.b,py);
 };
 if(goggles&&jaw&&lidL&&lidR){
  for(const part of [goggles,jaw,lidL,lidR]){
   part.getWorldPosition(facePt);
   for(const dx of [-.12,.12])for(const dy of [-.04,.07])for(const dz of [-.10,.10]){
    acc(facePt.x+dx,facePt.y+dy,facePt.z+dz);
   }
  }
  goggles.getWorldPosition(facePt);
  anchorPos.y=Math.max(anchorPos.y+.42,facePt.y+.09);
 }else{
  const baseY=anchorPos.y;
  anchorPos.y=baseY+.42;
  for(const dx of [-.22,.22])for(const wy of [baseY-.03,anchorPos.y])for(const dz of [-.18,.18]){
   acc(anchorPos.x+dx,wy,anchorPos.z+dz);
  }
 }
 return box;
}

/** Uses the existing animated head mount, renderer camera and authored island solid (terrain, stall roof and props). */
export function publishSpeakerScreen(s:GameState,node:Object3D|null,camera:Camera,scene:Scene,size:{width:number;height:number},work?:Box3|null){
 const cbs=listeners.get(s);if(!cbs?.size)return;
 const l=keeperSpeech(s),j=s.journey,none=()=>{for(const cb of cbs)cb.show(null)};if(!node||!j||!outer(j.island)||j.region!=='land'||j.transition||s.paused||s.hero.hp<=0||s.hero.phase!=='idle'&&s.hero.phase!=='walk'){none();return;}
 const site=siteOf(j.island,'trade');if(!site){none();return;}
 // An existing paper may still be visible after speech ends. Only its exact
 // rendered anchor can request a few more projections; never a new prompt.
 let retained=false;
 if(!l)for(const cb of cbs)if(cb.follows(node,s.epoch)){retained=true;break}
 const prompt=!l&&Math.hypot(s.hero.x-site.x,s.hero.z-site.z)<=3.45&&(!s.context||s.context.id==='trade');
 if(!l&&!retained&&!prompt){none();return;}
 const a=TALKERS[j.island],key=j.island+':'+s.epoch;
 for(let n:Object3D|null=node;n;n=n.parent)if(!n.visible){none();return;}
 node.getWorldPosition(head);
 let frogFace:ScreenBox|undefined;
 if(a.asset==='frog')frogFace=projectFrogHeadAndCrown(head,scene,camera,size.width,size.height);
 else head.y+=.13;
 clip.copy(head).project(camera);
 const speechView=l||retained;
 if(clip.z<-1||clip.z>1||Math.abs(clip.x)>(speechView?1.16:.98)||Math.abs(clip.y)>(speechView?1.16:.96)){none();return;}
 const showPrompt=prompt&&Math.abs(clip.x)<=.98&&Math.abs(clip.y)<=.96;
 let c=cache.get(s);if(c?.id!==key){const mesh=scene.getObjectByName('coast/'+j.island)?.children.find(o=>o instanceof Mesh) as Mesh|undefined;
  c={id:key,at:-1000,head:new Vector3(Infinity,0,0),mesh:mesh||null,clear:true};cache.set(s,c);}
 if(c.mesh&&(s.tick-c.at>13||c.head.distanceToSquared(head)>.045*.045)){xy.set(clip.x,clip.y);ray.setFromCamera(xy,camera);ray.near=0;ray.far=Math.max(0,ray.ray.origin.distanceTo(head)-.09);
  const hit=ray.intersectObject(c.mesh,false)[0];c.clear=!hit;c.at=s.tick;c.head.copy(head);}
 if(!c.clear){none();return;}
 const e:ScreenSpeaker={line:l,frogCatch:projectFrogCatch(l,scene,camera,size.width,size.height),...(frogFace?{frogFace}:{}),anchor:node,epoch:s.epoch,name:a.name,asset:a.asset,tint:a.tint,prompt:showPrompt,reachable:showPrompt&&s.context?.id==='trade',
  x:(clip.x+1)*.5*size.width,y:(1-clip.y)*.5*size.height,w:size.width,h:size.height};
 if(work&&!work.isEmpty()&&(l?.island==='wind-lantern'||l?.island==='purple-bell')){
  // Reserve the live hands / wings on this accepted repair only. Orthographic
  // projection of their actual 3-D envelope needs no DOM guesses or raycast.
  const b={l:Infinity,t:Infinity,r:-Infinity,b:-Infinity};
  for(let k=0;k<8;k++){clip.set(k&1?work.max.x:work.min.x,k&2?work.max.y:work.min.y,k&4?work.max.z:work.min.z).project(camera);
   const x=(clip.x+1)*.5*size.width,y=(1-clip.y)*.5*size.height;
   b.l=Math.min(b.l,x);b.r=Math.max(b.r,x);b.t=Math.min(b.t,y);b.b=Math.max(b.b,y);}
  if(l.island==='purple-bell')e.bellStage=b;else e.work=b;
 }
 for(const cb of cbs)cb.show(e);
}
