import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {Triangle,Vector3,type SkinnedMesh} from 'three';
import {WORLD} from '../src/game/contract.ts';
import {BELL_SONIC} from '../src/game/bell.ts';
import {readyPhysics} from '../src/game/physics.ts';import {CampaignGame} from '../src/game/campaign.ts';
import type {GameState,Pawn,V2} from '../src/game/contract.ts';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';
import {originalBodySource} from '../src/actors/creatures.ts';
import {isShellBellStory,storySurface} from '../src/game/story-surfaces.ts';
import {button,input} from './route-tools.ts';import {fixture,mount,replay} from './armor-019-play.ts';
await readyPhysics();
type Hit={phase:string;bell?:string;age?:number;delta:number;clapper?:{x:number,y:number,z:number}};
class Audit extends CampaignGame{
 checks=new Map<number,Hit>();
 protected dealt(d:number,b:Pawn,p:V2){const n=super.dealt(d,b,p),bell=this.state.bell;
  this.checks.set(this.state.tick,{phase:b.phase,bell:bell?.phase,age:bell?.age,clapper:bell?{...bell.clapper}:undefined,delta:n});return n;}
}
const book=(n:string)=>JSON.parse(readFileSync(new URL('./fixtures/'+n+'.json',import.meta.url),'utf8'));
const raw=[book('earned-one-seal-crab-king-gate'),book('earned-two-seal-great-bell-gate')];
const tongueKeys:number[][]=book('earned-bell-clapper-keys');
const P=new Vector3(),A=new Vector3(),B=new Vector3(),C=new Vector3(),V=new Vector3(),tr=new Triangle();
// Exhaustive walk of live original triangles. Compute the named piece from the original bind weights;
// do not ask the collision index which piece it hit.
function witness(s:GameState,b:Pawn,p:Vector3){
 const m=displayFieldCast(s,b).world.getObjectByName('moss.cast.'+b.id+'.folded-and-bound') as SkinnedMesh;
 const src=originalBodySource(m)!;assert.equal(src.f.length,b.id==='crab-king'?2904:6064);let lo=Infinity,which=-1;
 const read=(i:number,v:Vector3)=>m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);
 for(let i=0;i<src.f.length;i++){read(3*i,A);read(3*i+1,B);read(3*i+2,C);
  const q=tr.set(A,B,C).closestPointToPoint(p,V).distanceTo(p);if(q<lo){lo=q;which=i;}}
 const votes=new Map<string,number>();for(const idx of src.f[which].slice(0,3)){const v=src.v[idx];for(let i=3;i<v.length;i+=2){const name=src.b[v[i]][0];votes.set(name,(votes.get(name)??0)+(v.length===4?1:v[i+1]/255));}}
 return {gap:lo,part:[...votes].sort((a,b)=>b[1]-a[1])[0][0]};}
const cases=[
 [0,88,99,'whiff',120,'','',''],[0,91,99,'block',120,'windup','','face'],[0,100,107,'block',120,'windup','','body'],
 [0,103,113,'hit',111,'active','','leg.L.0'],[0,120,132,'hit',111,'active','','face'],[0,130,136,'hit',94,'recover','','face'],
 [1,92,103,'whiff',147,'','',''],[1,105,112,'block',147,'active','wave','shell.hinge'],[1,140,146,'hit',120,'recover','open','shell.hinge']
] as const;
for(const [i,J,when,kind,hp,phase,bell,part]of cases)test((i?'two-seal bell':'one-seal crab')+', real first gate: J'+J+' '+kind,()=>{
 const g=new Audit('low');try{assert.ok(g.load(raw[i]));g.start();assert.equal(g.state.context?.id,'boss');assert.equal(g.journey.keys.length,i+1);button(g,'interact');const s=g.state,b=s.boss!,steps:number[]=[];
  assert.ok(isShellBellStory(s)&&storySurface(s,b));assert.ok(!storySurface(s,{...b}));assert.equal(g.journey.equipment.weapon,i+2);
  for(let n=1;n<=J+25;n++){const j=n===J;g.step(input({x:n<=J?1:0,heldAttack:j,edges:j?new Set(['attack']):new Set()}));
   for(const e of s.events.filter(e=>e.tick===s.tick&&e.bladeActionId!==undefined&&['block','hit','interrupt','whiff'].includes(e.kind))){
    steps.push(n);assert.equal(n,when);assert.equal(e.kind,kind);if(kind==='whiff')continue;
    const q=g.checks.get(s.tick)!;assert.equal(q.phase,phase);assert.equal(q.bell??'',bell);assert.equal(q.delta,kind==='block'?0:(i?147:120)-hp);
    const w=witness(s,b,P.set(e.x,e.y,e.z));assert.ok(w.gap<.000002,w.gap.toString());assert.equal(w.part,part);
    if(kind==='block'){assert.equal(e.health,undefined);assert.equal(e.sourceId,b.id);if(J===100)assert.equal(b.phase,'active');}
    else {assert.equal(e.targetId,b.id);assert.deepEqual(e.health,{before:i?147:120,after:hp,owner:b.id});assert.equal(e.cutOpening,phase==='recover'?'recover':undefined);}
   }}
  assert.equal(b.hp,hp);assert.deepEqual(steps,[when]);
 }finally{g.dispose();}});
