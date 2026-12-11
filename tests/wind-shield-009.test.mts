// The original four-seal diary: only ordinary game input, with real positions, facing, inventory and HP.
import test from 'node:test';import assert from 'node:assert/strict';
import {Vector3,Matrix4,Triangle,Ray,type SkinnedMesh} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';import {readyPhysics} from '../src/game/physics.ts';
import type {Cmd} from '../src/game/simulation.ts';import type {Feedback,GameState,Pawn} from '../src/game/contract.ts';
import {foeArmorRaised} from '../src/game/foe-armor.ts';import {drawWindShieldSparks,windShieldRebound,windShieldReceipt} from '../src/game/wind-shield.ts';
import {ordinarySteel} from '../src/game/ordinary-geometry.ts';import {workingSteelFaces,workingSteelMatrix} from '../src/game/chime-sweep.ts';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';import {makeCourier} from '../src/actors/courier.ts';import {CourierPose} from '../src/actors/pose.ts';
import {input,button} from './route-tools.ts';import {fixture,type Leg} from './armor-019-play.ts';
await readyPhysics();const base=fixture('guard-019-field.json')['wind-practice-owned-plate-hit'];
const first:Leg[]=[[0,84],[2,32],[8,23],[6,1,'J']],front:Leg[]=[...first,[0,38],[0,1,'J'],[8,23]];
const dirs=[[1,0],[1,-1],[1,1],[0,-1],[0,1],[-1,0],[-1,-1],[-1,1],[0,0]];
function move(g:CampaignGame,d:number,held='',prior='',run=false){const [x,z]=dirs[d],mag=Math.max(1,Math.hypot(x,z)),edges=new Set<Cmd>();
 if(held.includes('J')&&!prior.includes('J'))edges.add('attack');if(held.includes('K')&&!prior.includes('K'))edges.add('dodge');
 g.step(input({x:x/mag,z:z/mag,run,heldAttack:held.includes('J'),heldDodge:held.includes('K'),edges}));
}
const A=new Vector3(),D=new Vector3(),P=new Vector3(),R=new Ray(),rod=new Triangle(),S=new Triangle();
function edge(a:Vector3,b:Vector3,t:Triangle){D.subVectors(b,a);const len=D.length();if(len<1e-8)return false;
 R.set(a,D.multiplyScalar(1/len));return !!R.intersectTriangle(t.a,t.b,t.c,false,P)&&P.distanceTo(a)<=len+1e-7;}
