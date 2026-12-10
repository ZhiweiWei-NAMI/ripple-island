import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import type {GameState,Feedback} from '../src/game/contract.ts';
import {thermalLift} from '../src/scene/thermalLift.ts';
import {createThermalPaper} from '../src/fx/thermal-paper.ts';
import type {SkillInk} from '../src/fx/frame-ink.ts';

const event={kind:'updraft',tick:81,source:'world',target:'hero',id:7,epoch:4,x:0,y:2.0,z:0} as Feedback;
const sail={gliding:true,travel:'glide'} as GameState['journey'];
function view(tick:number,events:Feedback[]=[event],journey=sail){return {tick,events,epoch:4,journey};}

test('a real ride/sail catch has a continuous, bounded 24-step visual return independent of any flight height',()=>{
 const samples=Array.from({length:27},(_,i)=>thermalLift(view(80+i)));
 assert.equal(samples[0],0);assert.equal(samples[1],0);assert.equal(samples[7],.54);
 for(let i=2;i<=7;i++)assert.ok(samples[i]>samples[i-1]);
 for(let i=8;i<=25;i++)assert.ok(samples[i]<samples[i-1]);
 assert.equal(samples[25],0);assert.equal(samples[26],0);
 const later={...event,tick:88,kind:'glide-start'} as Feedback;
 for(const q of [view(85,[]),view(85,[{...event,source:'hero'}]),view(85,[{...event,epoch:3}]),
  view(85,[{...event,target:'world'}]),view(84,[{...event,kind:'glide-start'}]),view(89,[event,later]),
  view(81+6,[event],{...sail,gliding:false,travel:'boat'} as NonNullable<GameState['journey']>)])
  assert.equal(thermalLift(q),0);
});
test('one world-anchored pair of open folded edges expands and expires with bounded, reused corners',()=>{
 const draw=createThermalPaper(),X=new Vector3(1,0,0),Y=new Vector3(0,1,0),N=new Vector3(0,0,1);
 const ns=new Set<Vector3>();
 function sweep(age:number,ev=event,quiet=false){
  let n=0,max=0,min=Infinity,leak=false;const colors=new Set<string>();
  function take(pts:Vector3[],c:string,f:number){n+=pts.length===3?3:6;colors.add(c);let neg=false,pos=false;
   for(const p of pts){ns.add(p);assert.ok(Number.isFinite(p.x+p.y+p.z));assert.equal(p.z,-.18);max=Math.max(max,Math.abs(p.x));min=Math.min(min,Math.abs(p.x));neg||=p.x<0;pos||=p.x>0;}
   leak||=pos&&neg;assert.ok(f>=0&&f<=1);
  }
  const ink:SkillInk={tri:(a,b,c,hex,f)=>take([a,b,c],hex,f),quad:(a,b,c,d,hex,f)=>take([a,b,c,d],hex,f)};
  draw(ink,ev,age,X,Y,N,quiet);return {n,max,min,colors,leak};
 }
 const a=sweep(0),b=sweep(11),calm=sweep(11,event,true);
 assert.deepEqual(a.colors,new Set(['#fff4dc','#f6c454','#ac733d']));
 assert.ok(!a.leak&&!b.leak&&a.min>.29&&a.n<=240&&b.max-a.max>.7&&calm.max<b.max&&calm.n<a.n);
 assert.equal(sweep(20).n,0);assert.equal(sweep(3,{...event,source:'hero'}).n,0);assert.equal(ns.size,8);
});
