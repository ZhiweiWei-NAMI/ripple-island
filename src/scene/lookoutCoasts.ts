// A read-only distance LOD. Authored coastline rings, lagoons, paths and prop
// feet are shared with the playable island; no screenshots or map textures.
import * as T from 'three';
import {COASTS} from '../islands/world-data/coast-polygons.ts';
import {ARCHIPELAGO,groundHeight,ROOM_PROPS,propAnchor,towerAnchor,siteOf,OCEAN_Y} from '../islands/world.ts';
import type {IslandId} from '../islands/contract.ts';
import {paperDaybook,emberLeaves,meadowLeaves} from './daylight-palette.ts';
import {Paper,type Pt,type Vec,drum,box,ribbon,rand} from './paperGeometry.ts';

function crown(b:Paper,x:number,y:number,z:number,sc:number,colors:string[]){
  const p:Vec[]=[[-.87,.80,.16],[-.51,.85,-.55],[.25,1.0,-.66],[.8,.8,-.24],[.74,.85,.42],[.01,.94,.68]].map(([u,h,v])=>[x+u*sc,y+h*sc,z+v*sc]);
  const peak:Vec=[x-.15*sc,y+1.72*sc,z-.15*sc],bottom:Vec=[x+.03*sc,y+.43*sc,z+.10*sc];
  for(let k=0;k<p.length;k++){b.tri(p[k],peak,p[(k+1)%p.length],colors[k%colors.length]);b.tri(p[k],p[(k+1)%p.length],bottom,colors[(k+2)%colors.length]);}
  box(b,x,y,z,.16*sc,.80*sc,.11*sc,'#665349','#8b755b');
}
function profile(b:Paper,id:IslandId,withTower:boolean) {
  const a=ARCHIPELAGO[id];
  for(const [key,kind,scale] of ROOM_PROPS[id]??[]) {
    const room=a.rooms.find(q=>q.id===key);if(!room)continue;
    // Keep the projection of the real prop foot. Thicken its silhouette/ribs in the distant print.
    const {x,z}=propAnchor(room),y=groundHeight(id,{x,z}),sc=scale*({tree:1.54,mill:1.86,arch:1.47,shell:1.73,temple:1.28}[kind]);
    const p=(u:number,h:number,v:number):Vec=>[x+u*sc,y+h*sc,z+v*sc];
    if(kind==='tree'){
      const colors=id==='red-maple'?emberLeaves:meadowLeaves;
      crown(b,x,y,z,sc,colors);crown(b,x-.75*sc,y,z+.22*sc,sc*.66,colors);
    } else if(kind==='shell') {
      for(let k=0;k<8;k++){
        const point=(j:number)=>p(Math.cos(j*Math.PI/8),.12+Math.sin(j*Math.PI/8),-.16+.08*(j%2));
        b.tri(p(0,0,.30),point(k+1),point(k),['#d7a48e','#fff2dd','#b29385','#f2d5b4'][k%4]);
      }
    } else if(kind==='mill') {
      drum(b,x,z,[y,y+sc*.28,y+1.35*sc,y+1.46*sc],[.39*sc,.40*sc,.22*sc,.02*sc],[['#a18060'],['#d3b485'],['#96795d']],6);
      for(let k=0;k<4;k++){const t=.46+k*Math.PI*.5,c=Math.cos(t),s=Math.sin(t);
        const vane=(l:number,w:number)=>p(l*c-w*s,1.23+l*s+w*c,.39);
        b.quad(vane(.02,-.045),vane(.91,-.08),vane(.91,.17),vane(.25,.105),k%2?'#ba9366':'#fff2c9');}
    } else if(kind==='arch') {
      for(const s of [-1,1])box(b,x+s*.58*sc,y,z,.28*sc,1.12*sc,.36*sc,'#72617b','#b393ad');
      box(b,x,y+1.05*sc,z,1.64*sc,.20*sc,.37*sc,'#715a71','#c0a1ad');
    } else {
      b.tri(p(-.83,.94,.34),p(0,1.54,0),p(.84,.94,.34),'#ad866a');
      b.tri(p(-.83,.94,.34),p(-.78,.94,-.43),p(0,1.54,0),'#d7b687');
      b.tri(p(.84,.94,.34),p(0,1.54,0),p(.78,.94,-.43),'#bc9474');
      box(b,x,y,z,.94*sc,.95*sc,.44*sc,'#9c836a','#c0ab8a');
    }
  }
  if(id==='lighthouse-center'&&withTower){
    const {x,z}=towerAnchor(siteOf(id,'lighthouse')!),y=groundHeight(id,{x,z});
    drum(b,x,z,[y,y+.51,y+2.22,y+2.58,y+3.31,y+3.97],[.96,.72,.50,.80,.61,.03],[['#8a7d6d'],['#b1664d'],['#e0ccb0'],['#9da7a4'],['#af654d']],8);
  }
}
export function makeLookoutCoast(id:IslandId,withTower=true) {
  const paper=new Paper(),pal=paperDaybook(id),a=ARCHIPELAGO[id],rng=rand(771+id.length);
  const rings=COASTS[id] as Pt[][],points=rings.flat(),holes=rings.slice(1);
  const hull=(r:Pt[])=>r.map(([x,z])=>new T.Vector2(x,z));
  const faces=T.ShapeUtils.triangulateShape(hull(rings[0]),holes.map(hull));
  const at=([x,z]:Pt):Vec=>[x,groundHeight(id,{x,z})+.005,z];
  const top=points.map(at);
  for(const [i,j,k] of faces)paper.tri(top[i],top[k],top[j],pal.paper[0],.954+.083*rng());
  for(const ring of rings){
    for(let i=0;i<ring.length;i++){const p=at(ring[i]),q=at(ring[(i+1)%ring.length]),lo:Vec=[p[0],OCEAN_Y-.10,p[2]],lq:Vec=[q[0],OCEAN_Y-.10,q[2]];
      paper.quad(p,q,lq,lo,pal.paper[1],.87+.17*rng());}
  }
  for(const r of a.routes){
    const way:Vec[]=[];
    for(let i=0;i<r.points.length-1;i++){
      const p=r.points[i],q=r.points[i+1],n=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)/1.6);
      for(let k=0;k<n;k++){const x=p.x+(q.x-p.x)*k/n,z=p.z+(q.z-p.z)*k/n;way.push([x,groundHeight(id,{x,z})+.033,z]);}
    }
    const q=r.points[r.points.length-1];way.push([q.x,groundHeight(id,q)+.033,q.z]);
    ribbon(paper,way,r.r*(r.kind==='pier'?1.75:.85),r.kind==='pier'?'#9b8268':pal.walk);
  }
  profile(paper,id,withTower);
  const geo=paper.geom();geo.name='real-coast-and-landmarks/'+id;return geo;
}
