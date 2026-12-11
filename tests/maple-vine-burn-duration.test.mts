import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {Controls} from '../src/game/input.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {DT,type Cmd} from '../src/game/simulation.ts';
import {
  MAPLE_BURN_TICKS,
  MAPLE_FUSE_ARRIVAL,
  MAPLE_OPEN,
  MAPLE_VINE_ASH_TICKS,
  MAPLE_VINE_BURN_TICKS,
  mapleVineBurnProgress,
  mapleVisualAge,
} from '../src/game/maple-fuse.ts';
import {RED_VINE_GATE as gate,siteOf,walkable} from '../src/islands/world.ts';
import {createMapleVineThreshold,MAPLE_VINE_CLEAR_HALF_WIDTH} from '../src/scene/mapleFusePaper.ts';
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

/** Measure original curtain triangles only, never loose decorative ash. The
 * no-span plane is wider than the actual walking capsule all through the gate. */
function curtainBands(mesh:T.Mesh<T.BufferGeometry>) {
 const p=mesh.geometry.getAttribute('position'), result={left:0,span:0,right:0};
 const a=new T.Vector3(),ab=new T.Vector3(),ac=new T.Vector3();
 for(let i=0;i<p.count;i+=3){
  a.fromBufferAttribute(p,i);ab.fromBufferAttribute(p,i+1).sub(a);ac.fromBufferAttribute(p,i+2).sub(a);
  const lo=Math.min(a.x,p.getX(i+1),p.getX(i+2)),hi=Math.max(a.x,p.getX(i+1),p.getX(i+2));
  const area=ab.cross(ac).length()*.5;
  if(area<1e-9)continue;
  if(hi<=-MAPLE_VINE_CLEAR_HALF_WIDTH)result.left+=area;
  else if(lo>=MAPLE_VINE_CLEAR_HALF_WIDTH)result.right+=area;
  else result.span+=area;
 }
 return result;
}

