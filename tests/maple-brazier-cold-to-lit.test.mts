import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics,len} from '../src/game/physics.ts';
import {WORLD} from '../src/game/contract.ts';
import type {Cmd} from '../src/game/simulation.ts';
import {
  MAPLE_BURN_TICKS,
  MAPLE_FUSE_ARRIVAL,
  MAPLE_OPEN,
  mapleBrazierLit,
  mapleBrazierPhase,
  mapleFireAge,
  mapleVineBurned,
  mapleWickAt,
} from '../src/game/maple-fuse.ts';
import {
  ARCHIPELAGO,
  RED_VINE_GATE as gate,
  closedVaultAt,
  redVineOpen,
  siteOf,
  walkable,
} from '../src/islands/world.ts';
import {createMapleVineThreshold} from '../src/scene/mapleFusePaper.ts';
import {createBrazierAndVines} from '../src/islands/red-maple/assets/environment/brazier-and-vines/BrazierAndVines.ts';
import {button,goSite,input,route} from './route-tools.ts';

await readyPhysics();

const loadFixture=(name:string)=>JSON.parse(readFileSync(new URL('./fixtures/'+name,import.meta.url),'utf8'));
const preEmberSave=loadFixture('earned-maple-fox-gate.json');
const emberUnlitSave=loadFixture('earned-ember-entries.json').brazier;

const startGame=(diary=emberUnlitSave)=>{
  const g=new CampaignGame('low');
  assert.ok(g.load(structuredClone(diary)));
  g.start();
  return g;
};

const makeSceneThreshold=()=>{
  const base=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const amber=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  const threshold=createMapleVineThreshold(base,amber);
  return {
    threshold,
    dispose(){
      threshold.dispose();
      base.dispose();
      amber.dispose();
    },
  };
};

const gateAlong=(p:{x:number;z:number})=>(p.x-gate.center.x)*gate.forward.x+(p.z-gate.center.z)*gate.forward.z;
const gatePoint=(dist:number,side=0)=>({
  x:gate.center.x+dist*gate.forward.x+side*gate.side.x,
  z:gate.center.z+dist*gate.forward.z+side*gate.side.z,
});

function assertSceneColdExtinguished(sceneRoot:T.Object3D){
  let lightIntensitySum=0;
  let visibleEmissiveCount=0;
  sceneRoot.traverse((obj)=>{
    if(obj instanceof T.Light && obj.visible){
      lightIntensitySum+=obj.intensity;
    }
    if(obj instanceof T.Mesh && obj.visible){
      const mats=Array.isArray(obj.material)?obj.material:[obj.material];
      for(const m of mats){
        if(m instanceof T.MeshStandardMaterial || m instanceof T.MeshLambertMaterial){
          const hasEmissiveColor=(m.emissive.r+m.emissive.g+m.emissive.b)>0;
          if(hasEmissiveColor && m.emissiveIntensity>0)visibleEmissiveCount++;
        }
      }
    }
  });
  assert.equal(lightIntensitySum,0,'all lights in brazier subtree must have 0 intensity when cold');
  assert.equal(visibleEmissiveCount,0,'zero visible emissive surfaces allowed when cold');
}

function assertStrictlyCold(g:CampaignGame,threshold:ReturnType<typeof createMapleVineThreshold>){
  threshold.sync(g.state,false);
  const r=threshold.readout();
  assert.equal(mapleFireAge(g.journey),-1);
  assert.equal(mapleBrazierLit(g.journey),false);
  assert.equal(mapleVineBurned(g.journey),false);
  assert.equal(mapleBrazierPhase(g.journey),'cold');
  assert.equal(r.phase,'cold');
  assert.equal(r.flameVisible,false);
  assert.equal(r.coldCoilVisible,true);
  assert.equal(r.pointLightIntensity,0);
  assert.equal(r.emissiveIntensity,0);
  assert.equal(r.sparkCount,0);
  assert.equal(r.fuseTipVisible,false);
  assert.equal(r.fuseTrailVertices,0);
  assert.equal(r.vineClosedVisible,true);
  assert.equal(r.vineCharredStubsVisible,false);
  assert.equal(redVineOpen(g.journey.flags),false);
  assert.equal(walkable('red-maple',gate.inside,.32,g.journey.flags),false);
  assertSceneColdExtinguished(threshold.root);
}

