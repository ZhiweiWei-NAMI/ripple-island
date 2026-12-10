import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh, MeshBasicMaterial, DoubleSide, Raycaster, Vector3} from 'three';
import {makeChimes,chimeRack} from '../src/scene/puzzleChimes.ts';
import {Paper} from '../src/scene/paperGeometry.ts';
import {ARCHIPELAGO} from '../src/islands/world.ts';
import {chimeBody, strikePoint} from '../src/islands/world-data/chime-layout.ts';

test('the entrance sightline to every copper skirt stays clear of timber and its two neighbours',()=>{
  // Ordinary land camera: orthographic, +8.2 vertical / +11.15 south;
  // translations and screen size do not change this world-space sightline.
  const towardCamera=new Vector3(0,8.2,11.15).normalize(),right=new Vector3(1,0,0);
  const up=towardCamera.clone().cross(right),ray=new Raycaster(),tmp=new Vector3();
  const material=new MeshBasicMaterial({side:DoubleSide}),ch=makeChimes(),bronze=new Mesh(ch.geom,material);
  const paper=new Paper();chimeRack(paper);const rack=new Mesh(paper.geom(),material);
  try {
    const all=[rack,bronze],vertices=bronze.geometry.getAttribute('position');
    for(const [i,{start,mid,end}] of ch.range.entries()) {
      let L=Infinity,R=-Infinity,B=Infinity,T=-Infinity,hits=0;
      // The top hanging wire and bottom clapper are separate suspension parts.
      // Sample the actual authored shell itself, not its rectangular screen box.
      const wireTriangles=16,shellFirst=start/3+wireTriangles,shellEnd=mid/3;
      const shell=(face:number)=>face>=shellFirst&&face<shellEnd;
      const thisBell=(face:number)=>face>=start/3&&face<end/3;
      for(let j=shellFirst*3;j<mid;j++) {
        tmp.fromBufferAttribute(vertices,j);const v=tmp.dot(up);
        L=Math.min(L,tmp.x);R=Math.max(R,tmp.x);B=Math.min(B,v);T=Math.max(T,v);
      }
      for(let row=0;row<31;row++)for(let col=0;col<31;col++){
        const x=L+(R-L)*(col+.5)/31,y=B+(T-B)*(row+.5)/31;
        ray.set(new Vector3(x,0,0).addScaledVector(up,y).addScaledVector(towardCamera,30),towardCamera.clone().negate());
        const intersects=ray.intersectObjects(all,false),target=intersects.find(v=>v.object===bronze&&shell(v.faceIndex!));
        if(!target)continue;hits++;
        const blocker=intersects.find(v=>v.distance<target.distance-1e-4&&(v.object!==bronze||!thisBell(v.faceIndex!)));
        assert.ok(!blocker,'station '+(i+1)+' is occluded along its normal entrance sightline');
      }
      assert.ok(hits>500,'real rays must intersect a substantial silhouette');
    }
  } finally {rack.geometry.dispose();ch.geom.dispose();material.dispose();}
});

test('all original interaction circles, cast sizes and reachable west approach remain those of the puzzle',()=>{
  const sites=ARCHIPELAGO['purple-bell'].sites.filter(s=>s.kind==='puzzle').sort((a,b)=>a.order!-b.order!);
  assert.deepEqual(sites.map(({x,z,reach})=>[x,z,reach]),[[39.608,-81.086,.91],[39.9,-80.678,.91],[40.118,-80.248,.91]]);
  assert.deepEqual(sites.map((s,i)=>chimeBody(s,(i+1)as 1|2|3).scale),[1.08,.83,.61]);
  const site=sites[0],bass=chimeBody(site,1);
  // The maximum distance from the E circle to the cast axis must not increase
  // compared with the old (-.828,-.024) suspension position.
  assert.ok(Math.hypot(bass.x-site.x,bass.z-site.z)<=Math.hypot(.828,.024));
  for(const [x,z] of [[38.766,-81.153],[38.840,-80.925],[39.166,-80.787]]){
    const at={x,z},rim=strikePoint(site,1,at);
    assert.ok(Math.hypot(x-site.x,z-site.z)<site.reach);
    assert.ok(Math.hypot(x-rim.x,z-rim.z)<.68,'the western stops and previous normal standing point reach the near lip without a long-range visual');
  }
});
