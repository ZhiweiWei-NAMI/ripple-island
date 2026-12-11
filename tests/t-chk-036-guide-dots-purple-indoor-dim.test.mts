import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire,registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createElement} from 'react';
import {createRoot,advance,extend} from '@react-three/fiber';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {objective,WalkNotes} from '../src/presentation/quest.ts';
import {setTrail} from '../src/presentation/trail-link.ts';
import {button,input,route,goSite} from './route-tools.ts';
const require=createRequire(import.meta.resolve('vite')),{transformSync}=require('esbuild');
const src=new URL('../src/',import.meta.url);
const hook=registerHooks({
 resolve(spec,ctx,next){
  if(ctx.parentURL?.startsWith(src.href)&&spec.startsWith('.')&&!/\.[a-z]+$/i.test(spec)){
   for(const ext of ['.ts','.tsx']){const local=new URL(spec+ext,ctx.parentURL);if(existsSync(local))return next(local.href,ctx);}
  }
  return next(spec,ctx);
 },
 load(url,ctx,next){
  if(url.startsWith(src.href)&&url.endsWith('.tsx'))return {format:'module',shortCircuit:true,source:transformSync(readFileSync(fileURLToPath(url),'utf8'),{loader:'tsx',jsx:'automatic',format:'esm'}).code};
  if(url.startsWith(src.href)&&url.endsWith('.json'))return {format:'module',shortCircuit:true,source:'export default '+JSON.stringify(JSON.parse(readFileSync(fileURLToPath(url),'utf8')))};
  return next(url,ctx);
 },
});
const {QuestTrail}=await import(new URL('presentation/QuestTrail.tsx',src).href).finally(()=>hook.deregister());
await readyPhysics();extend(T);


const open=(name:string)=>{const g=new CampaignGame('low');assert.ok(g.load(JSON.parse(readFileSync(new URL('./fixtures/'+name,import.meta.url),'utf8'))));g.start();return g;};
const wait=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};
// Mount production QuestTrail. The renderer only advances Three's actual objects;
// this test checks geometry/material state, not visual approval or a GPU screenshot.
async function mount(g:CampaignGame){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-9,9,4.2,-4.2,.1,100);
 camera.position.set(0,8,11);camera.lookAt(0,0,0);Object.assign(camera,{manual:true});
 const gl={setSize(){},setPixelRatio(){},shadowMap:{autoUpdate:true},xr:{enabled:false,addEventListener(){},removeEventListener(){},isPresenting:false},render(s:T.Scene){s.updateMatrixWorld(true);}};
 const root=createRoot({width:844,height:390});await root.configure({gl,scene,camera,frameloop:'never',dpr:1,size:{width:844,height:390,left:0,top:0}});
 const store=root.render(createElement(QuestTrail,{runtime:g}));let f=0;
 function get(){return {foot:scene.getObjectByName('quest.path.footing') as T.InstancedMesh,light:scene.getObjectByName('quest.path.lights') as T.InstancedMesh,ring:scene.getObjectByName('quest.path.target-halo')!};}
 return {frame(){advance(++f/60,false,store.getState());const {foot,ring}=get();return {chain:foot.visible?foot.count:0,halo:ring.visible,xyz:ring.position.toArray()};},
 beam(){const {foot,light}=get(),mat=light.material as T.MeshBasicMaterial,rootMat=foot.material as T.MeshBasicMaterial;
  const arr=light.visible?Array.from({length:light.count},(_,i)=>+(light.instanceColor?.getX(i)??1).toFixed(3)):[];
  return {light:arr,lightBase:new T.Color(mat.color).getHexString(),transparent:mat.transparent,footBase:new T.Color(rootMat.color).getHexString(),version:light.instanceColor?.version??0};
 },stop(){root.unmount();}};
}

import {mouthAt} from '../src/islands/world-data/bell-threshold.ts';