function cuts(a:Triangle,b:Triangle){return edge(a.a,a.b,b)||edge(a.b,a.c,b)||edge(a.c,a.a,b)||edge(b.a,b.b,a)||edge(b.b,b.c,a)||edge(b.c,b.a,a);}
function geometry(s:GameState,b:Pawn,e:Feedback){
 const m=displayFieldCast(s,b).world.getObjectByName('moss.cast.wind-guard.folded-and-bound') as SkinnedMesh;
 const geo=m.geometry,idx=geo.index,ix=(k:number)=>idx?idx.getX(k):k,n=idx?.count??geo.attributes.position.count;
 const skin=geo.attributes.skinIndex,weight=geo.attributes.skinWeight,shield=m.skeleton.bones.findIndex(x=>x.name.endsWith('.shield'));
 const ray=ordinarySteel(s.hero,e.bladeContactAge!);assert.ok(e.bladeHilt);Object.assign(ray,e.bladeHilt);const M=workingSteelMatrix(ray,s.hero,e.bladeContactAge!,new Matrix4()),pt=new Vector3(e.x,e.y,e.z);
 const faces=workingSteelFaces(s.journey!.equipment.weapon===3).map(f=>new Triangle(...f.map(p=>p.clone().applyMatrix4(M)) as [Vector3,Vector3,Vector3]));
 let shieldCount=0,shieldMax=-Infinity,pairs=0,dist=Infinity,body=Infinity,bodyBone='',exposed=-1,onShield=Infinity,steel=Infinity;
 for(const t of faces)steel=Math.min(steel,t.closestPointToPoint(pt,A).distanceTo(pt));
 for(let k=0;k<n;k+=3){const ids=[ix(k),ix(k+1),ix(k+2)];
  m.getVertexPosition(ids[0],S.a).applyMatrix4(m.matrixWorld);m.getVertexPosition(ids[1],S.b).applyMatrix4(m.matrixWorld);m.getVertexPosition(ids[2],S.c).applyMatrix4(m.matrixWorld);
  const offset=S.closestPointToPoint(pt,A).distanceTo(pt);
  if(offset<body){body=offset;exposed=k/3;bodyBone=m.skeleton.bones[skin.getX(ids[0])]?.name.split('.').pop()??'';}
  if(!ids.every(i=>skin.getX(i)===shield&&weight.getX(i)>.99999))continue;
  shieldCount++;shieldMax=Math.max(shieldMax,S.a.y,S.b.y,S.c.y);dist=Math.min(dist,offset);
  if(k/3===e.windShieldFace)onShield=offset;for(const t of faces)if(cuts(t,S))pairs++;
 }
 return {shieldCount,shieldMax,pairs,dist,body,bodyBone,exposed,onShield,steel,height:e.y};
}
function play(legs:Leg[],watch=false){
 const g=new CampaignGame('low');let rig:ReturnType<typeof makeCourier>|undefined;
 try{
  assert.ok(g.load(base.book));g.start();assert.equal(g.journey.equipment.weapon,0);assert.ok(g.journey.skills.includes('break'));
  for(const [d,n,run] of [[7,40,1],[8,12,0],[1,40,1],[8,18,0]])for(let i=0;i<n;i++){move(g,d,'','',!!run);assert.equal(g.journey.encounter,null);}
  assert.equal(g.state.context?.id,'skirmish');button(g,'interact');
  const s=g.state,t=s.tick,events:Feedback[]=[],obs:Array<ReturnType<typeof geometry>>=[],motions=[];const b=s.adds![0];assert.equal(b.id,'wind-guard');
  const pose=watch?new CourierPose(rig=makeCourier()):undefined;
  let prev='';for(const [d,n,held=''] of legs)for(let i=0;i<n;i++){
   const dx=s.hero.x-b.x,dz=s.hero.z-b.z,deg=Math.acos(Math.max(-1,Math.min(1,(dx*Math.sin(b.attackYaw)+dz*Math.cos(b.attackYaw))/Math.hypot(dx,dz))))*180/Math.PI;
   const up=foeArmorRaised(b),before=b.phaseT,dur=b.phaseDuration;move(g,d,held,prev);prev=held;
   if(pose)pose.update(s);const now=s.events.filter(v=>v.tick===s.tick);events.push(...now);
   for(const e of now)if(watch&&e.bladeContactAge!==undefined&&(e.windShieldFace!==undefined||e.health?.owner==='wind-guard'))obs.push(geometry(s,b,e));
   const effect=windShieldRebound(s,s.hero),tip=rig?.named['moss.hero.knife.tip'].getWorldPosition(new Vector3());
   motions.push({r:s.tick-t,deg,up,before,dur,hp:b.hp,armor:b.foeArmor?.layers,phase:s.hero.phase,age:effect?.age,tip,
    kite:s.boss?.hp,kiteX:s.boss?.x,kiteY:s.boss?.y,kiteZ:s.boss?.z,hero:s.hero.hp});
  }
  return {events,obs,motions,t,guard:b.hp,armor:b.foeArmor?.layers,kite:s.boss?.hp};
 }finally{rig?.dispose();g.dispose();}
}
function paint(e:Feedback,age:number){const lines:{color:string,weight:number,length:number}[]=[];
 const handled=drawWindShieldSparks(e,age,(x,y,xx,yy,w,c)=>lines.push({color:c,weight:w,length:Math.hypot(xx-x,yy-y)}));return {lines,handled};}
