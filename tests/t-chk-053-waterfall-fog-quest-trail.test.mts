import assert from 'node:assert/strict';
import test from 'node:test';
import {CampaignGame} from '../src/game/campaign.ts';
import {WORLD} from '../src/game/contract.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {ARCHIPELAGO,dist,roomAt,siteOf,walkable,type WorldPoint} from '../src/islands/world.ts';
import {objective,WalkNotes} from '../src/presentation/quest.ts';
import {chartPath,guideBeads,prepareGuide,spaceFor} from '../src/presentation/quest-path.ts';
import {button,fight,goSite,input,route} from './route-tools.ts';

const isle='morning-moss',flag='puzzle:'+isle;
await readyPhysics();
test('an earned Wind hit redirects the real Moss optional ground guide through the former fog to the coffer',()=>{
 const g=new CampaignGame('low'),notes=new WalkNotes();
 const board=ARCHIPELAGO[isle],mist=board.rooms.find(r=>r.id==='mist')!,cove=board.rooms.find(r=>r.id==='cove')!;
 const knot=siteOf(isle,'puzzle')!,coffer=siteOf(isle,'chest')!;
 const dot=(p:WorldPoint)=>(p.x-knot.x)*(cove.at.x-knot.x)+(p.z-knot.z)*(cove.at.z-knot.z);
 const still=(n:number)=>{for(let t=0;t<n;t++)g.step(input());};
 const trail=()=>{
  const goal=objective(g.state,'keys',notes,'secret')!;
  assert.ok(goal.target);
  const env=spaceFor(g.state,goal);assert.ok(env);
  const path=chartPath(g.state.hero,goal.target,goal.reach!*.84,env);
  const beads=guideBeads(prepareGuide(path,env,.69),g.state.hero,.69,18,env);
  return {goal,beads};
 };
 const stand={x:-2.85,z:-9.27};
 const swingToward=(p:WorldPoint)=>{
  const h=g.state.hero,n=dist(h,p),t=g.state.tick;
  g.step(input({x:(p.x-h.x)/n,z:(p.z-h.z)/n}));
  for(let i=0;i<3;i++){button(g,'attack');still(45);}
  return g.state.events.filter(e=>e.tick>t&&e.kind.startsWith('wind-'));
 };
 try{
  g.start();goSite(g,'boss');button(g,'interact');fight(g);still(48);
  route(g,WORLD.arena.reward,.36);button(g,'interact');
  assert.deepEqual(g.journey.keys,[isle]);assert.ok(g.journey.skills.includes('wind'));
  route(g,WORLD.arena.exit,.35);button(g,'interact');assert.equal(g.journey.region,'land');
  route(g,{x:.36,z:-6.70},.025);still(6);
  const wide=swingToward({x:1.80,z:-5.95});
  assert.ok(wide.some(e=>e.kind==='wind-release'));
  assert.ok(!wide.some(e=>e.kind==='wind-contact'));assert.ok(!g.journey.flags.includes(flag));
  route(g,mist.at,.14);still(8);
  const pre=trail();assert.equal(pre.goal.id,'side:puzzle:'+isle);
  assert.ok(pre.beads.length>1);
  assert.ok(dist(pre.beads.at(-1)!,knot)<=knot.reach);
  assert.ok(pre.beads.every(p=>roomAt(isle,p)!==cove.label));
  route(g,stand,.025);still(6);
  const crystals=g.journey.crystals;
  const aimed=swingToward(knot);
  assert.equal(aimed.filter(e=>e.kind==='wind-contact'&&e.targetId===flag).length,1);
  assert.ok(g.journey.flags.includes(flag));assert.ok(!g.journey.flags.includes('chest:'+isle));
  for(const [origin,p] of [['mist',mist.at],['approach',stand]] as const){
   route(g,p,.14);still(8);
   const {goal,beads}=trail();
   assert.equal(goal.id,'side:'+isle+':chest');assert.ok(beads.length>=5);
   const start=g.state.hero,end=beads.at(-1)!;
   assert.ok(dot(start)<0&&dot(end)>0);
   assert.equal(roomAt(isle,end),cove.label);assert.ok(dist(end,coffer)<=coffer.reach);
   const chain=[start,...beads];let max=0;
   for(let i=1;i<chain.length;i++){
    const a=chain[i-1],b=chain[i],d=dist(a,b),n=Math.max(1,Math.ceil(d/.008));
    max=Math.max(d,max);assert.ok(d<=.70,origin+' gap '+d);
    for(let k=0;k<=n;k++){
     const t=k/n;assert.ok(walkable(isle,{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},.32,g.journey.flags),origin+' blocked chord');
    }
   }
   console.log(JSON.stringify({origin,beads:beads.length,maxChord:max,endDistance:dist(end,coffer)}));
  }
  assert.equal(g.journey.crystals,crystals);
 }finally{g.dispose();}
});