test('negative 1: cold brazier before ignition is 100% extinguished (0 flame/light/emissive/sparks) and dry vines block walk + rolls',()=>{
  const scene=makeSceneThreshold();
  const asset=createBrazierAndVines();
  try{
    // Frame-0 construction check before any game tick runs: zero leak on both scene threshold and A087 asset.
    const r0=scene.threshold.readout();
    assert.equal(r0.flameVisible,false);
    assert.equal(r0.pointLightIntensity,0);
    assert.equal(r0.emissiveIntensity,0);
    assert.equal(r0.sparkCount,0);
    assert.equal(r0.vineClosedVisible,true);
    assertSceneColdExtinguished(scene.threshold.root);

    assert.equal(asset.getState(),'unlit-blocked');
    assert.equal(asset.getNavigationMeta().blocked,true);
    assert.ok(asset.getNavigationMeta().colliders.some(c=>c.id==='dry-vine-curtain-blocker'&&c.solid));
    assert.equal(asset.root.getObjectByName('OrigamiFlameCluster')?.visible,false);
    assert.equal(asset.root.getObjectByName('SwirlingEmberLeaves')?.visible,false);
    assert.equal(asset.root.getObjectByName('CharredAmberVineTips')?.visible,false);
    assert.equal(asset.root.getObjectByName('UnlitDryVineCurtain')?.visible,true);
    assertSceneColdExtinguished(asset.root);
    asset.root.traverse((obj)=>{
      if(obj instanceof T.Mesh){
        const m=obj.material as T.MeshStandardMaterial;
        assert.equal(m.emissiveIntensity,0,`mesh ${obj.name} material must have emissiveIntensity === 0 when unlit`);
      }
    });

    // Forged pre-ember saves attempting to smuggle burned or burning flags must be rejected.
    const probe=new CampaignGame('low');
    try{
      const forgedOpen=structuredClone(preEmberSave);
      forgedOpen.journey.flags.push(MAPLE_OPEN);
      assert.equal(probe.load(forgedOpen),false);
      const forgedBurning=structuredClone(preEmberSave);
      forgedBurning.journey.mapleFuse=0;
      assert.equal(probe.load(forgedBurning),false);
    }finally{
      probe.dispose();
    }

    // Both pre-Ember save and Ember-learned-but-unlit save entering 悬空红叶亭 stay 100% cold and blocked.
    const chest=siteOf('red-maple','chest')!;
    for(const [label,book,hasEmber] of [
      ['pre-ember-3-seals',preEmberSave,false],
      ['ember-learned-unlit-4-seals',emberUnlitSave,true],
    ] as const){
      const g=startGame(book);
      try{
        assert.equal(g.journey.skills.includes('ember'),hasEmber,label);
        route(g,gate.outside,.05);
        for(let i=0;i<24;i++)g.step(input());
        assert.equal(g.journey.room,'悬空红叶亭',label);
        assertStrictlyCold(g,scene.threshold);
        assert.equal(closedVaultAt('red-maple',chest,.32,g.journey.flags)?.label,gate.label,label);

        const checkpoint=g.diary();
        for(const [lat,sideSteer,doRoll] of [[0,0,false],[0,0,true],[-.34,.39,true],[.34,-.39,true]] as const){
          assert.ok(g.load(checkpoint));
          g.start();
          route(g,gatePoint(-1.07,lat),.06);
          let maxAlong=-Infinity,dodgeFrames=0;
          for(let n=0;n<78;n++){
            const rollNow=doRoll&&(n===10||n===42);
            g.step(input({
              x:gate.forward.x+sideSteer*gate.side.x,
              z:gate.forward.z+sideSteer*gate.side.z,
              run:true,
              heldDodge:rollNow,
              edges:rollNow?new Set<Cmd>(['dodge']):new Set(),
            }));
            maxAlong=Math.max(maxAlong,gateAlong(g.state.hero));
            if(g.state.hero.phase==='dodge')dodgeFrames++;
            assert.notEqual(g.state.context?.id,chest.id);
          }
          if(doRoll)assert.ok(dodgeFrames>0,`expected real dodge frames for ${label}`);
          assert.ok(maxAlong<-.39,`barrier must stop walk/roll at ${maxAlong} for ${label}`);
          assert.equal(g.journey.room,'悬空红叶亭',label);
          assertStrictlyCold(g,scene.threshold);
        }
      }finally{
        g.dispose();
      }
    }
  }finally{
    asset.dispose();
    scene.dispose();
  }
});

