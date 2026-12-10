import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {warmPaneCount,lensYaw,airGlass,BEAM_PITCH,BEAM_OFFSET,seaLensReceiver} from '../src/scene/beaconOptics.ts';
import {OCEAN_Y} from '../src/islands/world.ts';
test('the eight actual pane ranges are monotone for a fresh cue; vested lamps do not replay',()=>{
  for(let t=0;t<180;t++)assert.equal(warmPaneCount(t/60),Math.min(8,1+Math.floor(t/18)));
  assert.equal(warmPaneCount(-1),0);assert.equal(warmPaneCount(Infinity),8);
  const s={epoch:2,tick:130,mode:'approach',hero:{x:25,z:-32},events:[{id:8,kind:'ending',epoch:2,tick:89,source:'hero',target:'world'}],journey:{ending:'lit',island:'lighthouse-center'}} as any;
  const a=lensYaw(s);s.journey.island='morning-moss';s.tick+=60;assert.ok(Math.abs(lensYaw(s)-a-.33)<1e-10);
});
test('the true oriented Fresnel mesh intersects the receiver: physical axes, both presets, dormant reset',()=>{
  const sea=seaLensReceiver(),o=new T.Vector4(),sc=new T.Scene(),g=new T.Group(),r=new T.Group(),m=new T.Mesh(airGlass());r.name='moving-lighthouse-light';m.position.set(...BEAM_OFFSET);m.rotation.z=Math.PI/2-BEAM_PITCH;r.add(m);g.add(r);g.position.set(22.4,3.412,-33.06);g.rotation.y=.19;sc.add(g);
  for(let i=0;i<16;i++){r.rotation.y=i*Math.PI/8;sc.updateMatrixWorld(true);sea(sc,true,o);
    const tip=m.localToWorld(new T.Vector3(0,m.geometry.parameters.height/2,0)),base=m.localToWorld(new T.Vector3(0,-m.geometry.parameters.height/2,0)),real=base.sub(tip);
    const foot=tip.clone().addScaledVector(real,(OCEAN_Y-tip.y)/real.y);
    assert.ok(Math.hypot(foot.x-o.x,foot.z-o.y)<1e-8);
    assert.ok(o.z*real.x+o.w*real.z>0);assert.ok(Math.abs(o.z*real.z-o.w*real.x)<1e-9);
  }
  g.visible=false;sea(sc,true,o);assert.deepEqual(o.toArray(),[1e4,1e4,0,0]);m.geometry.dispose();
});
