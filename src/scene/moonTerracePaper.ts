import {MOON_TERRACE as m,archPoint,terraceStair,terraceWalk} from '../islands/moon-shell/terrace.ts';
import {groundHeight} from '../islands/world.ts';
import {Paper,box,type Vec} from './paperGeometry.ts';
const floor=(p:{x:number;z:number})=>groundHeight('moon-shell',p);
export const moonTerracePanels=()=>terraceStair(floor);
/** Six contiguous pearl-card panels and true high, hollow radial ribs. The
 * playable treads and Rapier cuboids originate at the same exported panels. */
export function paintMoonTerrace(steps:Paper,shell:Paper){
 for(const [i,f] of terraceWalk(floor).entries()){
  const [a,b,c]=f.tri as unknown as [Vec,Vec,Vec];
  steps.tri(a,b,c,f.ramp?'#c19e92':i%8<4?'#ead6bd':'#fff0d5');
 }
 for(const [i,p] of moonTerracePanels().entries()){
  for(const side of [-1,1]){
   const f=m.at(p.a+.117,side*.737),q=m.at(p.b,side*.737),e=m.at(p.along+.04,side*.785);
   steps.tri([f.x,p.y-.003,f.z],[q.x,p.y-.003,q.z],[e.x,p.y-.112,e.z],i%2?'#aa9394':'#d7b9a0');
  }
 }
 const sole=floor(m.at(m.arch)),half=m.archHalf;
 const p=(t:number,side:number,y:number):Vec=>{const {x,z}=archPoint(t,side);return[x,y,z];};
 for(const sign of [-1,1]){
  const a=archPoint(0,sign*m.pierSide),h=floor(a);box(shell,a.x,h,a.z,.25,sole+1.71-h,.54,'#d6b79c','#eee0c8');
  box(shell,a.x,h+.035,a.z,.356,.106,.64,'#ae9382','#ddc4ab');
 }
 const point=(i:number,t:number,outer=false):Vec=>{
  const a=(i/16)*Math.PI,envelope=outer?1.42+.035*(i%2):1.08;
  return p(t,Math.cos(a)*envelope,sole+1.66+(outer?1.27+.077*(i%2):.94)*Math.sin(a));
 };
 for(let i=0;i<16;i++){
  const a=-half,b=half,shade=['#f7e2c6','#ecd3ce','#f4e8d0','#dfcfdd'][i%4];
  shell.quad(point(i,a),point(i+1,a),point(i+1,a,true),point(i,a,true),shade);
  shell.quad(point(i,b),point(i+1,b),point(i+1,b,true),point(i,b,true),shade);
  shell.quad(point(i,a,true),point(i+1,a,true),point(i+1,b,true),point(i,b,true),i%2?'#e7c9bd':'#f9edcc');
  shell.quad(point(i,a),point(i+1,a),point(i+1,b),point(i,b),i%2?'#c3a49d':'#dec7b8');
 }
}