test('T-CHK-036: only the lights over actual sheltered Purple flooring dim; the same island pier stays bright',async()=>{
 for(const [file,openFold] of [['earned-purple-010-closed-native.json',false],['earned-purple-010-open-native.json',true]] as const){
  const g=open(file),m=await mount(g),w=new WalkNotes();
  const inspect=()=>{w.observe(g.state);const goal=objective(g.state,'touch',w,'secret')!;setTrail(g.state,true,goal);return {goal,route:m.frame(),ink:m.beam()};};
  const at=(p:{x:number;z:number})=>{route(g,p,.13);wait(g,4);return inspect();};
  try{
   assert.equal(g.journey.flags.includes('purple-wall-open'),openFold);
   const outside=at(mouthAt(-2.5,0)),door=at(mouthAt(-1.5,0)),inside=at(mouthAt(1.65,-.25)),deep=at({x:36.12,z:-81.16});
   for(const c of [outside,door,inside,deep]){
    assert.equal(c.goal.id,'side:puzzle:purple-bell:1');
    assert.deepEqual([c.ink.lightBase,c.ink.footBase,c.ink.transparent],['fff3a1','22564d',false]);
    assert.ok(c.route.chain>0&&c.ink.light.every(x=>x>=.76&&x<=1));
   }
   assert.equal(outside.ink.light[0],1);assert.ok(outside.ink.light.at(-1)!<=.77);
   for(const c of [outside,door]){assert.ok(new Set(c.ink.light).size>=5);assert.ok(c.ink.light.every((x,i,a)=>!i||x<=a[i-1]+.002));}
   assert.ok(inside.ink.light.every(x=>x<=.78));
   assert.ok(deep.route.halo&&deep.route.chain>=2&&deep.ink.light.every(x=>x===.76));
   for(let i=0;i<12;i++)m.frame();
   assert.equal(m.beam().version,deep.ink.version,'stationary lamps do not re-upload tint');
   goSite(g,'puzzle',1);wait(g,3);const first=inspect();assert.equal(first.route.halo,true);
   button(g,'interact');const second=inspect();assert.equal(second.goal.id,'side:puzzle:purple-bell:2');
   assert.ok(second.route.halo);assert.notDeepEqual(second.route.xyz,first.route.xyz);
   goSite(g,'dock');wait(g,5);const pier=inspect();
   assert.equal(pier.route.halo,false);assert.equal(pier.route.chain,18);assert.ok(pier.ink.light.every(x=>x===1));
   g.pause(true);assert.deepEqual([m.frame().chain,m.beam().light.length],[0,0]);g.pause(false);
   setTrail(g.state,false,pier.goal);assert.deepEqual([m.frame().chain,m.beam().light.length],[0,0]);
   console.log({openFold,door:door.ink.light,deep:deep.ink.light,pier:pier.ink.light.length});
  }finally{m.stop();g.dispose();}
 }
});

test('T-CHK-036: genuine Bell windup and Moss slam keep both guide layers hidden',async()=>{
 for(const [file,kind] of [['earned-two-seal-great-bell-gate.json','windup'],['earned-zero-seal-moss-king-gate.json','slam']]){
  const g=open(file),m=await mount(g),w=new WalkNotes();
  try{
   assert.equal(g.state.context?.id,'boss');button(g,'interact');let seen=false;
   for(let i=1;i<=150;i++){
    g.step(input({x:i<=105?1:0}));
    if((g.state.cue?.kind??g.state.bell?.phase)!==kind)continue;
    assert.equal(g.journey.region,'arena');const goal=objective(g.state,'touch',w)!;assert.ok(goal.combat);
    setTrail(g.state,true,goal);const s=m.frame();assert.deepEqual([s.chain,s.halo,m.beam().light.length],[0,false,0]);
    console.log({island:g.journey.island,warning:kind,tick:g.state.tick});seen=true;break;
   }
   assert.ok(seen);
  }finally{m.stop();g.dispose();}
 }
});
