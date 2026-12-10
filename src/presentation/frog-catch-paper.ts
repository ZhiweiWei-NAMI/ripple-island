import {Box3,Vector3,type Camera,type Scene,type Mesh} from 'three';
import type {OpenKeeperSpeech} from '../game/npc-dialogue.ts';

export type ScreenBox={l:number;t:number;r:number;b:number};
export type CatchScreen=ScreenBox&{item?:ScreenBox};
type Frozen={actor:Box3;gift:Box3;tube:Mesh};
const ranges=new WeakMap<OpenKeeperSpeech,Frozen>(),v=new Vector3();
const pad=(v:number,l:number,h:number)=>Math.max(l,Math.min(h,v));
const intersects=(a:ScreenBox,b:ScreenBox,p=0)=>a.l<b.r+p&&a.r>b.l-p&&a.t<b.b+p&&a.b>b.t-p;

/** A single *visible, awarded* A042 opens this pocket. It survives the short catch for its own
 * open dialogue, so the page buttons don't jump when the ring is put away. Nothing is serialized. */
export function projectFrogCatch(line:OpenKeeperSpeech|null,scene:Scene,camera:Camera,w:number,h:number):CatchScreen|undefined{
 if(line?.island!=='moon-shell'||line.asset!=='frog'||line.emotion!=='thanks')return;
 let space=ranges.get(line);
 if(!space){
  const actor=scene.getObjectByName('moss.trader.frog'),prop=actor?.getObjectByName('moss.trader.frog.exchange.A042');
  if(!actor||!prop?.visible)return;
  const skin=actor.getObjectByName('moss.trader.frog.folded-and-bound') as Mesh|undefined;
  const tube=prop.getObjectByName('part_swim_torus') as Mesh|undefined;
  const palm=scene.getObjectByName('moss.hero.palm.L')??scene.getObjectByName('moss.hero.travel.helm.L');
  if(!skin?.geometry||!tube?.geometry||!palm)return;
  const pos=skin.geometry.getAttribute('position');let radial=0,min=Infinity,max=-Infinity;
  for(let i=0;i<pos.count;i++){const y=pos.getY(i);min=Math.min(min,y);max=Math.max(max,y);radial=Math.max(radial,Math.hypot(pos.getX(i),pos.getZ(i)));}
  const centre=actor.getWorldPosition(new Vector3()),scale=actor.getWorldScale(v).y;
  tube.geometry.computeBoundingSphere();const radius=tube.geometry.boundingSphere!.radius*1.12;
  const spread=Math.max(radial*scale+.04,.59*scale+radius+.02);
  const a=new Box3(new Vector3(centre.x-spread,centre.y+min*scale-.02,centre.z-spread),new Vector3(centre.x+spread,centre.y+max*scale+.30,centre.z+spread));
  // Source palm to rim: the hand is on its near edge. The slight arc and the ring's own radius
  // fit inside the convex projection of this start volume and the recipient's catch volume.
  const from=palm.getWorldPosition(new Vector3()),grip=radius+.178*1.12+.02;
  const b=new Box3(new Vector3(from.x-grip,from.y-radius-.04,from.z-grip),new Vector3(from.x+grip,from.y+radius+.11,from.z+grip));
  space={actor:a,gift:b,tube};ranges.set(line,space);
 }
 const out:CatchScreen={l:Infinity,t:Infinity,r:-Infinity,b:-Infinity};
 for(const box of [space.actor,space.gift])for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
  v.set(x,y,z).project(camera);const px=(1+v.x)*w/2,py=(1-v.y)*h/2;out.l=Math.min(out.l,px);out.r=Math.max(out.r,px);out.t=Math.min(out.t,py);out.b=Math.max(out.b,py);
 }
 // Tiny rectangular pointers can brush a rim even when the overhead sheet is already safe.
 // Measure today's actual 120-face torus instead of moving a clean overhead card to the side.
 if(space.tube.parent?.parent?.visible){
  const mesh=space.tube,pos=mesh.geometry.getAttribute('position'),item={l:Infinity,t:Infinity,r:-Infinity,b:-Infinity};
  for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).project(camera);const x=(v.x+1)*w/2,y=(1-v.y)*h/2;item.l=Math.min(item.l,x);item.r=Math.max(item.r,x);item.t=Math.min(item.t,y);item.b=Math.max(item.b,y);}
  out.item=item;
 }
 return out;
}
type Size={w:number;h:number};
type Choice={x:number;y:number;below:boolean;fit:boolean;catchSide?:'left'|'right';tipY?:number;insetTag?:boolean;tipX?:number};
type Head={x:number;y:number;w:number;h:number};
/** Keep any native layout that is already safe. Only this handoff may search for another full-size
 * sheet/ordinary compact action row. Include the raised name tag, shadow and tail, not just the ink. */
