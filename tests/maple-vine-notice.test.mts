import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {RED_VINE_GATE as gate,siteOf} from '../src/islands/world.ts';
import {OrthographicCamera} from 'three';
import {route,input,button} from './route-tools.ts';
import {MAPLE_VINE_NOTICE,mapleVineNotice} from '../src/presentation/maple-vine-notice.ts';
import {listenProjection,publishFieldProjection,placeLabel,type SurfaceProjection} from '../src/presentation/projection.ts';
await readyPhysics();
const seed=JSON.parse(readFileSync('tests/fixtures/earned-maple-fox-gate.json','utf8'));
const later=JSON.parse(readFileSync('tests/fixtures/earned-ember-entries.json','utf8')).brazier;
const along=(p:{x:number;z:number})=>(p.x-gate.center.x)*gate.forward.x+(p.z-gate.center.z)*gate.forward.z;
const at=(dist:number,side=0)=>({x:gate.center.x+dist*gate.forward.x+side*gate.side.x,z:gate.center.z+dist*gate.forward.z+side*gate.side.z});
test('an earned 3-seal route hits the same physical boundary under direct sprint and both diagonal rolls; only an informational local card appears',()=>{
 const g=new CampaignGame('low');try{
  assert(g.load(seed));g.start();assert.equal(g.journey.keys.length,3);assert(!g.journey.skills.includes('ember'));assert.equal(mapleVineNotice(g.state),null);
  const balance=g.journey.crystals;
  route(g,gate.outside,.045);for(let n=0;n<32;n++)g.step(input());
  assert.equal(g.state.context,null);assert.equal(mapleVineNotice(g.state)?.id,MAPLE_VINE_NOTICE.id);
  const cam=new OrthographicCamera(-5,5,3,-3,.1,40);
  cam.position.set(gate.center.x,8.2,gate.center.z+11.15);cam.lookAt(gate.center.x,0,gate.center.z);cam.updateMatrixWorld();
  let projection:SurfaceProjection|undefined;
  const remove=listenProjection(p=>projection=p);
  publishFieldProjection(cam,{width:844,height:390},g.state);
  assert.equal(projection?.target?.id,MAPLE_VINE_NOTICE.id);assert.equal(projection?.target?.bodies?.length,1);remove();
  assert(projection?.target);assert(placeLabel(projection.target,246,67,projection,[projection.hero,...projection.warnings]));
  const d=g.diary(),results=[];
  for(const [start,dx,roll] of [[0,0,false],[-.34,.39,true],[.34,-.39,true]] as const){
   assert(g.load(d));g.start();route(g,at(-1.07,start),.06);
   const maxStart=along(g.state.hero);let max=maxStart,rolls=0;
   for(let n=0;n<76;n++){
    const dodging=roll&&n===10;
    g.step(input({x:gate.forward.x+dx*gate.side.x,z:gate.forward.z+dx*gate.side.z,run:true,heldDodge:dodging,edges:dodging?new Set(['dodge']):new Set()}));
    max=Math.max(max,along(g.state.hero));if(g.state.hero.phase==='dodge')rolls++;
    assert.notEqual(g.state.context?.id,siteOf('red-maple','chest')?.id);
   }
   assert(max<-.39);if(roll)assert(rolls>0);
   assert(!g.journey.flags.includes(gate.flag));assert.equal(g.journey.room,'悬空红叶亭');
   button(g,'interact');assert.equal(g.journey.crystals,balance);results.push({start,dx,roll,rolls,max});
  }
  if(process.env.MAPLE_VINE_FIXTURE)writeFileSync('earned-maple-vine-locked-front.json',JSON.stringify(d,null,2)+'\n');
  console.log(JSON.stringify({hero:{x:d.hero.x,z:d.hero.z},gate:gate.center,flags:d.journey.flags,results}));
 }finally{g.dispose();}
});
test('earned Ember notebook, open paper gate and areas away from the exterior do not publish the warning',()=>{
 const g=new CampaignGame('low');try{assert(g.load(later));g.start();route(g,gate.outside,.05);assert(g.journey.skills.includes('ember'));assert.equal(mapleVineNotice(g.state),null);
 const mock={hero:gate.outside,journey:{region:'land',island:'red-maple',travel:'foot',skills:[],flags:[gate.flag]}};assert.equal(mapleVineNotice(mock),null);
 assert.equal(mapleVineNotice({...mock,hero:at(-2.2),journey:{...mock.journey,flags:[]}}),null);
 assert.equal(mapleVineNotice({...mock,hero:at(.15),journey:{...mock.journey,flags:[]}}),null);
 }finally{g.dispose();}
});
