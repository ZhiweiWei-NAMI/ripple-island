import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import test from 'node:test';
import * as T from 'three';
import ts from 'typescript';

type P={x:number;z:number};
type Query={player:P;nearest:P};
let observeRoll:((q:Query)=>void)|undefined;
const probe='t-chk-015-authored-roll';
Object.defineProperty(globalThis,Symbol.for(probe),{value:(q:Query)=>observeRoll?.(q)});
// Execute the shipped FX factory and observe the pre-collider sweep without a production hook.
registerHooks({
 resolve(id,c,next){try{return next(id,c)}catch(e){
  if(e.code!=='ERR_MODULE_NOT_FOUND'||!id.startsWith('.')||/\.\w+$/.test(id))throw e;
  try{return next(id+'.ts',c)}catch{return next(id+'.tsx',c)}
 }},
 load(url,c,next){
  if(url.endsWith('/fx/FieldFX.tsx')){
   const source=readFileSync(new URL(url),'utf8')+'\nexport {createSystem};';
   const out=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext}});
   return {format:'module',source:out.outputText,shortCircuit:true};
  }
  const res=next(url,c);
  if(!url.endsWith('/game/roll-lane.ts'))return res;
  const source=Buffer.from(res.source as Uint8Array).toString(),anchor='const q = along(from, to, p);';
  assert.equal(source.split(anchor).length,2);
  return {...res,source:source.replace(anchor,anchor+`globalThis[Symbol.for('${probe}')]({player:p,nearest:q});`)};
 }
});
const {CampaignGame}=await import('../src/game/campaign.ts'),{readyPhysics}=await import('../src/game/physics.ts');
const {ROLL}=await import('../src/game/roll-lane.ts'),{WORLD}=await import('../src/game/contract.ts'),{input,goSite,button}=await import('./route-tools.ts');
const {createSystem}=await import('../src/fx/FieldFX.tsx');
await readyPhysics();

