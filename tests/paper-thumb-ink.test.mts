import assert from 'node:assert/strict';
import test from 'node:test';
import { bindThumbTap } from '../src/presentation/two-thumb-menu.ts';

test('real secondary binder paints same button without changing accepted coordinates or keyboard commit',()=>{
 let fired=0;
 const button={dataset:{} as Record<string,string>,disabled:false,getAttribute:()=>null,
  getBoundingClientRect:()=>({left:0,right:44,top:0,bottom:44}),
  setPointerCapture:(n:number)=>assert.equal(n,2)};
 const tap=bindThumbTap('touch',new WeakMap())(()=>{fired++;});
 const e=(extra:object={})=>({currentTarget:button,pointerId:2,button:0,pointerType:'touch',isPrimary:false,clientX:22,clientY:1,timeStamp:100,preventDefault(){},...extra}) as unknown as Parameters<typeof tap.onPointerDown>[0];
 tap.onPointerDown(e()); assert.equal(button.dataset.paperHeld,'2');
 tap.onPointerUp(e({pointerId:3})); assert.equal(button.dataset.paperHeld,'2'); assert.equal(fired,0);
 tap.onPointerUp(e({timeStamp:120})); assert.equal(button.dataset.paperHeld,undefined); assert.equal(fired,1);
 tap.onClick(e({detail:1,timeStamp:125}) as never); assert.equal(fired,1);
 tap.onClick(e({detail:0,timeStamp:130}) as never); assert.equal(fired,2);
 tap.onPointerDown(e()); tap.onPointerCancel(e()); tap.onPointerUp(e()); assert.equal(fired,2); assert.equal(button.dataset.paperHeld,undefined);
 tap.onPointerDown(e()); tap.onLostPointerCapture(e()); assert.equal(button.dataset.paperHeld,undefined);
 tap.onPointerDown(e()); tap.onPointerUp(e({clientY:-1})); assert.equal(fired,2); assert.equal(button.dataset.paperHeld,undefined);
});

test('an unmounting owner gets one real release box before synchronous navigation, not for cancel, drag or replay',()=>{
 const steps:string[]=[];
 const button={dataset:{} as Record<string,string>,disabled:false,getAttribute:()=>null,
   getBoundingClientRect:()=>({left:0,right:44,top:0,bottom:44}),
   setPointerCapture:()=>{}};
 const tap=bindThumbTap('touch',new WeakMap())(()=>steps.push('route'),origin=>{
   assert.equal(origin,button);steps.push('paint');
 });
 const e=(extra:object={})=>({currentTarget:button,pointerId:2,button:0,pointerType:'touch',isPrimary:false,clientX:22,clientY:1,timeStamp:100,preventDefault(){},...extra}) as unknown as Parameters<typeof tap.onPointerDown>[0];
 tap.onPointerDown(e());tap.onPointerUp(e({pointerId:3}));assert.deepEqual(steps,[]);
 tap.onPointerUp(e({timeStamp:120}));assert.deepEqual(steps,['paint','route']);
 tap.onClick(e({detail:1,timeStamp:125}) as never);assert.deepEqual(steps,['paint','route']);
 tap.onPointerDown(e());tap.onPointerCancel(e());tap.onPointerUp(e());assert.deepEqual(steps,['paint','route']);
 tap.onPointerDown(e());tap.onPointerUp(e({clientY:-1}));assert.deepEqual(steps,['paint','route']);
 tap.onClick(e({detail:0,timeStamp:150}) as never);assert.deepEqual(steps,['paint','route','paint','route']);
});
