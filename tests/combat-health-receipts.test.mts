import test from 'node:test';import assert from 'node:assert/strict';
import {CampaignGame} from '../src/game/campaign.ts';import {readyPhysics} from '../src/game/physics.ts';import {stampHealth} from '../src/game/health-receipt.ts';
import type {Feedback} from '../src/game/contract.ts';import {input,goSite,button} from './route-tools.ts';
await readyPhysics();
test('one transaction per actual payer; full HP tea, shields and duplicate annotation cannot create a bogus amount',()=>{
 const e={kind:'hit'} as Feedback;stampHealth(e,37,0,'guard');stampHealth(e,40,2,'kite');
 assert.deepEqual(e.health,{before:37,after:0,owner:'guard'});
 const q={kind:'drink'}as Feedback;stampHealth(q,100,100,'hero');assert.equal(q.health,undefined);
});
test('normal entry, finite blade contact, retaliation and capped tea: payer deltas equal raw HP changes at each real simulation tick',()=>{
 const g=new CampaignGame('low');g.start();goSite(g,'skirmish');button(g,'interact');let tea=false;const paid=new Set<string>();
 function hp(){return new Map([['hero',g.state.hero.hp],[g.state.boss!.id!,g.state.boss!.hp],...[...(g.state.adds??[])].map(b=>[b.id!,b.hp] as [string,number])]);}
 try{for(let i=0;i<160;i++){
  const prior=hp(),x=i<=94?1:0,z=i===94?1:0,n=Math.hypot(x,z)||1,pressed=i>=94&&i<108,giveTea=i>116&&!tea&&g.state.hero.hp<100;
  const edges=new Set<'attack'|'tea'>();if(i===94)edges.add('attack');if(giveTea){edges.add('tea');tea=true;}
  g.step(input({x:x/n,z:z/n,run:true,heldAttack:pressed,edges}));const after=hp(),tick=g.state.events.filter(e=>e.tick===g.state.tick);
  for(const [who,before]of prior){
   const receipts=tick.map(e=>e.health).filter(e=>!!e&&e.owner===who),sum=receipts.reduce((a,b)=>a+b!.after-b!.before,0);
   assert.equal(sum,after.get(who)!-before,'Wrong receiver or concealed duplicate '+who+' time '+i);if(sum!==0)paid.add(who+':'+Math.sign(sum));}
  for(const e of tick)if(['whiff','block','clear','swing'].includes(e.kind))assert.equal(e.health,undefined);
 }assert(tea);assert(paid.has('hero:-1'));assert(paid.has('hero:1'));assert(paid.has('moss-hopper:-1'));assert(!paid.has('moss-roller:-1'));}finally{g.dispose();}
});
