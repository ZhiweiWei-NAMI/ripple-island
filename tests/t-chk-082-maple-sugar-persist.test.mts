import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveObjectURL} from 'node:buffer';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire,registerHooks} from 'node:module';
import {createElement} from 'react';
import * as THREE from 'three';
import {advance,createRoot,extend} from '@react-three/fiber';
import {CampaignGame} from '../src/game/campaign.ts';
import {keeperSpeech} from '../src/game/npc-dialogue.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {readReceipt} from '../src/game/pickup-receipt.ts';
import {exportDiary,parseDiary} from '../src/game/save.ts';
import {button,route} from './route-tools.ts';

// Load the shipped component, not a second implementation of its presentation.
// Vite's existing esbuild dependency supplies JSX; this does not build the game.
const require=createRequire(import.meta.resolve('vite'));
const {transformSync}=require('esbuild');
const component=new URL('../src/scene/MapleSugarCoat.tsx',import.meta.url);
const source=new URL('../src/',import.meta.url).href;
const hook=registerHooks({
 resolve(spec,ctx,next){
  if(ctx.parentURL?.startsWith(source)&&spec.startsWith('.')&&!/\.[a-z]+$/i.test(spec)){
   const ts=new URL(spec+'.ts',ctx.parentURL);if(existsSync(ts))return next(ts.href,ctx);
  }
  return next(spec,ctx);
 },
 load(url,ctx,next){
  if(url!==component.href)return next(url,ctx);
  const code=readFileSync(component,'utf8');
  return {format:'module',shortCircuit:true,source:transformSync(code,{loader:'tsx',jsx:'automatic',format:'esm'}).code};
 },
});
const {MapleSugarCoat}=await import(component.href).finally(()=>hook.deregister());
await readyPhysics();
extend(THREE);

const fixture=JSON.parse(readFileSync(new URL('./fixtures/earned-maple-sugar-fox.json',import.meta.url),'utf8'));
const sugar='sugar:red-maple';
function fresh(diary=fixture){
 const game=new CampaignGame('low');assert.ok(game.load(diary));game.start();return game;
}

// The real R3F reconciler and frame subscription render into a recorder instead
// of WebGL. This checks render submission, not pixels, camera or browser speed.
async function mount(runtime:CampaignGame){
 const scene=new THREE.Scene(),frames=[];
 const renderer={
  setSize(){},setPixelRatio(){},
  xr:{addEventListener(){},removeEventListener(){},isPresenting:false},
  render(s:THREE.Scene){
   assert.equal(s,scene);
   const coat=s.getObjectByName('maple.maze.sugar-coat'),drawn=new Set();
   s.traverseVisible(o=>drawn.add(o));
   frames.push({tick:runtime.state.tick,epoch:runtime.state.epoch,room:runtime.journey.room,
    uuid:coat?.uuid,paper:coat?.children.filter(o=>drawn.has(o)).map(o=>{
     const mesh=o as THREE.Mesh,g=mesh.geometry,m=mesh.material as THREE.MeshStandardMaterial;
     return [g.getAttribute('position')?.count,m.type,m.roughness,m.metalness];
    })??[]});
  },
 };
 const canvas={width:96,height:64};
 const root=createRoot(canvas);
 await root.configure({gl:renderer,scene,frameloop:'never',dpr:1,size:{width:96,height:64,top:0,left:0}});
 const store=root.render(createElement(MapleSugarCoat,{runtime}));
 return {
  frame(){
   const n=frames.length;advance((n+1)/60,false,store.getState());
   assert.equal(frames.length,n+1,'one real R3F render, after subscribed frame callbacks');
   return frames[n];
  },
  close(){root.unmount();},
 };
}

