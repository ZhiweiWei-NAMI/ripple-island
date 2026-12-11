import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import * as THREE from "three";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import type {Feedback,Pawn} from "../src/game/contract.ts";
import type {Cmd} from "../src/game/simulation.ts";
import {
  EMBER_COLORS,
  cielabDeltaE,
  evaluateSparkContrastGate,
  relativeLuminance,
  wcagContrast,
} from "../src/fx/ember-paper-colors.ts";
import {
  EMBER_IDLE_FADE_START,
  EMBER_IDLE_TICKS,
  EMBER_ORBIT,
  createEmberInk,
} from "../src/fx/ember-ink.ts";
import {paperDaybook,emberLeaves} from "../src/scene/daylight-palette.ts";
import {MAPLE_FOLD,MAPLE_PAPER,MAPLE_VEIN} from "../src/islands/world-data/maple-footbridge.ts";
import {makeMapleBridge} from "../src/scene/mapleBridgePaper.ts";
import {Paper} from "../src/scene/paperGeometry.ts";
import {HERO_SCALE,makeCourier} from "../src/actors/courier.ts";
import {button,input} from "./route-tools.ts";

await readyPhysics();

const readText=(rel:string)=>readFileSync(new URL(rel,import.meta.url),"utf8");
const loadJson=(rel:string)=>JSON.parse(readText(rel));
const combos=loadJson("./fixtures/ordinary-combo-replays.json");
const books=loadJson("./fixtures/earned-ember-entries.json");
const redFoxSpec=loadJson("../src/islands/red-maple/actors/red-fox/asset.json");

function extractSourceHexSwatches(relPath:string,prefix:string):Record<string,string>{
  const src=readText(relPath);
  const matches=src.match(/#[0-9a-fA-F]{6}\b/g)??[];
  const out:Record<string,string>={};
  const seen=new Set<string>();
  for(const raw of matches){
    const hex=raw.toLowerCase();
    if(!seen.has(hex)){
      seen.add(hex);
      out[`${prefix}_${seen.size}`]=hex;
    }
  }
  return out;
}

type RecordedTri={pts:[number,number,number][];col:string;alphas:[number,number,number]};

function createInkRecorder(){
  const tris:RecordedTri[]=[];
  const put=(pts:THREE.Vector3[],col:string,alphas:[number,number,number])=>{
    if(Math.max(...alphas)<0.007)return;
    tris.push({pts:pts.map(v=>[v.x,v.y,v.z]),col,alphas});
  };
  const ink={
    tri(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,col:string,oa=1,ob=oa,oc=oa){
      put([a,b,c],col,[oa,ob,oc]);
    },
    quad(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,d:THREE.Vector3,col:string,oa=1,end=oa){
      put([a,b,c],col,[oa,oa,end]);
      put([c,d,a],col,[end,end,oa]);
    },
  };
  return {tris,ink};
}

function cameraAxesForPitchDeg(pitchDeg:number){
  const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),(pitchDeg*Math.PI)/180);
  return {
    X:new THREE.Vector3(1,0,0).applyQuaternion(q),
    Y:new THREE.Vector3(0,1,0).applyQuaternion(q),
    N:new THREE.Vector3(0,0,1).applyQuaternion(q),
  };
}

function countByColor(tris:readonly RecordedTri[],hex:string){
  return tris.filter(t=>t.col.toLowerCase()===hex.toLowerCase()).length;
}

function sparkLeafCount(tris:readonly RecordedTri[]){
  return countByColor(tris,EMBER_COLORS.seedStem)/2;
}

/** Splits an emitted triangle stream into per-spark groups using the single stem quad (2 tris)
 * emitted at the end of every individual `seed(...)` call. */
function splitPerSparkGroups(tris:readonly RecordedTri[]):RecordedTri[][]{
  const groups:RecordedTri[][]=[];
  let current:RecordedTri[]=[];
  let stemTrisInCurrent=0;
  for(const t of tris){
    current.push(t);
    if(t.col.toLowerCase()===EMBER_COLORS.seedStem.toLowerCase()){
      stemTrisInCurrent++;
      if(stemTrisInCurrent===2){
        groups.push(current);
        current=[];
        stemTrisInCurrent=0;
      }
    }
  }
  assert.equal(current.length,0,"every spark must terminate cleanly with its 2-triangle stem quad");
  return groups;
}

