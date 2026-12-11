import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {WORLD} from '../src/game/contract.ts';
import {readyPhysics,len} from '../src/game/physics.ts';
import {parseDiary} from '../src/game/save.ts';
import {readReceipt} from '../src/game/pickup-receipt.ts';
import {setActorVisualChoices} from '../src/actors/visualChoices.ts';
import {selectedLanternStory} from '../src/game/story-surfaces.ts';
import {GLIDE_RINGS,siteOf} from '../src/islands/world.ts';
import {createSealLessonReader} from '../src/presentation/ember-lesson-gate.ts';
import {PICKUP_HOLD_MS,PICKUP_FLIGHT_MS} from '../src/presentation/pickup-flow.ts';
import {learnedAction} from '../src/presentation/learned-action.ts';
import {WalkNotes,objective,WIND_GLIDE_GOAL} from '../src/presentation/quest.ts';
import {pocketGoalTitle} from '../src/presentation/quest-pocket-title.ts';
import {chartPath,spaceFor} from '../src/presentation/quest-path.ts';
import {button,fight,goSite,input,route} from './route-tools.ts';

// Use exactly the title's default 4-seal cast and its skinned contact decisions.
const hook=registerHooks({resolve(spec,ctx,next){
 if(!spec.startsWith('.'))return next(spec,ctx);
 const env=spec.endsWith('.json')?{...ctx,importAttributes:{...ctx.importAttributes,type:'json'}}:ctx;
 try{const r=next(spec,env);return spec.endsWith('.json')?{...r,importAttributes:{type:'json'}}:r;}
 catch(e){if(!/\.[a-z0-9]+$/i.test(spec))for(const suffix of ['.ts','/index.ts'])try{return next(spec+suffix,env);}catch{}throw e;}
}});
await import('../src/actors/localVisualPacks.ts');hook.deregister();
await readyPhysics();
const original=JSON.parse(readFileSync(new URL('./fixtures/earned-four-seal-lantern-gate.json',import.meta.url),'utf8'));
const delay=Math.ceil((PICKUP_HOLD_MS+PICKUP_FLIGHT_MS)*60/1000)+1, notes=new WalkNotes();
const steps=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};

