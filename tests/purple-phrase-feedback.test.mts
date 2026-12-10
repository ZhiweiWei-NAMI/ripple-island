import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshLambertMaterial} from 'three';
import {makeChimes} from '../src/scene/puzzleChimes.ts';
import {dissonantFlash,makeChimeFinish} from '../src/scene/chimeFinish.ts';
import {completesChimePhrase,createSolvedChimes,SOLVED_PITCHES} from '../src/fx/solved-chimes.ts';
import {makeSiteChime} from '../src/fx/puzzle-chimes.ts';
import type {Feedback} from '../src/game/contract.ts';

test('Only the three actual bronze shells share the temporary red or the saved gold; ordinary struck mesh stays unchanged',()=>{
 const ch=makeChimes(),base=new MeshLambertMaterial(),surface=makeChimeFinish(ch.geom,ch.range,base);
 try{
  assert.notEqual(base,surface.material);
  const mask=ch.geom.getAttribute('soundingBronze');
  for(const r of ch.range)for(let i=r.start;i<r.end;i++)assert.equal(mask.getX(i),+(i>=r.copper&&i<r.mid));
  // Inspect the actual uniforms delivered to the compiled material. Native pixel replay is separate.
  const stage={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <emissivemap_fragment>',uniforms:{}};
  surface.material.onBeforeCompile(stage as never,{} as never);
  const u=(stage.uniforms as {chimeStrength:{value:{toArray():number[]}}}).chimeStrength.value;
  for(const t of [-1,0,3,11,17,22,23,29,55,79,150]){surface.frame(t,false);assert.deepEqual(u.toArray(),[dissonantFlash(t),0]);}
  assert.equal(dissonantFlash(0),1);assert.ok(dissonantFlash(17)>.3&&dissonantFlash(17)<1);assert.equal(dissonantFlash(23),0);
  for(const t of [0,5,30,120,50000]){surface.frame(t,true);assert.deepEqual(u.toArray(),[0,1]);}
  surface.frame(Infinity,false);assert.deepEqual(u.toArray(),[0,0]);
 }finally{ch.geom.dispose();surface.material.dispose();base.dispose();}
});

test('No recall, progress, free strike, reset or mismatched site can ring the completion chord',()=>{
 const hit={kind:'chime-strike',source:'hero',sourceId:'hero',target:'world',targetId:'puzzle-3',variant:2,chimeResult:'complete'} as Feedback;
 assert.equal(completesChimePhrase(hit),true);
 for(const bad of [{kind:'chime-recall'},{source:'world'},{sourceId:'echo-chamber'},{target:'hero'},{targetId:'puzzle-2'},{variant:1},{chimeResult:'reset'},{chimeResult:'free'},{chimeResult:'progress'}])assert.equal(completesChimePhrase({...hit,...bad} as Feedback),false);
});

test('The same three PCM instruments are separately started on exactly one audio-clock sample, no fourth high or queued notes',()=>{
 const voices=createSolvedChimes(),started:{time:number;buf:Float32Array}[]=[],stops:number[]=[],outputs:unknown[]=[];
 const bus={gain:{value:0},connect(x:unknown){outputs.push(x);},disconnect(){}};
 const fake={state:'running',currentTime:4,createGain(){return bus;},createBuffer(_ch:number,n:number,_rate:number){
   const a=new Float32Array(n);return {getChannelData(){return a;}};
  },createBufferSource(){return {buffer:{getChannelData:()=>new Float32Array()},connect(x:unknown){assert.equal(x,bus);},disconnect(){},stop(){stops.push(1);},
    start(time:number){started.push({time,buf:this.buffer!.getChannelData()});fake.currentTime+=.003;}};
  }};
 const c=fake as unknown as AudioContext,d={} as AudioNode;
 assert.equal(voices.play(c,d),false);
 const samples=SOLVED_PITCHES.map(k=>makeSiteChime(k,22050).channels[0]);
 SOLVED_PITCHES.forEach((k,i)=>voices.keep(k,samples[i],22050));
 voices.keep('chime_dissonant',new Float32Array(12),22050);
 assert.equal(voices.play(c,d),true);assert.deepEqual(started.map(i=>i.time),[4.048,4.048,4.048]);
 assert.equal(outputs[0],d);assert.ok(bus.gain.value>0);started.forEach((r,i)=>assert.deepEqual(r.buf,samples[i]));
 voices.silence();assert.equal(stops.length,3);voices.silence();assert.equal(stops.length,3);
 fake.state='suspended';assert.equal(voices.play(c,d),false);assert.equal(started.length,3);
});
