import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {DT,type Cmd} from '../src/game/simulation.ts';
import {
  MAPLE_FUSE_ARRIVAL,
  MAPLE_OPEN,
  MAPLE_VINE_ASH_TICKS,
  MAPLE_VINE_BURN_TICKS,
  mapleVineBurnProgress,
  mapleVisualAge,
} from '../src/game/maple-fuse.ts';
import {RED_VINE_GATE as gate,siteOf,walkable} from '../src/islands/world.ts';
import {createMapleVineThreshold} from '../src/scene/mapleFusePaper.ts';
import {
  BRAZIER_VINE_BURN_SECONDS,
  createBrazierAndVines,
} from '../src/islands/red-maple/assets/environment/brazier-and-vines/BrazierAndVines.ts';
import {input,route} from './route-tools.ts';
import {validateMapleDoor} from './maple-door-play.ts';

await readyPhysics();

const earned=(name:string)=>JSON.parse(readFileSync(new URL('./fixtures/'+name,import.meta.url),'utf8'));
const brazierEntry=earned('earned-ember-entries.json').brazier;
const threeSealNoEmber=earned('earned-maple-fox-gate.json');

const startGame=(diary=brazierEntry)=>{
  const g=new CampaignGame('low');
  assert.ok(g.load(diary));
  g.start();
  return g;
};

const strikeTowardsBrazier=(g:CampaignGame,stepIndex:number,dir=1)=>{
  const tap=[1,30,59].includes(stepIndex);
  g.step(input({
    x:tap?dir:0,
    edges:new Set<Cmd>(tap?['attack']:[]),
    heldAttack:tap,
  }));
};

const makeThreshold=()=>{
  const base=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const emit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const threshold=createMapleVineThreshold(base,emit);
  return {
    threshold,
    dispose(){
      threshold.dispose();
      base.dispose();
      emit.dispose();
    },
  };
};

