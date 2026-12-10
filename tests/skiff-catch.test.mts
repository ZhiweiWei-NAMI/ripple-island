import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {skiffCatch,skiffCatchSail} from '../src/scene/skiffCatch.ts';
import type {GameState} from '../src/game/contract.ts';

function sample(t:number,extra={},heroY=-.37){
  return {tick:t,epoch:1,hero:{y:heroY,locomotion:'helm'},journey:{travel:'boat',region:'sea'},events:[{epoch:1,tick:80,kind:'glide-end',targetId:'boat',skiffCatchFromY:1.04}],...extra} as unknown as GameState;
}
test('only the measured exhausted-to-skiff receipt can start a landing',()=>{
  for(const ev of [{kind:'sail'},{kind:'glide-start'},{kind:'glide-end',targetId:'boat'},{kind:'glide-end',targetId:'shore',skiffCatchFromY:1.04}]){
    assert.equal(skiffCatch(sample(80,{events:[{...ev,epoch:1,tick:80}]})),null);
  }
  assert.equal(skiffCatch(sample(80,{epoch:2})),null);
  assert.equal(skiffCatch(sample(79)),null);
  assert.equal(skiffCatch(sample(84,{journey:{region:'land',travel:'foot'}})),null);
  assert.equal(skiffCatch(sample(84,{journey:{region:'sea',travel:'boat',transition:{kind:'land'}}})),null);
});
test('both motion profiles descend to the live deck and end without a trailing offset',()=>{
  for(const [calm,duration] of [[false,24],[true,18]] as const){
    let last=1.04,oldGap=1.5,seenFold=false,seenTuck=false;
    for(let i=0;i<=duration;i++){
      const deck=-.37+.015*Math.sin(i*.055),s=sample(80+i,{},deck),before=structuredClone(s),a=skiffCatch(s,calm);
      if(i===duration){assert.equal(a,null);assert.ok(oldGap<.014);continue;}
      assert(a);assert.ok(a.y>=deck&&a.y<=last+.001);assert.ok(Math.abs(a.y-last)<.132);
      assert.ok(a.lift<=oldGap+.001);assert.ok(a.fold>=0&&a.tuck>=0&&a.fold+a.tuck<=1);
      seenFold||=a.fold>.6;seenTuck||=a.tuck>.9;
      assert.deepEqual(s,before);last=a.y;oldGap=a.lift;
    }
    assert(seenFold&&seenTuck);
  }
});
test('a crease bends the existing tip down relative to the spine; neutral and final tuck use the same mesh',()=>{
 const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,2.03,.53,-1.02,1.54,-.50,1.02,1.54,-.50],3));geo.computeVertexNormals();
 const original=geo.getAttribute('position').array.slice();skiffCatchSail(geo);
 const mesh=new T.Mesh(geo),p=new T.Vector3(),tip=()=>mesh.getVertexPosition(2,p).toArray(),ridge=()=>mesh.getVertexPosition(0,p).toArray();
 const open=tip(),spine=ridge();assert.deepEqual(geo.getAttribute('position').array,original);
 mesh.morphTargetInfluences![0]=1;
 assert.ok(tip()[0]<open[0]*.30);assert.ok(ridge()[1]-tip()[1]>spine[1]-open[1]+.6);
 mesh.morphTargetInfluences![0]=0;mesh.morphTargetInfluences![1]=1;
 assert.ok(Math.abs(tip()[0])<.04&&ridge()[1]<1.02&&tip()[1]>.78&&ridge()[2]<0);
 mesh.morphTargetInfluences![1]=0;assert.deepEqual(tip(),open);geo.dispose();
});
