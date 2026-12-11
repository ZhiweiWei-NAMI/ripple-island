import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {MAPLE_BURN_TICKS as BURN, MAPLE_OPEN, MAPLE_FUSE_ARRIVAL as ARRIVE, mapleFireAge} from '../src/game/maple-fuse.ts';
import {ARCHIPELAGO,RED_VINE_GATE as gate,walkable,groundHeight,siteOf,signedLand} from '../src/islands/world.ts';
import {route,input} from './route-tools.ts';
import {validateMapleDoor} from './maple-door-play.ts';
import * as T from 'three';
import {mapleBurnPaper,bindVineAsh} from '../src/scene/mapleFusePaper.ts';
import type {Cmd} from '../src/game/simulation.ts';
const earned=(name:string)=>JSON.parse(readFileSync(new URL('./fixtures/'+name,import.meta.url),'utf8'));
const approach=earned('earned-ember-entries.json').brazier, lockedGate=earned('earned-maple-fox-gate.json');
await readyPhysics();
const start=(d=approach)=>{const g=new CampaignGame('low');assert.ok(g.load(d));g.start();return g;};
const J=(g:CampaignGame,i:number)=>{const j=[1,30,59,88,117,146].includes(i);g.step(input({x:+j,edges:new Set<Cmd>(j?['attack']:[]),heldAttack:j}));};
const pass=(g:CampaignGame)=>walkable('red-maple',gate.inside,.32,g.journey.flags);
test('three real J cuts light the registered bowl at tick 67, keep the collision and chest shut until tick 127, and cannot reignite',()=>{
 const g=start(),s=g.state,j=g.journey,N=s.tick,L=siteOf('red-maple','puzzle')!,C=siteOf('red-maple','chest')!;
 try{
   assert.equal(s.context?.id,L.id);assert.equal(L.label,'余烬灯盆');
   assert.equal(ARCHIPELAGO['red-maple'].sites.filter(q=>q.kind==='puzzle').length,1);
   const marks:number[][]=[],contacts:number[]=[],rope:number[]=[];
   const balance=j.crystals;
   for(let t=1;t<=190;t++){
     J(g,t);
     for(const e of s.events)if(e.tick===s.tick){
       if(e.kind==='ember-mark')marks.push([e.tick-N,e.emberMark!.count]);
       if(e.kind==='ember-contact'&&e.targetId===MAPLE_OPEN){contacts.push(t);assert.ok(Math.hypot(e.x-L.x-.21,e.z-L.z+.08)<.001);}
       if(e.kind==='chest-rope'){rope.push(t);assert.ok(Math.hypot(e.x-C.x,e.z-C.z)<.001);}
     }
     const expected=t<67?-1:Math.min(BURN,t-67);
     assert.equal(mapleFireAge(j),expected,'real fuse age at '+t);
     assert.equal(pass(g),t>=127,'actual collision filter at '+t);
     assert.equal(j.flags.includes('chest:red-maple'),false);
     assert.equal(j.crystals,balance);
   }
   assert.deepEqual(marks,[[9,1],[38,2],[67,3]]);assert.deepEqual(contacts,[67]);assert.deepEqual(rope,[127]);
   assert.equal(j.flags.filter(f=>f===MAPLE_OPEN).length,1);
   validateMapleDoor(g,true); // walk to and through the door into the secret room; real E x2 still grants only +7.
 }finally{g.dispose();}
});
test('a genuine half-burn save is cold-resumable, pausing consumes no simulated time; an older illuminated save never replays',()=>{
 const g=start();
 try{
   for(let i=1;i<=91;i++)J(g,i);
   const book=JSON.parse(JSON.stringify(g.diary()));assert.equal(book.journey.mapleFuse,24);assert.ok(!book.journey.flags.includes(MAPLE_OPEN));
   const cold=start(book);
   try{
     assert.equal(mapleFireAge(cold.journey),24);cold.pause(true);
     const t=cold.state.tick;for(let k=0;k<121;k++)cold.step(input());assert.equal(cold.state.tick,t);
     assert.equal(mapleFireAge(cold.journey),24);assert.equal(pass(cold),false);cold.pause(false);
     for(let k=1;k<=35;k++){cold.step(input());assert.equal(pass(cold),false);}
     assert.equal(mapleFireAge(cold.journey),59);cold.step(input());assert.equal(pass(cold),true);
     const done=cold.diary();assert.equal(done.journey!.mapleFuse,undefined);
     const old=start(done);
     try{
       for(let k=0;k<90;k++)old.step(input());
       assert.equal(mapleFireAge(old.journey),60);assert.equal(pass(old),true);
       assert.ok(!old.state.events.some(e=>e.kind==='chest-rope'||e.kind==='ember-contact'));
     }finally{old.dispose();}
   }finally{cold.dispose();}
 }finally{g.dispose();}
});
test('an earned three-seal traveller cannot burn the vine by visiting, inspecting or swinging at the same bowl',()=>{
 const g=start(lockedGate),L=siteOf('red-maple','puzzle')!,j=g.journey;
 try{
   assert.equal(j.skills.includes('ember'),false);
   route(g,{x:L.x,z:L.z+.75},.12);for(let i=0;i<5;i++)g.step(input());
   assert.equal(g.state.context?.id,L.id);g.step(input({edges:new Set(['interact'])}));
   let faced=0;
   for(let k=1;k<=150;k++){
     const h=g.state.hero,dx=L.x-h.x,dz=L.z-h.z,d=Math.hypot(dx,dz),tap=[1,30,59].includes(k);
     g.step(input({x:tap?dx/d:0,z:tap?dz/d:0,edges:new Set<Cmd>(tap?['attack']:[]),heldAttack:tap}));
     if(h.phase==='attack'&&h.phaseT===8){const delta=h.attackYaw-Math.atan2(dx,dz);
       if(d<1.72&&Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<1.1)faced++;}
   }
   assert.equal(faced,3);
   assert.equal(mapleFireAge(j),-1);assert.equal(pass(g),false);assert.equal(j.ember,0);
   assert.ok(!g.state.events.some(e=>e.kind==='ember-start'||e.kind==='ember-mark'||e.kind==='chest-rope'));
   validateMapleDoor(g,false); // run and roll at the actual closed threshold, do not pass or collect.
 }finally{g.dispose();}
});
test('the native, three-dimensional fuse samples land from the one bowl to the real vine knot; the orange flame persists by the bowl alone',()=>{
 const m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),f=mapleBurnPaper(m,m),pot=siteOf('red-maple','puzzle')!;
 try{
   f.pose(-1,90,false);assert.ok(!f.flame.visible&&!f.tip.visible&&!f.trail.visible);
   f.pose(0,91,false);assert.ok(f.flame.visible&&f.tip.visible);
   const p=f.tip.position.clone();assert.ok(Math.hypot(p.x-pot.x-.21,p.z-pot.z+.08)<.001);assert.ok(Math.abs(p.y-groundHeight('red-maple',pot)-.31)<.01);
   let walked=0;
   for(let n=1;n<=ARRIVE;n++){
      f.pose(n,91+n,false);const v=f.tip.position;
      const step=v.distanceTo(p);assert.ok(step>.2&&step<1.2);walked+=step;
      assert.ok(signedLand(ARCHIPELAGO['red-maple'],v)<=0,'never cut through water');
      assert.ok(v.y>=groundHeight('red-maple',v)+.049,'filament remains above its terrain');
      p.copy(v);
   }
   assert.ok(walked>22&&walked<=f.length+.001);
   assert.ok(Math.hypot(p.x-gate.center.x,p.z-gate.center.z)<.060);
   assert.ok(Math.abs(p.y-groundHeight('red-maple',gate.center)-.76)<.03);
   f.pose(55,145,true);assert.ok(f.flame.visible&&!f.tip.visible&&!f.trail.visible);
   f.pose(60,700,true);assert.ok(f.flame.visible&&!f.tip.visible);assert.equal(f.flame.position.y,groundHeight('red-maple',f.flame.position)+.31);
 }finally{f.dispose();m.dispose();}
});
test('ash only changes real closed paper triangles after the head arrives; supports stay intact and an earlier save restores the original paper',()=>{
 const p=new T.BufferGeometry(),xyz=[-.8,0,.02,-.76,.39,.04,-.72,0,.02, -.20,.66,.02,.16,.70,.02,.03,.91,-.06, .67,.61,.02,.81,.79,.06,.70,.75,.03];
 p.setAttribute('position',new T.Float32BufferAttribute(xyz,3));p.setAttribute('color',new T.Float32BufferAttribute(xyz.map(()=>.32),3));
 const hash=()=>Array.from(p.getAttribute('position').array),home=hash(),ink=Array.from(p.getAttribute('color').array),ash=bindVineAsh(p,3);
 try{
  for(const t of [-1,0,24,38]){ash(t,false);assert.deepEqual(hash(),home);}
  ash(44,false);const curl=hash();assert.deepEqual(curl.slice(0,9),home.slice(0,9));assert.notDeepEqual(curl.slice(9,18),home.slice(9,18));
  assert.deepEqual(curl.slice(18),home.slice(18),'far shoulder does not go first');
  ash(59,false);const spent=hash();assert.notDeepEqual(spent.slice(18),home.slice(18));
  assert.notDeepEqual(Array.from(p.getAttribute('color').array),ink);
  ash(60,false);ash(-1,false);assert.deepEqual(hash(),home);assert.deepEqual(Array.from(p.getAttribute('color').array),ink);
 }finally{p.dispose();}
});
