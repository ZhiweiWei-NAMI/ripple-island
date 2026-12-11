import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {Vector3,type BufferGeometry,type SkinnedMesh} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics,floorLegal} from '../src/game/physics.ts';
import {FIELD,WORLD,type GameState} from '../src/game/contract.ts';
import type {SeaShot} from '../src/game/campaign-types.ts';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';
import {setActorVisualChoices} from '../src/actors/visualChoices.ts';
import {createLanternGustTrails,lanternGustGroundRun} from '../src/fx/lantern-gust-trail.ts';
import {lanternGust} from '../src/fx/lantern-gust-ink.ts';
import {button,input} from './route-tools.ts';

// Mirror only the game's local TypeScript/JSON resolution, not its runtime.
const hook=registerHooks({resolve(spec,ctx,next){
 if(!spec.startsWith('.'))return next(spec,ctx);
 const env=spec.endsWith('.json')?{...ctx,importAttributes:{...ctx.importAttributes,type:'json'}}:ctx;
 try{const r=next(spec,env);return spec.endsWith('.json')?{...r,importAttributes:{type:'json'}}:r;}
 catch(e){if(!/\.[a-z0-9]+$/i.test(spec))for(const suffix of ['.ts','/index.ts'])try{return next(spec+suffix,env);}catch{}throw e;}
}});
await import('../src/actors/localVisualPacks.ts');
const {buildThemeArena}=await import('../src/scene/campaignLand.ts');
hook.deregister();
await readyPhysics();
const {book}=JSON.parse(readFileSync(new URL('./fixtures/wind-fan-boundary-matrix.json',import.meta.url),'utf8'));

type Facet={p:Vector3[];color:string;opacity:number;end:number};
function sample(fx:ReturnType<typeof createLanternGustTrails>,s:GameState){
 const painted:Facet[]=[];
 fx.draw({tri(){throw Error('expected two adjacent ground folds per bolt')},
  quad(a,b,c,d,color,opacity,end=opacity){painted.push({p:[a,b,c,d].map(v=>v.clone()),color,opacity,end});}},s);
 return painted;
}
function run(guard:boolean,at:(t:number,s:GameState,fx:ReturnType<typeof createLanternGustTrails>)=>void){
 const g=new CampaignGame('low'),s=g.state;
 try{
  assert.ok(g.load(book));g.start();setActorVisualChoices(g,null,{unlocked:false});
  assert.equal(s.context?.id,'boss');button(g,'interact');assert.equal(s.boss?.hp,170);
  const fx=createLanternGustTrails();
  for(let t=1;t<=155;t++){
   g.step(input({x:t<=(guard?111:85)?1:0,edges:new Set(guard&&t===110?['guard']:[]),heldGuard:guard&&t>=110&&t<=125}));
   at(t,s,fx);
  }
 }finally{g.dispose();}
}

