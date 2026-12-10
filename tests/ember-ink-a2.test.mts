import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Vector3} from 'three';
import type {Feedback,Pawn} from '../src/game/contract.ts';
import {clearReach} from '../src/game/player-reach.ts';
import {createEmberInk} from '../src/fx/ember-ink.ts';
import {createBreakDisk,createPaperGroundDisk} from '../src/fx/break-ink.ts';

const leaf = Object.freeze({count:3,via:'ordinary',targetId:'sea-lantern'} as const);
const heat=Object.freeze({id:8,tick:183,epoch:4,kind:'ember-start',source:'hero',target:'world',x:-2.0278558577,z:-.7293716883,y:.045,
 nx:.87631495,nz:.48173862,variant:0,radius:3,halfAngle:Math.PI,skillCoverMask:3,originCutActionId:9,emberMark:leaf}) as Feedback;
const led=Object.freeze({...heat,id:7,kind:'ember-mark',target:'hero',y:.86}) as Feedback;
const h=Object.freeze({x:heat.x,y:0,z:heat.z,hp:77,phase:'attack',phaseT:6,yaw:0})as Pawn;
const V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const plane={X:V(1),Y:V(0,1),N:V(0,0,1)};
const sink=()=>{const a:{p:number[][];col:string}[]=[];
 const put=(p:Vector3[],col:string)=>a.push({p:p.map(z=>z.toArray()),col});
 const ink={tri(a:Vector3,b:Vector3,d:Vector3,col:string){put([a,b,d],col);},
 quad(a:Vector3,b:Vector3,c:Vector3,d:Vector3,col:string){put([a,b,c],col);put([c,d,a],col);}};
 return {a,ink};
};
const count=(x:ReturnType<typeof sink>,col:string)=>x.a.filter(p=>p.col===col).length;
const leafCount=(x:ReturnType<typeof sink>)=>count(x,'#f0a849')/2;
const wave=(f:ReturnType<typeof createEmberInk>,t:number,calm=false)=>{const x=sink();f.wave(x.ink,t,true,calm);return x};
const seeds=(f:ReturnType<typeof createEmberInk>,n:number,t:number,calm=false)=>{const x=sink();f.seeds(x.ink,h,n,t,plane,calm);return x};

test('no third count can be made by an animation, stored meter, expired or unmatched receipt',()=>{
 const f=createEmberInk();
 assert.deepEqual([0,1,2,3].map(n=>leafCount(seeds(f,n,165))),[0,1,2,0]);
 f.start(heat);assert.equal(wave(f,183).a.length,0);
 for(const invalid of [{epoch:3},{tick:182},{originCutActionId:11},{source:'boss' as const},{emberMark:{count:2 as const,via:'ordinary' as const}},
  {emberMark:{count:3 as const,via:'brazier' as const}},{emberMark:{count:3 as const,via:'ordinary' as const,targetId:'other'}}]) {
   f.reset();f.mark({...led,...invalid});f.start(heat);
   assert.equal(leafCount(seeds(f,0,183)),0);assert.equal(wave(f,183).a.length,0);
 }
 f.mark(led);f.start(heat);
 assert.equal(wave(f,182).a.length,0);assert.equal(leafCount(seeds(f,0,182)),0);
 assert.equal(leafCount(seeds(f,0,183)),3);assert.equal(leafCount(seeds(f,0,191,true)),3);
 assert.equal(leafCount(seeds(f,0,192)),0);assert.equal(wave(f,203).a.length,0);
 f.reset();assert.equal(leafCount(seeds(f,0,183)),0);assert.equal(wave(f,183).a.length,0);
});

test('Ember never completes a brighter radius across a cover and never draws beyond actual range',()=>{
 for(const [xx,zz,m,R]of [[-2.03,-.73,3,3],[-3.4,-2.43,3,3],[-1.36,-3.24,3,3],[1.45,1.9,3,3],
  [1.97,1.8,2,3],[5,0,1,3],[-5,0,0,3],[41,67,0,2.28]]){
  const at={...heat,x:xx,z:zz,skillCoverMask:m,radius:R};const f=createEmberInk();
  f.mark({...at,id:led.id,kind:'ember-mark',target:'hero'});f.start(at);
  const profile=[183,185,189,193,198,202];
  for(const tick of profile){
   const got=wave(f,tick),calm=wave(f,tick,true);
   assert.ok(count(got,'#602337')>0&&count(calm,'#602337')>0);
   assert.ok(count(calm,'#ffd078')===0);
   assert.equal(count(got,'#ffd078')>0,tick-183<16);
   for(const {p:[a,b,c],col} of [...got.a,...calm.a])for(let i=0;i<=4;i++)for(let j=0;j<=4-i;j++){
    const x=(i*a[0]+j*b[0]+(4-i-j)*c[0])/4-xx,z=(i*a[2]+j*b[2]+(4-i-j)*c[2])/4-zz,d=Math.hypot(x,z);
    if(d<1e-10)continue;
    assert.ok(d<=R+2e-9&&d<=clearReach(at,x/d,z/d,R,m)+3e-9,{xx,zz,m,R,tick,x,z,d,col});
   }
  }
 }
});

test('the reusable footprint accepts only the designated simulation event',()=>{
 const heavy=createBreakDisk(),ember=createPaperGroundDisk('ember-start');
 heavy.begin(heat);assert.equal(heavy.event,null);
 const h={...heat,kind:'heavy-impact' as const};ember.begin(h);assert.equal(ember.event,null);
 heavy.begin(h);assert.equal(heavy.event,h);
 const a=heavy.bound.slice();
 ember.begin(heat);assert.equal(ember.event,heat);assert.deepEqual(ember.bound.slice(),a);
});
