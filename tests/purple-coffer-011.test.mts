import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics,len} from '../src/game/physics.ts';
import {readReceipt} from '../src/game/pickup-receipt.ts';
import {chestFoley,islandVoice} from '../src/fx/island-foley.ts';
import {ARCHIPELAGO,groundHeight,signedLand,siteOf,walkable} from '../src/islands/world.ts';
import {purpleCofferFrame,purpleCofferPaper,PURPLE_COFFER_OPEN,PURPLE_COFFER_TICKS,PURPLE_COFFERS} from '../src/scene/purpleCofferPaper.ts';
import {button,goSite,input,route} from './route-tools.ts';
const earlier=JSON.parse(readFileSync(new URL('./fixtures/earned-purple-bridge-before-coffer.json',import.meta.url),'utf8'));
const island='purple-bell',ch=siteOf(island,'chest')!,inside={x:ch.x-.47,z:ch.z-.41},base=groundHeight(island,ch);
const BRIDGE='purple-wall-open',CHEST='chest:purple-bell',PS='puzzle:purple-bell';
await readyPhysics();
const open=(d=earlier)=>{const g=new CampaignGame('low');assert.ok(g.load(d));g.start();return g;};
const wait=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};
const E=(g:CampaignGame)=>button(g,'interact');
const coffer=(g:CampaignGame)=>{route(g,inside,.094);wait(g,7);assert.ok(len(g.state.hero,ch)<.83);assert.equal(g.journey.room,'暖白折纸假墙后密室');};
function notes(g:CampaignGame){
 for(let i=1;i<=3;i++){goSite(g,'puzzle',i);E(g);assert.equal(g.journey.puzzles[island],i);if(i<3)wait(g,4);}
}
const bridgeStillEnabled=(g:CampaignGame)=>{
 assert.ok(g.journey.flags.includes(BRIDGE));
 // Two fixed water-span witnesses shared by the original and reconnected bridge.
 // A dry approach vertex can move or be inserted without changing the latch gate.
 for(const p of [{x:37.08,z:-77.41},{x:34.20,z:-72.18}]){
  assert.ok(signedLand(ARCHIPELAGO[island],p)>1.4,'the witness is over water, not existing land');
  assert.equal(walkable(island,p,.32,[]),false,'closed water span rejects the original foot radius');
  assert.equal(walkable(island,p,.32,g.journey.flags),true,'the loaded bridge flag enables the same physical span');
 }
};
const art=()=>{const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true});const box=purpleCofferPaper(ch,mat);return {mat,box,dispose(){box.dispose();mat.dispose();}};};

test('the A6-native exported open bridge reaches the actual secret coffer; locked E and missing note never issue a reveal, payout or sound',()=>{
 const g=open(),s=g.state,j=g.journey,m=art();
 try{
  bridgeStillEnabled(g);assert.ok(!j.flags.includes(PS)&&!j.flags.includes(CHEST));assert.equal(j.keys.length,3);assert.equal(j.crystals,62);
  coffer(g);m.box.present(s);assert.equal(s.context?.id,'chest');assert.equal(s.context?.label,'查看纸匣');assert.equal(m.box.hinge.rotation.x,0);assert.ok(m.box.tie.visible);
  const before=s.events.length;E(g);m.box.present(s);assert.equal(s.events.length,before);assert.equal(readReceipt(s),null);assert.equal(j.crystals,62);
  assert.ok(!j.flags.includes(CHEST));assert.equal(purpleCofferFrame(s).angle,0);assert.ok(m.box.tie.visible);
  goSite(g,'puzzle',1);E(g);wait(g,4);goSite(g,'puzzle',3);E(g);wait(g,5);assert.equal(j.puzzles[island]??0,0); // real wrong 1 → 3
  coffer(g);E(g);assert.equal(j.crystals,62);assert.ok(!j.flags.includes(PS)&&!j.flags.includes(CHEST));
  assert.equal(readReceipt(s),null);assert.equal(s.events.some(e=>chestFoley(e,s)),false);assert.ok(purpleCofferFrame(s).cordVisible);
 }finally{g.dispose();m.dispose();}
});

