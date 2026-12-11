import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics,len} from '../src/game/physics.ts';
import {GLIDE_RINGS} from '../src/islands/world.ts';
import {cliffCourse,cliffCurl} from '../src/scene/cliffCourse.ts';
import {CLIFF_LAUNCH_FACE,cliffLaunchReady,cliffLaunchText,learnedAction} from '../src/presentation/learned-action.ts';
import {createLiveHud} from '../src/presentation/live-hud.ts';
import {WalkNotes,objective} from '../src/presentation/quest.ts';
import {goSite,input} from './route-tools.ts';

await readyPhysics();
const actual=JSON.parse(readFileSync(new URL('./fixtures/wind-vane-earned.json',import.meta.url),'utf8'));
test('two open paper helices climb natively into the seaward axis of the first actual hoop',()=>{
 const a=new Vector3(),b=new Vector3(),steps=40;
 assert.equal(cliffCourse.ring,GLIDE_RINGS.find(x=>x.order===1));
 const pad=cliffCourse.pad,ring=cliffCourse.ring;
 const dx=ring.x-pad.x,dz=ring.z-pad.z,length=Math.hypot(dx,dz);
 assert.ok(Math.abs(dx/length-Math.sin(cliffCourse.yaw))<1e-10);
 assert.ok(Math.abs(dz/length-Math.cos(cliffCourse.yaw))<1e-10);
 let y=-1,forward=-1,startAngle=0,lastAngle=0;
 for(let i=0;i<=steps;i++){
  const v=i/steps,theta=cliffCurl(v,0,a);cliffCurl(v,1,b);
  assert.ok(a.y>y);y=a.y;
  const mean=(a.z+b.z)*.5;
  assert.ok(mean>forward);forward=mean;
  assert.ok(Math.abs(a.x+b.x)<1e-12);
  assert.ok(Math.abs(a.distanceTo(b))<1.20);
  if(i===0)startAngle=theta;lastAngle=theta;
 }
 assert.ok(lastAngle-startAngle>Math.PI*2);
 assert.ok(y>=1.5 && y<1.75);
 assert.equal(CLIFF_LAUNCH_FACE,'滑翔起飞');
 assert.equal(cliffLaunchText('keys'),'长按 K 起飞');
 assert.equal(cliffLaunchText('touch'),'长按「滑翔起飞」');
});
for(const n of [4,5])test('real '+n+'-seal land diary, walk to the wind eye without injecting coordinates',()=>{
 const g=new CampaignGame('low');
 try{
  assert.ok(g.load(actual[n]));g.start();
  const s=g.state,j=g.journey,notes=new WalkNotes(),pad=cliffCourse.pad;
  assert.equal(j.keys.length,n);assert.notEqual(s.context?.id,'updraft');assert.equal(cliffLaunchReady(s),false);
  let poke=()=>{};const live=createLiveHud(g,f=>{poke=f;return()=>{poke=()=>{};}},()=>s.tick*1000/60);
  let pulse=0;const stop=live.subscribe(()=>pulse++);
  try{
   goSite(g,'updraft');poke();assert.equal(s.context?.id,'updraft');
   assert.ok(len(s.hero,pad)<=pad.reach);assert.equal(cliffLaunchReady(s),n===5);
   if(n===5){
    assert.match(objective(s,'keys',notes)?.instruction??'',/^长按 K 起飞/);
    assert.match(objective(s,'touch',notes)?.instruction??'',/^长按「滑翔起飞」/);
    assert.match(learnedAction('glide','touch',j),/滑翔起飞.*船上长按「起飞」/);
    assert.ok(pulse>0);
   }
   for(let i=0;i<11;i++){
    g.step(input({heldDodge:true,edges:new Set(i?[]:['dodge'])}));poke();
    assert.equal(j.travel,'foot');
   }
   const start=s.tick;
   g.step(input({heldDodge:true}));poke();
   assert.equal(j.travel,n===5?'glide':'foot');assert.equal(cliffLaunchReady(s),false);
   if(n===5){
    const e=s.events.filter(x=>x.kind==='glide-start');
    assert.equal(e.length,1);assert.ok(e[0].tick===start||e[0].tick===start+1);
   }else assert.ok(!s.events.some(x=>x.kind==='glide-start'));
   console.log(JSON.stringify({seals:n,pad:[pad.x,pad.z],radius:pad.reach,ring:[cliffCourse.ring.x,cliffCourse.ring.z],travel:j.travel,tick:s.tick}));
  }finally{stop();}
 }finally{g.dispose();}
});
