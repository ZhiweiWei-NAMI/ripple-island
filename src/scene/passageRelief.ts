import * as T from 'three';
import {groundHeight,OCEAN_Y} from '../islands/world.ts';
import type {IslandId} from '../islands/contract.ts';
import {makeLookoutCoast} from './lookoutCoasts.ts';
import {beaconFoot,quayLights} from './passageOptics.ts';
import {COASTS} from '../islands/world-data/coast-polygons.ts';
import {Paper,arc,ccw,normal,type Pt} from './paperGeometry.ts';
import {tower} from './coastLand.ts';
export function quayGeometry(id:IslandId){
 const b=new Paper(),eyes=quayLights.find(d=>d.id===id)!.eyes;
 for(let i=0;i<eyes.length;i++){
   const p=eyes[i],inner=i?'#b9f5dc':'#ffe7b3',trim=i?'#86d7cb':'#e4ad79';
   for(const [r,y,width,ink] of [[.58,.054,.17,'#285763'],[.58,.061,.091,inner]] as const)
     arc(b,p.x,OCEAN_Y+y,p.z,r,r,0,Math.PI*2,width,ink,36);
   for(let j=0;j<3;j++){const a=.19+j*Math.PI*2/3+i*.45;
     arc(b,p.x,OCEAN_Y+.055,p.z,.79,.79,a,a+.86,.068,'#28616a',8);
     arc(b,p.x,OCEAN_Y+.063,p.z,.79,.79,a+.05,a+.80,.042,trim,8);}
 }
 const g=b.geom();g.name='actual-port-and-starboard-water-rings/'+id;return g;
}
export function horizonCoast(id:IslandId){
 // Retain the original holes, paths, proper shore profile and its props at
 // native metre coordinates; the centre uses the same detailed physical tower
 // as the playable court, including its rail, masonry and dormant glass.
 const g=makeLookoutCoast(id,id!=='lighthouse-center'),water=new Paper();
 // Ground the headlands with the real outline at the waterline. A narrow
 // paper-foam lip falls into a translucent farther strip of real sea,
 // rather than a hard rectangular shelf floating above the background.
 for(const loop of COASTS[id]){
    const ring=ccw((loop as Pt[]).map(p=>[p[0],p[1]])),dirs=ring.map((_,i)=>normal(ring,i));
    for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length,P=(k:number,o:number,y:number):[number,number,number]=>[ring[k][0]+dirs[k][0]*o,y,ring[k][1]+dirs[k][1]*o];
      water.quad(P(i,.0,OCEAN_Y+.054),P(j,.0,OCEAN_Y+.054),P(j,.45,OCEAN_Y+.015),P(i,.45,OCEAN_Y+.015),'#b5cfc2');
      water.quad(P(i,.45,OCEAN_Y+.015),P(j,.45,OCEAN_Y+.015),P(j,1.04,OCEAN_Y-.05),P(i,1.04,OCEAN_Y-.05),'#7ba8a6');
    }
 }
 const x=beaconFoot.x,z=beaconFoot.z,b=new Paper(),light=new Paper();
 if(id==='lighthouse-center')tower(b,light,[],[],x,groundHeight(id,beaconFoot),z,1.21);
 const out=new T.BufferGeometry(),n=g.getAttribute('position').count,f=water.p.length/3,m=b.p.length/3,k=light.p.length/3;
 const flat=(name:string,a:number[],b:number[],c:number[])=>new Float32Array([...g.getAttribute(name).array,...a,...b,...c]);
 out.setAttribute('position',new T.BufferAttribute(flat('position',water.p,b.p,light.p),3));
 out.setAttribute('normal',new T.BufferAttribute(flat('normal',water.n,b.n,light.n),3));
 out.setAttribute('color',new T.BufferAttribute(flat('color',water.c,b.c,light.c),3));
 // -1 = waterwash, 0 = authentic coast/prop, 1 = masonry, 2 = panes.
 const pane=new Float32Array(n+f+m+k);pane.fill(-1,n,n+f);pane.fill(1,n+f,n+f+m);pane.fill(2,n+f+m);out.setAttribute('pane',new T.BufferAttribute(pane,1));
 g.dispose();return out;
}
