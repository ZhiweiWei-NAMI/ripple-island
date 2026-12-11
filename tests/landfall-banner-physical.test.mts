import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics,len} from '../src/game/physics.ts';
import {parseDiary} from '../src/game/save.ts';
import type {Diary,Frame} from '../src/game/simulation.ts';
import type {IslandId} from '../src/islands/contract.ts';
import {ARCHIPELAGO,GLIDE_RINGS,siteOf} from '../src/islands/world.ts';
import {createLandfallBannerTracker,type LandfallTicket} from '../src/presentation/landfall-banner-model.ts';
import {goSite,input,route,button} from './route-tools.ts';

await readyPhysics();
const fixture=(id:string)=>JSON.parse(readFileSync(new URL('./fixtures/'+id+'.json',import.meta.url),'utf8'));
const travelled=(g:CampaignGame)=>g.state.events.filter(e=>e.kind==='landfall');
const xy=(p:{x:number;z:number})=>({x:p.x,z:p.z});
function open(d?:Diary){
 const g=new CampaignGame('low');
 if(d)assert.ok(g.load(d));
 g.start();
 const s=g.state,j=g.journey,print=createLandfallBannerTracker(s);
 const tickets:(LandfallTicket&{tick:number})[]=[];
 const step=g.step.bind(g);
 // Observe the real committed game frames. No event, progress, visited
 // flag, position or camera shot is patched into the course.
 g.step=(frame:Frame)=>{
  step(frame);
  const changed=print.observe(s);
  if(changed.changed&&changed.ticket)tickets.push({...changed.ticket,tick:s.tick});
 };
 return {g,s,j,print,tickets,wait(n:number){for(let k=0;k<n;k++)g.step(input());}};
}
type RouteRun=ReturnType<typeof open>;
function board(q:RouteRun){
 goSite(q.g,'dock');button(q.g,'interact');assert.equal(q.j.transition?.kind,'board');q.wait(20);
 assert.equal(q.j.region,'sea');assert.equal(q.j.travel,'boat');
}
function arrive(q:RouteRun,to:IslandId,expected:boolean,drive=true){
 const count=q.tickets.length,from=q.j.island;
 if(drive){const at=xy(q.s.hero);route(q.g,ARCHIPELAGO[to].dock.water,.28);assert(len(at,q.s.hero)>8);}
 assert.equal(q.s.context?.id,'dock-in:'+to);
 button(q.g,'interact');q.wait(19);
 assert.equal(q.j.region,'sea');assert.equal(q.tickets.length,count);
 q.wait(1);
 assert.equal(q.j.region,'land');assert.equal(q.j.island,to);
 assert.equal(q.tickets.length,count+Number(expected));
 assert.deepEqual(travelled(q.g).at(-1)?.landfall,{from,to,via:'boat',firstVisit:expected});
 if(expected){
  const p=q.tickets.at(-1)!;assert.equal(p.island,to);assert.equal(p.via,'boat');
  assert.equal(p.title,ARCHIPELAGO[to].title);assert.equal(p.weather,ARCHIPELAGO[to].weather);
 }
 q.wait(30);assert.equal(q.tickets.length,count+Number(expected));
 q.print.clear();q.wait(1);assert.equal(q.print.current(),null);
 return q.s.tick-31;
}
test('real sail after the first home launch prints all new outer ports, not a true cross-island or local revisit',t=>{
 const q=open(),log=[];
 try{
  q.wait(6);assert.deepEqual(q.tickets,[]);
  for(const to of ['moon-shell','purple-bell','red-maple','wind-lantern','morning-moss'] as const){
   board(q);log.push({to,committedAt:arrive(q,to,to!=='morning-moss')});
  }
  board(q);log.push({to:'morning-moss',samePort:true,committedAt:arrive(q,'morning-moss',false,false)});
  assert.deepEqual(q.tickets.map(o=>o.island),['moon-shell','purple-bell','red-maple','wind-lantern']);
  t.diagnostic(JSON.stringify({log,tickets:q.tickets}));
 }finally{q.g.dispose();}
});

