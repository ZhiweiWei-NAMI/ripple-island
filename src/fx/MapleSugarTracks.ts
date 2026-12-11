import {mapleSugarAt} from "../islands/world-data/maple-sugar.ts";
import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {groundHeight,surfaceAt,walkable} from '../islands/world.ts';
import {Paper,type Vec} from '../scene/paperGeometry.ts';
type Heel={x:number;y:number;z:number};
const N=14;
export function mapleSugarHeel(p:Heel,s:GameState){
 const j=s.journey;
 if(!j||j.island!=='red-maple'||j.region!=='land'||j.travel!=='foot'||j.transition||s.mode!=='approach'||!s.hero.grounded||s.hero.speed<.65||
    !mapleSugarAt(p)||surfaceAt(j.island,p,j.flags)!=='sugar'||!walkable(j.island,p,.04,j.flags))return null;
 const y=groundHeight(j.island,p);
 return p.y>=y-.13&&p.y<=y+.119?y:null;
}
/** Crumbs are laid in the actual heel plane, stay at the contact point and
 * shrink in place. They never gain a fake velocity or masquerade as sparks. */
export class MapleSugarTracks{
 readonly mesh:T.InstancedMesh<T.BufferGeometry,T.MeshBasicMaterial>;
 private bank=Array.from({length:N},()=>({t:-1000,x:0,y:0,z:0,yaw:0,side:1}));
 private last=[-1000,-1000]; private prior=[new T.Vector2(1e3,1e3),new T.Vector2(1e3,1e3)];
 private tick=-1;private epoch=-1;private k=0;private readonly pose=new T.Object3D();
 private reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
 constructor(){
  const b=new Paper();
  const tri=(a:Vec,c:Vec,d:Vec,ink:string)=>b.tri(a,c,d,ink);
  tri([-.072,.000,-.065],[.009,.01,.086],[.061,0,-.014],'#f7d9a2');
  tri([-.065,0,-.066],[.061,0,-.014],[.045,0,-.089],'#ba8054');
  tri([-.117,0,-.093],[-.145,.003,-.039],[-.089,0,-.038],'#ffe8bd');
  tri([.062,0,-.104],[.111,.001,-.096],[.105,0,-.139],'#f3c481');
  this.mesh=new T.InstancedMesh(b.geom(),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false,depthTest:true}),N);
  this.mesh.name='maple.maze.sugar-heel-crumbs';this.mesh.frustumCulled=false;this.mesh.visible=false;this.mesh.count=0;
  this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 }
 sync(s:GameState,feet:readonly [Heel,Heel]|null){
  const j=s.journey;
  if(this.epoch!==s.epoch||j?.island!=='red-maple'||j.region!=='land'||j.travel!=='foot'){
   if(this.epoch!==s.epoch||this.mesh.count){for(const a of this.bank)a.t=-1000;this.prior.forEach(p=>p.set(1000,1000));this.last.fill(-1000);}
   this.epoch=s.epoch;
   this.mesh.count=0;this.mesh.visible=false;
  }
  if(this.tick===s.tick)return;this.tick=s.tick;
  if(feet)for(let i=0;i<2;i++){
   const p=feet[i],y=mapleSugarHeel(p,s);
   if(y===null||s.tick-this.last[i]<8||Math.hypot(p.x-this.prior[i].x,p.z-this.prior[i].y)<.13)continue;
   const a=this.bank[this.k++%N];a.x=p.x;a.y=y+.038;a.z=p.z;a.yaw=Math.atan2(s.hero.vx,s.hero.vz);a.t=s.tick;a.side=i?1:-1;
   this.last[i]=s.tick;this.prior[i].set(p.x,p.z);
  }
  let n=0;const life=this.reduced?.matches?21:36;
  for(const a of this.bank){
   const t=(s.tick-a.t)/life;if(t<0||t>=1)continue;
   const k=1-.57*Math.max(0,(t-.42)/.58);this.pose.position.set(a.x,a.y,a.z);
   this.pose.rotation.set(0,a.yaw,0);this.pose.scale.set(k*a.side,1,k);this.pose.updateMatrix();this.mesh.setMatrixAt(n++,this.pose.matrix);
  }
  this.mesh.count=n;this.mesh.visible=n>0;if(n)this.mesh.instanceMatrix.needsUpdate=true;
 }
 dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();}
}
