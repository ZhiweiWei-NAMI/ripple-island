import assert from "node:assert/strict";
import test from "node:test";
import {existsSync,readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {fileURLToPath} from "node:url";
import ts from "typescript";
import {readFile} from "node:fs/promises";
import * as T from "three";
import {CampaignGame} from "../src/game/campaign.ts";
import {Controls} from "../src/game/input.ts";
import {FIELD,RULE} from "../src/game/contract.ts";
import type {Feedback} from "../src/game/contract.ts";
import {readyPhysics} from "../src/game/physics.ts";

// Exercise the original factory without creating a production-only debug API
// or pretending this Node worker has a WebGL renderer. Resolve exactly the
// source modules behind FieldFX, compiling the app TSX in this test worker.
const src=new URL("../src/",import.meta.url),fieldFx=new URL("fx/FieldFX.tsx",src);
const hook=registerHooks({
 resolve(s,c,n){
  if(c.parentURL?.startsWith(src.href)&&s.startsWith(".")&&!/\.[a-z]+$/i.test(s)){
   for(const ext of [".ts",".tsx"]){const u=new URL(s+ext,c.parentURL);if(existsSync(u))return n(u.href,c);}
  }
  return n(s,c);
 },
 load(u,c,n){
  if(!u.startsWith(src.href)||!u.endsWith(".tsx"))return n(u,c);
  const filename=fileURLToPath(u),source=readFileSync(filename,"utf8")+
   (u===fieldFx.href?"\nexport {createSystem as verifiedSystem};":"");
  return {format:"module",shortCircuit:true,source:ts.transpileModule(source,{fileName:filename,compilerOptions:{
   jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,
  }}).outputText};
 },
});
const {verifiedSystem}=await import(fieldFx.href).finally(()=>hook.deregister());
await readyPhysics();

test("T-CHK-021: twenty real skill activations reuse one FieldFX resource set and clear on a diary load",async context=>{
 const file=new URL("./fixtures/earned-break-wind-gate.json",import.meta.url);
 const book=JSON.parse(readFileSync(file,"utf8"));
 const g=new CampaignGame("low"),s=g.state;
 const undo:(()=>void)[]=[()=>g.dispose()];
 let failed=false,testFailure:unknown;
 try{
  const target=new EventTarget();
  const globals:Record<string,unknown>={window:target,HTMLInputElement:class{},HTMLTextAreaElement:class{},HTMLButtonElement:class{}};
  for(const [k,v] of Object.entries(globals)){
   const descriptor=Object.getOwnPropertyDescriptor(globalThis,k);
   Object.defineProperty(globalThis,k,{value:v,configurable:true});
   undo.push(()=>{
    if(descriptor)Object.defineProperty(globalThis,k,descriptor);
    else Reflect.deleteProperty(globalThis,k);
    assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis,k),descriptor,"test global restored after every exit");
   });
  }
  function keyboard(code:string,pressed:boolean){
   const e=new Event(pressed?"keydown":"keyup",{cancelable:true});
   Object.defineProperties(e,{code:{value:code},repeat:{value:false}});
   target.dispatchEvent(e);
  }
  const controls=new Controls(()=>s.playing,()=>{},()=>{});
  undo.push(()=>controls.dispose());
  const world=new T.Scene(),camera=new T.PerspectiveCamera(47,1,.1,120);
  undo.push(()=>world.clear());
  const fx=verifiedSystem(true);
  undo.push(()=>fx.dispose());
  world.add(fx.group);
  const capture=()=>{
   const geometry=new Set<T.BufferGeometry>(),material=new Set<T.Material>(),views=new Set<ArrayBufferView>(),mesh=new Set<T.Mesh>();
   fx.group.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    mesh.add(o);geometry.add(o.geometry);
    for(const m of Array.isArray(o.material)?o.material:[o.material])material.add(m);
    for(const a of Object.values(o.geometry.attributes))views.add(a.array);
    if(o.geometry.index)views.add(o.geometry.index.array);
    if(o instanceof T.InstancedMesh){
     views.add(o.instanceMatrix.array);if(o.instanceColor)views.add(o.instanceColor.array);
    }
   });
   return {geometry,material,views,mesh,bytes:[...views].reduce((sum,a)=>sum+a.byteLength,0)};
  };
  const baseline=capture(),disposed=new Map([...baseline.geometry,...baseline.material].map(x=>[x,0]));
  // Insert before fx disposal in the LIFO list so the assertion runs after it.
  undo.splice(undo.length-1,0,()=>{
   const counts=[...disposed.values()];assert.ok(counts.length>0&&counts.every(n=>n===1),counts.join(","));
  });
  for(const x of disposed.keys())x.addEventListener("dispose",()=>disposed.set(x,disposed.get(x)!+1));
  const ink=[...baseline.mesh].find(m=>(m.material as T.Material).name==="Ink, chalk and mica strips")!;
  const inkAttr=ink.geometry.getAttribute("color"),bits=[...baseline.mesh].find(x=>x.name==="fx.recycled-folded-shreds") as T.InstancedMesh;
  assert.ok(ink&&bits);
  const cues={
   "wind-release":new T.Color("#24575a"),
   "heavy-impact":new T.Color("#f8b46b"),
   "tide-guard":new T.Color("#a3ecff"),
   } as const;
  type Release=keyof typeof cues;
  const releases:{id:number,kind:Release,tick:number,palette:number,total:number}[]=[];
  function paint(tag:Release){
   const c=cues[tag],total=ink.geometry.drawRange.count,a=inkAttr.array;
   const r=Math.fround(c.r),g=Math.fround(c.g),b=Math.fround(c.b);
   let tagged=0;
   for(let i=0;i<total*4;i+=4)if(a[i]===r&&a[i+1]===g&&a[i+2]===b&&a[i+3]>.008)tagged++;
   return tagged;
  }
  let steps=0,draws=0,peak=0,guardId=-1,lastEvent=-1,retreat=0;
  function draw(){fx.update(g,world,camera);draws++;peak=Math.max(peak,ink.geometry.drawRange.count);}
  function receipt(e:Feedback):e is Feedback&{kind:"wind-release"|"heavy-impact"}{
   return e.source==="hero"&&e.target==="world"&&(e.kind==="wind-release"||e.kind==="heavy-impact");
  }
  function stable(){
   const now=capture();
   for(const tag of ["geometry","material","mesh","views"] as const){
    const initial=[...baseline[tag]],latest=[...now[tag]];
    assert.equal(latest.length,initial.length);
    for(let i=0;i<latest.length;i++)assert.equal(latest[i],initial[i],tag+" retains object identity");
   }
   assert.equal(now.bytes,baseline.bytes);assert.equal([...disposed.values()].reduce((a,b)=>a+b,0),0);
  }
  function prove(kind:Release,id:number){
   const palette=paint(kind),total=ink.geometry.drawRange.count;
   assert.ok(palette>0,JSON.stringify({kind,tick:s.tick,palette,total}));
   releases.push({id,kind,tick:s.tick,palette,total});
   stable();
  }
  function step(n=1){
   for(let i=0;i<n;i++){
    g.step(controls.frame());steps++;
    const h=s.hero,guard=h.phase==="guard"&&h.actionId!==guardId;
    let release:Feedback&{kind:"wind-release"|"heavy-impact"}|undefined;
    for(let j=s.events.length-1;j>=0;j--){
     const e=s.events[j];if(e.tick!==s.tick)break;
     if(e.id>lastEvent&&e.epoch===s.epoch&&receipt(e)){release=e;break;}
    }
    // Physics consumes every real fixed step. The CPU observer draws every 12th
    // beat plus every real release, like a slower renderer sampling the engine.
    if(guard||release||steps%12===0)draw();
    if(guard){guardId=h.actionId;prove("tide-guard",guardId);}
    if(release){lastEvent=release.id;prove(release.kind,release.id);}
   }
  }
  function nextReady(sp=39){
   let idle=0;
   while((s.hero.stamina<sp||s.hero.phase!=="idle")&&idle++<120)step();
   assert.ok(s.hero.stamina>=sp&&s.hero.phase==="idle");
  }
  function wind(){
   const before=releases.length;
   for(let i=0;i<4&&releases.length===before;i++){
    nextReady(18);keyboard("KeyJ",true);step();keyboard("KeyJ",false);step(RULE.heroAttack);
   }
   assert.deepEqual(releases.slice(before).map(x=>x.kind),["wind-release"]);
  }
  function tide(){
   const before=releases.length;
   nextReady(8);keyboard("KeyL",true);step();keyboard("KeyL",false);step(15);
   assert.deepEqual(releases.slice(before).map(x=>x.kind),["tide-guard"]);
  }
  function heavy(){
   const before=releases.length;
   nextReady();keyboard("KeyJ",true);step(23);assert.ok(g.chargeStatus?.ready);
   keyboard("KeyJ",false);step(29);
   assert.deepEqual(releases.slice(before).map(x=>x.kind),["heavy-impact"]);
  }
  assert.ok(g.load(book));g.start();assert.equal(s.context?.id,"boss");
  keyboard("KeyE",true);step();keyboard("KeyE",false);
  assert.equal(g.journey.region,"arena");assert.equal(s.boss?.id,"sea-lantern");
  for(const k of ["wind","tide","break"] as const)assert.ok(g.journey.skills.includes(k));
  keyboard("KeyA",true);
  while(s.hero.x>FIELD.arenaSafeX-.90&&retreat++<90)step();
  keyboard("KeyA",false);step(12);
  const hp=s.hero.hp,p=[s.hero.x,s.hero.z],epoch=s.epoch;
  assert.ok(p[0]<FIELD.arenaSafeX-.75);assert.equal(hp,book.hero.hp);
  camera.position.set(p[0]-2,8,p[1]+8);camera.lookAt(p[0]+1,0,p[1]);camera.updateMatrixWorld(true);
  for(let i=0;i<3;i++){
   for(let j=0;j<4;j++)tide();
   wind();heavy();
   assert.equal(s.epoch,epoch);assert.equal(s.hero.hp,hp);assert.equal(g.journey.region,"arena");
  }
  tide();
  assert.equal(releases.length,19);
  // Prove natural expiration first. The twentieth skill is held genuinely
  // active when the cold diary is loaded, so a stale render passes no test.
  step(46);draw();
  for(const k of Object.keys(cues) as Release[])assert.equal(paint(k),0);
  const quiet={inkVertices:ink.geometry.drawRange.count,livePieces:bits.count};
  assert.deepEqual(quiet,{inkVertices:0,livePieces:0});stable();
  nextReady(8);keyboard("KeyL",true);step();
  assert.equal(releases.length,20);
  assert.equal(new Set(releases.map(x=>x.kind+"/"+x.id)).size,20);
  const byKind=releases.reduce((a,x)=>(a[x.kind]=(a[x.kind]??0)+1,a),{} as Partial<Record<Release,number>>);
  assert.deepEqual(byKind,{"tide-guard":14,"wind-release":3,"heavy-impact":3});
  assert.equal(s.hero.phase,"guard");assert.ok(paint("tide-guard")>0);
  const activeTick=s.tick;g.pause(true);keyboard("KeyL",false);
  const raw=await readFile(file,"utf8");
  assert.equal(s.tick,activeTick);
  assert.ok(g.load(JSON.parse(raw)));draw();
  assert.equal(g.journey.region,"land");assert.ok(s.epoch>epoch);assert.equal(s.tick,activeTick);
  for(const k of Object.keys(cues) as Release[])assert.equal(paint(k),0);
  assert.equal(ink.geometry.drawRange.count,0);assert.equal(bits.count,0);stable();
  // Each activated skill used the original live state and renderer, not
  // hand-built visual events. This does not test a real GPU or browser heap.
  context.diagnostic(JSON.stringify({steps,draws,retreat,epoch,byKind,peak,quiet,cpuAttributeBytes:baseline.bytes,
   afterCold:{epoch:s.epoch,region:g.journey.region,inkVertices:ink.geometry.drawRange.count,pieces:bits.count}}));
 }catch(error){
  failed=true;testFailure=error;throw error;
 }finally{
  const errors:unknown[]=[];
  for(const f of undo.reverse())try{f();}catch(error){errors.push(error);}
  if(errors.length)throw new AggregateError(failed?[testFailure,...errors]:errors,"FieldFX test teardown failed");
 }
});
