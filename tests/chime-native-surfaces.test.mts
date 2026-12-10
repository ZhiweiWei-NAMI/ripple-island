import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readyPhysics} from '../src/game/physics.ts';import {CampaignGame} from '../src/game/campaign.ts';import {input} from './route-tools.ts';
import {ITEMS} from '../src/game/campaign-types.ts';import {CourierPose} from '../src/actors/pose.ts';import {makeCourier} from '../src/actors/courier.ts';import {ordinarySteel} from '../src/game/ordinary-geometry.ts';import {Vector3} from 'three';
await readyPhysics();
function hit(file:string,weapon:number,deg:number,ring=false,draw=false){
 const g=new CampaignGame('low'),s=g.state,h=s.hero,save=JSON.parse(fs.readFileSync(new URL('./fixtures/'+file+'.json',import.meta.url),'utf8'));
 const rig=draw?makeCourier():null,body=rig?new CourierPose(rig):null;
 try{assert.ok(g.load(save));g.start();assert.ok(g.journey.owned.weapon.includes(weapon));
 if(weapon!==g.journey.equipment.weapon)assert.ok(g.command('equip',weapon,'weapon'));
 const step=(f={})=>{g.step(input(f));body?.update(s);};for(let i=0;i<15;i++)step();
 const before=s.context?.id,head=s.events.at(-1)?.id??0;
 if(ring)step({edges:new Set(['interact'])});let prior=s.events.filter(e=>e.id>head&&e.kind==='chime-strike');
 const a=deg*Math.PI/180;step({x:.8*Math.sin(a),z:.8*Math.cos(a),edges:new Set(['attack'])});
 const act=h.actionId,fit:number[]=[];
 for(let k=0;k<22;k++){const pre={...h},age=pre.phaseT+1;step();
  if(rig&&age>=6&&age<=11&&h.phase==='attack'){
   const strike=s.events.find(e=>e.bladeActionId===act&&e.kind==='chime-strike');if(strike&&strike.tick<s.tick)continue;
   const at=strike?.bladeHilt??ordinarySteel(pre,age),w=rig.named['moss.hero.knife.hilt'].getWorldPosition(new Vector3());
   fit.push(w.distanceTo(new Vector3(at.x,at.y,at.z)));
  }
 }
 const ours=s.events.filter(e=>e.id>head&&e.bladeActionId===act);
 assert.equal(ours.filter(e=>e.kind==='swing').length,1);
 const result=ours.filter(e=>e.kind==='chime-strike'||e.kind==='whiff');assert.equal(result.length,1);
 return {before,prior,e:result[0],fit};
 }finally{rig?.dispose();g.dispose();}
}
test('A real starting paddle strikes its own paper facets at the small bell; an E-ringed moving low bell is a separate ordinary result',()=>{
 const a=hit('earned-purple-close-fork',0,87.88,false,true);
 assert.equal(a.before,'puzzle-3');assert.equal(a.e.targetId,'puzzle-3');assert.equal(a.e.normalCut,'rising');assert.ok(a.e.bladeContactAge!>7.90&&a.e.bladeContactAge!<7.95);assert.equal(a.e.chimeResult,'complete');
 const b=hit('earned-purple-before-low',0,195.2,true,true);assert.equal(b.e.targetId,'puzzle-1');assert.equal(b.e.normalCut,'flat');assert.equal(b.e.bladeContactAge,6);
 assert.equal(b.prior.length,1);assert.equal(b.prior[0].targetId,'puzzle-1');assert.equal(b.prior[0].bladeActionId,undefined);assert.equal(b.e.tick-b.prior[0].tick,7);assert.ok([...a.fit,...b.fit].every(d=>d<.00003));
});
test('A real late middle-bell clip and a full-stroke miss keep the same attached hilt all the way through age 11',()=>{
 const a=hit('earned-purple-close-fork',0,140.3304,false,true);assert.equal(a.e.targetId,'puzzle-2');assert.ok(a.e.bladeContactAge!>9&&a.e.bladeContactAge!<10);
 const b=hit('earned-purple-close-fork',3,215.30,false,true);assert.equal(b.e.kind,'whiff');assert.equal(b.fit.length,6);assert.ok(b.fit.every(d=>d<.00003),b.fit.join(','));
});
test('Every owned inventory weapon on a real five-seal return has a finite working blade: all three bells and a genuine clear side',()=>{
 const outcomes=[];
 for(let n=0;n<ITEMS.weapon.length;n++){const row=[60,130,235,280].map(d=>hit('earned-purple-return-all-dyes',n,d).e);
  assert.deepEqual(row.map(e=>e.targetId??null),['puzzle-3','puzzle-2','puzzle-1',null]);
  assert.deepEqual(row.map(e=>e.kind),['chime-strike','chime-strike','chime-strike','whiff']);outcomes.push(row.map(e=>e.bladeContactAge));}
 for(const n of [1,2,4,5])assert.deepEqual(outcomes[n],outcomes[0]);assert.notEqual(outcomes[3][0],outcomes[0][0]);
});
