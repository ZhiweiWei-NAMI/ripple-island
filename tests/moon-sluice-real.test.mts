import test from 'node:test';import a from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';import {readyPhysics} from '../src/game/physics.ts';
import {input,button} from './route-tools.ts';
import {ARCHIPELAGO,moonPassOpen,moonGateBlocks,MOON_TIDE_GATE,surfaceAt} from '../src/islands/world.ts';
import {moonSluiceProgress,moonHandle,moonLeaf,moonDrain} from '../src/game/moon-sluice.ts';
import {islandVoice,moonDrainFoley} from '../src/fx/island-foley.ts';
await readyPhysics();
const original=JSON.parse(readFileSync(new URL('./fixtures/earned-moon-before-sluice.json',import.meta.url),'utf8'));
const site=ARCHIPELAGO['moon-shell'].sites.find(s=>s.kind==='puzzle')!;
test('true E from earned one-seal diary and a second high tide after cold import',()=>{
 const g=new CampaignGame('low'), cold=new CampaignGame('low');try{
 const s=g.state;g.start();a.ok(g.load(original));a.equal(s.context?.id,'puzzle');a.ok(!moonPassOpen(g.journey.flags));
 const wet=surfaceAt('moon-shell',site,g.journey.flags);while(s.tick%220!==38)g.step(input());
 const rev=g.saveRevision;button(g,'interact');a.equal(s.tick%220,39);a.ok(moonPassOpen(g.journey.flags));a.equal(g.journey.puzzles['moon-shell'],1);a.ok(g.saveRevision>rev);
 const open=s.events.filter(e=>e.tick===s.tick).map(e=>e.kind);const diary=JSON.parse(JSON.stringify(g.diary()));
 const receipt=s.events.find(e=>e.kind==='moon-sluice');a.ok(receipt);a.deepEqual([receipt.x,receipt.z],[site.x,site.z]);a.equal(moonDrainFoley(receipt,s),'moon_drain');
 let rows=[];for(let age=0;age<=54;age++){
   if(age)g.step(input());
   if([0,8,14,24,41,54].includes(age)){const p=moonSluiceProgress(s);rows.push([age,moonHandle(p)*180/Math.PI,moonLeaf(p)*180/Math.PI,moonDrain(p)]);}
 }
 console.log('real tick/handle degrees/gate degrees/water drain fraction',rows);
 a.deepEqual([rows[0][1]+0,rows[0][2],rows[0][3]],[0,0,0]);a.ok(rows[2][1]<-40&&rows[2][1]>-90&&rows[2][2]>0&&rows[2][2]<45);
 a.deepEqual(rows.at(-1),[54,-90,90,1]);const pcm=islandVoice('moon_drain',48000).channels[0];a.equal(pcm.length,45312);
 const rms=(lo,hi)=>Math.sqrt(pcm.subarray(lo*48000,hi*48000).reduce((v,x)=>v+x*x,0)/((hi-lo)*48000));let envelope=[rms(.12,.25),rms(.35,.55),rms(.82,.94)];a.ok(envelope[0]>envelope[1]&&envelope[1]>envelope[2]&&envelope[2]>.001);console.log('real offline water drain PCM RMS decay',envelope);
 while(s.tick%220!==130)g.step(input());
 a.ok(moonPassOpen(g.journey.flags));a.ok(!moonGateBlocks(MOON_TIDE_GATE.inside,.32,g.journey.flags));
 const high=surfaceAt('moon-shell',site,g.journey.flags);
 cold.start();a.ok(cold.load(diary));while(cold.state.tick%220!==146)cold.step(input());
 a.ok(moonPassOpen(cold.journey.flags));a.ok(!moonGateBlocks(MOON_TIDE_GATE.inside,.32,cold.journey.flags));
 a.equal(moonSluiceProgress(cold.state),1);a.equal(cold.state.events.filter(e=>e.kind==='moon-sluice').length,0);
 const coldHigh=surfaceAt('moon-shell',site,cold.journey.flags);
 const h=cold.state.hero,initial={x:h.x,z:h.z};let before=Infinity;
 for(let i=0;i<36;i++){const dx=site.x-h.x,dz=site.z-h.z,d=Math.hypot(dx,dz);before=Math.min(before,d);if(d<.16)break;
  cold.step(input({x:dx/d,z:dz/d}));a.equal(surfaceAt('moon-shell',h,cold.journey.flags),'earth');}
 a.ok(before<.16);a.ok(Math.hypot(h.x-initial.x,h.z-initial.z)>.62);console.log('cold high walked dry pool',before,Math.hypot(h.x-initial.x,h.z-initial.z),cold.state.tick%220);
 console.log(JSON.stringify({beforeTick:38,solvedTick:39,wet,open,high,coldHigh,context:s.context?.id,target:site,hero:s.hero.x+','+s.hero.z,revisionBefore:rev,revisionAfter:g.saveRevision}));
 a.equal(wet,'shallows');a.equal(high,'earth');a.equal(coldHigh,'earth');a.ok(open.includes('moon-sluice'));button(g,'interact');a.equal(s.events.filter(e=>e.kind==='moon-sluice').length,1);
 }finally{g.dispose();cold.dispose();}
});
