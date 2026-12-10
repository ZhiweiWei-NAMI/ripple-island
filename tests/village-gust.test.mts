import test from 'node:test';
import assert from 'node:assert/strict';
import {gustPeriod as period,lampPitch,lampRoll,millAngle} from '../src/scene/villageGust.ts';
const n=336,d=period/n;
const speed=(t,s,q=false)=>(millAngle(t+d,s,q)-millAngle(t,s,q))/d;
for(const small of [false,true])for(const quiet of [false,true])test(`village gust: ${small?'small':'large'} mill keeps positive, smoothly periodic speed, quiet=${quiet}`,()=>{
 const f=Array.from({length:n},(_,i)=>speed(42+i*d,small,quiet));
 assert.ok(Math.max(...f)>Math.min(...f)*2);
 assert.ok(Math.min(...f)>.19);
 assert.ok(Math.max(...f)<2);
 for(let i=0;i<n;i++){assert.ok(Math.abs(f[i]-f[(i+1)%n])<.016);assert.ok(Math.abs(f[i]-speed(42+i*d+period,small,quiet))<1e-10);}
 const sparseStep=millAngle(42+period,small,quiet)-millAngle(42,small,quiet);
 assert.ok(Math.abs(f.reduce((s,v)=>s+v*d,0)-sparseStep)<1e-10);
});
test('the two rotor gust peaks do not coincide; the smaller exposed wheel leads',()=>{
 const tMax=s=>Array.from({length:n},(_,i)=>speed(i*d,s)).reduce((a,v,i,f)=>v>f[a]?i:a,0)*d;
 assert.ok(tMax(false)-tMax(true)>.5&&tMax(false)-tMax(true)<1.2);
});
test('hanging lamps describe a small readable arc at constant string length even with less motion',()=>{
 for(let i=0;i<4;i++)for(const gain of [1,.46]){
  const length=.31, xs=[];for(let k=0;k<n;k++){
   const a=lampRoll(k*d,i)*gain,p=lampPitch(k*d,i)*gain;xs.push(length*Math.sin(a));
   assert.ok(Math.abs(Math.hypot(length*Math.sin(a),length*Math.cos(a)*Math.cos(p),length*Math.cos(a)*Math.sin(p))-length)<1e-12);
   assert.ok(Math.abs(a)<.225&&Math.abs(p)<.055);assert.ok(Math.abs(lampRoll(k*d,i)-lampRoll(k*d+period,i))<1e-13);
  }
  assert.ok(Math.max(...xs)-Math.min(...xs)>.045);
 }
});
