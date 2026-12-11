import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import test from 'node:test';
import * as T from 'three';
import ts from 'typescript';

registerHooks({
 resolve(id,c,next){try{return next(id,c)}catch(e){
  if(e.code!=='ERR_MODULE_NOT_FOUND'||!id.startsWith('.')||/\.\w+$/.test(id))throw e;
  try{return next(id+'.ts',c)}catch{return next(id+'.tsx',c)}
 }},
 load(url,c,next){if(!url.endsWith('/fx/FieldFX.tsx'))return next(url,c);
  const source=readFileSync(new URL(url),'utf8')+'\nexport {createSystem};';
  const out=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext}});
  return {format:'module',source:out.outputText,shortCircuit:true};
 }
});
const {CampaignGame}=await import('../src/game/campaign.ts'),{readyPhysics}=await import('../src/game/physics.ts');
const {input,button}=await import('./route-tools.ts'),{createSystem}=await import('../src/fx/FieldFX.tsx');
await readyPhysics();

const firstFrames=[
 ['moss-king','earned-zero-seal-moss-king-gate.json','fx.physical-ground-forewarning',61,0],
 ['great-bell','earned-two-seal-great-bell-gate.json','fx.great-bell-actual-moving-paper-band',55,null],
 ['red-fox','earned-maple-fox-gate.json','fx.second-foe-commitment',123,1],
] as const;
test('actual first paper frame is already translucent in all three warning presentations',()=>{
 for(const [boss,file,name,first,launch] of firstFrames){
  const game=new CampaignGame('low'),fx=createSystem(true),scene=new T.Scene(),camera=new T.OrthographicCamera();
  camera.position.set(0,8.2,11.15);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const mesh=fx.group.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  assert(mesh);assert(mesh.material.transparent);assert(mesh.material.depthTest);assert.equal(mesh.material.depthWrite,false);
  try{
   game.start();
   assert(game.load(JSON.parse(readFileSync(new URL('fixtures/'+file,import.meta.url),'utf8'))));
   game.start();assert.equal(game.state.context?.id,'boss');button(game,'interact');
   assert.equal(game.state.boss?.id,boss);let seen=false;
   for(let i=0;i<=first;i++){
    const b=game.state.boss!,h=game.state.hero,dx=b.x-h.x,dz=b.z-h.z,m=Math.hypot(dx,dz);
    game.step(input(i<104?{x:1,z:0}:m>3.55?{x:dx/m,z:dz/m}:{}));
    fx.update(game,scene,camera);
    if(!mesh.visible)continue;
    assert.equal(i+1,first,boss+' first actual warning frame');
    const u=mesh.material.uniforms;
    assert.deepEqual(u.uCharge.value.toArray(),[0,.10,0,0]);
    if(launch!==null){assert.equal(u.uActive.value,0);assert.equal(u.uLaunch.value,launch);assert(u.uRadius.value>0);}
    else {assert.equal(u.uWave.value,0);assert(u.uInner.value<u.uOuter.value);}
    seen=true;break;
   }
   assert(seen,boss+' real first frame was absent');
  }finally{fx.dispose();game.dispose();}
 }
});