function sparkCoreCentroid(group:readonly RecordedTri[]):THREE.Vector3{
  const coreTris=group.filter(t=>t.col.toLowerCase()===EMBER_COLORS.seedCore.toLowerCase());
  assert.ok(coreTris.length>0,"each rendered spark must contain incandescent seedCore triangles");
  // First two core triangles on ignited sparks form the symmetric central diamond quad (0,-.56)..(0,.72).
  const sample=coreTris.length>=2?coreTris.slice(0,2):coreTris;
  const sum=new THREE.Vector3();
  let n=0;
  for(const t of sample)for(const [x,y,z] of t.pts){sum.x+=x;sum.y+=y;sum.z+=z;n++;}
  return sum.multiplyScalar(1/n);
}

function sparkBoundingSpan(group:readonly RecordedTri[]):number{
  const min=new THREE.Vector3(Infinity,Infinity,Infinity);
  const max=new THREE.Vector3(-Infinity,-Infinity,-Infinity);
  for(const t of group)for(const [x,y,z] of t.pts){
    min.x=Math.min(min.x,x);min.y=Math.min(min.y,y);min.z=Math.min(min.z,z);
    max.x=Math.max(max.x,x);max.y=Math.max(max.y,y);max.z=Math.max(max.z,z);
  }
  return min.distanceTo(max);
}

function extractLinearAttrHexes(geom:THREE.BufferGeometry,prefix:string):Record<string,string>{
  const col=geom.getAttribute("color");
  const out:Record<string,string>={};
  if(!col)return out;
  const seen=new Set<string>();
  const c=new THREE.Color();
  for(let i=0;i<col.count;i++){
    c.setRGB(col.getX(i),col.getY(i),col.getZ(i),THREE.LinearSRGBColorSpace);
    const hex="#"+c.getHexString();
    if(!seen.has(hex)){
      seen.add(hex);
      out[`${prefix}_${seen.size}`]=hex;
    }
  }
  return out;
}

function decodeCombo(q:{length:number;inputChanges:number[][]}){
  let k=0;
  return Array.from({length:q.length},(_,i)=>{
    if(q.inputChanges[k+1]?.[0]===i+1)k++;
    const [,x,z,j,a]=q.inputChanges[k];
    return {x,z,j:!!j,k:!!a};
  });
}

