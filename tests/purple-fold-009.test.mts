import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readyPhysics,len} from '../src/game/physics.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {siteOf} from '../src/islands/world.ts';
import {foldTouch,foldWallRoot,PURPLE_FOLD_WALL as W} from '../src/islands/world-data/purple-fold-wall.ts';
import {FOLD_WALL_ID} from '../src/game/purple-wall-contact.ts';
import {input,route} from './route-tools.ts';
await readyPhysics();
const earned=JSON.parse(readFileSync(new URL('./fixtures/earned-three-seal-fold-unopened.json',import.meta.url),'utf8'));
const site=siteOf('purple-bell','puzzle')!,wall=foldWallRoot(site),s=Math.sin(W.yaw),c=Math.cos(W.yaw);
const DIST=(p:{x:number;z:number})=>foldTouch(site,p,99)!.distance;
const wait=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};
function visit(target:{x:number;z:number}){
 const g=new CampaignGame('low');assert(g.load(earned));g.start();g.step(input());route(g,target,.035);wait(g,95);
 assert.deepEqual(g.journey.keys,['morning-moss','moon-shell','purple-bell']);assert(g.journey.skills.includes('break'));
 assert(!g.journey.flags.includes('purple-wall-open'));return g;
}
const at=(d:number)=>({x:wall.x-s*(.07+d),z:wall.z-c*(.07+d)});
function aimAt(g:CampaignGame){
 const h=g.state.hero,a=Math.atan2(wall.x-h.x,wall.z-h.z);
 for(let i=0;i<14;i++)g.step(input({x:.15*Math.sin(a),z:.15*Math.cos(a)}));
}
function hard(g:CampaignGame,side=-1){
 const st=g.state;
 for(let i=0;i<37;i++)g.step(input({x:-s*side*.09,z:-c*side*.09,heldAttack:true,edges:i?new Set():new Set(['attack'])}));
 const foot=DIST(st.hero),offered=st.chargeAim;assert(offered);
 g.step(input());wait(g,30);const begin=st.events.find(e=>e.kind==='heavy-start')!,actual=st.events.find(e=>e.kind==='heavy-impact')!;
 assert.equal(actual.tick-begin.tick,13);assert(len(actual,offered)<1e-6);
 return{foot,actual,standAt:offered,shockToFace:DIST(actual),radius:actual.radius!};
}
function soft(g:CampaignGame){
 for(let i=0;i<3;i++){g.step(input({edges:new Set(['attack'])}));wait(g,35);}
 return g.state.events;
}
test('true distant free inputs: far steel/wind and a heavy shock not covering the wall cannot break',t=>{
 const g=visit({x:35.5,z:-81});
 try{
  const wallet=g.journey.crystals,base=DIST(g.state.hero);assert(base>.6);
  aimAt(g);const e=soft(g);assert.equal(e.filter(e=>e.kind==='swing').length,3);assert(e.some(e=>e.kind==='wind-release'));
  assert(!e.some(e=>e.targetId===FOLD_WALL_ID));
  const v=hard(g);assert(v.foot>.6);assert(v.shockToFace>v.radius);
  assert(!g.journey.flags.includes('purple-wall-open'));
  assert(!g.state.events.some(e=>e.targetId===FOLD_WALL_ID));assert.equal(g.journey.crystals,wallet);
  t.diagnostic(JSON.stringify({base,impact:v.actual.tick,foot:v.foot,shockToFace:v.shockToFace,radius:v.radius}));
 }finally{g.dispose();}
});
test('true ordinary working steel and third-swing wind both touch the wall, bounce only; no story changes',t=>{
 const g=visit(at(.55));
 try{
  const j=g.journey,flags=[...j.flags],cash=j.crystals;
  aimAt(g);const e=soft(g),b=e.filter(e=>e.kind==='blade-cover'&&e.targetId===FOLD_WALL_ID),sword=b.filter(a=>a.bladeActionId!==undefined),wind=b.find(a=>a.originCutActionId!==undefined);
  assert(sword.length>=1);assert(wind);assert.equal(new Set(sword.map(e=>e.bladeActionId)).size,sword.length);
  assert(e.some(e=>e.kind==='wind-release'&&e.originCutActionId===wind.originCutActionId));
  assert(b.every(e=>DIST(e)<1e-7));assert(!e.some(e=>e.kind==='break'&&e.targetId===FOLD_WALL_ID));
  assert.deepEqual(j.flags,flags);assert.equal(j.crystals,cash);
  t.diagnostic(JSON.stringify({sword:sword.map(e=>[e.tick,e.bladeContactAge,e.x,e.y,e.z]),wind:[wind.tick,wind.x,wind.y,wind.z]}));
 }finally{g.dispose();}
});
test('real near covered heavy opens once; a distant overlapping ring cannot open the physical bridge',t=>{
 for(const d of [.55,1.31]){
  const g=visit(at(d)),reload=new CampaignGame('low');
  try{
   const cash=g.journey.crystals,v=hard(g);
   assert.equal(v.foot<.6,d<.6);assert(v.shockToFace<=v.radius);
   const e=g.state.events.filter(e=>e.kind==='break'&&e.targetId===FOLD_WALL_ID);
   if(d>.6){
    assert.equal(e.length,0);assert(!g.journey.flags.includes('purple-wall-open'));assert.equal(g.journey.crystals,cash);
    assert(reload.load(g.diary()));reload.start();wait(reload,1);
    assert(!reload.journey.flags.includes('purple-wall-open'));assert(!reload.state.events.some(e=>e.kind==='break'));
    t.diagnostic(JSON.stringify({foot:v.foot,shockToFace:v.shockToFace,canvasRadius:v.radius,ignoredCoveredRange:true}));
    continue;
   }
   assert(g.journey.flags.includes('purple-wall-open'));
   assert.equal(e.length,1);assert.equal(e[0].tick,v.actual.tick);assert(DIST(e[0])<1e-7);
   assert.equal(g.journey.crystals,cash);assert(reload.load(g.diary()));reload.start();wait(reload,1);
   assert(reload.journey.flags.includes('purple-wall-open'));assert(!reload.state.events.some(e=>e.targetId===FOLD_WALL_ID));
   t.diagnostic(JSON.stringify({foot:v.foot,shockToFace:v.shockToFace,canvasRadius:v.radius,contact:[e[0].x,e[0].y,e[0].z]}));
  }finally{g.dispose();reload.dispose();}
 }
});
