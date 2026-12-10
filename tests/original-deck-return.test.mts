import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics } from '../src/game/physics.ts';
import { withinOriginalDeck, DECK_RETURN_TICKS } from '../src/game/deck-return.ts';
import { skiffCatch } from '../src/scene/skiffCatch.ts';
import { input } from './route-tools.ts';
await readyPhysics();
// Unmodified five-seal game export from an ordinary voyage at the Wind harbor.
const diary=JSON.parse(readFileSync(new URL('./fixtures/earned-wind-skiff.json',import.meta.url),'utf8'));
const dirs=['s','ds','d','dw','w','aw','a','as'];
const planar=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
function frame(g:CampaignGame,k='',held=false,edge=false){
  let x=Number(k.includes('d'))-Number(k.includes('a')),z=Number(k.includes('s'))-Number(k.includes('w')),n=Math.hypot(x,z)||1;
  g.step(input({x:x/n,z:z/n,heldDodge:held,edges:new Set(edge?['dodge']:[])}));
}
function launch(g:CampaignGame){
  assert(g.load(diary));g.start();for(let i=0;i<42;i++)frame(g,'s');
  assert(g.journey.boat.speed>4);
  for(let i=0;i<13;i++){frame(g,'s',true,i===0);assert.equal(g.journey.travel,'boat');}
  frame(g,'s',true);assert.equal(g.journey.travel,'glide');
  const hull={...g.journey.boat};
  for(let i=0;i<43;i++)frame(g,'s');
  assert(planar(g.state.hero,hull)>4);
  return hull;
}
test('only a returning pilot in reach of the real, oriented hull may start its approach',()=>{
  const b={x:2,z:-1,yaw:Math.PI/2};
  assert(withinOriginalDeck({x:3.1,z:-1},b));
  assert(!withinOriginalDeck({x:2,z:-.24},b));
  assert(!withinOriginalDeck({x:9,z:-1},b));
});
test('real input: a moving skiff launches on 14; the same stationary hull takes the physical pilot back without snapping',()=>{
  const g=new CampaignGame('low'),loaded=new CampaignGame('low');
  try {
    const b=launch(g),h=g.state.hero,j=g.journey;let k='',maxAway=0;
    for(let i=0;i<185&&planar(h,b)>.36;i++){
      maxAway=Math.max(maxAway,planar(h,b));
      if(i%4===0)k=dirs[(Math.round(Math.atan2(b.x-h.x,b.z-h.z)/(Math.PI/4))+8)%8];
      frame(g,k);
    }
    assert(maxAway>7 && planar(h,b)<.36 && h.stamina>70);
    const p={...h},start=h.stamina,store=g.diary(),events=g.state.events.length;
    frame(g,'',true,true);assert(g.state.deckReturn);assert.equal(planar(p,h),0);
    assert.equal(p.y,h.y);assert.equal(p.yaw,h.yaw);assert.equal(g.state.events.length,events);
    let old={...h},gap=Infinity;for(let a=1;a<=DECK_RETURN_TICKS;a++){
      // Keep pointing away and hold the same stow button through touchdown.
      frame(g,'d',true);const catchPose=skiffCatch(g.state,false);
      assert.equal(planar(b,j.boat),0);assert.equal(j.boat.yaw,b.yaw);assert.equal(j.boat.speed,0);
      assert(Math.abs(h.y-old.y)<.14 && Math.abs(angle(h.yaw,old.yaw))<.21 && planar(h,old)<.05);
      assert.equal(h.hp,p.hp);assert.equal(h.stamina,start);
      if(a<DECK_RETURN_TICKS){
        assert.equal(h.grounded,false);assert(catchPose && catchPose.y===h.y && catchPose.lift<gap);
        gap=catchPose.lift;
        if(a===12){
          assert(catchPose.fold>.5);
          const d=g.diary();assert.equal(d.journey!.travel,'boat');
          assert.equal(planar(d.hero,b),0);assert.equal(d.journey!.boat.yaw,b.yaw);
          assert.deepEqual(d.journey!.equipment,store.journey!.equipment);
          assert(loaded.load(d));assert.equal(planar(loaded.state.hero,b),0);assert.equal(loaded.state.deckReturn,undefined);
          g.pause(true);const tick=g.state.tick;frame(g,'s');assert.equal(g.state.tick,tick);g.pause(false);
        }
      }else assert.equal(catchPose,null);
      old={...h};
    }
    assert.equal(j.travel,'boat');assert.equal(planar(h,b),0);assert.equal(h.yaw,b.yaw);assert(h.grounded);
    assert.equal(g.state.events.filter(e=>e.kind==='glide-end'&&e.targetId==='boat').length,1);
    for(let i=0;i<22;i++){frame(g,'s',true);assert.equal(j.travel,'boat');}
    frame(g,'s');for(let i=0;i<30;i++)frame(g,'s');
    assert(planar(h,b)>2 && j.boat.speed>5 && h.stamina>start);
    for(let i=0;i<14;i++)frame(g,'s',true,i===0);assert.equal(j.travel,'glide','a new deliberate hold still launches');
  } finally {g.dispose();loaded.dispose();}
});
test('manual folding in open water away from the original boat keeps the original safety fallback',()=>{
  const g=new CampaignGame('low');try{
    const b=launch(g),h=g.state.hero;assert(!withinOriginalDeck(h,b));
    const before={...h};frame(g,'',true,true);
    assert.equal(g.state.deckReturn,undefined);assert.equal(g.journey.travel,'boat');
    assert.equal(planar(before,g.journey.boat),0);assert.equal(skiffCatch(g.state),null);
    assert.equal(h.stamina,before.stamina);
  }finally{g.dispose();}
});
