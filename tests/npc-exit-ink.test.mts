import test from 'node:test';
import assert from 'node:assert/strict';
import {canHoldExitPaint,releaseNpcInk,type ExitPaint} from '../src/presentation/npc-exit-ink.ts';

const a={x:360,y:155,w:844,h:390};
// Input derived from the real stationary Ake close: wrapper x264,y12,
// 253.19 x 134.31; the first post-close ! locates the same head (~360,155).
const old:ExitPaint={head:a,sheet:{l:264,t:12,r:517.19,b:146.31},tail:{l:348,t:142.31,r:372,b:156.31}};
test('top-clamped Ake reading: retain the existing stationary print, not a new overhead slot',()=>{
 assert.ok(Math.floor(a.y-(old.sheet.b-old.sheet.t)-10)<12);
 assert.equal(canHoldExitPaint(old,a,[]),true);
 assert.equal(canHoldExitPaint(old,{...a,x:a.x-.73},[]),true);
 assert.equal(canHoldExitPaint(old,a,[{l:11,t:6,r:190,b:95},{l:old.sheet.r,t:6,r:681,b:92}]),true);
});

test('no stale paper on viewport change, displaced head, real overlay or clipped ink/tail',()=>{
 const ok=(view=old.head,blocks:Parameters<typeof canHoldExitPaint>[2]=[],pin=old)=>canHoldExitPaint(pin,view,blocks);
 assert.equal(ok({...a,w:568,h:320}),false);
 assert.equal(ok({...a,x:a.x+3.1}),false);
 assert.equal(ok({...a,x:NaN}),false);assert.equal(ok(a,[],{...old,head:{...a,y:NaN}}),false);
 assert.equal(ok(a,[{l:510,t:30,r:600,b:45}]),false);
 assert.equal(ok(a,[{l:359,t:151,r:361,b:154}]),false);
 assert.equal(ok(a,[],{...old,sheet:{...old.sheet,t:1}}),false);
 assert.equal(ok(a,[],{...old,tail:{...old.tail,r:844}}),false);
 assert.equal(ok(a,[{l:309,t:92,r:309,b:92}]),true); // hidden/zero-size HUD
});

test('the old paper releases only its own focus and pointer captures, once; a new owner is untouched',()=>{
 const claims=new Map<number,unknown>([[7,{}],[11,{}]]);
 let blur=0;const focused={blur:()=>{blur++}},other={blur:()=>assert.fail('foreign focus')};
 const paper={inert:false,ownerDocument:{activeElement:focused},contains:(n:unknown)=>n===focused};
 const released:number[]=[];const card={hasPointerCapture:(id:number)=>id===11,releasePointerCapture:(id:number)=>released.push(id)};
 const release=()=>releaseNpcInk(paper as unknown as HTMLElement,card as unknown as Element,claims);
 release();release();assert.equal(paper.inert,true);assert.equal(blur,1);assert.deepEqual(released,[11]);assert.equal(claims.size,0);
 paper.inert=false;paper.ownerDocument.activeElement=other;release();assert.equal(blur,1);
});
