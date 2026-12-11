import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {ARCHIPELAGO,moonPassOpen,siteOf} from '../src/islands/world.ts';
import {MOON_SLUICE_FRAMES,moonSluiceProgress} from '../src/game/moon-sluice.ts';
import {
 MOON_BASIN_GROUND_Y,
 MOON_FLOAT_DRY_Y,
 MOON_FLOAT_HIGH_Y,
 MOON_FLOAT_LOW_Y,
 MOON_PERIODIC_MAX_SLOPE_PER_TICK,
 MOON_THROAT_DRY_Y,
 MOON_THROAT_HIGH_Y,
 MOON_THROAT_LOW_Y,
 MOON_TIDE_EBB_TICKS,
 MOON_TIDE_PERIOD,
 MOON_WATER_DRY_OFFSET,
 MOON_WATER_HIGH_OFFSET,
 MOON_WATER_LOW_OFFSET,
 moonPeriodicTide,
 moonPeriodicTideSlope,
 moonThroatWaterOffset,
 moonTideFloatY,
 moonTideSample,
 moonTideWaterLevel,
 moonTideWaterOffset,
} from '../src/game/moon-tide.ts';
import {moonWadeSpeed,moonWaterDepth} from '../src/game/moon-wade.ts';
import {readSubtickAlpha} from '../src/game/scheduler.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();

const beforeSluiceDiary=JSON.parse(
 readFileSync(new URL('./fixtures/earned-moon-before-sluice.json',import.meta.url),'utf8'),
);
const puzzleSite=siteOf('moon-shell','puzzle')!;
const poolCenter={x:puzzleSite.x+0.29,z:puzzleSite.z+0.35};

const WATER_SPAN=MOON_WATER_HIGH_OFFSET-MOON_WATER_LOW_OFFSET;
const FLOAT_SPAN=MOON_FLOAT_HIGH_Y-MOON_FLOAT_LOW_Y;
const THROAT_SPAN=MOON_THROAT_HIGH_Y-MOON_THROAT_LOW_Y;

// Strict analytical C1 derivative ceilings per tick (+2% floating-point safety margin).
const MAX_PERIODIC_WATER_DY=WATER_SPAN*MOON_PERIODIC_MAX_SLOPE_PER_TICK*1.02;
const MAX_PERIODIC_FLOAT_DY=FLOAT_SPAN*MOON_PERIODIC_MAX_SLOPE_PER_TICK*1.02;
const MAX_PERIODIC_THROAT_DY=THROAT_SPAN*MOON_PERIODIC_MAX_SLOPE_PER_TICK*1.02;