async function exportJson(game:CampaignGame){
 // Only stand in for clicking a download anchor; use the shipped Blob exporter.
 let download='';
 const anchor={href:'',download:'',click(){download=this.href;},remove(){}};
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>anchor,body:{appendChild(){}}}});
 try{exportDiary(game.diary());}finally{
  if(descriptor)Object.defineProperty(globalThis,'document',descriptor);
  else Reflect.deleteProperty(globalThis,'document');
 }
 assert.match(anchor.download,/\.json$/);
 assert.ok(download);
 const bytes=resolveObjectURL(download);assert.ok(bytes);
 try{return await bytes.text();}finally{URL.revokeObjectURL(download);}
}

test('real Fox exchange paints the submitted Maple mesh on the next frame and on fresh import',async t=>{
 const game=fresh(),dry=fresh();
 t.after(()=>{game.dispose();dry.dispose();});
 const live=await mount(game);t.after(()=>live.close());
 const before=live.frame();
 assert.ok(before.uuid);assert.deepEqual(before.paper,[]);
 assert.equal(game.journey.tradeStep,3);assert.equal(game.state.context?.id,'trade');

 // With the same earned jar, an E from the nearby corridor outside Fox reach is dry.
 route(dry,{x:80.8,z:-59.73},.065);assert.equal(dry.journey.room,before.room);
 assert.notEqual(dry.state.context?.id,'trade');button(dry,'interact');
 assert.equal(dry.journey.tradeStep,3);assert.equal(readReceipt(dry.state),null);
 const dryView=await mount(dry);t.after(()=>dryView.close());
 assert.deepEqual(dryView.frame().paper,[]);

 button(game,'interact');
 const receipt=readReceipt(game.state),after=live.frame();
 assert.deepEqual(receipt?.lines,[{item:{kind:'trade',step:3},quantity:1}]);
 assert.equal(receipt?.tick,after.tick);assert.equal(game.journey.tradeStep,4);
 assert.deepEqual([after.tick,after.epoch,after.room,after.uuid],[before.tick+1,before.epoch,before.room,before.uuid]);
 assert.ok(after.paper.some(([vertices,material,roughness])=>vertices>0&&material==='MeshStandardMaterial'&&roughness<.6));
 assert.ok(after.paper.some(([vertices,material])=>vertices>0&&material==='MeshBasicMaterial'));

 for(let n=0;n<9&&keeperSpeech(game.state);n++)button(game,'interact');
 assert.equal(keeperSpeech(game.state),null);button(game,'interact');
 assert.equal(readReceipt(game.state),receipt);assert.equal(game.journey.tradeStep,4);
 assert.equal(game.journey.flags.filter(x=>x===sugar).length,1);
 assert.deepEqual(live.frame().paper,after.paper);

 const saved=parseDiary(await exportJson(game));assert.ok(saved);
 const cold=fresh(saved);t.after(()=>cold.dispose());
 const coldView=await mount(cold);t.after(()=>coldView.close());
 assert.deepEqual(coldView.frame().paper,after.paper);
 assert.equal(cold.journey.room,before.room);assert.equal(cold.journey.tradeStep,4);
 assert.equal(readReceipt(cold.state),null);
 t.diagnostic(`tick ${before.tick}→${after.tick}, epoch ${after.epoch}, ${after.room}, first frame after import coated`);
});

test('v2 readers do not require a newer trade ledger marker to preserve a saved sugar flag',async t=>{
 const game=fresh();t.after(()=>game.dispose());button(game,'interact');
 // A deliberately synthetic compatibility sentinel, not the earned-play receipt:
 // trade markers were not required by the v2 decoder when this flag was written.
 const shape=JSON.parse(await exportJson(game));
 assert.ok(shape.journey.flags.includes('trade:3'));assert.ok(shape.journey.flags.includes(sugar));
 shape.journey.flags=shape.journey.flags.filter(x=>x!=='trade:3');
 const parsed=parseDiary(JSON.stringify(shape));assert.ok(parsed,'keep the existing v2 decoder contract');
 const restored=fresh(parsed);t.after(()=>restored.dispose());
 assert.ok(restored.journey.flags.includes(sugar));
});
