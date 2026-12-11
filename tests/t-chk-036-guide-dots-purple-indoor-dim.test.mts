import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import test from 'node:test';
import type {IslandId} from '../src/islands/contract.ts';
import {ARCHIPELAGO,type WorldPoint} from '../src/islands/world.ts';
import {mouthAt,vestibuleEnd} from '../src/islands/world-data/bell-threshold.ts';
import {duskInlay} from '../src/scene/daylight-palette.ts';
import type {GameState} from '../src/game/contract.ts';
import type {Goal} from '../src/presentation/quest.ts';
import {chartPath,guideBeads,prepareGuide,spaceFor} from '../src/presentation/quest-path.ts';
import {
  beadIndoorWeight,
  GUIDE_DOT_OUTDOOR,
  GUIDE_DOT_PURPLE_INDOOR,
  guideDotAppearance,
  purpleIndoorWeight,
  stepIndoorDim,
  trailIndoorTarget,
} from '../src/presentation/quest-trail-dim.ts';
import {readTrail,setTrail} from '../src/presentation/trail-link.ts';
import {QuestPreference} from '../src/presentation/quest-preferences.ts';

function mockState(hero:WorldPoint,region:'sea'|'land'|'arena',island:IslandId):GameState{
  return {hero,journey:{region,island,flags:[]}} as unknown as GameState;
}

function relativeLuminance(hex:string):number{
  const clean=hex.replace('#','');
  const channels=[0,2,4].map(offset=>{
    const v=parseInt(clean.slice(offset,offset+2),16)/255;
    return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4;
  });
  return 0.2126*channels[0]+0.7152*channels[1]+0.0722*channels[2];
}

function contrastRatio(hexA:string,hexB:string):number{
  const a=relativeLuminance(hexA),b=relativeLuminance(hexB);
  const hi=Math.max(a,b),lo=Math.min(a,b);
  return (hi+0.05)/(lo+0.05);
}

test('T-CHK-036 positive: Purple Bell indoor dungeon rooms & bell-hall arena dim softly without glare while staying legible',()=>{
  const purpleRooms=ARCHIPELAGO['purple-bell'].rooms;
  const indoorLandRooms=purpleRooms.filter(room=>room.dungeon&&!room.arena);
  assert.ok(indoorLandRooms.length>=5,'expected purple-bell to contain multiple indoor land dungeon rooms');

  for(const room of indoorLandRooms){
    const w=purpleIndoorWeight('land','purple-bell',room.at);
    assert.ok(w>=0.95,`indoor room ${room.id} center should dim cleanly (got ${w})`);
  }

  // Bell-hall Boss arena runs in region='arena' on island='purple-bell'.
  assert.equal(purpleIndoorWeight('arena','purple-bell',{x:0,z:0}),1);
  assert.equal(trailIndoorTarget('arena','purple-bell',{x:0,z:0}),1);

  const outdoor=guideDotAppearance(0);
  const indoor=guideDotAppearance(1);

  assert.deepEqual(
    {
      lightHex:outdoor.lightHex,
      footingHex:outdoor.footingHex,
      lightOpacity:outdoor.lightOpacity,
      footingOpacity:outdoor.footingOpacity,
      emissiveWeight:outdoor.emissiveWeight,
    },
    GUIDE_DOT_OUTDOOR,
  );
  assert.deepEqual(
    {
      lightHex:indoor.lightHex,
      footingHex:indoor.footingHex,
      lightOpacity:indoor.lightOpacity,
      footingOpacity:indoor.footingOpacity,
      emissiveWeight:indoor.emissiveWeight,
    },
    GUIDE_DOT_PURPLE_INDOOR,
  );

  // Perceived emission drops substantially in dark dungeon (no glaring/overexposed white-out),
  // yet remains clearly visible over duskInlay dungeon floor and dark footing.
  const outLum=relativeLuminance(outdoor.lightHex)*outdoor.lightOpacity;
  const inLum=relativeLuminance(indoor.lightHex)*indoor.lightOpacity;
  const floorLum=relativeLuminance(duskInlay.walk);
  assert.ok(inLum<outLum*0.6,`indoor dot luminance (${inLum.toFixed(3)}) should drop meaningfully below outdoor (${outLum.toFixed(3)})`);
  assert.ok(inLum>floorLum*1.8,`indoor dot (${inLum.toFixed(3)}) must stay clearly brighter than dungeon floor (${floorLum.toFixed(3)})`);
  assert.ok(contrastRatio(indoor.lightHex,indoor.footingHex)>=4.0,'indoor light vs footing contrast must stay crisp');
  assert.ok(indoor.lightOpacity>=0.65&&indoor.lightOpacity<=0.88,'indoor opacity must be soft yet legible');
  assert.ok(indoor.emissiveWeight>=0.4&&indoor.emissiveWeight<=0.7,'indoor emissive weight must avoid overexposure');
});

