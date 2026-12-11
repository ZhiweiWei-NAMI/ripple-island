import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from 'three';
// The browser bundle resolves extensionless scene imports; Node runs these source tests directly.
registerHooks({resolve(id,ctx,next){try{return next(id,ctx)}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&id.startsWith('.')&&!/\.\w+$/.test(id))return next(id+'.ts',ctx);throw e}}});
const {CampaignGame}=await import('../src/game/campaign.ts'),{readyPhysics}=await import('../src/game/physics.ts');
const {createLiveWash,washUniforms,wetReceivers}=await import('../src/scene/liveWash.ts'),{createLocalWaterSprites}=await import('../src/scene/localWaterSprites.ts');
const {makeCourier}=await import('../src/actors/courier.ts'),{CourierPose}=await import('../src/actors/pose.ts');
const {input,route}=await import('./route-tools.ts');
await readyPhysics();

import ts from 'typescript';
const {ARCHIPELAGO,SEA_BOUNDS,OCEAN_Y,signedLand,surfaceAt}=await import('../src/islands/world.ts');
const {pilotHull}=await import('../src/scene/skiffBody.ts'),{Paper}=await import('../src/scene/paperGeometry.ts');
const {skiffCatch}=await import('../src/scene/skiffCatch.ts'),{cliffHeldUnfold}=await import('../src/scene/cliffCourse.ts'),{thermalLift}=await import('../src/scene/thermalLift.ts');
const {vaneAge,easeVane,VANE_CANOPY_ROLL}=await import('../src/game/wind-vane.ts');

