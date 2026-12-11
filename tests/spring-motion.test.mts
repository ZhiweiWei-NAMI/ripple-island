import assert from 'node:assert/strict';
import test from 'node:test';
import {bindThumbTap} from '../src/presentation/two-thumb-menu.ts';
import {readFileSync} from 'node:fs';

type Event=Parameters<ReturnType<ReturnType<typeof bindThumbTap>>['onPointerDown']>[0];
test('physical secondary tap accepts the unchanged near edge; drag, cancel, replay and foreign pointer stay out',()=>{
const nativeBounds={left:100,right:144,top:200,bottom:244};
let captured:number[]=[];
const fakeEl={getBoundingClientRect:()=>nativeBounds,setPointerCapture:(n:number)=>captured.push(n)};
const evt=(extra:object):Event=>({currentTarget:fakeEl,clientX:122,clientY:201,button:0,pointerType:'touch',isPrimary:false,pointerId:2,timeStamp:100,preventDefault(){},...extra}) as unknown as Event;
const binder=bindThumbTap('touch',new WeakMap());let fired=0;
const tap=binder(()=>fired++);
tap.onPointerDown(evt({}));tap.onPointerUp(evt({timeStamp:225}));
assert.equal(fired,1);assert.deepEqual(captured,[2]);
tap.onClick(evt({detail:1,timeStamp:235}) as never);assert.equal(fired,1,'compat duplicate suppressed');
tap.onPointerDown(evt({}));tap.onPointerUp(evt({clientY:218,timeStamp:400}));assert.equal(fired,1,'real 17px drag rejected');
tap.onPointerDown(evt({}));tap.onPointerUp(evt({clientY:199,timeStamp:400}));assert.equal(fired,1,'released outside blocked');
tap.onPointerDown(evt({}));tap.onPointerCancel(evt({}));tap.onPointerUp(evt({timeStamp:400}));assert.equal(fired,1,'cancel blocks tap');
tap.onPointerDown(evt({}));tap.onPointerUp(evt({pointerId:3,timeStamp:400}));assert.equal(fired,1,'unrelated touch cannot finish contact');
tap.onClick(evt({detail:0,timeStamp:420}) as never);assert.equal(fired,2,'keyboard click remains admitted');
tap.onPointerDown(evt({isPrimary:true,pointerId:1}));tap.onPointerUp(evt({isPrimary:true,pointerId:1,timeStamp:400}));assert.equal(fired,2);
tap.onClick(evt({detail:1,timeStamp:411}) as never);assert.equal(fired,3,'normal click preserved');

});

test('paper transitions do not own interactive geometry; exit is immediately inert',()=>{
const read=(p:string)=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
const c=read('presentation/deck-motion.css'),r=read('presentation/DeckMotion.tsx');
assert.match(c,/data-deck-veil="leaving"\],\[data-deck-veil="leaving"\] \* \{pointer-events:none!important/);
assert.match(r,/inert=\{!active\} aria-hidden=\{!active\|\|undefined\}/);
assert.doesNotMatch(c,/transform:/);assert.match(c,/\)::__?after|\)::after/);
assert.match(c,/prefers-reduced-motion:no-preference/);
assert.match(read('base.css'),/--spring-pop: cubic-bezier\(0\.34, 1\.56, 0\.64, 1\)/);
assert.match(read('base.css'),/--spring-press-scale: 0\.92/);
assert.match(r,/Fragment key=\{visit\.number\}/);
assert.match(r,/else if\(still\)retain\(false\)/);
assert.match(r,/e.propertyName===.opacity./);
});