test('three real bell interactions loosen only the cord. True E in the same physical room moves the rear hinge, pays +7 and selects the original separate audio once',()=>{
 const g=open(),j=g.journey,s=g.state,m=art();
 try{
  coffer(g);E(g);assert.equal(j.crystals,62);notes(g);bridgeStillEnabled(g);
  const rope=s.events.at(-1)!;assert.equal(rope.kind,'chest-rope');assert.equal(chestFoley(rope,s),'chest_rope');assert.equal(purpleCofferFrame(s).untying,0);
  wait(g,9);let p=purpleCofferFrame(s);assert.ok(p.cordVisible&&p.cordX>0&&p.angle===0);
  coffer(g);assert.equal(s.context?.label,'开启纸匣');assert.equal(j.crystals,62);assert.ok(purpleCofferFrame(s).loose&&!purpleCofferFrame(s).cordVisible);
  m.box.present(s);const hinge=m.box.hinge.position.clone();assert.equal(m.box.hinge.rotation.x,0);
  E(g);const paid=s.events.at(-1)!;m.box.present(s);
  assert.equal(chestFoley(paid,s),'chest_open');assert.equal(paid.tick,s.tick);assert.deepEqual([paid.x,paid.z],[ch.x,ch.z]);assert.equal(j.crystals,69);
  assert.deepEqual(readReceipt(s)?.lines,[{item:{kind:'crystal'},quantity:7}]);assert.equal(purpleCofferFrame(s).opening,0);const pos0=m.box.hinge.rotation.x;
  const angles:number[]=[];
  for(let age=1;age<=PURPLE_COFFER_TICKS+4;age++){
   wait(g,1);m.box.present(s);assert.ok(hinge.equals(m.box.hinge.position));assert.ok(!m.box.tie.visible);angles.push(m.box.hinge.rotation.x);
   if(age%6===0)assert.equal(purpleCofferFrame(s,true).angle<=m.box.hinge.rotation.x,true);
  }
  assert.equal(pos0,0);assert.ok(angles[4]<-.1&&angles[11]<-.59&&angles[11]>-1.1);
  assert.ok(angles.every((v,i)=>!i||v<=angles[i-1]+1e-10));assert.equal(angles.at(-1),PURPLE_COFFER_OPEN);
  E(g);assert.equal(j.crystals,69);assert.equal(s.events.filter(e=>chestFoley(e,s)==='chest_open').length,1);
  const saved=JSON.parse(JSON.stringify(g.diary())),cold=open(saved);
  try{
   bridgeStillEnabled(cold);m.box.present(cold.state);assert.equal(purpleCofferFrame(cold.state).opening,Infinity);assert.equal(m.box.hinge.rotation.x,PURPLE_COFFER_OPEN);
   assert.equal(cold.journey.room,'暖白折纸假墙后密室');assert.ok(len(cold.state.hero,g.state.hero)<.01);assert.ok(!m.box.tie.visible);
   E(cold);assert.equal(cold.journey.crystals,69);assert.equal(cold.journey.flags.filter(f=>f===CHEST).length,1);
   assert.ok(!cold.state.events.some(e=>chestFoley(e,cold.state)));assert.equal(readReceipt(cold.state),null);
  }finally{cold.dispose();}
 }finally{g.dispose();m.dispose();}
});

test('the lid underside and its fixed rear hinge expose a physical recessed interior rather than a static cap',()=>{
 const m=art(),a=m.box;
 try{
   assert.equal(a.root.name,PURPLE_COFFERS.root);assert.deepEqual(a.root.position.toArray(),[ch.x,base,ch.z]);
   assert.equal(a.hinge.name,PURPLE_COFFERS.lid);assert.equal(a.body.name,PURPLE_COFFERS.hull);assert.equal(a.lid.parent,a.hinge);
   const ray=new T.Raycaster(),V=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
   const rayHeight=(x:number,on:T.Mesh|T.Group)=>{a.root.updateMatrixWorld(true);const at=a.root.localToWorld(V(x,2,0));ray.set(at,V(0,-1,0));return ray.intersectObject(on,true)[0]?.point.y;};
   const body=rayHeight(0,a.body)!,rim=rayHeight(.378,a.body)!,closed=rayHeight(0,a.hinge)!;
   assert.ok(rim-body>.16&&rim-body<.205);assert.ok(closed-body>.24);
   const before=a.lid.localToWorld(V(0,.014,.52));a.hinge.rotation.x=PURPLE_COFFER_OPEN;
   const fixed=a.hinge.getWorldPosition(new T.Vector3());a.root.updateMatrixWorld(true);
   const after=a.lid.localToWorld(V(0,.014,.52));assert.ok(after.y-before.y>.48);assert.ok(a.hinge.getWorldPosition(new T.Vector3()).distanceTo(fixed)<1e-12);
   assert.equal(rayHeight(0,a.hinge),undefined,'open space above the actual coffer floor');
   const p=a.lid.geometry.attributes.position;assert.ok(p.count>=160,'lid and lining have distinct triangles, not a generic cap');
 }finally{m.dispose();}
});

test('local actual chest foley is the already-authored separate clip, laid on the true receipt, not an additional claim or a bell',()=>{
 const g=open(),s=g.state;
 try{
  notes(g);coffer(g);E(g);const e=s.events.at(-1)!;assert.equal(chestFoley(e,s),'chest_open');
  const denied=({...e,sourceId:'chest:red-maple'});assert.equal(chestFoley(denied,s),undefined);
  assert.equal(chestFoley({...e,epoch:s.epoch-1},s),undefined);
  assert.equal(purpleCofferFrame({...s,events:[denied]}).opening,Infinity);
  const o=islandVoice('chest_open',22050),r=islandVoice('chest_rope',22050);
  assert.equal((o.channels[0].length/o.sampleRate).toFixed(3),'0.366');assert.equal((r.channels[0].length/r.sampleRate).toFixed(3),'0.216');
  const x=o.channels[0];assert.ok(Math.sqrt(x.reduce((n,y)=>n+y*y,0)/x.length)>.055);
 }finally{g.dispose();}
});