test("Positive 1: real combat earns 1, 2, and full 3 maple sparks with 120° phase spacing, zero hero front-face occlusion, and full-charge high-contrast structure",()=>{
  const g=new CampaignGame("low"),s=g.state;
  const embers=createEmberInk();
  const axes25D=cameraAxesForPitchDeg(-28);

  // Measure actual Courier hero head & front-face envelope in world meters.
  const courierRig=makeCourier();
  const headCenterY=courierRig.station.head[1]*HERO_SCALE;
  const hatMountLocalY=courierRig.named["moss.hero.gear.hat"].position.y*HERO_SCALE;
  const heroFaceTopY=headCenterY+hatMountLocalY; // ~1.5335 m
  const heroFaceMinY=headCenterY-0.10;           // ~1.0505 m
  courierRig.dispose();

  const seenSnapshots=new Map<1|2|3,{tick:number;hero:Pawn;groups:RecordedTri[][]}>();
  let releaseTick=-1;

  try{
    assert.ok(g.load(combos.wind.book));
    g.start();
    button(g,"interact");
    assert.equal(g.journey.region,"arena");

    let heldJ=false,heldK=false,lastEventId=-1;
    for(const step of decodeCombo(combos.wind)){
      const len=Math.max(1,Math.hypot(step.x,step.z)),edges=new Set<Cmd>();
      if(step.j&&!heldJ)edges.add("attack");
      if(step.k&&!heldK)edges.add("dodge");
      heldJ=step.j;heldK=step.k;
      g.step(input({x:step.x/len,z:step.z/len,heldAttack:heldJ,heldDodge:heldK,edges}));

      for(const e of s.events){
        if(e.epoch!==s.epoch||e.id<=lastEventId)continue;
        lastEventId=e.id;
        if(e.kind==="ember-mark")embers.mark(e);
        if(e.kind==="ember-start"){embers.start(e);releaseTick=s.tick;}
      }

      const rec=createInkRecorder();
      embers.seeds(rec.ink,s.hero,g.journey.ember,s.tick,axes25D,false);
      const count=sparkLeafCount(rec.tris);
      if((count===1||count===2||count===3)&&!seenSnapshots.has(count)){
        seenSnapshots.set(count,{tick:s.tick,hero:{...s.hero},groups:splitPerSparkGroups(rec.tris)});
      }
    }
  }finally{
    g.dispose();
  }

  // Must genuinely observe 1, 2, and full 3 maple sparks during real combat progression.
  assert.equal(seenSnapshots.has(1),true,"1st landed ordinary hit must render 1 spark");
  assert.equal(seenSnapshots.has(2),true,"2nd landed ordinary hit must render 2 sparks");
  assert.equal(seenSnapshots.has(3),true,"3rd landed ordinary hit must render full 3 ignited sparks");
  assert.ok(releaseTick>0,"3rd hit must trigger authorized ember-start fire ring");

  const snap1=seenSnapshots.get(1)!;
  const snap2=seenSnapshots.get(2)!;
  const snap3=seenSnapshots.get(3)!;
  assert.equal(snap1.groups.length,1);
  assert.equal(snap2.groups.length,2);
  assert.equal(snap3.groups.length,3);

  // Verify full-3-spark high-contrast structural escalation over 1- and 2-spark states.
  const singleGroup=snap1.groups[0];
  for(const [idx,fullGroup] of snap3.groups.entries()){
    assert.equal(countByColor(fullGroup,EMBER_COLORS.seedEdge),16,`spark ${idx} must have full 16-segment dark char-ink backing rim`);
    assert.ok(countByColor(fullGroup,EMBER_COLORS.seedRidge)>0,`spark ${idx} must upgrade lit body from seedRed to bright seedRidge`);
    assert.equal(countByColor(fullGroup,EMBER_COLORS.seedRed),0,`ignited spark ${idx} must not stay in dim seedRed`);
    assert.equal(countByColor(fullGroup,EMBER_COLORS.seedFold),7,`spark ${idx} must retain crisp folded shadow facets`);
    assert.equal(countByColor(fullGroup,EMBER_COLORS.seedSpine),3,`ignited spark ${idx} must expand cream-gold spine to 3 flare ribs`);
    assert.equal(countByColor(fullGroup,EMBER_COLORS.seedCore),3,`ignited spark ${idx} must emit 3-triangle incandescent diamond+apex core`);
    assert.ok(
      countByColor(fullGroup,EMBER_COLORS.seedCore)>countByColor(singleGroup,EMBER_COLORS.seedCore),
      "full 3-spark state must emit more incandescent core facets than 1-spark state",
    );
    assert.ok(
      sparkBoundingSpan(fullGroup)>sparkBoundingSpan(singleGroup)*1.08,
      "full 3-spark silhouette must expand noticeably over 1-spark baseline",
    );
  }

  // Verify 120° spatial angular phase distribution across the full 3-spark burst window and orbital angles.
  const centroids=snap3.groups.map(sparkCoreCentroid);
  const center3D=new THREE.Vector3()
    .add(centroids[0]).add(centroids[1]).add(centroids[2])
    .multiplyScalar(1/3);
  const radii=centroids.map(c=>c.distanceTo(center3D));
  for(const r of radii){
    assert.ok(Math.abs(r-radii[0])<0.012,`all 3 sparks must share a uniform circular orbit radius (got ${radii.join(", ")})`);
  }
  for(let i=0;i<3;i++){
    const u=centroids[i].clone().sub(center3D).normalize();
    const v=centroids[(i+1)%3].clone().sub(center3D).normalize();
    const deg=(Math.acos(Math.max(-1,Math.min(1,u.dot(v))))*180)/Math.PI;
    assert.ok(Math.abs(deg-120)<=1.0,`adjacent sparks ${i}->${(i+1)%3} must maintain 120° phase spacing (got ${deg.toFixed(3)}°)`);
  }

  // Sweep full 360° of orbital phase across multiple camera pitches (0° front, -24°, -28°, -34° 2.5D)
  // to verify zero front-face occlusion on the hero at every frame.
  for(const pitchDeg of [0,-24,-28,-34]){
    const axes=cameraAxesForPitchDeg(pitchDeg);
    let faceMaxScreenY=-Infinity;
    for(const fy of [heroFaceMinY,heroFaceTopY]){
      for(const fz of [-0.16,0.20]){
        faceMaxScreenY=Math.max(faceMaxScreenY,fy*axes.Y.y+fz*axes.Y.z);
      }
    }
    const probeEmbers=createEmberInk();
    const sweepTicks=Math.ceil((Math.PI*2)/EMBER_ORBIT.angularSpeed);
    for(let offset=0;offset<sweepTicks;offset+=5){
      const t0=500+offset;
      const mark3:Feedback={
        id:1,tick:t0,epoch:1,kind:"ember-mark",source:"hero",target:"hero",
        x:0,y:0.86,z:0,nx:0,nz:1,variant:0,originCutActionId:3,
        emberMark:{count:3,via:"ordinary",targetId:"red-fox"},
      };
      const start3:Feedback={
        ...mark3,id:2,kind:"ember-start",target:"world",y:0.045,
        radius:3,halfAngle:Math.PI,skillCoverMask:3,
      };
      probeEmbers.reset();
      probeEmbers.mark(mark3);
      probeEmbers.start(start3);
      const heroPawn:Pawn={x:0,y:0,z:0,hp:100,phase:"attack",phaseT:7,yaw:0};
      const rec=createInkRecorder();
      probeEmbers.seeds(rec.ink,heroPawn,0,t0,axes,false);
      assert.equal(sparkLeafCount(rec.tris),3);

      for(const tri of rec.tris){
        for(const [vx,vy,vz] of tri.pts){
          const sx=vx*axes.X.x+vy*axes.X.y+vz*axes.X.z;
          const sy=vx*axes.Y.x+vy*axes.Y.y+vz*axes.Y.z;
          // Hero front-face screen envelope is |sx| <= 0.28m and sy <= faceMaxScreenY.
          if(Math.abs(sx)<=0.28){
            assert.ok(
              sy>faceMaxScreenY+0.02,
              `spark vertex overlapped hero front-face band at pitch=${pitchDeg}°, tick=${t0}: sx=${sx.toFixed(3)}, sy=${sy.toFixed(3)} <= faceTop=${faceMaxScreenY.toFixed(3)}`,
            );
          }
        }
      }
    }
  }
});