for(const variant of ['real tongue','turn towards guarded foot','turn away','no second J']as const)test('two-seal A027: '+variant,()=>{
 const g=new Audit('low');try{
  assert.ok(g.load(raw[1]));g.start();button(g,'interact');const s=g.state,b=s.boss!,events:any[]=[];
  for(let n=1;n<=442;n++){let [,x,z,j,k,tea,run]=tongueKeys.findLast(row=>row[0]<=n)!;
   // With no unseen annulus stun, briefly release W before resuming the dodge approach.
   if(n>=284&&n<298){x=0;z=0;}
   // Two real diagonals align with the live near side of the clapper.
   if(n>=406&&n<408){x=1;z=-1;}
   if(n===424&&variant==='no second J')j=0;if(n===424&&variant==='turn towards guarded foot')z=1;if(n===424&&variant==='turn away'){x=0;z=1;}
   const l=Math.max(1,Math.hypot(x,z));g.step(input({x:x/l,z:z/l,heldAttack:!!j,heldDodge:!!k,run:!!run,edges:new Set([...(j?['attack' as const]:[]),...(k?['dodge' as const]:[]),...(tea?['tea' as const]:[])])}));
   for(const e of s.events.filter(e=>e.tick===s.tick&&e.bladeActionId!==undefined&&e.bladeContactAge!==undefined&&(e.kind==='hit'||e.kind==='block'))){
    const q=g.checks.get(s.tick)!,w=witness(s,b,P.set(e.x,e.y,e.z));assert.ok(w.gap<.000002);events.push([n,e.kind,w.part,q.bell,q.age,q.delta,e.health?.after??null]);
    if(n===432){assert.equal(e.normalCut,'rising');assert.equal(q.bell,'wave');assert.equal(q.age,5);assert.equal(s.bell?.phase,'wave');assert.equal(s.bell?.age,6);assert.ok(q.clapper&&Math.hypot(e.x-q.clapper.x,e.z-q.clapper.z)<.13);}
   }}
  assert.deepEqual(events[0].slice(0,4),[146,'hit','shell.hinge','open']);assert.equal(events[0][5],27);
  if(variant==='real tongue'){assert.deepEqual(events.slice(1),[[432,'hit','core.weak','wave',5,10,110]]);assert.equal(b.hp,110);}
  else if(variant==='turn towards guarded foot'){assert.equal(events.length,2);assert.deepEqual(events[1].slice(0,4),[430,'block','foot.L.0','wave']);assert.equal(b.hp,120);}
  else {assert.equal(events.length,1);assert.equal(b.hp,120);}
 }finally{g.dispose();}});
test('two-seal A027: old arc-only strike crosses no visible lane and leaves the hero free',()=>{
 const g=new CampaignGame('low');try{
  assert.ok(g.load(raw[1]));g.start();assert.equal(g.state.context?.id,'boss');assert.equal(g.journey.keys.length,2);button(g,'interact');
  const s=g.state;
  let previous: NonNullable<NonNullable<GameState['bell']>['sonic']>|undefined;
  for(let n=1;n<=284;n++){
   const [,x,z,j,k,tea,run]=tongueKeys.findLast(row=>row[0]<=n)!;
   const l=Math.max(1,Math.hypot(x,z));g.step(input({x:x/l,z:z/l,heldAttack:!!j,heldDodge:!!k,run:!!run,edges:new Set([...(j?['attack' as const]:[]),...(k?['dodge' as const]:[]),...(tea?['tea' as const]:[])])}));
   if(n===283){assert.equal(s.hero.hp,40);previous=s.bell?.sonic?.map(v=>({...v}));}
  }
  assert.equal(s.hero.hp,40,'no HP loss at the old invisible annular touch');
  assert.equal(s.hero.phase,'walk');
  assert.equal(s.bell?.phase,'wave');assert.equal(s.bell?.age,16);
  assert.ok(previous?.length===4 && s.bell.sonic?.length===4);
  // Independent point-to-rendered-carrier-segment distance, not the gameplay contact method.
  for(let i=0;i<4;i++){
   const a=previous[i],b=s.bell.sonic[i],dx=b.x-a.x,dz=b.z-a.z;
   const t=Math.max(0,Math.min(1,((s.hero.x-a.x)*dx+(s.hero.z-a.z)*dz)/(dx*dx+dz*dz)));
   assert.ok(a.alive&&b.alive&&Math.hypot(s.hero.x-(a.x+t*dx),s.hero.z-(a.z+t*dz))>WORLD.metrics.heroRadius+BELL_SONIC.radius+2);
  }
  assert.ok(!s.events.some(e=>e.tick===s.tick&&e.kind==='hurt'&&e.target==='hero'));
 }finally{g.dispose();}
});
test('legacy armour J95 diagonal has no skin contact; the old capsule block cannot spend a shield',()=>{
 const r=fixture('guard-019-moon.json')['moon-first-ordinary-block'],g=mount(r,'boss');try{button(g,'interact');const a=replay(g,[[0,94],[1,1,'J'],[8,32]]);
 assert.ok(a.events.some(e=>e.kind==='whiff'));assert.ok(!a.events.some(e=>e.bladeContactAge!==undefined));assert.equal(g.state.boss!.hp,120);assert.equal(g.bossShellLayers,2);
 }finally{g.dispose();}});
test('the no-prize rematch never borrows the first-gate surface',()=>{
 const r=fixture('guard-019-moon.json')['moon-two-plates'],g=mount(r,'boss');try{button(g,'interact');assert.ok(g.state.moonRematch);assert.ok(!isShellBellStory(g.state));assert.ok(!storySurface(g.state,g.state.boss));}finally{g.dispose();}});