test('T-CHK-036 positive: exiting Purple Bell dungeon to outdoor terrace/stairs smoothly restores full outdoor brightness',()=>{
  const outdoorRooms=ARCHIPELAGO['purple-bell'].rooms.filter(room=>!room.dungeon);
  assert.ok(outdoorRooms.length>=3,'expected purple-bell outdoor rooms');

  for(const room of outdoorRooms){
    const w=purpleIndoorWeight('land','purple-bell',room.at);
    assert.equal(w,0,`outdoor room ${room.id} on purple-bell must stay at full outdoor brightness`);
  }

  // Simulate stepping out of the dungeon into full sunlight over ~1.5s at 60fps.
  let dim=1;
  let maxDelta=0;
  for(let frame=0;frame<90;frame++){
    const next=stepIndoorDim(dim,0,1/60);
    assert.ok(next<=dim,'exiting indoor zone must decrease dim monotonically');
    maxDelta=Math.max(maxDelta,dim-next);
    dim=next;
  }
  assert.ok(maxDelta<0.15,'temporal recovery per frame must be smooth without sudden flash');
  assert.equal(dim,0,'outdoor brightness should converge cleanly back to 0 dim');
  assert.equal(guideDotAppearance(dim).lightHex,GUIDE_DOT_OUTDOOR.lightHex);
  assert.equal(guideDotAppearance(dim).lightOpacity,1);
});

test('T-CHK-036 smooth doorway transition: crossing carved-tunnel produces monotonic spatial & temporal interpolation without spikes',()=>{
  const samples:number[]=[];
  for(let t=-2.4;t<=2.6001;t+=0.1){
    const pt=mouthAt(t,0);
    samples.push(purpleIndoorWeight('land','purple-bell',pt));
  }

  assert.equal(samples[0],0,'well outside carved-tunnel must be 0');
  assert.equal(samples[samples.length-1],1,'inside vestibule beyond doorway must be 1');

  let maxSpatialStep=0;
  for(let i=1;i<samples.length;i++){
    const delta=samples[i]-samples[i-1];
    assert.ok(delta>=-1e-9,`doorway spatial weight must be monotonic entering dungeon at step ${i}`);
    maxSpatialStep=Math.max(maxSpatialStep,delta);
  }
  assert.ok(maxSpatialStep<0.12,`doorway spatial step (${maxSpatialStep.toFixed(4)}) must be smooth without abrupt jumps`);

  // Simulate walking into the doorway at 3 m/s (60fps) and settling inside vestibule.
  let dim=0;
  let maxTemporalStep=0;
  for(let frame=0;frame<160;frame++){
    const t=-2.4+Math.min(5.0,(frame/60)*3.0);
    const target=trailIndoorTarget('land','purple-bell',mouthAt(t,0));
    const next=stepIndoorDim(dim,target,1/60);
    maxTemporalStep=Math.max(maxTemporalStep,Math.abs(next-dim));
    assert.ok(next>=dim-1e-9,'walking into dungeon should brighten-to-dim monotonically');
    dim=next;
  }
  assert.equal(dim,1,'walking into vestibule should converge cleanly to 1');
  assert.ok(maxTemporalStep<0.06,`per-frame dim change (${maxTemporalStep.toFixed(4)}) must never jump abruptly`);

  // Walk back out through the doorway from settled indoor state.
  for(let frame=0;frame<160;frame++){
    const t=2.6-Math.min(5.0,(frame/60)*3.0);
    const target=trailIndoorTarget('land','purple-bell',mouthAt(t,0));
    const next=stepIndoorDim(dim,target,1/60);
    maxTemporalStep=Math.max(maxTemporalStep,Math.abs(next-dim));
    assert.ok(next<=dim+1e-9,'walking out of dungeon should dim-to-brighten monotonically');
    dim=next;
  }
  assert.equal(dim,0,'walking back outside should converge cleanly to 0');
  assert.ok(maxTemporalStep<0.06,'reverse doorway walk must remain smooth');

  // Real quest-path route spanning outdoor entrance -> carved-tunnel -> indoor vestibule:
  // indoor beads ahead are already softly dimmed even while hero is still outdoors.
  const start=mouthAt(-1.8,0);
  const state=mockState(start,'land','purple-bell');
  const goal:Goal={
    id:'enter-vestibule',
    title:'',
    instruction:'',
    island:'purple-bell',
    region:'land',
    target:{x:vestibuleEnd.x,z:vestibuleEnd.z},
    reach:0.8,
  };
  const env=spaceFor(state,goal);
  assert.ok(env,'purple-bell land plan space should exist');
  const line=prepareGuide(chartPath(start,goal.target!,0.7,env),env,0.69);
  const beads=guideBeads(line,start,0.69,18,env);
  assert.ok(beads.length>=4,'expected multiple beads spanning the purple-bell doorway');

  const weights=beads.map(pt=>beadIndoorWeight('land','purple-bell',pt,0));
  assert.equal(weights[0],0,'first outdoor bead near hero remains full outdoor brightness');
  assert.ok(weights[weights.length-1]>0.85,'beads inside vestibule are already softened before player enters');
  for(let i=1;i<weights.length;i++){
    assert.ok(weights[i]>=weights[i-1]-1e-9,'per-bead dim along entrance->vestibule route increases smoothly');
  }
});