// Run TravelRig's own useFrame closure on its actual hull. No test assigns a fake hull transform.
function realTravelFrame(bind:Record<string,unknown>){
 const path=new URL('../src/scene/CampaignScene.tsx',import.meta.url);
 const file=ts.createSourceFile('CampaignScene.tsx',readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const rig=file.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='TravelRig');
 assert(rig);let fn:ts.Expression|undefined;
 function visit(n:ts.Node){if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text==='useFrame'){assert(!fn);fn=n.arguments[0];}else n.forEachChild(visit);}
 visit(rig);assert(fn);
 const js=ts.transpileModule('const travelFrame='+fn.getText(file)+';',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 return Function(...Object.keys(bind),js+';return travelFrame')(...Object.values(bind)) as ()=>void;
}
const delta=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
test('T-CHK-028: turning and leaving the helm use the current skiff, not its previous bearing or driver',()=>{
 const g=new CampaignGame('low'),rig=makeCourier(),pose=new CourierPose(rig),boat=new T.Group(),cast=new T.Group(),scene=new T.Scene();
 const p=new Paper();pilotHull(p);const hull=p.geom(),shell=new T.Mesh(hull);boat.name='one-helmed-skiff';boat.add(shell);cast.name='moss.articulated-cast';cast.add(rig.world);scene.add(cast,boat);
 const touchTravel=realTravelFrame({runtime:g,boat:{current:boat},glider:{current:new T.Group()},wing:{current:null},skiffCatch,cliffHeldUnfold,thermalLift,ARCHIPELAGO,OCEAN_Y,vaneAge,easeVane,VANE_CANOPY_ROLL});
 const cam=new T.OrthographicCamera();cam.position.set(0,8.2,11.15);cam.lookAt(0,0,0);cam.updateMatrixWorld();
 const [sea,wet]=[0,1].map(()=>new T.ShaderMaterial({uniforms:washUniforms()})),wash=createLiveWash(true),local=createLocalWaterSprites(true),dry=wetReceivers([]);
 const B=SEA_BOUNDS,plane=new T.Mesh(new T.PlaneGeometry(B.maxX-B.minX+65,B.maxZ-B.minZ+55,12,10));plane.position.set((B.minX+B.maxX)/2,OCEAN_Y,(B.minZ+B.maxZ)/2);plane.rotation.x=-Math.PI/2;
 const a=ARCHIPELAGO['moon-shell'],hip=rig.world.getObjectByName('moss.hero.hips')!,at=new T.Vector3(),facing=new T.Vector3(),q=new T.Quaternion();
 const geometry=local.mesh.geometry;let prevBearing:number|undefined,plus=0,minus=0,wrapped=false;
 function frame(){
  const st=g.state;pose.update(st);touchTravel();wash.update(scene,cam,st,sea,wet,dry);local.update(sea,wet,[],plane,st.elapsed);
  const u=sea.uniforms,n=u.washCount.value,hi=u.washHigh.value,lo=u.washLow.value,ink=u.washInk.value;
  const i=Array.from({length:n},(_,i)=>i).find(i=>hi[i].w<0),r=Array.from({length:n},(_,i)=>i).find(i=>ink[i].w===1);
  const uv=geometry.getAttribute('uv'),pos=geometry.getAttribute('position'),slots:number[][]=[[],[]];
  for(let j=0;j<geometry.drawRange.count;j++){const tile=Math.floor(uv.getX(j)*4)+4*Math.floor(uv.getY(j)*2);
   if(tile===0)slots[0].push(j);else if(tile===7)slots[1].push(j);}
  assert.equal(slots[1].length,i===undefined?0:6);assert.equal(slots[0].length,r===undefined?0:6);
  if(r!==undefined){hip.getWorldPosition(at);assert(Math.hypot(lo[r].x-at.x,lo[r].z-at.z)<.075,'old driver position was submitted');}
  if(i!==undefined){
   boat.getWorldQuaternion(q);facing.set(0,0,1).applyQuaternion(q);const actual=Math.atan2(facing.x,facing.z);
   const sx=Math.atan2(hi[i].x-lo[i].x,hi[i].z-lo[i].z),k=slots[1],sy=Math.atan2(pos.getX(k[2])-pos.getX(k[1]),pos.getZ(k[2])-pos.getZ(k[1]));
   assert(Math.abs(delta(actual,sx))<1e-6);assert(Math.abs(delta(actual,sy))<1e-5);
   // The authored bow and stern must also be on this hull; a parallel old image would pass a yaw-only test.
   boat.localToWorld(at.set(0,.1,-.77));assert(Math.hypot(lo[i].x-at.x,lo[i].z-at.z)<1e-5);
   boat.localToWorld(at.set(0,.1,.85));assert(Math.hypot(hi[i].x-at.x,hi[i].z-at.z)<1e-5);
   if(g.journey.region==='sea'&&!g.journey.transition&&prevBearing!==undefined){const d=delta(actual,prevBearing);if(d>.02)plus++;if(d<-.02)minus++;if(Math.abs(actual-prevBearing)>Math.PI)wrapped=true;}
   prevBearing=actual;
  }
  return {ship:i!==undefined,rider:r!==undefined};
 }
 function go(x=0,z=0,press=false){g.step(input({x,z,...(press?{edges:new Set(['interact'])}:{})}));return frame();}
 try{
  g.start();assert(g.load(JSON.parse(readFileSync(new URL('./fixtures/official-native-before-moon-first.json',import.meta.url),'utf8'))));g.start();assert(frame().ship);
  for(const [x,z,n] of [[-.16,0,7],[0,-.16,21],[.16,0,9],[-.16,0,12],[0,0,27]])for(let i=0;i<n;i++)assert(go(x,z).ship);
  assert(plus>5&&minus>5&&wrapped,'real helm did not turn both ways across wrap');assert.equal(g.state.context?.id,'dock-in:moon-shell');go(0,0,true);
  let arrival;for(let k=0;k<45;k++){const snap=go();if(g.journey.region==='land'){arrival=snap;break;}}
  assert(arrival?.ship,'skiff still waits at its water berth');assert.equal(g.journey.travel,'foot');assert(g.state.events.some(e=>e.tick===g.state.tick&&e.kind==='landfall'));
  assert(Math.hypot(boat.position.x-a.dock.water.x,boat.position.z-a.dock.water.z)<1e-5);
  // Water beside a plank may reflect the current walker. Only a still-painted *previous* driver is stale.
  const market=a.rooms.find(r=>r.id==='market')!.at;let dryMarket=false;
  for(let k=0;k<230;k++){const h=g.state.hero,dx=market.x-h.x,dz=market.z-h.z,m=Math.hypot(dx,dz);if(m<.015)break;
   const s=go(dx/m,dz/m);if(signedLand(a,h)<-2.61){assert.equal(surfaceAt('moon-shell',h,g.journey.flags),'earth');assert(!s.rider);assert(s.ship);dryMarket=true;break;}}
  assert(dryMarket,'never reached real dry market');route(g,a.rooms.find(r=>r.id==='echo-cave')!.at);
  assert.equal(surfaceAt('moon-shell',g.state.hero,g.journey.flags),'stone');assert(!frame().ship,'distant old skiff remained in local batch');
 }finally{rig.dispose();hull.dispose();plane.geometry.dispose();plane.material.dispose();shell.material.dispose();local.dispose();sea.dispose();wet.dispose();g.dispose();}
});
// The edge rule concerns the reflection footprint, not whether the creature's feet are wet.
// A real bank-side silhouette still contributes visible ink to receiving triangles.
test('T-CHK-028: a current bank-side reflection is not an old ghost',async()=>{
 const {WORLD}=await import('../src/game/contract.ts'),{NativeCreature}=await import('../src/actors/creatures.ts');
 const {buildThemeArena}=await import('../src/scene/campaignLand.ts'),{inWetMesh}=await import('../src/scene/liveWash.ts');
 const g=new CampaignGame('low'),arena=buildThemeArena('moon-shell'),pond=arena.wet,scene=new T.Scene(),cast=new T.Group(),cam=new T.OrthographicCamera();
 cast.name='moss.articulated-cast';scene.add(cast);cam.position.set(0,8.2,11.15);cam.lookAt(0,0,0);cam.updateMatrixWorld();
 const [sea,wet]=[0,1].map(()=>new T.ShaderMaterial({uniforms:washUniforms()})),local=createLocalWaterSprites(false),wash=createLiveWash(false);
 let creature;
 try{
  g.start();assert(g.load(JSON.parse(readFileSync(new URL('./fixtures/earned-one-seal-crab-king-gate.json',import.meta.url),'utf8'))));g.start();g.step(input({edges:new Set(['interact'])}));
  assert.equal(g.journey.region,'arena');assert.equal(g.state.boss?.id,'crab-king');creature=new NativeCreature('crab-king','crab-king');cast.add(creature.world);
  const sh=WORLD.arena.shallows,tex=local.mesh.material.uniforms.atlas.value.image;
  for(let i=0;i<200;i++){
   const h=g.state.hero,dx=sh.x-h.x,dz=sh.z-h.z,m=Math.hypot(dx,dz);g.step(m>.18?input({x:dx/m,z:dz/m}):input());
   const b=g.state.boss!;creature.update(g.state,b);wash.update(scene,cam,g.state,sea,wet,(x,z)=>inWetMesh(pond,x,z));local.update(sea,wet,[pond],null,g.state.elapsed);
   if(inWetMesh(pond,b.x,b.z))continue;
   const geo=local.mesh.geometry,uv=geo.getAttribute('uv'),v=geo.getAttribute('position');
   for(let j=0;j<geo.drawRange.count;j+=3){const avg=(a:T.BufferAttribute|T.InterleavedBufferAttribute,k:'getX'|'getY'|'getZ')=>(a[k](j)+a[k](j+1)+a[k](j+2))/3;
    if(inWetMesh(pond,avg(v,'getX'),avg(v,'getZ'))&&tex.data[4*(Math.floor(avg(uv,'getY')*tex.height)*tex.width+Math.floor(avg(uv,'getX')*tex.width))+3]>32)return;}
  }
  assert.fail('all real on-water ink was lost while the bank-side body was still reflected');
 }finally{creature?.dispose();for(const v of Object.values(arena))if(v instanceof T.BufferGeometry)v.dispose();local.dispose();sea.dispose();wet.dispose();g.dispose();}
});
