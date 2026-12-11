import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {pawn,type Cmd} from '../src/game/simulation.ts';
import {RULE,type Pawn,type Feedback} from '../src/game/contract.ts';
import {fieldBlade} from '../src/game/moss-field-cut.ts';
import {ORDINARY_CUT,ordinarySteel,steelPoint,bladeBlock} from '../src/game/ordinary-geometry.ts';
import {standardBodyCut} from '../src/game/cut-contact.ts';
import {button,goSite,input} from './route-tools.ts';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierPose} from '../src/actors/pose.ts';
await readyPhysics();
const point=(r:ReturnType<typeof ordinarySteel>)=>steelPoint(r,ORDINARY_CUT.radius);
const close=(a:number,b:number,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,[a,b].join(','));
const hero=()=>Object.assign(pawn({x:0,z:0},72,0),{normalCut:'cleave' as const,attackYaw:0});
const radius=(v:{x:number,z:number})=>Math.hypot(v.x,v.z);
const wind=JSON.parse(readFileSync(new URL('fixtures/ordinary-combo-replays.json',import.meta.url),'utf8')).wind;
type Got=Feedback&{rel:number};

test('Cleave retains the finite blade length, original hit window, and per-ray horizontal edge while truly descending',()=>{
 assert.deepEqual([RULE.activeStart,RULE.activeEnd,ORDINARY_CUT.radius],[6,11,1.559448]);
 for(const variant of [0,1])for(const cutPitch of [undefined,-30,-26,-12,0,12,18]){
  const h={...hero(),variant,cutPitch},flat={...h,normalCut:undefined};
  let prevY=Infinity,peak=0,oldPeak=0;
  for(let n=0;n<=500;n++){
   const age=6+n/100,ray=cutPitch===undefined?ordinarySteel(h,age):fieldBlade(h,age),
    old=cutPitch===undefined?ordinarySteel(flat,age):fieldBlade(flat,age);
   const a=point(ray),b=point(old);
   close(Math.hypot(ray.dx,ray.dy,ray.dz),1);
   close(Math.atan2(ray.dx,ray.dz),Math.atan2(old.dx,old.dz));
   assert.ok(radius(a)<=radius(b)+1e-9,[variant,cutPitch,age,a,b].join(','));
   const q=a.x-b.x,z=a.z-b.z,yaw=Math.atan2(old.dx,old.dz);
   close(q*Math.cos(yaw)-z*Math.sin(yaw),0);
   assert.ok(q*Math.sin(yaw)+z*Math.cos(yaw)<=1e-9);
   assert.ok(a.y>=.059&&a.y<prevY,[variant,cutPitch,age,a.y,prevY].join(','));
   prevY=a.y;peak=Math.max(peak,radius(a));oldPeak=Math.max(oldPeak,radius(b));
  }
  if(cutPitch===undefined)close(peak,oldPeak);
 }
});

test('Cleave contacts a low target late, not with the raised blade, and obeys the real cover height',()=>{
 const h=hero(),high=ordinarySteel(h,6),low=ordinarySteel(h,11);
 const ahead=steelPoint(low,1.25),short=pawn({x:ahead.x,z:ahead.z},14,0);
 // Each height check uses the same real XZ on that particular ray.
 const first=steelPoint(high,1.10),under=pawn({x:first.x,z:first.z},14,0);
 assert.equal(standardBodyCut(h,high,under,ORDINARY_CUT.radius,.42),null);
 assert.ok(standardBodyCut(h,high,under,ORDINARY_CUT.radius,2.88));
 const late=standardBodyCut(h,low,short,ORDINARY_CUT.radius,.42);
 assert.ok(late&&late.y<=.444&&late.y>=-.024);
 const p=steelPoint(low,.62),cover={x:p.x,z:p.z,id:'physical-face',r:.21,h:1.12};
 const bound=bladeBlock(low,[cover],.024);
 assert.ok(bound&&bound.hit.span<late.span);
 assert.equal(standardBodyCut(h,low,short,bound.hit.span,.42),null);
 assert.equal(bladeBlock(low,[{...cover,h:.04}],.024),null);
});

