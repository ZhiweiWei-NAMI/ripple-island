import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import {BufferAttribute,BufferGeometry,Color,DoubleSide,DynamicDrawUsage,Group,Mesh,MeshBasicMaterial,Shape,ShapeGeometry,type Material} from 'three';
import type {Runtime} from '../game/contract';
import {ARCHIPELAGO,groundHeight} from '../islands/world';
import {chimeBody} from '../islands/world-data/chime-layout';
import {PurpleChimes} from './PurpleChimes';

const N=52,LIFE=29;
function groundInk(){
 const geo=new BufferGeometry(),positions=new BufferAttribute(new Float32Array(N*4*3),3),colors=new Float32Array(N*4*3),index:number[]=[];
 const inks=['#996232','#fff1b6','#ffe493','#965d41'].map(v=>new Color(v));
 for(let i=0;i<N;i++)for(let k=0;k<4;k++){
  inks[k].toArray(colors,(i*4+k)*3);if(k===3)continue;
  const a=i*4+k,b=((i+1)%N)*4+k;index.push(a,b,a+1,b,b+1,a+1);
 }
 positions.setUsage(DynamicDrawUsage);geo.setAttribute('position',positions);geo.setAttribute('color',new BufferAttribute(colors,3));geo.setIndex(index);
 const material=new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:0,depthWrite:false,side:DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1});
 const mark=new Mesh(geo,material);mark.frustumCulled=false;mark.visible=false;mark.renderOrder=2;
 return {mark,draw(x:number,z:number,age:number,size:number){
  if(age<0||age>=LIFE){mark.visible=false;return;}
  const t=age/LIFE,r=.17+(.89+.17*size)*(1-(1-t)**1.55),width=.025+.032*(1-t),rows=[-1,-.61,.48,1];
  for(let i=0;i<N;i++){
   const a=i*2*Math.PI/N,c=Math.cos(a),s=Math.sin(a);
   for(let k=0;k<4;k++){const d=r+rows[k]*width,X=x+c*d,Z=z+s*d;positions.setXYZ(i*4+k,X,groundHeight('purple-bell',{x:X,z:Z})+.051,Z);}
  }
  positions.needsUpdate=true;material.opacity=Math.min(1,1.8*(1-t));mark.visible=true;
 },dispose(){geo.dispose();material.dispose();}};
}
function flare(){
 const shape=new Shape();shape.moveTo(0,.94);shape.lineTo(.16,.16);shape.lineTo(.76,.02);shape.lineTo(.15,-.12);shape.lineTo(.005,-.72);shape.lineTo(-.16,-.15);shape.lineTo(-.80,.01);shape.lineTo(-.14,.16);shape.closePath();
 const g=new ShapeGeometry(shape),rim=new MeshBasicMaterial({color:'#98572d',depthWrite:false,side:DoubleSide,transparent:true,toneMapped:false}),light=new MeshBasicMaterial({color:'#fff2a9',depthWrite:false,side:DoubleSide,transparent:true,toneMapped:false});
 const root=new Group(),shadow=new Mesh(g,rim),face=new Mesh(g,light);face.scale.setScalar(.71);face.position.z=.003;shadow.renderOrder=3;face.renderOrder=4;root.add(shadow,face);root.visible=false;
 return {root,draw(age:number){root.visible=age>=0&&age<=12;if(!root.visible)return;const t=age/13;root.scale.setScalar(.23*(.41+.59*Math.min(1,(age+1)/3))*(1-.55*t));root.rotateZ(-.18);rim.opacity=light.opacity=Math.min(1,2.2*(1-t));},dispose(){g.dispose();rim.dispose();light.dispose();}};
}
function ChimeImpactMarks({runtime}:{runtime:Runtime}){
 const state=useMemo(()=>{
  const group=new Group(),a=ARCHIPELAGO['purple-bell'].sites.filter(p=>p.kind==='puzzle').map(p=>{
   const body=chimeBody(p,p.order as 1|2|3),ring=groundInk(),star=flare();ring.mark.name='chime-ground-wave.'+p.id;star.root.name='chime-contact-flare.'+p.id;group.add(ring.mark,star.root);return {ring,star,body,id:p.id,tick:-1e6};
  });return {group,a,epoch:-1,cursor:-1};},[]);
 useEffect(()=>()=>{for(const v of state.a){v.ring.dispose();v.star.dispose();}},[state]);
 useFrame(({camera})=>{
  const s=runtime.state,vis=s.journey?.island==='purple-bell'&&s.journey.region==='land';state.group.visible=vis;
  if(state.epoch!==s.epoch){state.epoch=s.epoch;state.cursor=-1;for(const v of state.a)v.tick=-1e6;}
  if(!vis)return;
  for(const e of s.events){if(e.id<=state.cursor||e.epoch!==s.epoch)continue;state.cursor=e.id;
   // This is an effect only. A swing, E key, correct stage or passive recall cannot paint a strike.
   if(e.kind!=='chime-strike'||e.source!=='hero'||e.target!=='world'||s.tick-e.tick>=LIFE)continue;
   const v=state.a[e.variant];if(!v||v.id!==e.targetId)continue;v.tick=e.tick;v.star.root.position.set(e.x,e.y,e.z);
  }
  for(const v of state.a){const age=s.tick-v.tick;v.ring.draw(v.body.x,v.body.z,age,v.body.scale);v.star.root.quaternion.copy(camera.quaternion);v.star.draw(age);}
 },-89);
 return <primitive object={state.group}/>;
}
// Keep pitch labels/number lamps and their lifetime independent of physical contact ink.
export function PurpleChimeInstallation({runtime,material}:{runtime:Runtime;material:Material}){
 return <><PurpleChimes runtime={runtime} material={material}/><ChimeImpactMarks runtime={runtime}/></>;
}
