import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Vector3} from 'three';
import type {Feedback} from '../src/game/contract.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {createBreakInk} from '../src/fx/break-ink.ts';
import {makeHeavyTreadProbe} from '../src/fx/heavy-tread.ts';
import {ARCHIPELAGO,groundHeight,signedLand} from '../src/islands/world.ts';
import {MOON_TERRACE,terraceSupport} from '../src/islands/moon-shell/terrace.ts';
import {purpleStoneY} from '../src/islands/world-data/purple-stone-lookout.ts';
import {route,input} from './route-tools.ts';

await readyPhysics();
const nativeFx=fs.readFileSync(new URL('../src/fx/FieldFX.tsx',import.meta.url),'utf8');
const round=(p:Vector3)=>new Vector3(Math.fround(p.x),Math.fround(p.y),Math.fround(p.z));
const near=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const barycentrics=[[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.5,0,.5],[.8,.1,.1],[.1,.8,.1],[.1,.1,.8]];

for(const id of ['moon-shell','purple-bell'] as const)test(id+' earned heavy: tread tops, bevels and side seams in the submitted shock triangles',()=>{
 const g=new CampaignGame('low'),s=g.state;try{
  const moon=id==='moon-shell',file=moon?'guard-019-moon.json':'guard-019-field.json';
  const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/'+file,import.meta.url),'utf8'));
  assert(g.load(fixture[moon?'moon-two-plates':'purple-practice-owned-plate-hit'].book));g.start();
  assert(g.journey.skills.includes('break'));assert.equal(g.journey.region,'land');
  const step=(i=1)=>{while(i-->0)g.step(input());};
  const path=ARCHIPELAGO['purple-bell'].routes.find(r=>r.id==='stairs--low-sign')!.points;
  const [a,b]=path,dist=near(a,b);
  const marker=(t:number)=>moon?MOON_TERRACE.at(t):{x:a.x+(b.x-a.x)/dist*t,z:a.z+(b.z-a.z)/dist*t};
  route(g,marker(moon?-.38:.11),.07);step(7);route(g,marker(moon?.69:.68),.04);step(10);
  const bodyTop=moon?terraceSupport(p=>groundHeight(id,p),s.hero):purpleStoneY(s.hero);assert(bodyTop!==undefined&&bodyTop>.05);
  g.step(input({x:1,heldAttack:true,edges:new Set(['attack'])}));
  for(let i=1;i<25;i++)g.step(input({heldAttack:true}));
  assert(s.chargeAim);const aim={...s.chargeAim};
  let e:Feedback|undefined;for(let i=0;i<24&&!e;i++){step();e=s.events.find(q=>q.epoch===s.epoch&&q.kind==='heavy-impact');}
  assert(e);assert(near(e,aim)<1e-7);assert.equal(e.radius,2.05);
  const land=(x:number,z:number)=>signedLand(ARCHIPELAGO[id],{x,z})<=.015?groundHeight(id,{x,z}):null;
  const probe=makeHeavyTreadProbe(()=>id,land);const ink=createBreakInk();ink.begin(e);
  const tris:Vector3[][]=[];
  const tri=(a:Vector3,b:Vector3,c:Vector3)=>tris.push([round(a),round(b),round(c)]);
  ink.impact({tri,quad(a,b,c,d){tri(a,b,c);tri(c,d,a);}},e.tick+1,true,false,probe,'rim');
  assert(tris.length>90);
  let samples=0,deepest=Infinity,far=0;
  for(const v of tris){for(const x of v)far=Math.max(far,near(x,e));
   for(const w of barycentrics){const p=new Vector3().addScaledVector(v[0],w[0]).addScaledVector(v[1],w[1]).addScaledVector(v[2],w[2]);
    const y=moon?terraceSupport(q=>groundHeight(id,q),p):purpleStoneY(p)||undefined;if(y===undefined)continue;
    samples++;deepest=Math.min(deepest,p.y-y);
   }
  }
  assert(samples>40,'test must cross real raised paper');assert(deepest>=.024,'entire visible rim triangle, not just corners: '+deepest);
  assert(Math.abs(far-e.radius)<.00001,'grounding must not expand reach');
  assert.equal(probe(120,-120),null,'open water remains absent');
  assert.match(nativeFx,/breaking\.impact\(ink,t,low,!!calm\?\.matches,floorProbe&&breakFloor,'rim'\)/,'live landing uses the same probe');
 }finally{g.dispose();}
});
