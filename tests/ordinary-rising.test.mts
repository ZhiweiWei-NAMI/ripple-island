import test from 'node:test';
import assert from 'node:assert/strict';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {pawn} from '../src/game/simulation.ts';
import {RULE,type Pawn} from '../src/game/contract.ts';
import {fieldBlade,fieldGrip,fieldPitch} from '../src/game/moss-field-cut.ts';
import {ORDINARY_CUT,ordinarySteel,steelPoint,bladeBlock,type SteelRay} from '../src/game/ordinary-geometry.ts';
import {standardBodyCut} from '../src/game/cut-contact.ts';
import {ordinaryContacts} from '../src/game/ordinary-cut.ts';
import {button,goSite,input} from './route-tools.ts';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierPose} from '../src/actors/pose.ts';
await readyPhysics();

const close=(a:number,b:number,e=1e-8)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);
const tip=(r:SteelRay)=>steelPoint(r,ORDINARY_CUT.radius);
const outward=(p:{x:number,z:number})=>Math.hypot(p.x,p.z);
const localHero=()=>Object.assign(pawn({x:0,z:0},72,0),{normalCut:'rising' as const,attackYaw:0});

test('rising: six fixed contact ticks, matched yaw/length and no old per-ray edge exceeded',()=>{
 assert.deepEqual([RULE.activeStart,RULE.activeEnd,ORDINARY_CUT.radius],[6,11,1.559448]);
 for(const variant of [0,1])for(const aim of [undefined,-30,-26,-12,0,12,18]){
  const h={...localHero(),variant,cutPitch:aim},old={...h,normalCut:undefined};
  let max=0,oldMax=0,oldY=-Infinity;
  for(let i=0;i<=500;i++){
   const age=RULE.activeStart+i/100;
   const n=aim===undefined?ordinarySteel(h,age):fieldBlade(h,age);
   const o=aim===undefined?ordinarySteel(old,age):ordinarySteel(old,age,fieldGrip(age),fieldPitch(aim,age));
   const a=tip(n),b=tip(o);
   close(Math.hypot(n.dx,n.dy,n.dz),1);
   close(Math.atan2(n.dx,n.dz),Math.atan2(o.dx,o.dz));
   assert.ok(outward(a)<=outward(b)+1e-8,[variant,aim,age,outward(a),outward(b)].join(','));
   // No extra horizontal edge anywhere along the same old outward ray.
   const ux=Math.sin(Math.atan2(o.dx,o.dz)),uz=Math.cos(Math.atan2(o.dx,o.dz));
   const x=a.x-b.x,z=a.z-b.z;close(x*uz-z*ux,0);
   assert.ok(x*ux+z*uz<=1e-8,[aim,age,'extension along ray'].join(','));
   assert.ok(a.y>=.059 && a.y>oldY,[aim,age,a.y,oldY].join(','));
   oldY=a.y;max=Math.max(max,outward(a));oldMax=Math.max(oldMax,outward(b));
  }
  // At every allowed aim, the peak existing horizontal sweep remains,
  // though lower and steeper poses legitimately reach a shorter edge.
  close(max,oldMax,.00007);
 }
});

test('rising: a short target only intersects the low part and a real-height obstacle masks it',()=>{
 const h=localHero(),l=ordinarySteel(h,6),later=ordinarySteel(h,11);
 const mid=steelPoint(l,1.30),target=pawn({x:mid.x,z:mid.z},14,0);
 const low=standardBodyCut(h,l,target,ORDINARY_CUT.radius,.42);
 assert.ok(low&&low.y<=.444&&low.span>.14);
 const high=steelPoint(later,.75),airPad=pawn({x:high.x,z:high.z},14,0);
 assert.equal(standardBodyCut(h,later,airPad,ORDINARY_CUT.radius,.42),null);
 assert.ok(standardBodyCut(h,later,airPad,ORDINARY_CUT.radius,2.88));
 const where=steelPoint(l,.65),cover={x:where.x,z:where.z,r:.25,h:1.15,id:'real-height'};
 const edge=bladeBlock(l,[cover],.024);
 assert.ok(edge&&edge.hit.span<low.span);
 assert.equal(standardBodyCut(h,l,target,edge.hit.span,.42),null);
 assert.equal(bladeBlock(l,[{...cover,h:.10}],.024),null);
 const g=new CampaignGame('low');
 try{
  const got=ordinaryContacts(g.state,h,6,[target],[cover],new Set());
  assert.ok(got.some(x=>x.type==='cover'));
  assert.ok(!got.some(x=>x.type==='body'));
 }finally{g.dispose();}
});

