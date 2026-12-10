import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cliffCourse as c,newCliffView,updateCliffView as sample} from '../src/scene/cliffCourse.ts';
import {ARCHIPELAGO,GLIDE_RINGS} from '../src/islands/world.ts';
const keys=['morning-moss','moon-shell','purple-bell','red-maple','wind-lantern'] as const;
const book={island:'wind-lantern',region:'land',travel:'foot',skills:['glide'],keys:[...keys]} as const;
const dt=1/60;
test('the paper, cloth and scenic shot reference the actual runway and order-one thermal',()=>{
 assert.equal(c.pad,ARCHIPELAGO['wind-lantern'].sites.find(s=>s.kind==='updraft'));
 assert.equal(c.ring,GLIDE_RINGS.find(r=>r.order===1));
 const dx=c.ring.x-c.pad.x,dz=c.ring.z-c.pad.z,d=Math.hypot(dx,dz);assert.ok(Math.abs(Math.sin(c.yaw)-dx/d)<1e-12&&Math.abs(Math.cos(c.yaw)-dz/d)<1e-12);
 assert.ok(Math.abs(Math.cos(c.clothAngle)-dx/d)<1e-12&&Math.abs(Math.sin(c.clothAngle)-dz/d)<1e-12);
});
test('a grounded runner keeps the same vertical camera. Only a qualified nearby pilot gets the establishing shot',()=>{
 const q=newCliffView();
 for(const j of [undefined,{...book,keys:[]},{...book,skills:[]},{...book,island:'lighthouse-center'},{...book,travel:'boat',region:'sea'},{...book,region:'arena'}]){
  sample(q,j,c.pad,1,dt);assert.equal(q.compose,0);assert.equal(q.rise,0);
 }
 const trials=[0,1.2,2,3,4,4.7,6].map(d=>sample(q,book,{x:c.pad.x+d,z:c.pad.z},1,dt).compose);
 assert.equal(trials[0],1);assert.equal(trials[1],1);assert.equal(trials.at(-1),0);
 assert.ok(trials.every((k,i)=>i===0||k<=trials[i-1]));assert.equal(q.rise,0);assert.equal(q.air,false);
});
test('only actual start at this pad gains a gentle monotone lift, not other glides or a flyby',()=>{
 const q=newCliffView(),air={...book,travel:'glide',region:'sea'};
 sample(q,book,c.pad,3,dt);const ar=Array.from({length:100},()=>sample(q,air,c.pad,3,dt).rise);assert.ok(ar[0]>0&&ar[0]<.02);assert.ok(ar.every((x,i)=>i===0||x>=ar[i-1]));assert.ok(ar.at(-1)!>.99);
 sample(q,{...book,island:'lighthouse-center'},c.pad,4,dt);assert.equal(q.rise,0);assert.equal(q.compose,0);
 sample(q,air,{x:c.pad.x+8,z:c.pad.z},4,dt);sample(q,air,c.pad,4,dt);assert.equal(q.rise,0);assert.equal(q.compose,0);
});