test('T-CHK-061: 220-tick periodic tide curve is C1 smooth across 1320+ consecutive ticks (6 full cycles) with zero boundary jumps',()=>{
 const g=new CampaignGame('low');
 try{
  g.start();
  assert.ok(g.load(beforeSluiceDiary));
  assert.equal(ARCHIPELAGO['moon-shell'].rooms.find(r=>r.id==='tide-maze')?.id,'tide-maze');

  // Verify analytical C1 derivative continuity and exact periodic wrap at 117->118 and 219->0.
  const eps=1e-5;
  for(let tau=0;tau<MOON_TIDE_PERIOD;tau++){
   const numericSlope=(moonPeriodicTide(tau+eps)-moonPeriodicTide(tau-eps))/(2*eps);
   const analyticSlope=moonPeriodicTideSlope(tau);
   assert.ok(
    Math.abs(numericSlope-analyticSlope)<1e-8,
    `C1 derivative mismatch at tau=${tau}: numeric=${numericSlope}, analytic=${analyticSlope}`,
   );
   if(tau>0&&tau<MOON_TIDE_EBB_TICKS){
    assert.ok(moonPeriodicTide(tau)<0.5,`ebb phase tau=${tau} must remain below mid-water 0.5`);
   }else if(tau>MOON_TIDE_EBB_TICKS){
    assert.ok(moonPeriodicTide(tau)>0.5,`flood phase tau=${tau} must remain above mid-water 0.5`);
   }
  }
  assert.ok(Math.abs(moonPeriodicTide(0)-moonPeriodicTide(MOON_TIDE_PERIOD))<1e-14);
  assert.ok(Math.abs(moonPeriodicTideSlope(0)-moonPeriodicTideSlope(MOON_TIDE_PERIOD))<1e-14);
  // Explicit modulo wrap 219 -> 0 check:
  const wrapDy=Math.abs(moonPeriodicTide(0)-moonPeriodicTide(219));
  assert.ok(wrapDy<=MOON_PERIODIC_MAX_SLOPE_PER_TICK*1.02,`219->0 wrap jump=${wrapDy}`);

  // Step 1320 consecutive real simulation ticks (6 full 220-tick cycles).
  const totalTicks=1320;
  const waterY:number[]=[];
  const floatY:number[]=[];
  const throatY:number[]=[];
  const wadeDepth:number[]=[];
  const phases:number[]=[];

  for(let i=0;i<=totalTicks;i++){
   if(i>0)g.step(input());
   const s=g.state;
   const sample=moonTideSample(s,0);
   assert.equal(sample.drained,false);
   assert.equal(sample.drain,0);
   waterY.push(sample.worldWaterY);
   floatY.push(sample.floatY);
   throatY.push(sample.throatMeshY);
   wadeDepth.push(moonWaterDepth(s,poolCenter,0));
   phases.push(s.tick%MOON_TIDE_PERIOD);
  }

  let maxWaterDy=0,maxWaterD2y=0;
  let maxFloatDy=0,maxFloatD2y=0;
  let maxThroatDy=0,maxThroatD2y=0;
  let maxWadeDy=0;
  let ebbToFloodCount=0,floodToEbbCount=0;

  for(let i=1;i<waterY.length;i++){
   const dyW=Math.abs(waterY[i]-waterY[i-1]);
   const dyF=Math.abs(floatY[i]-floatY[i-1]);
   const dyT=Math.abs(throatY[i]-throatY[i-1]);
   const dyD=Math.abs(wadeDepth[i]-wadeDepth[i-1]);
   maxWaterDy=Math.max(maxWaterDy,dyW);
   maxFloatDy=Math.max(maxFloatDy,dyF);
   maxThroatDy=Math.max(maxThroatDy,dyT);
   maxWadeDy=Math.max(maxWadeDy,dyD);

   if(phases[i-1]===117&&phases[i]===118){
    ebbToFloodCount++;
    assert.ok(dyW<=MAX_PERIODIC_WATER_DY,`117->118 water jump=${dyW}`);
    assert.ok(dyF<=MAX_PERIODIC_FLOAT_DY,`117->118 float jump=${dyF}`);
    assert.ok(dyD<0.01,`117->118 wade depth jump=${dyD}`);
   }
   if(phases[i-1]===219&&phases[i]===0){
    floodToEbbCount++;
    assert.ok(dyW<=MAX_PERIODIC_WATER_DY,`219->0 water jump=${dyW}`);
    assert.ok(dyF<=MAX_PERIODIC_FLOAT_DY,`219->0 float jump=${dyF}`);
    assert.ok(dyD<0.01,`219->0 wade depth jump=${dyD}`);
   }

   if(i>=2){
    const d2W=Math.abs(waterY[i]-2*waterY[i-1]+waterY[i-2]);
    const d2F=Math.abs(floatY[i]-2*floatY[i-1]+floatY[i-2]);
    const d2T=Math.abs(throatY[i]-2*throatY[i-1]+throatY[i-2]);
    maxWaterD2y=Math.max(maxWaterD2y,d2W);
    maxFloatD2y=Math.max(maxFloatD2y,d2F);
    maxThroatD2y=Math.max(maxThroatD2y,d2T);
   }
  }

  assert.equal(ebbToFloodCount,6,'must traverse 6 ebb->flood 117->118 boundaries');
  assert.equal(floodToEbbCount,6,'must traverse 6 flood->ebb 219->0 wrap boundaries');
  assert.ok(maxWaterDy<=MAX_PERIODIC_WATER_DY,`maxWaterDy=${maxWaterDy} exceeded ${MAX_PERIODIC_WATER_DY}`);
  assert.ok(maxFloatDy<=MAX_PERIODIC_FLOAT_DY,`maxFloatDy=${maxFloatDy} exceeded ${MAX_PERIODIC_FLOAT_DY}`);
  assert.ok(maxThroatDy<=MAX_PERIODIC_THROAT_DY,`maxThroatDy=${maxThroatDy} exceeded ${MAX_PERIODIC_THROAT_DY}`);
  assert.ok(maxWaterD2y<0.00003,`second difference maxWaterD2y=${maxWaterD2y} indicates C1 kink`);
  assert.ok(maxFloatD2y<0.00030,`second difference maxFloatD2y=${maxFloatD2y} indicates C1 kink`);
  assert.ok(maxThroatD2y<0.00002,`second difference maxThroatD2y=${maxThroatD2y} indicates C1 kink`);
  assert.ok(maxWadeDy<0.05,`wade depth per-tick delta=${maxWadeDy} must be smooth (no 0->1 step)`);

  // Verify full low/high water dynamic range is faithfully achieved.
  const minW=Math.min(...waterY)-MOON_BASIN_GROUND_Y;
  const maxW=Math.max(...waterY)-MOON_BASIN_GROUND_Y;
  assert.ok(Math.abs(minW-MOON_WATER_LOW_OFFSET)<1e-4,`min water offset=${minW}`);
  assert.ok(Math.abs(maxW-MOON_WATER_HIGH_OFFSET)<1e-4,`max water offset=${maxW}`);
  assert.ok(Math.abs(Math.min(...floatY)-MOON_FLOAT_LOW_Y)<1e-3);
  assert.ok(Math.abs(Math.max(...floatY)-MOON_FLOAT_HIGH_Y)<1e-3);
 }finally{
  g.dispose();
 }
});

