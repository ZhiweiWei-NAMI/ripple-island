import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {Vector3} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {surfaceAt,walkable,siteOf} from '../src/islands/world.ts';
import {button,input,route} from './route-tools.ts';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierPose} from '../src/actors/pose.ts';
import {MapleSugarTracks} from '../src/fx/MapleSugarTracks.ts';
await readyPhysics();
const fixture=JSON.parse(readFileSync('tests/fixtures/earned-ember-entries.json','utf8')).brazier;
const other="tests/fixtures/earned-maple-sugar-fox.json";
const id='red-maple',flag='sugar:red-maple',start={x:80.8,z:-59.73},dir={x:-.62,z:.78};
const parse=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
const fresh=(f=fixture)=>{const g=new CampaignGame('low');assert(g.load(f));g.start();return g;};
const wait=(g:CampaignGame,n:number)=>{while(n--)g.step(input());};
const write=(name:string,d:unknown)=>{if(process.env.MAPLE_SUGAR_FIXTURE)writeFileSync(name,JSON.stringify(d,null,2)+'\n');};

test('real four-seal notebook reaches sugar, slides when released and changes heading under countersteer',()=>{
 const g=fresh(),rig=makeCourier(),pose=new CourierPose(rig),tracks=new MapleSugarTracks(),feet=[new Vector3(),new Vector3()] as const;
 try{
  assert.equal(g.journey.keys.length,4);assert(g.journey.flags.includes(flag));
  assert.equal(surfaceAt(id,siteOf(id,'puzzle')!,g.journey.flags),'sugar'); // preserve the previously signed bridge mapping
  route(g,start,.065);wait(g,43);
  assert.equal(surfaceAt(id,g.state.hero,g.journey.flags),'sugar');
  write('earned-maple-sugar-corridor-start.json',g.diary());
  let peak=0;const sync=()=>{pose.update(g.state);rig.named['moss.hero.heel.L'].getWorldPosition(feet[0]);rig.named['moss.hero.heel.R'].getWorldPosition(feet[1]);tracks.sync(g.state,feet);peak=Math.max(peak,tracks.mesh.count);};
  sync();
  for(let i=0;i<11;i++){g.step(input({...dir,run:true}));sync();}
  const h=g.state.hero,begin=[h.x,h.z,h.speed];
  for(let i=0;i<10;i++){g.step(input());sync();}
  const stopped=[h.x,h.z,h.speed],glide=Math.hypot(begin[0]-h.x,begin[1]-h.z);
  assert(glide>.26);assert(h.speed>1.5);assert(peak>=2,'native sole contacts must produce actual crumb footprints');
  for(let i=0;i<31;i++){g.step(input({x:.76,z:-.65}));sync();}
  assert(h.vx>.60&&h.vz<-.40,'real steering overcomes prior skid');
  wait(g,80);sync();assert.equal(tracks.mesh.count,0);
  assert(g.journey.flags.includes(flag));
  console.log(JSON.stringify({begin,stopped,glide,peak,end:{x:h.x,z:h.z}}));
 }finally{tracks.dispose();rig.dispose();g.dispose();}
});

test('wall contact on true sugar slows to rest without crossing the accepted bank or rebound; cold keeps coating',()=>{
 const g=fresh(),cold=new CampaignGame('low');try{
  route(g,{x:80.82,z:-60.24},.06);wait(g,42);const h=g.state.hero, tally=[];
  for(let i=0;i<62;i++){
   g.step(input({x:1,run:true}));
   assert(walkable(id,h,.32,g.journey.flags),'true pawn leaves legal physical footprint');
   tally.push({x:h.x,z:h.z,speed:h.speed,kind:surfaceAt(id,h,g.journey.flags)});
  }
  assert(tally.some(v=>v.speed>1.5));assert(tally.slice(-8).every(v=>v.speed<.09&&v.kind==='sugar'));
  const at={x:h.x,z:h.z};for(let i=0;i<12;i++)g.step(input());assert(Math.hypot(h.x-at.x,h.z-at.z)<.04);
  const saved=g.diary();assert(cold.load(saved));cold.start();
  assert(cold.journey.flags.includes(flag));assert.equal(surfaceAt(id,cold.state.hero,cold.journey.flags),'sugar');
  assert.equal(cold.journey.crystals,g.journey.crystals);write('earned-maple-sugar-wall-cold.json',cold.diary());
  console.log(JSON.stringify({wall:tally.at(-1),wallPeak:Math.max(...tally.map(v=>v.speed)),retreat:Math.hypot(h.x-at.x,h.z-at.z)}));
 }finally{cold.dispose();g.dispose();}
});
test('only genuine trade advances coating: earned matching before/after diaries, same physical location',()=>{
 const g=fresh(parse(other));try{
  assert.equal(g.journey.tradeStep,3);assert(!g.journey.flags.includes(flag));
  assert.equal(surfaceAt(id,start,g.journey.flags),'earth');
  assert.equal(g.state.context?.id,'trade');write('earned-maple-sugar-off-before-exchange.json',g.diary());
  const dry=fresh(g.diary());
  try{route(dry,start,.06);wait(dry,42);write('earned-maple-sugar-dry-bank.json',dry.diary());}finally{dry.dispose();}
  button(g,'interact');assert.equal(g.journey.tradeStep,4);assert(g.journey.flags.includes(flag));
  assert.equal(surfaceAt(id,start,g.journey.flags),'sugar');write('earned-maple-sugar-on-after-exchange.json',g.diary());route(g,start,.06);wait(g,42);write('earned-maple-sugar-coated-bank.json',g.diary());
 }finally{g.dispose();}
});