test('Cleave rig pins stay on the finite solver line for both sweep directions, both arena and field',()=>{
 const g=new CampaignGame('low');g.start();
 try{
  for(const variant of [0,1])for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const cutPitch of [undefined,-30,-15,18]){
   const h:Pawn={...g.state.hero,x:0,y:0,z:0,yaw,attackYaw:yaw,phase:'attack',phaseDuration:24,phaseT:0,progress:0,
    variant,cutPitch,grounded:true,normalCut:'cleave'};
   const rig=makeCourier(),pose=new CourierPose(rig),v=rig.world.position.clone();
   try{
    for(let age=0;age<=11;age++){
     h.phaseT=age;h.progress=age/24;
     pose.update({...g.state,hero:h,tick:120+age,elapsed:2+age/60});
     if(age<6)continue;
     const s=cutPitch===undefined?ordinarySteel(h,age):fieldBlade(h,age),q=point(s);
     const m=rig.named['moss.hero.knife.hilt'].getWorldPosition(v),a=Math.hypot(m.x-s.x,m.y-s.y,m.z-s.z);
     const n=rig.named['moss.hero.knife.tip'].getWorldPosition(v),b=Math.hypot(n.x-q.x,n.y-q.y,n.z-q.z);
     assert.ok(a<.002&&b<.003,[variant,yaw,cutPitch,age,a,b].join(','));
    }
   }finally{rig.dispose();}
  }
 }finally{g.dispose();}
});

function nearRoute(kind:'positive'|'cancel'|'outer'){
 const g=new CampaignGame('low');
 try{
  assert.ok(g.load(wind.book));g.start();assert.equal(g.state.context?.id,wind.gate);
  button(g,'interact');assert.equal(g.journey.region,'arena');
  const s=g.state,origin=s.tick,got:Got[]=[],seen=new Set<number>(),rows=[];
  let idx=0,q=wind.inputChanges[0],oldJ=false,oldK=false;
  for(let t=1;t<=(kind==='outer'?294:203);t++){
   if(wind.inputChanges[idx+1]?.[0]===t)q=wind.inputChanges[++idx];
   let [,x,z,j,k]=q;
   if(kind==='cancel'&&t>=167){x=z=j=0;k=t===167?1:0;}
   // Back away through the arena after two hits. Deliberately face the foe
   // again on the next J pulse, but stand physically outside melee reach.
   if(kind==='outer'&&t>=167){x=t<259?-1:t===259?1:0;z=k=0;j=t===259?1:0;}
   const a=Math.max(1,Math.hypot(x,z)),edges=new Set<Cmd>();if(j&&!oldJ)edges.add('attack');if(k&&!oldK)edges.add('dodge');
   oldJ=!!j;oldK=!!k;g.step(input({x:x/a,z:z/a,heldAttack:oldJ,heldDodge:oldK,edges}));
   for(const e of s.events)if(e.tick>origin&&!seen.has(e.id)){seen.add(e.id);got.push({...e,rel:e.tick-origin});}
   rows.push({t,phase:s.hero.phase,style:s.hero.normalCut,age:s.hero.phaseT,distance:s.boss?Math.hypot(s.boss.x-s.hero.x,s.boss.z-s.hero.z):0,
    facing:s.boss?Math.cos(Math.atan2(s.boss.x-s.hero.x,s.boss.z-s.hero.z)-s.hero.attackYaw):0,stamina:s.hero.stamina});
  }
  return{got,rows,beat:g.journey.windBeat,ember:g.journey.ember};
 }finally{g.dispose();}
}
const hits=(e:Got[])=>e.filter(x=>x.source==='hero'&&(x.kind==='hit'||x.kind==='interrupt')&&x.bladeActionId!==undefined);
// An earned mark only reports stock; it is not the triggered third-hit skill.
const skill=(e:Got[])=>e.filter(x=>x.source==='hero'&&(x.kind.startsWith('wind-')||x.kind==='ember-start'||x.kind==='ember-contact'));
const marks=(e:Got[])=>e.filter(x=>x.source==='hero'&&x.kind==='ember-mark').map(x=>[x.rel,x.emberMark?.count,x.originCutActionId]);
const earned=(e:Got[])=>hits(e).flatMap((d,i)=>[[d.rel,i+1,d.bladeActionId]]);
test('Real third near contact stays 29 HP, and its third ordinary swing and hit release Wind and Ember respectively',()=>{
 const row=nearRoute('positive'),dmg=hits(row.got),own=skill(row.got);
 assert.deepEqual(dmg.map(e=>[e.rel,e.normalCut,e.health?.before,e.health?.after]),[[135,'flat',170,160],[159,'rising',160,131],[183,'cleave',131,102]]);
 const third=dmg[2];
 assert.ok(third.bladeContactAge!==undefined&&third.bladeContactAge>=6&&third.bladeContactAge<=11);
 assert.equal(own.find(e=>e.kind==='wind-start')?.originCutActionId,third.bladeActionId);
 assert.equal(own.find(e=>e.kind==='wind-release')?.originCutActionId,third.bladeActionId);
 assert.deepEqual(own.filter(e=>e.kind==='wind-release').map(e=>e.rel),[184]);
 assert.deepEqual(own.filter(e=>e.kind==='ember-start').map(e=>e.rel),[183]);
 assert.deepEqual(marks(row.got),earned(row.got));
});
test('K recovery cancel does not create a swing; an actual out-of-range third casts only Wind',()=>{
 const cancel=nearRoute('cancel');
 assert.deepEqual(cancel.got.filter(e=>e.kind==='dodge'&&e.source==='hero').map(e=>e.rel),[167]);
 assert.equal(hits(cancel.got).length,2);assert.equal(skill(cancel.got).length,0);
 assert.deepEqual(marks(cancel.got),earned(cancel.got));assert.deepEqual([cancel.beat,cancel.ember],[2,2]);
 assert.ok(!cancel.rows.slice(166).some(r=>r.style==='cleave'));
 const out=nearRoute('outer'),miss=out.got.find(e=>e.kind==='whiff'&&e.normalCut==='cleave');
 assert.ok(miss,[out.got,out.rows.filter(x=>x.style==='cleave')]);
 const air=out.rows.filter(r=>r.style==='cleave'&&r.age>=6&&r.age<=11);
 assert.equal(air.length,6);assert.ok(air.every(r=>r.distance>2.65&&r.facing>.5),air);
 assert.equal(hits(out.got).length,2);
 const cast=skill(out.got);assert.deepEqual(cast.map(e=>e.kind),['wind-start','wind-release']);
 assert.equal(cast[0].rel,miss.rel);assert.equal(cast[1].rel,miss.rel+1);
 assert.equal(cast[1].originCutActionId,miss.bladeActionId);
 assert.deepEqual(marks(out.got),earned(out.got));
 assert.deepEqual([out.beat,out.ember],[0,2]);
});