test('[T-CHK-086 正向 1 & 2] 余烬引燃灯盆后引线传火至纸藤，纸藤燃烧持续 0.8s–1.2s 平滑化灰，无 >0.18 阶跃跳变且中段有上飘灰烬粒子',t=>{
  const g=startGame();
  const rig=makeThreshold();
  try{
    const s=g.state;
    // Unlit baseline before any strike
    rig.threshold.pose(mapleVisualAge(s),s.tick,false);
    const pre=rig.threshold.getSnapshot();
    assert.equal(pre.progress,0);
    assert.equal(pre.vineVisible,true);
    assert.equal(pre.vineOpacity,1);
    assert.equal(pre.remainingArea,1);
    assert.equal(pre.brazierFlameVisible,false,'T-CHK-085: 灯盆未点燃前熄灭');

    let igniteTick=-1;
    let burnStartTick=-1;
    let ashCompleteTick=-1;
    const timeline:Array<{
      tick:number;
      age:number;
      progress:number;
      area:number;
      opacity:number;
      visible:boolean;
      particles:number;
      ashY:number;
    }>=[];

    for(let step=1;step<=190;step++){
      strikeTowardsBrazier(g,step,1);
      const age=mapleVisualAge(s);
      rig.threshold.pose(age,s.tick,false);
      const snap=rig.threshold.getSnapshot();

      if(igniteTick<0&&age===0){
        igniteTick=s.tick;
        assert.equal(snap.brazierFlameVisible,true,'灯盆引燃帧立即亮起常驻暖橙火焰');
        assert.equal(snap.progress,0,'引线刚起燃时纸藤尚未着火');
        assert.equal(snap.vineVisible,true);
      }

      if(age===MAPLE_FUSE_ARRIVAL&&burnStartTick<0){
        burnStartTick=s.tick;
        assert.equal(snap.progress,0,'火舌抵达纸藤结头帧 p=0，严禁提前瞬移隐藏');
        assert.equal(snap.vineVisible,true);
        assert.equal(snap.remainingArea,1);
        assert.equal(snap.vineOpacity,1);
      }

      if(age>=MAPLE_FUSE_ARRIVAL&&ashCompleteTick<0){
        timeline.push({
          tick:s.tick,
          age,
          progress:snap.progress,
          area:snap.remainingArea,
          opacity:snap.vineOpacity,
          visible:snap.vineVisible,
          particles:snap.activeAshParticles,
          ashY:snap.meanAshY,
        });
      }

      if(ashCompleteTick<0&&snap.progress>=1&&snap.remainingArea===0&&snap.vineOpacity===0&&!snap.vineVisible){
        ashCompleteTick=s.tick;
      }
    }

    assert.ok(igniteTick>0,'必须成功引燃灯盆');
    assert.ok(burnStartTick>igniteTick,'纸藤起燃帧必须在引线传火之后');
    assert.ok(ashCompleteTick>burnStartTick,'纸藤必须完成化灰收尾');

    const durationTicks=ashCompleteTick-burnStartTick;
    const durationSeconds=durationTicks*DT;
    assert.equal(durationTicks,MAPLE_VINE_BURN_TICKS);
    assert.ok(durationTicks>=48&&durationTicks<=72,`纸藤燃烧帧数 ${durationTicks} 必须落在 [48, 72] ticks`);
    assert.ok(durationSeconds>=0.8&&durationSeconds<=1.2,`纸藤燃烧时长 ${durationSeconds}s 必须严格落在 [0.8s, 1.2s]`);

    // Frame-by-frame monotonicity, continuity (no jump > 0.18), mid-burn particles, and exact 0 convergence
    assert.equal(timeline[0].area,1);
    assert.equal(timeline[0].opacity,1);
    let maxAreaStep=0;
    let maxOpacityStep=0;
    let peakParticles=0;
    const midAshHeights:number[]=[];

    for(let i=1;i<timeline.length;i++){
      const prev=timeline[i-1];
      const curr=timeline[i];
      assert.ok(curr.area<=prev.area+1e-9,`第 ${i} 帧剩余面积必须单调递减: ${prev.area} -> ${curr.area}`);
      assert.ok(curr.opacity<=prev.opacity+1e-9,`第 ${i} 帧不透明度必须单调递减: ${prev.opacity} -> ${curr.opacity}`);
      assert.ok(curr.area<prev.area,`第 ${i} 帧剩余体积/面积必须连续平滑收缩`);

      const dArea=Math.abs(prev.area-curr.area);
      const dOpacity=Math.abs(prev.opacity-curr.opacity);
      maxAreaStep=Math.max(maxAreaStep,dArea);
      maxOpacityStep=Math.max(maxOpacityStep,dOpacity);
      assert.ok(dArea<=0.18,`相邻两帧剩余体积跳变 ${dArea.toFixed(4)} 不得超过 0.18`);
      assert.ok(dOpacity<=0.18,`相邻两帧不透明度跳变 ${dOpacity.toFixed(4)} 不得超过 0.18`);

      peakParticles=Math.max(peakParticles,curr.particles);
      if(curr.progress>=0.35&&curr.progress<=0.75){
        assert.ok(curr.particles>=8,`燃烧中段 p=${curr.progress.toFixed(2)} 必须存在活跃灰烬/余烬粒子 (实际 ${curr.particles})`);
        midAshHeights.push(curr.ashY);
      }
    }

    assert.ok(midAshHeights.length>=15);
    assert.ok(midAshHeights.at(-1)!>midAshHeights[0],'燃烧中段纸灰微粒平均高度必须持续上飘');

    const lastFrame=timeline.at(-1)!;
    assert.equal(lastFrame.progress,1);
    assert.equal(lastFrame.area,0,'收尾帧剩余面积必须平滑收敛至 0');
    assert.equal(lastFrame.opacity,0,'收尾帧不透明度必须平滑收敛至 0');
    assert.equal(lastFrame.visible,false,'收尾帧彻底化灰后永久隐藏');
    assert.equal(lastFrame.particles,0,'收尾帧灰烬微粒归零隐藏');
    assert.equal(rig.threshold.fuse.flame.visible,true,'T-CHK-085: 化灰后灯盆暖橙火焰常驻不灭');

    t.diagnostic(JSON.stringify({
      igniteTick,
      burnStartTick,
      ashCompleteTick,
      durationTicks,
      durationSeconds:Number(durationSeconds.toFixed(4)),
      maxAreaStep:Number(maxAreaStep.toFixed(5)),
      maxOpacityStep:Number(maxOpacityStep.toFixed(5)),
      peakParticles,
      ashRiseDeltaY:Number((midAshHeights.at(-1)!-midAshHeights[0]).toFixed(4)),
    }));
  }finally{
    rig.dispose();
    g.dispose();
  }
});

