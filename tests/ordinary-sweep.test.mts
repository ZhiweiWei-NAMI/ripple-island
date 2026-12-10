import test from 'node:test';import assert from 'node:assert/strict';
import {MossGame,pawn}from'../src/game/simulation.ts';import{readyPhysics}from'../src/game/physics.ts';
import {ORDINARY_CUT,ordinaryBladeYaw,ordinaryBisector,ordinaryInFront}from'../src/game/ordinary-geometry.ts';
import {ordinaryContacts}from'../src/game/ordinary-cut.ts';import {STANDARD_CUT_BODY}from'../src/game/cut-contact.ts';
await readyPhysics();
const front=(x:number,z:number,id:string)=>Object.assign(pawn({x,z},24,Math.PI),{id});
test('ordinary arc uses the fixed hilt offset, finite authored length, and a wider visual arc for both swing directions',()=>{
 assert.equal(ORDINARY_CUT.hilt,.26);assert.equal(ORDINARY_CUT.radius,1.559448);assert.ok(ORDINARY_CUT.radius>1.48&&ORDINARY_CUT.radius<1.58);
 for(const variant of [0,1]) {const a=ordinaryBladeYaw(0,variant,6),b=ordinaryBladeYaw(0,variant,11);assert.ok(Math.abs(Math.abs(a-b)-1.7)<1e-9);assert.ok(Math.abs(ordinaryBisector(0,variant)-(a+b)/2)<1e-12);}
});
test('same ordinary arc can return two exposed targets, excludes each already processed, and a real-height rock masks only its rays',()=>{
 const g=new MossGame('low');try{
 const h=front(0,0,'hero'),a=front(-.32,1.39,'a'),b=front(.52,1.78,'b'),back=front(-.4,-.22,'back'),far=front(0,.26+STANDARD_CUT_BODY+1.689,'far');
 h.attackYaw=0;
 assert.equal(ordinaryInFront(h,back),false);
 const hits=ordinaryContacts(g.state,h,8,[a,b,back,far],[],new Set());
 assert.deepEqual(hits.filter(o=>o.type==='body').map(o=>o.who.id).sort(),['a','b']);
 const once=ordinaryContacts(g.state,h,8,[a,b,back,far],[],new Set([a]));
 assert.deepEqual(once.filter(o=>o.type==='body').map(o=>o.who.id),['b']);
 const cover={x:0,z:.79,r:.44,h:1.32,id:'slate'};
 const blocked=ordinaryContacts(g.state,h,8,[a,b,back,far],[cover],new Set());
 assert.ok(blocked.some(o=>o.type==='cover'));assert.equal(blocked.some(o=>o.type==='body'),false);
 assert.equal(ordinaryContacts(g.state,h,8,[a,b],[{...cover,h:.1}],new Set()).filter(o=>o.type==='body').length,2);
 }finally{g.dispose();}
});