test('T-CHK-036 negative guard: outdoor islands, lighthouse, sea, and non-purple arenas never get mistakenly dimmed',()=>{
  const outdoorIslands:IslandId[]=['morning-moss','moon-shell','red-maple','wind-lantern','lighthouse-center'];

  for(const island of outdoorIslands){
    for(const room of ARCHIPELAGO[island].rooms){
      assert.equal(
        purpleIndoorWeight('land',island,room.at),
        0,
        `${island}/${room.id} must never dim`,
      );
      assert.equal(
        beadIndoorWeight('land',island,room.at,0.85),
        0,
        `${island}/${room.id} bead weight must ignore stale dim and stay 0`,
      );
    }
    assert.equal(purpleIndoorWeight('arena',island,{x:0,z:0}),0,`${island} outdoor arena must never dim`);
    assert.equal(purpleIndoorWeight('sea',island,{x:0,z:0}),0,`${island} sea route must never dim`);
  }

  assert.equal(purpleIndoorWeight('sea','purple-bell',{x:0,z:0}),0,'sea route approaching purple-bell must stay bright');
});

test('T-CHK-036 negative guard: disabling guide toggle renders 0 dots indoors and outdoors with no residual state',()=>{
  const goal:Goal={
    id:'bell-route',
    title:'',
    instruction:'',
    island:'purple-bell',
    region:'land',
    target:{x:vestibuleEnd.x,z:vestibuleEnd.z},
    reach:0.8,
  };
  const indoorState=mockState(vestibuleEnd,'land','purple-bell');
  const outdoorState=mockState(mouthAt(-1.8,0),'land','purple-bell');

  // Turn off guide toggle via QuestPreference and sync to trail-link.
  const pref=new QuestPreference(null);
  assert.equal(pref.value.lights,true,'lights default to enabled');
  pref.toggleGuide(500);
  assert.equal(pref.value.lights,false,'lights toggle off cleanly');

  setTrail(indoorState,pref.value.lights,goal);
  setTrail(outdoorState,pref.value.lights,goal);
  assert.equal(readTrail(indoorState)?.enabled,false,'indoor trail link is disabled');
  assert.equal(readTrail(outdoorState)?.enabled,false,'outdoor trail link is disabled');

  // Verify QuestTrail.tsx hide() explicitly zeroes instance counts & indoorDim and resets checked cache.
  const source=readFileSync(resolve(import.meta.dirname,'../src/presentation/QuestTrail.tsx'),'utf8');
  assert.match(
    source,
    /const hide=\(\)=>\{base\.visible=glow\.visible=false;base\.count=glow\.count=0;base\.userData\.indoorDim=0;glow\.userData\.indoorDim=0;c\.checked=null;c\.points=\[\];c\.appliedDim=-1;\};/,
    'QuestTrail hide() must zero both visibility and instance count with no residual dim dots',
  );
  assert.match(
    source,
    /!req\?\.enabled/,
    'QuestTrail must gate rendering on req?.enabled before updating or drawing any instances',
  );
});
