import test from 'node:test';import assert from'node:assert/strict';import fs from'node:fs';
import{CampaignGame}from'../src/game/campaign.ts';import{readyPhysics}from'../src/game/physics.ts';
import{input,goSite,button}from'./route-tools.ts';import{RULE,WORLD}from'../src/game/contract.ts';import type{Cmd}from'../src/game/simulation.ts';
await readyPhysics();
type Input={j?:boolean;k?:boolean;x?:number;z?:number};
function gate(type:'boss'|'skirmish'='skirmish') { const g=new CampaignGame('low');g.start();goSite(g,type);button(g,'interact');assert.equal(g.journey.region,'arena');return g; }
function player(g:CampaignGame){
 const s=g.state,origin=s.tick,seen=new Set<number>(),events:({rel:number}&(typeof s.events)[number])[]=[],rows:({t:number;hp:number;stamina:number;phase:string;age:number;x:number;z:number;charge:boolean})[]=[];let old:Input={};
 const go=(f:Input={})=>{const edges=new Set<Cmd>();if(f.j&&!old.j)edges.add('attack');if(f.k&&!old.k)edges.add('dodge');old=f;g.step(input({x:f.x??0,z:f.z??0,run:true,heldAttack:!!f.j,heldDodge:!!f.k,edges}));for(const e of s.events)if(e.tick>=origin&&!seen.has(e.id)){seen.add(e.id);events.push({...e,rel:e.tick-origin});}
  const h=s.hero;rows.push({t:s.tick-origin,hp:h.hp,stamina:h.stamina,phase:h.phase,age:h.phaseT,x:h.x,z:h.z,charge:!!s.chargeAim}); };
 return{go,events,rows,s,get kind(){return events.filter(e=>e.source==='hero'&&['swing','dodge','dodge-denied'].includes(e.kind)).map(e=>[e.rel,e.kind]);}};
}
test('real arena recovery: earliest eligible J/K, one-frame-too-early negative, no repeated K on one physical hold',()=>{
 const list=[['attack','attack',20,25],['attack','attack',19,0],['attack','dodge',20,20],['dodge','attack',17,21],['dodge','attack',16,0],['dodge','dodge',17,21],['dodge','dodge',16,0]]as const;
 for(const [open,next,t,when]of list){const g=gate();try{const p=player(g);
  for(let i=1;i<=56;i++){
   const initial=i===1?open:null,late=i===t||(next==='dodge'&&i>t&&i<=t+29)?next:null,kind=initial??late;
   p.go({j:kind==='attack',k:kind==='dodge',x:kind==='dodge'?-1:0});
  }
  assert.deepEqual(p.kind,when?[[1,open==='attack'?'swing':open],[when,next==='attack'?'swing':next]]:[[1,open==='attack'?'swing':open]],`${open} to ${next} edge t${t}`);
 }finally{g.dispose();}}
});
test('existing newcomer hold-to-repeat and first legitimate late press are preserved; pause discards the old pending edge',()=>{
 const g=gate();try{
  const p=player(g);for(let n=0;n<55;n++)p.go({j:true});assert.deepEqual(p.kind,[[1,'swing'],[25,'swing'],[49,'swing']]);
 }finally{g.dispose();}
 const h=gate();try{const p=player(h);p.go({j:true});for(let n=0;n<18;n++)p.go();p.go({j:true});h.pause(true);for(let n=0;n<4;n++)p.go();h.pause(false);for(let n=0;n<24;n++)p.go();assert.deepEqual(p.kind,[[1,'swing']]);}finally{h.dispose();}
});
test('low-stamina K fires one truthful denial, not a delayed auto-roll; movement persists and a fresh affordable K again works',()=>{
 const g=gate();try{const p=player(g);
 for(let n=1;n<=180;n++)p.go(n<=101&&(n-1)%20===0?{k:true,x:-1}:n>=160&&n<175?{k:true,x:1}:n>=175?{x:1}:{});
 const fails=p.events.filter(e=>e.kind==='dodge-denied');assert.equal(fails.length,1);assert.equal(fails[0].rel,160);assert.equal(fails[0].health,undefined);
 assert.equal(p.events.filter(e=>e.kind==='dodge').length,6);assert.equal(p.rows[158].stamina.toFixed(1),'16.4');
 assert.ok(p.rows[175].stamina>19);assert.ok(p.rows[174].x-p.rows[158].x>.30);assert.ok(p.rows.slice(159,179).every(x=>x.phase!=='dodge'));
 p.go({k:true,x:1});assert.equal(p.events.filter(e=>e.kind==='dodge').at(-1)?.rel,181);
 }finally{g.dispose();}
});
test('fixed authored costs keep wind 16 and tide 19; ordinary rolls preserve inclusive ages 3–12 without changing damage',()=>{
 const x=gate();try{const p=player(x);p.go({k:true,x:-1});assert.equal(p.rows[0].stamina,84);}finally{x.dispose();}
 const y=gate();try{assert.ok(y.command('tone'));assert.equal(y.journey.tone,'tide');const p=player(y);p.go({k:true,x:-1});assert.equal(p.rows[0].stamina,81);}finally{y.dispose();}
 for(const age of [2,3,12,13]){
  const g=gate('boss');try{const p=player(g),tap=134-age;for(let i=1;i<=145;i++)p.go({x:i<=55||i===tap?1:0,k:i===tap});
  const slam=p.events.find(e=>e.kind==='slam'&&e.source==='boss');assert.equal(slam?.rel,134);const t=p.rows[133],st=p.events.find(e=>e.kind==='dodge'&&e.source==='hero');assert.equal(134-st!.rel,age);
  const r=Math.hypot(t.x-slam!.x,t.z-slam!.z);assert.ok(r<RULE.slamRadius+WORLD.metrics.heroRadius);
  assert.equal(t.hp,age===2||age===13?76:100); // fresh armor yields the same authored 24 damage
  const e=p.events.find(e=>e.rel===134&&e.kind===(age===2||age===13?'hurt':'whiff')&&e.source==='boss');assert.ok(e);
 }finally{g.dispose();}}
});
test('earned break: a simultaneous J up and K down rolls on that actual tick without heavy debit; the same J hold cannot charge again',{skip:!process.env.RIPPLE_EARNED},()=>{
 const diary=JSON.parse(fs.readFileSync(process.env.RIPPLE_EARNED+'/seal-4.json','utf8'));
 for(const hold of [false,true]){const g=new CampaignGame('low');try{assert.ok(g.load(diary));g.start();assert.ok(g.journey.skills.includes('break'));const p=player(g);
 for(let n=1;n<=28;n++)p.go({j:true});
 assert.equal(g.chargeStatus?.ready,true);const prior=p.s.hero.stamina;
 p.go({j:hold,k:true,x:-1});assert.equal(p.s.hero.phase,'dodge');assert.equal(p.s.chargeAim,null);assert.ok(Math.abs(p.s.hero.stamina-prior+(g.journey.tone==='wind'?16:19))<1e-7);
 for(let n=0;n<48;n++)p.go({j:hold,k:true});
 assert.equal(p.events.some(e=>e.kind.startsWith('heavy-')),false);
 assert.equal(p.events.filter(e=>e.kind==='swing').length,1);assert.equal(p.events.filter(e=>e.kind==='dodge').length,1);
 p.go({});for(let n=0;n<28;n++)p.go({j:true});assert.equal(g.chargeStatus?.ready,true);p.go({});for(let n=0;n<19;n++)p.go();
 assert.deepEqual(p.events.filter(e=>e.kind.startsWith('heavy-')).map(e=>e.kind),['heavy-start','heavy-impact']);
 }finally{g.dispose();}}
});
test('naturally recovered 18.8 + 0.4 crosses 19 on the charge decision tick, with or without releasing J',()=>{
 // The normal four-seal run was saved immediately before clearing the Wind practice.
 const diary=JSON.parse(fs.readFileSync(new URL('./fixtures/earned-wind-practice-entry.json',import.meta.url),'utf8'));
 for(const [j,k,want,sp] of [[false,false,'attack',.8],[true,false,'charge',19.2],[false,true,'dodge',3.2],[true,true,'dodge',3.2]] as const){
  const g=new CampaignGame('low');try{
   assert.ok(g.load(diary));g.start();goSite(g,'skirmish');button(g,'interact');assert.equal(g.journey.region,'arena');
   assert.equal(g.journey.tone,'wind');assert.ok(g.journey.skills.includes('break'));
   const p=player(g);
   for(let n=1;n<=208;n++)p.go(n<=101&&(n-1)%20===0?{k:true,x:-1}:n>=165?{j:true}:{});
   assert.equal(p.s.hero.phase,'charge');assert.ok(Math.abs(p.s.hero.stamina-18.8)<1e-7);
   p.go({j,k,x:-1});
   assert.equal(p.s.hero.phase,want);assert.ok(Math.abs(p.s.hero.stamina-sp)<1e-7);
   assert.equal(p.events.filter(e=>e.kind==='heavy-start').length,(j||k)?0:1);
   assert.equal(p.events.filter(e=>e.kind==='dodge').length,k?7:6);
  }finally{g.dispose();}
 }
});
