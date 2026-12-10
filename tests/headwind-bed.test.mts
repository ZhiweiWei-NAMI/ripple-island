import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeadwindBed, fillHeadwindPcm, headwindGain, WIND_CEILING, WIND_FRAMES, WIND_RATE } from '../src/fx/headwind-bed.ts';
import { ARCHIPELAGO, roomAt } from '../src/islands/world.ts';
import type { GameState } from '../src/game/contract.ts';

const island=ARCHIPELAGO['wind-lantern'], route=island.routes.find(r=>r.id==='village--headwind')!;
test('continuous along the authored bend both ways; room seam is interior, not the switch',()=>{
  const samples=[];
  for(let i=1;i<route.points.length;i++){
    const a=route.points[i-1],b=route.points[i];
    for(let j=0;j<200;j++) samples.push({x:a.x+(b.x-a.x)*j/200,z:a.z+(b.z-a.z)*j/200});
  }
  samples.push(route.points.at(-1)!);const f=samples.map(headwindGain);
  assert.equal(f[0],0);assert.equal(f.at(-1),WIND_CEILING);
  assert.deepEqual(f,[...samples].reverse().map(headwindGain).reverse());
  for(let i=1;i<f.length;i++){assert.ok(f[i]>=f[i-1]);assert.ok(f[i]-f[i-1]<.00030);}
  const seam=samples.findIndex(p=>roomAt(island.id,p)==='逆风走廊');
  assert.ok(f[seam]>.035 && f[seam]<.065);
  for(const r of island.rooms) if(r.id!=='headwind') assert.equal(headwindGain(r.at),0,r.id);
  assert.equal(headwindGain({x:NaN,z:0}),0);
});

test('authored PCM is a soft, reproducible 6.4-second mono period; no wrap impulse or quiet notch',()=>{
  const a=new Float32Array(WIND_FRAMES),b=new Float32Array(WIND_FRAMES);
  fillHeadwindPcm(a);fillHeadwindPcm(b);assert.deepEqual(a,b);
  assert.equal(WIND_FRAMES/WIND_RATE,6.4);
  let sum=0,power=0,peak=0; const jumps=[];
  for(let i=0;i<a.length;i++){const v=a[i];sum+=v;power+=v*v;peak=Math.max(peak,Math.abs(v));if(i)jumps.push(Math.abs(v-a[i-1]));}
  const rms=Math.sqrt(power/a.length),j=Math.abs(a[0]-a.at(-1)!);
  assert.ok(Math.abs(sum/a.length)<.0001);assert.ok(rms>.09 && rms<.14);assert.ok(peak<.65);
  jumps.sort((x,y)=>x-y);assert.ok(j<jumps[jumps.length*.5|0]);
  for(const side of [a.subarray(0,480),a.subarray(-480)]) assert.ok(Math.sqrt(side.reduce((s,v)=>s+v*v,0)/side.length)>.065);
  assert.ok(rms*WIND_CEILING*.75<.010); // master .75: full bed remains below -40 dBFS RMS.
});

function fixture() {
  const writes:unknown[][]=[], buffers:Float32Array[]=[], sources:any[]=[];
  const c:any=new EventTarget();
  c.state='running';c.currentTime=2;
  c.createGain=()=>({context:c,connect(out:unknown){this.out=out;},disconnect(){this.out=null;},gain:{
    setValueAtTime(v:number,n:number){writes.push(['anchor',v,n]);},setTargetAtTime(v:number,n:number,t:number){writes.push(['chase',v,n,t]);},
    cancelScheduledValues(n:number){writes.push(['cancel',n]);},linearRampToValueAtTime(v:number,end:number){writes.push(['ramp',v,end]);}
  }});
  c.createBuffer=(ch:number,n:number,r:number)=>{assert.equal(ch,1);assert.equal(r,WIND_RATE);const a=new Float32Array(n);buffers.push(a);return {getChannelData:()=>a};};
  c.createBufferSource=()=>{const node:any={onended:null,loop:false,starts:0,stops:[],connect(q:any){this.out=q;},disconnect(){this.out=null;},start(){this.starts++;},stop(at?:number){this.stops.push(at??c.currentTime);}};sources.push(node);return node;};
  const out={context:c} as AudioNode;
  const s={playing:true,paused:false,epoch:3,hero:{...route.points.at(-1)},journey:{island:'wind-lantern',region:'land',travel:'foot'}} as GameState;
  const bed=createHeadwindBed(err=>assert.fail(String(err)));return {bed,s,c,out,writes,buffers,sources};
}