test("Positive 2: full 3-spark incandescent core + dark char-ink rim pass WCAG >= 3.5:1 & DeltaE >= 35 across 100% of real Red-Maple backgrounds (crimson primary >= 4.5:1)",()=>{
  const mapleDay=paperDaybook("red-maple");
  const bridgePaper=new Paper();
  makeMapleBridge(bridgePaper);
  const bridgeGeom=bridgePaper.geom();

  const redMapleBackgrounds:Record<string,string>={
    dayGrass:mapleDay.paper[0],
    dayEdge:mapleDay.paper[1],
    dayCut:mapleDay.paper[2],
    dayWalk:mapleDay.walk,
    dayCourt:mapleDay.court,
    emberLeaf0:emberLeaves[0],
    emberLeaf1:emberLeaves[1],
    emberLeaf2:emberLeaves[2],
    emberLeaf3:emberLeaves[3],
    maplePaper0:MAPLE_PAPER[0],
    maplePaper1:MAPLE_PAPER[1],
    maplePaper2:MAPLE_PAPER[2],
    mapleFold0:MAPLE_FOLD[0],
    mapleFold1:MAPLE_FOLD[1],
    mapleFold2:MAPLE_FOLD[2],
    mapleVein0:MAPLE_VEIN[0],
    mapleVein1:MAPLE_VEIN[1],
    mapleVein2:MAPLE_VEIN[2],
    lessonSwatch:"#c97453",
    arenaSlate:"#43546b",
    arenaTile:"#495a70",
    redFoxCrimsonPrimary:redFoxSpec.palette.crimsonPrimary,
    redFoxCrimsonBright:redFoxSpec.palette.crimsonBright,
    redFoxCrimsonShade:redFoxSpec.palette.crimsonShade,
    redFoxCrimsonDeepBract:redFoxSpec.palette.crimsonDeepBract,
    redFoxMantleOrangeRed:redFoxSpec.palette.mantleOrangeRed,
    redFoxMantleOrangeShade:redFoxSpec.palette.mantleOrangeShade,
    ...extractLinearAttrHexes(bridgeGeom,"mapleBridge"),
    ...extractSourceHexSwatches("../src/scene/MapleSugarCoat.tsx","mapleSugar"),
    ...extractSourceHexSwatches("../src/scene/MapleVineThreshold.tsx","mapleVine"),
    ...extractSourceHexSwatches("../src/scene/MapleParcel.tsx","mapleParcel"),
  };
  bridgeGeom.dispose();

  const totalSwatches=Object.keys(redMapleBackgrounds).length;
  assert.ok(totalSwatches>=50,`expected comprehensive real Red-Maple swatch sample set, got ${totalSwatches}`);

  // Verify bipolar relative luminance separation of the full-charge spark itself.
  assert.ok(relativeLuminance(EMBER_COLORS.seedCore)>0.94,"seedCore must be incandescent high-luminance cream-white");
  assert.ok(relativeLuminance(EMBER_COLORS.seedEdge)<0.012,"seedEdge must be deep char-ink low-luminance backing");
  assert.ok(wcagContrast(EMBER_COLORS.seedCore,EMBER_COLORS.seedEdge)>=16.5,"internal core-to-rim contrast must exceed 16.5:1");

  const report=evaluateSparkContrastGate(
    {coreHex:EMBER_COLORS.seedCore,rimHex:EMBER_COLORS.seedEdge},
    redMapleBackgrounds,
    3.5,
    35,
  );
  assert.equal(
    report.pass,
    true,
    `100% of Red-Maple backgrounds must pass >=3.5:1 WCAG & >=35 DeltaE; failures: ${report.failures.join(", ")}`,
  );
  assert.equal(report.failures.length,0);
  assert.ok(report.minContrast>=4.0,`expected min bipolar contrast >= 4.0:1 across all Red-Maple swatches, got ${report.minContrast.toFixed(2)}:1`);
  assert.ok(report.minDeltaE>=45,`expected min CIELAB DeltaE >= 45 across all Red-Maple swatches, got ${report.minDeltaE.toFixed(1)}`);

  // Primary crimson red-leaf & red-maple court shadow surfaces must hit >= 4.5:1 with the bright incandescent core alone.
  const primaryRedBackgrounds:Record<string,string>={
    maplePaper0:MAPLE_PAPER[0],
    mapleFold0:MAPLE_FOLD[0],
    mapleFold1:MAPLE_FOLD[1],
    dayEdge:mapleDay.paper[1],
    redFoxCrimsonPrimary:redFoxSpec.palette.crimsonPrimary,
    redFoxCrimsonShade:redFoxSpec.palette.crimsonShade,
    redFoxCrimsonDeepBract:redFoxSpec.palette.crimsonDeepBract,
    arenaSlate:"#43546b",
  };
  for(const [name,bgHex] of Object.entries(primaryRedBackgrounds)){
    const coreVsRed=wcagContrast(EMBER_COLORS.seedCore,bgHex);
    const deVsRed=cielabDeltaE(EMBER_COLORS.seedCore,bgHex);
    assert.ok(
      coreVsRed>=4.5,
      `full-3 incandescent core (${EMBER_COLORS.seedCore}) vs Red-Maple primary red ${name} (${bgHex}) must be >= 4.5:1, got ${coreVsRed.toFixed(2)}:1`,
    );
    assert.ok(deVsRed>=50,`expected strong perceptual DeltaE >= 50 on ${name}, got ${deVsRed.toFixed(1)}`);
  }
});