test('T-CHK-061: sub-tick alpha render interpolation across 5500+ sub-frames (5 cycles x 5 sub-steps) eliminates inter-tick staircase steps',()=>{
 const g=new CampaignGame('low');
 try{
  g.start();
  assert.ok(g.load(beforeSluiceDiary));
  // Unattached or paused state returns alpha = 0 safely.
  assert.equal(readSubtickAlpha(g.state),0);
  g.pause(true);
  assert.equal(readSubtickAlpha(g.state),0);
  g.pause(false);

  const subSteps=5; // alpha = 0, 0.2, 0.4, 0.6, 0.8 -> dt = 0.2 tick
  const dt=1/subSteps;
  const subWater:number[]=[];
  const subFloat:number[]=[];

  for(let step=0;step<1100;step++){
   if(step>0)g.step(input());
   for(let k=0;k<subSteps;k++){
    const alpha=k*dt;
    subWater.push(moonTideWaterLevel(g.state,alpha));
    subFloat.push(moonTideFloatY(g.state,alpha));
   }
   // Endpoint consistency: tick + alpha=1.0 must match (tick+1) + alpha=0.0 to machine precision.
   const endWater=moonTideWaterLevel(g.state,1);
   const nextPreview=MOON_BASIN_GROUND_Y+MOON_WATER_LOW_OFFSET+WATER_SPAN*moonPeriodicTide(g.state.tick+1,0);
   assert.ok(Math.abs(endWater-nextPreview)<1e-13,`alpha=1 seam mismatch at tick=${g.state.tick}`);
  }

  let maxSubWaterDy=0,maxSubWaterD2y=0;
  let maxSubFloatDy=0,maxSubFloatD2y=0;
  for(let i=1;i<subWater.length;i++){
   maxSubWaterDy=Math.max(maxSubWaterDy,Math.abs(subWater[i]-subWater[i-1]));
   maxSubFloatDy=Math.max(maxSubFloatDy,Math.abs(subFloat[i]-subFloat[i-1]));
   if(i>=2){
    maxSubWaterD2y=Math.max(maxSubWaterD2y,Math.abs(subWater[i]-2*subWater[i-1]+subWater[i-2]));
    maxSubFloatD2y=Math.max(maxSubFloatD2y,Math.abs(subFloat[i]-2*subFloat[i-1]+subFloat[i-2]));
   }
  }

  assert.equal(subWater.length,5500);
  assert.ok(
   maxSubWaterDy<=MAX_PERIODIC_WATER_DY*dt*1.03,
   `sub-frame maxSubWaterDy=${maxSubWaterDy} exceeded sub-tick bound ${MAX_PERIODIC_WATER_DY*dt*1.03}`,
  );
  assert.ok(
   maxSubFloatDy<=MAX_PERIODIC_FLOAT_DY*dt*1.03,
   `sub-frame maxSubFloatDy=${maxSubFloatDy} exceeded sub-tick bound ${MAX_PERIODIC_FLOAT_DY*dt*1.03}`,
  );
  assert.ok(maxSubWaterD2y<2e-6,`sub-frame second difference maxSubWaterD2y=${maxSubWaterD2y}`);
  assert.ok(maxSubFloatD2y<2e-5,`sub-frame second difference maxSubFloatD2y=${maxSubFloatD2y}`);
 }finally{
  g.dispose();
 }
});