test('unlock, mute and visibility/output gates; 1 source across a seam, no stationary or far-field churn',()=>{
  const {bed,s,c,out,writes,buffers,sources}=fixture();const go=()=>bed.sync(s,out);
  bed.sync(s,null);assert.equal(sources.length,0);assert.equal(buffers.length,0);
  for(const at of [route.points[0],island.rooms.find(r=>r.id==='workshop')!.at]){
    Object.assign(s.hero,at);go();
  }
  assert.equal(sources.length,0);
  for(const p of route.points.slice(1)) {c.currentTime+=.4;Object.assign(s.hero,p);go();}
  assert.equal(sources.length,1);assert.equal(sources[0].starts,1);assert.equal(sources[0].loop,true);
  const count=writes.length;for(let i=0;i<100;i++){c.currentTime+=.1;go();}assert.equal(writes.length,count);
  assert.equal(sources[0].out.out,out);
  s.paused=true;go();const end=sources[0].stops[0];assert.ok(end>c.currentTime && end-c.currentTime<.017);
  assert.deepEqual(writes.at(-1),['ramp',0,end]);
  s.paused=false;go();assert.equal(sources.length,1); // rapid unpause cannot overlap the release.
  c.currentTime=end+.001;go();assert.equal(sources[0].out,null);assert.equal(sources.length,2);assert.equal(buffers.length,1);
  bed.sync(s,null);c.currentTime+=.02;bed.sync(s,null);assert.equal(sources[1].out,null);
  go();assert.equal(sources.length,3); const stale=sources[2].onended;
  s.epoch++;go();c.currentTime+=.04;go();
  assert.equal(sources.length,4);assert.equal(sources[2].out,null);stale();
  assert.equal(sources[3].out.out,out); // old end cannot silence newly resumed scene.
  c.state='suspended';c.dispatchEvent(new Event('statechange'));assert.equal(sources[3].out,null);
  go();assert.equal(sources.length,4);
  c.state='running';go();assert.equal(sources.length,5);
  bed.destroy();const endAt=sources[4].stops[0];assert.ok(endAt>c.currentTime && endAt-c.currentTime<.017);
  c.currentTime=endAt+.001;const finish=sources[4].onended;finish();go();assert.equal(sources[4].out,null);assert.equal(sources.length,5);
});

test('not an island-wide loop; exits to sea, arena, another island, glide and the title release the source',()=>{
  const {bed,s,c,out,sources}=fixture();const go=()=>bed.sync(s,out);
  for(const [tag,value] of [['region','sea'],['region','arena'],['island','purple-bell'],['travel','glide'],['playing',false]] as const){
    const holder=tag==='playing'?s:s.journey!,old=holder[tag];go();const src=sources.at(-1);
    holder[tag]=value;go();c.currentTime+=.03;go();
    assert.equal(src.out,null);const n=sources.length;go();assert.equal(sources.length,n);
    holder[tag]=old;
  }
  go();const src=sources.at(-1);Object.assign(s.hero,island.rooms.find(r=>r.id==='runway')!.at);
  go();c.currentTime+=.04;go();assert.equal(src.out,null);
});

test('switching output devices retires on the previous clock, never two connected wind sources',()=>{
  const old=fixture(),next=fixture();old.bed.sync(old.s,old.out);
  next.c.currentTime=0;old.bed.sync(old.s,next.out);
  assert.equal(next.sources.length,0);assert.ok(old.sources[0].stops[0]>old.c.currentTime);
  next.c.currentTime=42;old.bed.sync(old.s,next.out);assert.equal(next.sources.length,0);
  old.c.currentTime+=.03;old.bed.sync(old.s,next.out);
  assert.equal(old.sources[0].out,null);assert.equal(next.sources.length,1);
  next.c.state='closed';next.c.dispatchEvent(new Event('statechange'));assert.equal(next.sources[0].out,null);
});
