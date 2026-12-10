// One cut bank behind the existing rear candle; never a second doorway, full
// roof, new collision or a distant-island mask. Keep the south and east open.
import {ARCHIPELAGO,signedLand} from '../islands/world.ts';
import {mouthAt,thresholdLamps} from '../islands/world-data/bell-threshold.ts';
import type {Paper,Vec} from './paperGeometry.ts';
export function rearCandleNiche(b:Paper,y:number){
 const wick=thresholdLamps[1],p=mouthAt(wick.t,wick.v),at=(s:number,h:number,z:number):Vec=>[p.x+s,y+h,z];
 // Sample the real NORTH shore at each fold. The thin stone skirt grows out
 // of the unwalkable coast instead of inventing a wall across an existing path.
 function bank(s:number){const x=p.x+s;let hi=p.z,lo=p.z-2.35;
  for(let j=0;j<18;j++){const z=(hi+lo)*.5;if(signedLand(ARCHIPELAGO['purple-bell'],{x,z})<.035)hi=z;else lo=z;}return lo;}
 const stations=[[-1.10,.36],[-.92,.82],[-.71,1.16],[-.48,1.53],[-.22,1.82],[.09,1.97],[.43,1.86],[.70,1.60],[.93,1.29],[1.18,.87],[1.36,.30]];
 const sections=stations.map(([s,h],i)=>{const z=bank(s);return [
  at(s,-.19,z-.026),at(s,.17*h,z-.036),at(s,.50*h,z-.085),at(s,.57*h,z-.088),at(s,.89*h,z-.16),at(s,h,z-.24),
  at(s,h-.03-(i%3)*.018,z-.46),at(s,-.25,z-.52)];});
 const strata=[['#48516f','#505977'],['#576384','#637493','#5d6b8d'],['#8588a8','#8589a5'],['#5c6080','#676c91','#6b728e'],['#8991a9','#858da4'],['#a6a5b7','#b0adb9'],['#48485f','#54536d']];
 for(let i=1;i<sections.length;i++){const a=sections[i-1],c=sections[i];for(let k=0;k<strata.length;k++){const cs=strata[k];b.tri(a[k],c[k],c[k+1],cs[(i+k)%cs.length]);b.tri(a[k],c[k+1],a[k+1],cs[(i+2*k+1)%cs.length]);}}
 b.surface(sections[0],'#5b5c76');b.surface(sections[sections.length-1],'#5a627e');
 // Splayed reveal, dark folded shell and a keystone frame: the warm wick sits
 // in front of an actual cavity. Only the two earlier buttresses support it.
 const loop=(rx:number,sill:number,sp:number,rise:number)=>{const u:[[number,number],...([number,number])[]]=[[-rx,sill],[rx,sill],[rx,sp]];
  for(let j=1;j<=8;j++){const a=Math.PI*j/8;u.push([rx*Math.cos(a),sp+rise*Math.sin(a)]);}return u;};
 const outer=loop(.455,.688,1.28,.665),lip=loop(.339,.785,1.265,.465),inner=loop(.288,.855,1.255,.385);
 const face=p.z-.097,back=p.z-.487,vert=(q:number[],z:number)=>at(q[0],q[1],z);
 const mid=at(-.028,1.24,back-.048);
 for(let i=0;i<outer.length;i++){const k=(i+1)%outer.length;
  const A=vert(outer[i],face),B=vert(outer[k],face),L=vert(lip[i],face+.012),K=vert(lip[k],face+.012),M=vert(inner[i],back),N=vert(inner[k],back);
  b.quad(A,B,K,L,['#8c89a3','#807e9b','#9994aa','#9191a6'][i%4]);b.quad(L,K,N,M,['#65708a','#786679','#776477','#655e78'][i%4]);
  b.tri(M,N,mid,['#655a76','#625973','#71647c'][i%3]);
  b.quad(B,A,vert(outer[i],back-.014),vert(outer[k],back-.014),i>2?'#787d99':'#636782');
 }
}