test("Negative 1: 0 sparks, post-3rd-hit detonation completion, and >12s out-of-combat timeout leave zero residual highlight artifacts",()=>{
  const embers=createEmberInk();
  const axes=cameraAxesForPitchDeg(-28);
  const hero:Pawn={x:1.2,y:0,z:-0.6,hp:100,phase:"idle",phaseT:0,yaw:0};

  // 1) 0-charge state emits zero triangles.
  const zeroRec=createInkRecorder();
  embers.seeds(zeroRec.ink,hero,0,100,axes,false);
  assert.equal(zeroRec.tris.length,0,"0 ember marks must emit 0 spark triangles");

  // 2) Real Red-Maple brazier 3-strike ignition: full 3 sparks appear on 3rd strike and clear to 0 right after burst window.
  const g=new CampaignGame("low"),s=g.state;
  let litTick=-1;
  try{
    assert.ok(g.load(books.brazier));
    g.start();
    let heldJ=false,lastId=-1;
    for(let i=0;i<110;i++){
      const press=[0,29,58].includes(i);
      const edges=new Set<Cmd>();
      if(press&&!heldJ)edges.add("attack");
      heldJ=press;
      g.step(input({x:press?1:0,z:0,heldAttack:heldJ,heldDodge:false,edges}));
      for(const e of s.events){
        if(e.epoch!==s.epoch||e.id<=lastId)continue;
        lastId=e.id;
        if(e.kind==="ember-mark")embers.mark(e);
        if(e.kind==="ember-start"){embers.start(e);litTick=s.tick;}
      }
      if(litTick===s.tick){
        const atBurst=createInkRecorder();
        embers.seeds(atBurst.ink,s.hero,g.journey.ember,s.tick,axes,false);
        assert.equal(sparkLeafCount(atBurst.tris),3,"3rd strike on Red-Maple brazier must flash all 3 full sparks");
      }
    }
    assert.ok(litTick>0,"Red-Maple brazier must ignite on 3rd strike");
    const afterBurst=createInkRecorder();
    embers.seeds(afterBurst.ink,s.hero,g.journey.ember,litTick+9,axes,false);
    assert.equal(afterBurst.tris.length,0,"sparks must immediately drop to 0 after the 9-tick detonation burst with zero lingering core highlight");
  }finally{
    g.dispose();
  }

  // 3) Out-of-combat >12s (720 ticks at 60Hz) smooth extinguish for 1-2 retained sparks.
  embers.reset();
  const mark2:Feedback={
    id:31,tick:200,epoch:2,kind:"ember-mark",source:"hero",target:"hero",
    x:hero.x,y:0.86,z:hero.z,nx:0,nz:1,variant:0,originCutActionId:5,
    emberMark:{count:2,via:"ordinary",targetId:"red-fox"},
  };
  embers.mark(mark2);

  const beforeFade=createInkRecorder();
  embers.seeds(beforeFade.ink,hero,2,200+EMBER_IDLE_FADE_START-1,axes,false);
  assert.equal(sparkLeafCount(beforeFade.tris),2,"2 sparks remain visible prior to 11.5s fade onset");

  const midFadeA=createInkRecorder();
  const midFadeB=createInkRecorder();
  embers.seeds(midFadeA.ink,hero,2,200+EMBER_IDLE_FADE_START+8,axes,false);
  embers.seeds(midFadeB.ink,hero,2,200+EMBER_IDLE_FADE_START+22,axes,false);
  assert.equal(sparkLeafCount(midFadeA.tris),2);
  assert.equal(sparkLeafCount(midFadeB.tris),2);
  const maxAlpha=(tris:readonly RecordedTri[])=>Math.max(...tris.flatMap(t=>t.alphas));
  assert.ok(
    maxAlpha(midFadeA.tris)<maxAlpha(beforeFade.tris)&&maxAlpha(midFadeB.tris)<maxAlpha(midFadeA.tris),
    "out-of-combat extinguish must fade smoothly rather than popping abruptly",
  );

  for(const expiredTick of [200+EMBER_IDLE_TICKS,200+EMBER_IDLE_TICKS+180]){
    const expired=createInkRecorder();
    embers.seeds(expired.ink,hero,2,expiredTick,axes,false);
    assert.equal(expired.tris.length,0,`sparks must completely extinguish to 0 triangles at >=12s out of combat (tick=${expiredTick})`);
  }
});

