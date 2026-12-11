import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import test from 'node:test';
import * as T from 'three';
import ts from 'typescript';

// Load the actual FieldFX frame factory without exposing an extra game API.
registerHooks({
 resolve(id,ctx,next){
  try{return next(id,ctx)}catch(e){
   if(e.code!=='ERR_MODULE_NOT_FOUND'||!id.startsWith('.')||/\.\w+$/.test(id))throw e;
   try{return next(id+'.ts',ctx)}catch{return next(id+'.tsx',ctx);}
  }
 },
 load(url,ctx,next){
  if(!url.endsWith('/src/fx/FieldFX.tsx'))return next(url,ctx);
  const source=readFileSync(new URL(url),'utf8')+'\nexport {createSystem};';
  return {format:'module',shortCircuit:true,source:ts.transpileModule(source,{
   compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}
  }).outputText};
 }
});
const [{createSystem},{CampaignGame},{readyPhysics},{roomInfo},{input}]=await Promise.all([
 import(new URL('../src/fx/FieldFX.tsx',import.meta.url).href),
 import('../src/game/campaign.ts'),import('../src/game/physics.ts'),import('../src/islands/world.ts'),import('./route-tools.ts'),
]);
await readyPhysics();
const cold=new T.Color('#a3ecff'),gold=new T.Color('#fff3c4'),p=new T.Vector3();
const earned=readFileSync(new URL('./fixtures/earned-purple-west-vestibule.json',import.meta.url),'utf8');
const tint=(a:T.BufferAttribute,i:number,c:T.Color)=>Math.max(Math.abs(a.getX(i)-c.r),Math.abs(a.getY(i)-c.g),Math.abs(a.getZ(i)-c.b))<1e-6;

test('T-CHK-016: real dark-room opening uses the existing cold fold and unchanged low pool',()=>{
 const g=new CampaignGame('low'),scene=new T.Scene(),cam=new T.OrthographicCamera(-6.05,6.05,3.41,-3.41,.1,110);
 const prior=Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
 const make=(reduced:boolean)=>{Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:reduced})});
  const sys=createSystem(true),ink=sys.group.children.find((o:T.Mesh)=>o.material.name==='Ink, chalk and mica strips') as T.Mesh;assert(ink);return {sys,ink};};
 const normal=make(false),calm=make(true);
 const count=(row:typeof normal)=>{
  row.sys.update(g,scene,cam);const k=row.ink.geometry,n=k.drawRange.count,c=k.getAttribute('color') as T.BufferAttribute;
  let openingGold=0,iceVertices=0,iceAlpha=0;
  for(let i=0;i<n;i++){if(tint(c,i,cold)){iceVertices++;iceAlpha=Math.max(iceAlpha,c.getW(i));}if(tint(c,i,gold))openingGold++;}
  return {n,openingGold,iceVertices,iceAlpha,visible:row.ink.visible,cap:k.getAttribute('position').count};};
 const hide=()=>{for(const row of [normal,calm]){const s=count(row);assert.equal(s.n,0);assert.equal(s.visible,false);}};
 try{
  g.start();assert(g.load(JSON.parse(earned)));g.start();
  const h=g.state.hero,room=roomInfo(g.journey.island,h);
  assert.equal(room.id,'vestibule');assert(room.dungeon&&g.journey.skills.includes('tide'));
  cam.position.set(h.x,h.y+8.2,h.z+11.15);cam.lookAt(p.set(h.x,h.y+.46,h.z));cam.updateMatrixWorld();
  hide();g.step(input({z:1,heldGuard:true,edges:new Set(['guard'])}));
  assert.equal(h.phase,'guard');assert.equal(h.phaseT,0);
  const first=count(normal),calmFirst=count(calm);
  for(const row of [first,calmFirst]){assert.equal(row.cap,2400);assert.equal(row.n,357);assert.equal(row.openingGold,0);assert.equal(row.iceVertices,66);}
  assert(first.iceAlpha>.72&&first.iceAlpha>calmFirst.iceAlpha+.15);
  let prev=first.iceAlpha;
  for(let k=0;k<10;k++){g.step(input({heldGuard:true}));const s=count(normal);assert(s.iceAlpha<=prev+.001);prev=s.iceAlpha;}
  const steady=count(normal),calmSteady=count(calm);
  assert(steady.n===222&&calmSteady.n===222&&steady.iceAlpha>.5);
  assert(Math.abs(calmFirst.iceAlpha-calmSteady.iceAlpha)<.035&&Math.abs(steady.iceAlpha-calmSteady.iceAlpha)<.035);
  g.step(input());assert.equal(h.phase,'idle');hide();
  for(let i=0;i<16;i++)g.step(input());
  g.step(input({z:1,heldGuard:true,edges:new Set(['guard'])}));
  assert(h.phase==='guard'&&count(normal).n>0);
  for(let i=0;i<840&&h.stamina>0;i++)g.step(input({heldGuard:true}));
  assert.equal(h.stamina,0);assert.equal(h.phase,'idle');hide();
 }finally{
  if(prior)Object.defineProperty(globalThis,'matchMedia',prior);else Reflect.deleteProperty(globalThis,'matchMedia');
  normal.sys.dispose();calm.sys.dispose();g.dispose();
 }
});
