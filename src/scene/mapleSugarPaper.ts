import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {ARCHIPELAGO,groundHeight,signedLand} from '../islands/world.ts';
import {mapleSugarDistance} from '../islands/world-data/maple-sugar.ts';
import {Paper,hash2,type Vec} from './paperGeometry.ts';

export const MAPLE_SUGAR_FLAG='sugar:red-maple' as const;
export const MAPLE_SUGAR_COAT={
 root:'maple.maze.sugar-coat',
 paper:'maple.maze.sugar-paper',
 gloss:'maple.maze.sugar-gloss',
 chips:'maple.maze.sugar-chips',
} as const;

const a=ARCHIPELAGO['red-maple'];
const level=(x:number,z:number)=>groundHeight('red-maple',{x,z});
const boundary=(x:number,z:number)=>Math.max(mapleSugarDistance({x,z}),signedLand(a,{x,z})+.015);

/** True only once the Purple-Bell honey jar has genuinely been traded at Red Maple (step 4). */
export function mapleSugarActive(s:Pick<GameState,'journey'>):boolean{
 const j=s.journey;
 return !!j&&j.tradeStep>=4&&j.flags.includes('trade:3')&&j.flags.includes(MAPLE_SUGAR_FLAG);
}

export function mapleSugarPaper(){
 const paper=new Paper(),gloss=new Paper(),chip=new Paper(),random=hash2;
 const swatches=['#c28255','#d6a363','#daa96e','#be805a','#e4b47e','#d6a071'];
 const p=(v:[number,number],add=.019):Vec=>[v[0],level(...v)+add,v[1]];
 // Clip the same physical footprint to the real bank, on both sides of
 // each facet. No floating rectangle crosses the cliffs or other soil.
 const clip=(verts:[number,number][])=>{
  const out:[number,number][]=[];
  for(let k=0;k<verts.length;k++){
   const u=verts[k],v=verts[(k+1)%verts.length],A=boundary(...u),B=boundary(...v);
   if(A<=0)out.push(u);
   if((A<=0)!==(B<=0)){const t=A/(A-B);out.push([u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1])]);}
  }
  return out;
 };
 for(let j=0;j<37;j++)for(let i=0;i<25;i++){
  const x=78.39+i*.145,z=-62.05+j*.144,next=x+.145,far=z+.144,n=random(x,z);
  for(const tri of [[[x,z],[x,far],[next,z]],[[next,z],[x,far],[next,far]]] as [number,number][][]){
   const v=clip(tri);
   for(let k=1;k+1<v.length;k++)paper.tri(p(v[0]),p(v[k]),p(v[k+1]),swatches[Math.floor(n*swatches.length)]);
  }
  if(n<.34&&boundary(x,z)<-.095){
   const u:[number,number]=[x-.043,z+.013],v:[number,number]=[x+.11,z-.038],w:[number,number]=[x+.018,z+.041];
   gloss.tri(p(u,.025),p(w,.025),p(v,.025),n<.08?'#fff1c4':'#eec486');
   if(n<.065){const y=level(x,z)+.023;chip.tri([x-.022,y,z],[x+.035,y+.039,z+.027],[x+.018,y,z+.045],'#f9da9e');chip.tri([x-.022,y,z],[x+.021,y,z-.029],[x+.035,y+.039,z+.027],'#edb376');}
  }
 }
 return {paper:paper.geom(),gloss:gloss.geom(),chips:chip.geom()};
}

export function createMapleSugarCoat(){
 const geom=mapleSugarPaper();
 const paperMaterial=new T.MeshStandardMaterial({roughness:.29,metalness:.15,vertexColors:true,side:T.DoubleSide});
 const glossMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
 const chipsMaterial=new T.MeshStandardMaterial({roughness:.27,vertexColors:true,side:T.DoubleSide});
 const paper=new T.Mesh(geom.paper,paperMaterial);
 paper.name=MAPLE_SUGAR_COAT.paper;
 paper.receiveShadow=true;
 const gloss=new T.Mesh(geom.gloss,glossMaterial);
 gloss.name=MAPLE_SUGAR_COAT.gloss;
 const chips=new T.Mesh(geom.chips,chipsMaterial);
 chips.name=MAPLE_SUGAR_COAT.chips;
 const root=new T.Group();
 root.name=MAPLE_SUGAR_COAT.root;
 root.visible=false;
 root.add(paper,gloss,chips);
 const present=(s:Pick<GameState,'journey'>)=>{
  const active=mapleSugarActive(s);
  root.visible=active;
  return active;
 };
 return {
  root,
  paper,
  gloss,
  chips,
  paperMaterial,
  glossMaterial,
  chipsMaterial,
  present,
  dispose(){
   geom.paper.dispose();
   geom.gloss.dispose();
   geom.chips.dispose();
   paperMaterial.dispose();
   glossMaterial.dispose();
   chipsMaterial.dispose();
  },
 };
}