test("Negative 2: camouflaged same-hue red-orange spark (#c84b31 without dark ink rim) on Red-Maple red ground strictly FAILS contrast gate",()=>{
  const mapleDay=paperDaybook("red-maple");
  const redMapleCoreSample:Record<string,string>={
    maplePaper0:MAPLE_PAPER[0],
    maplePaper1:MAPLE_PAPER[1],
    emberLeaf0:emberLeaves[0],
    emberLeaf3:emberLeaves[3],
    dayEdge:mapleDay.paper[1],
    redFoxBrick:redFoxSpec.palette.crimsonBright,
  };

  // Poor unrimmed red-orange spark (#c84b31) directly on Red-Maple crimson/brick leaves.
  const unrimmedPoor=evaluateSparkContrastGate(
    {coreHex:"#c84b31",rimHex:null},
    redMapleCoreSample,
    3.5,
    35,
  );
  assert.equal(unrimmedPoor.pass,false,"camouflaged #c84b31 spark without dark backing rim must FAIL contrast gate");
  assert.equal(
    unrimmedPoor.failures.length,
    Object.keys(redMapleCoreSample).length,
    "every Red-Maple crimson/brick surface must reject the unrimmed #c84b31 spark",
  );
  assert.ok(unrimmedPoor.minContrast<1.15,`expected near-unity poor contrast < 1.15:1, got ${unrimmedPoor.minContrast.toFixed(2)}:1`);

  // Same-hue low-separation rimmed variant (#ed4e40 core + #9c312c red rim, missing dark char-ink & cream-white core) must also FAIL.
  const muddledRedPair=evaluateSparkContrastGate(
    {coreHex:"#ed4e40",rimHex:"#9c312c"},
    redMapleCoreSample,
    3.5,
    35,
  );
  assert.equal(muddledRedPair.pass,false,"same-hue red-on-red spark without bipolar dark-ink + cream-gold separation must FAIL");
  assert.ok(muddledRedPair.failures.length>=4);
});