test('[T-CHK-086 正向 3] 彻底化灰后密室碰撞完全放行，存档再读档直接处于已化灰敞开态（不重播动画、不重新堵门）',()=>{
  const g=startGame();
  const rig=makeThreshold();
  try{
    for(let step=1;step<=185;step++)strikeTowardsBrazier(g,step,1);
    const age=mapleVisualAge(g.state);
    assert.ok(age>=MAPLE_VINE_ASH_TICKS);
    rig.threshold.pose(age,g.state.tick,false);
    const snap=rig.threshold.getSnapshot();
    assert.equal(snap.progress,1);
    assert.equal(snap.vineVisible,false);
    assert.equal(snap.remainingArea,0);
    assert.equal(snap.vineOpacity,0);
    assert.ok(g.journey.flags.includes(MAPLE_OPEN));
    assert.equal(walkable('red-maple',gate.inside,.32,g.journey.flags),true,'化灰完成后密室入口碰撞放行');

    // Real physical walk through the opened doorway into the secret room
    validateMapleDoor(g,true);

    // Save & cold reload verification
    const saved=JSON.parse(JSON.stringify(g.diary()));
    const reloaded=startGame(saved);
    const reloadRig=makeThreshold();
    try{
      for(let k=0;k<30;k++){
        if(k>0)reloaded.step(input());
        const rAge=mapleVisualAge(reloaded.state);
        assert.equal(rAge,MAPLE_VINE_ASH_TICKS,'读档后直接处于已化灰完成时钟，不重播半截动画');
        reloadRig.threshold.pose(rAge,reloaded.state.tick,false);
        const rSnap=reloadRig.threshold.getSnapshot();
        assert.equal(rSnap.progress,1);
        assert.equal(rSnap.vineVisible,false);
        assert.equal(rSnap.remainingArea,0);
        assert.equal(rSnap.vineOpacity,0);
        assert.equal(rSnap.activeAshParticles,0);
        assert.equal(rSnap.brazierFlameVisible,true,'读档后灯盆火焰依旧常驻');
        assert.equal(walkable('red-maple',gate.inside,.32,reloaded.journey.flags),true,'读档后绝不重新堵门');
      }
    }finally{
      reloadRig.dispose();
      reloaded.dispose();
    }
  }finally{
    rig.dispose();
    g.dispose();
  }
});

test('[T-CHK-086 负向 1] 普通挥刀（未满 3 层余烬火环或无余烬技能）与远离灯盆释放余烬火环时，纸藤燃烧进度恒为 0',()=>{
  // Case A: Only 2 strikes at brazier (2 leaves, no 3-stack ember ring)
  const partial=startGame();
  const rig=makeThreshold();
  try{
    for(let step=1;step<=70;step++){
      const tap=[1,30].includes(step);
      partial.step(input({x:tap?1:0,edges:new Set<Cmd>(tap?['attack']:[]),heldAttack:tap}));
      const age=mapleVisualAge(partial.state);
      assert.equal(age,-1);
      assert.equal(mapleVineBurnProgress(age),0);
      rig.threshold.pose(age,partial.state.tick,false);
      const snap=rig.threshold.getSnapshot();
      assert.equal(snap.progress,0);
      assert.equal(snap.vineVisible,true);
      assert.equal(snap.remainingArea,1);
      assert.equal(snap.vineOpacity,1);
      assert.equal(snap.brazierFlameVisible,false);
    }
    assert.equal(partial.journey.ember,2);
    assert.equal(walkable('red-maple',gate.inside,.32,partial.journey.flags),false);
  }finally{
    partial.dispose();
  }

  // Case B: Release 3-stack Ember ring far away from the brazier (e.g. skirmish site on Red Maple)
  const far=startGame();
  try{
    // Build 2 ember marks at the brazier, then walk far away (> 6m) and swing away / fight at skirmish
    for(let step=1;step<=50;step++){
      const tap=[1,30].includes(step);
      far.step(input({x:tap?1:0,edges:new Set<Cmd>(tap?['attack']:[]),heldAttack:tap}));
    }
    assert.equal(far.journey.ember,2);
    const puzzle=siteOf('red-maple','puzzle')!;
    const farTarget={x:puzzle.x+3.4,z:puzzle.z+2.1};
    route(far,farTarget,.15);
    assert.ok(Math.hypot(far.state.hero.x-puzzle.x,far.state.hero.z-puzzle.z)>2.5);
    // Simulate a far-away ember ring or ordinary swings away from brazier
    for(let step=1;step<=80;step++){
      const tap=[1,30,59].includes(step);
      far.step(input({x:tap?-1:0,edges:new Set<Cmd>(tap?['attack']:[]),heldAttack:tap}));
      const age=mapleVisualAge(far.state);
      assert.equal(age,-1);
      rig.threshold.pose(age,far.state.tick,false);
      assert.equal(rig.threshold.getSnapshot().progress,0);
      assert.equal(rig.threshold.getSnapshot().remainingArea,1);
    }
    assert.equal(walkable('red-maple',gate.inside,.32,far.journey.flags),false);
  }finally{
    far.dispose();
  }

  // Case C: Three-seal save without Ember skill swinging 3 times directly at the brazier
  const unlearned=startGame(threeSealNoEmber);
  try{
    const lamp=siteOf('red-maple','puzzle')!;
    route(unlearned,{x:lamp.x,z:lamp.z+.75},.12);
    for(let step=1;step<=95;step++){
      const h=unlearned.state.hero,dx=lamp.x-h.x,dz=lamp.z-h.z,d=Math.hypot(dx,dz)||1;
      const tap=[1,30,59].includes(step);
      unlearned.step(input({x:tap?dx/d:0,z:tap?dz/d:0,edges:new Set<Cmd>(tap?['attack']:[]),heldAttack:tap}));
      const age=mapleVisualAge(unlearned.state);
      assert.equal(age,-1);
      assert.equal(mapleVineBurnProgress(age),0);
    }
    assert.equal(walkable('red-maple',gate.inside,.32,unlearned.journey.flags),false);
  }finally{
    rig.dispose();
    unlearned.dispose();
  }
});