// The shipping orthographic camera uses this fixed direction. Translation is
// immaterial for occlusion; 65.516 CSS pixels/world metre is the signed 844
// camera scale. Use actual native coat and whole opaque arena triangles.
const norm=Math.hypot(8.2,11.15),si=8.2/norm,co=11.15/norm,px=65.516;
function toCamera(p:Vector3){return [p.x,p.y*co-p.z*si,p.y*si+p.z*co] as const;}
function triangles(g:BufferGeometry,m?:SkinnedMesh){
 const n=g.index?.count??g.attributes.position.count,items=[],v=new Vector3();
 for(let k=0;k<n;k+=3){
  const p=[k,k+1,k+2].map(n=>{
   const i=g.index?g.index.getX(n):n;
   if(m)m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);
   else v.fromBufferAttribute(g.attributes.position,i);
   return toCamera(v);
  });
  const [a,b,c]=p;
  const h=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
  if(Math.abs(h)<1e-8)continue;
  items.push({a,b,c,h,minX:Math.min(a[0],b[0],c[0]),maxX:Math.max(a[0],b[0],c[0]),
   minY:Math.min(a[1],b[1],c[1]),maxY:Math.max(a[1],b[1],c[1])});
 }
 return items;
}
function blocked(p:Vector3,solid:ReturnType<typeof triangles>){
 const [x,y,d]=toCamera(p);
 for(const {a,b,c,h,minX,maxX,minY,maxY} of solid){
  if(x<minX||x>maxX||y<minY||y>maxY)continue;
  const i=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/h;
  const j=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/h,k=1-i-j;
  if(i>=0&&j>=0&&k>=0&&a[2]*i+b[2]*j+c[2]*k>d+.002)return true;
 }
 return false;
}
test('real 844 hard frame: all five submitted ribbons have individually visible depth-tested spans outside the exact robe and opaque arena',()=>{
 const stage=buildThemeArena('wind-lantern');
 const land=triangles(stage.land);
 try{run(false,(t,s,fx)=>{
  const traces=sample(fx,s),shots=s.journey!.projectiles.filter(lanternGust);
  if(t===147){assert.equal(shots.length,4);assert.equal(traces.length,8);}
  if(t!==119&&t!==140)return;
  assert.equal(shots.length,5);assert.equal(traces.length,10);
  const b=s.boss!,visual=displayFieldCast(s,b).world;
  const mesh=visual.getObjectByName('moss.cast.sea-lantern.folded-and-bound') as SkinnedMesh;
  assert.equal(mesh.geometry.attributes.position.count,9546);mesh.skeleton.update();
  const cloth=triangles(mesh.geometry,mesh),solid=[...cloth,...land],xsY=[];
  for(let k=0;k<shots.length;k++){
   const q=shots[k],pair=traces.slice(k*2,k*2+2),[tail,tip]=pair[0].p.slice(1,3);
   assert.ok(Math.hypot(tail.x-q.x,tail.z-q.z)<=1.680001 && tail.distanceTo(tip)>.26);
   assert.deepEqual([tip.x,tip.z],[q.x,q.z]);
   assert.equal(pair[0].p[1].distanceTo(pair[1].p[0]),0);
   assert.ok(pair.every(f=>f.opacity<1&&f.end<1&&f.p.every(p=>p.y===.042&&p.x>FIELD.arenaSafeX&&floorLegal('arena',p,0))));
   const sections=Array.from({length:101},(_,i)=>{
    // Count a section of the actual dark facet only if its midrib is exposed.
    const a=pair[0].p[0].clone().lerp(pair[0].p[3],i/100),b=tail.clone().lerp(tip,i/100);
    return a.lerp(b,.5);
   });
   let length=0,best=0,take=0;
   sections.forEach(p=>{if(blocked(p,solid)){length=0;return;}if(++length>best){best=length;take=sections.indexOf(p)-Math.floor(length/2);}});
   const mark=sections[Math.max(0,take)];
   const picked=toCamera(mark),a0=toCamera(sections[0]),a1=toCamera(sections.at(-1)!);
   const strength=(best-1)*Math.hypot(a0[0]-a1[0],a0[1]-a1[1])*px/100;
   const m=pair.flatMap(f=>f.p.slice(0,2)).map(v=>toCamera(v)[1]);
   const aerial=blocked(new Vector3(q.x,q.y,q.z),cloth);
   xsY.push({id:q.id,visiblePx:strength,at:picked,y0:toCamera(tail)[1],edges:[Math.min(...m),Math.max(...m)],aerial});
  }
  if(t===140)assert.deepEqual(xsY.map(z=>z.aerial),[true,true,false,false,false]);
  const gap=Math.min(...xsY.slice(1).map((z,i)=>Math.abs((z.y0-xsY[i].y0)*px)));
  const openPx=Math.min(...xsY.slice(1).map((z,i)=>(xsY[i].edges[0]-z.edges[1])*px));
  assert.ok(gap>7.5&&openPx>3,JSON.stringify(xsY));
  assert.ok(xsY.every(z=>z.visiblePx>12),JSON.stringify(xsY));
  console.log(JSON.stringify({t,ids:shots.map(q=>q.id),visiblePx:xsY.map(z=>+z.visiblePx.toFixed(2)),minTailSeparationPx:+gap.toFixed(2),openBetweenFoldsPx:+openPx.toFixed(2),aerialOcclusion:xsY.map(z=>z.aerial)}));
 });}finally{for(const g of [stage.land,stage.greens,stage.warm,stage.wet])g.dispose();}
});
test('actual tide returns, expiry and a foreign encounter never leave an extra ribbon',()=>{
 let actualReturn=false;
 run(true,(t,s,fx)=>{
  const trace=sample(fx,s),qp=s.journey!.projectiles,hostile=qp.filter(lanternGust);
  assert.equal(trace.length,2*hostile.length);
  if(qp.some(q=>q.reflected))actualReturn=true;
  if(t===130){
   assert.ok(hostile.length>0);const fake={...s,journey:{...s.journey!,encounter:'field' as const}};
   assert.deepEqual(sample(fx,fake),[]);
  }
 });
 assert.ok(actualReturn);
 for(const c of WORLD.arena.covers){
  const shot:SeaShot={x:c.x+c.r+.42,z:c.z,y:.62,vx:3.5,vz:0,id:1,radius:.24,kind:'gust',ttl:90,source:'sea-lantern',reflected:false};
  const run=lanternGustGroundRun(shot,1,0,1.68);
  assert.ok(run>.2&&run<.36);assert.ok(shot.x-run-.058>c.x+c.r);
  assert.equal(lanternGustGroundRun({...shot,x:FIELD.arenaSafeX-.03},1,0,1),0);
  assert.equal(lanternGustGroundRun({...shot,z:10},1,0,1),0);
 }
});