test('Mid-crossing pause and save cannot consume first print; fresh game loads the afloat checkpoint and only a real E crossing prints',t=>{
 const live=open(fixture('official-native-before-moon-first'));
 try{
  live.wait(32);assert.equal(live.s.context?.id,'dock-in:moon-shell');
  const from=xy(live.s.hero);
  button(live.g,'interact');live.wait(1);assert.equal(live.j.transition?.progress,.05);
  live.g.pause(true);assert.equal(live.print.observe(live.s).ticket,null);
  const d=parseDiary(JSON.stringify(live.g.diary()));assert(d&&d.journey);
  assert.equal(d.journey.region,'sea');assert.deepEqual(xy(d.hero),from);
  assert.deepEqual(d.journey.visited,['morning-moss']);assert.equal(live.tickets.length,0);
  const cold=open(d);
  try{
   cold.wait(6);assert.deepEqual(cold.tickets,[]);assert.equal(travelled(cold.g).length,0);
   arrive(cold,'moon-shell',true,false);assert.equal(cold.tickets.length,1);
   const settled=parseDiary(JSON.stringify(cold.g.diary()))!;
   const again=open(settled);
   try{again.wait(40);assert.deepEqual(again.tickets,[]);assert.deepEqual(travelled(again.g),[]);}
   finally{again.g.dispose();}
   t.diagnostic(JSON.stringify({firstAt:cold.tickets[0].tick,before:from,after:xy(cold.s.hero),title:cold.tickets[0].title}));
  }finally{cold.g.dispose();}
 }finally{live.g.dispose();}
});

function glideToTower(q:RouteRun){
 goSite(q.g,'updraft');
 q.g.step(input({heldDodge:true,edges:new Set(['dodge'])}));
 for(let i=1;i<12;i++)q.g.step(input({heldDodge:true}));
 assert.equal(q.j.travel,'glide');
 const at=siteOf('lighthouse-center','updraft')!;
 let pass=0;
 for(let n=0;n<550&&q.j.gliding;n++){
  const p=GLIDE_RINGS[pass]??at,r=len(q.s.hero,p);
  if(r<(pass<3?.45:1.15)){
   if(pass<3){pass++;continue;}
   assert.equal(q.s.context?.id,'land-glide');
   return pass;
  }
  q.g.step(input({x:(p.x-q.s.hero.x)/r,z:(p.z-q.s.hero.z)/r}));
 }
 throw Error('did not reach genuine lighthouse footfall');
}
test('real learned five-seal glide prints the first lighthouse touchdown; another glide there and an open-water fold do not',t=>{
 const q=open(fixture('wind-vane-earned')['5']);
 try{
  assert.equal(glideToTower(q),3);assert.equal(q.tickets.length,0);
  assert.equal(q.s.events.filter(e=>e.kind==='updraft').length,3);
  button(q.g,'interact');
  assert.equal(q.j.island,'lighthouse-center');assert.equal(q.j.travel,'foot');
  assert.equal(q.tickets.length,1);
  const first=q.tickets[0];assert.equal(first.island,'lighthouse-center');assert.equal(first.via,'glide');
  assert.equal(first.weather,ARCHIPELAGO['lighthouse-center'].weather);
  board(q);arrive(q,'wind-lantern',false);
  assert.equal(glideToTower(q),3);
  button(q.g,'interact');
  assert.equal(q.j.island,'lighthouse-center');
  assert.equal(q.j.travel,'foot');
  assert.equal(q.tickets.length,1);
  t.diagnostic(JSON.stringify({first,repeatAt:q.s.tick}));
 }finally{q.g.dispose();}
 const openSea=open(fixture('earned-wind-skiff'));
 try{
  for(let k=0;k<42;k++)openSea.g.step(input({z:1}));
  for(let k=0;k<14;k++)openSea.g.step(input({z:1,heldDodge:true,edges:new Set(k===0?['dodge']:[])}));
  assert.equal(openSea.j.travel,'glide');
  for(let k=0;k<43;k++)openSea.g.step(input({z:1}));
  openSea.g.step(input({heldDodge:true,edges:new Set(['dodge'])}));
  assert.equal(openSea.j.travel,'boat');assert.equal(openSea.j.region,'sea');
  assert.equal(openSea.s.events.findLast(e=>e.kind==='glide-end')?.targetId,'boat');
  assert.deepEqual(openSea.tickets,[]);
 }finally{openSea.g.dispose();}
});
