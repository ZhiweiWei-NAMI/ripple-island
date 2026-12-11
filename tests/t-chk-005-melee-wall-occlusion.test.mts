import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {WORLD,type Feedback,type V2} from '../src/game/contract.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {coverNib} from '../src/fx/cover-nib.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();
const tape=JSON.parse(readFileSync(new URL('./fixtures/ordinary-combo-replays.json',import.meta.url),'utf8')).rock;
const rock=WORLD.arena.covers.find(c=>c.id==='slate-north')!;
function horizontalClearance(a:V2,b:V2){
  const dx=b.x-a.x,dz=b.z-a.z,length=dx*dx+dz*dz;
  const u=length?Math.max(0,Math.min(1,((rock.x-a.x)*dx+(rock.z-a.z)*dz)/length)):0;
  return Math.hypot(a.x+dx*u-rock.x,a.z+dz*u-rock.z)-rock.r;
}
type Capture={e:Feedback;rel:number;centres:number};
function playRockGate(walkX:number,walkZ:number,beats:number){
  const g=new CampaignGame('low');
  try{
    assert.ok(g.load(tape.book));g.start();assert.equal(g.state.context?.id,tape.gate);button(g,'interact');
    const s=g.state,foe=s.boss!;assert.equal(foe.id,'bubble-shell');
    assert.equal(g.journey.region,'arena');assert.equal(g.journey.encounter,'field');
    const before=foe.hp,start=s.tick,seen=new Set<number>(),taken:Capture[]=[];
    let flash=0,hold=0,i=0,prior=false;
    for(let t=1;t<=tape.length;t++){
      if(tape.inputChanges[i+1]?.[0]===t)i++;
      let [,x,z,held]=tape.inputChanges[i];
      // Only normal movement between the completed approach and J is changed.
      if(t>=93&&t<93+beats){x=walkX;z=walkZ;}
      const mag=Math.max(1,Math.hypot(x,z));
      g.step(input({x:x/mag,z:z/mag,heldAttack:!!held,edges:held&&!prior?new Set(['attack']):new Set()}));
      prior=!!held;flash=Math.max(flash,foe.hitFlash);hold=Math.max(hold,foe.poseHold);
      for(const e of s.events)if(e.epoch===s.epoch&&e.tick>start&&!seen.has(e.id)){
        seen.add(e.id);taken.push({e,rel:e.tick-start,centres:horizontalClearance(s.hero,foe)});
      }
    }
    return {taken,before,after:foe.hp,flash,hold};
  }finally{g.dispose();}
}
const contacts=(r:ReturnType<typeof playRockGate>,kind:Feedback['kind'])=>r.taken.filter(({e})=>e.source==='hero'&&e.kind===kind);
test('T-CHK-005 | a real obstructed Moon cut leaves only the stone tap, with zero body damage or hit reaction',()=>{
  for(const [x,z,n,centresThrough] of [[0,0,0,false],[1,-1,7,true]] as const){
    const r=playRockGate(x,z,n),swings=contacts(r,'swing'),stone=contacts(r,'blade-cover');
    assert.equal(swings.length,1);assert.equal(stone.length,1);
    const {e,rel,centres}=stone[0];
    assert.equal(rel,140);assert.equal(e.targetId,rock.id);assert.equal(e.target,'world');
    assert.equal(e.bladeActionId,swings[0].e.bladeActionId);assert.equal(e.bladeContactAge,6);
    assert.equal(coverNib(e),'blade-stone');assert.ok(Math.abs(Math.hypot(e.x-rock.x,e.z-rock.z)-rock.r)<1e-4);
    assert.ok(centresThrough?centres<-.01:centres>.03); // route diagnostic, not a hit rule
    assert.equal(r.before,28);assert.equal(r.after,r.before);
    assert.equal(r.flash,0);assert.equal(r.hold,0);
    assert.ok(!r.taken.some(({e})=>e.source==='hero'&&(
      e.kind==='hit'||e.kind==='interrupt'||e.kind==='wind-contact'||e.kind==='ember-contact'||
      (!!e.health&&e.health.after<e.health.before))));
  }
});
test('T-CHK-005 | a real side step exposes the target to J before that same blade later taps the stone',()=>{
  for(const [x,z,n,rockBeat] of [[1,0,10,141],[1,1,6,142]] as const){
    const r=playRockGate(x,z,n),hit=contacts(r,'hit'),stone=contacts(r,'blade-cover'),swing=contacts(r,'swing');
    assert.equal(hit.length,1);assert.equal(stone.length,1);assert.equal(swing.length,1);
    const cut=hit[0].e,tap=stone[0].e;
    assert.equal(hit[0].rel,140);assert.equal(cut.targetId,'bubble-shell');
    assert.deepEqual(cut.health,{owner:'bubble-shell',before:28,after:19});
    assert.equal(r.after,19);assert.equal(cut.bladeContactAge,6);assert.ok(cut.bladeHilt);
    // Both endpoints are from the accepted in-game blade/material contact, not the character roots.
    assert.ok(horizontalClearance(cut.bladeHilt,cut)>.06);
    assert.equal(rockBeat,stone[0].rel);assert.equal(tap.targetId,rock.id);assert.equal(coverNib(tap),'blade-stone');
    assert.equal(cut.bladeActionId,swing[0].e.bladeActionId);assert.equal(cut.bladeActionId,tap.bladeActionId);
  }
});
