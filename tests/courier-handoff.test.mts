import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierHandoff} from '../src/actors/courierHandoff.ts';

const dt=1/60, y=new Vector3(0,1,0), x=new Vector3(1,0,0);
const deg=(a:Quaternion,b:Quaternion)=>a.angleTo(b)*180/Math.PI;
const q=new Quaternion();
const angle=(d:number,axis=y)=>new Quaternion().setFromAxisAngle(axis,d*Math.PI/180);
const world=(o:ReturnType<typeof makeCourier>['b'][string])=>o.getWorldQuaternion(new Quaternion());
test('a noncontact pose settles the composed wrist and its separate folded hinge without a one-frame snap',()=>{
 const r=makeCourier(),m=new CourierHandoff(r),{armR,elbowR,handR,blade,bladeLeaf}=r.b;
 try{
  m.begin('explore',dt,9);
  const palm=world(handR),paper=world(blade),startingFold=bladeLeaf.quaternion.clone();
  m.begin('guard',dt,0);
  armR.quaternion.multiply(angle(81));elbowR.quaternion.multiply(angle(70,x));handR.quaternion.multiply(angle(65));
  blade.quaternion.multiply(angle(127,x));bladeLeaf.quaternion.multiply(angle(-30.42));
  assert.equal(m.wrists(),true);assert.equal(m.weapon(),true);
  assert.ok(deg(palm,world(handR))<=28.0001);
  assert.ok(deg(paper,world(blade))<=31.0001);
  assert.ok(deg(startingFold,bladeLeaf.quaternion)<30.42);
  const seen=world(handR);
  m.begin('explore',dt,0,true);
  armR.quaternion.copy(angle(-51));elbowR.quaternion.copy(angle(-45,x));handR.quaternion.copy(angle(144));
  m.wrists();m.weapon();assert.ok(deg(seen,world(handR))<=28.0001);
 }finally{r.dispose();}
});
test('an active authored blade or a real reset cannot inherit a noncontact pose layer',()=>{
 const r=makeCourier(),m=new CourierHandoff(r),{handR,blade,bladeLeaf}=r.b;
 try{
  m.begin('explore',dt,9);m.begin('guard',dt,0);
  handR.quaternion.multiply(angle(59,x));m.wrists();m.weapon();
  m.begin('attack',dt,6);
  handR.quaternion.copy(angle(150));blade.quaternion.copy(angle(67,x));bladeLeaf.quaternion.copy(q.identity());
  assert.equal(m.wrists(),false);assert.equal(m.weapon(),false);
  assert.ok(deg(handR.quaternion,angle(150))<.00001);
  assert.ok(deg(blade.quaternion,angle(67,x))<.00001);
  assert.ok(deg(bladeLeaf.quaternion,q)<.00001);
  m.reset();m.begin('explore',dt,0);
  handR.quaternion.copy(angle(18,x));
  assert.equal(m.wrists(),false);assert.equal(m.weapon(),false);
  assert.ok(deg(handR.quaternion,angle(18,x))<.00001);
 }finally{r.dispose();}
});
