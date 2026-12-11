import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {PURPLE_SOUND_SITE as node,purpleCrystalFull} from '../islands/purple-bell/sound-crystal.ts';
import {groundHeight} from '../islands/world.ts';
import {Paper,type Vec} from './paperGeometry.ts';

export const PURPLE_CRYSTAL_MESH='purple.sound-crystal.ore',PURPLE_SOCKET_MESH='purple.sound-crystal.slate-socket';
const rock=[[-.50,-.17],[-.37,-.32],[.14,-.37],[.45,-.24],[.55,.034],[.45,.25],[.16,.37],[-.27,.34],[-.51,.19]];
function slateSocket(){
 const b=new Paper(), rims:[number,number,number][]=[[1.02,-.008,0],[1.04,.097,0],[.96,.235,0],[.85,.273,0],[.65,.262,0],[.54,.227,0],[.47,.092,.005]];
 const layers=[['#5d5367','#655b6a','#736778'],['#6d6073','#7d6e7d','#786e82'],['#a295a0','#b0a1a8','#928797'],['#817583','#8c7c8d','#a0919d'],['#5e5465','#716371','#796978'],['#42384b','#53445a','#5a4d5e']];
 const ring=(f:number,y:number,d:number,i:number):Vec=>[rock[i][0]*f+d,y+(.007*Math.sin(i*1.92))*Number(y>.02),rock[i][1]*f];
 for(let k=0;k+1<rims.length;k++){
   const a=rims[k],c=rims[k+1];
   for(let i=0;i<rock.length;i++){const j=(i+1)%rock.length;
    b.quad(ring(...a,i),ring(...a,j),ring(...c,j),ring(...c,i),layers[k][(i+(i>>2)+k)%3]);}
 }
 // The center ray reaches this recessed rock floor, never a flat painted disk at lip height.
 const bottom=rims.at(-1)!;
 for(let i=0;i<rock.length;i++)b.tri([.02,.086,.015],ring(...bottom,(i+1)%rock.length),ring(...bottom,i),i%3?'#51455c':'#463b52');
 // Short chisel seams and exposed pale paper edges belong to the actual rim.
 for(const [i,w] of [[0,.17],[3,.24],[6,.33],[7,.12]]){
   const a=rock[i],c=rock[(i+1)%rock.length],v=(u:number,f:number,y:number):Vec=>[(a[0]+(c[0]-a[0])*u)*f,y,(a[1]+(c[1]-a[1])*u)*f];
   b.tri(v(w,.923,.254),v(w+.18,.88,.268),v(w+.27,.782,.277),'#c0b0b6');
 }
 return b.geom();
}
const colors=[['#9b65bf','#6f498e','#8153a7','#c793da','#d4a8e5','#8052aa'],
 ['#ad70cc','#8251a6','#8655ab','#c991d9','#9e64bd','#6d4789'],
 ['#a669c0','#72469b','#8e56ac','#cda0e0','#b37dcc','#8e5aa5']];
function orePaper(){
 const p=new Paper();
 const spire=(x:number,z:number,h:number,w:number,lx:number,lz:number,a:number,pal:string[])=>{
  const N=6, tip:Vec=[x+lx,h,z+lz],edge=(k:number,t:number,r:number):Vec=>{
   const angle=a+Math.PI*k/3,rr=w*r*(1+.11*Math.cos(k*2.1+a));
   return [x+lx*t+Math.cos(angle)*rr,h*t,z+lz*t+.84*Math.sin(angle)*rr];
  };
  for(let k=0;k<N;k++){
    const j=k+1,A=edge(k,0,.93),B=edge(j,0,.93),C=edge(k,.22,1.04),D=edge(j,.22,1.04),E=edge(k,.76,1),F=edge(j,.76,1);
    p.quad(A,B,D,C,pal[(k+1)%N]);p.quad(C,D,F,E,pal[k]);
    p.tri(E,F,tip,k===3?'#eed3f2':k===4?'#dec1eb':pal[(k+1)%N]);
    if(k===3||k===4){ // A pale fold follows an actual long prism edge, not a floating twinkle.
      const mid=(u:number,t:number):Vec=>{const q=edge(k,t,1.018),n=edge(j,t,1.018);return [q[0]+(n[0]-q[0])*u,q[1],q[2]+(n[2]-q[2])*u];};
      p.tri(mid(.024,.29),mid(.144,.61),mid(.018,.75),k===3?'#ead0ee':'#d7a9e3');
    }
  }
 };
 // A053 silhouette: tallest violet spine, low smoky wing, outward orchid wing.
 // The inlaid extra chips climb out of their own mouth, not out of the floor.
 spire(-.16,-.057,.522,.114,-.171,-.034,.46,colors[0]);
 spire(-.044,.015,.799,.149,-.028,-.015,.26,colors[1]);
 spire(.129,-.024,.638,.130,.197,.031,.64,colors[2]);
 spire(.002,.105,.332,.084,.089,.043,.19,colors[0]);
 spire(-.171,.058,.292,.073,-.108,.063,.80,colors[2]);
 return p.geom();
}
export function purpleCrystalPaper(stone:T.Material,ore:T.Material){
 const root=new T.Group(),oreBody=new T.Mesh(orePaper(),ore),socket=new T.Mesh(slateSocket(),stone);
 root.name='purple.sound-crystal.site';root.position.set(node.x,groundHeight('purple-bell',node),node.z);
 oreBody.name=PURPLE_CRYSTAL_MESH;oreBody.position.y=.156;oreBody.castShadow=false;oreBody.receiveShadow=true;
 socket.name=PURPLE_SOCKET_MESH;socket.receiveShadow=true;root.add(socket,oreBody);
 const visible=new T.Box3().setFromObject(root).expandByScalar(.037);
 const sight=[{minX:visible.min.x,minY:visible.min.y,minZ:visible.min.z,maxX:visible.max.x,maxY:visible.max.y,maxZ:visible.max.z}];
 function present(s:GameState,calm:boolean){
   oreBody.visible=purpleCrystalFull(s.journey);
   // Micro-pivot within the mount; no hovering, flashing, or movement on restore.
   const live=oreBody.visible&&!calm&&s.journey?.island==='purple-bell'&&s.journey.region==='land'&&
     Math.abs(s.hero.x-node.x)<3.4&&Math.abs(s.hero.z-node.z)<3.4;
   const t=s.tick;
   oreBody.rotation.set(live?.025*Math.sin(t*.213):0,live?.011*Math.sin(t*.149):0,live?.032*Math.cos(t*.241):0);
 }
 return {root,oreBody,socket,sight,present,dispose(){oreBody.geometry.dispose();socket.geometry.dispose();}};
}
