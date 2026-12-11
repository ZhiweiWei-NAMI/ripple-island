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
import {button,input,goSite} from './route-tools.ts';
import {QuestPreference,GUIDE_TAP_GAP_MS} from '../src/presentation/quest-preferences.ts';
import {bindThumbTap} from '../src/presentation/two-thumb-menu.ts';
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


test('T-CHK-033: an accepted task tap hides both mounted dot layers on the next render; a second-thumb tap comes through only once',async()=>{
 const g=new CampaignGame('low');g.start();g.step(input());
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-9,9,4.2,-4.2,.1,100);
 camera.position.set(0,8,11);camera.lookAt(0,0,0);Object.assign(camera,{manual:true});
 let shown:number[]=[];
 const gl={setSize(){},setPixelRatio(){},shadowMap:{autoUpdate:true},xr:{enabled:false,isPresenting:false,addEventListener(){},removeEventListener(){}},render(s:T.Scene){
  // Visible-only traversal follows the renderer's hierarchy; hidden instance buffers are not drawn.
  const n=new Map<string,number>();s.traverseVisible(o=>{if(o instanceof T.InstancedMesh)n.set(o.name,o.count)});
  shown=[n.get('quest.path.footing')??0,n.get('quest.path.lights')??0];
 }};
 const root=createRoot({width:844,height:390});
 try{
  await root.configure({gl,scene,camera,frameloop:'never',dpr:1,size:{width:844,height:390,left:0,top:0}});
  const store=root.render(createElement(QuestTrail,{runtime:g}));let frame=0;
  const display=()=>{advance(++frame/60,false,store.getState());return shown;};
  const notes=new WalkNotes(),saved=new Map<string,string>();
  const storage={getItem:(k:string)=>saved.get(k)??null,setItem:(k:string,v:string)=>{saved.set(k,v)}};
  const pref=new QuestPreference(storage);let now=0,commits=0;
  const sample=()=>{notes.observe(g.state);const goal=objective(g.state,'touch',notes)!;setTrail(g.state,pref.value.lights,goal);return goal};
  const tap=bindThumbTap('touch',new WeakMap())(()=>{const change=pref.toggleGuide(now);if(change){commits++;sample()}});
  const el={dataset:{},disabled:false,getAttribute:()=>null,setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,right:100,bottom:48})};
  const secondary=()=>{const p={currentTarget:el,isPrimary:false,button:0,pointerType:'touch',pointerId:2,clientX:27,clientY:25,timeStamp:now,preventDefault(){}};
   tap.onPointerDown(p as unknown as Parameters<typeof tap.onPointerDown>[0]);tap.onPointerUp(p as unknown as Parameters<typeof tap.onPointerUp>[0]);
   tap.onClick({currentTarget:el,timeStamp:now+1,detail:1} as unknown as Parameters<typeof tap.onClick>[0]);
  };
  const primary=()=>tap.onClick({currentTarget:el,timeStamp:now,detail:1} as unknown as Parameters<typeof tap.onClick>[0]);
  assert.equal(sample().id,'morning-moss:trade');const on=display();assert.ok(on[0]>0);assert.equal(on[1],on[0]);
  const start=g.state.tick;primary();assert.deepEqual(display(),[0,0]);assert.equal(g.state.tick,start);
  now=GUIDE_TAP_GAP_MS-.01;secondary();assert.equal(commits,1);assert.deepEqual(display(),[0,0]);
  now=GUIDE_TAP_GAP_MS;secondary();assert.equal(commits,2);assert.deepEqual(display(),on);
  now+=GUIDE_TAP_GAP_MS;primary();assert.equal(commits,3);assert.deepEqual(display(),[0,0]);
  goSite(g,'trade');button(g,'interact');for(let i=0;i<7;i++)g.step(input());sample();assert.deepEqual(display(),[0,0]);
  const cold=new QuestPreference(storage);assert.equal(cold.value.lights,false);assert.ok(g.journey.tradeStep>0);
 }finally{root.unmount();g.dispose()}
});