// Execute the material's real scalar alpha path with sample coordinates, not a copy of the clip constants.
function shaderSample(source:string,hot:boolean){
 const text=source.replace(/\/\/[^\n]*/g,''),shade=text.split('if(uHot<.5){')[1];
 const split=shade.indexOf('}else{'),first=shade.slice(0,split),rest=shade.slice(split+6),close=rest.indexOf('}');
 assert(split>=0&&close>=0);
 const helpers=['chargeFold','chargeWet','chargeCover'].map(name=>{
  const at=text.indexOf('float '+name+'('),end=text.indexOf('}',at);
  assert(at>=0&&end>at);
  return text.slice(at,end+1).replace(/^float /,'function ').replace(/\bfloat (?=\w+=)/g,'let ').replace(/\bfloat /g,'');
 }).join('\n');
 const body=(hot?rest.slice(0,close):first).split(';').map(q=>q.trim()).filter(q=>
  q.startsWith('if(')||q.startsWith('float ')&&!q.startsWith('float t=')&&!q.startsWith('float r=')||q.startsWith('alpha='))
  .map(q=>q.replace(/^float /,'let ').replace('discard','return 0')).join(';');
 const end=rest.slice(close+1).split('gl_FragColor')[0].replace('discard','return 0');
 return new Function('edge','sd','aa','along','across','len','uApproach','w','dir','r',
  `const {abs,max,min,floor}=Math,clamp=(x,a,b)=>min(b,max(a,x)),fract=x=>x-floor(x),dot=(a,b)=>a[0]*b[0]+a[1]*b[1],mix=(a,b,t)=>a+(b-a)*t;
    const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3.-2.*t)};
    ${helpers}\nlet alpha=0;${body};${end};return alpha;`);
}
function sampleStroke(mat:T.ShaderMaterial){
 const u=mat.uniforms,hot=u.uHot.value===1,run=shaderSample(mat.fragmentShader,hot);
 const a=u.uFrom.value as T.Vector2,b=u.uTo.value as T.Vector2,p=u.uBody.value as T.Vector2,r=u.uWidth.value as number;
 const len=a.distanceTo(b);assert(len>2.5&&len<2.6);
 const d=b.clone().sub(a).divideScalar(len),n=new T.Vector2(d.y,-d.x),mid=hot?p:a.clone().lerp(b,.5);
 for(const aa of [.006,.022,.035]){
  let core=0,peak=0;
  for(let mm=-120;mm<=50;mm++){
   const xy=mid.clone().addScaledVector(n,r+mm*.001),w=xy.clone().sub(a),along=w.dot(d),across=w.dot(n);
   const v=hot?xy.clone().sub(p):w,dist=hot?v.length():w.clone().addScaledVector(d,-Math.max(0,Math.min(along,len))).length();
   const ink=run(dist-r,dist-r,aa,along,across,len,u.uApproach.value,v.toArray(),d.toArray(),dist);
   if(mm>=0)assert.equal(ink,0,'paper ink extended outside the live .65m footprint');
   else {peak=Math.max(ink,peak);if(ink>=.35)core++;}
  }
  assert(peak>=(hot?.6:.47)&&core>=33,'inside-only cut erased the readable stroke');
 }
}
function play(offset:number,visual:boolean){
 const g=new CampaignGame('low'),scene=new T.Scene(),camera=new T.OrthographicCamera();
 const fx=visual?createSystem(true):null,mesh=fx?.group.getObjectByName('fx.morning-roller-true-footprint') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>|undefined;
 const hit:{tick:number;loss:number;phase:string}[]=[],probes:{tick:number;distance:number}[]=[];
 let aim:P|undefined,windup=0,live=0,sampled=0,capsule=0;
 try{
  g.start();goSite(g,'skirmish');button(g,'interact');
  assert.equal(g.journey.encounter,'field');assert.equal(g.state.boss?.id,'moss-hopper');
  const s=g.state,h=s.hero,b=s.adds![0],start=s.tick;
  assert.equal(b.id,'moss-roller');
  capsule=(g as unknown as {body:{heroCollider:{shape:{radius:number}}}}).body.heroCollider.shape.radius;
  assert.equal(capsule,WORLD.metrics.heroRadius);
  for(let i=0;i<165;i++){
   const cue=s.addCues?.[0];
   if(!aim&&b.phase==='windup'&&cue?.lane){
    const l=cue.lane,dx=l.to.x-l.from.x,dz=l.to.z-l.from.z,m=Math.hypot(dx,dz),k=Math.min(1.9,m-.10);
    assert.equal(l.near,undefined);
    aim={x:l.from.x+(dx*k+dz*offset)/m,z:l.from.z+(dz*k-dx*offset)/m};
   }
   let x=Math.cos(-.25),z=Math.sin(-.25);
   if(aim){const dx=aim.x-h.x,dz=aim.z-h.z,m=Math.hypot(dx,dz);x=m>.022?dx/m:0;z=m>.022?dz/m:0;}
   observeRoll=q=>probes.push({tick:s.tick-start,distance:Math.hypot(q.player.x-q.nearest.x,q.player.z-q.nearest.z)});
   g.step(input({x,z,run:!!aim&&b.phase!=='active'}));observeRoll=undefined;
   const he=s.events.find(e=>e.tick===s.tick&&e.sourceId==='moss-roller'&&e.health?.owner==='hero')?.health;
   if(he)hit.push({tick:s.tick-start,loss:he.after-he.before,phase:b.phase});
   if(!fx||!mesh)continue;
   fx.update(g,scene,camera);
   if(he)assert(!mesh.visible,'no old active disc may survive the real contact beat');
   if(!mesh.visible)continue;
   const l=s.addCues?.[0]?.lane;assert(l);
   const m=mesh.material.uniforms,hot=b.phase==='active';
   assert.equal(m.uHot.value,hot?1:0);assert.equal(m.uWidth.value,l.halfWidth);assert.equal(m.uWidth.value,ROLL.r);
   assert.deepEqual(m.uFrom.value.toArray(),[l.from.x,l.from.z]);assert.deepEqual(m.uTo.value.toArray(),[l.to.x,l.to.z]);
   assert.deepEqual(m.uBody.value.toArray(),[l.actor.x,l.actor.z]);
   assert(!fx.group.getObjectByName('fx.second-foe-commitment')!.visible);
   if(hot)live++;else windup++;
   if((hot?[1,17,25]:[0,18,35]).includes(b.phaseT)){sampleStroke(mesh.material);sampled++;}
  }
  return {hit,probes,capsule,windup,live,sampled};
 }finally{observeRoll=undefined;fx?.dispose();g.dispose();}
}
test('Moss Roller paints inside its real corridor and current body without altering capsule contact',()=>{
 const contact=play(.89,true),safe=play(1.065,false);
 assert(contact.windup>30&&contact.live>23&&contact.sampled===6);
 assert.deepEqual(contact.hit,[{tick:141,loss:-12,phase:'recover'}]);assert.equal(safe.hit.length,0);
 const real=contact.probes.find(x=>x.tick===141);assert(real);
 // A hero centre can be outside the .65m art while its .32m capsule intersects the physical sweep.
 assert(real.distance>.98&&real.distance<=ROLL.r+contact.capsule+.018);
 assert(safe.probes.length>24&&Math.min(...safe.probes.map(x=>x.distance))>ROLL.r+safe.capsule+.018);
});