test('T-CHK-061: pulling sluice across ebb phases smoothly damps water to dry baseline without single-frame jump and holds zero ripple for 5+ cycles',()=>{
 // Test pull instants across the entire ebb window: flood->ebb entry (0), early ebb (11, 39),
 // lowest ebb trough (63), rising ebb (95), and final ebb boundary tick (117).
 for(const pullPhase of [0,11,39,63,95,117]){
  const g=new CampaignGame('low');
  try{
   g.start();
   assert.ok(g.load(beforeSluiceDiary));
   const s=g.state;
   const preTarget=(MOON_TIDE_PERIOD+pullPhase-1)%MOON_TIDE_PERIOD;
   while(s.tick%MOON_TIDE_PERIOD!==preTarget)g.step(input());

   const beforePullWater=moonTideWaterOffset(s,0);
   const beforePullFloat=moonTideFloatY(s,0);
   const beforePullThroat=moonThroatWaterOffset(s,0);
   assert.ok(beforePullWater>=MOON_WATER_LOW_OFFSET-1e-6,'pre-pull water must be above dry baseline');

   // Pull the sluice gate on `pullPhase`.
   button(g,'interact');
   assert.equal(s.tick%MOON_TIDE_PERIOD,pullPhase);
   assert.ok(moonPassOpen(g.journey.flags),`ebb phase ${pullPhase} must open sluice`);

   const atPull=moonTideSample(s,0);
   assert.equal(atPull.drained,false,'must not vanish in a single frame on pull tick');
   assert.ok(
    atPull.waterOffset>=MOON_WATER_LOW_OFFSET-1e-6,
    `phase=${pullPhase}: waterOffset=${atPull.waterOffset} jumped to dry baseline on pull tick`,
   );
   assert.ok(
    Math.abs(atPull.waterOffset-beforePullWater)<=MAX_PERIODIC_WATER_DY,
    `phase=${pullPhase}: pull-instant water jump=${Math.abs(atPull.waterOffset-beforePullWater)}`,
   );
   assert.ok(
    Math.abs(atPull.floatY-beforePullFloat)<=MAX_PERIODIC_FLOAT_DY,
    `phase=${pullPhase}: pull-instant float jump=${Math.abs(atPull.floatY-beforePullFloat)}`,
   );
   assert.ok(
    Math.abs(atPull.throatMeshY-beforePullThroat)<=MAX_PERIODIC_THROAT_DY,
    `phase=${pullPhase}: pull-instant throat jump=${Math.abs(atPull.throatMeshY-beforePullThroat)}`,
   );

   // Trace every quarter-tick sub-frame across the 54-tick drainage window plus settle ticks.
   const subAlphas=[0,0.25,0.5,0.75];
   const traceWater:number[]=[moonTideWaterOffset({
    ...s,
    tick:s.tick-1,
    journey:{...g.journey,flags:g.journey.flags.filter(f=>f!=='puzzle:moon-shell')},
    events:[],
   },0.75)];
   const traceFloat:number[]=[];
   let prevWater=atPull.waterOffset;
   let prevFloat=atPull.floatY;
   let prevThroat=atPull.throatMeshY;

   for(let age=0;age<=MOON_SLUICE_FRAMES+4;age++){
    if(age>0)g.step(input());
    for(const alpha of subAlphas){
     const smp=moonTideSample(s,alpha);
     const p=moonSluiceProgress(s,alpha);
     assert.equal(smp.sluiceProgress,p);
     traceWater.push(smp.waterOffset);
     traceFloat.push(smp.floatY);

     // Strict monotonic non-increasing damping down to dry baseline (zero upward bounce).
     assert.ok(
      smp.waterOffset<=prevWater+1e-12,
      `phase=${pullPhase} age=${age}+${alpha}: water rose during drainage (${prevWater} -> ${smp.waterOffset})`,
     );
     assert.ok(
      smp.floatY<=prevFloat+1e-12,
      `phase=${pullPhase} age=${age}+${alpha}: float rose during drainage (${prevFloat} -> ${smp.floatY})`,
     );
     assert.ok(
      smp.throatMeshY<=prevThroat+1e-12,
      `phase=${pullPhase} age=${age}+${alpha}: throat water rose during drainage`,
     );
     // Sub-frame step ceiling during drainage (quarter-tick).
     assert.ok(
      prevWater-smp.waterOffset<0.00035,
      `phase=${pullPhase} age=${age}+${alpha}: drainage sub-step too abrupt (${prevWater-smp.waterOffset})`,
     );
     assert.ok(
      prevFloat-smp.floatY<0.0025,
      `phase=${pullPhase} age=${age}+${alpha}: float drainage sub-step too abrupt (${prevFloat-smp.floatY})`,
     );
     prevWater=smp.waterOffset;
     prevFloat=smp.floatY;
     prevThroat=smp.throatMeshY;
    }
   }

   // Verify second-order finite-difference smoothness across drainage sub-frames.
   let maxDrainWaterD2=0;
   for(let i=2;i<traceWater.length;i++){
    maxDrainWaterD2=Math.max(
     maxDrainWaterD2,
     Math.abs(traceWater[i]-2*traceWater[i-1]+traceWater[i-2]),
    );
   }
   assert.ok(
    maxDrainWaterD2<0.00020,
    `phase=${pullPhase}: drainage second difference spike=${maxDrainWaterD2}`,
   );

   // Verify post-drain steady dry baseline across 1100+ consecutive ticks (5 full 220-tick cycles).
   const dryWaterY=MOON_BASIN_GROUND_Y+MOON_WATER_DRY_OFFSET;
   for(let k=0;k<1100;k++){
    g.step(input());
    for(const alpha of [0,0.5]){
     const smp=moonTideSample(s,alpha);
     assert.equal(smp.drained,true);
     assert.equal(smp.drain,1);
     assert.equal(smp.waterOffset,MOON_WATER_DRY_OFFSET);
     assert.equal(smp.worldWaterY,dryWaterY);
     assert.equal(smp.floatY,MOON_FLOAT_DRY_Y);
     assert.equal(smp.throatMeshY,MOON_THROAT_DRY_Y);
     assert.equal(moonWaterDepth(s,poolCenter,alpha),0);
     assert.equal(moonWadeSpeed(s,poolCenter,alpha),1);
    }
   }
  }finally{
   g.dispose();
  }
 }
});

