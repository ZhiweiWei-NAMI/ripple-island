import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {Vector3,Mesh} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';import {readyPhysics} from '../src/game/physics.ts';
import {keeperSpeech} from '../src/game/npc-dialogue.ts';import {StallKeepers} from '../src/actors/stallKeepers.ts';
import {siteOf} from '../src/islands/world.ts';import {button,input,goSite,route} from './route-tools.ts';
const paths=JSON.parse(fs.readFileSync(new URL('./fixtures/earned-apprentice-paper.json',import.meta.url),'utf8'));
await readyPhysics();const V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
function live(which:string,reduced=false){const mm=Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
 Object.defineProperty(globalThis,'matchMedia',{value:()=>({matches:reduced}),configurable:true});
 const g=new CampaignGame('low'),keepers=new StallKeepers();
 assert(g.load(paths[which].diary));g.start();const pose=()=>keepers.update(g.state),wait=(n=1)=>{for(let i=0;i<n;i++){g.step(input());pose();}},press=()=>{button(g,'interact');pose();};wait(20);
 const world=keepers.group.children[0],get=(n:string)=>{const p=world.getObjectByName(n);assert.ok(p,n);return p;};
 const fan=get('wind-apprentice.brick-pinwheel'),mask=get('wind-apprentice.stitched-nap-mask') as Mesh;
 const blades=[0,1,2,3].map(i=>get('wind-apprentice.folded-sail.'+i) as Mesh);
 const grab=(s:'L'|'R')=>get('moss.trader.apprentice.mount.grip.'+s).getWorldPosition(V());
 return{g,keepers,world,fan,mask,blades,grab,wait,press,pose,done(){keepers.dispose();g.dispose();if(mm)Object.defineProperty(globalThis,'matchMedia',mm);else Reflect.deleteProperty(globalThis,'matchMedia');}};
}
test('the real fifth exchange (4 to 5) has no reward delay and only it animates both original claws',()=>{
 for(const [path,reduced] of [['fresh',false],['four',false],['four',true]] as const){
 const o=live(path,reduced),{g,keepers,world,fan,mask,blades,grab,wait,press}=o;try{
  assert.equal(fan.visible,false);assert.equal(mask.visible,false);assert.equal(keepers.workEnvelope(),null);
  const money=g.journey.crystals,sand=g.journey.materials['wind-lantern'];
  press();const id=keeperSpeech(g.state)?.id;assert.ok(id);assert.equal(g.journey.tradeStep,5);assert(g.journey.flags.includes('trade:4'));
  assert.match(g.message,/海风午睡眼罩/);assert.equal(g.journey.crystals,money);assert.equal(g.journey.materials['wind-lantern'],sand);
  assert.ok(fan.visible&&keepers.workEnvelope());assert(blades.every(b=>b.morphTargetInfluences![0]===0));
  const start=fan.position.clone(),stem=()=>fan.localToWorld(V(-.017,-.074,-.022));
  wait(15);assert.ok(fan.position.distanceTo(start)<1e-9,'flat on the receiving pad until the claw reaches it');
  wait(15);let largestGap=0,creaseGap=0;
  for(let i=30;i<=57;i++){
   largestGap=Math.max(largestGap,stem().distanceTo(grab('R')));
   // Vertex 10 is the east sail's real folded lip; getVertexPosition includes its live morph.
   creaseGap=Math.max(creaseGap,blades[1].localToWorld(blades[1].getVertexPosition(10,V())).distanceTo(grab('L')));
   if(i<57)wait();
  }
  assert.ok(largestGap<.028,'shaft to grip '+largestGap);assert.ok(creaseGap<.018,'fold to grip '+creaseGap);
  assert(blades.every(b=>b.morphTargetInfluences![0]===1));assert(!mask.visible);
  wait(28);assert.ok(fan.localToWorld(V(-.074,-.306,-.020)).distanceTo(V(.126,.360,.255).add(world.position))<.001);
  wait(26);assert.ok(mask.visible);assert.equal(keeperSpeech(g.state)?.id,id);
  const seam=mask.localToWorld(V(.128,.132,-.063));assert.ok(grab('L').distanceTo(seam)<.001);
  wait(35);assert(!mask.visible);assert.equal(keepers.workEnvelope(),null);assert.equal(g.journey.tradeStep,5);
 }finally{o.done();}}
});
test('empty hands, waiting with a fan, cold-read and a second conversation cannot start the handwork',()=>{
 for(const [which,act,step] of [['missing',true,0],['four',false,4],['after',true,5]] as const){
  const o=live(which);try{const {keepers,g,wait,press,mask,blades,fan}=o;if(act)press();const pos=fan.position.clone();
   for(let i=0;i<145;i++){wait();assert.equal(mask.visible,false);assert.equal(keepers.workEnvelope(),null);assert.equal(g.journey.tradeStep,step);}
   if(step===5){assert(fan.visible);assert(pos.distanceTo(fan.position)<1e-9);assert(blades.every(b=>b.morphTargetInfluences![0]===1));}
   else assert.equal(fan.visible,false);
  }finally{o.done();}}
 const o=live('fresh');try{const {keepers,g,press,wait,mask}=o;press();assert(keepers.workEnvelope());
  for(let i=0;i<8&&keeperSpeech(g.state);i++)press();assert.equal(keeperSpeech(g.state),null);wait(9);press();
  assert.equal(keeperSpeech(g.state)?.emotion,'chat');assert.equal(g.journey.tradeStep,5);assert.equal(keepers.workEnvelope(),null);assert(!mask.visible);
  for(let i=0;i<8&&keeperSpeech(g.state);i++)press();wait(9);
  const sand=siteOf('wind-lantern','resource')!,money=g.journey.crystals;route(g,{x:sand.x-.80,z:sand.z-.16},.025);wait(4);
  assert.equal(g.state.context?.id,'resource');press();assert.equal(g.journey.materials['wind-lantern'],12);assert.equal(g.journey.crystals,money+8);
  assert.equal(g.journey.tradeStep,5);assert.equal(keepers.workEnvelope(),null);assert(!mask.visible);
 }finally{o.done();}
 const g=new CampaignGame('low'),k=new StallKeepers();try{g.start();goSite(g,'trade');k.update(g.state);button(g,'interact');k.update(g.state);assert.equal(g.journey.tradeStep,1);assert.equal(k.workEnvelope(),null);assert.equal(k.group.getObjectByName('wind-apprentice.paper-work'),undefined);}finally{k.dispose();g.dispose();}
});
