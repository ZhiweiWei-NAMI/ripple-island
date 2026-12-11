import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {WORLD,type V2} from '../src/game/contract.ts';
import {readyPhysics,len,type Surface} from '../src/game/physics.ts';
import {parseDiary} from '../src/game/save.ts';
import {OCEAN_Y,surfaceAt,walkable} from '../src/islands/world.ts';
import {MAPLE_DECK} from '../src/islands/world-data/maple-footbridge.ts';
import {button,input,route} from './route-tools.ts';

await readyPhysics();
const island='red-maple',coat='sugar:red-maple',radius=WORLD.metrics.heroRadius;
const fox=JSON.parse(readFileSync('tests/fixtures/earned-maple-sugar-fox.json','utf8'));
const point=(x:number,z:number)=>({x,z});
const copy=(p:V2)=>point(p.x,p.z);
const wait=(g:CampaignGame,n:number)=>{while(n--)g.step(input());};
function play(book=fox){
  const g=new CampaignGame('low');assert.ok(g.load(book));g.start();return g;
}
function trade(g:CampaignGame){
  assert.equal(g.journey.island,island);assert.equal(g.journey.tradeStep,3);
  assert.equal(g.state.context?.id,'trade');assert.ok(!g.journey.flags.includes(coat));
  const revision=g.saveRevision;
  button(g,'interact');
  assert.equal(g.journey.tradeStep,4);assert.equal(g.saveRevision,revision+1);
  assert.ok(g.journey.flags.includes(coat));
}
function approach(g:CampaignGame,at:V2,coated=true){
  route(g,at,.027);wait(g,42);
  assert.equal(surfaceAt(island,g.state.hero,g.journey.flags),coated?'sugar':'earth');
}
function stepper(g:CampaignGame){
  const h=g.state.hero,epoch=g.state.epoch,hp=h.hp;
  return (f:Parameters<typeof input>[0]={})=>{
    const from=copy(h);g.step(input(f));
    assert.ok(h.grounded&&h.y>OCEAN_Y+.65&&g.journey.travel==='foot');
    assert.equal(g.state.epoch,epoch);assert.equal(h.hp,hp);
    const n=Math.max(1,Math.ceil(len(from,h)/.004));
    for(let i=1;i<=n;i++){
      const k=i/n;
      assert.ok(walkable(island,point(from.x+(h.x-from.x)*k,from.z+(h.z-from.z)*k),radius,g.journey.flags),
        'actual swept capsule centre must stay inside the physical bank');
    }
    return {x:h.x,z:h.z,v:h.speed,vx:h.vx,vz:h.vz};
  };
}
test('earned fox exchange, real slow and sprint-release into the east sugar bank: no second lurch, cold retains position',()=>{
  for(const [start,n,run] of [[point(81.75,-60.35),5,false],[point(80.35,-60.35),20,true]] as const){
    const g=play();
    try{
      trade(g);approach(g,start);const step=stepper(g);
      for(let i=0;i<n;i++)step({x:1,run});
      const h=g.state.hero;
      assert.ok(run?h.speed>2.6:h.speed>.4&&h.speed<.84);
      const tail=Array.from({length:55},()=>step());
      const stop=tail.findIndex(q=>q.v<.005);assert.ok(stop>=0&&stop<45);
      assert.ok(tail.slice(stop+1).every(q=>q.v<.005),'head-on coast cannot move again after its wall stop');
      const anchor=tail.at(-1)!;assert.ok(tail.slice(-10).every(q=>len(q,anchor)<.0005));
      const saved=parseDiary(JSON.stringify(g.diary()));assert.ok(saved);
      const cold=play(saved);
      try{assert.ok(cold.journey.flags.includes(coat));assert.equal(cold.journey.tradeStep,4);assert.ok(len(cold.state.hero,anchor)<.004);}
      finally{cold.dispose();}
    }finally{g.dispose();}
  }
});
test('sharp northeast graze and real opposite bank roll stay grounded, retain tangent and let input come away',()=>{
  for(const roll of [false,true]){
    const g=play();
    try{
      trade(g);approach(g,roll?point(81.65,-60.35):point(81.35,-59.85));const step=stepper(g);
      const heading=roll?point(-1,0):point(.18,.98);
      for(let i=0;i<(roll?8:16);i++)step({...heading,run:true});
      if(roll){
        step({...heading,run:true,heldDodge:true,edges:new Set(['dodge'])});
        assert.equal(g.state.hero.phase,'dodge');
      }
      const tail=Array.from({length:55},()=>step());
      assert.ok(tail.slice(-10).every(q=>q.v<.005));
      if(!roll)assert.ok(tail.filter(q=>q.vx<-.4&&q.vz>.55).length>=7,'oblique cut must travel along the real bank');
      const at=tail.at(-1)!;
      for(let i=0;i<13;i++)step({x:-heading.x,z:-heading.z,run:true});
      assert.ok(len(at,g.state.hero)>.20);
    }finally{g.dispose();}
  }
});
test('the actual coated bridge cheek keeps Rapier solid but loses the stored inward drift immediately',()=>{
  const g=play();try{
    trade(g);approach(g,point(76.25,-70.23));const step=stepper(g);
    const body=(g as unknown as {body:Surface}).body,real=body.move.bind(body);
    let touches=0;
    body.move=(...args)=>{
      const result=real(...args),c=body.controller;
      if(args[0]==='hero'&&args[1]<0)for(let i=0;i<c.numComputedCollisions();i++){
        const n=c.computedCollision(i)?.normal1;
        if(n&&n.x>.95&&Math.abs(n.y)<.2)touches++;
      }
      return result;
    };
    for(let i=0;i<18;i++)step({x:-1,run:true});
    const tail=Array.from({length:45},()=>step()),at=tail.at(-1)!;
    assert.ok(touches>0,'the original Rapier cheek registered real contact');
    assert.ok(at.x>MAPLE_DECK.cheek.x+MAPLE_DECK.cheek.w/2+radius);
    assert.ok(tail.slice(-10).every(q=>q.v<.005));
    assert.ok(step({x:1,run:true}).vx>.12,'reverse detaches in the first actual simulation frame');
    for(let i=0;i<12;i++)step({x:1,run:true});
    assert.ok(g.state.hero.x-at.x>.20);
  }finally{g.dispose();}
});
test('same open corridor before and after real trade remains dry-stop versus coated coast, not a motion rewrite',()=>{
  const dry=play(),wet=play();
  try{
    trade(wet);const runs=[];
    for(const [g,on] of [[dry,false],[wet,true]] as const){
      approach(g,point(80.8,-59.73),on);const step=stepper(g);
      for(let i=0;i<11;i++)step({x:-.62,z:.78,run:true});
      const at=copy(g.state.hero);
      for(let i=0;i<10;i++)step();
      runs.push([len(at,g.state.hero),g.state.hero.speed,g.physics.friction]);
    }
    assert.ok(runs[0][0]<.13&&runs[0][1]<.01);assert.equal(runs[0][2],.8);
    assert.ok(runs[1][0]>.29&&runs[1][1]>1.5);assert.equal(runs[1][2],.05);
  }finally{dry.dispose();wet.dispose();}
});
