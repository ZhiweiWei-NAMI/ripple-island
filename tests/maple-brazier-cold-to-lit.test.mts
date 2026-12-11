import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MeshBasicMaterial} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {MAPLE_OPEN,mapleVisualAge} from '../src/game/maple-fuse.ts';
import {createMapleVineThreshold} from '../src/scene/mapleFusePaper.ts';
import {input} from './route-tools.ts';

await readyPhysics();
const earned=JSON.parse(readFileSync(new URL('./fixtures/earned-ember-entries.json',import.meta.url),'utf8')).brazier;

test('the actual lit bowl still renders after 600 quiet ticks, without restarting the fuse in either motion mode',()=>{
 const g=new CampaignGame('low'),mat=new MeshBasicMaterial(),views=[false,true].map(calm=>({calm,ref:createMapleVineThreshold(mat,mat)}));
 try{
  assert(g.load(earned));g.start();const s=g.state,j=g.journey,epoch=s.epoch,hp=s.hero.hp,wallet=j.crystals;
  const pose=()=>{for(const {ref,calm} of views)ref.pose(mapleVisualAge(s),s.tick,calm);};
  pose();assert(views.every(({ref})=>!ref.fuse.flame.visible));
  let last=0,min=Infinity,max=0;
  for(let t=1;t<=765;t++){
   const cut=t===1||t===30||t===59;
   g.step(input({x:+cut,edges:cut?new Set(['attack']):new Set(),heldAttack:cut}));pose();
   if(t<166)continue;
   last++;
   for(const {ref} of views){
    const v=ref.getSnapshot();
    assert(ref.fuse.flame.visible&&!ref.fuse.tip.visible&&!ref.fuse.trail.visible);
    assert.equal(v.remainingArea,0);assert.equal(v.activeAshParticles,0);
   }
   assert.equal(views[1].ref.fuse.flame.scale.y,1);
   assert.equal(views[1].ref.fuse.flame.rotation.z,0);
   const y=views[0].ref.fuse.flame.scale.y;min=Math.min(min,y);max=Math.max(max,y);
  }
  assert.equal(last,600);assert.ok(max-min>.14);assert.equal(s.hero.hp,hp);assert.equal(s.epoch,epoch);assert.equal(j.crystals,wallet);
  assert(j.flags.includes(MAPLE_OPEN));assert(!j.flags.includes('chest:red-maple'));
 }finally{g.dispose();for(const {ref} of views)ref.dispose();mat.dispose();}
});