test('rising: normal entry and held J produce a real low practice triangle hit without bypassing the shared blade',()=>{
 const g=new CampaignGame('low');g.start();
 try{
  goSite(g,'skirmish');button(g,'interact');
  const s=g.state,initial=g.journey.crystals;
  assert.equal(g.journey.region,'arena');
  const log=[],seen=new Set();
  for(let k=0;k<420&&!s.defeated;k++){
   const b=[s.boss!,...s.adds!].filter(b=>b.hp>0).sort((a,b)=>Math.hypot(s.hero.x-a.x,s.hero.z-a.z)-Math.hypot(s.hero.x-b.x,s.hero.z-b.z))[0];
   if(!b)break;
   const yaw=Math.round(Math.atan2(b.x-s.hero.x,b.z-s.hero.z)/(Math.PI/4))*Math.PI/4;
   g.step(input({x:Math.round(Math.sin(yaw)),z:Math.round(Math.cos(yaw)),run:true,heldAttack:true}));
   for(const e of s.events)if(!seen.has(e.id)){seen.add(e.id);log.push(e);}
  }
  const rise=log.filter(e=>e.normalCut==='rising'&&e.fieldCutDamage);
  assert.ok(rise.length);
  for(const e of rise){
   assert.ok(e.bladeHilt&&e.bladeContactAge!==undefined&&e.bladeContactAge>=6&&e.bladeContactAge<=11);
   assert.ok(e.y<1&&e.fieldCutDamage&&e.health&&e.health.before-e.health.after===e.fieldCutDamage);
  }
  assert.ok(s.defeated);
  assert.equal(g.journey.crystals-initial,3);
 }finally{g.dispose();}
});


// A kinematic stress matrix, not an extra claimed real playthrough. Each
// mirrored/rotated paper hand must retain and draw the same geometric ray.
test('rising: actual cloth-and-steel rig follows both directions and low-field aiming',()=>{
 const g=new CampaignGame('low');g.start();
 try{
  for(const variant of [0,1])for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const cutPitch of [undefined,-30,-15,18]){
   const h:Pawn={...g.state.hero,x:0,y:0,z:0,yaw,attackYaw:yaw,phase:'attack',phaseDuration:24,phaseT:0,progress:0,
    variant,cutPitch,grounded:true,normalCut:'rising'};
   const rig=makeCourier(),pose=new CourierPose(rig),v=rig.world.position.clone();
   try{
    for(let age=0;age<=11;age++){
     h.phaseT=age;h.progress=age/24;
     pose.update({...g.state,hero:h,tick:120+age,elapsed:2+age/60});
     if(age<6)continue;
     const s=cutPitch===undefined?ordinarySteel(h,age):fieldBlade(h,age),q=tip(s);
     const m=rig.named['moss.hero.knife.hilt'].getWorldPosition(v),a=Math.hypot(m.x-s.x,m.y-s.y,m.z-s.z);
     const n=rig.named['moss.hero.knife.tip'].getWorldPosition(v),b=Math.hypot(n.x-q.x,n.y-q.y,n.z-q.z);
     assert.ok(a<.002&&b<.003,[variant,yaw,cutPitch,age,a,b].join(','));
    }
   }finally{rig.dispose();}
  }
 }finally{g.dispose();}
});
