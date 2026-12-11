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
const {RULE,WORLD}=await import('../src/game/contract.ts'),{input,button}=await import('./route-tools.ts');
const {createSystem}=await import('../src/fx/FieldFX.tsx');
await readyPhysics();

const tape=JSON.parse(readFileSync(new URL('fixtures/wind-fan-boundary-matrix.json',import.meta.url),'utf8'));
test('Sea Lantern warns through the live contact ray, hides after its last lethal beat, and never treats the approach as a projectile',()=>{
 for(const [index,route] of tape.cases.entries()){
  const game=new CampaignGame('low'),fx=createSystem(true),scene=new T.Scene(),camera=new T.OrthographicCamera();
  camera.position.set(0,8.2,11.15);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const mesh=fx.group.getObjectByName('fx.physical-ground-forewarning') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  assert(mesh);let k='',j=0,checked=0,activeHits=0;
  try{
   assert(game.load(tape.book));game.start();button(game,'interact');
   assert.equal(game.journey.encounter,'boss');assert.equal(game.state.boss?.id,'sea-lantern');
   for(let t=1;t<=route.tail+3;t++){
    if(route.keys[j]?.[0]===t-1){k=route.keys[j][1];j++;}
    const x=Number(k.includes('d'))-Number(k.includes('a')),z=Number(k.includes('s'))-Number(k.includes('w')),l=Math.max(1,Math.hypot(x,z));
    const s=game.state,hp=s.hero.hp;game.step(input({x:x/l,z:z/l}));fx.update(game,scene,camera);
    const start=route.tail-(RULE.sweepLast-RULE.sweepFirst);
    if(t>=start&&t<=route.tail){
     const b=s.boss!,cue=s.cue,frame=t-start+RULE.sweepFirst;assert(cue);
     assert.equal(cue.kind,'sweep');assert.equal(b.phase,'active');assert.equal(b.phaseT,frame);
     assert(mesh.visible,'lost the warning on an active contact beat');
     const u=mesh.material.uniforms;
     assert.equal(u.uActive.value,1);assert.equal(u.uArrived.value,frame===RULE.sweepFirst?1:0);assert.equal(u.uLaunch.value,0);
     assert.notEqual(cue.sweepDirection,undefined);
     const ray=cue.sweepDirection!*(2*(frame-RULE.sweepFirst)/(RULE.sweepLast-RULE.sweepFirst)-1)*cue.halfAngle;
     assert(Math.abs(u.uRay.value-ray)<1e-8);
     for(const p of game.journey.projectiles)assert(Math.hypot(p.x-s.hero.x,p.z-s.hero.z)-p.radius-WORLD.metrics.heroRadius>.60);
     const wounds=s.events.filter(e=>e.tick===s.tick&&e.kind==='hurt'&&e.health?.owner==='hero');
     assert(wounds.every(e=>!e.sourceId));activeHits+=wounds.length;checked++;
     if(t===route.at){
      assert.deepEqual([hp,s.hero.hp],route.damage);
      if(index===1||index===3){assert(frame>RULE.sweepFirst);assert.equal(s.hero.hp-hp,-13);}
     }
    }else if(t>route.tail)assert(!mesh.visible,'a last-frame warning survived past real danger');
   }
   assert.equal(checked,9);assert.equal(activeHits,index===1||index===3?1:0);
  }finally{fx.dispose();game.dispose();}
 }
});