test('真实 D+J：门闩当帧原藤不再跨轴，两片相同纸藤分别化灰；暂停和冷读不重播',t=>{
 for(const calm of [false,true]){
  const g=startGame(),rig=makeThreshold(),{threshold}=rig,s=g.state,j=g.journey;
  const win=new EventTarget(),names=['window','HTMLInputElement','HTMLTextAreaElement','HTMLButtonElement'];
  const restore=names.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  names.forEach((key,index)=>Object.defineProperty(globalThis,key,{configurable:true,writable:true,value:index===0?win:class{}}));
  const c=new Controls(()=>s.playing&&!s.paused,()=>{},()=>assert.fail('unexpected menu'));
  const act=(type:string,code:string)=>{
   const e=Object.assign(new Event(type,{cancelable:true}),{code,repeat:false});
   win.dispatchEvent(e);if(type==='keydown')assert(e.defaultPrevented);
  };
  const fresh=new CampaignGame('low');
  const held=makeThreshold();
  const shape=()=>curtainBands(threshold.vineMesh);
  const bytes=()=>{
   const geo=threshold.vineMesh.geometry;
   return JSON.stringify([Array.from(geo.attributes.position.array),Array.from(geo.attributes.color.array),shape(),threshold.getSnapshot()]);
  };
  const report:Record<number,{t:number;l:number;r:number;middle:number;opacity:number}>={};
  try{
   const wallet=j.crystals,seals=[...j.keys];
   threshold.pose(-1,s.tick,calm);
   const unlit=shape();
   assert(unlit.span>.30);assert(threshold.vineMesh.visible);
   assert(!threshold.fuse.flame.visible);assert(!walkable('red-maple',gate.inside,.32,j.flags));
   let start=-1,arrival=-1,finish=-1,leftAtLatch=0,rightAtLatch=0,previous:ReturnType<typeof shape>|null=null,previousOpacity=1;
   for(let step=1;step<=179;step++){
    const tap=[1,30,59].includes(step);
    if(tap){act('keydown','KeyD');act('keydown','KeyJ');}
    g.step(c.frame());
    if(tap){act('keyup','KeyJ');act('keyup','KeyD');}
    const age=mapleVisualAge(s);
    threshold.pose(age,s.tick,calm);
    const a=shape(),snap=threshold.getSnapshot();
    const open=walkable('red-maple',gate.inside,.32,j.flags);
    if(age===0)start=s.tick;
    if(age===MAPLE_FUSE_ARRIVAL){
     arrival=s.tick;assert.deepEqual(a,unlit);assert(!open);
    }
    if(age===MAPLE_FUSE_ARRIVAL+1){assert(a.span>unlit.span*.96);assert(threshold.vineMesh.visible);}
    if(age>=MAPLE_FUSE_ARRIVAL)assert.equal(open,age>=MAPLE_BURN_TICKS);
    if(age>=MAPLE_BURN_TICKS-1&&age<=MAPLE_VINE_ASH_TICKS){
     assert.equal(a.span,0);
     assert.equal(curtainBands(threshold.supportMesh).span,0);
    }
    if(age===MAPLE_BURN_TICKS){
     // The collision owner is the signed fixed clock. The artwork keeps up.
     assert.equal(s.tick-start,60);
     assert.equal(a.span,0);assert(a.left>.045);assert(a.right>.045);
     leftAtLatch=a.left;rightAtLatch=a.right;assert(snap.vineOpacity>.35);
     assert.equal(s.events.filter(e=>e.kind==='chest-rope'&&e.sourceId===MAPLE_OPEN).length,1);
     assert.equal(j.puzzles['red-maple'],1);assert.equal(j.crystals,wallet);
    }
    if(age>=MAPLE_BURN_TICKS&&age<=MAPLE_VINE_ASH_TICKS){
     assert.equal(a.span,0,'No surviving actual paper triangle traverses the walkable axis');
     assert(previous);assert(a.left<=previous.left+2e-6&&a.right<=previous.right+2e-6);
     assert(snap.vineOpacity<=previousOpacity);
     if(age===80){
      assert(a.left>0&&a.left<leftAtLatch*.45);assert(a.right>0&&a.right<rightAtLatch*.45);
      assert(threshold.vineMesh.visible);assert(snap.vineOpacity>.16);
      // A true pause freezes the actual mesh, not just counters; resuming does not restart.
      const before=bytes(),t0=s.tick;
      g.pause(true);
      for(let r=0;r<40;r++){g.step(c.frame());threshold.pose(mapleVisualAge(s),s.tick,calm);}
      assert.equal(s.tick,t0);assert.equal(bytes(),before);g.pause(false);
      // A real cold save during the remaining material tail stays open and does not rerun heat.
      assert(fresh.load(g.diary()));fresh.start();
      held.threshold.pose(mapleVisualAge(fresh.state),fresh.state.tick,calm);
      assert.equal(mapleVisualAge(fresh.state),MAPLE_VINE_ASH_TICKS);
      assert.equal(held.threshold.vineMesh.visible,false);
      assert(walkable('red-maple',gate.inside,.32,fresh.journey.flags));
      assert(held.threshold.fuse.flame.visible);assert(!held.threshold.fuse.tip.visible);
      assert(!fresh.state.events.some(e=>e.targetId===MAPLE_OPEN||e.sourceId===MAPLE_OPEN));
     }
    }
    if([38,59,60,70,80,90,97,98].includes(age)&&!report[age])report[age]={t:s.tick,l:a.left,r:a.right,middle:a.span,opacity:snap.vineOpacity};
    if(age===MAPLE_VINE_ASH_TICKS&&finish<0){
     assert.deepEqual(a,{left:0,span:0,right:0});assert(!threshold.vineMesh.visible);
     assert(snap.brazierFlameVisible);assert(!snap.fuseTipVisible);finish=s.tick;
    }
    previous=a;previousOpacity=snap.vineOpacity;
   }
   assert.equal(start,67);assert.equal(arrival,105);assert.equal(finish,165);
   assert.equal(finish-arrival,60);
   assert.deepEqual(j.keys,seals);assert.equal(j.crystals,wallet);
   // A fresh legal route actually traverses the original gate into the room.
   // It takes longer than the visual tail naturally; we did not place a player there.
   route(g,gate.outside,.055);route(g,gate.inside,.075);
   assert(walkable('red-maple',s.hero,.32,j.flags));
   t.diagnostic(JSON.stringify({calm,ignite:start,arrival,latch:start+60,finish,actualEnter:s.tick,corridor:report}));
  }finally{
   c.dispose();g.dispose();fresh.dispose();held.dispose();rig.dispose();
   names.forEach((k,i)=>{const old=restore[i];if(old)Object.defineProperty(globalThis,k,old);else Reflect.deleteProperty(globalThis,k);});
  }
 }
});