test('T-CHK-061: cold-loaded solved diary stays flat at dry baseline and rejected high-tide pulls cause zero water-level jump',()=>{
 const live=new CampaignGame('low');
 const cold=new CampaignGame('low');
 try{
  live.start();
  assert.ok(live.load(beforeSluiceDiary));
  // Negative case: high-tide rejected pulls at 118, 160, 219 must not perturb the smooth tide curve.
  for(const highPhase of [118,160,219]){
   while(live.state.tick%MOON_TIDE_PERIOD!==highPhase-1)live.step(input());
   const beforeY=moonTideWaterLevel(live.state,0);
   button(live,'interact');
   assert.equal(live.state.tick%MOON_TIDE_PERIOD,highPhase);
   assert.equal(moonPassOpen(live.journey.flags),false);
   const afterY=moonTideWaterLevel(live.state,0);
   const expectedY=MOON_BASIN_GROUND_Y+MOON_WATER_LOW_OFFSET+WATER_SPAN*moonPeriodicTide(live.state.tick,0);
   assert.equal(afterY,expectedY,'rejected high-tide pull must not alter water-level curve');
   assert.ok(Math.abs(afterY-beforeY)<=MAX_PERIODIC_WATER_DY);
  }

  // Pull at ebb tick 0 and export diary immediately, then cold-load into a fresh game instance.
  button(live,'interact');
  assert.equal(live.state.tick%MOON_TIDE_PERIOD,0);
  assert.ok(moonPassOpen(live.journey.flags));
  const solvedDiary=structuredClone(live.diary());

  cold.start();
  assert.ok(cold.load(solvedDiary));
  for(let i=0;i<440;i++){
   if(i>0)cold.step(input());
   const smp=moonTideSample(cold.state,0.35);
   assert.equal(smp.drained,true);
   assert.equal(smp.waterOffset,MOON_WATER_DRY_OFFSET);
   assert.equal(smp.floatY,MOON_FLOAT_DRY_Y);
   assert.equal(smp.throatMeshY,MOON_THROAT_DRY_Y);
  }
 }finally{
  live.dispose();
  cold.dispose();
 }
});
