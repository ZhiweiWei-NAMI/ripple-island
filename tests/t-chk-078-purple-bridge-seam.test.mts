import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {PURPLE_SHORTCUT} from '../src/islands/world.ts';
import {input} from './route-tools.ts';

await readyPhysics();
const earned=JSON.parse(readFileSync(new URL('./fixtures/earned-purple-010-open-native.json',import.meta.url),'utf8'));
const knots=PURPLE_SHORTCUT.points;

function nativeRun(lane:number,at:number){
 const game=new CampaignGame('low');
 assert.ok(game.load(earned));game.start();
 try {
  const hero=game.state.hero,physics=game['body'],terrain=physics.terrain!;
  const scope=terrain.purpleSpanBelow,move=physics.move.bind(physics);
  assert.ok(scope);
  const hp=hero.hp,epoch=game.state.epoch;
  let got:{x:number;z:number;y:number;wanted:number;made:number}|undefined;
  physics.move=(actor,dx,dz,dy)=>{
   const active=actor==='hero'&&game.state.tick===at;
   const start=active?physics.heroBody.translation():null;
   // Replay identical actual input before each witness. No pawn/tick/KCC writes;
   // isolate just the one new retry to leave the earlier paired seam unchanged.
   terrain.purpleSpanBelow=active?scope:undefined;
   const out=move(actor,dx,dz,dy);
   if(start)got={...start,wanted:Math.hypot(dx,dz),made:Math.hypot(out.dx,out.dz)};
   return out;
  };
  for(const direction of [1,-1])for(let k=0;k<knots.length;k++){
   const i=direction===1?k:knots.length-1-k;
   const p=knots[i],a=knots[Math.max(0,i-1)],b=knots[Math.min(knots.length-1,i+1)];
   const len=Math.hypot(b.x-a.x,b.z-a.z),x=p.x+lane*(b.z-a.z)/len,z=p.z-lane*(b.x-a.x)/len;
   for(let n=0;n<190;n++){
    const distance=Math.hypot(x-hero.x,z-hero.z);
    if(distance<.095)break;
    game.step(input({x:(x-hero.x)/distance,z:(z-hero.z)/distance,run:true}));
    assert.equal(hero.hp,hp);assert.equal(game.state.epoch,epoch);
    if(got)return got;
   }
  }
  assert.fail('native run never reached the original physical seam witness');
 }finally {game.dispose();}
}

test('opened Purple bridge: same four real sprint requests survive the level seam',()=>{
 for(const [lane,t,x,z] of [
  [0,248,34.745914,-73.323235],[-.17,126,34.724754,-73.658295],
  [-.17,252,34.680439,-73.581490],[.17,130,34.875469,-73.193771],
 ]){
  const hit=nativeRun(lane,t);
  assert.ok(Math.hypot(hit.x-x,hit.z-z)<.00002,JSON.stringify(hit));
  assert.ok(Math.abs(hit.wanted-.074167)<.00002,JSON.stringify(hit));
  assert.ok(hit.made>.073&&hit.made<=hit.wanted+.0005,JSON.stringify(hit));
  console.log(JSON.stringify({lane,t,...hit}));
 }
});