test('negative 2: ordinary hits 1/2, Wind Slash, Heavy Break, Tide Shield, and out-of-range Ember rings never ignite brazier or burn vines',()=>{
  const scene=makeSceneThreshold();
  const lamp=siteOf('red-maple','puzzle')!;
  try{
    // 1. Tide Shield (潮盾) right in front of the cold brazier
    {
      const g=startGame(emberUnlitSave);
      try{
        assert.equal(g.state.context?.id,lamp.id);
        let guardTicks=0;
        for(let t=0;t<24;t++){
          const press=t===0;
          g.step(input({x:1,heldGuard:t<16,edges:press?new Set<Cmd>(['guard']):new Set()}));
          if(g.state.hero.phase==='guard')guardTicks++;
          assertStrictlyCold(g,scene.threshold);
        }
        assert.ok(guardTicks>0,'hero actually entered Tide Shield guard');
      }finally{
        g.dispose();
      }
    }

    // 2. Heavy Shell-Break (破壳重击): both pure aimed heavy impact (0 ordinary hits) and close-range hold-charge release on the brazier
    for(const mode of ['pure-aimed-heavy','close-hold-charge'] as const){
      const g=startGame(emberUnlitSave);
      try{
        const startTick=g.state.tick;
        let sawHeavyStart=false,sawHeavyImpact=false;
        for(let t=0;t<68;t++){
          const holding=t<28;
          const dx=lamp.x-g.state.hero.x,dz=lamp.z-g.state.hero.z,d=Math.hypot(dx,dz)||1;
          const steerX=mode==='pure-aimed-heavy'?(t===0?-dx/d:(t>=23&&t<28?dx/d:0)):(t===0?dx/d:0);
          const steerZ=mode==='pure-aimed-heavy'?(t===0?-dz/d:(t>=23&&t<28?dz/d:0)):(t===0?dz/d:0);
          g.step(input({
            x:steerX,
            z:steerZ,
            heldAttack:holding,
            edges:t===0?new Set<Cmd>(['attack']):new Set(),
          }));
          for(const e of g.state.events){
            if(e.tick>=startTick&&e.kind==='heavy-start')sawHeavyStart=true;
            if(e.tick===g.state.tick&&e.kind==='heavy-impact'){
              sawHeavyImpact=true;
              assert.ok(Math.hypot(e.x-lamp.x,e.z-lamp.z)<e.radius!+.55,'heavy impact genuinely covers brazier');
            }
          }
          assertStrictlyCold(g,scene.threshold);
        }
        assert.ok(sawHeavyStart&&sawHeavyImpact,`expected real heavy-impact in ${mode}`);
        assert.equal(g.journey.ember,mode==='pure-aimed-heavy'?0:1);
      }finally{
        g.dispose();
      }
    }

    // 3. Wind Slash (回风斩): prime 2 wind beats facing away (0 ember marks), then fire 3rd-beat Wind Slash directly across the cold brazier
    {
      const g=startGame(emberUnlitSave);
      try{
        for(let t=1;t<=62;t++){
          const awayTap=t===1||t===30;
          g.step(input({x:awayTap?-1:0,heldAttack:awayTap,edges:awayTap?new Set<Cmd>(['attack']):new Set()}));
          assertStrictlyCold(g,scene.threshold);
        }
        assert.equal(g.journey.ember,0);
        assert.equal(g.journey.windBeat,2);

        let sawWindRelease=false;
        for(let t=1;t<=40;t++){
          const strike=t===1;
          const dx=lamp.x-g.state.hero.x,dz=lamp.z-g.state.hero.z,d=Math.hypot(dx,dz)||1;
          g.step(input({x:strike?dx/d:0,z:strike?dz/d:0,heldAttack:strike,edges:strike?new Set<Cmd>(['attack']):new Set()}));
          for(const e of g.state.events){
            if(e.tick===g.state.tick&&e.kind==='wind-release'){
              sawWindRelease=true;
              assert.ok(Math.hypot(e.x-lamp.x,e.z-lamp.z)<e.radius!,'Wind Slash genuinely sweeps across the cold brazier');
            }
          }
          assertStrictlyCold(g,scene.threshold);
        }
        assert.ok(sawWindRelease,'3rd wind beat released real Wind Slash across brazier');
        assert.equal(g.journey.ember,1,'only 1 ordinary ember leaf earned, never ignited');
      }finally{
        g.dispose();
      }
    }

    // 4. Ordinary strikes 1 & 2 on the brazier, followed by out-of-range swings at the vine gate AND real out-of-range Ember fire ring detonation
    {
      const withSkirmish=structuredClone(emberUnlitSave);
      withSkirmish.journey.flags=withSkirmish.journey.flags.filter((f:string)=>f!=='field:red-maple');
      const g=startGame(withSkirmish);
      try{
        const marks:number[]=[];
        for(let t=1;t<=56;t++){
          const tap=t===1||t===30;
          g.step(input({x:tap?1:0,heldAttack:tap,edges:tap?new Set<Cmd>(['attack']):new Set()}));
          for(const e of g.state.events){
            if(e.tick===g.state.tick&&e.kind==='ember-mark')marks.push(e.emberMark!.count);
          }
          assertStrictlyCold(g,scene.threshold);
        }
        assert.deepEqual(marks,[1,2]);
        assert.equal(g.journey.ember,2);

        // Walk >3.5m away on land and also right up to the dry vines in 悬空红叶亭: swinging out of brazier reach never ignites
        route(g,gate.outside,.05);
        assert.ok(len(g.state.hero,lamp)>10);
        for(let t=1;t<=95;t++){
          const tap=t===1||t===30||t===59;
          g.step(input({
            x:tap?gate.forward.x:0,
            z:tap?gate.forward.z:0,
            heldAttack:tap,
            edges:tap?new Set<Cmd>(['attack']):new Set(),
          }));
          assertStrictlyCold(g,scene.threshold);
        }
        assert.equal(g.journey.ember,2,'air/vine swings away from brazier do not detonate or burn vines');

        // Walk to 逆光枫叶练习角 (~18m from brazier), genuinely detonate the 3rd-leaf Ember fire ring out of range, then return to land
        goSite(g,'skirmish');
        for(let i=0;i<8;i++)g.step(input());
        assert.ok(len(g.state.hero,lamp)>15);
        button(g,'interact');
        assert.equal(g.journey.region,'arena');
        let sawDistantEmberRing=false;
        for(let t=1;t<=420&&!sawDistantEmberRing;t++){
          const foes=[g.state.boss,...(g.state.adds??[])].filter((b):b is NonNullable<typeof b>=>!!b&&b.hp>0&&b.phase!=='dead');
          const target=foes[0]!;
          const dx=target.x-g.state.hero.x,dz=target.z-g.state.hero.z,d=Math.hypot(dx,dz)||1;
          const canAttack=d<1.38&&(g.state.hero.phase==='idle'||g.state.hero.phase==='walk');
          g.step(input({
            x:d<1.15?(canAttack?dx/d:0):dx/d,
            z:d<1.15?(canAttack?dz/d:0):dz/d,
            run:d>=1.38,
            heldAttack:canAttack,
            edges:canAttack?new Set<Cmd>(['attack']):new Set(),
          }));
          if(g.state.events.some(e=>e.tick===g.state.tick&&e.kind==='ember-start'&&e.emberMark?.count===3)){
            sawDistantEmberRing=true;
          }
        }
        assert.ok(sawDistantEmberRing,'genuinely detonated 3rd-leaf Ember fire ring away from brazier');
        assert.equal(g.journey.ember,0);
        route(g,WORLD.arena.exit,.25);
        button(g,'interact');
        assert.equal(g.journey.region,'land');

        // Return to brazier and 悬空红叶亭: brazier is still 100% cold and dry vines still block
        goSite(g,'puzzle');
        assertStrictlyCold(g,scene.threshold);
        route(g,gate.outside,.05);
        assert.equal(g.journey.room,'悬空红叶亭');
        assertStrictlyCold(g,scene.threshold);
      }finally{
        g.dispose();
      }
    }
  }finally{
    scene.dispose();
  }
});