test('signed front r185: finite paddle meets the actual raised shield, no HP/plate/skill credit, gold and wrist rebound only on its receipt',t=>{
 const r=play(front,true),blocked=r.events.filter(windShieldReceipt);assert.equal(blocked.length,1);const e=blocked[0],m=r.motions[184];
 assert.deepEqual([e.tick-r.t,e.bladeContactAge,e.normalCut,e.windShieldFace,m.before,m.dur,m.up],[185,6,'rising',905,35,51,true]);
 assert.ok(Math.abs(m.deg-19.636)<.01);assert.deepEqual([r.guard,r.armor,r.kite],[37,1,17]);
 assert.deepEqual([e.health,e.fieldCutDamage,e.armorBreak],[undefined,undefined,undefined]);
 assert.ok(!r.events.some(v=>v.health?.owner==='wind-guard'||v.bladeActionId===e.bladeActionId&&(v.kind==='whiff'||v.health)||v.originCutActionId===e.bladeActionId));
 assert.equal(r.obs.length,1);const q=r.obs[0];assert.equal(q.shieldCount,100);assert.ok(q.pairs>0&&Math.max(q.steel,q.onShield)<1e-6,JSON.stringify(q));
 for(const age of [0,4,8]){const ink=paint(e,age);assert.ok(ink.handled);assert.equal(ink.lines.filter(l=>l.color==='#ffc24a'&&l.length>.07).length,4);}
 assert.equal(paint(e,9).lines.length,0);const he=r.motions.slice(184,189);assert.ok(he.every((v,i)=>i===0||v.age!<he[i-1].age!));
 const impact=he[0].tip!,last=he[4].tip!,prev=r.motions[183].tip!;assert.ok(last.distanceTo(impact)>.10);
 const reversal=impact.clone().sub(prev).dot(last.clone().sub(impact));assert.ok(reversal<0,'real blade tip reverses: '+reversal);
 assert.ok(r.events.some(v=>v.health?.owner==='paper-kite'&&v.health.before===40&&v.health.after===17));
 const flight=[r.motions[93],r.motions[101],r.motions[111]];assert.ok(flight[1].kiteY!>1.70&&flight[2].kiteY!<.02&&flight[0].kiteX!-flight[2].kiteX!>2.4);
 t.diagnostic(JSON.stringify({relative:185,actualPlateFace:e.windShieldFace,physicalPairs:q.pairs,witnessDistM:[q.onShield,q.steel],tipReturnM:last.distanceTo(impact),reversal,goldRays:4}));
});
test('raised but exposed: forward head hit does not touch the submitted shield; the high flat whiff is not a block either',t=>{
 const head=play([...first,[0,34],[1,1,'J'],[8,14]],true),hit=head.events.find(e=>e.health?.owner==='wind-guard')!,q=head.obs[0],m=head.motions[hit.tick-head.t-1];
 assert.deepEqual([hit.tick-head.t,hit.health,head.armor],[184,{before:37,after:25,owner:'wind-guard'},1]);assert.ok(m.up&&m.deg<15);
 assert.equal(q.pairs,0);assert.ok(q.steel<1e-6&&q.body<1e-6&&q.dist>.02);assert.ok(!head.events.some(windShieldReceipt)&&!paint(hit,0).handled);
 const high=play([[0,84],[2,32],[8,60],[1,1,'J'],[8,25]]);
 assert.deepEqual([high.guard,high.armor],[37,1]);assert.ok(high.events.some(e=>e.kind==='whiff')&&!high.events.some(windShieldReceipt));
 t.diagnostic(JSON.stringify({validBody:q.bodyBone,bodyFace:q.exposed,frontDeg:m.deg,witnessHeight:q.height,shieldTop:q.shieldMax,distToShield:q.dist,physicalShieldPairs:q.pairs}));
});
test('raised rear regular hit retains its real white -12; break true heavy remains 37→6, 1→0, spent front hit 6→0',()=>{
 const rear=play([[0,84],[2,32],[8,38],[0,1,'K'],[0,38],[6,1,'J'],[8,18]]);
 const e=rear.events.find(q=>q.health?.owner==='wind-guard')!,m=rear.motions[e.tick-rear.t-1];
 assert.deepEqual([e.tick-rear.t,e.health,rear.armor],[202,{before:37,after:25,owner:'wind-guard'},1]);assert.ok(m.up&&Math.abs(m.deg-118.523)<.01);
 assert.ok(!rear.events.some(windShieldReceipt)&&!paint(e,0).handled);
 const heavy=play([...base.legs,[8,40],[0,23],[8,18],[0,1,'J'],[8,18]]),hp=heavy.events.filter(x=>x.health?.owner==='wind-guard');
 assert.deepEqual(hp.map(q=>[q.tick-heavy.t,q.health!.before,q.health!.after]),[[175,37,6],[274,6,0]]);
 const broken=heavy.events.filter(x=>x.armorBreak);assert.equal(broken.length,1);assert.equal(broken[0].armorBreak?.impactEventId,heavy.events.find(x=>x.kind==='heavy-impact')?.id);
 assert.equal(heavy.armor,0);assert.ok(!heavy.events.some(windShieldReceipt)&&!paint(broken[0],0).handled);
 const miss=play([[0,34],[8,23,'J'],[8,24]]);assert.deepEqual([miss.guard,miss.armor],[37,1]);assert.ok(!miss.events.some(x=>windShieldReceipt(x)||x.armorBreak));
});