test('[T-CHK-086 负向 2 & 资产同步] 纸藤在燃烧前中期视觉体持续存在（绝非第 1 帧瞬移消失），A087 环境资产同步遵循 1.0s 平滑渐隐',()=>{
  const rig=makeThreshold();
  const asset=createBrazierAndVines();
  try{
    // Verify early & mid burn frames on the live threshold (p = 1/60, 0.20, 0.50, 0.75)
    for(const [offset,minArea,minOpacity] of [
      [1,0.95,0.98],
      [12,0.75,0.95],
      [30,0.35,0.55],
      [45,0.04,0.15],
    ] as const){
      const age=MAPLE_FUSE_ARRIVAL+offset;
      rig.threshold.pose(age,200+offset,false);
      const snap=rig.threshold.getSnapshot();
      assert.equal(snap.vineVisible,true,`燃烧第 ${offset} 帧 (p=${snap.progress.toFixed(2)}) 纸藤视觉体必须仍存在`);
      assert.ok(snap.remainingArea>=minArea,`燃烧第 ${offset} 帧剩余面积 ${snap.remainingArea.toFixed(3)} >= ${minArea}`);
      assert.ok(snap.vineOpacity>=minOpacity,`燃烧第 ${offset} 帧不透明度 ${snap.vineOpacity.toFixed(3)} >= ${minOpacity}`);
    }

    // Verify A087 BrazierAndVines asset time-driven 1.0s burn transition
    assert.ok(BRAZIER_VINE_BURN_SECONDS>=0.8&&BRAZIER_VINE_BURN_SECONDS<=1.2);
    const unlitCurtain=asset.root.getObjectByName('UnlitDryVineCurtain') as T.Mesh;
    const unlitMat=unlitCurtain.material as T.MeshStandardMaterial;
    asset.setState('lit-cleared',0);
    assert.equal(unlitCurtain.visible,true,'起燃帧 p=0 干藤幕帘不得瞬移消失');
    assert.equal(unlitMat.opacity,1);
    assert.equal(asset.getNavigationMeta().blocked,true);

    let prevOpacity=1;
    for(let f=1;f<=60;f++){
      asset.update(DT,f*DT);
      const dOp=Math.abs(prevOpacity-unlitMat.opacity);
      assert.ok(unlitMat.opacity<=prevOpacity+1e-9);
      assert.ok(dOp<=0.18);
      if(f<=45){
        assert.equal(unlitCurtain.visible,true,`资产燃烧第 ${f}/60 帧视觉体仍存在`);
      }
      prevOpacity=unlitMat.opacity;
    }
    assert.equal(unlitCurtain.visible,false,'60 帧 (1.0s) 结束后彻底化灰隐藏');
    assert.equal(unlitMat.opacity,0);
    assert.equal(asset.getNavigationMeta().blocked,false,'60 帧化灰完成后碰撞放行');
  }finally{
    asset.dispose();
    rig.dispose();
  }
});
