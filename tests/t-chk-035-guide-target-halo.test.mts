import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire,registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createElement} from 'react';
import {createRoot,advance,extend} from '@react-three/fiber';
import * as T from 'three';
import {StallKeepers} from '../src/actors/stallKeepers.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {ARCHIPELAGO,dist,groundHeight,walkable} from '../src/islands/world.ts';
import {objective,WalkNotes,type Goal} from '../src/presentation/quest.ts';
import {haloApproach,HALO_RADIUS} from '../src/presentation/quest-halo.ts';
import {terminalGatherSpan} from '../src/presentation/quest-convergence.ts';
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

function realGatherInk(scene:T.Scene){
 const mesh=scene.getObjectByName('quest.path.gather-in') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
 if(!mesh?.visible)return null;
 const p=mesh.geometry.getAttribute('position'),idx=mesh.geometry.index;assert.ok(idx);
 const cell=(i:number)=>({x:p.getX(i),z:p.getZ(i)}),start=cell(1),end=cell(25);
 const cross=(a:{x:number;z:number},b:{x:number;z:number},x:number,z:number)=>(b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x);
 // Check actual baked triangles, not a declared trail length or custom metadata.
 for(let sample=0;sample<=48;sample++){
  const f=sample/48,x=start.x+(end.x-start.x)*f,z=start.z+(end.z-start.z)*f;let drawn=false;
  for(let k=0;k<96&&!drawn;k+=3){const a=cell(idx.getX(k)),b=cell(idx.getX(k+1)),c=cell(idx.getX(k+2));
   const sides=[cross(a,b,x,z),cross(b,c,x,z),cross(c,a,x,z)];drawn=Math.min(...sides)>=-1e-7||Math.max(...sides)<=1e-7;
  }assert.ok(drawn,'no strip triangle covers a real centreline sample '+sample);
 }
 return {start,end,sparks:[cell(27),cell(32)],version:(p as T.BufferAttribute).version,tint:mesh.material.color.r};
}
const W=844,H=390;
const motion={matches:false};
const oldMedia=Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>motion});
async function mount(g:CampaignGame){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-9,9,4.2,-4.2,.1,100),canvas={width:W,height:H};
 camera.position.set(0,8,11);camera.lookAt(0,0,0);Object.assign(camera,{manual:true});
 const gl={setSize(){},setPixelRatio(){},shadowMap:{autoUpdate:true},xr:{enabled:false,addEventListener(){},removeEventListener(){},isPresenting:false},render(s:T.Scene){s.updateMatrixWorld(true);}};
 const root=createRoot(canvas);await root.configure({gl,scene,camera,frameloop:'never',dpr:1,size:{width:W,height:H,left:0,top:0}});
 const store=root.render(createElement(QuestTrail,{runtime:g}));
 let f=0;
 return {scene,frame(){
   advance(++f/60,false,store.getState());
   const halo=scene.getObjectByName('quest.path.target-halo')!,chain=scene.getObjectByName('quest.path.footing') as T.InstancedMesh;
   assert.ok(halo&&chain);
   const points=chain.visible?chain.userData.waypoints??[]:[];
   return {halo:halo.visible,converge:realGatherInk(scene),ringY:halo.position.y,opacity:(halo.children[1] as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>).material.opacity,xyz:halo.position.toArray(),chain:points.length,tail:points.at(-1)};
  },footprint(island:'purple-bell'){
   const halo=scene.getObjectByName('quest.path.target-halo')!;let lo=Infinity,hi=-Infinity;
   for(const child of halo.children){
    const geo=(child as T.Mesh).geometry,position=geo.getAttribute('position');
    for(let i=0;i<position.count;i++){
     const v=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(child.matrixWorld);
     const lift=v.y-groundHeight(island,v);
     lo=Math.min(lo,lift);hi=Math.max(hi,lift);
    }
   }
   return [lo,hi];
  },stop(){root.unmount();}};
}
const wait=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};
function open(name?:string){
 const g=new CampaignGame('low');
 if(name)assert(g.load(JSON.parse(readFileSync(new URL('./fixtures/'+name,import.meta.url),'utf8'))));
 g.start();return g;
}
const notes=new WalkNotes();
const obj=(g:CampaignGame,side:'main'|'secret'='main')=>objective(g.state,'keys',notes,side)!;
async function land(){
 const g=open(),keepers=new StallKeepers();
 const m=await mount(g);m.scene.add(keepers.group);
 try{
  const goal=obj(g);assert.equal(goal.id,'morning-moss:trade');const slot=goal.target!;
  keepers.update(g.state);setTrail(g.state,true,goal);const pier=m.frame();
  const actor=keepers.group.children.find(x=>x.userData.asset==='ake');assert.ok(actor);
  const foot=actor.getWorldPosition(new T.Vector3());
  assert.ok(dist(slot,foot)>1,'the real stall marker is not the NPC');
  assert.ok(pier.halo&&pier.tail);assert.equal(pier.chain,7);
  assert.ok(dist(pier.tail,foot)<=1.5&&dist(pier.tail,foot)>1,'the last real bead reaches the actual NPC-foot radius');
  assert.ok(Math.hypot(pier.xyz[0]-foot.x,pier.xyz[2]-foot.z)<1e-6,'the displayed ring is centred under the actual Ake rig');
  const ink=pier.converge;assert.ok(ink);assert.ok(dist(ink.start,pier.tail)<1e-5,'throat begins inside the actual final bead');
  assert.ok(Math.abs(dist(ink.end,foot)-HALO_RADIUS*.84)<1e-5,'throat enters the actual bright part of the ring, not its exterior');
  wait(g,7);const moving=m.frame().converge;assert.ok(moving);assert.ok(dist(ink.sparks[0],moving.sparks[0])>.03);
  assert.deepEqual([moving.start,moving.end],[ink.start,ink.end],'moving glints never open a hole in the stationary taper');
  motion.matches=true;const quiet=m.frame().converge;assert.ok(quiet);
  wait(g,10);const q2=m.frame().converge;assert.ok(q2);assert.deepEqual(q2,quiet,'reduced-motion throat stays joined and does not re-upload');
  motion.matches=false;
  assert.equal(goal.target,ARCHIPELAGO['morning-moss'].sites.find(x=>x.kind==='trade'),'walking still targets the original interaction');
  console.log({trial:'original approach and actual NPC feet',goal:goal.id,foot:[foot.x,foot.z],marker:[slot.x,slot.z],tailToFoot:dist(pier.tail,foot),...pier});
  goSite(g,'trade');wait(g,5);keepers.update(g.state);setTrail(g.state,true,obj(g));const at=m.frame();assert.equal(at.halo,true);
  assert.ok(Math.hypot(at.xyz[0]-foot.x,at.xyz[2]-foot.z)<1e-6);console.log({trial:'actual NPC near',...at});
  g.pause(true);const pause=m.frame();assert.equal(pause.halo,false);assert.equal(pause.converge,null);g.pause(false);assert.equal(m.frame().halo,true);
  setTrail(g.state,false,goal);const off=m.frame();assert.deepEqual([off.halo,off.chain,off.converge],[false,0,null]);console.log({trial:'actual paused and disabled hidden'});
  // Concrete stale-request injection only, with untouched current hero and runtime.
  setTrail(g.state,true,{...goal,island:'moon-shell'});
  const stale=m.frame();assert.equal(stale.halo,false);assert.equal(stale.converge,null);console.log({trial:'stale different island request only; actual unmoved player',...stale});
 }finally{keepers.dispose();m.stop();g.dispose();}
}
async function center(){
 const g=open('five-seals-before-light.json');
 const m=await mount(g);
 try{
  goSite(g,'lighthouse');wait(g,5);const goal=obj(g);assert.equal(goal.id,'lighthouse-center:lighthouse');
  setTrail(g.state,true,goal);const v0=m.frame();assert.equal(v0.halo,false);
  console.log({trial:'no hero-only ring, actual lighthouse starting too close for any chain',...v0});
  goSite(g,'dock');wait(g,3);button(g,'interact');assert.ok(g.journey.transition);setTrail(g.state,true,obj(g));assert.equal(m.frame().halo,false);
  wait(g,26);assert.equal(g.journey.region,'sea');
  const goalSea=obj(g);assert.equal(goalSea.region,'sea');assert.ok(goalSea.target);
  route(g,goalSea.target,.39);wait(g,5);setTrail(g.state,true,obj(g));
  const v=m.frame();console.log({trial:'true sea dock approach; actual board, drive, wait',goal:goalSea.id,...v});assert.equal(v.halo,false);
 }finally{m.stop();g.dispose();}
}
async function far(){
 const g=open('earned-two-seal-great-bell-gate.json');const m=await mount(g);
 try{
  goSite(g,'boss');wait(g,3);notes.observe(g.state);goSite(g,'dock');wait(g,3);const goal=obj(g);assert.equal(goal.id,'purple-bell:boss');
  setTrail(g.state,true,goal);const a=m.frame();assert.equal(a.halo,false);assert.equal(a.chain,18);assert.equal(a.converge,null);
  console.log({trial:'earned Purple actual walked to dock, not fakeState',...a});
 }finally{m.stop();g.dispose();}
}
async function raised(){
 const g=open('earned-purple-west-vestibule.json'),m=await mount(g);
 try{
  const goal=obj(g,'secret');assert.match(goal.id,/side:puzzle:purple-bell/);
  const sample=(p:{x:number,z:number})=>{route(g,p,.13);wait(g,8);setTrail(g.state,true,obj(g,'secret'));return m.frame();};
  const v=sample({x:36.12,z:-81.16});assert.equal(v.halo,true);assert.ok(v.chain>0);
  assert.ok(v.ringY>.12);
  const shade=m.scene.getObjectByName('quest.path.lights') as T.InstancedMesh;
  if(v.converge)assert.ok(Math.abs(v.converge.tint-(shade.instanceColor?.getX(shade.count-1)??1))<1e-6,'terminal paper inherits the published final light');
  const footprint=m.footprint('purple-bell');assert.ok(footprint[0]>.021&&footprint[1]<.027);
  wait(g,12);const animated=m.frame();assert.notEqual(animated.opacity,v.opacity);
  motion.matches=true;const reduced=m.frame();wait(g,20);assert.equal(m.frame().opacity,reduced.opacity);
  motion.matches=false;
  console.log({trial:'earned actual raised purple chime',...v,footprint,foot:g.state.hero.y,targetHeight:groundHeight('purple-bell',goal.target!)});
  // Genuine E changes the quest's target; no old object may remain visible.
  goSite(g,'puzzle',1);wait(g,5);assert.equal(g.state.context?.id,'puzzle-1');
  button(g,'interact');setTrail(g.state,true,obj(g,'secret'));const next=m.frame();
  if(next.halo)assert.notDeepEqual(next.xyz,v.xyz);
  console.log({trial:'real chime1 E changes target',...next});
 }finally{m.stop();g.dispose();}
}
test('real QuestTrail: land NPC target only, true toggle/pause, no stale foreign halo',land);
test('real QuestTrail: no first ring from hero proximity, live boarding and sea exclusion',center);
test('real QuestTrail: farther than its displayed 18-step cap does not show premature halo',far);
test('real QuestTrail: earned terrain-draped raised bell, actual next E and reduced motion',raised);
test('certification boundary rejects blocked links and cannot create a halo from an empty first route',()=>{
 const hero={x:0,z:0},last={x:.12,z:0},target={x:.42,z:0};
 assert.equal(haloApproach(hero,target,[],null,()=>true),null);
 assert.equal(haloApproach(hero,target,[last],null,(a,b)=>dist(a,b)<.20),null);
 assert.equal(haloApproach(last,target,[],last,()=>false),null);
 assert.deepEqual(haloApproach(last,target,[],last,()=>true),last);
});
test('T-CHK-035 convergence follows the real final bend; an absent or unrelated tail cannot bridge a wall',()=>{
 const site={x:0,z:0},a={x:-.79,z:.38},b={x:-.08,z:.18},points=[{x:-1.1,z:.97},a,b];
 const hit=terminalGatherSpan(points,b,site);assert.ok(hit);assert.equal(hit.a,a);
 assert.ok(Math.abs((b.x-a.x)*(hit.z-a.z)-(b.z-a.z)*(hit.x-a.x))<1e-8,'uses the authored adjacent turn, not the direct diagonal to the target');
 assert.ok(Math.abs(Math.hypot(hit.x,hit.z)-HALO_RADIUS*.84)<1e-8);
 assert.equal(terminalGatherSpan(points,null,site),null);assert.equal(terminalGatherSpan(points,{...b},site),null);
 const tooFar={x:1.51,z:0};assert.equal(terminalGatherSpan([tooFar,b],b,site),null);
});
test.after(()=>{if(oldMedia)Object.defineProperty(globalThis,'matchMedia',oldMedia);else Reflect.deleteProperty(globalThis,'matchMedia');});