test('four earned seals → real 170 HP keeper → one fifth-seal lesson → cliff launch → first lighthouse landing',t=>{
 const g=new CampaignGame('low');
 try{
  assert.ok(g.load(original));g.start();setActorVisualChoices(g,null,{unlocked:false});
  const s=g.state,j=g.journey,lesson=createSealLessonReader(s),q=(mode:'keys'|'touch'|'pad'='keys')=>objective(s,mode,notes)!;
  assert.equal(j.keys.length,4);assert.equal(j.skills.includes('glide'),false);assert.equal(s.context?.id,'boss');assert.equal(lesson(),null);
  button(g,'interact');assert.equal(s.boss?.hp,170);assert.ok(selectedLanternStory(s));fight(g);
  assert.equal(s.boss?.hp,0);assert.equal(lesson(),null);assert.equal(j.keys.length,4);assert.equal(q().id,'claim:wind-lantern');
  const dead=s.tick,cash=j.crystals;
  steps(g,49);route(g,WORLD.arena.reward,.28);assert.equal(s.context?.id,'reward');assert.equal(lesson(),null);
  const rev=g.saveRevision;button(g,'interact');const claim=s.tick;
  assert.equal(g.saveRevision,rev+1);
  assert.deepEqual(j.keys,[...original.journey.keys,'wind-lantern']);assert.deepEqual(j.skills,[...original.journey.skills,'glide']);
  assert.equal(j.crystals,cash+8);assert.deepEqual(readReceipt(s)?.lines,[{item:{kind:'seal',island:'wind-lantern'},quantity:1},{item:{kind:'crystal'},quantity:8}]);
  assert.equal(q().title,WIND_GLIDE_GOAL);assert.deepEqual(q().target,WORLD.arena.exit);assert.match(q().instruction,/西侧双灯/);
  assert.match(learnedAction('glide','keys',j),/峭壁起飞台或船上.*长按.*K.*展伞起飞/);
  const touch=learnedAction('glide','touch',j);assert.match(touch,/峭壁起飞台长按「闪 \/ 滑」.*船上长按「起飞」/);assert.doesNotMatch(touch,/\bK\b|空格/);
  const replay=parseDiary(JSON.stringify(g.diary()));assert.ok(replay);const reload=new CampaignGame('low');
  try{
   assert.ok(reload.load(replay));reload.start();const noReplay=createSealLessonReader(reload.state);steps(reload,delay+5);
   assert.equal(noReplay(),null);assert.equal(readReceipt(reload.state),null);
   assert.deepEqual([reload.journey.keys,reload.journey.skills,reload.journey.crystals],[j.keys,j.skills,j.crystals]);
   assert.equal(objective(reload.state,'keys',notes)?.id,'wind-lantern:updraft');
  }finally{reload.dispose();}
  assert.equal(lesson(),null);g.pause(true);steps(g,delay+1);assert.equal(s.tick,claim);assert.equal(lesson(),null);g.pause(false);
  steps(g,delay-1);assert.equal(lesson(),null);g.step(input());assert.equal(lesson(),'glide');const unfolded=s.tick;
  assert.equal(lesson(),null);button(g,'interact');assert.equal(lesson(),null);assert.equal(j.crystals,cash+8);
  route(g,WORLD.arena.exit,.32);button(g,'interact');assert.equal(j.region,'land');
  const pad=siteOf('wind-lantern','updraft')!,next=q();
  assert.equal(next.id,'wind-lantern:updraft');assert.equal(next.title,WIND_GLIDE_GOAL);assert.deepEqual(next.target,pad);
  assert.match(pocketGoalTitle(q('touch')), /起飞.*灯塔/);
  assert.notEqual(objective(s,'touch',notes,'secret')?.id,next.id,'a deliberately selected side quest remains selected');
  const groundPath=chartPath(s.hero,pad,pad.reach,spaceFor(s,next)!);assert.ok(groundPath.length>=2);assert.ok(len(groundPath.at(-1)!,pad)<=pad.reach);
  goSite(g,'updraft');assert.equal(s.context?.id,'updraft');assert.match(q('touch').instruction,/长按「闪 \/ 滑」/);
  for(let n=0;n<11;n++)g.step(input({heldDodge:true,edges:n?new Set():new Set(['dodge'])}));assert.equal(j.travel,'foot');
  g.step(input({heldDodge:true}));assert.equal(j.travel,'glide');
  const takeoff=s.tick,nearSource=s.hero;const far=siteOf('lighthouse-center','updraft')!;let idx=0,windNudges=0;
  for(let n=0;n<650&&j.gliding;n++){
   const aim=GLIDE_RINGS[idx]??far,d=len(s.hero,aim);
   if(d<(idx<3?.45:1.15)){
    if(idx<3){idx++;continue;}
    assert.equal(s.context?.detail,'中心灯塔');assert.match(q('touch').instruction,/落岸/);button(g,'interact');break;
   }
   g.step(input({x:(aim.x-nearSource.x)/d,z:(aim.z-nearSource.z)/d}));
   if(s.context?.id==='land-glide'&&s.context.detail==='风灯岛'){
    windNudges++;assert.equal(q('touch').title,'滑翔前往中心灯塔','do not tell the player to land back on the launch island');
   }
  }
  assert.ok(windNudges>0);assert.equal(j.island,'lighthouse-center');assert.equal(j.travel,'foot');assert.equal(q().id,'lighthouse-center:lighthouse');
  assert.equal(j.ending,'unlit');assert.equal(j.flags.includes('beacon-lit'),false);assert.equal(j.crystals,cash+8);assert.equal(lesson(),null);
  t.diagnostic(JSON.stringify({dead,claim,unfolded,takeoff,landing:s.tick,cashBefore:cash,cashAfter:j.crystals,groundWaypoints:groundPath.length,sourceLandingPromptsIgnored:windNudges}));
 }finally{g.dispose();}
});
