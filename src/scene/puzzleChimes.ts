import {CHIME_CAST,chimeEnergy,chimeSwing} from '../islands/world-data/chime-cast.ts';
import {chimeBody} from '../islands/world-data/chime-layout.ts';
import * as T from 'three';
import {Paper,beam,drum,box,type Vec} from './paperGeometry.ts';
import {ARCHIPELAGO,groundHeight} from '../islands/world.ts';
export const chimeSize=(order?:number)=>[1.08,.83,.61][(order??1)-1]??.77;
/** Preserve the three timber posts and the actual three authored bronze drums. */
export function chimeRack(b:Paper){
 const sites=ARCHIPELAGO['purple-bell'].sites.filter(s=>s.kind==='puzzle').sort((u,v)=>u.order!-v.order!);
 const q=sites.map(s=>chimeBody(s,s.order as 1|2|3)),L={x:q[0].x-.44,z:q[0].z-.17},R={x:q[2].x+.35,z:q[2].z+.20};
 const rail:Vec[]=[[L.x,q[0].crown+.03,L.z],...q.map((v):Vec=>[v.x,v.crown+.03,v.z]),[R.x,q[2].crown+.03,R.z]];
 // A single raised timber over the three suspension joints replaces the
 // sloping crown-to-crown beam that hid bronze from the western doorway.
 // The short drops terminate on the same crown as the wire, lip and note.
 const headerY=Math.max(rail[1][1]+.14,rail[2][1]+.32);
 const head=(i:number):Vec=>[rail[i][0],headerY,rail[i][2]-.065];
 for(const i of [1,2,3])beam(b,rail[i],head(i),.031,.037,'#938168','#77674f',6);
 for(const [a,c] of [[rail[0],rail[1]],[head(1),head(2)],[head(2),head(3)],[rail[3],rail[4]]])
  beam(b,a,c,.053,.051,'#927a5c','#63574d',6);
 // The three original stands are now one stepped rack: jambs remain outside the trio,
 // never draw a heavy crossbar in front of a smaller drum.
 for(const side of [0,1]){const pt=side?R:L,top=rail[side?4:0],floor=groundHeight('purple-bell',pt);beam(b,[pt.x,floor,pt.z],top,.058,.047,'#78664f','#54483e');let sx=side?-.19:.19;
  beam(b,[pt.x,floor+.16,pt.z+.055],[pt.x+sx,floor+.015,pt.z+.19],.031,.039,'#8a775b');beam(b,[pt.x,top[1]-.32,pt.z],[pt.x+sx,top[1]+.006,pt.z+sx*.43],.025,.025,'#947957');
 }
 // Small native score-tabs are cut into this rail itself: one, two, three dark
 // incisions. The old stage diamond is placed on the same tab by StateMechanism.
 for(let i=0;i<q.length;i++){const v=q[i];box(b,v.x+.17,v.crown-.056,v.z+.020,.168,.17,.045,'#ab9670','#bfa77e');for(let k=0;k<=i;k++){let x=v.x+.17+(k-i*.5)*.035;beam(b,[x,v.crown-.023,v.z+.05],[x+.017,v.crown+.028,v.z+.05],.009,.009,'#655545','#655545',4);}}
}
function bronze(b:Paper,x:number,y:number,z:number,s:number){
 beam(b,[x,y+1.09*s,z],[x,y+.89*s,z],.017*s,.017*s,'#a89777');
 const shellStart=b.p.length/3;
 drum(b,x,z,CHIME_CAST.heights.map(t=>y+t*s),CHIME_CAST.radii.map(t=>t*s),[['#82765c','#8f8768'],['#d0b583'],['#7d806b','#919277'],['#b0a681'],['#baa981']],CHIME_CAST.sides,CHIME_CAST.seam);
 return shellStart;
}
function tongue(b:Paper,x:number,y:number,z:number,s:number){beam(b,[x,y+.48*s,z],[x+.031*s,y+.32*s,z],.020*s,.036*s,'#675b56');}
type Range={start:number,copper:number,heat:number,mid:number,end:number,x:number,y:number,z:number,size:number,id:string,root:number,prev:string};
export function makeChimes(){
 const b=new Paper(),range:Range[]=[],id='purple-bell';
 for(const s of ARCHIPELAGO[id].sites.filter(v=>v.kind==='puzzle')){
  const frame=chimeBody(s,s.order as 1|2|3),size=frame.scale,y=frame.base,start=b.p.length/3;
  const copper=bronze(b,frame.x,y,frame.z,size);const mid=b.p.length/3;tongue(b,frame.x,y,frame.z,size);
  range.push({start,copper,heat:0,mid,end:b.p.length/3,x:frame.x,y,z:frame.z,size,id:s.id,root:frame.crown,prev:''});
 }
 const geom=b.geom();geom.name='Three original field chimes · one mesh, separate pivots';
 const p=geom.getAttribute('position') as T.BufferAttribute,n=geom.getAttribute('normal') as T.BufferAttribute;
 p.setUsage(T.DynamicDrawUsage);n.setUsage(T.DynamicDrawUsage);
 // The exact impact star stays on the metal even when the child's head is in front.
 // Real light also glances over that same solid shell, so the exposed shoulder/lip reads at 844px.
 // Do not float a second star in front of the player, wire, rack or another instrument.
 const color=geom.getAttribute('color') as T.BufferAttribute; color.setUsage(T.DynamicDrawUsage);
 const original=(color.array as Float32Array).slice(),glint=new T.Color('#fff1ae');
 const ps=(p.array as Float32Array).slice(),ns=(n.array as Float32Array).slice();
 if(geom.boundingSphere)geom.boundingSphere.radius+=.33;
 // A label must respect all three *real copper bodies, including their separate actual tilt*, not only the currently selected E point.
 const sight=range.map(()=>({minX:0,minY:0,minZ:0,maxX:0,maxY:0,maxZ:0}));
 const bounds=(i:number)=>{const q=range[i],o=sight[i],v=p.array as Float32Array;o.minX=o.minY=o.minZ=Infinity;o.maxX=o.maxY=o.maxZ=-Infinity;
  for(let k=q.start*3;k<q.end*3;k+=3){const x=v[k],y=v[k+1],z=v[k+2];o.minX=Math.min(o.minX,x);o.maxX=Math.max(o.maxX,x);o.minY=Math.min(o.minY,y);o.maxY=Math.max(o.maxY,y);o.minZ=Math.min(o.minZ,z);o.maxZ=Math.max(o.maxZ,z);}
 };for(let i=0;i<range.length;i++)bounds(i);
 const mount=new T.Group(),tips=range.map(q=>{let o=new T.Object3D();o.name='world.purple.chime.'+q.id+'.clapper-tip';o.position.set(q.x+.031*q.size,q.y+.32*q.size,q.z);mount.add(o);return o;});
 const point=new T.Vector3(),norm=new T.Vector3(),pivot=new T.Vector3(),cone=new T.Vector3(),rot=new T.Quaternion(),inr=new T.Quaternion(),ax=new T.Vector3();
 // Roll around the suspended crown, not around the ground. Loose tongue has its own pin.
 const pose=(i:number,age:number,recall=false,dir=1,witnessAngle?:number)=>{
  // The three real bodies are different sizes: the same tiny angular room pulse displaced the little lip only 1.6 native pixels.
  // Couple the returning vibration to the bell's length. The smallest gets more angle but still less than a hand strike;
  // give echo its own short decay so the next bell is not obscured by the previous one's third swing.
  const s=range[i],duration=recall?24:35,active=age>=0&&age<duration,key=(active?age+':'+recall+':'+dir:'idle')+(witnessAngle===undefined?'':':w'+witnessAngle);
  if(key===s.prev)return false;s.prev=key;
  const heat=!recall&&age>=0&&age<8?(1-age/8)**1.45:0;
  if(s.heat!==heat){
   s.heat=heat;
   for(let k=s.copper;k<s.mid;k++){
    const j=k*3,h=(ps[j+1]-s.y)/s.size;
    // Facets stay distinct. Rolled lip and exposed shoulder catch more than the cut-in band.
    const w=heat*(h>.68||h<.49?.94:.62);
    color.setXYZ(k,original[j]+(glint.r-original[j])*w,original[j+1]+(glint.g-original[j+1])*w,original[j+2]+(glint.b-original[j+2])*w);
   }
   color.addUpdateRange(s.copper*3,(s.mid-s.copper)*3);color.needsUpdate=true;
  }
  const t=active?(age+.67):0,energy=chimeEnergy(s.size,age,recall,dir);
  const a=witnessAngle??chimeSwing(s.size,age,energy);
  const c=-energy*.72*Math.sin(t*(.37+.017*s.size)+.19);
  ax.set(...CHIME_CAST.axis).normalize();rot.setFromAxisAngle(ax,a);inr.setFromAxisAngle(ax,c);
  pivot.set(s.x,s.root,s.z);cone.set(s.x,s.y+.72*s.size,s.z);
  for(let k=s.start;k<s.end;k++){
   const j=k*3;
   if(!active&&!witnessAngle){p.setXYZ(k,ps[j],ps[j+1],ps[j+2]);n.setXYZ(k,ns[j],ns[j+1],ns[j+2]);continue;}
   point.fromArray(ps,j);norm.fromArray(ns,j);
   if(k>=s.mid){point.sub(cone).applyQuaternion(inr).add(cone);norm.applyQuaternion(inr);}
   point.sub(pivot).applyQuaternion(rot).add(pivot);norm.applyQuaternion(rot);
   p.setXYZ(k,point.x,point.y,point.z);n.setXYZ(k,norm.x,norm.y,norm.z);
  }
  point.set(s.x+.031*s.size,s.y+.32*s.size,s.z);if(active||witnessAngle)point.sub(cone).applyQuaternion(inr).add(cone).sub(pivot).applyQuaternion(rot).add(pivot);tips[i].position.copy(point);
  p.addUpdateRange(s.start*3,(s.end-s.start)*3);n.addUpdateRange(s.start*3,(s.end-s.start)*3);p.needsUpdate=n.needsUpdate=true;bounds(i);return true;
 };
 for(const s of range)s.prev='idle';
 return{geom,mount,range,pose,sight};
}