test('positive: 3rd-hit Ember ring ignites persistent brazier flame, burns vines open, and persists across 600+ frames, room/sea trips, and save/load',()=>{
  const scene=makeSceneThreshold();
  const asset=createBrazierAndVines();
  const g=startGame(emberUnlitSave);
  const lamp=siteOf('red-maple','puzzle')!;
  const chest=siteOf('red-maple','chest')!;
  const wick=mapleWickAt(lamp);
  try{
    assertStrictlyCold(g,scene.threshold);

    let igniteTick=-1,emberRingEndChecked=false,burnCompleteTick=-1;
    for(let t=1;t<=135;t++){
      const tap=t===1||t===30||t===59;
      g.step(input({x:tap?1:0,heldAttack:tap,edges:tap?new Set<Cmd>(['attack']):new Set()}));
      scene.threshold.sync(g.state,false);
      const r=scene.threshold.readout();

      for(const e of g.state.events){
        if(e.tick===g.state.tick&&e.kind==='ember-contact'&&e.targetId===MAPLE_OPEN){
          igniteTick=t;
          assert.ok(Math.hypot(e.x-wick.x,e.z-wick.z)<.001,'ignited at exact brazier wick');
        }
      }

      if(igniteTick<0){
        assert.equal(r.flameVisible,false);
        assert.equal(r.emissiveIntensity,0);
        assert.equal(r.sparkCount,0);
        assert.equal(r.vineClosedVisible,true);
        continue;
      }

      const age=t-igniteTick;
      // From the exact ignition frame onward, the standing brazier flame NEVER extinguishes.
      assert.equal(r.flameVisible,true,`brazier flame must stay lit at age ${age}`);
      assert.equal(r.coldCoilVisible,false);
      assert.ok(r.emissiveIntensity>0.9,`brazier emissive intensity must stay > 0 at age ${age}`);

      if(age===22){
        // 22 ticks after ignition: the hero's 20-tick ember-start ground ring has already ended, yet brazier flame stays lit!
        emberRingEndChecked=true;
        assert.equal(r.flameVisible,true);
        assert.ok(r.emissiveIntensity>0.9);
      }

      if(age<=MAPLE_FUSE_ARRIVAL){
        assert.equal(r.phase,'fuse-running');
        assert.equal(r.fuseTipVisible,true);
        assert.equal(walkable('red-maple',gate.inside,.32,g.journey.flags),false);
      }else if(age<MAPLE_BURN_TICKS){
        assert.equal(r.phase,'vine-burning');
        assert.equal(r.fuseTipVisible,false);
        assert.equal(r.fuseTrailVertices,0);
        assert.equal(walkable('red-maple',gate.inside,.32,g.journey.flags),false);
      }else{
        if(burnCompleteTick<0)burnCompleteTick=t;
        assert.equal(r.phase,'lit-cleared');
        assert.equal(r.fuseTipVisible,false);
        assert.equal(r.fuseTrailVertices,0);
        assert.equal(r.sparkCount,0);
        assert.equal(r.vineClosedVisible,false);
        assert.equal(r.vineCharredStubsVisible,true);
        assert.equal(g.journey.mapleFuse,undefined);
        assert.equal(g.journey.flags.includes(MAPLE_OPEN),true);
        assert.equal(walkable('red-maple',gate.inside,.32,g.journey.flags),true);
        assert.equal(closedVaultAt('red-maple',chest,.32,g.journey.flags),null);
      }
    }

    assert.equal(igniteTick,67);
    assert.ok(emberRingEndChecked);
    assert.equal(burnCompleteTick,67+MAPLE_BURN_TICKS);

    // Switch A087 modular asset to 'lit-cleared' and advance 600 frames (10s) in lockstep with game simulation.
    asset.setState('lit-cleared',1);
    let minScaleY=Infinity,maxScaleY=-Infinity,minRollZ=Infinity,maxRollZ=-Infinity;
    let minAssetEmissive=Infinity;
    for(let f=1;f<=600;f++){
      g.step(input());
      scene.threshold.sync(g.state,false);
      const r=scene.threshold.readout();
      assert.equal(mapleFireAge(g.journey),MAPLE_BURN_TICKS);
      assert.equal(r.phase,'lit-cleared');
      assert.equal(r.flameVisible,true,`standing flame must persist at post-burn frame ${f}`);
      assert.equal(r.coldCoilVisible,false);
      assert.ok(r.emissiveIntensity>0.9);
      assert.equal(r.vineClosedVisible,false);
      assert.equal(r.vineCharredStubsVisible,true);
      assert.equal(walkable('red-maple',gate.inside,.32,g.journey.flags),true);
      minScaleY=Math.min(minScaleY,r.flameScaleY);
      maxScaleY=Math.max(maxScaleY,r.flameScaleY);
      minRollZ=Math.min(minRollZ,r.flameRollZ);
      maxRollZ=Math.max(maxRollZ,r.flameRollZ);

      asset.update(1/60,f/60);
      const flameCluster=asset.root.getObjectByName('OrigamiFlameCluster') as T.Mesh;
      const flameMat=flameCluster.material as T.MeshStandardMaterial;
      assert.equal(flameCluster.visible,true);
      assert.equal(asset.getNavigationMeta().blocked,false);
      assert.ok(!asset.getNavigationMeta().colliders.some(c=>c.id==='dry-vine-curtain-blocker'));
      minAssetEmissive=Math.min(minAssetEmissive,flameMat.emissiveIntensity);
    }
    assert.ok(maxScaleY-minScaleY>0.14,'standing flame actively breathes in Y scale over 600 frames');
    assert.ok(maxRollZ-minRollZ>0.09,'standing flame actively sways in Z roll over 600 frames');
    assert.ok(minAssetEmissive>0.45,'A087 flame emissiveIntensity remains steadily > 0 across 600 frames');

    // Walk into 悬空红叶亭 and straight through the burned doorway into 纸藤背后小储室.
    route(g,gate.outside,.05);
    assert.equal(g.journey.room,'悬空红叶亭');
    route(g,chest,.07);
    assert.equal(g.journey.room,'纸藤背后小储室');
    assert.ok(len(g.state.hero,chest)<.08);

    // Leave 悬空红叶亭 to 蒸汽枫泉, board boat out to sea, return to red-maple, and re-enter 悬空红叶亭 & 纸藤背后小储室.
    const springRoom=ARCHIPELAGO['red-maple'].rooms.find(rm=>rm.id==='spring')!;
    route(g,springRoom.at,.12);
    assert.equal(g.journey.room,'蒸汽枫泉');
    scene.threshold.sync(g.state,false);
    assert.equal(scene.threshold.readout().flameVisible,true);

    goSite(g,'dock');
    button(g,'interact');
    for(let i=0;i<36;i++)g.step(input());
    assert.equal(g.journey.region,'sea');
    assert.equal(g.journey.travel,'boat');
    for(let i=0;i<60;i++)g.step(input());
    scene.threshold.sync(g.state,false);
    assert.equal(scene.threshold.readout().flameVisible,true);
    button(g,'interact');
    for(let i=0;i<36;i++)g.step(input());
    assert.equal(g.journey.region,'land');
    assert.equal(g.journey.island,'red-maple');

    route(g,gate.outside,.05);
    assert.equal(g.journey.room,'悬空红叶亭');
    route(g,chest,.07);
    assert.equal(g.journey.room,'纸藤背后小储室');
    scene.threshold.sync(g.state,false);
    assert.equal(scene.threshold.readout().flameVisible,true);
    assert.equal(scene.threshold.readout().vineClosedVisible,false);
    assert.equal(scene.threshold.readout().vineCharredStubsVisible,true);

    // Export save JSON and reload into a brand-new CampaignGame + brand-new scene threshold.
    const exportedJson=JSON.stringify(g.diary());
    const reloaded=startGame(JSON.parse(exportedJson));
    const reloadedScene=makeSceneThreshold();
    try{
      reloadedScene.threshold.sync(reloaded.state,false);
      const rr0=reloadedScene.threshold.readout();
      assert.equal(reloaded.journey.mapleFuse,undefined);
      assert.equal(reloaded.journey.flags.includes(MAPLE_OPEN),true);
      assert.equal(mapleFireAge(reloaded.journey),MAPLE_BURN_TICKS);
      assert.equal(rr0.phase,'lit-cleared');
      assert.equal(rr0.flameVisible,true);
      assert.equal(rr0.coldCoilVisible,false);
      assert.ok(rr0.emissiveIntensity>0.9);
      assert.equal(rr0.vineClosedVisible,false);
      assert.equal(rr0.vineCharredStubsVisible,true);
      assert.equal(walkable('red-maple',gate.inside,.32,reloaded.journey.flags),true);

      for(let k=0;k<120;k++){
        reloaded.step(input());
        reloadedScene.threshold.sync(reloaded.state,false);
        assert.equal(reloadedScene.threshold.readout().flameVisible,true);
      }
      assert.ok(!reloaded.state.events.some(e=>e.kind==='ember-contact'||e.kind==='chest-rope'));

      route(reloaded,gate.outside,.05);
      assert.equal(reloaded.journey.room,'悬空红叶亭');
      route(reloaded,chest,.07);
      assert.equal(reloaded.journey.room,'纸藤背后小储室');
    }finally{
      reloadedScene.dispose();
      reloaded.dispose();
    }
  }finally{
    g.dispose();
    asset.dispose();
    scene.dispose();
  }
});
