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
const {input}=await import('./route-tools.ts');
await readyPhysics();

const {ARCHIPELAGO}=await import('../src/islands/world.ts'),{buildIsle}=await import('../src/scene/campaignLand.ts');
test('T-CHK-027: real walk, stop, reverse and roll sample this frame’s articulated hips and hat on the wet receiver',()=>{
 const g=new CampaignGame('low'),rig=makeCourier(),pose=new CourierPose(rig),scene=new T.Scene(),cast=new T.Group();
 cast.name='moss.articulated-cast';cast.add(rig.world);scene.add(cast);const hips=rig.world.getObjectByName('moss.hero.hips')!,hat=rig.world.getObjectByName('moss.hero.gear.hat')!;
 const cam=new T.OrthographicCamera();cam.position.set(0,8.2,11.15);cam.lookAt(0,0,0);cam.updateMatrixWorld();
 const island=buildIsle('moon-shell'),floors=[island.wet],contains=wetReceivers(floors),wash=createLiveWash(true),local=createLocalWaterSprites(true);
 const [sea,wet]=[0,1].map(()=>new T.ShaderMaterial({uniforms:washUniforms()}));
 const hp=new T.Vector3(),tp=new T.Vector3(),root=new T.Vector3();let last:T.Vector3|undefined,moved=0,maxRollOffset=0,walk=0,roll=0,stopped=0,opposite=0,nonflat=0;
 const photo=local.mesh.material.uniforms.atlas.value.image;
 function frame(tag:string){
  const st=g.state,h=st.hero;pose.update(st);hips.getWorldPosition(hp);hat.getWorldPosition(tp);rig.world.getWorldPosition(root);
  wash.update(scene,cam,st,sea,wet,contains);local.update(sea,wet,floors,null,st.elapsed); // isolate the true wet polygon, not the underlying ocean plane
  const n=local.mesh.geometry.drawRange.count,u=wet.uniforms;const prev=last;last=hp.clone();
  if(!n)return;assert.equal(u.washCount.value,1);assert.equal(u.washInk.value[0].w,1);
  const lo=u.washLow.value[0],hi=u.washHigh.value[0];assert(Math.hypot(lo.x-hp.x,lo.z-hp.z)<1e-5,'not the current rendered hips');
  assert(Math.hypot(hi.x-tp.x,hi.z-tp.z)<1e-5,'not the current mounted hat');
  assert(Math.abs(lo.y-(root.y+.28*(hp.y-root.y)))<1e-5&&Math.abs(hi.y-(tp.y-.105))<1e-5);
  if(prev&&Math.hypot(prev.x-hp.x,prev.z-hp.z)>.012){assert(Math.hypot(lo.x-prev.x,lo.z-prev.z)>.01);moved++;}
  if(h.phase==='walk'&&h.speed>2)walk++;if(tag==='stop')stopped++;if(tag==='reverse'&&h.vx<-.1)opposite++;
  if(h.phase==='dodge'){roll++;maxRollOffset=Math.max(maxRollOffset,Math.hypot(h.x-hp.x,h.z-hp.z));}
  // The real clipped triangles must contain nontransparent feathered ink, not just a bounding box.
  const uv=local.mesh.geometry.getAttribute('uv'),pos=local.mesh.geometry.getAttribute('position');
  for(let k=0;k<n;k+=3){const a=k,b=k+1,c=k+2;const ux=(uv.getX(a)+uv.getX(b)+uv.getX(c))/3,vy=(uv.getY(a)+uv.getY(b)+uv.getY(c))/3;
   const area=Math.abs((pos.getX(b)-pos.getX(a))*(pos.getZ(c)-pos.getZ(a))-(pos.getZ(b)-pos.getZ(a))*(pos.getX(c)-pos.getX(a)));
   const alpha=photo.data[4*(Math.floor(vy*photo.height)*photo.width+Math.floor(ux*photo.width))+3];
   if(area>.0001&&alpha>4&&alpha<243){nonflat++;break;}
  }
 }
 const go=(x=0,z=0,run=false,edge=false,tag='')=>{g.step(input({x,z,run,...(edge?{edges:new Set(['dodge'])}:{})}));frame(tag);};
 try{
  g.start();assert(g.load(JSON.parse(readFileSync(new URL('./fixtures/earned-moon-before-sluice.json',import.meta.url),'utf8'))));g.start();frame('load');
  const site=ARCHIPELAGO['moon-shell'].sites.find(s=>s.kind==='puzzle')!;
  for(let i=0;i<100;i++){const h=g.state.hero,dx=site.x+.29-h.x,dz=site.z+.35-h.z,m=Math.hypot(dx,dz);if(m<.12)break;go(dx/m,dz/m,true);}
  for(let i=0;i<10;i++)go(.7,-.7,true,false,'run');for(let i=0;i<4;i++)go(0,0,false,false,'stop');
  for(let i=0;i<11;i++)go(-.7,.7,true,false,'reverse');go(.7,-.7,false,true,'roll');for(let i=0;i<25;i++)go(.7,-.7,true,false,'roll');
  assert(walk>3&&roll>3&&stopped>1&&opposite>1&&moved>10&&nonflat>5,'missing real visible pose or receiver');
  assert(maxRollOffset>.12,'a straight root-following pose would make this test vacuous');
 }finally{rig.dispose();for(const m of Object.values(island))if(m instanceof T.BufferGeometry)m.dispose();local.dispose();sea.dispose();wet.dispose();g.dispose();}
});
