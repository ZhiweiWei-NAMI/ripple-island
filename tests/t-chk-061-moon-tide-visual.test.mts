import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {Mesh,OrthographicCamera,Vector3} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {moonDrain,moonSluiceProgress} from '../src/game/moon-sluice.ts';
import {moonWaterDepth} from '../src/game/moon-wade.ts';
import {siteOf} from '../src/islands/world.ts';
import {input} from './route-tools.ts';

// Scene imports normally resolve with Vite. Only while loading the actual
// mesh sources for this Node test, also resolve their local suffixless paths.
const lookup=registerHooks({resolve(spec,ctx,next){
 try{return next(spec,ctx);}catch(err){
   if((err as NodeJS.ErrnoException).code==='ERR_MODULE_NOT_FOUND'&&/^\.\.?\//.test(spec)&&!spec.split('/').at(-1)?.includes('.'))return next(spec+'.ts',ctx);
   throw err;
 }
}});
const [{buildIsle},{moonTideWetFraction,moonTideFloatY,moonTideWaterLift,tideGauge}]=await (async()=>{
 try{return await Promise.all([import('../src/scene/campaignLand.ts'),import('../src/scene/tideGauge.ts')]);}
 finally{lookup.deregister();}
})();
await readyPhysics();
const book=JSON.parse(readFileSync(new URL('./fixtures/earned-moon-before-sluice.json',import.meta.url),'utf8'));
const moon='moon-shell',site=siteOf(moon,'puzzle')!,center={x:site.x+.29,z:site.z+.35};

test('the real Moon pool and staff continuously follow both tides, but valve and physical depth still switch on the old ticks', t=>{
 const g=new CampaignGame('low'),land=buildIsle(moon),staff=tideGauge();
 const pool=new Mesh(land.wet),ruler=new Mesh(staff.float),v=new Vector3(),prev=[NaN,NaN];
 const bounds=[[Infinity,-Infinity],[Infinity,-Infinity]],jumps=[0,0],rows=[];
 let i=0;
 try{
  assert(g.load(book));g.start();const s=g.state;
  assert.equal(s.context?.id,'puzzle');
  const hp=s.hero.hp,crystals=g.journey.crystals,epoch=s.epoch;
  // Take a real perimeter vertex. The wet shader places transformed vertices
  // directly: its sea wave displacement is only for non-wet meshes.
  const edge=land.wet.getAttribute('position');
  let k=0;for(let q=1;q<edge.count;q++)if(edge.getX(q)>edge.getX(k))k=q;
  const actual=(m:Mesh,idx:number)=>{m.updateMatrixWorld();return v.fromBufferAttribute(m.geometry.getAttribute('position'),idx).applyMatrix4(m.matrixWorld).y;};
  for(;i<448;i++){
   const phase=s.tick%220,drain=moonDrain(moonSluiceProgress(s)),wet=moonTideWetFraction(s.tick,drain);
   pool.position.y=moonTideWaterLift(wet)-.009*drain;ruler.position.y=moonTideFloatY(wet);
   const y=[actual(pool,k),actual(ruler,0)];
   for(let c=0;c<2;c++){bounds[c][0]=Math.min(bounds[c][0],y[c]);bounds[c][1]=Math.max(bounds[c][1],y[c]);if(i)jumps[c]=Math.max(jumps[c],Math.abs(y[c]-prev[c]));prev[c]=y[c];}
   const depth=moonWaterDepth(s,center);
   assert.equal(depth,phase<118?0:1);assert.equal(drain,0);
   if(i<222&&[0,1,117,118,119,218,219].includes(phase))rows.push({phase,pool:y[0],float:y[1],depth});
   g.step(input());
  }
  assert.ok(jumps[0]<=.0026&&jumps[1]<=.0132);
  assert.ok(Math.abs(bounds[0][1]-bounds[0][0]-.075)<1e-7);
  assert.ok(Math.abs(bounds[1][1]-bounds[1][0]-.384)<1e-7);
  assert.equal(g.journey.crystals,crystals);assert.equal(s.hero.hp,hp);assert.equal(s.epoch,epoch);
  assert.ok(!g.journey.flags.includes('puzzle:moon-shell'));
  for(const p of [0,117,118,219,220])assert.equal(moonTideWetFraction(p,1),0);
  // Optical size estimate only, not a raster: actual wet perimeter vertex
  // through the standard orthographic ratio and ordinary (8.2,11.15) pitch.
  const projectedPixels=[[568,320],[844,390],[1280,720]].map(([width,height])=>{
   const w=Math.max(12.1,width/height*6.35),c=new OrthographicCamera(-w/2,w/2,w*height/width/2,-w*height/width/2,.1,110);
   c.position.set(site.x,8.2,site.z+11.15);c.lookAt(site.x,0,site.z);c.updateMatrixWorld();
   const pos=(dy:number)=>new Vector3(edge.getX(k),edge.getY(k)+dy,edge.getZ(k)).project(c).y*height/2;
   return [width,height,Math.abs(pos(.075)-pos(0))];
  });
  g.step(input({edges:new Set(['interact'])}));
  assert.ok(g.journey.flags.includes('puzzle:moon-shell'));
  for(let step=0;step<=54;step++){
   const drain=moonDrain(moonSluiceProgress(s)),wet=moonTideWetFraction(s.tick,drain);
   assert.equal(moonWaterDepth(s,center),0);
   if(step===54){assert.equal(drain,1);assert.equal(wet,0);assert.equal(moonTideFloatY(wet),.156);}
   g.step(input());
  }
  assert.equal(g.journey.crystals,crystals);
  assert.ok(!g.journey.flags.includes('chest:moon-shell'));
  t.diagnostic(JSON.stringify({realIdleSteps:i,jumps,bounds,projectedPixels,rows}));
 }finally{
  g.dispose();land.solid.dispose();land.plants.dispose();land.emit.dispose();land.wet.dispose();staff.stave.dispose();staff.float.dispose();
 }
});