test('Without learned abilities the fresh native practice can land a real ordinary third, but cannot release wind or ember',()=>{
 const g=new CampaignGame('low');g.start();
 try{
  assert.equal(g.journey.skills.length,0);
  goSite(g,'skirmish');button(g,'interact');assert.equal(g.journey.region,'arena');
  const log:Got[]=[],s=g.state,seen=new Set<number>(),init=s.tick;
  for(let i=0;i<420&&!s.defeated;i++){
   const h=s.hero,b=[s.boss!,...s.adds!].filter(b=>b.hp>0).sort((a,b)=>Math.hypot(a.x-h.x,a.z-h.z)-Math.hypot(b.x-h.x,b.z-h.z))[0];
   if(!b)break;
   const q=Math.round(Math.atan2(b.x-h.x,b.z-h.z)/(Math.PI/4))*Math.PI/4;
   g.step(input({x:Math.round(Math.sin(q)),z:Math.round(Math.cos(q)),heldAttack:true,run:true}));
   for(const e of s.events)if(!seen.has(e.id)){seen.add(e.id);log.push({...e,rel:e.tick-init});}
  }
  assert.ok(hits(log).some(e=>e.normalCut==='cleave'&&e.fieldCutDamage),log.filter(e=>['hit','swing','interrupt','whiff'].includes(e.kind)));
  assert.equal(skill(log).length,0);assert.deepEqual(marks(log),[]);assert.ok(s.defeated);
 }finally{g.dispose();}
});
