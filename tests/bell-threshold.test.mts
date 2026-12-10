import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {ARCHIPELAGO,walkable,routeDistance} from '../src/islands/world.ts';
import {bellMouth,mouthAt,mouthUV,mouthWash,thresholdFeet,thresholdLamps} from '../src/islands/world-data/bell-threshold.ts';
import {sectionedPaper} from '../src/scene/thresholdSection.ts';
const isle=ARCHIPELAGO['purple-bell'],path=isle.routes.find(r=>r.id==='carved-tunnel')!,dist=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
test('the original carved centreline crosses the aperture, and stays walkable in either direction',()=>{
 assert.ok(routeDistance(bellMouth,path)<1e-9);assert.ok(mouthUV(path.points[0].x,path.points[0].z).t<0);
 for(const pts of [path.points,[...path.points].reverse()]){
  for(let i=1;i<pts.length;i++)for(let j=0;j<=64;j++){const a=pts[i-1],b=pts[i],t=j/64,p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};assert.ok(walkable(isle.id,p,.32));assert.ok(thresholdFeet.every(c=>dist(c,p)>c.r+.32));}
 }
 for(const c of thresholdFeet)assert.ok(isle.colliders.includes(c));
 const to=mouthAt(0,.80);assert.equal(walkable(isle.id,to,.32),false);assert.ok(walkable(isle.id,mouthAt(0,.60),.32));
 for(const c of thresholdFeet)for(const r of isle.routes.filter(r=>r.id!=='carved-tunnel'))assert.ok(routeDistance(c,r)>c.r+.32,r.id);
});
test('cool shelter has finite sides and no entrance/room-ID step; actual wax and bounce are local',()=>{
 const amount=(t:number,v:number)=>{const p=mouthAt(t,v),s=mouthWash(p.x,p.z);return s.weight*s.inside;};let last=0;
 for(let i=0;i<100;i++){const k=-1.5+i*.029,u=amount(k,0);assert.ok(u>=last-1e-8&&u-last<.024);last=u;}assert.ok(last>.98);
 assert.equal(amount(-2.6,0),0);assert.equal(amount(3.2,0),0);assert.equal(amount(1,3.1),0);
 for(const r of isle.rooms.filter(q=>!['entrance','vestibule'].includes(q.id)))assert.equal(mouthWash(r.at.x,r.at.z).weight,0,r.id);
 for(const c of thresholdLamps){const p=mouthAt(c.t,c.v);assert.ok(c.wick>c.shelf&&c.range>1&&c.range<2.2);assert.ok(isle.rooms.filter(q=>!['entrance','vestibule'].includes(q.id)).every(r=>dist(r.at,p)>c.range));}
});
test('the cut is actual finite geometry in front of the body; rear and peripheral paper remain opaque',()=>{
 const g=new T.BufferGeometry(),pts=new Float32Array([-2,-1,1,2,-1,1,2,3,1,-2,-1,1,2,3,1,-2,3,1,-2,-1,-1,2,-1,-1,2,3,-1,-2,-1,-1,2,3,-1,-2,3,-1]),v=pts.length/3;
 g.setAttribute('position',new T.BufferAttribute(pts,3));g.setAttribute('normal',new T.BufferAttribute(new Float32Array(v*3).fill(1),3));g.setAttribute('color',new T.BufferAttribute(new Float32Array(v*3).fill(.4),3));g.setAttribute('uv',new T.BufferAttribute(new Float32Array(v*2),2));g.computeBoundingSphere();
 const d=sectionedPaper(g),c=d.cut({x:0,y:0,z:0},new T.Matrix4()),mat=new T.MeshBasicMaterial({side:T.DoubleSide}),mesh=new T.Mesh(c,mat);
 const hits=(x:number,y:number)=>new T.Raycaster(new T.Vector3(x,y,4),new T.Vector3(0,0,-1)).intersectObject(mesh,false).map(q=>q.point.z);
 for(const y of [.20,.87,1.47])assert.ok(hits(0,y).length>0&&hits(0,y).every(z=>z<0));assert.ok(hits(.85,.88).some(z=>z>.9));
 assert.ok(c.drawRange.count>0);mat.dispose();d.dispose();
});

import {rearCandleNiche} from '../src/scene/thresholdNiche.ts';
import {Paper} from '../src/scene/paperGeometry.ts';
test('the cut bank and recess occupy no walkable capsule centre, without new collision or covers',()=>{
 const b=new Paper();rearCandleNiche(b,.09);assert.ok(b.p.length/9>120);let probes=0;
 for(let i=0;i<b.p.length;i+=9)for(let a=0;a<=10;a++)for(let j=0;j<=10-a;j++){
  const u=a/10,v=j/10,w=1-u-v,x=u*b.p[i]+v*b.p[i+3]+w*b.p[i+6],z=u*b.p[i+2]+v*b.p[i+5]+w*b.p[i+8];assert.ok(!walkable('purple-bell',{x,z},.32),JSON.stringify([x,z]));probes++;
 }assert.ok(probes>8000);
});
