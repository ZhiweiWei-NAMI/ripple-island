import {test} from 'node:test';
import a from 'node:assert/strict';import fs from 'node:fs';import {CampaignGame} from '../src/game/campaign.ts';import {readyPhysics} from '../src/game/physics.ts';import {input,button} from './route-tools.ts';import {MOON_TIDE_GATE,moonGateBlocks,moonPassOpen,siteOf,dist,surfaceAt} from '../src/islands/world.ts';
import {MOON_SLUICE_HIGH_NOTE,moonSluiceRattle} from '../src/game/moon-sluice-reject.ts';
await readyPhysics();
const old=JSON.parse(fs.readFileSync(new URL('./fixtures/earned-moon-before-sluice.json',import.meta.url),'utf8'));
const p=siteOf('moon-shell','puzzle');
function go(t){const g=new CampaignGame('low');g.start();a.ok(g.load(old));while(g.state.tick%220!==(220+t-1)%220)g.step(input());a.equal(g.state.context?.id,'puzzle');return g;}
test('real high tide inputs only rattle the handle, preserving the exact ebb opening boundary',()=>{
for(const t of [117,118,139,160,219,0]){
 const g=go(t);try{
 const s=g.state,h={x:s.hero.x,z:s.hero.z},j=g.journey,prior={c:j.crystals,m:{...j.materials},flags:[...j.flags],puzzles:{...j.puzzles}};
 button(g,'interact');a.equal(s.tick%220,t);
 const high=t>=118,opened=moonPassOpen(j.flags);a.equal(opened,!high);
 if(high){a.deepEqual([j.crystals,j.materials,j.flags,j.puzzles],[prior.c,prior.m,prior.flags,prior.puzzles]);
   a.ok(moonGateBlocks(MOON_TIDE_GATE.inside,.32,j.flags));a.ok(!s.events.some(e=>e.kind==='chest-rope'));a.equal(g.message,MOON_SLUICE_HIGH_NOTE);
   const swing=[],max=.224;
   for(let age=0;age<=23;age++){
    if(age)g.step(input());const angle=moonSluiceRattle(s);a.ok(Math.abs(angle)<=max+1e-8);
    a.ok(moonGateBlocks(MOON_TIDE_GATE.inside,.32,j.flags));a.equal(surfaceAt('moon-shell',p,j.flags),'shallows');a.deepEqual(j.flags,prior.flags);
    if([0,4,8,12,16,20].includes(age))swing.push(angle);
   }
   a.deepEqual(swing,[0,-.224,.117,-.047,.022,0]);console.log('high animation relative angle (radians)',t,swing);
   const exported=g.diary();a.ok(g.load(exported));a.equal(moonSluiceRattle(s),0,'cold load never replays a rejection');a.equal(moonPassOpen(g.journey.flags),false);
 }else{a.equal(moonSluiceRattle(s),0);a.equal(j.puzzles['moon-shell'],1);a.equal(s.events.filter(e=>e.kind==='chest-rope').length,1);}
 console.log({phase:t,dist:dist(h,p),h,open:opened,notice:g.message,wet:surfaceAt('moon-shell',p,j.flags)});
 }finally{g.dispose();}
}

const same=go(219);try{
 button(same,'interact');a.ok(!moonPassOpen(same.journey.flags));button(same,'interact');
 a.equal(same.state.tick%220,0);a.ok(moonPassOpen(same.journey.flags));a.equal(moonSluiceRattle(same.state),0);
 console.log('same player 219 refused and boundary E(0) solved without reimport');
}finally{same.dispose();}

});