export function reserveFrogPaper(e:Head,area:CatchScreen|undefined,hud:ScreenBox[],normal:Choice,full:Size,compact:Size|null):Choice{
 if(!area)return normal;
 if(!normal.below&&!normal.catchSide){
  const item=area.item,z=normal.fit&&compact?compact:full;if(!item)return normal;
  const tx=normal.x+pad(e.x-normal.x,15,z.w-19),bottom=normal.y+z.h;
  const hits=(dy:number)=>intersects({l:normal.x,r:normal.x+z.w,t:normal.y+10-dy,b:bottom-dy},item,.5)||intersects({l:tx-12,r:tx+12,t:bottom-4-dy,b:bottom+10-dy},item,.5);
  if(!hits(0))return normal;
  for(let dy=1;dy<=14;dy++)if(!hits(dy)&&normal.y-dy>=9&&!hud.some(h=>intersects({l:normal.x,r:normal.x+z.w,t:normal.y-dy-2,b:bottom-dy},h,1)))return {...normal,y:normal.y-dy};
  return normal; // don't trade an already useful overhead reading position for an unrelated HUD collision
 }
 const shape=(p:Choice,z:Size):ScreenBox=>({l:p.x-(p.catchSide==='right'?14:2),r:p.x+z.w+(p.catchSide==='left'?14:2),t:p.y-(p.below||p.catchSide?8:3),b:p.y+z.h+(p.below||p.catchSide?2:12)});
 const fits=(p:Choice,z:Size)=>{const boxes=p.insetTag?[{l:p.x-2,r:p.x+z.w+2,t:p.y+8,b:p.y+z.h+2},{l:p.x+p.tipX!-12,r:p.x+p.tipX!+12,t:p.y,b:p.y+14}]:[shape(p,z)];
  return boxes.every(b=>b.l>=5&&b.r<=e.w-5&&b.t>=5&&b.b<=e.h-5&&!intersects(b,area,3)&&!hud.some(h=>intersects(b,h,3)));};
 const orig=normal.fit&&compact?compact:full;
 if(fits(normal,orig))return normal;
 let best:Choice|null=null,least=Infinity;
 for(const [fit,z] of [[false,full],[true,compact]] as const){
  if(!z)continue;
  const lo=8,hi=e.w-z.w-8;if(hi<lo)continue;
  // Outer art is clear first; a pointer within the card's horizontal span stays aligned with
  // the same projected head. Prefer full-size and the same side to avoid a mid-sentence flip.
  const xs=[normal.x,e.x-z.w*.38,e.x-z.w+19,e.x-15,...hud.flatMap(b=>[b.l-z.w-7,b.r+7]),area.l-z.w-7,area.r+7];
  for(const below of [false,true]){
   const ideal=below?e.y+15:e.y-z.h-12;
   const ys=[normal.y,ideal,area.b+12,area.t-z.h-16,11,e.h-z.h-12,...hud.flatMap(b=>[b.b+(below?12:7),b.t-z.h-(below?7:16)])];
   for(const x0 of xs)for(const y0 of ys){
    const x=pad(Math.round(x0),lo,Math.floor(hi)),y=Math.round(y0),gap=below?y-e.y:e.y-y-z.h;
    if(gap<6)continue;
    const tip=pad(e.x-x,15,z.w-19),skew=Math.abs(x+tip-e.x);
    // A modest edgeward offset is preferable to covering the frog; never point from across the screen.
    if(skew>51)continue;
    const p={x,y,below,fit};if(!fits(p,z))continue;
    const dist=Math.abs(y-ideal)+.24*Math.abs(x+z.w*.38-e.x)+skew*2+(fit?15:0)+(below===normal.below?0:10);
    if(dist<least){least=dist;best=p;}
   }
  }
  // The lowest 568px-landscape pocket gains the otherwise unused 10px top margin by putting
  // the name *inside* the existing 24px header. The tail alone can lean a few pixels aside;
  // nothing shrinks, and a near foot isn't hidden by the tail instead of the paper.
  for(const x0 of xs)for(const y0 of [area.b-4,e.h-z.h-9,...hud.flatMap(b=>[b.b-4,b.t-z.h-7])]){
   const x=pad(Math.round(x0),lo,Math.floor(hi)),y=Math.ceil(y0);if(y<e.y+6)continue;
   for(const desired of [e.x,area.r+16,area.l-16]){
    const tipX=pad(Math.round(desired-x),15,z.w-19),deviation=Math.abs(x+tipX-e.x);if(deviation>55)continue;
    const p:Choice={x,y,fit,below:true,insetTag:true,tipX};if(!fits(p,z))continue;
    const d=29+Math.abs(y-e.y-15)+.19*Math.abs(x+z.w*.38-e.x)+.43*deviation+(fit?17:0);
    if(d<least){least=d;best=p;}
   }
  }
  // If a shallow screen cannot put the page cleanly above or underneath, turn the same paper
  // tail sideways. The type and the original 52px reading/close buttons do not move inside it.
  for(const side of ['right','left'] as const){
   const x=side==='right'?Math.ceil(area.r+19):Math.floor(area.l-z.w-19);
   if(x<lo||x>hi)continue;
   const distX=side==='right'?x-e.x:e.x-(x+z.w);if(distX<4||distX>116)continue;
   const ys=[e.y-z.h*.45,11,e.h-z.h-12,...hud.flatMap(b=>[b.b+12,b.t-z.h-6])];
   for(const y0 of ys){
    const y=Math.round(y0),tipY=pad(Math.round(e.y-y),24,z.h-18),skew=Math.abs(y+tipY-e.y);
    if(skew>36)continue;
    const p:Choice={x,y,fit,below:false,catchSide:side,tipY};if(!fits(p,z))continue;
    const d=38+distX*.28+skew*1.6+Math.abs(e.y-z.h*.45-y)*.25+(fit?15:0);
    if(d<least){least=d;best=p;}
   }
  }
 }
 return best??normal; // no honest clear slot: preserve readable, operable controls
}
